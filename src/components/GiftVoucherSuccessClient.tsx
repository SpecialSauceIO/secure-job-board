'use client'

import { useState } from 'react'
import Link from 'next/link'

interface VoucherDisplayItem {
  code: string
  status: 'available' | 'redeemed' | 'revoked'
  signupUrl: string
  shareMessage: string
}

export default function GiftVoucherSuccessClient({
  buyerEmail,
  buyerName,
  vouchers,
}: {
  buyerEmail: string
  buyerName: string | null
  vouchers: VoucherDisplayItem[]
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev))
      }, 2200)
    } catch {}
  }

  const allCodesText = vouchers
    .map((v, i) => `${i + 1}. ${v.code} — ${v.signupUrl}`)
    .join('\n')

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-emerald-500/40 bg-[#0b1220] p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              ✓ Payment Confirmed • Never Expire
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Your {vouchers.length} Career Gift{vouchers.length > 1 ? 's Are' : ' Is'} Ready to Share
            </h1>
            <p className="text-sm text-slate-300">
              A receipt with every code was emailed straight to{' '}
              <strong className="text-white">{buyerEmail}</strong>
              {buyerName ? ` (${buyerName})` : ''}. Share each gift personally—each covers one recipient&apos;s $5 ID check for $0/mo lifetime access and never expires.
            </p>
          </div>
          {vouchers.length > 1 && (
            <button
              type="button"
              onClick={() => copyText('all', allCodesText)}
              className="shrink-0 px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0f172a] hover:border-sky-400 text-xs font-extrabold text-sky-300 transition-colors cursor-pointer"
            >
              {copiedKey === 'all' ? '✓ Copied All Codes' : 'Copy All Codes & Links'}
            </button>
          )}
        </div>

        <div className="space-y-3">
          {vouchers.map((v, idx) => (
            <div
              key={v.code}
              className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400">
                    Voucher #{idx + 1}
                  </span>
                  <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    {v.status === 'redeemed' ? 'Redeemed' : 'Available · $5.00'}
                  </span>
                </div>
                <div className="font-mono text-lg sm:text-xl font-black text-sky-300 tracking-wide">
                  {v.code}
                </div>
                <div className="text-xs text-slate-400 truncate">
                  Direct link:{' '}
                  <span className="text-slate-300 font-mono">{v.signupUrl}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText(`code-${v.code}`, v.code)}
                  className="px-3.5 py-2 rounded-xl border border-slate-700 bg-[#0b1220] hover:border-sky-400 text-xs font-extrabold text-white transition-colors cursor-pointer"
                >
                  {copiedKey === `code-${v.code}` ? '✓ Code Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => copyText(`msg-${v.code}`, v.shareMessage)}
                  className="px-3.5 py-2 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-xs font-extrabold text-white transition-colors cursor-pointer"
                >
                  {copiedKey === `msg-${v.code}` ? '✓ Message Copied' : 'Copy Gift Message'}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <span>
            Each recipient still completes live Government ID + selfie verification under their own legal name.
          </span>
          <Link
            href="/gift"
            className="font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4"
          >
            Purchase More Vouchers →
          </Link>
        </div>
      </div>
    </div>
  )
}
