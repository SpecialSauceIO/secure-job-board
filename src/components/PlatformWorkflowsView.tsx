'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'

export type WorkflowRoleTab = 'employer' | 'professional'

interface CycleNode {
  num: string
  label: string
  sub: string
  cx: number
  cy: number
}

const EMPLOYER_CYCLE: CycleNode[] = [
  { num: "01", label: "Post Role", sub: "Set Pay & Skills", cx: 340, cy: 62 },
  { num: "02", label: "Share Apply Link", sub: "Post on Any Job Site", cx: 526, cy: 197 },
  { num: "03", label: "Chat with Talent", sub: "Verified Matches", cx: 455, cy: 416 },
  { num: "04", label: "Interview & Score", sub: "Schedule in 1 Click", cx: 225, cy: 416 },
  { num: "05", label: "Send Offer", sub: "Payroll-Ready Export", cx: 154, cy: 197 },
]

const PROFESSIONAL_CYCLE: CycleNode[] = [
  { num: "01", label: "Set Preferences", sub: "Pay & Work Floor", cx: 340, cy: 62 },
  { num: "02", label: "Match Roles", sub: "Auto Match (TrueFit™)", cx: 526, cy: 197 },
  { num: "03", label: "Choose Privacy", sub: "3 Visibility Controls", cx: 455, cy: 416 },
  { num: "04", label: "Chat & Interview", sub: "Direct With Team", cx: 225, cy: 416 },
  { num: "05", label: "Sign Offer", sub: "W-2 or 1099 Direct", cx: 154, cy: 197 },
]

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))

const VAULT_STAGES = [
  {
    badge: "Step 1",
    shortLabel: "Privacy",
    title: "3-Way Privacy & Direct Discovery",
    summary: "Professionals control exactly who can see their profile, while Employers post upfront pay and share one apply link anywhere.",
    proIdentity: "3 Visibility Controls",
    proSkills: "Open to Employers, Private Account, or This Application Only",
    proVault: "Never Public, Indexed, or Sold to Brokers",
    proVaultTone: "locked" as const,
    empIdentity: "Verified Company Name Visible Day 1",
    empPay: "Upfront Pay Band & Work Model Shown",
    empAction: "Share One Apply Link on Any Job Site",
  },
  {
    badge: "Step 2",
    shortLabel: "Screening",
    title: "Two-Step Automatic Screening",
    summary: "Resumes are matched against role requirements at $0 first—only qualified matches move on to Stripe photo ID verification.",
    proIdentity: "Stripe Photo ID Verified",
    proSkills: "40%+ Automatic Resume Match (TrueFit™)",
    proVault: "One-Time Verification Covers You for Life",
    proVaultTone: "chat" as const,
    empIdentity: "25 Stripe Photo ID Checks Included",
    empPay: "0 Checks Spent on Mismatches or Bots",
    empAction: "Message Qualified Matches Directly at $0",
  },
  {
    badge: "Step 3",
    shortLabel: "Hire",
    title: "Chat, Offers & Payroll Export",
    summary: "Interview with structured scorecards, send W-2 or 1099 e-sign offers, and export new-hire packets ready for your payroll system.",
    proIdentity: "Direct Team Interviews",
    proSkills: "Secured Chat & 1-Click Calendar Booking",
    proVault: "Sign W-2 or 1099 Offers in Minutes",
    proVaultTone: "open" as const,
    empIdentity: "E-Sign W-2 & 1099 Offers Built In",
    empPay: "Ready for Gusto, ADP & QuickBooks",
    empAction: "Bring Your Entire Hiring Process In-House",
  },
]

