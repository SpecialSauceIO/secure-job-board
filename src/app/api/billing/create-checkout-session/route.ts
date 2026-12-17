import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { resolveTrustedAppOrigin } from '@/lib/trusted-origin'
import { checkEmployerFoundingEligibility } from '@/lib/founding-offer-fulfillment'
import {
  EXTRA_PROTECTED_ROLE_SLOT,
  INCLUDED_ACTIVE_PROTECTED_ROLES_BY_TIER,
  PROTECTED_ROLE_PASSES,
  ProtectedRolePassId,
} from '@/lib/sponsored-verification'

export { EXTRA_PROTECTED_ROLE_SLOT }
import Stripe from 'stripe'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const STRIPE_CLIENT_TIMEOUT_MS = 20000
const STRIPE_CALL_GUARD_MS = 22000
const DB_READ_GUARD_MS = 10000

class CheckoutTimeoutError extends Error {
  code = 'CHECKOUT_TIMEOUT'
  retryable = true
  constructor(label: string, timeoutMs: number) {
    super(`${label} timed out after ${timeoutMs}ms. Please retry.`)
    this.name = 'CheckoutTimeoutError'
  }
}

async function withBoundedTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CheckoutTimeoutError(label, timeoutMs)), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 })
}

export const CANDIDATE_SAAS_TIERS: Record<
  string,
  {
    id: 'explorer' | 'professional' | 'prestige'
    name: string
    priceCents: number
    billingMode: 'payment' | 'subscription'
    envVar: string
    defaultPriceId: string
    description: string
  }
> = {
  explorer: {
    id: 'explorer',
    name: 'Special Sauce - Explorer Plan ($5 One-Time Verification · $0/mo Forever)',
    priceCents: 500,
    billingMode: 'payment',
    envVar: 'STRIPE_PRICE_CANDIDATE_EXPLORER_5_ONETIME',
    defaultPriceId: 'price_1UYCkwLAill3LX5XeuEcLOxC',
    description:
      'One-Time Real-Person ID Verification ($0/mo forever after · $5 Credited Toward Month 1 if You Ever Subscribe): Includes Verified Professional Shield, anonymous profile in Employer Search, free TrueFit Score™ match previews, and unlimited inbound employer invitations.',
  },
  candidate_explorer: {
    id: 'explorer',
    name: 'Special Sauce - Explorer Plan ($5 One-Time Verification · $0/mo Forever)',
    priceCents: 500,
    billingMode: 'payment',
    envVar: 'STRIPE_PRICE_CANDIDATE_EXPLORER_5_ONETIME',
    defaultPriceId: 'price_1UYCkwLAill3LX5XeuEcLOxC',
    description:
      'One-Time Real-Person ID Verification ($0/mo forever after · $5 Credited Toward Month 1 if You Ever Subscribe): Includes Verified Professional Shield, anonymous profile in Employer Search, free TrueFit Score™ match previews, and unlimited inbound employer invitations.',
  },
  professional: {
    id: 'professional',
    name: 'Special Sauce - Professional Plan ($12/mo)',
    priceCents: 1200,
    billingMode: 'subscription',
    envVar: 'STRIPE_PRICE_CANDIDATE_PROFESSIONAL_12',
    defaultPriceId: 'price_1UYCkxLAill3LX5X9ZT7w1w5',
    description:
      'Includes Real-Person ID Verification, unlimited employer invitations, and 15 Protected Applications per month. Downgrade to $0/mo Explorer anytime.',
  },
  candidate_pro: {
    id: 'professional',
    name: 'Special Sauce - Professional Plan ($12/mo)',
    priceCents: 1200,
    billingMode: 'subscription',
    envVar: 'STRIPE_PRICE_CANDIDATE_PROFESSIONAL_12',
    defaultPriceId: 'price_1UYCkxLAill3LX5X9ZT7w1w5',
    description:
      'Includes Real-Person ID Verification, unlimited employer invitations, and 15 Protected Applications per month. Downgrade to $0/mo Explorer anytime.',
  },
  prestige: {
    id: 'prestige',
    name: 'Special Sauce - Prestige Plan ($19/mo)',
    priceCents: 1900,
    billingMode: 'subscription',
    envVar: 'STRIPE_PRICE_CANDIDATE_PRESTIGE_19',
    defaultPriceId: 'price_1UYCkxLAill3LX5XSZkyC6dF',
    description:
      'Includes Real-Person ID Verification, unlimited Protected Applications, and top-priority placement in Employer Search. Downgrade to Professional ($12/mo) or Explorer ($0/mo) anytime.',
  },
  candidate_prestige: {
    id: 'prestige',
    name: 'Special Sauce - Prestige Plan ($19/mo)',
    priceCents: 1900,
    billingMode: 'subscription',
    envVar: 'STRIPE_PRICE_CANDIDATE_PRESTIGE_19',
    defaultPriceId: 'price_1UYCkxLAill3LX5XSZkyC6dF',
    description:
      'Includes Real-Person ID Verification, unlimited Protected Applications, and top-priority placement in Employer Search. Downgrade to Professional ($12/mo) or Explorer ($0/mo) anytime.',
  },
}

