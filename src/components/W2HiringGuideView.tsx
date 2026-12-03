import Link from "next/link"
import { W2HiringScrollStage } from "@/components/W2HiringScrollStage"

interface FlowTrack {
  id: string
  badge: string
  title: string
  subtitle: string
  borderClass: string
  badgeClass: string
  dotClass: string
  footerBadge: string
  footerClass: string
  steps: ReadonlyArray<{ label: string; detail: string }>
}

const FOUR_HIRING_TRACKS: ReadonlyArray<FlowTrack> = [
  {
    id: "direct-hire",
    badge: "Path 1 • Internal Payroll",
    title: "Full-Time Direct Hire",
    subtitle: "Hire Directly Onto Your Company Staff",
    borderClass: "border-slate-800",
    badgeClass: "bg-slate-800/90 text-slate-200 border-slate-700",
    dotClass: "bg-emerald-400",
    footerBadge: "$0 Placement Commission • $0 EOR Fee",
    footerClass: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
    steps: [
      {
        label: "1. Extend Direct Offer",
        detail: "Send your full-time offer directly inside your unlocked private thread.",
      },
      {
        label: "2. Internal HR Onboarding",
        detail: "Onboard the Professional through your own internal HR, benefits, and payroll system.",
      },
      {
        label: "3. Done — Direct Employee",
        detail: "Hired straight onto your company payroll with $0 recruiting or salary commissions.",
      },
    ],
  },
  {
    id: "contract-to-hire",
    badge: "Path 2 • Built-In W-2 EOR",
    title: "W-2 Contract-to-Hire",
    subtitle: "1–12 Mo Live Ramp + $0 Conversion",
    borderClass: "border-emerald-500/60",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    dotClass: "bg-emerald-400",
    footerBadge: "Net-30 Funded • $0 Conversion Anytime",
    footerClass: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
    steps: [
      {
        label: "1. Launch W-2 EOR Onboarding",
        detail: "Digital Form I-9, W-4, direct deposit, payroll taxes, and Workers' Comp handled for you.",
      },
      {
        label: "2. Approve Hours & Pay Net-30",
        detail: "Confirm real-world fit on paid W-2 work with weekly timesheets and one Net-30 invoice.",
      },
      {
        label: "3. Convert Full-Time for $0",
        detail: "Move onto your internal company payroll early or at term with $0 buyout penalties.",
      },
    ],
  },
  {
    id: "limited-w2",
    badge: "Path 3 • Built-In W-2 EOR",
    title: "Limited W-2 Contract",
    subtitle: "Fixed-Term Project or Seasonal Surge",
    borderClass: "border-slate-800",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    dotClass: "bg-sky-400",
    footerBadge: "1–12 Mos • Extend or Convert ($0)",
    footerClass: "text-slate-200 border-slate-700 bg-slate-800/70",
    steps: [
      {
        label: "1. Launch W-2 EOR Onboarding",
        detail: "Staff defined deliverables, seasonal volume, or backfills with zero 1099 risk.",
      },
      {
        label: "2. Turnkey W-2 & Net-30 Billing",
        detail: "Scheduled W-2 paychecks, multi-state taxes, and Workers' Comp funded on Net-30 terms.",
      },
      {
        label: "3. Wrap Up, Extend, or Hire ($0)",
        detail: "Close cleanly with tracked laptop return gates, extend in one click, or convert for $0.",
      },
    ],
  },
  {
    id: "indefinite-w2",
    badge: "Path 4 • Built-In W-2 EOR",
    title: "Indefinite W-2 Contract",
    subtitle: "Open-Ended Ongoing Assignment",
    borderClass: "border-slate-800",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    dotClass: "bg-sky-400",
    footerBadge: "No End Date • $0 Conversion Option",
    footerClass: "text-slate-200 border-slate-700 bg-slate-800/70",
    steps: [
      {
        label: "1. Launch W-2 EOR Onboarding",
        detail: "Hire verified talent in any U.S. state without opening new state payroll tax accounts.",
      },
      {
        label: "2. Ongoing Turnkey Operations",
        detail: "Continuous W-2 paychecks, statutory filings, Workers' Comp, and consolidated Net-30 billing.",
      },
      {
        label: "3. Run Open-Ended or Convert ($0)",
        detail: "Keep active as long as needed, close cleanly when priorities shift, or hire full-time for $0.",
      },
    ],
  },
]