export default function PlatformWorkflowsView({
  isDashboard = false,
  activeTabProp,
  onSelectTabProp,
}: {
  isDashboard?: boolean
  activeTabProp?: WorkflowRoleTab
  onSelectTabProp?: (tab: WorkflowRoleTab) => void
}) {
  const [internalTab, setInternalTab] = useState<WorkflowRoleTab>("employer")
  const activeTab: WorkflowRoleTab = activeTabProp ?? internalTab
  const isEmployer = activeTab === "employer"

  const trackRef = useRef<HTMLDivElement | null>(null)
  const stickyRef = useRef<HTMLDivElement | null>(null)
  const ringProgressRef = useRef<SVGCircleElement | null>(null)
  const nodeGroupRefs = useRef<Array<SVGGElement | null>>([null, null, null, null, null])

  const activeStageRef = useRef(0)
  const [activeNode, setActiveNode] = useState(0)
  const [cycleComplete, setCycleComplete] = useState(false)
  const cycleCompleteRef = useRef(false)
  const [vaultStage, setVaultStage] = useState(0)

  const cycleNodes = isEmployer ? EMPLOYER_CYCLE : PROFESSIONAL_CYCLE
  const selectedNode = cycleNodes[activeNode] ?? cycleNodes[0]
  const currentVault = VAULT_STAGES[vaultStage] ?? VAULT_STAGES[0]

  const ringRadius = 196
  const circumference = 2 * Math.PI * ringRadius
  const accentStroke = isEmployer ? "#10b981" : "#38bdf8"

  const applyProgress = useCallback(
    (p: number) => {
      const clamped = clamp(p, 0, 1)
      const drawP = clamp(clamped / 0.82, 0, 1)

      if (ringProgressRef.current) {
        ringProgressRef.current.style.strokeDashoffset = `${(circumference * (1 - drawP)).toFixed(1)}`
      }

      const nextStage =
        drawP < 0.2 ? 0 : drawP < 0.4 ? 1 : drawP < 0.6 ? 2 : drawP < 0.8 ? 3 : 4
      if (nextStage !== activeStageRef.current) {
        activeStageRef.current = nextStage
        setActiveNode(nextStage)
      }

      const isFull = drawP >= 0.96
      if (isFull !== cycleCompleteRef.current) {
        cycleCompleteRef.current = isFull
        setCycleComplete(isFull)
      }

      const thresholds = [0.0, 0.2, 0.4, 0.6, 0.8]
      nodeGroupRefs.current.forEach((g, idx) => {
        if (!g) return
        const t = thresholds[idx] ?? 0
        const localP = idx === 0 ? 1 : clamp((drawP - (t - 0.08)) / 0.14, 0, 1)
        const op = 0.35 + localP * 0.65
        const scl = 0.92 + localP * 0.08
        g.style.opacity = op.toFixed(3)
        g.style.transform = `scale(${scl.toFixed(3)})`
      })
    },
    [circumference]
  )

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
  }, [applyProgress, activeTab])

  const jumpToStep = (idx: number) => {
    const el = trackRef.current
    if (!el || typeof window === "undefined") return
    const anchors = [0.06, 0.24, 0.42, 0.6, 0.84]
    const targetP = anchors[idx] ?? 0
    const rect = el.getBoundingClientRect()
    const headerH = window.innerWidth >= 640 ? 96 : 80
    const stickyH = stickyRef.current?.offsetHeight || Math.max(1, window.innerHeight - headerH)
    const trackTopDoc = window.scrollY + rect.top - headerH
    const scrollable = Math.max(1, el.offsetHeight - stickyH)
    window.scrollTo({
      top: trackTopDoc + scrollable * targetP,
      behavior: "smooth",
    })
  }

  const handleTabSwitch = (next: WorkflowRoleTab) => {
    if (onSelectTabProp) {
      onSelectTabProp(next)
    } else {
      setInternalTab(next)
    }
    activeStageRef.current = 0
    setActiveNode(0)
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Role Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => handleTabSwitch("employer")}
          className={`${
            isDashboard
              ? `p-4 sm:p-5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isEmployer
                    ? "bg-[#0f172a] text-white border-emerald-500/60 ss-rail-emerald"
                    : "bg-[#0f172a] text-slate-300 border-slate-800 hover:border-slate-700"
                }`
              : `p-4 sm:p-5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  isEmployer
                    ? "bg-emerald-600 text-white border-emerald-400 shadow-lg"
                    : "bg-[#0f172a] text-slate-200 border-slate-800 hover:border-emerald-500/50"
                }`
          }`}
        >
          <div className="flex items-center gap-3.5">
            <span className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm font-mono font-semibold shrink-0 ${isDashboard ? "bg-emerald-500/[0.12] text-emerald-300" : "bg-black/25 font-black"}`}>
              E
            </span>
            <div>
              <div className={isDashboard ? "text-[15px] font-semibold text-white" : "text-sm sm:text-base font-black"}>Employer Lifecycle (5 Steps)</div>
              <div className={isDashboard ? "text-[13px] text-slate-400" : `text-xs font-bold ${isEmployer ? "text-emerald-100" : "text-slate-400"}`}>
                Post Role, Share Link, Chat, Interview &amp; Hire
              </div>
            </div>
          </div>
          <span className={isDashboard ? (isEmployer ? "ss-pill-emerald shrink-0" : "ss-pill-slate shrink-0") : "text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-black/20 shrink-0"}>
            {isEmployer ? "Active" : "View"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabSwitch("professional")}
          className={`${
            isDashboard
              ? `p-4 sm:p-5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  !isEmployer
                    ? "bg-[#0f172a] text-white border-sky-500/60 ss-rail-sky"
                    : "bg-[#0f172a] text-slate-300 border-slate-800 hover:border-slate-700"
                }`
              : `p-4 sm:p-5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  !isEmployer
                    ? "bg-[#0077D4] text-white border-sky-400 shadow-lg"
                    : "bg-[#0f172a] text-slate-200 border-slate-800 hover:border-sky-500/50"
                }`
          }`}
        >
          <div className="flex items-center gap-3.5">
            <span className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm font-mono font-semibold shrink-0 ${isDashboard ? "bg-sky-500/[0.12] text-sky-300" : "bg-black/25 font-black"}`}>
              P
            </span>
            <div>
              <div className={isDashboard ? "text-[15px] font-semibold text-white" : "text-sm sm:text-base font-black"}>Professional Lifecycle (5 Steps)</div>
              <div className={isDashboard ? "text-[13px] text-slate-400" : `text-xs font-bold ${!isEmployer ? "text-sky-100" : "text-slate-400"}`}>
                Preferences, Match, Privacy, Interview &amp; Offer
              </div>
            </div>
          </div>
          <span className={isDashboard ? (!isEmployer ? "ss-pill-sky shrink-0" : "ss-pill-slate shrink-0") : "text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-black/20 shrink-0"}>
            {!isEmployer ? "Active" : "View"}
          </span>
        </button>
      </div>

      {/* Sticky 60fps Scroll-Pinned Circular 5-Step Lifecycle */}
      <section
        aria-label={isEmployer ? "Employer 5-Step Lifecycle" : "Professional 5-Step Lifecycle"}
        className={
          isDashboard
            ? `relative rounded-xl bg-[#0b1220] text-white border border-slate-800 ${
                isEmployer ? "ss-rail-emerald" : "ss-rail-sky"
              }`
            : `relative rounded-3xl bg-[#0b1220] text-white border-2 shadow-2xl ${
                isEmployer ? "border-emerald-500/50" : "border-sky-500/50"
              }`
        }
      >
        <div ref={trackRef} className="relative h-[280vh]">
          <div
            ref={stickyRef}
            className="sticky top-20 sm:top-24 h-[calc(100vh-5rem)] sm:h-[calc(100vh-6rem)] w-full flex flex-col items-center justify-center px-4 sm:px-8"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden"
              style={{
                background: isEmployer
                  ? "radial-gradient(circle at 50% 54%, rgba(16,185,129,0.14) 0%, rgba(56,189,248,0.05) 44%, transparent 70%)"
                  : "radial-gradient(circle at 50% 54%, rgba(0,119,212,0.18) 0%, rgba(56,189,248,0.06) 44%, transparent 70%)",
              }}
            />

            <div className="relative z-10 max-w-4xl mx-auto w-full flex flex-col items-center">
              <div className="text-center mb-3 sm:mb-5">
                <h2 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white">
                  {isEmployer ? (
                    <>
                      One Repeatable Cycle.{" "}
                      <span className="text-emerald-400">Every Open Role.</span>
                    </>
                  ) : (
                    <>
                      One Private Cycle.{" "}
                      <span className="text-sky-400">Every Career Move.</span>
                    </>
                  )}
                </h2>
              </div>

              {/* Clean Circular Lifecycle SVG (Draws Full 360° on Scroll) */}
              <div className="w-full max-w-[600px] mx-auto">
                <svg viewBox="0 0 680 490" className="w-full h-auto max-h-[62vh]" fill="none">
                  {/* Base Dashed Circle */}
                  <circle
                    cx="340"
                    cy="258"
                    r={ringRadius}
                    stroke="#1e293b"
                    strokeWidth="4"
                    strokeDasharray="7 7"
                  />

                  {/* 60fps Scroll-Drawn Full 360° Lifecycle Ring */}
                  <circle
                    ref={ringProgressRef}
                    cx="340"
                    cy="258"
                    r={ringRadius}
                    stroke={accentStroke}
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray={circumference.toFixed(1)}
                    strokeDashoffset={circumference.toFixed(1)}
                    transform="rotate(-90 340 258)"
                  />

                  {/* Center Hub */}
                  <circle
                    cx="340"
                    cy="258"
                    r="88"
                    fill="#0a1122"
                    stroke={cycleComplete ? "#34d399" : accentStroke}
                    strokeWidth="2.5"
                  />
                  <text
                    x="340"
                    y="236"
                    textAnchor="middle"
                    fill={isEmployer ? "#34d399" : "#7dd3fc"}
                    fontSize="11.5"
                    fontWeight="800"
                  >
                    {cycleComplete ? "REPEATABLE LOOP" : `STEP ${selectedNode.num} OF 05`}
                  </text>
                  <text
                    x="340"
                    y="262"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="17"
                    fontWeight="900"
                  >
                    {cycleComplete
                      ? isEmployer
                        ? "Next Open Role"
                        : "Next Career Move"
                      : selectedNode.label}
                  </text>
                  <text
                    x="340"
                    y="284"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="12"
                    fontWeight="700"
                  >
                    {cycleComplete ? "Starts Again at 01" : selectedNode.sub}
                  </text>

                  {/* 5 Crisp Lifecycle Pills Around the Ring */}
                  {cycleNodes.map((node, idx) => {
                    const reached = idx <= activeNode
                    return (
                      <g
                        key={node.num}
                        ref={(el) => {
                          nodeGroupRefs.current[idx] = el
                        }}
                        onClick={() => jumpToStep(idx)}
                        className="cursor-pointer"
                        style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
                      >
                        <rect
                          x={node.cx - 88}
                          y={node.cy - 34}
                          width="176"
                          height="68"
                          rx="18"
                          fill={reached ? (isEmployer ? "#064e3b" : "#0c2a4d") : "#0b1220"}
                          stroke={reached ? (isEmployer ? "#34d399" : "#38bdf8") : "#1e293b"}
                          strokeWidth={reached ? "2.8" : "2"}
                        />
                        <rect
                          x={node.cx - 76}
                          y={node.cy - 22}
                          width="28"
                          height="20"
                          rx="6"
                          fill={reached ? (isEmployer ? "#10b981" : "#0077D4") : "#1e293b"}
                        />
                        <text
                          x={node.cx - 62}
                          y={node.cy - 8}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="11"
                          fontWeight="900"
                        >
                          {node.num}
                        </text>
                        <text
                          x={node.cx - 42}
                          y={node.cy - 8}
                          textAnchor="start"
                          fill="#ffffff"
                          fontSize="13"
                          fontWeight="800"
                        >
                          {node.label}
                        </text>
                        <text
                          x={node.cx}
                          y={node.cy + 18}
                          textAnchor="middle"
                          fill={reached ? (isEmployer ? "#a7f3d0" : "#bae6fd") : "#64748b"}
                          fontSize="12"
                          fontWeight="700"
                        >
                          {node.sub}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact End-to-End ATS & Payroll Handoff Strip (Employer Tab Only) */}
      {isEmployer && (
        <div
          className={
            isDashboard
              ? "bg-[#0f172a] rounded-xl p-5 sm:p-6 border border-slate-800 ss-rail-emerald flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              : "bg-slate-950 rounded-2xl p-5 sm:p-6 border border-emerald-500/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          }
        >
          <div className="space-y-1">
            <div className={isDashboard ? "text-[13px] font-semibold text-emerald-400" : "text-xs font-extrabold uppercase tracking-wider text-emerald-300"}>
              Secured Matching &amp; End-to-End Hiring
            </div>
            <h3 className={isDashboard ? "text-lg font-semibold text-white" : "text-lg sm:text-xl font-black text-white"}>
              We Screen &amp; ID-Verify Real Humans — You Interview, Send Offers &amp; Export to Payroll
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
            <span className={isDashboard ? "ss-pill-emerald" : "px-3 py-2 rounded-lg bg-slate-900 border border-emerald-500/40 text-emerald-300"}>100% ID-Verified</span>
            <span className={isDashboard ? "ss-pill-slate" : "px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200"}>40%+ Automatic Resume Match (TrueFit™)</span>
            <span className={isDashboard ? "ss-pill-slate" : "px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200"}>Ready for Gusto, ADP &amp; QuickBooks</span>
          </div>
        </div>
      )}

      {/* Graphic 2: Interactive End-to-End Privacy & Hiring Flow */}
      <section
        className={
          isDashboard
            ? "rounded-xl border border-slate-800 bg-[#0f172a] p-6 sm:p-8 space-y-6"
            : "rounded-3xl border border-slate-800 bg-slate-950 p-6 sm:p-10 shadow-xl space-y-8"
        }
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-800">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
              Where Both Sides Meet • End-to-End Hiring Flow
            </span>
            <h2 className="text-xl sm:text-3xl font-black text-white">
              Privacy Controls, Automatic Screening &amp; Signed Offers in One Place.
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-2 shrink-0">
            {VAULT_STAGES.map((vs, idx) => (
              <button
                key={vs.badge}
                type="button"
                onClick={() => setVaultStage(idx)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                  vaultStage === idx
                    ? idx === 2
                      ? "bg-emerald-600 text-white border-emerald-400 shadow-sm"
                      : "bg-[#0077D4] text-white border-sky-400 shadow-sm"
                    : "bg-[#0f172a] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white"
                }`}
              >
                {vs.badge} • {vs.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-11 gap-5 items-center">
          {/* Left Node: Professional Side */}
          <div className="lg:col-span-4 rounded-2xl bg-[#0f172a] border border-slate-800 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                Professional Side
              </span>
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-extrabold ${
                  currentVault.proVaultTone === "open"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : currentVault.proVaultTone === "chat"
                    ? "bg-sky-500/20 text-sky-300"
                    : "bg-slate-950 text-slate-300 border border-slate-800"
                }`}
              >
                {currentVault.proVaultTone === "open"
                  ? "Offer Ready"
                  : currentVault.proVaultTone === "chat"
                  ? "ID Verified"
                  : "Privacy First"}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400 font-bold">Professional Experience</div>
              <div className="text-base font-black text-white mt-0.5">{currentVault.proIdentity}</div>
            </div>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-slate-200">
                <span className="text-sky-400 font-bold">✓</span>
                <span>{currentVault.proSkills}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className={currentVault.proVaultTone === "open" ? "text-emerald-400 font-bold" : "text-sky-300 font-bold"}>
                  {currentVault.proVaultTone === "open" ? "✓" : "🔒"}
                </span>
                <span>{currentVault.proVault}</span>
              </div>
            </div>
          </div>

          {/* Center Hub: Flat-2D Concentric Vault Dial SVG */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center text-center py-2">
            <svg viewBox="0 0 180 150" className="w-44 h-36" fill="none">
              <line x1="6" y1="75" x2="50" y2="75" stroke="#0077D4" strokeWidth="3" strokeDasharray="5 4" />
              <line x1="130" y1="75" x2="174" y2="75" stroke="#10b981" strokeWidth="3" strokeDasharray="5 4" />
              <circle
                cx="90"
                cy="75"
                r="54"
                fill="#0b1220"
                stroke={vaultStage === 2 ? "#10b981" : vaultStage === 1 ? "#38bdf8" : "#0077D4"}
                strokeWidth="2.5"
              />
              <circle
                cx="90"
                cy="75"
                r="40"
                stroke={vaultStage === 2 ? "#34d399" : "#334155"}
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              {vaultStage === 0 && (
                <g>
                  <rect x="75" y="72" width="30" height="22" rx="5" fill="#0c2a4d" stroke="#38bdf8" strokeWidth="2.5" />
                  <path d="M81 72v-7a9 9 0 0118 0v7" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
                </g>
              )}
              {vaultStage === 1 && (
                <g>
                  <rect x="68" y="58" width="30" height="20" rx="6" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="2.2" />
                  <rect x="82" y="72" width="30" height="20" rx="6" fill="#064e3b" stroke="#34d399" strokeWidth="2.2" />
                </g>
              )}
              {vaultStage === 2 && (
                <g>
                  <circle cx="90" cy="75" r="22" fill="#065f46" stroke="#34d399" strokeWidth="2.5" />
                  <path d="M81 75l6 6 12-13" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              )}
            </svg>
            <div className="text-sm font-black text-white">{currentVault.title}</div>
            <p className="text-xs text-slate-300 max-w-xs mt-1 leading-relaxed">
              {currentVault.summary}
            </p>
          </div>

          {/* Right Node: Verified Employer Side */}
          <div className="lg:col-span-4 rounded-2xl bg-[#0f172a] border border-slate-800 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Employer Side
              </span>
              <span className="px-2.5 py-1 rounded-md bg-emerald-500/20 text-xs font-extrabold text-emerald-300">
                Brand Visible Day 1
              </span>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5">
              <div className="text-xs text-slate-400 font-bold">Employer Transparency</div>
              <div className="text-base font-black text-white mt-0.5">{currentVault.empIdentity}</div>
            </div>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-slate-200">
                <span className="text-emerald-400 font-bold">✓</span>
                <span>{currentVault.empPay}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className="text-emerald-400 font-bold">✓</span>
                <span>{currentVault.empAction}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
