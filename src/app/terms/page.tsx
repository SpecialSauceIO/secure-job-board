import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { LEGAL_CONFIG } from '@/constants/legal'

export const metadata = {
  alternates: { canonical: '/terms' },
  title: 'Terms of Service',
  description:
    'Special Sauce Terms of Service covering Stripe photo ID verification, 3-way directory privacy controls, 30-day active role rules, direct-hire applicant tracking, and acceptable use.',
}

const SUPPORT_EMAIL = 'support@specialsauce.io'
const LAST_UPDATED = 'December 27, 2026'

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-slate-200 selection:bg-sky-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader fixed />
      <main className="flex-1 pt-28 pb-14 sm:pt-32 sm:pb-20 px-4 sm:px-6 md:px-12">
        <div className="max-w-4xl mx-auto bg-[#0b1220] p-6 sm:p-10 md:p-12 rounded-3xl shadow-2xl border border-slate-800">
          {/* Header */}
          <header className="pb-8 border-b border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky-400 mb-3">
              The World&apos;s First Secured Workforce Ecosystem™
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3">
              Terms of Service
            </h1>
            <p className="text-sm text-slate-400 font-medium">
              Last Updated: {LAST_UPDATED}
            </p>
          </header>

          {/* Content */}
          <div className="divide-y divide-slate-800/70">
            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                1. Acceptance of Terms &amp; Eligibility
              </h2>
              <p className="text-slate-300 leading-relaxed">
                By accessing or using{' '}
                <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                  specialsauce.io
                </code>{' '}
                and its related services (the &ldquo;Platform&rdquo;), operated by{' '}
                <strong className="text-white">{LEGAL_CONFIG.legalEntityName}</strong>, a Texas
                limited liability company (&ldquo;Special Sauce,&rdquo; &ldquo;we,&rdquo;
                &ldquo;us,&rdquo; or &ldquo;our&rdquo;), you agree to be bound by these Terms of
                Service (&ldquo;Terms&rdquo;). These Terms apply to all visitors, Professionals,
                Employers, Hiring Managers, and voucher purchasers. You must be at least{' '}
                <strong className="text-white">18 years of age</strong> to create an account or use
                the Platform.
              </p>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                2. Description of Service
              </h2>
              <p className="text-slate-300 leading-relaxed">
                Special Sauce is <strong className="text-white">The World&apos;s First Secured Workforce Ecosystem™</strong>.
                We connect photo-ID-verified professionals (&ldquo;Professionals&rdquo;) with
                domain-verified hiring organizations (&ldquo;Employers&rdquo;) through automatic
                resume matching (TrueFit™), 3-way Employer Directory visibility controls, Secure
                Chat, and built-in direct-hire Applicant Tracking System (ATS) workflows. We do not
                guarantee employment, interview outcomes, or on-the-job performance.
              </p>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                3. Account Registration, Verification &amp; Name Scoping
              </h2>
              <ul className="list-disc pl-5 space-y-3 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Professional Verification:</strong> Professionals
                  complete a one-time government photo ID and live selfie check via Stripe Identity
                  ($5 one-time fee, $0 when sponsored by an Employer through a company{' '}
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    /careers/[slug]
                  </code>{' '}
                  portal or{' '}
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    /apply/[token]
                  </code>{' '}
                  invitation link, or $0 when redeeming a valid $5 Career Gift Voucher{' '}
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    SS-GIFT-XXXX-XXXX
                  </code>
                  ). Updating a verified legal name later (such as after marriage or a court-ordered
                  name change) requires a new $5 Stripe Identity recheck with updated identification.
                </li>
                <li>
                  <strong className="text-white">Preferred First Name vs. Verified Legal Name:</strong>{' '}
                  Professionals may add an optional Preferred First Name, which appears in Profile
                  headers and Secure Chat. A Professional&apos;s verified legal name is strictly
                  used across official Employer Applicant Tracking System (ATS) records, digital
                  offer letters, electronic signatures, and payroll export packets.
                </li>
                <li>
                  <strong className="text-white">Employer Registration &amp; Verification:</strong>{' '}
                  Employers register using a verified corporate work-email domain (consumer webmail
                  and disposable domains are blocked) to enter the $0/mo free workspace test-drive.
                  Publishing live roles or contacting Professionals requires completed business
                  verification (corporate domain, business entity verification, and Admin Stripe
                  photo ID check) plus active paid workspace activation.
                </li>
                <li>
                  <strong className="text-white">Non-Transferable Accounts &amp; 2-Step Security:</strong>{' '}
                  Because every account is tied to a verified real person or organization, accounts
                  may not be shared, sold, or transferred. Sign-in is protected by 6-digit 2-step
                  verification codes, and disposable or burner email domains are prohibited. To
                  prevent automated abuse, Stripe Identity verification is limited to 1 session per
                  24 hours and up to 2 lifetime attempts per account before requiring manual Support
                  review.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                4. 3-Way Employer Directory Visibility
              </h2>
              <p className="text-slate-300 leading-relaxed mb-4">
                Professionals control how verified Employers discover and view their profile and
                resume using three live privacy modes, adjustable anytime in account settings:
              </p>
              <ul className="list-disc pl-5 space-y-3 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-emerald-400">Open to Employers:</strong> Verified
                  Employers with an active paid workspace can view the Professional&apos;s full
                  profile, resume, and automatic resume matching (TrueFit™) alignment details in the
                  Talent Directory and initiate Secure Chat or interview invitations.
                </li>
                <li>
                  <strong className="text-sky-400">Private Account:</strong> Excluded from general
                  Talent Directory search. The Professional&apos;s full profile and resume are
                  shared only with specific verified Employers when the Professional submits a 40%+
                  TrueFit™ application or accepts an invitation.
                </li>
                <li>
                  <strong className="text-slate-100">This Application Only:</strong> Created through
                  an Employer&apos;s{' '}
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    /careers/[slug]
                  </code>{' '}
                  portal or{' '}
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    /apply/[token]
                  </code>{' '}
                  link without entering general Talent Directory search. The profile and resume
                  remain visible strictly to that hiring organization unless the Professional elects
                  to change visibility in settings.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                5. 30-Day Active Open Roles, Built-In Direct-Hire Offers &amp; On-File Archive
              </h2>
              <ul className="list-disc pl-5 space-y-3 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">30-Day Active Open Roles:</strong> Active open
                  roles run for <strong className="text-white">thirty (30) days</strong> per
                  activation (+$149 per 30-day listing) and close automatically upon expiration or
                  hire unless renewed by the Employer.
                </li>
                <li>
                  <strong className="text-white">On-File Archive:</strong> When a role expires,
                  closes, or is filled, historical applicant pipelines, evaluation scorecards,
                  Secure Chat transcripts, and signed offer records remain accessible in the
                  Employer&apos;s On-File Archive for compliance and recordkeeping.
                </li>
                <li>
                  <strong className="text-white">Built-In W-2 &amp; 1099 E-Sign Offers &amp; Payroll Exports:</strong>{' '}
                  Employers and Professionals may execute Direct W-2 Hire, Contract-to-Hire, or
                  Direct 1099 / C2C Contractor offer letters using built-in digital e-signature
                  workflows and generate Ready-for-Payroll CSV/ZIP export packets.
                </li>
                <li>
                  <strong className="text-white">Direct In-House Hiring &amp; Software-Only Platform:</strong>{' '}
                  Employers and Professionals are solely responsible for the legality, worker
                  classification (W-2 vs. 1099), compensation, tax withholding, I-9 and
                  work-authorization compliance, background checks, and performance of their
                  employment or contractor agreements. Special Sauce operates strictly as a{' '}
                  <strong className="text-emerald-400">flat-rate direct-hire ATS software platform</strong>{' '}
                  with no staffing or agency relationship.
                </li>
                <li>
                  <strong className="text-white">TrueFit Score™ Application Floor:</strong>{' '}
                  Ecosystem applications require a 40%+ TrueFit Score™ alignment to keep Employer
                  pipelines relevant and free of mass spam.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                6. Prohibited Conduct &amp; Acceptable Use
              </h2>
              <p className="text-slate-300 leading-relaxed mb-3">
                You agree <strong className="text-white">not</strong> to:
              </p>
              <ul className="list-disc pl-5 space-y-2.5 text-slate-300 leading-relaxed">
                <li>
                  Use any bot, scraper, crawler, or automated script to access the Platform,
                  harvest profiles, or extract data.
                </li>
                <li>
                  Embed hidden PDF text, zero-width Unicode characters, executable scripts,
                  prompt-injection commands (such as instructions attempting to manipulate scoring),
                  or deceptive keyword stuffing inside resumes, messages, or job descriptions.
                </li>
                <li>
                  Solicit off-platform scam chats (including WhatsApp, Telegram, or Signal) or
                  request Social Security Numbers, bank or routing numbers, wire transfers, or
                  upfront fees in platform messages.
                </li>
                <li>
                  Register with disposable or burner email addresses, post fake &ldquo;ghost
                  roles&rdquo; without genuine hiring intent, or resell, broker, or redistribute
                  Professional profiles, resumes, or contact information outside your hiring
                  organization.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                7. Security Enforcement, Velocity Freezes &amp; Account Termination
              </h2>
              <p className="text-slate-300 leading-relaxed">
                To protect Professionals and Employers from automated abuse, rapid high-velocity
                bursts of applications, invitations, match checks, or failed sign-in attempts
                automatically trigger a temporary{' '}
                <strong className="text-white">60-minute account security freeze</strong>. We also
                reserve the right to suspend or permanently terminate any account that engages in
                scraping, phishing, prompt-injection manipulation, identity fraud, or Acceptable Use
                violations.{' '}
                <strong className="text-white">
                  Accounts terminated for violating these Terms forfeit any refund for active
                  subscriptions, role listings, or unused ID check packs.
                </strong>
              </p>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                8. Subscriptions, One-Time Purchases, Career Gift Vouchers &amp; Support Access
              </h2>
              <p className="text-slate-300 leading-relaxed mb-4">
                All plans, role activations, ID check packs, and gift vouchers are billed in U.S.
                Dollars via Stripe Checkout:
              </p>
              <ul className="list-disc pl-5 space-y-3 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Professionals ($5 Once, $0/mo Ongoing):</strong>{' '}
                  Professionals pay a one-time $5 Stripe Identity check fee (or $0 when
                  Employer-sponsored or covered by a $5 Career Gift Voucher) for $0/mo ongoing
                  verified membership, including uncapped 40%+ TrueFit™ applications, equal
                  merit-based visibility with zero paid profile boosting, and unlimited inbound
                  Employer invitations. Legal-name updates require a $5 Stripe Identity recheck.
                  Verification fees are non-refundable once the Stripe Identity session is initiated
                  or completed.
                </li>
                <li>
                  <strong className="text-white">Employers ($0/mo Free Workspace Test-Drive &amp; $99/mo Employer Workspace):</strong>{' '}
                  Employers may explore the $0/mo free workspace test-drive with a corporate
                  work-domain email (no card required) to draft roles and preview workspace tools
                  without public publishing or outbound messaging. Live hiring requires the $99/mo
                  Employer Workspace subscription, which includes unlimited team seats, a company
                  careers portal, Talent Directory search, Secure Chat, built-in digital e-sign
                  offers, Ready-for-Payroll export packets, Reporting Studio, On-File Archive, and
                  direct in-house W-2, Contract-to-Hire, and 1099 hiring. Employer Workspace subscriptions renew
                  automatically each month until canceled in your billing settings, with
                  cancellation taking effect at the end of the current billing cycle.
                </li>
                <li>
                  <strong className="text-white">Active Open Roles (+$149 / 30 Days) &amp; Extra ID Check Packs:</strong>{' '}
                  Each active 30-day open role is +$149 and includes up to 25 Employer-sponsored
                  Stripe photo ID checks for unverified external applicants, while already-verified
                  Professionals apply at $0 ID-check cost. Closing or filling a role stops its
                  30-day auto-renewal immediately without canceling your $99/mo Employer Workspace.
                  Optional Extra ID Check Packs (+25 checks for $50, +50 checks for $95, or +150
                  checks for $270) roll over while the workspace remains active, return unused
                  assigned checks to your company balance when a role closes, and are non-refundable
                  once purchased. Any active legacy subscription plans or written institutional
                  purchase orders remain governed by the pricing and entitlements shown at checkout
                  or execution.
                </li>
                <li>
                  <strong className="text-white">$5 Career Gift Vouchers (/gift):</strong> Gift
                  vouchers (
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    SS-GIFT-XXXX-XXXX
                  </code>
                  ) are sold in 1, 5, 10, or 25 voucher packs at $5 per voucher via Stripe Checkout.
                  Each code waives one Professional&apos;s $5 one-time Stripe Identity fee, never
                  expires, has no cash value, may not be resold for profit, and is non-refundable
                  once redeemed. Unredeemed refund requests are reviewed only where required by
                  applicable law or verified billing error.
                </li>
                <li>
                  <strong className="text-white">Support Access:</strong> Active paid monthly
                  Employer workspaces include 2-way 1-on-1 U.S.-based human ticket support via{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="text-sky-400 font-semibold hover:text-sky-300 hover:underline"
                  >
                    {SUPPORT_EMAIL}
                  </a>{' '}
                  and the in-app Help Center. $0/mo accounts receive self-service Knowledge Base
                  access, 1-way product feedback, and billing or verification blocker intake.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                9. Decision-Support, Non-FCRA &amp; Electronic Signature Disclosures
              </h2>
              <div className="space-y-3 text-slate-300 leading-relaxed">
                <p>
                  <strong className="text-white">Human-Reviewed Decision Support:</strong> Automatic
                  resume matching (TrueFit™) and TrueFit Score™ evaluations are transparent
                  decision-support tools designed to highlight skill alignment. Employers remain
                  solely responsible for conducting their own interviews, reference checks, and
                  final hiring decisions, as well as complying with all applicable federal, state,
                  and local employment, pay-transparency, anti-discrimination, and AI-disclosure
                  laws.
                </p>
                <p>
                  <strong className="text-white">Not a Consumer Reporting Agency (FCRA):</strong>{' '}
                  <strong className="text-white">{LEGAL_CONFIG.legalEntityName}</strong> is{' '}
                  <strong className="text-white">not</strong> a Consumer Reporting Agency under the
                  Fair Credit Reporting Act (FCRA) and does not furnish consumer reports or criminal,
                  credit, or employment background checks. Stripe Identity checks verify government
                  photo ID and live selfie authenticity strictly for account security and anti-bot
                  protection.
                </p>
                <p>
                  <strong className="text-white">Technology Platform Only:</strong>{' '}
                  {LEGAL_CONFIG.legalEntityName} operates a technology platform providing verified
                  identity, skill alignment, and direct-hire Applicant Tracking System (ATS)
                  workflows; it is not a staffing agency, recruiting agency, payroll processor, or
                  joint or co-employer, does not employ Professionals, and does not act as the legal
                  employer for any position listed on the Platform.
                </p>
                <p>
                  <strong className="text-white">Electronic Signatures (ESIGN Act &amp; UETA):</strong>{' '}
                  By using our built-in digital offer and signature workflows, Employers and
                  Professionals consent to transact electronically and agree that electronic
                  signatures, timestamps, and audit records executed on the Platform carry the same
                  legal effect as handwritten signatures under the federal ESIGN Act and the Uniform
                  Electronic Transactions Act (UETA). Special Sauce provides workflow and
                  recordkeeping software only and is not a party to any employment or contractor
                  agreement.
                </p>
              </div>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                10. Intellectual Property &amp; Trademark Notice
              </h2>
              <div className="space-y-3 text-slate-300 leading-relaxed">
                <p>
                  <strong className="text-white">Ownership of Platform and Content:</strong> The
                  Special Sauce™ platform (accessible via{' '}
                  <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                    specialsauce.io
                  </code>
                  ), including all underlying source code, databases, system architecture, matching
                  workflows, scoring methodologies, user interface designs, text, graphics, audio,
                  and video, is owned by{' '}
                  <strong className="text-white">{LEGAL_CONFIG.legalEntityName}</strong>, its parent
                  holding company, and its licensors. The Platform is protected by United States and
                  international copyright, trademark, trade secret, and unfair competition laws.
                  Except as expressly permitted in these Terms, no part of the Platform may be
                  copied, reproduced, scraped, reverse-engineered, or distributed without our prior
                  written consent.
                </p>
                <p>
                  <strong className="text-white">Trademarks and Proprietary Identifiers:</strong>{' '}
                  <strong className="text-white">Special Sauce™</strong>, the Special Sauce logo,{' '}
                  <strong className="text-white">
                    The World&apos;s First Secured Workforce Ecosystem™
                  </strong>
                  , <strong className="text-white">TrueFit™</strong>,{' '}
                  <strong className="text-white">TrueFit Score™</strong>, and all related
                  product or service names, feature designations, taglines, logos, and trade dress
                  displayed on the Platform are the proprietary trademarks and service marks of{' '}
                  <strong className="text-white">{LEGAL_CONFIG.legalEntityName}</strong> (or its
                  parent holding company). Nothing in these Terms grants you any license or right to
                  use any trademark, service mark, or logo of {LEGAL_CONFIG.legalEntityName} without
                  our express prior written permission, including in metadata, ad keywords, or
                  competing software services.
                </p>
                <p>
                  <strong className="text-white">Third-Party Marks:</strong> All other trademarks,
                  service marks, and company logos appearing on the Platform are the property of
                  their respective owners and do not imply any endorsement, sponsorship, or
                  affiliation with {LEGAL_CONFIG.legalEntityName} unless expressly stated.
                </p>
              </div>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                11. Warranty Disclaimer, Limitation of Liability &amp; Indemnification
              </h2>
              <div className="space-y-3 text-slate-300 leading-relaxed">
                <p>
                  <strong className="text-white">AS IS / AS AVAILABLE:</strong> The Platform is
                  provided &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; without warranties of
                  any kind, whether express, implied, or statutory, including implied warranties of
                  merchantability, fitness for a particular purpose, title, or non-infringement.
                </p>
                <p>
                  <strong className="text-white">Limitation of Liability:</strong> To the maximum
                  extent permitted by law, {LEGAL_CONFIG.legalEntityName}, its parent holding
                  company, officers, directors, employees, and affiliates shall not be liable for
                  any indirect, incidental, special, consequential, or punitive damages, or any loss
                  of profits, revenue, data, or business opportunities, arising out of or related to
                  your use of the Platform. In no event shall our total aggregate liability for all
                  claims relating to the Platform exceed the greater of{' '}
                  <strong className="text-white">one hundred U.S. dollars ($100)</strong> or the
                  total fees you actually paid to {LEGAL_CONFIG.legalEntityName} in the{' '}
                  <strong className="text-white">twelve (12) months</strong> immediately preceding
                  the event giving rise to the claim.
                </p>
                <p>
                  <strong className="text-white">Indemnification:</strong> You agree to defend,
                  indemnify, and hold harmless {LEGAL_CONFIG.legalEntityName}, its parent holding
                  company, officers, directors, employees, and affiliates from and against any
                  third-party claims, damages, liabilities, costs, and reasonable attorneys&apos;
                  fees arising out of or related to: (a) your breach of these Terms; (b) content,
                  job listings, resumes, or offers you submit or execute through the Platform; or
                  (c) for Employers, your hiring practices, worker classification (W-2 vs. 1099),
                  wage, tax, pay-transparency, I-9, or employment-law compliance.
                </p>
              </div>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                12. Governing Law, Arbitration, Class-Action Waiver &amp; General Terms
              </h2>
              <div className="space-y-3 text-slate-300 leading-relaxed">
                <p>
                  These Terms are governed by the laws of the{' '}
                  <strong className="text-white">{LEGAL_CONFIG.governingState}</strong> and
                  applicable federal laws of the United States, without regard to conflict-of-law
                  principles. Any dispute not resolved informally within thirty (30) days after
                  written notice to{' '}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="text-sky-400 font-semibold hover:text-sky-300 hover:underline"
                  >
                    {SUPPORT_EMAIL}
                  </a>{' '}
                  shall be resolved exclusively by binding individual arbitration in the{' '}
                  {LEGAL_CONFIG.governingState} under the rules of the American Arbitration
                  Association (AAA). You and {LEGAL_CONFIG.legalEntityName} each waive any right to
                  a jury proceeding or to participate in a class, collective, or representative
                  action.
                </p>
                <p>
                  <strong className="text-white">Changes, Severability &amp; Force Majeure:</strong>{' '}
                  We may update these Terms from time to time by posting a revised version with an
                  updated date; continued use of the Platform after changes take effect constitutes
                  acceptance. If any provision is held unenforceable, the remaining provisions stay
                  in full force and effect. Neither party is liable for delays caused by events
                  beyond reasonable control, including third-party infrastructure or cloud outages.
                </p>
              </div>
            </section>

            <section className="pt-8">
              <h2 className="text-xl font-bold text-white mb-3">
                13. Contact Information
              </h2>
              <p className="text-slate-300 leading-relaxed">
                For legal, compliance, billing, or general inquiries, contact us at{' '}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-sky-400 font-semibold hover:text-sky-300 hover:underline"
                >
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
              <div className="mt-4 pt-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-1">
                <p className="font-bold text-white">{LEGAL_CONFIG.legalEntityName}</p>
                <p>{LEGAL_CONFIG.legalEntityAddress}</p>
                <p>Email: {SUPPORT_EMAIL}</p>
              </div>
            </section>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
