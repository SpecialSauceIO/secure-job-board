# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI for all repo ops (`ss status`, `ss find`, `ss audit-copy`, `ss audit-security`, `ss inspect`, `ss patch --json`, `ss verify-local`, `ss stage`, `ss prod`) in `text` fences only.
- One Page / One Feature per chat (retire chat after `ss prod` or ~15 turns).
- Plain English across customer-facing UI; zero 'Candidate', 'job marketplace', 'sandbox', 'double-blind', or 'cohort'; official positioning: "The World's First Secured Workforce Ecosystem".
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search (`it`, `aws`, `okr`).
- Employer-First Flywheel & Verified Hiring Bridge (renaming Employer Talent Shield): Position SpecialSauce.io as the Employer's complete hiring home (replacing bot-filled job boards, broken ATS filters, and recruiting firm markups) with Verified Hiring Bridge links (`ss_inv_`) as the bridge into Protected Roles. 100% of external marketing targets Employers; Employers hydrate the ecosystem organically.
- Employer Base Membership + Included Active Protected Roles & $199 Extra Role Slot Architecture (Zero Pay-to-Play Risk): Permanent Base Ecosystem Memberships — Starter ($299/mo, 2 reusable Active Protected Roles w/ up to 25 sponsored Bridge checks/role, 2 seats, 10 Accepted-Only Outbound Invitations/mo), Growth ($599/mo, 5 reusable Active Protected Roles w/ up to 50/role, 5 seats, 35 Invitations/mo, -1% W-2 discount), and Enterprise ($999/mo, 15 reusable Active Protected Roles w/ up to 100/role, Unlimited seats, 120 Invitations/mo, -2% W-2 discount, Workday/Greenhouse sync) — paired with a flat $199 Extra Protected Role Slot overflow add-on (+1 concurrent role w/ up to 25 pre-gated Bridge checks whenever all included plan slots are active). External applicants via Verified Hiring Bridge (`ss_inv_`) pass a Pre-Stripe Qualification Gate (pay, location, and minimum experience) before verifying for $0 up to that role's sponsored cap; already-verified Ecosystem Professionals always apply unlimited at $0 without consuming the external cap; direct public Professional sign-ups retain the $5 One-Time Verification Fee.
- Employer Identity Visible by Default: Verified Employer company names are shown by default across Verified Hiring Bridge links and Protected Roles so applicants coming from LinkedIn or careers pages see a seamless, trusted brand match. Privacy remains centered on employed Professionals (2-Stage Privacy Handshake & Private Resume Vault), while ID verification + the 40%+ TrueFit Score™ floor block bots and unqualified spam.

## Completed & Live on Production (`origin/main`)
- [x] Resume Auto-Fill & Profile Editor
- [x] Employer One-Click Role Generator
- [x] Employer Talent Search
- [x] Professional Job Discovery
- [x] Professional Overview
- [x] Outbound Applications
- [x] Professional Invitations
- [x] Match Preferences
- [x] Employer Manage Roles & Inbound Applicants

- [x] Support & Membership / Plan Settings

- [x] Auth, Signup & Onboarding

- [x] Public Marketing & Pricing

- [x] Public Security & Legal + Dashboard Wrappers

- [x] Employer Organization, Verification, Team Seats & HR Sync

- [x] Secondary Dashboard Views
- [x] Operations Console
- [x] Public About Page & Single-Row Footer Parity
- [x] Employer Practice Mode Role Drafting, Overview & Edit Parity
- [x] Professional $5 Month 1 Upgrade Credit & Pricing Copy Parity
- [x] Secured Workforce Ecosystem Positioning Parity
- [x] Personal Inbound Shield & Single-Use Recruiter Airlock
- [x] Employer Talent Shield Outbound Sourcing & Inbound DM Gate
- [x] Dashboard Responsiveness, Sign-Out Queue Bypass & Sent Invitations Scroll Lock
- [x] Employer W-2 Contract Track, Lifecycle Safeguard Modals & Post-Wrap-Up Hardware Controls
- [x] Safeguarded Employer Role Deletion
- [x] Sitewide Verbiage Parity Wave 1 — Homepage, Workflows & Shared FAQs
- [x] Sitewide Verbiage Parity Wave 2 — Pricing, About, Security, Membership & Ops Console
- [x] Dedicated Shield & Hiring Track Guides + U.S. EOR Partner Clarity

- [x] Homepage 6-Slide Hero Carousel & Category Opening Slide
- [x] 41-FAQ Self-Service & W-2 U.S. EOR Knowledge Base Sync
- [x] Next.js 16.4.6 Active LTS Security Upgrade
- [x] TrueFit Daily Calibration JSON-Mode Resilience & Ops Alert Routing

