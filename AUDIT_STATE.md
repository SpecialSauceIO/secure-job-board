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
- [x] Core Platform, Workspaces & Security (Waves 1–9) — Resume Auto-Fill, Role Generator, Talent Search, Protected Applications, Invites, Org Verification, HR Sync, Support Desk, Hiring Bridge (`ss_inv_`), Tab 7 Containment, AES-256-GCM Ops Vault, Next.js 16.4.6.
- [x] Hiring Bridge Wave 1 & Founding Offer Waves 2–2C (`6905256`, `584ec35`) — Pre-Stripe 40%+ TrueFit™ Gate, 1-Attempt Lock, $25 Checkout (`founding-offer-fulfillment.ts`), Hero Slide #2, EOR-era copy scrub.
- [x] Ops Poller, Daily Briefing & Auth OTP (`1bab38f`, `0ac9fd0`, `c47c818`, `0c5c094`) — OTPs on `no-reply@specialsauce.io`, RFC 3834/M365 auto-reply filters, Gmail `+alias` in `daily-digest`, legacy payroll routes removed.
- [x] Wave 3 Institutional Partners (`345ef23`, `28943a1`; ops `3adf5f5`) — Public `/partners` ($2,250/$4,450/$9,450 under $10k 2 CFR 200.320), `/partners/compliance`, 3-sided `/signup`, `/dashboard/partner` & `/dashboard/partner/enroll`, Tab 1 `institutional_blocks`/`qa_bypass_accounts` merge, `create-institutional-checkout`, `/api/institutional/manage` & zero-card `/redeem` (`SS-PRO` 90d Pro to Day-91 Explorer; `SS-EMP` $25 waiver), Ops Dossier & FERPA/WIOA disclosures.
- [x] Weekend Parity & Verbiage Audit (`a8fcc20`, `345ef23`, ops `3adf5f5`) — 10/10 Dependency Guard passing; aligned OG/Twitter alt text, Practice Mode errors, dormant Horizon labels.
- [x] Daily 3-Pillar Verifier & `PublicHeader` Subtext (`cb2b5fe`, `b07a9da`, `4af9f09`) — Unattended 6-step `verify_daily_workflows.mjs` + `08:00 America/Chicago` sidecar, Tab-1-safe alerting/auto-resolve; tier-scope pricing subtext.
- [x] WF5 Institutional Partner Sensor (`456af44`; ops `d186a77`) — 12th live sensor (`workflow_institutional_partner_integrity`) across `ops-health`, `LiveTelemetryDashboard`, `/telemetry`, `verify_ops_dependencies.py`, and `verify_daily_workflows.mjs`.
- [x] Employer & Partner Funnel Audit (`e1a3982`) — Audited `/hiring-bridge`, `/pricing`, `/partners*`, `/signup*`, `/onboarding` for Option A/Tab 8/banned-term parity; fixed `signup/employer` OTP plan retention, `/signup/professional`, 3-pillar `/signup` metadata, and `/pricing` Direct W-2 & 1099/C2C copy.
- [x] Daily Verifier Storage Consistency Fix (`6894bd1`) — Hardened `downloadFreshVaultPath` & `mutatePrimaryVaultSafely` with cache-busting headers and 4-attempt Tab-1-safe read-after-write retry loop.
- [x] Playwright Real-Browser Daily 3-Pillar & Live Stripe Walkthrough + Institutional Checkout/Redeem Fixes (`75eb4c2`) — Upgraded `scripts/verify_daily_workflows.mjs` to headless Chromium E2E across all 3 pillars, live `checkout.stripe.com` / `verify.stripe.com` routing with immediate Stripe session expiry, `/dashboard*` returns, Tab 7 containment, and zero-residue teardown; fixed `tax_code: 'txcd_10103001'` in `create-institutional-checkout/route.ts` and invalid `profiles.email` select in `institutional/redeem/route.ts`.

## Pending Localhost / Staging QA (`staging`)
- [ ] Step 3 Employer $25 Pass Verifier & Partner Hydration Fix (`staging`) — Replaced un-cancellable `Promise.race` in `verify_daily_workflows.mjs` Step 3c with deterministic Server Action / fallback / checkout observation, button readiness + safe hydration retry, and 35s margin; pinned `timeZone: 'America/Chicago'` in `PartnerDashboardClient.tsx` `fmtShortDate` to prevent evening CST React #418 hydration mismatches.

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