export function HiringTracksFlowchart({
  isDashboard = false,
  showGuideLink = false,
}: {
  isDashboard?: boolean
  showGuideLink?: boolean
}) {
  return (
    <section className="rounded-3xl bg-[#0f172a] text-white border-2 border-slate-800 p-5 sm:p-8 md:p-10 shadow-xl space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-800">
        <div className="space-y-2.5 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider w-fit">
            Built-In U.S. W-2 Employer of Record (EOR) • 4 Employment Methodologies
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
            Visual Hiring Flowchart: Direct Hire + Turnkey W-2 Employer of Record
          </h2>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Every Protected Role starts with verified matching and private chat. From there, choose internal full-time Direct Hire or launch built-in W-2 Employer of Record services directly from your portal.
          </p>
        </div>
        {showGuideLink && (
          <div className="shrink-0">
            <Link
              href={isDashboard ? "/dashboard/w2-hiring" : "/w2-hiring"}
              className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-extrabold transition-colors shadow-md">
              Full W-2 &amp; EOR Guide →
            </Link>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 sm:p-6 space-y-4">
        <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
          Shared Entry Flow • Same Verified Start Before Selecting a Hiring Path
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-3">
          <div className="rounded-xl bg-slate-900 border border-slate-700/80 p-4 space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">Step A • Verified Match</span>
            <p className="text-sm font-extrabold text-white">ID Check + TrueFit Score™</p>
            <p className="text-xs text-slate-300 leading-relaxed">Verified Employers and verified Professionals align on skills and upfront pay.</p>
          </div>
          <div className="flex justify-center text-emerald-400" aria-hidden="true">
            <svg className="w-6 h-6 rotate-90 md:rotate-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 12h14m-6-6l6 6-6 6" /></svg>
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-700/80 p-4 space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400 block">Step B • Privacy Handshake</span>
            <p className="text-sm font-extrabold text-white">Private Chat &amp; Resume Unlock</p>
            <p className="text-xs text-slate-300 leading-relaxed">Chat directly first; full PDF resume and contact details unlock when ready.</p>
          </div>
          <div className="flex justify-center text-emerald-400" aria-hidden="true">
            <svg className="w-6 h-6 rotate-90 md:rotate-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 12h14m-6-6l6 6-6 6" /></svg>
          </div>
          <div className="rounded-xl bg-slate-900 border border-emerald-500/40 p-4 space-y-1">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 block">Step C • Branch Into 1 of 4 Paths</span>
            <p className="text-sm font-extrabold text-white">Direct Payroll or Built-In W-2 EOR</p>
            <p className="text-xs text-slate-300 leading-relaxed">Pick the exact employment structure each role needs right inside your portal.</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2" aria-hidden="true">
        <div className="w-0.5 h-5 bg-gradient-to-b from-sky-400 to-emerald-400" />
        <div className="px-4 py-1 rounded-full bg-slate-900 border border-slate-700 text-xs font-extrabold uppercase tracking-wider text-slate-200 text-center">
          Choose Your Hiring Methodology Below (Paths 2, 3 &amp; 4 Include Full W-2 Employer of Record)
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {FOUR_HIRING_TRACKS.map((track) => (
          <div key={track.id} className={`rounded-2xl bg-slate-900 border ${track.borderClass} p-5 flex flex-col justify-between space-y-5 shadow-md`}>
            <div className="space-y-4">
              <div className="space-y-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-extrabold uppercase tracking-wider ${track.badgeClass}`}>
                  <span className={`w-2 h-2 rounded-full ${track.dotClass}`} />
                  {track.badge}
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white leading-snug">{track.title}</h3>
                <p className="text-xs font-bold text-slate-300">{track.subtitle}</p>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-800">
                {track.steps.map((step, idx) => (
                  <div key={step.label} className="space-y-2">
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1">
                      <p className="text-xs sm:text-sm font-extrabold text-white">{step.label}</p>
                      <p className="text-xs text-slate-300 leading-relaxed">{step.detail}</p>
                    </div>
                    {idx < track.steps.length - 1 && (
                      <div className="flex justify-center text-slate-500" aria-hidden="true">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 5v14m-5-5l5 5 5-5" /></svg>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className={`rounded-xl border px-3 py-2.5 text-center text-xs font-extrabold ${track.footerClass}`}>{track.footerBadge}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
        <div className="rounded-2xl bg-slate-950 border border-slate-800 p-6 space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">Commission-Free W-2 Billing • Clear Rate Logic</span>
            <h3 className="text-lg sm:text-xl font-black text-white">Why Our W-2 Rate Beats Traditional Agencies Without Cutting Corners</h3>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Traditional staffing agencies charge 50%+ markups because roughly half of every bill funds headhunter commissions. <strong className="text-white">Special Sauce saves you money by eliminating the need for recruiter middlemen.</strong> <strong className="text-white">Our Secured Workforce Ecosystem</strong> puts you in complete control of qualifying your future workforce in a fraction of the time it takes you today—something impossible with unverified resume piles and agency gatekeepers. On W-2 roles, you only pay statutory W-2 employer coverage, 100% funded Net-30 payroll, and a transparent, commission-free rate.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5 space-y-1">
              <span className="text-xs font-extrabold text-slate-300 block">Starter ($299/mo)</span>
              <p className="text-xs sm:text-sm font-black text-white">Preferred W-2 Rate</p>
              <p className="text-xs text-slate-300">$0 conversion fee</p>
            </div>
            <div className="rounded-xl bg-slate-900 border border-sky-500/45 p-3.5 space-y-1">
              <span className="text-xs font-extrabold text-sky-300 block">Growth ($599/mo)</span>
              <p className="text-xs sm:text-sm font-black text-emerald-300">-1% W-2 Discount</p>
              <p className="text-xs text-slate-300">Automatic rate reduction</p>
            </div>
            <div className="rounded-xl bg-slate-900 border border-emerald-500/50 p-3.5 space-y-1">
              <span className="text-xs font-extrabold text-emerald-300 block">Enterprise ($999/mo)</span>
              <p className="text-xs sm:text-sm font-black text-emerald-300">-2% W-2 Discount</p>
              <p className="text-xs text-slate-300">Lowest volume W-2 rate</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-950 border border-slate-800 p-6 space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">4 Institutional Compliance Pillars • Included on Every W-2 Role</span>
            <h3 className="text-lg sm:text-xl font-black text-white">Full U.S. Employer of Record Protection Inside One Portal</h3>
          </div>
          <ul className="space-y-3 text-sm text-slate-200 leading-relaxed">
            <li className="flex items-start gap-2.5"><span className="text-emerald-400 font-extrabold shrink-0">✓</span><span><strong className="text-white">Statutory Payroll Taxes &amp; Workers' Comp:</strong> Employer FICA, FUTA/SUTA, multi-state withholdings, Workers' Comp, and year-end W-2 filings.</span></li>
            <li className="flex items-start gap-2.5"><span className="text-emerald-400 font-extrabold shrink-0">✓</span><span><strong className="text-white">Automated Digital Onboarding:</strong> Digital Form I-9, W-4, direct deposit, and optional background/drug screening launched from your thread.</span></li>
            <li className="flex items-start gap-2.5"><span className="text-emerald-400 font-extrabold shrink-0">✓</span><span><strong className="text-white">100% Funded Payroll on Net-30 Invoices:</strong> Professionals receive scheduled W-2 direct deposits while you pay one consolidated Net-30 invoice.</span></li>
            <li className="flex items-start gap-2.5"><span className="text-emerald-400 font-extrabold shrink-0">✓</span><span><strong className="text-white">$0 Conversion &amp; Hardware Return Gates:</strong> Bring W-2 talent onto internal staff anytime for $0, or wrap up with tracked equipment return controls.</span></li>
          </ul>
        </div>
      </div>
    </section>
  )
}

export default function W2HiringGuideView({
  isDashboard = false,
}: {
  isDashboard?: boolean
}) {
  return (
    <div className="space-y-8 sm:space-y-10">
      <section className="bg-slate-900 text-white rounded-3xl border border-slate-800 p-6 sm:p-10 space-y-6 shadow-lg">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider w-fit">
            Built-In U.S. W-2 Hiring • Included Across Employer Plans
          </div>
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-white max-w-4xl">
            Hire Full-Time or On Built-In W-2—With{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-emerald-400">
              Net-30 Billing &amp; $0 Conversion Fees.
            </span>
          </h1>
          <p className="text-sm sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
            Bring talent straight onto your own payroll or launch turnkey U.S. W-2 onboarding, multi-state tax &amp; Workers' Comp coverage, and 100% funded Net-30 invoicing right from your portal.
          </p>
        </div>

        <div className="rounded-2xl bg-slate-950/90 border border-slate-800 px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold">
              ✓ $0 Conversion Fee Anytime
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold">
              ✓ 100% Funded Net-30 Billing
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold">
              ✓ All 50 U.S. States Covered
            </span>
          </div>
          <span className="text-xs font-bold text-slate-300">
            Zero Staffing Agency Commissions
          </span>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href={isDashboard ? "/dashboard/employer/roles/new" : "/signup/employer"} className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition-colors">
            {isDashboard ? "Create a Role →" : "Verify Organization ($25 Credited Toward Month 1) →"}
          </Link>
          <Link href={isDashboard ? "/dashboard/employer/membership" : "/pricing#employers"} className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-sm transition-colors">
            {isDashboard ? "Membership & Plan Settings" : "Compare Employer Plans"}
          </Link>
          <Link href={isDashboard ? "/dashboard/how-it-works" : "/how-it-works"} className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-sm transition-colors">
            {isDashboard ? "How It Works" : "See How It Works"}
          </Link>
        </div>
      </section>

      <W2HiringScrollStage />

      <section className="rounded-3xl bg-slate-900 text-white border border-slate-800 p-6 sm:p-9 space-y-6 shadow-lg">
        <div className="space-y-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            Commission-Free W-2 Economics
          </p>
          <h2 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
            Keep the Money Staffing Agencies Take
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          <div className="rounded-2xl bg-slate-950/90 border border-rose-500/35 p-5 sm:p-6 space-y-3">
            <span className="inline-block px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-rose-300 text-xs font-extrabold uppercase tracking-wider">
              Traditional Staffing Agencies
            </span>
            <h3 className="text-lg font-black text-white">50%+ Markups &amp; Conversion Buyouts</h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>Half your hourly bill funds recruiter commissions</span></li>
              <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>15%–25% salary buyout fees to hire your contractor full-time</span></li>
              <li className="flex items-start gap-2"><span className="text-rose-400 font-extrabold">✕</span><span>Middlemen gatekeep communication and slow interviews</span></li>
            </ul>
          </div>

          <div className="rounded-2xl bg-[#071f1a] border border-emerald-500/45 p-5 sm:p-6 space-y-3">
            <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
              Special Sauce Built-In W-2
            </span>
            <h3 className="text-lg font-black text-white">Transparent Rate &amp; $0 Conversion Forever</h3>
            <ul className="space-y-2 text-sm text-slate-200">
              <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Statutory W-2 coverage + funded Net-30 payroll with zero commissions</span></li>
              <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Convert any W-2 hire onto your own payroll anytime for $0</span></li>
              <li className="flex items-start gap-2"><span className="text-emerald-400 font-extrabold">✓</span><span>Talk directly with verified talent from day one</span></li>
            </ul>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-1">
            <span className="text-xs font-extrabold text-slate-300 block">Starter • $299/mo</span>
            <p className="text-base font-black text-white">Preferred W-2 Rate</p>
            <p className="text-xs text-slate-300">2 Active Roles • $0 conversion</p>
          </div>
          <div className="rounded-2xl bg-[#0b1829] border border-sky-500/45 p-4 space-y-1">
            <span className="text-xs font-extrabold text-sky-300 block">Growth • $599/mo</span>
            <p className="text-base font-black text-emerald-300">-1% W-2 Discount</p>
            <p className="text-xs text-slate-200">5 Active Roles • Automatic rate cut</p>
          </div>
          <div className="rounded-2xl bg-[#08201b] border border-emerald-500/50 p-4 space-y-1">
            <span className="text-xs font-extrabold text-emerald-300 block">Enterprise • $999/mo</span>
            <p className="text-base font-black text-emerald-300">-2% W-2 Discount</p>
            <p className="text-xs text-slate-200">15 Active Roles • Lowest W-2 rate</p>
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-slate-900 text-white border border-slate-800 p-6 sm:p-9 space-y-5 shadow-lg">
        <div className="space-y-1">
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
            Included on Every W-2 Placement
          </p>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            What We Handle Behind the Scenes
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">01 • Digital Start</span>
            <p className="text-sm font-black text-white">Form I-9, W-4 &amp; Direct Deposit</p>
            <p className="text-xs text-slate-300 leading-relaxed">Automated onboarding plus optional background and drug checks from your chat.</p>
          </div>
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400 block">02 • Tax &amp; Coverage</span>
            <p className="text-sm font-black text-white">Payroll Taxes &amp; Workers' Comp</p>
            <p className="text-xs text-slate-300 leading-relaxed">Employer FICA, FUTA/SUTA, multi-state filings, Workers' Comp, and year-end W-2s.</p>
          </div>
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">03 • Funded Cashflow</span>
            <p className="text-sm font-black text-white">Scheduled Pay + Net-30 Invoice</p>
            <p className="text-xs text-slate-300 leading-relaxed">Professionals get paid on schedule while your team pays one consolidated Net-30 bill.</p>
          </div>
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-4 space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-400 block">04 • Clean Closeout</span>
            <p className="text-sm font-black text-white">$0 Convert or Gear Return Gate</p>
            <p className="text-xs text-slate-300 leading-relaxed">Move talent onto internal staff for $0 or track company laptop returns at wrap-up.</p>
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-slate-900 text-white border border-slate-800 p-6 sm:p-9 space-y-5 shadow-lg">
        <div className="space-y-1">
          <p className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
            W-2 Coverage Scope &amp; Compliance Standards
          </p>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Eligible W-2 Roles, Work Authorization &amp; Pre-Day-1 Standards
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
            Direct Full-Time Hire on SpecialSauce.io is open to every legal industry and employer-sponsored visa. The underwriting and compliance standards below apply specifically to Built-In W-2 Contract and W-2 Contract-to-Hire placements run through our Employer of Record partner.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 space-y-2.5">
            <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
              Role &amp; Industry Coverage
            </span>
            <h3 className="text-base font-black text-white">Supported W-2 Categories vs. Direct Hire Only</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white">Covered on W-2:</strong> Corporate &amp; Clerical Office, IT, Finance &amp; Engineering, Outdoor Sales &amp; Marketing, Retail &amp; Hospitality, Light Industrial &amp; Controlled Packaging/Assembly, Non-Heavy Warehouse, and Hospital/Long-Term Care nursing &amp; allied roles (RN, LPN, CNA, Med Tech, Medical Assistant).
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              <strong className="text-amber-300">Direct Hire Only:</strong> Skilled Trades (HVAC, electrical, plumbing, carpentry, welding, machining, roofing, commercial painting), Construction &amp; Repair, Facility Maintenance, Delivery/CDL Driving, Heavy Manufacturing/Foundry, Waste &amp; Utilities, Law Enforcement/Emergency Services, workplace hazards (heights, underground, heavy machinery, CDL), and excluded clinical settings (Physicians, EMTs/Paramedics, NICU/PICU, Home Health, Correctional Healthcare).
            </p>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 space-y-2.5">
            <span className="inline-block px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
              Work Authorization
            </span>
            <h3 className="text-base font-black text-white">Standard CPT &amp; Initial OPT Supported</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white">Eligible for W-2 Placements:</strong> U.S. Citizens, Permanent Residents, unrestricted EAD holders, plus <strong className="text-white">standard F-1 CPT and initial 12-month OPT</strong> (no employer sponsorship required).
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              <strong className="text-amber-300">Direct Hire Only:</strong> STEM OPT extensions (Form I-983) and employer-sponsored visas (H-1B, TN, L-1, O-1, E-3). Professionals on standard CPT or initial OPT can work on W-2 Contract-to-Hire through their current authorization end date and convert onto permanent company payroll for <strong className="text-emerald-300">$0 conversion fee</strong> if the Employer wishes to sponsor STEM OPT or H-1B directly.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-5 space-y-2.5">
            <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-extrabold uppercase tracking-wider">
              Pre-Day-1 &amp; Local Ordinances
            </span>
            <h3 className="text-base font-black text-white">Clearance &amp; Statutory Pass-Throughs</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white">Required Prior to Day 1:</strong> Digital Form I-9 (Sections 1 &amp; 2) and a <strong className="text-white">$6.75 Basic Criminal background check</strong> (billed to the Employer at cost with $0 SpecialSauce markup; optional role-specific add-ons are also billed strictly at cost) must clear before any W-2 work begins.
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              <strong className="text-white">Remote Location &amp; Local Rules:</strong> Remote W-2 placements register the Professional&apos;s verified home city and state as the statutory work location, and local statutory ordinances (such as San Francisco HCSO or Chicago Paid Leave accruals) pass through transparently at actual statutory cost.
            </p>
          </div>
        </div>
      </section>

      <div className="rounded-2xl bg-slate-900 text-slate-300 border border-slate-800 px-5 py-4 text-xs sm:text-sm leading-relaxed">
        <strong className="text-white">Operational Structure:</strong> Special Sauce Solutions LLC operates platform verification, TrueFit Score™ matching, and the 2-Stage Privacy Vault, while W-2 onboarding, statutory payroll filings, Workers&apos; Comp, and Net-30 employer billing run through our licensed U.S. Employer of Record partner.
      </div>
    </div>
  )
}
