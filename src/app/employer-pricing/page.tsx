import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { GlossaryTerm } from '@/components/GlossaryTerm'
import { HiringCostComparator } from '@/components/HiringCostComparator'

export const metadata: Metadata = {
  alternates: { canonical: '/employer-pricing' },
  title: 'Employer Pricing',
  description:
    'Transparent Applicant Tracking System (ATS) pricing for small and midsize businesses (SMBs): Free Workspace Test-Drive ($0, no card), $99/mo Employer Workspace (Unlimited Team Seats at $0/user), +$149 per 30-day Active Open Role (25 Included Applicant ID Checks), and $50/$95/$270 Extra ID Check Packs.',
}

const WORKSPACE_CHECKLIST_GROUPS = [
  {
    heading: 'Team, Trust & Branded Portal',
    items: [
      'Unlimited team seats ($0/user) & 4-tier role permissions',
      'Automatic interviewer pay masking',
      '3-step company, EIN & Admin ID verification included',
      'Hosted branded Careers Portal (/careers/your-company)',
      'Public Branded or Confidential role mode',
      'Permanent On-File Talent Archive between hires',
    ],
  },
  {
    heading: 'Screening, Interviews & Chat',
    items: [
      '25 sponsored Stripe photo ID checks per open role',
      '$0 upfront pay, location & work-authorization pre-check',
      '40%+ automatic resume matching (TrueFit™) spam filter',
      '0 checks used for already-verified members',
      'Preferred-Name Secure Chat & internal Team Chat',
      'Structured interview scorecards & private team notes',
    ],
  },
  {
    heading: 'Direct Offers, Payroll & Analytics',
    items: [
      'Direct W-2, Contract-to-Hire & 1099 e-sign offers in-house',
      '1-click Ready-for-Payroll ZIP & CSV exports (Gusto/ADP/QB)',
      'Job-site traffic, ad-spend & cost-per-hire tracking',
      'Tracked apply links & printable QR codes',
      '2-way U.S. human support for every paid seat',
      '8-chapter Paid Employer ATS Manual & Instant Support Assistant',
    ],
  },
]

const FEATURE_REFERENCE_SECTIONS = [
  {
    heading: 'Workspace, Team Permissions & Branded Portal',
    rows: [
      {
        label: '3-Step Company & EIN Verification',
        detail:
          'Your company domain, Federal Employer ID Number (EIN), and Admin Stripe ID are verified inside your $99/mo Employer Workspace at no extra activation fee.',
      },
      {
        label: 'Unlimited Team Seats & 4-Tier Permissions',
        detail:
          'Add everyone on your team at $0/user across Admin, Recruiter / HR, Hiring Manager, and Interviewer roles.',
      },
      {
        label: 'Automatic Interviewer Pay Masking',
        detail:
          'Interviewers see assigned resumes, briefs, and scorecards while billing, compensation ranges, and offer details stay automatically hidden.',
      },
      {
        label: 'Hosted Branded Careers Portal',
        detail:
          'Publish your open roles on a dedicated company page (/careers/your-company) ready to link directly from your website.',
      },
      {
        label: 'Permanent On-File Talent Archive',
        detail:
          'Keep past verified applicants, scorecards, and hiring history organized in your workspace even when zero roles are currently open.',
      },
    ],
  },
  {
    heading: 'Two-Step Screening (TrueFit™) & Stripe Photo ID Checks',
    rows: [
      {
        label: '$0 Upfront Logistics Pre-Check',
        detail:
          'Applicants confirm pay range, work mode, location, and work authorization before any ID check runs.',
      },
      {
        label: '40%+ Automatic Resume Matching (TrueFit™)',
        detail:
          'Unqualified spam and keyword-stuffed resumes are filtered automatically at $0 before spending an ID check.',
      },
      {
        label: '25 Sponsored Stripe Photo ID & Selfie Checks',
        detail:
          'Qualified external applicants verify with a physical government photo ID and live selfie at $0 cost to them, backed by legal-name alignment.',
      },
      {
        label: '0 Checks Used for Verified Members',
        detail:
          'Already-verified Special Sauce Professionals apply at 0 check cost, preserving your 25 included checks for new external applicants.',
      },
      {
        label: 'Public Branded or Confidential Hiring',
        detail:
          'Promote your company name openly or keep your identity private during initial screening for sensitive replacements and expansions.',
      },
    ],
  },
  {
    heading: 'Interviews, E-Sign Offers & Ready-for-Payroll Handoff',
    rows: [
      {
        label: 'Two-Lane Talent Directory & $0 Invitations',
        detail:
          'Search verified Professionals with whole-word skill filtering and send direct $0 invitations while an open role is active.',
      },
      {
        label: 'Preferred-Name Secure Chat & Scorecards',
        detail:
          'Message verified applicants inside your workspace without exposing personal phone numbers, alongside structured interview scorecards and private team notes.',
      },
      {
        label: 'Built-In W-2 & 1099 E-Sign Offers',
        detail:
          'Generate and send digital e-sign full-time (W-2) Offer Letters, Contract-to-Hire agreements, and independent contractor (1099) Engagement Summaries all in-house.',
      },
      {
        label: '1-Click Ready-for-Payroll ZIP & CSV Packet',
        detail:
          'Export signed offers and verified hire details formatted for Gusto, ADP, QuickBooks, and Paychex—stopping cleanly before W-4/W-9, Form I-9, SSNs, or bank routing.',
      },
    ],
  },
  {
    heading: 'Job-Site Tracking, Spend Analytics & U.S. Human Support',
    rows: [
      {
        label: 'Per-Source Traffic & Conversion Tracking',
        detail:
          'Tracked apply links and printable QR codes show which external job sites—LinkedIn, Indeed, events, or direct links—actually deliver qualified hires.',
      },
      {
        label: 'Ad-Spend, Cost-Per-Hire & Velocity Reports',
        detail:
          'Monitor external recruiting spend, cost-per-hire, and time-to-hire speed in the Reporting Studio with live date/role/channel filters and custom CSV exports.',
      },
      {
        label: '2-Way U.S. Human Support & ATS Manual',
        detail:
          'Every paid seat receives 2-way U.S. human support, the 8-chapter Paid Employer ATS Operations Manual, and the Instant Support Assistant.',
      },
    ],
  },
]

