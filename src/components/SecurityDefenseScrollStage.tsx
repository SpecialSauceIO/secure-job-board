"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export type SecurityStageMode = "standard" | "technical"

interface LayerCardCopy {
  subtitle: string
  enters: string
  protection: string
  neverLeaks: string
  footerBadge: string
}

interface DefenseLayerStage {
  num: string
  badge: string
  shortLabel: string
  title: string
  accentHex: string
  pillClass: string
  cardActiveClass: string
  footerClass: string
  nodeX: number
  standard: LayerCardCopy
  technical: LayerCardCopy
}

const DEFENSE_LAYERS: ReadonlyArray<DefenseLayerStage> = [
  {
    num: "01",
    badge: "Layer 1 • Identity & Billing Isolation",
    shortLabel: "Stripe Vault",
    title: "Zero IDs or Cards on Our Servers",
    accentHex: "#10b981",
    pillClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40",
    cardActiveClass: "border-emerald-400 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.18)]",
    footerClass: "bg-emerald-500/15 border-emerald-400/35 text-emerald-300",
    nodeX: 115,
    standard: {
      subtitle: "Stripe handles every ID check and payment directly",
      enters: "One-time Professional ID check ($5) or 3-step Employer verification (included in your $99/mo workspace).",
      protection: "Stripe Identity and Billing verify real humans and businesses inside Stripe's certified vault.",
      neverLeaks: "Zero driver's licenses, passports, selfies, SSNs, or card numbers ever touch Special Sauce servers.",
      footerBadge: "Stripe Identity & Billing • Zero Raw ID Storage",
    },
    technical: {
      subtitle: "PCI-DSS Level 1 & SOC 2 Type II subprocessor isolation",
      enters: "TLS 1.3 iframe session for biometric capture, PAN tokenization, and 90-day RDAP + DNS MX/TXT + EIN checks.",
      protection: "HMAC-SHA256 signed Stripe webhooks persist only a boolean identity_verified flag and session reference.",
      neverLeaks: "Zero raw government ID images, facial biometric vectors, or unencrypted payment credentials in PostgreSQL.",
      footerBadge: "TLS 1.3 + AES-256 • HMAC-SHA256 Webhooks",
    },
  },
  {
    num: "02",
    badge: "Layer 2 • Match & Dealbreaker Firewall",
    shortLabel: "Match Firewall",
    title: "TrueFit™ Floor & Pay Protection",
    accentHex: "#38bdf8",
    pillClass: "bg-sky-500/15 text-sky-300 border-sky-400/40",
    cardActiveClass: "border-sky-400 bg-sky-500/10 shadow-[0_0_24px_rgba(56,189,248,0.18)]",
    footerClass: "bg-sky-500/15 border-sky-400/35 text-sky-300",
    nodeX: 290,
    standard: {
      subtitle: "Blocks bots, low-ball pay, and mismatched outreach automatically",
      enters: "Inbound Employer invitations, open role applications, and shareable Applicant Tracking System (ATS) apply links.",
      protection: "Enforces a 40%+ automatic resume matching (TrueFit™) floor and checks your minimum pay and work-model dealbreakers first.",
      neverLeaks: "Your private compensation floor stays hidden while below-threshold spam is stopped at the gate.",
      footerBadge: "40%+ TrueFit™ Floor • Hard Dealbreaker Filter",
    },
    technical: {
      subtitle: "Deterministic 5-pillar TrueFit™ & Pre-Stripe Verification Gate",
      enters: "Outbound invitation requests, Protected Role searches, and external ATS role link traffic.",
      protection: "Server-side pre-flight validation evaluates pay floor, work model, and 5-pillar skill/tenure alignment.",
      neverLeaks: "Exact minimum compensation thresholds remain server-isolated and are never exposed in client payloads.",
      footerBadge: "TrueFit™ Engine • Server-Side Pre-Flight Gate",
    },
  },
  {
    num: "03",
    badge: "Layer 3 • 3-Way Privacy & Resume Protection",
    shortLabel: "Privacy Controls",
    title: "You Control Your Resume & Contact Info",
    accentHex: "#38bdf8",
    pillClass: "bg-sky-500/15 text-sky-300 border-sky-400/40",
    cardActiveClass: "border-sky-400 bg-sky-500/10 shadow-[0_0_24px_rgba(56,189,248,0.18)]",
    footerClass: "bg-sky-500/15 border-sky-400/35 text-sky-300",
    nodeX: 465,
    standard: {
      subtitle: "Choose exactly who can see your profile and resume",
      enters: "Verified Professionals choosing between Open to Employers, Private Account, or This Application Only.",
      protection: "Your resume stays in private, encrypted storage and is shared only with verified employers you choose or apply to.",
      neverLeaks: "Public search engines, scrapers, and unverified recruiters never see your contact details or PDF resume.",
      footerBadge: "3-Way Visibility • Encrypted Resume Storage",
    },
    technical: {
      subtitle: "Non-public RLS bucket & 1-hour ephemeral signed PDF URLs",
      enters: "Authenticated thread state transition (Ref: SS-XXXXXXXX) and server-enforced 3-way visibility queries.",
      protection: "PostgreSQL Row-Level Security (RLS) guards private storage and mints time-bound 3,600s TTL signed PDF URLs.",
      neverLeaks: "Zero public resume URLs, zero indexable profile pages, and automatic heuristic phishing/SSN lure blocking.",
      footerBadge: "PostgreSQL RLS • 3,600s Signed Object TTL",
    },
  },
  {
    num: "04",
    badge: "Layer 4 • Anti-Scraping & AI Governance",
    shortLabel: "Anti-Scrape",
    title: "Fresh Open Roles & Zero AI Resale",
    accentHex: "#10b981",
    pillClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40",
    cardActiveClass: "border-emerald-400 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.18)]",
    footerClass: "bg-emerald-500/15 border-emerald-400/35 text-emerald-300",
    nodeX: 640,
    standard: {
      subtitle: "Active human accountability with zero data brokering",
      enters: "Live open roles, verified employer workspaces, e-sign offers, and payroll-ready export packets.",
      protection: "Open roles expire after 30 days unless renewed, and verified-employer rate limits block automated scraping.",
      neverLeaks: "Your resume, salary targets, and chat history are never sold to brokers or used to train public AI models.",
      footerBadge: "30-Day Role Expiry • Zero Public AI Training",
    },
    technical: {
      subtitle: "30-day TTL state machine, anti-scraping limits & DNS-pinned webhooks",
      enters: "Active role lifecycles, verified employer anti-scraping rate limits, and HTTPS webhook dispatches.",
      protection: "Enforces 30-day role TTL, verified-employer anti-scraping rate limits, and SSRF-safe DNS-pinned HTTPS ATS webhooks.",
      neverLeaks: "Strict tenant isolation across resumes and threads with zero external LLM training or third-party syndication.",
      footerBadge: "Anti-Scraping Limits • DNS-Pinned TLS Webhooks",
    },
  },
]

