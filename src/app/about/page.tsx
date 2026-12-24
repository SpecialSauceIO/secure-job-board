import Link from "next/link"
import { PublicHeader } from "@/components/PublicHeader"
import { PublicFooter } from "@/components/PublicFooter"
import { LEGAL_CONFIG } from "@/constants/legal"

export const metadata = {
  alternates: { canonical: "/about" },
  title: "About Special Sauce",
  description:
    "Why Special Sauce Solutions LLC built the world's first secured workforce ecosystem where verified Professionals and Employers connect without bots or spam.",
}

const INSTITUTIONAL_PILLARS = [
  {
    badge: "U.S. Registered & Insured",
    title: "Operated by Special Sauce Solutions LLC",
    body: "Independent U.S. technology company registered in Texas, headquartered in Austin, backed by commercial liability and cyber coverage.",
  },
  {
    badge: "Regulated Identity Infrastructure",
    title: "Stripe Identity Handles Every ID Check",
    body: "Government ID and selfie checks run directly through Stripe. Special Sauce never sees or stores raw ID photos.",
  },
  {
    badge: "Enterprise & Frontier AI Roots",
    title: "Built by Operators Who Saw the Problem Firsthand",
    body: "Two decades of enterprise operations, technical enablement, and AI readiness across Fortune 500 financial and cloud teams.",
  },
  {
    badge: "Aligned Incentives",
    title: "Zero Data Selling. Zero Ad-Driven Noise.",
    body: "We never sell resumes, never scrape ghost listings, and never expose personal contact details without your permission.",
  },
]

export default function AboutPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans selection:bg-sky-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader />

      <main className="flex-1">
        <section className="bg-[#0b1220] text-white py-12 sm:py-16 px-4 sm:px-6 md:px-12 border-b border-slate-800">
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold uppercase tracking-wider w-fit">
              About Special Sauce • Secured Workforce Ecosystem™
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white">
              Real Humans Back at the Center of Hiring.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Bots flooded hiring with spam while fake listings harvested resumes. We built a verified ecosystem where real Employers and Professionals connect directly.
            </p>
          </div>
        </section>

        <section className="py-12 lg:py-14 px-4 sm:px-6 md:px-12">
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="bg-[#0f172a] text-white rounded-2xl border border-slate-800 shadow-lg p-6 sm:p-8 space-y-5">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                  Why Special Sauce Exists
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
                  The World&apos;s First Secured Workforce Ecosystem™
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="rounded-xl bg-rose-950/30 border border-rose-500/30 p-5 space-y-3">
                  <span className="inline-block px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/30 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                    The Old Way
                  </span>
                  <ul className="space-y-2 text-sm text-slate-200">
                    <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>Bot-flooded inboxes burying qualified people</span></li>
                    <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>Ghost roles and resume-scraping listings</span></li>
                    <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>Black-hole keyword filters and hidden pay</span></li>
                    <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>Agency middlemen, per-seat pricing, and idle-month gouging</span></li>
                  </ul>
                </div>
                <div className="rounded-xl bg-emerald-950/30 border border-emerald-500/35 p-5 space-y-3">
                  <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    Special Sauce
                  </span>
                  <ul className="space-y-2 text-sm text-slate-100">
                    <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Stripe Identity verification on both sides</span></li>
                    <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>You control your visibility—your contact details and resume are never exposed publicly</span></li>
                    <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Upfront pay ranges and automatic resume matching (TrueFit™)</span></li>
                    <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Bring your entire hiring process in-house—send e-sign offers and export payroll-ready new-hire packets directly</span></li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="bg-[#0f172a] text-white rounded-2xl border border-slate-800 p-6 sm:p-8 space-y-5 shadow-sm">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                  Verified Access for Both Sides
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
                  Simple, Aligned Entry.
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700/80">
                      <h3 className="text-lg font-extrabold text-white">For Professionals</h3>
                      <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-xs font-extrabold text-sky-300">
                        $5 Once • $0/mo Free for Life
                      </span>
                    </div>
                    <ul className="space-y-2 text-sm text-slate-200">
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>One-time Stripe ID check keeps bots out ($0 via an Employer link)</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>$0/mo free for life with unlimited applications to matching roles</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Choose whether your profile is open to verified employers, kept private, or shared only when you apply</span></li>
                    </ul>
                  </div>
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-3.5 py-2 text-xs font-extrabold text-emerald-300">
                    Equal merit-based visibility—zero monthly fees and zero paid spotlight tiers.
                  </div>
                </div>
                <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700/80">
                      <h3 className="text-lg font-extrabold text-white">For Employers</h3>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-xs font-extrabold text-emerald-300">
                        $0 Free Test-Drive • $99/mo Live
                      </span>
                    </div>
                    <ul className="space-y-2 text-sm text-slate-200">
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Test-drive a pre-filled hiring workspace free with your work email (no credit card)</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>$99/mo Employer Workspace (Verification Included, Unlimited Seats)</span></li>
                      <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>+$149 per 30-day Active Open Role (25 Sponsored ID Checks)</span></li>
                    </ul>
                  </div>
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-3.5 py-2 text-xs font-extrabold text-emerald-300">
                    Close any role to halt renewal immediately and drop back to $99/mo.
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Institutional Standards &amp; Accountability
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {INSTITUTIONAL_PILLARS.map((item) => (
                  <div
                    key={item.title}
                    className="bg-[#0f172a] text-white rounded-2xl border border-slate-800 p-6 shadow-lg space-y-3"
                  >
                    <span className="inline-block px-3 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-400/35 text-xs font-extrabold uppercase tracking-wider">
                      {item.badge}
                    </span>
                    <h3 className="text-lg font-extrabold text-white">{item.title}</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#0f172a] text-white rounded-2xl border border-slate-800 p-6 sm:p-8 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-1.5 max-w-xl">
                <h2 className="text-xl font-extrabold text-white">
                  Headquarters &amp; Inquiries
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Operated by <span className="font-bold text-white">{LEGAL_CONFIG.legalEntityName}</span>, {LEGAL_CONFIG.legalEntityAddress}. Contact{" "}
                  <a
                    href={`mailto:${LEGAL_CONFIG.supportEmail}`}
                    className="font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4"
                  >
                    {LEGAL_CONFIG.supportEmail}
                  </a>
                  .
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  href="/signup/employer"
                  className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold transition-colors"
                >
                  Try the Workspace Free ($0) →
                </Link>
                <Link
                  href="/signup/professional"
                  className="px-5 py-3 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm font-extrabold transition-colors"
                >
                  Verify Once ($5) →
                </Link>
                <Link
                  href="/how-it-works"
                  className="px-5 py-3 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white text-sm font-extrabold transition-colors"
                >
                  How It Works
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