- [x] BOSS Partner API W-2 EOR Placement Handoff & Onboarding Safeguards
- [x] W-2 Contract-to-Hire Nomenclature & Thread Polling Responsiveness
- [x] BOSS W-2 Legal Entity, Timecard Approver, Worksite & Onboarding Disclosure Parity
- [x] Employer Organization W-2 EOR Defaults & Auto-Inheritance
- [x] Flexible W-2 Contract-to-Hire Ramp-Up Duration & Lifecycle Extension Parity
- [x] Unified Employer Role Hiring & Employment Track Selector
- [x] Professional My Placements Hub & Consolidated Match Preferences
- [x] Multi-Seat Protected Role Capacity, Slot Accounting & Auto-Close
- [x] White-Label W-2 Payroll & Contract-to-Hire Public, Legal & FAQ Parity
- [x] White-Label W-2 Payroll Dashboard & Role Forms Wave 2

- [x] White-Label W-2 Payroll Wave 3 — Secure Thread Offer Drawer, Lifecycle Notifications & Outbound Emails

- [x] Wave 1 Webhook, Cron, Ops Ingest & Stripe Checkout Tier-Binding Security Hardening

- [x] Wave 2 Trusted Origin, Ops Telemetry Auth & Credential Hygiene Hardening

- [x] Wave 3 Auth Redirect, Password-Reset Origin, Crypto Key & Stripe Webhook Security Hardening

- [x] Wave 4 Dashboard Server-Action, Enterprise ATS SSRF & AES-256-GCM Secret Vault Hardening

- [x] Wave 5 Server-Action Privilege, Raster Logo Upload, Status Banner & CLI Security Audit Hardening

- [x] Wave 6 Final `secure-job-board` Security Sweep — Identity Session Binding, Seat Privilege Boundaries, Encrypted Tag Preservation & Image/Upload Hardening

- [x] Wave 7 Final Operations Console Security Hardening & 7-Wave Audit Closeout

- [x] Legacy BOSS Partner API Retirement & Provider-Agnostic W-2 EOR Handoff
- [x] Built-In W-2 Employer of Record Clarity, 4-Path Visual Hiring Flowchart & Tiered Markup Parity
- [x] Stacked Public Built-In W-2 Hiring Floater & Plain-English Homepage Alignment
- [x] Wave 8 Resume Upload Security Gate Enforcement & Auth Callback Role Hardening
- [x] Wave 9 Global HSTS/CSP Headers, DNS-Pinned ATS Webhooks & AES-256-GCM Ops Vault Encryption

- [x] Ascen White-Label W-2 EOR Integration Scaffold & Webhook Boilerplate
- [x] Employer Base Membership

