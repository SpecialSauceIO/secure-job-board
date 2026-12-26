import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { CuriousPromoCardClient } from '@/components/CuriousPromoCardClient'

export const metadata: Metadata = {
  title: 'You Found the Hidden Video Easter Egg | Special Sauce',
  description:
    'Thanks for pausing the walkthrough video and scanning our Share & QR Kit flyer. Enjoy 10% off your first month of Employer Workspace with code CURIOUS10.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function CuriousEasterEggPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-white flex flex-col justify-between">
      <PublicHeader />

      <div className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-[#0b1220] border-b border-slate-800 py-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage: 'radial-gradient(#10b981 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          <div className="relative z-10 px-4 sm:px-6 md:px-12 max-w-4xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs sm:text-sm font-extrabold uppercase tracking-wider">
              <span>★ HIDDEN VIDEO EASTER EGG</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight [text-wrap:balance]">
              Nice Catch — You Actually{' '}
              <span className="text-emerald-400">Paused and Scanned the Flyer</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Almost nobody slows down a product walkthrough to test a QR code on a Share &amp; QR
              Kit flyer. Since you checked to see if it was real, here is a thank-you reward for
              your team inside The World&apos;s First Secured Workforce Ecosystem™.
            </p>
          </div>
        </section>

        {/* Main Reward + CTAs */}
        <main className="max-w-3xl mx-auto px-4 sm:px-6 md:px-12 py-10 sm:py-14 space-y-8">
          <CuriousPromoCardClient />

          {/* Primary & Secondary Employer CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5">
            <Link
              href="/signup/employer"
              className="inline-flex items-center justify-center px-7 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-black transition-colors shadow-md text-center"
            >
              Test-Drive Employer Workspace Free →
            </Link>
            <Link
              href="/employer-pricing"
              className="inline-flex items-center justify-center px-6 py-4 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-emerald-400 text-slate-200 hover:text-white text-sm sm:text-base font-extrabold transition-colors text-center"
            >
              View Employer Pricing →
            </Link>
          </div>

          {/* Compact Secondary Callout for Professionals */}
          <section
            aria-label="For Professionals"
            className="rounded-2xl border border-slate-800 bg-[#0b1220] p-5 sm:p-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                  Not Hiring Right Now?
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  If you are a Professional who scanned out of curiosity, verify your profile once
                  for <strong className="text-white">$5</strong> (Stripe photo ID check,{' '}
                  <strong className="text-sky-300">$0/mo free for life</strong>) or sponsor a
                  friend with a <strong className="text-white">$5 Career Gift Voucher</strong>.
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
                <Link
                  href="/signup/professional"
                  className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white transition-colors whitespace-nowrap"
                >
                  Verified Professional ($5) →
                </Link>
                <Link
                  href="/gift"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:border-sky-400 hover:text-white px-4 py-2.5 text-xs sm:text-sm font-bold text-sky-300 transition-colors whitespace-nowrap"
                >
                  Career Gift Vouchers ($5) →
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>

      <PublicFooter />
    </div>
  )
}
