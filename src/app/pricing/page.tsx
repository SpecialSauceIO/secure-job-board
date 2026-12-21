import Link from "next/link"
import { PublicHeader } from "@/components/PublicHeader"
import { PublicFooter } from "@/components/PublicFooter"
import { getPublicFoundingEmployerOfferSummary } from "@/lib/ops-bridge"

export const dynamic = "force-dynamic"

export const metadata = {
  alternates: { canonical: "/pricing" },
  title: "Pricing & Plans",
  description:
    "Employers: $0 Work-Domain Interactive Practice Mode, $99/mo Base Workspace (Unlimited Seats), +$99 per 30-day Active Role (25 Sponsored ID Checks), and $50/$95/$270 rollover Bridge Packs. Professionals: $5 one-time direct ID check (or $0 via an Employer link) for $0/mo free-for-life access.",
}

export default async function PricingMatrixPage() {
  await getPublicFoundingEmployerOfferSummary().catch(() => null)
  const isFoundingLive = false

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans selection:bg-sky-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader />
      <div className="flex-1">

        {/* Hero Header (Clean Flat-2D Architectural Dot Grid) */}
        <section className="relative overflow-hidden bg-[#0b1220] border-b border-slate-800 py-14 sm:py-18 md:py-22 mb-12 sm:mb-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage: 'radial-gradient(#38bdf8 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          <div className="relative z-10 px-4 sm:px-6 md:px-12 max-w-5xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs sm:text-sm font-extrabold uppercase tracking-wide backdrop-blur-xs">
              <span>★ Simple, Transparent Pricing • No Long-Term Contracts</span>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight drop-shadow-xs">
              Verify Once •{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#0077D4]">
                Match Forever Free
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Employers explore free in <strong className="text-emerald-400">$0 Interactive Practice Mode</strong> (work-domain email, no card). Professionals verify once for <strong className="text-sky-400">$5 direct (or $0 via an Employer link)</strong>—then match and apply <strong className="text-white">$0/mo free for life</strong>.
            </p>

            {/* Split-Screen Onboarding Callout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl mx-auto pt-3 text-left">
              <div className="p-4 sm:p-5 rounded-xl bg-slate-900/90 backdrop-blur-md shadow-lg flex flex-col justify-between space-y-3 border border-emerald-500/40">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                      For Employers
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-black text-emerald-300">$0 · No Card</span>
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                    <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span><strong className="text-emerald-300">$0 Interactive Practice Mode</strong> — pre-filled sample workspace</span></li>
                    <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span><strong className="text-white">$99/mo Base Workspace</strong> (Verification Included · Unlimited Seats)</span></li>
                    <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span><strong className="text-white">+$99 / Active Open Role</strong> — stops renewing on close</span></li>
                  </ul>
                </div>
                <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <a
                    href="#employers"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-emerald-300 hover:text-emerald-200 transition-colors"
                  >
                    View Flat-Access Employer Pricing ($99/mo + $99/Role) ↓
                  </a>
                </div>
              </div>
              <div className="p-4 sm:p-5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-sky-500/40 shadow-lg flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">For Professionals</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-[11px] font-black text-sky-300">$5 Once · $0/mo</span>
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                    <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span><strong className="text-emerald-300">$0 Employer-Sponsored</strong> via any Careers Portal or Hiring Bridge link</span></li>
                    <li className="flex items-center gap-2"><span className="text-sky-400 font-bold">✓</span><span><strong className="text-white">$5 One-Time Direct ID Check</strong> when joining directly</span></li>
                    <li className="flex items-center gap-2"><span className="text-sky-400 font-bold">✓</span><span><strong className="text-white">$0/mo Free for Life</strong> — uncapped 40%+ Protected Applications</span></li>
                  </ul>
                </div>
                <div className="pt-2.5 border-t border-slate-800/80">
                  <a
                    href="#professionals"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-sky-300 hover:text-sky-200 transition-colors"
                  >
                    View Verified Professional Access ($5 Once · $0/mo Forever) ↓
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main 3x3 Matrix Container */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pb-20 sm:pb-24 space-y-14 sm:space-y-20">
          {/* ================================================================
              SECTION 1: EMPLOYER FLAT-ACCESS ATS PRICING
             ================================================================ */}
          <div id="employers" className="scroll-mt-28 rounded-3xl border border-emerald-500/40 bg-[#070d1f] p-5 sm:p-8 md:p-10 shadow-xl space-y-8 relative overflow-hidden">
            <div className="rounded-2xl bg-[#0f172a] text-white p-6 sm:p-8 border border-slate-800 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-3xl">
                <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-extrabold uppercase tracking-wider">
                  <span>★ The Hiring Landscape Has Changed for Good • Flat-Access SMB ATS</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  Stop AI Spam &amp; Idle-Month Subscription Gouging
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Explore free in <strong className="text-emerald-300">$0 Interactive Practice Mode</strong> (work email, no card). Go live at <strong className="text-white">$99/mo Base Workspace</strong> (<strong className="text-emerald-300">Unlimited Team Seats at $0/user</strong>), and add <strong className="text-white">+$99</strong> only while an open role is actively hiring.
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href="/signup/employer"
                  className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-extrabold transition-colors shadow-md"
                >
                  Try Interactive Practice Mode ($0) →
                </Link>
              </div>
            </div>

            {/* 3 Unified Employer Flat-Access Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Step 1: $0 Interactive Practice Mode */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-amber-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  Step 1 • Work-Domain Email
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-400">
                      Zero-Risk Preview
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Interactive Practice Mode
                    </h3>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$0</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-300">/ month • no card required</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Pre-Filled Sample Workspace
                    </div>
                  </div>
                  <p className="text-sm text-slate-300">
                    Explore every ATS screen with realistic sample hiring data while configuring your real portal and drafts.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-100">
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Pre-Filled Sample Pipeline &amp; Dossiers</strong> — AI 3-bullet Fit Briefs, scorecards, offers &amp; payroll packet previews</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Interactive Reporting Studio</strong> — test all 4 live slicers &amp; custom insight cards</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Save Your Real Setup</strong> — configure /careers/[slug] &amp; up to 5 role drafts before paying</span>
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
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Base Workspace
                    </h3>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$99</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Unlimited Team Seats ($0/user)
                    </div>
                  </div>
                  <p className="text-sm text-slate-300">
                    Company Domain, Federal EIN &amp; Admin ID verification included at $0 extra fee—full feature parity for every business size.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-100">
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Team Seats ($0/user)</strong> with Owner, Interviewer &amp; HR Admin permissions + calendar links</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Live Branded Company Careers Portal</strong> + 24/7 Custom Reporting Studio</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Private On-File Archive</strong>, Ecosystem Search browsing &amp; full signed Offer / 1099 records</span>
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
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Active Open Role
                    </h3>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">+$99</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-300">/ active role • 30 days</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Stops Renewing Immediately on Close
                    </div>
                  </div>
                  <p className="text-sm text-slate-300">
                    Activate roles on demand with a live 30-day countdown timer. Close or fill anytime to drop right back to $99/mo.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm text-slate-100">
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">25 Pre-Gated Sponsored Stripe ID Checks</strong> included per active role (<Link href="/hiring-bridge" className="text-emerald-300 underline hover:text-emerald-200 font-bold">Hiring Bridge →</Link>)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">0 Checks Used</strong> on Pre-ID logistics blocks, sub-40% TrueFit™ mismatches, or already-verified Fast Pass Professionals</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">$0 Unlimited Single-Profile Outreach</strong> to 40%+ TrueFit™ Ecosystem Search matches while open</span>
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

            {/* ROLLOVER SPONSORED CHECK TOP-UPS + ATS COMPLETION BOUNDARY */}
            <div className="pt-6 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#0f172a] rounded-2xl p-5 sm:p-6 border border-slate-800 space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">Role-Targeted Sponsored Check Reserve &amp; Bridge Packs</div>
                  <h3 className="text-lg sm:text-xl font-black text-white">Verified Hiring Bridge Packs</h3>
                  <p className="text-xs sm:text-sm text-slate-300">Assign to one role or split across active roles from your Unallocated Reserve Bucket—zero cross-role drain, and unused paid checks return to reserve on role close.</p>
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl bg-[#020617] border border-slate-800 p-3">
                    <div className="text-[11px] font-bold uppercase text-slate-400">Bridge Pack 25</div>
                    <div className="text-xl font-black text-white mt-0.5">$50</div>
                    <div className="text-[11px] font-semibold text-emerald-300">+25 checks · $2.00/ea</div>
                  </div>
                  <div className="rounded-xl bg-[#020617] border border-emerald-500/40 p-3">
                    <div className="text-[11px] font-bold uppercase text-emerald-300">Bridge Pack 50</div>
                    <div className="text-xl font-black text-white mt-0.5">$95</div>
                    <div className="text-[11px] font-semibold text-emerald-300">+50 checks · $1.90/ea</div>
                  </div>
                  <div className="rounded-xl bg-[#020617] border border-slate-800 p-3">
                    <div className="text-[11px] font-bold uppercase text-slate-400">Bridge Pack 150</div>
                    <div className="text-xl font-black text-white mt-0.5">$270</div>
                    <div className="text-[11px] font-semibold text-emerald-300">+150 checks · $1.80/ea</div>
                  </div>
                </div>
              </div>

              <div className="bg-[#0f172a] rounded-2xl p-5 sm:p-6 border border-emerald-500/35 flex flex-col justify-between gap-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">⚡ Clean ATS Completion Boundary</div>
                    <h3 className="text-lg sm:text-xl font-black text-white">Signed Offer to Ready-for-Payroll Handoff</h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Covers Signed W-2 Offer Letters, 1099 / C2C Engagement Summaries, and 1-Click Ready-for-Payroll Packets (PDF + CSV for Gusto, QuickBooks, ADP, Paychex). Stops cleanly before W-4/W-9, Form I-9, SSNs, bank routing, or FCRA checks.
                    </p>
                  </div>
                  <Link href="/how-it-works?tab=employer" className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-300 transition-colors">
                    How It Works →
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-center text-xs font-extrabold">
                  <div className="px-2.5 py-2 rounded-lg bg-[#020617] border border-emerald-500/40 text-emerald-300">1. 100% Government-ID Verified Humans</div>
                  <div className="px-2.5 py-2 rounded-lg bg-[#020617] border border-slate-800 text-slate-200">2. Direct Hire Into Your Own Payroll Stack</div>
                </div>
              </div>
            </div>
          </div>

          {/* ================================================================
              SECTION 2: VERIFIED PROFESSIONAL — $5 ONCE, FREE FOR LIFE
             ================================================================ */}
          <div id="professionals" className="scroll-mt-28 rounded-3xl border border-sky-500/40 bg-[#070d1f] p-5 sm:p-8 md:p-10 shadow-xl space-y-8 relative overflow-hidden">
            <div className="rounded-2xl bg-[#0f172a] text-white p-6 sm:p-8 border border-slate-800 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-sky-400 text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                  <span>🛡️ Verified Professional Access • Equal Merit-Based Visibility • Zero Monthly Fees</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  $5 Once, Free for Life — No Subscriptions, No Pay-to-Rank
                </h2>
                <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
                  Every ID-verified Professional stands on equal footing. Join at <strong className="text-emerald-300">$0</strong> through an Employer&apos;s Careers Portal or Verified Hiring Bridge link, or verify directly for a one-time <strong className="text-sky-300">$5</strong> ID check—and enjoy uncapped 40%+ TrueFit™ Protected Applications at <strong className="text-white">$0/mo forever</strong>.
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href="/signup/professional"
                  className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm sm:text-base font-extrabold transition-colors shadow-md"
                >
                  Verify Once ($5) · Free for Life →
                </Link>
              </div>
            </div>

            {/* 2 Equal-Footing Entry Paths -> Same Free-for-Life Verified Access */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Entry Path 1: $0 Employer-Sponsored Entry */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-emerald-500/40 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-emerald-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  🛡️ Employer-Sponsored Entry
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                      Via Employer Careers Portal or Hiring Bridge
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Employer-Sponsored Verification
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$0</span>
                      <span className="text-sm font-bold text-slate-300">one-time • $0/mo free for life</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ Employer Covers Your Stripe ID Check
                    </div>
                  </div>
                  <p className="text-base text-slate-100 leading-relaxed">
                    Apply through any verified Employer&apos;s <code className="text-emerald-300">/careers/[slug]</code> or Verified Hiring Bridge link. Clear 40%+ TrueFit™ alignment and the Employer covers your government ID check at $0.
                  </p>
                  <ul className="space-y-3 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-emerald-300 font-bold">
                      <span className="shrink-0">🛡️</span>
                      <span><strong className="text-white">Reusable Verified Shield</strong> across the entire ecosystem</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Uncapped 40%+ TrueFit™ Protected Applications</strong> at $0/mo forever</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Equal Merit-Based Visibility</strong> in Employer Search (zero paid boosting)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Inbound Employer Invitations</strong> &amp; 2-Stage Privacy Chat</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/hiring-bridge"
                  className="w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-extrabold text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Learn How Employer-Sponsored Links Work →
                </Link>
              </div>

              {/* Entry Path 2: $5 One-Time Direct ID Verification */}
              <div className="bg-[#0f172a] text-white p-6 sm:p-8 rounded-2xl border-2 border-[#0077D4] shadow-[0_0_32px_rgba(0,119,212,0.16)] flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-[#0077D4] text-white text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  ★ Direct Entry • Free for Life
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-sky-400">
                      Join SpecialSauce.io Directly
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Verified Professional
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$5</span>
                      <span className="text-sm font-bold text-slate-300">one-time ID check • $0/mo forever</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-extrabold">
                      ✓ Zero Monthly Fees · Zero Paid Spotlight Tiers
                    </div>
                  </div>
                  <p className="text-base text-slate-100 leading-relaxed">
                    Verify your identity once via Stripe Identity and unlock full, equal-footing access to every verified Employer and Protected Role on the platform for life.
                  </p>
                  <ul className="space-y-3 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-emerald-300 font-bold">
                      <span className="shrink-0">🛡️</span>
                      <span><strong className="text-white">Real-Person Stripe ID Check</strong> &amp; Verified Shield ($5 once)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Uncapped 40%+ TrueFit™ Protected Applications</strong> ($0/mo forever)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Equal Merit-Based Placement</strong> in Employer Talent Directory</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Inbound Employer Invitations</strong>, TrueFit™ checks &amp; 2-Stage Privacy Vault</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/professional"
                  className="w-full py-3.5 bg-[#0077D4] hover:bg-[#0284C7] text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Verify Once ($5) &amp; Unlock Free for Life →
                </Link>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed pt-2 border-t border-slate-800">
              One-time $5 identity verification unlocks free-for-life application access under your verified legal name. Updating your legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.
            </p>
          </div>

          {/* Institutional & Workforce Partner Micro-Purchase Section */}
          <section className="rounded-3xl bg-[#0b1220] border border-slate-800 p-6 sm:p-8 space-y-6 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  Colleges, Veteran Programs &amp; Public Workforce Boards
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  Institutional Seat Blocks (Under $10,000 Federal Micro-Purchase Threshold)
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Sponsor 90-day Professional seats (auto-stepping down to $0/mo Explorer) and regional Employer Passes below the $10,000 federal micro-purchase threshold.
                </p>
              </div>
              <div className="shrink-0 flex flex-wrap items-center gap-3">
                <Link
                  href="/partners"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:border-sky-400 px-4 py-3 text-xs sm:text-sm font-extrabold text-sky-300 hover:text-white transition-colors"
                >
                  Learn How Partner Seat Blocks Work →
                </Link>
                <Link
                  href="/partners/enroll"
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-xs sm:text-sm font-black text-slate-950 transition-colors"
                >
                  Enroll Your Institution →
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link
                href="/partners/enroll?tier=campus_pilot"
                className="rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-sky-500/50 p-5 space-y-2 transition-colors"
              >
                <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  Campus &amp; Chapter Pilot
                </div>
                <div className="text-2xl font-black text-white">
                  $2,250 <span className="text-xs font-semibold text-slate-400">one-time</span>
                </div>
                <p className="text-xs text-slate-300">
                  50 Sponsored Professional Seats (90 days) + 10 Founding Employer Passes
                </p>
              </Link>
              <Link
                href="/partners/enroll?tier=regional_pack"
                className="rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-sky-500/50 p-5 space-y-2 transition-colors"
              >
                <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                  Regional Program Pack
                </div>
                <div className="text-2xl font-black text-white">
                  $4,450 <span className="text-xs font-semibold text-slate-400">one-time</span>
                </div>
                <p className="text-xs text-slate-300">
                  100 Sponsored Professional Seats (90 days) + 15 Founding Employer Passes
                </p>
              </Link>
              <Link
                href="/partners/enroll?tier=workforce_board_pack"
                className="rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 p-5 space-y-2 transition-colors"
              >
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Workforce Board Pack
                </div>
                <div className="text-2xl font-black text-white">
                  $9,450 <span className="text-xs font-semibold text-slate-400">one-time</span>
                </div>
                <p className="text-xs text-slate-300">
                  225 Sponsored Professional Seats (90 days) + 30 Founding Employer Passes
                </p>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800 text-xs text-slate-400">
              <div>
                <strong className="text-slate-200">Zero Raw ID Custody:</strong> IDs, selfies, and SSNs are never stored on our servers—verification executes at the perimeter via Stripe Identity.
              </div>
              <div>
                <strong className="text-slate-200">FERPA &amp; WIOA Aggregate Reporting:</strong> Sponsors audit seat claims and aggregate hiring handshakes while Private Resume Vaults, messages, and pay preferences stay strictly private.
              </div>
            </div>
          </section>

          {/* Closing Trust, Security & FAQ Reassurance Band */}
          <section className="rounded-3xl bg-[#0b1220] border border-slate-800 p-6 sm:p-8 flex flex-col lg:flex-row items-center justify-between gap-5 shadow-xl">
            <div className="space-y-1.5 text-center lg:text-left max-w-2xl">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Questions Before You Verify?
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Review how Stripe Identity and the 2-Stage Privacy Vault protect your data, walk through the 5-step lifecycle, or browse answers to common billing questions.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
              <Link
                href="/how-it-works"
                className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white border border-slate-700 hover:border-emerald-400 text-xs sm:text-sm font-extrabold transition-colors"
              >
                How It Works →
              </Link>
              <Link
                href="/security"
                className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white border border-slate-700 hover:border-sky-400 text-xs sm:text-sm font-extrabold transition-colors"
              >
                🛡️ Security &amp; Privacy →
              </Link>
              <Link
                href="/faq"
                className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 text-xs sm:text-sm font-extrabold transition-colors"
              >
                Help &amp; FAQ →
              </Link>
            </div>
          </section>
        </main>
      </div>

      <PublicFooter />
    </div>
  )
}
