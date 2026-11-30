import Link from "next/link"
import { HiringBridgeScrollStage } from "@/components/HiringBridgeScrollStage"

const CAPACITY_TILES = [
  {
    tier: "Starter",
    price: "$299/mo",
    roles: "2 Active Roles",
    checks: "Up to 25 ID Checks / Role",
    accent: "border-slate-700 bg-slate-900/90 text-slate-200",
    pill: "bg-slate-800 text-slate-300",
  },
  {
    tier: "Growth",
    price: "$599/mo",
    roles: "5 Active Roles",
    checks: "Up to 50 ID Checks / Role",
    accent: "border-emerald-500/50 bg-[#08201b] text-emerald-200",
    pill: "bg-emerald-500/20 text-emerald-300",
  },
  {
    tier: "Enterprise",
    price: "$999/mo",
    roles: "15 Active Roles",
    checks: "Up to 100 ID Checks / Role",
    accent: "border-slate-800 bg-slate-900/90 text-slate-200",
    pill: "bg-slate-800 text-emerald-300",
  },
  {
    tier: "Extra Slot",
    price: "+$199",
    roles: "+1 Active Role",
    checks: "Up to 25 ID Checks / Role",
    accent: "border-slate-800 bg-slate-900/90 text-slate-200",
    pill: "bg-slate-800 text-sky-300",
  },
] as const

