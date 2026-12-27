import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { GlossaryTerm } from '@/components/GlossaryTerm'

export const metadata: Metadata = {
  alternates: { canonical: '/employer-pricing' },
  title: 'Employer Pricing',
  description:
    'Transparent Applicant Tracking System (ATS) pricing for small and midsize businesses (SMBs): Free Workspace Test-Drive ($0, no card), $99/mo Employer Workspace (Unlimited Team Seats at $0/user), +$149 per 30-day Active Open Role (25 Included Applicant ID Checks), and $50/$95/$270 Extra ID Check Packs.',
}

interface TierFeatureGroup {
  heading: string
  items: string[]
}

const TEST_DRIVE_GROUPS: TierFeatureGroup[] = [
  {
    heading: 'Access & Role Setup',
    items: [
      'Work-email instant access (no card)',
      'AI Role & Job Description Generator',
      'Up to 5 saved role drafts',
      'Live verified match-count previews',
    ],
  },
  {
    heading: 'Interactive Sample Walkthroughs',
    items: [
      'Pre-filled sample hiring pipeline',
      'Sample resume match (TrueFit™) scores',
      'Sample interview scorecards & notes',
      'Sample W-2 & 1099 e-sign offers',
      'Sample Ready-for-Payroll packet preview',
      'Sample Reporting Studio & live filters',
    ],
  },
]

const BASE_WORKSPACE_GROUPS: TierFeatureGroup[] = [
  {
    heading: 'Team, Trust & Branded Portal',
    items: [
      'Direct W-2, Contract-to-Hire & 1099 hiring in-house',
      'Unlimited team seats ($0/user)',
      '4-tier role permissions',
      'Automatic interviewer pay masking',
      '3-step company & EIN verification badge',
      'Hosted branded Careers Portal',
    ],
  },
  {
    heading: 'Sourcing, Interviews & Direct Hiring',
    items: [
      'Two-Lane Verified Talent Directory',
      'Direct $0 outreach invitations',
      'Preferred-Name Secure Chat',
      'Structured interview scorecards',
      'Private hiring-team evaluation notes',
      'Built-in W-2 & 1099 e-sign offers',
      'Ready-for-Payroll ZIP & CSV exports',
      'Permanent On-File Talent Archive',
    ],
  },
  {
    heading: 'Analytics & Human Support',
    items: [
      'Job-site traffic & conversion tracking',
      'Ad-spend & cost-per-hire tracking',
      'Time-to-hire velocity metrics',
      'Custom CSV analytics exports',
      '2-way U.S. human support (all seats)',
      '8-chapter Employer ATS Manual',
      'Instant Support Assistant',
    ],
  },
]

