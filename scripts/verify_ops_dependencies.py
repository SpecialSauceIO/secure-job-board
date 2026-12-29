import re
import subprocess
import sys
from pathlib import Path

job_repo = Path("/Users/steve/Documents/secure-job-board")
ops_repo = Path("/Users/steve/Documents/special-sauce-ops")

failures = []

def check(condition: bool, label: str, detail: str = ""):
    if condition:
        print(f"  [PASS] {label}")
    else:
        print(f"  [FAIL] {label} -> {detail}")
        failures.append(f"{label}: {detail}")

print("=== SPECIAL SAUCE CROSS-REPO DEPENDENCY GUARD ===")

# Tab 1: Ops Vault Union-Merge & Filter Parity
bridge_txt = (job_repo / "src/lib/ops-bridge.ts").read_text()
store_txt = (ops_repo / "src/lib/ops-store.ts").read_text()

check(
    "mergedThread" in bridge_txt and "mergedThread" in store_txt,
    "Tab 1a: Thread union-merging active in both ops-bridge.ts & ops-store.ts",
    "Missing mergedThread logic in one of the repositories"
)
check(
    'txt.includes("✓ Resolved:")' not in bridge_txt and 'txt.includes("✓ Resolved:")' not in store_txt,
    "Tab 1b: No aggressive .includes('✓ Resolved:') filter hiding customer replies",
    "Found legacy substring filter in ops-bridge.ts or ops-store.ts"
)
support_page_txt = (job_repo / "src/app/dashboard/support/page.tsx").read_text()
check(
    "mergeKbTelemetryEvents" in bridge_txt
    and "mergeKbTelemetryEvents" in store_txt
    and "kb_telemetry_events" in bridge_txt
    and "kb_telemetry_events" in store_txt
    and "includePaidEmployerAts" in bridge_txt
    and "includePaidEmployerAts" in support_page_txt,
    "Tab 1c: KB telemetry union-merge (kb_telemetry_events) & server-enforced Paid Employer ATS paygate (includePaidEmployerAts) active across both repos",
    "Missing mergeKbTelemetryEvents / kb_telemetry_events or includePaidEmployerAts paygate"
)

# Tab 2: Inbound Email Multi-Line Quote Stripping & Loop Filter Parity
inbound_txt = (job_repo / "src/app/api/ops-inbound-email/route.ts").read_text()
ingest_txt = (ops_repo / "src/app/api/ingest/route.ts").read_text()

check(
    "SPECIAL SAUCE™ SUPPORT DESK" in inbound_txt and "SPECIAL SAUCE™ SUPPORT DESK" in ingest_txt,
    "Tab 2a: Signature marker stripping active in both ops-inbound-email & ingest routes",
    "Missing sigMarkers array in inbound email route"
)
check(
    'cleanReply.includes("SPECIAL SAUCE™ SUPPORT")' not in inbound_txt
    and 'cleanReply.includes("SPECIAL SAUCE™ SUPPORT")' not in ingest_txt,
    "Tab 2b: No false-positive loop rejection on quoted Special Sauce signatures",
    "Found legacy cleanReply.includes('SPECIAL SAUCE™ SUPPORT') loop check"
)

# Simulate a multi-line Gmail reply with quoted signature to prove it strips cleanly
sample_gmail_reply = (
    "Well, I think that's good. TY!\r\n\r\n"
    "On Mon, Nov 2, 2026 at 10:11 AM Special Sauce Support <\r\n"
    "support@specialsauce.io> wrote:\r\n\r\n"
    "> SPECIAL SAUCE™ SUPPORT DESK\r\n"
    "> Support Ticket [TKT-835517]\r\n"
    "> ✓ Resolved: Testing 123\r\n"
)
normalized = sample_gmail_reply.replace("\r\n", "\n")
stripped = re.sub(r"\nOn\s+[\s\S]{1,260}?wrote:\s*\n[\s\S]*$", "", normalized, flags=re.I).strip()
check(
    stripped == "Well, I think that's good. TY!",
    "Tab 2c: Simulated multi-line Gmail reply strips quoted card cleanly",
    f"Got unexpected output: {stripped!r}"
)

