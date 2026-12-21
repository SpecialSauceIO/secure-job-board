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
    <div className="max-w-5xl mx-auto py-3 space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Membership &amp; Verification Status
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Verify once for $5 (or redeem a $5 Career Gift code) and enjoy $0/mo lifetime access with equal merit-based visibility.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {hasLegacyPortalAccess && (
            <button
              type="button"
              onClick={handleOpenCustomerPortal}
              disabled={isProcessing}
              className="px-4 py-2.5 rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/80 dark:bg-sky-950/40 text-sky-950 dark:text-sky-200 text-xs font-extrabold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Billing Receipts &amp; Portal ↗
            </button>
          )}
          <Link
            href="/dashboard/profile"
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-extrabold hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-sky-400 dark:hover:border-sky-500/50 transition-colors"
          >
            My Profile
          </Link>
          <Link
            href="/dashboard/roles"
            className="px-4 py-2.5 rounded-xl bg-[#0077D4] text-white text-xs font-extrabold hover:bg-sky-600 transition-colors shadow-sm"
          >
            Browse Open Roles →
          </Link>
        </div>
      </header>

      {/* Employer-Application-Scoped Unlock Callout (Already ID-Verified, Zero Second ID Scan) */}
      {!isLoading && isVerified && isEmployerScoped && (
        <div className="p-6 rounded-2xl border border-sky-500/50 bg-[#0b1220] text-white shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              🛡️ Identity Already Verified · Employer-Scoped
            </div>
            <h2 className="text-base sm:text-lg font-black text-white">
              Unlock Full Ecosystem Access for $5 — No Second ID Scan Required
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Your identity is already verified. Unlock full ecosystem access to every Employer and Protected Role for a one-time $5 activation (or redeem a $5 Career Gift code)—no second ID scan required.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleStripeCandidateCheckout}
              className="px-5 py-3 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs sm:text-sm font-black transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? 'Opening Stripe...' : 'Unlock Full Ecosystem ($5) →'}
            </button>
          </div>
        </div>
      )}

      {/* Step 2 Verification Callout for Paid-Not-Yet-ID-Checked Professionals */}
      {!isLoading && isPassPaidOrVerified && !isVerified && (
        <div className="p-6 rounded-2xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/35 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200 text-[11px] font-black uppercase tracking-wider">
              🛡️ Final Step • Quick Photo ID Check
            </div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Complete Your 1-Time Stripe ID Check to Go Live
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-amber-200/90 max-w-2xl leading-relaxed">
              Your one-time verification pass is active! Complete your 60-second photo ID check to earn your Verified Shield, appear in Employer Search, and submit uncapped 40%+ TrueFit™ Protected Applications at $0/mo for life.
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
          className={`p-4 rounded-2xl text-xs font-extrabold border break-words [overflow-wrap:anywhere] ${
            feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-500/40'
              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Unified Free-for-Life Verified Professional Card */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 sm:p-8 shadow-sm space-y-6">
        {/* Top Status Banner */}
        <div className="rounded-2xl bg-slate-900 dark:bg-[#0b1220] text-white p-5 sm:p-7 border border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
              <span className="text-sky-300">
                🛡️ Verified Professional • $5 Once, Free for Life
              </span>
              <span className="text-slate-600">•</span>
              {isVerified ? (
                <span className="text-emerald-400">✓ ID Verified</span>
              ) : (
                <Link href="/dashboard" className="text-amber-400 hover:underline">
                  ID Check Pending →
                </Link>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Equal Merit-Based Access — $0/mo Forever
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Every verified Professional gets uncapped 40%+ TrueFit™ Protected Applications, equal merit-based Talent Directory visibility with zero paid spotlight boosting, and unlimited inbound Employer invitations—with zero monthly subscription fees.
            </p>
          </div>

          {/* Live Status Box */}
          <div className="bg-slate-800/80 dark:bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4 sm:p-5 shrink-0 w-full lg:w-auto lg:min-w-[260px] space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
              Current Status
            </span>
            {isLoading ? (
              <div className="h-6 w-40 bg-slate-700 rounded animate-pulse" />
            ) : isVerified && isEmployerScoped ? (
              <>
                <div className="text-base font-black text-sky-300">
                  ID Verified (Employer-Scoped)
                </div>
                <p className="text-xs text-slate-300">
                  Unlock all Employers for $5 once (no second ID scan)
                </p>
              </>
            ) : isVerified ? (
              <>
                <div className="text-base font-black text-emerald-300">
                  Verified Professional ($0/mo)
                </div>
                <p className="text-xs text-slate-200 font-semibold">
                  ✓ Uncapped 40%+ Protected Applications
                </p>
                <p className="text-xs text-slate-300">
                  ✓ Unlimited Employer Invitations
                </p>
              </>
            ) : isPassPaidOrVerified ? (
              <>
                <div className="text-base font-black text-amber-300">
                  $5 Pass Paid · ID Check Pending
                </div>
                <p className="text-xs text-slate-300">
                  Complete your Stripe ID check above to go live
                </p>
              </>
            ) : (
              <>
                <div className="text-base font-black text-amber-300">
                  Unverified Account
                </div>
                <p className="text-xs text-slate-300">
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
        <div className="rounded-2xl border-2 border-[#0077D4] bg-[#0f172a] text-white p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[11px] font-extrabold uppercase tracking-wider">
                $5 One-Time Verification · $0/mo Forever
              </span>
            </div>

            <div>
              <h3 className="text-xl sm:text-2xl font-black text-white">
                Verified Professional — $0/mo Free for Life
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                No monthly subscriptions, no application caps, and no pay-to-rank spotlight tiers.
              </p>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-slate-200 pt-2 border-t border-slate-800">
              <li className="text-emerald-300 font-semibold">✓ Real-Person Stripe ID Shield</li>
              <li>✓ Uncapped 40%+ TrueFit™ Applications</li>
              <li>✓ Equal Merit-Based Search Placement</li>
              <li>✓ Unlimited Inbound Invitations &amp; Chat</li>
            </ul>
          </div>

          <div className="shrink-0 w-full lg:w-64">
            {isVerified && !isEmployerScoped ? (
              <div className="w-full py-3 px-4 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-extrabold text-center">
                ✓ Verified Professional Active ($0/mo Forever)
              </div>
            ) : isVerified && isEmployerScoped ? (
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleStripeCandidateCheckout}
                className="w-full py-3.5 px-5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs sm:text-sm font-black transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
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
                className="w-full py-3.5 px-5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs sm:text-sm font-black transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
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
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
          One-time $5 identity verification unlocks free-for-life application access under your verified legal name. Updating your legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.
        </p>
      </div>

      {/* QA Stress-Testing Bar (Local Only) */}
      {showQaControls && (
        <div className="bg-slate-100 dark:bg-[#0b1220] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                🧪 QA Controls (Local Only)
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Toggle between Unverified Account and Verified Professional ($0/mo Free for Life).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('free')}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  !isPassPaidOrVerified
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300'
                }`}
              >
                0. Reset (Unverified)
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('explorer')}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  isPassPaidOrVerified
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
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
