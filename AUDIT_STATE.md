# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` or bypass `verify_ops_dependencies.py`.
- Plain English UI: Professional, Protected Role, 2-Stage Privacy Handshake, Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), free workspace test-drive, On-File Archive, Direct W-2 Hire / Contract-to-Hire / 1099 / C2C. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) Employer CTAs/Verification, Cobalt/Sky (`#0077D4` / `#38bdf8`) Professionals/Ecosystem, muted Amber notices, zero purple/indigo. Light Slate (`data-ss-theme="light-slate"`) contrast parity across `.ss-internal-ui`.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time Stripe ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life, unlimited 40%+ TrueFit™ apps, equal visibility, unlimited invites, $5 legal-name recheck. Legacy $12/$19 DB/checkout keys intact.
  - Employers: $0/mo free workspace test-drive (3-layer work-domain gate, no card, no sales call), Employer Workspace ($99/mo flat-rate ATS, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, Direct W-2 / Contract-to-Hire / 1099 C2C e-sign offers), Active Open Role (+$149 / 30d, `STRIPE_PRICE_ACTIVE_ROLE_149`, 25 Sponsored ID Checks), Extra ID Check Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 ea, 1/5/10/25 packs, never expire), single-use waiver, WF5 12th sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback; paid monthly tiers & inherited Employer seats unlock 2-Way US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Bridge (`6905256`..`4a258b3`) — Auto-Fill, Role Gen, Talent Search, Org Verification, Support Desk, `ss_inv_`, 40%+ TrueFit, Tab 7, Ops Vault, 12/12 `ops-health`.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — ATS nav, Two-Lane Directory, `/careers/[slug]`, Dossier, scorecards, W-2/1099 offers, Payroll ZIP/CSV, Reporting, $0 test-drive, $99/mo + $149 Role, `[BRIDGE_RESERVE:N]`.
- [x] Public Copy, 3-Layer Domain Gate, Free-for-Life, Preferred Name Chat & $5 Gifts (`51f5fed`, `80e438b`, `7cec681`).
- [x] Special Sauce 1.5 Waves 1–3 (`000c82d`, `545cc88`, `6207740`) — `/apply/[token]`, 3-way privacy, Tab 9b, ID-check ledger + `+10` grace, 4-role RBAC + inherited support.
- [x] KB Overhaul, Paid ATS Paygate & Daily E2E (`d571f37`, `b674ab1`, `82bf41f`) — `faqs.ts` + `ops-store.ts`, Groq Concierge, `/api/kb/telemetry`, 6/6 E2E.
- [x] Public Redesign, Legal & Internal UI (`1aedba1`..`563445f`, `83d93c6`..`f591533`) — Option A hero, `HiringCostComparator`, `/terms` & `/privacy`, B2 Ledger, `SecureChatDock`, Light Slate, Tab 7b purge.
- [x] ATS Completeness Batch 1 & 2 (`d54cf1a`, `9ea2fc2`, `320f770`, `5b6043c`) — Triple-Pane Workspace, `contract_to_hire`, CT deadlines, Archive emails, `.ics` slots, `JobPosting` JSON-LD + referral CSV.
- [x] Hero Copy, Seat Domain Gate & Wave 4C Fixes (`00c4e20`..`c54ea3c`) — Seat invite gate, `[SEATS:...]`, RBAC + `ContextualAlert`, `+$149` Role, Share & QR Kit, `/roles` gate, XSS/CSV/PDF hardening.
- [x] Hero Slider & Employer Overview Modal v4 (`1a7863e`, `5977989`) — Hero copy cleanup, `16:9` `EmployerWalkthroughModal.tsx`, V4 walkthrough video & poster.
- [x] ShiftGate v0.4.0 Connector & Honey-Tripwire Beacon (`b214f06`, `935735d`) — `shiftgate-connect-0.4.0.tgz`, `shiftgate.ts`, `proxy.ts`, `/api/sg-edge/{handshake,verify}`, `ShiftGateTrapLayer.tsx`, 1500ms fail-open, honey tripwires + `750ms` `POST /api/sg-brain/event` beacon (`after()`), single-use leases.
- [x] YouTube `5Cu4hAQ6C38` Overview Modal & Hero Fold (`c9b79ba`, `f40ee8a`, `7fd7846`) — Modal-gated `youtube-nocookie.com/embed/5Cu4hAQ6C38?autoplay=0&rel=0` (`4K60`, `-14.6 LUFS`, `specialsauce.io/curious` flyer QR), persistent Watch Overview (`1:38`) button pausing hero rotation, `lg:min-h-[100svh]` fold.
- [x] Hidden Video Easter Egg & `CURIOUS10` Promo (`7fd7846`) — Non-indexed (`noindex, nofollow`) Option A `/curious` route (`CuriousPromoCardClient.tsx`) + live Stripe promo `CURIOUS10` (10% off Month 1 Employer Workspace: `$89.10` vs `$99/mo`, 250 first-time redemptions, `allow_promotion_codes: true`).

## Pending Staging QA (`staging`)
- None (`staging` & `main` synced at `7fd7846`).

## Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
