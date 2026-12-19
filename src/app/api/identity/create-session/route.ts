import { createClient as createAdminClient } from "@supabase/supabase-js"
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createClient } from '@/utils/supabase/server'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'
import { resolveCandidateTierInfo } from '@/app/dashboard/actions'
import {
  resolveTrustedAppOrigin,
  sanitizeBridgeReturnPath,
  sanitizeInternalReturnPath,
} from '@/lib/trusted-origin'
import {
  checkBridgeTrueFitStatus,
  extractRoleBridgeJobMeta,
  resolveActiveEmployerTalentShieldTarget,
} from '@/lib/inbound-shield'
import { getEmployerSponsoredVerificationBalance, getJobSponsoredVerificationStatus } from '@/lib/sponsored-verification'
import {
  checkAndRecordStripeIdentityCircuitBreaker,
  recordHandshakeTelemetry,
} from '@/lib/security-telemetry'
import {
  evaluateStripeSessionLegalNameMatch,
  mergeLegalNameMatchIntoStructuredSkills,
} from '@/lib/legal-name-match'
import Stripe from 'stripe'

const stripeKey =
  process.env.STRIPE_IDENTITY_SECRET_KEY || process.env.STRIPE_SECRET_KEY || ''

const stripe = new Stripe(stripeKey, {
  apiVersion: '2026-09-30.endive' as any,
})

