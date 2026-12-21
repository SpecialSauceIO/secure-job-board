import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import GiftVoucherCheckoutClient from '@/components/GiftVoucherCheckoutClient'

export const metadata: Metadata = {
  title: 'Give the $5 Career Gift That Lasts a Lifetime | SpecialSauce.io',
  description:
    'Cover a graduating student, friend, or family member’s one-time $5 Verified Professional ID check on SpecialSauce.io—$0/mo lifetime access with zero recurring fees.',
  alternates: { canonical: '/gift' },
}

export default async function GiftVoucherPage({
  searchParams,
}: {
  searchParams: Promise<{ cancelled?: string; qty?: string }>
}) {
  const resolved = await searchParams
  const cancelled = resolved?.cancelled === '1'
  const rawQty = Number(resolved?.qty || 1)
  const initialQuantity: 1 | 5 | 10 | 25 =
    rawQty === 5 || rawQty === 10 || rawQty === 25 ? rawQty : 1

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />

      <main className="flex-1 pt-28 pb-20 sm:pt-36 sm:pb-24 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto space-y-10">
          {/* Hero Header */}
          <section className="text-center space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              🛡️ Verified Professional Gift · Never Expires
            </span>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white max-w-3xl mx-auto leading-[1.12] [text-wrap:balance]">
              Give the $5 Career Gift That Lasts a Lifetime
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Cover a graduating student, friend, or loved one&apos;s one-time{' '}
              <strong className="text-white">$5 Verified Professional ID check</strong> so they unlock{' '}
              <strong className="text-white">$0/mo lifetime access</strong> to verified Employers, uncapped 40%+ TrueFit Score™ Protected Applications, and equal merit-based visibility—with zero monthly fees.
            </p>
          </section>

          {/* Interactive Checkout Card */}
          <GiftVoucherCheckoutClient
            cancelled={cancelled}
            initialQuantity={initialQuantity}
          />

          {/* Warm Plain-English Explainer Cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                1. Lifetime Value
              </div>
              <h3 className="text-base font-black text-white">
                One $5 Gift, Zero Monthly Fees
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Your $5 gift covers their one-time identity verification and unlocks $0/mo lifetime access to Protected Roles and verified Employers with no recurring bills.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                2. Personal Delivery
              </div>
              <h3 className="text-base font-black text-white">
                Delivered Straight to You to Share Personally
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Your receipt includes ready-to-share gift codes and links you can text, email, or tuck inside a graduation or thank-you card—and they never expire.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                3. Real Trust
              </div>
              <h3 className="text-base font-black text-white">
                Real Identity Protection Stays Intact
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Your gift covers the $5 verification fee while your recipient verifies with their own government ID and quick selfie under their legal name.
              </p>
            </div>
          </section>

          {/* Subtle Footer Navigation */}
          <div className="text-center text-sm text-slate-300 pt-2">
            Already received a $5 Career Gift code?{' '}
            <Link
              href="/signup/professional"
              className="font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4"
            >
              Redeem it during Professional Sign Up →
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  )
}
