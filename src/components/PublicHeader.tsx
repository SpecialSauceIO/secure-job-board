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
  const [openDropdown, setOpenDropdown] = useState<'about' | 'employers' | 'professionals' | null>(null)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setMobileMenuOpen(false)
    setOpenDropdown(null)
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

  const showPublicRolesNav = process.env.NEXT_PUBLIC_ENABLE_PUBLIC_ROLES_DIRECTORY === 'true'

  const aboutLinks = [
    { href: '/about', label: 'About SpecialSauce', sub: 'Mission, US roots & standards' },
    { href: '/security', label: 'Security & Trust', sub: 'Stripe photo ID checks & data protection' },
    { href: '/faq', label: 'Help & FAQ', sub: 'Answers on plans, hiring & privacy' },
    { href: '/glossary', label: 'Platform Glossary', sub: 'Plain-English hiring & platform terms' },
  ]

  const employerLinks = [
    { href: '/employer-pricing', label: 'Employer Pricing', sub: 'Try free · $99/mo workspace + $149 per open role' },
    { href: '/how-it-works?tab=employer', label: 'How Employer Hiring Works', sub: '5-step direct-hire workspace guide' },
    { href: '/signup/employer', label: 'Try the Workspace Free ($0)', sub: 'Preview a pre-filled workspace with your work email', cta: true },
  ]

  const professionalLinks = [
    { href: '/professional-pricing', label: 'Professional Pricing', sub: '$5 one-time ID check · $0/mo free for life' },
    { href: '/gift', label: 'Give a $5 Career Gift', sub: "Cover a colleague's one-time $5 Stripe ID check" },
    { href: '/how-it-works', label: 'How Protection Works', sub: 'Control who sees your profile and contact details' },
    { href: '/signup/professional', label: 'Verify Once ($5)', sub: 'Verify your ID once and apply to matched roles free', cta: true },
  ]

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href
    return pathname === href || pathname?.startsWith(`${href}/`)
  }

  const isAboutActive =
    pathname === '/about' ||
    pathname === '/security' ||
    pathname === '/faq' ||
    pathname === '/glossary'

  const isEmployerActive =
    pathname === '/employer-pricing' ||
    pathname === '/workflows' ||
    pathname === '/signup/employer'

  const isProfessionalActive =
    pathname === '/professional-pricing' ||
    pathname === '/gift' ||
    pathname?.startsWith('/gift/') ||
    pathname === '/how-it-works' ||
    pathname === '/signup/professional'

  return (
    <nav
      ref={navRef}
      className={`${
        fixed ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
      } z-40 bg-[#070d1f]/90 backdrop-blur-md border-b border-slate-800/90`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-10 h-20 sm:h-24 flex items-center justify-between gap-4">
        {/* ZONE 1 (LEFT): Full-Size Brand Logo */}
        <div className="flex items-center min-w-0 shrink-0">
          <Link
            href="/"
            data-header-zone="logo"
            className="flex items-center hover:opacity-90 transition-opacity focus:outline-none shrink-0"
          >
            <img
              src="/logo.png?v=20261024"
              alt="specialsauce.io Logo"
              width={420}
              height={105}
              className="h-11 sm:h-14 lg:h-[60px] xl:h-[64px] w-auto max-w-[210px] sm:max-w-none object-contain"
            />
          </Link>
        </div>

        {/* ZONE 2 (CENTER): Framed Ecosystem Tagline with Dual Vertical Dividers */}
        <div className="hidden xl:flex flex-1 items-center justify-center px-4 min-w-0 pointer-events-none">
          <div
            data-header-zone="tagline"
            className="inline-flex items-center border-x border-slate-800 px-4 xl:px-5 py-1 shrink-0"
          >
            <p className="text-[11px] font-semibold text-slate-300 tracking-[0.11em] uppercase whitespace-nowrap">
              THE WORLD&apos;S FIRST SECURED WORKFORCE ECOSYSTEM™
            </p>
          </div>
        </div>

        {/* ZONE 3 (RIGHT): Uniform Nav (Home · About · Employers · Professionals) | Sign In */}
        <div className="hidden md:flex items-center shrink-0 flex-nowrap">
          <div className="flex items-center gap-1.5 xl:gap-2 flex-nowrap">
            <Link
              href="/"
              data-header-nav="Home"
              className={`inline-flex items-center px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap rounded-lg ${
                pathname === '/'
                  ? 'text-sky-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Home
            </Link>

            {showPublicRolesNav && (
              <Link
                href="/roles"
                data-header-nav="Open Roles"
                className={`inline-flex items-center px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap rounded-lg ${
                  isActive('/roles')
                    ? 'text-emerald-400'
                    : 'text-slate-300 hover:text-emerald-400'
                }`}
              >
                Open Roles
              </Link>
            )}

            {/* About Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown('about')}
              onMouseLeave={() => setOpenDropdown((prev) => (prev === 'about' ? null : prev))}
            >
              <button
                type="button"
                data-header-nav="About"
                onClick={() => setOpenDropdown((prev) => (prev === 'about' ? null : 'about'))}
                aria-expanded={openDropdown === 'about'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer rounded-lg ${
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

            {/* Employers Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown('employers')}
              onMouseLeave={() => setOpenDropdown((prev) => (prev === 'employers' ? null : prev))}
            >
              <button
                type="button"
                data-header-nav="Employers"
                onClick={() => setOpenDropdown((prev) => (prev === 'employers' ? null : 'employers'))}
                aria-expanded={openDropdown === 'employers'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer rounded-lg ${
                  openDropdown === 'employers' || isEmployerActive
                    ? 'text-emerald-400'
                    : 'text-slate-300 hover:text-emerald-400'
                }`}
              >
                <span>Employers</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    openDropdown === 'employers' ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {openDropdown === 'employers' && (
                <div role="menu" className="absolute right-0 top-full pt-2 w-80 z-50">
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-2 shadow-2xl space-y-0.5">
                    {employerLinks
                      .filter((item) => !item.cta)
                      .map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setOpenDropdown(null)}
                          className="flex flex-col px-3 py-2.5 rounded-lg hover:bg-slate-800/80 transition-colors"
                        >
                          <span className={`text-sm font-bold ${isActive(item.href) ? 'text-emerald-400' : 'text-white'}`}>
                            {item.label}
                          </span>
                          <span className="text-xs font-medium text-slate-400">{item.sub}</span>
                        </Link>
                      ))}
                    {employerLinks
                      .filter((item) => item.cta)
                      .map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setOpenDropdown(null)}
                          className="mt-1.5 pt-2.5 border-t border-slate-800 flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                        >
                          <div>
                            <div className="text-sm font-extrabold text-emerald-400">{item.label}</div>
                            <div className="text-xs font-medium text-slate-400">{item.sub}</div>
                          </div>
                          <span className="text-sm font-black text-emerald-400">→</span>
                        </Link>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Professionals Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown('professionals')}
              onMouseLeave={() => setOpenDropdown((prev) => (prev === 'professionals' ? null : prev))}
            >
              <button
                type="button"
                data-header-nav="Professionals"
                onClick={() => setOpenDropdown((prev) => (prev === 'professionals' ? null : 'professionals'))}
                aria-expanded={openDropdown === 'professionals'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer rounded-lg ${
                  openDropdown === 'professionals' || isProfessionalActive
                    ? 'text-sky-400'
                    : 'text-slate-300 hover:text-sky-400'
                }`}
              >
                <span>Professionals</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    openDropdown === 'professionals' ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {openDropdown === 'professionals' && (
                <div role="menu" className="absolute right-0 top-full pt-2 w-80 z-50">
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-2 shadow-2xl space-y-0.5">
                    {professionalLinks
                      .filter((item) => !item.cta)
                      .map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setOpenDropdown(null)}
                          className="flex flex-col px-3 py-2.5 rounded-lg hover:bg-slate-800/80 transition-colors"
                        >
                          <span className={`text-sm font-bold ${isActive(item.href) ? 'text-sky-400' : 'text-white'}`}>
                            {item.label}
                          </span>
                          <span className="text-xs font-medium text-slate-400">{item.sub}</span>
                        </Link>
                      ))}
                    {professionalLinks
                      .filter((item) => item.cta)
                      .map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={() => setOpenDropdown(null)}
                          className="mt-1.5 pt-2.5 border-t border-slate-800 flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-800/80 transition-colors"
                        >
                          <div>
                            <div className="text-sm font-extrabold text-sky-400">{item.label}</div>
                            <div className="text-xs font-medium text-slate-400">{item.sub}</div>
                          </div>
                          <span className="text-sm font-black text-sky-400">→</span>
                        </Link>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ml-2 xl:ml-3 shrink-0">
            <Link
              href="/login"
              data-header-nav="Sign In"
              className="inline-flex items-center px-4 py-2 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 hover:border-sky-400/60 text-slate-200 hover:text-white text-sm font-bold transition-all shadow-2xs whitespace-nowrap"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* RIGHT (Mobile < md): Hamburger Menu Button */}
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

      {/* COLLAPSIBLE MOBILE NAVIGATION DRAWER (< md): Home · About · Employers · Professionals + Sign In */}
      {mobileMenuOpen && (
        <div className="md:hidden max-h-[calc(100vh-5rem)] overflow-y-auto border-t border-slate-800 bg-[#0b1220] px-5 pt-4 pb-6 space-y-4 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150">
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
            {showPublicRolesNav && (
              <Link
                href="/roles"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between px-2 py-2.5 text-sm font-bold transition-colors ${
                  isActive('/roles')
                    ? 'text-emerald-400 bg-slate-800/70 rounded-lg'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60 rounded-lg'
                }`}
              >
                <span>Open Roles</span>
                <span className="text-xs text-slate-500">→</span>
              </Link>
            )}
          </div>

          <div className="border-t border-slate-800 pt-3">
            <div className="px-2 pb-1.5 text-[11px] font-black uppercase tracking-wider text-slate-400">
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

          <div className="border-t border-slate-800 pt-3">
            <div className="px-2 pb-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-400">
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

          <div className="border-t border-slate-800 pt-3">
            <div className="px-2 pb-1.5 text-[11px] font-black uppercase tracking-wider text-sky-400">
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
        </div>
      )}
    </nav>
  )
}
