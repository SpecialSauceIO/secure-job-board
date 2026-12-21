import dns from 'dns/promises'
import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@/utils/supabase/server'
import { resolveTrustedAppOrigin } from '@/lib/trusted-origin'
import {
  INSTITUTIONAL_PACKAGE_CATALOG,
  resolveQaBypassForEmail,
  type InstitutionalEntityIdType,
  type InstitutionalOrgCategory,
  type InstitutionalPackageKey,
} from '@/lib/ops-bridge'
import { isServerBlockedEmployerDomain } from '@/lib/server/employer-domain-gate'
import {
  attachStripeSessionToInstitutionalBlock,
  createPendingInstitutionalBlock,
  markInstitutionalBlockPaidForReview,
  normalizeDomainFromInput,
  parseAllowedEmailDomains,
} from '@/lib/institutional-blocks'

const ALLOWED_ENTITY_ID_TYPES = new Set<InstitutionalEntityIdType>([
  'ein',
  'ipeds',
  'gov_agency_id',
])

const VALID_US_STATES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL',
  'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH',
  'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI',
  'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI',
  'WY', 'PR', 'GU', 'VI', 'AS', 'MP',
])

function getRootDomain(domain: string): string {
  const parts = domain.toLowerCase().split('.').filter(Boolean)
  if (parts.length <= 2) return domain.toLowerCase()
  return parts.slice(-2).join('.')
}

function isPublicInstitutionalTld(domain: string): boolean {
  const d = domain.toLowerCase()
  return d.endsWith('.edu') || d.endsWith('.gov') || d.endsWith('.mil') || d.endsWith('.us')
}

async function checkDnsMxWithTimeout(domain: string, timeoutMs = 2500): Promise<boolean> {
  if (!domain || !domain.includes('.')) return false
  try {
    const records = await Promise.race<any>([
      dns.resolveMx(domain),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ])
    return Array.isArray(records) && records.length > 0
  } catch {
    return false
  }
}

const ALLOWED_CATEGORIES = new Set<InstitutionalOrgCategory>([
  'higher_education',
  'workforce_board',
  'nonprofit_veteran',
])

