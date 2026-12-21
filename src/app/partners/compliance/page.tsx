import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { LEGAL_CONFIG } from '@/constants/legal'

export const metadata: Metadata = {
  alternates: { canonical: '/partners/compliance' },
  title: 'FERPA, WIOA & Micro-Purchase Compliance Guide | SpecialSauce.io',
  description:
    'Plain-English privacy, grant-alignment, and micro-purchase procurement reference for colleges, universities, veteran transition programs, and public workforce boards evaluating SpecialSauce.io institutional seat blocks.',
}

const PROCUREMENT_TIERS = [
  {
    name: 'Campus & Chapter Pilot',
    price: '$2,250',
    seats: '50 Sponsored 90-Day Professional Seats',
    passes: '10 Sponsored Founding Employer Passes',
    checks: 'Up to 150 government-ID checks',
    authority: 'Structured for departmental P-Card limits typically under $2,500',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    href: '/partners/enroll?tier=campus_pilot',
  },
  {
    name: 'Regional Program Pack',
    price: '$4,450',
    seats: '100 Sponsored 90-Day Professional Seats',
    passes: '15 Sponsored Founding Employer Passes',
    checks: 'Up to 250 government-ID checks',
    authority: 'Structured for dean, director, or chapter authorization typically under $5,000',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-300',
    href: '/partners/enroll?tier=regional_pack',
  },
  {
    name: 'Workforce Board Pack',
    price: '$9,450',
    seats: '225 Sponsored 90-Day Professional Seats',
    passes: '30 Sponsored Founding Employer Passes',
    checks: 'Up to 525 government-ID checks',
    authority: 'Structured below the $10,000 federal 2 CFR 200.320 micro-purchase threshold',
    badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    href: '/partners/enroll?tier=workforce_board_pack',
  },
]

