# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` or bypass `verify_ops_dependencies.py`.
- Plain English UI: Professional, Protected Role, Employer Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), Practice Mode, On-File Archive, Direct W-2 / Contract-to-Hire. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) Employer CTAs/Verification, Cobalt/Sky (`#0077D4` / `#38bdf8`) Professionals/Ecosystem, muted Amber notices, zero purple/indigo.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time Stripe ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life, unlimited 40%+ TrueFit™ applications, equal directory visibility, unlimited inbound invites, $5 legal-name recheck. Legacy $12/$19 DB/checkout compatibility intact.
  - Employers: Practice Mode ($0/mo, 3-layer work-domain gate, no card), Employer Workspace ($99/mo, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, $0 Direct W-2 & 1099/C2C fees), Active Open Role (+$99 / 30d, 25 Sponsored ID Checks), Extra ID Check Packs: +25/$50, +50/$95, +150/$270 (internal ledger `[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 ea, 1/5/10/25 packs, never expire), single-use waiver, WF5 12th telemetry sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback Stream; paid monthly tiers & inherited Employer seats unlock 2-Way US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Hiring Bridge (Waves 1–9, `6905256`..`4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Org Verification, Support Desk, `ss_inv_` Bridge, 40%+ TrueFit, Tab 7, Ops Vault, 12/12 `ops-health`.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — ATS nav, Two-Lane Directory, `/careers/[slug]`, Dossier, scorecards, W-2/1099 e-sign offers, Payroll ZIP/CSV, Reporting Studio, $0 Practice Mode, $99/mo + $99/Role, `[BRIDGE_RESERVE:N]`.
- [x] Public Copy, 3-Layer Domain Gate, Free-for-Life, Preferred Name Chat & $5 Gifts (`51f5fed`, `80e438b`, `7cec681`).
- [x] Special Sauce 1.5 Waves 1–3 (`000c82d`, `545cc88`, `6207740`) — `/apply/[token]`, 3-way privacy, Tab 9b guard, ID-check ledger (`25 to 0`) + `+10` grace, 4-role RBAC + inherited 2-way support.
- [x] KB Overhaul, Paid ATS Manual Paygate & Daily E2E Sync (`d571f37`, `b674ab1`, `82bf41f`) — Synced `faqs.ts` + `ops-store.ts`, `ats1`..`ats8`, Groq Concierge, `/api/kb/telemetry`, 6/6 `verify_daily_workflows.mjs`.
- [x] Public Redesign & Legal/Workspace Unification (`1aedba1`..`8c40600`, `2f12927`, `563445f`) — Option A hero, `DirectHireScrollStage`, `HiringCostComparator`, `/terms` & `/privacy` (`Dec 22, 2026`), `$99/mo Employer Workspace`.
- [x] Internal UI Polish Waves 1–3B (`83d93c6`, `112fa70`, `d49dd1d`, `c22fdaa`) — `.ss-internal-ui` (`Manrope` + `JetBrains_Mono`), `DashboardNav`, Employer ATS B2, collapsible `SecureChatDock` (Applicants + Hiring Team AES-256-GCM), shared Scorecard/Logistics templates, org RBAC/recusal vault (`employer-rbac-vault.ts`), Named Custom Roles & per-seat overrides.
- [x] Internal UI Polish Wave 4 (`1667ea6`) — 25 Professional Workspace files upgraded to B2 Accent-Rail Ledger, 3-way Directory Visibility, Preferred vs. Legal Name boundaries, Unlimited 40%+ TrueFit™ Free-for-Life parity.
- [x] Internal UI Polish Wave 5 (`f591533`) — Support Center, Guides, Pre-ATS Purge & Light Slate Normalization (`data-ss-theme="light-slate"` across Employer ATS, Reporting Studio, Pipeline, Directory, Company & Portal, KB & Support, Membership, `DashboardNav.tsx`, `SecureChatDock.tsx`, Professional Workspace; deleted dead pre-ATS routes `/hiring-bridge`, `/talent-shield`, `/inbound-shield`, `/shield` with Tab 7b guard; post-wave 12/12 `ops-health` & 6/6 Playwright E2E verified).

## Pending Localhost / Staging QA (`staging`)
- [ ] **ATS Completeness Batch 1** (`staging` unstaged) — Resizable Triple-Pane Interview Layout (`SecureChatDock` + Side-by-Side Resume Slide-Out Drawer + Dossier Drawer with matching 6px x 27px left-edge pull tabs, `localStorage` width persistence, viewport-safe proportional clamping, iframe pointer-events drag guard, and 2-Stage Privacy Handshake gated signed PDF URLs with Chromium `#toolbar=0&navpanes=0&scrollbar=1&view=FitH`), Contract-to-Hire Formal E-Sign Offer Mode (`contract_to_hire` with initial contract period & Direct W-2 conversion terms across Offer Builder, Professional Offer Card, Resend emails, Locked Signed PDF + SHA-256 certificate, and Payroll ZIP/CSV), Central Time (`America/Chicago` 23:59:59) server-side offer expiration enforcement + Extend Deadline & Withdraw Unsigned Offer controls, and Single-Applicant On-File Archive Polite Status Email Toggle (`anti_ghosting_notified_at` duplicate guard, zero internal note/scorecard/reason leakage).

## Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
