import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { GlossaryTerm } from '@/components/GlossaryTerm'

export const metadata: Metadata = {
  alternates: { canonical: '/professional-pricing' },
  title: 'Professional Pricing & $5 Career Gifts',
  description:
    'Verify your identity once for $5 and unlock $0/mo lifetime access to verified Employers, unlimited applications to open roles where you score 40%+ on automatic resume matching (TrueFit™), and equal merit-based visibility—or give the $5 career gift that lasts a lifetime.',
}

const PROFESSIONAL_CHECKLIST_GROUPS = [
  {
    heading: 'Verification & Lifetime Access',
    items: [
      'One-time $5 Stripe photo ID check',
      '$0 via employer apply links or Gift Vouchers',
      '$0/mo membership free for life',
      'Optional $5 legal-name recheck anytime',
    ],
  },
  {
    heading: 'Profile, Matching & Fair Visibility',
    items: [
      'Instant resume auto-fill parser',
      '5-panel structured career profile',
      'Instant resume match (TrueFit™) previews',
      'Unlimited 40%+ match applications',
      'Mandatory upfront pay on every role',
      'Equal directory placement (no paid boosts)',
    ],
  },
  {
    heading: 'Privacy, Chat & Digital Offers',
    items: [
      '3-way profile visibility controls',
      'Private encrypted resume storage',
      '3-step verified real employers only',
      'Unlimited direct employer invitations ($0)',
      'Preferred-Name Secure Chat',
      'In-app W-2 & 1099 e-sign offer review',
    ],
  },
]

const PROFESSIONAL_REFERENCE_ROWS = [
  {
    label: 'One-Time $5 Stripe Photo ID Check',
    detail:
      'Complete a quick government photo ID and live-selfie check once ($0 when applying through an employer-sponsored job link or redeeming a $5 Career Gift Voucher).',
  },
  {
    label: '$0/mo Free for Life',
    detail:
      'Zero monthly subscription tiers, zero paywalled listings, and zero paid spotlight rankings—every verified Professional gets the same complete access.',
  },
  {
    label: 'Instant Resume Auto-Fill & 5-Panel Profile',
    detail:
      'Upload your PDF resume to auto-fill your structured profile across skills, work history, credentials, pay floor, and work-mode preferences.',
  },
  {
    label: 'Automatic Resume Matching (TrueFit™) Previews',
    detail:
      'See your exact match score before applying, with unlimited applications to every open role where you score 40% or higher.',
  },
  {
    label: 'Upfront Pay & 3-Step Verified Employers Only',
    detail:
      'Every employer is domain- and business-verified with active 30-day roles and mandatory upfront pay ranges—zero ghost roles or fake recruiter bots.',
  },
  {
    label: '3-Way Profile Privacy & Encrypted Resume Storage',
    detail:
      'Switch anytime between Open to Employers, Private Account, or This Application Only. Your resume is never indexed by search engines or sold to data brokers.',
  },
  {
    label: 'Preferred-Name Secure Chat & Digital E-Sign Offers',
    detail:
      'Receive unlimited $0 employer invitations, chat using your Preferred Name without exposing your personal phone number, track interviews, and e-sign W-2 or 1099 offers in-app.',
  },
  {
    label: 'Optional $5 Legal-Name Recheck & $5 Gift Vouchers',
    detail:
      'Update your verified legal name anytime it changes, and sponsor friends, graduates, or colleagues for life with $5 Career Gift Vouchers (/gift).',
  },
]

const PROFESSIONAL_FAQS = [
  {
    q: 'Why is there a one-time $5 identity verification fee?',
    a: 'A one-time $5 Stripe Government ID + live selfie check keeps bots, fake profiles, and spam off SpecialSauce.io so every verified Employer knows you are a real person—and it covers your membership for life with $0/mo recurring fees.',
  },
  {
    q: 'Are there any monthly subscriptions or paid spotlight tiers?',
    a: 'No. Every ID-verified Professional stands on equal merit-based footing in Employer Talent Directory search with unlimited applications to open roles where you score 40%+ on automatic resume matching (TrueFit™) and unlimited direct Employer invitations at $0/mo forever.',
  },
  {
    q: 'How does the $5 Career Gift work?',
    a: 'Anyone can purchase 1, 5, 10, or 25 gift codes at $5 each with no account required. Gift codes never expire and cover the recipient’s one-time $5 verification fee while they verify with their own government ID and selfie.',
  },
  {
    q: 'What if my legal name changes later?',
    a: 'Your one-time $5 verification stays active for life under your verified legal name. If your legal name changes later (such as after marriage), you can complete a quick $5 government ID recheck anytime from Membership settings.',
  },
]