export async function POST(req: Request) {
  const startMs = Date.now()
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!stripeKey) {
      return NextResponse.json({ error: 'Stripe Identity is not configured' }, { status: 503 })
    }

    const [{ data: profile }, tierInfo] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single(),
      resolveCandidateTierInfo(user.id),
    ])

    const isEmployer = profile?.role === 'employer'
    let effectiveTier: string = tierInfo.tier
    if (isEmployer) {
      const { data: memberRow } = await supabase
        .from('organization_members')
        .select('organization_id, organizations(subscription_status, subscription_tier, description)')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()
      const orgObj: any = Array.isArray(memberRow?.organizations)
        ? memberRow?.organizations[0]
        : memberRow?.organizations
      const subStatus = String(orgObj?.subscription_status || '').toLowerCase()
      const subTier = String(orgObj?.subscription_tier || '').toLowerCase()
      const orgDescStr = String(orgObj?.description || '')
      const isFoundingLaunchOrg =
        subStatus === 'founding_launch' || /\[FOUNDING_LAUNCH\]/i.test(orgDescStr)
      const hasEmployerPlan =
        subStatus === 'active' ||
        subStatus === 'verified_sandbox' ||
        subStatus === 'founding_launch' ||
        isFoundingLaunchOrg ||
        subStatus === 'trialing' ||
        subTier === 'explorer' ||
        subTier === 'starter' ||
        subTier === 'growth' ||
        subTier === 'enterprise' ||
        ((user.email || '').toLowerCase().endsWith('@specialsauce.io') && !(user.email || '').toLowerCase().includes('.demo@'))
      if (!hasEmployerPlan) {
        return NextResponse.json(
          {
            error:
              '1-Time Admin Stripe Identity Verification unlocks automatically as soon as you complete your company verification or activate a monthly Ecosystem Membership.',
          },
          { status: 403 }
        )
      }
      effectiveTier = 'employer'
    }

    const isVerified =
      profile?.identity_verified === true

    const body = await req.json().catch(() => ({}))
    const bridgeToken = typeof body?.bridgeToken === 'string' ? body.bridgeToken.trim() : ''
    let sponsoredByOrgId = ''
    let sponsoredJobId = ''

    if (!isEmployer && !isVerified && bridgeToken.startsWith('ss_inv_')) {
      const target = await resolveActiveEmployerTalentShieldTarget(bridgeToken)
      if (!target.active || !target.organizationId || !target.jobId || !target.mode) {
        return NextResponse.json(
          { error: 'This Verified Hiring Bridge link is no longer active.' },
          { status: 403 }
        )
      }
      const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
      const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
      const sbAdmin = sbUrl && sbKey ? createSupabaseAdminClient(sbUrl, sbKey) : supabase
      let gateJobRow: any = null
      if (target.jobId) {
        const { data: fetchedGateJob } = await sbAdmin
          .from('jobs')
          .select('id, is_active, structured_requirements')
          .eq('id', target.jobId)
          .maybeSingle()
        gateJobRow = fetchedGateJob
      }
      const roleBridgeMeta = extractRoleBridgeJobMeta(gateJobRow?.structured_requirements)
      const bridgeGateMode = roleBridgeMeta.bridge_gate_mode

      if (bridgeGateMode !== 'identity_fast_pass') {
        const bridgeTrueFit = await checkBridgeTrueFitStatus({
          rawToken: bridgeToken,
          jobId: target.jobId,
          mode: target.mode,
          userId: user.id,
          userEmail: profile?.contact_email || profile?.email || user.email || '',
          forceFresh: true,
        })
        const isLockedByToken = Boolean(target.lockedBelowThreshold && !bridgeTrueFit.waived)
        if (bridgeTrueFit.locked || isLockedByToken) {
          return NextResponse.json(
            {
              error:
                'Your resume has been routed to the hiring team for manual review prior to identity verification. You can also join SpecialSauce.io directly with the one-time $5 Explorer Verification ($0/mo forever, 100% credited toward Month 1).',
            },
            { status: 403 }
          )
        }
        if (!bridgeTrueFit.passed) {
          return NextResponse.json(
            {
              error:
                bridgeGateMode === 'advisory_score_verify'
                  ? 'Please upload your resume for a quick TrueFit™ advisory check on this Verified Hiring Bridge page before starting Employer-Sponsored ID Verification.'
                  : 'Please complete your 40%+ TrueFit™ alignment check on this Verified Hiring Bridge page before starting Employer-Sponsored ID Verification.',
            },
            { status: 403 }
          )
        }
        if (body?.gateConfirmed !== true) {
          return NextResponse.json(
            { error: 'Please confirm the role work model, pay range, and experience requirements before starting Employer-Sponsored ID Verification.' },
            { status: 403 }
          )
        }
      }
      const { data: orgObj } = await sbAdmin
        .from('organizations')
        .select('id, subscription_tier, subscription_status, description, sponsored_verifications_monthly_allowance, sponsored_verifications_monthly_remaining, sponsored_verifications_rollover_balance')
        .eq('id', target.organizationId)
        .maybeSingle()
      const gateJobReqs = Array.isArray(gateJobRow?.structured_requirements)
        ? gateJobRow.structured_requirements
        : []
      const gateJobMeta = gateJobReqs.find((r: any) => r && r._ss_job_meta === true) || null
      const isFoundingLaunchSponsor =
        (String(orgObj?.subscription_status || '').toLowerCase() === 'founding_launch' ||
          /\[FOUNDING_LAUNCH\]/i.test(String(orgObj?.description || ''))) &&
        String(gateJobMeta?.role_pass_tier || '').toLowerCase() === 'founding_launch'
      const isSponsorActive =
        (String(orgObj?.subscription_status || '').toLowerCase() === 'active' &&
          ['starter', 'growth', 'enterprise'].includes(String(orgObj?.subscription_tier || '').toLowerCase())) ||
        isFoundingLaunchSponsor
      const jobCapAvailable = target.jobId
        ? Boolean(gateJobRow?.is_active !== false && getJobSponsoredVerificationStatus(gateJobRow).remaining > 0)
        : getEmployerSponsoredVerificationBalance(orgObj).totalAvailable > 0
      if (!isSponsorActive || !jobCapAvailable) {
        return NextResponse.json(
          { error: 'This Protected Role has reached its Employer-Sponsored ID Verification cap. You can still verify directly with the one-time $5 Explorer Verification Pass ($0/mo forever) and apply with zero cap limits.' },
          { status: 403 }
        )
      }
      sponsoredByOrgId = target.organizationId
      sponsoredJobId = target.jobId || ''
      effectiveTier = 'bridge_sponsored'
    }

    const guard = await checkAndRecordStripeIdentityCircuitBreaker({
      userId: user.id,
      userEmail: profile?.contact_email || profile?.email || user.email || '',
      candidateTier: effectiveTier,
      isAlreadyVerified: isVerified,
    })

    if (!guard.allowed) {
      return NextResponse.json({ error: guard.reason }, { status: 403 })
    }

    const customReturnPath = sanitizeInternalReturnPath(body?.returnTo)
    const origin = resolveTrustedAppOrigin(req)
    const bridgeReturnUrl = sponsoredByOrgId && bridgeToken
      ? (() => {
          const safeBridgeCustom = sanitizeBridgeReturnPath(body?.returnTo)
          if (safeBridgeCustom) {
            return safeBridgeCustom.includes('identity=complete')
              ? `${origin}${safeBridgeCustom}`
              : `${origin}${safeBridgeCustom}${safeBridgeCustom.includes('?') ? '&' : '?'}identity=complete`
          }
          return `${origin}/hiring-bridge/${encodeURIComponent(bridgeToken)}?identity=complete`
        })()
      : null

    const verificationSession =
      await stripe.identity.verificationSessions.create({
        type: 'document',
        client_reference_id: user.id,
        metadata: {
          userId: user.id,
          user_id: user.id,
          tier: sponsoredByOrgId ? 'bridge_sponsored' : tierInfo.tier,
          ...(sponsoredByOrgId ? { sponsoredByOrgId } : {}),
          ...(sponsoredJobId ? { sponsoredJobId } : {}),
        },
        provided_details: {
          email: profile?.contact_email || profile?.email || user.email || undefined,
        },
        options: {
          document: {
            allowed_types: ['driving_license', 'passport', 'id_card'],
            require_live_capture: true,
            require_matching_selfie: true,
          },
        },
        return_url:
          bridgeReturnUrl ||
          (customReturnPath
            ? `${origin}${customReturnPath}`
            : isEmployer
              ? `${origin}/dashboard/employer/organization?verification=pending`
              : `${origin}/dashboard?verification=pending`),
      })

    const cookieStore = await cookies()
    cookieStore.set('stripe_vs_id', verificationSession.id, {
      path: '/',
      maxAge: 60 * 60 * 24,
      sameSite: 'lax',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
    })

    await recordHandshakeTelemetry({
      handshakeId: 'stripe_identity_session',
      label: 'Stripe Identity Session Handshake',
      platformArea: 'Stripe Identity Verification (Professional)',
      ok: true,
      latencyMs: Date.now() - startMs,
    })

    return NextResponse.json({ url: verificationSession.url })
  } catch (error: any) {
    await recordHandshakeTelemetry({
      handshakeId: 'stripe_identity_session',
      label: 'Stripe Identity Session Handshake',
      platformArea: 'Stripe Identity Verification (Professional)',
      ok: false,
      latencyMs: Date.now() - startMs,
      errorDetail: error?.message || 'Stripe Identity session error',
    })
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    )
  }
}