const EMPLOYER_FAQS = [
  {
    q: 'What is included in the $0 Free Workspace Test-Drive?',
    a: 'Sign up with your corporate work email (no credit card required) to explore a pre-filled sample hiring pipeline, automatic resume match summaries, interview scorecards, offer & payroll packet previews, and hiring analytics in your free workspace test-drive while configuring your real Company Careers Portal and saving up to 5 role drafts.',
  },
  {
    q: 'Do you charge per recruiter or hiring manager seat?',
    a: 'Never. Your $99/mo Employer Workspace includes Unlimited Team Seats ($0/user) with Admin, Recruiter / HR, Hiring Manager, and Interviewer permissions plus automatic interviewer pay masking.',
  },
  {
    q: 'What happens when we close or fill an Active Open Role?',
    a: 'Automatic renewal stops immediately the moment you close a role—dropping you straight back to $99/mo Employer Workspace. Any unused paid Extra ID Check Pack credits assigned to that role automatically return to your company balance.',
  },
  {
    q: 'How do the 25 included Applicant ID Checks work?',
    a: 'Every $149 30-day Active Open Role includes 25 Stripe photo ID checks for external applicants arriving via your Company Careers Portal or shareable apply links. You spend 0 checks on applicants who miss your pay or location requirements, score below 40% on automatic resume matching (TrueFit™), or already verified their ID on Special Sauce.',
  },
]

