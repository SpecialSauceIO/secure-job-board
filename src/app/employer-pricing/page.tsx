import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export const metadata: Metadata = {
  alternates: { canonical: '/employer-pricing' },
  title: 'Employer Pricing | SpecialSauce.io',
  description:
    'Flat-access SMB ATS pricing: $0 Work-Domain Interactive Practice Mode, $99/mo Base Workspace (Unlimited Team Seats at $0/user), +$99 per 30-day Active Open Role (25 Included Applicant ID Checks), and $50/$95/$270 rollover Applicant ID Check Packs.',
}

const EMPLOYER_FAQS = [
  {
    q: 'What is included in $0 Work-Domain Interactive Practice Mode?',
    a: 'Sign up with your corporate work email (no credit card required) to explore a pre-filled sample hiring pipeline, AI Fit Briefs, scorecards, and Reporting Studio while configuring your real Company Careers Portal and saving up to 5 role drafts.',
  },
  {
    q: 'Do you charge per recruiter or hiring manager seat?',
    a: 'Never. Your $99/mo Base Workspace includes Unlimited Team Seats ($0/user) with Owner, Interviewer, and HR Admin permissions plus scheduling links.',
  },
  {
    q: 'What happens when we close or fill an Active Open Role?',
    a: 'Automatic renewal stops immediately the moment you close a role—dropping you straight back to $99/mo Base Workspace. Any unused paid Applicant ID Check Pack credits assigned to that role roll back into your Unallocated Reserve Bucket.',
  },
  {
    q: 'How do the 25 included Applicant ID Checks work?',
    a: 'Every $99 30-day Active Open Role includes 25 pre-gated Applicant ID Checks for external applicants arriving via your Company Careers Portal or shareable ATS role links. Pre-ID logistics blocks, sub-40% TrueFit™ mismatches, and already-verified Ecosystem Professionals consume 0 checks.',
  },
]

