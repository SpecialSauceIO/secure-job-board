export type KbAudienceGate = 'public' | 'member' | 'paid_employer_ats'

export interface KbArticleSection {
  heading?: string
  body: string
  screenshot?: {
    src: string
    alt: string
  }
}

export interface FAQ {
  id: string
  target: 'candidate' | 'employer' | 'all'
  category: string
  question: string
  answer: string
  audience_gate?: KbAudienceGate
  sections?: KbArticleSection[]
}

export type SupportFaqItem = FAQ

export interface PlaybookGuide {
  id: 'employer' | 'candidate'
  title: string
  subtitle: string
  badge: string
  steps: Array<{
    step: string
    title: string
    description: string
  }>
  copyPasteText: string
}

export const SECURITY_ARCHITECTURE_DATA = {
  title: 'Data Security, Protected Resume Storage & Stripe Protection',
  subtitle:
    'Special Sauce never stores your government ID or payment card numbers on our servers. Identity checks and payments are handled directly by Stripe, and you control how your profile and resume are shared with verified employers.',
  stripeVaultItems: [
    {
      title: 'Government IDs & Passports (Handled by Stripe Identity)',
      detail:
        'ID photos uploaded during Professional and Employer Admin verification are encrypted and processed directly inside Stripe Identity.',
    },
    {
      title: 'Selfie Verification',
      detail:
        'Live selfie checks are processed exclusively by Stripe. Special Sauce never sees or stores your ID photos—we only receive a verified confirmation and verified legal name.',
    },
    {
      title: 'Payment Cards & Plan Billing (Handled by Stripe)',
      detail:
        'All payments for Professional one-time ID verification ($5 once · $0/mo free for life, or $0 when Employer-Sponsored via /careers/[slug] or /apply/[token], or waived with a $5 Career Gift Voucher SS-GIFT-XXXX-XXXX) and Employer plans ($99/mo Employer Workspace with Unlimited Team Seats, +$149 per Active Open Role 30-day cycle, and optional $50 / $95 / $270 Reserve Top-Up Packs) are processed securely by Stripe Checkout. Employers explore free with a $0/mo free workspace test-drive using a company work-domain email (no card required).',
    },
  ],
  platformStoredItems: [
    {
      title: '3-Way Directory Visibility & Protected Resumes',
      detail:
        'Verified Professionals choose between Open to Employers (discoverable in the Employer Talent Directory), Private Account (hidden from directory search; visible only on roles you apply to), or This Application Only (scoped strictly to the single employer you applied to). Your Preferred Name displays in Profile and Secure Chat, while your Verified Legal Name is reserved for official ATS records, offer documents, and Ready-for-Payroll packets.',
    },
    {
      title: '3-Layer Employer Verification',
      detail:
        'Every employer verifies their corporate work-domain email (free webmail and burner domains are blocked), confirms their 9-digit Federal Tax ID (EIN) and state registration, and completes a 1-time Stripe ID check for their account admin before going live.',
    },
    {
      title: 'Private In-Platform Secure Chat',
      detail:
        'Initial conversations happen inside secure threads on the platform using your Preferred Name, keeping your personal phone number and private records protected until you apply or advance.',
    },
    {
      title: 'Zero Raw Identity Document Custody (Perimeter Verification)',
      detail:
        'Special Sauce Solutions LLC never stores raw driver’s license scans, passport photos, selfie biometrics, or Social Security Numbers on SpecialSauce.io infrastructure; government-ID verification executes at the perimeter through Stripe Identity.',
    },
    {
      title: '30-Day Fresh Job Listings',
      detail:
        'To prevent ghost jobs and bulk scraping, every active open role runs on a clear 30-day cycle and stops renewing the moment the employer closes or fills it.',
    },
    {
      title: 'Clean Payroll Handoff Boundary',
      detail:
        'After an e-signed Direct W-2 Offer Letter, Contract-to-Hire Offer Summary, or 1099 / C2C Engagement Summary, Employers export a Ready-for-Payroll ZIP/CSV packet (for Gusto, QuickBooks, ADP, or Paychex). Special Sauce stops cleanly before W-4/W-9, Form I-9, SSNs, bank routing, or FCRA background checks.',
    },
  ],
  copyPasteSecurityBrief: `====================================================================
SPECIAL SAUCE — DATA SECURITY & PRIVACY SUMMARY
====================================================================

1. NO ID PHOTOS OR CARD NUMBERS ON OUR SERVERS:
Special Sauce never stores government ID images, verification selfies, credit card numbers, or bank details on our servers.

2. PROTECTED BY STRIPE (PCI-DSS LEVEL 1 & SOC 2):
- Identity Verification: Photo ID and selfie checks for Professionals and Employer Admins are handled directly inside Stripe Identity.
- Billing & Subscriptions: All payments are processed directly by Stripe Checkout.

3. 3-LAYER EMPLOYER VERIFICATION:
- Layer 1 (Corporate Work Domain): Work-email or DNS domain verification blocking consumer webmail and newly registered burner domains.
- Layer 2 (Business Tax Entity): 9-digit Federal EIN and state registration confirmation.
- Layer 3 (Admin ID Check): 1-time Stripe ID check for the Employer Account Admin.

4. PROFESSIONAL PRIVACY & DIRECT-HIRE BOUNDARY:
- 3-Way Professional Visibility Controls: Open to Employers, Private Account, or This Application Only.
- Preferred vs. Legal Name: Preferred Name appears in Profile and Secure Chat; Verified Legal Name is used on official ATS records, Offers, and Ready-for-Payroll exports.
- Clean Handoff: Special Sauce never collects W-4/W-9, Form I-9, SSNs, or bank routing numbers.
====================================================================`,
}