export default function PartnersCompliancePage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] text-white font-sans flex flex-col justify-between">
      <PublicHeader />

      <main className="flex-1 max-w-5xl mx-auto w-full px-5 sm:px-6 md:px-10 pt-14 sm:pt-20 pb-20 space-y-12">
        {/* Hero Section */}
        <section className="text-center space-y-5 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            Institutional Privacy, Grant &amp; Procurement Guide
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.12]">
            FERPA, WIOA &amp; Micro-Purchase Readiness
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
            A plain-English reference for Career Services Deans, Veteran Program Directors, Workforce Solutions / WIOA Board Officers, and Purchasing Reviewers explaining how <strong className="text-white">Special Sauce Solutions LLC</strong> structures institutional seat and Founding Employer Pass blocks—delivering verified regional direct-hire loops without student PII custody risk, surprise participant billing, or multi-month RFP bottlenecks.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/partners#packages"
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-sky-400 text-sky-300 hover:text-white text-sm font-extrabold transition-colors"
            >
              View Partner Packages →
            </Link>
            <Link
              href="/partners/enroll"
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-black transition-colors"
            >
              Enroll Your Institution →
            </Link>
          </div>
        </section>

        {/* Section A — Micro-Purchase & Public Funding Alignment */}
        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Section A • No-RFP Thresholds &amp; Grant Alignment
            </span>
            <h2 className="text-2xl font-black text-white">
              Micro-Purchase &amp; Public Funding Alignment
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Published commercial seat-block tiers are priced as fixed one-time packages so institutions can purchase directly under standard departmental, dean, or federal micro-purchase authorities without custom RFP cycles (note: exact procurement thresholds vary by institution, state, and local board policy).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PROCUREMENT_TIERS.map((tier) => (
              <div
                key={tier.name}
                className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold text-white">{tier.name}</h3>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-black ${tier.badgeClass}`}>
                      {tier.price}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    <li>• {tier.seats}</li>
                    <li>• {tier.passes}</li>
                    <li>• {tier.checks}</li>
                  </ul>
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-800 leading-relaxed">
                    {tier.authority}.
                  </p>
                </div>
                <Link
                  href={tier.href}
                  className="text-xs font-extrabold text-amber-300 hover:text-amber-200 transition-colors"
                >
                  Select {tier.name} →
                </Link>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <strong className="text-white">Common Program Funding Fit:</strong> Institutional seat blocks are structured for compatibility with WIOA Title I career and employment services, Perkins V career and technical education placement initiatives, veteran and military spouse transition programs, and state or philanthropic skills-first workforce grants.
          </div>
        </section>

        {/* Section B — Seat License Roster & Aggregate Outcome Reporting */}
        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-4">
          <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
            Section B • Seat License Roster &amp; Aggregate Outcome Reporting
          </span>
          <h2 className="text-2xl font-black text-white">
            FERPA &amp; WIOA Privacy By Design
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sponsoring institutions can audit which participant emails and employer domains claimed their funded seats or passes (and rotate codes, edit domain locks, or revoke unauthorized claims for grant and P-Card accountability) plus view aggregate hiring handshakes—while <strong className="text-white">Private Resume Vault files, confidential 1-on-1 messages, individual job application transcripts, salary preferences, and perimeter Stripe Identity documents remain strictly isolated and inaccessible to sponsors</strong>:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="rounded-2xl border border-emerald-500/30 bg-[#0f172a] p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                What Partners See (License Stewardship &amp; Aggregates)
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300">
                <li>• License roster of claimed participant emails &amp; employer domains (with CSV export)</li>
                <li>• Seat status, ID Shield status (Verified / Pending) &amp; 1-click revoke/restore controls</li>
                <li>• Code rotation, per-code pause &amp; allowed participant email domain locks</li>
                <li>• Aggregate Protected Roles published &amp; 2-Stage Privacy Handshake counts</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-rose-500/30 bg-[#0f172a] p-4 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                What Partners Never Access
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300">
                <li>• Individual student or veteran Private Resume Vault PDFs</li>
                <li>• Confidential 1-on-1 messages or individual job application transcripts</li>
                <li>• Salary preferences, dealbreakers, or perimeter Stripe Identity documents</li>
                <li>• Raw government ID scans, selfie biometrics, or SSNs</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section C — Zero Raw Identity Document Custody & Billing Protection */}
        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Section C • Security Perimeter &amp; Participant Protection
            </span>
            <h2 className="text-2xl font-black text-white">
              Zero Raw Identity Document Custody &amp; Participant Billing Protection
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-2">
              <h3 className="text-base font-extrabold text-white">
                Perimeter Identity Verification (Stripe Identity)
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Special Sauce Solutions LLC never stores raw driver&apos;s licenses, passport photos, selfie biometrics, or Social Security Numbers on SpecialSauce.io infrastructure. Government-ID verification executes strictly at the perimeter through Stripe Identity, returning only a verified status confirmation.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 space-y-2">
              <h3 className="text-base font-extrabold text-white">
                Zero Personal Card &amp; Automatic Day-91 Explorer Step-Down
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Participants redeem <code className="text-sky-300">SS-PRO-...</code> codes with zero personal payment card required. After 90 days of full Professional access, accounts transition automatically on Day 91 to <strong className="text-white">$0/mo Explorer forever</strong>—preserving their Verified Shield while preventing post-program surprise charges.
              </p>
            </div>
          </div>
        </section>

        {/* Section D — Direct-Hire & Anti-Brokerage Safeguards */}
        <section className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-4">
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            Section D • Direct-Hire Integrity
          </span>
          <h2 className="text-2xl font-black text-white">
            Direct-Hire &amp; Anti-Brokerage Safeguards ($0 Placement Fees)
          </h2>
          <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
            <li>
              • <strong className="text-white">Manual Operations Eligibility Gate:</strong> Every institutional checkout enters a brief Operations verification review before codes unlock. Commercial recruiting firms, third-party staffing agencies, and fee-charging brokers are prohibited and automatically refunded in full.
            </li>
            <li>
              • <strong className="text-white">Full Employer Verification on Every Pass:</strong> Regional employers redeeming an <code className="text-emerald-300">SS-EMP-...</code> Regional Employer Pass activate with zero card required, but still complete corporate domain verification, Federal EIN &amp; entity confirmation, and a 1-time admin Stripe Identity check before publishing their Protected Role.
            </li>
            <li>
              • <strong className="text-white">$0 Hiring Commissions:</strong> Employers interview and hire directly through their own company HR workflow with $0 direct W-2 or 1099 / C2C placement fees across the entire Secured Workforce Ecosystem™.
            </li>
          </ul>
        </section>

        {/* Vendor Reference Summary Box */}
        <section className="rounded-3xl border border-slate-800 bg-[#0f172a] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Purchasing &amp; Vendor Reference
              </span>
              <h2 className="text-xl font-black text-white mt-0.5">
                Vendor Summary for Institutional Buyers
              </h2>
            </div>
            <Link
              href="/security?view=technical"
              className="rounded-xl border border-slate-700 bg-[#0b1220] hover:border-sky-400 px-4 py-2 text-xs font-bold text-sky-300 transition-colors"
            >
              🛡️ Technical Cryptography &amp; RLS Specs →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Legal Entity
              </div>
              <div className="font-bold text-white">{LEGAL_CONFIG.legalEntityName}</div>
              <div className="text-slate-400">Texas Limited Liability Company</div>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Mailing Address
              </div>
              <div className="font-semibold text-slate-200">5900 Balcones Dr #34619</div>
              <div className="text-slate-400">Austin, TX 78731</div>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Checkout &amp; Support Contacts
              </div>
              <div className="text-slate-200">Self-serve Stripe P-Card / card checkout with instant receipt</div>
              <div className="text-sky-300 font-semibold">
                support@specialsauce.io · {LEGAL_CONFIG.supportEmail}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800">
            <Link
              href="/partners"
              className="text-xs font-bold text-slate-400 hover:text-white transition-colors"
            >
              ← Back to Workforce &amp; Education Partners Overview
            </Link>
            <Link
              href="/partners/enroll"
              className="rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2.5 text-xs sm:text-sm font-black text-slate-950 transition-colors"
            >
              Enroll Your Institution →
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
