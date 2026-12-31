---
trigger: always_on
description: SpecialSauce.io & special-sauce-ops execution discipline, Option A palette, 10-tab cross-repo dependency guard, and Meta Ads/Pixel invariants
---

# SpecialSauce.io & special-sauce-ops — Operating, Dependency & Meta Ads Standards

Applies to `/Users/steve/Documents/secure-job-board` (`SpecialSauce.io`) and `/Users/steve/Documents/special-sauce-ops` (Operations Console). For live Wave 4C pricing, positioning, and banned terminology, treat `/Users/steve/Documents/secure-job-board/GEMINI.md` as the source of truth.

## 1. Execution & Promotion Discipline (CRITICAL HUMAN GATES)
- **Active Branch:** Always work on local `staging`. Never commit or push directly to `main`.
- **CLI Workflow (`ss`):**
  - Run `./ss` (or `ss`) from `/Users/steve/Documents/secure-job-board` (pass `--ops` for `special-sauce-ops`).
  - Start every task with `ss status` (and `ss status --ops` when touching cross-repo telemetry, ops vault, or auth/webhooks) to verify clean working trees, branch sync, and `AUDIT_STATE.md`.
  - Keep edits surgical (1–3 files per wave). Run `npx tsc --noEmit`, `ss audit-copy`, and `ss audit-security` to verify zero TypeScript or banned-term regressions.
  - Update `AUDIT_STATE.md` (with zero raw angle brackets in markdown prose) before staging.
- **HARD HUMAN APPROVAL GATES (NEVER AUTO-RUN):**
  1. **STOP for Localhost QA:** After editing files and confirming `npx tsc --noEmit` passes with 0 errors, output a concise bulleted QA checklist (exact routes, visible copy strings, and clicks to test on `http://localhost:3000`). **NEVER** run `ss verify-local` or `ss stage` until Steve explicitly confirms localhost QA passed.
  2. **STOP for Staging QA:** After Steve approves staging and `ss verify-local` + `ss stage "commit message"` succeed, output the Staging verification checklist. **NEVER** run `ss prod` until Steve explicitly confirms Staging QA passed.
  3. **Zero Raw Git Bypass:** Never run raw `git push` or `SS_ALLOW_PROD_PROMOTE=1` manually; always promote through `ss stage` and `ss prod` so `scripts/verify_ops_dependencies.py` enforces cross-repo invariants.
- **True Horizon™ (DLC):** Keep hidden unless `NEXT_PUBLIC_ENABLE_TRUE_HORIZON === 'true'` (deferred until 2027).

## 2. Option A Architectural Dark-Slate Palette
- `#020617` (`bg-slate-950`) page background, `#0b1220` elevated containers, `#0f172a` (`bg-slate-900`) primary cards, `1px` `#1e293b` (`border-slate-800`) borders.
- **Institutional Cobalt / Sky (`#0077D4` / `#38bdf8`):** Professionals & Ecosystem UI chrome.
- **Emerald (`#10b981`):** Employers & Verification badges.
- **Muted Amber:** Founding Partner / Credited Value / Action-Needed notices only.
- **Subtle Rose:** Blocked threats & validation errors.
- Eliminate legacy purple/indigo (`indigo-*`, `purple-*`) across public and shared workspace surfaces.

