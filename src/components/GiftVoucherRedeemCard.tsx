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
    <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="ss-pill-amber">
            $5 Gift Code
          </span>
          <span className="text-[14px] font-semibold text-slate-200">
            Have a $5 Career Gift Voucher?
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
        >
          {expanded ? 'Hide' : 'Redeem Code →'}
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleRedeem} className="mt-4 pt-4 border-t border-slate-800 space-y-3">
          <p className="text-[14px] text-slate-400 leading-relaxed">
            Redeeming a <code className="font-mono text-sky-300">SS-GIFT</code> voucher covers your one-time $5 verification fee ($0/mo free for life). You will still complete a 60-second Stripe Government ID + selfie check under your legal name.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SS-GIFT-XXXX-XXXX"
              aria-label="$5 Career Gift Voucher Code"
              className="flex-1 rounded-lg border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 font-mono text-[14px] text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {submitting ? 'Redeeming...' : 'Apply $5 Gift Code'}
            </button>
          </div>
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.12] px-4 py-3 text-[13px] font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.12] px-4 py-3 text-[13px] font-semibold text-emerald-200">
              {successMsg}
            </div>
          )}
        </form>
      )}
    </div>
  )
}
