'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicFooter } from '@/components/PublicFooter';
import { ProblemSolvedScrollStage } from '@/components/ProblemSolvedScrollStage';
import { DirectHireScrollStage } from '@/components/DirectHireScrollStage';
import { HiringCostComparator } from '@/components/HiringCostComparator';
import { EmployerWalkthroughModal } from '@/components/EmployerWalkthroughModal';

type HeroSlideId =
  | 'post_ai_hook'
  | 'double_gate'
  | 'streamlined_workflow'
  | 'back_to_back_ats'
  | 'reporting_studio'
  | 'smb_pricing';

interface HeroSlide {
  id: HeroSlideId;
  accent: 'emerald' | 'sky';
  label: string;
  eyebrow: string;
  headline: string;
  bullets: readonly [string, string, string];
}

const HERO_SLIDES: readonly HeroSlide[] = [
  {
    id: 'post_ai_hook',
    accent: 'emerald',
    label: 'View Post-AI ATS slide',
    eyebrow: "The World's First Secured Workforce Ecosystem™",
    headline: 'AI Abuse Broke Hiring. We Built Special Sauce to Fix It.',
    bullets: [
      'Bots, fake resumes, and mass-apply spam stop at the door.',
      'Only qualified, ID-verified humans reach your inbox.',
      'Bring your entire hiring process in-house.',
    ],
  },
  {
    id: 'double_gate',
    accent: 'sky',
    label: 'View Double Gate slide',
    eyebrow: 'Automatic Screening • Built-In Stripe ID Checks',
    headline: 'Qualified and ID-Verified Before You Read a Resume.',
    bullets: [
      'Resumes are screened against your role requirements first—at $0.',
      'Only qualified matches move on to Stripe government photo ID verification.',
      'Every open role includes 25 Stripe photo ID checks built in.',
    ],
  },
  {
    id: 'streamlined_workflow',
    accent: 'emerald',
    label: 'View Chat & Schedule slide',
    eyebrow: 'Protected Links • Secured Chat • Instant Scheduling',
    headline: 'Share One Link Anywhere. Message and Schedule in Seconds.',
    bullets: [
      'Share your apply link on any job site—bots and unqualified spam get blocked automatically.',
      'Message verified applicants directly inside your workspace.',
      'Send Google Calendar or Calendly booking links in a single click.',
    ],
  },
  {
    id: 'back_to_back_ats',
    accent: 'sky',
    label: 'View Offers & Payroll slide',
    eyebrow: 'Unlimited Free Seats • End-to-End ATS',
    headline: 'First Interaction to Signed Offer, All in One Place.',
    bullets: [
      'Bring your whole hiring team in with unlimited free seats.',
      'Score interviews and send W-2 or 1099 e-sign offers in minutes.',
      'Export new-hire packets ready for Gusto, ADP, and QuickBooks.',
    ],
  },
  {
    id: 'reporting_studio',
    accent: 'emerald',
    label: 'View Channel ROI slide',
    eyebrow: 'Source Attribution • Smarter Ad Spend',
    headline: 'See Which Job Sites Send Real Hires and Which Ones Waste Money.',
    bullets: [
      'Spot which job sites deliver real people versus wasted ad spend.',
      'Track every source from first click to signed offer.',
      'Full reporting is already included in your $99/mo plan.',
    ],
  },
  {
    id: 'smb_pricing',
    accent: 'emerald',
    label: 'View $99/mo Pricing slide',
    eyebrow: 'Built for Small & Midsize Teams • Month-to-Month',
    headline: 'Full-Team Hiring Ecosystem for $99/mo. Test-Drive It Free First.',
    bullets: [
      'Draft roles and explore a pre-filled workspace free—no credit card.',
      'One $99/mo workspace covers your entire team and reporting.',
      'Open roles run $149 for 30 days—and stop billing the day you close.',
    ],
  },
];

