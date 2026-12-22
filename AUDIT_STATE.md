# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI for repo ops (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` directly or bypass `verify_ops_dependencies.py`.
- Plain English across UI: Professional, Protected Role, Employer Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), Interactive Practice Mode, On-File Archive, Direct W-2 Hire / Contract-to-Hire. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) for Employer primary actions & Verification badges, Cobalt/Sky (`#0077D4` / `#38bdf8`) for Professionals/Ecosystem chrome, muted Amber for Practice Sample / urgent notices, zero purple/indigo.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) and whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time direct ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life with uncapped 40%+ TrueFit™ applications, equal merit-based directory visibility, unlimited inbound invitations, and $5 self-service legal name ID recheck. Legacy $12/$19 UI tiers retired with Tab 8 DB/checkout compatibility intact.
  - Employers: Interactive Practice Mode ($0/mo, 3-layer work-domain gate, no card), Base Workspace ($99/mo, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, $0 Direct W-2 & 1099/C2C commission), Active Open Role (+$99 / 30 days, 25 Sponsored Stripe ID Checks), Bridge Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 each in 1/5/10/25 packs, never expire), single-use fee waiver for unverified Professionals, WF5 12th telemetry sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback Stream; paid monthly tiers unlock 2-Way 1-on-1 US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Verified Hiring Bridge (Waves 1–9, `6905256`..`4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Applications, Org Verification, Support Desk, Hiring Bridge (`ss_inv_`), Pre-Stripe 40%+ TrueFit Gate, Legal Name Match, Tab 7 Containment, AES-256-GCM Ops Vault, 12/12 `ops-health` sensors.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — Employer ATS nav, Two-Lane Talent Directory, `/careers/[slug]`, Pipeline Dossier, scorecards, W-2/1099 e-sign offers, Ready-for-Payroll ZIP/CSV, Reporting Studio, $0 Practice Mode, $99/mo Base Workspace + $99/Active Role, `[BRIDGE_RESERVE:N]` close rollback.
- [x] Public Copy Declutter, 3-Layer Work-Domain Gate, Free-for-Life Unification, Preferred Name Chat Delineation, Split Pricing & $5 Career Gift Vouchers (`51f5fed`, `80e438b`, `7cec681`).

## Pending Localhost / Staging QA (`staging`)
- [ ] Special Sauce 1.5 — Wave 1 (`000c82d`) — Retired legacy vault masking; 5-panel Option A `/dashboard/profile` accordion; clean-sheet `/apply/[token]` direct-hire ATS portal (`src/lib/apply-portal.ts`, `/api/apply/guest-intake`, `ApplyPortalClient.tsx`) with Option C 3-way privacy selector and Turbopack-safe standalone redirects.
- [ ] Special Sauce 1.5 — Wave 2 + UX Polish (uncommitted on `staging`) — Added Tab 9b static Turbopack route-config re-export guardrail in `verify_ops_dependencies.py`; Tune-Up #3 centralized ID-check display ledger (`25 to 0`) + hidden `+10` grace cushion + natural top-up reconciliation + plain-English 4-box Roles strip (`Remaining ID Checks`, `Allocated Total`, `Checks Used` / `Verified applicants`, `Assigned Hiring Team` with full role words and teammate names, zero `HM`/`Int`/`Healthy Capacity` jargon); Tune-Up #4 4-role ATS hierarchy (`Admin`, `Recruiter / HR`, `Hiring Manager`, `Interviewer`) in `src/lib/employer-rbac.ts` + unified Team Seats & Role Assignment Matrix with editable `Teammate Name` propagated across Team Seats, Roles, and Pipeline Dossier handoffs (plus surgical `[SEATS:...]` tag preservation so inviting/removing seats never drops `[EIN:]`/`[INC_STATE:]`/`[RDAP:]`) + pinned sticky Dossier applicant header + sitewide `useExclusiveStickyAccordion` (`src/lib/use-sticky-accordion.ts`). Verified: `tsc` (0 errors), `verify_ops_dependencies.py` (17/17 PASS), `npm run build` (PASS), port `3000` Turbopack probes (HTTP 200 clean), Wave 1 E2E (`9/9` PASS), Wave 2 E2E (`11/11` PASS).

## Next Feature Queue & Deferred Modules
- [ ] Special Sauce 1.5 — Wave 3 and dedicated public marketing copy pass
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