const GATE_SEGMENTS = [
  "M 36 52 L 115 52",
  "M 115 52 L 290 52",
  "M 290 52 L 465 52",
  "M 465 52 L 640 52",
] as const

const STAGE_ANCHORS = [0.12, 0.36, 0.6, 0.88] as const

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const rangeProgress = (p: number, start: number, end: number) =>
  clamp((p - start) / (end - start), 0, 1)

export function SecurityDefenseScrollStage({ mode }: { mode: SecurityStageMode }) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const stickyRef = useRef<HTMLDivElement | null>(null)
  const beamFillRef = useRef<HTMLDivElement | null>(null)
  const segRefs = useRef<Array<SVGPathElement | null>>([null, null, null, null])
  const nodeRefs = useRef<Array<SVGGElement | null>>([null, null, null, null])
  const manualLockScrollYRef = useRef<number | null>(null)

  const activeStageRef = useRef(0)
  const [activeStage, setActiveStage] = useState(0)

  const applyProgress = useCallback((p: number) => {
    const clamped = clamp(p, 0, 1)
    const s1 = rangeProgress(clamped, 0.0, 0.16)
    const s2 = rangeProgress(clamped, 0.22, 0.4)
    const s3 = rangeProgress(clamped, 0.46, 0.64)
    const s4 = rangeProgress(clamped, 0.7, 0.88)
    const stageProgress = [s1, s2, s3, s4]

    const nextStage =
      clamped < 0.22 ? 0 : clamped < 0.46 ? 1 : clamped < 0.7 ? 2 : 3

    if (nextStage !== activeStageRef.current) {
      activeStageRef.current = nextStage
      setActiveStage(nextStage)
    }

    if (beamFillRef.current) {
      const beamP = clamp(clamped / 0.88, 0, 1)
      beamFillRef.current.style.transform = `scaleX(${beamP.toFixed(4)})`
    }

    segRefs.current.forEach((segEl, idx) => {
      if (!segEl) return
      const sp = idx === 0 ? Math.max(0.85, stageProgress[idx] ?? 0) : stageProgress[idx] ?? 0
      const dashOffset = (1 - sp) * 200
      segEl.style.strokeDashoffset = `${dashOffset.toFixed(1)}`
      segEl.style.opacity = (0.24 + sp * 0.76).toFixed(3)
    })

    nodeRefs.current.forEach((nodeEl, idx) => {
      if (!nodeEl) return
      const sp = idx === 0 ? Math.max(0.85, stageProgress[idx] ?? 0) : stageProgress[idx] ?? 0
      const scl = 0.93 + sp * 0.07
      nodeEl.style.opacity = (0.42 + sp * 0.58).toFixed(3)
      nodeEl.style.transform = `scale(${scl.toFixed(3)})`
    })
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    let rafId = 0

    const updateScroll = () => {
      rafId = 0
      if (manualLockScrollYRef.current !== null) {
        if (Math.abs(window.scrollY - manualLockScrollYRef.current) < 28) {
          return
        }
        manualLockScrollYRef.current = null
      }
      const el = trackRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const viewportH = window.innerHeight || 1
      const headerH = 80
      const stickyH = stickyRef.current?.offsetHeight || Math.max(1, viewportH - headerH)
      const scrollable = Math.max(1, rect.height - stickyH)
      const raw = (headerH - rect.top) / scrollable
      applyProgress(raw)
    }

    const onScrollOrResize = () => {
      if (rafId !== 0) return
      rafId = window.requestAnimationFrame(updateScroll)
    }

    updateScroll()
    window.addEventListener("scroll", onScrollOrResize, { passive: true })
    window.addEventListener("resize", onScrollOrResize, { passive: true })
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      window.removeEventListener("scroll", onScrollOrResize)
      window.removeEventListener("resize", onScrollOrResize)
    }
  }, [applyProgress])

  const selectLayer = (idx: number) => {
    const targetP = STAGE_ANCHORS[idx] ?? 0.12
    if (typeof window !== "undefined") {
      manualLockScrollYRef.current = window.scrollY
    }
    applyProgress(targetP)
  }

  const activeLayer = DEFENSE_LAYERS[activeStage] ?? DEFENSE_LAYERS[0]
  const activeCopy = mode === "technical" ? activeLayer.technical : activeLayer.standard

  return (
    <div ref={trackRef} className="relative md:min-h-[220vh]">
      <div ref={stickyRef} className="md:sticky md:top-20">
        <section className="rounded-3xl bg-[#0b1220] text-white border-2 border-slate-800 p-4 sm:p-6 shadow-2xl space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                {mode === "technical"
                  ? "Interactive 4-Layer Defense Pipeline • Technical Specs Mode"
                  : "Interactive 4-Layer Protection Stage • Scroll or Click Any Shield"}
              </p>
              <h2 className="text-lg sm:text-xl md:text-2xl font-black text-white tracking-tight">
                {mode === "technical"
                  ? "Zero-ID Vaulting, RLS Storage & Anti-Scraping Pipeline"
                  : "Four Security Gates Protecting Your Identity & Resume"}
              </h2>
            </div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-xs font-extrabold text-slate-200 w-fit shrink-0">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: activeLayer.accentHex }}
              />
              Layer {activeStage + 1} of 4
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
            <div
              ref={beamFillRef}
              className="h-full w-full origin-left bg-gradient-to-r from-emerald-400 via-sky-400 to-emerald-400 will-change-transform"
              style={{ transform: "scaleX(0.12)" }}
            />
          </div>

          <div className="rounded-2xl bg-slate-950/95 border border-slate-800 px-3 py-2.5 sm:px-5">
            <svg
              viewBox="0 0 755 104"
              className="w-full h-auto max-h-[96px] select-none"
              role="img"
              aria-label="Four-layer security pipeline: Stripe Isolated Vault, TrueFit and Dealbreaker Firewall, 3-Way Privacy Controls, and Anti-Scraping plus Zero AI Training"
            >
              <circle cx="26" cy="52" r="9" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              <circle cx="26" cy="52" r="3.5" fill="#10b981" />
              <text x="26" y="78" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontWeight="700">
                Inbound
              </text>

              {GATE_SEGMENTS.map((d, idx) => (
                <path
                  key={`bg-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              ))}

              {GATE_SEGMENTS.map((d, idx) => {
                const layerMeta = DEFENSE_LAYERS[idx]
                const isSelected = activeStage >= idx
                return (
                  <path
                    key={`fg-${idx}`}
                    ref={(el) => {
                      segRefs.current[idx] = el
                    }}
                    d={d}
                    fill="none"
                    stroke={layerMeta?.accentHex ?? "#10b981"}
                    strokeWidth={isSelected ? "4.5" : "2.5"}
                    strokeLinecap="round"
                    strokeDasharray="200"
                    strokeDashoffset="0"
                  />
                )
              })}

              <path
                d="M 640 52 L 722 52"
                fill="none"
                stroke={activeStage === 3 ? "#f59e0b" : "#1e293b"}
                strokeWidth="3.5"
                strokeDasharray="5 4"
              />
              <circle
                cx="730"
                cy="52"
                r="11"
                fill={activeStage === 3 ? "#064e3b" : "#0f172a"}
                stroke={activeStage === 3 ? "#10b981" : "#475569"}
                strokeWidth="2.2"
              />
              <path
                d="M725.5 52.5l3 3 5.8-6"
                fill="none"
                stroke={activeStage === 3 ? "#34d399" : "#64748b"}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text x="728" y="78" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontWeight="800">
                Trusted
              </text>

              {DEFENSE_LAYERS.map((layer, idx) => {
                const isSelected = activeStage === idx
                const isPassed = activeStage > idx
                return (
                  <g
                    key={layer.num}
                    ref={(el) => {
                      nodeRefs.current[idx] = el
                    }}
                    onClick={() => selectLayer(idx)}
                    style={{
                      transformOrigin: `${layer.nodeX}px 52px`,
                      cursor: "pointer",
                    }}
                  >
                    <circle
                      cx={layer.nodeX}
                      cy="52"
                      r={isSelected ? "35" : "31"}
                      fill="#09101f"
                      stroke={isSelected || isPassed ? layer.accentHex : "#334155"}
                      strokeWidth={isSelected ? "3" : "1.8"}
                    />
                    <circle
                      cx={layer.nodeX}
                      cy="52"
                      r="22"
                      fill={isSelected ? "#111c33" : "#0f172a"}
                      stroke={isSelected ? layer.accentHex : "#1e293b"}
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                    <text
                      x={layer.nodeX}
                      y="48"
                      textAnchor="middle"
                      fill={isSelected ? layer.accentHex : "#94a3b8"}
                      fontSize="10"
                      fontWeight="800"
                    >
                      GATE {layer.num}
                    </text>
                    <text
                      x={layer.nodeX}
                      y="61"
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      {idx === 0 ? "STRIPE" : idx === 1 ? "TRUEFIT" : idx === 2 ? "PRIVACY" : mode === "technical" ? "TTL" : "30-DAY"}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {DEFENSE_LAYERS.map((layer, idx) => {
              const isSelected = activeStage === idx
              return (
                <button
                  key={layer.num}
                  type="button"
                  onClick={() => selectLayer(idx)}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? layer.cardActiveClass
                      : "border-slate-800 bg-slate-900/80 hover:border-slate-700"
                  }`}
                >
                  <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                    <span className="text-slate-400 mr-1.5">{layer.num}</span>
                    {layer.shortLabel}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: isSelected ? layer.accentHex : "#475569" }}
                  />
                </button>
              )
            })}
          </div>

          <div className="rounded-2xl bg-slate-900/95 border border-slate-700 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-2.5 border-b border-slate-800">
              <div className="space-y-1">
                <span
                  className={`inline-block w-fit px-2.5 py-0.5 rounded-md text-xs font-extrabold uppercase tracking-wider border ${activeLayer.pillClass}`}
                >
                  {activeLayer.badge}
                </span>
                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  {activeLayer.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  {activeCopy.subtitle}
                </p>
              </div>
              <span
                className={`inline-block px-3 py-1 rounded-lg text-xs font-extrabold border w-fit shrink-0 ${activeLayer.footerClass}`}
              >
                {activeCopy.footerBadge}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400 block">
                  1. What Enters Gate {activeLayer.num}
                </span>
                <p className="text-xs sm:text-sm text-slate-100 leading-snug">
                  {activeCopy.enters}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 block">
                  2. Active Safeguard
                </span>
                <p className="text-xs sm:text-sm text-slate-100 leading-snug">
                  {activeCopy.protection}
                </p>
              </div>
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1">
                <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300 block">
                  3. What Never Leaks
                </span>
                <p className="text-xs sm:text-sm text-slate-100 leading-snug">
                  {activeCopy.neverLeaks}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
