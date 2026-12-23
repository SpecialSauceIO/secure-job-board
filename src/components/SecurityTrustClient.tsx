"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { LEGAL_CONFIG } from "@/constants/legal"
import { TECHNICAL_SECURITY_ARCHITECTURE_DATA } from "@/constants/faqs"
import { SecurityDefenseScrollStage } from "@/components/SecurityDefenseScrollStage"

type ViewMode = "standard" | "technical"

const DATA_BOUNDARY_COLUMNS = [
  {
    badge: "Isolated Inside Stripe",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    borderClass: "border-slate-800",
    title: "Biometrics & Payment Vault",
    items: [
      "Driver's licenses, passports & live selfie checks",
      "Credit cards, ACH routing & billing credentials",
      "PCI-DSS Level 1 & SOC 2 Type II certified storage",
    ],
  },
  {
    badge: "Encrypted on Special Sauce",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    borderClass: "border-slate-800",
    title: "Private Resume & Account Protection",
    items: [
      "Resumes stored in private, encrypted storage (never public or indexed)",
      "Skills and automatic resume match (TrueFit™) data isolated to your account",
      "Encrypted private messages and expiring download links",
    ],
  },
  {
    badge: "Never Stored or Sold",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    borderClass: "border-slate-800",
    title: "Strict Zero-Resale Boundary",
    items: [
      "Zero raw ID photos or card numbers in our database",
      "Zero public searchable resumes or broker syndication",
      "Zero external AI model training on your private data",
    ],
  },
] as const

const STANDARD_PILLARS = [
  {
    badge: "1. Private Resume & Visibility Controls",
    badgeColor: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    dotColor: "bg-sky-400",
    title: "You Decide Who Sees Your Profile & Resume",
    summary: "Your PDF resume stays in private, encrypted storage—never searchable on the open web. Choose the exact visibility setting that fits your search.",
    bullets: [
      "3-Way Visibility Controls: Set your account to Open to Employers, Private Account, or This Application Only anytime.",
      "Direct Shareable Apply Links: Applicant Tracking System (ATS) apply links screen external applicants with automatic resume matching (TrueFit™) and Stripe photo ID checks.",
      "Private In-Platform Chat: Message verified hiring teams directly without exposing your personal phone number.",
    ],
  },
  {
    badge: "2. Stripe Identity & Business Verification",
    badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40",
    dotColor: "bg-emerald-400",
    title: "Zero Raw ID Document Custody",
    summary: "We never store raw driver's licenses, passports, selfies, or SSNs—every government-ID check runs at the perimeter via Stripe Identity.",
    bullets: [
      "Professionals: Verified directly by Stripe Identity; we store only a simple verified confirmation.",
      "Employers: Verified via corporate domain, Federal Employer ID Number (EIN), and admin Stripe Identity before publishing roles.",
      "Zero Raw Document Storage: Government IDs, selfies, and SSNs never touch SpecialSauce.io servers.",
    ],
  },
  {
    badge: "3. Fresh Open Roles & Anti-Scraping",
    badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    dotColor: "bg-emerald-400",
    title: "No Ghost Listings or Bulk Scraping",
    summary: "Every open role and employer workspace stays fresh and accountable:",
    bullets: [
      "30-Day Role Auto-Expiry: Roles close automatically after 30 days unless actively renewed.",
      "Verified-Employer Anti-Scraping Controls: Automated rate limits and domain verification block bulk data harvesting.",
      "Built-In Hiring & Payroll Handoff: Interview, send e-sign offers, and export payroll-ready packets at $0 hiring commission.",
    ],
  },
  {
    badge: "4. Fair Matching & Dealbreaker Protection",
    badgeColor: "bg-sky-500/20 text-sky-300 border-sky-400/40",
    dotColor: "bg-sky-400",
    title: "Automatic Resume Matching (TrueFit™) & Dealbreakers",
    summary: "Matching evaluates real skills, tenure, pay alignment, credentials, and communication.",
    bullets: [
      "Hands-On Experience Counts: Roles accepting experience in place of a degree weight practical history fairly.",
      "Dealbreaker Firewall: Automatically blocks invitations below your minimum pay or outside your work model.",
    ],
  },
]

