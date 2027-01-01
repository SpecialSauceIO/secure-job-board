# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` or bypass `verify_ops_dependencies.py`.
- Plain English UI: Professional, Confidential Role, Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), free workspace test-drive, On-File Archive, Direct W-2 Hire / Contract-to-Hire / 1099 / C2C. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) Employer CTAs/Verification, Cobalt/Sky (`#0077D4` / `#38bdf8`) Professionals/Ecosystem, muted Amber notices, zero purple/indigo. Light Slate (`data-ss-theme="light-slate"`) contrast parity across `.ss-internal-ui`.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time Stripe ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life, unlimited 40%+ TrueFit™ apps, equal visibility, unlimited invites, $5 legal-name recheck. Legacy $12/$19 DB/checkout keys intact.
  - Employers: $0/mo free workspace test-drive (3-layer work-domain gate, no card, no sales call), Employer Workspace ($99/mo flat-rate ATS, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, Direct W-2 / Contract-to-Hire / 1099 C2C e-sign offers), Active Open Role (+$149 / 30d, `STRIPE_PRICE_ACTIVE_ROLE_149`, 25 Sponsored ID Checks), Extra ID Check Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 ea, 1/5/10/25 packs, never expire), single-use waiver, WF5 12th sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback; paid monthly tiers & inherited Employer seats unlock 2-Way US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main` @ `04ceade`)
- [x] Onboarding, Identity & Billing Email Suite + 9 AM CST Digest (`04ceade`) — Option A Resend lifecycle emails (`src/lib/lifecycle-emails.ts`) with `Idempotency-Key` dedup across signups, Stripe checkout/identity, and voucher redemptions; `/onboarding` `employer_base` return fix; `daily-digest` shifted to `0 15 * * *` (9:00 AM CST).
- [x] Meta Ads, Org RLS, ShiftGate QA Bypass & Founder Alerts (`7d14010`..`a6460aa`) — Meta verification tag, `form-action` CSP & signup events; `anon` `SELECT` column restriction on `public.organizations`; `POST /api/institutional-blocks` `HTTP 401` guard; ShiftGate QA bypass secret parity; real-time founder alerts to `steve@specialsauce.io`.
- [x] Pre-Launch Audit Polish Wave (`dbc4493`) — Meta Pixel `connect.facebook.net` CSP `img-src`, 32-term glossary E2E sync, plain-English `4-Role Permission Matrix` label.
- [x] Core Platform, ATS Waves 1–4C & Special Sauce 1.5 (`6905256`..`6207740`) — Auto-Fill, Talent Search, Org Verification, Support Desk, 12/12 `ops-health`, Two-Lane Directory, `/careers/[slug]`, `/apply/[token]`, Dossier, scorecards, W-2/1099 offers, Payroll ZIP/CSV, $99/mo + $149 Role, `[BRIDGE_RESERVE:N]`, 3-layer domain gate, $5 Gift Vouchers, 4-role RBAC.
- [x] KB Overhaul, Public Redesign & ATS Completeness (`d571f37`..`c54ea3c`) — Option A hero, `HiringCostComparator`, `/terms` & `/privacy`, `SecureChatDock`, Light Slate, Triple-Pane Workspace, `contract_to_hire`, `.ics` slots, `JobPosting` JSON-LD, Share & QR Kit, XSS/CSV/PDF hardening.
- [x] ShiftGate v0.4.0, Security Hardening & Core Integrity (`b214f06`..`3d5cde1`) — `proxy.ts`, `/api/sg-edge/*`, honey tripwires, `/curious` + `CURIOUS10`, Next.js `16.5.x` + full CSP, RPC lockdown, Stripe `[TU_CS:]` idempotency, 2x Retina OG card (`?v=20261226_v4`), bundled `$248` protection, retired `$12/$19` checkout blocks, 50-state TrueFit location match.
- [x] Universal Language, UX Polish, Unit Economics & Legal (`33dfd02`..`195ec04`) — 3-layer KB separation, portal `GlossaryTerm`, inline PDF CSP, 3-zone hero, dynamic Stripe Identity daily cap, `resume_parse` 3/hr cap, guest-intake rate limiter, ToS/Privacy hardening, prod-only roles feed, `$149` run-rate fix, 4K60 overview (`F6Hf9xSezo8`), clean prod DB milestone.
- [x] Privacy/Pixel Guard, Enterprise UX & Power-BI Studio (`fe7d283`, `87aff64`, `0524895`) — `/dashboard/*` + GPC pixel exclusion, `/glossary` sitemap, retired 2-Stage Privacy Handshake copy, welded `SectionTabBar`, `REQ-XXXXXX` IDs, 3-tab Reporting Studio with Shared Team Board & PNG/PDF export, redesigned `SecureChatDock`.
- [x] 32-Term Glossary, 14-Chapter ATS Manual, Paid SLA & Daily Verifier Sync (`0b420a7`..`2843c49`) — 32-term glossary, `ATS-01`–`ATS-14` manual + 26 annotated `public/media/kb/*` screenshots (`KbVisualAid.tsx`), `docs/SUPPORT_SLA.md` + 1-business-day SLA gating, Wave 4C digest, ShiftGate browser-form `/gift` in `verify_daily_workflows.mjs`.

## Pending Staging QA (`staging`)
- [ ] Daily Verifier System Chrome Fallback (`scripts/verify_daily_workflows.mjs`): Added `launchChromiumWithFallback` so `chromium.launch` automatically falls back to system Google Chrome (`channel: 'chrome'`) if `~/Library/Caches/ms-playwright` is absent (resolves `INC-090061` false alarm).

## Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
