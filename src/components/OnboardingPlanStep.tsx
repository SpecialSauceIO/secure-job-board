'use client'
import { useState } from 'react'

export default function OnboardingPlanStep({
  role,
  userEmail,
  selectedPlan,
  onSignOut,
  alreadyPaid,
  onVerifyIdentity,
}: {
  role: 'candidate' | 'employer'
  userEmail?: string
  selectedPlan?: string
  onSignOut?: () => void
  alreadyPaid?: boolean
  onVerifyIdentity?: () => void
}) {
  const normalizedSelected = (selectedPlan || '').trim().toLowerCase()
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const startStripeCheckout = async (planId: string) => {
    setLoadingPlan(planId)
    setErrorMsg(null)
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000)
    try {
      const payload =
        role === 'employer'
          ? {
              role: 'employer',
              tierId: planId,
              tier: planId,
              plan: planId,
              targetId: planId,
              targetPlan: planId,
              isTopUp: false,
              fromOnboarding: true,
            }
          : {
              role: 'candidate',
              tierId: planId,
              tier: planId,
              plan: planId,
              targetId: planId,
              targetPlan: planId,
              fromOnboarding: true,
            }
      const res = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      if (res.status === 502 || res.status === 504 || data?.retryable) {
        setErrorMsg(
          data?.error || 'Checkout took longer than expected. Click your plan button again to retry.'
        )
      } else {
        setErrorMsg(data?.error || 'Unable to start Stripe Checkout. Please try again.')
      }
      setLoadingPlan(null)
    } catch (err: any) {
      const isTimeout = err?.name === 'AbortError'
      fetch('/api/ops-health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error_type: isTimeout ? 'CLIENT_CHECKOUT_TIMEOUT' : 'CLIENT_CHECKOUT_LAUNCH_ERROR',
          message: isTimeout
            ? 'Checkout request timed out after 30s in browser'
            : (err as any)?.message || 'Checkout launch failed in browser',
          url: typeof window !== 'undefined' ? window.location.pathname : '/onboarding',
        }),
      }).catch(() => {})
      setErrorMsg(
        isTimeout
          ? 'Checkout took longer than expected to respond. Click your plan button again to retry.'
          : err?.message || 'Network error launching Stripe Checkout. Please try again.'
      )
      setLoadingPlan(null)
    } finally {
      clearTimeout(timeoutId)
    }
  }

  return (
    <div className="w-full max-w-5xl mx-auto rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 shadow-2xl text-white">
      <div className="text-center mb-7">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          {role === 'employer' ? 'Choose Your Employer Workspace' : 'Verify Your Identity & Choose a Plan'}
        </h1>
        <p className="mt-2 text-sm text-slate-400 max-w-xl mx-auto">
          {role === 'employer'
            ? 'Explore at $0 in Interactive Practice Mode, or activate your $99/mo Base Workspace with verification included.'
            : 'Complete your one-time Stripe ID check—start in Explorer ($5 once, $0/mo) or choose a monthly plan.'}
        </p>
        {userEmail && (
          <p className="mt-1.5 text-xs text-slate-400">
            Signed in as <span className="font-semibold text-slate-200">{userEmail}</span>
          </p>
        )}
      </div>

      {alreadyPaid && onVerifyIdentity && (
        <div className="mb-6 rounded-xl border border-emerald-500/50 bg-emerald-950/40 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">
              ✓ Payment Confirmed · Final Step
            </div>
            <div className="text-base font-bold text-white">
              Complete Your 1-Time Government ID Check ($0 Due)
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              Launch Stripe Identity to unlock your dashboard.
            </div>
          </div>
          <button
            type="button"
            onClick={onVerifyIdentity}
            className="shrink-0 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition cursor-pointer"
          >
            Verify Government ID Now →
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 rounded-xl border border-rose-500/50 bg-rose-950/50 px-4 py-3 text-xs font-medium text-rose-200 text-center">
          {errorMsg}
        </div>
      )}

      {role === 'candidate' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            className={`flex flex-col justify-between rounded-xl p-5 transition-all ${
              normalizedSelected === 'explorer'
                ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg'
                : 'border border-slate-800 bg-[#0f172a]/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  $0/Mo Forever
                </div>
                {normalizedSelected === 'explorer' && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Selected
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-white">Explorer</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$5</span>
                <span className="text-xs text-slate-400">one-time ID check · $0/mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li>✓ 1-Time Stripe ID Check &amp; Verified Shield</li>
                <li>✓ Anonymous Profile in Employer Search</li>
                <li>✓ Unlimited Inbound Invitations &amp; TrueFit™ Previews</li>
                <li className="text-amber-300 font-semibold">
                  ✓ 100% credited toward Month 1 upon subscribing
                </li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('explorer')}
              className="mt-6 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'explorer' ? 'Opening Stripe...' : 'Start Explorer ($5 Once) →'}
            </button>
          </div>

          <div
            className={`flex flex-col justify-between rounded-xl p-5 transition-all ${
              normalizedSelected === 'professional' || !normalizedSelected
                ? 'border-2 border-sky-500 bg-[#0f172a] shadow-lg'
                : 'border border-slate-800 bg-[#0f172a]/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                  15 Protected Apps / Mo
                </div>
                {normalizedSelected === 'professional' && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    Selected
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-white">Professional</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$12</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-sky-300 font-semibold">✓ Includes Stripe ID Verification</li>
                <li>✓ 15 Protected Applications / mo</li>
                <li>✓ Elevated Employer Search Placement</li>
                <li>✓ Downgrade to Explorer ($0/mo) anytime</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('professional')}
              className="mt-6 w-full rounded-xl bg-[#0077D4] hover:bg-sky-500 disabled:opacity-50 px-4 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'professional' ? 'Opening Stripe...' : 'Start Professional ($12/mo) →'}
            </button>
          </div>

          <div
            className={`flex flex-col justify-between rounded-xl p-5 transition-all ${
              normalizedSelected === 'prestige'
                ? 'border-2 border-sky-400 bg-[#0f172a] shadow-lg'
                : 'border border-slate-800 bg-[#0f172a]/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Unlimited &amp; Priority
                </div>
                {normalizedSelected === 'prestige' && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    Selected
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-white">Prestige</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$19</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-sky-300 font-semibold">✓ Includes Stripe ID Verification</li>
                <li>✓ Unlimited Protected Applications</li>
                <li>✓ Top-Priority Spotlight &amp; 1-on-1 Support</li>
                <li>✓ Downgrade to Explorer ($0/mo) anytime</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('prestige')}
              className="mt-6 w-full rounded-xl bg-[#0077D4] hover:bg-sky-500 disabled:opacity-50 px-4 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'prestige' ? 'Opening Stripe...' : 'Start Prestige ($19/mo) →'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex flex-col justify-between rounded-xl p-5 transition-all border border-emerald-500/40 bg-[#0f172a]/80">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Work-Domain Preview
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-white">Interactive Practice Mode</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$0</span>
                <span className="text-xs text-slate-400">/ mo · no card</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li>✓ Pre-filled sample roles, pipeline &amp; reporting</li>
                <li>✓ Save your Careers Portal &amp; up to 5 drafts</li>
                <li>✓ Go live at $99/mo anytime</li>
              </ul>
            </div>
            <a
              href="/dashboard"
              className="mt-6 w-full text-center rounded-xl bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 px-3 py-3 text-xs font-bold text-white transition"
            >
              Open Practice Mode ($0) →
            </a>
          </div>

          <div
            className={`flex flex-col justify-between rounded-xl p-5 transition-all ${
              normalizedSelected === 'employer_base' || !normalizedSelected
                ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg'
                : 'border border-slate-800 bg-[#0f172a]/80'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Verification Included
                </div>
                {normalizedSelected === 'employer_base' && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Selected
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-white">Base Workspace</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$99</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-emerald-300 font-semibold">
                  ✓ Unlimited Team Seats ($0/user) &amp; Careers Portal
                </li>
                <li>✓ 24/7 Reporting Studio &amp; On-File Archive</li>
                <li>✓ $0 Direct W-2 &amp; 1099 / C2C Commission</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('employer_base')}
              className="mt-6 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'employer_base' ? 'Opening Stripe...' : 'Activate Base Workspace ($99/mo) →'}
            </button>
          </div>

          <div
            className={`flex flex-col justify-between rounded-xl p-5 transition-all ${
              normalizedSelected === 'employer_base_plus_role'
                ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg'
                : 'border border-slate-800 bg-[#0f172a]/80'
            }`}
          >
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Ready to Hire Now
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-white">Workspace + First Role</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$198</span>
                <span className="text-xs text-slate-400">($99 + $99 role)</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-emerald-300 font-semibold">
                  ✓ Base Workspace + 1 Active Open Role (25 ID Checks)
                </li>
                <li>✓ $0 single-profile 40%+ TrueFit™ outreach</li>
                <li>✓ Close role anytime to drop back to $99/mo</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('employer_base_plus_role')}
              className="mt-6 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'employer_base_plus_role'
                ? 'Opening Stripe...'
                : 'Start Workspace + First Role →'}
            </button>
          </div>
        </div>
      )}

      {onSignOut && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
          >
            Sign out or use a different email
          </button>
        </div>
      )}
    </div>
  )
}
