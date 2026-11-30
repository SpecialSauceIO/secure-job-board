'use client'
import { useEffect, useState } from 'react'
import { claimFoundingEmployerOfferAction } from '@/app/dashboard/actions'

interface FoundingOfferSummary {
  enabled: boolean
  maxOrgs: number
  claimedCount: number
  remainingSlots: number
  isAvailable: boolean
  sponsoredBridgeChecksPerRole: number
}

const US_INCORP_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut',
  'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois',
  'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts',
  'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
  'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota',
  'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina',
  'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington',
  'West Virginia', 'Wisconsin', 'Wyoming',
]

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
  const [foundingOffer, setFoundingOffer] = useState<FoundingOfferSummary | null>(null)
  const [showFoundingForm, setShowFoundingForm] = useState(false)
  const [foundingFallback, setFoundingFallback] = useState(false)
  const [companyName, setCompanyName] = useState('')
  const [einInput, setEinInput] = useState('')
  const [incState, setIncState] = useState('Delaware')

  useEffect(() => {
    if (role !== 'employer') return
    let active = true
    fetch('/api/founding-offer', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (active && data && typeof data === 'object') {
          setFoundingOffer(data)
          if (data.isAvailable && normalizedSelected === 'founding_launch') {
            setShowFoundingForm(true)
          }
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [role, normalizedSelected])

  const isFoundingOfferLive = Boolean(
    role === 'employer' && foundingOffer?.isAvailable && !foundingFallback
  )
  const workDomain = (userEmail || '').split('@')[1]?.toLowerCase().trim() || ''

  const handleClaimFoundingOffer = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoadingPlan('founding_launch')
    setErrorMsg(null)
    try {
      const res = await claimFoundingEmployerOfferAction({
        companyName,
        ein: einInput,
        incorporationState: incState,
      })
      if (res?.error) {
        setErrorMsg(res.error)
        if (res.fallbackToStandard) {
          setFoundingFallback(true)
          setShowFoundingForm(false)
        }
        setLoadingPlan(null)
        return
      }
      if (res?.success) {
        if (onVerifyIdentity) {
          await onVerifyIdentity()
          return
        }
        const idRes = await fetch('/api/identity/create-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ returnTo: '/onboarding?identity=complete' }),
        })
        const idData = await idRes.json().catch(() => ({}))
        if (idRes.ok && idData?.url) {
          window.location.href = idData.url
          return
        }
        setErrorMsg(idData?.error || 'Company verified! Click Verify Government ID to finish setup.')
        setLoadingPlan(null)
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to verify company details. Please try again.')
      setLoadingPlan(null)
    }
  }

  const startStripeCheckout = async (planId: string) => {
    setLoadingPlan(planId)
    setErrorMsg(null)
    try {
      const payload = role === 'employer'
        ? { role: 'employer', tierId: planId, tier: planId, plan: planId, targetId: planId, targetPlan: planId, isTopUp: false, fromOnboarding: true }
        : { role: 'candidate', tierId: planId, tier: planId, plan: planId, targetId: planId, targetPlan: planId, fromOnboarding: true }
      const res = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data?.url) {
        window.location.href = data.url
        return
      }
      setErrorMsg(data?.error || 'Unable to start Stripe Checkout. Please try again.')
      setLoadingPlan(null)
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
      setErrorMsg(err?.message || 'Network error launching Stripe Checkout.')
      setLoadingPlan(null)
    }
  }

  return (
    <div className="w-full max-w-5xl mx-auto rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 shadow-2xl text-white">
      <div className="text-center mb-7">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider mb-3 ${role === 'employer' ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border border-sky-500/30 bg-sky-500/10 text-sky-300'}`}>
          Step 2 of 2 · Identity Verification &amp; Plan Selection
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          {role === 'employer' ? 'Verify Your Company & Choose Your Plan' : 'Verify Your Identity & Choose Your Plan'}
        </h1>
        <p className="mt-2 text-sm text-slate-300 max-w-2xl mx-auto">
          {role === 'employer'
            ? isFoundingOfferLive
              ? `Founding Employer Launch Offer: Verify your company for $0 (No card) · Post your first open role free + ${foundingOffer?.sponsoredBridgeChecksPerRole || 10} free applicant ID checks — or choose a monthly plan with 2, 5, or 15 Active Protected Roles included.`
              : 'Complete your one-time company & Stripe ID check to publish Protected Roles, share Verified Hiring Bridge links on LinkedIn or your careers page, and stop applicant spam immediately. Start with the $25 Verification Pass (100% credited toward Month 1) or activate a Base Membership with 2, 5, or 15 Active Protected Roles included.'
            : 'Every Professional completes a one-time Stripe identity check to keep our ecosystem 100% real people. Start in Explorer for $5 once ($0/mo forever — 100% credited toward Month 1) or activate a monthly plan for direct Protected Applications.'}
        </p>
        {userEmail && (
          <p className="mt-1.5 text-xs text-slate-400">Signed in as <span className="font-semibold text-slate-200">{userEmail}</span></p>
        )}
      </div>

      {alreadyPaid && onVerifyIdentity && (
        <div className="mb-6 rounded-xl border border-emerald-500/50 bg-emerald-950/40 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">✓ Step 2A Payment Confirmed · Final Step Required</div>
            <div className="text-base font-bold text-white">Complete Your 1-Time Government ID & Selfie Check ($0 Due)</div>
            <div className="text-xs text-slate-300 mt-0.5">Your plan checkout is already recorded. Click below to launch the live Stripe Identity verification screen and unlock your dashboard.</div>
          </div>
          <button type="button" onClick={onVerifyIdentity} className="shrink-0 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition cursor-pointer">
            Verify Government ID Now →
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 rounded-xl border border-rose-500/50 bg-rose-950/50 px-4 py-3 text-xs font-medium text-rose-200 text-center">
          {errorMsg}
        </div>
      )}

      {role === 'employer' && isFoundingOfferLive && !alreadyPaid && showFoundingForm && (
        <form
          onSubmit={handleClaimFoundingOffer}
          className="mb-6 rounded-2xl border border-amber-500/40 bg-[#0f172a] p-5 sm:p-6 space-y-4 shadow-xl"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3.5">
            <div className="space-y-1">
              <span className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                Founding Employer Launch Offer · $0 Verification · No Credit Card
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                Verify Your Company for $0 &amp; Post Your First Open Role Free
              </h2>
              <p className="text-xs text-slate-300">
                One free role slot per verified company domain ({workDomain || 'corporate email'}), Federal EIN, and admin Stripe ID check. Includes {foundingOffer?.sponsoredBridgeChecksPerRole || 10} free government ID checks for external applicants who apply through your custom role link.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowFoundingForm(false)}
              className="self-start text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
            >
              Close ✕
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-200 mb-1">
                Legal Company Name *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Acme Robotics Inc."
                className="w-full rounded-xl bg-[#020617] border border-slate-700 px-3 py-2.5 text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-200 mb-1">
                Federal EIN (XX-XXXXXXX) *
              </label>
              <input
                type="text"
                required
                value={einInput}
                onChange={(e) => setEinInput(e.target.value)}
                placeholder="XX-XXXXXXX"
                className="w-full rounded-xl bg-[#020617] border border-slate-700 px-3 py-2.5 text-white font-mono placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-200 mb-1">
                State of Incorporation *
              </label>
              <select
                value={incState}
                onChange={(e) => setIncState(e.target.value)}
                className="w-full rounded-xl bg-[#020617] border border-slate-700 px-3 py-2.5 text-white focus:border-emerald-400 focus:outline-none"
              >
                {US_INCORP_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-slate-400">
              Verified work domain: <strong className="text-emerald-300 font-mono">{workDomain || 'corporate email required'}</strong> · No payment card collected · One-time non-reusable launch role slot.
            </p>
            <button
              type="submit"
              disabled={loadingPlan !== null}
              className="shrink-0 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-5 py-3 text-xs font-extrabold text-slate-950 transition cursor-pointer"
            >
              {loadingPlan === 'founding_launch'
                ? 'Verifying & Launching Stripe ID...'
                : 'Continue to $0 Admin Stripe ID Check →'}
            </button>
          </div>
        </form>
      )}

      {role === 'candidate' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'explorer' ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg' : 'border border-slate-800 bg-[#0f172a]/80'}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">$0/Mo Forever After ID Check</div>
                {normalizedSelected === 'explorer' && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Selected</span>}
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-white">Explorer</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$5</span>
                <span className="text-xs text-slate-400">one-time ID check · $0/mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li>✓ 1-Time Stripe ID Check &amp; Verified Shield</li>
                <li>✓ Live Anonymous Profile in Employer Search</li>
                <li>✓ Unlimited Inbound Employer Invitations</li>
                <li>✓ Instant TrueFit Score™ Checks</li>
                <li>✓ Automatic Weekly 1-Year Prestige Drawing</li>
                <li className="text-amber-300 font-semibold">✓ 100% credited toward Month 1 upon subscribing</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('explorer')}
              className="mt-6 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'explorer' ? 'Opening Stripe...' : 'Verify & Start Explorer ($5 One-Time) →'}
            </button>
          </div>

          <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'professional' || !normalizedSelected ? 'border-2 border-sky-500 bg-[#0f172a] shadow-lg' : 'border border-slate-800 bg-[#0f172a]/80'}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-400">Direct Outreach • 15/Mo</div>
                {normalizedSelected === 'professional' && <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">Selected</span>}
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-white">Professional</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$12</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-sky-300 font-semibold">✓ Includes Real-Person ID Verification &amp; Shield</li>
                <li>✓ 15 Protected Applications / mo</li>
                <li>✓ Elevated Placement in Employer Search</li>
                <li>✓ Founding Member Status &amp; Badge</li>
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

          <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'prestige' ? 'border-2 border-sky-400 bg-[#0f172a] shadow-lg' : 'border border-slate-800 bg-[#0f172a]/80'}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Priority &amp; Unlimited</div>
                {normalizedSelected === 'prestige' && <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">Selected</span>}
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-white">Prestige</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$19</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-sky-300 font-semibold">✓ Includes Real-Person ID Verification &amp; Shield</li>
                <li>✓ Unlimited Protected Applications</li>
                <li>✓ Top-Priority Spotlight in Talent Search</li>
                <li>✓ Priority Shortlist Placement &amp; 1-on-1 Support</li>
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {isFoundingOfferLive ? (
            <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'founding_launch' || !normalizedSelected ? 'border-2 border-amber-400/80 bg-[#0f172a] shadow-lg' : 'border border-amber-500/40 bg-[#0f172a]/90'}`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Founding Launch Offer
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    {foundingOffer?.remainingSlots ?? 0} Left
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-white">Founding Launch</h3>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-emerald-400">$0</span>
                  <span className="text-xs text-slate-500 line-through">$25</span>
                  <span className="text-xs text-slate-300">no card required</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-300 leading-relaxed">
                  <li className="text-emerald-300 font-semibold">✓ $0 company verification (no credit card required — normally $25)</li>
                  <li className="text-amber-300 font-semibold">★ Post your first open role free (1 live Protected Role, resumes scored for 40%+ match, one-time slot)</li>
                  <li>✓ {foundingOffer?.sponsoredBridgeChecksPerRole || 10} free applicant ID checks for external applicants via your custom apply link</li>
                  <li>✓ Unlimited verified SpecialSauce Professionals apply at $0</li>
                  <li>✓ Practice Mode included (save up to 5 role drafts &amp; preview match counts)</li>
                </ul>
              </div>
              <button
                type="button"
                disabled={loadingPlan !== null}
                onClick={() => {
                  setErrorMsg(null)
                  setShowFoundingForm(true)
                }}
                className="mt-6 w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-3 py-3 text-xs font-extrabold text-slate-950 transition cursor-pointer"
              >
                Verify Company for $0 (No Card) — Post Your First Role Free →
              </button>
            </div>
          ) : (
            <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'employer_verify' ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg' : 'border border-emerald-500/40 bg-[#0f172a]/80'}`}>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">Practice Mode Pass</div>
                  {normalizedSelected === 'employer_verify' && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Selected</span>}
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-white">Verification Pass</h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-black text-white">$25</span>
                  <span className="text-xs text-slate-400">one-time · $0/mo Practice Mode</span>
                </div>
                <ul className="mt-4 space-y-2 text-xs text-slate-300">
                  <li>✓ Domain, EIN &amp; Admin Stripe ID Check</li>
                  <li>✓ Configure Company Profile &amp; Draft Roles</li>
                  <li>✓ Preview Verified Professional Matches</li>
                  <li className="text-amber-300 font-semibold">✓ 100% credited toward Month 1 upon subscribing</li>
                </ul>
              </div>
              <button
                type="button"
                disabled={loadingPlan !== null}
                onClick={() => startStripeCheckout('employer_verify')}
                className="mt-6 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-3 text-xs font-bold text-white transition cursor-pointer"
              >
                {loadingPlan === 'employer_verify' ? 'Opening Stripe...' : 'Verify Company ($25) →'}
              </button>
            </div>
          )}
          <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'starter' ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg' : 'border border-slate-800 bg-[#0f172a]/80'}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">Base Membership</div>
                {normalizedSelected === 'starter' && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Selected</span>}
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-white">Starter</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$299</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-emerald-300 font-semibold">★ 2 Active Protected Roles (up to 25 free external applicant ID checks/role)</li>
                <li>✓ +$199 Extra Role Slots Anytime &amp; 2 Seats</li>
                <li>✓ 10 Accepted-Only Invitations/mo &amp; Founding Badge</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('starter')}
              className="mt-6 w-full rounded-xl bg-[#0f172a] border border-emerald-500/50 hover:bg-emerald-600 hover:border-emerald-500 disabled:opacity-50 px-3 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'starter' ? 'Opening Stripe...' : 'Start Starter ($299/mo) →'}
            </button>
          </div>
          <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'growth' || !normalizedSelected ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg' : 'border border-slate-800 bg-[#0f172a]/80'}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Most Popular</div>
                {normalizedSelected === 'growth' && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Selected</span>}
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-white">Growth</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$599</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-emerald-300 font-semibold">★ 5 Active Protected Roles (up to 50 free external applicant ID checks/role)</li>
                <li>✓ +$199 Extra Role Slots Anytime &amp; 5 Seats</li>
                <li>✓ 35 Accepted-Only Invitations/mo &amp; -1% W-2 Discount</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('growth')}
              className="mt-6 w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'growth' ? 'Opening Stripe...' : 'Start Growth ($599/mo) →'}
            </button>
          </div>
          <div className={`flex flex-col justify-between rounded-xl p-5 transition-all ${normalizedSelected === 'enterprise' ? 'border-2 border-emerald-500 bg-[#0f172a] shadow-lg' : 'border border-slate-800 bg-[#0f172a]/80'}`}>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">Scale &amp; HR Sync</div>
                {normalizedSelected === 'enterprise' && <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">Selected</span>}
              </div>
              <h3 className="mt-1 text-lg font-extrabold text-white">Enterprise</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">$999</span>
                <span className="text-xs text-slate-400">/ mo</span>
              </div>
              <ul className="mt-4 space-y-2 text-xs text-slate-300">
                <li className="text-emerald-300 font-semibold">★ 15 Active Protected Roles (up to 100 free external applicant ID checks/role)</li>
                <li>✓ +$199 Extra Role Slots, Unlimited Seats &amp; HR Sync</li>
                <li>✓ 120 Accepted-Only Invitations/mo &amp; -2% W-2 Discount</li>
              </ul>
            </div>
            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startStripeCheckout('enterprise')}
              className="mt-6 w-full rounded-xl bg-[#0f172a] border border-emerald-500/50 hover:bg-emerald-600 hover:border-emerald-500 disabled:opacity-50 px-3 py-3 text-xs font-bold text-white transition cursor-pointer"
            >
              {loadingPlan === 'enterprise' ? 'Opening Stripe...' : 'Start Enterprise ($999/mo) →'}
            </button>
          </div>
        </div>
      )}

      {onSignOut && (
        <div className="mt-6 text-center">
          <button type="button" onClick={onSignOut} className="text-xs text-slate-400 hover:text-white underline">
            Sign out or use a different email
          </button>
        </div>
      )}
    </div>
  )
}
