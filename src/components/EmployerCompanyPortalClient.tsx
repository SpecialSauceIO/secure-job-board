'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  saveCompanyPortalSettingsAction,
  saveTeamSeatsAndRoleMatrixAction,
} from '@/app/dashboard/employer-ats-actions'
import {
  inviteOrganizationSeat,
  removeOrganizationSeat,
} from '@/app/dashboard/actions'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import {
  CompanyPortalConfig,
  TeamSeatRolePreset,
  sanitizePortalSlug,
} from '@/lib/employer-ats'
import {
  EmployerAtsRole,
  EMPLOYER_ATS_ROLES,
  getEmployerRoleMeta,
  getEmployerRolePermissions,
  mapCapabilitiesToLegacyPermissions,
  normalizeEmployerAtsRole,
  type EmployerRbacPolicyVault,
  type EmployerSeatCapabilities,
} from '@/lib/employer-rbac'
import EmployerTeamSeatsPanel, { SeatMemberItem } from '@/components/EmployerTeamSeatsPanel'
import EmployerOrganizationForm from '@/components/EmployerOrganizationForm'
import ContextualAlert from '@/components/ContextualAlert'
import {
  isBasicEmailSyntaxValid,
  isInstantBlockedEmployerDomain,
} from '@/lib/employer-domain-client'

type CompanyAccordionKey = 'portal' | 'seats' | 'verification' | 'support'

