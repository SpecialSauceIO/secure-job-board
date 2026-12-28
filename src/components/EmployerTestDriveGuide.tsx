'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export interface EmployerTestDriveGuideProps {
  userId: string
}

type GuideMode = 'closed' | 'summary' | 'tour'

type StepTone = 'saves' | 'sample' | 'paid'

interface TourStep {
  id: string
  targetSelector: string
  title: string
  badgeLabel: string
  tone: StepTone
  description: string
  tip: string
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'dashboard',
    targetSelector: '[data-tour-target="/dashboard"]',
    title: 'Dashboard Overview',
    badgeLabel: 'Command Center',
    tone: 'sample',
    description:
      'Your home screen for hiring activity, role health, and quick shortcuts across the workspace.',
    tip: 'Click around freely to see the layout—sample metrics clear automatically once you activate.',
  },
  {
    id: 'roles',
    targetSelector: '[data-tour-target="/dashboard/employer/roles"]',
    title: 'Roles & Draft Builder',
    badgeLabel: 'Saves Up to 5 Drafts',
    tone: 'saves',
    description:
      'Explore 7 pre-filled sample roles to see countdowns and share kits, or create up to 5 of your own Protected Role drafts.',
    tip: 'Your own drafts save automatically and carry over when you upgrade. Sample roles clear out on activation.',
  },
  {
    id: 'pipeline',
    targetSelector: '[data-tour-target="/dashboard/employer/pipeline"]',
    title: 'Hiring Pipeline',
    badgeLabel: 'Sample Data · Clears on Upgrade',
    tone: 'sample',
    description:
      'An interactive sample board showing how verified Professionals move from shortlist to interview to direct offer.',
    tip: 'Use this to experience the workflow—no need to curate it, as all sample applicants disappear when you go live.',
  },
  {
    id: 'directory',
    targetSelector: '[data-tour-target="/dashboard/employer/search"]',
    title: 'Talent Directory & Archive',
    badgeLabel: 'Sample Preview',
    tone: 'sample',
    description:
      'Preview how TrueFit™ skill matching and your private On-File Archive organize verified Professionals.',
    tip: 'Live Ecosystem browsing and direct outreach unlock when you activate your workspace.',
  },
  {
    id: 'company',
    targetSelector: '[data-tour-target="/dashboard/employer/company"]',
    title: 'Company & Careers Portal',
    badgeLabel: 'Saves & Carries Over',
    tone: 'saves',
    description:
      'Set up your company profile, logo, and branded Careers Portal page right now.',
    tip: 'Great place to spend time during your test-drive—everything saves and carries over. Unlimited team seats ($0/user) unlock on paid.',
  },
  {
    id: 'reporting',
    targetSelector: '[data-tour-target="/dashboard/employer/reporting"]',
    title: 'Reporting Studio',
    badgeLabel: 'Sample Data · Clears on Upgrade',
    tone: 'sample',
    description:
      'See how source attribution, front-gate filtering, and custom hiring reports work with pre-filled sample numbers.',
    tip: 'Sample charts are for previewing the experience and reset cleanly to your real data when you go live.',
  },
  {
    id: 'support',
    targetSelector: '[data-tour-target="/dashboard/support"]',
    title: 'Knowledge Base & Support',
    badgeLabel: 'Self-Service in Test-Drive',
    tone: 'paid',
    description:
      'Browse the full Knowledge Base and send 1-way product feedback anytime during your $0 test-drive.',
    tip: '2-way 1-on-1 U.S. human support across all team seats unlocks with your $99/mo Employer Workspace.',
  },
  {
    id: 'activate',
    targetSelector: '[data-tour-target="activate-workspace"]',
    title: 'Activate Whenever You’re Ready',
    badgeLabel: 'Go Live · $99/mo',
    tone: 'paid',
    description:
      'Activate your $99/mo Employer Workspace (3-step company, EIN & Admin ID verification included) and add Active Open Roles (+$149 / 30 days) whenever you are ready to hire.',
    tip: 'All sample demo data clears automatically, while your saved Company Portal settings and role drafts carry straight over.',
  },
]

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
}

