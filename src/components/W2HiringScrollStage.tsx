'use client'

import { useCallback, useEffect, useRef, useState } from "react"

interface HiringPathStage {
  num: string
  badge: string
  title: string
  shortLabel: string
  subtitle: string
  accentHex: string
  pillClass: string
  cardActiveClass: string
  footerBadge: string
  footerClass: string
  nodeX: number
  steps: ReadonlyArray<{ title: string; detail: string }>
}

const HIRING_PATHS: ReadonlyArray<HiringPathStage> = [
  {
    num: "01",
    badge: "Path 1 • Internal Payroll",
    title: "Full-Time Direct Hire",
    shortLabel: "Direct Hire",
    subtitle: "Hire straight onto your own company payroll",
    accentHex: "#10b981",
    pillClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40",
    cardActiveClass: "border-emerald-400 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.18)]",
    footerBadge: "$0 Placement Fee • $0 Salary Commission",
    footerClass: "bg-emerald-500/15 border-emerald-400/35 text-emerald-300",
    nodeX: 110,
    steps: [
      { title: "Send Direct Offer", detail: "Extend your full-time offer right inside your unlocked chat." },
      { title: "Internal HR Setup", detail: "Onboard through your own company payroll and benefits." },
      { title: "Direct Staff Member", detail: "Zero headhunter commissions or salary markups." },
    ],
  },
  {
    num: "02",
    badge: "Path 2 • Built-In W-2",
    title: "W-2 Contract-to-Hire",
    shortLabel: "Contract-to-Hire",
    subtitle: "1–12 month paid W-2 ramp with $0 conversion",
    accentHex: "#f59e0b",
    pillClass: "bg-amber-500/15 text-amber-300 border-amber-400/40",
    cardActiveClass: "border-amber-400 bg-amber-500/10 shadow-[0_0_24px_rgba(245,158,11,0.18)]",
    footerBadge: "Net-30 Funded • $0 Conversion Anytime",
    footerClass: "bg-amber-500/15 border-amber-400/35 text-amber-300",
    nodeX: 280,
    steps: [
      { title: "Digital W-2 Start", detail: "Form I-9, W-4, direct deposit, taxes, and Workers' Comp handled." },
      { title: "Work & Pay Net-30", detail: "Confirm real-world fit on paid W-2 work with one Net-30 invoice." },
      { title: "Convert Full-Time ($0)", detail: "Bring onto your internal payroll early or at term for $0." },
    ],
  },
  {
    num: "03",
    badge: "Path 3 • Built-In W-2",
    title: "Limited W-2 Contract",
    shortLabel: "Limited W-2",
    subtitle: "Fixed-term project, seasonal surge, or backfill",
    accentHex: "#38bdf8",
    pillClass: "bg-sky-500/15 text-sky-300 border-sky-400/40",
    cardActiveClass: "border-sky-400 bg-sky-500/10 shadow-[0_0_24px_rgba(56,189,248,0.18)]",
    footerBadge: "1–12 Mos • Extend or Convert ($0)",
    footerClass: "bg-sky-500/15 border-sky-400/35 text-sky-300",
    nodeX: 450,
    steps: [
      { title: "Compliant W-2 Start", detail: "Staff defined projects or seasonal surges with zero 1099 risk." },
      { title: "Funded W-2 Payroll", detail: "Scheduled W-2 paychecks and multi-state taxes on Net-30 terms." },
      { title: "Wrap, Extend, or Hire", detail: "Tracked laptop return gates, 1-click extension, or $0 conversion." },
    ],
  },
  {
    num: "04",
    badge: "Path 4 • Built-In W-2",
    title: "Indefinite W-2 Contract",
    shortLabel: "Indefinite W-2",
    subtitle: "Open-ended assignment in any U.S. state",
    accentHex: "#818cf8",
    pillClass: "bg-indigo-500/15 text-indigo-300 border-indigo-400/40",
    cardActiveClass: "border-indigo-400 bg-indigo-500/10 shadow-[0_0_24px_rgba(129,140,248,0.18)]",
    footerBadge: "No End Date • $0 Conversion Option",
    footerClass: "bg-indigo-500/15 border-indigo-400/35 text-indigo-300",
    nodeX: 620,
    steps: [
      { title: "Any-State W-2 Start", detail: "Hire in any U.S. state without opening state payroll tax accounts." },
      { title: "Ongoing W-2 Ops", detail: "Continuous W-2 paychecks, filings, Workers' Comp, and Net-30 billing." },
      { title: "Run Open or Convert", detail: "Keep active as long as needed, wrap cleanly, or hire for $0." },
    ],
  },
]