export default function ProfessionalPricingPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-white flex flex-col justify-between">
      <PublicHeader />

      <div className="flex-1">
        {/* Hero Header */}
        <section className="relative overflow-hidden bg-[#0b1220] border-b border-slate-800 py-12 sm:py-16 mb-10 sm:mb-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage: 'radial-gradient(#38bdf8 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          <div className="relative z-10 px-4 sm:px-6 md:px-12 max-w-5xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs sm:text-sm font-extrabold uppercase tracking-wide">
              <span>🛡️ Verified Professional Access · Equal Merit-Based Visibility · Zero Monthly Fees</span>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight [text-wrap:balance]">
              Verify Once for $5 ·{' '}
              <span className="text-sky-400">Free for Life</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Every ID-verified Professional stands on equal footing. Verify your identity once for <strong className="text-sky-300">$5</strong> via <GlossaryTerm slug="stripe-identity" tone="sky">Stripe Photo ID</GlossaryTerm> and enjoy unlimited applications to open roles where you score 40%+ on <GlossaryTerm slug="truefit" tone="sky">TrueFit™ resume matching</GlossaryTerm>, equal merit-based Talent Directory visibility, and unlimited direct Employer invitations at <strong className="text-white">$0/mo forever</strong>.
            </p>
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pb-16 sm:pb-20 space-y-16">
          {/* Single Prominent Verified Professional Plan Container */}
          <section className="bg-[#0f172a] text-white p-6 sm:p-10 rounded-2xl border-2 border-[#0077D4] shadow-[0_0_32px_rgba(0,119,212,0.16)] relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-[#0077D4] text-white text-xs font-black uppercase tracking-wider px-4 py-1.5 rounded-bl-xl">
              ★ One-Time Verification · Free for Life
            </div>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pt-3 pb-7 border-b border-slate-800/80">
              <div className="space-y-3 max-w-2xl">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-sky-400">
                  Verified Professional Membership
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  Verified Professional
                </h2>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-4xl sm:text-5xl font-black text-white">$5</span>
                  <span className="text-sm sm:text-base font-bold text-slate-300">
                    one-time ID check · $0/mo forever
                  </span>
                </div>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Verify your identity once via Stripe Identity and unlock full, equal-footing access to every verified employer and bot-free open role on SpecialSauce.io for life—with zero monthly subscriptions and zero paid spotlight boosting.
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href="/signup/professional"
                  className="inline-flex items-center justify-center w-full lg:w-auto px-8 py-3.5 bg-[#0077D4] hover:bg-[#0284C7] text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Verify Once ($5) &amp; Unlock Free for Life →
                </Link>
              </div>
            </div>

            {/* Word-Conservative Grouped Checklists Directly Inside the Plan */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-7">
              {PROFESSIONAL_CHECKLIST_GROUPS.map((group) => (
                <div key={group.heading}>
                  <div className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 mb-3">
                    {group.heading}
                  </div>
                  <ul className="space-y-2.5 text-sm text-slate-200">
                    {group.items.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 leading-snug">
                        <span className="text-sky-400 font-bold shrink-0">✓</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed mt-7 pt-5 border-t border-slate-800/80">
              One-time $5 identity verification unlocks free-for-life application access under your verified legal name. Updating your legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.
            </p>
          </section>

          {/* How Your Lifetime Membership Works — Unboxed Typographic Reference */}
          <section className="space-y-6">
            <div className="max-w-3xl space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                Plain-English Feature Reference
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                How Your Lifetime Membership Works
              </h2>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                Every verified Professional receives the exact same complete toolset—no premium tiers, no paywalled roles, and no pay-to-boost rankings.
              </p>
            </div>

            <dl className="divide-y divide-slate-800/70 border-y border-slate-800/70">
              {PROFESSIONAL_REFERENCE_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-8"
                >
                  <dt className="sm:w-72 shrink-0 text-sm font-medium text-slate-100">
                    {row.label}
                  </dt>
                  <dd className="text-sm text-slate-400 leading-relaxed">
                    {row.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Sleek $5 Career Gift Band — No Nested Card Clutter */}
          <section id="career-gift" className="border-y border-slate-800/80 py-10 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  🛡️ Career Gift Vouchers · Never Expire
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Give the $5 Career Gift That Lasts a Lifetime
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Know a graduating student, a friend or family member between jobs, or someone making a career change? One $5 gift covers their one-time identity verification and unlocks $0/mo lifetime access to verified Employers—with zero recurring fees.
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href="/gift"
                  className="inline-flex items-center justify-center w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-sm sm:text-base font-black shadow-md transition-colors"
                >
                  Send a $5 Career Gift →
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 border border-slate-800 rounded-xl bg-[#0b1220] overflow-hidden">
              {[
                { qty: 1, label: '1 Gift', price: '$5', sub: 'For a friend, graduate, or loved one' },
                { qty: 5, label: '5 Gifts', price: '$25', sub: 'Help five people in your circle' },
                { qty: 10, label: '10 Gifts', price: '$50', sub: 'Great for mentors, families, or teams' },
                { qty: 25, label: '25 Gifts', price: '$125', sub: 'Sponsor a classroom or community group' },
              ].map((pack) => (
                <Link
                  key={pack.qty}
                  href={`/gift?qty=${pack.qty}`}
                  className="group p-5 hover:bg-[#0f172a] transition-colors flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                      {pack.label}
                    </span>
                    <span className="text-xs font-bold text-slate-500 group-hover:text-sky-300 transition-colors">
                      Select →
                    </span>
                  </div>
                  <div className="mt-2 text-2xl sm:text-3xl font-black text-white">
                    {pack.price}
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-snug">
                    {pack.sub}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* Professional & Gift FAQs — Hairline-Divided Rows */}
          <section className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Professional Pricing FAQ
            </h2>
            <dl className="divide-y divide-slate-800/80 border-y border-slate-800/80">
              {PROFESSIONAL_FAQS.map((item) => (
                <div
                  key={item.q}
                  className="py-5 flex flex-col md:flex-row md:items-baseline gap-2 md:gap-10"
                >
                  <dt className="md:w-80 shrink-0 text-sm sm:text-base font-bold text-white">
                    {item.q}
                  </dt>
                  <dd className="text-sm text-slate-300 leading-relaxed">
                    {item.a}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Subtle Audience Switch Link */}
          <div className="text-center text-sm text-slate-400 pt-2">
            Hiring for your company?{' '}
            <Link
              href="/employer-pricing"
              className="font-bold text-emerald-400 hover:text-emerald-300 underline underline-offset-4"
            >
              View Employer Pricing →
            </Link>
          </div>
        </main>
      </div>

      <PublicFooter />
    </div>
  )
}
