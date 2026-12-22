'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface FlowStep {
  num: string;
  title: string;
  summary: string;
  accent: 'emerald' | 'sky';
}

const FLOW_STEPS: readonly FlowStep[] = [
  {
    num: '01',
    title: 'Screen First, Verify ID Second',
    summary:
      'Applicants pass automatic resume matching (TrueFit™) at $0 first, saving your 25 included Stripe photo ID checks for qualified people.',
    accent: 'emerald',
  },
  {
    num: '02',
    title: 'Direct Chat & 1-Click Scheduling',
    summary:
      'Message verified applicants in one place and send Google Calendar or Calendly booking links in one click.',
    accent: 'sky',
  },
  {
    num: '03',
    title: 'Score, E-Sign & Handoff',
    summary:
      'Score interviews with pay hidden from interviewers, e-sign W-2 or 1099 offers, and export Gusto, ADP, or QuickBooks packets.',
    accent: 'emerald',
  },
  {
    num: '04',
    title: 'Job-Site Spend Tracking',
    summary:
      'See which job sites deliver verified applicants so you can cut wasted ad spend.',
    accent: 'sky',
  },
];

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function DirectHireScrollStage() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stickyRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const activeStepRef = useRef(0);
  const [activeStep, setActiveStep] = useState(0);

  const applyProgress = useCallback((p: number) => {
    const clamped = clamp(p, 0, 1);
    const nextStep =
      clamped < 0.24 ? 0 : clamped < 0.48 ? 1 : clamped < 0.72 ? 2 : 3;

    if (nextStep !== activeStepRef.current) {
      activeStepRef.current = nextStep;
      setActiveStep(nextStep);
    }

    if (progressBarRef.current) {
      const fill = clamp(clamped / 0.78, 0.08, 1);
      progressBarRef.current.style.transform = `scaleY(${fill.toFixed(4)})`;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const el = trackRef.current;
      if (!el) return;
      if (window.innerWidth < 1024) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight || 1;
      const headerH = 116;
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

  const jumpToStep = (idx: number) => {
    setActiveStep(idx);
    activeStepRef.current = idx;
    const el = trackRef.current;
    if (!el || typeof window === 'undefined' || window.innerWidth < 1024) return;
    const anchors = [0.12, 0.36, 0.6, 0.84];
    const targetP = anchors[idx] ?? 0;
    const rect = el.getBoundingClientRect();
    const headerH = 116;
    const stickyH = stickyRef.current?.offsetHeight || Math.max(1, window.innerHeight - headerH);
    const trackTopDoc = window.scrollY + rect.top - headerH;
    const scrollable = Math.max(1, el.offsetHeight - stickyH);
    window.scrollTo({
      top: trackTopDoc + scrollable * targetP,
      behavior: 'smooth',
    });
  };

  const panelClass = (idx: number) =>
    `[grid-area:stage] flex flex-col justify-between transition-all duration-500 ${
      activeStep === idx
        ? 'opacity-100 translate-y-0 z-10'
        : 'opacity-0 translate-y-2 pointer-events-none select-none z-0'
    }`;

  const currentStep = FLOW_STEPS[activeStep] ?? FLOW_STEPS[0];

  return (
    <section
      id="direct-hire-flow"
      aria-label="Your Hiring Process, All in One Place."
      className="scroll-mt-16 sm:scroll-mt-20 relative bg-[#020617] text-white border-t border-slate-800/80 py-12 lg:py-16"
    >
      {/* Eyebrow sits above the sticky track so it scrolls naturally behind PublicHeader before sticky locks */}
      <div className="px-4 sm:px-6 md:px-12 text-center mb-3">
        <span
          data-flow-eyebrow="true"
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wider"
        >
          STREAMLINED START TO FINISH
        </span>
      </div>

      <div ref={trackRef} className="relative h-auto lg:h-[255vh]">
        <div
          ref={stickyRef}
          className="lg:sticky lg:top-[116px] w-full flex flex-col justify-center px-4 sm:px-6 md:px-12 py-0"
        >
          <div className="max-w-7xl mx-auto w-full">
            {/* Sticky Section Heading — Single Line on Desktop */}
            <div className="text-center max-w-4xl mx-auto mb-5 lg:mb-6">
              <h2 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight leading-tight text-white">
                Your Hiring Process, All in One Place.
              </h2>
            </div>

            {/* 2-Column Interactive Stage */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
              {/* Left Column: 4 Compact Clickable Step Triggers */}
              <div className="lg:col-span-5 relative pl-0 lg:pl-5">
                <div
                  aria-hidden="true"
                  className="hidden lg:block absolute left-0 top-2 bottom-2 w-1 rounded-full bg-slate-800 overflow-hidden"
                >
                  <div
                    ref={progressBarRef}
                    className="w-full h-full origin-top rounded-full bg-gradient-to-b from-emerald-400 via-sky-400 to-emerald-400 will-change-transform"
                    style={{ transform: 'scaleY(0.15)' }}
                  />
                </div>

                <div className="space-y-2.5">
                  {FLOW_STEPS.map((step, idx) => {
                    const isActive = activeStep === idx;
                    const activeBorder =
                      step.accent === 'emerald'
                        ? 'border-emerald-400/65 bg-[#0f172a] shadow-[0_0_24px_rgba(16,185,129,0.12)]'
                        : 'border-sky-400/65 bg-[#0f172a] shadow-[0_0_24px_rgba(56,189,248,0.12)]';

                    return (
                      <button
                        key={step.num}
                        type="button"
                        data-flow-step-card={step.num}
                        onClick={() => jumpToStep(idx)}
                        aria-current={isActive ? 'step' : undefined}
                        className={`w-full text-left p-3.5 xl:p-4 rounded-xl border transition-all duration-300 cursor-pointer ${
                          isActive
                            ? activeBorder
                            : 'border-slate-800 bg-[#0b1220]/90 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[11px] font-extrabold border ${
                              isActive
                                ? step.accent === 'emerald'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-400/40'
                                : 'bg-slate-900 text-slate-200 border-slate-700'
                            }`}
                          >
                            {step.num}
                          </span>
                          <span className="text-sm sm:text-base font-extrabold text-white">
                            {step.title}
                          </span>
                        </div>
                        <p
                          className={`text-xs sm:text-sm leading-snug ${
                            isActive ? 'text-slate-100' : 'text-slate-200'
                          }`}
                        >
                          {step.summary}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Animated Option A Interactive Stage Window */}
              <div className="lg:col-span-7">
                <div
                  data-flow-preview="true"
                  className="rounded-2xl border border-slate-800 bg-[#0b1220] shadow-[0_24px_70px_rgba(2,6,23,0.85)] overflow-hidden"
                >
                  {/* Window Top Bar */}
                  <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#0f172a] border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                      <span className="ml-1.5 text-[11px] font-mono text-slate-200">
                        specialsauce.io • Direct-Hire Workspace
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold border ${
                        currentStep.accent === 'emerald'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/35'
                          : 'bg-sky-500/10 text-sky-300 border-sky-400/35'
                      }`}
                    >
                      STEP {currentStep.num} / 04
                    </span>
                  </div>

                  {/* Morphing Visual Stage — Screenshot-Ready 16:10 Viewport */}
                  <div
                    data-stage-step={activeStep}
                    className="p-5 sm:p-6 grid [grid-template-areas:'stage'] items-center lg:aspect-[16/10] min-h-[340px] sm:min-h-[360px]"
                  >
                    {/* VISUAL 01: Double-Gate Filter */}
                    <div className={panelClass(0)} aria-hidden={activeStep !== 0}>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-extrabold text-white">
                            Two-Step Applicant Filter
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300">
                            25 Stripe ID Checks Included
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="p-3.5 rounded-xl bg-[#0f172a] border border-slate-800">
                            <div className="flex items-center justify-between text-xs mb-2">
                              <span className="font-bold text-slate-200">Apply Link Clicks</span>
                              <span className="font-mono font-bold text-white">418 Visits</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                              <div className="h-full w-full rounded-full bg-slate-500" />
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-rose-500/[0.08] border border-rose-500/30">
                            <div className="flex items-center justify-between text-xs mb-2">
                              <span className="font-bold text-rose-200">
                                Step 1: Automatic Resume Match (TrueFit™ • $0)
                              </span>
                              <span className="font-mono font-bold text-rose-300">
                                409 Filtered Out
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                              <div className="h-full w-[94%] rounded-full bg-rose-400" />
                            </div>
                          </div>

                          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
                            <div className="flex items-center justify-between text-xs mb-2">
                              <span className="font-bold text-emerald-200">
                                Step 2: Stripe Photo ID Verified
                              </span>
                              <span className="font-mono font-bold text-emerald-300">
                                9 Verified Applicants
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                              <div className="h-full w-[22%] rounded-full bg-emerald-400" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* VISUAL 02: Chat & 1-Click Calendar */}
                    <div className={panelClass(1)} aria-hidden={activeStep !== 1}>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-extrabold flex items-center justify-center">
                              EM
                            </span>
                            <div>
                              <p className="text-xs font-extrabold text-white">Elena M.</p>
                              <p className="text-[11px] text-emerald-300">Stripe ID Verified • 94% TrueFit™ Match</p>
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-500/10 border border-sky-400/30 text-[11px] font-bold text-sky-300">
                            Secured Thread
                          </span>
                        </div>

                        <div className="space-y-2.5 text-xs sm:text-sm">
                          <div className="p-3 rounded-xl bg-[#0f172a] border border-slate-800 text-slate-200 max-w-[88%]">
                            Open Tuesday or Wednesday afternoon for a quick Operations Lead intro.
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-100 ml-auto max-w-[85%]">
                            Perfect—grab any slot below and our hiring manager will join directly.
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                          <div className="px-3.5 py-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-200 text-xs font-extrabold flex items-center justify-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-sky-400" />
                            Send Google Calendar
                          </div>
                          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-400" />
                            Send Calendly Link
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* VISUAL 03: Score, E-Sign & Payroll */}
                    <div className={panelClass(2)} aria-hidden={activeStep !== 2}>
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-2.5 py-1 rounded-lg bg-[#0f172a] border border-slate-700 text-[11px] font-bold text-white">
                            Admin
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-[#0f172a] border border-slate-700 text-[11px] font-bold text-sky-300">
                            Recruiter / HR
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-[#0f172a] border border-slate-700 text-[11px] font-bold text-emerald-300">
                            Hiring Manager
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-400/35 text-[11px] font-bold text-amber-200">
                            Interviewer • Pay Masked
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#0f172a] border border-slate-800 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-200">Team Interview Scorecard</span>
                            <span className="font-mono font-extrabold text-emerald-300">4.8 / 5.0</span>
                          </div>
                          <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                            <div className="h-full w-[96%] rounded-full bg-gradient-to-r from-sky-400 to-emerald-400" />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-between">
                            <span className="text-xs font-extrabold text-emerald-200">
                              ✓ W-2 / 1099 E-Signed
                            </span>
                            <span className="text-[11px] font-mono text-emerald-300">$0 Fee</span>
                          </div>
                          <div className="p-3.5 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-sky-200">
                              Ready-for-Payroll Packet
                            </span>
                            <span className="text-[11px] font-mono text-sky-300">New-Hire Handoff</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#020617] border border-slate-700 text-[11px] font-semibold text-slate-200">
                          <span>Gusto • ADP • QuickBooks • Paychex (ZIP / CSV)</span>
                          <span className="text-emerald-300">Unlimited Seats ($0/user)</span>
                        </div>
                      </div>
                    </div>

                    {/* VISUAL 04: Channel ROI Truth */}
                    <div className={panelClass(3)} aria-hidden={activeStep !== 3}>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-extrabold text-white">
                            Source Tracking • Verified Applicants
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-[11px] font-bold text-sky-300">
                            Included in $99/mo
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="p-3 rounded-xl bg-[#0f172a] border border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-white">Your Careers Page</span>
                              <span className="font-mono font-bold text-emerald-300">78% Verified</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                              <div className="h-full w-[78%] rounded-full bg-emerald-400" />
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-[#0f172a] border border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-white">LinkedIn Job Post</span>
                              <span className="font-mono font-bold text-sky-300">46% Verified</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                              <div className="h-full w-[46%] rounded-full bg-sky-400" />
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-rose-500/[0.07] border border-rose-500/30 space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-white">Mass-Apply Job Sites</span>
                              <span className="font-mono font-bold text-rose-300">
                                4% Verified • Wasted Spend
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                              <div className="h-full w-[8%] rounded-full bg-rose-400" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