export default function EmployerCompanyPortalClient({
  organizationId = '',
  orgName,
  domain,
  logoUrl: initialLogoUrl,
  isOrgVerified,
  isDomainVerified,
  hasEntityVerified,
  isAdminIdVerified,
  einDisplay,
  incorporationState,
  tier,
  tierLabel,
  maxSeats,
  initialConfig,
  initialSeats,
  activeRolesForMatrix = [],
  viewerAtsRole = 'admin',
  viewerCapabilities,
  initialRbacVault,
  userEmail,
  cleanOrgForVerificationForm,
  initialSection,
}: {
  organizationId?: string
  orgName: string
  domain: string
  logoUrl: string | null
  isOrgVerified: boolean
  isDomainVerified: boolean
  hasEntityVerified: boolean
  isAdminIdVerified: boolean
  einDisplay: string
  incorporationState: string
  tier: 'free' | 'employer_base' | 'starter' | 'growth' | 'enterprise'
  tierLabel: string
  maxSeats: number
  initialConfig: CompanyPortalConfig
  initialSeats: SeatMemberItem[]
  activeRolesForMatrix?: Array<{
    id: string
    title: string
    assignedHiringManagers: string[]
    assignedInterviewers: string[]
  }>
  viewerAtsRole?: EmployerAtsRole
  viewerCapabilities?: EmployerSeatCapabilities
  initialRbacVault?: EmployerRbacPolicyVault
  userEmail: string
  cleanOrgForVerificationForm: any
  initialSection?: CompanyAccordionKey | null
}) {
  const router = useRouter()
  const viewerPerms = viewerCapabilities
    ? mapCapabilitiesToLegacyPermissions(viewerCapabilities, viewerAtsRole)
    : getEmployerRolePermissions(viewerAtsRole)
  const canManageWorkspace = viewerPerms.canManageCompanyAndTeam
  const verifiedChecksCount =
    (isDomainVerified ? 1 : 0) + (hasEntityVerified ? 1 : 0) + (isAdminIdVerified ? 1 : 0)
  const isFullyVerified = isOrgVerified && verifiedChecksCount === 3

  // Unified exclusive single-open sticky-safe accordion state
  const {
    openKey: openSection,
    toggleKey: toggleSection,
    openOnly: openSectionOnly,
    registerPanelRef,
    registerHeaderRef,
  } = useExclusiveStickyAccordion<CompanyAccordionKey>({
    initialOpenKey: () => {
      if (initialSection) return initialSection
      return isOrgVerified ? 'portal' : 'verification'
    },
  })

  // Section 1: Company Profile & Public Careers Portal
  const [slug, setSlug] = useState(initialConfig.slug)
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl || '')
  const [overview, setOverview] = useState(initialConfig.overview)
  const [websiteUrl, setWebsiteUrl] = useState(initialConfig.websiteUrl || '')
  const [location, setLocation] = useState(initialConfig.location)
  const [industry, setIndustry] = useState(initialConfig.industry)
  const [copiedPortal, setCopiedPortal] = useState(false)

  // Section 2: Team Seats & Role Assignment Matrix
  const [seats, setSeats] = useState<SeatMemberItem[]>(initialSeats)
  const [inviteName, setInviteName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<EmployerAtsRole>('hiring_manager')
  const [inviteRoleIds, setInviteRoleIds] = useState<string[]>([])
  const [invitingSeat, setInvitingSeat] = useState(false)
  const [removingSeatId, setRemovingSeatId] = useState<string | null>(null)
  const [savingMatrix, setSavingMatrix] = useState(false)
  const [jobAssignmentsByEmail, setJobAssignmentsByEmail] = useState<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {}
    for (const seat of initialSeats) {
      const key = seat.email.toLowerCase()
      const assignedIds: string[] = []
      for (const r of activeRolesForMatrix) {
        if (
          r.assignedHiringManagers.includes(key) ||
          r.assignedInterviewers.includes(key)
        ) {
          assignedIds.push(r.id)
        }
      }
      map[key] = assignedIds
    }
    return map
  })
  const [seatMap, setSeatMap] = useState<
    Record<string, { rolePreset: TeamSeatRolePreset; atsRole: EmployerAtsRole; name: string; bookingUrl: string }>
  >(() => {
    const out: Record<
      string,
      { rolePreset: TeamSeatRolePreset; atsRole: EmployerAtsRole; name: string; bookingUrl: string }
    > = {}
    for (const seat of initialSeats) {
      const key = seat.email.toLowerCase()
      const saved = initialConfig.seatSettings[key]
      const resolvedAtsRole: EmployerAtsRole =
        seat.role === 'owner'
          ? 'admin'
          : saved?.atsRole ||
            seat.atsRole ||
            normalizeEmployerAtsRole(saved?.rolePreset || seat.role, 'recruiter')
      out[key] = {
        rolePreset:
          resolvedAtsRole === 'admin'
            ? 'owner_full'
            : resolvedAtsRole === 'interviewer'
            ? 'interviewer'
            : 'hr_admin',
        atsRole: resolvedAtsRole,
        name: saved?.name || seat.name || '',
        bookingUrl: saved?.bookingUrl || '',
      }
    }
    return out
  })

  // Section 3: Verification details toggle (only when already verified)
  const [showVerificationEditor, setShowVerificationEditor] = useState(!isOrgVerified)

  const [saving, setSaving] = useState(false)
  const [portalFeedback, setPortalFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [inviteEmailError, setInviteEmailError] = useState<string | null>(null)
  const [inviteFeedback, setInviteFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [matrixFeedback, setMatrixFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const validateInviteEmailClient = (raw: string): string | null => {
    const trimmed = raw.trim().toLowerCase()
    if (!trimmed) return null
    if (!isBasicEmailSyntaxValid(trimmed)) {
      return 'Please enter a valid business email address (e.g., colleague@company.com or recruiter@agency.com).'
    }
    if (isInstantBlockedEmployerDomain(trimmed)) {
      return 'All team and consultant seats require a verified business email domain (e.g., colleague@company.com or recruiter@agency.com). Personal webmail, residential ISP, and disposable domains are not accepted—if bringing in an independent contractor without a business domain, invite a temporary alias on your company domain instead.'
    }
    return null
  }

  const normalizedSlugPreview = sanitizePortalSlug(slug) || initialConfig.slug
  const seatsUsed = seats.length
  const isPaidWorkspace = tier !== 'free'
  const isUnlimitedSeats = isPaidWorkspace || maxSeats >= 999
  const canAddMoreSeats = isPaidWorkspace && seatsUsed < Math.max(maxSeats, 999)
  const bookedSeatsCount = seats.filter((s) =>
    Boolean(seatMap[s.email.toLowerCase()]?.bookingUrl?.trim())
  ).length

  const handleCopyPortalUrl = async () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
    const fullUrl = `${origin}/careers/${encodeURIComponent(normalizedSlugPreview)}`
    await navigator.clipboard.writeText(fullUrl).catch(() => {})
    setCopiedPortal(true)
    setTimeout(() => setCopiedPortal(false), 2500)
  }

  const handleSavePortalAndSeats = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setSaving(true)
    setPortalFeedback(null)
    try {
      const res = await saveCompanyPortalSettingsAction({
        slug,
        overview,
        websiteUrl,
        logoUrl,
        location,
        industry,
        seatSettings: seatMap,
      })
      if (!res.ok) {
        setPortalFeedback({ type: 'err', text: res.error || 'Could not save settings.' })
      } else {
        if (res.config?.slug) setSlug(res.config.slug)
        setPortalFeedback({
          type: 'ok',
          text: 'Company & Portal settings saved.',
        })
      }
    } catch {
      setPortalFeedback({ type: 'err', text: 'Network error saving company settings.' })
    } finally {
      setSaving(false)
    }
  }

  const handleInviteSeat = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanEmail = inviteEmail.trim().toLowerCase()
    const cleanName = inviteName.trim().slice(0, 80)
    if (!cleanEmail) return
    const clientErr = validateInviteEmailClient(cleanEmail)
    if (clientErr) {
      setInviteEmailError(clientErr)
      setInviteFeedback(null)
      return
    }
    setInviteEmailError(null)
    setInvitingSeat(true)
    setInviteFeedback(null)
    const fd = new FormData()
    fd.append('email', cleanEmail)
    fd.append('seat_name', cleanName)
    fd.append('seat_role', inviteRole)
    const res = await inviteOrganizationSeat(fd)
    if (res?.error) {
      setInviteFeedback({ type: 'err', text: res.error })
    } else if (res?.success && res.seats) {
      const nextSeatPreset: TeamSeatRolePreset =
        inviteRole === 'admin'
          ? 'owner_full'
          : inviteRole === 'interviewer'
          ? 'interviewer'
          : 'hr_admin'
      const nextSeatMap = {
        ...seatMap,
        [cleanEmail]: {
          rolePreset: nextSeatPreset,
          atsRole: inviteRole,
          name: cleanName || seatMap[cleanEmail]?.name || '',
          bookingUrl: seatMap[cleanEmail]?.bookingUrl || '',
        },
      }
      const nextAssignments = {
        ...jobAssignmentsByEmail,
        [cleanEmail]:
          inviteRole === 'hiring_manager' || inviteRole === 'interviewer'
            ? [...inviteRoleIds]
            : [],
      }
      setSeats(res.seats)
      setSeatMap(nextSeatMap)
      setJobAssignmentsByEmail(nextAssignments)
      if (
        cleanName ||
        ((inviteRole === 'hiring_manager' || inviteRole === 'interviewer') &&
          inviteRoleIds.length > 0)
      ) {
        await saveTeamSeatsAndRoleMatrixAction({
          seatSettings: nextSeatMap,
          jobAssignmentsByEmail: nextAssignments,
        })
      }
      setInviteName('')
      setInviteEmail('')
      setInviteRoleIds([])
      setInviteFeedback({ type: 'ok', text: res.message || 'Teammate invited to your workspace.' })
      router.refresh()
    }
    setInvitingSeat(false)
  }

  const handleSaveTeamMatrix = async () => {
    setSavingMatrix(true)
    setMatrixFeedback(null)
    try {
      const res = await saveTeamSeatsAndRoleMatrixAction({
        seatSettings: seatMap,
        jobAssignmentsByEmail,
      })
      if (!res.ok) {
        setMatrixFeedback({ type: 'err', text: res.error || 'Could not save team matrix.' })
      } else {
        setMatrixFeedback({
          type: 'ok',
          text: 'Team seat roles, booking links, and per-role assignments saved.',
        })
        router.refresh()
      }
    } catch {
      setMatrixFeedback({ type: 'err', text: 'Network error saving team assignments.' })
    } finally {
      setSavingMatrix(false)
    }
  }

  const handleRemoveSeat = async (seatId: string, email: string) => {
    const cleanKey = email.trim().toLowerCase()
    setRemovingSeatId(seatId)
    setMatrixFeedback(null)
    const res = await removeOrganizationSeat(seatId, email)
    if (res?.error) {
      setMatrixFeedback({ type: 'err', text: res.error })
    } else if (res?.success && res.seats) {
      setSeats(res.seats)
      setSeatMap((prev) => {
        const next = { ...prev }
        delete next[cleanKey]
        return next
      })
      setJobAssignmentsByEmail((prev) => {
        const next = { ...prev }
        delete next[cleanKey]
        return next
      })
      setMatrixFeedback({ type: 'ok', text: `Removed ${email} and cleared their role assignments.` })
      router.refresh()
    }
    setRemovingSeatId(null)
  }

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Company &amp; Portal
            </h1>
            {isOrgVerified ? (
              <span className="ss-pill-emerald inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {domain || 'Verified Employer'}
              </span>
            ) : (
              <span className="ss-pill-amber inline-flex items-center gap-1.5">
                Verification Needed
              </span>
            )}
          </div>
          <p className="text-[15px] text-slate-400 mt-1.5">
            Manage your public Company Careers Portal, team booking links, and verification in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyPortalUrl}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition cursor-pointer"
          >
            {copiedPortal ? '✓ Copied Portal URL' : 'Copy Portal URL'}
          </button>
          <a
            href={`/careers/${encodeURIComponent(normalizedSlugPreview)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 px-4 py-2 text-[13px] font-semibold text-emerald-300 transition"
          >
            Open Live Portal ↗
          </a>
        </div>
      </header>

      {!canManageWorkspace && (
        <div
          data-company-readonly-banner="true"
          className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber px-4 py-3 text-[13px] font-medium text-amber-200"
        >
          View-Only Roster &amp; Portal Access ({getEmployerRoleMeta(viewerAtsRole).label}): Workspace Admins manage company settings, verification, and team seats.
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: Company Profile & Public Careers Portal                    */}
      {/* ===================================================================== */}
      <section
        ref={registerPanelRef('portal')}
        data-accordion-section="portal"
        data-open={openSection === 'portal' ? 'true' : 'false'}
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden ${
          openSection === 'portal' ? 'ss-rail-emerald' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('portal')}
          data-accordion-trigger="portal"
          aria-expanded={openSection === 'portal'}
          onClick={() => toggleSection('portal')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/60 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3.5">
            <span className="h-8 w-8 rounded-lg border border-slate-800 bg-[#0b1220] text-emerald-300 font-mono text-[13px] font-semibold flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Company Profile &amp; Public Careers Portal
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">
                {orgName} · <span className="font-mono text-emerald-300">/careers/{normalizedSlugPreview}</span>
                {location ? ` · ${location}` : ''}
              </p>
            </div>
          </div>
          <span
            data-accordion-label="portal"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'portal'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                : 'border-slate-800 bg-[#0f172a] text-slate-300'
            }`}
          >
            <span>{openSection === 'portal' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'portal' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'portal' && (
          <form
            onSubmit={handleSavePortalAndSeats}
            className="px-5 pb-5 pt-4 border-t border-slate-800 space-y-4"
          >
            <p className="text-[13px] text-slate-400 leading-relaxed">
              <strong className="text-slate-200">Public Branded roles</strong> appear automatically on{' '}
              <span className="font-mono text-emerald-300">/careers/{normalizedSlugPreview}</span> under your company name.{' '}
              <strong className="text-slate-200">Confidential roles</strong> stay hidden from this page and use the 2-Stage Privacy Handshake.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Custom Careers Slug
                </label>
                <div className="flex items-center rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 focus-within:border-emerald-500">
                  <span className="text-[13px] font-mono text-slate-500 shrink-0">/careers/</span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="apex-cloud-systems"
                    className="w-full bg-transparent font-mono text-[13px] text-white focus:outline-none ml-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Company Website URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://company.com"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Company Logo URL (HTTPS, Optional)
                </label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://company.com/logo.png"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Headquarters / Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Austin, TX · Remote-First"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Primary Industry
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Technology, Software & SaaS"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Plain-English Company Overview
                </label>
                <textarea
                  rows={3}
                  maxLength={420}
                  value={overview}
                  onChange={(e) => setOverview(e.target.value)}
                  placeholder={`Share what ${orgName} builds and what makes your team great to work with...`}
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {portalFeedback && (
              <ContextualAlert
                type={portalFeedback.type === 'ok' ? 'success' : 'error'}
                text={portalFeedback.text}
                data-alert-scope="company-portal"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => openSectionOnly('seats')}
                className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                Continue to Team Seats →
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Portal Profile'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2: Team Seats & Interview Booking Links                       */}
      {/* ===================================================================== */}
      <section
        ref={registerPanelRef('seats')}
        data-accordion-section="seats"
        data-open={openSection === 'seats' ? 'true' : 'false'}
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden ${
          openSection === 'seats' ? 'ss-rail-emerald' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('seats')}
          data-accordion-trigger="seats"
          aria-expanded={openSection === 'seats'}
          onClick={() => toggleSection('seats')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/60 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3.5">
            <span className="h-8 w-8 rounded-lg border border-slate-800 bg-[#0b1220] text-emerald-300 font-mono text-[13px] font-semibold flex items-center justify-center shrink-0">
              2
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Team Seats &amp; Interview Booking Links
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">
                {seatsUsed} / {isUnlimitedSeats ? 'Unlimited' : maxSeats} Seats ({tierLabel}) · {bookedSeatsCount} calendar{' '}
                {bookedSeatsCount === 1 ? 'link' : 'links'} configured
              </p>
            </div>
          </div>
          <span
            data-accordion-label="seats"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'seats'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                : 'border-slate-800 bg-[#0f172a] text-slate-300'
            }`}
          >
            <span>{openSection === 'seats' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'seats' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'seats' && (
          <div className="px-5 pb-5 pt-4 border-t border-slate-800 space-y-4">
            {/* 4-Role ATS Permission Summary — Cohesive Hairline-Divided Strip */}
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 overflow-hidden">
              {EMPLOYER_ATS_ROLES.map((r) => (
                <div key={r.id} className="p-4 space-y-1.5">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${r.badgeClass}`}>
                    {r.label}
                  </span>
                  <p className="text-[13px] text-slate-400 leading-relaxed">{r.summary}</p>
                </div>
              ))}
            </div>

            {/* Inline Invite Teammate Row + Optional Pre-Assign Active Roles */}
            {isPaidWorkspace && canManageWorkspace ? (
              <form
                onSubmit={handleInviteSeat}
                className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3"
              >
                <div
                  data-invite-seat-bar="true"
                  className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_200px_156px] items-center gap-3"
                >
                  <input
                    type="text"
                    aria-label="Teammate Name"
                    data-invite-seat-name="true"
                    maxLength={80}
                    disabled={!canAddMoreSeats || invitingSeat}
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Teammate full name (e.g. Jordan Lee)"
                    className="h-10 w-full rounded-xl border border-slate-800 bg-[#020617] px-3.5 text-[13px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                  />
                  <input
                    type="email"
                    required
                    data-invite-seat-email="true"
                    disabled={!canAddMoreSeats || invitingSeat}
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value)
                      if (inviteEmailError) setInviteEmailError(null)
                    }}
                    onBlur={() => setInviteEmailError(validateInviteEmailClient(inviteEmail))}
                    placeholder="colleague@company.com or recruiter@agency.com"
                    className={`h-10 w-full rounded-xl border bg-[#020617] px-3.5 text-[13px] text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-50 ${
                      inviteEmailError
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-slate-800 focus:border-emerald-500'
                    }`}
                  />
                  <select
                    aria-label="Seat Role"
                    data-invite-seat-role="true"
                    disabled={!canAddMoreSeats || invitingSeat}
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as EmployerAtsRole)}
                    className="h-10 w-full rounded-xl border border-slate-800 bg-[#020617] px-3 text-[13px] font-medium text-white focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                  >
                    {EMPLOYER_ATS_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    data-invite-seat-submit="true"
                    disabled={!canAddMoreSeats || invitingSeat}
                    className="h-10 w-full inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 text-[13px] font-semibold text-white cursor-pointer transition"
                  >
                    {invitingSeat ? 'Inviting...' : canAddMoreSeats ? '+ Invite Seat' : 'Seat Limit Full'}
                  </button>
                </div>

                {inviteEmailError && (
                  <ContextualAlert
                    type="error"
                    text={inviteEmailError}
                    variant="tinted"
                    data-alert-scope="company-seats-invite-client"
                  />
                )}

                {inviteFeedback && (
                  <ContextualAlert
                    type={inviteFeedback.type === 'ok' ? 'success' : 'error'}
                    text={inviteFeedback.text}
                    variant="tinted"
                    data-alert-scope="company-seats-invite"
                  />
                )}

                <p className="text-[12.5px] leading-relaxed text-slate-400">
                  External recruiters and consultants must use a verified business email domain (or a temporary alias on your company domain). Each email address links to one Employer Workspace at a time.
                </p>

                {(inviteRole === 'hiring_manager' || inviteRole === 'interviewer') &&
                  activeRolesForMatrix.length > 0 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <p className="text-[13px] font-semibold text-slate-400">
                        Optional: Pre-Assign Active Roles on Invite
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {activeRolesForMatrix.map((roleItem) => {
                          const picked = inviteRoleIds.includes(roleItem.id)
                          return (
                            <button
                              key={`inv-role-${roleItem.id}`}
                              type="button"
                              onClick={() =>
                                setInviteRoleIds((prev) =>
                                  prev.includes(roleItem.id)
                                    ? prev.filter((id) => id !== roleItem.id)
                                    : [...prev, roleItem.id]
                                )
                              }
                              className={`rounded-full px-3 py-1 text-[13px] font-medium transition cursor-pointer ${
                                picked
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-[#0b1220] text-slate-300 hover:text-white'
                              }`}
                            >
                              {picked ? '✓ ' : '+ '}
                              {roleItem.title}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
              </form>
            ) : !isPaidWorkspace ? (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[13px] text-slate-300">
                  Your free workspace test-drive includes 1 admin seat. Activate your $99/mo Employer Workspace to invite unlimited interviewers, hiring managers, and recruiters at $0/user.
                </p>
                <Link
                  href="/dashboard/employer/membership"
                  className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition"
                >
                  View Plans →
                </Link>
              </div>
            ) : null}

            {/* Unified Team Seats & Role Assignment Matrix */}
            <div data-team-seats-matrix="true" className="space-y-3">
              {seats.map((seat) => {
                const key = seat.email.toLowerCase()
                const fallbackRole: EmployerAtsRole =
                  seat.role === 'owner'
                    ? 'admin'
                    : seat.atsRole || normalizeEmployerAtsRole(seat.role, 'recruiter')
                const cfg = seatMap[key] || {
                  rolePreset:
                    fallbackRole === 'admin'
                      ? 'owner_full'
                      : fallbackRole === 'interviewer'
                      ? 'interviewer'
                      : 'hr_admin',
                  atsRole: fallbackRole,
                  name: seat.name || '',
                  bookingUrl: '',
                }
                const effectiveRole: EmployerAtsRole = seat.role === 'owner' ? 'admin' : cfg.atsRole
                const memberAssignedIds = jobAssignmentsByEmail[key] || []
                const isRoleScopedSeat =
                  effectiveRole === 'hiring_manager' || effectiveRole === 'interviewer'

                return (
                  <div
                    key={seat.id}
                    data-seat-row-email={key}
                    className={`rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3 ${
                      seat.role === 'owner' ? 'ss-rail-emerald' : ''
                    }`}
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_200px_minmax(0,1.35fr)_148px] lg:items-start gap-3">
                      {/* Column 1: Teammate Name (h-10 top rail) + Email/Status sub-row */}
                      <div className="min-w-0">
                        {canManageWorkspace ? (
                          <input
                            type="text"
                            aria-label={`Teammate name for ${seat.email}`}
                            data-seat-name-input={key}
                            maxLength={80}
                            value={cfg.name}
                            onChange={(e) =>
                              setSeatMap((prev) => ({
                                ...prev,
                                [key]: { ...cfg, name: e.target.value },
                              }))
                            }
                            placeholder="Add teammate name (e.g. Jordan Lee)"
                            className="h-10 w-full rounded-xl border border-slate-800 bg-[#020617] px-3.5 text-[15px] font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                          />
                        ) : (
                          <div className="h-10 w-full flex items-center rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 text-[15px] font-semibold text-white truncate">
                            {cfg.name || seat.email}
                          </div>
                        )}
                        <div
                          data-seat-meta-subrow={key}
                          className="mt-1.5 flex flex-wrap items-center gap-2 pl-1"
                        >
                          <p className="text-[13px] text-slate-400 truncate">{seat.email}</p>
                          <span
                            className={
                              seat.role === 'owner'
                                ? 'ss-pill-emerald'
                                : seat.status === 'active'
                                ? 'ss-pill-sky'
                                : 'ss-pill-amber'
                            }
                          >
                            {seat.role === 'owner'
                              ? 'Workspace Owner'
                              : seat.status === 'active'
                              ? 'Active'
                              : 'Invited'}
                          </span>
                        </div>
                      </div>

                      {/* Column 2: Seat Role Dropdown (h-10 top rail) */}
                      <div>
                        <select
                          aria-label={`ATS role for ${seat.email}`}
                          data-seat-role-select={key}
                          disabled={!canManageWorkspace || seat.role === 'owner'}
                          value={effectiveRole}
                          onChange={(e) => {
                            const nextAtsRole = e.target.value as EmployerAtsRole
                            const nextPreset: TeamSeatRolePreset =
                              nextAtsRole === 'admin'
                                ? 'owner_full'
                                : nextAtsRole === 'interviewer'
                                ? 'interviewer'
                                : 'hr_admin'
                            setSeatMap((prev) => ({
                              ...prev,
                              [key]: {
                                ...cfg,
                                atsRole: nextAtsRole,
                                rolePreset: nextPreset,
                              },
                            }))
                          }}
                          className="h-10 w-full rounded-xl border border-slate-800 bg-[#020617] px-3 text-[13px] font-medium text-white focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                        >
                          {EMPLOYER_ATS_ROLES.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Column 3: Booking URL Input (h-10 top rail) */}
                      <div>
                        <input
                          type="url"
                          data-seat-booking-input={key}
                          disabled={!canManageWorkspace}
                          value={cfg.bookingUrl}
                          onChange={(e) =>
                            setSeatMap((prev) => ({
                              ...prev,
                              [key]: { ...cfg, bookingUrl: e.target.value },
                            }))
                          }
                          placeholder="https://calendly.com/your-name"
                          className="h-10 w-full rounded-xl border border-slate-800 bg-[#020617] px-3.5 text-[13px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                        />
                      </div>

                      {/* Column 4: Row Action / Primary Owner Badge (h-10 top rail) */}
                      <div>
                        {seat.role !== 'owner' && canManageWorkspace ? (
                          <button
                            type="button"
                            data-remove-seat-btn={key}
                            disabled={removingSeatId === seat.id}
                            onClick={() => handleRemoveSeat(seat.id, seat.email)}
                            className="h-10 w-full inline-flex items-center justify-center rounded-xl bg-rose-500/12 hover:bg-rose-500/20 px-3 text-[13px] font-semibold text-rose-300 disabled:opacity-50 cursor-pointer transition"
                          >
                            {removingSeatId === seat.id ? 'Removing...' : 'Remove Seat'}
                          </button>
                        ) : seat.role === 'owner' ? (
                          <span
                            data-primary-owner-badge={key}
                            className="h-10 w-full inline-flex items-center justify-center rounded-xl bg-emerald-500/12 px-3 text-[13px] font-semibold text-emerald-300"
                          >
                            Primary Owner
                          </span>
                        ) : (
                          <span className="h-10 w-full inline-flex items-center justify-center rounded-xl border border-slate-800 bg-[#0b1220] px-3 text-[13px] font-medium text-slate-400">
                            {getEmployerRoleMeta(effectiveRole).shortLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Per-Role Assignment Matrix Row */}
                    <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold text-slate-400 mr-1">
                          Role Access:
                        </span>
                        {!isRoleScopedSeat ? (
                          <span className="ss-pill-emerald">
                            All Active Roles (Workspace-Wide Access)
                          </span>
                        ) : activeRolesForMatrix.length === 0 ? (
                          <span className="text-[13px] text-slate-500">
                            No active open roles yet.
                          </span>
                        ) : (
                          activeRolesForMatrix.map((roleItem) => {
                            const isAssigned = memberAssignedIds.includes(roleItem.id)
                            return (
                              <button
                                key={`${key}-job-${roleItem.id}`}
                                type="button"
                                data-matrix-role-chip={`${key}:${roleItem.id}`}
                                data-assigned={isAssigned ? 'true' : 'false'}
                                disabled={!canManageWorkspace}
                                onClick={() => {
                                  if (!canManageWorkspace) return
                                  setJobAssignmentsByEmail((prev) => {
                                    const cur = prev[key] || []
                                    const next = cur.includes(roleItem.id)
                                      ? cur.filter((id) => id !== roleItem.id)
                                      : [...cur, roleItem.id]
                                    return { ...prev, [key]: next }
                                  })
                                }}
                                className={`rounded-full px-3 py-1 text-[13px] font-medium transition ${
                                  isAssigned
                                    ? effectiveRole === 'hiring_manager'
                                      ? 'bg-amber-500/15 text-amber-300'
                                      : 'bg-sky-500/15 text-sky-300'
                                    : 'bg-[#0b1220] text-slate-400 hover:text-slate-200'
                                } ${canManageWorkspace ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                              >
                                {isAssigned ? '✓ ' : '+ '}
                                {roleItem.title}
                              </button>
                            )
                          })
                        )}
                      </div>

                      {isRoleScopedSeat && canManageWorkspace && activeRolesForMatrix.length > 0 && (
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setJobAssignmentsByEmail((prev) => ({
                                ...prev,
                                [key]: activeRolesForMatrix.map((r) => r.id),
                              }))
                            }
                            className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                          >
                            Assign All
                          </button>
                          <span className="text-slate-700">·</span>
                          <button
                            type="button"
                            onClick={() =>
                              setJobAssignmentsByEmail((prev) => ({
                                ...prev,
                                [key]: [],
                              }))
                            }
                            className="text-[13px] font-semibold text-slate-400 hover:text-rose-300 cursor-pointer"
                          >
                            Clear Roles
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {matrixFeedback && (
              <ContextualAlert
                type={matrixFeedback.type === 'ok' ? 'success' : 'error'}
                text={matrixFeedback.text}
                data-alert-scope="company-seats-matrix"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => openSectionOnly('verification')}
                className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                Continue to Business Verification →
              </button>
              {canManageWorkspace && (
                <button
                  type="button"
                  data-save-seats-matrix="true"
                  disabled={savingMatrix}
                  onClick={handleSaveTeamMatrix}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer"
                >
                  {savingMatrix ? 'Saving Matrix...' : 'Save Seat Roles & Role Assignments'}
                </button>
              )}
            </div>

            {/* Granular Custom Roles, Per-Seat Permission Overrides & Conflict-of-Interest Recusals */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div>
                <h3 className="text-[15px] font-bold text-white">
                  Granular Custom Roles, Per-Seat Overrides &amp; Conflict-of-Interest Recusals
                </h3>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Build named custom roles, fine-tune individual seat capabilities, and manage role-level or dossier-level recusals.
                </p>
              </div>
              <EmployerTeamSeatsPanel
                organizationId={organizationId || initialRbacVault?.organization_id || ''}
                portalSlug={initialConfig.slug}
                orgName={orgName}
                tier={tier}
                tierLabel={tierLabel}
                maxSeats={maxSeats}
                initialSeats={seats}
                initialVault={initialRbacVault}
                canManageTeam={canManageWorkspace}
                embedded={true}
              />
            </div>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: Business & Domain Verification                             */}
      {/* ===================================================================== */}
      <section
        ref={registerPanelRef('verification')}
        data-accordion-section="verification"
        data-open={openSection === 'verification' ? 'true' : 'false'}
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden ${
          openSection === 'verification' ? (isFullyVerified ? 'ss-rail-emerald' : 'ss-rail-amber') : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('verification')}
          data-accordion-trigger="verification"
          aria-expanded={openSection === 'verification'}
          onClick={() => toggleSection('verification')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/60 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3.5">
            <span className="h-8 w-8 rounded-lg border border-slate-800 bg-[#0b1220] text-emerald-300 font-mono text-[13px] font-semibold flex items-center justify-center shrink-0">
              3
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-[15px] font-bold text-white">
                  Business &amp; Domain Verification
                </p>
                {isFullyVerified ? (
                  <span className="ss-pill-emerald">
                    3/3 Verified
                  </span>
                ) : (
                  <span className="ss-pill-amber">
                    {verifiedChecksCount}/3 Complete
                  </span>
                )}
              </div>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">
                Domain: {isDomainVerified ? domain || 'Verified' : 'Pending'} · Business Entity:{' '}
                {hasEntityVerified ? `${incorporationState || 'On File'}` : 'Pending'} · Admin ID:{' '}
                {isAdminIdVerified ? 'Verified' : 'Pending'}
              </p>
            </div>
          </div>
          <span
            data-accordion-label="verification"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'verification'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                : 'border-slate-800 bg-[#0f172a] text-slate-300'
            }`}
          >
            <span>{openSection === 'verification' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'verification' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'verification' && (
          <div className="px-5 pb-5 pt-4 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div
                className={`rounded-xl border border-slate-800 bg-[#0b1220] ${
                  isDomainVerified ? 'ss-rail-emerald' : 'ss-rail-amber'
                } p-4`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Corporate Domain</p>
                  <span className={isDomainVerified ? 'ss-pill-emerald shrink-0' : 'ss-pill-amber shrink-0'}>
                    {isDomainVerified ? '✓ Verified' : 'Action Needed'}
                  </span>
                </div>
                <p className="text-[15px] font-bold text-white mt-3 truncate">
                  {domain || 'Not configured'}
                </p>
              </div>

              <div
                className={`rounded-xl border border-slate-800 bg-[#0b1220] ${
                  hasEntityVerified ? 'ss-rail-emerald' : 'ss-rail-amber'
                } p-4`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Business Tax ID (EIN)</p>
                  <span className={hasEntityVerified ? 'ss-pill-emerald shrink-0' : 'ss-pill-amber shrink-0'}>
                    {hasEntityVerified ? '✓ Verified' : 'Action Needed'}
                  </span>
                </div>
                <p className="text-[15px] font-bold text-white font-mono mt-3">
                  {einDisplay ? `••-••••${einDisplay.slice(-3)}` : 'Not on file'}
                  {incorporationState ? ` (${incorporationState})` : ''}
                </p>
              </div>

              <div
                className={`rounded-xl border border-slate-800 bg-[#0b1220] ${
                  isAdminIdVerified ? 'ss-rail-emerald' : 'ss-rail-amber'
                } p-4`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Admin Identity</p>
                  <span className={isAdminIdVerified ? 'ss-pill-emerald shrink-0' : 'ss-pill-amber shrink-0'}>
                    {isAdminIdVerified ? '✓ Verified' : 'Action Needed'}
                  </span>
                </div>
                <p className="text-[15px] font-bold text-white mt-3 truncate">{userEmail}</p>
              </div>
            </div>

            {isOrgVerified && !showVerificationEditor ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowVerificationEditor(true)}
                  className="text-[13px] font-semibold text-slate-400 hover:text-white cursor-pointer"
                >
                  Update domain or entity verification records
                </button>
                <button
                  type="button"
                  onClick={() => openSectionOnly('support')}
                  className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  Continue to Plan &amp; Security →
                </button>
              </div>
            ) : (
              <div className="pt-2">
                <EmployerOrganizationForm
                  initialOrg={cleanOrgForVerificationForm}
                  userEmail={userEmail}
                  initialAdminIdVerified={isAdminIdVerified}
                />
              </div>
            )}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: Plan, Billing & Workspace Support                          */}
      {/* ===================================================================== */}
      <section
        ref={registerPanelRef('support')}
        data-accordion-section="support"
        data-open={openSection === 'support' ? 'true' : 'false'}
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden ${
          openSection === 'support' ? 'ss-rail-emerald' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('support')}
          data-accordion-trigger="support"
          aria-expanded={openSection === 'support'}
          onClick={() => toggleSection('support')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/60 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3.5">
            <span className="h-8 w-8 rounded-lg border border-slate-800 bg-[#0b1220] text-emerald-300 font-mono text-[13px] font-semibold flex items-center justify-center shrink-0">
              4
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Plan, Billing &amp; Security
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">
                Active Plan: {tierLabel} · Workflows &amp; Data Security
              </p>
            </div>
          </div>
          <span
            data-accordion-label="support"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'support'
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                : 'border-slate-800 bg-[#0f172a] text-slate-300'
            }`}
          >
            <span>{openSection === 'support' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'support' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'support' && (
          <div className="px-5 pb-5 pt-4 border-t border-slate-800">
            <div className="rounded-xl border border-slate-800 bg-[#0b1220] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 overflow-hidden">
              <Link
                href="/dashboard/employer/membership"
                className="p-4 hover:bg-[#0b1220]/70 transition space-y-1.5"
              >
                <p className="text-[15px] font-bold text-white">Plan &amp; Billing →</p>
                <p className="text-[13px] text-slate-400 leading-relaxed">
                  Manage {tierLabel}, role slots, and outbound credit top-ups.
                </p>
              </Link>

              <Link
                href="/dashboard/how-it-works"
                className="p-4 hover:bg-[#0b1220]/70 transition space-y-1.5"
              >
                <p className="text-[15px] font-bold text-white">How SpecialSauce Works →</p>
                <p className="text-[13px] text-slate-400 leading-relaxed">
                  Quick walkthrough of front-door screening and 2-Stage Privacy Handshakes.
                </p>
              </Link>

              <Link
                href="/dashboard/support?tab=security"
                className="p-4 hover:bg-[#0b1220]/70 transition space-y-1.5"
              >
                <p className="text-[15px] font-bold text-white">Security →</p>
                <p className="text-[13px] text-slate-400 leading-relaxed">
                  Stripe Identity verification, encrypted vault architecture, and workspace privacy controls.
                </p>
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