# Tab 3: Outbound & Digest Routing + Nomenclature/Pricing Hygiene
digest_txt = (job_repo / "src/app/api/cron/daily-digest/route.ts").read_text()
digest_parity_ok = (
    "rochelle@specialsauce.io" not in digest_txt.lower()
    and "Outbound Protected Applications" not in digest_txt
    and "Professional ($12/mo)" not in digest_txt
    and "Prestige ($19/mo)" not in digest_txt
    and all(
        tok in digest_txt
        for tok in [
            "\\[TIER:(free|employer_base|starter|growth|enterprise)\\]",
            "Verified Professional ($5 One-Time • $0/mo Free for Life)",
            "Free Workspace Test-Drive ($0/mo • Work-Domain Entry)",
            "Employer Workspace ($99/mo • Unlimited Seats)",
            "Active Open Roles (+$149 / 30-Day Cycle)",
            "Verified Applications Submitted",
        ]
    )
)
check(
    digest_parity_ok,
    "Tab 3: Daily digest routes to support@specialsauce.io with Wave 4C Live Pricing & zero retired $12/$19 tiers",
    "Daily digest routing, Wave 4C pricing, or retired tier drift in daily-digest/route.ts",
)

# Tab 4: Queue Owners & KB Integrity
page_txt = (ops_repo / "src/app/page.tsx").read_text()
check(
    "seenShort" in page_txt and "rochelle" not in store_txt.lower(),
    "Tab 4: By Owner Queue deduplicates short names and excludes legacy Rochelle entry",
    "Missing seenShort deduplication or found legacy Rochelle string"
)

# Tab 6: Global Sticky Header CSS Invariant
globals_css = (job_repo / "src/app/globals.css").read_text()
overflow_hidden_pages = [
    str(p.relative_to(job_repo))
    for p in sorted((job_repo / "src/app").rglob("page.tsx"))
    if "overflow-x-hidden" in p.read_text(encoding="utf-8")
]
check(
    "overflow-x: clip" in globals_css and len(overflow_hidden_pages) == 0,
    "Tab 6: globals.css & all src/app/**/page.tsx preserve overflow-x-clip (zero overflow-x-hidden)",
    "Sticky header violation: " + (", ".join(overflow_hidden_pages) if overflow_hidden_pages else "overflow-x: clip missing in src/app/globals.css")
)

# Tab 7: Authenticated Dashboard Navigation & Route Containment + Decommissioned Pre-ATS Guard
dash_files = sorted(list((job_repo / "src/app/dashboard").rglob("*.tsx")) + [
    job_repo / "src/components/SupportCenterClient.tsx",
    job_repo / "src/components/PlatformWorkflowsView.tsx",
])
route_leaks = []
for df in dash_files:
    if df.exists():
        content = df.read_text()
        for m in re.finditer(r"<(?:Link|a)\b[^>]*href=[\"\x27](/pricing|/employer-pricing|/professional-pricing|/security|/workflows|/how-it-works|/inbound-shield|/talent-shield|/hiring-bridge|/dashboard/hiring-bridge|/dashboard/talent-shield|/dashboard/inbound-shield|/w2-hiring|/signup[^\"\x27]*)[\"\x27][^>]*>", content, re.DOTALL):
            tag = " ".join(m.group(0).split())
            if "isDashboard" not in tag:
                route_leaks.append(str(df.relative_to(job_repo)) + ": " + tag[:80])
        for line_no, line in enumerate(content.splitlines(), 1):
            if "href=" in line and any(pub in line for pub in ["\"/about\"", "\"/pricing\"", "\"/employer-pricing\"", "\"/professional-pricing\"", "\"/security\"", "\"/workflows\"", "\"/how-it-works\"", "\"/inbound-shield\"", "\"/talent-shield\"", "\"/hiring-bridge\"", "\"/dashboard/hiring-bridge\"", "\"/dashboard/talent-shield\"", "\"/dashboard/inbound-shield\"", "\"/w2-hiring\"", "\"/signup\"", "\x27/about\x27", "\x27/pricing\x27", "\x27/employer-pricing\x27", "\x27/professional-pricing\x27", "\x27/security\x27", "\x27/workflows\x27", "\x27/how-it-works\x27", "\x27/inbound-shield\x27", "\x27/talent-shield\x27", "\x27/hiring-bridge\x27", "\x27/dashboard/hiring-bridge\x27", "\x27/dashboard/talent-shield\x27", "\x27/dashboard/inbound-shield\x27", "\x27/w2-hiring\x27", "\x27/signup\x27"]):
                if "isDashboard ?" not in line and not line.strip().startswith("//"):
                    route_leaks.append(str(df.relative_to(job_repo)) + ":" + str(line_no))
