# SpecialSauce Audit & Parity State

## Locked Decisions & Parity Rules
- 100% `ss` CLI for repo ops (`ss status`, `ss audit-copy`, `ss audit-security`, `ss verify-local`, `ss stage`, `ss prod`). Never touch `main` directly or bypass `verify_ops_dependencies.py`.
- Plain English across UI: Professional, Protected Role, 2-Stage Privacy Handshake, Interactive Practice Mode, On-File Archive, Direct W-2 Hire / Contract-to-Hire. Official positioning: "The World's First Secured Workforce Ecosystem™".
- Option A Dark-Slate (`#020617`, `#0b1220`, `#0f172a`, `border-slate-800`): Emerald (`#10b981`) for ALL Employer primary actions and Verification badges, Cobalt/Sky for Professionals/Ecosystem chrome, muted Amber strictly for Practice Sample / urgent timer / priority badges, zero legacy purple/indigo.
- TrueFit v2.2 deterministic cache (`tf_v2_2_`, `cand_v5_`, `emp_v5_`) and whole-word search.
- Locked Pricing (Tab 8 — Wave 4C Flat-Access):
  - Professionals: Explorer ($5 one-time ID check, $0/mo forever, 100% credited to Month 1), Professional ($12/mo, 15 Protected Applications/mo), Prestige ($19/mo, Unlimited).
  - Employers: Interactive Practice Mode ($0/mo, 3-layer work-domain gate blocking 126,418 free/ISP/relay/disposable domains + parent-domain suffix walking + server DNS MX check, no card, pre-filled sample workspace), Base Workspace ($99/mo, Verification Included, Unlimited Team Seats at $0/user, Careers Portal, 24/7 Reporting Studio, On-File Archive, $0 Direct W-2 and 1099/C2C Commission), Active Open Role (+$99 per 30-day cycle w/ countdown timer, 25 Sponsored Stripe ID Checks + $0 single-profile 40%+ TrueFit outreach; closing halts renewal and returns unused paid checks to reserve), Role-Targeted Bridge Packs: +25/$50, +50/$95, +150/$270 (`[BRIDGE_RESERVE:N]`). Legacy DB rows remain read-compatible.
  - Institutional Partner Blocks: $2,250 / $4,450 / $9,450 (under $10k micro-purchase threshold).
- Tab 5 Support Gating: $0/mo tiers (`explorer`, Employer Practice Mode) route to 1-Way Feedback Stream; paid monthly tiers unlock 2-Way 1-on-1 US human support (`[TKT-XXXXXX]`).
- True Horizon™ (`horizon` DLC): Strictly gated off until 2027 (`NEXT_PUBLIC_ENABLE_TRUE_HORIZON` unset).

## Completed & Live on Production (`origin/main`)
- [x] Core Platform, Security & Verified Hiring Bridge (Waves 1–9, `6905256`, `584ec35`, `1bab38f`, `0c5c094`, `4a258b3`) — Resume Auto-Fill, Role Generator, Talent Search, Protected Applications, Org Verification, Support Desk, Hiring Bridge (`ss_inv_`), Pre-Stripe 40%+ TrueFit Gate, Legal Name Match, Tab 7 Containment, AES-256-GCM Ops Vault, 12/12 `ops-health` sensors.
- [x] Wave 3 Institutional Partners & WF5 Telemetry (`345ef23`, `28943a1`, `6894bd1`; ops `3adf5f5`, `d186a77`) — `/partners`, `/dashboard/partner*`, `SS-PRO` / `SS-EMP` zero-card redeem, 10/10 Dependency Guard, 12th WF5 sensor.
- [x] Employer ATS Waves 1–4C (`66a5ff4`, `afc497a`, `b74347f`, `30d4731`; ops `d152420`) — 7-link Employer nav, Two-Lane Talent Directory, `/careers/[slug]`, Pipeline Dossier, scorecards, W-2/1099 e-sign offers, Ready-for-Payroll ZIP/CSV, Reporting Studio, $0 Interactive Practice Mode, $99/mo Base Workspace + $99/Active Role w/ 30-day timers, and Role-Targeted Bridge Reserve (`[BRIDGE_RESERVE:N]`) w/ idempotent close rollback.

## Pending Localhost / Staging QA (`staging`)
- [ ] Public Site Copy Declutter, Frictionless Signup UX & 3-Layer Employer Work-Domain Gate — Replaced short hardcoded free-email lists across all employer signup/workspace routes with a unified 3-layer gate: client instant set (`src/lib/employer-domain-client.ts`), authoritative 126,418-domain server dataset (`src/lib/server/employer-blocked-domains.json` + `src/lib/server/employer-domain-gate.ts`) with multi-part public-suffix-safe parent-domain walking (`mail.juno.com`, `austin.rr.com`), `qa_bypass_accounts` allowlist, and server DNS MX/A/AAAA validation (`POST /api/auth/check-employer-domain`); eliminated mid-keystroke Rose warning jitter on `/signup/employer` (validates on blur/submit and clears immediately on valid company domain); decluttered `/signup`, `/signup/employer`, `/signup/professional`, `/login`, and `OnboardingPlanStep.tsx`; tightened public copy across `/`, `/pricing`, `/how-it-works`, `/hiring-bridge`, `/partners`, `/about`, `/security`, and `faqs.ts` while purging residual retired $25/Founding strings.

## Next Feature Queue & Deferred Modules
- [ ] True Horizon™ (`horizon` — deferred until 2027; `NEXT_PUBLIC_ENABLE_TRUE_HORIZON` stays unset)