export const EMPLOYER_VERIFICATION_PASS = {
  id: 'employer_verify',
  name: 'Special Sauce - Employer Organization Verification Pass ($25 One-Time)',
  priceCents: 2500,
  envVar: 'STRIPE_PRICE_EMPLOYER_VERIFY_25_ONETIME',
  defaultPriceId: 'price_1UYCkyLAill3LX5X3jDyohLy',
  description:
    'One-Time Organization Verification Deposit ($0/mo Practice Mode · $25 Credited Toward Month 1): Draft Protected Roles and preview verified matches before activating a monthly plan.',
}

export const EMPLOYER_SAAS_TIERS: Record<
  string,
  {
    id: 'starter' | 'growth' | 'enterprise'
    name: string
    priceCents: number
    retailPriceCents: number
    foundingEnvVar: string
    retailEnvVar: string
    defaultFoundingPriceId: string
    defaultRetailPriceId: string
    maxActiveJobs: number
    monthlyCredits: number
    maxSeats: number
    description: string
  }
> = {
  starter: {
    id: 'starter',
    name: 'Starter Ecosystem Membership ($299/mo — Includes 2 Active Protected Roles)',
    priceCents: 29900,
    retailPriceCents: 29900,
    foundingEnvVar: 'STRIPE_PRICE_EMPLOYER_STARTER_299',
    retailEnvVar: 'STRIPE_PRICE_EMPLOYER_STARTER_299',
    defaultFoundingPriceId: 'price_1UYCl0LAill3LX5XNQu4NTLo',
    defaultRetailPriceId: 'price_1UYCl0LAill3LX5XNQu4NTLo',
    maxActiveJobs: INCLUDED_ACTIVE_PROTECTED_ROLES_BY_TIER.starter,
    monthlyCredits: 10,
    maxSeats: 2,
    description:
      '$299/mo Ecosystem Membership. Includes up to 2 concurrent Active Protected Roles ($199 Extra Protected Role Slot add-on for overflow), 10 monthly Accepted-Only Invitation Credits, 2-Stage Privacy Handshake contact unlock, and 2 team seats.',
  },
  growth: {
    id: 'growth',
    name: 'Growth Ecosystem Membership ($599/mo — Includes 5 Active Protected Roles)',
    priceCents: 59900,
    retailPriceCents: 59900,
    foundingEnvVar: 'STRIPE_PRICE_EMPLOYER_GROWTH_599',
    retailEnvVar: 'STRIPE_PRICE_EMPLOYER_GROWTH_599',
    defaultFoundingPriceId: '',
    defaultRetailPriceId: '',
    maxActiveJobs: INCLUDED_ACTIVE_PROTECTED_ROLES_BY_TIER.growth,
    monthlyCredits: 35,
    maxSeats: 5,
    description:
      '$599/mo Ecosystem Membership. Includes up to 5 concurrent Active Protected Roles ($199 Extra Protected Role Slot add-on for overflow), 35 monthly Accepted-Only Invitation Credits, 2-Stage Privacy Handshake contact unlock, and 5 team seats.',
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise Ecosystem Membership ($999/mo — Includes 15 Active Protected Roles & HR Sync)',
    priceCents: 99900,
    retailPriceCents: 99900,
    foundingEnvVar: 'STRIPE_PRICE_EMPLOYER_ENTERPRISE_999',
    retailEnvVar: 'STRIPE_PRICE_EMPLOYER_ENTERPRISE_999',
    defaultFoundingPriceId: '',
    defaultRetailPriceId: '',
    maxActiveJobs: INCLUDED_ACTIVE_PROTECTED_ROLES_BY_TIER.enterprise,
    monthlyCredits: 120,
    maxSeats: 999,
    description:
      '$999/mo Ecosystem Membership. Includes up to 15 concurrent Active Protected Roles ($199 Extra Protected Role Slot add-on for overflow), 120 monthly Accepted-Only Invitation Credits, unlimited seats, and Workday/Greenhouse sync.',
  },
}

export const EMPLOYER_TOPUP_PACKS: Record<
  string,
  {
    id: 'boost' | 'surge' | 'scale'
    name: string
    credits: number
    priceCents: number
    envVar: string
    defaultPriceId: string
    description: string
  }
