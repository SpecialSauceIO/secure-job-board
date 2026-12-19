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
- [x] Playwright Daily Verifier, Checkout Resilience & INC-369118 Hardening (`75eb4c2`, `dc8e836`, `efef011`, `12df3c3`, `5a53881`) — Headless Chromium 3-pillar E2E walkthrough, `maxDuration = 60` + `OPTIONS` warm-up + bounded Stripe timeouts on checkout & institutional routes, explicit form hydration readiness (`InstitutionalEnrollClient.tsx`), and atomic zero-residue teardown.
- [x] Waves 1–3 Verified Hiring Bridge, Legal Name Match & 30-Day Directory Controls (`4a258b3`) — 3-mode pass-through Bridge (`credit_shield`, `advisory_score_verify`, `identity_fast_pass`), EEOC-safe in-memory 3-tier Legal Name Match (`legal-name-match.ts`), signed HMAC-SHA256 1-click sub-40% floor waiver (`/api/hiring-bridge/waive-floor`), unified 30-day exclusivity/freshness guards + early release, visible-by-default/stealth directory controls (`ProfessionalDirectoryControlsCard.tsx`), Storage `.list({ search })` prefix fix, and verified 6/6 `verify_hiring_bridge_e2e.mjs`, 6/6 prod `verify_daily_workflows.mjs`, and 12/12 live `ops-health` sensors.

## Pending Localhost / Staging QA (`staging`)
- [x] None — `staging` and `origin/main` are synced at `4a258b3` (ops `d186a77`); local housekeeping (`next build --webpack` + `AUDIT_STATE.md` compaction) ready for `ss verify-local` and `ss stage`.

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
