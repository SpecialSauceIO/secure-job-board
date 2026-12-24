# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` or bypass `verify_ops_dependencies.py`.
- Plain English UI: Professional, Protected Role, 2-Stage Privacy Handshake, Directory Visibility (`Open to Employers` / `Private Account` / `This Application Only`), free workspace test-drive, On-File Archive, Direct W-2 Hire / Contract-to-Hire / 1099 / C2C. Positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) Employer CTAs/Verification, Cobalt/Sky (`#0077D4` / `#38bdf8`) Professionals/Ecosystem, muted Amber notices, zero purple/indigo. Light Slate (`data-ss-theme="light-slate"`) contrast parity across `.ss-internal-ui`.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) & whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access + Professional Free-for-Life):
  - Professionals: $5 one-time Stripe ID check (or $0 Employer-Sponsored via `/careers/[slug]` or `/apply/[token]`), $0/mo free for life, unlimited 40%+ TrueFit™ apps, equal visibility, unlimited invites, $5 legal-name recheck. Legacy $12/$19 DB/checkout compatibility intact.
  - Employers: $0/mo free workspace test-drive (3-layer work-domain gate, no card, no sales call), Employer Workspace ($99/mo flat-rate direct-hire ATS, Unlimited Seats, Careers Portal, Reporting Studio, On-File Archive, Direct W-2 / Contract-to-Hire / 1099 C2C e-sign offers included), Active Open Role (+$99 / 30d, 25 Sponsored ID Checks), Extra ID Check Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`).
  - $5 Career Gift Vouchers (`/gift`, `SS-GIFT-XXXX-XXXX`): Guest Stripe Checkout ($5 ea, 1/5/10/25 packs, never expire), single-use waiver, WF5 12th sensor (`workflow_gift_voucher_ledger_integrity`).
- Tab 5 Support Gating: $0/mo tiers route to 1-Way Feedback; paid monthly tiers & inherited Employer seats unlock 2-Way US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Bridge (Waves 1–9, `6905256`..`4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Org Verification, Support Desk, `ss_inv_` links, 40%+ TrueFit, Tab 7, Ops Vault, 12/12 `ops-health`.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — ATS nav, Two-Lane Directory, `/careers/[slug]`, Dossier, scorecards, W-2/1099 e-sign offers, Payroll ZIP/CSV, Reporting Studio, $0 free workspace test-drive, $99/mo + $99/Role, `[BRIDGE_RESERVE:N]`.
- [x] Public Copy, 3-Layer Domain Gate, Free-for-Life, Preferred Name Chat & $5 Gifts (`51f5fed`, `80e438b`, `7cec681`).
- [x] Special Sauce 1.5 Waves 1–3 (`000c82d`, `545cc88`, `6207740`) — `/apply/[token]`, 3-way privacy, Tab 9b guard, ID-check ledger (`25 to 0`) + `+10` grace, 4-role RBAC + inherited 2-way support.
- [x] KB Overhaul, Paid ATS Manual Paygate & Daily E2E Sync (`d571f37`, `b674ab1`, `82bf41f`) — Synced `faqs.ts` + `ops-store.ts`, `ats1`..`ats8`, Groq Concierge, `/api/kb/telemetry`, 6/6 `verify_daily_workflows.mjs`.
- [x] Public Redesign & Legal/Workspace Unification (`1aedba1`..`8c40600`, `2f12927`, `563445f`) — Option A hero, `DirectHireScrollStage`, `HiringCostComparator`, `/terms` & `/privacy` (`Dec 22, 2026`), `$99/mo Employer Workspace`.
- [x] Internal UI Polish Waves 1–5 (`83d93c6`..`f591533`) — `.ss-internal-ui` B2 Accent-Rail Ledger, `SecureChatDock` (AES-256-GCM), shared templates, RBAC/recusal vault, 25 Pro Workspace files, Light Slate normalization, pre-ATS route purge (Tab 7b).
- [x] ATS Completeness Batch 1 (`d54cf1a`) — Resizable Triple-Pane Layout (`SecureChatDock` + Side-by-Side PDF Resume Drawer + Dossier Drawer, 6px x 27px pull tabs, `localStorage` widths, 2-Stage Privacy Handshake signed PDFs), `contract_to_hire` E-Sign Offer Mode (Locked PDF + SHA-256, Payroll ZIP/CSV), Central Time (`America/Chicago` 23:59:59) offer expiration with Extend Deadline & Withdraw Unsigned Offer, and Single-Applicant On-File Archive polite status email toggle (`anti_ghosting_notified_at`).
- [x] ATS Completeness Batch 2 (`9ea2fc2`) — Calendly-free RFC 5545 `.ics` direct calendar invites with 2-Stage Privacy Handshake PII redaction & Resend `.ics` attachments, 1-to-3 proposed slots + 1-click `ProfessionalInterviewSlotCard` confirmation on `/dashboard` & `/dashboard/applications`, shared `JobPosting` JSON-LD on open public non-confidential `/apply/[token]` & `/careers/[slug]` with `src` over `utm_source` over `ref` attribution, and non-PII `r_...` per-seat `?ref=` referral links (Role Share Kit, Team Seats, `Referred by [Name]` badges, Reporting Studio `Referrer` grouping + `Team Referral Funnel Breakdown` CSV).
- [x] Post-Deployment Operational Closeout (`320f770` / `5b6043c`) — `AUDIT_STATE.md` compaction, cross-repo KB & Paid Employer ATS Manual (`ats1`..`ats8`) Batch 1 & 2 sync (`faqs.ts` + `ops-store.ts`), 12/12 `/api/ops-health` & 6/6 `verify_daily_workflows.mjs` verified.
- [x] Homepage Hero Slide 1 & Social Card Headline Update (`00c4e20`) — Updated headline to `"AI Abuse Broke Hiring. We Built Special Sauce to Fix It."` in `src/app/page.tsx`, `src/app/opengraph-image.tsx`, and `src/app/twitter-image.tsx`.

## Pending Localhost / Staging QA (`staging`)
- [ ] Team Seats Business-Domain Gate, Invited-Seat Signup Claim Fix & RBAC Hardening (`staging` unstaged) — Enforced 3-layer business-domain validation on `inviteOrganizationSeat` & `EmployerTeamSeatsPanel` (with plain-English contractor alias guidance), fixed `verifyAccountSignupOtp` to claim pending `[SEATS:...]` invites before auto-provisioning a `$0/mo` org, updated seat invite email instructions, and added server-side RBAC enforcement to `/api/billing/create-portal-session` (`canManageTeamAndBilling`) and `revealProfile` (`canMoveStagesAndAssign` + `canSeatAccessApplication`).

## Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