export default function EmployerPricingPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-white flex flex-col justify-between">
      <PublicHeader />

      <div className="flex-1">
        {/* Hero Header */}
        <section className="relative overflow-hidden bg-[#0b1220] border-b border-slate-800 py-14 sm:py-20 mb-12 sm:mb-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{
              backgroundImage: 'radial-gradient(#10b981 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          <div className="relative z-10 px-4 sm:px-6 md:px-12 max-w-5xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs sm:text-sm font-extrabold uppercase tracking-wide">
              <span>★ Flat-Access SMB ATS · No Per-Seat Gouging · $0 Hiring Commission</span>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight [text-wrap:balance]">
              Employer Pricing Built for{' '}
              <span className="text-emerald-400">Real Hiring Cycles</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Explore free in <strong className="text-emerald-300">$0 Interactive Practice Mode</strong> (work-domain email, no card). Go live at <strong className="text-white">$99/mo Base Workspace</strong> (<strong className="text-emerald-300">Unlimited Team Seats at $0/user</strong>), and pay <strong className="text-white">+$99</strong> only while an open role is actively hiring.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/signup/employer"
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-black transition-colors shadow-md"
              >
                Start Practice Mode ($0) →
              </Link>
              <Link
                href="/how-it-works?tab=employer"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-emerald-400 text-slate-200 hover:text-white text-sm sm:text-base font-extrabold transition-colors"
              >
                See How ATS Workflows Work →
              </Link>
            </div>
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pb-20 sm:pb-24 space-y-12 sm:space-y-16">
          {/* Core 3-Step Employer Pricing Cards */}
          <section className="rounded-3xl border border-emerald-500/40 bg-[#0b1220] p-5 sm:p-8 md:p-10 shadow-xl space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {/* Step 1: $0 Interactive Practice Mode */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-amber-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  Step 1 · Work-Domain Email
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-400">
                      Zero-Risk Preview
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Interactive Practice Mode
                    </h2>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$0</span>
                      <span className="text-sm font-bold text-slate-300">/ month · no card required</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Pre-Filled Sample Workspace
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Explore every ATS screen with realistic sample hiring data while configuring your real portal and role drafts.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-100">
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Pre-Filled Sample Pipeline &amp; Dossiers</strong> — AI Fit Briefs, scorecards, offers &amp; payroll packet previews</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">7-Tab Reporting Studio</strong> — test live slicers &amp; custom hiring insight cards</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Save Your Real Setup</strong> — configure your Company Careers Portal &amp; up to 5 role drafts before paying</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/employer"
                  className="w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-extrabold text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Enter Practice Mode ($0) →
                </Link>
              </div>

              {/* Step 2: $99/mo Base Workspace */}
              <div className="bg-[#0f172a] text-white p-6 sm:p-8 rounded-2xl border-2 border-emerald-500/80 shadow-[0_0_32px_rgba(16,185,129,0.12)] flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-emerald-600 text-white text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  ★ Verification Included
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                      Relationship &amp; Data Continuity Mode
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Base Workspace
                    </h2>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$99</span>
                      <span className="text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Unlimited Team Seats ($0/user)
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Company Domain, Federal EIN &amp; Admin ID verification included at $0 extra fee—full feature parity for every business size.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-100">
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Team Seats ($0/user)</strong> with Owner, Interviewer &amp; HR Admin permissions + calendar links</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Live Branded Company Careers Portal</strong> + 7-Tab Reporting Studio</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Private On-File Archive</strong>, Ecosystem Talent Directory Search &amp; signed Offer / 1099 records</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">$0 Direct W-2 &amp; 1099 / C2C Commission</strong> + 2-Way U.S. Human Support</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/employer?plan=employer_base"
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Activate Base Workspace ($99/mo) →
                </Link>
              </div>

              {/* Step 3: +$99 Per Active Open Role */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-emerald-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  30-Day Live Countdown
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                      Pay Only While Hiring
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Active Open Role
                    </h2>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">+$99</span>
                      <span className="text-sm font-bold text-slate-300">/ active role · 30 days</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Stops Renewing Immediately on Close
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Activate roles on demand with a live 30-day countdown timer. Close or fill anytime to drop right back to $99/mo.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-100">
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">25 Included Applicant ID Checks</strong> per active role (pre-gated via your Careers Portal &amp; direct ATS role links)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">0 Checks Used</strong> on Pre-ID logistics blocks, sub-40% TrueFit™ mismatches, or already-verified Fast Pass Professionals</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Full ATS to Ready-for-Payroll Handoff</strong> — e-signed W-2 Offer Letters, 1099 Engagement Summaries &amp; 1-Click Payroll Packet</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Public Branded or Confidential</strong> role modes + Share &amp; QR Attribution Kit</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/employer?plan=employer_base"
                  className="w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Start Workspace + First Role →
                </Link>
              </div>
            </div>

            {/* Role-Targeted Applicant ID Check Packs & ATS Completion Boundary */}
            <div className="pt-6 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#0f172a] rounded-2xl p-6 border border-slate-800 space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                    Role-Targeted ID Check Reserve
                  </div>
                  <h3 className="text-xl font-black text-white">Applicant ID Check Packs</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Assign extra applicant ID checks to one high-volume role or split across active roles from your Unallocated Reserve Bucket—zero cross-role drain, and unused paid checks roll back to reserve on role close.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[#020617] border border-slate-800 p-3.5">
                    <div className="text-xs font-bold uppercase text-slate-400">25 Check Pack</div>
                    <div className="text-2xl font-black text-white mt-1">$50</div>
                    <div className="text-xs font-semibold text-emerald-300 mt-0.5">+25 ID Checks</div>
                  </div>
                  <div className="rounded-xl bg-[#020617] border border-emerald-500/40 p-3.5">
                    <div className="text-xs font-bold uppercase text-emerald-300">50 Check Pack</div>
                    <div className="text-2xl font-black text-white mt-1">$95</div>
                    <div className="text-xs font-semibold text-emerald-300 mt-0.5">+50 ID Checks</div>
                  </div>
                  <div className="rounded-xl bg-[#020617] border border-slate-800 p-3.5">
                    <div className="text-xs font-bold uppercase text-slate-400">150 Check Pack</div>
                    <div className="text-2xl font-black text-white mt-1">$270</div>
                    <div className="text-xs font-semibold text-emerald-300 mt-0.5">+150 ID Checks</div>
                  </div>
                </div>
              </div>

              <div className="bg-[#0f172a] rounded-2xl p-6 border border-emerald-500/35 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    ⚡ Clean ATS Completion Boundary
                  </div>
                  <h3 className="text-xl font-black text-white">
                    Signed Offer to Ready-for-Payroll Handoff
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Covers Signed W-2 Offer Letters, 1099 / C2C Engagement Summaries, and 1-Click Ready-for-Payroll New Hire Packets (PDF + CSV for Gusto, QuickBooks, ADP, Paychex). Stops cleanly before W-4/W-9, Form I-9, SSNs, or bank routing.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-center text-xs font-extrabold">
                  <div className="px-3 py-2.5 rounded-lg bg-[#020617] border border-emerald-500/40 text-emerald-300">
                    1. 100% Government-ID Verified Humans
                  </div>
                  <div className="px-3 py-2.5 rounded-lg bg-[#020617] border border-slate-800 text-slate-200">
                    2. Direct Hire Into Your Own Payroll Stack
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Employer-Focused FAQs */}
          <section className="space-y-5">
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Employer Pricing FAQ
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {EMPLOYER_FAQS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-2xl border border-slate-800 bg-[#0f172a] p-6 space-y-2"
                >
                  <h3 className="text-base font-black text-white">{item.q}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Subtle Audience Switch Link */}
          <div className="text-center text-sm text-slate-400 pt-2">
            Looking for Verified Professional membership or $5 Career Gifts?{' '}
            <Link
              href="/professional-pricing"
              className="font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4"
            >
              View Professional Pricing →
            </Link>
          </div>
        </main>
      </div>

      <PublicFooter />
    </div>
  )
}