const ALLOWED_PACKAGES = new Set<InstitutionalPackageKey>([
  'campus_pilot',
  'regional_pack',
  'workforce_board_pack',
])

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 })
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in or create an account before completing institutional enrollment.' },
        { status: 401 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const packageKey = String(body?.package_key || '').trim() as InstitutionalPackageKey
    const orgName = String(body?.org_name || '').trim()
    const orgCategory = String(body?.org_category || '').trim() as InstitutionalOrgCategory
    const websiteUrlRaw = String(body?.website_url || '').trim()
    const contactName = String(body?.contact_name || '').trim()
    const contactTitle = String(body?.contact_title || '').trim()
    const contactEmail = String(body?.contact_email || user.email || '').trim().toLowerCase()
    const departmentOrProgram = String(body?.department_or_program || '').trim()
    const entityIdentifierType = String(body?.entity_identifier_type || 'ein').trim() as InstitutionalEntityIdType
    const entityIdentifier = String(body?.entity_identifier || '').trim()
    const streetAddress = String(body?.street_address || '').trim()
    const addressLine2 = String(body?.address_line2 || '').trim()
    const city = String(body?.city || '').trim()
    const state = String(body?.state || '').trim().toUpperCase()
    const zipCode = String(body?.zip_code || '').replace(/\D/g, '').slice(0, 5)
    const contactPhoneRaw = String(body?.contact_phone || '').trim()
    const phoneDigits = contactPhoneRaw.replace(/\D/g, '')
    const contactPhone =
      phoneDigits.length === 10
        ? `(${phoneDigits.slice(0, 3)}) ${phoneDigits.slice(3, 6)}-${phoneDigits.slice(6)}`
        : contactPhoneRaw
    const verificationUrlRaw = String(body?.verification_url || '').trim()
    const programUseSummary = String(body?.program_use_summary || '').trim()
    const noFeeAttestation = body?.no_fee_attestation === true
    const allowedEmailDomains = parseAllowedEmailDomains(body?.allowed_email_domains)

    if (!ALLOWED_PACKAGES.has(packageKey)) {
      return NextResponse.json({ error: 'Please select a valid institutional package.' }, { status: 400 })
    }
    if (orgName.length < 2) {
      return NextResponse.json({ error: 'Please enter your organization legal name.' }, { status: 400 })
    }
    if (!ALLOWED_CATEGORIES.has(orgCategory)) {
      return NextResponse.json({ error: 'Please select a valid institution type.' }, { status: 400 })
    }
    if (!websiteUrlRaw || !websiteUrlRaw.includes('.')) {
      return NextResponse.json({ error: 'Please enter your official organization website.' }, { status: 400 })
    }
    if (contactName.length < 2 || contactTitle.length < 2) {
      return NextResponse.json(
        { error: 'Please provide the primary contact full name and title.' },
        { status: 400 }
      )
    }
    if (!contactEmail || !contactEmail.includes('@') || !contactEmail.includes('.')) {
      return NextResponse.json({ error: 'Please enter a valid official work email.' }, { status: 400 })
    }
    if (departmentOrProgram.length < 2) {
      return NextResponse.json(
        { error: 'Please enter your department or program name.' },
        { status: 400 }
      )
    }
    if (!ALLOWED_ENTITY_ID_TYPES.has(entityIdentifierType)) {
      return NextResponse.json(
        { error: 'Please select a valid Tax ID or Registry Identifier type.' },
        { status: 400 }
      )
    }
    if (entityIdentifierType === 'ein' && entityIdentifier.replace(/\D/g, '').length !== 9) {
      return NextResponse.json(
        { error: 'Please enter a valid 9-digit IRS EIN (XX-XXXXXXX).' },
        { status: 400 }
      )
    }
    if (entityIdentifierType === 'ipeds' && !/^\d{6}$/.test(entityIdentifier)) {
      return NextResponse.json(
        { error: 'Please enter a valid 6-digit NCES IPEDS ID.' },
        { status: 400 }
      )
    }
    if (entityIdentifierType === 'gov_agency_id' && (entityIdentifier.length < 3 || entityIdentifier.length > 24)) {
      return NextResponse.json(
        { error: 'Please enter a valid State / Federal Agency or WIOA Board ID (3–24 characters).' },
        { status: 400 }
      )
    }
    if (streetAddress.length < 4 || city.length < 2 || !VALID_US_STATES.has(state) || !/^\d{5}$/.test(zipCode)) {
      return NextResponse.json(
        { error: 'Please enter a complete US physical address (street address, city, 2-letter state, and 5-digit ZIP code).' },
        { status: 400 }
      )
    }
    if (phoneDigits.length !== 10) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit US direct institutional phone number.' },
        { status: 400 }
      )
    }
    if (!verificationUrlRaw || !verificationUrlRaw.includes('.')) {
      return NextResponse.json(
        { error: 'Please provide a public staff directory or official program webpage URL for verification.' },
        { status: 400 }
      )
    }
    if (!noFeeAttestation) {
      return NextResponse.json(
        {
          error:
            'You must confirm the direct educational, public workforce, or nonprofit eligibility attestation before proceeding.',
        },
        { status: 400 }
      )
    }

    const emailDomain = normalizeDomainFromInput(contactEmail)
    const normalizedWebsite = /^https?:\/\//i.test(websiteUrlRaw)
      ? websiteUrlRaw
      : `https://${websiteUrlRaw}`
    const normalizedVerificationUrl = /^https?:\/\//i.test(verificationUrlRaw)
      ? verificationUrlRaw
      : `https://${verificationUrlRaw}`
    const officialDomain =
      normalizeDomainFromInput(websiteUrlRaw) || emailDomain

    const [qaBypass, dnsMxValid] = await Promise.all([
      resolveQaBypassForEmail(user.email || contactEmail),
      officialDomain && officialDomain.includes('.')
        ? checkDnsMxWithTimeout(officialDomain)
        : Promise.resolve(false),
    ])
    const shouldSkipPayment = Boolean(qaBypass.matched && qaBypass.skipInstitutionalPayment)

    if (!qaBypass.matched && (!emailDomain || isServerBlockedEmployerDomain(emailDomain))) {
      return NextResponse.json(
        {
          error:
            'Please use an official institutional, government, or nonprofit work email address. Free consumer email providers (Gmail, Yahoo, Outlook, etc.) are not accepted for institutional partner verification.',
        },
        { status: 400 }
      )
    }

    if (!officialDomain || !officialDomain.includes('.')) {
      return NextResponse.json(
        { error: 'Could not determine a valid organization domain from your website or work email.' },
        { status: 400 }
      )
    }

    const domainMatchesWebsite = Boolean(
      emailDomain &&
        officialDomain &&
        (emailDomain === officialDomain ||
          getRootDomain(emailDomain) === getRootDomain(officialDomain))
    )
    const publicInstitutionalTld =
      isPublicInstitutionalTld(officialDomain) || isPublicInstitutionalTld(emailDomain)

    const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim()
    if (!shouldSkipPayment && !stripeKey) {
      return NextResponse.json(
        { error: 'Stripe checkout is not configured in this environment.' },
        { status: 503 }
      )
    }

    const created = await createPendingInstitutionalBlock({
      org_name: orgName,
      org_category: orgCategory,
      official_domain: officialDomain,
      website_url: normalizedWebsite,
      contact_name: contactName,
      contact_title: contactTitle,
      contact_email: contactEmail,
      user_id: user.id,
      no_fee_attestation: true,
      entity_identifier: entityIdentifier,
      entity_identifier_type: entityIdentifierType,
      department_or_program: departmentOrProgram,
      street_address: streetAddress,
      address_line2: addressLine2,
      city,
      state,
      zip_code: zipCode,
      city_state: `${city}, ${state} ${zipCode}`,
      contact_phone: contactPhone,
      verification_url: normalizedVerificationUrl,
      program_use_summary: programUseSummary,
      email_domain: emailDomain,
      domain_matches_website: domainMatchesWebsite,
      is_public_institutional_tld: publicInstitutionalTld,
      dns_mx_valid: dnsMxValid,
      package_key: packageKey,
      allowed_email_domains: allowedEmailDomains,
    })

    if (!created.ok || !created.block) {
      return NextResponse.json(
        { error: created.error || 'Unable to initialize institutional seat block.' },
        { status: 500 }
      )
    }

    const origin = resolveTrustedAppOrigin(req)

    if (shouldSkipPayment) {
      const qaSessionId = `qa_bypass_cs_${created.block.block_id}`
      const qaPaymentIntentId = `qa_bypass_pi_${created.block.block_id}`
      await markInstitutionalBlockPaidForReview({
        blockId: created.block.block_id,
        stripeCheckoutSessionId: qaSessionId,
        stripePaymentIntentId: qaPaymentIntentId,
        customerEmail: contactEmail,
        isQaPaymentBypass: true,
      })
      return NextResponse.json({
        url: `${origin}/dashboard/partner?session_id=${encodeURIComponent(qaSessionId)}`,
        block_id: created.block.block_id,
        session_id: qaSessionId,
        qa_bypass: true,
      })
    }

    const pkg = INSTITUTIONAL_PACKAGE_CATALOG[packageKey]
    const stripe = new Stripe(stripeKey, {
      apiVersion: '2026-09-30.endive' as any,
      timeout: 20000,
    })

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: contactEmail,
      client_reference_id: created.block.block_id,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            unit_amount: pkg.amount_cents,
            product_data: {
              tax_code: 'txcd_10103001',
              name: `Special Sauce™ Institutional Partner — ${pkg.name}`,
              description: `${pkg.summary}. Subject to institutional eligibility verification (automatic full refund if ineligible).`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        checkout_kind: 'institutional_block',
        block_id: created.block.block_id,
        package_key: packageKey,
        user_id: user.id,
        org_name: orgName.slice(0, 120),
      },
      success_url: `${origin}/dashboard/partner?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/partners/enroll?tier=${encodeURIComponent(packageKey)}&cancelled=1`,
    })

    if (session.id) {
      await attachStripeSessionToInstitutionalBlock(created.block.block_id, session.id)
    }

    return NextResponse.json({
      url: session.url,
      block_id: created.block.block_id,
      session_id: session.id,
    })
  } catch (err: any) {
    console.error('[create-institutional-checkout] error:', err)
    return NextResponse.json(
      { error: err?.message || 'Unable to start institutional checkout.' },
      { status: 500 }
    )
  }
}
