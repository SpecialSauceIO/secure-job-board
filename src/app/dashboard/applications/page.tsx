'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { getCandidateApplications } from '@/app/dashboard/actions'
import SecureMessageThread from '@/components/SecureMessageThread'
import ProfessionalFormalOfferCard from '@/components/ProfessionalFormalOfferCard'
import ProfessionalInterviewSlotCard from '@/components/ProfessionalInterviewSlotCard'
import { normalizeIndustryVertical } from '@/constants/industries'
import { normalizeJobEducationReq } from '@/constants/education'
import {
  normalizeLanguageList,
  formatLanguageBadge,
} from '@/constants/languages'
import { getQuickJobCardRank } from '@/constants/gamification'
import { RankAndFounderPill } from '@/components/ReputationBadgeCase'
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

function formatJobPayBand(job: any): string {
  if (!job) return 'Compensation Open'
  const payType =
    job.pay_type === 'hourly' ||
    job.job_meta?.pay_type === 'hourly' ||
    (job.salary_max && job.salary_max > 0 && job.salary_max <= 500)
      ? 'hourly'
      : 'annual'

  const fmt = (val?: number | null) => {
    if (!val || isNaN(Number(val))) return null
    const num = Number(val)
    if (payType === 'hourly') return `$${num.toLocaleString()}`
    if (num >= 1000) {
      const k = num / 1000
      return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`
    }
    return `$${num.toLocaleString()}`
  }

  const minS = fmt(job.salary_min)
  const maxS = fmt(job.salary_max)
  const suffix = payType === 'hourly' ? '/hr' : '/yr'

  if (minS && maxS) return `${minS} – ${maxS} ${suffix}`
  if (minS) return `${minS}+ ${suffix}`
  if (maxS) return `Up to ${maxS} ${suffix}`
  return 'Compensation Open'
}

export default function CandidateApplicationsPage() {
  const [isMounted, setIsMounted] = useState(false)
  const [applications, setApplications] = useState<any[]>([])
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [itemsPerPage, setItemsPerPage] = useState<number>(5)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [daysFilter, setDaysFilter] = useState<number>(0)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [appliedSearch, setAppliedSearch] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [expandedRadarIds, setExpandedRadarIds] = useState<
    Record<string, boolean>
  >({})

  useEffect(() => {
    setIsMounted(true)
    try {
      const saved = Number(localStorage.getItem('ss_cand_apps_per_page_v1'))
      if ([5, 10, 25, 50].includes(saved)) setItemsPerPage(saved)
    } catch {}
  }, [])

  const pollInFlightRef = useRef(false)

  const fetchApplications = useCallback(
    async (showSpinner = true) => {
      if (!showSpinner) {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
        const navUntil = typeof window !== 'undefined' ? ((window as unknown as { __ssNavPendingUntil?: number }).__ssNavPendingUntil || 0) : 0
        if (Date.now() < navUntil || pollInFlightRef.current) return
      }
      pollInFlightRef.current = true
      if (showSpinner) setIsLoading(true)
      try {
        const res = await getCandidateApplications(
          'all',
          daysFilter,
          appliedSearch
        )
        if (res?.data) {
          setApplications(res.data)
        }
      } finally {
        pollInFlightRef.current = false
        if (showSpinner) setIsLoading(false)
      }
    },
    [daysFilter, appliedSearch]
  )

  useEffect(() => {
    void fetchApplications(true)
  }, [fetchApplications])

  useEffect(() => {
    const intervalId = setInterval(() => {
      void fetchApplications(false)
    }, 8000)
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchApplications(false)
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [fetchApplications])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setAppliedSearch(searchQuery.trim())
  }

  const toggleRadar = (id: string) => {
    setExpandedRadarIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: applications.length,
      shortlisted: 0,
      unlocked: 0,
      pending: 0,
      rejected: 0,
    }
    for (const app of applications) {
      const st = String(app.normalized_status || 'pending')
      if (st in counts) counts[st] += 1
    }
    return counts
  }, [applications])

  const filteredApplications = useMemo(() => {
    if (statusFilter === 'all') return applications
    return applications.filter((app) => app.normalized_status === statusFilter)
  }, [applications, statusFilter])

  const hasActiveFilters =
    statusFilter !== 'all' ||
    daysFilter !== 0 ||
    appliedSearch !== '' ||
    searchQuery.trim() !== ''

  const clearAllFilters = () => {
    setStatusFilter('all')
    setDaysFilter(0)
    setSearchQuery('')
    setAppliedSearch('')
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [statusFilter, daysFilter, appliedSearch, filteredApplications.length])

  const totalApplications = filteredApplications.length
  const totalPages = Math.max(1, Math.ceil(totalApplications / itemsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const startIndex = (safeCurrentPage - 1) * itemsPerPage
  const endIndex = Math.min(startIndex + itemsPerPage, totalApplications)
  const paginatedApplications = filteredApplications.slice(
    startIndex,
    startIndex + itemsPerPage
  )

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
            My Applications
          </h1>
          <p className="text-[15px] text-slate-400 mt-1 leading-relaxed">
            Track your submitted Protected Applications, chat privately with verified employers, and share your full resume when ready.
          </p>
        </div>

        <Link
          href="/dashboard/roles"
          className="shrink-0 inline-flex items-center px-5 py-2.5 rounded-lg bg-[#0077D4] text-white text-[13px] font-semibold hover:bg-sky-500 transition-colors"
        >
          + Browse More Roles →
        </Link>
      </header>

      {/* Top KPI Rail Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-4">
          <span className="text-[13px] font-medium text-slate-400 block">Total Sent</span>
          <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-white mt-1 block">
            {statusCounts.all}
          </span>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-4">
          <span className="text-[13px] font-medium text-slate-400 block">Shortlisted / Chat Open</span>
          <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-emerald-300 mt-1 block">
            {statusCounts.shortlisted + statusCounts.unlocked}
          </span>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-4">
          <span className="text-[13px] font-medium text-slate-400 block">Pending Review</span>
          <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-amber-300 mt-1 block">
            {statusCounts.pending}
          </span>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-rose p-4">
          <span className="text-[13px] font-medium text-slate-400 block">Archived</span>
          <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-slate-300 mt-1 block">
            {statusCounts.rejected}
          </span>
        </div>
      </div>

      {/* Wave 2: Pending or Signed Formal Offers */}
      {applications.some((app) => Boolean(app?.match_data?._ss_meta?.formal_offer)) && (
        <section className="space-y-4">
          {applications
            .filter((app) => Boolean(app?.match_data?._ss_meta?.formal_offer))
            .map((app) => (
              <ProfessionalFormalOfferCard
                key={`offer-${app.id}`}
                applicationId={String(app.id)}
                initialOffer={app.match_data._ss_meta.formal_offer}
                onOfferUpdated={(nextOffer) => {
                  setApplications((prev) =>
                    prev.map((a) =>
                      a.id === app.id
                        ? {
                            ...a,
                            match_data: {
                              ...(a.match_data || {}),
                              _ss_meta: {
                                ...(a.match_data?._ss_meta || {}),
                                formal_offer: nextOffer,
                              },
                            },
                          }
                        : a
                    )
                  )
                }}
              />
            ))}
        </section>
      )}

      {/* Batch 2: Pending Proposed Interview Slots & Confirmed Direct Calendar Invites */}
      {applications.some((app) => Boolean(app?.match_data?._ss_meta?.direct_interview)) && (
        <section className="space-y-4">
          {applications
            .filter((app) => Boolean(app?.match_data?._ss_meta?.direct_interview))
            .map((app) => {
              const jobObj = app.jobs || {}
              const isRevealed = Boolean(
                app.is_revealed ||
                  app.normalized_status === 'unlocked' ||
                  app.normalized_status === 'shortlisted'
              )
              const safeCompany = isRevealed
                ? app.unlocked_employer_name ||
                  jobObj.organizations?.name ||
                  app.match_data?._ss_meta?.direct_interview?.employerOrgName ||
                  'Verified Employer'
                : app.match_data?._ss_meta?.direct_interview?.employerOrgName ||
                  'Verified Employer'
              return (
                <ProfessionalInterviewSlotCard
                  key={`interview-${app.id}`}
                  applicationId={String(app.id)}
                  initialInterview={app.match_data._ss_meta.direct_interview}
                  roleTitle={jobObj.title || app.match_data?._ss_meta?.direct_interview?.roleTitle}
                  companyName={safeCompany}
                  onInterviewUpdated={(nextInterview) => {
                    setApplications((prev) =>
                      prev.map((a) =>
                        a.id === app.id
                          ? {
                              ...a,
                              match_data: {
                                ...(a.match_data || {}),
                                _ss_meta: {
                                  ...(a.match_data?._ss_meta || {}),
                                  direct_interview: nextInterview,
                                },
                              },
                            }
                          : a
                      )
                    )
                  }}
                />
              )
            })}
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-[#0f172a] p-4 sm:p-5 rounded-xl border border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Applications' },
              { id: 'shortlisted', label: '★ Shortlisted' },
              { id: 'unlocked', label: 'Chat Open' },
              { id: 'pending', label: 'Pending Review' },
              { id: 'rejected', label: 'Archived' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-[#0077D4] text-white'
                    : 'bg-[#0f172a] text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                {tab.label} <span className="font-mono tabular-nums">({statusCounts[tab.id] ?? 0})</span>
              </button>
            ))}
          </div>

          {/* Timeframe Filter & Clear Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-medium text-slate-400">
              Timeframe:
            </span>
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-1.5 text-[13px] font-semibold text-slate-100 focus:border-sky-500 focus:outline-none cursor-pointer"
            >
              <option value={0}>All Time</option>
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1.5 rounded-lg bg-rose-500/[0.12] text-rose-300 text-[13px] font-semibold hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Keyword Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by role title, skill, certification, location, Reference ID (SS-...), or unlocked company..."
            className="w-full min-w-0 sm:flex-1 rounded-lg border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-[#0077D4] text-white text-[13px] font-semibold hover:bg-sky-500 transition-colors cursor-pointer shrink-0"
          >
            Search
          </button>
          {(searchQuery || appliedSearch) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setAppliedSearch('')
              }}
              className="px-3 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-slate-200 text-[13px] font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Reset
            </button>
          )}
        </form>
      </div>

      {/* Applications List */}
      {isLoading ? (
        <div className="bg-[#0f172a] p-12 rounded-xl border border-slate-800 text-center">
          <div className="inline-block w-8 h-8 border-4 border-slate-700 border-t-sky-500 rounded-full animate-spin mb-3" />
          <p className="text-[15px] font-medium text-slate-400">
            Loading your applications...
          </p>
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="bg-[#0f172a] p-12 rounded-xl border border-slate-800 text-center space-y-3">
          <h3 className="text-lg font-semibold text-white">
            {hasActiveFilters
              ? 'No applications match your current filters'
              : 'No applications submitted yet'}
          </h3>
          <p className="text-[15px] text-slate-400 max-w-md mx-auto leading-relaxed">
            {hasActiveFilters
              ? 'Clear your active status, timeframe, or keyword filters to view all submitted applications.'
              : 'Browse open Protected Roles, check your TrueFit Score™, and apply to roles that match your skills.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center px-5 py-2.5 rounded-lg bg-sky-500/[0.12] text-sky-300 text-[13px] font-semibold hover:bg-sky-500/20 transition-colors cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
            <Link
              href="/dashboard/roles"
              className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#0077D4] text-white text-[13px] font-semibold hover:bg-sky-500 transition-colors"
            >
              Explore Open Roles →
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {paginatedApplications.map((app) => {
            const job = app.jobs || {}
            const normStatus = app.normalized_status || 'pending'
            const isUnlocked = Boolean(
              app.is_revealed ||
                normStatus === 'unlocked' ||
                normStatus === 'shortlisted'
            )
            const vaultReleased = Boolean(
              app.match_data?.candidate_vault_released === true
            )
            void vaultReleased

            const rankInfo = getQuickJobCardRank(job)
            const payBand = formatJobPayBand(job)

            const rawIndustry = job.industry || job.job_meta?.industry || ''
            const industryLabel = rawIndustry
              ? normalizeIndustryVertical(rawIndustry)
              : 'Verified Employer'

            const rawEduReq =
              job.education_req || job.job_meta?.education_req || ''
            const eduReqLabel = rawEduReq
              ? normalizeJobEducationReq(rawEduReq)
              : ''
            const reqCerts =
              job.required_certifications ||
              job.job_meta?.required_certifications ||
              ''
            const reqLanguages = normalizeLanguageList(
              job.required_languages || job.job_meta?.required_languages,
              true
            )

            const matchScore =
              app.match_score ?? app.match_data?.overall_score ?? null
            const radarData = app.match_data?.radar_data || null
            const showRadar = Boolean(expandedRadarIds[app.id])
            const threadMessages = Array.isArray(app.match_data?.messages)
              ? app.match_data.messages
              : []

            const employerBadgeText = isUnlocked
              ? app.unlocked_employer_name ||
                job.organizations?.name ||
                'Verified Employer'
              : `Protected Role · ${industryLabel}`

            return (
              <div
                key={app.id}
                className={`bg-[#0f172a] rounded-xl border border-slate-800 overflow-hidden transition-colors ${
                  normStatus === 'shortlisted'
                    ? 'ss-rail-emerald'
                    : isUnlocked
                    ? 'ss-rail-sky'
                    : normStatus === 'rejected'
                    ? 'ss-rail-rose opacity-80'
                    : 'ss-rail-amber'
                }`}
              >
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-800">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={isUnlocked ? 'ss-pill-emerald' : 'ss-pill-slate'}
                        >
                          {isUnlocked ? '🔓' : '🔒'} {employerBadgeText}
                        </span>

                        <RankAndFounderPill
                          level={rankInfo.level}
                          tier={rankInfo.tier}
                          isFounder={rankInfo.isFounder}
                          founderText="Founding Partner"
                          size="xs"
                        />

                        <span className="px-2.5 py-0.5 rounded-full bg-[#0b1220] text-slate-300 font-mono tabular-nums text-[13px] font-medium border border-slate-800">
                          Ref: {app.reference_id}
                        </span>

                        <span className="text-[13px] font-mono tabular-nums text-slate-400">
                          Applied{' '}
                          {new Date(app.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      <h2 className="text-xl font-semibold text-white tracking-tight">
                        {job.title || 'Open Role'}
                      </h2>
                    </div>

                    {/* Right Side: Pay Band & Status Pill */}
                    <div className="flex flex-col sm:items-end gap-2 shrink-0">
                      <div className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-emerald-500/[0.12] text-emerald-300 font-mono tabular-nums font-semibold text-[15px]">
                        <span>{payBand}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {matchScore !== null && (
                          <span className="ss-pill-sky font-mono tabular-nums">
                            {matchScore}% TrueFit
                          </span>
                        )}

                        {normStatus === 'shortlisted' && (
                          <span className="ss-pill-emerald">
                            ★ Shortlisted · Resume Shared
                          </span>
                        )}

                        {normStatus === 'unlocked' && (
                          <span className="ss-pill-emerald">
                            ✓ Verified Application Active
                          </span>
                        )}

                        {normStatus === 'pending' && (
                          <span className="ss-pill-amber">
                            Pending Review
                          </span>
                        )}

                        {normStatus === 'rejected' && (
                          <span className="ss-pill-rose">
                            Archived by Employer
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Role Metadata Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ss-pill-sky capitalize">
                      {job.work_model || 'Flexible'} Work Model
                    </span>
                    {job.location && (
                      <span className="ss-pill-slate">
                        {job.location}
                      </span>
                    )}
                    {job.employment_type && (
                      <span className="ss-pill-slate">
                        {job.employment_type}
                      </span>
                    )}
                    {eduReqLabel && (
                      <span className="ss-pill-sky">
                        {eduReqLabel}
                      </span>
                    )}
                    {reqCerts && (
                      <span className="ss-pill-amber">
                        Certs: {reqCerts}
                      </span>
                    )}
                    {reqLanguages.map((langEntry, lIdx) => (
                      <span
                        key={`${langEntry.language}-${lIdx}`}
                        className="ss-pill-emerald"
                      >
                        {formatLanguageBadge(langEntry)}
                      </span>
                    ))}
                  </div>

                  {/* EMPLOYER ARCHIVE FEEDBACK */}
                  {normStatus === 'rejected' && (
                    <div className="px-4 py-3 rounded-xl bg-rose-500/[0.12] border border-rose-500/30 text-[13px] text-rose-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-rose-300 mr-2">
                          Employer Feedback:
                        </span>
                        <span className="font-medium">
                          {app.match_data?.employer_archive_reason ||
                            'Archived after review'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* CHAT THREAD */}
                  {isUnlocked && normStatus !== 'rejected' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              window.dispatchEvent(
                                new CustomEvent('ss:open-secure-chat', {
                                  detail: { applicationId: app.id },
                                })
                              )
                            }
                          }}
                          className="rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-3 py-1.5 text-[13px] font-semibold text-sky-300 transition-colors cursor-pointer"
                        >
                          Open in Secure Chat →
                        </button>
                      </div>
                      <SecureMessageThread
                        applicationId={app.id}
                        referenceId={app.reference_id}
                        viewerRole="candidate"
                        initialMessages={threadMessages}
                        initialVaultReleased={true}
                        employerName={
                          app.unlocked_employer_name ||
                          job.organizations?.name ||
                          'Verified Employer'
                        }
                        employerDomain={
                          app.unlocked_employer_domain ||
                          job.organizations?.domain ||
                          null
                        }
                        employerEmail={app.unlocked_employer_email || null}
                        candidateEmail={app.unlocked_candidate_email || null}
                      />
                    </div>
                  )}

                  {/* TrueFit Score™ Summary */}
                  <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="text-[13px] font-semibold text-sky-400">
                        ⚡ TrueFit Score™ Summary
                      </span>
                      {radarData && (
                        <button
                          type="button"
                          onClick={() => toggleRadar(app.id)}
                          className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 underline cursor-pointer"
                        >
                          {showRadar
                            ? 'Hide Breakdown'
                            : 'View Breakdown'}
                        </button>
                      )}
                    </div>
                    <p className="text-[15px] text-slate-300 leading-relaxed">
                      {app.match_data?.brief_analysis ||
                        app.employer_pitch ||
                        'Submitted with a verified TrueFit Score™ match.'}
                    </p>
                  </div>

                  {isMounted && showRadar && radarData && (
                    <div className="p-5 rounded-xl bg-[#0b1220] border border-slate-800 flex flex-col lg:flex-row items-center gap-6">
                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {radarData.map((item: any, idx: number) => (
                          <div
                            key={idx}
                            className="bg-[#0f172a] px-3.5 py-2.5 rounded-lg border border-slate-800 flex justify-between items-center"
                          >
                            <span className="text-[13px] font-semibold text-slate-300">
                              {item.subject}
                            </span>
                            <span
                              className={`text-[14px] font-mono tabular-nums font-semibold ${
                                item.score >= 80
                                  ? 'text-emerald-400'
                                  : item.score >= 60
                                  ? 'text-sky-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {item.score}%
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="w-full max-w-[280px] h-[210px] shrink-0 mx-auto">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart
                            cx="50%"
                            cy="50%"
                            outerRadius="44%"
                            margin={{ top: 14, right: 62, bottom: 14, left: 62 }}
                            data={radarData}
                          >
                            <PolarGrid stroke="#334155" />
                            <PolarAngleAxis
                              dataKey="subject"
                              tick={{
                                fill: '#cbd5e1',
                                fontSize: 10,
                                fontWeight: 600,
                              }}
                            />
                            <PolarRadiusAxis
                              angle={30}
                              domain={[0, 100]}
                              tick={false}
                              axisLine={false}
                            />
                            <Tooltip />
                            <Radar
                              name="Match Score"
                              dataKey="score"
                              stroke="#0077D4"
                              strokeWidth={2}
                              fill="#10b981"
                              fillOpacity={0.35}
                            />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {/* Privacy Status Footer */}
                  {!isUnlocked && normStatus === 'pending' && (
                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[13px] text-slate-400">
                      <span>
                        <strong className="text-slate-200">Identity Protected:</strong> Your name, email, and PDF resume remain hidden while the hiring team reviews your profile.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          <div className="bg-[#0b1220] px-5 py-4 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px]">
            <div className="flex flex-wrap items-center gap-3 text-slate-400">
              <span className="font-mono tabular-nums">
                Showing{' '}
                <strong className="text-white">
                  {startIndex + 1}–{endIndex}
                </strong>{' '}
                of{' '}
                <strong className="text-white">
                  {totalApplications}
                </strong>{' '}
                {totalApplications === 1 ? 'application' : 'applications'}
              </span>
              <span className="hidden sm:inline text-slate-700">|</span>
              <label className="inline-flex items-center gap-2 font-medium text-slate-300">
                <span>Per page:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    const nextSize = Number(e.target.value)
                    setItemsPerPage(nextSize)
                    setCurrentPage(1)
                    try {
                      localStorage.setItem('ss_cand_apps_per_page_v1', String(nextSize))
                    } catch {}
                  }}
                  className="rounded-lg border border-slate-700 bg-[#0f172a] px-2.5 py-1 text-[13px] font-semibold text-white focus:border-sky-500 focus:outline-none cursor-pointer"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeCurrentPage <= 1}
                onClick={() => {
                  setCurrentPage(Math.max(1, safeCurrentPage - 1))
                  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0f172a] text-slate-200 font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                ← Prev
              </button>

              <div className="flex items-center gap-1 px-1">
                {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safeCurrentPage) <= 1)
                  .reduce<Array<number | string>>((acc, p, i, arr) => {
                    if (i > 0 && typeof arr[i - 1] === 'number' && (p as number) - (arr[i - 1] as number) > 1) {
                      acc.push('...')
                    }
                    acc.push(p)
                    return acc
                  }, [])
                  .map((item, idx) =>
                    item === '...' ? (
                      <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-500 font-semibold">
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setCurrentPage(Number(item))
                          if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
                        }}
                        className={`min-w-[32px] h-8 px-2 rounded-lg text-[13px] font-mono tabular-nums font-semibold border transition-colors cursor-pointer ${
                          safeCurrentPage === item
                            ? 'bg-[#0077D4] text-white border-sky-500'
                            : 'bg-[#0f172a] text-slate-200 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}
              </div>

              <button
                type="button"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => {
                  setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))
                  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0f172a] text-slate-200 font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                Next →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
