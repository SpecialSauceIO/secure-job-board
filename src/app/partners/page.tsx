import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export const metadata: Metadata = {
  alternates: { canonical: '/partners' },
  title: 'Workforce & Education Partners | SpecialSauce.io',
  description:
    'Sponsor verified 90-day direct-hire access for students, veterans, and job seekers alongside regional Employer Passes—under the $10,000 federal micro-purchase threshold with FERPA & WIOA aggregate reporting.',
}

const PARTNER_AUDIENCES = [
  {
    badge: 'Higher Education',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    title: 'Colleges, Universities & Technical Institutes',
    body: 'Equip graduates and career centers with verified direct-hire access—zero personal credit cards and zero spam recruiters.',
  },
  {
    badge: 'Public Workforce',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    title: 'Regional Workforce Solutions & WIOA Boards',
    body: 'Activate both sides of your regional hiring loop below the $10,000 federal 2 CFR 200.320 threshold, with aggregate-only reporting.',
  },
  {
    badge: 'Veteran & Nonprofit',
    badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    title: 'Veteran & Military Spouse Programs',
    body: 'Connect transitioning service members and military spouses with verified employers through a private 2-Stage Privacy Handshake.',
  },
]

const FOUR_STEP_FLOW = [
  {
    num: '01',
    accent: 'text-sky-400',
    title: 'Self-Serve Micro-Purchase Checkout',
    body: 'Pick a published seat block and pay upfront via institutional P-Card or ACH through Stripe—no custom RFP delays.',
  },
  {
    num: '02',
    accent: 'text-amber-300',
    title: 'Institutional Verification Gate',
    body: 'We confirm academic, government workforce, or nonprofit eligibility (staffing agencies are automatically refunded) and unlock your codes in /dashboard/partner.',
  },
  {
    num: '03',
    accent: 'text-emerald-400',
    title: 'Zero-Card Participant & Employer Activation',
    body: 'Share SS-PRO codes for 90-day Sponsored Professional seats (auto-stepping down to $0/mo Explorer on Day 91) and SS-EMP codes for vetted regional employers.',
  },
  {
    num: '04',
    accent: 'text-sky-400',
    title: 'Seat Roster & Aggregate Outcomes',
    body: 'Audit seat claims, rotate or revoke codes, and view aggregate hiring outcomes without exposing Private Resume Vaults or messages.',
  },
]

const MICRO_PURCHASE_PACKAGES = [
  {
    tier: 'campus_pilot',
    badge: 'Under $2,500 P-Card Tier',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    name: 'Campus & Chapter Pilot',
    price: '$2,250',
    proSeats: 50,
    empPasses: 10,
    maxIdChecks: 150,
    budgetNote: 'Fits departmental P-Card budgets under $2,500.',
    ctaClass: 'bg-slate-800 hover:bg-[#0077D4] border border-slate-700 hover:border-sky-500 text-white',
  },
  {
    tier: 'regional_pack',
    badge: 'Under $5,000 Director Tier',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    name: 'Regional Program Pack',
    price: '$4,450',
    proSeats: 100,
    empPasses: 15,
    maxIdChecks: 250,
    budgetNote: 'Fits dean or director authorization under $5,000.',
    ctaClass: 'bg-[#0077D4] hover:bg-[#0284C7] text-white',
  },
  {
    tier: 'workforce_board_pack',
    badge: 'Under $10,000 Federal Threshold',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    name: 'Workforce Board Pack',
    price: '$9,450',
    proSeats: 225,
    empPasses: 30,
    maxIdChecks: 525,
    budgetNote: 'Below the $10,000 federal 2 CFR 200.320 threshold.',
    ctaClass: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
  },
]

