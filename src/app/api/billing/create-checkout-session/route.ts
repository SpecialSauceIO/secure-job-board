import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { resolveTrustedAppOrigin } from '@/lib/trusted-origin'
import { isServerBlockedEmployerDomain } from '@/lib/server/employer-domain-gate'
import { checkEmployerFoundingEligibility } from '@/lib/founding-offer-fulfillment'
import {
  ACTIVE_ROLE_CYCLE,
  BridgeTopUpPackId,
  EMPLOYER_BASE_WORKSPACE,
  EMPLOYER_BRIDGE_TOPUP_PACKS,
  isActivePaidEmployerOrg,
} from '@/lib/employer-billing'
import { resolveEffectiveEmployerRole } from '@/lib/employer-rbac'

export {
  ACTIVE_ROLE_CYCLE,
  EMPLOYER_BASE_WORKSPACE,
  EMPLOYER_BRIDGE_TOPUP_PACKS,
}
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
    name: 'Special Sauce - Verified Professional ($5 One-Time ID Check · $0/mo Free for Life)',
    priceCents: 500,
    billingMode: 'payment',
    envVar: 'STRIPE_PRICE_CANDIDATE_EXPLORER_5_ONETIME',
    defaultPriceId: 'price_1UYCkwLAill3LX5XeuEcLOxC',
    description:
      'One-Time Real-Person ID Verification ($5 once · $0/mo Free for Life): Unlocks Verified Professional Shield, uncapped 40%+ TrueFit™ Protected Applications, equal merit-based Talent Directory visibility, and unlimited inbound employer invitations.',
  },
  candidate_explorer: {
    id: 'explorer',
    name: 'Special Sauce - Verified Professional ($5 One-Time ID Check · $0/mo Free for Life)',
    priceCents: 500,
    billingMode: 'payment',
    envVar: 'STRIPE_PRICE_CANDIDATE_EXPLORER_5_ONETIME',
    defaultPriceId: 'price_1UYCkwLAill3LX5XeuEcLOxC',
    description:
      'One-Time Real-Person ID Verification ($5 once · $0/mo Free for Life): Unlocks Verified Professional Shield, uncapped 40%+ TrueFit™ Protected Applications, equal merit-based Talent Directory visibility, and unlimited inbound employer invitations.',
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

// Legacy export preserved for read-only backward compatibility; $25 Employer fee is retired in Wave 4C
export const EMPLOYER_VERIFICATION_PASS = {
  id: 'employer_practice_mode',
  name: 'Special Sauce - Free Workspace Test-Drive ($0 · Work-Domain Entry)',
  priceCents: 0,
  envVar: '',
  defaultPriceId: '',
  description:
    'Employers enter the Free Workspace Test-Drive at $0 with a company work-domain email and verify when activating the $99/mo Employer Workspace.',
}

export const EMPLOYER_SAAS_TIERS: Record<
  string,
  {
    id: 'employer_base'
    name: string
    priceCents: number
    envVar: string
    defaultPriceId: string
    maxSeats: number
    description: string
  }
> = {
  employer_base: {
    id: 'employer_base',
    name: EMPLOYER_BASE_WORKSPACE.name,
    priceCents: EMPLOYER_BASE_WORKSPACE.priceCents,
    envVar: EMPLOYER_BASE_WORKSPACE.envVar,
    defaultPriceId: EMPLOYER_BASE_WORKSPACE.defaultPriceId,
    maxSeats: EMPLOYER_BASE_WORKSPACE.maxSeats,
    description: EMPLOYER_BASE_WORKSPACE.description,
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
  const domainRoot = emailDomain && !isServerBlockedEmployerDomain(emailDomain) ? emailDomain.split('.')[0] : ''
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

    // 0. PROFESSIONAL $5 LEGAL NAME CHANGE / GOVERNMENT ID RECHECK
    if (
      rawKey === 'legal_name_recheck' ||
      String(body?.purpose || '').toLowerCase().trim() === 'legal_name_recheck'
    ) {
      const { data: recheckProf } = await sbAdmin
        .from('profiles')
        .select('role, is_verified, identity_verified')
        .eq('id', user.id)
        .maybeSingle()

      if (recheckProf?.role === 'employer') {
        return NextResponse.json(
          { error: 'Legal Name Change ID Recheck is available for Professional accounts.' },
          { status: 403 }
        )
      }

      const rawReturnPath = String(body?.returnPath || '').trim()
      const safeReturnPath =
        rawReturnPath === '/dashboard/membership'
          ? '/dashboard/membership'
          : '/dashboard/profile'

      const recheckSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
          mode: 'payment',
          customer_email: user.email,
          client_reference_id: user.id,
          metadata: {
            audience: 'candidate_name_recheck',
            purpose: 'legal_name_recheck',
            planType: 'legal_name_recheck',
            userId: user.id,
            tierId: 'legal_name_recheck',
          },
          line_items: [
            {
              price_data: {
                currency: 'usd',
                unit_amount: 500,
                product_data: {
                  tax_code: 'txcd_10103001',
                  name: 'Special Sauce - Legal Name Change Government ID Recheck ($5 One-Time)',
                  description:
                    'One-time $5 Stripe Identity government ID and selfie recheck to update your locked Verified Legal Name after marriage, divorce, or a legal name change.',
                },
              },
              quantity: 1,
            },
          ],
          invoice_creation: { enabled: true },
          billing_address_collection: 'auto',
          success_url: `${origin}${safeReturnPath}?recheck_billing=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}${safeReturnPath}?recheck_billing=cancelled`,
        }),
        STRIPE_CALL_GUARD_MS,
        'Legal Name Recheck Checkout Session creation'
      )

      return NextResponse.json({ url: recheckSession.url })
    }

    // 1. PROFESSIONAL PLANS (Retired $12/mo Professional & $19/mo Prestige -> $5 One-Time Free for Life)
    if (
      rawKey === 'professional' ||
      rawKey === 'candidate_pro' ||
      rawKey === 'prestige' ||
      rawKey === 'candidate_prestige'
    ) {
      return NextResponse.json(
        {
          error:
            'Monthly Professional ($12/mo) and Prestige ($19/mo) subscriptions have been retired. Verify your identity once for $5 and enjoy $0/mo Free for Life with equal merit-based visibility.',
        },
        { status: 400 }
      )
    }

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

    // 1B. RETIRED $25 EMPLOYER VERIFICATION PASS -> $0 WORK-DOMAIN PRACTICE MODE
    if (
      rawKey === 'employer_verify' ||
      rawKey === 'verify_org' ||
      rawKey === 'employer_explorer' ||
      rawKey === 'founding_launch'
    ) {
      return NextResponse.json(
        {
          error:
            'Explore the Free Workspace Test-Drive at $0 and activate your $99/mo Employer Workspace (verification included) when ready to go live.',
        },
        { status: 400 }
      )
    }

    // Enforce Workspace Admin permission before any Employer billing checkout mutation
    const { data: callerOrgMember } = await sbAdmin
      .from('organization_members')
      .select('organization_id, role, organizations(description)')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    if (callerOrgMember?.organization_id) {
      const callerOrgObj: any = Array.isArray(callerOrgMember.organizations)
        ? callerOrgMember.organizations[0]
        : callerOrgMember.organizations
      const callerAtsRole = resolveEffectiveEmployerRole({
        memberRole: callerOrgMember.role,
        userEmail: user.email,
        orgDescription: callerOrgObj?.description,
      })
      if (callerAtsRole !== 'admin') {
        return NextResponse.json(
          { error: 'Ask a Workspace Admin to purchase packs or update billing.' },
          { status: 403 }
        )
      }
    }

    // 2. EMPLOYER ROLLOVER BRIDGE CHECK TOP-UP PACKS (BRIDGE PACK 25 $50 / 50 $95 / 150 $270)
    const bridgePack = EMPLOYER_BRIDGE_TOPUP_PACKS[rawKey as BridgeTopUpPackId]
    if (bridgePack) {
      const autoOrgId = await ensureEmployerOrganizationId(supabase, user, sbAdmin)
      const member = autoOrgId ? { organization_id: autoOrgId } : null

      if (!member?.organization_id) {
        return NextResponse.json(
          { error: 'Please set up your Company Profile before purchasing Sponsored Check Packs.' },
          { status: 400 }
        )
      }

      const rawTargetJobId = String(body?.targetJobId || '').trim()
      const targetJobId =
        rawTargetJobId && rawTargetJobId !== 'reserve' ? rawTargetJobId : ''

      const envPriceId = (process.env[bridgePack.envVar] || '').trim()
      const catalogPriceId = envPriceId.startsWith('price_') ? envPriceId : ''

      const checkoutSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
          mode: 'payment',
          customer_email: user.email,
          client_reference_id: member.organization_id,
          metadata: {
            audience: 'employer_bridge_pack',
            organizationId: member.organization_id,
            userId: user.id,
            packId: bridgePack.id,
            checksToAdd: String(bridgePack.checks),
            ...(targetJobId ? { targetJobId } : { targetJobId: 'reserve' }),
          },
          line_items: [
            catalogPriceId
              ? { price: catalogPriceId, quantity: 1 }
              : {
                  price_data: {
                    currency: 'usd',
                    unit_amount: bridgePack.priceCents,
                    product_data: {
                      tax_code: 'txcd_10103001',
                      name: bridgePack.name,
                      description: bridgePack.description,
                    },
                  },
                  quantity: 1,
                },
          ],
          allow_promotion_codes: true,
          billing_address_collection: 'auto',
          tax_id_collection: { enabled: true },
          invoice_creation: { enabled: true },
          success_url: `${origin}/dashboard/employer/membership?billing=bridge_pack_success&pack=${bridgePack.id}${targetJobId ? `&target_job=${encodeURIComponent(targetJobId)}` : ''}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: body?.fromOnboarding
            ? `${origin}/onboarding?billing=cancelled`
            : `${origin}/dashboard/employer/membership?billing=cancelled`,
        }),
        STRIPE_CALL_GUARD_MS,
        'Employer Bridge Pack Checkout Session creation'
      )

      return NextResponse.json({ url: checkoutSession.url })
    }

    // 3. EMPLOYER ACTIVE OPEN ROLE (+$149 / 30-DAY ACTIVE HIRING CYCLE)
    if (
      rawKey === 'active_role_cycle' ||
      rawKey === 'active_role' ||
      rawKey === 'open_role_99' ||
      rawKey === 'open_role_149'
    ) {
      const autoOrgId = await ensureEmployerOrganizationId(supabase, user, sbAdmin)
      const member = autoOrgId ? { organization_id: autoOrgId } : null

      if (!member?.organization_id) {
        return NextResponse.json(
          { error: 'Please set up your Company Profile before activating an open role.' },
          { status: 400 }
        )
      }

      const { data: orgCheck } = await sbAdmin
        .from('organizations')
        .select('subscription_status, subscription_tier, description')
        .eq('id', member.organization_id)
        .maybeSingle()

      if (!isActivePaidEmployerOrg(orgCheck)) {
        return NextResponse.json(
          {
            error:
              'Active Employer Workspace Required: Activate your $99/mo Employer Workspace (or choose Combined Workspace + First Active Role) before adding a $149 30-day Active Open Role.',
          },
          { status: 400 }
        )
      }

      const targetJobId = String(body?.jobId || '').trim()
      const envPriceId = (process.env[ACTIVE_ROLE_CYCLE.envVar] || '').trim()
      const catalogPriceId = envPriceId.startsWith('price_') ? envPriceId : ''

      const returnToPath =
        body?.returnTo === 'new_job'
          ? `${origin}/dashboard/employer/roles/new?billing=active_role_success&job_id=${encodeURIComponent(targetJobId)}&session_id={CHECKOUT_SESSION_ID}`
          : body?.returnTo === 'manage_jobs' || body?.returnTo === 'roles'
          ? `${origin}/dashboard/employer/roles?billing=active_role_success&job_id=${encodeURIComponent(targetJobId)}&session_id={CHECKOUT_SESSION_ID}`
          : `${origin}/dashboard/employer/membership?billing=active_role_success&job_id=${encodeURIComponent(targetJobId)}&session_id={CHECKOUT_SESSION_ID}`
      const cancelPath =
        body?.returnTo === 'new_job'
          ? `${origin}/dashboard/employer/roles/new?billing=cancelled`
          : body?.returnTo === 'manage_jobs' || body?.returnTo === 'roles'
          ? `${origin}/dashboard/employer/roles?billing=cancelled`
          : `${origin}/dashboard/employer/membership?billing=cancelled`

      const checkoutSession = await withBoundedTimeout(
        stripe.checkout.sessions.create({
          mode: 'subscription',
          customer_email: user.email,
          client_reference_id: member.organization_id,
          metadata: {
            audience: 'employer_active_role',
            organizationId: member.organization_id,
            userId: user.id,
            tierId: ACTIVE_ROLE_CYCLE.id,
            ...(targetJobId ? { jobId: targetJobId } : {}),
            sponsoredChecksIncluded: String(ACTIVE_ROLE_CYCLE.sponsoredChecksIncluded),
          },
          line_items: [
            catalogPriceId
              ? { price: catalogPriceId, quantity: 1 }
              : {
                  price_data: {
                    currency: 'usd',
                    unit_amount: ACTIVE_ROLE_CYCLE.priceCents,
                    recurring: { interval: 'day', interval_count: 30 },
                    product_data: {
                      tax_code: 'txcd_10103001',
                      name: ACTIVE_ROLE_CYCLE.name,
                      description: ACTIVE_ROLE_CYCLE.description,
                    },
                  },
                  quantity: 1,
                },
          ],
          payment_method_collection: 'always',
          subscription_data: {
            metadata: {
              audience: 'employer_active_role',
              organizationId: member.organization_id,
              userId: user.id,
              tierId: ACTIVE_ROLE_CYCLE.id,
              ...(targetJobId ? { jobId: targetJobId } : {}),
            },
          },
          allow_promotion_codes: true,
          billing_address_collection: 'auto',
          tax_id_collection: { enabled: true },
          success_url: returnToPath,
          cancel_url: cancelPath,
        }),
        STRIPE_CALL_GUARD_MS,
        'Active Open Role Checkout Session creation'
      )

      return NextResponse.json({ url: checkoutSession.url })
    }

    // 4. EMPLOYER BASE WORKSPACE ($99/MO) — OPTIONAL COMBINED FIRST ACTIVE ROLE (+$149)
    const isBaseWorkspaceRequest =
      rawKey === 'employer_base' ||
      rawKey === 'base_workspace' ||
      rawKey === 'employer_base_plus_role'

    if (!isBaseWorkspaceRequest) {
      return NextResponse.json(
        {
          error:
            'Legacy plan or credit pack retired. Select the $99/mo Employer Workspace, +$149 Active Open Role, or an Extra ID Check Pack ($50 / $95 / $270).',
        },
        { status: 400 }
      )
    }

    const autoOrgId = await ensureEmployerOrganizationId(supabase, user, sbAdmin)
    const member = autoOrgId ? { organization_id: autoOrgId } : null

    if (!member?.organization_id) {
      return NextResponse.json(
        { error: 'Please set up your Company Profile before subscribing to a plan.' },
        { status: 400 }
      )
    }

    const includeActiveRole =
      rawKey === 'employer_base_plus_role' || body?.includeActiveRole === true
    const targetJobId = String(body?.jobId || '').trim()

    const baseEnvPriceId = (process.env[EMPLOYER_BASE_WORKSPACE.envVar] || '').trim()
    const baseCatalogPriceId = baseEnvPriceId.startsWith('price_') ? baseEnvPriceId : ''

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
      baseCatalogPriceId
        ? { price: baseCatalogPriceId, quantity: 1 }
        : {
            price_data: {
              currency: 'usd',
              unit_amount: EMPLOYER_BASE_WORKSPACE.priceCents,
              recurring: { interval: 'month' },
              product_data: {
                tax_code: 'txcd_10103001',
                name: EMPLOYER_BASE_WORKSPACE.name,
                description: EMPLOYER_BASE_WORKSPACE.description,
              },
            },
            quantity: 1,
          },
    ]

    if (includeActiveRole) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          unit_amount: ACTIVE_ROLE_CYCLE.priceCents,
          recurring: { interval: 'month' },
          product_data: {
            tax_code: 'txcd_10103001',
            name: ACTIVE_ROLE_CYCLE.name,
            description: ACTIVE_ROLE_CYCLE.description,
          },
        },
        quantity: 1,
      })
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
          tierId: EMPLOYER_BASE_WORKSPACE.id,
          includeActiveRole: includeActiveRole ? 'true' : 'false',
          ...(targetJobId ? { jobId: targetJobId } : {}),
          maxSeats: String(EMPLOYER_BASE_WORKSPACE.maxSeats),
        },
        line_items: lineItems,
        payment_method_collection: 'always',
        subscription_data: {
          metadata: {
            audience: 'employer',
            organizationId: member.organization_id,
            userId: user.id,
            tierId: EMPLOYER_BASE_WORKSPACE.id,
            includeActiveRole: includeActiveRole ? 'true' : 'false',
            ...(targetJobId ? { jobId: targetJobId } : {}),
          },
        },
        allow_promotion_codes: true,
        billing_address_collection: 'auto',
        tax_id_collection: { enabled: true },
        success_url: body?.fromOnboarding
          ? `${origin}/onboarding?billing=success&tier=employer_base&plan=employer_base&session_id={CHECKOUT_SESSION_ID}`
          : `${origin}/dashboard/employer/membership?billing=success&tier=employer_base${includeActiveRole ? '&include_role=1' : ''}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: body?.fromOnboarding
          ? `${origin}/onboarding?billing=cancelled`
          : `${origin}/dashboard/employer/membership?billing=cancelled`,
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