> = {
  boost: {
    id: 'boost',
    name: 'Boost Invitation Credit Pack (+10 Rollover Credits)',
    credits: 10,
    priceCents: 15000,
    envVar: 'STRIPE_PRICE_TOPUP_BOOST',
    defaultPriceId: 'price_1UYCl1LAill3LX5XB4E8fbpp',
    description:
      '+10 non-expiring Rollover Invitation Credits ($15/invite). Declined invitations are automatically refunded.',
  },
  topup_boost: {
    id: 'boost',
    name: 'Boost Invitation Credit Pack (+10 Rollover Credits)',
    credits: 10,
    priceCents: 15000,
    envVar: 'STRIPE_PRICE_TOPUP_BOOST',
    defaultPriceId: 'price_1UYCl1LAill3LX5XB4E8fbpp',
    description:
      '+10 non-expiring Rollover Invitation Credits ($15/invite). Declined invitations are automatically refunded.',
  },
  surge: {
    id: 'surge',
    name: 'Surge Invitation Credit Pack (+25 Rollover Credits)',
    credits: 25,
    priceCents: 35000,
    envVar: 'STRIPE_PRICE_TOPUP_SURGE',
    defaultPriceId: 'price_1UYCl2LAill3LX5Xru1LvJuh',
    description:
      '+25 non-expiring Rollover Invitation Credits ($14/invite). Declined invitations are automatically refunded.',
  },
  topup_surge: {
    id: 'surge',
    name: 'Surge Invitation Credit Pack (+25 Rollover Credits)',
    credits: 25,
    priceCents: 35000,
    envVar: 'STRIPE_PRICE_TOPUP_SURGE',
    defaultPriceId: 'price_1UYCl2LAill3LX5Xru1LvJuh',
    description:
      '+25 non-expiring Rollover Invitation Credits ($14/invite). Declined invitations are automatically refunded.',
  },
  scale: {
    id: 'scale',
    name: 'Scale Invitation Credit Pack (+75 Rollover Credits)',
    credits: 75,
    priceCents: 90000,
    envVar: 'STRIPE_PRICE_TOPUP_SCALE',
    defaultPriceId: 'price_1UYCl2LAill3LX5XeP7ZpM8C',
    description:
      '+75 non-expiring Rollover Invitation Credits ($12/invite). Declined invitations are automatically refunded.',
  },
  topup_scale: {
    id: 'scale',
    name: 'Scale Invitation Credit Pack (+75 Rollover Credits)',
    credits: 75,
    priceCents: 90000,
    envVar: 'STRIPE_PRICE_TOPUP_SCALE',
    defaultPriceId: 'price_1UYCl2LAill3LX5XeP7ZpM8C',
    description:
      '+75 non-expiring Rollover Invitation Credits ($12/invite). Declined invitations are automatically refunded.',
  },
}

function resolveCanonicalPriceId(envVarName: string, defaultPriceId: string): string {
  const envVal = (process.env[envVarName] || '').trim()
  if (!envVal || !envVal.startsWith('price_1UYC')) {
    return defaultPriceId
  }
  return envVal
}

async function ensureEmployerOrganizationId(supabase: any, user: any, sbAdminClient?: any): Promise<string | null> {
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const srvKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  const db = sbAdminClient || ((sbUrl && srvKey) ? createSupabaseAdmin(sbUrl, srvKey, { auth: { persistSession: false } }) : supabase)

  const { data: existing } = await db
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  if (existing?.organization_id) return existing.organization_id

  const emailStr = String(user.email || '')
  const emailDomain = (emailStr.split('@')[1] || '').toLowerCase()
  const genericDomains = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com', 'proton.me', 'protonmail.com'])
  const domainRoot = emailDomain && !genericDomains.has(emailDomain) ? emailDomain.split('.')[0] : ''
  const formattedDomainName = domainRoot ? domainRoot.charAt(0).toUpperCase() + domainRoot.slice(1) : ''
  const fallbackName =
    user.user_metadata?.company_name ||
    user.user_metadata?.organization_name ||
    formattedDomainName ||
    user.user_metadata?.full_name ||
    (emailStr.split('@')[0] ? `${emailStr.split('@')[0]} Organization` : 'Employer Organization')

  const { data: newOrg, error: orgErr } = await db
    .from('organizations')
    .insert({
      name: fallbackName,
      domain: emailDomain || null,
      subscription_tier: 'free',
    })
    .select('id')
    .single()

  if (orgErr || !newOrg?.id) {
    console.error('[ensureEmployerOrganizationId] org insert error:', orgErr)
    return null
  }

  const { error: memErr } = await db
    .from('organization_members')
    .insert({
      organization_id: newOrg.id,
      user_id: user.id,
      role: 'owner',
    })
  if (memErr) {
    console.error('[ensureEmployerOrganizationId] member insert error:', memErr)
  }
  return newOrg.id
}

