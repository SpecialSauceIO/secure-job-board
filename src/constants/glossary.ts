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
  {
    slug: 'ats',
    term: 'Applicant Tracking System (ATS)',
    shortLabel: 'ATS',
    category: 'Hiring & ATS',
    shortDefinition:
      'Software that organizes every open role, applicant profile, interview scorecard, and offer letter in one central hiring workspace.',
    fullExplanation:
      'Instead of juggling resume attachments in email threads and spreadsheets, an Applicant Tracking System (ATS) keeps your entire hiring team aligned in one place. Special Sauce includes a full flat-rate ATS for small and midsize businesses—with unlimited team seats at $0/user, built-in identity verification, and automated resume matching.',
    kbQuery: 'Employer Workspace',
    relatedFaqIds: ['e4', 'e17', 'ats1'],
  },
  {
    slug: 'hiring-pipeline',
    term: 'Hiring Pipeline',
    shortLabel: 'Hiring Pipeline',
    category: 'Hiring & ATS',
    shortDefinition:
      'A step-by-step board showing where every verified applicant stands—from New Application through Screening, Interview, Offer, and Hired.',
    fullExplanation:
      'Your Hiring Pipeline lets managers and recruiters see every applicant at a glance, open their verified profile and resume side-by-side, schedule interviews, collect team scorecards, and send digital offers—all without leaving the workspace.',
    kbQuery: 'Pipeline',
    relatedFaqIds: ['ats5', 'e6', 'e2'],
  },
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
    relatedFaqIds: ['c10', 'e15', 'c6'],
  },
  {
    slug: 'careers-portal',
    term: 'Hosted Careers Portal',
    shortLabel: 'Careers Portal',
    category: 'Hiring & ATS',
    shortDefinition:
      'Your company’s dedicated public jobs page (/careers/your-company) where applicants can browse open roles and apply with tracked links or QR codes.',
    fullExplanation:
      'Every Employer Workspace includes a branded Careers Portal you can link directly from your website, social channels, or job flyers. Each open role also gets a shareable apply link and printable QR code so you can see which sources bring qualified hires.',
    kbQuery: 'careers',
    relatedFaqIds: ['e9', 'ats3', 'e15'],
  },
  {
    slug: 'interview-scorecard',
    term: 'Structured Interview Scorecard',
    shortLabel: 'Interview Scorecard',
    category: 'Hiring & ATS',
    shortDefinition:
      'A consistent evaluation form interviewers fill out after meeting an applicant so hiring decisions stay fair, documented, and easy to compare.',
    fullExplanation:
      'Instead of scattered sticky notes or vague impressions, Structured Interview Scorecards capture clear ratings and notes tied directly to the role’s core criteria. Hiring managers can review every teammate’s feedback side-by-side inside the applicant’s profile.',
    kbQuery: 'scorecard',
    relatedFaqIds: ['ats5', 'ats1', 'e6'],
  },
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
    relatedFaqIds: ['ats6', 'e10', 'c12'],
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
    relatedFaqIds: ['e6', 'ats1'],
  },
  {
    slug: 'on-file-archive',
    term: 'On-File Talent Archive',
    shortLabel: 'On-File Archive',
    category: 'Hiring & ATS',
    shortDefinition:
      'Your company’s private library of past verified applicants, notes, and Priority On-File tags—ready to re-engage anytime a new role opens.',
    fullExplanation:
      'Great applicants you couldn’t hire today shouldn’t disappear into old folders. Your On-File Talent Archive preserves verified profiles, interview notes, and archive status tags even between hiring cycles so you can fast-track top past applicants into future openings.',
    kbQuery: 'Archive',
    relatedFaqIds: ['ats7', 'ats4', 'e4'],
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
    relatedFaqIds: ['ats6', 'e6', 'e10'],
  },
  {
    slug: 'directory-privacy',
    term: 'Directory Privacy Controls',
    shortLabel: 'Privacy Controls',
    category: 'Trust & Privacy',
    shortDefinition:
      'Three plain-English visibility settings that let Professionals decide whether employers can find their profile in search or only see it on roles they apply to.',
    fullExplanation:
      'Professionals choose how their profile appears across three privacy modes—Open to Employers (searchable in the verified directory), This Application Only (visible only to employers they apply to), or Private Account (hidden from search). You can change your visibility setting anytime from your dashboard.',
    kbQuery: 'privacy',
    relatedFaqIds: ['c2', 'c16', 'e2'],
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
    relatedFaqIds: ['c6', 'e15', 'ats8'],
  },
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
    relatedFaqIds: ['c1', 'c9', 'e1b', 'ats8'],
  },
]

export const GLOSSARY_BY_SLUG: Record<string, GlossaryEntry> = Object.fromEntries(
  GLOSSARY_ENTRIES.map((entry) => [entry.slug, entry])
)