- [x] Wave 3 Public Navigation & Deep-Link Polish
- [x] Personal Inbound Shield
- [x] Sitewide Protected Applications Nomenclature Parity
- [x] Operations Console KB Sync & Shared FAQ Bridge Parity
- [x] Canonical Route Architecture Wave 1 — Professional Signup, Verified Hiring Bridge & How It Works
- [x] Canonical Route Architecture Wave 2 — Employer Workspace Slug Alignment
- [x] Canonical Route Architecture Wave 3 — Professional Workspace Slug Alignment
- [x] Operations Console Unit Economics v6.0 Simulator Parity
- [x] Operations Console Employer Directory, Analytics & Live Telemetry Pricing Parity
- [x] Daily Executive Digest Practice Mode, Base Membership & Protected Applications Parity
- [x] Public Copy Scannability Waves A–C — Pricing, Homepage, How It Works, About & Built-In W-2 Hiring
- [x] Public Visual Upgrade Wave 1 — Verified Hiring Bridge 60fps Scroll Stage & Visual Guide
- [x] Public Visual Upgrade Wave 2 — How It Works 60fps Circular Lifecycle & Interactive Privacy Vault
- [x] Public Visual Upgrade Wave 3 — Built-In W-2 Hiring 60fps 4-Path Scroll Stage & Sitewide W-2 Discount Copy Parity
- [x] Public Visual Upgrade Wave 4 — Security & Privacy 60fps 4-Layer Defense Stage & Canonical Professional CTA
- [x] Architectural Midnight Public Footer, Flat-2D Social Pill Badges & Floating Corner Pill Retirement
- [x] Option A Public-Site Architectural Dark-Slate Palette Alignment & 2-Stage Privacy Vault Copy Parity
- [x] Homepage Hero Slide 3 Two-Row Fit & Problem Solved Scroll Anchor
- [x] Homepage Hero Sticky Header Top Clearance Polish
- [x] Public Header About Dropdown, Active Route Highlighting & Homepage/About Conversion Polish — converted desktop and mobile `About` navigation into a unified menu linking to `/about`, `/security`, and `/faq`, added URL-aware active highlighting
- [x] Public Guide Closing Conversion Bands, Flat-2D Pricing Hero & Employer-First FAQ Parity — added closing conversion bands before `PublicFooter` across `/how-it-works`, `/hiring-bridge`, and `/w2-hiring` while keeping dashboard wrappers isola
- [x] Signup, Login & Onboarding Option A Dark-Slate Funnel & Plan Handoff Parity — unified all auth and onboarding routes on native `#020617` / `#0b1220` / `#0f172a` dark slate with fixed `PublicHeader` top clearance and `PublicFoote
- [x] Legal & Verified Hiring Bridge Token Option A Dark-Slate Parity — unified `/privacy`, `/terms`, `/hiring-bridge/[token]`, and `/shield/[token]` on native `#020617` / `#0b1220` / `#0f172a` dark slate with fixed `Publi
- [x] Public Fallback Boundaries, Dashboard Guide Wrappers & Shared Workspace Shell Option A Parity — upgraded public 404 and root runtime error boundaries to Option A `#020617` / `#0b1220` / `#0f172a` dark slate with fixed `PublicHeader` `pt-28 sm:pt-

- [x] Inner Dashboard Workspace Option A Dark-Slate, Live Ecosystem Copy & 1-Shot Drift Scanner Parity — remapped `html.dark` indigo overrides in `globals.css` to Option A Institutional Cobalt / Sky while preserving `overflow-x: clip` and `a11yColorTiles`
- [x] Mode Switcher Single-Row Lock & Two-Row Account Dropdown Plan Display (`src/app/dashboard/jobs/page.tsx`, `src/components/EmployerCandidateSearch.tsx`, `src/app/dashboard/layout.tsx`, `src/components/DashboardNav.tsx` — locked `Live Ecosystem` and `Practice Mode` toggle pills onto a single non-wrapping row and formatted desktop and mobile account menu plan summaries across two full-width rows with plan name on top and application or invitation/seat allowance underneath)
- [x] Employer & Professional Workspace Option A Dark-Slate, Linked Status Pills, Protected Roles Copy & Strict True Horizon Gate (`src/app/dashboard/employer/jobs/page.tsx`, `src/components/EmployerJobsTableClient.tsx`, `src/app/dashboard/employer/shield/page.tsx`, `src/app/dashboard/employer/organization/page.tsx`, `src/app/dashboard/employer/billing/page.tsx`, `src/app/dashboard/billing/page.tsx`, `src/app/dashboard/applications/page.tsx`, `src/app/dashboard/requests/page.tsx`, `src/app/dashboard/placements/page.tsx`, `src/app/dashboard/profile/page.tsx`, `src/lib/true-horizon-engine.ts` — eliminated remaining indigo and light-only classes in favor of Option A dark slate and Institutional Cobalt / Sky, aligned Protected Roles and Built-In W-2 Hiring and 2-Stage Privacy Vault plain-English copy, linked status and balance pills, made Placements KPI cards clickable filters, and gated `isTrueHorizonDlcEnabled()` strictly behind `NEXT_PUBLIC_ENABLE_TRUE_HORIZON`)
- [x] Verified Hiring Bridge Wave 1 — Pre-Stripe Resume TrueFit™ Gate, 1-Attempt Role Lock, $5 Explorer Pivot & Direct Auth/Stripe Return Flow (`src/lib/inbound-shield.ts`, `src/lib/trusted-origin.ts`, `src/app/dashboard/actions.ts`, `src/app/api/identity/create-session/route.ts`, `src/app/shield/[token]/page.tsx`, `src/app/signup/professional/page.tsx`, `src/app/signup/actions.ts`, `src/app/login/page.tsx`, `src/app/login/actions.ts`, `src/app/auth/callback/route.ts`, `src/app/onboarding/page.tsx`, `next.config.ts` — moved automated PDF/DOCX/TXT resume parsing and at least 40% TrueFit™ alignment ahead of Employer-Sponsored Stripe Identity, added irreversible per-role 1-attempt lock ledger `bridge_truefit_ledger_v1.json` across job plus user, job plus normalized email, and single-recipient tokens without locking corrupt or non-resume uploads, pivoted under 40% applicants to the $5 Explorer Verification with zero exact numeric score disclosure, wired end-to-end $0 Bridge signup, 6-digit OTP, login, callback, onboarding escape-hatch banner, and direct Stripe Identity return to `/hiring-bridge/[token]`, increased Server Action resume body limit to 10 MB, hardened single-source-of-truth `experience_years` extraction and `profiles` persistence, and added smooth scroll-to-top on Bridge state transitions)

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027)
