'use client'

import { useState } from 'react'
import Link from 'next/link'
import { saveCompanyPortalSettingsAction } from '@/app/dashboard/employer-ats-actions'
import {
  inviteOrganizationSeat,
  removeOrganizationSeat,
} from '@/app/dashboard/actions'
import {
  CompanyPortalConfig,
  TeamSeatRolePreset,
  sanitizePortalSlug,
} from '@/lib/employer-ats'
import { SeatMemberItem } from '@/components/EmployerTeamSeatsPanel'
import EmployerOrganizationForm from '@/components/EmployerOrganizationForm'

type CompanyAccordionKey = 'portal' | 'seats' | 'verification' | 'support'

export default function EmployerCompanyPortalClient({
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
  userEmail,
  cleanOrgForVerificationForm,
  initialSection,
}: {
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
  userEmail: string
  cleanOrgForVerificationForm: any
  initialSection?: CompanyAccordionKey | null
}) {
  const verifiedChecksCount =
    (isDomainVerified ? 1 : 0) + (hasEntityVerified ? 1 : 0) + (isAdminIdVerified ? 1 : 0)
  const isFullyVerified = isOrgVerified && verifiedChecksCount === 3

  // Mutually-exclusive single-open reactive accordion state
  const [openSection, setOpenSection] = useState<CompanyAccordionKey | null>(() => {
    if (initialSection) return initialSection
    return isOrgVerified ? 'portal' : 'verification'
  })
  const toggleSection = (key: CompanyAccordionKey) => {
    setOpenSection((prev) => (prev === key ? null : key))
  }

  // Section 1: Company Profile & Public Careers Portal
  const [slug, setSlug] = useState(initialConfig.slug)
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl || '')
  const [overview, setOverview] = useState(initialConfig.overview)
  const [websiteUrl, setWebsiteUrl] = useState(initialConfig.websiteUrl || '')
  const [location, setLocation] = useState(initialConfig.location)
  const [industry, setIndustry] = useState(initialConfig.industry)
  const [copiedPortal, setCopiedPortal] = useState(false)

  // Section 2: Team Seats & Booking Links
  const [seats, setSeats] = useState<SeatMemberItem[]>(initialSeats)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'hiring_manager' | 'bpo_partner'>('hiring_manager')
  const [invitingSeat, setInvitingSeat] = useState(false)
  const [removingSeatId, setRemovingSeatId] = useState<string | null>(null)
  const [seatMap, setSeatMap] = useState<
    Record<string, { rolePreset: TeamSeatRolePreset; bookingUrl: string }>
  >(() => {
    const out: Record<string, { rolePreset: TeamSeatRolePreset; bookingUrl: string }> = {}
    for (const seat of initialSeats) {
      const key = seat.email.toLowerCase()
      const saved = initialConfig.seatSettings[key]
      out[key] = {
        rolePreset:
          saved?.rolePreset || (seat.role === 'owner' ? 'owner_full' : 'interviewer'),
        bookingUrl: saved?.bookingUrl || '',
      }
    }
    return out
  })

  // Section 3: Verification details toggle (only when already verified)
  const [showVerificationEditor, setShowVerificationEditor] = useState(!isOrgVerified)

  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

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
    setFeedback(null)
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
        setFeedback({ type: 'err', text: res.error || 'Could not save settings.' })
      } else {
        if (res.config?.slug) setSlug(res.config.slug)
        setFeedback({
          type: 'ok',
          text: 'Company & Portal settings saved.',
        })
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error saving company settings.' })
    } finally {
      setSaving(false)
    }
  }

  const handleInviteSeat = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim()) return
    setInvitingSeat(true)
    setFeedback(null)
    const fd = new FormData()
    fd.append('email', inviteEmail.trim())
    fd.append('seat_role', inviteRole)
    const res = await inviteOrganizationSeat(fd)
    if (res?.error) {
      setFeedback({ type: 'err', text: res.error })
    } else if (res?.success && res.seats) {
      setSeats(res.seats)
      setInviteEmail('')
      setFeedback({ type: 'ok', text: res.message || 'Teammate invited to your workspace.' })
    }
    setInvitingSeat(false)
  }

  const handleRemoveSeat = async (seatId: string, email: string) => {
    setRemovingSeatId(seatId)
    setFeedback(null)
    const res = await removeOrganizationSeat(seatId, email)
    if (res?.error) {
      setFeedback({ type: 'err', text: res.error })
    } else if (res?.success && res.seats) {
      setSeats(res.seats)
      setFeedback({ type: 'ok', text: `Removed ${email} from team seats.` })
    }
    setRemovingSeatId(null)
  }

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Company &amp; Portal
            </h1>
            {isOrgVerified ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {domain || 'Verified Employer'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                Verification Needed
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Manage your public Company Careers Portal, team booking links, and verification in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyPortalUrl}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
          >
            {copiedPortal ? '✓ Copied Portal URL' : 'Copy Portal URL'}
          </button>
          <a
            href={`/careers/${encodeURIComponent(normalizedSlugPreview)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-300 transition"
          >
            Open Live Portal ↗
          </a>
        </div>
      </header>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: Company Profile & Public Careers Portal                    */}
      {/* ===================================================================== */}
      <section
        data-accordion-section="portal"
        data-open={openSection === 'portal' ? 'true' : 'false'}
        className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          data-accordion-trigger="portal"
          aria-expanded={openSection === 'portal'}
          onClick={() => toggleSection('portal')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white">
                Company Profile &amp; Public Careers Portal
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {orgName} · <span className="font-mono text-sky-300">/careers/{normalizedSlugPreview}</span>
                {location ? ` · ${location}` : ''}
              </p>
            </div>
          </div>
          <span
            data-accordion-label="portal"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'portal'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0f172a] text-slate-300'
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
            className="px-5 pb-5 pt-2 border-t border-slate-800 space-y-4"
          >
            <p className="text-xs text-slate-400 leading-relaxed">
              <strong className="text-slate-200">Public Branded roles</strong> appear automatically on{' '}
              <span className="font-mono text-sky-300">/careers/{normalizedSlugPreview}</span> under your company name.{' '}
              <strong className="text-slate-200">Confidential roles</strong> stay hidden from this page and use the 2-Stage Privacy Handshake.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Custom Careers Slug
                </label>
                <div className="flex items-center rounded-xl border border-slate-700 bg-[#0f172a] px-3 py-2">
                  <span className="text-xs font-mono text-slate-500 shrink-0">/careers/</span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="apex-cloud-systems"
                    className="w-full bg-transparent font-mono text-xs text-white focus:outline-none ml-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Company Website URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://company.com"
                  className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Company Logo URL (HTTPS, Optional)
                </label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://company.com/logo.png"
                  className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Headquarters / Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Austin, TX · Remote-First"
                  className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Primary Industry
                </label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Technology, Software & SaaS"
                  className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Plain-English Company Overview
                </label>
                <textarea
                  rows={3}
                  maxLength={420}
                  value={overview}
                  onChange={(e) => setOverview(e.target.value)}
                  placeholder={`Share what ${orgName} builds and what makes your team great to work with...`}
                  className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setOpenSection('seats')}
                className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Continue to Team Seats →
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2 text-xs font-extrabold text-white transition cursor-pointer"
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
        data-accordion-section="seats"
        data-open={openSection === 'seats' ? 'true' : 'false'}
        className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          data-accordion-trigger="seats"
          aria-expanded={openSection === 'seats'}
          onClick={() => toggleSection('seats')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              2
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white">
                Team Seats &amp; Interview Booking Links
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {seatsUsed} / {isUnlimitedSeats ? 'Unlimited' : maxSeats} Seats ({tierLabel}) · {bookedSeatsCount} calendar{' '}
                {bookedSeatsCount === 1 ? 'link' : 'links'} configured
              </p>
            </div>
          </div>
          <span
            data-accordion-label="seats"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'seats'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0f172a] text-slate-300'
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
          <div className="px-5 pb-5 pt-3 border-t border-slate-800 space-y-4">
            {/* Inline Invite Teammate Row */}
            {isPaidWorkspace ? (
              <form
                onSubmit={handleInviteSeat}
                className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="email"
                  required
                  disabled={!canAddMoreSeats || invitingSeat}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  className="flex-1 rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                />
                <select
                  disabled={!canAddMoreSeats || invitingSeat}
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as 'hiring_manager' | 'bpo_partner')
                  }
                  className="rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs font-semibold text-white"
                >
                  <option value="hiring_manager">Internal Hiring Manager</option>
                  <option value="bpo_partner">External Recruiting Partner</option>
                </select>
                <button
                  type="submit"
                  disabled={!canAddMoreSeats || invitingSeat}
                  className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {invitingSeat ? 'Inviting...' : canAddMoreSeats ? '+ Invite Seat' : 'Seat Limit Full'}
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-300">
                  Practice Mode includes 1 admin seat. Activate your $99/mo Base Workspace to invite unlimited interviewers, hiring managers, and HR admins at $0/user.
                </p>
                <Link
                  href="/dashboard/employer/membership"
                  className="shrink-0 rounded-xl bg-sky-600 hover:bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  View Plans →
                </Link>
              </div>
            )}

            {/* Unified Seat Table (Role Preset + Calendar Booking URL + Remove) */}
            <div className="space-y-2.5">
              {seats.map((seat) => {
                const key = seat.email.toLowerCase()
                const cfg = seatMap[key] || {
                  rolePreset: seat.role === 'owner' ? 'owner_full' : 'interviewer',
                  bookingUrl: '',
                }
                return (
                  <div
                    key={seat.id}
                    className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                  >
                    <div className="md:col-span-3 min-w-0">
                      <p className="text-xs font-bold text-white truncate">{seat.email}</p>
                      <p className="text-[11px] text-slate-400 capitalize">{seat.status}</p>
                    </div>

                    <div className="md:col-span-3">
                      <select
                        aria-label={`Role preset for ${seat.email}`}
                        value={cfg.rolePreset}
                        onChange={(e) =>
                          setSeatMap((prev) => ({
                            ...prev,
                            [key]: {
                              ...cfg,
                              rolePreset: e.target.value as TeamSeatRolePreset,
                            },
                          }))
                        }
                        className="w-full rounded-xl border border-slate-700 bg-[#020617] px-2.5 py-2 text-xs font-semibold text-white"
                      >
                        <option value="owner_full">Owner / Full Access</option>
                        <option value="interviewer">Interviewer</option>
                        <option value="hr_admin">HR / Paperwork Admin</option>
                      </select>
                    </div>

                    <div className="md:col-span-5">
                      <input
                        type="url"
                        value={cfg.bookingUrl}
                        onChange={(e) =>
                          setSeatMap((prev) => ({
                            ...prev,
                            [key]: { ...cfg, bookingUrl: e.target.value },
                          }))
                        }
                        placeholder="https://calendly.com/your-name (Booking URL)"
                        className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-1 text-right">
                      {seat.role !== 'owner' ? (
                        <button
                          type="button"
                          disabled={removingSeatId === seat.id}
                          onClick={() => handleRemoveSeat(seat.id, seat.email)}
                          className="text-xs font-bold text-rose-400 hover:text-rose-300 disabled:opacity-50 cursor-pointer"
                        >
                          {removingSeatId === seat.id ? '...' : 'Revoke'}
                        </button>
                      ) : (
                        <span className="text-[10px] font-bold uppercase text-emerald-400">
                          Owner
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setOpenSection('verification')}
                className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Continue to Business Verification →
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSavePortalAndSeats()}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2 text-xs font-extrabold text-white transition cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Seat Roles & Booking Links'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: Business & Domain Verification                             */}
      {/* ===================================================================== */}
      <section
        data-accordion-section="verification"
        data-open={openSection === 'verification' ? 'true' : 'false'}
        className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          data-accordion-trigger="verification"
          aria-expanded={openSection === 'verification'}
          onClick={() => toggleSection('verification')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              3
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-white">
                  Business &amp; Domain Verification
                </p>
                {isFullyVerified ? (
                  <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                    3/3 Verified
                  </span>
                ) : (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300">
                    {verifiedChecksCount}/3 Complete
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                Domain: {isDomainVerified ? domain || 'Verified' : 'Pending'} · Business Entity:{' '}
                {hasEntityVerified ? `${incorporationState || 'On File'}` : 'Pending'} · Admin ID:{' '}
                {isAdminIdVerified ? 'Verified' : 'Pending'}
              </p>
            </div>
          </div>
          <span
            data-accordion-label="verification"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'verification'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0f172a] text-slate-300'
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
          <div className="px-5 pb-5 pt-3 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Corporate Domain
                </p>
                <p className="text-xs font-extrabold text-white mt-1">
                  {domain || 'Not configured'}
                </p>
                <span
                  className={`inline-block mt-1.5 text-[11px] font-bold ${
                    isDomainVerified ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {isDomainVerified ? '✓ Verified' : 'Action Needed'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Business Tax ID (EIN)
                </p>
                <p className="text-xs font-extrabold text-white mt-1">
                  {einDisplay ? `••-••••${einDisplay.slice(-3)}` : 'Not on file'}
                  {incorporationState ? ` (${incorporationState})` : ''}
                </p>
                <span
                  className={`inline-block mt-1.5 text-[11px] font-bold ${
                    hasEntityVerified ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {hasEntityVerified ? '✓ Verified' : 'Action Needed'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Admin Identity
                </p>
                <p className="text-xs font-extrabold text-white mt-1 truncate">{userEmail}</p>
                <span
                  className={`inline-block mt-1.5 text-[11px] font-bold ${
                    isAdminIdVerified ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {isAdminIdVerified ? '✓ Verified via Stripe ID' : 'Action Needed'}
                </span>
              </div>
            </div>

            {isOrgVerified && !showVerificationEditor ? (
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowVerificationEditor(true)}
                  className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Update domain or entity verification records
                </button>
                <button
                  type="button"
                  onClick={() => setOpenSection('support')}
                  className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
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
        data-accordion-section="support"
        data-open={openSection === 'support' ? 'true' : 'false'}
        className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          data-accordion-trigger="support"
          aria-expanded={openSection === 'support'}
          onClick={() => toggleSection('support')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0f172a] text-slate-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              4
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white">
                Plan, Billing &amp; Security
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                Active Plan: {tierLabel} · Workflows &amp; Data Security
              </p>
            </div>
          </div>
          <span
            data-accordion-label="support"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'support'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0f172a] text-slate-300'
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
          <div className="px-5 pb-5 pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              href="/dashboard/employer/membership"
              className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 p-4 transition space-y-1.5"
            >
              <p className="text-xs font-extrabold text-white">Plan &amp; Billing →</p>
              <p className="text-[11px] text-slate-400">
                Manage {tierLabel}, role slots, and outbound credit top-ups.
              </p>
            </Link>

            <Link
              href="/dashboard/how-it-works"
              className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-sky-500/50 p-4 transition space-y-1.5"
            >
              <p className="text-xs font-extrabold text-white">How SpecialSauce Works →</p>
              <p className="text-[11px] text-slate-400">
                Quick walkthrough of front-door screening and 2-Stage Privacy Handshakes.
              </p>
            </Link>

            <Link
              href="/dashboard/support?tab=security"
              className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 p-4 transition space-y-1.5"
            >
              <p className="text-xs font-extrabold text-white">Security →</p>
              <p className="text-[11px] text-slate-400">
                Stripe Identity verification, encrypted vault architecture, and workspace privacy controls.
              </p>
            </Link>
          </div>
        )}
      </section>
    </div>
  )
}
