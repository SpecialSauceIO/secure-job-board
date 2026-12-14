# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI for repo ops (`ss status`, `ss find`, `ss audit-copy`, `ss audit-security`, `ss inspect`, `ss patch --json`, `ss verify-local`, `ss stage`, `ss prod`) in `text` fences only. Never touch `main` directly or bypass `verify_ops_dependencies.py`.
- One Page / One Feature per chat (retire chat after `ss prod` or ~15 turns).
- Plain English across UI with strict Professional, Protected Role, 2-Stage Privacy Handshake, Practice Mode, and Secured Matching & Verification Ecosystem framing (employers hire directly via their own HR stack; zero staffing/payroll clutter). Official positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald for Employers/Verification, Cobalt/Sky for Professionals/Ecosystem chrome, muted Amber for Founding/Credited badges, zero legacy purple/indigo.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) and whole-word search (`it`, `aws`, `okr`).
- Locked Pricing (Tab 8): Professional Explorer ($5 one-time ID check, $0/mo forever, 100% credited to Month 1), Professional ($12/mo, 15 Protected Applications/mo), Prestige ($19/mo, Unlimited). Employer Verification Pass ($25 one-time Practice Mode, 100% credited to Month 1), Starter ($299/mo, 2 Roles w/ 25 Bridge checks/role, 2 seats, 10 Invites/mo), Growth ($599/mo, 5 Roles w/ 50/role, 5 seats, 35 Invites/mo), Enterprise ($999/mo, 15 Roles w/ 100/role, Unlimited seats, 120 Invites/mo, Workday/Greenhouse sync), Extra Role Slot ($199, +1 role w/ 25 checks). Rollover Top-Ups: Boost (+10/$150), Surge (+25/$350), Scale (+75/$900).
- Founding Employer Offer (Wave 2C — Ops-Toggled): $25 self-funded Employer Pass (`EMPLOYER_VERIFICATION_PASS: 2500`, zero $0 bypass) granting 1 non-reusable Active Role w/ up to 10 sponsored Bridge (`ss_inv_`) checks + $25 Month-1 credit (`VERIFY_PAID`), deduplicated by domain, EIN hash, and admin ID in `ops_vault_v2.json`.
- Tab 5 Support Gating: $0/mo tiers (`explorer`, `EMPLOYER_VERIFICATION_PASS`) use 1-Way Feedback Stream; paid monthly tiers receive 2-Way 1-on-1 US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Strictly gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` remains unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Workspaces & Security Hardening (Waves 1–9) — Resume Auto-Fill, Role Generator, Talent Search, Protected Applications, Invitations, Org Verification, HR Sync, Support Desk, Hiring Bridge (`ss_inv_`), Tab 7 Containment, AES-256-GCM Ops Vault, Next.js 16.4.6 LTS.
- [x] Hiring Bridge Wave 1 & Founding Offer Waves 2–2C (`6905256`, `584ec35`) — Pre-Stripe 40%+ TrueFit™ Gate, 1-Attempt Role Lock, $25 self-funded Checkout (`founding-offer-fulfillment.ts`), Hero Slide #2, EOR-era copy scrub.
- [x] Ops Poller, Daily Briefing & Auth OTP Hardening (`1bab38f`, `0ac9fd0`, `c47c818`, `0c5c094`) — Auth OTPs on `no-reply@specialsauce.io`, RFC 3834/M365 auto-reply/bounce filters (`Code.gs`/`ops-inbound-email`/`ingest`), Gmail `+alias` in `daily-digest`, legacy payroll routes removed.
- [x] Wave 3 Steps 1–4 — Institutional Partners (`345ef23`, `28943a1` in `secure-job-board`; `3adf5f5` in `special-sauce-ops`):
  - Step 1 (`345ef23`): Public `/partners` ($2,250/$4,450/$9,450 micro-purchase tiers below $10,000 2 CFR 200.320), `/partners/compliance`, `xl+` header tagline, 3-column `Solutions` mega-menu + 5-column footer, 3-sided `/signup`, `/dashboard/partner` auto-routing, Tab-7-safe `/dashboard/partner/enroll`.
  - Steps 2–4: Cross-repo `institutional_blocks` & `qa_bypass_accounts` Tab 1 union-merge, `create-institutional-checkout`, `/api/institutional/manage`, zero-card `/api/institutional/redeem` (`SS-PRO` 90d Pro to Day-91 Explorer; `SS-EMP` $25 waiver), Ops Dossier & QA purge, FERPA/WIOA disclosures.
- [x] Weekend Copy, Palette & 10-Tab Parity Audit (`a8fcc20`, `3adf5f5`) — 10/10 Dependency Guard checks passing across both repos.
- [x] Post-Wave-3 Verbiage & Metadata Scrub (`345ef23`) — Aligned `opengraph-image.tsx`/`twitter-image.tsx` alt text, Practice Mode portal errors, and dormant Horizon labels.
- [x] Daily 3-Pillar E2E Workflow Verifier (`cb2b5fe`, `b07a9da`) — Unattended 6-step verifier (`verify_daily_workflows.mjs`) + Antigravity sidecar (`08:00 America/Chicago`), `--no-alert`, Tab-1-safe `System_Outage` alerting, Resend dispatch, and 6/6 auto-resolution.
- [x] 3-Pillar `PublicHeader` Pricing Subtext (`4af9f09`) — Replaced raw dollar ranges under `Plans & Pricing` with tier scope descriptions across Employers, Professionals, and Partners.
- [x] WF5 Institutional Partner Integrity Sensor (`456af44` / `d186a77` ops) — Added 12th live sensor (`workflow_institutional_partner_integrity`) across `ops-health/route.ts`, `LiveTelemetryDashboard.tsx`, `/telemetry`, `verify_ops_dependencies.py` (Tab 10), and `verify_daily_workflows.mjs`.
- [x] Employer & Partner Conversion Funnel Audit (Step 3 of 3) (`e1a3982`) — Verified `/hiring-bridge`, `/pricing`, `/partners`, `/partners/compliance`, `/signup*`, and `/onboarding` for Option A parity, zero banned terms, Tab 8 pricing, Wave 2C & Wave 3 tiers; fixed `signup/employer` OTP resend plan retention, `/signup/professional` canonical route, 3-pillar `/signup` metadata, and `/pricing` $0-commission Direct W-2 & 1099 / C2C clarity.

## Pending Localhost / Staging QA (`staging`)
- [ ] Daily Workflow Verifier Storage Read-After-Write Consistency Fix (`staging`) — Hardened `downloadFreshVaultPath` & `mutatePrimaryVaultSafely` in `scripts/verify_daily_workflows.mjs` with unique cache-busting headers and a 4-attempt Tab-1-safe read-after-write verification + retry loop across Steps 4–6 and outage auto-resolution.

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