export default function EmployerTestDriveGuide({
  userId,
}: EmployerTestDriveGuideProps) {
  const storageKey = useMemo(
    () => `ss_emp_testdrive_guide_seen_v1_${userId || 'anon'}`,
    [userId]
  )
  const [mode, setMode] = useState<GuideMode>('closed')
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null)
  const [viewport, setViewport] = useState({ width: 1280, height: 800 })
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)

  const markSeen = useCallback(() => {
    try {
      window.localStorage.setItem(storageKey, '1')
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }, [storageKey])

  const dismissGuide = useCallback(() => {
    markSeen()
    setMode('closed')
  }, [markSeen])

  const openSummary = useCallback(() => {
    setMode('summary')
  }, [])

  const startTour = useCallback(() => {
    markSeen()
    setStepIndex(0)
    setMode('tour')
  }, [markSeen])

  // Auto-open the summary modal once on the employer's first visit to the $0 test-drive
  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(storageKey)
      if (!seen) {
        setMode('summary')
      }
    } catch {
      // If localStorage is unavailable, do not block the workspace
    }
  }, [storageKey])

  // Track the currently highlighted tour target's bounding rect
  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined') return
    setViewport({ width: window.innerWidth, height: window.innerHeight })

    if (mode !== 'tour') {
      setTargetRect(null)
      return
    }

    const currentStep = TOUR_STEPS[stepIndex]
    if (!currentStep) {
      setTargetRect(null)
      return
    }

    const el = document.querySelector<HTMLElement>(currentStep.targetSelector)
    if (!el) {
      setTargetRect(null)
      return
    }

    const rect = el.getBoundingClientRect()
    // If element is hidden (e.g., desktop nav on mobile viewport), fall back to centered card
    if (rect.width === 0 || rect.height === 0) {
      setTargetRect(null)
      return
    }

    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    })
  }, [mode, stepIndex])

  useEffect(() => {
    measureTarget()
    if (mode !== 'tour') return

    window.addEventListener('resize', measureTarget)
    window.addEventListener('scroll', measureTarget, true)
    return () => {
      window.removeEventListener('resize', measureTarget)
      window.removeEventListener('scroll', measureTarget, true)
    }
  }, [mode, stepIndex, measureTarget])

  // Keyboard shortcuts (Escape to close, Left/Right arrows to step through tour)
  useEffect(() => {
    if (mode === 'closed') return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        dismissGuide()
      } else if (mode === 'tour' && e.key === 'ArrowRight') {
        e.preventDefault()
        setStepIndex((prev) =>
          prev < TOUR_STEPS.length - 1 ? prev + 1 : prev
        )
      } else if (mode === 'tour' && e.key === 'ArrowLeft') {
        e.preventDefault()
        setStepIndex((prev) => (prev > 0 ? prev - 1 : prev))
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, dismissGuide])

  // Lock body scroll while centered summary modal is open
  useEffect(() => {
    if (mode !== 'summary') return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtnRef.current?.focus()
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [mode])

  const currentStep = TOUR_STEPS[stepIndex]

  // Calculate smart popover coordinates beneath the spotlighted target
  const popoverStyle = useMemo<React.CSSProperties>(() => {
    const cardWidth = Math.min(390, Math.max(280, viewport.width - 32))
    if (!targetRect) {
      return {
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: `${cardWidth}px`,
      }
    }

    const gap = 14
    let top = targetRect.top + targetRect.height + gap
    if (top + 250 > viewport.height) {
      top = Math.max(16, targetRect.top - 250 - gap)
    }

    let left = targetRect.left + targetRect.width / 2 - cardWidth / 2
    left = Math.max(16, Math.min(left, viewport.width - cardWidth - 16))

    return {
      position: 'fixed',
      top: `${top}px`,
      left: `${left}px`,
      width: `${cardWidth}px`,
    }
  }, [targetRect, viewport])

  const getToneBadgeClasses = (tone: StepTone) => {
    if (tone === 'saves') {
      return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
    }
    if (tone === 'paid') {
      return 'border-sky-500/35 bg-sky-500/15 text-sky-300'
    }
    return 'border-amber-500/35 bg-amber-500/15 text-amber-300'
  }

  return (
    <>
      {/* Persistent Top Practice Mode Banner */}
      <div
        data-practice-mode-banner="true"
        className="w-full border-b border-slate-800 bg-[#0b1220] px-4 sm:px-6 md:px-8 py-3 ss-rail-amber"
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-slate-300">
            <span className="ss-pill-amber shrink-0">Practice Sample</span>
            <span>
              <strong className="text-slate-100 font-semibold">
                Free Workspace Test-Drive ($0)
              </strong>{' '}
              — Exploring pre-filled sample hiring data. Your own portal
              settings and up to 5 role drafts save automatically.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openSummary}
              data-testdrive-open-summary="true"
              className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 hover:border-slate-500 px-3 py-2 text-[12px] font-semibold text-slate-200 hover:text-white transition cursor-pointer"
            >
              What&apos;s Included
            </button>
            <button
              type="button"
              onClick={startTour}
              data-testdrive-start-tour="true"
              className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 hover:border-slate-500 px-3 py-2 text-[12px] font-semibold text-slate-200 hover:text-white transition cursor-pointer"
            >
              Guided Tour
            </button>
            <Link
              href="/dashboard/employer/membership"
              data-tour-target="activate-workspace"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition"
            >
              Activate Live Workspace ($99/mo)
            </Link>
          </div>
        </div>
      </div>

      {/* PHASE 1: Centered Two-Column Summary Modal */}
      {mode === 'summary' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="testdrive-summary-title"
          data-testdrive-summary-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              dismissGuide()
            }
          }}
        >
          <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-[#0b1220] shadow-[0_32px_90px_rgba(2,6,23,0.92)] overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-800 bg-[#0f172a]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ss-pill-amber">
                    $0 Free Workspace Test-Drive
                  </span>
                  <span className="text-[12px] font-medium text-slate-400">
                    No credit card required
                  </span>
                </div>
                <h2
                  id="testdrive-summary-title"
                  className="text-lg sm:text-xl font-bold text-white tracking-tight"
                >
                  What&apos;s Active Now vs. What Unlocks When You Go Live
                </h2>
                <p className="text-[13px] text-slate-400">
                  Know what&apos;s worth setting up now, what&apos;s temporary
                  demo data to explore, and what requires a paid workspace.
                </p>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={dismissGuide}
                aria-label="Close test-drive summary"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Two-Column Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 sm:p-6">
              {/* LEFT COLUMN: Active in $0 Test-Drive */}
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <h3 className="text-[15px] font-bold text-white">
                    Active in Your $0 Test-Drive
                  </h3>
                  <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    Included Free
                  </span>
                </div>

                {/* Sub-block A: Saves & Carries Over */}
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-emerald-300">
                    <span>✓</span>
                    <span>Saves &amp; Carries Over When You Upgrade</span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-slate-200 leading-relaxed">
                    <li>
                      <strong className="text-white">
                        Company &amp; Careers Portal Setup:
                      </strong>{' '}
                      Add your company details, logo, and portal branding—worth
                      setting up now.
                    </li>
                    <li>
                      <strong className="text-white">
                        Up to 5 Protected Role Drafts:
                      </strong>{' '}
                      Build and save real drafts so you can publish immediately
                      once activated.
                    </li>
                  </ul>
                </div>

                {/* Sub-block B: Temporary Sample Data */}
                <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-amber-300">
                    <span>◈</span>
                    <span>Interactive Sample Data (Clears on Activation)</span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] text-slate-300 leading-relaxed">
                    <li>
                      <strong className="text-slate-100">
                        7 Pre-Filled Sample Roles &amp; Hiring Pipeline:
                      </strong>{' '}
                      Click through realistic verified Professionals, interview
                      stages, and offer flows.
                    </li>
                    <li>
                      <strong className="text-slate-100">
                        Sample Reporting &amp; On-File Archive:
                      </strong>{' '}
                      Preview channel attribution and TrueFit™ matching. All
                      demo records disappear automatically when you go live.
                    </li>
                  </ul>
                </div>
              </div>

              {/* RIGHT COLUMN: Requires Paid Workspace */}
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 sm:p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                    <h3 className="text-[15px] font-bold text-white">
                      Unlocks When You Go Live
                    </h3>
                    <span className="rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                      Paid Membership
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-[12px] font-bold uppercase tracking-wider text-emerald-400">
                      Employer Workspace — $99/mo
                    </p>
                    <ul className="space-y-2 text-[13px] text-slate-300 leading-relaxed">
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 mt-0.5 shrink-0">
                          •
                        </span>
                        <span>
                          <strong className="text-slate-100">
                            3-Step Company, EIN &amp; Admin ID Verification
                          </strong>{' '}
                          included with zero separate activation fee.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 mt-0.5 shrink-0">
                          •
                        </span>
                        <span>
                          <strong className="text-slate-100">
                            Unlimited Team Seats ($0/user)
                          </strong>{' '}
                          with role-based permissions (test-drive is 1 admin
                          seat).
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 mt-0.5 shrink-0">
                          •
                        </span>
                        <span>
                          <strong className="text-slate-100">
                            Live Careers Portal &amp; 2-Way U.S. Human Support
                          </strong>{' '}
                          (test-drive includes Knowledge Base + 1-way feedback).
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <p className="text-[12px] font-bold uppercase tracking-wider text-sky-400">
                      Active Open Role — +$149 / 30 Days
                    </p>
                    <ul className="space-y-1.5 text-[13px] text-slate-300 leading-relaxed">
                      <li className="flex items-start gap-2">
                        <span className="text-sky-400 mt-0.5 shrink-0">•</span>
                        <span>
                          <strong className="text-slate-100">
                            Publish Saved Drafts Live
                          </strong>{' '}
                          to accept real verified Professionals—includes{' '}
                          <strong className="text-slate-100">
                            25 sponsored Stripe photo ID checks
                          </strong>{' '}
                          per 30-day cycle.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-sky-400 mt-0.5 shrink-0">•</span>
                        <span>
                          Close or fill a role anytime to stop auto-renewal
                          immediately without canceling your Workspace.
                        </span>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="pt-2">
                  <Link
                    href="/dashboard/employer/membership"
                    onClick={dismissGuide}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 transition"
                  >
                    View Membership &amp; Plan Settings →
                  </Link>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-slate-800 bg-[#0f172a]">
              <p className="text-[12px] text-slate-400">
                You can reopen this guide or replay the tour anytime from the
                top banner.
              </p>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={dismissGuide}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-slate-200 hover:text-white text-[13px] font-semibold transition cursor-pointer"
                >
                  Explore on My Own
                </button>
                <button
                  type="button"
                  onClick={startTour}
                  data-testdrive-begin-tour-cta="true"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-bold shadow-lg shadow-emerald-950/40 transition cursor-pointer"
                >
                  Start Guided Tour ({TOUR_STEPS.length} Stops) →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: Interactive Spotlight Guided Walkthrough */}
      {mode === 'tour' && currentStep && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="testdrive-tour-step-title"
          data-testdrive-tour-overlay="true"
          className="fixed inset-0 z-50"
        >
          {/* Dimmed backdrop when no visible target rect (e.g. mobile nav collapsed) */}
          {!targetRect && (
            <div
              className="fixed inset-0 bg-slate-950/80 backdrop-blur-[2px]"
              onClick={dismissGuide}
            />
          )}

          {/* Spotlight cutout ring around the highlighted nav/button element */}
          {targetRect && (
            <>
              <div
                className="fixed inset-0"
                onClick={dismissGuide}
                aria-hidden="true"
              />
              <div
                aria-hidden="true"
                className="fixed pointer-events-none rounded-xl ring-2 ring-emerald-400 transition-all duration-200"
                style={{
                  top: `${Math.max(4, targetRect.top - 5)}px`,
                  left: `${Math.max(4, targetRect.left - 6)}px`,
                  width: `${targetRect.width + 12}px`,
                  height: `${targetRect.height + 10}px`,
                  boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.78)',
                }}
              />
            </>
          )}

          {/* Floating Popover Card */}
          <div
            style={popoverStyle}
            className="z-10 rounded-2xl border border-slate-700 bg-[#0b1220] shadow-[0_24px_70px_rgba(2,6,23,0.95)] overflow-hidden transition-all duration-200"
          >
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0f172a] flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getToneBadgeClasses(
                  currentStep.tone
                )}`}
              >
                {currentStep.badgeLabel}
              </span>
              <span className="text-[12px] font-mono font-semibold text-slate-400">
                Step {stepIndex + 1} of {TOUR_STEPS.length}
              </span>
            </div>

            <div className="p-4 space-y-2.5">
              <h3
                id="testdrive-tour-step-title"
                className="text-[16px] font-bold text-white"
              >
                {currentStep.title}
              </h3>
              <p className="text-[13px] text-slate-300 leading-relaxed">
                {currentStep.description}
              </p>
              <div className="rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-2 text-[12px] text-slate-300 leading-relaxed">
                <strong className="text-slate-100">Tip:</strong>{' '}
                {currentStep.tip}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-800 bg-[#0f172a] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={dismissGuide}
                className="text-[12px] font-semibold text-slate-400 hover:text-slate-200 transition cursor-pointer"
              >
                Skip Tour
              </button>

              <div className="flex items-center gap-2">
                {stepIndex > 0 ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-[12px] font-semibold text-slate-200 transition cursor-pointer"
                  >
                    ← Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openSummary}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-[12px] font-semibold text-slate-200 transition cursor-pointer"
                  >
                    Summary
                  </button>
                )}

                {stepIndex < TOUR_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setStepIndex((prev) =>
                        Math.min(TOUR_STEPS.length - 1, prev + 1)
                      )
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[12px] font-bold text-white transition cursor-pointer"
                  >
                    Next →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={dismissGuide}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[12px] font-bold text-white transition cursor-pointer"
                  >
                    Got It — Start Exploring
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
