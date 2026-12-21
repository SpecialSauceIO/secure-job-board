'use client'

import { useEffect, useState } from 'react'

export default function InstitutionalCodeRedeemCard({
  mode,
  initialCode = '',
  onRedeemed,
}: {
  mode: 'pro' | 'emp'
  initialCode?: string
  onRedeemed?: (payload: {
    kind: 'pro' | 'emp'
    org_name: string
    sponsored_until?: string
    identity_verified?: boolean
    sponsor_banner?: string
    message?: string
  }) => void
}) {
  const [expanded, setExpanded] = useState(Boolean(initialCode))
  const [code, setCode] = useState(initialCode)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [launchingIdentity, setLaunchingIdentity] = useState(false)

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode)
      setExpanded(true)
    }
  }, [initialCode])

  const launchIdentity = async () => {
    setLaunchingIdentity(true)
    try {
      const res = await fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo: '/onboarding?identity=complete' }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      setErrorMsg(data?.error || 'Could not start Stripe Identity verification right now.')
    } catch {
      setErrorMsg('Network error starting Stripe Identity verification.')
    } finally {
      setLaunchingIdentity(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)
    const trimmed = code.trim().toUpperCase()
    if (!trimmed) {
      setErrorMsg('Please enter your partner code.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/institutional/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'Unable to redeem partner code.')
        setSubmitting(false)
        return
      }
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('ss_institutional_code')
        } catch {}
      }
      setSuccessMsg(data.sponsor_banner || data.message || 'Partner code applied!')
      if (onRedeemed) {
        onRedeemed(data)
      }
      if (data.kind === 'pro' && !data.identity_verified) {
        await launchIdentity()
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error redeeming partner code.')
    } finally {
      setSubmitting(false)
    }
  }

  const isPro = mode === 'pro'
  const accentBorder = isPro ? 'border-sky-500/35' : 'border-emerald-500/35'
  const accentText = isPro ? 'text-sky-300' : 'text-emerald-300'
  const buttonClass = isPro
    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'

  return (
    <div className={`rounded-2xl border ${accentBorder} bg-[#0b1220] p-4 sm:p-5`}>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div>
          <div className={`text-sm font-bold ${accentText}`}>
            {isPro
              ? 'Have a Campus or Workforce Partner Code?'
              : 'Redeem a Partner Employer Pass'}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {isPro
              ? 'Enter your SS-PRO code for 90 days of Sponsored Professional access ($0 personal card required).'
              : 'Enter your SS-EMP Institutional Workforce or Education Partner code to activate your sponsored Employer workspace & role access.'}
          </p>
        </div>
        <span className="text-xs font-bold text-slate-400 shrink-0">
          {expanded ? 'Hide ▲' : 'Enter Code ▼'}
        </span>
      </button>

      {expanded && (
        <form onSubmit={handleSubmit} className="mt-4 pt-4 border-t border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={isPro ? 'SS-PRO-XXXX-XXXX' : 'SS-EMP-XXXX-XXXX'}
              className="flex-1 rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || launchingIdentity}
              className={`rounded-xl px-5 py-2.5 text-xs font-extrabold transition-colors disabled:opacity-60 cursor-pointer ${buttonClass}`}
            >
              {launchingIdentity
                ? 'Launching ID Check...'
                : submitting
                ? 'Applying...'
                : 'Apply Partner Code'}
            </button>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Sponsored codes are administered by the issuing institution, which can view your account email or organization domain and seat status for license management (never your Private Resume Vault, messages, or application activity) and revoke unauthorized redemptions.
          </p>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-200 space-y-2">
              <p className="font-semibold">{successMsg}</p>
              {isPro && (
                <button
                  type="button"
                  onClick={launchIdentity}
                  disabled={launchingIdentity}
                  className="inline-flex items-center rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  {launchingIdentity ? 'Opening Stripe Identity...' : 'Complete Verified Shield ID Check →'}
                </button>
              )}
            </div>
          )}
        </form>
      )}
    </div>
  )
}