const TECHNICAL_PILLARS = [
  {
    badge: "1. Private Resume Storage & 3-Way Visibility",
    badgeColor: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    dotColor: "bg-sky-400",
    title: "Server-Enforced Visibility & Ephemeral Signed Resume URLs",
    summary: "Uploaded PDF resumes stay inside a private, non-public Supabase Storage bucket protected by PostgreSQL Row-Level Security (RLS). Server-side queries enforce each Professional's 3-way visibility mode (Open to Employers, Private Account, or This Application Only).",
    bullets: [
      "Encrypted Threads: Verified company entities and Professionals communicate inside encrypted workspace threads with heuristic phishing and SSN-lure filtering.",
      "Ephemeral Signed URLs: Authorized hiring teams access resumes exclusively via 1-hour (3,600s TTL) cryptographically signed PDF URLs—never public links.",
    ],
  },
  {
    badge: "2. Offloaded Biometric & Payment Vaulting",
    badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40",
    dotColor: "bg-emerald-400",
    title: "Zero Raw Identity Document Custody, Biometrics, or PAN Data on Our Servers",
    summary: "Special Sauce Solutions LLC never ingests or persists raw driver's license scans, passport photos, live biometric selfies, Social Security Numbers, or raw payment card numbers (PAN) on SpecialSauce.io infrastructure—government-ID verification executes strictly at the perimeter through Stripe Identity.",
    bullets: [
      "Professional Verification: Processed inside Stripe Identity (SOC 2 Type II & ISO 27001 certified); Special Sauce receives an HMAC-SHA256 signed webhook and persists only a boolean identity_verified flag.",
      "Employer 3-Pillar Verification: Enforces corporate domain DNS MX/TXT verification, 90-day RDAP domain registration age checks, IRS EIN attestation, and admin Stripe Identity verification.",
      "Institutional Workforce & Education Partner Isolation (FERPA & WIOA Privacy By Design): Sponsoring workforce or education partners using funded voucher blocks can audit aggregate claim/outcome metrics—while private resume files, 1-on-1 messages, individual job application transcripts, salary preferences, and perimeter Stripe Identity documents remain strictly isolated and inaccessible to sponsors.",
    ],
  },
  {
    badge: "3. Anti-Harvesting & Freshness Guardrails",
    badgeColor: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    dotColor: "bg-emerald-400",
    title: "30-Day TTL Job Expiry & Verified-Employer Anti-Scraping Limits",
    summary: "Traditional job boards reward 6-month-old ghost jobs and automated bulk resume scraping. Special Sauce enforces deterministic state-machine guardrails:",
    bullets: [
      "30-Day Auto-Expiry: Every active job listing enforces a hard 30-day TTL and transitions out of active search unless renewed by the hiring team.",
      "Verified-Employer Anti-Scraping Rate Limits: Directory queries, profile views, and message dispatches are rate-limited server-side and scoped strictly to verified workspaces, neutralizing bulk harvesting.",
    ],
  },
  {
    badge: "4. Deterministic TrueFit\u2122 Engine & Dealbreaker Firewall",
    badgeColor: "bg-sky-500/20 text-sky-300 border-sky-400/40",
    dotColor: "bg-sky-400",
    title: "5-Pillar TrueFit Score\u2122, Language Matrix & Hard Dealbreaker Firewall",
    summary: "Our deterministic matching engine evaluates professionals and roles across five weighted pillars: Core Competencies, Skill Tenure, Logistics & Pay, Industry & Credentials, and Execution & Communication.",
    bullets: [
      "Practical Experience Parity: Roles configured with degree-equivalency flags weight verified hands-on tenure equally alongside CEFR/proficiency language matrices.",
      "Hard Dealbreaker Firewall: Server-side pre-flight validation blocks outbound invitations that violate a professional\u2019s minimum compensation floor, work model, or employment type.",
    ],
  },
]

