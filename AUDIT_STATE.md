# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` or bypass `verify_ops_dependencies.py`.
- Plain English UI: Professional, Protected Role, Employer Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), Practice Mode, On-File Archive, Direct W-2 / Contract-to-Hire. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) Employer CTAs/Verification, Cobalt/Sky (`#0077D4` / `#38bdf8`) Professionals/Ecosystem, muted Amber notices, zero purple/indigo.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time Stripe ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life, uncapped 40%+ TrueFit™ applications, equal directory visibility, unlimited inbound invites, $5 legal-name recheck. Legacy $12/$19 UI tiers retired; Tab 8 DB/checkout compatibility intact.
  - Employers: Practice Mode ($0/mo, 3-layer work-domain gate, no card), Base Workspace ($99/mo, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, $0 Direct W-2 & 1099/C2C fees), Active Open Role (+$99 / 30 days, 25 Sponsored Stripe ID Checks), Bridge Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 ea, 1/5/10/25 packs, never expire), single-use waiver, WF5 12th telemetry sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback Stream; paid monthly tiers unlock 2-Way US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Verified Hiring Bridge (Waves 1–9, `6905256`..`4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Org Verification, Support Desk, Hiring Bridge (`ss_inv_`), 40%+ TrueFit Gate, Legal Name Match, Tab 7 Containment, AES-256-GCM Ops Vault, 12/12 `ops-health` sensors.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — ATS nav, Two-Lane Talent Directory, `/careers/[slug]`, Pipeline Dossier, scorecards, W-2/1099 e-sign offers, Ready-for-Payroll ZIP/CSV, Reporting Studio, $0 Practice Mode, $99/mo Base + $99/Active Role, `[BRIDGE_RESERVE:N]` close rollback.
- [x] Public Copy Declutter, 3-Layer Work-Domain Gate, Free-for-Life Unification, Preferred Name Chat, Split Pricing & $5 Career Gift Vouchers (`51f5fed`, `80e438b`, `7cec681`).
- [x] Special Sauce 1.5 — Wave 1 (`000c82d`) — Retired legacy vault masking; 5-panel `/dashboard/profile` accordion; `/apply/[token]` direct-hire ATS portal (`apply-portal.ts`, `/api/apply/guest-intake`, `ApplyPortalClient.tsx`) with 3-way privacy selector and Turbopack-safe redirects.
- [x] Special Sauce 1.5 — Wave 2 + UX Polish (`545cc88`) — Tab 9b Turbopack guard; ID-check ledger (`25 to 0`) + `+10` grace cushion + plain-English Roles strip; 4-role RBAC (`employer-rbac.ts`) + Team Seats Matrix + pinned Dossier header + `useExclusiveStickyAccordion`.
- [x] Special Sauce 1.5 — Wave 3 (`6207740`) — Inherited 2-way support for 4-role ATS seats (`support/page.tsx`, `dashboard/actions.ts`, `ops-bridge.ts`), Tab-5 `$0/mo` Blocker intake (`SupportCenterClient.tsx`, `support/actions.ts`), logged-out `/apply/[token]` drawer + `/api/apply/blocker-report`, `12/12` healthy `ops-health`.
- [x] Knowledge Base Overhaul, Paid Employer ATS Manual Paygate, Tier-1 Deflection & Daily E2E Sync (`d571f37`, `b674ab1`, `82bf41f`) — Synced `faqs.ts` + `ops-store.ts`, 8-chapter Paid ATS Manual (`ats1`..`ats8`, `includePaidEmployerAts`), `resolveSupportEntitlementForUser`, Groq `120b`/`20b` Concierge (`$0` fallback), `/api/kb/telemetry`, 6/6 `verify_daily_workflows.mjs`.

## Pending Localhost / Staging QA (`staging`)
- [ ] Employer-First Homepage Redesign & Version Scrub (`1aedba1` — `page.tsx`, `ProblemSolvedScrollStage.tsx`, `DirectHireScrollStage.tsx`, `HiringCostComparator.tsx`, `faqs.ts`, `SupportCenterClient.tsx`, `dashboard/support/actions.ts`) — 6-slide 15s Option A hero, Rose strike bar + Emerald `Problem Solved.`, sticky `Your Hiring Process, All in One Place.`, 2-card `Hire More. Spend a Fraction.` comparator, and customer-facing `1.5` scrub.
- [ ] Homepage + Header/Footer Plain-English Copy Polish (`PublicHeader.tsx`, `PublicFooter.tsx`, `page.tsx`, `ProblemSolvedScrollStage.tsx`, `DirectHireScrollStage.tsx`, `HiringCostComparator.tsx`) — Site-agnostic, zero-insider-context plain-English pass across nav dropdowns, footer, 6 hero slides, `Problem Solved.` (`ATS (Applicant Tracking System)` defined on first body appearance), `DirectHireScrollStage`, `HiringCostComparator`, and closing CTA band; `Stripe`, parenthetical `TrueFit™`, and layout/href invariants preserved.

## Next Feature Queue & Deferred Modules
- [ ] Secondary public pages alignment (`/employer-pricing`, `/how-it-works`, `/about`) and compact tablet-style Secure Chat UI restyle
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