export default function TalentShieldGuideView({
  isDashboard = false,
  foundingOffer,
}: {
  isDashboard?: boolean
  foundingOffer?: {
    isAvailable: boolean
    remainingSlots: number
    sponsoredBridgeChecksPerRole: number
  } | null
}) {
  const showFoundingOffer = Boolean(!isDashboard && foundingOffer?.isAvailable)
  const foundingChecks = foundingOffer?.sponsoredBridgeChecksPerRole || 10
  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Hero Banner with Live Link Visual */}
      <section className="bg-slate-900 text-white rounded-3xl border border-slate-800 p-6 sm:p-10 space-y-6 shadow-lg">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider w-fit">
            Verified Hiring Bridge • Included With Every Employer Plan
          </div>
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-white max-w-4xl">
            Turn Any Job Post Into a{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-emerald-400">
              Verified Talent Pipeline.
            </span>
          </h1>
          <p className="text-sm sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
            Add your role's Hiring Bridge link to LinkedIn, your careers page, or direct messages to attract great people from anywhere on the web—without sorting through bots, spam, or bad fits.
          </p>
        </div>

        {/* Visual Bridge Link Bar */}
        <div className="rounded-2xl bg-slate-950/90 border border-slate-800 px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
            </span>
            <span className="font-mono text-xs sm:text-sm text-sky-300 font-bold truncate">
              specialsauce.io/hiring-bridge/ss_inv_your_role
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold">
              ✓ Your Company Name Shown
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold">
              {showFoundingOffer
                ? `✓ Up to ${foundingChecks} Free External ID Checks Included`
                : "✓ Up to 25–100 Free External ID Checks / Role"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href={
              isDashboard
                ? "/dashboard/employer/hiring-bridge"
                : showFoundingOffer
                ? "/signup/employer?plan=founding_launch"
                : "/signup/employer"
            }
            className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition-colors"
          >
            {isDashboard
              ? "Open Verified Hiring Bridge →"
              : showFoundingOffer
              ? `Verify Company for $0 (No Card) — Post Your First Role Free →`
              : "Verify Organization ($25 Credited Toward Month 1) →"}
          </Link>
          <Link href={isDashboard ? "/dashboard/employer/membership" : "/pricing#employers"} className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-sm transition-colors">
            {isDashboard ? "Back to Membership & Plan Settings" : "Compare Employer Plans"}
          </Link>
        </div>
      </section>

      {/* 4-Step Animated Scroll Stage */}
      <HiringBridgeScrollStage />

      {/* Where Employers Share Their Role Link */}
      <section className="rounded-3xl bg-slate-900 text-white border border-slate-800 p-6 sm:p-9 space-y-6 shadow-lg">
        <div className="space-y-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
            Use Anywhere You Recruit
          </p>
          <h2 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
            Where Employers Put Their Role's Link
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 sm:p-6 space-y-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M7 8h10M7 12h6m-8 8l4-4h10a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-extrabold text-white">LinkedIn &amp; Social Posts</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Paste your role's link into hiring announcements instead of an open web form that gets flooded by automated bots.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 sm:p-6 space-y-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M3 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5zm0 4h18" />
              </svg>
            </div>
            <h3 className="text-lg font-extrabold text-white">Your Careers Page</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Point your Apply button straight to your Hiring Bridge link so every website applicant arrives verified and aligned.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 sm:p-6 space-y-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </div>
            <h3 className="text-lg font-extrabold text-white">Direct Outreach &amp; Referrals</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Send your role's link directly to a standout prospect or employee referral to fast-track them into private chat.
            </p>
          </div>
        </div>
      </section>

      {/* Side-by-Side Visual Contrast: Public Form vs. Hiring Bridge */}
      <section className="rounded-3xl bg-slate-900 text-white border border-slate-800 p-6 sm:p-9 space-y-6 shadow-lg">
        <div className="space-y-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            Automatic Front-Door Screening
          </p>
          <h2 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
            What Happens Before Anyone Reaches Your Inbox
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-rose-950/30 border border-rose-500/35 p-5 sm:p-6 space-y-3.5">
            <span className="inline-block px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs font-extrabold uppercase tracking-wider text-rose-300">
              Standard Public Job Link
            </span>
            <ul className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="text-rose-400 font-extrabold shrink-0">✕</span>
                <span>Automated bots flood your inbox within hours</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-rose-400 font-extrabold shrink-0">✕</span>
                <span>Mismatched pay or location wastes interview time</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-rose-400 font-extrabold shrink-0">✕</span>
                <span>Keyword-stuffed resumes bury real talent</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl bg-emerald-950/30 border border-emerald-500/40 p-5 sm:p-6 space-y-3.5">
            <span className="inline-block px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              Your Role's Hiring Bridge Link
            </span>
            <ul className="space-y-2.5 text-sm text-slate-100 leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-extrabold shrink-0">✓</span>
                <span>Confirms pay, location &amp; experience fit upfront</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-extrabold shrink-0">✓</span>
                <span>Stripe photo ID check ($0 to qualified applicants, up to your plan&apos;s per-role cap: 10 Launch or 25/50/100 paid)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-extrabold shrink-0">✓</span>
                <span>40%+ TrueFit Score™ matches real skills—not buzzwords</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Plan Capacity & Reusable Role Slots */}
      <section className="rounded-3xl bg-slate-950 text-white border border-slate-800 p-6 sm:p-9 space-y-6 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Predictable Plan Capacity
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              Included With Every Active Role. Close &amp; Reuse Anytime.
            </h2>
          </div>
          <Link href={isDashboard ? "/dashboard/w2-hiring" : "/w2-hiring"} className="text-xs sm:text-sm text-emerald-300 hover:text-emerald-200 font-extrabold underline decoration-emerald-400/50 underline-offset-4 w-fit">
            Direct Hire or W-2 Contract-to-Hire ($0 Conversion) →
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {CAPACITY_TILES.map((item) => (
            <div
              key={item.tier}
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between space-y-2.5 ${item.accent}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                  {item.tier}
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-extrabold ${item.pill}`}>
                  {item.price}
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-lg sm:text-xl font-black text-white leading-tight">{item.roles}</p>
                <p className="text-xs font-semibold text-slate-300">{item.checks}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200">
            ✓ Verified Ecosystem Members Apply Unlimited at $0
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200">
            ✓ Closing a Filled Role Frees Its Slot Immediately
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200">
            ✓ $0 Per-Applicant or Placement Fees
          </span>
        </div>
      </section>
    </div>
  )
}