export async function POST(req: Request) {
  try {
    const [supabase, body] = await Promise.all([
      createClient(),
      req.json().catch(() => ({})),
    ])
    const {
      data: { user },
      error: authError,
    } = await withBoundedTimeout(supabase.auth.getUser(), DB_READ_GUARD_MS, 'Session verification')

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const rawKey = (body?.tierId || body?.packId || body?.tier || body?.plan || body?.targetId || '').toLowerCase().trim()
    const rateType = (body?.rateType || 'founding').toLowerCase().trim()

    const stripeKey =
      process.env.STRIPE_SECRET_KEY || process.env.STRIPE_IDENTITY_SECRET_KEY || ''
    if (!stripeKey) {
      return NextResponse.json(
        {
          error:
            'STRIPE_SECRET_KEY is not configured in .env.local yet. Use the QA controls below to test plans locally.',
        },
        { status: 400 }
      )
    }

    const stripe = new Stripe(stripeKey, {
      apiVersion: '2026-09-30.endive' as any,
      timeout: STRIPE_CLIENT_TIMEOUT_MS,
      maxNetworkRetries: 1,
    })

    const origin = resolveTrustedAppOrigin(req)

    const sbAdmin =
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
        ? createSupabaseAdmin(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            { auth: { persistSession: false } }
          )
        : supabase

    // 1. PROFESSIONAL PLANS
    const candidateTier = CANDIDATE_SAAS_TIERS[rawKey]
    if (candidateTier) {
      const catalogPriceId = resolveCanonicalPriceId(candidateTier.envVar, candidateTier.defaultPriceId)
      const explorerTier = CANDIDATE_SAAS_TIERS.explorer
      const explorerCatalogPriceId = resolveCanonicalPriceId(explorerTier.envVar, explorerTier.defaultPriceId)
      const isOneTimeExplorer = candidateTier.billingMode === 'payment'

      const hasDistinctAdmin = sbAdmin !== supabase
      const [adminProfRes, userProfRes] = await withBoundedTimeout(
        Promise.all([
          sbAdmin
            .from('profiles')
            .select('is_verified, identity_verified, structured_skills')
            .eq('id', user.id)
            .maybeSingle(),
          hasDistinctAdmin
            ? supabase
                .from('profiles')
                .select('is_verified, identity_verified, structured_skills')
                .eq('id', user.id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]),
        DB_READ_GUARD_MS,
        'Profile lookup'
      )
      const candProf = adminProfRes?.data || userProfRes?.data
      const skillsList = Array.isArray(candProf?.structured_skills) ? candProf.structured_skills : []
      const metaObj = skillsList.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}
      const legacyPlanObj = skillsList.find((s: any) => s && typeof s === 'object' && s._type === 'ss_candidate_plan') || {}
      const priorPlan = String(metaObj?.plan || legacyPlanObj?.tier || '').toLowerCase()
      const alreadyPaidVerify = Boolean(
        candProf?.is_verified ||
          candProf?.identity_verified ||
          metaObj?.verifiedExplorerPaid ||
          legacyPlanObj?.verifiedExplorerPaid ||
          ['explorer', 'professional', 'prestige', 'pro'].includes(priorPlan)
      )
      const firstMonthCreditUsed = Boolean(
        metaObj?.firstMonthCreditUsed ||
          ['professional', 'prestige', 'pro'].includes(priorPlan)
      )
      let proVerifyCouponId: string | null = null
      if (!isOneTimeExplorer && alreadyPaidVerify && !firstMonthCreditUsed) {
        const couponKey = 'ss_professional_verify_credit_500'
        let lastCouponErr: any = null
        try {
          const existingCoupon = await withBoundedTimeout(
            stripe.coupons.retrieve(couponKey),
            STRIPE_CALL_GUARD_MS,
            'Stripe coupon lookup'
          )
          if (existingCoupon && !existingCoupon.deleted) {
            proVerifyCouponId = existingCoupon.id
          }
        } catch (retrieveErr: any) {
          lastCouponErr = retrieveErr
        }
        if (!proVerifyCouponId) {
          try {
            const createdCoupon = await withBoundedTimeout(
              stripe.coupons.create({
                id: couponKey,
                amount_off: 500,
                currency: 'usd',
                duration: 'once',
                name: '$5 Explorer Verification Credit',
              }),
              STRIPE_CALL_GUARD_MS,
              'Stripe coupon creation'
            )
            proVerifyCouponId = createdCoupon.id
          } catch (couponErr: any) {
            lastCouponErr = couponErr
            console.error('Unable to provision $5 Explorer verification credit coupon:', couponErr)
          }
        }
        if (!proVerifyCouponId) {
          const errMsg = String(lastCouponErr?.message || 'Unable to provision $5 Month 1 credit coupon.')
          return NextResponse.json(
            {
              error:
                'Could not apply your $5 Month 1 Explorer credit in Stripe (' +
                errMsg +
                '). Enable Coupons Write permission on your Stripe Restricted API Key in Stripe Dashboard.',
            },
            { status: 400 }
          )
        }
      }

      const primaryLineItem: Stripe.Checkout.SessionCreateParams.LineItem =
        catalogPriceId && candidateTier.priceCents >= 500
          ? { price: catalogPriceId, quantity: 1 }
          : {
              price_data: {
                currency: 'usd',
                unit_amount: candidateTier.priceCents,
                ...(isOneTimeExplorer ? {} : { recurring: { interval: 'month' } }),
                product_data: {
                  tax_code: 'txcd_10103001',
                  name: candidateTier.name,
                  description: candidateTier.description,
                },
              },
              quantity: 1,
            }

      const checkoutSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
        mode: isOneTimeExplorer ? 'payment' : 'subscription',
        customer_email: user.email,
        client_reference_id: user.id,
        metadata: {
          audience: 'candidate',
          planType: `candidate_${candidateTier.id}`,
          userId: user.id,
          tierId: candidateTier.id,
          firstMonthCreditUsed: !isOneTimeExplorer ? 'true' : firstMonthCreditUsed ? 'true' : 'false',
          verifyCreditApplied: proVerifyCouponId ? 'true' : 'false',
        },
        line_items: [primaryLineItem],
        ...(candidateTier.billingMode === 'subscription' ? { payment_method_collection: 'always' as const } : {}),
        ...(isOneTimeExplorer
          ? (candidateTier.priceCents > 0 ? { invoice_creation: { enabled: true } } : {})
          : {
              subscription_data: {
                metadata: {
                  audience: 'candidate',
                  userId: user.id,
                  tierId: candidateTier.id,
                  firstMonthCreditUsed: 'true',
                  verifyCreditApplied: proVerifyCouponId ? 'true' : 'false',
                },
              },
            }),
        ...(proVerifyCouponId
          ? { discounts: [{ coupon: proVerifyCouponId }] }
          : { allow_promotion_codes: true }),
        billing_address_collection: 'auto',
        success_url: body?.fromOnboarding ? `${origin}/onboarding?billing=success&plan=${candidateTier.id}&session_id={CHECKOUT_SESSION_ID}` : `${origin}/dashboard/membership?billing=success&plan=${candidateTier.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: body?.fromOnboarding ? `${origin}/onboarding?billing=cancelled` : `${origin}/dashboard/membership?billing=cancelled`,
      }),
        STRIPE_CALL_GUARD_MS,
        'Stripe Checkout Session creation'
      )

      const cookieStore = await cookies()
      cookieStore.set('stripe_candidate_cs_id', checkoutSession.id, {
        path: '/',
        maxAge: 60 * 60 * 24,
        sameSite: 'lax',
      })

      return NextResponse.json({ url: checkoutSession.url })
    }

    // 1B. EMPLOYER ONE-TIME ORGANIZATION VERIFICATION PASS ($25 — SELF-FUNDED FOUNDING OFFER ELIGIBLE)
    if (
      rawKey === 'employer_verify' ||
      rawKey === 'verify_org' ||
      rawKey === 'employer_explorer' ||
      rawKey === 'founding_launch'
    ) {
      const autoOrgId = await withBoundedTimeout(
        ensureEmployerOrganizationId(supabase, user, sbAdmin),
        DB_READ_GUARD_MS,
        'Employer organization lookup'
      )
      const member = autoOrgId ? { organization_id: autoOrgId } : null

      if (!member?.organization_id) {
        return NextResponse.json(
          { error: 'Please set up your Company Profile before completing Organization Verification.' },
          { status: 400 }
        )
      }

      const foundingEligibility = await withBoundedTimeout(
        checkEmployerFoundingEligibility({
          sbAdmin,
          organizationId: member.organization_id,
          userId: user.id,
          userEmail: user.email,
        }),
        DB_READ_GUARD_MS,
        'Founding eligibility check'
      )

      const catalogPriceId = EMPLOYER_VERIFICATION_PASS.priceCents >= 2500 ? resolveCanonicalPriceId(EMPLOYER_VERIFICATION_PASS.envVar, EMPLOYER_VERIFICATION_PASS.defaultPriceId) : null

      const checkoutSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: user.email,
        client_reference_id: member.organization_id,
        metadata: {
          audience: 'employer_verify',
          organizationId: member.organization_id,
          userId: user.id,
          tierId: 'employer_verify',
          foundingOfferEligible: foundingEligibility.eligible ? 'true' : 'false',
          ...(foundingEligibility.domain ? { foundingDomain: foundingEligibility.domain } : {}),
          ...(foundingEligibility.einHash ? { foundingEinHash: foundingEligibility.einHash } : {}),
        },
        line_items: [
          (catalogPriceId && EMPLOYER_VERIFICATION_PASS.priceCents > 0)
            ? { price: catalogPriceId, quantity: 1 }
            : {
                price_data: {
                  currency: 'usd',
                  unit_amount: EMPLOYER_VERIFICATION_PASS.priceCents,
                  product_data: {
                    tax_code: 'txcd_10103001',
                    name: EMPLOYER_VERIFICATION_PASS.name,
                    description: EMPLOYER_VERIFICATION_PASS.description,
                  },
                },
                quantity: 1,
              },
        ],
        allow_promotion_codes: true,
        billing_address_collection: 'auto',
        tax_id_collection: { enabled: true },
        ...(EMPLOYER_VERIFICATION_PASS.priceCents > 0 ? { invoice_creation: { enabled: true } } : {}),
        success_url: body?.fromOnboarding ? `${origin}/onboarding?billing=verify_success&session_id={CHECKOUT_SESSION_ID}` : `${origin}/dashboard/employer/membership?billing=verify_success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: body?.fromOnboarding ? `${origin}/onboarding?billing=cancelled` : `${origin}/dashboard/employer/membership?billing=cancelled`,
      }),
        STRIPE_CALL_GUARD_MS,
        'Employer Verification Checkout Session creation'
      )

      return NextResponse.json({ url: checkoutSession.url })
    }

    // 1B. EMPLOYER EXTRA PROTECTED ROLE SLOT ($199 FLAT OVERFLOW ADD-ON; LEGACY KEYS ROUTED TO $199)
    const isExtraRoleSlotRequest =
      ['extra_role_slot', 'extra_protected_role_slot', 'role_slot_199'].includes(rawKey) ||
      Boolean(PROTECTED_ROLE_PASSES[rawKey as ProtectedRolePassId])
    if (isExtraRoleSlotRequest) {
      const autoOrgId = await ensureEmployerOrganizationId(supabase, user)
      const member = autoOrgId ? { organization_id: autoOrgId } : null

      if (!member?.organization_id) {
        return NextResponse.json(
          { error: 'Please set up your Company Profile before purchasing an Extra Protected Role Slot.' },
          { status: 400 }
        )
      }

      const { data: orgCheck } = await sbAdmin
        .from('organizations')
        .select('subscription_status, subscription_tier')
        .eq('id', member.organization_id)
        .maybeSingle()
      const activeSubTier = String(orgCheck?.subscription_tier || '').toLowerCase()
      const isActiveSub =
        String(orgCheck?.subscription_status || '').toLowerCase() === 'active' &&
        ['starter', 'growth', 'enterprise'].includes(activeSubTier)
      if (!isActiveSub) {
        return NextResponse.json(
          { error: 'Active Ecosystem Membership Required: Activate Starter ($299/mo — 2 Active Roles), Growth ($599/mo — 5 Active Roles), or Enterprise ($999/mo — 15 Active Roles) before adding an Extra Protected Role Slot.' },
          { status: 400 }
        )
      }

      const envPriceId = (
        process.env[EXTRA_PROTECTED_ROLE_SLOT.envVar] ||
        process.env[EXTRA_PROTECTED_ROLE_SLOT.legacyEnvVar] ||
        ''
      ).trim()
      const catalogPriceId = envPriceId.startsWith('price_') ? envPriceId : ''
      const returnToJobs = body?.returnTo === 'new_job'
        ? `${origin}/dashboard/employer/roles/new?billing=role_pass_success&pass=${EXTRA_PROTECTED_ROLE_SLOT.id}&session_id={CHECKOUT_SESSION_ID}`
        : body?.returnTo === 'manage_jobs'
        ? `${origin}/dashboard/employer/roles?billing=role_pass_success&pass=${EXTRA_PROTECTED_ROLE_SLOT.id}&session_id={CHECKOUT_SESSION_ID}`
        : `${origin}/dashboard/employer/membership?billing=role_pass_success&pass=${EXTRA_PROTECTED_ROLE_SLOT.id}&session_id={CHECKOUT_SESSION_ID}`
      const cancelPath = body?.returnTo === 'new_job'
        ? `${origin}/dashboard/employer/roles/new?billing=cancelled`
        : body?.returnTo === 'manage_jobs'
        ? `${origin}/dashboard/employer/roles?billing=cancelled`
        : `${origin}/dashboard/employer/membership?billing=cancelled`

      const checkoutSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: user.email,
        client_reference_id: member.organization_id,
        metadata: {
          audience: 'employer_extra_role_slot',
          organizationId: member.organization_id,
          userId: user.id,
          packId: EXTRA_PROTECTED_ROLE_SLOT.id,
          rolePassId: EXTRA_PROTECTED_ROLE_SLOT.id,
          sponsoredCap: String(EXTRA_PROTECTED_ROLE_SLOT.cap),
        },
        line_items: [
          catalogPriceId
            ? { price: catalogPriceId, quantity: 1 }
            : {
                price_data: {
                  currency: 'usd',
                  unit_amount: EXTRA_PROTECTED_ROLE_SLOT.priceCents,
                  product_data: {
                    tax_code: 'txcd_10103001',
                    name: EXTRA_PROTECTED_ROLE_SLOT.name,
                    description: EXTRA_PROTECTED_ROLE_SLOT.description,
                  },
                },
                quantity: 1,
              },
        ],
        allow_promotion_codes: true,
        billing_address_collection: 'auto',
        tax_id_collection: { enabled: true },
        invoice_creation: { enabled: true },
        success_url: returnToJobs,
        cancel_url: cancelPath,
      }),
        STRIPE_CALL_GUARD_MS,
        'Extra Protected Role Slot Checkout Session creation'
      )

      return NextResponse.json({ url: checkoutSession.url })
    }

    // 2. EMPLOYER TOP-UP CREDIT PACKS (BOOST $150 / SURGE $350 / SCALE $900)
    const topupPack = EMPLOYER_TOPUP_PACKS[rawKey]
    if (topupPack) {
      const autoOrgId = await ensureEmployerOrganizationId(supabase, user)
      const member = autoOrgId ? { organization_id: autoOrgId } : null

      if (!member?.organization_id) {
        return NextResponse.json(
          { error: 'Please set up your Company Profile before purchasing Top-Up Credits.' },
          { status: 400 }
        )
      }

      const catalogPriceId = resolveCanonicalPriceId(topupPack.envVar, topupPack.defaultPriceId)

      const checkoutSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: user.email,
        client_reference_id: member.organization_id,
        metadata: {
          audience: 'employer_topup',
          organizationId: member.organization_id,
          userId: user.id,
          packId: topupPack.id,
          creditsToAdd: String(topupPack.credits),
        },
        line_items: [
          catalogPriceId
            ? { price: catalogPriceId, quantity: 1 }
            : {
                price_data: {
                  currency: 'usd',
                  unit_amount: topupPack.priceCents,
                  product_data: {
                    tax_code: 'txcd_10103001',
                    name: topupPack.name,
                    description: topupPack.description,
                  },
                },
                quantity: 1,
              },
        ],
        allow_promotion_codes: true,
        billing_address_collection: 'auto',
        tax_id_collection: { enabled: true },
        invoice_creation: { enabled: true },
        success_url: `${origin}/dashboard/employer/membership?billing=topup_success&pack=${topupPack.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: body?.fromOnboarding ? `${origin}/onboarding?billing=cancelled` : `${origin}/dashboard/employer/membership?billing=cancelled`,
      }),
        STRIPE_CALL_GUARD_MS,
        'Employer Top-Up Checkout Session creation'
      )

      return NextResponse.json({ url: checkoutSession.url })
    }

    // 3. EMPLOYER SUBSCRIPTIONS ($149 / $499 / $1,250)
    const tier = EMPLOYER_SAAS_TIERS[rawKey]
    if (!tier) {
      return NextResponse.json(
        { error: 'Invalid subscription tier or top-up pack selected.' },
        { status: 400 }
      )
    }

    const autoOrgId = await ensureEmployerOrganizationId(supabase, user)
      const member = autoOrgId ? { organization_id: autoOrgId } : null

    if (!member?.organization_id) {
      return NextResponse.json(
        { error: 'Please set up your Company Profile before subscribing to a plan.' },
        { status: 400 }
      )
    }

    const isRetail = rateType === 'retail'
    const catalogPriceId = isRetail
      ? resolveCanonicalPriceId(tier.retailEnvVar, tier.defaultRetailPriceId)
      : resolveCanonicalPriceId(tier.foundingEnvVar, tier.defaultFoundingPriceId)

    const { data: orgRecord } = await sbAdmin
      .from('organizations')
      .select('subscription_status, subscription_tier, description')
      .eq('id', member.organization_id)
      .maybeSingle()
    const orgDesc = String(orgRecord?.description || '')
    const orgTierLower = String(orgRecord?.subscription_tier || '').toLowerCase()
    const isFoundingLaunchOrg =
      orgRecord?.subscription_status === 'founding_launch' ||
      /\[FOUNDING_LAUNCH\]/i.test(orgDesc)
    const hasPaidVerifyDeposit =
      /\[VERIFY_PAID\]/i.test(orgDesc) ||
      (!isFoundingLaunchOrg &&
        (orgRecord?.subscription_status === 'verified_sandbox' ||
          orgTierLower === 'explorer'))
    const hasUsedVerifyCredit =
      /\[CREDIT25_USED\]/i.test(orgDesc) ||
      orgRecord?.subscription_status === 'active' ||
      ['starter', 'growth', 'enterprise'].includes(orgTierLower)

    let verifyCreditCouponId: string | null = null
    if (hasPaidVerifyDeposit && !hasUsedVerifyCredit) {
      const couponKey = 'ss_employer_verify_credit_2500'
      let lastCouponErr: any = null
      try {
        const existingCoupon = await withBoundedTimeout(
          stripe.coupons.retrieve(couponKey),
          STRIPE_CALL_GUARD_MS,
          'Employer verification coupon lookup'
        )
        if (existingCoupon && !existingCoupon.deleted) {
          verifyCreditCouponId = existingCoupon.id
        }
      } catch (retrieveErr: any) {
        lastCouponErr = retrieveErr
      }
      if (!verifyCreditCouponId) {
        try {
          const createdCoupon = await withBoundedTimeout(
            stripe.coupons.create({
              id: couponKey,
              amount_off: 2500,
              currency: 'usd',
              duration: 'once',
              name: '$25 Verification Deposit Credit',
            }),
            STRIPE_CALL_GUARD_MS,
            'Employer verification coupon creation'
          )
          verifyCreditCouponId = createdCoupon.id
        } catch (couponErr: any) {
          lastCouponErr = couponErr
          console.error('Unable to provision $25 employer verification credit coupon:', couponErr)
        }
      }
      if (!verifyCreditCouponId) {
        const errMsg = String(lastCouponErr?.message || 'Unable to provision $25 Month 1 credit coupon.')
        return NextResponse.json(
          {
            error:
              'Could not apply your $25 Month 1 verification deposit credit in Stripe (' +
              errMsg +
              '). Enable Coupons Write permission on your Stripe Restricted API Key in Stripe Dashboard.',
          },
          { status: 400 }
        )
      }
    }

    const checkoutSession = await withBoundedTimeout(
      stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: user.email,
      client_reference_id: member.organization_id,
      metadata: {
        audience: 'employer',
        organizationId: member.organization_id,
        userId: user.id,
        tierId: tier.id,
        rateType: isRetail ? 'retail' : 'founding',
        maxActiveJobs: String(tier.maxActiveJobs),
        creditsToAdd: String(tier.monthlyCredits),
        maxSeats: String(tier.maxSeats),
        verifyCreditApplied: verifyCreditCouponId ? 'true' : 'false',
      },
      line_items: [
        catalogPriceId
          ? { price: catalogPriceId, quantity: 1 }
          : {
              price_data: {
                currency: 'usd',
                unit_amount: isRetail ? tier.retailPriceCents : tier.priceCents,
                recurring: { interval: 'month' },
                product_data: {
                  tax_code: 'txcd_10103001',
                  name: tier.name,
                  description: tier.description,
                },
              },
              quantity: 1,
            },
      ],
      payment_method_collection: 'always',
      subscription_data: {
        metadata: {
          audience: 'employer',
          organizationId: member.organization_id,
          userId: user.id,
          tierId: tier.id,
        },
      },
      ...(verifyCreditCouponId
        ? { discounts: [{ coupon: verifyCreditCouponId }] }
        : { allow_promotion_codes: true }),
      billing_address_collection: 'auto',
      tax_id_collection: { enabled: true },
      success_url: body?.fromOnboarding ? `${origin}/onboarding?billing=success&tier=${tier.id}&plan=${tier.id}&session_id={CHECKOUT_SESSION_ID}` : `${origin}/dashboard/employer/membership?billing=success&tier=${tier.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: body?.fromOnboarding ? `${origin}/onboarding?billing=cancelled` : `${origin}/dashboard/employer/membership?billing=cancelled`,
    }),
      STRIPE_CALL_GUARD_MS,
      'Employer Subscription Checkout Session creation'
    )

    const cookieStore = await cookies()
    cookieStore.set('stripe_billing_cs_id', checkoutSession.id, {
      path: '/',
      maxAge: 60 * 60 * 24,
      sameSite: 'lax',
    })

    return NextResponse.json({ url: checkoutSession.url })
  } catch (error: any) {
    console.error('Stripe Subscription Checkout Error:', error)
    const isTimeout =
      error instanceof CheckoutTimeoutError ||
      error?.code === 'CHECKOUT_TIMEOUT' ||
      error?.name === 'AbortError' ||
      error?.type === 'StripeConnectionError' ||
      /timeout|timed out|aborted/i.test(String(error?.message || ''))
    if (isTimeout) {
      return NextResponse.json(
        {
          error:
            'Checkout took too long to connect with Stripe. Please click the button again to retry.',
          code: 'CHECKOUT_TIMEOUT',
          retryable: true,
        },
        { status: 504 }
      )
    }
    return NextResponse.json(
      {
        error:
          error?.message ||
          'Stripe Checkout failed. Check your Stripe API permissions or try again.',
        code: error?.code || 'CHECKOUT_ERROR',
        retryable: false,
      },
      { status: 500 }
    )
  }
}