## 3. 10-Tab Cross-Repo Dependency Guard (`verify_ops_dependencies.py`)
1. **Ops Vault Merge (`ops-bridge.ts` & `ops-store.ts`):** Union-merge `item.thread` by message `id`; preserve newest ISO `last_gmail_heartbeat_at` and `last_health_matrix_at`; stamp `item.updated_at = nowIso` on every `state` change; keep identical auto-ack prefix filters.
2. **Inbound Email & 45m Gmail Heartbeat:** Point all external webhooks (`UrlFetchApp`, Stripe, Resend) to `https://www.specialsauce.io` (with `www.`); keep `pollInboundSupportEmails()` first in `Code.gs`; customer replies reopen tickets (`state = "open"`, `closed_at = null`, `status = "pending_support"`).
3. **Outbound Support & Digests:** Keep `[TKT-XXXXXX]` in subjects, `reply_to: "support@specialsauce.io"`, and send alerts/digests exclusively to `support@specialsauce.io`.
4. **Queue Owners & Roster:** Deduplicate `allOwnersList` by stripping `(Ops Admin)`; never globally remove `'Special Sauce Support'` from `ops-store.ts`.
5. **Support Gating:** `$0/mo` accounts receive self-service FAQ + 1-Way Feedback Stream; active paid Employer Workspace (`$99/mo`) seats route to 2-Way 1-on-1 US human support (per `secure-job-board/GEMINI.md` Wave 4C Live Model).
6. **Global Layout & Media:** Keep `overflow-x: clip` (never `hidden`) on `html, body` in `globals.css`; bump `?v=YYYYMMDD_vX` on replaced static media.
7. **Dashboard Route Containment & Canonical Slugs:** Authenticated `/dashboard/*` views must never link to public `/pricing`, `/security`, `/about`, `/how-it-works`, `/workflows`, `/hiring-bridge`, or `/signup` — always use canonical `/dashboard/membership`, `/dashboard/employer/membership`, `/dashboard/support?tab=security`, `/dashboard/how-it-works`, or `/dashboard/hiring-bridge` (and keep dual canonical + legacy `revalidatePath` calls).
8. **Production Pricing & Timezone Contract:** Keep live `priceCents` locked to the Wave 4C Live Model in `secure-job-board/GEMINI.md` (with retired `$12/mo` and `$19/mo` subscriptions blocked in checkout) and stamp Central Time (`America/Chicago`) on `ops-health`.
9. **Client Directive:** Keep `'use client'` as line 1 in every Client Component; insert new imports below it.
10. **11-Sensor Live Telemetry (`ops-health/route.ts` & `LiveTelemetryDashboard.tsx`):** Maintain all 11 runtime checks (7 core + WF1–WF4; `organizations` uses `verification_status` / `subscription_tier`, `email` lives on `auth.users`), propagate `overallStatus`, enforce 45m Gmail heartbeat freshness, auto-resolve stale `System_Outage` items when `criticalIssues.length === 0`, and preserve `POST /api/ops-health` error beacons.

## 4. Meta Ads, Pixel & Domain Verification Invariants
- **Verified Production IDs & Assets:**
  - **Domain:** `specialsauce.io` (DNS hosted on GoDaddy `ns35/ns36.domaincontrol.com`; verified via `<meta name="facebook-domain-verification" content="bqyppl8kpas6ub1hddlkcnlut7aayr" />` in `src/app/layout.tsx`, overridable via `NEXT_PUBLIC_META_DOMAIN_VERIFICATION`).
  - **Meta Pixel / Dataset ID:** `4694876427452471` (`NEXT_PUBLIC_META_PIXEL_ID`).
  - **Meta Business Portfolio ID:** `1453936056921308` (`SpecialSauce.io`).
  - **Meta Ad Account ID:** `1176232395276864` (`SpecialSauce.io - Direct-Hire ATS`).
- **Site & CSP Requirements:**
  - Keep `https://connect.facebook.net` in `script-src`, `img-src`, and `connect-src`, and `https://www.facebook.com` in `img-src`, `connect-src`, and `form-action` (`next.config.ts`).
  - Fire `PageView` on public routes (`MarketingPixels.tsx`) and `Lead` / `CompleteRegistration` on `/signup/employer` and `/signup/professional`; keep `/dashboard/*` and Global Privacy Control (GPC) strictly excluded per Privacy Policy.
  - Always use canonical `https://www.specialsauce.io` as the Ad Destination URL (preserving `fbclid` and `utm_*` params without an extra apex redirect hop).
- **Platform Pre-Flight Checks Before Any Campaign Launch:**
  - Confirm `specialsauce.io` is **Verified** in Business Settings → Domains with Connected Assets linked.
  - Confirm **Events Manager → Settings → Traffic Permissions** allowlists `specialsauce.io and subdomains` and **Diagnostics** shows **0 active errors**.
  - Confirm **Test Events** receives live `PageView` from `https://www.specialsauce.io`, and the Ad Set / Ad has **Website events** enabled with Pixel `4694876427452471`.
  - **Browser Auth Note:** `business.facebook.com` passkey/WebAuthn prompts cannot complete inside the embedded Antigravity browser; `eventsmanager.facebook.com` and `adsmanager.facebook.com` can be driven directly once the user is signed in.
