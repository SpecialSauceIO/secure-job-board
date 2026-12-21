'use client'

import { useState } from 'react'

export default function GiftVoucherRedeemCard({
  initialCode = '',
  onRedeemed,
}: {
  initialCode?: string
  onRedeemed?: (code: string) => void
}) {
  const [expanded, setExpanded] = useState(Boolean(initialCode))
  const [code, setCode] = useState(initialCode)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setSuccessMsg('')
    const trimmed = code.trim().toUpperCase()
    if (!trimmed) {
      setErrorMsg('Please enter your SS-GIFT voucher code.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/gift/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'Could not redeem that gift voucher.')
        setSubmitting(false)
        return
      }
      setSuccessMsg(
        data.message ||
          'Gift voucher redeemed! Complete your Stripe Government ID + selfie check below.'
      )
      setSubmitting(false)
      if (onRedeemed) {
        onRedeemed(data.code || trimmed)
      }
    } catch {
      setErrorMsg('Network error redeeming gift voucher. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
            $5 Gift Code
          </span>
          <span className="text-xs sm:text-sm font-bold text-slate-200">
            Have a $5 Career Gift Voucher?
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="text-xs font-extrabold text-sky-400 hover:text-sky-300 cursor-pointer"
        >
          {expanded ? 'Hide' : 'Redeem Code →'}
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleRedeem} className="mt-4 pt-4 border-t border-slate-800 space-y-3">
          <p className="text-xs text-slate-400 leading-relaxed">
            Redeeming a <code className="text-sky-300">SS-GIFT</code> voucher covers your one-time $5 verification fee ($0/mo free for life). You will still complete a 60-second Stripe Government ID + selfie check under your legal name.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SS-GIFT-XXXX-XXXX"
              aria-label="$5 Career Gift Voucher Code"
              className="flex-1 rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {submitting ? 'Redeeming...' : 'Apply $5 Gift Code'}
            </button>
          </div>
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs font-bold text-rose-200">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
              {successMsg}
            </div>
          )}
        </form>
      )}
    </div>
  )
}
