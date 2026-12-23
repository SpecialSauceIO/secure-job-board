'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import QuickFeedbackWidget from '@/components/QuickFeedbackWidget'
import { isTrueHorizonDlcEnabled } from '@/lib/true-horizon-engine'
import type { SystemStatusBanner } from '@/lib/ops-bridge'
import { updateSystemStatusBannerAction } from '@/app/dashboard/status-banner-actions'
import {
  resolvePreferredThemeIsDark,
  applyPreferredTheme,
} from '@/components/ThemeToggle'
import {
  EmployerAtsRole,
  EmployerSeatCapabilities,
  getEmployerRoleMeta,
  getEmployerRolePermissions,
  mapCapabilitiesToLegacyPermissions,
} from '@/lib/employer-rbac'

export default function DashboardNav({
  role,
  employerAtsRole = 'admin',
  employerCapabilities,
  employerRoleLabel,
  userEmail,
  tierLabel,
  initialStatusBanner,
  signOutAction,
}: {
  role: 'candidate' | 'employer' | null
  employerAtsRole?: EmployerAtsRole
  employerCapabilities?: EmployerSeatCapabilities
  employerRoleLabel?: string
  userEmail: string
  tierLabel?: string
  initialStatusBanner?: SystemStatusBanner | null
  signOutAction: () => Promise<void>
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [optimisticPath, setOptimisticPath] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    setOptimisticPath(null)
    if (typeof window !== 'undefined') {
      ;(window as unknown as { __ssNavPendingUntil?: number }).__ssNavPendingUntil = 0
    }
  }, [pathname])

  const markNavPending = (targetHref: string) => {
    if (targetHref !== pathname) {
      setOptimisticPath(targetHref)
      if (typeof window !== 'undefined') {
        ;(window as unknown as { __ssNavPendingUntil?: number }).__ssNavPendingUntil =
          Date.now() + 2500
      }
    }
  }
  const [colorTilesEnabled, setColorTilesEnabled] = useState(false)
  const [darkModeEnabled, setDarkModeEnabled] = useState(false)
  const [liveBanner, setLiveBanner] = useState<SystemStatusBanner | null>(
    initialStatusBanner || null
  )
  const [dismissedBannerRef, setDismissedBannerRef] = useState<string | null>(null)
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false)
  const [adminSeverity, setAdminSeverity] = useState<'info' | 'degraded' | 'outage'>(
    initialStatusBanner?.severity || 'degraded'
  )
  const [adminTargetRole, setAdminTargetRole] = useState<'all' | 'candidate' | 'employer'>(
    initialStatusBanner?.target_role || 'all'
  )
  const [adminArea, setAdminArea] = useState<string>(
    initialStatusBanner?.platform_area || 'TrueFit Score™ & Dealbreakers'
  )
  const [adminTitle, setAdminTitle] = useState<string>(
    initialStatusBanner?.title || ''
  )
  const [adminMessage, setAdminMessage] = useState<string>(
    initialStatusBanner?.message || ''
  )
  const [adminSaving, setAdminSaving] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  const handleInstantSignOut = async () => {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      const supabase = createClient()
      await Promise.race([
        supabase.auth.signOut(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ])
    } catch {
      // Proceed to login even if session was already cleared
    }
    if (typeof window !== 'undefined') {
      window.location.assign('/login')
    } else {
      await signOutAction()
    }
  }

  const isFounderAdmin =
    Boolean(userEmail) &&
    (userEmail.toLowerCase().trim() === 'sbriley79.ph@gmail.com' ||
      (userEmail.toLowerCase().trim().endsWith('@specialsauce.io') &&
        !userEmail.toLowerCase().includes('.demo@') &&
        !userEmail.toLowerCase().trim().startsWith('qa.')))

  useEffect(() => {
    setLiveBanner(initialStatusBanner || null)
  }, [initialStatusBanner])

  const handleSaveAdminBanner = async (active: boolean) => {
    setAdminSaving(true)
    const res = await updateSystemStatusBannerAction({
      active,
      severity: adminSeverity,
      title: adminTitle,
      message: adminMessage,
      platform_area: adminArea,
      target_role: adminTargetRole,
      suppress_watchdog: !active,
    })
    if (res.ok) {
      setLiveBanner(res.banner)
      setDismissedBannerRef(null)
      setAdminDrawerOpen(false)
      router.refresh()
    }
    setAdminSaving(false)
  }

  useEffect(() => {
    const syncDark = () => {
      const preferred = resolvePreferredThemeIsDark()
      applyPreferredTheme(preferred)
      setDarkModeEnabled(preferred)
    }
    syncDark()
    window.addEventListener('ss-theme-change', syncDark)
    return () => window.removeEventListener('ss-theme-change', syncDark)
  }, [pathname])

  const toggleDarkMode = () => {
    const nextDark = !darkModeEnabled
    setDarkModeEnabled(nextDark)
    applyPreferredTheme(nextDark)
    window.dispatchEvent(new Event('ss-theme-change'))
  }
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      const hasCookie = document.cookie
        .split('; ')
        .some((row) => row.startsWith('ss_a11y_color_tiles=1'))
      setColorTilesEnabled(hasCookie)
    } catch {}
  }, [])

  const toggleColorTiles = () => {
    const next = !colorTilesEnabled
    setColorTilesEnabled(next)
    try {
      document.cookie = `ss_a11y_color_tiles=${
        next ? '1' : '0'
      }; path=/; max-age=31536000; SameSite=Lax`
    } catch {}
    router.refresh()
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    setMobileNavOpen(false)
  }, [pathname])

  const candidateLinks = [
    { href: '/dashboard', label: 'Overview', exact: true },
    { href: '/dashboard/roles', label: 'Find Roles' },
    ...(isTrueHorizonDlcEnabled() ? [{ href: '/dashboard/horizon', label: 'True Horizon™ (DLC)' }] : []),
    { href: '/dashboard/applications', label: 'My Applications' },
    { href: '/dashboard/invitations', label: 'Professional Invitations' },
    { href: '/dashboard/profile', label: 'My Profile' },
    { href: '/dashboard/support', label: 'KB & Support' },
  ]

  const empPerms = employerCapabilities
    ? mapCapabilitiesToLegacyPermissions(employerCapabilities, employerAtsRole)
    : getEmployerRolePermissions(employerAtsRole)
  const baseRoleMeta = getEmployerRoleMeta(employerAtsRole)
  const empRoleMeta = employerRoleLabel
    ? { ...baseRoleMeta, label: employerRoleLabel, shortLabel: employerRoleLabel }
    : baseRoleMeta

  const employerLinks = [
    { href: '/dashboard', label: 'Dashboard', exact: true },
    ...(empPerms.canViewRolesWorkspace
      ? [{ href: '/dashboard/employer/roles', label: 'Roles' }]
      : []),
    { href: '/dashboard/employer/pipeline', label: 'Pipeline' },
    ...(empPerms.canAccessTalentDirectory
      ? [{ href: '/dashboard/employer/search', label: 'Talent Directory' }]
      : []),
    ...(empPerms.canViewCompanyAndTeam
      ? [{ href: '/dashboard/employer/company', label: 'Company & Portal' }]
      : []),
    ...(empPerms.canViewReporting
      ? [{ href: '/dashboard/employer/reporting', label: 'Reporting' }]
      : []),
    { href: '/dashboard/support', label: 'KB & Support' },
  ]

  const canSeeBillingLink = role !== 'employer' || empPerms.canViewBilling

  const navLinks =
    role === 'employer'
      ? employerLinks
      : role === 'candidate'
        ? candidateLinks
        : [
            { href: '/dashboard', label: 'Dashboard', exact: true },
            { href: '/dashboard/support', label: 'KB & Support' },
          ]

  const billingHref =
    role === 'employer'
      ? '/dashboard/employer/membership'
      : '/dashboard/membership'
  const billingLabel = 'Membership & Plan Settings'

  const effectivePath = optimisticPath || pathname
  const isActive = (href: string, exact?: boolean) => {
    if (exact) return effectivePath === href
    if (href === '/dashboard/employer/roles') {
      return (
        effectivePath === '/dashboard/employer/roles' ||
        effectivePath?.startsWith('/dashboard/employer/roles/') ||
        effectivePath === '/dashboard/employer/jobs' ||
        effectivePath?.startsWith('/dashboard/employer/jobs/')
      )
    }
    if (href === '/dashboard/employer/pipeline') {
      return (
        effectivePath === '/dashboard/employer/pipeline' ||
        effectivePath?.startsWith('/dashboard/employer/pipeline/') ||
        effectivePath === '/dashboard/employer/applications' ||
        effectivePath?.startsWith('/dashboard/employer/applications/')
      )
    }
    if (href === '/dashboard/employer/search') {
      return (
        effectivePath === '/dashboard/employer/search' ||
        effectivePath?.startsWith('/dashboard/employer/search/') ||
        effectivePath === '/dashboard/employer/invitations' ||
        effectivePath?.startsWith('/dashboard/employer/invitations/') ||
        effectivePath === '/dashboard/employer/pitches' ||
        effectivePath?.startsWith('/dashboard/employer/pitches/')
      )
    }
    if (href === '/dashboard/employer/reporting') {
      return (
        effectivePath === '/dashboard/employer/reporting' ||
        effectivePath?.startsWith('/dashboard/employer/reporting/')
      )
    }
    if (href === '/dashboard/employer/company') {
      return (
        effectivePath === '/dashboard/employer/company' ||
        effectivePath?.startsWith('/dashboard/employer/company/') ||
        effectivePath === '/dashboard/employer/organization' ||
        effectivePath?.startsWith('/dashboard/employer/organization/')
      )
    }
    return effectivePath === href || effectivePath?.startsWith(`${href}/`)
  }

  const activeNavItem =
    navLinks.find((item) => isActive(item.href, item.exact)) || navLinks[0]
  const [planNameLine, ...planAllowanceParts] = (tierLabel || '').split(' · ')
  const planAllowanceLine = planAllowanceParts.join(' · ')
  const isEmployerWorkspace =
    role === 'employer' || Boolean(effectivePath?.startsWith('/dashboard/employer'))

  return (
    <header className="sticky top-0 z-40 bg-[#0b1220]/95 backdrop-blur-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 md:px-10">
        {/* ROW 1: Logo Left, Centered Tagline (xl+), Desktop Account Dropdown (lg+) OR Mobile Hamburger (< lg) Right */}
        <div className="h-20 sm:h-22 flex items-center justify-between gap-3 relative">
          {/* LEFT: Clickable Full-Size Logo */}
          <div className="flex items-center min-w-0">
            <Link
              href="/dashboard"
              className="flex items-center hover:opacity-90 transition-opacity focus:outline-none"
            >
              <img
                src="/logo.png?v=20261024"
                alt="specialsauce.io Logo"
                className="h-11 sm:h-14 md:h-[62px] w-auto max-w-[220px] sm:max-w-none object-contain"
              />
            </Link>
          </div>

          {/* CENTERED IN AVAILABLE SPACE: Tagline (xl+) */}
          <div className="hidden xl:flex items-center justify-center gap-3 mx-auto px-2 pointer-events-none shrink-0">
            <span className="h-4 w-px bg-slate-700"></span>
            <p className="text-[13px] font-semibold text-slate-400 tracking-[0.08em] uppercase whitespace-nowrap">
              THE WORLD&apos;S FIRST SECURED WORKFORCE ECOSYSTEM™
            </p>
            <span className="h-4 w-px bg-slate-700"></span>
          </div>

          {/* RIGHT (Desktop lg+): Founder Status Toggle + Quick Feedback + Unified Account Dropdown */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {isFounderAdmin && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAdminDrawerOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[13px] font-semibold transition-colors cursor-pointer ${
                    liveBanner?.active
                      ? 'bg-rose-500/15 text-rose-200 border-rose-500/40'
                      : 'bg-[#0f172a] text-slate-200 border-slate-800 hover:border-slate-700 hover:bg-slate-800/70'
                  }`}
                  title="Founder Admin: Publish or clear a global customer outage/status banner"
                >
                  <span>📣</span>
                  <span className="hidden xl:inline">
                    {liveBanner?.active ? 'Banner ON' : 'Status Banner'}
                  </span>
                </button>

                {adminDrawerOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setAdminDrawerOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-96 sm:w-[430px] bg-[#0f172a] rounded-xl border border-slate-800 shadow-lg p-4 z-50 space-y-3 text-left">
                      <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
                        <div>
                          <h4 className="text-[13px] font-semibold uppercase tracking-wider text-slate-100">
                            📣 Global Incident &amp; Outage Banner Control
                          </h4>
                          <p className="text-[13px] text-slate-400">
                            Displays at the base of the top navbar &amp; inside Quick Feedback
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAdminDrawerOpen(false)}
                          className="w-7 h-7 rounded-lg bg-[#0b1220] hover:bg-slate-800 text-slate-400 hover:text-slate-100 text-[13px] font-semibold cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>

                      {/* 1-Click Quick Templates */}
                      <div className="space-y-1.5">
                        <span className="text-[13px] font-semibold text-slate-400 block">
                          1-Click Incident Templates
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAdminSeverity('degraded')
                              setAdminTargetRole('all')
                              setAdminArea('TrueFit Score™ & Dealbreakers')
                              setAdminTitle('Elevated TrueFit Scoring & PDF Builder Latency')
                              setAdminMessage('We are experiencing higher-than-normal latency in our scoring pipeline. TrueFit Score™ checks may take up to 25 seconds. Your retries and credits are 100% preserved.')
                            }}
                            className="px-3 py-1 rounded-full bg-amber-500/12 hover:bg-amber-500/20 text-amber-300 text-[13px] font-medium cursor-pointer transition-colors"
                          >
                            ⚡ TrueFit / PDF Latency
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdminSeverity('degraded')
                              setAdminTargetRole('all')
                              setAdminArea('Stripe Identity Verification')
                              setAdminTitle('Stripe Identity Verification Sync Delay')
                              setAdminMessage('Stripe Identity verification callbacks are taking 1–2 minutes longer than usual. Click Refresh Status on your Dashboard after completing your photo ID check.')
                            }}
                            className="px-3 py-1 rounded-full bg-amber-500/12 hover:bg-amber-500/20 text-amber-300 text-[13px] font-medium cursor-pointer transition-colors"
                          >
                            🪪 Stripe ID Delay
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdminSeverity('info')
                              setAdminTargetRole('all')
                              setAdminArea('General Platform')
                              setAdminTitle('Scheduled Platform Maintenance Window')
                              setAdminMessage('We are performing a brief zero-downtime upgrade. All active vaults, applications, and message threads remain safe.')
                            }}
                            className="px-3 py-1 rounded-full bg-sky-500/12 hover:bg-sky-500/20 text-sky-300 text-[13px] font-medium cursor-pointer transition-colors"
                          >
                            🛠️ Maintenance Notice
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-400 mb-1">
                            Severity Level
                          </label>
                          <select
                            value={adminSeverity}
                            onChange={(e) => setAdminSeverity(e.target.value as any)}
                            className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-2.5 py-2 text-[13px] font-medium text-slate-100"
                          >
                            <option value="info">🔵 Info / Maintenance</option>
                            <option value="degraded">🟠 Degraded Performance</option>
                            <option value="outage">🔴 Major Outage</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[13px] font-medium text-slate-400 mb-1">
                            Target Audience
                          </label>
                          <select
                            value={adminTargetRole}
                            onChange={(e) => setAdminTargetRole(e.target.value as any)}
                            className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-2.5 py-2 text-[13px] font-medium text-slate-100"
                          >
                            <option value="all">All Users (Employers + Professionals)</option>
                            <option value="employer">Employers Only</option>
                            <option value="candidate">Professionals Only</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[13px] font-medium text-slate-400 mb-1">
                          Headline Title
                        </label>
                        <input
                          type="text"
                          value={adminTitle}
                          onChange={(e) => setAdminTitle(e.target.value)}
                          placeholder="e.g. Elevated TrueFit Scoring & PDF Builder Latency"
                          className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-100 placeholder:text-slate-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[13px] font-medium text-slate-400 mb-1">
                          Proactive Customer Message
                        </label>
                        <textarea
                          rows={3}
                          value={adminMessage}
                          onChange={(e) => setAdminMessage(e.target.value)}
                          placeholder="Explain what is happening and reassure users they don't need to open a ticket..."
                          className="w-full rounded-xl border border-slate-800 bg-[#0b1220] p-2.5 text-[13px] font-medium text-slate-100 placeholder:text-slate-500"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          disabled={adminSaving}
                          onClick={() => handleSaveAdminBanner(false)}
                          className="px-3.5 py-2 rounded-xl border border-slate-800 bg-[#0b1220] hover:bg-slate-800 text-slate-300 text-[13px] font-semibold cursor-pointer"
                        >
                          Clear / Turn Off Banner
                        </button>
                        <button
                          type="button"
                          disabled={adminSaving || !adminTitle.trim()}
                          onClick={() => handleSaveAdminBanner(true)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {adminSaving ? 'Publishing...' : 'Publish Live Banner →'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <QuickFeedbackWidget activeBanner={liveBanner} />

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-slate-800 bg-[#0f172a] hover:border-slate-700 hover:bg-slate-800/70 text-slate-100 text-[13px] font-semibold transition-all cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[13px] font-bold uppercase shrink-0 ${
                    isEmployerWorkspace
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {userEmail ? userEmail.charAt(0) : 'U'}
                </span>
                <span className="max-w-[170px] truncate text-slate-200">
                  {userEmail || 'Account'}
                </span>
                <svg
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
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

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#0f172a] border border-slate-800 shadow-lg py-2.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-4 py-3.5 border-b border-slate-800">
                    <div className="space-y-1.5">
                      <p className="text-[13px] font-medium text-slate-400">
                        Signed in as
                      </p>
                      <p className="text-[14px] font-semibold text-slate-100 truncate">
                        {userEmail}
                      </p>
                      {role === 'employer' && (
                        <span
                          data-employer-role-badge={employerAtsRole}
                          className="ss-pill-emerald"
                        >
                          Seat Role: {empRoleMeta.label}
                        </span>
                      )}
                    </div>
                    {tierLabel && canSeeBillingLink && (
                      <div className="mt-3.5 pt-3.5 border-t border-slate-800">
                        <p className="text-[13px] font-medium text-slate-400">
                          Current Plan
                        </p>
                        <Link
                          href={billingHref}
                          onClick={() => {
                            setMenuOpen(false)
                            markNavPending(billingHref)
                          }}
                          className={`mt-1 inline-flex items-center gap-1 text-[14px] font-semibold underline-offset-4 hover:underline transition-colors cursor-pointer ${
                            isEmployerWorkspace
                              ? 'text-emerald-400 hover:text-emerald-300'
                              : 'text-sky-400 hover:text-sky-300'
                          }`}
                        >
                          <span>{planNameLine}</span>
                        </Link>
                        {planAllowanceLine && (
                          <p className="mt-1 text-[13px] font-medium text-slate-400 leading-relaxed">
                            {planAllowanceLine}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="py-1.5 px-2 space-y-0.5">
                    {canSeeBillingLink && (
                      <Link
                        href={billingHref}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold text-slate-200 hover:bg-slate-800/80 hover:text-white transition-colors"
                      >
                        <span>{billingLabel}</span>
                        <span
                          className={`font-semibold ${
                            isEmployerWorkspace ? 'text-emerald-400' : 'text-sky-400'
                          }`}
                        >
                          →
                        </span>
                      </Link>
                    )}

                    <Link
                      href="/dashboard/support?tab=security"
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-colors"
                    >
                      <span>2-Stage Privacy Vault &amp; Security</span>
                    </Link>

                    <Link
                      href="/dashboard/support"
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-slate-300 hover:bg-slate-800/80 hover:text-white transition-colors"
                    >
                      <span>Help Center &amp; Playbooks</span>
                    </Link>
                  </div>

                  {/* Accessibility Options Section */}
                  <div className="py-2.5 px-3 border-t border-slate-800 space-y-1.5">
                    <p className="px-1 text-[13px] font-medium text-slate-400">
                      Accessibility
                    </p>
                    <button
                      type="button"
                      onClick={toggleColorTiles}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-slate-800/70 transition-colors cursor-pointer text-left"
                    >
                      <div>
                        <span className="block text-[13px] font-semibold text-slate-200">
                          Color-Coded Tiles
                        </span>
                        <span className="block text-[13px] text-slate-400">
                          High-contrast widget backgrounds
                        </span>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          colorTilesEnabled
                            ? isEmployerWorkspace
                              ? 'bg-emerald-500'
                              : 'bg-[#0077D4]'
                            : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`toggle-knob inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            colorTilesEnabled ? 'translate-x-4' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleDarkMode}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-slate-800/70 transition-colors cursor-pointer text-left"
                    >
                      <div>
                        <span className="block text-[13px] font-semibold text-slate-200">
                          Dark Mode
                        </span>
                        <span className="block text-[13px] text-slate-400">
                          Midnight slate eye-strain reduction
                        </span>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                          darkModeEnabled
                            ? isEmployerWorkspace
                              ? 'bg-emerald-500'
                              : 'bg-[#0077D4]'
                            : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`toggle-knob inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            darkModeEnabled ? 'translate-x-4' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <div className="pt-1.5 mt-1 border-t border-slate-800 px-2">
                    <button
                      type="button"
                      disabled={isSigningOut}
                      onClick={handleInstantSignOut}
                      className="w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold text-rose-400 hover:bg-rose-500/12 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {isSigningOut ? 'Signing Out...' : 'Sign Out'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT (Mobile & Tablet < lg): ONLY the Square Hamburger Button so nothing is clipped */}
          <div className="flex lg:hidden items-center shrink-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close workspace menu' : 'Open workspace menu'}
              aria-expanded={mobileNavOpen}
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 text-slate-200 transition-colors cursor-pointer"
            >
              {mobileNavOpen ? (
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

        {/* ROW 2 (Desktop lg+): Horizontal Workspace Navigation Tabs */}
        <div className="hidden lg:flex items-center justify-between gap-4 border-t border-slate-800">
          <nav className="flex items-center gap-1.5 min-w-0">
            {navLinks.map((item) => {
              const active = isActive(item.href, item.exact)
              const activeClasses = isEmployerWorkspace
                ? 'text-emerald-300 border-b-2 border-emerald-400 bg-emerald-500/8'
                : 'text-sky-300 border-b-2 border-sky-400 bg-sky-500/8'
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => markNavPending(item.href)}
                  className={`px-3.5 py-2.5 text-[13px] font-semibold whitespace-nowrap transition-all border-b-2 -mb-px ${
                    active
                      ? activeClasses
                      : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </div>

        {/* ROW 2 (Mobile & Tablet < lg): Subtle Active Page Indicator Bar */}
        <div className="flex lg:hidden items-center justify-between py-2.5 border-t border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isEmployerWorkspace ? 'bg-emerald-400' : 'bg-sky-400'
              }`}
            ></span>
            <span className="text-[13px] font-semibold text-slate-100 truncate">
              {activeNavItem?.label || 'Workspace'}
            </span>
          </div>
          {tierLabel && (
            <span
              className={`text-[13px] font-medium truncate max-w-[200px] ${
                isEmployerWorkspace ? 'text-emerald-300' : 'text-sky-300'
              }`}
            >
              {planNameLine}
            </span>
          )}
        </div>

        {/* COLLAPSIBLE MOBILE / TABLET UNIFIED WORKSPACE & ACCOUNT DRAWER (< lg) */}
        {mobileNavOpen && (
          <div className="lg:hidden border-t border-slate-800 py-4 pb-6 max-h-[calc(100dvh-6.25rem)] overflow-y-auto overscroll-contain space-y-4 animate-in fade-in slide-in-from-top-2 duration-150">
            {/* Section 1: Workspace Navigation Tabs */}
            <div className="space-y-2">
              <p className="px-1 text-[13px] font-medium text-slate-400">
                Workspace Navigation
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {navLinks.map((item) => {
                  const active = isActive(item.href, item.exact)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        setMobileNavOpen(false)
                        markNavPending(item.href)
                      }}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-colors ${
                        active
                          ? isEmployerWorkspace
                            ? 'bg-emerald-500/15 text-emerald-300 ss-rail-emerald border border-slate-800'
                            : 'bg-sky-500/15 text-sky-300 ss-rail-sky border border-slate-800'
                          : 'bg-[#0f172a] text-slate-300 hover:bg-slate-800 border border-slate-800'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span className="text-[13px] opacity-75">→</span>
                    </Link>
                  )
                })}
              </div>
            </div>

            {/* Section 2: Account, Plan & Security Settings */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="px-3.5 py-3.5 rounded-xl bg-[#0f172a] border border-slate-800">
                <div className="min-w-0 space-y-1">
                  <p className="text-[13px] font-medium text-slate-400">
                    Signed in as
                  </p>
                  <p className="text-[14px] font-semibold text-slate-100 truncate">
                    {userEmail}
                  </p>
                </div>
                {tierLabel && canSeeBillingLink && (
                  <div className="mt-3 pt-3 border-t border-slate-800">
                    <p className="text-[13px] font-medium text-slate-400">
                      Current Plan
                    </p>
                    <Link
                      href={billingHref}
                      onClick={() => {
                        setMobileNavOpen(false)
                        markNavPending(billingHref)
                      }}
                      className={`mt-1 inline-flex items-center gap-1 text-[14px] font-semibold underline-offset-4 hover:underline transition-colors cursor-pointer ${
                        isEmployerWorkspace
                          ? 'text-emerald-400 hover:text-emerald-300'
                          : 'text-sky-400 hover:text-sky-300'
                      }`}
                    >
                      <span>{planNameLine}</span>
                    </Link>
                    {planAllowanceLine && (
                      <p className="mt-1 text-[13px] font-medium text-slate-400 leading-relaxed">
                        {planAllowanceLine}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {canSeeBillingLink && (
                  <Link
                    href={billingHref}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-800 text-[13px] font-semibold hover:bg-slate-800 transition-colors ${
                      isEmployerWorkspace ? 'text-emerald-400' : 'text-sky-400'
                    }`}
                  >
                    <span>{billingLabel}</span>
                    <span>→</span>
                  </Link>
                )}
                <Link
                  href="/dashboard/support?tab=security"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-800 text-[13px] font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  <span>2-Stage Privacy Vault &amp; Security</span>
                  <span>→</span>
                </Link>
              </div>
            </div>

            {/* Section 3: Accessibility & Theme Toggles */}
            <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={toggleColorTiles}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#0f172a] border border-slate-800 text-left cursor-pointer"
              >
                <span className="text-[13px] font-semibold text-slate-200">Color Tiles</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    colorTilesEnabled
                      ? isEmployerWorkspace
                        ? 'bg-emerald-500'
                        : 'bg-[#0077D4]'
                      : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`toggle-knob inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      colorTilesEnabled ? 'translate-x-4' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#0f172a] border border-slate-800 text-left cursor-pointer"
              >
                <span className="text-[13px] font-semibold text-slate-200">Dark Mode</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    darkModeEnabled
                      ? isEmployerWorkspace
                        ? 'bg-emerald-500'
                        : 'bg-[#0077D4]'
                      : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`toggle-knob inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      darkModeEnabled ? 'translate-x-4' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* Section 4: Feedback & Sign Out */}
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
              <QuickFeedbackWidget activeBanner={liveBanner} />
              <button
                type="button"
                disabled={isSigningOut}
                onClick={handleInstantSignOut}
                className="px-4 py-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-[13px] font-semibold text-rose-300 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isSigningOut ? 'Signing Out...' : 'Sign Out →'}
              </button>
            </div>
          </div>
        )}
      </div>
      {/* FLUSH BASE-OF-NAVBAR PROACTIVE INCIDENT & OUTAGE BANNER */}
      {liveBanner?.active &&
        dismissedBannerRef !== (liveBanner.incident_ref || liveBanner.title) && (
          <div
            role="status"
            aria-live="polite"
            className={`border-t px-4 sm:px-6 md:px-10 py-2.5 transition-all ${
              liveBanner.severity === 'outage'
                ? 'bg-rose-950/90 text-rose-100 border-rose-500/40'
                : liveBanner.severity === 'degraded'
                ? 'bg-amber-950/90 text-amber-100 border-amber-500/40'
                : 'bg-sky-950/90 text-sky-100 border-sky-500/40'
            }`}
          >
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px]">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <span
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full font-semibold text-[13px] ${
                    liveBanner.severity === 'outage'
                      ? 'bg-rose-500/20 text-rose-200'
                      : liveBanner.severity === 'degraded'
                      ? 'bg-amber-400/20 text-amber-200'
                      : 'bg-sky-400/20 text-sky-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      liveBanner.severity === 'outage'
                        ? 'bg-rose-400'
                        : liveBanner.severity === 'degraded'
                        ? 'bg-amber-300'
                        : 'bg-sky-300'
                    }`}
                  />
                  {liveBanner.severity === 'outage'
                    ? 'Service Disruption'
                    : liveBanner.severity === 'degraded'
                    ? 'Service Advisory'
                    : 'Maintenance Notice'}
                </span>

                <div className="leading-snug">
                  <strong className="font-semibold text-white mr-1.5">
                    {liveBanner.title}:
                  </strong>
                  <span className="opacity-95">{liveBanner.message}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <Link
                  href="/dashboard/support"
                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-medium text-[13px] transition-colors whitespace-nowrap"
                >
                  Status &amp; Updates →
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedBannerRef(
                      liveBanner.incident_ref || liveBanner.title
                    )
                  }
                  title="Dismiss notice for this session"
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center text-[13px] font-semibold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}
    </header>
  )
}