const TECHNICAL_SPECS_MATRIX = [
  {
    layer: "Encryption at Rest",
    standard: "AES-256 Block & Object Encryption",
    info: "All PostgreSQL database volumes, automated backups, and private resume PDF objects in vault storage are encrypted at rest using AES-256.",
  },
  {
    layer: "Encryption in Transit",
    standard: "TLS 1.3 / HTTPS Strict Transport Security (HSTS)",
    info: "All client-to-edge and server-to-subprocessor traffic enforces TLS 1.2/1.3 with strong cipher suites (ECDHE-RSA/ECDSA with AES-128/256-GCM).",
  },
  {
    layer: "Resume Vault Access Control",
    standard: "PostgreSQL Row-Level Security (RLS) + Ephemeral Signed URLs",
    info: "Resume buckets are non-public by default. Access requires explicit stage transition by the professional, generating a time-bound (3,600-second TTL) cryptographically signed token.",
  },
  {
    layer: "Biometric & Payment Isolation",
    standard: "Stripe Identity & Stripe Billing (PCI-DSS Level 1 / SOC 2 Type II)",
    info: "Government ID captures, facial biometrics, and payment methods are tokenized directly via Stripe TLS iframes. Webhook events are verified via HMAC-SHA256 signatures.",
  },
  {
    layer: "Corporate Entity Verification",
    standard: "RDAP Registry + DNS MX/TXT + IRS EIN Attestation",
    info: "Blocks disposable/free webmail domains, verifies domain age >= 90 days via RDAP lookup, validates mail exchange records, and requires admin biometric verification.",
  },
  {
    layer: "AI & Data Governance",
    standard: "Zero Public LLM Training Policy",
    info: "Private resumes, compensation floors, and chat transcripts are strictly isolated to your account workflow and are never sold, syndicated, or used to train external AI models.",
  },
]

