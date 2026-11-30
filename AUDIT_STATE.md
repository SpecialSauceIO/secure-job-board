# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI for all repo ops (`ss status`, `ss find`, `ss audit-copy`, `ss audit-security`, `ss inspect`, `ss patch --json`, `ss verify-local`, `ss stage`, `ss prod`) in `text` fences only.
- One Page / One Feature per chat (retire chat after `ss prod` or ~15 turns).
- Plain English across customer-facing UI; zero 'Candidate', 'job marketplace', 'sandbox', 'double-blind', or 'cohort'; official positioning: "The World's First Secured Workforce Ecosystem".
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search (`it`, `aws`, `okr`).
- Employer-First Flywheel & Verified Hiring Bridge (`ss_inv_`): Verified Employer names show by default; privacy centers on employed Professionals (2-Stage Privacy Handshake & Private Resume Vault), while ID verification and the 40%+ TrueFit Score™ floor block bots and spam.
- Employer Base Memberships & Overflow: Starter ($299/mo, 2 Active Roles w/ 25 Bridge checks/role, 2 seats, 10 Invitations/mo), Growth ($599/mo, 5 roles w/ 50/role, 5 seats, 35 Invitations/mo, -1% W-2), Enterprise ($999/mo, 15 roles w/ 100/role, Unlimited seats, 120 Invitations/mo, -2% W-2, Workday/Greenhouse sync), plus $199 Extra Role Slot (+1 role w/ 25 checks). Verified Ecosystem Professionals apply unlimited at $0; direct Professional sign-ups retain $5 Explorer Verification ($0/mo forever, 100% credited toward Month 1).
- Founding Employer Launch Offer (Ops-Toggled): $0 No-Card Verification (waiving $25 pass fee with zero $25 Month-1 credit) granting 1 non-reusable Active Protected Role w/ up to 10 sponsored Bridge checks, hard-deduplicated by corporate domain, EIN hash, and admin ID under Ops Console cap (`founding_employer_offer` in `ops_vault_v2.json`).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform & Workspaces — Resume Auto-Fill, One-Click Role Generator, Talent Search, Job Discovery, Overview, Protected Applications, Invitations, Match Preferences, Manage Roles, Inbound Applicants, Org Verification, Team Seats, HR Sync, Support Desk, Auth/Onboarding, Public Marketing, Pricing, Legal, and Ops Console
- [x] Privacy Vault & Shields — Personal Inbound Shield, Recruiter Airlock, Verified Hiring Bridge (`ss_inv_`), Safeguarded Role Deletion, Practice Mode Drafting, and Sitewide Plain-English Parity
- [x] Built-In W-2 Hiring & EOR — White-Label W-2 Payroll, 4 Hiring Paths (Direct Hire, Contract-to-Hire $0 Conversion, Fixed-Term, Open-Ended), Org EOR Defaults, My Placements Hub, Thread Offer Drawer, Lifecycle Safeguards, Hardware Return Controls, and Ascen Scaffold
- [x] Security Hardening Waves 1–9 — Webhook/Cron/Checkout Tier-Binding, Trusted Origin, Crypto/Auth, SSRF/AES-256-GCM Ops Vault Encryption, Raster Upload Gates, HSTS/CSP Headers, DNS-Pinned ATS Webhooks, and Ops Console Hardening
- [x] Canonical Route Architecture, Ops Unit Economics v6.0, 41-FAQ KB Sync & Next.js 16.4.6 LTS
- [x] Option A Dark-Slate Visual & Workspace Parity — 60fps Scroll Stages (Hiring Bridge, How It Works, Built-In W-2, Security), `#020617`/`#0b1220`/`#0f172a` Palette & Cobalt/Emerald Alignment across Public, Auth, Onboarding, Legal, Bridge, and Inner Dashboards, Linked Status Pills, and Strict `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` Gate
- [x] Verified Hiring Bridge Wave 1 — Pre-Stripe Resume TrueFit™ Gate (at least 40% before sponsored Stripe ID), 1-Attempt Role Lock Ledger (`bridge_truefit_ledger_v1.json`), $5 Explorer Pivot without exact score disclosure, direct $0 Bridge signup/OTP/login/Stripe return flow, 10 MB Server Action limit, `experience_years` fix, and smooth scroll-to-top
- [x] Wave 2 — Founding Employer Launch Offer (Cross-repo `founding_employer_offer` schema & symmetric read/write union-merge in `special-sauce-ops/src/lib/ops-store.ts` and `src/lib/ops-bridge.ts`, Ops Console Super Admin toggle/cap/redemptions panel, `/api/founding-offer`, $0 no-card Employer verification deduplicated by corporate domain, EIN hash, and admin ID, strict $25 Month-1 coupon guard excluding $0 Founding Launch orgs, 1 non-reusable Active Protected Role w/ up to 10 free external applicant ID checks and checkbox close/delete safeguards, and self-explanatory plain-English public/signup/onboarding/dashboard offer copy)
- [x] Wave 2B (staging) — Founding Employer & Wave 1 Hiring Bridge FAQ + Ops KB Sync (`src/constants/faqs.ts` Employer Playbook Step 1 + `e17` + updated `e9`/`e15`/`all7`; `special-sauce-ops/src/lib/ops-store.ts` synced `FAQ-E9`/`FAQ-E15`/`FAQ-ALL7`, added `FAQ-E17` & internal `SOP-FOUNDING-OFFER` with clean `mergeWithDefaultKbArticles` parity)

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027)
