import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export const metadata: Metadata = {
  alternates: { canonical: '/partners' },
  title: 'Workforce & Education Partners | SpecialSauce.io',
  description:
    'Sponsor verified 90-day direct-hire access for students, veterans, and regional job seekers alongside Founding Employer Passes for vetted local employers—structured below the $10,000 federal micro-purchase threshold with FERPA & WIOA aggregate-only reporting.',
}

const PARTNER_AUDIENCES = [
  {
    badge: 'Higher Education',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    title: 'Community Colleges, Universities & Technical Institutes',
    body: 'Equip graduating classes, career centers, and technical program groups with verified direct-hire access—zero personal credit cards required and zero spam recruiters.',
  },
  {
    badge: 'Public Workforce',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    title: 'Regional Workforce Solutions & WIOA Boards',
    body: 'Activate both sides of your regional hiring loop in a single micro-purchase package below the $10,000 federal 2 CFR 200.320 threshold, with aggregate-only reporting.',
  },
  {
    badge: 'Veteran & Nonprofit',
    badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    title: 'Veteran & Military Spouse Transition Programs',
    body: 'Help transitioning service members, military spouses, and nonprofit program participants connect directly with verified employers through a private 2-Stage Privacy Handshake.',
  },
]

const FOUR_STEP_FLOW = [
  {
    num: '01',
    accent: 'text-sky-400',
    title: 'Self-Serve Upfront Enrollment & Micro-Purchase Checkout',
    body: 'Select a published institutional seat block and complete one-time payment upfront via institutional P-Card or ACH through Stripe Checkout—no multi-week sales calls or custom RFP delays.',
  },
  {
    num: '02',
    accent: 'text-amber-300',
    title: 'Institutional Verification Gate',
    body: 'Special Sauce Operations confirms direct academic, government workforce, or tax-exempt nonprofit eligibility—excluding third-party recruiting firms and fee-charging staffing agencies, which are automatically refunded in full—and unlocks your two distribution codes inside /dashboard/partner.',
  },
  {
    num: '03',
    accent: 'text-emerald-400',
    title: 'Zero-Card Participant & Regional Employer Activation',
    body: 'Share your SS-PRO code with participants (90 days of Sponsored Professional access with $0 personal card required, stepping down automatically on Day 91 to $0/mo Explorer forever) and your SS-EMP code with vetted regional employers (waiving the $25 verification fee to unlock 1 Active Protected Role + up to 10 sponsored Verified Hiring Bridge checks).',
  },
  {
    num: '04',
    accent: 'text-sky-400',
    title: 'Seat License Roster & Aggregate Outcome Visibility',
    body: 'Audit which participant emails and employer domains claimed your funded seats or passes—rotate leaked codes, pause claims, or revoke unauthorized redemptions to restore seats—and view aggregate hiring outcomes without exposing Private Resume Vaults, messages, or application transcripts.',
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
    budgetNote: 'Structured for departmental P-Card budgets typically under $2,500.',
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
    budgetNote: 'Structured for dean, director, or chapter authorization typically under $5,000.',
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
    budgetNote: 'Structured below the $10,000 federal 2 CFR 200.320 micro-purchase threshold.',
    ctaClass: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
  },
]