const BRANCH_PATHS = [
  "M 365 86 C 365 132, 110 120, 110 168",
  "M 365 86 C 365 128, 280 124, 280 168",
  "M 365 86 C 365 128, 450 124, 450 168",
  "M 365 86 C 365 132, 620 120, 620 168",
] as const

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const rangeProgress = (p: number, start: number, end: number) =>
  clamp((p - start) / (end - start), 0, 1)

export function W2HiringScrollStage() {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const stickyRef = useRef<HTMLDivElement | null>(null)
  const beamFillRef = useRef<HTMLDivElement | null>(null)
  const branchRefs = useRef<Array<SVGPathElement | null>>([null, null, null, null])
  const nodeRefs = useRef<Array<SVGGElement | null>>([null, null, null, null])
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([null, null, null, null])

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

    branchRefs.current.forEach((pathEl, idx) => {
      if (!pathEl) return
      const sp = idx === 0 ? Math.max(0.85, stageProgress[idx] ?? 0) : stageProgress[idx] ?? 0
      const dashOffset = (1 - sp) * 320
      pathEl.style.strokeDashoffset = `${dashOffset.toFixed(1)}`
      pathEl.style.opacity = (0.22 + sp * 0.78).toFixed(3)
    })

    nodeRefs.current.forEach((nodeEl, idx) => {
      if (!nodeEl) return
      const sp = idx === 0 ? Math.max(0.85, stageProgress[idx] ?? 0) : stageProgress[idx] ?? 0
      const scl = 0.92 + sp * 0.08
      nodeEl.style.opacity = (0.38 + sp * 0.62).toFixed(3)
      nodeEl.style.transform = `scale(${scl.toFixed(3)})`
    })

    tabRefs.current.forEach((btn, idx) => {
      if (!btn) return
      const sp = idx === 0 ? Math.max(0.75, stageProgress[idx] ?? 0) : stageProgress[idx] ?? 0
      const liftY = (1 - sp) * 8
      btn.style.transform = `translate3d(0, ${liftY.toFixed(1)}px, 0)`
    })
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    let rafId = 0

    const updateScroll = () => {
      rafId = 0
      const el = trackRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const viewportH = window.innerHeight || 1
      const headerH = window.innerWidth >= 640 ? 96 : 80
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

  const jumpToPath = (idx: number) => {
    const targets = [0.08, 0.33, 0.57, 0.84]
    const targetP = targets[idx] ?? 0
    const el = trackRef.current
    if (!el || typeof window === "undefined") {
      applyProgress(targetP)
      return
    }
    const rect = el.getBoundingClientRect()
    const pageTop = window.scrollY + rect.top
    const headerH = window.innerWidth >= 640 ? 96 : 80
    const stickyH = stickyRef.current?.offsetHeight || Math.max(1, window.innerHeight - headerH)
    const scrollable = Math.max(1, rect.height - stickyH)
    const nextScrollY = pageTop - headerH + targetP * scrollable
    window.scrollTo({ top: Math.max(0, nextScrollY), behavior: "smooth" })
  }

  const activePath = HIRING_PATHS[activeStage] ?? HIRING_PATHS[0]

  return (
    <div ref={trackRef} className="relative md:min-h-[250vh]">
      <div ref={stickyRef} className="md:sticky md:top-24">
        <section className="rounded-3xl bg-[#0b1220] text-white border-2 border-slate-800 p-5 sm:p-8 shadow-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Interactive 4-Path Hiring Stage • Scroll or Click Any Track
              </p>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white tracking-tight">
                One Verified Match. Four Ways to Hire.
              </h2>
            </div>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-xs font-extrabold text-slate-200 w-fit">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: activePath.accentHex }}
              />
              Viewing Path {activeStage + 1} of 4
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
            <div
              ref={beamFillRef}
              className="h-full w-full origin-left bg-gradient-to-r from-emerald-400 via-amber-400 to-indigo-400 will-change-transform"
              style={{ transform: "scaleX(0.08)" }}
            />
          </div>

          <div className="rounded-2xl bg-slate-950/95 border border-slate-800 px-3 py-4 sm:px-6">
            <svg
              viewBox="0 0 730 228"
              className="w-full h-auto max-h-[210px] select-none"
              role="img"
              aria-label="Shared verified match and privacy handshake branching into Direct Hire, W-2 Contract-to-Hire, Limited W-2 Contract, and Indefinite W-2 Contract"
            >
              <rect
                x="175"
                y="14"
                width="380"
                height="54"
                rx="14"
                fill="#0f172a"
                stroke="#334155"
                strokeWidth="2"
              />
              <circle cx="204" cy="41" r="9" fill="#10b981" />
              <path
                d="M200 41.5l2.8 2.8 5.4-5.6"
                fill="none"
                stroke="#052e16"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text x="224" y="36" fill="#f8fafc" fontSize="13" fontWeight="800">
                Shared Start: ID Check + TrueFit™ + Private Chat
              </text>
              <text x="224" y="54" fill="#94a3b8" fontSize="11" fontWeight="600">
                Resume unlocked • Choose the right employment track per role
              </text>

              <line x1="365" y1="68" x2="365" y2="86" stroke="#64748b" strokeWidth="2.5" />
              <circle cx="365" cy="86" r="6" fill={activePath.accentHex} />

              {BRANCH_PATHS.map((d, idx) => (
                <path
                  key={`bg-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ))}

              {BRANCH_PATHS.map((d, idx) => {
                const pathMeta = HIRING_PATHS[idx]
                const isSelected = activeStage === idx
                return (
                  <path
                    key={`fg-${idx}`}
                    ref={(el) => {
                      branchRefs.current[idx] = el
                    }}
                    d={d}
                    fill="none"
                    stroke={pathMeta?.accentHex ?? "#10b981"}
                    strokeWidth={isSelected ? "4" : "2.5"}
                    strokeLinecap="round"
                    strokeDasharray="320"
                    strokeDashoffset="0"
                  />
                )
              })}

              {HIRING_PATHS.map((track, idx) => {
                const isSelected = activeStage === idx
                return (
                  <g
                    key={track.num}
                    ref={(el) => {
                      nodeRefs.current[idx] = el
                    }}
                    onClick={() => jumpToPath(idx)}
                    style={{
                      transformOrigin: `${track.nodeX}px 192px`,
                      cursor: "pointer",
                    }}
                  >
                    <rect
                      x={track.nodeX - 72}
                      y="168"
                      width="144"
                      height="48"
                      rx="12"
                      fill={isSelected ? "#111c33" : "#0f172a"}
                      stroke={isSelected ? track.accentHex : "#334155"}
                      strokeWidth={isSelected ? "2.5" : "1.5"}
                    />
                    <text
                      x={track.nodeX}
                      y="188"
                      textAnchor="middle"
                      fill={isSelected ? track.accentHex : "#94a3b8"}
                      fontSize="10.5"
                      fontWeight="800"
                    >
                      PATH {idx + 1}
                    </text>
                    <text
                      x={track.nodeX}
                      y="205"
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="12"
                      fontWeight="800"
                    >
                      {track.shortLabel}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {HIRING_PATHS.map((track, idx) => {
              const isSelected = activeStage === idx
              return (
                <button
                  key={track.num}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  type="button"
                  onClick={() => jumpToPath(idx)}
                  className={`text-left rounded-2xl border p-3.5 sm:p-4 transition-colors cursor-pointer will-change-transform ${
                    isSelected
                      ? track.cardActiveClass
                      : "border-slate-800 bg-slate-900/80 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                      Path {idx + 1}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{
                        backgroundColor: isSelected ? track.accentHex : "#475569",
                      }}
                    />
                  </div>
                  <p className="text-sm sm:text-base font-black text-white leading-snug">
                    {track.title}
                  </p>
                  <p className="text-xs text-slate-300 mt-1 line-clamp-2">
                    {track.subtitle}
                  </p>
                </button>
              )
            })}
          </div>

          <div className="rounded-2xl bg-slate-950 border border-slate-800 p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-lg border text-xs font-extrabold uppercase tracking-wider ${activePath.pillClass}`}
                >
                  {activePath.badge}
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white">
                  {activePath.title}
                </h3>
              </div>
              <span
                className={`inline-flex items-center px-3 py-1.5 rounded-xl border text-xs font-extrabold w-fit ${activePath.footerClass}`}
              >
                {activePath.footerBadge}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {activePath.steps.map((step, sIdx) => (
                <div
                  key={step.title}
                  className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-6 h-6 rounded-md text-xs font-black flex items-center justify-center text-slate-950 shrink-0"
                      style={{ backgroundColor: activePath.accentHex }}
                    >
                      {sIdx + 1}
                    </span>
                    <p className="text-sm font-extrabold text-white">{step.title}</p>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
