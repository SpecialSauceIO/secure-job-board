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
import { isPaidEmployerWorkspaceTier } from '@/lib/employer-billing'
import {
  checkAndRecordStripeIdentityCircuitBreaker,
  recordHandshakeTelemetry,
} from '@/lib/security-telemetry'
import {
  evaluateStripeSessionLegalNameMatch,
  extractVerifiedLegalNameFromStripeSession,
  mergeLegalNameMatchIntoStructuredSkills,
} from '@/lib/legal-name-match'
import { sendIdentityVerifiedEmail } from '@/lib/lifecycle-emails'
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
        isPaidEmployerWorkspaceTier(subTier) ||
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
    const purpose = String(body?.purpose || '').trim().toLowerCase()
    const isLegalNameRecheck = !isEmployer && purpose === 'legal_name_recheck'
    const recheckCheckoutSessionIdInput =
      typeof body?.checkoutSessionId === 'string' ? body.checkoutSessionId.trim() : ''
    let confirmedRecheckCheckoutId = ''

    const sbUrlTop = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
    const sbKeyTop = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    const sbAdminTop = sbUrlTop && sbKeyTop ? createSupabaseAdminClient(sbUrlTop, sbKeyTop) : supabase

    if (isLegalNameRecheck) {
      const rawSkills = Array.isArray(profile?.structured_skills) ? profile.structured_skills : []
      const existingMeta =
        rawSkills.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}
      const completedCheckoutIds: string[] = Array.isArray(
        existingMeta.legal_name_recheck_completed_checkout_ids
      )
        ? existingMeta.legal_name_recheck_completed_checkout_ids.map(String)
        : []

      let activePaidSessionId = String(existingMeta.legal_name_recheck_paid_session_id || '').trim()
      let attemptsUsed = Number(existingMeta.legal_name_recheck_attempts_used || 0)

      // If caller passed a fresh checkoutSessionId from Stripe redirect, verify it directly with Stripe
      if (
        recheckCheckoutSessionIdInput &&
        /^cs_(test|live)_[A-Za-z0-9_]+$/.test(recheckCheckoutSessionIdInput) &&
        !completedCheckoutIds.includes(recheckCheckoutSessionIdInput) &&
        activePaidSessionId !== recheckCheckoutSessionIdInput
      ) {
        const stripeBillingKey = process.env.STRIPE_SECRET_KEY || stripeKey
        const billingStripe = new Stripe(stripeBillingKey, {
          apiVersion: '2026-09-30.endive' as any,
        })
        const cs = await billingStripe.checkout.sessions
          .retrieve(recheckCheckoutSessionIdInput)
          .catch(() => null)
        const csMatchesUser =
          cs &&
          (cs.client_reference_id === user.id || cs.metadata?.userId === user.id) &&
          cs.metadata?.purpose === 'legal_name_recheck' &&
          (cs.payment_status === 'paid' || cs.payment_status === 'no_payment_required')
        if (csMatchesUser) {
          activePaidSessionId = cs.id
          attemptsUsed = 0
        }
      }

      if (!activePaidSessionId || completedCheckoutIds.includes(activePaidSessionId)) {
        return NextResponse.json(
          {
            error:
              'A confirmed $5 Legal Name Change Recheck payment is required before launching a new government ID check.',
          },
          { status: 403 }
        )
      }

      if (attemptsUsed >= 2) {
        return NextResponse.json(
          {
            error:
              'Maximum retry attempts (2) reached for this $5 Legal Name Recheck session. Please complete your existing Stripe Identity link or contact Support.',
          },
          { status: 403 }
        )
      }

      confirmedRecheckCheckoutId = activePaidSessionId
      effectiveTier = effectiveTier === 'free' ? 'explorer' : effectiveTier

      // Persist incremented attempt count before launching Stripe Identity
      const filteredSkills = rawSkills.filter(
        (s: any) => !(s && typeof s === 'object' && s._ss_meta === true)
      )
      await sbAdminTop
        .from('profiles')
        .update({
          structured_skills: [
            ...filteredSkills,
            {
              ...existingMeta,
              _ss_meta: true,
              legal_name_recheck_paid_session_id: activePaidSessionId,
              legal_name_recheck_paid_at:
                existingMeta.legal_name_recheck_paid_at || new Date().toISOString(),
              legal_name_recheck_attempts_used: attemptsUsed + 1,
              legal_name_recheck_status: 'identity_launched',
            },
          ],
        })
        .eq('id', user.id)
    }

    const bridgeToken = typeof body?.bridgeToken === 'string' ? body.bridgeToken.trim() : ''
    let sponsoredByOrgId = ''
    let sponsoredJobId = ''

    if (!isEmployer && !isVerified && bridgeToken.startsWith('ss_inv_')) {
      const target = await resolveActiveEmployerTalentShieldTarget(bridgeToken)
      if (!target.active || !target.organizationId || !target.jobId || !target.mode) {
        return NextResponse.json(
          { error: 'This Role Application Link is no longer active.' },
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
                'Your resume has been routed to the hiring team for manual review prior to identity verification. You can also join SpecialSauce.io directly with a one-time $5 ID check ($0/mo free for life).',
            },
            { status: 403 }
          )
        }
        if (!bridgeTrueFit.passed) {
          return NextResponse.json(
            {
              error:
                bridgeGateMode === 'advisory_score_verify'
                  ? 'Please upload your resume for a quick TrueFit™ advisory check on this Role Application page before starting Employer-Sponsored ID Verification.'
                  : 'Please complete your 40%+ TrueFit™ alignment check on this Role Application page before starting Employer-Sponsored ID Verification.',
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
          ['employer_base', 'starter', 'growth', 'enterprise'].includes(String(orgObj?.subscription_tier || '').toLowerCase())) ||
        isFoundingLaunchSponsor
      const jobCapAvailable = target.jobId
        ? Boolean(gateJobRow?.is_active !== false && getJobSponsoredVerificationStatus(gateJobRow).hardCapRemaining > 0)
        : getEmployerSponsoredVerificationBalance(orgObj).totalAvailable > 0
      if (!isSponsorActive || !jobCapAvailable) {
        return NextResponse.json(
          { error: 'New identity-verified submissions for this opening are temporarily paused while the hiring team updates role capacity.' },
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
      isLegalNameRecheck,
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
          return `${origin}/apply/${encodeURIComponent(bridgeToken)}?identity=complete`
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
          ...(isLegalNameRecheck
            ? {
                purpose: 'legal_name_recheck',
                recheckCheckoutSessionId: confirmedRecheckCheckoutId,
              }
            : {}),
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
        const isRecheckSession =
          !isEmployerRole &&
          String(matchedSession?.metadata?.purpose || "").toLowerCase() === "legal_name_recheck"

        if (isRecheckSession) {
          const verifiedLegalName = await extractVerifiedLegalNameFromStripeSession(
            stripe,
            matchedSession.id
          )
          const rawSkills = Array.isArray(existingProf?.structured_skills)
            ? existingProf.structured_skills
            : []
          const existingMeta =
            rawSkills.find((s: any) => s && typeof s === "object" && s._ss_meta === true) || {}
          const filteredSkills = rawSkills.filter(
            (s: any) => !(s && typeof s === "object" && s._ss_meta === true)
          )
          const prevCompletedIds: string[] = Array.isArray(
            existingMeta.legal_name_recheck_completed_checkout_ids
          )
            ? existingMeta.legal_name_recheck_completed_checkout_ids.map(String)
            : []
          const completedCheckoutId = String(
            matchedSession?.metadata?.recheckCheckoutSessionId ||
              existingMeta.legal_name_recheck_paid_session_id ||
              ""
          ).trim()
          const nextCompletedIds =
            completedCheckoutId && !prevCompletedIds.includes(completedCheckoutId)
              ? [...prevCompletedIds, completedCheckoutId].slice(-10)
              : prevCompletedIds
          const nowIso = new Date().toISOString()

          const updatedSkills = [
            ...filteredSkills,
            {
              ...existingMeta,
              _ss_meta: true,
              legal_name_match_status: "exact_match",
              legal_name_match_checked_at: nowIso,
              legal_name_recheck_status: "completed",
              legal_name_recheck_completed_at: nowIso,
              legal_name_recheck_last_session_id: matchedSession.id,
              legal_name_recheck_paid_session_id: null,
              legal_name_recheck_attempts_used: 0,
              legal_name_recheck_completed_checkout_ids: nextCompletedIds,
            },
          ]

          await sbAdmin
            .from("profiles")
            .update({
              identity_verified: true,
              is_verified: true,
              is_discoverable: true,
              ...(verifiedLegalName ? { full_name: verifiedLegalName } : {}),
              structured_skills: updatedSkills,
            })
            .eq("id", user.id)

          if (verifiedLegalName) {
            try {
              await sbAdmin.auth.admin.updateUserById(user.id, {
                user_metadata: {
                  ...(user.user_metadata || {}),
                  full_name: verifiedLegalName,
                },
              })
            } catch {}
          }

          if (user.email) {
            await sendIdentityVerifiedEmail({
              email: user.email,
              verificationSessionId: matchedSession.id,
              variant: 'professional_legal_name_recheck',
              fullName: verifiedLegalName || existingProf?.full_name || null,
            })
          }

          return NextResponse.json({
            verified: true,
            status: "verified",
            recheckApplied: true,
            updatedLegalName: verifiedLegalName || existingProf?.full_name || null,
          })
        }

        let nextStructuredSkills: any[] | null = null
        let isEmployerScopedBridge = false
        if (!isEmployerRole) {
          const sponsoredByOrgIdMeta = String(matchedSession?.metadata?.sponsoredByOrgId || '').trim()
          let baseSkills = Array.isArray(existingProf?.structured_skills)
            ? existingProf.structured_skills
            : []
          if (sponsoredByOrgIdMeta) {
            const existingMeta =
              baseSkills.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}
            const filteredBase = baseSkills.filter(
              (s: any) => !(s && typeof s === 'object' && s._ss_meta === true)
            )
            const alreadyFullEcosystem = Boolean(
              existingMeta.ecosystemActivated === true ||
                existingMeta.ecosystemScope === 'full' ||
                existingMeta.gift_voucher_code ||
                existingMeta.stripeSubscriptionId ||
                ['professional', 'prestige', 'pro'].includes(String(existingMeta.plan || '').toLowerCase())
            )
            const prevOrgIds = Array.isArray(existingMeta.sponsoredOrgIds)
              ? existingMeta.sponsoredOrgIds.map(String)
              : []
            isEmployerScopedBridge = !alreadyFullEcosystem
            baseSkills = [
              ...filteredBase,
              {
                ...existingMeta,
                _ss_meta: true,
                plan: existingMeta.plan || 'explorer',
                verifiedExplorerPaid: alreadyFullEcosystem,
                ecosystemScope: alreadyFullEcosystem ? 'full' : 'employer_scoped',
                ecosystemActivated: alreadyFullEcosystem,
                directoryVisibility: alreadyFullEcosystem
                  ? existingMeta.directoryVisibility || 'open_to_employers'
                  : 'this_application_only',
                sponsoredByOrgId: sponsoredByOrgIdMeta,
                sponsoredOrgIds: Array.from(new Set([...prevOrgIds, sponsoredByOrgIdMeta])),
              },
            ]
          }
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
            baseSkills,
            nameMatch.status
          )
        }
        await sbAdmin
          .from("profiles")
          .update({
            identity_verified: true,
            is_verified: true,
            ...(isEmployerRole ? {} : { is_discoverable: !isEmployerScopedBridge }),
            ...(nextStructuredSkills ? { structured_skills: nextStructuredSkills } : {}),
          })
          .eq("id", user.id)

        let employerOrgName: string | null = null
        if (isEmployerRole) {
          const { data: memRow } = await sbAdmin
            .from("organization_members")
            .select("organization_id")
            .eq("user_id", user.id)
            .limit(1)
            .maybeSingle()
          if (memRow?.organization_id) {
            const { data: orgRow } = await sbAdmin
              .from("organizations")
              .select("name")
              .eq("id", memRow.organization_id)
              .maybeSingle()
            if (orgRow?.name) employerOrgName = orgRow.name
          }
        }
        if (user.email) {
          await sendIdentityVerifiedEmail({
            email: user.email,
            verificationSessionId: matchedSession.id,
            variant: isEmployerRole
              ? 'employer_admin'
              : isEmployerScopedBridge
              ? 'professional_employer_scoped'
              : 'professional_full',
            fullName: existingProf?.full_name || null,
            organizationName: employerOrgName,
          })
        }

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