export default function PartnersPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] text-white font-sans flex flex-col justify-between">
      <PublicHeader />

      <main className="flex-1 max-w-6xl mx-auto w-full px-5 sm:px-6 md:px-10 pt-12 sm:pt-16 pb-16 space-y-12">
        <section className="text-center space-y-5 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-4 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
            The World&apos;s First Secured Workforce Ecosystem™ • Institutional Partners
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.12]">
            Launch a Verified Regional{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#10B981]">
              Direct-Hire Loop
            </span>{' '}
            in One Micro-Purchase
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl mx-auto">
            Fund 90-day Sponsored Professional Seats and Regional Employer Passes together—with{' '}
            <strong className="text-white">$0 hiring commissions</strong> and direct hiring through each employer&apos;s own HR stack.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/partners/enroll"
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm sm:text-base font-black transition-colors shadow-lg"
            >
              Enroll Your Institution →
            </Link>
            <Link
              href="/signup"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm font-extrabold transition-colors"
            >
              Redeem a Partner Code
            </Link>
            <Link
              href="/dashboard/partner"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-sky-400/60 text-slate-200 hover:text-white text-sm font-bold transition-colors"
            >
              Partner Sign-In
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PARTNER_AUDIENCES.map((aud) => (
            <div
              key={aud.title}
              className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-2.5"
            >
              <span
                className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${aud.badgeClass}`}
              >
                {aud.badge}
              </span>
              <h2 className="text-lg font-extrabold text-white leading-snug">{aud.title}</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{aud.body}</p>
            </div>
          ))}
        </section>

        <section id="how-it-works" className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-6 scroll-mt-28">
          <div className="space-y-1.5 max-w-2xl">
            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
              How Institutional Blocks Work
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Enrollment to Verified Hires in 4 Steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FOUR_STEP_FLOW.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-2"
              >
                <div className={`text-xs font-black uppercase tracking-widest ${step.accent}`}>
                  Step {step.num}
                </div>
                <h3 className="text-base font-extrabold text-white">{step.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="rounded-2xl border border-sky-500/35 bg-[#0f172a] p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  Participant Seat Code
                </span>
                <code className="text-xs font-bold text-sky-300 bg-sky-500/10 border border-sky-500/30 px-2 py-0.5 rounded">
                  SS-PRO-XXXX-XXXX
                </code>
              </div>
              <ul className="space-y-1.5 text-sm text-slate-300">
                <li>• Waives the $5 ID fee (<strong className="text-white">zero personal card</strong>).</li>
                <li>• <strong className="text-white">90 days of Professional access</strong> (15 Protected Apps/mo, Private Resume Vault).</li>
                <li>• Auto-steps down on <strong className="text-white">Day 91 to $0/mo Explorer</strong> forever.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-500/35 bg-[#0f172a] p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Regional Employer Pass Code
                </span>
                <code className="text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded">
                  SS-EMP-XXXX-XXXX
                </code>
              </div>
              <ul className="space-y-1.5 text-sm text-slate-300">
                <li>• Zero-card activation after domain, EIN, and admin Stripe ID checks.</li>
                <li>• Includes <strong className="text-white">1 sponsored Active Protected Role</strong> + <strong className="text-white">10 Bridge ID checks</strong>.</li>
                <li>• Employers hire directly with <strong className="text-white">$0 commission</strong>.</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="packages" className="space-y-6">
          <div className="text-center space-y-1.5 max-w-2xl mx-auto">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Published Micro-Purchase Pricing
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              One-Time Institutional Seat Blocks
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {MICRO_PURCHASE_PACKAGES.map((pkg) => (
              <div
                key={pkg.tier}
                className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 flex flex-col justify-between space-y-5 shadow-md"
              >
                <div className="space-y-4">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${pkg.badgeClass}`}
                  >
                    {pkg.badge}
                  </span>

                  <div>
                    <h3 className="text-xl font-black text-white">{pkg.name}</h3>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">{pkg.price}</span>
                      <span className="text-xs font-bold text-slate-400">one-time</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">{pkg.budgetNote}</p>

                  <ul className="space-y-2 pt-3 border-t border-slate-800 text-sm text-slate-200">
                    <li className="flex items-start gap-2">
                      <span className="text-sky-400 font-bold">✓</span>
                      <span><strong className="text-white">{pkg.proSeats} Sponsored 90-Day Professional Seats</strong></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span><strong className="text-white">{pkg.empPasses} Regional Employer Passes</strong></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>Up to <strong className="text-white">{pkg.maxIdChecks} government-ID checks</strong> funded</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-sky-400 font-bold">✓</span>
                      <span>Aggregate reporting in /dashboard/partner</span>
                    </li>
                  </ul>
                </div>

                <Link
                  href={`/partners/enroll?tier=${encodeURIComponent(pkg.tier)}`}
                  className={`w-full py-3 rounded-xl text-center text-sm font-black transition-colors ${pkg.ctaClass}`}
                >
                  Select {pkg.name} →
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-5">
          <div className="space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              FERPA / WIOA &amp; Grant Compliance
            </span>
            <h2 className="text-2xl font-black text-white tracking-tight">
              Privacy By Design for Public &amp; Academic Sponsors
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-1.5">
              <h3 className="text-sm font-extrabold text-white">Zero Raw ID Custody</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                IDs, selfies, and SSNs are never stored on our servers—every check runs at the perimeter via Stripe Identity.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-1.5">
              <h3 className="text-sm font-extrabold text-white">Aggregate Outcomes Only</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Audit seat claims and aggregate hiring handshakes while Private Resume Vaults, messages, and pay preferences stay strictly private.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-1.5">
              <h3 className="text-sm font-extrabold text-white">Direct-Hire Integrity</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Reserved for accredited schools, public workforce boards, and nonprofits. Staffing agencies are excluded and auto-refunded.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-800">
            <p className="text-xs text-slate-400">
              Need FERPA, WIOA, or IT security specs for your grant packet?
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/partners/compliance"
                className="px-4 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-extrabold text-amber-300 transition-colors"
              >
                FERPA &amp; WIOA Compliance Guide →
              </Link>
              <Link
                href="/security?view=technical"
                className="px-4 py-2 rounded-xl border border-slate-700 bg-[#0f172a] hover:border-sky-400 text-xs font-bold text-sky-300 transition-colors"
              >
                Security Specs →
              </Link>
              <Link
                href="/partners/enroll"
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-black text-slate-950 transition-colors"
              >
                Enroll Institution →
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
