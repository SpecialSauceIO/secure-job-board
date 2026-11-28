'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const STEPS = [
  { num: '01', label: 'Create Your Role' },
  { num: '02', label: 'Share Your Link' },
  { num: '03', label: 'Attract Real Talent' },
  { num: '04', label: 'Meet Your Next Hire' },
] as const

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const rangeProgress = (p: number, start: number, end: number) =>
  clamp((p - start) / (end - start), 0, 1)

export function HiringBridgeScrollStage() {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const stickyRef = useRef<HTMLDivElement | null>(null)
  const beamFillRef = useRef<HTMLDivElement | null>(null)
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([null, null, null, null])

  const roleBadgeRef = useRef<SVGGElement | null>(null)
  const linkAuraRef = useRef<SVGCircleElement | null>(null)
  const leftArrowRef = useRef<SVGGElement | null>(null)
  const rightArrowRef = useRef<SVGGElement | null>(null)
  const hireAuraRef = useRef<SVGCircleElement | null>(null)
  const hireCheckRef = useRef<SVGPathElement | null>(null)

  const activeStageRef = useRef(0)
  const [activeStage, setActiveStage] = useState(0)

  const applyProgress = useCallback((p: number) => {
    const clamped = clamp(p, 0, 1)
    const s1 = rangeProgress(clamped, 0.02, 0.18)
    const s2 = rangeProgress(clamped, 0.22, 0.38)
    const s3 = rangeProgress(clamped, 0.42, 0.58)
    const s4 = rangeProgress(clamped, 0.62, 0.78)
    const stepProgress = [s1, s2, s3, s4]

    const nextStage =
      clamped < 0.21 ? 0 : clamped < 0.41 ? 1 : clamped < 0.61 ? 2 : 3

    if (nextStage !== activeStageRef.current) {
      activeStageRef.current = nextStage
      setActiveStage(nextStage)
    }

    if (beamFillRef.current) {
      const beamP = clamp(clamped / 0.78, 0, 1)
      beamFillRef.current.style.transform = `scaleX(${beamP.toFixed(4)})`
    }

    cardRefs.current.forEach((card, idx) => {
      if (!card) return
      const sp = stepProgress[idx] ?? 0
      const baseOp = idx === 0 ? Math.max(0.6, sp) : 0.32 + sp * 0.68
      const liftY = (1 - sp) * 14
      const scl = 0.94 + sp * 0.06
      card.style.opacity = baseOp.toFixed(3)
      card.style.transform = `translate3d(0, ${liftY.toFixed(1)}px, 0) scale3d(${scl.toFixed(3)}, ${scl.toFixed(3)}, 1)`
    })

    if (roleBadgeRef.current) {
      const pop = 0.55 + s1 * 0.45
      roleBadgeRef.current.style.opacity = (0.2 + s1 * 0.8).toFixed(3)
      roleBadgeRef.current.style.transform = `scale(${pop.toFixed(3)})`
    }

    if (linkAuraRef.current) {
      const scl = 0.8 + s2 * 0.22
      linkAuraRef.current.style.opacity = (0.25 + s2 * 0.75).toFixed(3)
      linkAuraRef.current.style.transform = `scale(${scl.toFixed(3)})`
    }

    if (leftArrowRef.current) {
      const x = (1 - s3) * -10
      leftArrowRef.current.style.opacity = (0.25 + s3 * 0.75).toFixed(3)
      leftArrowRef.current.style.transform = `translateX(${x.toFixed(1)}px)`
    }
    if (rightArrowRef.current) {
      const x = (1 - s3) * 10
      rightArrowRef.current.style.opacity = (0.25 + s3 * 0.75).toFixed(3)
      rightArrowRef.current.style.transform = `translateX(${x.toFixed(1)}px)`
    }

    if (hireAuraRef.current) {
      const scl = 0.78 + s4 * 0.22
      hireAuraRef.current.style.opacity = (0.2 + s4 * 0.8).toFixed(3)
      hireAuraRef.current.style.transform = `scale(${scl.toFixed(3)})`
    }
    if (hireCheckRef.current) {
      hireCheckRef.current.style.strokeDashoffset = `${((1 - s4) * 28).toFixed(1)}`
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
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
    window.addEventListener('scroll', onScrollOrResize, { passive: true })
    window.addEventListener('resize', onScrollOrResize, { passive: true })
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScrollOrResize)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [applyProgress])

  const jumpToStage = (stageIdx: number) => {
    const el = trackRef.current
    if (!el || typeof window === 'undefined') return
    const anchors = [0.16, 0.36, 0.56, 0.82]
    const targetP = anchors[stageIdx] ?? 0
    const rect = el.getBoundingClientRect()
    const headerH = window.innerWidth >= 640 ? 96 : 80
    const stickyH = stickyRef.current?.offsetHeight || Math.max(1, window.innerHeight - headerH)
    const trackTopDoc = window.scrollY + rect.top - headerH
    const scrollable = Math.max(1, el.offsetHeight - stickyH)
    window.scrollTo({
      top: trackTopDoc + scrollable * targetP,
      behavior: 'smooth',
    })
  }

  const activeBorderClass = (idx: number) => {
    if (activeStage < idx) return 'border-slate-800 bg-[#0b1222]'
    if (idx === 0) return 'border-sky-400/75 bg-[#0c182e] shadow-[0_0_35px_rgba(56,189,248,0.18)]'
    if (idx === 1) return 'border-indigo-400/75 bg-[#101631] shadow-[0_0_35px_rgba(129,140,248,0.20)]'
    if (idx === 2) return 'border-cyan-400/75 bg-[#0b1c2c] shadow-[0_0_35px_rgba(34,211,238,0.18)]'
    return 'border-emerald-400/80 bg-[#09221c] shadow-[0_0_40px_rgba(16,185,129,0.24)]'
  }

  const badgeColorClass = (idx: number) => {
    if (activeStage < idx) return 'bg-slate-900 text-slate-500 border-slate-800'
    if (idx === 0) return 'bg-sky-500/20 text-sky-300 border-sky-400/50'
    if (idx === 1) return 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50'
    if (idx === 2) return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50'
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
  }

  return (
    <section
      aria-label="Post Anywhere. Skip the Noise."
      className="relative rounded-3xl bg-[#050914] text-white border-2 border-slate-800 shadow-2xl"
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
              background:
                activeStage === 3
                  ? 'radial-gradient(circle at 50% 54%, rgba(16,185,129,0.16) 0%, rgba(56,189,248,0.06) 42%, transparent 70%)'
                  : 'radial-gradient(circle at 50% 54%, rgba(99,102,241,0.14) 0%, rgba(56,189,248,0.07) 42%, transparent 70%)',
            }}
          />

          <div className="relative z-10 max-w-6xl mx-auto w-full">
            <div className="text-center mb-10 sm:mb-14">
              <h2 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white">
                Post Anywhere.{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-emerald-400">
                  Skip the Noise.
                </span>
              </h2>
            </div>

            <div className="relative">
              <div
                aria-hidden="true"
                className="hidden md:block absolute left-[12%] right-[12%] top-[44%] -translate-y-1/2 h-1.5 rounded-full bg-slate-800/90 overflow-hidden z-0"
              >
                <div
                  ref={beamFillRef}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 will-change-transform"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>

              <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
                {/* 01: Create Your Role */}
                <button
                  ref={(el) => {
                    cardRefs.current[0] = el
                  }}
                  type="button"
                  onClick={() => jumpToStage(0)}
                  className={`group rounded-3xl border-2 p-5 sm:p-7 flex flex-col items-center text-center transition-colors duration-300 cursor-pointer will-change-transform ${activeBorderClass(0)}`}
                >
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border mb-4 ${badgeColorClass(0)}`}
                  >
                    {STEPS[0].num}
                  </span>
                  <div className="w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center mb-4">
                    <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none">
                      <path
                        d="M36 28V22a6 6 0 016-6h12a6 6 0 016 6v6"
                        stroke="#38bdf8"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                      <rect
                        x="16"
                        y="28"
                        width="60"
                        height="42"
                        rx="10"
                        fill="#081428"
                        stroke="#38bdf8"
                        strokeWidth="3.5"
                      />
                      <line x1="28" y1="43" x2="56" y2="43" stroke="#7dd3fc" strokeWidth="3.5" strokeLinecap="round" />
                      <line x1="28" y1="54" x2="48" y2="54" stroke="#64748b" strokeWidth="3.5" strokeLinecap="round" />
                      <g ref={roleBadgeRef} style={{ transformOrigin: '70px 64px' }}>
                        <circle cx="70" cy="64" r="14" fill="#0ea5e9" stroke="#050914" strokeWidth="3" />
                        <line x1="70" y1="58" x2="70" y2="70" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                        <line x1="64" y1="64" x2="76" y2="64" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                      </g>
                    </svg>
                  </div>
                  <span className="text-base sm:text-xl font-extrabold tracking-tight text-white">
                    {STEPS[0].label}
                  </span>
                </button>

                {/* 02: Share Your Link */}
                <button
                  ref={(el) => {
                    cardRefs.current[1] = el
                  }}
                  type="button"
                  onClick={() => jumpToStage(1)}
                  className={`group rounded-3xl border-2 p-5 sm:p-7 flex flex-col items-center text-center transition-colors duration-300 cursor-pointer will-change-transform ${activeBorderClass(1)}`}
                >
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border mb-4 ${badgeColorClass(1)}`}
                  >
                    {STEPS[1].num}
                  </span>
                  <div className="w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center mb-4">
                    <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none">
                      <circle
                        ref={linkAuraRef}
                        cx="48"
                        cy="48"
                        r="36"
                        fill="rgba(99,102,241,0.16)"
                        style={{ transformOrigin: '48px 48px' }}
                      />
                      <path
                        d="M40 56l-5 5a11 11 0 01-15.6-15.6l9-9A11 11 0 0144 36.4"
                        stroke="#818cf8"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M56 40l5-5a11 11 0 0115.6 15.6l-9 9A11 11 0 0152 59.6"
                        stroke="#38bdf8"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      <line x1="39" y1="57" x2="57" y2="39" stroke="#e0e7ff" strokeWidth="4" strokeLinecap="round" />
                    </svg>
                  </div>
                  <span className="text-base sm:text-xl font-extrabold tracking-tight text-white">
                    {STEPS[1].label}
                  </span>
                </button>

                {/* 03: Attract Real Talent */}
                <button
                  ref={(el) => {
                    cardRefs.current[2] = el
                  }}
                  type="button"
                  onClick={() => jumpToStage(2)}
                  className={`group rounded-3xl border-2 p-5 sm:p-7 flex flex-col items-center text-center transition-colors duration-300 cursor-pointer will-change-transform ${activeBorderClass(2)}`}
                >
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border mb-4 ${badgeColorClass(2)}`}
                  >
                    {STEPS[2].num}
                  </span>
                  <div className="w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center mb-4">
                    <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none">
                      <g ref={leftArrowRef}>
                        <path
                          d="M12 48h14m-5-5l5 5-5 5"
                          stroke="#22d3ee"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                      <g ref={rightArrowRef}>
                        <path
                          d="M84 48H70m5-5l-5 5 5 5"
                          stroke="#22d3ee"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                      <circle cx="48" cy="36" r="10" fill="#08262c" stroke="#67e8f9" strokeWidth="3.5" />
                      <path
                        d="M31 66c3.2-8.5 9.2-13 17-13s13.8 4.5 17 13"
                        stroke="#67e8f9"
                        strokeWidth="3.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <span className="text-base sm:text-xl font-extrabold tracking-tight text-white">
                    {STEPS[2].label}
                  </span>
                </button>

                {/* 04: Meet Your Next Hire */}
                <button
                  ref={(el) => {
                    cardRefs.current[3] = el
                  }}
                  type="button"
                  onClick={() => jumpToStage(3)}
                  className={`group rounded-3xl border-2 p-5 sm:p-7 flex flex-col items-center text-center transition-colors duration-300 cursor-pointer will-change-transform ${activeBorderClass(3)}`}
                >
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border mb-4 ${badgeColorClass(3)}`}
                  >
                    {STEPS[3].num}
                  </span>
                  <div className="w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center mb-4">
                    <svg viewBox="0 0 96 96" className="w-full h-full overflow-visible" fill="none">
                      <circle
                        ref={hireAuraRef}
                        cx="48"
                        cy="48"
                        r="36"
                        fill="rgba(16,185,129,0.16)"
                        style={{ transformOrigin: '48px 48px' }}
                      />
                      <circle cx="44" cy="36" r="10" fill="#07261f" stroke="#34d399" strokeWidth="3.5" />
                      <path
                        d="M26 66c3.2-8.5 9.5-13 18-13 4.8 0 9 1.4 12.4 4.2"
                        stroke="#34d399"
                        strokeWidth="3.8"
                        strokeLinecap="round"
                      />
                      <circle cx="66" cy="60" r="13" fill="#10b981" stroke="#050914" strokeWidth="3" />
                      <path
                        ref={hireCheckRef}
                        d="M60 60l4.2 4.2 8.3-9"
                        stroke="#ffffff"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray="28"
                        strokeDashoffset="28"
                      />
                    </svg>
                  </div>
                  <span className="text-base sm:text-xl font-extrabold tracking-tight text-white">
                    {STEPS[3].label}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
