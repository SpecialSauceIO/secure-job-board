export type GlossaryCategory =
  | 'Hiring & ATS'
  | 'Matching & Screening'
  | 'Trust & Privacy'
  | 'Offers & Payroll'

export interface GlossaryEntry {
  slug: string
  term: string
  shortLabel: string
  category: GlossaryCategory
  shortDefinition: string
  fullExplanation: string
  kbQuery: string
  relatedFaqIds: string[]
}

export const GLOSSARY_CATEGORIES: GlossaryCategory[] = [
  'Hiring & ATS',
  'Matching & Screening',
  'Trust & Privacy',
  'Offers & Payroll',
]

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  // ── HIRING & ATS ───────────────────────────────────────────────────────
  {
    slug: 'ats',
    term: 'Applicant Tracking System (ATS)',
    shortLabel: 'ATS',
    category: 'Hiring & ATS',
    shortDefinition:
      'Software that organizes every open role, verified applicant profile, interview scorecard, secure chat thread, and e-sign offer letter in one central hiring workspace.',
    fullExplanation:
      'Instead of juggling resume attachments in email threads and spreadsheets, an Applicant Tracking System (ATS) keeps your entire hiring team aligned in one place. Special Sauce includes a full flat-rate Direct-Hire ATS ($99/mo Employer Workspace) with unlimited team seats at $0/user, built-in Stripe photo ID verification, automated TrueFit™ resume matching, and 24/7 reporting.',
    kbQuery: 'Employer Workspace',
    relatedFaqIds: ['e4', 'e17', 'ats1'],
  },
  {
    slug: 'free-workspace-test-drive',
    term: 'Free Workspace Test-Drive',
    shortLabel: 'Test-Drive',
    category: 'Hiring & ATS',
    shortDefinition:
      'A $0/mo work-email preview of the Employer Workspace loaded with pre-filled sample roles, Pipeline Dossiers, scorecards, and Reporting Studio—no credit card or sales call required.',
    fullExplanation:
      'Employers can explore the full Special Sauce workspace before spending a dollar by signing up with a verified corporate work-domain email. During Test-Drive, you can follow the 8-stop guided tour, configure your Company Careers Portal, and save up to 5 real role drafts ready to publish the moment you activate your $99/mo Employer Workspace.',
    kbQuery: 'test-drive',
    relatedFaqIds: ['e17', 'e4', 'ats2'],
  },
  {
    slug: 'active-open-role',
    term: 'Active Open Role (+$149 / 30-Day Cycle)',
    shortLabel: 'Active Open Role',
    category: 'Hiring & ATS',
    shortDefinition:
      'A live, actively staffed job opening running on a transparent 30-day cycle (+$149) that includes 25 Sponsored Stripe ID Checks and $0 direct Talent Directory outreach.',
    fullExplanation:
      'Every Active Open Role prevents ghost jobs by running on a clear 30-day cycle with a visible countdown timer. Closing or filling a role stops auto-renewal immediately without canceling your $99/mo Employer Workspace, and any unused paid Reserve Top-Up Pack checks assigned to that role return automatically to your Unallocated Reserve Bucket.',
    kbQuery: 'Active Open Role',
    relatedFaqIds: ['e3', 'e4', 'ats3', 'ats13'],
  },
  {
    slug: 'req-id',
    term: 'REQ-ID (Requisition ID)',
    shortLabel: 'REQ-ID',
    category: 'Hiring & ATS',
    shortDefinition:
      'A unique tracking code automatically assigned to every role so your hiring team can filter Pipelines, Reporting Studio charts, and Advanced BI Studio datasets unambiguously.',
    fullExplanation:
      'Even if your company hires for multiple "Account Executive" or "Project Manager" openings across different quarters or departments, each opening carries its own REQ-ID. Use the REQ-ID inside Roles, Pipeline filters, and Advanced BI Studio to compare ID-check usage, conversion rates, and time-to-hire per opening.',
    kbQuery: 'REQ-ID',
    relatedFaqIds: ['ats2', 'ats3', 'ats11'],
  },
  {
    slug: 'hiring-pipeline',
    term: 'Hiring Pipeline',
    shortLabel: 'Hiring Pipeline',
    category: 'Hiring & ATS',
    shortDefinition:
      'A structured board tracking where every verified applicant stands—from Verified Shortlist through Interviewing, Offer, Hired, or Archived.',
    fullExplanation:
      'Your Hiring Pipeline lets Admins, Recruiters / HR, and Hiring Managers view every verified applicant at a glance, open the resizable Triple-Pane Evaluation Workspace (6-tab Dossier + Side-by-Side PDF Resume + Secure Chat Dock), schedule interviews, collect team scorecards, and send digital offers without leaving the workspace.',
    kbQuery: 'Pipeline',
    relatedFaqIds: ['ats6', 'ats7', 'e6'],
  },
  {
    slug: 'careers-portal',
    term: 'Hosted Careers Portal (/careers/[slug])',
    shortLabel: 'Careers Portal',
    category: 'Hiring & ATS',
    shortDefinition:
      'Your company’s dedicated public jobs page (/careers/your-company) showcasing your logo, company overview, and live public roles with tracked links and QR codes.',
    fullExplanation:
      'Every Employer Workspace includes a branded Careers Portal you can link from your website, social channels, or job flyers. Public Branded roles appear automatically on this page, while Confidential Roles (Private Listings) remain hidden from your public portal.',
    kbQuery: 'careers',
    relatedFaqIds: ['e9', 'ats4', 'e15'],
  },
  {
    slug: 'direct-apply-link',
    term: 'Direct Apply Link (/apply/[token]) & Share / QR Kit',
    shortLabel: 'Direct Apply Link',
    category: 'Hiring & ATS',
    shortDefinition:
      'A dedicated, tracked intake URL and printable QR code generated for every Active Open Role—ready for LinkedIn, Indeed, email, or print flyers.',
    fullExplanation:
      'Each open role includes a Share & QR Kit containing its unique /apply/[token] URL, channel-tagged links, a personal Team Referral link, and a downloadable QR code. Open, public roles on /apply/[token] also emit automatic schema.org JobPosting metadata for Google for Jobs indexing, while every external applicant still clears Pre-ID guardrails and 40%+ TrueFit™ before using a Sponsored ID Check.',
    kbQuery: 'apply',
    relatedFaqIds: ['e9', 'e15', 'ats4', 'ats14'],
  },
  {
    slug: 'channel-attribution',
    term: 'Channel Attribution (?src=, ?utm_source=, ?ref=)',
    shortLabel: 'Channel Attribution',
    category: 'Hiring & ATS',
    shortDefinition:
      'Automatic source tracking that measures which job sites, paid ads, or employee referrals deliver verified applicants and hires—so you can cut wasted ad spend.',
    fullExplanation:
      'Special Sauce tracks every click, blocked spam attempt, verified application, and hire by source. Attribution reads explicit ?src= tags first, falls back automatically to ?utm_source= for paid ad campaigns, and credits ?ref=r_... links to the referring teammate inside Reporting Studio and Advanced BI Studio.',
    kbQuery: 'Channel',
    relatedFaqIds: ['ats4', 'ats10', 'ats11'],
  },
  {
    slug: 'team-referral-code',
    term: 'Team Referral Code (r_...)',
    shortLabel: 'Referral Code',
    category: 'Hiring & ATS',
    shortDefinition:
      'A non-PII personal tracking code automatically assigned to each team seat so employees can share tracked role or Careers Portal links and earn referral credit.',
    fullExplanation:
      'Every seat row in Company & Portal → Team Seats and every Role Share & QR Kit includes a 1-click "Copy Referral Link" button (?src=referral&ref=r_...). Applicants who apply through that link display a "Referred by [Name]" badge on Pipeline cards and Dossier headers, and Reporting Studio exports a full Team Referral Funnel CSV.',
    kbQuery: 'Referral',
    relatedFaqIds: ['ats1', 'ats4', 'ats10'],
  },
  {
    slug: 'rbac-custom-roles',
    term: '4-Role RBAC & Named Custom Roles',
    shortLabel: 'RBAC & Custom Roles',
    category: 'Hiring & ATS',
    shortDefinition:
      'Unlimited $0/user team seats governed by 4 built-in roles (Admin, Recruiter / HR, Hiring Manager, Interviewer), plus Named Custom Roles and per-seat overrides.',
    fullExplanation:
      'Role-Based Access Control (RBAC) ensures every teammate sees only what they need. Admins control billing and workspace settings; Recruiters / HR manage roles, pipelines, and offers; Hiring Managers run assigned roles; and Interviewers review assigned resumes and scorecards with compensation automatically masked. Admins can also build Named Custom Roles or tweak individual seat permissions anytime.',
    kbQuery: 'Team Seats',
    relatedFaqIds: ['e6', 'ats1', 'ats2'],
  },
  {
    slug: 'interview-scorecard',
    term: 'Structured Interview Scorecard',
    shortLabel: 'Interview Scorecard',
    category: 'Hiring & ATS',
    shortDefinition:
      'A consistent 1–5 evaluation form interviewers complete after meeting an applicant so hiring decisions stay fair, documented, and easy to compare.',
    fullExplanation:
      'Instead of scattered sticky notes or vague impressions, Structured Interview Scorecards capture clear ratings, Advance / Hold / Pass recommendations, and written notes tied directly to the role’s criteria. Scorecards support org-shared templates, automatically mask pay from Interviewers, and feed directly into Advanced BI Studio analytics.',
    kbQuery: 'scorecard',
    relatedFaqIds: ['ats7', 'ats1', 'ats11', 'e6'],
  },
  {
    slug: 'on-file-archive',
    term: 'On-File Talent Archive',
    shortLabel: 'On-File Archive',
    category: 'Hiring & ATS',
    shortDefinition:
      'Your company’s private library of past verified applicants, interview notes, and disposition tags (Priority On File, Keep on File, Not a Fit)—ready to re-engage anytime.',
    fullExplanation:
      'Great applicants you couldn’t hire today shouldn’t disappear into old folders. Your On-File Talent Archive preserves verified profiles, scorecards, and archive tags even between hiring cycles. Moving a single applicant to Archive also offers an optional, duplicate-guarded polite status email that never exposes internal notes or archive reasons.',
    kbQuery: 'Archive',
    relatedFaqIds: ['ats9', 'ats5', 'ats10', 'e4'],
  },
  {
    slug: 'on-file-fast-track',
    term: 'On-File Fast-Track',
    shortLabel: 'On-File Fast-Track',
    category: 'Hiring & ATS',
    shortDefinition:
      'A $0 workflow that lets your hiring team invite or re-engage a previously verified On-File Talent Archive applicant directly into a newly opened role.',
    fullExplanation:
      'Because On-File Archive applicants already passed Stripe photo ID verification, re-engaging them into a new Active Open Role uses zero Sponsored ID Checks and skips cold job-board sourcing. Reporting Studio tracks On-File Fast-Track hires separately so you can measure direct sourcing cost avoidance.',
    kbQuery: 'Fast-Track',
    relatedFaqIds: ['ats9', 'ats10', 'ats11'],
  },
  {
    slug: 'sponsored-id-check',
    term: 'Sponsored Stripe ID Check',
    shortLabel: 'Sponsored ID Check',
    category: 'Hiring & ATS',
    shortDefinition:
      'An employer-funded 60-second Stripe government photo ID and live selfie check—25 are included with every Active Open Role and only consumed after an external applicant clears 40%+ TrueFit™.',
    fullExplanation:
      'External applicants arriving via /careers/[slug] or /apply/[token] never burn your Sponsored ID Checks unless they first pass your Pre-ID logistics guardrails and score 40%+ on TrueFit™. Already-verified Ecosystem Professionals always apply at $0 checks used. Your Checks Used Ledger counts clearly from 25 down to 0.',
    kbQuery: 'Sponsored',
    relatedFaqIds: ['e3', 'e9', 'e15', 'ats3', 'ats13'],
  },
  {
    slug: 'reserve-top-up-pack',
    term: 'Unallocated Reserve Bucket & Reserve Top-Up Packs',
    shortLabel: 'Reserve Packs',
    category: 'Hiring & ATS',
    shortDefinition:
      'Optional non-expiring rollover ID-check packs (+25 for $50, +50 for $95, or +150 for $270) stored in your company balance and assignable to any high-volume role.',
    fullExplanation:
      'If an Active Open Role needs more than its 25 included Sponsored ID Checks, you can assign extra checks from your Unallocated Reserve Bucket. When that role closes or fills, any unused paid pack checks assigned to it return automatically to your Unallocated Reserve Bucket for future roles—never forfeited.',
    kbQuery: 'Reserve',
    relatedFaqIds: ['e3', 'e4', 'ats3', 'ats13'],
  },

  // ── MATCHING & SCREENING ───────────────────────────────────────────────
  {
    slug: 'truefit',
    term: 'TrueFit™ Score (Automatic Resume Matching)',
    shortLabel: 'TrueFit™',
    category: 'Matching & Screening',
    shortDefinition:
      'An objective 0–99% match score comparing an applicant’s verified skills, experience depth, credentials, and logistics against your role requirements.',
    fullExplanation:
      'TrueFit™ evaluates five weighted pillars—Core Competencies (50%), Skill Tenure (25%), Industry & Credentials (15%), Logistics & Pay (5%), and Execution & Communication (5%). Roles require a 40%+ match before an applicant can submit or use an employer-sponsored ID check, filtering out unqualified spam automatically at $0 cost.',
    kbQuery: 'TrueFit',
    relatedFaqIds: ['c10', 'e15', 'c6', 'c18'],
  },
  {
    slug: 'two-step-applicant-filter',
    term: 'Two-Step Applicant Filter',
    shortLabel: 'Two-Step Filter',
    category: 'Matching & Screening',
    shortDefinition:
      'Special Sauce’s front-door defense: Step 1 screens every applicant with Pre-ID guardrails and TrueFit™ at $0; Step 2 runs Stripe photo ID verification only on qualified matches.',
    fullExplanation:
      'Mass-apply bots and unqualified resumes are stopped in Step 1 before they ever touch your inbox or consume a Sponsored ID Check. Only applicants who pass your logistics guardrails and score 40%+ TrueFit™ advance to Step 2 (Stripe government photo ID + live selfie verification), ensuring every person in your Pipeline is both real and qualified.',
    kbQuery: 'TrueFit',
    relatedFaqIds: ['e15', 'e9', 'ats3', 'ats4'],
  },
  {
    slug: 'pre-id-guardrails',
    term: 'Pre-ID Logistics Guardrails (Dealbreakers)',
    shortLabel: 'Pre-ID Guardrails',
    category: 'Matching & Screening',
    shortDefinition:
      'Upfront $0 alignment checks—covering pay range, work model (Remote/Hybrid/On-site), location, and work authorization—confirmed before any ID check runs.',
    fullExplanation:
      'Configured inside Section 3 of the Role Builder (for Employers) and Match Preferences (for Professionals), Pre-ID guardrails stop mismatched expectations at the front door. Neither side wastes interviews or ID checks on roles with incompatible pay, commute, or work-authorization requirements.',
    kbQuery: 'dealbreakers',
    relatedFaqIds: ['c6', 'e15', 'ats3'],
  },
  {
    slug: 'work-authorization',
    term: 'Work Authorization Pre-Check',
    shortLabel: 'Work Authorization',
    category: 'Matching & Screening',
    shortDefinition:
      'An upfront confirmation of whether an applicant is legally authorized to work in the role’s location—checked at $0 before any ID verification runs.',
    fullExplanation:
      'Before spending one of your role’s sponsored Stripe ID checks, Special Sauce verifies alignment on pay range, work arrangement (Remote, Hybrid, On-site), location, and work authorization so both sides avoid wasted interviews.',
    kbQuery: 'dealbreakers',
    relatedFaqIds: ['c6', 'e15', 'ats3', 'ats14'],
  },
  {
    slug: 'intake-mode',
    term: 'Intake Mode',
    shortLabel: 'Intake Mode',
    category: 'Matching & Screening',
    shortDefinition:
      'A label tracking how a verified applicant entered your Hiring Pipeline: Sponsored ID Check, Verified Fast Pass, On-File Fast-Track, or Ecosystem Search Invite.',
    fullExplanation:
      'Used inside Pipeline filters, Reporting Studio, and Advanced BI Studio, Intake Mode shows whether an applicant verified via your Sponsored ID Check (/apply or /careers), applied in 1 click as an already-verified Professional (Verified Fast Pass), returned from your On-File Archive (On-File Fast-Track), or accepted a direct Talent Directory invitation (Ecosystem Search Invite).',
    kbQuery: 'Reporting',
    relatedFaqIds: ['ats5', 'ats9', 'ats10', 'ats11'],
  },

  // ── TRUST & PRIVACY ────────────────────────────────────────────────────
  {
    slug: 'stripe-identity',
    term: 'Stripe Photo ID & Live Selfie Verification',
    shortLabel: 'Stripe Photo ID Check',
    category: 'Trust & Privacy',
    shortDefinition:
      'A fast 60-second government photo ID and live-selfie match powered by Stripe Identity that proves every member is a real person—without Special Sauce storing raw ID photos.',
    fullExplanation:
      'To eliminate bots, fake applicants, and scam listings, both Employer Admins and Professionals verify their identity through Stripe Identity. Stripe handles the encrypted document scan and biometric match directly; Special Sauce only receives a verified pass/fail status and legal-name confirmation.',
    kbQuery: 'Stripe',
    relatedFaqIds: ['c1', 'c9', 'e1b', 'ats14'],
  },
  {
    slug: 'employer-3-layer-verification',
    term: '3-Layer Employer Verification',
    shortLabel: '3-Layer Verification',
    category: 'Trust & Privacy',
    shortDefinition:
      'The mandatory trust gate every Employer completes before going live: (1) corporate work-domain/DNS check, (2) 9-digit Federal EIN confirmation, and (3) Admin Stripe photo ID check.',
    fullExplanation:
      'Free consumer webmail (Gmail, Yahoo, Outlook) and burner domains are blocked at signup. By verifying the company’s domain, legal U.S. tax entity (EIN), and the identity of the real person running the account, Special Sauce guarantees Professionals that every live role comes from a real, verified organization.',
    kbQuery: 'Organization Verification',
    relatedFaqIds: ['e1', 'e1b', 'e8', 'c8'],
  },
  {
    slug: 'directory-privacy',
    term: 'Directory Privacy Controls (3-Way Visibility)',
    shortLabel: 'Privacy Controls',
    category: 'Trust & Privacy',
    shortDefinition:
      'Three plain-English visibility settings that let Professionals decide whether employers can find their profile in search or only see it on roles they apply to.',
    fullExplanation:
      'Professionals choose how their profile appears across three privacy modes—Open to Employers (searchable in the verified Talent Directory), Private Account (hidden from directory search; visible only on roles you apply to), or This Application Only (scoped strictly to that single employer). You can change your setting anytime from Match Preferences.',
    kbQuery: 'privacy',
    relatedFaqIds: ['c2', 'c16', 'e2'],
  },
  {
    slug: 'confidential-role',
    term: 'Confidential Role (Private Listing)',
    shortLabel: 'Confidential Role',
    category: 'Trust & Privacy',
    shortDefinition:
      'A role visibility option that hides an opening from your public /careers/[slug] portal and displays an Anonymous Company Teaser until you choose to share your company name.',
    fullExplanation:
      'Useful for executive replacements or sensitive hires, Confidential Roles are configured in Section 2 of the Role Builder. They never appear on your public Careers Portal and never emit public Google for Jobs JobPosting metadata—while still enforcing 40%+ TrueFit™ matching and Stripe photo ID verification.',
    kbQuery: 'Confidential',
    relatedFaqIds: ['ats3', 'ats4', 'e9'],
  },
  {
    slug: 'preferred-vs-legal-name',
    term: 'Preferred Name vs. Verified Legal Name',
    shortLabel: 'Preferred vs. Legal Name',
    category: 'Trust & Privacy',
    shortDefinition:
      'Your Preferred Name appears in your Profile and Secure Chat for everyday conversation, while your Verified Legal Name (from Stripe ID) is reserved for official ATS records, offers, and payroll packets.',
    fullExplanation:
      'Professionals can set an optional Preferred Name anytime on My Profile without affecting their verification status. Once they enter an employer’s Hiring Pipeline or receive an offer, their Verified Legal Name ensures accurate e-sign agreements and clean Gusto/ADP/QuickBooks payroll handoffs. Legal name changes (e.g., marriage) can be updated via a $5 self-service Stripe ID recheck.',
    kbQuery: 'Preferred Name',
    relatedFaqIds: ['all1', 'c2', 'e2', 'ats5', 'ats14'],
  },
  {
    slug: 'pay-masking',
    term: 'Automatic Interviewer Pay Masking',
    shortLabel: 'Pay Masking',
    category: 'Trust & Privacy',
    shortDefinition:
      'A built-in permission rule that hides salary ranges, formal offers, and company billing details from Interviewer seats while keeping resumes and scorecards visible.',
    fullExplanation:
      'Small and midsize teams often bring subject-matter experts or peers into interviews without wanting to share compensation bands or company billing. Assigning someone the Interviewer role automatically masks pay ranges, offer letters, and billing pages across the workspace.',
    kbQuery: 'Team Seats',
    relatedFaqIds: ['e6', 'ats1', 'ats2'],
  },
  {
    slug: 'conflict-recusal',
    term: 'Conflict-of-Interest Recusal',
    shortLabel: 'Recusal',
    category: 'Trust & Privacy',
    shortDefinition:
      'An Admin privacy control that blocks a specific teammate from viewing an individual applicant’s dossier, resume, scorecards, or Secure Chat threads.',
    fullExplanation:
      'Configured under Company & Portal → Team Seats → Recusals, Conflict-of-Interest Recusals protect fairness when a teammate knows an applicant personally (such as a relative or close friend). Recused seats are automatically excluded from that applicant’s Hiring Team chat room and evaluation records.',
    kbQuery: 'Recusal',
    relatedFaqIds: ['ats2', 'ats8'],
  },
  {
    slug: 'secure-chat-dock',
    term: 'Secure Chat Dock (AES-256-GCM)',
    shortLabel: 'Secure Chat Dock',
    category: 'Trust & Privacy',
    shortDefinition:
      'Built-in, encrypted workspace messaging featuring separate tabs for private internal Hiring Team discussion (Workspace rooms, Applicant rooms, 1-on-1 DMs) and direct Applicant threads.',
    fullExplanation:
      'Accessible from the floating dock across your Employer Dashboard and Triple-Pane Pipeline, Secure Chat keeps hiring discussions out of scattered emails and text messages. Recused seats are excluded automatically from restricted rooms, and every user can tune their Chat Email Notification Preferences (Instant, Digest, or Muted) directly from the dock.',
    kbQuery: 'Secure Chat',
    relatedFaqIds: ['ats8', 'e2', 'c20'],
  },

  // ── OFFERS & PAYROLL ───────────────────────────────────────────────────
  {
    slug: 'contract-to-hire',
    term: 'Contract-to-Hire ($0 Conversion)',
    shortLabel: 'Contract-to-Hire',
    category: 'Offers & Payroll',
    shortDefinition:
      'A direct hiring arrangement where a professional starts on a fixed-term contract and can convert to a full-time W-2 employee with $0 buyout or agency fees.',
    fullExplanation:
      'Because Special Sauce is software—not a staffing agency—you hire and convert professionals directly through your own HR and payroll workflow. You can send digital W-2, Contract-to-Hire, or 1099 / C2C agreements right inside your workspace with zero placement commissions.',
    kbQuery: 'Contract-to-Hire',
    relatedFaqIds: ['ats12', 'e10', 'c12', 'c19'],
  },
  {
    slug: 'direct-esign-offers',
    term: 'Direct W-2 & 1099 / C2C E-Sign Offers',
    shortLabel: 'E-Sign Offers',
    category: 'Offers & Payroll',
    shortDefinition:
      'Built-in electronic offer letters and contractor agreements featuring editable plain-English terms, 11:59:59 PM Central Time deadlines, and a SHA-256 locked signed PDF certificate.',
    fullExplanation:
      'Drafted inside Pipeline Dossier → Offer tab (masked from Interviewers), digital offers pre-fill the Professional’s Verified Legal Name and support Extend Deadline or Withdraw Unsigned Offer controls before signature. Once e-signed by the Professional on their dashboard, both sides immediately receive a tamper-evident Locked Signed Offer PDF.',
    kbQuery: 'Offer',
    relatedFaqIds: ['ats12', 'c19', 'e10'],
  },
  {
    slug: 'ready-for-payroll',
    term: 'Ready-for-Payroll Packet',
    shortLabel: 'Ready-for-Payroll Packet',
    category: 'Offers & Payroll',
    shortDefinition:
      'A 1-click ZIP & CSV export containing the electronically signed offer, resume, and verified identity summary—formatted for Gusto, ADP, QuickBooks, and Paychex.',
    fullExplanation:
      'Once an applicant electronically signs your offer, Special Sauce bundles their locked signed offer PDF, resume, EEOC-safe identity confirmation, and payroll-ready CSV into one download. It stops cleanly before sensitive tax/bank forms (W-4, W-9, Form I-9, SSNs) so those stay strictly inside your payroll provider.',
    kbQuery: 'Payroll',
    relatedFaqIds: ['ats12', 'e6', 'e10'],
  },
  {
    slug: 'career-gift-voucher',
    term: 'Career Gift Voucher (SS-GIFT-XXXX-XXXX)',
    shortLabel: 'Gift Voucher',
    category: 'Offers & Payroll',
    shortDefinition:
      'A $5 non-expiring single-use voucher code that waives a Professional’s one-time Stripe photo ID verification fee—available individually or in packs of 5, 10, or 25.',
    fullExplanation:
      'Anyone (career coaches, universities, nonprofits, friends, or mentors) can purchase Career Gift Vouchers at /gift without creating an account. Each SS-GIFT-XXXX-XXXX code never expires, unlocks $0/mo free-for-life Verified Professional access for one recipient, and is redeemed in seconds during onboarding or on Membership & Plan Settings.',
    kbQuery: 'Gift Voucher',
    relatedFaqIds: ['c17', 'c7', 'all5'],
  },
]

export const GLOSSARY_BY_SLUG: Record<string, GlossaryEntry> = Object.fromEntries(
  GLOSSARY_ENTRIES.map((entry) => [entry.slug, entry])
)
