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
- [x] Core Platform, Security & Bridge (`6905256`..`4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Org Verification, Support Desk, `ss_inv_`, 40%+ TrueFit, Tab 7, Ops Vault, 12/12 `ops-health`.
- [x] Employer ATS Waves 1–4C (`66a5ff4`..`30d4731`) — ATS nav, Two-Lane Directory, `/careers/[slug]`, Dossier, scorecards, W-2/1099 e-sign offers, Payroll ZIP/CSV, Reporting Studio, $0 free workspace test-drive, flat-access workspace + Active Open Role billing, `[BRIDGE_RESERVE:N]`.
- [x] Public Copy, 3-Layer Domain Gate, Free-for-Life, Preferred Name Chat & $5 Gifts (`51f5fed`, `80e438b`, `7cec681`).
- [x] Special Sauce 1.5 Waves 1–3 (`000c82d`, `545cc88`, `6207740`) — `/apply/[token]`, 3-way privacy, Tab 9b guard, ID-check ledger (`25 to 0`) + `+10` grace, 4-role RBAC + inherited 2-way support.
- [x] KB Overhaul, Paid ATS Manual Paygate & Daily E2E Sync (`d571f37`, `b674ab1`, `82bf41f`) — Synced `faqs.ts` + `ops-store.ts`, `ats1`..`ats8`, Groq Concierge, `/api/kb/telemetry`, 6/6 `verify_daily_workflows.mjs`.
- [x] Public Redesign, Legal & Internal UI Polish (`1aedba1`..`563445f`, `83d93c6`..`f591533`) — Option A hero, `HiringCostComparator`, `/terms` & `/privacy`, `.ss-internal-ui` B2 Accent-Rail Ledger, `SecureChatDock` (AES-256-GCM), Light Slate normalization, pre-ATS route purge (Tab 7b).
- [x] ATS Completeness Batch 1 & 2 (`d54cf1a`, `9ea2fc2`, `320f770`, `5b6043c`) — Resizable Triple-Pane Workspace (`SecureChatDock` + PDF Resume + Dossier), `contract_to_hire` e-sign offers, Central Time (`America/Chicago` 23:59:59) deadlines + Extend/Withdraw, On-File Archive polite status email toggle (`anti_ghosting_notified_at`), RFC 5545 `.ics` invites + 1-to-3 proposed slots + 1-click `ProfessionalInterviewSlotCard`, `JobPosting` JSON-LD + `src`/`utm_source`/`ref` attribution, `r_...` per-seat referral links + Reporting Studio CSV.
- [x] Hero Copy, Team Seats Domain Gate, Inline Alerts & Bullet 3 (`00c4e20`, `f2dc33e`, `9e443a4`, `c54ea3c`) — Hero Slide 1 & OG/Twitter cards, 3-layer business-domain gate on `inviteOrganizationSeat`, `verifyAccountSignupOtp` `[SEATS:...]` claim fix, RBAC on billing portal & `revealProfile`, `ContextualAlert` inline alerts.

## Pending Staging QA (`staging @ 7d6ba84`)
- [ ] Homepage Hero Slider Copy Cleanup (`src/app/page.tsx`): Removed em-dashes in Slide 4 (`First Interaction to Signed Offer, All in One Place.`) and Slide 5 (`See Which Job Sites Send Real Hires and Which Ones Waste Money.`), and updated Final Slide (`smb_pricing`) headline from `Full-Team Hiring Software` to `Full-Team Hiring Ecosystem` (`$99/mo`).
- [ ] Homepage Hero Slide 1 `16:9` Platform Overview Modal (`EmployerWalkthroughModal.tsx`, pauses 15s carousel, `1:38`, `?v=20261225_v4`, `Watch Platform Overview`) + V4 19-Beat Sub-Pixel Zoomed-In Employer Platform Overview (3 real DSLR scenario photos incl. stressed businesswoman w/ ponytail & leather briefcase + 14 isolated populated 3x Retina tool shots at half-speed max 24px/s glides + progressive 4-state `That's Right!` splitter card + dedicated `Try For Free Now` Slate/Cobalt closeout card + real `Kore` 88.37s VO + full uncut 8.01s `4kFinalLogoAnimation.mp4` + 0.85s fade-in / 1.10s fade-out to black, `1920x1080` @ `59.94 fps` CFR, `-14.68 LUFS`, zero burned-in captions, `public/media/employer-ats-walkthrough.{mp4,vtt}` + zoomed dashboard poster).
- [ ] Wave 4C Copy Cleanup, `+$149`/30d Active Open Role (`STRIPE_PRICE_ACTIVE_ROLE_149`), Hardened `/apply/[token]` `JobPosting` JSON-LD, Share & QR Flyer Kit, Gated `/roles` Directory & Showcase + Audit Pass 1 & 2 fixes (`ops-store.ts` `+$149` sync, QR Flyer XSS escape, Signed Offer PDF RBAC/recusal guard, CSV formula-injection neutralization, `/roles` `VERCEL_ENV` gate, 6/6 E2E Step 3c sync).

## Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
