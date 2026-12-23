'use client'

import { useEffect } from 'react'
import Link from 'next/link'

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[Dashboard Runtime Error Boundary]:', error)
    try {
      fetch('/api/ops-health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error_type: 'DASHBOARD_ERROR_BOUNDARY',
          message: error?.message || 'Unhandled dashboard runtime error',
          url:
            typeof window !== 'undefined'
              ? window.location.pathname
              : '/dashboard',
        }),
      }).catch(() => {})
    } catch {}
  }, [error])

  return (
    <div className="max-w-2xl mx-auto my-8 sm:my-12 p-6 sm:p-8 bg-[#0f172a] rounded-xl border border-slate-800 ss-rail-rose space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="ss-pill-rose">
          Workspace Recovery
        </span>
        {error?.digest && (
          <span className="ss-pill-slate font-mono">
            Ref: {error.digest}
          </span>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
          Temporary Connection Hiccup
        </h2>
        <p className="text-[15px] text-slate-300 leading-relaxed">
          We hit a brief snag loading this view. Your data and session are completely safe—click below to retry or return to your workspace overview.
        </p>
      </div>

      {error?.message && (
        <div className="p-3.5 rounded-lg bg-[#0b1220] border border-slate-800 text-[13px] font-mono text-rose-300 break-words">
          {error.message}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
        <button
          type="button"
          onClick={() => reset()}
          className="px-5 py-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[14px] font-semibold transition-colors cursor-pointer"
        >
          Retry View
        </button>
        <Link
          href="/dashboard"
          className="px-4 py-2.5 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-slate-200 text-[14px] font-semibold transition-colors"
        >
          Return to Workspace
        </Link>
      </div>
    </div>
  )
}
