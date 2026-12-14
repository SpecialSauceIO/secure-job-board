import Link from "next/link"
import { PublicHeader } from "@/components/PublicHeader"
import { PublicFooter } from "@/components/PublicFooter"
import { getPublicFoundingEmployerOfferSummary } from "@/lib/ops-bridge"

export const dynamic = "force-dynamic"

export const metadata = {
  alternates: { canonical: "/pricing" },
  title: "Pricing & Plans",
  description:
    "Verify once ($25 Employer Verification Pass with $0/mo Practice Mode / $5 Professional Explorer Mode), or activate Employer Base Memberships ($299, $599, or $999/mo with 2, 5, or 15 Active Protected Roles included) and Professional plans ($12 or $19/mo) when ready.",
}

export default async function PricingMatrixPage() {
  const foundingOffer = await getPublicFoundingEmployerOfferSummary()
  const isFoundingLive = foundingOffer.isAvailable
  const foundingChecks = foundingOffer.sponsoredBridgeChecksPerRole || 10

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
              Verify once for <strong className="text-emerald-400">$0/mo Practice Mode</strong> (Employers) or <strong className="text-emerald-400">$0/mo Explorer Mode</strong> (Professionals). Preview matches first—subscribe only when ready.
            </p>

            {/* Split-Screen Onboarding Callout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl mx-auto pt-3 text-left">
              <div className={`p-4 sm:p-5 rounded-xl bg-slate-900/90 backdrop-blur-md shadow-lg flex flex-col justify-between space-y-3 ${isFoundingLive ? 'border border-amber-500/50' : 'border border-emerald-500/40'}`}>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                      {isFoundingLive ? 'Founding Employer Launch Offer' : 'For Employers'}
                    </span>
                    {isFoundingLive ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[11px] font-black text-amber-300">
                        $25 Once · 100% Credited
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-black text-emerald-300">$25 Once</span>
                    )}
                  </div>
                  {isFoundingLive ? (
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                      <li className="flex items-start gap-2"><span className="text-amber-400 font-bold shrink-0">✓</span><span><strong className="text-amber-300">$25 company verification (100% credited to Month 1):</strong> Domain, EIN &amp; admin ID check—your full $25 applies to Month 1 on any monthly plan.</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-bold shrink-0">★</span><span><strong className="text-emerald-300">Post your first open role free:</strong> 1 live Protected Role included—resumes scored automatically for at least a 40% match (one-time launch role slot).</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-bold shrink-0">✓</span><span><strong className="text-white">{foundingChecks} free applicant ID checks included:</strong> Share your custom apply link on LinkedIn or your careers page—we cover ID checks for up to {foundingChecks} qualified external applicants at $0.</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-bold shrink-0">✓</span><span><strong className="text-white">Unlimited verified SpecialSauce Professionals ($0)</strong> + <strong className="text-white">direct hiring through your own HR workflow</strong>.</span></li>
                    </ul>
                  ) : (
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                      <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span>Domain, EIN &amp; Admin ID check</span></li>
                      <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span><strong className="text-emerald-300">$0/mo Practice Mode</strong> — draft roles &amp; preview matches</span></li>
                      <li className="flex items-center gap-2"><span className="text-amber-400 font-bold">★</span><span><strong className="text-amber-300">100% credited</strong> toward Month 1</span></li>
                    </ul>
                  )}
                </div>
                <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <a
                    href="#employers"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-emerald-300 hover:text-emerald-200 transition-colors"
                  >
                    View Employer Plans ($299–$999/mo) ↓
                  </a>
                  {isFoundingLive && (
                    <Link
                      href="/signup/employer?plan=founding_launch"
                      className="text-xs font-extrabold text-amber-300 hover:text-amber-200 underline underline-offset-2"
                    >
                      Claim Founding Offer ($25) →
                    </Link>
                  )}
                </div>
              </div>
              <div className="p-4 sm:p-5 rounded-xl bg-slate-900/90 backdrop-blur-md border border-sky-500/40 shadow-lg flex flex-col justify-between space-y-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">For Professionals</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-[11px] font-black text-sky-300">$5 Once</span>
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-200">
                    <li className="flex items-center gap-2"><span className="text-sky-400 font-bold">✓</span><span>60-second Stripe ID check</span></li>
                    <li className="flex items-center gap-2"><span className="text-emerald-400 font-bold">✓</span><span><strong className="text-emerald-300">$0/mo forever</strong> — unlimited employer invitations</span></li>
                    <li className="flex items-center gap-2"><span className="text-amber-400 font-bold">★</span><span><strong className="text-amber-300">100% credited</strong> toward Month 1</span></li>
                  </ul>
                </div>
                <div className="pt-2.5 border-t border-slate-800/80">
                  <a
                    href="#professionals"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-sky-300 hover:text-sky-200 transition-colors"
                  >
                    View Professional Plans ($0–$19/mo) ↓
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main 3x3 Matrix Container */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pb-20 sm:pb-24 space-y-14 sm:space-y-20">
          {/* ================================================================
              SECTION 1: EMPLOYER PLANS
             ================================================================ */}
          <div id="employers" className="scroll-mt-28 rounded-3xl border border-emerald-500/40 bg-[#070d1f] p-5 sm:p-8 md:p-10 shadow-xl space-y-8 relative overflow-hidden">
            <div className="rounded-2xl bg-[#0f172a] text-white p-6 sm:p-8 border border-slate-800 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-emerald-400 text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                  <span>
                    {isFoundingLive
                      ? '★ Limited Founding Employer Launch Offer • Base Memberships Below'
                      : '★ Employer Base Memberships • 2, 5, or 15 Active Protected Roles Included'}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  {isFoundingLive
                    ? `Verify your company for $25 (100% credited to Month 1) · Post your first open role free + ${foundingChecks} free applicant ID checks`
                    : 'Verify Your Organization for $25 • Preview Matches Free'}
                </h2>
                <div className="flex flex-wrap gap-2 pt-1 text-xs font-bold">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">✓ Unlimited Verified SpecialSauce Professionals ($0)</span>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    {isFoundingLive
                      ? `✓ ${foundingChecks} Free External Applicant ID Checks Included`
                      : '✓ Up to 25–100 Free External Applicant ID Checks / Role'}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
                    ✓ $25 One-Time Verification (100% Credited Toward Month 1)
                  </span>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    {isFoundingLive
                      ? '✓ 100% ID-Verified Professionals (40%+ TrueFit™)'
                      : '✓ Declined Invitations Auto-Refund'}
                  </span>
                </div>
              </div>
              <div className="shrink-0">
                <Link
                  href={isFoundingLive ? "/signup/employer?plan=founding_launch" : "/signup/employer"}
                  className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-extrabold transition-colors shadow-md"
                >
                  {isFoundingLive ? 'Claim Founding Employer Pass ($25) — Post Your First Role Free →' : 'Verify Organization ($25) →'}
                </Link>
              </div>
            </div>

            {/* 3 Employer Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Starter ($299) */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-slate-200 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  2 Active Roles Included
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-400">
                      Base Membership
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Starter
                    </h3>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$299</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ $25 ID Check Credited Toward Month 1
                    </div>
                  </div>
                  <p className="text-sm sm:text-base text-slate-300">
                    For lean teams hiring 1–2 roles at a time.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">2 Active Protected Roles</strong> — up to 25 free external applicant ID checks per role via your Verified Hiring Bridge link</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">10 Invitations / mo</strong> (Accepted-Only Guarantee)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Verified Hiring Bridge</strong> links • <Link href="/hiring-bridge" className="text-emerald-300 underline hover:text-emerald-200 font-bold">Details →</Link></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Direct Off-Platform Hiring</strong> • Your Own HR Workflow</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">2 Team Seats</strong> + Founding Partner Badge</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">+$199 Extra Role Slots</strong> anytime</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/employer?plan=starter"
                  className="w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-extrabold text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Select Starter ($299/mo) →
                </Link>
              </div>

              {/* Growth ($599) */}
              <div className="bg-[#0f172a] text-white p-6 sm:p-8 rounded-2xl border-2 border-emerald-500/80 shadow-[0_0_32px_rgba(16,185,129,0.12)] flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-emerald-600 text-white text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  ★ Most Popular • 5 Active Roles
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                      Growing Companies
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Growth
                    </h3>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$599</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ $25 ID Check Credited Toward Month 1
                    </div>
                  </div>
                  <p className="text-sm sm:text-base text-slate-300">
                    For growing teams hiring across departments.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">5 Active Protected Roles</strong> — up to 50 free external applicant ID checks per role via your Verified Hiring Bridge link</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">35 Invitations / mo</strong> (Accepted-Only Guarantee)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Verified Hiring Bridge</strong> links • <Link href="/hiring-bridge" className="text-emerald-300 underline hover:text-emerald-200 font-bold">Details →</Link></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Direct Off-Platform Hiring</strong> • Your Own HR Workflow</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">5 Team Seats</strong> + Founding Partner Badge</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">+$199 Extra Role Slots</strong> anytime</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/employer?plan=growth"
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Select Growth ($599/mo) →
                </Link>
              </div>

              {/* Enterprise ($999) */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-emerald-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  15 Active Roles + HR Sync
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                      High-Volume &amp; Enterprise
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Enterprise
                    </h3>
                    <div className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$999</span>
                      <span className="text-xs sm:text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ $25 ID Check Credited Toward Month 1
                    </div>
                  </div>
                  <p className="text-sm sm:text-base text-slate-300">
                    For multi-team hiring with automated HR sync.
                  </p>
                  <ul className="space-y-2.5 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">15 Active Protected Roles</strong> — up to 100 free external applicant ID checks per role via your Verified Hiring Bridge link</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">120 Invitations / mo</strong> (Accepted-Only Guarantee)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Verified Hiring Bridge</strong> links • <Link href="/hiring-bridge" className="text-emerald-300 underline hover:text-emerald-200 font-bold">Details →</Link></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Direct Off-Platform Hiring</strong> • 2-Stage Privacy Handshake</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-sky-300 font-bold">
                      <span className="shrink-0">⚡</span>
                      <span><strong className="text-white">Workday &amp; Greenhouse Sync</strong> + CSV Export</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Seats</strong> • +$199 Extra Slots anytime</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/employer?plan=enterprise"
                  className="w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Select Enterprise ($999/mo) →
                </Link>
              </div>
            </div>

            {/* COMPACT OVERFLOW + 4-PATH W-2 STRIP */}
            <div className="pt-6 border-t border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-[#0f172a] rounded-2xl p-5 sm:p-6 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">Need Extra Concurrent Roles?</div>
                  <h3 className="text-lg sm:text-xl font-black text-white">Extra Protected Role Slot</h3>
                  <p className="text-xs sm:text-sm text-slate-300">Closing a filled role frees its slot immediately. Need an extra live role at once? Add 1 extra role slot + 25 free external applicant ID checks with zero tier jump.</p>
                </div>
                <div className="shrink-0 sm:text-right bg-slate-950 px-4 py-3 rounded-xl border border-slate-800">
                  <div className="text-2xl sm:text-3xl font-black text-white">$199</div>
                  <div className="text-[11px] font-bold text-emerald-300">flat add-on • zero overages</div>
                </div>
              </div>

              <div className="bg-[#0f172a] rounded-2xl p-5 sm:p-6 border border-emerald-500/35 flex flex-col justify-between gap-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">⚡ Secured Matching &amp; Verification</div>
                    <h3 className="text-lg sm:text-xl font-black text-white">We Verify &amp; Match — You Hire Directly Through Your Own HR Stack</h3>
                    <p className="text-xs text-slate-300 mt-1">$0-commission Direct W-2 Hire and Direct 1099 / C2C Contractor Connections.</p>
                  </div>
                  <Link href="/how-it-works?tab=employer" className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-300 transition-colors">
                    How It Works →
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-center text-xs font-extrabold">
                  <div className="px-2.5 py-2 rounded-lg bg-slate-950 border border-emerald-500/40 text-emerald-300">1. 100% Government-ID Verified Professionals</div>
                  <div className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">2. 2-Stage Privacy Handshake &amp; Direct Contact Unlock</div>
                </div>
              </div>
            </div>
          </div>

          {/* ================================================================
              SECTION 2: PROFESSIONAL PLANS
             ================================================================ */}
          <div id="professionals" className="scroll-mt-28 rounded-3xl border border-sky-500/40 bg-[#070d1f] p-5 sm:p-8 md:p-10 shadow-xl space-y-8 relative overflow-hidden">
            <div className="rounded-2xl bg-[#0f172a] text-white p-6 sm:p-8 border border-slate-800 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-sky-400 text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                  <span>🛡️ Professional Membership Plans • Weekly 1-Year Prestige Giveaway</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  Start for $5 • Receive Employer Invitations Free Forever
                </h2>
                <p className="text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
                  Stay in Explorer at $0/mo forever, and subscribe only when you're ready to submit applications.
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href="/signup/professional"
                  className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm sm:text-base font-extrabold transition-colors shadow-md"
                >
                  Verify &amp; Start for $5 →
                </Link>
              </div>
            </div>

            {/* 3 Professional Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Tier 1: Explorer */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-emerald-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  🛡️ $0/Mo Forever
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                      Inbound Discovery
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Explorer
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$0</span>
                      <span className="text-sm font-bold text-slate-300">/ month forever</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ $5 One-Time ID Verification
                    </div>
                  </div>
                  <p className="text-base text-slate-100 leading-relaxed">
                    Get discovered by verified employers and accept unlimited invitations at $0/mo.
                  </p>
                  <ul className="space-y-3 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-emerald-300 font-bold">
                      <span className="shrink-0">🛡️</span>
                      <span><strong className="text-white">Real-Person ID Verification</strong> &amp; Verified Shield ($5 once)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Live Anonymous Profile</strong> in Employer Search</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Employer Invitations</strong> &amp; Private Chat</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span>Free TrueFit Score™ match previews &amp; Verified Shield</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-emerald-300 font-bold">
                      <span className="shrink-0">✓</span>
                      <span><strong className="text-white">$5 Credited Toward Month 1</strong> if you ever subscribe</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-slate-300">
                      <span className="text-slate-400 font-bold shrink-0">✕</span>
                      <span>Protected Applications (Upgrade anytime)</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/professional?plan=explorer"
                  className="w-full py-3.5 bg-slate-800 hover:bg-[#0077D4] border border-slate-700 hover:border-sky-500 text-white font-extrabold text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Start Explorer ($5 One-Time) →
                </Link>
              </div>

              {/* Tier 2: Professional ($12/mo) */}
              <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-slate-800 text-sky-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  🛡️ Direct Outreach • 15/Mo
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-sky-400">
                      Targeted Applications
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Professional
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$12</span>
                      <span className="text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ $5 ID Check Credited Toward Month 1
                    </div>
                  </div>
                  <p className="text-base text-slate-100 leading-relaxed">
                    Apply directly to up to 15 roles per month and receive unlimited employer invitations.
                  </p>
                  <ul className="space-y-3 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-emerald-300 font-bold">
                      <span className="shrink-0">🛡️</span>
                      <span><strong className="text-white">Everything in Explorer</strong> + Verified Shield</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">15 Protected Applications / mo</strong></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Employer Invitations</strong> &amp; Private Chat</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">Permanent Founding Member Badge</strong> &amp; Profile Distinctions</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span>Elevated placement in Employer Talent Search</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/professional?plan=professional"
                  className="w-full py-3.5 bg-slate-800 hover:bg-[#0077D4] border border-slate-700 hover:border-sky-500 text-white font-extrabold text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Select Professional ($12/mo) →
                </Link>
              </div>

              {/* Tier 3: Prestige ($19/mo) */}
              <div className="bg-[#0f172a] text-white p-6 sm:p-8 rounded-2xl border-2 border-[#0077D4] shadow-[0_0_32px_rgba(0,119,212,0.16)] flex flex-col justify-between space-y-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-[#0077D4] text-white text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                  ★ Priority &amp; Unlimited
                </div>
                <div className="space-y-5 pt-2">
                  <div>
                    <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-sky-400">
                      Maximum Visibility
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white mt-1">
                      Prestige
                    </h3>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-4xl font-black text-white">$19</span>
                      <span className="text-sm font-bold text-slate-300">/ month</span>
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold">
                      ✓ $5 ID Check Credited Toward Month 1
                    </div>
                  </div>
                  <p className="text-base text-slate-100 leading-relaxed">
                    Unlimited protected applications and top-priority placement in Employer Search.
                  </p>
                  <ul className="space-y-3 pt-4 border-t border-slate-800 text-sm sm:text-base text-slate-100">
                    <li className="flex items-start gap-2.5 text-emerald-300 font-bold">
                      <span className="shrink-0">🛡️</span>
                      <span><strong className="text-white">Everything in Professional</strong> + Priority US Support</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Protected Applications</strong></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span><strong className="text-white">Unlimited Employer Invitations</strong> &amp; Private Chat</span>
                    </li>
                    <li className="flex items-start gap-2.5 text-amber-300 font-bold">
                      <span className="shrink-0">★</span>
                      <span><strong className="text-white">Top-Priority Placement</strong> in Employer Talent Search</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span>Priority 1-on-1 US Human Support</span>
                    </li>
                  </ul>
                </div>
                <Link
                  href="/signup/professional?plan=prestige"
                  className="w-full py-3.5 bg-[#0077D4] hover:bg-[#0284C7] text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md"
                >
                  Select Prestige ($19/mo) →
                </Link>
              </div>
            </div>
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
                  Sponsor verified direct-hire access for your graduating class, veteran transition group, or regional workforce program—$0 personal card required for participants (90 days of Sponsored Professional access with automatic step-down to $0/mo Explorer) plus Founding Employer Passes for local hiring partners.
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
                <strong className="text-slate-200">Zero Raw Identity Document Custody:</strong> Special Sauce Solutions LLC never stores raw driver&apos;s license scans, passport photos, selfie biometrics, or Social Security Numbers on SpecialSauce.io infrastructure; government-ID verification executes at the perimeter through Stripe Identity.
              </div>
              <div>
                <strong className="text-slate-200">Seat License Roster &amp; Aggregate Outcome Reporting (FERPA &amp; WIOA):</strong> Sponsoring institutions can audit which participant emails and employer domains claimed funded seats or passes (and rotate codes or revoke unauthorized claims for grant/P-Card accountability) plus view aggregate hiring handshakes—while Private Resume Vault files, confidential messages, job application transcripts, salary preferences, and perimeter Stripe Identity documents remain strictly isolated and inaccessible to sponsors.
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
