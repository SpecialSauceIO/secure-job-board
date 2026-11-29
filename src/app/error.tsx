'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[Root App Runtime Error Boundary]:', error)
  }, [error])

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col">
      <PublicHeader fixed />
      <main className="flex-1 pt-28 sm:pt-32 pb-16 px-6 flex items-center justify-center">
      <div className="max-w-lg w-full p-8 sm:p-9 bg-[#0b1220] rounded-2xl border border-slate-800 shadow-2xl text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto font-black text-xl">
          !
        </div>
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-black text-white">
            Temporary Connection Hiccup
          </h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            We hit a brief snag loading this page. Click below to retry or return to the SpecialSauce.io home page.
          </p>
        </div>
        {error?.message && (
          <div className="p-3 rounded-xl bg-[#0f172a] border border-slate-800 text-[11px] font-mono text-slate-300 break-words">
            {error.message}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            Retry Page
          </button>
          <Link
            href="/"
            className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0f172a] text-slate-200 text-xs font-bold hover:border-slate-500 hover:text-white transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </div>
      </main>
      <PublicFooter />
    </div>
  )
}
