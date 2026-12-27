import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { LEGAL_CONFIG } from '@/constants/legal'

export const metadata = {
  alternates: { canonical: '/privacy' },
  title: 'Privacy Policy',
  description:
    'How Special Sauce collects, uses, and protects your data across Stripe photo ID verification, 3-way directory visibility controls, and direct-hire applicant tracking.',
}

const SUPPORT_EMAIL = 'support@specialsauce.io'
const LAST_UPDATED = 'December 27, 2026'

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-slate-200 selection:bg-sky-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader fixed />
      <main className="flex-1 pt-28 pb-14 sm:pt-32 sm:pb-20 px-4 sm:px-6 md:px-12">
        <div className="max-w-4xl mx-auto bg-[#0b1220] p-6 sm:p-10 md:p-12 rounded-3xl shadow-2xl border border-slate-800">
          {/* Header */}
          <header className="pb-8 border-b border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-3">
              The World&apos;s First Secured Workforce Ecosystem™
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-3">
              Privacy Policy
            </h1>
            <p className="text-sm text-slate-400 font-medium">
              Last Updated: {LAST_UPDATED}
            </p>
          </header>

          {/* Content */}
          <div className="divide-y divide-slate-800/70">
            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">1. Introduction</h2>
              <p className="text-slate-300 leading-relaxed">
                At{' '}
                <code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">
                  specialsauce.io
                </code>
                , operated by{' '}
                <strong className="text-white">{LEGAL_CONFIG.legalEntityName}</strong> (&ldquo;Special
                Sauce,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;), privacy
                and verified trust are built into every layer of The World&apos;s First Secured
                Workforce Ecosystem™. This Privacy Policy explains in plain English what information
                we collect, how we use and protect it, and how you control who can see your profile.
              </p>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                2. Categories of Data We Collect
              </h2>
              <ul className="list-disc pl-5 space-y-3 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Account &amp; Organization Data:</strong> Your
                  verified Legal Name, optional Preferred First Name, email address, login and
                  2-step verification records, corporate work-email domain verification records,
                  Employer organization profile details, team role and seat permissions, and billing
                  metadata processed via Stripe.
                </li>
                <li>
                  <strong className="text-white">
                    Identity Verification Data (Stripe Identity):
                  </strong>{' '}
                  Government photo ID images and live biometric selfie checks are collected and
                  processed directly by Stripe Identity over encrypted connections. Special Sauce
                  receives only your verification status, verified legal name, and Stripe
                  verification session references.{' '}
                  <strong className="text-white">
                    We do not store raw government ID images, Social Security Numbers, or raw
                    biometric facial geometry templates on Special Sauce servers.
                  </strong>{' '}
                  Verification is performed with your consent for fraud and bot prevention in
                  compliance with applicable state and federal privacy laws (including the Texas
                  Capture or Use of Biometric Identifier Act), and Stripe retains and deletes
                  verification data under the Stripe Privacy Policy and statutory retention limits.
                </li>
                <li>
                  <strong className="text-white">
                    Professional Profile, Resume &amp; Visibility Data:
                  </strong>{' '}
                  Uploaded resumes, parsed skills, work history, certifications, compensation and
                  work-model preferences, automatic resume matching (TrueFit™) alignment inputs and
                  scores, and your chosen 3-way Employer Directory Visibility setting (
                  <strong className="text-emerald-400">Open to Employers</strong>,{' '}
                  <strong className="text-sky-400">Private Account</strong>, or{' '}
                  <strong className="text-slate-100">This Application Only</strong>).
                </li>
                <li>
                  <strong className="text-white">
                    Direct-Hire ATS, Secure Chat, Digital E-Sign Offers, Payroll Exports &amp; Gift
                    Vouchers:
                  </strong>{' '}
                  Role descriptions, applications, Employer interview scorecards inside our
                  Applicant Tracking System (ATS), Secure Chat messages, digital W-2 and 1099 offer
                  letters and electronic signature audit trails (signer name, timestamp, IP address,
                  and document hash/record), Employer Ready-for-Payroll CSV/ZIP export generation
                  logs, and $5 Career Gift Voucher purchase and redemption records. For guest gift
                  purchasers, payment card details are processed directly by Stripe while Special
                  Sauce stores only the purchaser email and voucher ledger status.
                </li>
                <li>
                  <strong className="text-white">Security, Device &amp; Telemetry Data:</strong> IP
                  addresses, strictly necessary authentication and session cookies, velocity and
                  fraud-prevention logs, operational health and error logs, and aggregated Knowledge
                  Base helpfulness and Support Assistant telemetry.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                3. How Data Is Shared &amp; Controlled (3-Way Directory Visibility)
              </h2>
              <p className="text-slate-300 leading-relaxed mb-4">
                Professionals decide how verified Employers can discover and view their profile and
                resume through three visibility modes, changeable anytime in account settings:
              </p>
              <ul className="list-disc pl-5 space-y-3 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-emerald-400">Open to Employers:</strong> Verified
                  Employers with an active paid workspace can view your full profile, resume, and
                  automatic resume matching (TrueFit™) alignment details in the Talent Directory and
                  initiate Secure Chat or interview invitations.
                </li>
                <li>
                  <strong className="text-sky-400">Private Account:</strong> Excluded from general
                  Talent Directory search. Your full profile and resume are shared only with
                  specific verified Employers when you submit a 40%+ TrueFit™ application or accept
                  an invitation.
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
                  link without entering general Talent Directory search. Your information is visible
                  strictly to that hiring organization unless you change your visibility setting.
                </li>
              </ul>
              <p className="text-slate-300 leading-relaxed mt-4">
                <strong className="text-white">Preferred First Name Boundary:</strong> If you add an
                optional Preferred First Name, it appears in Profile headers and Secure Chat. Your
                verified Legal Name is used strictly on official Employer ATS applicant profiles,
                digital e-sign offer letters, and Ready-for-Payroll export packets.
              </p>
              <p className="text-slate-300 leading-relaxed mt-3">
                <strong className="text-white">Zero Data Brokering:</strong> Special Sauce{' '}
                <strong className="text-emerald-400">never</strong> sells, rents, or brokers
                personal data, resumes, or contact details to data brokers, third-party recruiters,
                or advertising networks.
              </p>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                4. AI Processing &amp; Decision-Support Transparency
              </h2>
              <p className="text-slate-300 leading-relaxed mb-3">
                We use AI inference strictly to power structured resume parsing, automatic resume
                matching (TrueFit™) skill-alignment scoring, and Knowledge Base Support Assistant
                guidance.
              </p>
              <ul className="list-disc pl-5 space-y-2.5 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Zero Public Model Training:</strong> Personal
                  resumes, private Secure Chat transcripts, and Employer ATS records are{' '}
                  <strong className="text-white">never</strong> used to train public third-party
                  foundation models.
                </li>
                <li>
                  <strong className="text-white">Human-Reviewed Decision Support:</strong> TrueFit™
                  scores are transparent decision-support tools reviewed by human hiring teams
                  rather than automated final rejection decisions.
                </li>
              </ul>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                5. Infrastructure Subprocessors, Cookies &amp; Security Safeguards
              </h2>
              <p className="text-slate-300 leading-relaxed mb-3">
                We share data only with vetted infrastructure service providers bound by
                confidentiality and data-protection obligations:
              </p>
              <ul className="list-disc pl-5 space-y-2.5 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Stripe:</strong> Payment processing, Employer
                  subscriptions, Career Gift Voucher checkout, and Stripe Identity photo ID
                  verification.
                </li>
                <li>
                  <strong className="text-white">Encrypted Cloud Database &amp; Auth Hosting:</strong>{' '}
                  Encrypted-at-rest storage and authentication infrastructure protected by row-level
                  database access rules so accounts can access only authorized records.
                </li>
                <li>
                  <strong className="text-white">AI Inference Providers:</strong> Operating under
                  zero-training API terms for resume parsing, TrueFit™ scoring, and Knowledge Base
                  assistance.
                </li>
                <li>
                  <strong className="text-white">Transactional Email Delivery:</strong> Delivering
                  2-step sign-in codes, Secure Chat and application alerts, gift voucher receipts,
                  and support ticket updates.
                </li>
              </ul>
              <p className="text-slate-300 leading-relaxed mt-4">
                Uploaded files and platform messages are screened for executable scripts,
                prompt-injection payloads, and scam solicitation.{' '}
                <strong className="text-white">Cookies &amp; Public Marketing Analytics:</strong>{' '}
                Authenticated workspace areas (<code className="text-xs font-mono bg-[#020617] text-sky-300 px-1.5 py-0.5 rounded border border-slate-800">/dashboard/*</code>)
                use strictly necessary authentication and security cookies only and do not load
                advertising pixels. Public marketing pages may use analytics and paid-campaign
                conversion pixels (such as Google Analytics, Meta, LinkedIn, and X) strictly to
                measure site traffic and ad performance—never to sell resumes, profiles, or private
                hiring data. You can limit or block marketing cookies through your browser settings
                or Global Privacy Control (GPC) signals. We may also disclose information when
                required by law or to protect the safety and integrity of our users and Platform.
              </p>
            </section>

            <section className="py-8">
              <h2 className="text-xl font-bold text-white mb-3">
                6. Data Retention, Age Requirement &amp; Your Privacy Rights
              </h2>
              <p className="text-slate-300 leading-relaxed mb-3">
                Professionals can switch their 3-way Employer Directory Visibility mode, update
                profile details, or remove uploaded resumes at any time in account settings. You may
                also request access to, correction of, or deletion of your account and personal data
                by emailing{' '}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-sky-400 font-semibold hover:text-sky-300 hover:underline"
                >
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
              <p className="text-slate-300 leading-relaxed mb-3">
                When you delete your account, your active profile and stored resume files are
                removed from active search and platform databases. Please note that executed digital
                offer records, On-File Archive compliance records belonging to an Employer&apos;s
                hiring audit trail, tax and billing ledger entries, and security or anti-fraud logs
                are retained where required for legal compliance, contract integrity, and fraud
                prevention.
              </p>
              <p className="text-slate-300 leading-relaxed mb-3">
                <strong className="text-white">State &amp; International Privacy Rights:</strong>{' '}
                Depending on where you live—including under the Texas Data Privacy and Security Act
                (TDPSA), the California Consumer Privacy Act (CCPA/CPRA), and applicable
                international privacy laws (including Canada&apos;s PIPEDA, UK/EU GDPR, and the
                Australian Privacy Act)—you may have the right to know, access, correct, export, or
                delete your personal data, or opt out of targeted advertising cookies, without
                discrimination. To exercise any privacy right or appeal a decision, email{' '}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-sky-400 font-semibold hover:text-sky-300 hover:underline"
                >
                  {SUPPORT_EMAIL}
                </a>
                .
              </p>
              <p className="text-slate-300 leading-relaxed">
                Special Sauce is intended strictly for individuals{' '}
                <strong className="text-white">18 years of age or older</strong>, and we do not
                knowingly collect personal information from anyone under 18.
              </p>
            </section>

            <section className="pt-8">
              <h2 className="text-xl font-bold text-white mb-3">7. Contact Us</h2>
              <p className="text-slate-300 leading-relaxed">
                If you have questions or privacy requests regarding this Privacy Policy or your
                personal data, please contact us at{' '}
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
                <p>Attn: Privacy &amp; Legal Compliance</p>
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
