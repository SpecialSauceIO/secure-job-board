'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { getEmployerInboundApplications } from '@/app/dashboard/actions'
import { ApplicationRevealCard } from '@/components/ApplicationRevealCard'
import {
  STANDARD_INDUSTRY_VERTICALS,
  normalizeIndustryVertical,
} from '@/constants/industries'

type ApplicationSortOption =
  | 'match_high'
  | 'match_low'
  | 'recent_activity'
  | 'newest'
  | 'oldest'
  | 'exp_high'

function getAppIndustry(app: any): string {
  const candInd = app?.profiles?.industry_vertical
  if (candInd) return normalizeIndustryVertical(candInd)
  const jobInd = app?.jobs?.industry || app?.jobs?.job_meta?.industry
  if (jobInd) return normalizeIndustryVertical(jobInd)
  return ''
}

function getLastActivityTimestamp(app: any): number {
  const messages = Array.isArray(app?.match_data?.messages)
    ? app.match_data.messages
    : []
  if (messages.length > 0) {
    const lastMsg = messages[messages.length - 1]
    const msgTime = new Date(lastMsg.created_at || 0).getTime()
    if (!isNaN(msgTime) && msgTime > 0) return msgTime
  }
  if (app?.match_data?.last_message_at) {
    const t = new Date(app.match_data.last_message_at).getTime()
    if (!isNaN(t)) return t
  }
  return new Date(app?.created_at || 0).getTime()
}

