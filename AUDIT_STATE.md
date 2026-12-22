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
- [ ] Special Sauce 1.5 — Wave 1 + Clean-Sheet `/apply/[token]` Direct-Hire ATS Portal + 5-Panel Profile Accordion — Retired 2-Stage Privacy Vault masking and legacy anonymization toggles across Employer Search, Applications, Pipeline Dossiers, Secure Chat, and `My Profile`; refactored `/dashboard/profile` into a 5-panel Option A collapsible accordion (`ProfessionalProfileAccordion.tsx`) with summary pills, `Expand All`/`Collapse All`, CSS-hidden mounted inputs for collapsed-field save safety, always-accessible Save bar, and zero nested forms; scrubbed residual 1.0 badges (`PRIVATE RESUME VAULT`, `ANONYMOUS PROFILE SUMMARY`, `Vault-Staged`, `Exp Staged in Vault`) and filtered automated QA/test accounts (`qa_daily_*`, `e2e_*`, `*@example.com`, `*.demo@specialsauce.io`) out of Live Ecosystem search; built clean-sheet server-resolved `/apply/[token]` ATS Job Posting & Guest-First Application Portal (`src/lib/apply-portal.ts`, `POST /api/apply/guest-intake`, `ApplyPortalClient.tsx`) with distraction-free portal header, logged-out full job description, passwordless guest intake, polite sub-threshold `$5` fallback, safe `this_application_only` tab-close default, and Option C 3-way privacy selector; added Turbopack-safe standalone `/shield/[token]`, `/hiring-bridge/[token]`, and `/careers/[slug]/apply/[token]` redirects to `/apply/[token]`. Verified: `npx tsc --noEmit` (0 errors), `verify_ops_dependencies.py` (16/16 PASS), `npm run build` (PASS), Turbopack port `3000` (HTTP 200, zero build errors), `/api/ops-health` (12/12 healthy), Playwright E2E (9/9 + 5-panel accordion persistence PASS).

## Next Feature Queue & Deferred Modules
- [ ] Special Sauce 1.5 — Waves 2–3 and dedicated public marketing copy pass
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
