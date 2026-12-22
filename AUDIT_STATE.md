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
- [x] Special Sauce 1.5 — Wave 1 (`000c82d`) — Retired legacy vault masking; 5-panel Option A `/dashboard/profile` accordion; clean-sheet `/apply/[token]` direct-hire ATS portal (`src/lib/apply-portal.ts`, `/api/apply/guest-intake`, `ApplyPortalClient.tsx`) with Option C 3-way privacy selector and Turbopack-safe standalone redirects.
- [x] Special Sauce 1.5 — Wave 2 + UX Polish (`545cc88`) — Tab 9b Turbopack route-config re-export guard; Tune-Up #3 ID-check display ledger (`25 to 0`) + hidden `+10` grace cushion + natural top-up reconciliation + plain-English Roles strip; Tune-Up #4 4-role ATS hierarchy (`src/lib/employer-rbac.ts`) + Team Seats Matrix + pinned sticky Dossier header + sitewide `useExclusiveStickyAccordion`.
- [x] Special Sauce 1.5 — Wave 3 (`6207740`) — Tune-Up #5 Support & Blocker Intake + 12/12 Telemetry Readiness: inherited 2-way workspace support for active 4-role Employer ATS seats (`support/page.tsx`, `dashboard/actions.ts`, `ops-bridge.ts`) with org/seat badge and Ops Vault metadata; Tab-5-safe `$0/mo` structured Verification & Billing Blocker intake with deflection (`SupportCenterClient.tsx`, `support/actions.ts`); logged-out `/apply/[token]` self-help drawer + rate-limited/honeypot `POST /api/apply/blocker-report` (`ApplyPortalClient.tsx`). Merged on `origin/main` (note: Vercel skipped auto-deploying `6207740` during the overnight billing hold; triggers automatically on next `ss prod` or Vercel redeploy). Verified live telemetry: `12/12` `/api/ops-health` sensors healthy (`overallStatus: healthy`), natural 5-minute Google Apps Script Gmail heartbeat refreshed (`2026-12-22T15:15:05.290Z`, 0–3m fresh).

## Pending Localhost / Staging QA (`staging`)
- [ ] Daily Workflow E2E Verifier Sync (`scripts/verify_daily_workflows.mjs`) — Synced Steps 2–5 selectors to live Special Sauce 1.5 UI (Free-for-Life `$5` CTA + Tab 8 `$12/$19` backend contracts, Employer `$0` Practice Mode + `$99` Base Workspace + `$198` Workspace+Role + `+$99` Active Role + Reserve Bridge Packs `$50/$95/$270`, Wave 3 `KB & Support` nav + `3. Feedback & Blocker Support` tab, and Step 4c gift session tracking fix).

## Next Feature Queue & Deferred Modules
- [ ] Dedicated public marketing copy pass
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
