# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` or bypass `verify_ops_dependencies.py`.
- Plain English UI: Professional, Protected Role, Employer Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), Practice Mode, On-File Archive, Direct W-2 / Contract-to-Hire. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) Employer CTAs/Verification, Cobalt/Sky (`#0077D4` / `#38bdf8`) Professionals/Ecosystem, muted Amber notices, zero purple/indigo.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time Stripe ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life, uncapped 40%+ TrueFit™ applications, equal directory visibility, unlimited inbound invites, $5 legal-name recheck. Legacy $12/$19 UI tiers retired; Tab 8 DB/checkout compatibility intact.
  - Employers: Practice Mode ($0/mo, 3-layer work-domain gate, no card), Employer Workspace ($99/mo, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, $0 Direct W-2 & 1099/C2C fees), Active Open Role (+$99 / 30 days, 25 Sponsored Stripe ID Checks), Bridge Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 ea, 1/5/10/25 packs, never expire), single-use waiver, WF5 12th telemetry sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback Stream; paid monthly tiers unlock 2-Way US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Verified Hiring Bridge (Waves 1–9, `6905256`..`4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Org Verification, Support Desk, Hiring Bridge (`ss_inv_`), 40%+ TrueFit Gate, Tab 7 Containment, AES-256-GCM Ops Vault, 12/12 `ops-health`.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — ATS nav, Two-Lane Talent Directory, `/careers/[slug]`, Dossier, scorecards, W-2/1099 e-sign offers, Ready-for-Payroll ZIP/CSV, Reporting Studio, $0 Practice Mode, $99/mo Base + $99/Active Role, `[BRIDGE_RESERVE:N]` rollback.
- [x] Public Copy, 3-Layer Domain Gate, Free-for-Life, Preferred Name Chat & $5 Gifts (`51f5fed`, `80e438b`, `7cec681`).
- [x] Special Sauce 1.5 Waves 1–3 (`000c82d`, `545cc88`, `6207740`) — `/apply/[token]` portal, 3-way privacy, Tab 9b Turbopack guard, ID-check ledger (`25 to 0`) + `+10` grace, 4-role RBAC + inherited 2-way support, `12/12` `ops-health`.
- [x] Knowledge Base Overhaul, Paid ATS Manual Paygate & Daily E2E Sync (`d571f37`, `b674ab1`, `82bf41f`) — Synced `faqs.ts` + `ops-store.ts`, `ats1`..`ats8`, Groq Concierge, `/api/kb/telemetry`, 6/6 `verify_daily_workflows.mjs`.
- [x] Public Redesign, Pricing Itemization & Remaining Surfaces (`1aedba1`..`8c40600`) — 6-slide Option A hero, `DirectHireScrollStage`, `HiringCostComparator`, plain-English pricing/about/how-it-works/security/gift/faq parity, OG/Twitter cards.
- [x] Legal Overhaul & `Employer Workspace ($99/mo)` Unification (`2f12927`, `563445f`) — Aligned `/terms` & `/privacy` (`December 22, 2026`); unified `$99/mo Employer Workspace` naming across web, Stripe & Ops Console.
- [x] Internal UI Polish Wave 1 (Scoped Dashboard Shell + Employer ATS Workspace, `83d93c6`) — Loaded `Manrope` + `JetBrains_Mono` under `/dashboard` (`.ss-internal-ui`) with Option A `#020617`/`#0b1220`/`#0f172a` B2 Accent-Rail Ledger surfaces, borderless `12%` tonal capsules, hairline KPI strips, and `13px`/`15px`/`32px` typography; public surfaces untouched.
- [x] Internal UI Polish Wave 2 (Drawer-Aware Secure Chat Dock & Hiring Team Chat, `112fa70`) — Collapsible `SecureChatDock` with `6px` left-edge pull tab, flush Dossier alignment, drag-resize, Two-Lane `Applicants` + `Hiring Team` rooms/huddles/DMs (AES-256-GCM), `Preferred First Name` external boundary, and First-Unread Resend batch email alerts.
- [x] Internal UI Polish Wave 3 (Employer ATS Sub-Views + Collaborative ATS & Secure Chat Refinements, `d49dd1d`) — Upgraded 6 ATS sub-views to B2; deduplicated `SecureChatDock` lanes & auto-provisioned RBAC-filtered applicant channels; added AI Interview Brief copy buttons, AES-256-GCM org-shared Scorecard & Pre-ID Logistics templates with Workspace Defaults, editable criteria, scorecard removal, Gate Mode `i` popover, and sticky Role Builder footer clearance.

## Pending Localhost / Staging QA (`staging`)
- [ ] Internal UI Polish Wave 3B (Granular Custom ATS Roles, Per-Seat Overrides & Conflict-of-Interest Recusals) — AES-256-GCM org RBAC/recusal vault (`resumes/_isolated_employer_rbac/{orgId}/rbac_policy_v1.json`), central `resolveEmployerSeatAccess` resolver, 4 presets + Named Custom Roles, 5-group per-seat overrides with Owner lockout guard, Owner/Admin Role & Dossier Recusals Registry + 1-click Dossier Self-Recusal, server-side ATS/chat/huddle/email enforcement, and live huddle audience copy.

## Next Feature Queue & Deferred Modules
- [ ] Internal UI Polish Wave 4 — Professional Dashboard & Application Workspace B2 upgrade.
- [ ] Internal UI Polish Wave 5 — Shared Support, Profile, Settings & Membership B2 parity sweep.
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