const ACTIVE_ROLE_GROUPS: TierFeatureGroup[] = [
  {
    heading: 'Publishing & Distribution',
    items: [
      '30-day directory & apply-portal listing',
      'Stops immediately on role close',
      'Public Branded or Confidential mode',
      'Tracked apply link & printable QR code',
    ],
  },
  {
    heading: 'Upfront Screening ($0 Check Cost)',
    items: [
      'Upfront pay & location pre-check',
      'Work-authorization pre-check',
      '40%+ resume match (TrueFit™) gate',
      '0 checks used for verified members',
    ],
  },
  {
    heading: 'Identity & Fraud Protection',
    items: [
      '25 sponsored Stripe photo ID checks',
      'Live-selfie biometric match',
      'Legal-name alignment check',
      'Extra ID Check Pack balance support',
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
    heading: 'Two-Step Screening (automatic resume matching (TrueFit™)) & Stripe Photo ID Checks',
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

function TierChecklist({ groups }: { groups: TierFeatureGroup[] }) {
  return (
    <div className="pt-2">
      {groups.map((group, idx) => (
        <div
          key={group.heading}
          className={idx === 0 ? 'pt-5 border-t border-slate-800/80' : 'mt-6 pt-5 border-t border-slate-800/80'}
        >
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
  )
}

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
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/signup/employer"
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-black transition-colors shadow-md"
              >
                Try the Workspace Free ($0 • No Card) →
              </Link>
              <Link
                href="/how-it-works?tab=employer"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-emerald-400 text-slate-200 hover:text-white text-sm sm:text-base font-extrabold transition-colors"
              >
                See How Hiring Works →
              </Link>
            </div>
          </div>
        </section>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 pb-16 sm:pb-20 space-y-16">
          {/* Core 3-Step Employer Pricing Columns */}
          <section aria-label="Employer Pricing Tiers" className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Column 1: $0 Free Workspace Test-Drive */}
            <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-slate-800 text-amber-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                Step 1 · Work Email
              </div>
              <div className="space-y-4 pt-2">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Zero-Risk Preview
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                    Free Workspace Test-Drive
                  </h2>
                  <div className="mt-3 flex flex-wrap items-baseline gap-2">
                    <span className="text-4xl font-black text-white">$0</span>
                    <span className="text-sm font-bold text-slate-300">/ month · no card required</span>
                  </div>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Explore every <GlossaryTerm slug="ats">ATS</GlossaryTerm> screen with realistic sample <GlossaryTerm slug="hiring-pipeline">hiring pipeline</GlossaryTerm> data in your free workspace test-drive while saving your real <GlossaryTerm slug="careers-portal">Careers Portal</GlossaryTerm> and role drafts.
                </p>
                <Link
                  href="/signup/employer"
                  className="block w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-extrabold text-sm rounded-xl text-center transition-colors shadow-sm"
                >
                  Try the Workspace Free ($0 • No Card) →
                </Link>
              </div>
              <TierChecklist groups={TEST_DRIVE_GROUPS} />
            </div>

            {/* Column 2: $99/mo Employer Workspace */}
            <div className="bg-[#0f172a] text-white p-6 sm:p-8 rounded-2xl border-2 border-emerald-500/80 shadow-[0_0_32px_rgba(16,185,129,0.12)] flex flex-col relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-600 text-white text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                ★ Verification Included
              </div>
              <div className="space-y-4 pt-2">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                    Full-Team Hiring Workspace
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                    Employer Workspace
                  </h2>
                  <div className="mt-3 flex flex-wrap items-baseline gap-2">
                    <span className="text-4xl font-black text-white">$99</span>
                    <span className="text-sm font-bold text-slate-300">/ month · unlimited seats</span>
                  </div>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Company domain, Federal Employer ID Number (EIN), and Admin Stripe ID verification included at $0 extra fee—full feature parity for every team size.
                </p>
                <Link
                  href="/signup/employer?plan=employer_base"
                  className="block w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm rounded-xl text-center transition-colors shadow-md"
                >
                  Activate Employer Workspace ($99/mo) →
                </Link>
              </div>
              <TierChecklist groups={BASE_WORKSPACE_GROUPS} />
            </div>

            {/* Column 3: +$149 Per Active Open Role */}
            <div className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-md flex flex-col relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-slate-800 text-emerald-300 border-l border-b border-slate-700 text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-bl-xl">
                30-Day Live Countdown
              </div>
              <div className="space-y-4 pt-2">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                    Pay Only While Hiring
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                    Active Open Role
                  </h2>
                  <div className="mt-3 flex flex-wrap items-baseline gap-2">
                    <span className="text-4xl font-black text-white">+$149</span>
                    <span className="text-sm font-bold text-slate-300">/ active role · 30 days</span>
                  </div>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Activate roles on demand with 25 included <GlossaryTerm slug="stripe-identity">Stripe photo ID checks</GlossaryTerm> and <GlossaryTerm slug="truefit">TrueFit™</GlossaryTerm> screening. Close or fill anytime to drop right back to $99/mo.
                </p>
                <Link
                  href="/signup/employer?plan=employer_base"
                  className="block w-full py-3.5 bg-slate-800 hover:bg-emerald-600 border border-slate-700 hover:border-emerald-500 text-white font-black text-sm rounded-xl text-center transition-colors shadow-sm"
                >
                  Start Workspace + First Role →
                </Link>
              </div>
              <TierChecklist groups={ACTIVE_ROLE_GROUPS} />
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