check(
    len(route_leaks) == 0,
    "Tab 7: Zero dashboard-to-public or decommissioned route leaks (/about, /pricing, /security, /workflows, /inbound-shield, /talent-shield, /hiring-bridge, /dashboard/hiring-bridge, /w2-hiring, /signup)",
    "Found unguarded public or decommissioned links in dashboard: " + ", ".join(route_leaks[:5])
)

decommissioned_pre_ats_paths = [
    "src/components/TalentShieldGuideView.tsx",
    "src/components/HiringBridgeScrollStage.tsx",
    "src/app/dashboard/hiring-bridge",
    "src/app/dashboard/talent-shield",
    "src/app/dashboard/inbound-shield",
    "src/app/hiring-bridge",
    "src/app/talent-shield",
    "src/app/inbound-shield",
]
resurrected_pre_ats = [p for p in decommissioned_pre_ats_paths if (job_repo / p).exists()]
retired_copy_hits = []
retired_copy_re = re.compile(r"\b(?:Talent Shield|Hiring Bridge|Bridge Pack)\b", re.I)
for df in dash_files:
    if df.exists():
        for line_no, line in enumerate(df.read_text().splitlines(), 1):
            s = line.strip()
            if s.startswith("//") or s.startswith("{/*") or s.startswith("*"):
                continue
            if retired_copy_re.search(line):
                retired_copy_hits.append(f"{df.relative_to(job_repo)}:{line_no}")
check(
    len(resurrected_pre_ats) == 0 and len(retired_copy_hits) == 0,
    "Tab 7b: Decommissioned pre-ATS Talent Shield / Hiring Bridge guide routes, components & dashboard copy permanently absent",
    f"Resurrected paths={resurrected_pre_ats} | Retired copy hits={retired_copy_hits[:5]}"
)

# TypeScript Compilation Check Across Both Repos
for name, repo in [("secure-job-board", job_repo), ("special-sauce-ops", ops_repo)]:
    res = subprocess.run(["npx", "tsc", "--noEmit"], cwd=str(repo), capture_output=True, text=True)
    check(res.returncode == 0, f"TypeScript Compiler ({name}): 0 errors", res.stdout + res.stderr)

# Tab 8: Production Pricing & Onboarding Workflow Contract Invariants (Wave 4C Flat-Access Billing)
checkout_txt = (job_repo / "src/app/api/billing/create-checkout-session/route.ts").read_text()
billing_lib_txt = (job_repo / "src/lib/employer-billing.ts").read_text()
required_checkout_prices = [
    ("explorer:", "priceCents: 500"),
    ("candidate_explorer:", "priceCents: 500"),
    ("professional:", "priceCents: 1200"),
    ("prestige:", "priceCents: 1900"),
]
required_billing_prices = [
    ("EMPLOYER_BASE_WORKSPACE", "priceCents: 9900"),
    ("ACTIVE_ROLE_CYCLE", "priceCents: 14900"),
    ("bridge_pack_25:", "priceCents: 5000"),
    ("bridge_pack_50:", "priceCents: 9500"),
    ("bridge_pack_150:", "priceCents: 27000"),
]
tab8_ok = all(
    checkout_txt.find(t_key) != -1 and p_str in checkout_txt[checkout_txt.find(t_key):checkout_txt.find(t_key)+400]
    for t_key, p_str in required_checkout_prices
) and all(
    billing_lib_txt.find(b_key) != -1 and b_str in billing_lib_txt[billing_lib_txt.find(b_key):billing_lib_txt.find(b_key)+400]
    for b_key, b_str in required_billing_prices
)
ops_health_txt = (job_repo / "src/app/api/ops-health/route.ts").read_text()
ops_pricing_ok = all(
    tok in ops_health_txt
    for tok in [
        "EMPLOYER_BASE_WORKSPACE?.priceCents === 9900",
        "ACTIVE_ROLE_CYCLE?.priceCents === 14900",
        "EMPLOYER_BRIDGE_TOPUP_PACKS?.bridge_pack_25?.priceCents === 5000",
        "EMPLOYER_BRIDGE_TOPUP_PACKS?.bridge_pack_50?.priceCents === 9500",
        "EMPLOYER_BRIDGE_TOPUP_PACKS?.bridge_pack_150?.priceCents === 27000",
    ]
) and all(
    tok in page_txt
    for tok in [
        "Practice Mode ($0)",
        "Employer Workspace ($99/mo)",
        "+25 Bridge Reserve ($50)",
    ]
)
check(
    tab8_ok and ops_pricing_ok,
    "Tab 8: All Professional ($5/$12/$19), Employer ($0 Free Workspace / $99 Employer Workspace / +$149 Active Role) & Reserve Bridge Packs ($50/$95/$270) locked across Checkout, ops-health & Ops Console",
    "Production pricing drift detected in create-checkout-session/route.ts, employer-billing.ts, ops-health/route.ts, or special-sauce-ops/src/app/page.tsx",
)

