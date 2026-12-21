export interface FAQ {
  id: string
  target: 'candidate' | 'employer' | 'all'
  category: string
  question: string
  answer: string
}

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
  title: 'Data Security, Private Resume Vault & Stripe Protection',
  subtitle:
    'Special Sauce never stores your government ID or payment card numbers on our servers. Identity checks and payments are handled directly by Stripe, and your full resume and contact details stay locked in your private vault until you choose to share them.',
  stripeVaultItems: [
    {
      title: 'Government IDs & Passports (Handled by Stripe Identity)',
      detail:
        'ID photos uploaded during Professional and Employer Admin verification are encrypted and processed directly inside Stripe Identity.',
    },
    {
      title: 'Selfie Verification',
      detail:
        'Live selfie checks are processed exclusively by Stripe. Special Sauce never sees or stores your ID photos—we only receive a simple verified confirmation.',
    },
    {
      title: 'Payment Cards & Plan Billing (Handled by Stripe)',
      detail:
        'All payments for Professional one-time direct ID verification ($5 once · $0/mo free for life, or $0 via an Employer link) and Employer plans ($99/mo Base Workspace with Verification Included & Unlimited Team Seats, +$99 per Active Open Role 30-day cycle, and optional $50 / $95 / $270 role-targeted rollover Bridge Packs) are processed securely by Stripe Checkout. Employers explore free in $0 Interactive Practice Mode with a company work-domain email (no card required).',
    },
  ],
  platformStoredItems: [
    {
      title: 'Private Resume & Contact Vault',
      detail:
        'In The Introduction (when an employer unlocks your application or you accept an invitation), private chat opens showing only your First Name + Last Initial alongside the verified company name. In The Conversation, your full name, direct email, and PDF resume are shared only when you click "Release Resume & Contact Vault."',
    },
    {
      title: '3-Step Employer Verification',
      detail:
        'Every employer must verify their business domain, confirm their 9-digit Federal Tax ID (EIN) and state registration, and complete a 1-time Stripe ID check for their account admin before posting roles or searching talent.',
    },
    {
      title: 'Private In-Platform Messaging',
      detail:
        'All initial conversations happen inside secure threads on the platform, keeping your personal email and phone number private until you are ready to share them.',
    },
    {
      title: 'Zero Raw Identity Document Custody (Perimeter Verification)',
      detail:
        'Special Sauce Solutions LLC never stores raw driver’s license scans, passport photos, selfie biometrics, or Social Security Numbers on SpecialSauce.io infrastructure; government-ID verification executes at the perimeter through Stripe Identity.',
    },
    {
      title: '30-Day Fresh Job Listings',
      detail:
        'To prevent ghost jobs and bulk resume scraping, every job listing automatically closes after 30 days unless renewed, and employers must message the professionals they unlock before unlocking more profiles.',
    },
    {
      title: 'Seat License Roster & Aggregate Outcome Reporting (FERPA & WIOA)',
      detail:
        'Sponsoring institutions can audit which participant emails and employer domains claimed their funded seats or passes (and rotate codes or revoke unauthorized claims for grant/P-Card accountability) plus view aggregate hiring handshakes—while Private Resume Vault files, confidential 1-on-1 messages, individual job application transcripts, salary preferences, and perimeter Stripe Identity documents remain strictly isolated and inaccessible to sponsors.',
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

3. 3-STEP EMPLOYER VERIFICATION:
- Step 1 (Business Domain): Work-email or DNS domain verification.
- Step 2 (Business Tax ID): 9-digit Federal EIN and state registration confirmation.
- Step 3 (Admin ID Check): 1-time Stripe ID check for the Employer Account Admin.

4. PRIVATE RESUME VAULT & MESSAGING:
- The Introduction (Private Chat): Reveals the verified company name and opens chat showing only the professional's First Name + Last Initial.
- The Conversation (One-Click Resume Release): Shares the professional's full name, email, and PDF resume only after they click "Release Resume & Contact Vault."
- Fresh Roles Only: Job listings close automatically after 30 days unless renewed.
====================================================================`,
}

export const TECHNICAL_SECURITY_ARCHITECTURE_DATA = {
  title: "Data Security, 2-Stage Privacy Vault & Stripe Architecture (Technical Specs)",
  subtitle:
    "Special Sauce is engineered on a Zero-ID-Storage and Anti-Harvesting architecture. Biometric identity documents and payment credentials for both Professionals and Employer Admins are vaulted exclusively by Stripe (PCI-DSS Level 1 / SOC 2 Type II), while professional resumes and direct contact details remain locked behind our PostgreSQL RLS 2-Stage Privacy Vault until explicitly released.",
  stripeVaultItems: [
    {
      title: "Government IDs & Passports (Stripe Identity TLS 1.3 + AES-256)",
      detail:
        "Photos of driver\u2019s licenses, passports, and national ID cards uploaded during Professional onboarding and Employer Account Admin verification are transmitted directly to Stripe Identity over TLS 1.3 and encrypted using AES-256 inside Stripe\u2019s isolated biometric vault.",
    },
    {
      title: "Biometric Selfie Checks & Zero-Knowledge Webhook Tokens",
      detail:
        "Live facial recognition vectors and selfie verification captures are processed exclusively by Stripe Identity. Special Sauce never ingests raw biometric images and only receives an HMAC-SHA256 signed webhook persisting a boolean verification status (\u201cverified\u201d or \u201crequires_input\u201d) and session reference token.",
    },
    {
      title: "Payment Cards, ACH & Billing Details (PCI-DSS Level 1)",
      detail:
        "All Employer Base Workspace payments ($99/mo with Verification Included & Unlimited Team Seats), Active Open Role cycles (+$99 per 30-day cycle with 25 pre-gated Sponsored Stripe ID Checks), optional role-targeted rollover Bridge Packs ($50 / $95 / $270), and Professional one-time direct ID verification ($5 once \u00b7 $0/mo free for life) are tokenized directly inside Stripe Checkout.",
    },
  ],
  platformStoredItems: [
    {
      title: "2-Stage Privacy Vault & 1-Hour Signed Resume URLs (RLS + AES-256)",
      detail:
        "Uploaded PDF resumes reside in a non-public, AES-256 encrypted Supabase Storage bucket governed by strict PostgreSQL Row-Level Security (RLS). In The Introduction, private chat opens showing only First Name + Last Initial. In The Conversation, clicking \u201cRelease Resume & Contact Vault\u201d generates a 1-hour (3,600s TTL) cryptographically signed PDF URL.",
    },
    {
      title: "3-Pillar Employer Anti-Harvesting Trust Gate (RDAP + DNS + EIN)",
      detail:
        "Every employer organization must pass three mandatory trust checks before publishing roles or searching talent: Pillar 1 (Corporate Domain DNS MX/TXT validation + automated 90-Day RDAP registry age check blocking burner domains), Pillar 2 (9-digit IRS Federal EIN & State of Incorporation officer attestation), and Pillar 3 (1-time Stripe Identity biometric check for the Account Admin).",
    },
    {
      title: "In-Platform Encrypted Messaging & Automated Phishing Firewall",
      detail:
        "All initial professional-employer conversations occur inside real-time threads tied to a shared Reference ID (SS-XXXXXXXX). Application-layer session secrets use AES-256-GCM authenticated encryption and HMAC-SHA256 signing, and every message passes through an automated heuristic scanner blocking off-platform lures or SSN/financial harvesting.",
    },
    {
      title: "30-Day Job Auto-Expiration & 5-Unlock Anti-Scraping Ceiling",
      detail:
        "To eliminate ghost roles and bulk resume scraping, all job listings enforce a hard 30-day TTL unless manually renewed by the employer. Employer accounts are also rate-limited at a maximum of 5 unmessaged unlocked threads at a time.",
    },
    {
      title: "Zero Raw ID Custody & Seat License Roster Reporting (FERPA & WIOA)",
      detail:
        "Special Sauce Solutions LLC never persists raw driver's license images, passport scans, selfie biometrics, or Social Security Numbers on SpecialSauce.io infrastructure—identity verification executes strictly at the perimeter inside Stripe Identity. Sponsoring institutional portals provide license stewardship (participant email / employer domain roster, code rotation, domain locks, and revoke/restore controls) plus aggregate hiring-handshake counts, while Private Resume Vault files, confidential messages, job application transcripts, and salary preferences remain strictly isolated and inaccessible to sponsors.",
    },
  ],
  copyPasteSecurityBrief: `====================================================================
SPECIAL SAUCE \u2014 TECHNICAL SECURITY, CRYPTOGRAPHY & STRIPE COMPLIANCE BRIEF
====================================================================

1. ENCRYPTION STANDARDS (IN TRANSIT, AT REST & APPLICATION LAYER):
- Transport Layer: TLS 1.3 / HTTPS Strict Transport Security (HSTS) across all edge and API routes.
- Storage at Rest: AES-256 encryption across all PostgreSQL database volumes, backups, and private PDF resume buckets.
- Application & Token Layer: AES-256-GCM authenticated encryption and HMAC-SHA256 signature verification.
- Zero External AI Training: Private resumes, compensation floors, and chat transcripts are strictly isolated and never sold or used to train public AI models.

2. ISOLATED INSIDE STRIPE (PCI-DSS LEVEL 1 & SOC 2 TYPE II):
- Biometric Identity Verification (Stripe Identity): Government IDs and live selfie checks for Professionals and Employer Account Admins are captured over TLS 1.3 and encrypted (AES-256) directly inside Stripe\u2019s isolated vault. Special Sauce stores only a boolean identity_verified flag.
- Subscription & Billing Data (Stripe Checkout): All payment methods for Employer Base Workspace ($99/mo with Verification Included & Unlimited Team Seats), Active Open Roles (+$99 / 30-day cycle), optional role-targeted rollover Bridge Packs ($50/$95/$270), and Professional one-time direct ID verification ($5 once \u00b7 $0/mo free for life) are tokenized and vaulted exclusively by Stripe.

3. 3-PILLAR EMPLOYER ANTI-HARVESTING GATE:
- Pillar 1 (Domain & 90-Day RDAP Age Check): Work-email or DNS TXT verification paired with live DNS MX validation and automated IANA/RDAP lookup blocking domains registered <90 days ago.
- Pillar 2 (US Tax Entity Attestation): 9-digit IRS Federal Tax ID (EIN) and State of Incorporation officer attestation.
- Pillar 3 (Admin Biometric ID): 1-time Stripe Identity photo ID & live selfie verification for the Employer Account Admin.

4. 2-STAGE PRIVACY VAULT, RLS & ANTI-SCRAPING GUARDRAILS:
- The Introduction (Encrypted Thread Unlock): Reveals the employer\u2019s verified company name/domain and the professional\u2019s First Name + Last Initial inside an encrypted thread (Ref: SS-XXXXXXXX) while keeping raw email, phone, and PDF resume locked behind PostgreSQL Row-Level Security (RLS).
- The Conversation (Professional-Controlled Release): Generates a 1-hour (3,600s TTL) cryptographically signed PDF resume link only when the professional clicks Release Resume & Contact Vault.
- Anti-Scraping Guardrails: 30-day automatic job listing TTL and a hard 5-unlock anti-scraping ceiling on unmessaged threads.
====================================================================`,
}

export const PLAYBOOK_GUIDES: Record<'employer' | 'candidate', PlaybookGuide> = {
  employer: {
    id: 'employer',
    title: 'Employer & Hiring Team Guide',
    subtitle:
      'How Special Sauce works for Employers, Hiring Managers, and Internal Hiring Teams.',
    badge: 'Hiring Team Guide',
    steps: [
      {
        step: 'Step 1',
        title: 'Explore Free in $0 Interactive Practice Mode (No Card)',
        description:
          'Sign up with your company work email to explore pre-filled sample roles, pipeline dossiers, scorecards, and Reporting Studio while saving your Careers Portal and up to 5 role drafts.',
      },
      {
        step: 'Step 2',
        title: 'Activate $99/mo Base Workspace (Verification Included)',
        description:
          'Confirm your business domain, Federal EIN, and admin Stripe ID inside your $99/mo start—unlocking Unlimited Team Seats ($0/user), live Careers Portal, On-File Archive, and 24/7 Reporting Studio.',
      },
      {
        step: 'Step 3',
        title: 'Publish Active Open Roles (+$99 / 30 Days)',
        description:
          'Each active role includes a live 30-day countdown timer, upfront pay, 40%+ TrueFit™ gating, and 25 pre-gated Sponsored Stripe ID Checks—and stops renewing the moment you close it.',
      },
      {
        step: 'Step 4',
        title: 'Screen External Leads & Search Verified Talent',
        description:
          'Share Verified Hiring Bridge links on LinkedIn or your careers page, and send $0 single-profile 40%+ TrueFit™ outreach from Ecosystem Search while a role is open.',
      },
      {
        step: 'Step 5',
        title: 'Signed Offer to Ready-for-Payroll Handoff',
        description:
          'Chat in The Introduction, issue identity-backed W-2 Offers or 1099 / C2C Engagement Summaries, and export 1-Click Ready-for-Payroll Packets (PDF + CSV for Gusto, QuickBooks, ADP, Paychex).',
      },
    ],
    copyPasteText: `====================================================================
SPECIAL SAUCE — HIRING TEAM QUICK-START GUIDE
====================================================================

1. HOW IT WORKS (5 STEPS):
- Step 1 ($0 Interactive Practice Mode): Sign up with your company work email (no card) to explore pre-filled sample data and save up to 5 role drafts.
- Step 2 ($99/mo Base Workspace): Verification included (domain, EIN, admin Stripe ID), Unlimited Team Seats ($0/user), live Careers Portal, Reporting Studio, and On-File Archive.
- Step 3 (+$99 Active Open Role): 30-day active cycle with 25 Sponsored Stripe ID Checks and $0 single-profile 40%+ TrueFit™ outreach. Close anytime to stop renewal.
- Step 4 (Role-Targeted Bridge Packs): Optional +25 ($50), +50 ($95), or +150 ($270) checks held in your Unallocated Reserve Bucket or assigned per role; unused paid checks return to reserve on role close.
- Step 5 (Hire Directly): Signed W-2 Offer / 1099 Engagement Summary + 1-Click Ready-for-Payroll New Hire Packet with $0 commission.
====================================================================`,
  },
  candidate: {
    id: 'candidate',
    title: 'Professional Guide',
    subtitle:
      'How Special Sauce protects your privacy and gives you complete control over your resume and career search.',
    badge: 'Professional Guide',
    steps: [
      {
        step: 'Step 1',
        title: 'Verify Once ($5 Direct or $0 via Employer Link)',
        description:
          'Complete your one-time Stripe ID check ($0 via any Employer Careers Portal or Verified Hiring Bridge link, or $5 directly) to unlock $0/mo free-for-life access—including your Verified Shield, equal merit-based visibility, and uncapped 40%+ TrueFit™ Protected Applications.',
      },
      {
        step: 'Step 2',
        title: 'Complete Your 60-Second Stripe ID Check',
        description:
          'Verify your identity once via Stripe to earn your Verified Professional Shield. Your ID photo is never stored on Special Sauce servers. (For full AES-256, TLS 1.3, and SOC 2 architectural details, switch to the Technical Specs view on specialsauce.io/security?view=technical.)',
      },
      {
        step: 'Step 3',
        title: 'Upload Your Resume & Set Preferences',
        description:
          'Upload your PDF resume once to organize your skills, experience, and certifications while keeping your name and contact info locked in your private vault.',
      },
      {
        step: 'Step 4',
        title: 'Check Your Fit & Apply Free for Life',
        description:
          'Check your TrueFit Score™ on roles with upfront pay, submit uncapped 40%+ Protected Applications, and accept unlimited employer invitations—all at $0/mo forever with equal merit-based visibility.',
      },
      {
        step: 'Step 5',
        title: 'Chat First, Share Your Resume When Ready',
        description:
          'Chat with employers using only your First Name + Last Initial during The Introduction. Click "Release Resume & Contact Vault" only when you are ready to share your full resume.',
      },
    ],
    copyPasteText: `====================================================================
SPECIAL SAUCE — PROFESSIONAL QUICK-START GUIDE
====================================================================

1. YOU CONTROL YOUR PRIVACY:
- While browsing, employers only see "Professional #ID" along with your skills, experience, and general location.
- The Introduction (Private Chat): When you connect with an employer, you see their verified company name while they see only your First Name + Last Initial.
- The Conversation (One-Click Release): Your full name, email, and PDF resume remain private until you click "Release Resume & Contact Vault."

2. VERIFIED PROFESSIONAL ACCESS ($5 ONCE, FREE FOR LIFE):
- $0 Employer-Sponsored Entry: Apply via any Employer Careers Portal or Verified Hiring Bridge link and the Employer covers your Stripe ID check at $0.
- $5 One-Time Direct ID Check: Join SpecialSauce.io directly with a single $5 verification fee.
- $0/mo Free for Life: Uncapped 40%+ TrueFit™ Protected Applications, equal merit-based visibility in Employer Search (no paid boosting), and unlimited inbound employer invitations.
(Updating your verified legal name later—such as after marriage or a legal name change—requires a new $5 government ID check with your updated ID.)
====================================================================`,
  },
}

export const SUPPORT_FAQS: FAQ[] = [
  // ------------------------------------------------------------------
  // PROFESSIONAL FAQS
  // ------------------------------------------------------------------
  {
    id: 'c1',
    target: 'candidate',
    category: 'Verification & Privacy',
    question:
      'Why do I verify my ID, and is my government ID stored on Special Sauce?',
    answer:
      'A one-time ID check keeps bots, fake profiles, and scammers off the platform so every connection is human-to-human. Your photo ID and selfie are processed directly by Stripe Identity and are never stored on Special Sauce servers. (For full technical security specifications, open the 2-Stage Privacy Vault & Stripe Security view and select Technical Specs & Cryptography.)',
  },
  {
    id: 'c2',
    target: 'candidate',
    category: 'Verification & Privacy',
    question:
      'How does the Private Resume Vault protect my contact info?',
    answer:
      'In employer search, you appear only as "Professional #ID." When you accept an invitation or an employer unlocks your application (The Introduction), private chat opens showing only your First Name + Last Initial while revealing the employer’s verified company name. Your email, phone number, and PDF resume stay hidden until you click "Release Resume & Contact Vault" (The Conversation). You can review our full PostgreSQL Row-Level Security (RLS) and 1-hour signed URL specifications at specialsauce.io/security?view=technical.',
  },
  {
    id: 'c8',
    target: 'candidate',
    category: 'Verification & Privacy',
    question:
      'How do I know employers on Special Sauce are real companies?',
    answer:
      'Every employer must verify their corporate domain, confirm their Federal Tax ID (EIN) and state registration, and complete a Stripe ID check for their account admin before posting jobs or inviting professionals.',
  },
  {
    id: 'c3',
    target: 'candidate',
    category: 'Verification & Privacy',
    question:
      'How am I notified when an employer invites or messages me?',
    answer:
      'We send an instant email alert to your inbox, display an unread badge on your Dashboard, and play a subtle notification chime if you have the site open.',
  },
  {
    id: 'c4',
    target: 'candidate',
    category: 'Applications & Roles',
    question:
      'How does Special Sauce prevent ghost jobs?',
    answer:
      'Every job listing shows upfront pay and automatically expires after 30 days unless actively renewed by the employer. In addition, employers must reply to waiting applicants before renewing a role or unlocking additional profiles.',
  },
  {
    id: 'c5',
    target: 'candidate',
    category: 'Applications & Roles',
    question:
      'Can I save roles to review later?',
    answer:
      'Yes. Click the bookmark icon on any role card to save it to your "Saved Roles" list on your Dashboard.',
  },
  {
    id: 'c6',
    target: 'candidate',
    category: 'Preferences & Pay',
    question:
      'How do my minimum pay and work model dealbreakers work?',
    answer:
      'On your Match Preferences page, set your minimum pay, preferred work model (Remote, Hybrid, On-site), location, and employment type (W-2, 1099, Part-Time). Employers offering below your minimum pay or outside your preferences are automatically blocked from sending you invitations.',
  },
  {
    id: 'c7',
    target: 'candidate',
    category: 'Verified Professional Access ($5 Once · Free for Life)',
    question:
      'What does the $5 one-time Professional verification include, and are there any monthly fees?',
    answer:
      'There are zero monthly fees for Professionals. Join at $0 through an Employer Careers Portal or Verified Hiring Bridge link, or pay a one-time $5 direct ID check—both unlock $0/mo free-for-life access including uncapped 40%+ TrueFit™ Protected Applications, equal merit-based Employer Search visibility (no paid boosting), and unlimited inbound invitations. Updating your verified legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.',
  },

  // ------------------------------------------------------------------
  // EMPLOYER FAQS
  // ------------------------------------------------------------------
  {
    id: 'e1',
    target: 'employer',
    category: 'Organization Verification',
    question:
      'How does Organization Verification work?',
    answer:
      'On your Company Settings page, complete three quick steps: 1) Confirm your business domain via work email or DNS record, 2) Enter your 9-digit Federal EIN and state of registration, and 3) Complete a 60-second Stripe ID check for your account admin.',
  },
  {
    id: 'e1b',
    target: 'employer',
    category: 'Organization Verification',
    question:
      'Why do Employer Admins complete a Stripe ID check?',
    answer:
      'Professionals share their skills and respond to invitations at a much higher rate when they know a real, verified hiring leader is behind every role.',
  },
  {
    id: 'e2',
    target: 'employer',
    category: 'Connecting with Professionals',
    question:
      'How does the Introduction chat and Resume Release work?',
    answer:
      'When you unlock an inbound applicant (free) or a professional accepts your invitation, The Introduction opens a direct chat thread showing their First Name + Last Initial. Once you chat and confirm mutual interest, the professional clicks "Release Resume & Contact Vault" to share their full PDF resume and direct email.',
  },
  {
    id: 'e3',
    target: 'employer',
    category: 'Job Listings',
    question:
      'Why do job listings expire after 30 days, and how do we renew them?',
    answer:
      'A 30-day window proves to professionals that your role is actively hiring. You can renew any active role for another 30 days with one click during its final 5 days (up to 2 renewals) once waiting applicants have been messaged or declined.',
  },
  {
    id: 'e4',
    target: 'employer',
    category: 'Plans, Role Slots & Credits',
    question:
      'How does the flat-access $0 Interactive Practice Mode -> $99/mo Base Workspace + $99/Active Role model work?',
    answer:
      'Start free in $0 Interactive Practice Mode with a work-domain email (no card). Go live with $99/mo Base Workspace (Verification Included, Unlimited Team Seats at $0/user, Careers Portal, Reporting Studio, On-File Archive, $0 hiring commission), and add +$99 per 30-day Active Open Role (25 Sponsored ID Checks + $0 single-profile 40%+ TrueFit™ outreach). Closing a role stops renewal immediately and returns unused Bridge Pack checks ($50/$95/$270) to your Unallocated Reserve Bucket.',
  },
  {
    id: 'e5',
    target: 'employer',
    category: 'Plans, Role Slots & Credits',
    question:
      'Does unlocking an inbound applicant cost an Invitation Credit?',
    answer:
      'No. Reviewing, unlocking, and messaging professionals who apply to your roles is 100% free (0 credits) on every active Employer plan. Credits are only used when you send an invitation from Talent Search.',
  },
  {
    id: 'e6',
    target: 'employer',
    category: 'Team Seats & HR Sync',
    question:
      'How do Unlimited Team Seats and Ready-for-Payroll New Hire Packets work?',
    answer:
      'Every $99/mo Base Workspace includes Unlimited Team Seats ($0/user) with Owner, Interviewer, and HR Admin permissions plus per-seat booking links. After a Professional e-signs your W-2 Offer or 1099 Engagement Summary, export a 1-Click Ready-for-Payroll Packet (PDF + CSV for Gusto, QuickBooks, ADP, Paychex). We stop cleanly before W-4/W-9, Form I-9, SSNs, bank routing, or FCRA checks.',
  },
  {
    id: 'e7',
    target: 'employer',
    category: 'Team Seats & HR Sync',
    question:
      'How are we notified when a professional replies or shares their resume?',
    answer:
      'Your team receives an instant email alert, an unread badge on your Employer Dashboard, and a subtle audio chime if your dashboard tab is open.',
  },
  {
    id: 'c9',
    target: 'candidate',
    category: 'Verification & Privacy',
    question:
      'My Stripe photo ID check says processing—how long does it take to update?',
    answer:
      'Stripe Identity checks usually finish within 15 to 60 seconds. If your Dashboard still shows "ID Check Pending," click the "Refresh Status" button on your Dashboard banner or reload the page to sync your Verified Professional Shield.',
  },
  {
    id: 'c10',
    target: 'candidate',
    category: 'Applications & Roles',
    question:
      'How is my TrueFit Score™ calculated, and why do applications require 40%+?',
    answer:
      'Your TrueFit Score™ compares your verified skills, experience, and preferences against the role requirements. Every ID-verified Professional can run TrueFit Score™ checks and submit uncapped Protected Applications on any role where their TrueFit Score™ is 40% or higher—all at $0/mo free for life, ensuring hiring teams review strong, relevant matches.',
  },
  {
    id: 'e8',
    target: 'employer',
    category: 'Organization Verification',
    question:
      'Our corporate domain or DNS TXT record is not verifying yet—what should we check?',
    answer:
      'If you are verifying via DNS TXT record (e.g., on Cloudflare, GoDaddy, AWS Route 53, or Namecheap), ensure the record is placed on your root domain (@) without extra quotes and allow 1 to 5 minutes for DNS propagation before clicking Verify Domain again.',
  },
  {
    id: 'all1',
    target: 'all',
    category: 'Verified Professional Access ($5 Once · Free for Life)',
    question:
      'How do I update my legal name after a name change or manage my Membership settings?',
    answer:
      'Verified Professionals enjoy $0/mo free-for-life access under their verified legal name with no monthly subscription to manage. You can set an optional Preferred Name for your profile and Secure Chat on My Profile while keeping your verified legal name locked for official ATS records and offer documents. If your legal name changes later (such as after marriage or a legal name change), you can run a self-service $5 government ID recheck anytime from My Profile or Membership & Plan Settings.',
  },
  {
    id: 'c12',
    target: '\u0063andidate',
    category: 'Applications & Roles',
    question:
      'Does Special Sauce act as a staffing agency or take placement fees from Professionals?',
    answer:
      'No. SpecialSauce.io is a secured matching and verification ecosystem—not a staffing agency or payroll middleman. Once both sides complete the 2-Stage Privacy Handshake and you unlock your resume, you interview, negotiate, and accept offers directly with the hiring company through their own HR workflow with zero placement fees or agency lock-ins.',
  },
  {
    id: 'e9',
    target: 'employer',
    category: 'Connecting with Professionals',
    question:
      'How does Verified Hiring Bridge work for external sourcing and inbound leads?',
    answer:
      'Share a role’s Verified Hiring Bridge link on LinkedIn, your careers page, or direct messages. External applicants clear Pre-ID logistics and 40%+ TrueFit™ before running a $0 Employer-Sponsored Stripe ID check. Each $99 Active Role includes 25 Sponsored ID Checks, expandable via role-targeted rollover Bridge Packs ($50/+25, $95/+50, $270/+150), while already-verified Ecosystem Professionals always apply at $0.',
  },
  {
    id: 'e10',
    target: 'employer',
    category: 'Job Listings',
    question:
      'Does Special Sauce charge placement fees or handle payroll for Employers?',
    answer:
      'No. SpecialSauce.io is a secured matching and verification ecosystem—not a staffing agency or payroll middleman. Once a professional unlocks their resume through the 2-Stage Privacy Handshake, you interview and hire them directly through your own company HR workflow with zero placement fees.',
  },
  {
    id: 'all2',
    target: 'all',
    category: 'Account Access & Self-Service',
    question: 'How do I change or reset my password?',
    answer:
      'Visit the Sign In page (/login), click "Forgot password?" above the password field, and enter your account email address. We will send a single-use password recovery link straight to your inbox. Click that link to open the "New password" screen (minimum 6 characters). If your recovery link expires or was already opened, simply request a fresh link on /login.',
  },
  {
    id: 'all3',
    target: 'all',
    category: 'Account Access & Self-Service',
    question:
      'What should I do if I cannot log in or did not receive my 6-digit sign-in code?',
    answer:
      'Every sign-in uses "Sign In Securely (2-Step OTP) →"—first verifying your email and password, then sending a one-time 6-digit verification code to your email. If the code has not arrived after 60 seconds, check your Spam, Junk, or Quarantine folder for Special Sauce emails and verify there are no typos in your email address. Note that unchecking "Keep me signed in" applies a 12-hour security timeout, whereas checking "Keep me signed in" keeps your browser session active for 30 days.',
  },
  {
    id: 'all4',
    target: 'all',
    category: 'Account Access & Self-Service',
    question: 'What if I forgot which email address I used for my account?',
    answer:
      'On the Sign In page (/login), use the "Forgot which email you used? →" lookup option. Select Professional or Employer and search by your name or organization to view a masked Account Hint (for example, j***@company.com) without exposing full email addresses publicly, then click "Sign In with This →" to return to the login form.',
  },
  {
    id: 'all5',
    target: 'all',
    category: 'Account Access & Self-Service',
    question:
      'How do I update my payment card, billing address, or download past invoices and receipts?',
    answer:
      'Open the account menu in the top-right corner of your Dashboard and select "Membership & Plan Settings." Professionals can click "Manage Subscription & Invoices ↗" and Employers can click "Invoices & Payment Portal ↗" to launch the encrypted Stripe Billing Portal—where you can swap payment cards, update billing details, and download itemized PDF receipts anytime.',
  },
  {
    id: 'all6',
    target: 'all',
    category: 'Account Access & Self-Service',
    question:
      'How do I update my login email address or pause my account without losing verification?',
    answer:
      'Because your login email is tied to your Verified Professional Shield or verified corporate domain, email changes are handled carefully so your verification history stays intact. Professionals who want to step back from outreach never need to delete their account—your Verified Professional access is $0/mo forever, so simply pause inbound invitations in Match Preferences anytime.',
  },
  {
    id: 'all7',
    target: 'all',
    category: 'Account Access & Self-Service',
    question:
      'What support is included on $0/mo tiers (Verified Professionals and Employer Practice Mode) vs. active monthly plans?',
    answer:
      'Members on $0/mo tiers—including Verified Professionals ($0/mo free for life) and Employer Interactive Practice Mode ($0/mo)—have 24/7 access to our searchable FAQs, security architecture docs, and the 1-way product feedback stream inside Support. Active monthly Employer Base Workspace ($99/mo) subscribers unlock 2-way 1-on-1 U.S. human support tickets directly inside the Support center with live reply notifications.',
  },
  {
    id: 'c16',
    target: '\u0063andidate',
    category: 'Verification & Privacy',
    question:
      'How do I update my PDF resume or pause inbound employer invitations?',
    answer:
      'To replace your resume, open "My Profile" and upload your latest PDF into the "Private Resume Vault"—you can auto-fill updated skills or keep your edited anonymous profile summary intact, and previously locked threads still cannot see your PDF unless you click "Release Resume & Contact Vault." To take a break from new outreach without losing your Verified Shield, open "Match Preferences," set your availability to Paused, and click "Save Preferences."',
  },
  {
    id: 'e15',
    target: 'employer',
    category: 'Connecting with Professionals',
    question:
      'Do Verified Hiring Bridge links cost Invitation Credits upfront, and what happens if someone scores below 40% TrueFit™?',
    answer:
      'Zero upfront cost. External applicants clear Pre-ID logistics and 40%+ TrueFit™ before using any of your 25 included Sponsored ID Checks (or $50/$95/$270 rollover Bridge Packs). Below-40% applicants are blocked at 0 checks used and can still verify directly for $5 once ($0/mo free for life); already-verified Ecosystem Professionals always apply at $0.',
  },
  {
    id: 'e16',
    target: 'employer',
    category: 'Job Listings',
    question:
      'When can we permanently delete a role listing, and why are some roles locked from deletion?',
    answer:
      'From "Manage Roles," you can permanently delete draft or closed listings via the checkbox-gated "Delete Role" modal, which automatically retires any open Verified Hiring Bridge links tied to that role. To protect compliance and active Professionals, deletion is automatically locked whenever a role has an active W-2 engagement, unreturned company hardware, or inbound applicants still waiting for a response.',
  },
  {
    id: 'e17',
    target: 'employer',
    category: 'Plans, Role Slots & Credits',
    question:
      'How does $0 Interactive Practice Mode work for Employers?',
    answer:
      'Enter Interactive Practice Mode at $0 with your company work email (no card). Explore pre-filled sample roles, dossiers, scorecards, and Reporting Studio while saving your Careers Portal and up to 5 role drafts—then go live at $99/mo + $99 per active role anytime.',
  },
]