export const TECHNICAL_SECURITY_ARCHITECTURE_DATA = {
  title: 'Data Security, Protected ATS Storage & Stripe Architecture (Technical Specs)',
  subtitle:
    'Special Sauce is engineered on a Zero-ID-Storage and Anti-Harvesting architecture. Biometric identity documents and payment credentials for both Professionals and Employer Admins are vaulted exclusively by Stripe (PCI-DSS Level 1 / SOC 2 Type II), while resumes, ATS records, and messaging remain protected by PostgreSQL Row-Level Security (RLS) and AES-256 encryption.',
  stripeVaultItems: [
    {
      title: 'Government IDs & Passports (Stripe Identity TLS 1.3 + AES-256)',
      detail:
        'Photos of driver’s licenses, passports, and national ID cards uploaded during Professional onboarding and Employer Account Admin verification are transmitted directly to Stripe Identity over TLS 1.3 and encrypted using AES-256 inside Stripe’s isolated biometric vault.',
    },
    {
      title: 'Biometric Selfie Checks & Zero-Knowledge Webhook Tokens',
      detail:
        'Live facial recognition vectors and selfie verification captures are processed exclusively by Stripe Identity. Special Sauce never ingests raw biometric images and only receives an HMAC-SHA256 signed webhook persisting a boolean verification status (“verified” or “requires_input”), verified legal name, and session reference token.',
    },
    {
      title: 'Payment Cards, ACH & Billing Details (PCI-DSS Level 1)',
      detail:
        'All Employer Workspace payments ($99/mo with Verification Included & Unlimited Team Seats), Active Open Role cycles (+$149 per 30-day cycle with 25 included Sponsored ID Checks), optional Reserve Top-Up Packs ($50 / $95 / $270), $5 Career Gift Vouchers, and Professional one-time direct ID verification ($5 once · $0/mo free for life) are tokenized directly inside Stripe Checkout.',
    },
  ],
  platformStoredItems: [
    {
      title: 'Protected Resume Storage & 1-Hour Signed URLs (RLS + AES-256)',
      detail:
        'Uploaded PDF resumes reside in a non-public, AES-256 encrypted Supabase Storage bucket governed by strict PostgreSQL Row-Level Security (RLS) and served via short-lived 1-hour (3,600s TTL) cryptographically signed URLs scoped to authorized hiring teams.',
    },
    {
      title: '3-Layer Employer Anti-Harvesting Trust Gate (RDAP + DNS + EIN)',
      detail:
        'Every employer organization must pass three mandatory trust checks before going live: Layer 1 (Corporate Domain DNS MX/TXT validation + automated 90-Day RDAP registry age check blocking burner domains), Layer 2 (9-digit IRS Federal EIN & State of Incorporation officer attestation), and Layer 3 (1-time Stripe Identity biometric check for the Account Admin).',
    },
    {
      title: 'In-Platform Encrypted Messaging & Automated Phishing Firewall',
      detail:
        'All initial professional-employer conversations occur inside real-time threads tied to a shared Reference ID (SS-XXXXXXXX). Application-layer session secrets use AES-256-GCM authenticated encryption and HMAC-SHA256 signing, and every message passes through an automated heuristic scanner blocking off-platform lures or SSN/financial harvesting.',
    },
    {
      title: '4-Role Employer RBAC & Compensation Masking',
      detail:
        'Employer Workspaces enforce 4 distinct roles (Admin, Recruiter / HR, Hiring Manager, Interviewer) server-side. Interviewer seats see assigned interviews, resumes, and scorecards only—billing, stage moves, and compensation/offer figures remain strictly masked.',
    },
    {
      title: 'Zero Raw ID Custody & 3-Way Visibility Isolation',
      detail:
        'Special Sauce Solutions LLC never persists raw driver’s license images, passport scans, selfie biometrics, or Social Security Numbers on SpecialSauce.io infrastructure—identity verification executes strictly at the perimeter inside Stripe Identity. 3-way directory visibility (Open to Employers, Private Account, This Application Only) is enforced server-side on every query.',
    },
  ],
  copyPasteSecurityBrief: `====================================================================
SPECIAL SAUCE — TECHNICAL SECURITY, CRYPTOGRAPHY & STRIPE COMPLIANCE BRIEF
====================================================================

1. ENCRYPTION STANDARDS (IN TRANSIT, AT REST & APPLICATION LAYER):
- Transport Layer: TLS 1.3 / HTTPS Strict Transport Security (HSTS) across all edge and API routes.
- Storage at Rest: AES-256 encryption across all PostgreSQL database volumes, backups, and private PDF resume buckets.
- Application & Token Layer: AES-256-GCM authenticated encryption and HMAC-SHA256 signature verification.
- Zero External AI Training: Private resumes, compensation floors, and chat transcripts are strictly isolated and never sold or used to train public AI models.

2. ISOLATED INSIDE STRIPE (PCI-DSS LEVEL 1 & SOC 2 TYPE II):
- Biometric Identity Verification (Stripe Identity): Government IDs and live selfie checks for Professionals and Employer Account Admins are captured over TLS 1.3 and encrypted (AES-256) directly inside Stripe’s isolated vault. Special Sauce stores only a boolean identity_verified flag and verified legal name.
- Subscription & Billing Data (Stripe Checkout): All payment methods for Employer Workspace ($99/mo with Unlimited Team Seats), Active Open Roles (+$149 / 30-day cycle), Reserve Top-Up Packs ($50/$95/$270), $5 Career Gift Vouchers, and Professional one-time direct ID verification ($5 once · $0/mo free for life) are tokenized and vaulted exclusively by Stripe.

3. 3-LAYER EMPLOYER ANTI-HARVESTING GATE:
- Layer 1 (Domain & 90-Day RDAP Age Check): Work-email or DNS TXT verification paired with live DNS MX validation and automated IANA/RDAP lookup blocking domains registered <90 days ago.
- Layer 2 (US Tax Entity Attestation): 9-digit IRS Federal Tax ID (EIN) and State of Incorporation officer attestation.
- Layer 3 (Admin Biometric ID): 1-time Stripe Identity photo ID & live selfie verification for the Employer Account Admin.

4. ACCESS CONTROL, RLS & ANTI-SCRAPING GUARDRAILS:
- 4-Role Employer RBAC: Admin, Recruiter / HR, Hiring Manager, and Interviewer (compensation/offer masking enforced server-side).
- 3-Way Professional Visibility Controls: Open to Employers, Private Account, or This Application Only.
- Signed Resume URLs: 1-hour (3,600s TTL) cryptographically signed PDF links with PostgreSQL RLS.
====================================================================`,
}

export const PLAYBOOK_GUIDES: Record<'employer' | 'candidate', PlaybookGuide> = {
  employer: {
    id: 'employer',
    title: 'Employer & Hiring Team Guide',
    subtitle:
      'How Special Sauce works for Employers, Hiring Managers, Recruiters, and Interviewers.',
    badge: 'Hiring Team Guide',
    steps: [
      {
        step: 'Step 1',
        title: 'Explore Free with a $0/mo Free Workspace Test-Drive (No Card)',
        description:
          'Sign up with your corporate work-domain email (3-layer domain verification, no card, no sales call) to explore pre-filled sample roles, pipeline dossiers, scorecards, and Reporting Studio while saving your Careers Portal and up to 5 role drafts.',
      },
      {
        step: 'Step 2',
        title: 'Activate $99/mo Employer Workspace (Unlimited Team Seats)',
        description:
          'Confirm your business domain, Federal EIN, and admin Stripe ID inside your $99/mo start—unlocking Unlimited Team Seats ($0/user across Admin, Recruiter / HR, Hiring Manager, and Interviewer roles), live /careers/[slug] Careers Portal, On-File Archive, and 24/7 Reporting Studio.',
      },
      {
        step: 'Step 3',
        title: 'Publish Active Open Roles (+$149 / 30 Days)',
        description:
          'Each active role includes a live 30-day cycle, upfront pay, 40%+ TrueFit™ gating, and 25 Sponsored Stripe ID Checks (displayed 25 down to 0)—and stops renewing the moment you close it.',
      },
      {
        step: 'Step 4',
        title: 'Share /apply/[token] Links & Search the Talent Directory',
        description:
          'Share direct role intake links on LinkedIn or your Company Careers Portal, and send direct $0 role invitations to Open to Employers Professionals scoring 40%+ TrueFit™.',
      },
      {
        step: 'Step 5',
        title: 'Pipeline, Direct .ics Scheduling, E-Signed Offers & Payroll Handoff',
        description:
          'Review resizable Triple-Pane Pipeline Dossiers with side-by-side PDF resumes and Secure Chat, send direct .ics calendar invites or 1–3 proposed interview slots, issue Direct W-2, Contract-to-Hire, or 1099 / C2C e-sign offers, and export 1-Click Ready-for-Payroll ZIP/CSV packets under flat-rate direct-hire workspace pricing.',
      },
    ],
    copyPasteText: `====================================================================
SPECIAL SAUCE — HIRING TEAM QUICK-START GUIDE
====================================================================

1. HOW IT WORKS (5 STEPS):
- Step 1 ($0/mo Free Workspace Test-Drive): Sign up with your corporate work-domain email (no card, no sales call) to explore sample ATS data and save up to 5 role drafts.
- Step 2 ($99/mo Employer Workspace): Verification included (domain, EIN, admin Stripe ID), Unlimited Team Seats ($0/user across Admin, Recruiter / HR, Hiring Manager, Interviewer), live /careers/[slug] Careers Portal, Reporting Studio, and On-File Archive.
- Step 3 (+$149 Active Open Role): 30-day active cycle with 25 Sponsored Stripe ID Checks (displayed 25 down to 0) and $0 direct 40%+ TrueFit™ outreach. Close anytime to stop renewal.
- Step 4 (Reserve Top-Up Packs): Optional +25 ($50), +50 ($95), or +150 ($270) checks held in your Unallocated Reserve Bucket or assigned per role; unused paid checks return to reserve on role close.
- Step 5 (Hire Directly): Direct .ics calendar invites or 1–3 proposed slots, e-signed Direct W-2, Contract-to-Hire, or 1099 / C2C offers + 1-Click Ready-for-Payroll ZIP/CSV Packet included in your flat-rate Employer Workspace.
====================================================================`,
  },
  candidate: {
    id: 'candidate',
    title: 'Professional Guide',
    subtitle:
      'How Special Sauce verifies every human once, protects your privacy, and connects you directly with verified employers at $0/mo for life.',
    badge: 'Professional Guide',
    steps: [
      {
        step: 'Step 1',
        title: 'Verify Once ($5 Direct, $0 Employer-Sponsored, or $5 Gift Voucher)',
        description:
          'Complete a one-time $5 Stripe ID check (or $0 when applying through an Employer /careers/[slug] or /apply/[token] link, or waive the fee with a $5 Career Gift Voucher SS-GIFT-XXXX-XXXX) to unlock $0/mo free-for-life access.',
      },
      {
        step: 'Step 2',
        title: 'Complete Your 60-Second Stripe ID Check',
        description:
          'Verify your identity once via Stripe Identity to earn your Verified Professional Shield. Your ID photo is never stored on Special Sauce servers.',
      },
      {
        step: 'Step 3',
        title: 'Upload Your Resume & Choose Your 3-Way Visibility',
        description:
          'Upload your PDF resume, set a Preferred Name for Profile and Secure Chat (while your Verified Legal Name stays reserved for official ATS/offer records), and pick Open to Employers, Private Account, or This Application Only.',
      },
      {
        step: 'Step 4',
        title: 'Check Your TrueFit Score™ & Apply Free for Life',
        description:
          'Run TrueFit Score™ checks on roles with upfront pay, submit uncapped 40%+ Protected Applications, and accept unlimited employer invitations—all at $0/mo forever with equal merit-based visibility.',
      },
      {
        step: 'Step 5',
        title: 'Chat Securely & Hire Directly ($0/mo for Life)',
        description:
          'Message verified hiring teams in Secure Chat, complete interviews, and e-sign Direct W-2 Offer Letters, Contract-to-Hire Offer Summaries, or 1099 / C2C Engagement Summaries directly with the employer.',
      },
    ],
    copyPasteText: `====================================================================
SPECIAL SAUCE — PROFESSIONAL QUICK-START GUIDE
====================================================================

1. VERIFIED PROFESSIONAL ACCESS ($5 ONCE, FREE FOR LIFE):
- Verify once for $5 direct, $0 via an Employer /careers/[slug] or /apply/[token] link, or redeem a $5 Career Gift Voucher (SS-GIFT-XXXX-XXXX).
- $0/mo Free for Life: Uncapped 40%+ TrueFit™ Protected Applications, equal merit-based visibility, and unlimited inbound employer invitations.
- Legal Name Updates: Set an optional Preferred Name for Profile & Secure Chat anytime; updating your Verified Legal Name later requires a $5 self-service government ID recheck.

2. OPTION C 3-WAY DIRECTORY VISIBILITY:
- Open to Employers: Discoverable in the Employer Talent Directory for 40%+ TrueFit™ invitations.
- Private Account: Hidden from directory search; visible only on roles you actively apply to.
- This Application Only: Scoped strictly to the single employer whose link you applied through.
====================================================================`,
  },
}

