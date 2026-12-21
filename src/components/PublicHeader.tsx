'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function PublicHeader({
  fixed = false,
}: {
  fixed?: boolean
}) {
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState<'about' | 'solutions' | null>(null)
  const [urlContext, setUrlContext] = useState({ tab: '', hash: '' })
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setMobileMenuOpen(false)
    setOpenDropdown(null)
  }, [pathname])

  useEffect(() => {
    const syncUrlContext = () => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      setUrlContext({
        tab: params.get('tab') || '',
        hash: window.location.hash || '',
      })
    }
    syncUrlContext()
    window.addEventListener('hashchange', syncUrlContext)
    window.addEventListener('popstate', syncUrlContext)
    return () => {
      window.removeEventListener('hashchange', syncUrlContext)
      window.removeEventListener('popstate', syncUrlContext)
    }
  }, [pathname])

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null)
        setMobileMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const aboutLinks = [
    { href: '/about', label: 'About SpecialSauce', sub: 'Mission, US roots & standards' },
    { href: '/security', label: 'Security & Trust', sub: 'Stripe ID vault & privacy specs' },
    { href: '/faq', label: 'Help & FAQ', sub: 'Answers on plans, hiring & privacy' },
  ]

  const employerLinks = [
    { href: '/how-it-works?tab=employer', label: 'How It Works', sub: '5-step direct-hire guide' },
    { href: '/pricing#employers', label: 'Plans & Pricing', sub: 'Role slots, team seats & tier details' },
    { href: '/hiring-bridge', label: 'Verified Hiring Bridge', sub: 'Filter external links & leads' },
    { href: '/signup/employer', label: 'Interactive Practice Mode ($0)', sub: 'Work-Domain Email · No Card', cta: true },
  ]

  const professionalLinks = [
    { href: '/how-it-works?tab=professional', label: 'How It Works', sub: '5-step privacy-first guide' },
    { href: '/pricing#professionals', label: 'Plans & Pricing', sub: 'Explorer, Pro & Prestige plan details' },
    { href: '/security', label: '2-Stage Privacy Vault', sub: 'Anonymous matching & ID shield' },
    { href: '/signup/professional', label: 'Start Explorer ($5)', sub: 'Verify once · $0/mo forever', cta: true },
  ]

  const partnerLinks = [
    { href: '/partners#how-it-works', label: 'How It Works', sub: 'Sponsored seats & Employer Passes' },
    { href: '/partners#packages', label: 'Plans & Pricing', sub: 'Seat blocks, pass packs & tier details' },
    { href: '/partners/compliance', label: 'FERPA & Procurement', sub: 'Privacy, WIOA & P-Card guide' },
    { href: '/partners/enroll', label: 'Enroll Institution', sub: 'Self-serve block checkout', cta: true },
  ]

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href
    return pathname === href || pathname?.startsWith(`${href}/`)
  }

  const isAboutActive =
    pathname === '/about' ||
    pathname === '/security' ||
    pathname === '/faq'

  const isHowItWorks = pathname === '/how-it-works' || pathname === '/workflows'
  const isPricing = pathname === '/pricing'

  const isEmployerActive =
    pathname === '/hiring-bridge' ||
    pathname === '/signup/employer' ||
    (isHowItWorks && urlContext.tab !== 'professional') ||
    (isPricing && urlContext.hash !== '#professionals')

  const isProfessionalActive =
    pathname === '/signup/professional' ||
    (isHowItWorks && urlContext.tab === 'professional') ||
    (isPricing && urlContext.hash === '#professionals')

  const isPartnersActive =
    pathname === '/partners' ||
    pathname?.startsWith('/partners/') ||
    pathname === '/signup/partner'

  const isSolutionsActive = isEmployerActive || isProfessionalActive || isPartnersActive

  return (
    <nav
      ref={navRef}
      className={`${
        fixed ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
      } z-40 bg-[#070d1f]/90 backdrop-blur-md border-b border-slate-800/90`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-6 md:px-10 h-20 sm:h-24 flex items-center justify-between gap-4">
        {/* LEFT: Clickable Full-Size Logo */}
        <div className="flex items-center min-w-0 shrink-0">
          <Link
            href="/"
            className="flex items-center hover:opacity-90 transition-opacity focus:outline-none"
          >
            <img
              src="/logo.png?v=20261024"
              alt="specialsauce.io Logo"
              width={420}
              height={105}
              className="h-11 sm:h-15 md:h-[68px] w-auto max-w-[220px] sm:max-w-none object-contain"
            />
          </Link>
        </div>

        {/* CENTERED IN AVAILABLE SPACE: Restored Original Tagline (Desktop xl+) */}
        <div className="hidden xl:flex items-center justify-center gap-3 mx-auto px-2 pointer-events-none shrink-0">
          <span className="h-5 w-px bg-slate-700"></span>
          <p className="text-[11px] font-semibold text-slate-300 tracking-[0.12em] uppercase whitespace-nowrap">
            THE WORLD&apos;S FIRST SECURED WORKFORCE ECOSYSTEM™
          </p>
          <span className="h-5 w-px bg-slate-700"></span>
        </div>

        {/* RIGHT (Desktop md+): Spacious Single-Row Home, About, Solutions (3-Col Mega) & Sign In */}
        <div className="hidden md:flex items-center shrink-0 flex-nowrap">
          <div className="flex items-center gap-5 lg:gap-6 flex-nowrap">
            <Link
              href="/"
              className={`text-sm font-bold transition-colors whitespace-nowrap ${
                pathname === '/'
                  ? 'text-sky-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Home
            </Link>

            {/* About Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown('about')}
              onMouseLeave={() => setOpenDropdown((prev) => (prev === 'about' ? null : prev))}
            >
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'about' ? null : 'about'))}
                aria-expanded={openDropdown === 'about'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer py-2 ${
                  openDropdown === 'about' || isAboutActive
                    ? 'text-sky-400'
                    : 'text-slate-300 hover:text-sky-400'
                }`}
              >
                <span>About</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    openDropdown === 'about' ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {openDropdown === 'about' && (
                <div role="menu" className="absolute right-0 top-full pt-2 w-72 z-50">
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] py-1.5 shadow-2xl overflow-hidden">
                    {aboutLinks.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setOpenDropdown(null)}
                        className="flex flex-col px-4 py-2.5 hover:bg-slate-800/80 transition-colors"
                      >
                        <span className={`text-sm font-bold ${isActive(item.href) ? 'text-sky-400' : 'text-white'}`}>
                          {item.label}
                        </span>
                        <span className="text-xs font-medium text-slate-400">{item.sub}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Consolidated 3-Column Solutions Mega-Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown('solutions')}
              onMouseLeave={() => setOpenDropdown((prev) => (prev === 'solutions' ? null : prev))}
            >
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'solutions' ? null : 'solutions'))}
                aria-expanded={openDropdown === 'solutions'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer py-2 ${
                  openDropdown === 'solutions' || isSolutionsActive
                    ? 'text-emerald-400'
                    : 'text-slate-300 hover:text-emerald-400'
                }`}
              >
                <span>Solutions</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    openDropdown === 'solutions' ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {openDropdown === 'solutions' && (
                <div
                  role="menu"
                  className="absolute right-0 top-full pt-2 w-[720px] lg:w-[820px] max-w-[calc(100vw-2rem)] z-50"
                >
                  <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 lg:p-5 shadow-2xl grid grid-cols-3 gap-4">
                    {/* Column 1: Employers */}
                    <div className="rounded-xl border border-slate-800/80 bg-[#0f172a]/70 p-3 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 px-2.5 pb-2.5 mb-1.5 border-b border-slate-800">
                          <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400">
                            Employers
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {employerLinks
                            .filter((item) => !item.cta)
                            .map((item) => (
                              <Link
                                key={item.href}
                                href={item.href}
                                role="menuitem"
                                onClick={() => setOpenDropdown(null)}
                                className="flex flex-col px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                              >
                                <span className="text-sm font-bold text-white">{item.label}</span>
                                <span className="text-xs font-medium text-slate-400">{item.sub}</span>
                              </Link>
                            ))}
                        </div>
                      </div>
                      {employerLinks
                        .filter((item) => item.cta)
                        .map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={() => setOpenDropdown(null)}
                            className="mt-2 pt-2.5 border-t border-slate-800 flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                          >
                            <div>
                              <div className="text-sm font-extrabold text-emerald-400">{item.label}</div>
                              <div className="text-xs font-medium text-slate-400">{item.sub}</div>
                            </div>
                            <span className="text-sm font-black text-emerald-400">→</span>
                          </Link>
                        ))}
                    </div>

                    {/* Column 2: Professionals */}
                    <div className="rounded-xl border border-slate-800/80 bg-[#0f172a]/70 p-3 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 px-2.5 pb-2.5 mb-1.5 border-b border-slate-800">
                          <span className="h-2 w-2 rounded-full bg-sky-400 shrink-0" />
                          <span className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                            Professionals
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {professionalLinks
                            .filter((item) => !item.cta)
                            .map((item) => (
                              <Link
                                key={item.href}
                                href={item.href}
                                role="menuitem"
                                onClick={() => setOpenDropdown(null)}
                                className="flex flex-col px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                              >
                                <span className="text-sm font-bold text-white">{item.label}</span>
                                <span className="text-xs font-medium text-slate-400">{item.sub}</span>
                              </Link>
                            ))}
                        </div>
                      </div>
                      {professionalLinks
                        .filter((item) => item.cta)
                        .map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={() => setOpenDropdown(null)}
                            className="mt-2 pt-2.5 border-t border-slate-800 flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                          >
                            <div>
                              <div className="text-sm font-extrabold text-sky-400">{item.label}</div>
                              <div className="text-xs font-medium text-slate-400">{item.sub}</div>
                            </div>
                            <span className="text-sm font-black text-sky-400">→</span>
                          </Link>
                        ))}
                    </div>

                    {/* Column 3: Partners */}
                    <div className="rounded-xl border border-slate-800/80 bg-[#0f172a]/70 p-3 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 px-2.5 pb-2.5 mb-1.5 border-b border-slate-800">
                          <span className="h-2 w-2 rounded-full bg-amber-300 shrink-0" />
                          <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                            Partners
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {partnerLinks
                            .filter((item) => !item.cta)
                            .map((item) => (
                              <Link
                                key={item.href}
                                href={item.href}
                                role="menuitem"
                                onClick={() => setOpenDropdown(null)}
                                className="flex flex-col px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                              >
                                <span className="text-sm font-bold text-white">{item.label}</span>
                                <span className="text-xs font-medium text-slate-400">{item.sub}</span>
                              </Link>
                            ))}
                        </div>
                      </div>
                      {partnerLinks
                        .filter((item) => item.cta)
                        .map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={() => setOpenDropdown(null)}
                            className="mt-2 pt-2.5 border-t border-slate-800 flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                          >
                            <div>
                              <div className="text-sm font-extrabold text-amber-300">{item.label}</div>
                              <div className="text-xs font-medium text-slate-400">{item.sub}</div>
                            </div>
                            <span className="text-sm font-black text-amber-300">→</span>
                          </Link>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ml-5 lg:ml-6 pl-5 lg:pl-6 border-l border-slate-800/80 shrink-0">
            <Link
              href="/login"
              className="inline-flex items-center px-4 py-2 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 hover:border-sky-400/60 text-slate-200 hover:text-white text-sm font-bold transition-all shadow-2xs whitespace-nowrap"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* RIGHT (Mobile < md): Only the Square Hamburger Menu Button so nothing is clipped */}
        <div className="flex md:hidden items-center shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-slate-200 transition-colors cursor-pointer shadow-2xs"
          >
            {mobileMenuOpen ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* COLLAPSIBLE MOBILE NAVIGATION DRAWER (< md) */}
      {mobileMenuOpen && (
        <div className="md:hidden max-h-[calc(100vh-5rem)] overflow-y-auto border-t border-slate-800 bg-[#0b1220] px-5 pt-4 pb-6 space-y-4 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Primary Sign In Action inside Hamburger Menu */}
          <Link
            href="/login"
            onClick={() => setMobileMenuOpen(false)}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-sm font-black shadow-xs transition-colors"
          >
            <span>Sign In to Your Account</span>
            <span>→</span>
          </Link>

          <div className="border-t border-slate-800 pt-2">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-between px-2 py-2.5 text-sm font-bold transition-colors ${
                pathname === '/'
                  ? 'text-white bg-slate-800/70 rounded-lg'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg'
              }`}
            >
              <span>Home</span>
              <span className="text-xs text-slate-500">→</span>
            </Link>
          </div>

          {/* Grouped About Section */}
          <div className="border-t border-slate-800 pt-3">
            <div className="px-2 pb-1.5 text-[11px] font-black uppercase tracking-wider text-sky-400">
              About
            </div>
            {aboutLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between px-2 py-2.5 rounded-lg hover:bg-slate-800/70 text-sm font-semibold transition-colors ${
                  isActive(item.href) ? 'text-sky-400 bg-slate-800/60' : 'text-slate-200 hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                <span className="text-xs text-slate-500">→</span>
              </Link>
            ))}
          </div>

          {/* Grouped Solutions Header + 3 Sub-Sections (Employers, Professionals, Partners) */}
          <div className="border-t border-slate-800 pt-3 space-y-3">
            <div className="px-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
              Solutions
            </div>

            <div>
              <div className="px-2 pb-1 text-[11px] font-black uppercase tracking-wider text-emerald-400">
                Employers
              </div>
              {employerLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-800/70 text-sm transition-colors ${
                    item.cta ? 'font-extrabold text-emerald-400' : 'font-semibold text-slate-200 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className={item.cta ? 'text-xs text-emerald-400' : 'text-xs text-slate-500'}>→</span>
                </Link>
              ))}
            </div>

            <div className="border-t border-slate-800/70 pt-2.5">
              <div className="px-2 pb-1 text-[11px] font-black uppercase tracking-wider text-sky-400">
                Professionals
              </div>
              {professionalLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-800/70 text-sm transition-colors ${
                    item.cta ? 'font-extrabold text-sky-400' : 'font-semibold text-slate-200 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className={item.cta ? 'text-xs text-sky-400' : 'text-xs text-slate-500'}>→</span>
                </Link>
              ))}
            </div>

            <div className="border-t border-slate-800/70 pt-2.5">
              <div className="px-2 pb-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
                Partners
              </div>
              {partnerLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-2 py-2 rounded-lg hover:bg-slate-800/70 text-sm transition-colors ${
                    item.cta ? 'font-extrabold text-amber-300' : 'font-semibold text-slate-200 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className={item.cta ? 'text-xs text-amber-300' : 'text-xs text-slate-500'}>→</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </nav>
  )
}
