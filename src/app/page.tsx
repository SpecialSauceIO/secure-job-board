'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { ProblemSolvedScrollStage } from '@/components/ProblemSolvedScrollStage'
import { PrivacyHandshakeScrollStage } from '@/components/PrivacyHandshakeScrollStage'

export default function LandingPage() {
  const [currentSlide, setCurrentSlide] = useState(0)
  const [activeTourRole, setActiveTourRole] = useState<null | 'professional' | 'employer'>(null)
  const [foundingOffer, setFoundingOffer] = useState<{
    isAvailable: boolean
    remainingSlots: number
    sponsoredBridgeChecksPerRole: number
  } | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/founding-offer', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (active && data && typeof data === 'object') {
          setFoundingOffer(data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const extractYouTubeId = (raw: string | undefined, fallback: string): string => {
    const v = (raw || '').trim()
    if (v.length === 0) return fallback
    const m = v.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/)
    if (m && m[1]) return m[1]
    return /^[A-Za-z0-9_-]{11}$/.test(v) ? v : fallback
  }
  const profTourYtId = extractYouTubeId(process.env.NEXT_PUBLIC_YT_PROFESSIONAL_TOUR_ID, '5LdHIFufAF8')
  const empTourYtId = extractYouTubeId(process.env.NEXT_PUBLIC_YT_EMPLOYER_TOUR_ID, 'MvmEVsjMdJg')
  const [activePreview, setActivePreview] = useState<{
    title: string
    badge: string
    mp4: string
    webm: string
    poster: string
  } | null>(null)

  // Wave 4C: Founding Employer Launch Offer / $25 fee retired in favor of $0 Work-Domain Interactive Practice Mode
  const isFoundingOfferLive = false
  const foundingChecks = 25

  const heroSlides = [
    { id: 'overview', label: 'View overview slide', accent: 'sky' as const },
    ...(isFoundingOfferLive
      ? [
          {
            id: 'founding_offer',
            label: 'View Founding Employer Launch Offer slide',
            accent: 'amber' as const,
          },
        ]
      : []),
    { id: 'no_bots_spam', label: 'View No Bots No Spam No Scams slide', accent: 'emerald' as const },
    { id: 'privacy_handshake', label: 'View Privacy Handshake slide', accent: 'sky' as const },
    { id: 'employer_true_fit', label: 'View Employer True Fit slide', accent: 'sky' as const },
    { id: 'zero_ghost_jobs', label: 'View Zero Ghost Jobs slide', accent: 'emerald' as const },
    { id: 'explorer_mode', label: 'View Explorer Mode slide', accent: 'sky' as const },
  ]

  const slideCount = heroSlides.length
  const safeSlideIndex = currentSlide < slideCount ? currentSlide : 0
  const activeSlideId = heroSlides[safeSlideIndex]?.id || 'overview'

  useEffect(() => {
    if (currentSlide >= slideCount) {
      setCurrentSlide(0)
    }
  }, [currentSlide, slideCount])

  // Auto-cycles dynamically through active hero slides every 9 seconds (9000ms)
  useEffect(() => {
    if (slideCount <= 1) return
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slideCount)
    }, 9000)
    return () => clearInterval(timer)
  }, [currentSlide, slideCount])

  const goToPrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + slideCount) % slideCount)
  }

  const goToNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % slideCount)
  }

  const scrollToProblemSolved = () => {
    const el = document.getElementById('problem-solved')
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="min-h-screen bg-[#020617] font-sans selection:bg-sky-500/30 selection:text-white">
      <PublicHeader fixed />

      {/* Hero Section — Full-Bleed Dark Slate with Right-Side 3D Isometric UI Accent */}
      <section className="relative overflow-hidden bg-[#0f172a] border-b border-slate-800/80 pt-32 sm:pt-40 pb-10 sm:pb-12">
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

          <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#0f172a] to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/90 to-transparent" />
        </div>

        {/* Foreground Content Container */}
        <div className="relative z-10 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto flex flex-col items-center text-center">
          <div className="grid [grid-template-areas:'stack'] mb-6 sm:mb-7 w-full place-items-center">
            {/* SLIDE 1 (index 0): Universal Opening Slide */}
            <div
              className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                activeSlideId === 'overview'
                  ? 'opacity-100 translate-y-0 z-10'
                  : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-400"></span>
                </span>
                Changing the Hiring Landscape. For Good.
              </div>
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-5xl mb-4 drop-shadow-xs">
                Meet the World&apos;s First
                <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#0077D4]">
                  Secured Workforce{" "}
                </span>
                <span className="whitespace-nowrap">
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#22B8F8] to-[#0077D4]">
                    Ecosystem
                  </span>
                  <sup className="text-[0.3em] font-extrabold text-[#38BDF8] align-super ml-[0.06em] tracking-normal">
                    TM
                  </sup>
                  <span className="text-[#0077D4]">.</span>
                </span>
              </h1>
              <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>ID-verified employers and ID-verified professionals connect directly.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Private profiles, upfront pay, and mutual fit before the first conversation.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span className="font-bold text-white">No more job boards. No more recruiters. Ever.</span>
                </li>
              </ul>
            </div>

            {/* DYNAMIC SLIDE 2 (index 1 when Founding Employer Launch Offer is active) */}
            {isFoundingOfferLive && (
              <div
                className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                  activeSlideId === 'founding_offer'
                    ? 'opacity-100 translate-y-0 z-10'
                    : 'opacity-0 pointer-events-none z-0'
                }`}
              >
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
                  </span>
                  FOUNDING EMPLOYER LAUNCH OFFER
                </div>
                <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-4xl mb-4 drop-shadow-xs">
                  Verify Your Company for $25.
                  <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-emerald-500">
                    Post Your First Role Free.
                  </span>
                </h2>
                <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                  <li className="flex items-start gap-2.5">
                    <span className="text-amber-400 font-extrabold leading-relaxed">•</span>
                    <span>100% of your $25 verification fee credits toward Month 1 when you upgrade.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                    <span>Your first open role and {foundingChecks} applicant government ID checks are on us.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                    <span className="font-bold text-white">Meet 100% ID-verified, 40%+ TrueFit™ professionals—zero bots or spam.</span>
                  </li>
                </ul>
              </div>
            )}

            {/* Privacy Handshake (Best Professional Slide) */}
            <div
              className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                activeSlideId === 'privacy_handshake'
                  ? 'opacity-100 translate-y-0 z-10'
                  : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-400"></span>
                </span>
                For Verified Professionals • You Control Your Privacy
              </div>
              <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-5xl mb-4 drop-shadow-xs">
                Start With{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#0077D4]">
                  An Intro.
                </span>
                <br />
                Share Your Resume When Ready.
              </h2>
              <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Chat first using only your first name and last initial.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Share your full resume and contact details only when ready.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Accept verified employer invitations free at $0/mo forever.</span>
                </li>
              </ul>
            </div>

            {/* Employers True Fit */}
            <div
              className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                activeSlideId === 'employer_true_fit'
                  ? 'opacity-100 translate-y-0 z-10'
                  : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-400"></span>
                </span>
                For Hiring Managers &amp; Recruiting Teams
              </div>
              <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-4xl mb-4 drop-shadow-xs">
                Stop Applicant Spam.
                <br />
                Hire for{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#0077D4]">
                  True Fit.
                </span>
              </h2>
              <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>
                    Screen out bots and spam with{' '}
                    <Link href="/hiring-bridge" className="text-sky-300 underline decoration-sky-400/60 underline-offset-4 hover:text-white font-semibold transition-colors">
                      Verified Hiring Bridge
                    </Link>{' '}
                    links.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Match on real skills, pay, and work model—not ATS keywords.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>
                    Unlimited verified inbound applicants—connect and hire directly through your own team.
                  </span>
                </li>
              </ul>
            </div>

            {/* No More Bots, Spam, Scams */}
            <div
              className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                activeSlideId === 'no_bots_spam'
                  ? 'opacity-100 translate-y-0 z-10'
                  : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                </span>
                Verified Professionals • Verified Employers
              </div>
              <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-4xl mb-4 drop-shadow-xs">
                No More Bots.{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-emerald-500">
                  No More Spam.
                </span>
                <br />
                No More Scams.
              </h2>
              <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                  <span>Every professional completes government-issued ID verification.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                  <span>Every employer passes domain, business entity, and admin ID checks.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                  <span>Real people talk directly with real hiring teams.</span>
                </li>
              </ul>
            </div>

            {/* Zero Ghost Jobs */}
            <div
              className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                activeSlideId === 'zero_ghost_jobs'
                  ? 'opacity-100 translate-y-0 z-10'
                  : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                </span>
                30-Day Fresh Listings • No Resume Harvesting
              </div>
              <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-4xl mb-4 drop-shadow-xs">
                Zero{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 to-emerald-500">
                  Ghost Jobs.
                </span>
                <br />
                No resume harvesting.
              </h2>
              <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                  <span>Every active role expires after 30 days—zero stale listings.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                  <span>Upfront salary or hourly pay required on every Protected Role.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-extrabold leading-relaxed">•</span>
                  <span>
                    Your information stays{' '}
                    <Link href="/security" className="text-emerald-300 underline decoration-emerald-400/60 underline-offset-4 hover:text-white font-semibold transition-colors">
                      secure
                    </Link>{' '}
                    and is never sold.
                  </span>
                </li>
              </ul>
            </div>

            {/* Verify Once (Explorer Mode) */}
            <div
              className={`[grid-area:stack] bg-transparent flex flex-col items-center transition-all duration-700 ${
                activeSlideId === 'explorer_mode'
                  ? 'opacity-100 translate-y-0 z-10'
                  : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wide mb-4 shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-400"></span>
                </span>
                For Professionals • $5 One-Time Verification • $0/Mo Forever
              </div>
              <h2 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight leading-[1.1] max-w-4xl mb-4 drop-shadow-xs">
                See Your{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] to-[#0077D4]">
                  True Market Fit.
                </span>
                <br />
                Verify Once. Explore for FREE.
              </h2>
              <ul className="inline-flex flex-col items-start text-left space-y-2 text-sm sm:text-base md:text-lg text-slate-200 max-w-2xl">
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>
                    <Link href="/pricing" className="text-sky-300 underline decoration-sky-400/60 underline-offset-4 hover:text-white font-semibold transition-colors">
                      One-time $5 ID check
                    </Link>
                    . 100% credited to Month 1 when you subscribe.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Check your TrueFit Score™ and receive inbound invitations at $0/mo.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-extrabold leading-relaxed">•</span>
                  <span>Upgrade only when you&apos;re ready to apply.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* CTAs */}
          {activeSlideId === 'founding_offer' ? (
            <div className="flex flex-col sm:flex-row gap-3.5 w-full sm:w-auto relative z-20">
              <Link
                href="/signup/employer?plan=founding_launch"
                className="px-7 py-3 bg-emerald-600 text-white text-sm sm:text-base font-bold rounded-xl hover:bg-emerald-500 hover:-translate-y-0.5 transition-all shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2"
              >
                Claim Founding Employer Pass — $25
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M14 5l7 7m0 0l-7 7m7-7H3"
                  ></path>
                </svg>
              </Link>
              <Link
                href="/pricing"
                className="px-6 py-3 bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 text-sm sm:text-base font-bold rounded-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-1.5 backdrop-blur-xs"
              >
                View Plans &amp; Pricing
              </Link>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3.5 w-full sm:w-auto relative z-20">
              <Link
                href={isFoundingOfferLive ? '/signup/employer?plan=founding_launch' : '/signup/employer'}
                className="px-7 py-3 bg-emerald-600 text-white text-sm sm:text-base font-bold rounded-xl hover:bg-emerald-500 hover:-translate-y-0.5 transition-all shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2"
              >
                I&apos;m an Employer
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M14 5l7 7m0 0l-7 7m7-7H3"
                  ></path>
                </svg>
              </Link>
              <Link
                href="/signup/professional"
                className="px-7 py-3 bg-[#0077D4] text-white text-sm sm:text-base font-bold rounded-xl hover:bg-[#0284C7] hover:-translate-y-0.5 transition-all shadow-lg shadow-sky-950/50 flex items-center justify-center gap-2"
              >
                I&apos;m a Professional
              </Link>
              <Link
                href="/pricing"
                className="px-6 py-3 bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 text-sm sm:text-base font-bold rounded-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-1.5 backdrop-blur-xs"
              >
                View Plans &amp; Pricing
              </Link>
            </div>
          )}

          {/* Dynamic Slide Controls & Indicators */}
          <div className="flex items-center gap-3 mt-5 sm:mt-6 z-20 relative">
            <button
              type="button"
              onClick={goToPrevSlide}
              aria-label="Previous hero slide"
              className="w-7 h-7 rounded-full border border-slate-800 bg-[#0b1220]/90 hover:bg-slate-800 hover:border-slate-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="flex items-center gap-2.5">
              {heroSlides.map((slide, idx) => {
                const isActive = safeSlideIndex === idx
                const activeColor =
                  slide.accent === 'amber'
                    ? 'bg-amber-400 w-6'
                    : slide.accent === 'emerald'
                    ? 'bg-emerald-400 w-6'
                    : 'bg-[#38BDF8] w-6'
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setCurrentSlide(idx)}
                    className={`w-2 h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      isActive ? activeColor : 'bg-slate-700 hover:bg-slate-500'
                    }`}
                    aria-label={slide.label}
                    aria-current={isActive ? 'true' : undefined}
                  />
                )
              })}
            </div>
            <button
              type="button"
              onClick={goToNextSlide}
              aria-label="Next hero slide"
              className="w-7 h-7 rounded-full border border-slate-800 bg-[#0b1220]/90 hover:bg-slate-800 hover:border-slate-600 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* Scroll Down Indicator */}
          <button
            type="button"
            onClick={scrollToProblemSolved}
            aria-label="Explore how it works"
            className="group mt-4 sm:mt-5 inline-flex flex-col items-center gap-1 text-slate-300 hover:text-sky-300 transition-colors cursor-pointer relative z-20"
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

      {/* Tour Pill & Operational Trust Strip */}
      <section className="relative z-20 bg-[#0b1120] border-b border-slate-800 py-8 px-4 sm:px-6 md:px-12">
        <div className="max-w-7xl mx-auto flex flex-col items-center text-center">
          <div className="z-20 relative flex flex-col md:flex-row items-center justify-center gap-3 sm:gap-4 w-full max-w-5xl">
            <button
              type="button"
              onClick={() => setActiveTourRole('employer')}
              className="group w-full md:w-auto shrink-0 inline-flex items-center justify-between md:justify-center gap-3 pl-3 pr-4 py-2.5 rounded-full bg-slate-900/90 border border-slate-700 hover:border-emerald-400 shadow-md transition-all cursor-pointer whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2.5 shrink-0">
                <span className="w-7 h-7 rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform shrink-0">
                  <svg className="w-3.5 h-3.5 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-white group-hover:text-emerald-300 transition-colors whitespace-nowrap">
                  Watch Employer Platform Tour
                </span>
              </span>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0 whitespace-nowrap">
                6:38 • Audio
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTourRole('professional')}
              className="group w-full md:w-auto shrink-0 inline-flex items-center justify-between md:justify-center gap-3 pl-3 pr-4 py-2.5 rounded-full bg-slate-900/90 border border-slate-700 hover:border-[#38BDF8] shadow-md transition-all cursor-pointer whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2.5 shrink-0">
                <span className="w-7 h-7 rounded-full bg-gradient-to-r from-[#0077D4] to-[#1DA1F2] text-white flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform shrink-0">
                  <svg className="w-3.5 h-3.5 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-white group-hover:text-sky-300 transition-colors whitespace-nowrap">
                  Watch Professional Platform Tour
                </span>
              </span>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0 whitespace-nowrap">
                4:35 • Audio
              </span>
            </button>
          </div>

          <div className="mt-6 w-full max-w-5xl z-20 relative">
            <div className="grid grid-cols-2 lg:grid-cols-4 py-3 px-2 rounded-2xl bg-[#0f172a]/85 backdrop-blur-md border border-slate-800/90 shadow-lg">
              <div className="px-4 py-1.5 lg:py-0 flex flex-col items-center justify-center text-center border-r border-slate-800">
                <span className="text-[11px] font-extrabold text-white uppercase tracking-[0.14em]">
                  100% US-Based Company
                </span>
                <span className="text-[11px] text-slate-400 font-semibold mt-0.5">
                  US-Owned &amp; Operated
                </span>
              </div>

              <div className="px-4 py-1.5 lg:py-0 flex flex-col items-center justify-center text-center lg:border-r border-slate-800">
                <span className="text-[11px] font-extrabold text-white uppercase tracking-[0.14em]">
                  100% US Human Support
                </span>
                <span className="text-[11px] text-slate-400 font-semibold mt-0.5">
                  Real People, Zero Bots
                </span>
              </div>

              <div className="px-4 py-1.5 lg:py-0 flex flex-col items-center justify-center text-center border-r border-slate-800">
                <span className="text-[11px] font-extrabold text-white uppercase tracking-[0.14em]">
                  TrueFit Score™ Matching
                </span>
                <span className="text-[11px] text-slate-400 font-semibold mt-0.5">
                  Tested Daily for Accuracy
                </span>
              </div>

              <div className="px-4 py-1.5 lg:py-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-extrabold text-white uppercase tracking-[0.14em]">
                  Private Resume Vault
                </span>
                <span className="text-[11px] text-slate-400 font-semibold mt-0.5">
                  ID &amp; Business Verified
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Employer-First Scroll Concept Showcase: Problem Solved. */}
      <ProblemSolvedScrollStage />

      {/* Employer & Professional Feature Sections (Ordered Employer -> Privacy Scroll -> Professional) */}
      <div id="how-it-works" className="scroll-mt-20 flex flex-col">
        {/* TRACK 2: PROFESSIONALS (rendered below Employers + Privacy Scroll Showcase) */}
        <section className="order-3 py-20 px-4 sm:px-6 md:px-12 bg-[#0b1220] border-t border-slate-800">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-12">
              <span className="inline-block px-3.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold uppercase tracking-wider mb-3">
                Privacy, Transparency &amp; Fair Pay
              </span>
              <h2 className="text-4xl font-extrabold text-white tracking-tight">
                How Special Sauce Works{' '}
                <span className="text-sky-400">for Professionals</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Professional Feature 1 */}
              <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 relative overflow-hidden group flex flex-col">
                <div
                  onClick={() =>
                    setActivePreview({
                      title: '1. Build Your Private Profile',
                      badge: 'Private Profile Vault',
                      mp4: '/media/loop-privacy-calibration.mp4',
                      webm: '/media/loop-privacy-calibration.webm',
                      poster: '/media/ui-card-privacy-vault.webp',
                    })
                  }
                  className="mb-6 -mx-1 -mt-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0a0f1c] shadow-sm group-hover:border-sky-400/70 transition-all cursor-zoom-in relative"
                  title="Click to expand live UI preview"
                >
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-sky-400 tracking-wide">
                      PRIVATE PROFILE VAULT
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1c]">
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      poster="/media/ui-card-privacy-vault.webp"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-500"
                    >
                      <source src="/media/loop-privacy-calibration.webm" type="video/webm" />
                      <source src="/media/loop-privacy-calibration.mp4" type="video/mp4" />
                    </video>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/85 border border-white/15 text-[10px] font-bold text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      ⤢ Expand UI
                    </span>
                  </div>
                </div>
                <div className="w-12 h-12 bg-sky-500/10 rounded-xl border border-sky-400/30 flex items-center justify-center mb-6 text-sky-400 group-hover:scale-110 transition-transform">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    ></path>
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-3">
                  1. Build Your Private Profile
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  Upload your resume once to auto-build your skill profile while keeping your name and contact info hidden.
                </p>
              </div>

              {/* Professional Feature 2 */}
              <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 relative overflow-hidden group flex flex-col">
                <div
                  onClick={() =>
                    setActivePreview({
                      title: '2. See Your Fit & Get Discovered',
                      badge: 'Instant TrueFit Score™',
                      mp4: '/media/loop-ai-fit-reveal.mp4',
                      webm: '/media/loop-ai-fit-reveal.webm',
                      poster: '/media/ui-card-ai-fit-radar.webp',
                    })
                  }
                  className="mb-6 -mx-1 -mt-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0a0f1c] shadow-sm group-hover:border-sky-400/70 transition-all cursor-zoom-in relative"
                  title="Click to expand live UI preview"
                >
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-sky-400 tracking-wide">
                      TRUEFIT SCORE™
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1c]">
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      poster="/media/ui-card-ai-fit-radar.webp"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-500"
                    >
                      <source src="/media/loop-ai-fit-reveal.webm" type="video/webm" />
                      <source src="/media/loop-ai-fit-reveal.mp4" type="video/mp4" />
                    </video>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/85 border border-white/15 text-[10px] font-bold text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      ⤢ Expand UI
                    </span>
                  </div>
                </div>
                <div className="w-12 h-12 bg-sky-500/10 rounded-xl border border-sky-400/30 flex items-center justify-center mb-6 text-sky-400 group-hover:scale-110 transition-transform">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    ></path>
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-3">
                  2. See Your Fit &amp; Get Discovered
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  See upfront pay and your TrueFit Score™ before applying—or accept verified employer invitations free.
                </p>
              </div>

              {/* Professional Feature 3 */}
              <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 relative overflow-hidden group flex flex-col">
                <div
                  onClick={() =>
                    setActivePreview({
                      title: '3. Chat First, Share Your Resume When Ready',
                      badge: 'One-Click Resume Release',
                      mp4: '/media/loop-mutual-unlock.mp4',
                      webm: '/media/loop-mutual-unlock.webm',
                      poster: '/media/ui-card-mutual-unlock.webp',
                    })
                  }
                  className="mb-6 -mx-1 -mt-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0a0f1c] shadow-sm group-hover:border-emerald-400/70 transition-all cursor-zoom-in relative"
                  title="Click to expand live UI preview"
                >
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-emerald-400 tracking-wide">
                      MUTUAL VAULT UNLOCK
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1c]">
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      poster="/media/ui-card-mutual-unlock.webp"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-500"
                    >
                      <source src="/media/loop-mutual-unlock.webm" type="video/webm" />
                      <source src="/media/loop-mutual-unlock.mp4" type="video/mp4" />
                    </video>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/85 border border-white/15 text-[10px] font-bold text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      ⤢ Expand UI
                    </span>
                  </div>
                </div>
                <div className="relative z-10">
                  <div className="w-12 h-12 bg-emerald-500/10 rounded-xl border border-emerald-400/30 flex items-center justify-center mb-6 text-emerald-400 group-hover:scale-110 transition-transform">
                    <svg
                      className="w-6 h-6"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"
                      ></path>
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-3">
                    3. Chat First, Share When Ready
                  </h3>
                  <p className="text-slate-300 leading-relaxed">
                    Chat first using only your first name and last initial. Release your full resume with one click when ready.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-10 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/signup/professional"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm font-extrabold text-center shadow-sm transition-colors"
              >
                Start Explorer ($5 One-Time • $0/mo) →
              </Link>
              <Link
                href="/how-it-works?tab=professional"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-sky-400/60 text-slate-200 hover:text-white text-sm font-bold text-center transition-colors"
              >
                See 5-Step Professional Guide →
              </Link>
            </div>
          </div>
        </section>

        {/* Professional Scroll Concept Showcase: Your Privacy. Your Control. */}
        <div className="order-2">
          <PrivacyHandshakeScrollStage />
        </div>

        {/* TRACK 1: EMPLOYERS (rendered first) */}
        <section className="order-1 py-20 px-4 sm:px-6 md:px-12 bg-[#070d1f] border-t border-slate-800">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-12 space-y-3">
              <span className="inline-block px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                The Hiring Landscape Has Changed for Good • Built for Real SMB Hiring Teams
              </span>
              <h2 className="text-4xl font-extrabold text-white tracking-tight">
                How Special Sauce Works{' '}
                <span className="text-emerald-400">for Employers</span>
              </h2>
              <p className="text-sm sm:text-base text-slate-300 max-w-3xl mx-auto leading-relaxed">
                End AI application spam, fake resumes, black-hole keyword filters, rigid reporting, lost past applicants, and idle-month subscription gouging. Try free in <strong className="text-emerald-300">$0 Interactive Practice Mode</strong> (work-domain email, no card), then activate <strong className="text-white">$99/mo Base Workspace</strong> (verification included · <strong className="text-white">Unlimited Team Seats at $0/user</strong>) and <strong className="text-white">+$99 per Active Open Role</strong> (30-day cycle with live countdown &amp; 25 Sponsored Stripe ID Checks—stops auto-renewing the moment you close the role).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Employer Feature 1 */}
              <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 relative overflow-hidden group flex flex-col">
                <div
                  onClick={() =>
                    setActivePreview({
                      title: '1. Post Protected Roles',
                      badge: 'Protected Roles & Upfront Pay',
                      mp4: '/media/loop-employer-roles.mp4',
                      webm: '/media/loop-employer-roles.webm',
                      poster: '/media/ui-card-employer-roles.webp',
                    })
                  }
                  className="mb-6 -mx-1 -mt-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0a0f1c] shadow-sm group-hover:border-emerald-400/70 transition-all cursor-zoom-in relative"
                  title="Click to expand live UI preview"
                >
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-emerald-400 tracking-wide">
                      PROTECTED ROLE BUILDER
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1c]">
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      poster="/media/ui-card-employer-roles.webp"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-500"
                    >
                      <source src="/media/loop-employer-roles.webm" type="video/webm" />
                      <source src="/media/loop-employer-roles.mp4" type="video/mp4" />
                    </video>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/85 border border-white/15 text-[10px] font-bold text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      ⤢ Expand UI
                    </span>
                  </div>
                </div>
                <div className="w-12 h-12 bg-emerald-500/10 rounded-xl border border-emerald-400/30 flex items-center justify-center mb-6 text-emerald-400 group-hover:scale-110 transition-transform">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                    ></path>
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-3">
                  1. Post Protected Roles
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  Set required skills, upfront pay, and work model—then connect directly with 100% ID-verified professionals who clear your 40%+ TrueFit™ floor.
                </p>
              </div>

              {/* Employer Feature 2 */}
              <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 relative overflow-hidden group flex flex-col">
                <div
                  onClick={() =>
                    setActivePreview({
                      title: '2. Match by Skill & Invite Directly',
                      badge: 'Verified Skill Matching',
                      mp4: '/media/loop-ai-fit-reveal.mp4',
                      webm: '/media/loop-ai-fit-reveal.webm',
                      poster: '/media/ui-card-ai-fit-radar.webp',
                    })
                  }
                  className="mb-6 -mx-1 -mt-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0a0f1c] shadow-sm group-hover:border-sky-400/70 transition-all cursor-zoom-in relative"
                  title="Click to expand live UI preview"
                >
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-sky-400 tracking-wide">
                      SKILL-FIT MATCHING
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1c]">
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      poster="/media/ui-card-ai-fit-radar.webp"
                      className="w-full h-full object-cover object-bottom group-hover:scale-[1.02] transition-transform duration-500"
                    >
                      <source src="/media/loop-ai-fit-reveal.webm" type="video/webm" />
                      <source src="/media/loop-ai-fit-reveal.mp4" type="video/mp4" />
                    </video>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/85 border border-white/15 text-[10px] font-bold text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      ⤢ Expand UI
                    </span>
                  </div>
                </div>
                <div className="w-12 h-12 bg-sky-500/10 rounded-xl border border-sky-400/30 flex items-center justify-center mb-6 text-sky-400 group-hover:scale-110 transition-transform">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    ></path>
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-3">
                  2. Match by Skill &amp; Invite Directly
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  Send $0 unlimited single-profile 40%+ TrueFit™ outreach from Ecosystem Search while a role is open, or screen external applicants with <Link href="/hiring-bridge" className="text-emerald-400 underline decoration-emerald-400/60 underline-offset-4 hover:text-emerald-300 font-semibold">Verified Hiring Bridge</Link> links (25 Sponsored ID Checks included per active role + optional $50 / $95 / $270 rollover Bridge Packs).
                </p>
              </div>

              {/* Employer Feature 3 */}
              <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 relative overflow-hidden group flex flex-col">
                <div
                  onClick={() =>
                    setActivePreview({
                      title: '3. Direct Messaging & Team Collaboration',
                      badge: 'Direct Chat & Resume Access',
                      mp4: '/media/loop-mutual-unlock.mp4',
                      webm: '/media/loop-mutual-unlock.webm',
                      poster: '/media/ui-card-mutual-unlock.webp',
                    })
                  }
                  className="mb-6 -mx-1 -mt-1 rounded-xl overflow-hidden border border-slate-800 bg-[#0a0f1c] shadow-sm group-hover:border-emerald-400/70 transition-all cursor-zoom-in relative"
                  title="Click to expand live UI preview"
                >
                  <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-white/10">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                      <span className="w-2 h-2 rounded-full bg-slate-700" />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-emerald-400 tracking-wide">
                      DIRECT CHAT &amp; RESUME VAULT
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0f1c]">
                    <video
                      autoPlay
                      loop
                      muted
                      playsInline
                      poster="/media/ui-card-mutual-unlock.webp"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-500"
                    >
                      <source src="/media/loop-mutual-unlock.webm" type="video/webm" />
                      <source src="/media/loop-mutual-unlock.mp4" type="video/mp4" />
                    </video>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/85 border border-white/15 text-[10px] font-bold text-white/90 opacity-0 group-hover:opacity-100 transition-opacity">
                      ⤢ Expand UI
                    </span>
                  </div>
                </div>
                <div className="relative z-10">
                  <div className="w-12 h-12 bg-emerald-500/10 rounded-xl border border-emerald-400/30 flex items-center justify-center mb-6 text-emerald-400 group-hover:scale-110 transition-transform">
                    <svg
                      className="w-6 h-6"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
                      ></path>
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-3">
                    3. Signed Offer to Ready-for-Payroll Handoff
                  </h3>
                  <p className="text-slate-300 leading-relaxed">
                    Collaborate across Unlimited Team Seats ($0/user), keep past finalists in your private On-File Archive, issue identity-backed W-2 Offers or 1099 Engagement Summaries, and export 1-Click Ready-for-Payroll New Hire Packets (Gusto, QuickBooks, ADP, Paychex) with $0 hiring commission.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-10 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/signup/employer"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold text-center shadow-sm transition-colors"
              >
                Try Interactive Practice Mode ($0 • No Card) →
              </Link>
              <Link
                href="/how-it-works?tab=employer"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-emerald-400/60 text-slate-200 hover:text-white text-sm font-bold text-center transition-colors"
              >
                See 5-Step Employer Guide →
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Why Both Sides Trust Special Sauce */}
      <section className="py-24 px-4 sm:px-6 md:px-12 bg-[#020617] border-t border-slate-800">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-extrabold text-white tracking-tight">
              Why Both Sides Trust Special Sauce
            </h2>
            <p className="mt-4 text-lg text-slate-400 max-w-2xl mx-auto">
              A straightforward hiring community built for real people and real businesses.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 shadow-sm relative overflow-hidden group hover:-translate-y-1 transition-transform">
              <div className="w-12 h-12 bg-emerald-500/10 rounded-xl border border-emerald-400/30 flex items-center justify-center mb-6 text-emerald-400">
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  ></path>
                </svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">
                Verified People &amp; Real Companies
              </h3>
              <p className="text-slate-300 leading-relaxed">
                Every professional and employer verifies once—blocking bots, fake profiles, and scam listings.
              </p>
            </div>

            <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 shadow-sm relative overflow-hidden group hover:-translate-y-1 transition-transform">
              <div className="w-12 h-12 bg-sky-500/10 rounded-xl border border-sky-400/30 flex items-center justify-center mb-6 text-sky-400">
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  ></path>
                </svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">
                30-Day Fresh Job Guarantee
              </h3>
              <p className="text-slate-300 leading-relaxed">
                Roles auto-close after 30 days unless renewed, and employers must stay responsive to keep unlocking talent.
              </p>
            </div>

            <div className="p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 shadow-sm relative overflow-hidden group hover:-translate-y-1 transition-transform">
              <div className="relative z-10">
                <div className="w-12 h-12 bg-emerald-500/10 rounded-xl border border-emerald-400/30 flex items-center justify-center mb-6 text-emerald-400">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    ></path>
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-white mb-3">
                  US-Based Support &amp; Fair Matching
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  100% US-owned and operated with real human support—zero offshore call centers or bot loops.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-14 p-5 sm:p-8 rounded-2xl bg-[#0f172a] border border-slate-800 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
              </div>
              <div>
                <h4 className="text-base font-extrabold text-white">
                  Want to see how we protect your privacy and data?
                </h4>
                <p className="text-sm text-slate-400 mt-1">
                  See how Stripe ID checks, private resume controls, and encryption protect your account.
                </p>
              </div>
            </div>

            <Link
              href="/security"
              className="shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-sky-400/60 text-slate-200 hover:text-white text-xs sm:text-sm font-extrabold transition-colors shadow-xs"
            >
              View Security &amp; Privacy →
            </Link>
          </div>

          {/* Balanced 3-Sided Ecosystem Band: Workforce & Education Partners */}
          <div className="mt-8 p-6 sm:p-8 rounded-2xl bg-[#0b1220] border border-slate-800 shadow-lg space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                  Workforce &amp; Education Partners • 3-Sided Secured Ecosystem
                </span>
                <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  Sponsor Verified Direct-Hire Access for Colleges, Workforce Boards &amp; Veteran Programs
                </h3>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Stand up both sides of a verified regional hiring loop in one micro-purchase block—funding <strong className="text-white">50 to 225</strong> 90-day Sponsored Professional Seats (<strong className="text-white">$0 personal card required</strong>; automatic step-down to $0/mo Explorer on Day 91) alongside <strong className="text-white">10 to 30</strong> Sponsored Founding Employer Passes for vetted regional employers, with FERPA &amp; WIOA aggregate-only reporting.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 shrink-0">
                <Link
                  href="/partners"
                  className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-sky-400 text-sky-300 hover:text-white text-sm font-extrabold text-center transition-colors"
                >
                  Explore Partner Packages →
                </Link>
                <Link
                  href="/partners/enroll"
                  className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold text-center shadow-sm transition-colors"
                >
                  Enroll Your Institution →
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-800 text-xs">
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                <div className="font-extrabold text-sky-300">Campus &amp; Chapter Pilot — $2,250</div>
                <div className="text-slate-400 mt-0.5">50 Pro Seats (90 days) + 10 Founding Employer Passes</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                <div className="font-extrabold text-sky-300">Regional Program Pack — $4,450</div>
                <div className="text-slate-400 mt-0.5">100 Pro Seats (90 days) + 15 Founding Employer Passes</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                <div className="font-extrabold text-emerald-300">Workforce Board Pack — $9,450</div>
                <div className="text-slate-400 mt-0.5">225 Pro Seats (90 days) + 30 Passes (under $10k threshold)</div>
              </div>
            </div>
          </div>

          {/* Final Bottom Conversion Band */}
          <div className="mt-8 p-6 sm:p-10 rounded-2xl bg-[#0b1220] border border-slate-800 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-block px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[11px] font-extrabold uppercase tracking-wider">
                100% Credited Toward Month 1 When You Subscribe
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Ready to Join the Secured Workforce Ecosystem™?
              </h3>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Employers explore free in $0 Interactive Practice Mode (work-domain email, no card) before activating $99/mo Base Workspace + $99/Active Role; Professionals verify once for $5 ($0/mo Explorer).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 shrink-0">
              <Link
                href="/signup/employer"
                className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold text-center shadow-sm transition-colors"
              >
                Try Practice Mode ($0) →
              </Link>
              <Link
                href="/signup/professional"
                className="px-6 py-3.5 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm font-extrabold text-center shadow-sm transition-colors"
              >
                I&apos;m a Professional ($5) →
              </Link>
              <Link
                href="/pricing"
                className="px-5 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-200 hover:text-white text-sm font-bold text-center transition-colors"
              >
                Plans &amp; Pricing
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Walkthrough Theater Modal (Professional & Employer YouTube NoCookie Embeds) */}
      {activeTourRole && (() => {
        const isEmployerTour = activeTourRole === 'employer'
        const activeYtId = isEmployerTour ? empTourYtId : profTourYtId
        const modalTitle = isEmployerTour
          ? 'SpecialSauce.io — Employer Platform Walkthrough'
          : 'SpecialSauce.io — Professional Platform Walkthrough'
        return (
          <div
            onClick={() => setActiveTourRole(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-5xl rounded-2xl border border-slate-700/90 bg-[#0a0f1c] shadow-2xl overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-900 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${isEmployerTour ? 'bg-emerald-400' : 'bg-sky-400'}`} />
                  <span className="text-xs sm:text-sm font-bold text-slate-100">
                    {modalTitle}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTourRole(isEmployerTour ? 'professional' : 'employer')}
                    className="px-3 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
                  >
                    {isEmployerTour ? 'Switch to Professional Tour' : 'Switch to Employer Tour'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTourRole(null)}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    ✕ Close
                  </button>
                </div>
              </div>
              <div className="relative w-full aspect-video bg-black">
                <iframe
                  key={activeTourRole + '-' + activeYtId}
                  src={`https://www.youtube-nocookie.com/embed/${activeYtId}?rel=0&playsinline=1&autoplay=1`}
                  title={modalTitle}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="absolute inset-0 w-full h-full border-0"
                />
              </div>
            </div>
          </div>
        )
      })()}

      {/* Interactive UI Card Zoom Lightbox */}
      {activePreview && (
        <div
          onClick={() => setActivePreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl rounded-2xl border border-slate-700/90 bg-[#0a0f1c] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800">
              <div>
                <span className="text-xs sm:text-sm font-extrabold text-white">
                  {activePreview.title}
                </span>
                <span className="ml-3 text-[11px] font-mono text-sky-400">
                  {activePreview.badge}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivePreview(null)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                ✕ Close Preview
              </button>
            </div>
            <video
              autoPlay
              loop
              muted
              playsInline
              poster={activePreview.poster}
              className="w-full h-auto block bg-[#0a0f1c]"
            >
              <source src={activePreview.webm} type="video/webm" />
              <source src={activePreview.mp4} type="video/mp4" />
            </video>
          </div>
        </div>
      )}

      <PublicFooter />
    </div>
  )
}