export default function EmployerPricingPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-white flex flex-col justify-between">
      <PublicHeader />

      <div className="flex-1">
        {/* Hero Header */}
        <section className="relative overflow-hidden bg-[#0b1220] border-b border-slate-800 py-12 sm:py-16 mb-10 sm:mb-12">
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
              <span>★ Transparent ATS Pricing for Small &amp; Midsize Teams · Unlimited Seats Included</span>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight [text-wrap:balance]">
              Employer Pricing Built for{' '}
              <span className="text-emerald-400">Real Hiring Cycles</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              An all-in-one <GlossaryTerm slug="ats">Applicant Tracking System (ATS)</GlossaryTerm> built for small and midsize businesses (SMBs). Test-drive free with your work email (no card), go live at <strong className="text-white">$99/mo Employer Workspace</strong> (<strong className="text-emerald-300">Unlimited Team Seats at $0/user</strong>), and pay <strong className="text-white">+$149</strong> only while an open role is actively hiring.
            </p>
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pb-16 sm:pb-20 space-y-16">
          {/* Sleek 3-Step Sequential Pricing Strip (Not Competing Tiers) */}
          <section aria-label="How Employer Pricing Works" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-800 border border-slate-800 rounded-2xl bg-[#0b1220] overflow-hidden">
              <div className="p-6 sm:p-7 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Step 1 · Preview Free
                  </span>
                  <span className="text-[11px] font-bold text-emerald-400">No Card Required</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-black text-white">$0</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-400">/ month test-drive</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Explore a pre-filled <GlossaryTerm slug="hiring-pipeline">hiring pipeline</GlossaryTerm> with your work email while saving up to 5 role drafts and your real <GlossaryTerm slug="careers-portal">Careers Portal</GlossaryTerm>.
                </p>
              </div>

              <div className="p-6 sm:p-7 space-y-2 bg-emerald-950/15">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                    Step 2 · Full-Team Workspace
                  </span>
                  <span className="text-[11px] font-bold text-emerald-300">Verification Included</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-black text-white">$99</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-300">/ month · unlimited seats</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Your entire team at $0/user, company &amp; EIN verification included, Reporting Studio, and permanent On-File Talent Archive—month-to-month.
                </p>
              </div>

              <div className="p-6 sm:p-7 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-400">
                    Step 3 · Pay Only While Hiring
                  </span>
                  <span className="text-[11px] font-bold text-slate-300">Stops on Close</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-black text-white">+$149</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-400">/ active role · 30 days</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Includes 25 <GlossaryTerm slug="stripe-identity">Stripe photo ID checks</GlossaryTerm> and <GlossaryTerm slug="truefit">TrueFit™</GlossaryTerm> screening. Close anytime to drop straight back to $99/mo.
                </p>
              </div>
            </div>

            {/* Single Unified Employer Workspace Feature Card (Matches Sleek Professional Pricing DNA) */}
            <div className="bg-[#0f172a] text-white p-6 sm:p-10 rounded-2xl border-2 border-emerald-500/80 shadow-[0_0_32px_rgba(16,185,129,0.12)] relative">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-slate-800/80">
                <div className="space-y-3 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-400">
                    <span>★ Full Feature Parity for Every Team Size · Zero Per-Seat Fees</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">
                    Everything Included in Your Employer Workspace
                  </h2>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    No tiered feature paywalls or forced annual contracts. Every company—from a 2-person shop to a 500-person team—gets the complete direct-hire <GlossaryTerm slug="ats">ATS</GlossaryTerm> from day one.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                  <Link
                    href="/signup/employer"
                    className="inline-flex items-center justify-center px-7 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base rounded-xl text-center transition-colors shadow-md whitespace-nowrap"
                  >
                    Try Free ($0 • No Card) →
                  </Link>
                  <Link
                    href="/signup/employer?plan=employer_base"
                    className="inline-flex items-center justify-center px-6 py-3.5 bg-[#0b1220] hover:bg-slate-800 border border-slate-700 hover:border-emerald-400 text-slate-200 hover:text-white font-extrabold text-sm sm:text-base rounded-xl text-center transition-colors whitespace-nowrap"
                  >
                    Go Live ($99/mo) →
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-7">
                {WORKSPACE_CHECKLIST_GROUPS.map((group) => (
                  <div key={group.heading}>
                    <div className="text-[11px] font-semibold tracking-wider uppercase text-slate-400 mb-3">
                      {group.heading}
                    </div>
                    <ul className="space-y-2.5 text-sm text-slate-200">
                      {group.items.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 leading-snug">
                          <span className="text-emerald-400 font-bold shrink-0">✓</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Extra ID Check Packs — Single Clean Horizontal Strip */}
          <section className="border-y border-slate-800/80 py-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-xl">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                  Optional Add-On Packs · High-Volume Roles
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white">
                  Extra ID Check Packs
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Assign extra checks to a busy role or keep them in your company balance. When a role closes, unused paid checks automatically return to your company balance.
                </p>
              </div>
              <div className="grid grid-cols-3 divide-x divide-slate-800 border border-slate-800 rounded-xl bg-[#0b1220] shrink-0">
                <div className="px-4 sm:px-7 py-4 text-center">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">+25 Checks</div>
                  <div className="text-2xl sm:text-3xl font-black text-white mt-1">$50</div>
                  <div className="text-xs text-emerald-400 font-semibold mt-0.5">$2.00 / check</div>
                </div>
                <div className="px-4 sm:px-7 py-4 text-center">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">+50 Checks</div>
                  <div className="text-2xl sm:text-3xl font-black text-white mt-1">$95</div>
                  <div className="text-xs text-emerald-400 font-semibold mt-0.5">$1.90 / check</div>
                </div>
                <div className="px-4 sm:px-7 py-4 text-center">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">+150 Checks</div>
                  <div className="text-2xl sm:text-3xl font-black text-white mt-1">$270</div>
                  <div className="text-xs text-emerald-400 font-semibold mt-0.5">$1.80 / check</div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Cost Comparator */}
          <section aria-label="Interactive Hiring Cost Comparator">
            <HiringCostComparator />
          </section>

          {/* How the Features Work — Unboxed Typographic Reference */}
          <section className="space-y-10">
            <div className="max-w-3xl space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Plain-English Feature Reference
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                How the Features Work
              </h2>
              <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                Every capability listed above is live in production today—with flat-rate pricing, unlimited seats, and zero per-seat fees.
              </p>
            </div>

            <div className="space-y-10">
              {FEATURE_REFERENCE_SECTIONS.map((section) => (
                <div key={section.heading} className="space-y-3">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-emerald-300">
                    {section.heading}
                  </h3>
                  <dl className="divide-y divide-slate-800/70 border-y border-slate-800/70">
                    {section.rows.map((row) => (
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
                </div>
              ))}
            </div>
          </section>

          {/* Employer-Focused FAQs — Hairline-Divided Rows */}
          <section className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Employer Pricing FAQ
            </h2>
            <dl className="divide-y divide-slate-800/80 border-y border-slate-800/80">
              {EMPLOYER_FAQS.map((item) => (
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