# Tab 9: Next.js Turbopack "use client" Directive First-Line Guard
bad_client_files = []
for repo_root in (job_repo, ops_repo):
    for f in (repo_root / "src").rglob("*.ts*"):
        txt_f = f.read_text()
        if "'use client'" in txt_f or '"use client"' in txt_f:
            non_empty = [ln.strip() for ln in txt_f.splitlines() if ln.strip() and not ln.strip().startswith("//")]
            if non_empty and non_empty[0] not in ("'use client'", '"use client"', "'use client';", '"use client";'):
                bad_client_files.append(f"{repo_root.name}/{f.relative_to(repo_root)}")
check(
    len(bad_client_files) == 0,
    "Tab 9: All Client Components place 'use client' strictly on line 1 (Turbopack build guard)",
    f"Files with imports before use client: {bad_client_files}",
)

# Tab 9b: Static Turbopack Route-Config Re-Export Guardrail
route_cfg_names = (
    "dynamic",
    "revalidate",
    "runtime",
    "fetchCache",
    "maxDuration",
    "preferredRegion",
    "dynamicParams",
)
route_cfg_re = re.compile(r"\b(?:" + "|".join(route_cfg_names) + r")\b")
reexport_stmt_re = re.compile(
    r"^\s*export\s+(?:\*(?:\s+as\s+\w+)?\s+from\s+[\"\x27][^\"\x27]+[\"\x27]|\{([\s\S]*?)\}\s+from\s+[\"\x27][^\"\x27]+[\"\x27])",
    re.MULTILINE,
)
bad_route_cfg_reexports = []
for f in sorted((job_repo / "src/app").rglob("*")):
    if f.is_file() and f.suffix in (".ts", ".tsx", ".js", ".jsx") and f.stem in ("page", "layout", "route"):
        txt_f = f.read_text(encoding="utf-8", errors="ignore")
        # Strip block and single-line comments before scanning export statements
        no_comments = re.sub(r"/\*[\s\S]*?\*/", "", txt_f)
        no_comments = re.sub(r"//[^\n]*", "", no_comments)
        for m in reexport_stmt_re.finditer(no_comments):
            brace_body = m.group(1)
            if brace_body is None or route_cfg_re.search(brace_body):
                snippet = " ".join(m.group(0).split())[:90]
                bad_route_cfg_reexports.append(f"{f.relative_to(job_repo)}: {snippet}")
check(
    len(bad_route_cfg_reexports) == 0,
    "Tab 9b: Zero Turbopack route-segment config re-exports (dynamic/revalidate/runtime/fetchCache/maxDuration/preferredRegion/dynamicParams) in src/app/**/{page,layout,route}.*",
    f"Found forbidden route-config re-exports: {bad_route_cfg_reexports[:5]}",
)

# Tab 10: Module-level SDK build guard + 12-Sensor Live Telemetry Contract (7 Core + WF1-WF5)
wh_file = job_repo / "src/app/api/webhooks/stripe/route.ts"
if wh_file.exists():
    wh_c = wh_file.read_text()
    check(
        "new Stripe(process.env.STRIPE_SECRET_KEY!" not in wh_c and "process.env.SUPABASE_SERVICE_ROLE_KEY!" not in wh_c.split("export async function")[0],
        "Tab 10a: Stripe webhook uses build-safe env fallbacks for Vercel Preview builds",
        "webhooks/stripe/route.ts contains unguarded module-level env vars",
    )