export default function PartnersPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] text-white font-sans flex flex-col justify-between">
      <PublicHeader />

      <main className="flex-1 max-w-6xl mx-auto w-full px-5 sm:px-6 md:px-10 pt-14 sm:pt-20 pb-20 space-y-16">
        {/* 1. Hero & 3-Sided Ecosystem Value Proposition */}
        <section className="text-center space-y-6 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
            The World&apos;s First Secured Workforce Ecosystem™ • Institutional &amp; Workforce Partners
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.12]">
            Stand Up a Verified Regional{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#10B981]">
              Direct-Hire Loop
            </span>{' '}
            in One Micro-Purchase
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-3xl mx-auto">
            Fund 90-day Sponsored Professional Seats for your graduates, veterans, and job seekers alongside Sponsored Founding Employer Passes for vetted regional employers—with <strong className="text-white">$0 direct W-2 or 1099 / C2C hiring commissions</strong> and direct off-platform hiring through each employer&apos;s own HR stack.
          </p>

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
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
              Redeem a Seat or Employer Pass Code
            </Link>
            <Link
              href="/dashboard/partner"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-sky-400/60 text-slate-200 hover:text-white text-sm font-bold transition-colors"
            >
              Partner Block Sign-In
            </Link>
          </div>
        </section>

        {/* Built For 3 Institutional Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PARTNER_AUDIENCES.map((aud) => (
            <div
              key={aud.title}
              className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${aud.badgeClass}`}
                >
                  {aud.badge}
                </span>
                <h2 className="text-lg font-extrabold text-white leading-snug">
                  {aud.title}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">{aud.body}</p>
              </div>
            </div>
          ))}
        </section>

        {/* 2. How the Two-Sided Institutional Block Works (4-Step Flow) */}
        <section id="how-it-works" className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-10 space-y-8 scroll-mt-28">
          <div className="space-y-2 max-w-3xl">
            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
              How Two-Sided Institutional Blocks Work
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              From Enrollment to Verified Direct Hires in 4 Plain Steps
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Every seat block pairs verified job seekers with verified regional employers inside the same Secured Workforce Ecosystem™—without personal credit cards, spam bots, or placement fees.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {FOUR_STEP_FLOW.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 space-y-2.5"
              >
                <div className={`text-xs font-black uppercase tracking-widest ${step.accent}`}>
                  Step {step.num}
                </div>
                <h3 className="text-lg font-extrabold text-white">{step.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>

          {/* Dual Code Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
            <div className="rounded-2xl border border-sky-500/35 bg-[#0f172a] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  Participant Seat Code
                </span>
                <code className="text-xs font-bold text-sky-300 bg-sky-500/10 border border-sky-500/30 px-2.5 py-0.5 rounded">
                  SS-PRO-XXXX-XXXX
                </code>
              </div>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Waives the $5 verification fee with <strong className="text-white">zero personal card required</strong>.</li>
                <li>• Completes real-person verification via Stripe Identity for a lifetime Verified Shield.</li>
                <li>• Unlocks <strong className="text-white">90 days of full Professional access</strong> (15 Protected Applications/mo at 40%+ TrueFit Score™, Private Resume Vault, badges, and unlimited inbound employer invitations).</li>
                <li>• Steps down automatically on <strong className="text-white">Day 91 to $0/mo Explorer forever</strong>—zero surprise post-program bills.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-500/35 bg-[#0f172a] p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Regional Employer Pass Code
                </span>
                <code className="text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded">
                  SS-EMP-XXXX-XXXX
                </code>
              </div>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Waives the $25 verification fee for invited regional employers (no card required).</li>
                <li>• Employers still complete full <strong className="text-white">business domain, Federal EIN, and admin Stripe Identity checks</strong>.</li>
                <li>• Unlocks <strong className="text-white">1 non-reusable Active Protected Role</strong> plus <strong className="text-white">up to 10 sponsored Verified Hiring Bridge (ss_inv_) applicant ID checks</strong> in $0/mo Practice Mode.</li>
                <li>• Employers hire directly through their own HR stack with <strong className="text-white">$0 hiring commissions</strong>.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* 3. Published Institutional Micro-Purchase Packages */}
        <section id="packages" className="space-y-6">
          <div className="text-center space-y-2 max-w-3xl mx-auto">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Published Institutional Micro-Purchase Pricing
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              Transparent One-Time Seat Blocks
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Every package is priced below standard institutional procurement thresholds for fast P-Card or ACH approval.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {MICRO_PURCHASE_PACKAGES.map((pkg) => (
              <div
                key={pkg.tier}
                className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 sm:p-7 flex flex-col justify-between space-y-6 shadow-md"
              >
                <div className="space-y-4">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${pkg.badgeClass}`}
                  >
                    {pkg.badge}
                  </span>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-white">{pkg.name}</h3>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">{pkg.price}</span>
                      <span className="text-xs font-bold text-slate-400">one-time package</span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {pkg.budgetNote}
                  </p>

                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-200">
                    <li className="flex items-start gap-2">
                      <span className="text-sky-400 font-bold">✓</span>
                      <span>
                        <strong className="text-white">{pkg.proSeats} Sponsored 90-Day Professional Seats</strong> (auto-steps down to $0/mo Explorer on Day 91)
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>
                        <strong className="text-white">{pkg.empPasses} Sponsored Founding Employer Passes</strong> (1 Protected Role + up to 10 Bridge checks each)
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>
                        Up to <strong className="text-white">{pkg.maxIdChecks} total government-ID verifications</strong> funded
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-sky-400 font-bold">✓</span>
                      <span>Aggregate-only utilization dashboard in /dashboard/partner</span>
                    </li>
                  </ul>
                </div>

                <Link
                  href={`/partners/enroll?tier=${encodeURIComponent(pkg.tier)}`}
                  className={`w-full py-3.5 rounded-xl text-center text-sm font-black transition-colors ${pkg.ctaClass}`}
                >
                  Select {pkg.name} →
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Public-Sector, FERPA/WIOA & Grant-Readiness Compliance Section */}
        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-10 space-y-6">
          <div className="space-y-2 max-w-3xl">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Public-Sector, FERPA / WIOA &amp; Grant-Readiness Compliance
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Privacy By Design for Colleges, Workforce Boards &amp; Veteran Programs
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-2">
              <h3 className="text-base font-extrabold text-white">
                Zero Raw Identity Document Custody
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Raw driver&apos;s licenses, passports, selfie biometrics, and Social Security Numbers are never stored on SpecialSauce.io servers; government-ID checks run strictly at the perimeter via Stripe Identity.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-2">
              <h3 className="text-base font-extrabold text-white">
                Seat License Roster &amp; Aggregate Outcome Reporting (FERPA &amp; WIOA)
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Sponsoring institutions can audit which participant emails and employer domains claimed their funded seats or passes (and rotate codes or revoke unauthorized claims for grant/P-Card accountability) plus view aggregate hiring handshakes—while Private Resume Vault files, confidential 1-on-1 messages, individual job application transcripts, salary preferences, and perimeter Stripe Identity documents remain strictly isolated and inaccessible to sponsors.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-2">
              <h3 className="text-base font-extrabold text-white">
                Strict Anti-Brokerage &amp; Direct-Hire Integrity
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Institutional blocks are reserved exclusively for accredited educational institutions, public workforce agencies, and tax-exempt workforce or veteran programs. Commercial recruiting firms, staffing agencies, and placement-fee brokers are prohibited and automatically refunded.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-800">
            <p className="text-xs sm:text-sm text-slate-400">
              Need technical cryptography, AES-256, TLS 1.3, and RLS documentation for your IT or grant review packet?
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/partners/compliance"
                className="px-4 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs sm:text-sm font-extrabold text-amber-300 transition-colors"
              >
                Read the FERPA, WIOA &amp; Micro-Purchase Compliance Guide →
              </Link>
              <Link
                href="/security?view=technical"
                className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0f172a] hover:border-sky-400 text-xs sm:text-sm font-bold text-sky-300 transition-colors"
              >
                🛡️ View Security &amp; Technical Specs →
              </Link>
              <Link
                href="/partners/enroll"
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs sm:text-sm font-black text-slate-950 transition-colors"
              >
                Enroll Your Institution →
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