export default function EmployerInboundApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([])
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [itemsPerPage, setItemsPerPage] = useState<number>(5)
  const [isLoading, setIsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'unrevealed' | 'unlocked' | 'shortlisted' | 'rejected'
  >('all')
  const [industryFilter, setIndustryFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<ApplicationSortOption>('match_high')
  const [daysFilter, setDaysFilter] = useState<number>(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')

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
        const result = await getEmployerInboundApplications(
          "all",
          daysFilter || undefined,
          appliedSearch || undefined
        )
        if (Array.isArray(result?.data)) {
          setApplications(result.data)
        }
      } catch (err) {
        console.error("Failed to fetch inbound applications:", err)
      } finally {
        pollInFlightRef.current = false
        if (showSpinner) setIsLoading(false)
      }
    },
    [daysFilter, appliedSearch]
  )

  useEffect(() => {
    fetchApplications(true)
  }, [fetchApplications])

  // Visibility-aware background sync that yields during route transitions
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

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setAppliedSearch(searchQuery.trim())
  }

  const hasActiveFilters =
    statusFilter !== 'all' ||
    industryFilter !== 'all' ||
    daysFilter !== 0 ||
    appliedSearch !== '' ||
    searchQuery.trim() !== ''

  const clearAllFilters = () => {
    setStatusFilter('all')
    setIndustryFilter('all')
    setDaysFilter(0)
    setSearchQuery('')
    setAppliedSearch('')
  }

  const handleLocalStatusUpdate = (
    appId: string,
    newStatus: 'unrevealed' | 'unlocked' | 'shortlisted' | 'rejected'
  ) => {
    setApplications((prev) =>
      prev.map((app) =>
        app.id === appId
          ? {
              ...app,
              is_revealed: true,
              normalized_status: newStatus,
            }
          : app
      )
    )
  }

  const filteredAndSortedApplications = useMemo(() => {
    const filtered = applications.filter((app) => {
      if (statusFilter !== 'all' && app.normalized_status !== statusFilter) {
        return false
      }
      if (industryFilter !== 'all') {
        const appInd = getAppIndustry(app)
        if (appInd.toLowerCase() !== industryFilter.toLowerCase()) {
          return false
        }
      }
      return true
    })

    const getMatchScore = (app: any): number =>
      Number(app.match_score ?? app.match_data?.overall_score ?? 0)

    const getExpYears = (app: any): number => {
      const num = parseFloat(String(app?.profiles?.experience_years || '0'))
      return isNaN(num) ? 0 : num
    }

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'match_high':
          return getMatchScore(b) - getMatchScore(a)
        case 'match_low':
          return getMatchScore(a) - getMatchScore(b)
        case 'recent_activity':
          return getLastActivityTimestamp(b) - getLastActivityTimestamp(a)
        case 'newest':
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        case 'oldest':
          return (
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          )
        case 'exp_high':
          return getExpYears(b) - getExpYears(a)
        default:
          return 0
      }
    })
  }, [applications, statusFilter, industryFilter, sortBy])

  const unrevealedCount = applications.filter(
    (a) => a.normalized_status === 'unrevealed'
  ).length
  const unlockedCount = applications.filter(
    (a) => a.normalized_status === 'unlocked'
  ).length
  const shortlistedCount = applications.filter(
    (a) => a.normalized_status === 'shortlisted'
  ).length
  const rejectedCount = applications.filter(
    (a) => a.normalized_status === 'rejected'
  ).length

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('ss_emp_apps_per_page_v1'))
      if ([5, 10, 25, 50].includes(saved)) setItemsPerPage(saved)
    } catch {}
  }, [])

  useEffect(() => {
    setCurrentPage(1)
  }, [statusFilter, industryFilter, sortBy, daysFilter])

  const totalFilteredInbound = filteredAndSortedApplications.length
  const totalPages = Math.max(1, Math.ceil(totalFilteredInbound / itemsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const startIndex = (safeCurrentPage - 1) * itemsPerPage
  const endIndex = Math.min(startIndex + itemsPerPage, totalFilteredInbound)
  const paginatedApplications = filteredAndSortedApplications.slice(startIndex, startIndex + itemsPerPage)

  return (
    <div className="py-2">
      <div className="max-w-6xl mx-auto py-3 space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <Link
              href="/dashboard"
              className="text-emerald-400 font-semibold text-[13px] inline-flex items-center gap-1 mb-2.5 hover:text-emerald-300"
            >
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
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Back to Employer Dashboard
            </Link>
            <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
              Inbound Professional Applications
            </h1>
            <p className="text-[14px] text-slate-400 mt-1">
              Sort applicants by TrueFit Score™, open private message threads for free, and manage shortlisted talent.
            </p>
          </div>

          <Link
            href="/dashboard/employer/invitations"
            className="shrink-0 px-4 py-2.5 bg-[#0f172a] border border-slate-800 text-slate-200 text-[13px] font-semibold rounded-xl hover:bg-slate-800 hover:text-white transition-colors inline-flex items-center gap-2"
          >
            View Sent Invitations →
          </Link>
        </div>

        {/* Filter Bar: Status Tabs + Date Range + Keyword Search + Industry & Sort By */}
        <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Status Tabs */}
            <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#0b1220] p-1">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                All Applications ({applications.length})
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('unlocked')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                  statusFilter === 'unlocked'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Active Review
                <span
                  className={`px-2 py-0.5 rounded-full text-[13px] font-mono ${
                    statusFilter === 'unlocked'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {unlockedCount + unrevealedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('shortlisted')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                  statusFilter === 'shortlisted'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Shortlisted
                <span
                  className={`px-2 py-0.5 rounded-full text-[13px] font-mono ${
                    statusFilter === 'shortlisted'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {shortlistedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('rejected')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                  statusFilter === 'rejected'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Passed / Archived
                <span
                  className={`px-2 py-0.5 rounded-full text-[13px] font-mono ${
                    statusFilter === 'rejected'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {rejectedCount}
                </span>
              </button>
            </div>

            {/* Date Filter (Includes 180 and 365 Days) */}
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(Number(e.target.value))}
              className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value={0}>All Time</option>
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={180}>Last 180 Days</option>
              <option value={365}>Last 365 Days (1 Year)</option>
            </select>
          </div>

          {/* Keyword Search */}
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search applications by Reference ID (SS-...), role title, skill, certification, bio, or verified professional name..."
              className="w-full min-w-0 sm:flex-1 rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 sm:px-4 py-2.5 text-[14px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                className="flex-1 sm:flex-none px-5 py-2.5 bg-emerald-600 text-white text-[13px] font-semibold rounded-xl hover:bg-emerald-500 transition-colors cursor-pointer"
              >
                Filter
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-4 py-2.5 rounded-xl border border-slate-800 bg-[#0b1220] text-slate-300 text-[13px] font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </form>

          {/* Organizer Row: Industry Vertical Filter + Sort By Dropdown */}
          <div className="pt-3.5 border-t border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 flex items-center gap-2">
              <label
                htmlFor="inbound-industry-filter"
                className="text-[13px] font-medium text-slate-400 whitespace-nowrap shrink-0"
              >
                Industry:
              </label>
              <select
                id="inbound-industry-filter"
                value={industryFilter}
                onChange={(e) => setIndustryFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
              >
                <option value="all">All Industry Verticals</option>
                {STANDARD_INDUSTRY_VERTICALS.map((vertical) => (
                  <option key={vertical} value={vertical}>
                    {vertical}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5 flex items-center gap-2">
              <label
                htmlFor="inbound-app-sort"
                className="text-[13px] font-medium text-slate-400 whitespace-nowrap shrink-0"
              >
                Sort By:
              </label>
              <select
                id="inbound-app-sort"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as ApplicationSortOption)
                }
                className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
              >
                <option value="match_high">
                  TrueFit Score™ (Highest First)
                </option>
                <option value="match_low">TrueFit Score™ (Lowest First)</option>
                <option value="recent_activity">
                  Recent Thread Activity / Unread First
                </option>
                <option value="newest">Newest Applications First</option>
                <option value="oldest">Oldest Applications First</option>
                <option value="exp_high">
                  Professional Experience (Most Years First)
                </option>
              </select>
            </div>

            <div className="md:col-span-2 text-right">
              <span className="text-[13px] font-medium text-slate-400 font-mono">
                <strong className="text-slate-100">
                  {filteredAndSortedApplications.length}
                </strong>{' '}
                / {applications.length}
              </span>
            </div>
          </div>
        </div>

        {/* Applications Feed */}
        {isLoading ? (
          <div className="py-16 text-center bg-[#0f172a] rounded-xl border border-slate-800">
            <div className="inline-block w-8 h-8 border-4 border-slate-800 border-t-emerald-500 rounded-full animate-spin mb-4"></div>
            <p className="text-[14px] text-slate-400 font-medium">
              Loading inbound applications...
            </p>
          </div>
        ) : filteredAndSortedApplications.length === 0 ? (
          <div className="bg-[#0f172a] p-12 rounded-xl border border-slate-800 text-center">
            <div className="w-16 h-16 bg-[#0b1220] border border-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg
                className="w-8 h-8 text-slate-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-slate-100 mb-2">
              No applications match this filter
            </h3>
            <p className="text-slate-400 max-w-md mx-auto text-[14px] mb-4">
              {statusFilter === 'all' && industryFilter === 'all'
                ? 'When verified professionals apply to your open roles, their protected applications and full review history will appear here.'
                : 'Try switching status tabs or resetting your active search and timeframe filters.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-4 py-2 rounded-xl bg-emerald-500/12 text-emerald-300 text-[13px] font-semibold hover:bg-emerald-500/20 transition-colors cursor-pointer"
              >
                Reset Active Filters →
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {paginatedApplications.map((app) => {
              const appIndustry = getAppIndustry(app)
              return (
                <div key={app.id} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 px-1">
                    <span className="ss-pill-emerald">
                      Applied for: {app.jobs?.title || 'Open Role'}
                    </span>
                    {appIndustry && (
                      <span className="ss-pill-slate">
                        {appIndustry}
                      </span>
                    )}
                  </div>
                  <ApplicationRevealCard
                    app={app}
                    application={app}
                    onStatusChange={handleLocalStatusUpdate}
                    onStatusUpdated={handleLocalStatusUpdate}
                  />
                </div>
              )
            })}
          <div className="bg-[#0f172a] px-5 py-4 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px]">
            <div className="flex flex-wrap items-center gap-3 text-slate-400 font-medium">
              <span>
                Showing{' '}
                <strong className="text-slate-100 font-mono font-semibold">
                  {startIndex + 1}–{endIndex}
                </strong>{' '}
                of{' '}
                <strong className="text-slate-100 font-mono font-semibold">
                  {totalFilteredInbound}
                </strong>{' '}
                {totalFilteredInbound === 1 ? 'application' : 'applications'}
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
                      localStorage.setItem('ss_emp_apps_per_page_v1', String(nextSize))
                    } catch {}
                  }}
                  className="rounded-lg border border-slate-800 bg-[#0b1220] px-2.5 py-1 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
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
                className="px-3 py-1.5 rounded-xl border border-slate-800 bg-[#0b1220] text-slate-300 font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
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
                        className={`min-w-[32px] h-8 px-2 rounded-xl text-[13px] font-mono font-semibold border transition-colors cursor-pointer ${
                          safeCurrentPage === item
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-[#0b1220] text-slate-300 border-slate-800 hover:bg-slate-800'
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
                className="px-3 py-1.5 rounded-xl border border-slate-800 bg-[#0b1220] text-slate-300 font-semibold hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                Next →
              </button>
            </div>
          </div>
          </div>
        )}
      </div>
    </div>
  )
}