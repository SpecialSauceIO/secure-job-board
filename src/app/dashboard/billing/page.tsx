'use client'
import { trackAdConversion } from '@/components/MarketingPixels'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import VerifyButton from '@/app/dashboard/VerifyButton'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import {
  resolveCandidateTierInfo,
  activateSandboxCandidateTier,
} from '@/app/dashboard/actions'
import InstitutionalCodeRedeemCard from '@/components/InstitutionalCodeRedeemCard'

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
  } | null>(null)
  const [isVerified, setIsVerified] = useState(false)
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

    if (profile?.role !== 'candidate' && profile?.role !== 'employer') {
      router.replace('/dashboard/partner')
      return
    }

    const hasActivePaidOrTrialTier =
      Boolean(info?.tier) && info.tier !== 'free'
    const verified =
      hasActivePaidOrTrialTier &&
      Boolean(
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
    const selectParam = params.get('select') as 'explorer' | 'professional' | 'prestige' | null
      const messageParam = params.get('message')
    if (
      billingStatus === 'success' &&
      sessionIdParam &&
      (planParam === 'explorer' || planParam === 'professional' || planParam === 'prestige')
    ) {
      window.history.replaceState({}, '', '/dashboard/membership')
      activateSandboxCandidateTier(planParam, sessionIdParam).then((res: any) => {
        if (!res?.error) {
          const priceMap = { explorer: 5, professional: 12, prestige: 19 }
          trackAdConversion('Purchase', {
            value: priceMap[planParam] || 5,
            currency: 'USD',
            plan: `candidate_${planParam}`,
            role: 'candidate',
          })
        }
        if (res?.tierInfo) setTierInfo(res.tierInfo)
        const planTitle =
          planParam === 'prestige'
            ? 'Prestige ($19/mo)'
            : planParam === 'explorer'
            ? 'Explorer ($5 One-Time · $0/mo Forever)'
            : 'Professional ($12/mo)'
        setFeedback({
          type: 'success',
          text: `Payment Confirmed: Your ${planTitle} plan is active. Complete your quick Stripe ID check to go live in Employer Search.`,
        })
        loadCandidateBillingState()
      })
    } else if (billingStatus === 'cancelled') {
      window.history.replaceState({}, '', '/dashboard/membership')
      setFeedback({
        type: 'error',
        text: 'Checkout was cancelled. Your plan was not changed.',
      })
    } else if (messageParam) {
        window.history.replaceState({}, '', '/dashboard/membership')
        setFeedback({
          type: 'error',
          text: messageParam,
        })
      } else if (
        selectParam === 'explorer' ||
      selectParam === 'professional' ||
      selectParam === 'prestige'
    ) {
      window.history.replaceState({}, '', '/dashboard/membership')
      setFeedback({
        type: 'success',
        text:
          selectParam === 'prestige'
            ? 'Welcome to Special Sauce: Activate Prestige ($19/mo) below to unlock ID verification, unlimited applications, and priority placement.'
            : selectParam === 'professional'
            ? 'Welcome to Special Sauce: Activate Professional ($12/mo) below to unlock ID verification and 15 monthly applications.'
            : 'Welcome to Special Sauce: Complete your $5 Explorer Pass below to unlock lifetime ID verification and $0/mo employer invitations forever.',
      })
    }
  }, [loadCandidateBillingState])

  const handleStripeCandidateCheckout = async (
    targetPlan: 'explorer' | 'professional' | 'prestige'
  ) => {
    setIsProcessing(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tierId: targetPlan }),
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
          url: typeof window !== 'undefined' ? window.location.pathname : '/onboarding',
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

  const handlePlanSwitch = async (
    targetMode: 'explorer' | 'professional' | 'prestige' | 'free',
    resetCredit?: boolean
  ) => {
    setIsProcessing(true)
    setFeedback(null)

    if (resetCredit && targetMode === 'explorer') {
      await activateSandboxCandidateTier('free')
    }
    const res = await activateSandboxCandidateTier(targetMode)
    if (res?.error) {
      setFeedback({ type: 'error', text: res.error })
    } else if (res?.tierInfo) {
      setTierInfo(res.tierInfo)
      setIsVerified(res.tierInfo.tier !== 'free')
      setFeedback({
        type: 'success',
        text: res.message || 'Membership plan updated.',
      })
      await loadCandidateBillingState()
      router.refresh()
    }

    setIsProcessing(false)
  }

  const normalizedTier =
    tierInfo?.tier === 'pro'
      ? 'prestige'
      : tierInfo?.tier === 'trial'
      ? 'professional'
      : tierInfo?.tier || 'free'

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-8">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Membership &amp; Plan Settings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Start with Explorer ($5 once, $0/mo forever) for employer invitations, or upgrade anytime to apply to roles directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {normalizedTier !== 'free' && (
            <button
              type="button"
              onClick={handleOpenCustomerPortal}
              disabled={isProcessing}
              className="px-4 py-2.5 rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/80 dark:bg-sky-950/40 text-sky-950 dark:text-sky-200 text-xs font-extrabold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Manage Subscription &amp; Invoices ↗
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

      {/* Step 2 Verification Callout for Subscribed Professionals */}
      {!isLoading && normalizedTier !== 'free' && !isVerified && (
        <div className="p-6 rounded-2xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/35 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200 text-[11px] font-black uppercase tracking-wider">
              🛡️ Final Step • Quick Photo ID Check
            </div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
              Complete Your 1-Time Stripe ID Check to Go Live
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-amber-200/90 max-w-2xl leading-relaxed">
              Your <strong>{tierInfo?.label}</strong> plan is active! Complete your 60-second photo ID check to earn your Verified Shield, appear in Employer Search, and connect with hiring teams.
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

      {/* Plan Cards Container */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 sm:p-8 shadow-sm space-y-8">
        {/* Top Status Banner */}
        <div className="rounded-2xl bg-slate-900 dark:bg-[#0b1220] text-white p-4 sm:p-7 border border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
              <span className="text-sky-300">
                🛡️ Verified Professionals • $0/Mo Forever Explorer Vault
              </span>
              <span className="text-slate-600">•</span>
              {(isVerified || normalizedTier === 'explorer' || normalizedTier === 'professional' || normalizedTier === 'prestige') ? (
                <span className="text-emerald-400">✓ ID Verified</span>
              ) : (
                <Link
                  href="/dashboard"
                  className="text-amber-400 hover:underline"
                >
                  ID Check Pending →
                </Link>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Match Free at $0/mo in Explorer or Upgrade to Apply
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Stay in Explorer at $0/mo forever with your Verified Shield, anonymous Employer Search visibility, free TrueFit Score™ match previews, and unlimited inbound employer invitations—and subscribe only when you&apos;re ready to submit Protected Applications.
            </p>
            {(tierInfo as any)?.isInstitutionalSponsored && (
              <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs text-sky-200">
                <span className="font-extrabold text-sky-300">
                  Sponsored by {(tierInfo as any)?.sponsoredOrgName}
                </span>
                <span>•</span>
                <span>
                  {(tierInfo as any)?.sponsoredDaysRemaining ?? 0} days remaining before automatic transition to $0/mo Explorer (Verified Shield stays active)
                </span>
              </div>
            )}
          </div>

          {/* Live Status Box */}
          <div className="bg-slate-800/80 dark:bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4 sm:p-5 shrink-0 w-full lg:w-auto lg:min-w-[260px] space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
              Current Plan
            </span>
            {isLoading ? (
              <div className="h-6 w-40 bg-slate-700 rounded animate-pulse" />
            ) : (
              <>
                <div className="text-base font-black text-amber-300">
                      {tierInfo?.label && tierInfo.label !== '—'
                        ? tierInfo.label
                        : normalizedTier === 'explorer' || isVerified
                        ? 'Explorer ($0/mo)'
                        : '—'}
                    </div>
                {normalizedTier === 'professional' && (
                  <p className="text-xs text-slate-300">
                    <strong className="text-white">
                      {tierInfo?.freeAppsRemaining} of 15
                    </strong>{' '}
                    monthly applications remaining
                  </p>
                )}
                {normalizedTier === 'prestige' && (
                  <p className="text-xs text-emerald-400 font-bold">
                    ✓ Unlimited Applications &amp; Priority Placement
                  </p>
                )}
                {normalizedTier === 'explorer' && (
                  <p className="text-xs text-emerald-300 font-bold">
                    ✓ Explorer ($0/mo Forever) • Unlimited Invitations
                  </p>
                )}
                {normalizedTier === 'free' && (
                  <p className="text-xs text-slate-300">
                    Select a plan below to unlock ID verification
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Collapsed Campus / Workforce Partner Code Disclosure */}
        {!(tierInfo as any)?.isInstitutionalSponsored && normalizedTier !== 'prestige' && (
          <InstitutionalCodeRedeemCard
            mode="pro"
            onRedeemed={() => {
              window.location.reload()
            }}
          />
        )}

        {/* 3 Professional Tier Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Explorer ($5 One-Time · $0/mo Forever) */}
          <div
            className={`bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 flex flex-col justify-between transition-all ${
              normalizedTier === 'explorer'
                ? 'border-2 border-[#0077D4] dark:border-sky-400 shadow-md'
                : 'border border-slate-200 dark:border-slate-800 shadow-xs'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                  🛡️ $0/Mo Forever After ID Check
                </span>
                {normalizedTier === 'explorer' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40">
                    Current Plan
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">Explorer</h3>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">$0</span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">/ month forever</span>
                </div>
                <div className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300">
                  ✓ $5 One-Time ID Verification
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                  Get discovered by verified employers and accept unlimited invitations at $0/mo.
                </p>
              </div>

              <ul className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 font-medium">
                <li className="text-emerald-700 dark:text-emerald-400 font-bold">
                  🛡️ <strong>Includes Real-Person ID Verification</strong> ($5 once)
                </li>
                <li>
                  ✓ <strong>Live Anonymous Profile</strong> in Employer Search
                </li>
                <li>
                  ✓ <strong>Unlimited Employer Invitations</strong> &amp; Private Chat
                </li>
                <li>✓ Free TrueFit Score™ match previews &amp; Verified Shield</li>
                <li className="text-emerald-700 dark:text-emerald-400 font-bold">
                  ✓ <strong>$5 credited toward Month 1</strong> if you ever subscribe
                </li>
                <li className="text-slate-400 dark:text-slate-500">
                  ✕ Protected Applications (Upgrade anytime)
                </li>
              </ul>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                  type="button"
                  disabled={isProcessing || normalizedTier === 'explorer'}
                  onClick={() =>
                    normalizedTier === 'professional' || normalizedTier === 'prestige' || isVerified
                      ? handlePlanSwitch('explorer')
                      : handleStripeCandidateCheckout('explorer')
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 dark:border dark:border-slate-700 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {normalizedTier === 'explorer'
                    ? '✓ Explorer Plan Active ($0/mo Forever)'
                    : normalizedTier === 'professional' || normalizedTier === 'prestige' || isVerified
                    ? 'Downgrade to Explorer ($0/mo Forever) →'
                    : 'Verify & Start Explorer ($5 One-Time) →'}
                </button>
            </div>
          </div>

          {/* Card 2: Professional ($12/mo) */}
          <div
            className={`bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 flex flex-col justify-between transition-all ${
              normalizedTier === 'professional'
                ? 'border-2 border-amber-500 shadow-md'
                : 'border border-slate-200 dark:border-slate-800 shadow-xs'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-amber-700 dark:text-amber-400">🛡️ Active Professional</span>
                {normalizedTier === 'professional' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40">
                    Current Plan
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  Professional
                </h3>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">$12</span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    / month
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                  {tierInfo?.verifyCreditEligible
                    ? '$7 due today (your $5 Explorer ID credit applied to Month 1), then $12/mo. Downgrade to Explorer ($0/mo) anytime.'
                    : 'Includes Real-Person ID Verification at no extra fee. Downgrade to Explorer ($0/mo) anytime.'}
                </p>
              </div>

              <ul className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 font-medium">
                <li className="text-emerald-700 dark:text-emerald-400 font-bold">
                  🛡️ <strong>Includes Real-Person ID Verification</strong> &amp; Shield
                </li>
                <li>
                  ✓ <strong>15 Protected Applications / mo</strong>
                </li>
                <li>
                  ✓ <strong>Unlimited Employer Invitations</strong> &amp; Private Chat
                </li>
                <li className="text-amber-800 dark:text-amber-300 font-bold">
                  ★ <strong>Permanent Founding Member Badge</strong>
                </li>
                <li>✓ Elevated placement in Employer Talent Search</li>
              </ul>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={isProcessing || normalizedTier === 'professional'}
                onClick={() => handleStripeCandidateCheckout('professional')}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {normalizedTier === 'professional'
                  ? `✓ Professional Plan Active (${tierInfo?.freeAppsRemaining ?? 15}/15 Apps Left)`
                  : normalizedTier === 'prestige'
                  ? 'Downgrade to Professional ($12/mo) →'
                  : tierInfo?.verifyCreditEligible
                  ? 'Upgrade for $7 Month 1 (Then $12/mo) →'
                  : 'Activate Professional ($12/mo) →'}
              </button>
            </div>
          </div>

          {/* Card 3: Prestige ($19/mo) */}
          <div
            className={`bg-slate-900 dark:bg-[#0b1220] text-white rounded-2xl p-4 sm:p-6 flex flex-col justify-between transition-all ${
              normalizedTier === 'prestige'
                ? 'border-2 border-amber-400 shadow-lg'
                : 'border-2 border-sky-500/70 shadow-md'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-sky-300">★ Priority &amp; Unlimited</span>
                {normalizedTier === 'prestige' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    Current Plan
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-xl font-black text-white">Prestige</h3>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-black text-white">$19</span>
                  <span className="text-xs font-bold text-slate-300">
                    / month
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  {tierInfo?.verifyCreditEligible
                    ? '$14 due today (your $5 Explorer ID credit applied to Month 1), then $19/mo. Downgrade to Explorer ($0/mo) anytime.'
                    : 'Includes Real-Person ID Verification at no extra fee. Downgrade to Explorer ($0/mo) anytime.'}
                </p>
              </div>

              <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-xs text-slate-200 font-medium">
                <li className="text-emerald-300 font-bold">
                  🛡️ <strong>Includes Real-Person ID Verification</strong> &amp; Shield
                </li>
                <li>
                  ✓ <strong>Unlimited Protected Applications</strong>
                </li>
                <li>
                  ✓ <strong>Unlimited Employer Invitations</strong> &amp; Private Chat
                </li>
                <li className="text-amber-300 font-bold">
                  ★ <strong>Top-Priority Placement in Employer Search</strong>
                </li>
                <li>✓ Priority 1-on-1 US Human Support</li>
              </ul>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800">
              <button
                type="button"
                disabled={isProcessing || normalizedTier === 'prestige'}
                onClick={() => handleStripeCandidateCheckout('prestige')}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0077D4] hover:bg-sky-600 text-white text-xs font-black transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {normalizedTier === 'prestige'
                  ? '✓ Prestige Plan Active (Unlimited Apps)'
                  : tierInfo?.verifyCreditEligible
                  ? 'Upgrade for $14 Month 1 (Then $19/mo) →'
                  : 'Activate Prestige ($19/mo) →'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* QA Stress-Testing Bar */}
      {showQaControls && (
        <div className="bg-slate-100 dark:bg-[#0b1220] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                🧪 QA Controls (Local Only)
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Switch between Unsubscribed, Explorer ($0/mo), Professional ($12/mo), and Prestige ($19/mo).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('free')}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  normalizedTier === 'free'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300'
                }`}
              >
                0. Reset (Unsubscribed)
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('explorer', true)}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  normalizedTier === 'explorer'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                }`}
              >
                1. Explorer ($0/mo)
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('professional')}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  normalizedTier === 'professional'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                }`}
              >
                2. Professional ($12/mo)
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePlanSwitch('prestige')}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 ${
                  normalizedTier === 'prestige'
                    ? 'bg-[#0077D4] text-white border-sky-500 shadow-xs'
                    : 'bg-slate-900 dark:bg-slate-800 border-slate-800 dark:border-slate-700 text-white hover:bg-[#0077D4]'
                }`}
              >
                3. Prestige ($19/mo)
              </button>
            </div>
          </div>
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold border ${
                feedback.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-500/40'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