export async function PUT() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ verified: false, error: "Unauthorized" }, { status: 401 })

    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
    const sbAdmin = sbUrl && sbKey ? createAdminClient(sbUrl, sbKey) : supabase

    const { data: existingProf } = await sbAdmin
      .from("profiles")
      .select("role, full_name, identity_verified, is_verified, structured_skills")
      .eq("id", user.id)
      .maybeSingle()

    const alreadyVerifiedInDb = Boolean(
      existingProf?.identity_verified === true ||
        String(existingProf?.identity_verified) === "true" ||
        existingProf?.is_verified === true ||
        String(existingProf?.is_verified) === "true"
    )

    if (stripeKey) {
      const matchesCurrentUser = (s: any) =>
        Boolean(
          s &&
            (s.client_reference_id === user.id ||
              s.metadata?.userId === user.id ||
              s.metadata?.user_id === user.id)
        )
      const cookieStore = await cookies()
      const vsCookie = cookieStore.get("stripe_vs_id")?.value
      let matchedSession: any = null
      if (vsCookie && /^vs_[A-Za-z0-9]+$/.test(vsCookie)) {
        const s = await stripe.identity.verificationSessions.retrieve(vsCookie).catch(() => null)
        if (matchesCurrentUser(s) && (s?.status === "verified" || s?.status === "processing")) {
          matchedSession = s
        }
      }
      if (!matchedSession && !alreadyVerifiedInDb) {
        const list = await stripe.identity.verificationSessions.list({ limit: 15 }).catch(() => ({ data: [] as any[] }))
        matchedSession = list.data.find((s) => matchesCurrentUser(s) && (s.status === "verified" || s.status === "processing"))
      }
      if (matchedSession?.status === "verified") {
        const isEmployerRole = existingProf?.role === "employer"
        let nextStructuredSkills: any[] | null = null
        if (!isEmployerRole) {
          const submittedFullName =
            existingProf?.full_name ||
            (user.user_metadata?.full_name as string | undefined) ||
            (user.user_metadata?.name as string | undefined) ||
            null
          const nameMatch = await evaluateStripeSessionLegalNameMatch(
            stripe,
            matchedSession.id,
            submittedFullName
          )
          nextStructuredSkills = mergeLegalNameMatchIntoStructuredSkills(
            existingProf?.structured_skills,
            nameMatch.status
          )
        }
        await sbAdmin
          .from("profiles")
          .update({
            identity_verified: true,
            is_verified: true,
            ...(isEmployerRole ? {} : { is_discoverable: true }),
            ...(nextStructuredSkills ? { structured_skills: nextStructuredSkills } : {}),
          })
          .eq("id", user.id)
        return NextResponse.json({ verified: true, status: "verified" })
      }
      if (alreadyVerifiedInDb) {
        return NextResponse.json({ verified: true, status: "verified", alreadyVerified: true })
      }
      if (matchedSession?.status === "processing") {
        return NextResponse.json({ verified: false, status: "processing" })
      }
      return NextResponse.json({ verified: false })
    }

    if (alreadyVerifiedInDb) {
      return NextResponse.json({ verified: true, status: "verified", alreadyVerified: true })
    }
    return NextResponse.json({ verified: false, error: "Stripe Identity is not configured" }, { status: 503 })
  } catch (err: any) {
    return NextResponse.json({ verified: false, error: err?.message || "Verification check failed" }, { status: 500 })
  }
}
