export type KbAudienceGate = 'public' | 'member' | 'paid_employer_ats'

export interface FAQ {
  id: string
  target: 'candidate' | 'employer' | 'all'
  category: string
  question: string
  answer: string
  audience_gate?: KbAudienceGate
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
      'A one-time ID check keeps bots, fake profiles, and scammers off the platform so every connection is human-to-human. Your photo ID and selfie are processed directly by Stripe Identity and are never stored on Special Sauce servers. (For full technical security specifications, open the Security & Privacy Architecture tab and select Technical Specs & Cryptography.)',
  },
  {
    id: 'c2',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verification & Privacy',
    question:
      'How does 3-way directory visibility protect my privacy and contact info?',
    answer:
      'You choose exactly how employers can find you in Match Preferences or when applying through a direct link: (1) Open to Employers makes your verified profile discoverable in the Employer Talent Directory for 40%+ TrueFit™ invitations; (2) Private Account hides you from directory browsing so only employers you actively apply to can review your application; and (3) This Application Only scopes your submission strictly to that single employer. In Profile and Secure Chat, your Preferred Name displays first, while your Verified Legal Name is reserved for official ATS records, offer documents, and Ready-for-Payroll exports.',
  },
  {
    id: 'c8',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verification & Privacy',
    question:
      'How do I know employers on Special Sauce are real companies?',
    answer:
      'Every employer passes our 3-layer verification gate before going live: (1) corporate work-domain email and DNS/age verification (blocking free webmail and burner domains), (2) 9-digit Federal Tax ID (EIN) and state registration confirmation, and (3) a 60-second Stripe Identity check for the Employer Account Admin.',
  },
  {
    id: 'c3',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Verification & Privacy',
    question:
      'How am I notified when an employer invites or messages me?',
    answer:
      'We send an instant email alert to your inbox, display an unread badge on your Dashboard, and play a subtle notification chime if you have the site open.',
  },
  {
    id: 'c4',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Applications & Roles',
    question:
      'How does Special Sauce prevent ghost jobs?',
    answer:
      'Every active role displays upfront pay and runs on an active 30-day hiring cycle that stops renewing the moment the employer closes or fills the position, keeping listings fresh and actively staffed.',
  },
  {
    id: 'c5',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Applications & Roles',
    question:
      'Can I save roles to review later?',
    answer:
      'Yes. Click the bookmark icon on any role card to save it to your "Saved Roles" list on your Dashboard.',
  },
  {
    id: 'c6',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Preferences & Pay',
    question:
      'How do my minimum pay and work model dealbreakers work?',
    answer:
      'On your Match Preferences page, set your minimum pay, preferred work model (Remote, Hybrid, On-site), location, and employment type (W-2, 1099, Part-Time). Employers offering below your minimum pay or outside your preferences are automatically blocked from sending you invitations.',
  },
  {
    id: 'c7',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Verified Professional Access ($5 Once · Free for Life)',
    question:
      'What does the $5 one-time Professional verification include, and are there any monthly fees?',
    answer:
      'There are zero monthly fees for Professionals. Complete a one-time $5 Stripe ID check—or verify at $0 when applying through an Employer /careers/[slug] or /apply/[token] link, or waive the $5 fee with a Career Gift Voucher (SS-GIFT-XXXX-XXXX)—to unlock $0/mo free-for-life access including uncapped 40%+ TrueFit™ Protected Applications, equal merit-based visibility (no paid boosting), and unlimited inbound invitations. Updating your Verified Legal Name later (such as after marriage or a legal name change) requires a self-service $5 government ID recheck with your updated ID.',
  },
  {
    id: 'c9',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Verification & Privacy',
    question:
      'My Stripe photo ID check says processing—how long does it take to update?',
    answer:
      'Stripe Identity checks usually finish within 15 to 60 seconds. If your Dashboard still shows "ID Check Pending," click the "Refresh Status" button on your Dashboard banner or reload the page to sync your Verified Professional Shield.',
  },
  {
    id: 'c10',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Applications & Roles',
    question:
      'How is my TrueFit Score™ calculated, and why do applications require 40%+?',
    answer:
      'Your TrueFit Score™ compares your verified skills, experience, credentials, and preferences against the role requirements. Every ID-verified Professional can run TrueFit Score™ checks and submit uncapped Protected Applications on any role where their TrueFit Score™ is 40% or higher—all at $0/mo free for life, ensuring hiring teams review strong, relevant matches.',
  },
  {
    id: 'c12',
    target: 'candidate',
    audience_gate: 'public',
    category: 'Applications & Roles',
    question:
      'Does Special Sauce act as a staffing agency or payroll middleman for Professionals?',
    answer:
      'No. SpecialSauce.io is The World’s First Secured Workforce Ecosystem™—a direct-hire ATS and verification platform, not a staffing agency or payroll middleman. You interview, negotiate, and accept Direct W-2, Contract-to-Hire, or 1099 / C2C offers directly with the hiring company through their own HR workflow with zero agency lock-ins.',
  },
  {
    id: 'c16',
    target: 'candidate',
    audience_gate: 'member',
    category: 'Verification & Privacy',
    question:
      'How do I update my PDF resume or change my directory visibility?',
    answer:
      'To replace your resume, open "My Profile" and upload your latest unlocked PDF—you can auto-fill updated skills or keep your edited profile summary intact. To pause inbound outreach without losing your Verified Shield, switch your 3-way visibility to Private Account (or set availability to Paused) in Match Preferences and save.',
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
      'How does Organization Verification work?',
    answer:
      'On your Company Settings page, complete three quick steps: (1) Confirm your corporate work-domain email or DNS record (free consumer webmail is blocked), (2) Enter your 9-digit Federal EIN and state of registration, and (3) Complete a 60-second Stripe ID check for your account admin.',
  },
  {
    id: 'e1b',
    target: 'employer',
    audience_gate: 'public',
    category: 'Organization Verification',
    question:
      'Why do Employer Admins complete a Stripe ID check?',
    answer:
      'Professionals share their skills and respond to invitations at a much higher rate when they know a real, verified hiring leader is behind every role.',
  },
  {
    id: 'e2',
    target: 'employer',
    audience_gate: 'member',
    category: 'Connecting with Professionals',
    question:
      'How do Secure Chat, direct applications, and Preferred vs. Legal Names work?',
    answer:
      'When an ID-verified Professional applies to your active role or accepts a direct role invitation from the Talent Directory, their application opens directly inside your ATS Pipeline Dossier alongside Secure Chat. Their Preferred Name displays in Profile and Secure Chat, while their Verified Legal Name is shown on official ATS records, offer letters, and Ready-for-Payroll packets.',
  },
  {
    id: 'e3',
    target: 'employer',
    audience_gate: 'public',
    category: 'Job Listings',
    question:
      'How do 30-day Active Open Role cycles and renewals work?',
    answer:
      'Each Active Open Role runs on a transparent 30-day cycle (+$149 / 30 days) with 25 included Sponsored Stripe ID Checks so Professionals know you are actively hiring. Closing or filling a role halts auto-renewal immediately and returns any unused paid Reserve Top-Up Pack checks back to your Unallocated Reserve Bucket.',
  },
  {
    id: 'e4',
    target: 'employer',
    audience_gate: 'public',
    category: 'Plans, Role Slots & ID Checks',
    question:
      'How does the flat-access $0/mo free workspace test-drive → $99/mo Employer Workspace + $149/Active Role model work?',
    answer:
      'Start free with a $0/mo free workspace test-drive using your corporate work-domain email (no card, no sales call). Go live with the $99/mo Employer Workspace—flat-rate direct-hire workspace pricing including company & admin verification, Unlimited Team Seats ($0/user), live /careers/[slug] Company Careers Portal, 24/7 Reporting Studio, On-File Archive, and Direct W-2, Contract-to-Hire, and 1099 / C2C e-sign offers included. Add +$149 per 30-day Active Open Role (25 Sponsored ID Checks displayed 25 down to 0 + $0 direct 40%+ TrueFit™ outreach). Optional non-expiring Reserve Top-Up Packs (+25/$50, +50/$95, +150/$270) can be assigned per role, and unused paid pack checks return to reserve when a role closes.',
  },
  {
    id: 'e5',
    target: 'employer',
    audience_gate: 'public',
    category: 'Plans, Role Slots & ID Checks',
    question:
      'Do inbound applicants or direct Talent Directory invitations cost extra per-message credits?',
    answer:
      'No. Reviewing and messaging inbound applicants is 100% free, and while you have an Active Open Role (+$149 / 30 days), sending direct single-profile invitations to 40%+ TrueFit™ Professionals in the Talent Directory is included at $0—there are no legacy per-invitation credit charges.',
  },
  {
    id: 'e6',
    target: 'employer',
    audience_gate: 'public',
    category: 'Team Seats & Payroll Handoff',
    question:
      'How do Unlimited Team Seats (4-Role RBAC) and Ready-for-Payroll Packets work?',
    answer:
      'Every $99/mo Employer Workspace includes Unlimited Team Seats ($0/user) across 4 distinct roles: Admin, Recruiter / HR, Hiring Manager, and Interviewer (with automatic compensation and offer masking for Interviewers). After a Professional e-signs your W-2 Offer Letter or 1099 / C2C Engagement Summary, export a 1-Click Ready-for-Payroll ZIP/CSV packet (for Gusto, QuickBooks, ADP, or Paychex). We stop cleanly before W-4/W-9, Form I-9, SSNs, bank routing, or FCRA checks.',
  },
  {
    id: 'e7',
    target: 'employer',
    audience_gate: 'member',
    category: 'Team Seats & Payroll Handoff',
    question:
      'How are we notified when a professional applies or replies?',
    answer:
      'Your assigned hiring team receives an instant email alert, an unread badge on the Employer Dashboard, and a subtle audio chime if the dashboard tab is open.',
  },
  {
    id: 'e8',
    target: 'employer',
    audience_gate: 'member',
    category: 'Organization Verification',
    question:
      'Our corporate domain or DNS TXT record is not verifying yet—what should we check?',
    answer:
      'If you are verifying via DNS TXT record (e.g., on Cloudflare, GoDaddy, AWS Route 53, or Namecheap), ensure the record is placed on your root domain (@) without extra quotes and allow 1 to 5 minutes for DNS propagation before clicking Verify Domain again.',
  },
  {
    id: 'e9',
    target: 'employer',
    audience_gate: 'public',
    category: 'Connecting with Professionals',
    question:
      'How do /careers/[slug] portals and shareable /apply/[token] role links work for external sourcing?',
    answer:
      'Share an active role’s direct /apply/[token] link or your branded /careers/[slug] Company Careers Portal link on LinkedIn, Indeed, your company website, or direct messages. External applicants clear Pre-ID logistics and the 40%+ TrueFit™ gate before using one of your 25 included Sponsored ID Checks (displayed 25 down to 0, expandable via $50/$95/$270 Reserve Top-Up Packs), while already-verified Ecosystem Professionals always apply at $0.',
  },
  {
    id: 'e10',
    target: 'employer',
    audience_gate: 'public',
    category: 'Job Listings',
    question:
      'Does Special Sauce act as a staffing agency or handle payroll for Employers?',
    answer:
      'No. SpecialSauce.io is The World’s First Secured Workforce Ecosystem™—a flat-rate direct-hire ATS, not a staffing agency or payroll middleman. You interview, issue Direct W-2, Contract-to-Hire, or 1099 / C2C e-sign offers included in your Employer Workspace, and export Ready-for-Payroll packets directly into your own payroll system.',
  },
  {
    id: 'e15',
    target: 'employer',
    audience_gate: 'public',
    category: 'Connecting with Professionals',
    question:
      'Do shareable /apply/[token] links cost anything upfront, and what happens if someone scores below 40% TrueFit™?',
    answer:
      'Zero upfront cost beyond your active role. External applicants clear Pre-ID logistics and the 40%+ TrueFit™ gate before using any of your 25 included Sponsored ID Checks (or $50/$95/$270 Reserve Top-Up Pack checks). Below-40% applicants are stopped at 0 checks used, and already-verified Ecosystem Professionals always apply at $0.',
  },
  {
    id: 'e16',
    target: 'employer',
    audience_gate: 'member',
    category: 'Job Listings',
    question:
      'When can we permanently delete a role listing, and why are some roles locked from deletion?',
    answer:
      'From "Manage Roles," you can permanently delete draft or closed listings via the checkbox-gated "Delete Role" modal, which automatically retires any open /apply/[token] links tied to that role. To protect compliance and active Professionals, deletion is locked whenever a role has active applicants awaiting a response or pending signed offer records.',
  },
  {
    id: 'e17',
    target: 'employer',
    audience_gate: 'public',
    category: 'Plans, Role Slots & ID Checks',
    question:
      'How does the $0/mo free workspace test-drive work for Employers?',
    answer:
      'Start a $0/mo free workspace test-drive with your corporate work-domain email (3-layer domain check, no credit card, no sales call). Explore pre-filled sample roles, Pipeline Dossiers, scorecards, and Reporting Studio while saving your Company Careers Portal and up to 5 role drafts—then activate your $99/mo Employer Workspace + $149 per Active Open Role anytime.',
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
      'How do I update my legal name after a name change or set a Preferred Name?',
    answer:
      'Verified Professionals enjoy $0/mo free-for-life access under their Verified Legal Name with no monthly subscription to manage. You can set an optional Preferred Name for your Profile and Secure Chat anytime on My Profile while keeping your Verified Legal Name locked for official ATS records, offers, and payroll packets. If your legal name changes later (such as after marriage or a legal name change), you can run a self-service $5 government ID recheck anytime from My Profile or Membership & Plan Settings.',
  },
  {
    id: 'all2',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question: 'How do I change or reset my password?',
    answer:
      'Visit the Sign In page (/login), click "Forgot password?" above the password field, and enter your account email address. We will send a single-use password recovery link straight to your inbox. Click that link to open the "New password" screen (minimum 6 characters). If your recovery link expires or was already opened, simply request a fresh link on /login.',
  },
  {
    id: 'all3',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question:
      'What should I do if I cannot log in or did not receive my 6-digit sign-in code?',
    answer:
      'Every sign-in uses "Sign In Securely (2-Step OTP) →"—first verifying your email and password, then sending a one-time 6-digit verification code to your email. If the code has not arrived after 60 seconds, check your Spam, Junk, or Quarantine folder for Special Sauce emails and verify there are no typos in your email address. Note that unchecking "Keep me signed in" applies a 12-hour security timeout, whereas checking "Keep me signed in" keeps your browser session active for 30 days.',
  },
  {
    id: 'all4',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question: 'What if I forgot which email address I used for my account?',
    answer:
      'On the Sign In page (/login), use the "Forgot which email you used? →" lookup option. Select Professional or Employer and search by your name or organization to view a masked Account Hint (for example, j***@company.com) without exposing full email addresses publicly, then click "Sign In with This →" to return to the login form.',
  },
  {
    id: 'all5',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question:
      'How do I update my payment card, billing address, or download past invoices and receipts?',
    answer:
      'Employers on an active Employer Workspace can open the top-right account menu, select "Membership & Plan Settings," and click "Invoices & Payment Portal ↗" to launch the encrypted Stripe Billing Portal—where you can update payment cards, billing addresses, and download itemized PDF invoices anytime. Verified Professionals pay $0/mo for life, and Stripe emails an itemized receipt automatically for any one-time $5 ID verification or $5 Career Gift Voucher purchase.',
  },
  {
    id: 'all6',
    target: 'all',
    audience_gate: 'member',
    category: 'Account Access & Self-Service',
    question:
      'How do I update my login email address or pause my account without losing verification?',
    answer:
      'Because your login email is tied to your Verified Professional Shield or verified corporate domain, email changes are handled carefully so your verification history stays intact. Professionals who want to step back from outreach never need to delete their account—your Verified Professional access is $0/mo forever, so simply switch your 3-way visibility to Private Account (or Paused) in Match Preferences anytime.',
  },
  {
    id: 'all7',
    target: 'all',
    audience_gate: 'public',
    category: 'Account Access & Self-Service',
    question:
      'What support is included on $0/mo tiers (Verified Professionals and Employer Free Workspace Test-Drive) vs. active Employer Workspaces?',
    answer:
      'Members on $0/mo tiers—including Verified Professionals ($0/mo free for life) and Employers in the $0/mo free workspace test-drive—have 24/7 access to our searchable Knowledge Base, structured Verification & Billing Blocker escalation, and the 1-way product feedback stream inside Support. Active Employer Workspaces ($99/mo) unlock the 8-chapter Employer ATS Operations Manual plus 2-way 1-on-1 U.S. human support tickets and AI Workspace Concierge diagnostics inherited across all 4 active team seat roles.',
  },

  // ------------------------------------------------------------------
  // PAID EMPLOYER ATS OPERATIONS MANUAL (audience_gate: 'paid_employer_ats')
  // Server-enforced paygate: stripped on server for non-paid users & public /faq
  // ------------------------------------------------------------------
  {
    id: 'ats1',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 1: Workspace Setup, 4-Role Team Seats Matrix, Personal Referral Codes & Inherited Support',
    answer:
      'Your $99/mo Employer Workspace includes Unlimited Team Seats ($0/user) under Company & Portal → Team Seats across 4 built-in ATS roles (plus Named Custom Roles, per-seat overrides, and Conflict-of-Interest Recusals):\n\n• Admin: Full control over billing, Careers Portal, Team Seats, all roles, Talent Directory, pipeline, interviews, and offers.\n• Recruiter / HR: Create/edit all roles, assign hiring teams, search the Talent Directory, manage pipelines and interviews, draft/send offers, and view billing usage.\n• Hiring Manager: Manage assigned roles, review and advance applicants in assigned pipelines, schedule interviews, submit scorecards, and view/approve offers on assigned roles.\n• Interviewer: View assigned interviews, resumes, and interview briefs, and submit or edit structured scorecards. Billing controls, stage moves, and compensation/offer figures remain strictly masked for Interviewers.\n\nPer-Seat Referral Codes & Inherited Support: Every seat row displays a deterministic, non-PII referral badge (Ref: r_...) with a 1-click "Copy Referral Link" button so teammates can share tracked Careers Portal links (?src=referral&ref=r_...). Admins can also set clean display names directly in Team Seats (no LDAP/SCIM required), and every active seated teammate automatically inherits 2-Way U.S. Human Support and Workspace Concierge access.',
  },
  {
    id: 'ats2',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 2: Launching Active Open Roles, Reading the 4-Segment Capacity Strip & Reserve Reconciliation',
    answer:
      'Each Active Open Role (+$149 per 30-day cycle) appears on Manage Roles with a 4-segment capacity strip:\n1. Role Status & 30-Day Countdown Timer (shows exact days/hours remaining and next renewal date).\n2. Checks Used Ledger (displays Sponsored ID Checks remaining from 25 down to 0, plus any assigned Reserve Top-Up Pack checks).\n3. Pipeline & Waiting Applicants count.\n4. Assigned Hiring Team (shows assigned Hiring Managers and Interviewers for that role).\n\nReserve Top-Up Packs (+25/$50, +50/$95, +150/$270) can be held in your Unallocated Reserve Bucket or assigned directly to high-volume roles. When you close or fill a role, auto-renewal stops immediately and any unused paid pack checks assigned to that role automatically return to your Unallocated Reserve Bucket for future openings.',
  },
  {
    id: 'ats3',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 3: /careers/[slug] Portals, /apply/[token] JobPosting SEO, utm_source Fallback & Team Referral Links',
    answer:
      'From Company & Portal → Careers Portal, publish your branded /careers/[slug] portal with your company logo, overview, and live open roles. Every active role also generates a dedicated /apply/[token] direct intake link inside the Role Share & QR Kit for LinkedIn, Indeed, your company website, printed flyers, or direct outreach.\n\nAutomatic Google for Jobs SEO & Attribution: Open, public, non-confidential roles on /apply/[token] automatically emit schema.org JobPosting structured data (list pages and confidential, draft, or closed roles never emit JobPosting metadata). Channel attribution honors explicit ?src= first, falls back automatically to ?utm_source= for paid ad campaigns, and maps ?ref=r_... links to Referral. Inside any role’s Share & QR Kit, click "Copy My Referral Link" to share a personal /apply/[token]?src=referral&ref=r_... link that credits your seat automatically.\n\nBefore any Sponsored ID Check is consumed, external applicants clear Pre-ID logistics and the 40%+ TrueFit™ gate (0 checks used below 40%), while already-verified Ecosystem Professionals apply in 1 click at $0 and choose their 3-way visibility (Open to Employers, Private Account, or This Application Only).',
  },
  {
    id: 'ats4',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 4: Searching the Two-Lane Talent Directory, Direct Invitations & Preferred vs. Legal Names',
    answer:
      'Open Talent Directory to search verified Professionals who opted into "Open to Employers" visibility. Search combines whole-word matching with TrueFit™ scoring across skills, tenure, credentials, location, work model, and pay alignment.\n\nWhile you have an Active Open Role, you can send direct single-profile invitations at $0 to Professionals scoring 40%+ TrueFit™. Inside directory cards and Secure Chat, the Professional’s Preferred Name is displayed for comfortable day-to-day communication; once they apply or enter your hiring pipeline, their Verified Legal Name is shown alongside official ATS records, offer letters, and payroll packets.',
  },
  {
    id: 'ats5',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 5: Triple-Pane Pipeline Dossiers, Side-by-Side Resumes, Direct .ics Scheduling & 1-Click Slot Confirmation',
    answer:
      'Inside Pipeline, move verified applicants across structured stages (Verified Shortlist → Interviewing → Offer → Hired / Archived) and spot referred applicants immediately via "Referred by [Name]" badges on cards and Dossier headers. Clicking any applicant opens the resizable Triple-Pane Evaluation Workspace: the pinned sticky Dossier Drawer, an adjacent Side-by-Side PDF Resume Slide-Out Drawer (with 2-Stage Privacy Handshake gated signed PDF URLs), and the collapsible AES-256-GCM SecureChatDock (Applicants + Hiring Team rooms). Drag the emerald left-edge pull tabs to resize panes (saved automatically) or double-click to reset.\n\nCalendly-Free Interview Scheduling (Section 2 of the Dossier): Choose from three modes—(1) Direct Invite (.ics) to pick a confirmed date, start time, timezone (default America/Chicago), duration (15–90 min), meeting format (Video HTTPS link, Phone Call, or On-Site address), and optional Prep Note, emailing valid RFC 5545 .ics calendar attachments to both sides with 2-Stage Privacy Handshake redaction and auto-advancing to Interviewing; (2) Propose 1–3 Slots so the Professional sees an "Action Needed · Pick Interview Time" card on /dashboard and /dashboard/applications and clicks "Confirm Time Slot" in 1 click to lock the slot and email .ics invites to both sides; or (3) External Booking Link for Calendly/Google/Microsoft URLs. Structured scorecards support org-shared templates and Interviewer pay masking.',
  },
  {
    id: 'ats6',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 6: Direct W-2, Contract-to-Hire & 1099 / C2C E-Sign Offers, Central Time Deadlines & Payroll Exports',
    answer:
      'When ready to hire, open the applicant’s Pipeline Dossier → Section 4 Offer Builder to draft a Direct W-2 Offer Letter, Contract-to-Hire Offer Summary (with initial contract duration and target Direct W-2 conversion terms built into the agreement), or 1099 / C2C Engagement Summary pre-filled with the Professional’s Verified Legal Name (Admins, Recruiters / HR, and approved Hiring Managers only; masked from Interviewers).\n\nCentral Time Deadline Enforcement & Controls: Offer expiration dates are enforced server-side through 11:59:59 PM Central Time (America/Chicago). Before signature, hiring teams can use "Extend Deadline" to push out an expiration date (sending a polite email update) or "Withdraw Unsigned Offer" to void a pending offer and issue a revised version anytime.\n\nOnce the Professional e-signs inside their dashboard, both sides receive a Locked Signed Offer PDF with a SHA-256 verification certificate, and your team can click "Export Ready-for-Payroll Packet" for a ZIP/CSV bundle formatted for Gusto, QuickBooks, ADP, or Paychex under flat-rate direct-hire workspace pricing. Special Sauce stops cleanly before W-4/W-9, Form I-9, SSNs, or bank routing numbers.',
  },
  {
    id: 'ats7',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 7: Custom Reporting Studio, Team Referral Funnel CSV & On-File Archive Status Updates',
    answer:
      'Open Reporting Studio to inspect live hiring metrics with instant Date, Role, Channel, and Team Member slicers: Source Traffic & Application Rate (covering ?src=, ?utm_source= fallback, and ?ref= links), Front-Gate Review Hours Saved, Pipeline Stage Conversion, Time-to-Offer Velocity, and On-File Archive Cost Avoidance. Pin custom cards grouped by Channel, Role, Stage, Disposition, Interviewer, Intake Mode, or Referrer, and review the Team Referral Funnel Breakdown table (grouping unreferred rows cleanly as "Direct / Non-Referral") with 1-click "Export Referrer CSV ↓" downloads.\n\nOn-File Talent Archive & Polite Status Toggle: When moving a single applicant to Archived / On-File Archive (Priority On File, Keep on File, or Not a Fit), you can optionally toggle a polite, duplicate-guarded status email update. That email shares only non-sensitive role/company status and never exposes internal notes, scorecards, or archive reasons.',
  },
  {
    id: 'ats8',
    target: 'employer',
    audience_gate: 'paid_employer_ats',
    category: 'Employer ATS Operations Manual',
    question:
      'Chapter 8: Troubleshooting External /apply/[token] Verification & Legal-Name Blockers',
    answer:
      'If an external applicant reports trouble on a /apply/[token] link, check these three fast fixes:\n1. PDF Upload Rejection: Ask them to export a standard, unlocked text-based .pdf under 10 MB (scanned image-only or password-protected PDFs are rejected).\n2. Stripe Identity Camera / Scan Hold: Confirm browser camera permissions are enabled in a standard (non-incognito) tab with bright, glare-free lighting on a physical government photo ID.\n3. Legal Name Mismatch: Applicants must enter the legal name printed on their government ID during intake (they can add a Preferred Name afterward on My Profile). If an already-verified Professional changed their legal name, they can complete a $5 self-service legal-name ID recheck in Membership & Plan Settings.\n\nExternal guests can also open "Having trouble verifying or applying?" directly on /apply/[token] to log a rate-limited technical blocker ticket to Ops without exposing confidential employer details.',
  },
]
