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
- [x] Hiring Bridge, Founding Offer & Ops Poller (`6905256`, `584ec35`, `1bab38f`, `0c5c094`) — Pre-Stripe 40%+ TrueFit™ Gate, 1-Attempt Lock, $25 Checkout (`founding-offer-fulfillment.ts`), OTPs on `no-reply@specialsauce.io`, RFC 3834/M365 filters, legacy staffing routes removed.
- [x] Wave 3 Institutional Partners & WF5 Telemetry (`345ef23`, `28943a1`, `6894bd1`; ops `3adf5f5`, `d186a77`) — `/partners` ($2,250/$4,450/$9,450), `/partners/compliance`, `/dashboard/partner*`, `SS-PRO` / `SS-EMP` zero-card redeem, 10/10 Dependency Guard, 12th WF5 sensor, Ops Vault read-after-write retry.
- [x] Playwright Daily 3-Pillar Verifier & Founding Timeout Caps (`75eb4c2`, `dc8e836`, `efef011`) — Headless Chromium 3-pillar E2E walkthrough, unified `gotoHydratedPage` hydration helpers, snapshot-first teardown, CST date pinning in `PartnerDashboardClient.tsx`, and 4s–4.5s RDAP/Ops Vault timeout caps.

## Pending Localhost / Staging QA (`staging`)
- [ ] Checkout Cold-Start Resilience & Daily Verifier Steps 2c/6 Hardening (`staging`) — Hardened `src/app/api/billing/create-checkout-session/route.ts` (`maxDuration = 60`, `OPTIONS` warm-up, parallel reads, 20s/22s bounded Stripe timeouts, HTTP 504 retryable error, Tab 8 `priceCents` intact), added 30s `AbortController` retry handling in `src/components/OnboardingPlanStep.tsx`, and hardened `scripts/verify_daily_workflows.mjs` with pre-flight API warm-up, 50s Step 2c timeout + 1x retry, and Step 6 independent 25s timeouts with bounded-concurrency `Promise.allSettled` Stripe expiry.

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