telemetry_dash_txt = (ops_repo / "src/components/LiveTelemetryDashboard.tsx").read_text()
required_12_sensors = [
    "stage1_2_vault_storage",
    "auth_and_profiles_rls",
    "marketplace_pitch_application_engine",
    "stripe_identity_gate",
    "ai_fit_radar_engine",
    "employer_dns_verifier",
    "resend_outbound_notifications",
    "workflow_professional_onboarding_checkout",
    "workflow_employer_onboarding_pass",
    "workflow_dashboard_auth_and_support_gating",
    "workflow_ops_inbound_outbound_email_bridge",
    "workflow_gift_voucher_ledger_integrity",
]
missing_sensors = [sid for sid in required_12_sensors if sid not in ops_health_txt]
ops_health_invariants_ok = all(
    tok in ops_health_txt
    for tok in [
        "overallStatus",
        "hbAgeMin <= 45",
        "w.updated_at = nowIso",
        "error_logs",
        "export async function POST",
    ]
)
dash_first_line = telemetry_dash_txt.splitlines()[0].strip() if telemetry_dash_txt.splitlines() else ""
dash_12_ok = (
    dash_first_line in ('"use client"', "'use client'", '"use client";', "'use client';")
    and "12-Sensor" in telemetry_dash_txt
    and "WF1–WF5" in telemetry_dash_txt
    and "indigo-" not in telemetry_dash_txt
    and "purple-" not in telemetry_dash_txt
)
check(
    len(missing_sensors) == 0 and ops_health_invariants_ok and dash_12_ok,
    "Tab 10b: 12-Sensor Live Telemetry (7 Core + WF1-WF5 $5 Gift Voucher Ledger Integrity), 45m Gmail heartbeat, System_Outage updated_at, error_logs & Option A LiveTelemetryDashboard verified",
    f"missing_sensors={missing_sensors} | ops_health_invariants_ok={ops_health_invariants_ok} | dash_12_ok={dash_12_ok}",
)

# Canonical Route Architecture Wave 1, Wave 2 & Wave 3 Guard
next_cfg_txt = (job_repo / "next.config.ts").read_text()
required_canonical_pages = [
    "src/app/signup/professional/page.tsx",
    "src/app/apply/[token]/page.tsx",
    "src/app/how-it-works/page.tsx",
    "src/app/dashboard/employer/hiring-bridge/page.tsx",
    "src/app/dashboard/how-it-works/page.tsx",
    "src/app/dashboard/employer/roles/page.tsx",
    "src/app/dashboard/employer/roles/new/page.tsx",
    "src/app/dashboard/employer/roles/[id]/edit/page.tsx",
    "src/app/dashboard/employer/invitations/page.tsx",
    "src/app/dashboard/employer/membership/page.tsx",
    "src/app/dashboard/roles/page.tsx",
    "src/app/dashboard/invitations/page.tsx",
    "src/app/dashboard/membership/page.tsx",
]
missing_canonical_pages = [p for p in required_canonical_pages if not (job_repo / p).exists()]
required_redirects = [
    'source: "/shield/:token", destination: "/apply/:token"',
    'source: "/hiring-bridge/:token", destination: "/apply/:token"',
    'source: "/dashboard/hiring-bridge", destination: "/dashboard"',
    'source: "/dashboard/employer/jobs", destination: "/dashboard/employer/roles"',
    'source: "/dashboard/employer/jobs/:path*", destination: "/dashboard/employer/roles/:path*"',
    'source: "/dashboard/employer/pitches", destination: "/dashboard/employer/invitations"',
    'source: "/dashboard/employer/pitches/:path*", destination: "/dashboard/employer/invitations/:path*"',
    'source: "/dashboard/employer/billing", destination: "/dashboard/employer/membership"',
    'source: "/dashboard/employer/billing/:path*", destination: "/dashboard/employer/membership/:path*"',
    'source: "/dashboard/jobs", destination: "/dashboard/roles"',
    'source: "/dashboard/jobs/:path*", destination: "/dashboard/roles/:path*"',
    'source: "/dashboard/requests", destination: "/dashboard/invitations"',
    'source: "/dashboard/requests/:path*", destination: "/dashboard/invitations/:path*"',
    'source: "/dashboard/billing", destination: "/dashboard/membership"',
    'source: "/dashboard/billing/:path*", destination: "/dashboard/membership/:path*"',
]
missing_redirects = [r for r in required_redirects if r not in next_cfg_txt]
check(
    len(missing_canonical_pages) == 0 and len(missing_redirects) == 0,
    "Canonical Route Architecture (Wave 1, Wave 2 & Wave 3): All canonical Public, Employer & Professional entrypoints & HTTP 308 redirects active",
    f"Missing pages={missing_canonical_pages} | Missing redirects={missing_redirects}",
)

if failures:
    print(f"\n[DEPENDENCY GUARD FAILED] {len(failures)} issue(s) detected.")
    sys.exit(1)
else:
    print("\n[DEPENDENCY GUARD PASS] All cross-repo invariants and TypeScript checks passed.")
