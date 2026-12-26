'use client'

import { useState } from 'react'

const PROMO_CODE = 'CURIOUS10'

export function CuriousPromoCardClient() {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('ss_curious_promo', PROMO_CODE)
      }
    } catch {
      // Ignore storage access restrictions in private browsing
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(PROMO_CODE)
      }
    } catch {
      // Clipboard fallback ignored if blocked by browser context
    }

    setCopied(true)
    window.setTimeout(() => setCopied(false), 2600)
  }

  return (
    <div className="rounded-2xl border-2 border-emerald-500/70 bg-[#0f172a] p-6 sm:p-8 shadow-[0_0_32px_rgba(16,185,129,0.12)] space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            First-Month Employer Workspace Reward
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            10% Off Your First Month
          </h2>
          <p className="text-sm text-slate-300">
            Pay <strong className="text-white">$89.10</strong> for month one instead of{' '}
            <span className="line-through text-slate-400">$99/mo</span> · Limited to the first 250
            redemptions
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start sm:self-center rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-amber-300 shrink-0">
          First 250 Redemptions
        </div>
      </div>

      {/* Promo Code Copy Box */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 rounded-xl border border-slate-800 bg-[#020617] p-3 sm:p-4">
        <div className="flex-1 min-w-0 px-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Stripe Checkout Promo Code
          </div>
          <div
            data-curious-promo-code="CURIOUS10"
            className="mt-0.5 font-mono text-2xl sm:text-3xl font-black tracking-widest text-emerald-300 select-all"
          >
            {PROMO_CODE}
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-3.5 text-sm font-black text-white transition-colors shadow-md cursor-pointer shrink-0"
        >
          {copied ? '✓ Copied CURIOUS10' : 'Copy Code'}
        </button>
      </div>

      {/* Plain-English 2-Step Redemption Note */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
          How to Redeem in 2 Simple Steps
        </div>
        <ol className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
          <li className="flex items-start gap-3">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-400/40 text-xs font-black text-emerald-300">
              1
            </span>
            <span>
              <strong className="text-white">Test-drive the workspace for free first</strong> with
              your work email (no credit card, no sales call). Explore the full hiring pipeline,
              scorecards, and Company Careers Portal at your own pace.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-400/40 text-xs font-black text-emerald-300">
              2
            </span>
            <span>
              <strong className="text-white">Enter {PROMO_CODE} at Stripe Checkout</strong> when
              activating your $99/mo Employer Workspace (Unlimited Team Seats at $0/user) to take
              10% off your first month ($89.10).
            </span>
          </li>
        </ol>
      </div>
    </div>
  )
}
