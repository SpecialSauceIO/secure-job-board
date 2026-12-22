'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface ProblemStep {
  num: string;
  title: string;
  oldProblem: string;
  solved: string;
  metricBadge: string;
}

type CardPhase = 'rest' | 'beatA' | 'beatB' | 'solved';

const PROBLEM_STEPS: readonly ProblemStep[] = [
  {
    num: '01',
    title: 'No More Bot Floods',
    oldProblem: '600 mass-apply bot submissions burying your inbox',
    solved: 'Automatic resume matching (TrueFit™) blocks unqualified spam upfront at $0.',
    metricBadge: 'Unqualified Stopped • $0 Cost',
  },
  {
    num: '02',
    title: 'No More Fake-Resume Guessing',
    oldProblem: 'Polished AI resumes hiding fake or unverified applicants',
    solved: 'Stripe government photo ID confirms a real person before you review their resume.',
    metricBadge: 'Stripe Photo ID Verified',
  },
  {
    num: '03',
    title: 'No More Per-Seat Ransom',
    oldProblem: 'Old hiring software charging per user while spam floods in',
    solved: 'Unlimited free team seats and full reporting in one $99/mo workspace.',
    metricBadge: '$99/mo • Unlimited Seats',
  },
];

// Each card owns a clean 0.30 slice of the sticky scroll track:
// Beat A (first 35% of slice): card highlights, problem text bright & unstruck (strikeProgress = 0)
// Beat B (remaining 65% of slice): crisp 2px Rose strike-line animates 0 -> 1 & Emerald solution illuminates
const CARD_SLICES: readonly { start: number; end: number }[] = [
  { start: 0.0, end: 0.3 },
  { start: 0.3, end: 0.6 },
  { start: 0.6, end: 0.9 },
];

