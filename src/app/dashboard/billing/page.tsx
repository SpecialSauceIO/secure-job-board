'use client'
import { trackAdConversion } from '@/components/MarketingPixels'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import VerifyButton from '@/app/dashboard/VerifyButton'
import LegalNameRecheckModal from '@/components/LegalNameRecheckModal'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import {
  resolveCandidateTierInfo,
  activateSandboxCandidateTier,
} from '@/app/dashboard/actions'
import GiftVoucherRedeemCard from '@/components/GiftVoucherRedeemCard'

export default function CandidateBillingPage() {
  const router = useRouter()
  const [tierInfo, setTierInfo] = useState<{
    tier: 'explorer' | 'professional' | 'prestige' | 'trial' | 'free' | 'pro'
    label: string
    canApply: boolean
    appsUsed: number
    freeAppsRemaining: number
    daysRemaining: number
    trialExpired: boolean
    verifyCreditEligible?: boolean
    isEmployerScoped?: boolean
    sponsoredOrgIds?: string[]
  } | null>(null)
  const [isVerified, setIsVerified] = useState(false)
  const [legalName, setLegalName] = useState<string | null>(null)
  const [lastRecheckedAt, setLastRecheckedAt] = useState<string | null>(null)
  const [hasLegacyPortalAccess, setHasLegacyPortalAccess] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isProcessing, setIsProcessing] = useState(false)
  const [showQaControls, setShowQaControls] = useState(
    process.env.NODE_ENV === 'development'
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const isLocal =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    if (isLocal) {
      setShowQaControls(true)
    }
  }, [])
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const loadCandidateBillingState = useCallback(async () => {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.replace('/login')
      return
    }

    const [{ data: profile }, info] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single(),
      resolveCandidateTierInfo(user.id),
    ])

    if (profile?.role === 'employer') {
      router.replace('/dashboard/employer/membership')
      return
    }

    const rawSkills = Array.isArray(profile?.structured_skills)
      ? profile.structured_skills
      : []
    const metaObj =
      rawSkills.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}

    const verified = Boolean(
      profile?.identity_verified === true ||
        String(profile?.identity_verified) === 'true' ||
        profile?.is_verified === true ||
        String(profile?.is_verified) === 'true' ||
        user.user_metadata?.identity_verified === true ||
        String(user.user_metadata?.identity_verified) === 'true' ||
        user.user_metadata?.is_verified === true ||
        String(user.user_metadata?.is_verified) === 'true'
    )

    setIsVerified(verified)
    setLegalName(profile?.full_name || profile?.name || null)
    setLastRecheckedAt(
      typeof metaObj?.legal_name_recheck_completed_at === 'string'
        ? metaObj.legal_name_recheck_completed_at
        : null
    )
    setHasLegacyPortalAccess(
      Boolean(
        metaObj?.stripeSubscriptionId ||
          metaObj?.stripeCustomerId ||
          info?.tier === 'professional' ||
          info?.tier === 'prestige' ||
          info?.tier === 'pro'
      )
    )
    setTierInfo(info)
    setIsLoading(false)
  }, [router])

  useEffect(() => {
    loadCandidateBillingState()
  }, [loadCandidateBillingState])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const billingStatus = params.get('billing')
    const planParam = params.get('plan') as 'explorer' | 'professional' | 'prestige' | null
    const sessionIdParam = params.get('session_id')
    const selectParam = params.get('select')
    const messageParam = params.get('message')

    if (
      billingStatus === 'success' &&
      sessionIdParam &&
      (planParam === 'explorer' || planParam === 'professional' || planParam === 'prestige')
    ) {
      window.history.replaceState({}, '', '/dashboard/membership')
      activateSandboxCandidateTier('explorer', sessionIdParam).then((res: any) => {
        if (!res?.error) {
          trackAdConversion('Purchase', {
            value: 5,
            currency: 'USD',
            plan: 'candidate_explorer',
            role: 'candidate',
          })
        }
        if (res?.tierInfo) setTierInfo(res.tierInfo)
        setFeedback({
          type: 'success',
          text: isVerified
            ? 'Full Ecosystem Access Unlocked: Your existing Verified ID Shield is now active across every Employer and Protected Role—no second ID scan required.'
            : 'Payment Confirmed: Your one-time $5 verification pass is active. Complete your quick Stripe ID check to unlock $0/mo lifetime access.',
        })
        loadCandidateBillingState()
      })
    } else if (billingStatus === 'cancelled') {
      window.history.replaceState({}, '', '/dashboard/membership')
      setFeedback({
        type: 'error',
        text: 'Checkout was cancelled. Your account was not changed.',
      })
    } else if (messageParam) {
      window.history.replaceState({}, '', '/dashboard/membership')
      setFeedback({
        type: 'error',
        text: messageParam,
      })
    } else if (selectParam) {
      window.history.replaceState({}, '', '/dashboard/membership')
      setFeedback({
        type: 'success',
        text: 'Welcome to Special Sauce: Complete your one-time $5 Stripe ID check below to unlock $0/mo free-for-life Protected Applications and unlimited employer invitations.',
      })
    }
  }, [loadCandidateBillingState])

  const handleStripeCandidateCheckout = async () => {
    setIsProcessing(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tierId: 'explorer' }),
      })
      const data = await response.json()
      if (!response.ok || data.error) {
        setFeedback({
          type: 'error',
          text: data.error || 'Could not launch Stripe Checkout.',
        })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        setIsProcessing(false)
        return
      }
      if (data.url) {
        window.location.href = data.url
        return
      }
    } catch (err: any) {
      fetch('/api/ops-health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error_type: 'CLIENT_CHECKOUT_LAUNCH_ERROR',
          message: (err as any)?.message || 'Checkout launch failed in browser',
          url: typeof window !== 'undefined' ? window.location.pathname : '/dashboard/membership',
        }),
      }).catch(() => {})
      setFeedback({
        type: 'error',
        text: err.message || 'Network error starting Stripe Checkout.',
      })
    }
    setIsProcessing(false)
  }

  const handleOpenCustomerPortal = async () => {
    setIsProcessing(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/billing/create-portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audience: 'candidate' }),
      })
      const data = await response.json()
      if (!response.ok || data.error) {
        setFeedback({
          type: 'error',
          text: data.error || 'Could not open Stripe Billing Portal.',
        })
        setIsProcessing(false)
        return
      }
      if (data.url) {
        window.location.href = data.url
        return
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || 'Network error launching Stripe Billing Portal.',
      })
    }
    setIsProcessing(false)
  }

  const handlePlanSwitch = async (targetMode: 'explorer' | 'free') => {
    setIsProcessing(true)
    setFeedback(null)

    const res = await activateSandboxCandidateTier(targetMode)
    if (res?.error) {
      setFeedback({ type: 'error', text: res.error })
    } else if (res?.tierInfo) {
      setTierInfo(res.tierInfo)
      setIsVerified(res.tierInfo.tier !== 'free')
      setFeedback({
        type: 'success',
        text: res.message || 'Account verification state updated.',
      })
      await loadCandidateBillingState()
      router.refresh()
    }

    setIsProcessing(false)
  }

  const isEmployerScoped = Boolean(tierInfo?.isEmployerScoped)
  const isPassPaidOrVerified =
    (isVerified && !isEmployerScoped) ||
    Boolean(tierInfo?.tier && tierInfo.tier !== 'free' && !isEmployerScoped)

  return (
    <div className="max-w-5xl mx-auto py-3 space-y-6">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Membership &amp; Verification Status
          </h1>
          <p className="text-[15px] text-slate-400 mt-1 leading-relaxed">
            Verify once for $5 (or $0 via an Employer link / $5 Career Gift code) and enjoy $0/mo lifetime access with equal merit-based visibility.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {hasLegacyPortalAccess && (
            <button
              type="button"
              onClick={handleOpenCustomerPortal}
              disabled={isProcessing}
              className="px-4 py-2.5 rounded-lg border border-sky-500/30 bg-sky-500/[0.12] text-sky-300 text-[13px] font-semibold hover:bg-sky-500/20 transition-colors cursor-pointer disabled:opacity-50"
            >
              Billing Receipts &amp; Portal ↗
            </button>
          )}
          <Link
            href="/dashboard/profile"
            className="px-4 py-2.5 rounded-lg border border-slate-700 bg-[#0f172a] text-slate-200 text-[13px] font-semibold hover:border-slate-600 hover:text-white transition-colors"
          >
            My Profile
          </Link>
          <Link
            href="/dashboard/roles"
            className="px-4 py-2.5 rounded-lg bg-[#0077D4] text-white text-[13px] font-semibold hover:bg-sky-500 transition-colors"
          >
            Browse Open Roles →
          </Link>
        </div>
      </header>

      {/* Top KPI Rail Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 ${isVerified ? 'ss-rail-emerald' : 'ss-rail-amber'}`}>
          <span className="text-[13px] font-medium text-slate-400 block">
            Identity Status
          </span>
          <div className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-white mt-1">
            {isLoading ? '—' : isVerified ? 'Verified' : 'Pending'}
          </div>
          <p className="text-[13px] text-slate-400 mt-1">
            {isVerified && isEmployerScoped
              ? 'Employer-Sponsored · $5 unlocks full ecosystem'
              : isVerified
              ? 'Stripe Government ID Shield active'
              : 'One-time $5 Stripe ID check required'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5">
          <span className="text-[13px] font-medium text-slate-400 block">
            Monthly Plan Cost
          </span>
          <div className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-emerald-300 mt-1">
            $0<span className="text-[14px] font-sans font-normal text-slate-400">/mo</span>
          </div>
          <p className="text-[13px] text-slate-400 mt-1">
            Free for life — zero recurring fees
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5">
          <span className="text-[13px] font-medium text-slate-400 block">
            Protected Applications
          </span>
          <div className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-sky-300 mt-1">
            Unlimited
          </div>
          <p className="text-[13px] text-slate-400 mt-1">
            40%+ TrueFit™ floor · equal directory placement
          </p>
        </div>
      </div>

      {/* Employer-Application-Scoped Unlock Callout (Already ID-Verified, Zero Second ID Scan) */}
      {!isLoading && isVerified && isEmployerScoped && (
        <div className="p-6 rounded-xl border border-slate-800 ss-rail-sky bg-[#0f172a] text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="ss-pill-emerald">
              Identity Already Verified · Employer-Scoped
            </span>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              Unlock Full Ecosystem Access for $5 — No Second ID Scan Required
            </h2>
            <p className="text-[15px] text-slate-300 max-w-2xl leading-relaxed">
              Your identity is already verified. Unlock full ecosystem access to every Employer and Protected Role for a one-time $5 activation (or redeem a $5 Career Gift code)—no second ID scan required.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleStripeCandidateCheckout}
              className="px-5 py-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[14px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? 'Opening Stripe...' : 'Unlock Full Ecosystem ($5) →'}
            </button>
          </div>
        </div>
      )}

      {/* Step 2 Verification Callout for Paid-Not-Yet-ID-Checked Professionals */}
      {!isLoading && isPassPaidOrVerified && !isVerified && (
        <div className="p-6 rounded-xl border border-slate-800 ss-rail-amber bg-[#0f172a] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="ss-pill-amber">
              Final Step · Quick Photo ID Check
            </span>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              Complete Your One-Time Stripe ID Check to Go Live
            </h2>
            <p className="text-[15px] text-slate-300 max-w-2xl leading-relaxed">
              Your one-time verification pass is active! Complete your 60-second photo ID check to earn your Verified Shield, appear in Employer Search, and submit unlimited 40%+ TrueFit™ Protected Applications at $0/mo for life.
            </p>
          </div>
          <div className="shrink-0">
            <VerifyButton />
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-[14px] font-semibold border break-words [overflow-wrap:anywhere] ${
            feedback.type === 'error'
              ? 'bg-rose-500/[0.12] text-rose-200 border-rose-500/30'
              : 'bg-emerald-500/[0.12] text-emerald-200 border-emerald-500/30'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Unified Free-for-Life Verified Professional Panel */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-7 space-y-6">
        {/* Top Status Banner */}
        <div className="rounded-xl bg-[#0b1220] text-white p-5 sm:p-6 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ss-pill-sky">
                Verified Professional · $5 Once, Free for Life
              </span>
              {isVerified ? (
                <span className="ss-pill-emerald">✓ ID Verified</span>
              ) : (
                <Link href="/dashboard" className="ss-pill-amber hover:underline">
                  ID Check Pending →
                </Link>
              )}
            </div>

            <h2 className="text-xl font-semibold tracking-tight text-white">
              Equal Merit-Based Access — $0/mo Forever
            </h2>

            <p className="text-[15px] text-slate-300 leading-relaxed">
              Every verified Professional gets unlimited 40%+ TrueFit™ Protected Applications, equal merit-based Talent Directory visibility with zero paid spotlight boosting, and unlimited inbound Employer invitations—with zero monthly subscription fees.
            </p>
          </div>

          {/* Live Status Box */}
          <div className="bg-[#0f172a] border border-slate-800 rounded-xl p-4 sm:p-5 shrink-0 w-full lg:w-auto lg:min-w-[260px] space-y-1.5">
            <span className="text-[13px] font-medium text-slate-400 block">
              Current Status
            </span>
            {isLoading ? (
              <div className="h-6 w-40 bg-slate-800 rounded animate-pulse" />
            ) : isVerified && isEmployerScoped ? (
              <>
                <div className="text-base font-semibold text-sky-300">
                  ID Verified (Employer-Scoped)
                </div>
                <p className="text-[13px] text-slate-300">
                  Unlock all Employers for $5 once (no second ID scan)
                </p>
              </>
            ) : isVerified ? (
              <>
                <div className="text-base font-semibold text-emerald-300">
                  Verified Professional ($0/mo)
                </div>
                <p className="text-[13px] text-slate-200">
                  ✓ Unlimited 40%+ Protected Applications
                </p>
                <p className="text-[13px] text-slate-300">
                  ✓ Unlimited Employer Invitations
                </p>
              </>
            ) : isPassPaidOrVerified ? (
              <>
                <div className="text-base font-semibold text-amber-300">
                  $5 Pass Paid · ID Check Pending
                </div>
                <p className="text-[13px] text-slate-300">
                  Complete your Stripe ID check above to go live
                </p>
              </>
            ) : (
              <>
                <div className="text-base font-semibold text-amber-300">
                  Unverified Account
                </div>
                <p className="text-[13px] text-slate-300">
                  Verify once for $5 (or redeem a $5 Career Gift)
                </p>
              </>
            )}
          </div>
        </div>

        {/* $5 Career Gift Voucher Redemption (Unverified or Employer-Scoped Professionals Only) */}
        {!isLoading && (!isVerified || isEmployerScoped) && !isPassPaidOrVerified && (
          <GiftVoucherRedeemCard
            onRedeemed={() => {
              loadCandidateBillingState()
              router.refresh()
            }}
          />
        )}

        {/* Single Unified Free-for-Life Card */}
        <div className="rounded-xl border border-slate-800 ss-rail-sky bg-[#0b1220] text-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ss-pill-sky">
                $5 One-Time Verification · $0/mo Forever
              </span>
            </div>

            <div>
              <h3 className="text-xl font-semibold text-white">
                Verified Professional — $0/mo Free for Life
              </h3>
              <p className="text-[15px] text-slate-300 mt-1.5 leading-relaxed">
                No monthly subscriptions, no application caps, and no pay-to-rank spotlight tiers.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[14px] text-slate-200 pt-3 border-t border-slate-800">
              <li className="text-emerald-300 font-medium">✓ Real-Person Stripe ID Shield</li>
              <li>✓ Unlimited 40%+ TrueFit™ Applications</li>
              <li>✓ Equal Merit-Based Search Placement</li>
              <li>✓ Unlimited Inbound Invitations &amp; Chat</li>
            </ul>
          </div>

          <div className="shrink-0 w-full lg:w-64">
            {isVerified && !isEmployerScoped ? (
              <div className="w-full py-3 px-4 rounded-lg bg-emerald-500/[0.12] text-emerald-300 text-[13px] font-semibold text-center">
                ✓ Verified Professional Active ($0/mo Forever)
              </div>
            ) : isVerified && isEmployerScoped ? (
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleStripeCandidateCheckout}
                className="w-full py-3 px-5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[14px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isProcessing
                  ? 'Opening Stripe...'
                  : 'Unlock Full Ecosystem ($5) →'}
              </button>
            ) : isPassPaidOrVerified ? (
              <div className="flex justify-center">
                <VerifyButton />
              </div>
            ) : (
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleStripeCandidateCheckout}
                className="w-full py-3 px-5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[14px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isProcessing
                  ? 'Opening Stripe...'
                  : 'Verify Once ($5) · Free for Life →'}
              </button>
            )}
          </div>
        </div>

        {/* Dedicated Legal Name Change ID Recheck Card (Visible for Verified Professionals) */}
        {isVerified && (
          <LegalNameRecheckModal
            currentLegalName={legalName}
            returnPath="/dashboard/membership"
            variant="card"
            lastRecheckedAt={lastRecheckedAt}
          />
        )}

        {/* Fine Print */}
        <p className="text-[13px] text-slate-400 leading-relaxed pt-3 border-t border-slate-800">
          One-time $5 identity verification unlocks free-for-life application access under your verified legal name. Updating your legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.
        </p>
      </div>

      {/* QA Stress-Testing Bar (Local Only) */}
      {showQaControls && (
        <div className="bg-[#0b1220] rounded-xl border border-slate-800 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400 block">
                QA Controls (Local Only)
              </span>
              <p className="text-[13px] text-slate-400 mt-0.5">
                Toggle between Unverified Account and Verified Professional ($0/mo Free for Life).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('free')}
                className={`px-3.5 py-2 rounded-lg border text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  !isPassPaidOrVerified
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-[#0f172a] border-slate-700 text-slate-200 hover:border-rose-500/50 hover:text-rose-300'
                }`}
              >
                0. Reset (Unverified)
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('explorer')}
                className={`px-3.5 py-2 rounded-lg border text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  isPassPaidOrVerified
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-[#0f172a] border-slate-700 text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300'
                }`}
              >
                1. Verified Professional ($0/mo Free for Life)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