export default function LandingPage() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [timerResetTick, setTimerResetTick] = useState(0);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);

  const slideCount = HERO_SLIDES.length;
  const safeSlideIndex = currentSlide < slideCount ? currentSlide : 0;

  // Continuous 15-second (15000ms) auto-rotation; pauses cleanly while walkthrough modal is open
  useEffect(() => {
    if (slideCount <= 1 || walkthroughOpen) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slideCount);
    }, 15000);
    return () => clearInterval(timer);
  }, [currentSlide, timerResetTick, slideCount, walkthroughOpen]);

  const goToPrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + slideCount) % slideCount);
    setTimerResetTick((t) => t + 1);
  };

  const goToNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % slideCount);
    setTimerResetTick((t) => t + 1);
  };

  const selectSlide = (idx: number) => {
    setCurrentSlide(idx);
    setTimerResetTick((t) => t + 1);
  };

  const scrollToProblemSolved = () => {
    const el = document.getElementById('problem-solved');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 font-sans selection:bg-sky-500/30 selection:text-white">
      <PublicHeader fixed />

      {/* Hero Section — Full-Bleed Dark Slate with Right-Side 3D Isometric UI Accent */}
      <section
        aria-label="Special Sauce Post-AI Direct-Hire ATS Overview"
        className="relative overflow-hidden bg-[#0f172a] pt-24 sm:pt-28 lg:pt-[7.25rem] pb-5 sm:pb-6"
      >
        {/* Ambient Left-Side Deep Slate Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-[38rem] h-[38rem] rounded-full bg-sky-500/10 blur-3xl z-0"
        />

        {/* Full-Width Seamless Right-Side 3D Isometric Interface Accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
        >
          <div className="absolute top-1/2 right-[-6%] -translate-y-1/2 w-[42rem] h-[42rem] rounded-full bg-gradient-to-tr from-[#0077D4]/25 via-sky-500/15 to-emerald-500/12 blur-3xl" />

          <div
            className="absolute inset-0"
            style={{
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, transparent 46%, rgba(0,0,0,0.22) 60%, rgba(0,0,0,0.78) 76%, rgba(0,0,0,0.96) 92%)',
              maskImage:
                'linear-gradient(to right, transparent 0%, transparent 46%, rgba(0,0,0,0.22) 60%, rgba(0,0,0,0.78) 76%, rgba(0,0,0,0.96) 92%)',
            }}
          >
            <div
              className="absolute -top-[2%] sm:-top-[5%] lg:-top-[8%] right-[-18%] sm:right-[-8%] lg:right-[-1%] w-[920px] sm:w-[1120px] lg:w-[1260px] opacity-85 transition-all duration-1000"
              style={{
                transform:
                  'perspective(1350px) rotateY(-34deg) rotateX(12deg) rotateZ(-4deg) scale(1.06)',
                transformOrigin: 'center right',
              }}
            >
              <div className="rounded-2xl border border-sky-400/25 bg-[#0a0f1c] p-2 shadow-[0_35px_90px_rgba(0,0,0,0.9)]">
                <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-white/10 rounded-t-xl">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                  </div>
                  <span className="text-[11px] font-mono text-sky-400 tracking-wider">
                    specialsauce.io • Live Platform Interface
                  </span>
                </div>

                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-b-xl bg-[#0a0f1c]">
                  <img
                    src="/media/ui-card-ai-fit-radar.webp"
                    alt=""
                    className={`absolute inset-0 w-full h-full object-cover object-left-top transition-opacity duration-1000 ${
                      safeSlideIndex % 3 === 0 ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <img
                    src="/media/ui-card-privacy-vault.webp"
                    alt=""
                    className={`absolute inset-0 w-full h-full object-cover object-left-top transition-opacity duration-1000 ${
                      safeSlideIndex % 3 === 1 ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <img
                    src="/media/ui-card-mutual-unlock.webp"
                    alt=""
                    className={`absolute inset-0 w-full h-full object-cover object-left-top transition-opacity duration-1000 ${
                      safeSlideIndex % 3 === 2 ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0f172a] to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/90 to-transparent" />
        </div>

        {/* Foreground Content Container */}
        <div className="relative z-10 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto flex flex-col items-center text-center">
          <div className="grid [grid-template-areas:'stack'] mb-5 w-full place-items-center min-h-[240px] sm:min-h-[255px]">
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === safeSlideIndex;
              const HeadingTag = idx === 0 ? 'h1' : 'h2';
              const isEmerald = slide.accent === 'emerald';

              return (
                <div
                  key={slide.id}
                  aria-hidden={!isActive}
                  className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                    isActive
                      ? 'opacity-100 translate-y-0 z-10'
                      : 'opacity-0 pointer-events-none select-none z-0'
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wide mb-3 shadow-2xs backdrop-blur-xs ${
                      isEmerald
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                        : 'bg-sky-500/15 border-sky-400/30 text-sky-300'
                    }`}
                  >
                    <span className="relative flex h-2 w-2">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          isEmerald ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                      />
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          isEmerald ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                      />
                    </span>
                    {slide.eyebrow}
                  </div>

                  <HeadingTag className="text-3xl sm:text-5xl lg:text-[3.35rem] font-extrabold text-white tracking-tight leading-[1.08] max-w-4xl mb-3.5 drop-shadow-xs">
                    {slide.headline}
                  </HeadingTag>

                  <ul className="inline-flex flex-col items-start text-left space-y-1.5 text-sm sm:text-base md:text-[1.0625rem] text-slate-200 max-w-2xl">
                    {slide.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <span
                          className={`font-extrabold leading-relaxed ${
                            isEmerald ? 'text-emerald-400' : 'text-sky-400'
                          }`}
                          aria-hidden="true"
                        >
                          •
                        </span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Employer CTA Hierarchy */}
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto relative z-20">
            <Link
              href="/signup/employer"
              className="px-7 py-3 bg-emerald-600 text-white text-sm sm:text-base font-extrabold rounded-xl hover:bg-emerald-500 hover:-translate-y-0.5 transition-all shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2"
            >
              Try the Workspace Free ($0 • No Card)
            </Link>
            <Link
              href="/employer-pricing"
              className="px-6 py-3 bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 text-sm sm:text-base font-bold rounded-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-1.5 backdrop-blur-xs"
            >
              Employer Pricing ($99/mo)
            </Link>
          </div>

          {/* Hero Slide 1 Prominent 16:9 Employer ATS Walkthrough Trigger */}
          {safeSlideIndex === 0 && (
            <div className="mt-4 w-full max-w-xl relative z-20">
              <button
                type="button"
                onClick={() => setWalkthroughOpen(true)}
                data-hero-walkthrough-trigger="true"
                className="group w-full rounded-2xl border border-slate-800 hover:border-emerald-500/60 bg-[#0b1220]/95 hover:bg-[#0f172a] px-4 py-3 shadow-lg shadow-slate-950/60 transition-all flex items-center gap-3.5 text-left cursor-pointer"
              >
                <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 group-hover:bg-emerald-500 group-hover:text-slate-950 transition-colors">
                  <svg className="h-5 w-5 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M8 5.14v14l11-7-11-7z" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm sm:text-base font-extrabold text-white group-hover:text-emerald-300 transition-colors">
                      Watch Platform Overview
                    </span>
                    <span className="inline-flex items-center rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono font-bold text-emerald-300">
                      1:38
                    </span>
                  </span>
                  <span className="block text-xs text-slate-400 mt-0.5 truncate">
                    See verified direct hiring, Share/QR kits &amp; e-sign offers in action
                  </span>
                </span>
                <span className="hidden sm:inline-flex items-center text-xs font-bold text-sky-400 group-hover:text-sky-300 shrink-0">
                  Play 16:9 →
                </span>
              </button>
            </div>
          )}

          {/* Dynamic Slide Controls & Indicators */}
          <div className="flex items-center gap-3 mt-5 z-20 relative">
            <button
              type="button"
              onClick={goToPrevSlide}
              aria-label="Previous hero slide"
              className="w-7 h-7 rounded-full border border-slate-800 bg-[#0b1220]/90 hover:bg-slate-800 hover:border-slate-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            <div className="flex items-center gap-2.5">
              {HERO_SLIDES.map((slide, idx) => {
                const isActive = safeSlideIndex === idx;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => selectSlide(idx)}
                    className={`rounded-full transition-all duration-300 cursor-pointer ${
                      isActive
                        ? 'relative w-12 h-2.5 bg-slate-800 border border-slate-700/80 overflow-hidden'
                        : 'w-2.5 h-2.5 bg-slate-700 hover:bg-slate-500'
                    }`}
                    aria-label={slide.label}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    {isActive && (
                      <span
                        key={`${safeSlideIndex}-${timerResetTick}`}
                        data-hero-progress-fill="true"
                        className="block h-full rounded-full bg-emerald-400"
                        style={{
                          animation: 'hero-slide-progress 15s linear forwards',
                          animationPlayState: walkthroughOpen ? 'paused' : 'running',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={goToNextSlide}
              aria-label="Next hero slide"
              className="w-7 h-7 rounded-full border border-slate-800 bg-[#0b1220]/90 hover:bg-slate-800 hover:border-slate-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </button>
          </div>

          {/* Scroll Down Indicator */}
          <button
            type="button"
            onClick={scrollToProblemSolved}
            aria-label="Explore how it works"
            className="group mt-3.5 inline-flex flex-col items-center gap-0.5 text-slate-300 hover:text-sky-300 transition-colors cursor-pointer relative z-20"
          >
            <span className="text-[11px] font-bold uppercase tracking-[0.16em]">
              Explore How It Works
            </span>
            <svg
              className="w-5 h-5 animate-bounce text-sky-400 group-hover:text-sky-300"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </div>
      </section>

      {/* BEAT 1: Interactive Sticky Scroll Stage 1 — Problem Solved. */}
      <ProblemSolvedScrollStage />

      {/* BEAT 2: Interactive Sticky Scroll Stage 2 — One Link to Signed Hire. */}
      <DirectHireScrollStage />

      {/* BEAT 3: Interactive Team-Size & Open-Roles Cost Comparator */}
      <section
        id="compare"
        aria-label="Hire More. Spend a Fraction."
        className="scroll-mt-16 sm:scroll-mt-20 border-t border-slate-800/80 bg-[#020617] py-12 lg:py-16 px-4 sm:px-6 md:px-12"
      >
        <div className="max-w-7xl mx-auto">
          <HiringCostComparator />
        </div>
      </section>

      {/* BEAT 4: Closing Employer CTA Band */}
      <section
        id="employer-cta"
        aria-label="Test-Drive Special Sauce Free Before You Spend a Dollar."
        className="border-t border-slate-800/80 bg-[#020617] py-12 lg:py-14 px-4 sm:px-6 md:px-12"
      >
        <div className="max-w-7xl mx-auto">
          <div
            data-closing-cta-card="true"
            className="p-6 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-700 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5"
          >
            <div>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Test-Drive Special Sauce Free Before You Spend a Dollar.
              </h3>
              <p className="mt-1.5 text-sm sm:text-base text-slate-200">
                Sign up with your work email in under two minutes—no credit card required.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                href="/signup/employer"
                className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm sm:text-base font-extrabold text-center shadow-lg shadow-emerald-950/50 transition-colors"
              >
                Try the Workspace Free ($0 • No Card)
              </Link>
              <Link
                href="/employer-pricing"
                className="px-5 py-3.5 rounded-xl bg-[#0b1220] hover:bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-100 hover:text-white text-sm sm:text-base font-bold text-center transition-colors"
              >
                Full Employer Pricing
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />

      <EmployerWalkthroughModal
        open={walkthroughOpen}
        onClose={() => setWalkthroughOpen(false)}
        runtimeLabel="1:38"
      />
    </div>
  );
}