export function SecurityTrustClient() {
  const [mode, setMode] = useState<ViewMode>("standard")
  const [copiedBrief, setCopiedBrief] = useState(false)
  const handleCopyBrief = () => {
    if (typeof navigator === "object" && navigator.clipboard) {
      navigator.clipboard.writeText(TECHNICAL_SECURITY_ARCHITECTURE_DATA.copyPasteSecurityBrief)
      setCopiedBrief(true)
      setTimeout(() => setCopiedBrief(false), 2500)
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      if (params.get("view") === "technical") {
        setMode("technical")
      }
    }
  }, [])

  const handleModeChange = (nextMode: ViewMode) => {
    setMode(nextMode)
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      if (nextMode === "technical") {
        url.searchParams.set("view", "technical")
      } else {
        url.searchParams.delete("view")
      }
      window.history.replaceState({}, "", url.toString())
    }
  }

  const pillars = mode === "standard" ? STANDARD_PILLARS : TECHNICAL_PILLARS

  return (
    <>
      <section className="bg-[#0b1220] text-white py-12 sm:py-16 px-4 sm:px-6 md:px-12 border-b border-slate-800">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs sm:text-sm font-extrabold uppercase tracking-wider w-fit">
              {mode === "standard" ? "Security & Privacy" : "Security & Trust Architecture (Technical Specs)"}
            </div>
            <div role="tablist" aria-label="Security explanation depth" className="inline-flex items-center p-1.5 rounded-xl bg-[#020617] border border-slate-800 shadow-inner w-full sm:w-auto">
              <button type="button" role="tab" aria-selected={mode === "standard"} onClick={() => handleModeChange("standard")} className={"flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition-all cursor-pointer " + (mode === "standard" ? "bg-emerald-500 text-slate-950 shadow-sm" : "text-slate-300 hover:text-white")}>
                Standard Overview
              </button>
              <button type="button" role="tab" aria-selected={mode === "technical"} onClick={() => handleModeChange("technical")} className={"flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition-all cursor-pointer " + (mode === "technical" ? "bg-[#0077D4] text-white shadow-sm" : "text-slate-300 hover:text-white")}>
                Technical Specs & Cryptography
              </button>
            </div>
          </div>
          <div className="space-y-4">
            {mode === "standard" ? (
              <>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                  How We Protect Your <span className="text-emerald-400">Identity & Data</span>
                </h1>
                <p className="text-slate-100 text-base sm:text-xl leading-relaxed max-w-3xl">
                  Built to give Professionals and Employers a safe, straightforward way to connect—without spam, data harvesting, or public resume exposure.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                  How Special Sauce Works <span className="text-sky-400">Under the Hood</span>
                </h2>
                <p className="text-slate-100 text-base sm:text-xl leading-relaxed max-w-3xl">
                  Full technical documentation covering our AES-256 storage encryption, TLS 1.3 transport security, Stripe Identity biometric isolation, PostgreSQL Row-Level Security (RLS), and anti-scraping guardrails.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 md:px-12 py-12 lg:py-14 space-y-12">
        <SecurityDefenseScrollStage mode={mode} />

        <section className="rounded-3xl bg-[#0b1220] border border-slate-800 p-5 sm:p-8 space-y-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Zero-ID Storage Split • At-a-Glance Data Boundaries
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Where Your Data Lives (And What We Never Touch)
              </h2>
            </div>
            <Link
              href="/how-it-works"
              className="text-xs sm:text-sm font-extrabold text-sky-300 hover:text-sky-200 underline underline-offset-4 w-fit"
            >
              See How Special Sauce Works Step-by-Step →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {DATA_BOUNDARY_COLUMNS.map((col) => (
              <div
                key={col.title}
                className={`rounded-2xl bg-slate-900/95 border ${col.borderClass} p-5 space-y-3.5`}
              >
                <span
                  className={`inline-block px-2.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-wider border ${col.badgeClass}`}
                >
                  {col.badge}
                </span>
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  {col.title}
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {col.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold shrink-0">✓</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pillars.map((pillar, i) => (
            <div key={mode + "-" + i} className="bg-[#0f172a] p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-lg flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <span className={"inline-block px-3 py-1 rounded-lg text-xs font-extrabold uppercase tracking-wider border " + pillar.badgeColor}>
                  {pillar.badge}
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">{pillar.title}</h2>
                <p className="text-base text-slate-100 leading-relaxed">{pillar.summary}</p>
                <ul className="space-y-3 pt-4 border-t border-slate-800 text-base text-slate-100 leading-relaxed">
                  {pillar.bullets.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className={"mt-2 w-2 h-2 rounded-full shrink-0 " + pillar.dotColor} />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        {mode === "technical" && (
          <div className="bg-[#0b1220] text-white p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-lg space-y-6">
            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
                Cryptographic & Infrastructure Specification Matrix
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Encryption Standards, Vault Isolation & Verification Protocols
              </h2>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-3xl">
                Reference architecture for enterprise IT, InfoSec, and privacy reviewers evaluating Special Sauce Solutions LLC.
              </p>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950 border-b border-slate-800 text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    <th className="py-3.5 px-4 sm:px-5">Security Layer</th>
                    <th className="py-3.5 px-4 sm:px-5">Protocol / Standard</th>
                    <th className="py-3.5 px-4 sm:px-5">Implementation Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm text-slate-100">
                  {TECHNICAL_SPECS_MATRIX.map((cell, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-4 px-4 sm:px-5 font-extrabold text-white whitespace-nowrap align-top">{cell.layer}</td>
                      <td className="py-4 px-4 sm:px-5 font-mono text-xs sm:text-sm text-emerald-300 align-top">{cell.standard}</td>
                      <td className="py-4 px-4 sm:px-5 text-slate-200 leading-relaxed align-top">{cell.info}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pt-4 border-t border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">
                    IT & Procurement Security Summary
                  </span>
                  <h3 className="text-lg font-extrabold text-white mt-0.5">
                    Copy-Paste Technical Security, Cryptography & Stripe Compliance Brief
                  </h3>
                </div>
                <button type="button" onClick={handleCopyBrief} className={"px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors shrink-0 cursor-pointer " + (copiedBrief ? "bg-emerald-500 text-slate-950" : "bg-[#0077D4] text-white hover:bg-sky-500")}>
                  {copiedBrief ? "Copied Technical Security Brief" : "Copy Technical Security Brief"}
                </button>
              </div>
              <pre className="text-xs sm:text-sm text-slate-100 font-mono whitespace-pre-wrap leading-relaxed bg-slate-950 p-4 sm:p-5 rounded-xl border border-slate-800 overflow-x-auto">
                {TECHNICAL_SECURITY_ARCHITECTURE_DATA.copyPasteSecurityBrief}
              </pre>
            </div>
          </div>
        )}

        <div className="bg-[#0b1220] text-white p-6 sm:p-8 rounded-2xl border border-slate-800 space-y-4 shadow-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            {mode === "standard" ? (
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                  Bank-Grade Security & Data Privacy
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  Encrypted Connections & Zero External AI Training
                </h2>
                <p className="text-base text-slate-100 leading-relaxed max-w-3xl">
                  All platform traffic and stored files are encrypted end-to-end. Payments and ID checks are handled directly inside Stripe’s certified vault, and your private resumes are never sold or used to train public AI models.
                </p>
                <div className="pt-2">
                  <button type="button" onClick={() => handleModeChange("technical")} className="text-xs sm:text-sm font-extrabold text-sky-300 hover:text-sky-200 underline underline-offset-4 cursor-pointer">
                    Need AES-256, TLS 1.3, and RLS architectural specs? Switch to Technical Specs view →
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                  Enterprise Encryption & Subprocessor Isolation
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  Zero Raw Biometrics, PCI-DSS Level 1 Billing & Row-Level Security
                </h2>
                <p className="text-base text-slate-100 leading-relaxed max-w-3xl">
                  All platform traffic is encrypted in transit via TLS 1.3 and at rest via AES-256. Payment credentials and government ID biometrics are isolated inside Stripe’s PCI-DSS Level 1 and SOC 2 Type II certified vault, and private resume files are protected by strict Supabase Row-Level Security (RLS) policies with strict data isolation and zero external model training.
                </p>
              </div>
            )}
            <div className="shrink-0 text-sm text-slate-100 space-y-1.5 md:text-right bg-slate-950 p-4 rounded-xl border border-slate-800">
              <p className="font-extrabold text-white text-base">
                {mode === "standard" ? "Security & Privacy Desk" : "Security & Compliance Desk"}
              </p>
              <p>
                <a href={"mailto:" + LEGAL_CONFIG.supportEmail} className="text-emerald-300 font-bold hover:underline">
                  {LEGAL_CONFIG.supportEmail}
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="bg-[#0b1220] p-6 sm:p-8 rounded-2xl border border-slate-800 flex flex-col gap-5 shadow-lg">
          <div className="space-y-1.5 max-w-3xl">
            <h3 className="text-xl sm:text-2xl font-extrabold text-white">
              Join the World&apos;s First Secured Workforce Ecosystem™
            </h3>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Employers can test-drive a pre-filled workspace free with a work email (no credit card). Professionals verify once for $5 (or $0 via an Employer link) and stay $0/mo free for life.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
            <Link href="/signup/employer" className="px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-extrabold text-center hover:bg-emerald-500 transition-colors">
              Try Employer Workspace Free ($0) →
            </Link>
            <Link href="/signup/professional" className="px-5 py-3 rounded-xl bg-[#0077D4] text-white text-sm font-extrabold text-center hover:bg-sky-500 transition-colors">
              Join as Professional ($5) →
            </Link>
            <Link href="/employer-pricing" className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white border border-slate-700 text-sm font-extrabold text-center transition-colors">
              Employer Pricing →
            </Link>
            <Link href="/professional-pricing" className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white border border-slate-700 text-sm font-extrabold text-center transition-colors">
              Professional Pricing →
            </Link>
          </div>
        </div>
      </main>
    </>
  )
}