export const SUPPORT_FAQS: FAQ[] = [
  // ------------------------------------------------------------------
  // ------------------------------------------------------------------
  // PUBLIC GENERAL FAQS — PROFESSIONALS (audience_gate: 'public')
  // ------------------------------------------------------------------
  {
    id: 'c1',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verification & Privacy',
    question:
      'Why do I verify my ID, and is my government ID stored on Special Sauce?',
    answer:
      'A one-time Stripe government photo ID and live selfie check keeps bots, fake profiles, and scammers off Special Sauce so every connection is 100% human-to-human.\n\n• Zero Raw ID Storage: Your driver’s license, passport, or national ID photo and selfie are encrypted and processed directly inside Stripe Identity (PCI-DSS Level 1 / SOC 2 Type II). Special Sauce never sees or stores raw ID photos or biometrics—we receive only a verified pass/fail status and your Verified Legal Name.\n• Fast Completion: Most checks finish in 15–60 seconds on mobile or desktop.\n• Technical Proof: Open the Data Privacy & Stripe Security tab and toggle Technical Specs & Cryptography for full architecture details.',
  },
  {
    id: 'c2',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verification & Privacy',
    question:
      'How does 3-way directory visibility protect my privacy and contact info?',
    answer:
      'Open My Profile → Directory Visibility & Verified Identity to choose how employers can find you: (1) Open to Employers makes your verified profile discoverable in Employer Directory Search for $0 invitations (40%+ TrueFit™); (2) Private Account hides you from directory search so only employers you apply to see your profile; and (3) This Application Only restricts your profile strictly to the specific employer you applied to. Your email and phone always stay hidden in cold search.',
    sections: [
      {
        heading: 'Choose Your Directory Visibility Mode',
        body: 'Open My Profile → Directory Visibility & Verified Identity and pick one of the three modes, then click Save Profile & Preferences:\n\n• Open to Employers — Discoverable in Employer Directory Search for $0 direct invitations (40%+ TrueFit™).\n• Private Account — Hidden from directory search; only employers you actively apply to can review your profile.\n• This Application Only — Restricted strictly to the single employer you applied to.',
        screenshot: {
          src: '/media/kb/profile-directory-visibility.png',
          alt: 'Employer Directory Visibility 3-way selector on My Profile',
        },
      },
    ],
  },
  {
    id: 'c8',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verification & Privacy',
    question:
      'How do I know employers on Special Sauce are real companies?',
    answer:
      'Every Employer must pass our mandatory 3-Layer Employer Verification before publishing a single live role or contacting Professionals:\n\n1. Corporate Work-Domain & DNS Check: Free consumer webmail (Gmail, Yahoo, Outlook) and newly registered burner domains are automatically blocked.\n2. U.S. Business Tax Entity Check: Confirmation of the company’s 9-digit Federal Tax ID (EIN) and state of registration.\n3. Employer Admin Stripe ID Check: A 60-second Stripe government photo ID and live selfie check confirming a real hiring leader runs the account.',
  },
  {
    id: 'c3',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Verification & Privacy',
    question:
      'How am I notified when an employer invites, messages, or schedules an interview with me?',
    answer:
      'Special Sauce keeps you updated without spamming your inbox:\n\n• Instant Email Alerts: Sent when an employer sends a direct invitation, proposes interview slots, sends an e-sign offer, or messages you (configurable in Chat Email Preferences).\n• Dashboard Action Cards & Badges: Pending interview slot proposals and e-sign offers appear at the top of /dashboard and /dashboard/applications with clear "Action Needed" banners.\n• Subtle Chime: If your dashboard tab is open, a soft notification chime plays when a new message arrives.',
  },
  {
    id: 'c4',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Applications & Roles',
    question:
      'How does Special Sauce prevent ghost jobs?',
    answer:
      'Every Active Open Role on Special Sauce must display upfront pay and runs on an active 30-day hiring cycle (+$149/cycle for the employer) with a live countdown timer. Because employers actively fund and manage each 30-day role—and stop renewing the day they close or fill it—stale ghost listings do not linger on the platform.',
  },
  {
    id: 'c5',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Applications & Roles',
    question:
      'Can I save roles to review later?',
    answer:
      'Yes. Click the bookmark icon on any role card in Browse Roles or Recommended Roles to add it to your "Saved Roles" list on your Dashboard. You can apply anytime while the role’s 30-day cycle remains active.',
  },
  {
    id: 'c6',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Preferences & Pay',
    question:
      'How do I set my minimum salary, employment types, and work model dealbreakers?',
    answer:
      'Open My Profile → Match Preferences & Dealbreakers to set your Minimum Salary Expectation (Annual USD), Accepted Employment Types (W-2, 1099/C2C, Contract-to-Hire, Part-Time, Seasonal), Preferred Work Model (Remote, Hybrid, On-site), U.S. Work Authorization, and Target Work Location, then click Save Profile & Preferences. Employers offering below your floor or outside your dealbreakers are automatically blocked from sending you invitations.',
    sections: [
      {
        heading: 'Configure Your Non-Negotiable Dealbreakers',
        body: 'Open My Profile → Match Preferences & Dealbreakers:\n\n1. Enter your Minimum Salary Expectation (Annual USD).\n2. Check the Accepted Employment Types and select your Preferred Work Model, Work Authorization, and Target Location below.\n3. Click Save Profile & Preferences at the bottom—mismatched roles are automatically blocked from inviting you.',
        screenshot: {
          src: '/media/kb/profile-dealbreakers.png',
          alt: 'Match Preferences and Dealbreakers tab on My Profile',
        },
      },
    ],
  },
  {
    id: 'c7',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verified Professional Access ($5 Once · Free for Life)',
    question:
      'What does the $5 one-time Professional verification include, and are there any monthly fees?',
    answer:
      'There are ZERO monthly fees for Professionals—ever.\n\n• Three Ways to Verify: (1) Pay $5 once for your Stripe photo ID & live selfie check, (2) verify at $0 when applying through an Employer’s /careers/[slug] or /apply/[token] link (employer-sponsored), or (3) redeem a $5 Career Gift Voucher (SS-GIFT-XXXX-XXXX) to waive the fee.\n• Included Free for Life ($0/mo): Uncapped applications on any role where you score 40%+ TrueFit™, equal merit-based visibility in Employer search (zero paid boosting), unlimited inbound invitations, Secure Chat, 1-click interview booking, and digital e-sign offers.\n• Legal-Name Updates: If your legal name changes later (e.g., marriage or court order), run a self-service $5 government ID recheck anytime from My Profile or Membership & Plan Settings.',
  },
  {
    id: 'c9',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Verification & Privacy',
    question:
      'My Stripe photo ID check says processing—how long does it take to update?',
    answer:
      'Stripe Identity checks normally complete within 15 to 60 seconds.\n\n1. If your Dashboard still shows "ID Check Pending," click the "Refresh Status" button on the verification banner or reload the page.\n2. If it remains pending after 3 minutes, check your email for any Stripe prompt asking for a clearer photo (glare-free lighting on a physical ID in a standard non-incognito browser tab).\n3. Still stuck? Open Support → Report a Verification Blocker so our team can inspect the Stripe session status.',
  },
  {
    id: 'c10',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Applications & Roles',
    question:
      'How is my TrueFit Score™ calculated, and why do applications require 40%+?',
    answer:
      'TrueFit™ calculates an objective 0–99% alignment score across five weighted pillars:\n\n1. Core Competencies (50%) — Match between your verified skills and the role’s required skills.\n2. Skill Tenure (25%) — Years of hands-on experience in those core skills.\n3. Industry & Credentials (15%) — Relevant certifications, licenses, and domain background.\n4. Logistics & Pay (5%) — Alignment on work model (Remote/Hybrid/On-site), location, and pay band.\n5. Execution & Communication (5%) — Profile completeness and structured career context.\n\nWhy 40%+? Requiring a 40%+ match stops mass-apply spam bots so hiring teams actually read every application they receive—and ID-verified Professionals can run unlimited TrueFit™ checks and apply to unlimited 40%+ roles at $0/mo.',
  },
  {
    id: 'c12',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Applications & Roles',
    question:
      'Does Special Sauce act as a staffing agency or payroll middleman for Professionals?',
    answer:
      'No. SpecialSauce.io is The World’s First Secured Workforce Ecosystem™—a direct-hire ATS and verification platform, not a staffing agency or payroll middleman. You interview, negotiate, and accept Direct W-2, Contract-to-Hire ($0 conversion), or 1099 / C2C offers directly with the hiring company through their own HR and payroll workflow with zero agency markups or lock-ins.',
  },
  {
    id: 'c16',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Verification & Privacy',
    question:
      'How do I replace my PDF resume or pause outreach without deleting my account?',
    answer:
      '• Replace PDF Resume: Open My Profile → Resume & Auto-Fill and upload a standard, unlocked text-based .pdf (under 10 MB). You can choose to auto-fill updated skills or keep your manually edited profile summary intact.\n• Pause Outreach (Keep Verified Shield): Never delete your account just to take a break—Verified Professional access is $0/mo forever. Simply open Match Preferences, switch your 3-way visibility to Private Account (or set availability to Paused), and click Save.',
  },
  {
    id: 'c17',
    target: 'all',
    audience_gate: 'public',
    category: 'Verified Professional Access ($5 Once · Free for Life)',
    question:
      'How do $5 Career Gift Vouchers (SS-GIFT-XXXX-XXXX) work for buying, gifting, and redeeming?',
    answer:
      'Career Gift Vouchers let anyone—career coaches, universities, nonprofits, mentors, friends, or family—cover a Professional’s one-time $5 Stripe photo ID verification fee.\n\n• Buying Packs (/gift): No account required. Purchase single vouchers (1 for $5) or multi-packs (5 for $25, 10 for $50, or 25 for $125) via Guest Stripe Checkout. Each code follows the format SS-GIFT-XXXX-XXXX.\n• Never Expire: Unused voucher codes never expire and can be shared via email, text, or printed handout.\n• Redeeming a Code: During Professional onboarding (or on Membership & Plan Settings), enter the SS-GIFT-XXXX-XXXX code in the "Redeem Career Gift Voucher" card and click Apply. Your $5 verification fee drops to $0 immediately, and each code is single-use.',
  },
  {
    id: 'c18',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Applications & Roles',
    question:
      'How do I upload or replace my PDF resume and use AI Resume Auto-Fill?',
    answer:
      'Open My Profile → Update via Resume (Auto-Populate), drop an unlocked text-based PDF resume (max 10 MB) into the upload area, and click Build & Populate Profile. Review your structured skills, years of tenure, and certifications in the adjacent tabs and click Save Profile & Preferences to keep your TrueFit™ match scores accurate.',
    sections: [
      {
        heading: 'Upload Your PDF & Populate Your Profile',
        body: 'Open My Profile and select the Update via Resume (Auto-Populate) tab:\n\n1. Click or drag an unlocked, text-based .pdf resume (under 10 MB) into the upload box.\n2. Click Build & Populate Profile to extract your skills, years of experience, and work summary automatically.\n3. Fine-tune your years per skill or certifications in the other tabs if needed, then click Save Profile & Preferences.',
        screenshot: {
          src: '/media/kb/profile-resume-autofill.png',
          alt: 'Update via Resume Auto-Populate tab on My Profile',
        },
      },
    ],
  },
  {
    id: 'c19',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Applications & Roles',
    question:
      'How do I confirm an interview time slot and e-sign an offer letter as a Professional?',
    answer:
      'Both interview scheduling and formal offers happen right inside your Dashboard:\n\n• 1-Click Interview Slot Confirmation: When an employer proposes 1–3 interview times, an "Action Needed · Pick Interview Time" card appears on /dashboard and /dashboard/applications. Click "Confirm Time Slot" on your preferred time—both sides immediately receive an RFC 5545 .ics calendar invite via email with the video link, phone number, or on-site address.\n• Reviewing & E-Signing Offers: When an employer sends a Direct W-2 Offer Letter, Contract-to-Hire Offer Summary, or 1099 / C2C Engagement Summary, open the Offer card on /dashboard or /dashboard/applications. Review the compensation, start date, terms, and expiration deadline (enforced through 11:59:59 PM Central Time / America/Chicago).\n• Locked Signed PDF: Type your Verified Legal Name and click "Sign & Accept Offer." Both you and the employer immediately receive a tamper-evident Locked Signed Offer PDF with a SHA-256 verification certificate.',
  },
  {
    id: 'c20',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question:
      'How do I switch between Dark Slate and Light Slate Mode?',
    answer:
      'Click your account email in the top-right corner of the dashboard and toggle Light Slate Mode under Accessibility to switch cleanly between Dark Slate and high-contrast Light Slate Mode anytime.',
    sections: [
      {
        heading: 'Toggle Light Slate Mode in the Account Menu',
        body: 'Click your account email in the top-right corner of any dashboard page, then flip the Light Slate Mode switch under Accessibility.',
        screenshot: {
          src: '/media/kb/theme-light-dark-toggle.png',
          alt: 'Light Slate Mode toggle inside the top-right account menu',
        },
      },
    ],
  },

  // ------------------------------------------------------------------
  // PUBLIC GENERAL FAQS — EMPLOYERS (audience_gate: 'public')
  // ------------------------------------------------------------------
  {
    id: 'e1',
    target: 'employer',
    audience_gate: 'public',
    category: 'Organization Verification',
    question:
      'How does 3-Layer Employer Verification work?',
    answer:
      'On Company & Portal → Verification, complete three quick steps before publishing live roles:\n\n1. Corporate Work-Domain Email or DNS Record: Confirms you represent a real business domain (free webmail like Gmail/Yahoo/Outlook and burner domains are blocked).\n2. Business Tax Entity (EIN): Enter your 9-digit Federal Tax ID (EIN) and state of registration (hashed and stored securely).\n3. Employer Admin Stripe ID Check: A 60-second Stripe photo ID and live selfie check for the account admin.\n\nOnce all three checks pass, your company badge turns green and you can activate your Employer Workspace and publish live roles immediately.',
  },
  {
    id: 'e1b',
    target: 'employer',
    audience_gate: 'public',
    category: 'Organization Verification',
    question:
      'Why do Employer Admins complete a Stripe ID check?',
    answer:
      'Verified Professionals share their resumes and respond to invitations at a significantly higher rate when they know a real, identity-verified hiring leader—not an anonymous recruiter or scam account—stands behind every open role. Special Sauce never stores the Admin’s raw ID photo; Stripe Identity handles the entire biometric check.',
  },
  {
    id: 'e2',
    target: 'employer',
    audience_gate: 'member',
    category: 'Connecting with Professionals',
    question:
      'How do Secure Chat, direct applications, and Preferred vs. Verified Legal Names work?',
    answer:
      'When an ID-verified Professional applies to your active role or accepts a direct Talent Directory invitation, their verified profile opens inside your ATS Pipeline Dossier alongside the encrypted Secure Chat Dock.\n\n• Preferred Name: Displayed in Talent Directory cards and Secure Chat threads for comfortable day-to-day conversation.\n• Verified Legal Name: Displayed on official Pipeline ATS records, e-sign offer letters, and Ready-for-Payroll ZIP/CSV packets so HR and payroll records always match government ID.',
  },
  {
    id: 'e3',
    target: 'employer',
    audience_gate: 'public',
    category: 'Job Listings',
    question:
      'How do 30-day Active Open Role cycles and renewals work?',
    answer:
      'Each Active Open Role costs +$149 per 30-day cycle and includes 25 Sponsored Stripe ID Checks (displayed clearly 25 down to 0) plus $0 direct Talent Directory invitations.\n\n• Zero Surprise Renewals: Closing or filling a role stops its 30-day auto-renewal immediately—without canceling your $99/mo Employer Workspace.\n• Automatic Reserve Rollback: Any unused paid Reserve Top-Up Pack checks (+25/$50, +50/$95, +150/$270) assigned to that role return automatically to your Unallocated Reserve Bucket the moment the role closes.',
  },
  {
    id: 'e4',
    target: 'employer',
    audience_gate: 'public',
    category: 'Plans, Role Slots & ID Checks',
    question:
      'How does the flat-access $0/mo Free Workspace Test-Drive → $99/mo Employer Workspace + $149/Active Role model work?',
    answer:
      'Special Sauce uses transparent, flat-rate software pricing—zero per-seat fees and zero placement commissions:\n\n1. Free Workspace Test-Drive ($0/mo): Sign up with your work email (no card, no sales call) to explore pre-filled sample roles, Pipeline Dossiers, scorecards, and Reporting Studio while saving up to 5 real role drafts.\n2. Employer Workspace ($99/mo): Unlocks live hiring, 3-layer company & admin verification, Unlimited Team Seats ($0/user), 4-Role RBAC + Custom Roles, branded /careers/[slug] Portal, 24/7 Reporting & Advanced BI Studio, On-File Talent Archive, encrypted Secure Chat, and Direct W-2 / Contract-to-Hire / 1099 e-sign offers.\n3. Active Open Role (+$149 / 30 days): Adds a live hiring cycle with 25 included Sponsored Stripe ID Checks and $0 direct 40%+ TrueFit™ Talent Directory outreach. Stops billing the day you close the role.\n4. Optional Reserve Top-Up Packs (Never Expire): +25 checks ($50 / $2.00 ea), +50 checks ($95 / $1.90 ea), or +150 checks ($270 / $1.80 ea).',
  },
  {
    id: 'e5',
    target: 'employer',
    audience_gate: 'public',
    category: 'Plans, Role Slots & ID Checks',
    question:
      'Do inbound applicants or direct Talent Directory invitations cost extra per-message credits?',
    answer:
      'No. Reviewing and messaging inbound applicants is 100% free, and while you have an Active Open Role (+$149 / 30 days), sending direct single-profile invitations to 40%+ TrueFit™ Professionals in the Talent Directory is included at $0—there are no per-invitation or per-message credit fees.',
  },
  {
    id: 'e6',
    target: 'employer',
    audience_gate: 'public',
    category: 'Team Seats & Payroll Handoff',
    question:
      'How do Unlimited Team Seats (4-Role RBAC) and Ready-for-Payroll Packets work?',
    answer:
      'Every $99/mo Employer Workspace includes Unlimited Team Seats ($0/user) across 4 built-in roles—Admin, Recruiter / HR, Hiring Manager, and Interviewer—plus Named Custom Roles, per-seat permission overrides, and Conflict-of-Interest Recusals. Interviewers automatically have salary bands, formal offers, and billing masked.\n\nOnce a Professional e-signs your W-2, Contract-to-Hire, or 1099 / C2C offer, click "Export Ready-for-Payroll Packet" for a 1-click ZIP & CSV bundle formatted for Gusto, QuickBooks, ADP, or Paychex. Special Sauce stops cleanly before W-4/W-9, Form I-9, SSNs, bank routing, or FCRA background checks.',
  },
  {
    id: 'e7',
    target: 'employer',
    audience_gate: 'member',
    category: 'Team Seats & Payroll Handoff',
    question:
      'How are we notified when a Professional applies, confirms an interview, or replies?',
    answer:
      'Your assigned hiring team receives instant email alerts for new verified applications, interview slot confirmations, e-signed offers, and Secure Chat replies (customizable per user inside the Secure Chat Dock), plus an unread badge and subtle chime when the Employer Dashboard is open.',
  },
  {
    id: 'e8',
    target: 'employer',
    audience_gate: 'member',
    category: 'Organization Verification',
    question:
      'Our corporate domain or DNS TXT record is not verifying yet—what should we check?',
    answer:
      'If verifying via DNS TXT record (Cloudflare, GoDaddy, AWS Route 53, Namecheap, etc.):\n\n1. Place the TXT record on your root domain (`@`), not a subdomain.\n2. Paste the exact verification token without extra quotation marks or trailing spaces.\n3. Wait 1 to 5 minutes for DNS propagation, then click "Verify Domain" again.\n4. If your domain is less than 30 days old or uses a privacy-shielded registrar, reach out via Support → Verification Blocker so our team can manually review.',
  },
  {
    id: 'e9',
    target: 'employer',
    audience_gate: 'public',
    category: 'Connecting with Professionals',
    question:
      'How do /careers/[slug] portals and shareable /apply/[token] role links work for external sourcing?',
    answer:
      'Share your branded /careers/[slug] Company Careers Portal link or any active role’s direct /apply/[token] link (and printable QR code) on LinkedIn, Indeed, your company website, or social posts.\n\n• Two-Step Applicant Filter: External applicants clear Pre-ID logistics guardrails and the 40%+ TrueFit™ gate at $0 BEFORE using one of your 25 included Sponsored ID Checks.\n• $0 Fast Pass for Verified Members: Professionals who already hold a Verified Shield on Special Sauce always apply in 1 click at $0 checks used.',
  },
  {
    id: 'e10',
    target: 'employer',
    audience_gate: 'public',
    category: 'Job Listings',
    question:
      'Does Special Sauce act as a staffing agency or handle payroll for Employers?',
    answer:
      'No. SpecialSauce.io is The World’s First Secured Workforce Ecosystem™—a flat-rate Direct-Hire ATS, never a staffing agency or payroll middleman. You hire directly through your own HR and payroll workflow, issue Direct W-2, Contract-to-Hire ($0 conversion), or 1099 / C2C e-sign offers inside your workspace, and export Ready-for-Payroll packets with zero placement commissions.',
  },
  {
    id: 'e15',
    target: 'employer',
    audience_gate: 'public',
    category: 'Connecting with Professionals',
    question:
      'Do shareable /apply/[token] links cost anything upfront, and what happens if someone scores below 40% TrueFit™?',
    answer:
      'Zero upfront cost beyond your Active Open Role. External applicants must pass your Pre-ID logistics guardrails (pay, work model, location, work authorization) AND score 40%+ on TrueFit™ before any Sponsored ID Check is triggered. Below-40% applicants are stopped politely at the front gate with 0 ID checks consumed, and already-verified Professionals always apply at 0 checks used.',
  },
  {
    id: 'e16',
    target: 'employer',
    audience_gate: 'member',
    category: 'Job Listings',
    question:
      'When can we permanently delete a role listing, and why are some roles locked from deletion?',
    answer:
      'From Roles Workspace, you can permanently delete draft or closed listings via the checkbox-gated "Delete Role" modal, which automatically retires any /apply/[token] links tied to that role.\n\nWhy a role may be locked: To preserve audit compliance and protect active Professionals, permanent deletion is blocked whenever a role has active applicants awaiting a response or signed/pending offer records—close the role instead so history stays preserved in your On-File Archive and Reporting Studio.',
  },
  {
    id: 'e17',
    target: 'employer',
    audience_gate: 'public',
    category: 'Plans, Role Slots & ID Checks',
    question:
      'How does the $0/mo Free Workspace Test-Drive and 8-stop guided tour work for Employers?',
    answer:
      'Sign up with your corporate work-domain email (no credit card and no sales call required) to launch your $0/mo Free Workspace Test-Drive.\n\n• 8-Stop Interactive Guide: Walk through Dashboard Overview, Roles & Draft Builder, Hiring Pipeline, Talent Directory & Archive, Company & Careers Portal, Reporting Studio, Knowledge Base & Support, and Activation.\n• Pre-Filled Sample Data + Real Drafts: Test-drive realistic sample applicants, Triple-Pane Dossiers, scorecards, and BI charts while configuring your real /careers/[slug] portal and saving up to 5 live-ready role drafts.\n• Instant Go-Live: Whenever you’re ready, activate your $99/mo Employer Workspace + $149 per Active Open Role—sample data clears cleanly and your saved drafts are ready to publish.',
  },

  // ------------------------------------------------------------------
  // PUBLIC GENERAL FAQS — ALL MEMBERS (audience_gate: 'public')
  // ------------------------------------------------------------------
  {
    id: 'all1',
    target: 'all',
    audience_gate: 'member',
    category: 'Verified Professional Access ($5 Once · Free for Life)',
    question:
      'How do I set a Preferred Name or update my Verified Legal Name?',
    answer:
      'Open My Profile → Directory Visibility & Verified Identity. Enter your Preferred First Name (free, displays immediately in your Profile and Secure Chat) and click Save Profile & Preferences. If your legal name changed (e.g., marriage or court order), click "Changed your legal name? Run a $5 ID Recheck" right above Preferred First Name to verify your updated government photo ID via Stripe Identity.',
    sections: [
      {
        heading: 'Set Your Preferred First Name (Free, Anytime)',
        body: 'Open My Profile → Directory Visibility & Verified Identity, type your Preferred First Name, and click Save Profile & Preferences at the bottom. It updates your Profile and Secure Chat immediately while keeping your Verified Legal Name locked for official ATS records and offers.',
        screenshot: {
          src: '/media/kb/profile-preferred-name.png',
          alt: 'Preferred First Name field on My Profile',
        },
      },
      {
        heading: 'Update Your Verified Legal Name ($5 Self-Service ID Recheck)',
        body: 'If your legal name changed (such as after marriage or a legal name change), click "Changed your legal name? Run a $5 ID Recheck" right below your Verified Legal Name to verify your updated government ID via Stripe Identity.',
        screenshot: {
          src: '/media/kb/profile-legal-name-recheck.png',
          alt: 'Run a $5 ID Recheck button on My Profile',
        },
      },
    ],
  },
  {
    id: 'all2',
    target: 'all',
    audience_gate: 'public',
    category: 'Account Access & Self-Service',
    question: 'Issues Logging In (Forgot Email, Reset Password & 6-Digit Sign-In Code)',
    answer:
      'Use /login to resolve all common sign-in issues: click "Forgot email?" to look up a masked email hint (e.g., j***@company.com), click "Forgot password?" to email yourself a single-use password reset link (min 6 characters), or troubleshoot a delayed 6-digit OTP code by waiting 60 seconds and checking Spam/Junk/Quarantine. Checking "Keep me signed in" keeps your session active for 30 days; leaving it unchecked applies a 12-hour security timeout.',
    sections: [
      {
        heading: 'Don’t Remember Which Email You Used?',
        body: 'On the Sign In page (/login), click "Forgot email?", choose Professional or Employer, and search by your name or organization to see a privacy-masked hint (for example, j***@company.com).',
        screenshot: {
          src: '/media/kb/login-forgot-email.png',
          alt: 'Forgot email link on the Sign In page',
        },
      },
      {
        heading: 'Forgot or Need to Reset Your Password?',
        body: 'On /login, click "Forgot password?", enter your email address, and open the single-use recovery link sent to your inbox to set a new password (minimum 6 characters). If an email scanner expires the link, simply request a fresh one.',
        screenshot: {
          src: '/media/kb/login-forgot-password.png',
          alt: 'Forgot password link on the Sign In page',
        },
      },
      {
        heading: 'Not Receiving Your 6-Digit Sign-In Code (OTP)?',
        body: 'Every sign-in verifies your email and password first, then emails a one-time 6-digit code:\n\n• Wait 60 seconds and check your Spam, Junk, or Corporate Quarantine folder for Special Sauce emails.\n• Double-check for typos in your email address.\n• Session Length: Leaving "Keep me signed in" unchecked applies a 12-hour security timeout; checking it keeps your trusted browser signed in for 30 days.',
      },
    ],
  },
  {
    id: 'all5',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question:
      'How do I update my payment card, billing address, or download past invoices and receipts?',
    answer:
      '• Employers: Open Billing & Plan Settings (or the top-right account menu → Membership & Plan Settings) and click "Invoices & Payment Portal ↗" to launch the encrypted Stripe Billing Portal—update cards, billing addresses, and download itemized PDF invoices anytime.\n• Professionals & Gift Buyers: Verified Professionals pay $0/mo for life. Stripe automatically emails an itemized receipt for any one-time $5 ID verification or $5 Career Gift Voucher purchase.',
  },
  {
    id: 'all6',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question:
      'How do I update my login email address or pause my account without losing verification?',
    answer:
      'Because your login email is tied to your Verified Professional Shield or verified corporate domain, login email changes are handled through Support → Account Blocker so your verification history stays intact. Professionals stepping back from job searching never need to delete their account—simply set your 3-way visibility to Private Account (or Paused) in Match Preferences at $0/mo.',
  },
  {
    id: 'all7',
    target: 'all',
    audience_gate: 'public',
    category: 'Account Access & Self-Service',
    question:
      'What support is included on $0/mo tiers (Verified Professionals and Employer Free Workspace Test-Drive) vs. active Employer Workspaces?',
    answer:
      '• $0/mo Tiers (Verified Professionals & Employer Free Workspace Test-Drive): 24/7 access to the searchable Knowledge Base & Glossary, structured Verification & Billing Blocker escalation, and the 1-way product feedback stream inside Support.\n• Active Employer Workspaces ($99/mo): Unlocks the complete 14-chapter Employer ATS Operations Manual, AI Workspace Concierge diagnostics, and 2-way 1-on-1 U.S. human support tickets—automatically inherited by every active seated teammate across all roles.',
  },

  // ------------------------------------------------------------------
  // PAID EMPLOYER ATS OPERATIONS MANUAL (audience_gate: 'paid_employer_ats')
  // 14 Single-Topic Chapters — Server-enforced paygate for active Employers
  // ------------------------------------------------------------------
  {
    id: 'ats1',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 1: Workspace Setup, 4-Role Team Seats Matrix, Personal Referral Codes & Inherited Support',
    answer:
      'Your $99/mo Employer Workspace includes Unlimited Team Seats ($0/user) under Company & Portal → Team Seats across 4 built-in ATS roles:\n\n• Admin: Full control over billing, Careers Portal, Team Seats, Custom Roles, Recusals, all roles, Talent Directory, pipeline, interviews, offers, and BI Studio.\n• Recruiter / HR: Create/edit all roles, assign hiring teams, search the Talent Directory, manage pipelines and interviews, draft/send offers, and view billing usage.\n• Hiring Manager: Manage assigned roles, review and advance applicants in assigned pipelines, schedule interviews, submit scorecards, and view/approve offers on assigned roles.\n• Interviewer: View assigned interviews, resumes, and Interview Briefs, and submit/edit structured scorecards. Billing controls, stage moves, and all compensation/offer figures remain strictly masked.\n\nPer-Seat Referral Codes & Inherited Support: Every seat row displays a non-PII referral badge (Ref: r_...) with a 1-click "Copy Referral Link" button (?src=referral&ref=r_...). Admins can also edit teammate display names directly in Team Seats (no LDAP/SCIM required), and every active seat automatically inherits 2-Way U.S. Human Support and AI Workspace Concierge access.',
  },
  {
    id: 'ats2',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 2: Named Custom Roles, Per-Seat Permission Overrides & Conflict-of-Interest Recusals',
    answer:
      'Under Company & Portal → Team Seats, use the three dedicated sub-tabs—Team Seats, Custom Roles, and Recusals—for fine-grained governance:\n\n1. Named Custom Roles (Custom Roles tab): Build reusable company-specific roles (e.g., "Technical Panel Lead" or "Executive Observer") by toggling exact permissions across Roles, Pipeline, Scorecards, Offers, Pay Visibility, and Reporting.\n2. Per-Seat Overrides (Team Seats tab): Grant or restrict a single permission on an individual teammate without changing their base role—changes take effect immediately.\n3. Conflict-of-Interest Recusals (Recusals tab): If a teammate knows an applicant personally (relative, former colleague, close friend), add a Recusal pairing that seat with the specific applicant. The recused teammate is automatically locked out of that applicant’s Dossier, PDF resume, scorecards, and Hiring Team chat room.',
  },
  {
    id: 'ats3',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 3: Building Roles — 4-Tab Role Builder, AI Job Auto-Fill, Confidential Listings & Pre-ID Guardrails',
    answer:
      'Open Roles → New Role to complete all four horizontal folder tabs cleanly:\n\n1. Tab 1 — Import or Role Basics: Paste an existing job description or upload a doc for AI Job Auto-Fill, or enter title, compensation band, work model, and at least 3 required skills with minimum years of experience (each role receives an automatic REQ-ID).\n2. Tab 2 — Brand Visibility: Choose Public Branded (appears on /careers/[slug] under your company name with Google for Jobs SEO) or Confidential Role (Private Listing)—hidden from your public Careers Portal with a short Anonymous Company Teaser until you choose to share your company name.\n3. Tab 3 — Front-Door Screening & Pre-ID Guardrails: Configure up to 4 zero-cost Pre-ID logistics checks (Pay Band, Work Model, Location, Work Authorization) plus the 40%+ TrueFit™ floor. Applicants who miss these guardrails are filtered before consuming any Sponsored ID Check.\n4. Tab 4 — Optional Advanced Details: Add screening questions, shift/schedule notes, benefits, and assign Hiring Managers and Interviewers. Save up to 5 drafts free, or publish live (+$149 / 30-day cycle).',
  },
  {
    id: 'ats4',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 4: /careers/[slug] Portals, /apply/[token] Share & QR Kit, JobPosting SEO & Team Referral Links',
    answer:
      'From Company & Portal → Careers Portal, publish your branded /careers/[slug] page with your logo, company overview, and all live Public Branded roles (Confidential roles stay hidden).\n\n• Role Share & QR Kit: Every Active Open Role generates a dedicated /apply/[token] link, channel-tagged URLs (LinkedIn, Indeed, Website, Email), a printable QR code for flyers/career fairs, and a 1-click "Copy My Referral Link" (?src=referral&ref=r_...) that credits your seat automatically.\n• Automatic Google for Jobs SEO: Live, public, non-confidential /apply/[token] pages automatically emit schema.org JobPosting structured data (draft, closed, and confidential roles never emit public JobPosting metadata).\n• Channel Attribution Priority: Special Sauce reads explicit ?src= tags first, falls back automatically to ?utm_source= for paid ad campaigns, and maps ?ref=r_... links to Referral.',
  },
  {
    id: 'ats5',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 5: Searching the Talent Directory, $0 Direct Invitations & Preferred vs. Legal Names',
    answer:
      'Open Talent Directory to proactively source ID-verified Professionals who selected "Open to Employers" visibility.\n\n• Whole-Word + TrueFit™ Search: Filter by required skills, tenure, credentials, location, work model, and pay alignment—every result displays an instant TrueFit™ match score against your selected Active Open Role.\n• $0 Direct Invitations: While you have an Active Open Role, invite any 40%+ TrueFit™ Professional directly at $0 (zero per-message credits). Their Intake Mode is tracked automatically as "Ecosystem Search Invite."\n• Preferred vs. Legal Name: Directory cards and initial Secure Chat show the Professional’s Preferred Name; once they accept or apply into your Pipeline, their Verified Legal Name appears on official ATS records, offers, and payroll exports.',
  },
  {
    id: 'ats6',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 6: Hiring Pipeline & Triple-Pane Evaluation Workspace (6-Tab Dossier & Side-by-Side PDF Resume)',
    answer:
      'Open Pipeline to move verified applicants across structured stages: Verified Shortlist → Interviewing → Offer → Hired / Archived. Referred applicants display a "Referred by [Name]" badge on both Pipeline cards and Dossier headers.\n\n• Resizable Triple-Pane Workspace: Clicking any applicant opens (1) the pinned sticky Dossier Drawer, (2) an adjacent Side-by-Side PDF Resume Slide-Out Drawer (using short-lived signed PDF URLs + New Tab button), and (3) the collapsible Secure Chat Dock. Drag the emerald left-edge pull tabs to resize panes (saved automatically) or double-click to reset.\n• 6 Dossier Folder Tabs: Switch cleanly across Overview (TrueFit™ breakdown & matched/missing skills), Interview Brief (role context & prep notes for panelists), Booking (scheduling), Scorecard (structured ratings), Offer (digital e-sign builder, masked from Interviewers), and Notes (internal hiring-team notes).',
  },
  {
    id: 'ats7',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 7: Calendly-Free Interview Scheduling (.ics Invites, 1-Click Slot Proposals) & Structured Scorecards',
    answer:
      'Open any applicant’s Pipeline Dossier → Booking tab to schedule interviews with zero external scheduling subscriptions:\n\n1. Direct Invite (.ics): Pick a confirmed date, start time, timezone (default America/Chicago), duration (15–90 min), meeting format (Video HTTPS link, Phone Call, or On-Site address), and optional Prep Note. Special Sauce emails valid RFC 5545 .ics calendar invites to both sides with privacy-safe redaction and auto-advances the applicant to Interviewing.\n2. Propose 1–3 Time Slots: Offer up to three windows—the Professional sees an "Action Needed · Pick Interview Time" card on their dashboard and confirms in 1 click, locking the slot and emailing .ics invites to both sides automatically.\n3. External Booking Link: Paste a Calendly, Google, or Microsoft booking URL if preferred.\n\nStructured Scorecards (Scorecard tab): Interviewers and Hiring Managers score applicants on a 1–5 scale using org-shared scorecard templates with Advance / Hold / Pass recommendations—pay bands remain strictly masked from Interviewers.',
  },
  {
    id: 'ats8',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 8: Encrypted Secure Chat Dock (Hiring Team Rooms, DMs, Applicant Threads & Email Preferences)',
    answer:
      'The floating Secure Chat Dock (AES-256-GCM encrypted) keeps every internal and external hiring conversation organized in two clean tabs:\n\n• Hiring Team Tab (Internal Only — Never Visible to Applicants): Includes (1) Workspace General room, (2) per-Applicant private evaluation rooms, and (3) 1-on-1 Teammate DMs. Recused and restricted seats are excluded automatically from restricted applicant rooms.\n• Applicants Tab (Direct Messaging): Filter verified applicant threads by All, Unread, Apps, or Invites. Messages display the Professional’s Preferred Name and sync live with Pipeline Dossiers.\n• Chat Email Preferences: Click the notification selector inside the dock header to set your personal email alert cadence (Instant, Digest, or Muted) without affecting teammates.',
  },
  {
    id: 'ats9',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 9: On-File Talent Archive, Polite Status Updates & $0 On-File Fast-Track Re-Hiring',
    answer:
      'Never lose great past applicants when a role closes or fills:\n\n• Archiving with Disposition Tags: Move an applicant to Archived and tag them as Priority On File, Keep on File, or Not a Fit. For single-applicant archives, you can toggle a polite, duplicate-guarded status email update—it shares only non-sensitive role/company status and never exposes internal notes, scorecards, or disposition reasons.\n• Searching Your On-File Archive: Open Talent Directory → On-File Talent Archive lane to filter past verified applicants by Priority tag, prior role, skills, or TrueFit™ score.\n• $0 On-File Fast-Track: Re-engage any On-File Archive Professional into a newly opened Active Role at $0 ID checks used (tracked as Intake Mode: "On-File Fast-Track" in Reporting & BI Studio to quantify direct sourcing cost avoidance).',
  },
  {
    id: 'ats10',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 10: Employer Overview Funnel, General Reporting Studio & Team Referral CSV Exports',
    answer:
      'Track hiring ROI 24/7 across two complementary views:\n\n• Employer Overview: Displays your 6-stage live funnel (Total Front-Door Traffic → Noise Filtered at Front Gate → Verified Shortlist → Interviewing → Offer Extended → Hired) plus your live activity feed.\n• Reporting Studio — General Reporting & Team & Referrals Tabs: Slice live metrics by Date Range (7d, 30d, 90d, All Time, Custom), Role (REQ-ID), Channel, and Team Member. Inspect Source Traffic & Application Rate (?src=, ?utm_source=, ?ref=), Front-Gate Review Hours Saved, Pipeline Stage Conversion, Time-to-Interview / Time-to-Offer / Time-to-Hire Velocity, and On-File Archive Cost Avoidance.\n• Team Referral Funnel & CSV Exports: Review the Team Referral Funnel Breakdown (grouping unreferred rows cleanly as "Direct / Non-Referral") and click "Export Referrer CSV ↓" or "Export Filtered CSV ↓" anytime.',
  },
  {
    id: 'ats11',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 11: Advanced Studio (BI) — Custom Datasets, Filter Builder, 5 Chart Types & Clickable Drill-Downs',
    answer:
      'Open Reporting Studio → Advanced Studio (BI) tab for self-service business intelligence across your hiring data:\n\n1. Choose a Dataset: Switch between Applications (by stage, channel, intake mode, TrueFit™, interviewer), Role Economics (Base 25 vs. Top-Up checks used, blocked noise, hires per REQ-ID), or Interviews & Scorecards (event types, scorecard ratings, Advance recommendations).\n2. Multi-Rule Filter Builder & Presets: Stack custom filter rules (date window, REQ-ID, active/closed status, TrueFit™ %, intake mode, channel, interviewer, scorecard rating) or launch 1-click presets.\n3. 5 Visualization Modes: Render your query as Horizontal Bar, Vertical Column, Donut Share, Trend Line, or KPI Tiles—and pin custom cards to your workspace.\n4. Clickable Drill-Down Modal: Click any bar, slice, or channel row to open the exact underlying applicant records in a Drill-Down Drawer, then click "Export Slice CSV ↓" to download just that filtered segment.',
  },
  {
    id: 'ats12',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 12: Direct W-2, Contract-to-Hire & 1099 / C2C E-Sign Offers, Central Time Deadlines & Ready-for-Payroll Packets',
    answer:
      'Open an applicant’s Pipeline Dossier → Offer tab (Admins, Recruiters / HR, and approved Hiring Managers only; masked from Interviewers):\n\n• 3 Built-In Agreement Types: Draft a Direct W-2 Offer Letter, Contract-to-Hire Offer Summary (with initial contract duration and $0-conversion Direct W-2 terms), or 1099 / C2C Engagement Summary—automatically pre-filled with the Professional’s Verified Legal Name and editable plain-English letter body.\n• Central Time Deadline Controls: Offer expiration dates enforce server-side through 11:59:59 PM Central Time (America/Chicago). Before signature, click "Extend Deadline" (sends a polite email update) or "Withdraw Unsigned Offer" to void and reissue a revised offer anytime.\n• E-Sign & 1-Click Ready-for-Payroll Packet: Once the Professional e-signs, both sides receive a Locked Signed Offer PDF with a SHA-256 verification certificate. Click "Export Ready-for-Payroll Packet" for a ZIP/CSV bundle formatted for Gusto, QuickBooks, ADP, or Paychex—stopping cleanly before W-4/W-9, Form I-9, SSNs, or bank routing numbers.',
  },
  {
    id: 'ats13',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 13: Billing, Monthly Run-Rate ($99 + $149/Role), 4-Segment Capacity Strip & Reserve Check Accounting',
    answer:
      'Open Billing & Plan Settings and Manage Roles for complete cost transparency:\n\n• Live Monthly Run-Rate: Clearly displays your $99/mo Employer Workspace base + $149 × Active Open Roles. Closing a role reduces your next cycle immediately without touching your Workspace.\n• 4-Segment Role Capacity Strip: Every Active Open Role shows (1) Status & 30-Day Countdown Timer, (2) Checks Used Ledger (25 down to 0 + any assigned Reserve checks), (3) Pipeline & Waiting Applicants count, and (4) Assigned Hiring Team.\n• Reserve Top-Up Packs & Automatic Rollback: Purchase non-expiring packs (+25/$50, +50/$95, +150/$270) into your Unallocated Reserve Bucket and assign them to any role that needs extra volume. When a role closes or fills, every unused paid pack check returns automatically to your Unallocated Reserve Bucket.\n• Stripe Billing Portal: Click "Invoices & Payment Portal ↗" to update cards, billing addresses, or download itemized PDF invoices.',
  },
  {
    id: 'ats14',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 14: Troubleshooting External /apply/[token] Verification, PDF Uploads & Legal-Name Blockers',
    answer:
      'If an external applicant reports an issue on your /apply/[token] link, share these three instant fixes:\n\n1. PDF Upload Rejection: The file must be a standard, unlocked text-based .pdf under 10 MB (scanned image-only PDFs or password-protected files are rejected automatically).\n2. Stripe Identity Camera / Scan Hold: Confirm browser camera permissions are enabled in a standard (non-incognito) tab with bright, glare-free lighting on a physical government photo ID.\n3. Legal Name Mismatch: Applicants must enter the exact legal name printed on their government ID during intake (they can add a Preferred Name afterward on My Profile). Already-verified Professionals who legally changed their name can run a $5 self-service recheck in Membership & Plan Settings.\n\nSelf-Service Escalation: External guests can also click "Having trouble verifying or applying?" directly on /apply/[token] to log a rate-limited technical blocker ticket to Ops without exposing confidential employer details.',
  },
]