const BEAT_A_RATIO = 0.35;

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function ProblemSolvedScrollStage() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const beamFillRef = useRef<HTMLDivElement | null>(null);
  const strikeLineRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null]);

  const activeStageRef = useRef(0);
  const phasesRef = useRef<CardPhase[]>(['beatA', 'rest', 'rest']);
  const [activeStage, setActiveStage] = useState(0);
  const [cardPhases, setCardPhases] = useState<CardPhase[]>(['beatA', 'rest', 'rest']);

  const applyProgress = useCallback((p: number) => {
    const clamped = clamp(p, 0, 1);

    const nextStage = clamped < 0.3 ? 0 : clamped < 0.6 ? 1 : 2;
    if (nextStage !== activeStageRef.current) {
      activeStageRef.current = nextStage;
      setActiveStage(nextStage);
    }

    if (beamFillRef.current) {
      const beamP = clamp(clamped / 0.9, 0, 1);
      beamFillRef.current.style.transform = `scaleX(${beamP.toFixed(4)})`;
    }

    const nextPhases: CardPhase[] = CARD_SLICES.map((slice, idx) => {
      const sliceSpan = slice.end - slice.start;
      const beatBStart = slice.start + sliceSpan * BEAT_A_RATIO;

      let strikeProgress = 0;
      let phase: CardPhase = 'rest';

      if (clamped >= slice.end) {
        strikeProgress = 1;
        phase = 'solved';
      } else if (clamped >= beatBStart) {
        strikeProgress = clamp((clamped - beatBStart) / (slice.end - beatBStart), 0, 1);
        phase = strikeProgress >= 0.98 ? 'solved' : 'beatB';
      } else if (clamped >= slice.start || (idx === 0 && clamped >= 0)) {
        strikeProgress = 0;
        phase = 'beatA';
      } else {
        strikeProgress = 0;
        phase = 'rest';
      }

      const lineEl = strikeLineRefs.current[idx];
      if (lineEl) {
        lineEl.style.transform = `scaleX(${strikeProgress.toFixed(4)})`;
        lineEl.dataset.strikeProgress = strikeProgress.toFixed(3);
      }

      return phase;
    });

    const prev = phasesRef.current;
    if (
      prev[0] !== nextPhases[0] ||
      prev[1] !== nextPhases[1] ||
      prev[2] !== nextPhases[2]
    ) {
      phasesRef.current = nextPhases;
      setCardPhases(nextPhases);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const el = trackRef.current;
      if (!el) return;
      if (window.innerWidth < 1024) {
        applyProgress(1);
        return;
      }
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight || 1;
      const headerH = 96;
      const stickyH = stickyRef.current?.offsetHeight || Math.max(1, viewportH - headerH);
      const scrollable = Math.max(1, rect.height - stickyH);
      const raw = (headerH - rect.top) / scrollable;
      applyProgress(raw);
    };

    const onScrollOrResize = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [applyProgress]);

  const jumpToStage = (stageIdx: number) => {
    setActiveStage(stageIdx);
    activeStageRef.current = stageIdx;
    const el = trackRef.current;
    if (!el || typeof window === 'undefined' || window.innerWidth < 1024) return;
    // Jump cleanly to the completed Beat B position of the clicked card
    const anchors = [0.295, 0.595, 0.9];
    const targetP = anchors[stageIdx] ?? 0.295;
    const rect = el.getBoundingClientRect();
    const headerH = 96;
    const stickyH = stickyRef.current?.offsetHeight || Math.max(1, window.innerHeight - headerH);
    const trackTopDoc = window.scrollY + rect.top - headerH;
    const scrollable = Math.max(1, el.offsetHeight - stickyH);
    window.scrollTo({
      top: trackTopDoc + scrollable * targetP,
      behavior: 'smooth',
    });
  };

  const currentStep = PROBLEM_STEPS[activeStage] ?? PROBLEM_STEPS[0];

  return (
    <section
      id="problem-solved"
      aria-label="Problem Solved."
      className="scroll-mt-16 sm:scroll-mt-20 relative bg-[#050914] text-white border-t border-slate-800/80 py-12 lg:py-16"
    >
      <div ref={trackRef} className="relative h-auto lg:h-[220vh]">
        <div
          ref={stickyRef}
          className="lg:sticky lg:top-24 w-full flex flex-col items-center justify-center px-4 sm:px-6 md:px-12 py-0"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 25% 50%, rgba(244,63,94,0.08) 0%, transparent 45%), radial-gradient(circle at 75% 50%, rgba(16,185,129,0.11) 0%, transparent 48%)',
            }}
          />

          <div className="relative z-10 max-w-7xl mx-auto w-full">
            {/* Concise Header */}
            <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider mb-3">
                BUILT FOR MODERN HIRING
              </span>
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                Problem <span className="text-emerald-400">Solved.</span>
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-slate-200">
                Why 15-year-old ATS (Applicant Tracking System) software crumbles against modern AI spam—and how Special Sauce stops it cold.
              </p>
            </div>

            {/* Live Status Counter Pill */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 mb-7">
              <span className="px-3 py-1 rounded-full bg-[#0b1220] border border-slate-700 text-xs font-mono font-bold text-slate-100">
                STEP {currentStep.num} / 03
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-xs font-bold text-emerald-300">
                ✓ {currentStep.metricBadge}
              </span>
            </div>

            {/* Connecting Beam + 3 Interactive Cards */}
            <div className="relative">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute left-[12%] right-[12%] top-10 h-1 rounded-full bg-slate-800/90 overflow-hidden z-0"
              >
                <div
                  ref={beamFillRef}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-rose-400 via-sky-400 to-emerald-400 will-change-transform"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
                {PROBLEM_STEPS.map((step, idx) => {
                  const phase = cardPhases[idx] ?? 'rest';
                  const isHighlighted = phase === 'beatA' || phase === 'beatB';
                  const isStrikingOrSolved = phase === 'beatB' || phase === 'solved';

                  return (
                    <button
                      key={step.num}
                      type="button"
                      data-card-num={step.num}
                      data-card-phase={phase}
                      onClick={() => jumpToStage(idx)}
                      className={`opacity-100 h-full text-left rounded-2xl border p-5 sm:p-6 flex flex-col transition-all duration-300 cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#0f172a] border-emerald-400/80 shadow-[0_0_32px_rgba(16,185,129,0.18)]'
                          : phase === 'solved'
                            ? 'bg-[#0f172a] border-emerald-500/45 hover:border-emerald-400/70'
                            : 'bg-[#0b1220] border-slate-700 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex flex-col flex-1 h-full w-full">
                        <div className="flex items-center justify-between gap-2 mb-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-extrabold border ${
                              isStrikingOrSolved
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/45'
                                : isHighlighted
                                  ? 'bg-sky-500/15 text-sky-300 border-sky-400/45'
                                  : 'bg-slate-900 text-slate-200 border-slate-700'
                            }`}
                          >
                            {step.num}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider border ${
                              isStrikingOrSolved
                                ? 'bg-rose-500/15 text-rose-200 border-rose-400/40'
                                : 'bg-slate-900 text-slate-200 border-slate-700'
                            }`}
                          >
                            {isStrikingOrSolved ? 'Solved' : 'The Old Way'}
                          </span>
                        </div>

                        <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight leading-7 mb-3 lg:whitespace-nowrap">
                          {step.title}
                        </h3>

                        {/* Old Problem — High Contrast at Rest & Beat A, Smooth 2px Rose Bar Underneath in Beat B */}
                        <div
                          data-problem-box={step.num}
                          className={`p-3.5 rounded-xl border mb-3 lg:h-[88px] flex flex-col justify-center transition-colors duration-300 ${
                            isStrikingOrSolved
                              ? 'bg-rose-500/[0.09] border-rose-400/35'
                              : isHighlighted
                                ? 'bg-rose-500/[0.12] border-rose-400/50'
                                : 'bg-[#0f172a] border-slate-700'
                          }`}
                        >
                          <div className="w-full">
                            <p
                              data-problem-text={step.num}
                              className={`text-xs sm:text-sm font-medium leading-snug transition-colors duration-300 ${
                                isStrikingOrSolved
                                  ? 'text-slate-300'
                                  : isHighlighted
                                    ? 'text-slate-100'
                                    : 'text-slate-200'
                              }`}
                            >
                              {step.oldProblem}
                            </p>
                            <span
                              ref={(el) => {
                                strikeLineRefs.current[idx] = el;
                              }}
                              aria-hidden="true"
                              data-strike-line={step.num}
                              data-strike-progress="0.000"
                              className="pointer-events-none block mt-2.5 h-[2px] w-full rounded-full bg-rose-400 origin-left will-change-transform"
                              style={{ transform: 'scaleX(0)' }}
                            />
                          </div>
                        </div>

                        {/* Emerald PROBLEM SOLVED Row — Illuminates Brightly in Beat B */}
                        <div
                          data-solved-box={step.num}
                          className={`flex-1 p-3.5 rounded-xl border lg:min-h-[96px] flex flex-col justify-center transition-all duration-300 ${
                            isStrikingOrSolved
                              ? 'bg-emerald-500/15 border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.14)]'
                              : 'bg-[#0f172a] border-slate-700/90'
                          }`}
                        >
                          <p
                            className={`text-[10px] font-extrabold uppercase tracking-wider mb-1 transition-colors duration-300 ${
                              isStrikingOrSolved ? 'text-emerald-300' : 'text-emerald-300/90'
                            }`}
                          >
                            ✓ PROBLEM SOLVED
                          </p>
                          <p
                            className={`text-xs sm:text-sm font-semibold leading-snug transition-colors duration-300 ${
                              isStrikingOrSolved ? 'text-white' : 'text-slate-200'
                            }`}
                          >
                            {step.solved}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
