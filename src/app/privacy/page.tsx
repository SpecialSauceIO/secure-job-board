import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { LEGAL_CONFIG } from '@/constants/legal'

export const metadata = {
  alternates: { canonical: "/privacy" },
  title: 'Privacy Policy',
  description:
    'How Special Sauce collects, uses, and protects your data through our Private Resume Vault and Stripe ID protection.',
}

export default function PrivacyPolicyPage() {
  const lastUpdated = LEGAL_CONFIG.lastUpdated

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans text-slate-200 selection:bg-sky-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader fixed />
      <main className="flex-1 pt-28 pb-14 sm:pt-32 sm:pb-20 px-4 sm:px-6 md:px-12">
        <div className="max-w-4xl mx-auto bg-[#0b1220] p-5 sm:p-8 md:p-12 rounded-3xl shadow-2xl border border-slate-800">
          {/* Header */}
          <div className="mb-12 border-b border-slate-800 pb-8">
            <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight mb-4">
              Privacy Policy
            </h1>
            <p className="text-sm text-slate-400 font-medium">
              Last Updated: {lastUpdated}
            </p>
          </div>

          {/* Content */}
          <div className="prose prose-invert prose-headings:font-bold prose-headings:text-white prose-strong:text-white prose-a:text-sky-400 max-w-none space-y-8">
            <section>
              <h2 className="text-xl">1. Introduction</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                At specialsauce.io, operated by <strong>{LEGAL_CONFIG.legalEntityName}</strong> (&ldquo;Special Sauce,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;), privacy and trust are the foundation of our secured workforce ecosystem. This Privacy Policy explains how we collect, use, store, and protect your information when you use our platform.
              </p>
            </section>

            <section>
              <h2 className="text-xl">2. Information We Collect &amp; Store</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                We separate your information between our application database and our payment and identity verification partner (Stripe):
              </p>
              <ul className="list-disc pl-5 mt-4 space-y-2 text-slate-300">
                <li>
                  <strong className="text-white">Account &amp; Authentication Data:</strong> Your full name, email address, login credentials, and 6-digit 2-step verification session logs. Your full name and email address remain hidden from public or Employer search views by default.
                </li>
                <li>
                  <strong className="text-white">Professional &amp; Preference Data:</strong> Uploaded PDF resumes, extracted skills, years of experience, certifications, languages, general location, saved bookmarks, and match preferences (minimum pay, work model, and employment type).
                </li>
                <li>
                  <strong className="text-white">Employer Organization Data:</strong> Verified corporate domain records, company profile details, Federal Tax ID (EIN) and state registration confirmation status, and published role specifications.
                </li>
                <li>
                  <strong className="text-white">Identity &amp; Payment Data (Handled Exclusively by Stripe):</strong> When Professionals and Employer Admins verify their identity via Stripe Identity or complete purchases via Stripe Checkout, government ID images, selfies, and payment details are transmitted directly to Stripe over encrypted connections.{' '}
                  <span className="font-semibold text-white">
                    Special Sauce never stores your government ID photos, selfies, credit card numbers, or bank account details on our servers.
                  </span>{' '}
                  We only receive a simple verification status confirmation. Identity verification is performed with your consent for fraud and bot prevention in compliance with applicable state and federal privacy laws (including the Texas Capture or Use of Biometric Identifier Act). Stripe retains and deletes verification data in accordance with the Stripe Privacy Policy and statutory retention limits.
                </li>
                <li>
                  <strong className="text-white">W-2 Onboarding &amp; Payroll Fulfillment Data:</strong> When an Employer and a Professional enter into a W-2 Contract or Contract-to-Hire engagement, agreed assignment terms and onboarding contact details are transmitted over encrypted connections to an independent, licensed U.S. Employer of Record solely to administer statutory Form I-9 and W-4 onboarding, payroll tax withholding, direct deposit, and Workers&apos; Compensation coverage. Special Sauce never stores Social Security numbers, tax withholding elections, or direct-deposit bank routing numbers on our servers.
                </li>
                <li>
                  <strong className="text-white">In-Platform Messaging, Support Tickets &amp; Security Logs:</strong> Messages sent inside platform chat threads (<code className="text-xs font-mono bg-[#0f172a] text-sky-300 border border-slate-700 px-1.5 py-0.5 rounded">SS-XXXXXXXX</code>), Help Center support requests or bug reports (including optional screenshot attachments), read timestamps, and velocity/security telemetry used to prevent spam, account takeovers, and unauthorized scraping.
                </li>
              </ul>
            </section>

            <section className="bg-[#0f172a] p-6 rounded-2xl border border-emerald-500/30">
              <h2 className="text-xl text-white mb-3">
                3. How Your Private Resume Vault Works
              </h2>
              <p className="text-slate-300 leading-relaxed">
                Unlike traditional job boards that expose your resume and contact details publicly, Special Sauce gives you step-by-step control over your privacy:
              </p>
              <ul className="list-disc pl-5 mt-3 space-y-2 text-slate-300">
                <li>
                  <strong>Anonymous Discovery:</strong> While browsing or checking TrueFit Scores™, Employers only see <code className="text-xs font-mono bg-[#020617] text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30">Professional #ID</code> along with your skills, experience, general US Metro location, and summary. Professionals see <code className="text-xs font-mono bg-[#020617] text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30">Protected Role • Verified Employer</code> with upfront pay bands and role requirements.
                </li>
                <li>
                  <strong>The Introduction (Private Chat):</strong> When an Employer unlocks your application or you accept an Employer Invitation, a private chat thread opens under a shared Reference ID (<code className="text-xs font-mono bg-[#020617] text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30">SS-XXXXXXXX</code>). You see the Employer’s verified company name and domain, and the Employer sees only your <strong>First Name and Last Initial</strong>. Your email address and PDF resume stay locked in your private vault.
                </li>
                <li>
                  <strong>The Conversation (One-Click Resume Release):</strong> You decide when to click <strong>&ldquo;Release Resume &amp; Contact Vault&rdquo;</strong> inside the chat thread. Only when you click release does the platform share your Full Name, direct email address, and PDF resume with the Employer.
                </li>
              </ul>
            </section>

            <section className="bg-[#0f172a] p-6 rounded-2xl border border-sky-500/30">
              <h2 className="text-xl text-white mb-3">
                4. Messaging Safety, Payload Scanning &amp; Zero External AI Training
              </h2>
              <ul className="list-disc pl-5 mt-3 space-y-2 text-slate-300">
                <li>
                  <strong>Anti-Phishing &amp; Vault Guardrails:</strong> Platform messages and uploaded PDF files are automatically checked to block executable scripts, prompt-injection commands, requests for Social Security Numbers, bank details, wire transfers, or premature contact/off-platform chat links (such as WhatsApp, Telegram, or external links prior to vault release).
                </li>
                <li>
                  <strong>Private Email Notifications:</strong> When you receive a new invitation, message, or support update, we send an email alert with your reference number without exposing your personal email address to the other party.
                </li>
                <li>
                  <strong>Zero Public AI Model Training:</strong> Uploaded resumes and job descriptions are used solely to organize your profile and calculate your TrueFit Score™. Your private documents are <span className="font-bold underline">never</span> sold or used to train public AI models.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl">5. 30-Day Job Expiration</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                To prevent stale ghost jobs, all active job listings on Special Sauce automatically expire <strong>30 days</strong> after publication unless renewed by the Employer.
              </p>
            </section>

            <section>
              <h2 className="text-xl">6. How We Share Your Information</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                We do not sell, rent, or broker your Personal Information to third-party data brokers or marketing lists. We share your information only:
              </p>
              <ul className="list-disc pl-5 mt-4 space-y-2 text-slate-300">
                <li>
                  <strong className="text-white">With Verified Employers (With Your Consent):</strong> Private chat opens when you apply to a role or accept an invitation, and your full resume and contact details (including any Enterprise Employer ATS sync to Workday/Greenhouse or CSV export) are shared strictly after you click &ldquo;Release Resume &amp; Contact Vault.&rdquo;
                </li>
                <li>
                  <strong className="text-white">With Core Service Providers:</strong> Trusted infrastructure providers who power our cloud hosting, encrypted database storage, payment and identity verification (Stripe), and transactional email delivery.
                </li>
                <li>
                  <strong className="text-white">For Legal &amp; Security Compliance:</strong> When required by law or to enforce our Terms of Service and protect the safety of our users.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl">7. Cookies &amp; Session Security</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                Special Sauce uses strictly necessary authentication and security cookies to keep you signed in, verify 2-step authentication sessions, and protect your account against cross-site request forgery. We do not use third-party advertising cookies or cross-site behavioral tracking pixels.
              </p>
            </section>

            <section>
              <h2 className="text-xl">8. Your Data Rights, Age Requirement &amp; Account Deletion</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                You may update or delete your profile and stored PDF resume at any time from your dashboard or by contacting us. When you delete your account, your profile and stored resume files are permanently deleted from our active databases. Special Sauce is intended strictly for individuals <strong>18 years of age or older</strong>, and we do not knowingly collect personal information from anyone under 18.
              </p>
            </section>

            <section>
              <h2 className="text-xl">9. Contact Us</h2>
              <p className="text-slate-300 leading-relaxed mt-2">
                If you have questions or requests regarding this Privacy Policy or your personal data, please contact us at{' '}
                <a
                  href={`mailto:${LEGAL_CONFIG.supportEmail}`}
                  className="text-sky-400 font-bold hover:text-sky-300 hover:underline"
                >
                  {LEGAL_CONFIG.supportEmail}
                </a>
                .
              </p>
              <div className="mt-4 p-4 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-slate-300 space-y-1">
                <p className="font-bold text-white">{LEGAL_CONFIG.legalEntityName}</p>
                <p>Attn: Privacy &amp; Legal Compliance</p>
                <p>{LEGAL_CONFIG.legalEntityAddress}</p>
                <p>Email: {LEGAL_CONFIG.supportEmail}</p>
              </div>
            </section>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
