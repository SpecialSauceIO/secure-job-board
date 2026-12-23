'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  getCandidateConnectionRequests,
  respondToConnectionRequest,
  recalculatePitchMatch,
} from '@/app/dashboard/actions'
import SecureMessageThread from '@/components/SecureMessageThread'
import { CANDIDATE_DECLINE_REASONS } from '@/constants/feedback-reasons'
import { normalizeIndustryVertical } from '@/constants/industries'
import { normalizeJobEducationReq } from '@/constants/education'
import { normalizeLanguageList } from '@/constants/languages'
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

export default function CandidateRequestsInboxPage() {
  const [isMounted, setIsMounted] = useState(false)
  const [requests, setRequests] = useState<any[]>([])
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [itemsPerPage, setItemsPerPage] = useState<number>(5)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [daysFilter, setDaysFilter] = useState<number>(0)
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [appliedSearch, setAppliedSearch] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [hasActivePlan, setHasActivePlan] = useState<boolean>(true)
  const [isCandidateVerified, setIsCandidateVerified] = useState<boolean>(true)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [recalculatingId, setRecalculatingId] = useState<string | null>(null)
  const [decliningId, setDecliningId] = useState<string | null>(null)
  const [declineReasons, setDeclineReasons] = useState<Record<string, string>>({})
  const [expandedRadarIds, setExpandedRadarIds] = useState<
    Record<string, boolean>
  >({})
  const [feedback, setFeedback] = useState<
    Record<string, { type: 'success' | 'error'; text: string }>
  >({})

  const pollInFlightRef = useRef(false)

  const fetchRequests = useCallback(
    async (silent = false) => {
      if (silent) {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
        const navUntil = typeof window !== 'undefined' ? ((window as unknown as { __ssNavPendingUntil?: number }).__ssNavPendingUntil || 0) : 0
        if (Date.now() < navUntil || pollInFlightRef.current) return
      }
      pollInFlightRef.current = true
      if (!silent) setIsLoading(true)
      try {
        const res: any = await getCandidateConnectionRequests(
          daysFilter,
          appliedSearch
        )
        if (res?.data) {
          setRequests(res.data)
        }
        if (typeof res?.hasActivePlan === 'boolean') {
          setHasActivePlan(res.hasActivePlan)
        }
        if (typeof res?.isCandidateVerified === 'boolean') {
          setIsCandidateVerified(res.isCandidateVerified)
        }
      } finally {
        pollInFlightRef.current = false
        if (!silent) setIsLoading(false)
      }
    },
    [daysFilter, appliedSearch]
  )

  useEffect(() => {
    setIsMounted(true)
    try {
      const saved = Number(localStorage.getItem('ss_cand_pitches_per_page_v1'))
      if ([5, 10, 25, 50].includes(saved)) setItemsPerPage(saved)
    } catch {}
  }, [])

  useEffect(() => {
    void fetchRequests(false)
    const intervalId = setInterval(() => {
      void fetchRequests(true)
    }, 8000)
    let visTimer: ReturnType<typeof setTimeout> | null = null
    const handleVisibility = () => {
      if (visTimer) clearTimeout(visTimer)
      if (document.visibilityState === 'visible') {
        visTimer = setTimeout(() => {
          void fetchRequests(true)
        }, 450)
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      clearInterval(intervalId)
      if (visTimer) clearTimeout(visTimer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [fetchRequests])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setAppliedSearch(searchQuery.trim())
  }

  const handleRecalculateMatch = async (applicationId: string) => {
    setRecalculatingId(applicationId)
    setFeedback((prev) => {
      const copy = { ...prev }
      delete copy[applicationId]
      return copy
    })
    const res: any = await recalculatePitchMatch(applicationId)
    if (res?.error) {
      setFeedback((prev) => ({
        ...prev,
        [applicationId]: { type: 'error', text: res.error },
      }))
      setRecalculatingId(null)
      return
    }
    if (res?.data) {
      setRequests((prev) =>
        prev.map((req) =>
          req.id === applicationId
            ? {
                ...req,
                match_score: res.data.match_score,
                match_data: res.data.match_data,
              }
            : req
        )
      )
      setFeedback((prev) => ({
        ...prev,
        [applicationId]: {
          type: 'success',
          text: `TrueFit Score™ refreshed (${res.data.match_score}%).`,
        },
      }))
    }
    setRecalculatingId(null)
  }

  const [declineUndoMap, setDeclineUndoMap] = useState<Record<string, { seconds: number; reason: string }>>({})
  const declineTimersRef = useRef<Record<string, ReturnType<typeof setInterval>>>({})

  useEffect(() => {
    return () => {
      Object.values(declineTimersRef.current).forEach((t) => clearInterval(t))
    }
  }, [])

  const startDeclineWithUndo = (applicationId: string, selectedReason?: string) => {
    const chosenReason = selectedReason || declineReasons[applicationId] || CANDIDATE_DECLINE_REASONS[0]
    setDecliningId(null)
    if (declineTimersRef.current[applicationId]) {
      clearInterval(declineTimersRef.current[applicationId])
    }
    setDeclineUndoMap((prev) => ({
      ...prev,
      [applicationId]: { seconds: 10, reason: chosenReason },
    }))

    let remaining = 10
    declineTimersRef.current[applicationId] = setInterval(() => {
      remaining -= 1
      if (remaining <= 0) {
        clearInterval(declineTimersRef.current[applicationId])
        delete declineTimersRef.current[applicationId]
        setDeclineUndoMap((prev) => {
          const copy = { ...prev }
          delete copy[applicationId]
          return copy
        })
        void commitCandidateDecision(applicationId, 'declined', chosenReason)
      } else {
        setDeclineUndoMap((prev) => {
          if (!prev[applicationId]) return prev
          return {
            ...prev,
            [applicationId]: { ...prev[applicationId], seconds: remaining },
          }
        })
      }
    }, 1000)
  }

  const handleUndoDecline = (applicationId: string) => {
    if (declineTimersRef.current[applicationId]) {
      clearInterval(declineTimersRef.current[applicationId])
      delete declineTimersRef.current[applicationId]
    }
    setDeclineUndoMap((prev) => {
      const copy = { ...prev }
      delete copy[applicationId]
      return copy
    })
  }

  const handleDecision = async (applicationId: string, decision: 'accepted' | 'declined', selectedReason?: string) => {
    if (decision === 'declined') {
      startDeclineWithUndo(applicationId, selectedReason)
      return
    }
    await commitCandidateDecision(applicationId, decision, selectedReason)
  }

  const commitCandidateDecision = async (applicationId: string, decision: 'accepted' | 'declined', selectedReason?: string) => {
    setProcessingId(applicationId)
    setFeedback((prev) => {
      const copy = { ...prev }
      delete copy[applicationId]
      return copy
    })

    const chosenReason = selectedReason || declineReasons[applicationId] || CANDIDATE_DECLINE_REASONS[0]
    const res: any = await respondToConnectionRequest(applicationId, decision, chosenReason)

    if (res?.error) {
      setFeedback((prev) => ({
        ...prev,
        [applicationId]: { type: 'error', text: res.error },
      }))
      setProcessingId(null)
      return
    }

    setRequests((prev) =>
      prev.map((req) => {
        if (req.id !== applicationId) return req
        if (decision === 'declined') {
          return {
            ...req,
            status: 'rejected',
            is_revealed: false,
            match_data: {
              ...(req.match_data || {}),
              candidate_decline_reason: chosenReason,
            },
          }
        }
        return {
          ...req,
          status: 'accepted',
          is_revealed: true,
          unlocked_employer_name:
            res.unlocked_employer_name || req.unlocked_employer_name,
          unlocked_employer_domain:
            res.unlocked_employer_domain || req.unlocked_employer_domain,
          unlocked_employer_email:
            res.unlocked_employer_email || req.unlocked_employer_email,
          unlocked_candidate_email:
            res.unlocked_candidate_email || req.unlocked_candidate_email,
        }
      })
    )

    setFeedback((prev) => ({
      ...prev,
      [applicationId]: {
        type: 'success',
        text:
          decision === 'accepted'
            ? `Invitation Accepted (Ref: ${res.referenceId})! Your private chat thread is open below.`
            : `Invitation declined (Ref: ${res.referenceId}).`,
      },
    }))

    setDecliningId(null)
    setProcessingId(null)
  }

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: requests.length,
      pending: 0,
      accepted: 0,
      declined: 0,
    }
    for (const req of requests) {
      const isAccepted = req.status === 'accepted' || req.is_revealed === true
      const isDeclined = req.status === 'rejected' || req.status === 'declined'
      if (isDeclined) counts.declined += 1
      else if (isAccepted) counts.accepted += 1
      else counts.pending += 1
    }
    return counts
  }, [requests])

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      const isAccepted = req.status === 'accepted' || req.is_revealed === true
      const isDeclined = req.status === 'rejected' || req.status === 'declined'
      if (statusFilter === 'accepted') return isAccepted
      if (statusFilter === 'pending') return !isAccepted && !isDeclined
      if (statusFilter === 'declined') return isDeclined
      return true
    })
  }, [requests, statusFilter])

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
  }, [statusFilter, daysFilter, appliedSearch, filteredRequests.length])

  const totalFilteredRequests = filteredRequests.length
  const totalPages = Math.max(1, Math.ceil(totalFilteredRequests / itemsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const startIndex = (safeCurrentPage - 1) * itemsPerPage
  const endIndex = Math.min(startIndex + itemsPerPage, totalFilteredRequests)
  const paginatedRequests = filteredRequests.slice(startIndex, startIndex + itemsPerPage)

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Professional Invitations
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Verified employers invited you directly to these roles. Accepting is free and opens a private chat while keeping your resume protected.
          </p>
        </div>

        <Link
          href="/dashboard/roles"
          className="shrink-0 inline-flex items-center px-5 py-2.5 rounded-xl bg-[#0077D4] text-white text-xs font-extrabold hover:bg-sky-600 transition-colors shadow-xs"
        >
          Browse Open Roles →
        </Link>
      </header>

      {/* Verification Gate Banner */}
      {!isLoading && (!hasActivePlan || !isCandidateVerified) && (
        <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
              <span>🔒 Unlock Employer Invitations &amp; Private Chat</span>
            </div>
            <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-200/90 font-medium leading-relaxed">
              {!hasActivePlan
                ? 'Complete your $5 one-time ID verification ($0/mo free for life) to accept employer invitations.'
                : 'Your plan is active! Complete your 60-second Stripe ID check on your Dashboard to accept invitations and message employers.'}
            </p>
          </div>
          <Link
            href={!hasActivePlan ? '/dashboard/membership' : '/dashboard'}
            className="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#0077D4] hover:bg-sky-600 text-white text-xs font-extrabold transition-colors shadow-xs"
          >
            {!hasActivePlan
              ? 'Verify & Unlock ($5) →'
              : 'Complete ID Check →'}
          </Link>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Invitations' },
              { id: 'pending', label: '⚡ Pending Reply' },
              { id: 'accepted', label: '🔓 Accepted' },
              { id: 'declined', label: 'Declined' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 dark:bg-[#0077D4] text-white shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {tab.label} ({statusCounts[tab.id] ?? 0})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
              Timeframe:
            </span>
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(Number(e.target.value))}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none cursor-pointer"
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
                className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40 text-xs font-extrabold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by role title, skill, certification, location, Reference ID (SS-...), or unlocked company..."
            className="w-full min-w-0 sm:flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 sm:px-4 py-2.5 sm:py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-[#0077D4] text-white text-xs font-extrabold hover:bg-sky-600 transition-colors cursor-pointer shrink-0"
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
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Reset
            </button>
          )}
        </form>

        <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
          🛡️ Accepting employer invitations is always 100% free
        </div>
      </div>

      {/* Invitations List */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center shadow-xs">
          <div className="inline-block w-8 h-8 border-4 border-slate-300 dark:border-slate-700 border-t-sky-500 rounded-full animate-spin mb-3" />
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
            Loading your invitations...
          </p>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center shadow-xs space-y-3">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {hasActiveFilters
              ? 'No invitations match your active filters'
              : 'No employer invitations yet'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {hasActiveFilters
              ? 'Clear your active status, timeframe, or keyword filters to view all invitations.'
              : 'Keep your skills and preferences updated so verified employers can discover and invite you.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40 text-xs font-extrabold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors cursor-pointer"
            >
              Clear All Filters
            </button>
          ) : (
            <Link
              href="/dashboard/profile"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#0077D4] text-white text-xs font-extrabold hover:bg-sky-600 transition-colors"
            >
              Update My Profile →
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {paginatedRequests.map((req) => {
            const job = req.jobs || {}
            const isAccepted =
              req.status === 'accepted' || req.is_revealed === true
            const isDeclined =
              req.status === 'rejected' || req.status === 'declined'
            const vaultReleased = Boolean(
              req.match_data?.candidate_vault_released === true
            )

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
              req.match_score ?? req.match_data?.overall_score ?? null
            const radarData = req.match_data?.radar_data || null
            const showRadar = Boolean(expandedRadarIds[req.id])
            const threadMessages = Array.isArray(req.match_data?.messages)
              ? req.match_data.messages
              : []
            const cardMsg = feedback[req.id]

            const companyHeading = isAccepted
              ? req.unlocked_employer_name ||
                job.organizations?.name ||
                'Verified Employer'
              : `Protected Invitation • ${industryLabel}`

            return (
              <div
                key={req.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm overflow-hidden transition-all ${
                  isAccepted
                    ? 'border-emerald-300 dark:border-emerald-500/40 ring-1 ring-emerald-500/15'
                    : isDeclined
                    ? 'border-slate-200 dark:border-slate-800 opacity-75'
                    : rankInfo.isFounder
                    ? 'border-amber-300/90 dark:border-amber-500/40 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-500/50'
                }`}
              >
                <div className="p-4 sm:p-6 md:p-8 space-y-4">
                  {/* Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[13px] font-semibold uppercase tracking-wider ${
                            isAccepted
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white'
                          }`}
                        >
                          {isAccepted ? '🔓' : '🔒'} {companyHeading}
                        </span>

                        <RankAndFounderPill
                          level={rankInfo.level}
                          tier={rankInfo.tier}
                          isFounder={rankInfo.isFounder}
                          founderText="Founding Partner"
                          size="xs"
                        />

                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          Ref: {req.reference_id}
                        </span>

                        {req.inbound_shield_verified && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-[13px] font-semibold">
                            🛡️ Inbound Shield Verified
                          </span>
                        )}
                      </div>

                      {req.inbound_shield_memo && (
                        <p className="text-xs font-semibold text-[#0077D4] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 rounded-lg px-2.5 py-1 inline-block">
                          🔒 Your Private Link Note: {req.inbound_shield_memo}
                        </p>
                      )}

                      <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                        {job.title || 'Open Role'}
                      </h2>
                    </div>

                    <div className="flex flex-col sm:items-end gap-1 shrink-0">
                      <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-black text-sm">
                        {payBand}
                      </div>
                      {matchScore !== null && (
                        <span className="text-xs font-bold text-[#0077D4] dark:text-sky-400">
                          {matchScore}% TrueFit
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Role Metadata */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-medium">
                    <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
                      {job.work_model || 'Flexible'}
                    </span>
                    <span>•</span>
                    {job.location && (
                      <>
                        <span>{job.location}</span>
                        <span>•</span>
                      </>
                    )}
                    <span>{job.employment_type || 'Full-Time (W-2)'}</span>
                    {eduReqLabel && (
                      <>
                        <span>•</span>
                        <span>{eduReqLabel}</span>
                      </>
                    )}
                    {reqCerts && (
                      <>
                        <span>•</span>
                        <span>Certs: {reqCerts}</span>
                      </>
                    )}
                    {reqLanguages.length > 0 && (
                      <>
                        <span>•</span>
                        <span>
                          Languages:{' '}
                          {reqLanguages
                            .map(
                              (l) =>
                                `${l.language} (${l.modality.split(' ')[0]} • ${
                                  l.proficiency
                                })`
                            )
                            .join(', ')}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Role Description */}
                  {job.description && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {job.description}
                    </p>
                  )}

                  {/* Match Summary */}
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0b1220] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#0077D4] dark:text-sky-400">
                      <span>Why You Matched (TrueFit Score™)</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={recalculatingId === req.id}
                          onClick={() => void handleRecalculateMatch(req.id)}
                          className="underline hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer disabled:opacity-50"
                        >
                          {recalculatingId === req.id
                            ? 'Refreshing Score...'
                            : 'Refresh Score'}
                        </button>
                        {radarData && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRadarIds((prev) => ({
                                ...prev,
                                [req.id]: !prev[req.id],
                              }))
                            }
                            className="underline hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer"
                          >
                            {showRadar ? 'Hide Breakdown' : 'View Breakdown'}
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="leading-relaxed">
                      {req.match_data?.employer_pitch ||
                        req.match_data?.brief_analysis ||
                        'Your skills and experience matched this role’s requirements.'}
                    </p>
                  </div>

                  {/* Expandable Radar */}
                  {isMounted && showRadar && radarData && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0b1220] border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row items-center gap-4">
                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {radarData.map((item: any, idx: number) => (
                          <div
                            key={idx}
                            className="bg-white dark:bg-slate-900 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs"
                          >
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                              {item.subject}
                            </span>
                            <span className="font-black text-[#0077D4] dark:text-sky-400">
                              {item.score}%
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="w-full max-w-[240px] h-[180px] shrink-0 mx-auto">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart
                            cx="50%"
                            cy="50%"
                            outerRadius="44%"
                            margin={{ top: 14, right: 62, bottom: 14, left: 62 }}
                            data={radarData}
                          >
                            <PolarGrid stroke="#cbd5e1" />
                            <PolarAngleAxis
                              dataKey="subject"
                              tick={{ fill: '#475569', fontSize: 9, fontWeight: 600 }}
                            />
                            <PolarRadiusAxis
                              angle={30}
                              domain={[0, 100]}
                              tick={false}
                              axisLine={false}
                            />
                            <Tooltip />
                            <Radar
                              name="Match"
                              dataKey="score"
                              stroke="#0077D4"
                              strokeWidth={2}
                              fill="#10b981"
                              fillOpacity={0.3}
                            />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {/* Feedback Banner */}
                  {cardMsg && (
                    <div
                      className={`p-3 rounded-xl text-xs font-bold border ${
                        cardMsg.type === 'error'
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 border-rose-300 dark:border-rose-500/40'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40'
                      }`}
                    >
                      {cardMsg.text}
                    </div>
                  )}

                  {/* Chat Thread */}
                  {isAccepted && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              window.dispatchEvent(
                                new CustomEvent('ss:open-secure-chat', {
                                  detail: { applicationId: req.id },
                                })
                              )
                            }
                          }}
                          className="rounded-xl bg-sky-500/12 hover:bg-sky-500/20 px-3 py-1.5 text-[13px] font-semibold text-sky-300 transition cursor-pointer"
                        >
                          Open in Secure Chat →
                        </button>
                      </div>
                      <SecureMessageThread
                        applicationId={req.id}
                        referenceId={req.reference_id}
                        viewerRole="candidate"
                        initialMessages={threadMessages}
                        initialVaultReleased={true}
                        employerName={
                          req.unlocked_employer_name ||
                          job.organizations?.name ||
                          'Verified Employer'
                        }
                        employerDomain={
                          req.unlocked_employer_domain ||
                          job.organizations?.domain ||
                          null
                        }
                        employerEmail={req.unlocked_employer_email || null}
                        candidateEmail={req.unlocked_candidate_email || null}
                      />
                    </div>
                  )}

                  {/* Action Footer */}
                  {isDeclined && req.match_data?.candidate_decline_reason && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-900 dark:text-rose-200">
                      <strong className="font-extrabold">Declined Reason:</strong>{' '}
                      {req.match_data.candidate_decline_reason}
                    </div>
                  )}
                  {!isAccepted && !isDeclined && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                      {declineUndoMap[req.id] ? (
                        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 text-amber-950 dark:text-amber-200 font-bold">
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-400 text-slate-950 font-bold text-[13px] tabular-nums">
                              {declineUndoMap[req.id].seconds}s
                            </span>
                            <span>
                              Declining invitation (&ldquo;{declineUndoMap[req.id].reason}&rdquo;) in {declineUndoMap[req.id].seconds}s...
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUndoDecline(req.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#0077D4] hover:bg-sky-600 text-white font-extrabold transition-colors cursor-pointer shadow-2xs"
                            >
                              ↺ Undo ({declineUndoMap[req.id].seconds}s)
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {decliningId === req.id && (
                            <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex-1 space-y-1">
                                <label className="font-extrabold text-rose-950 dark:text-rose-200 block">
                                  Reason for declining:
                                </label>
                                <select
                                  value={declineReasons[req.id] || CANDIDATE_DECLINE_REASONS[0]}
                                  onChange={(e) =>
                                    setDeclineReasons((prev) => ({
                                      ...prev,
                                      [req.id]: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded-lg border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                                >
                                  {CANDIDATE_DECLINE_REASONS.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={processingId === req.id}
                                  onClick={() => setDecliningId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 font-bold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={processingId === req.id}
                                  onClick={() =>
                                    handleDecision(
                                      req.id,
                                      'declined',
                                      declineReasons[req.id] || CANDIDATE_DECLINE_REASONS[0]
                                    )
                                  }
                                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-extrabold hover:bg-rose-700 cursor-pointer shadow-2xs"
                                >
                                  {processingId === req.id ? 'Declining...' : 'Confirm Decline'}
                                </button>
                              </div>
                            </div>
                          )}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <span className="text-slate-500 dark:text-slate-400">
                              <strong className="text-slate-700 dark:text-slate-200">Chat First:</strong> Accepting opens a private chat while keeping your resume private.
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={processingId === req.id}
                                onClick={() => setDecliningId(req.id)}
                                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer"
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                disabled={processingId === req.id}
                                onClick={() => handleDecision(req.id, 'accepted')}
                                className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold hover:bg-emerald-500 transition-colors shadow-2xs cursor-pointer"
                              >
                                {processingId === req.id && decliningId !== req.id ? 'Connecting...' : '🔓 Accept & Chat'}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          <div className="bg-white dark:bg-slate-900 px-5 py-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400 font-medium">
              <span>
                Showing{' '}
                <strong className="text-slate-900 dark:text-white font-extrabold">
                  {startIndex + 1}–{endIndex}
                </strong>{' '}
                of{' '}
                <strong className="text-slate-900 dark:text-white font-extrabold">
                  {totalFilteredRequests}
                </strong>{' '}
                {totalFilteredRequests === 1 ? 'invitation' : 'invitations'}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300">
                <span>Per page:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    const nextSize = Number(e.target.value)
                    setItemsPerPage(nextSize)
                    setCurrentPage(1)
                    try {
                      localStorage.setItem('ss_cand_pitches_per_page_v1', String(nextSize))
                    } catch {}
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs font-extrabold text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none cursor-pointer"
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
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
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
                      <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-400 font-bold">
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
                        className={`min-w-[32px] h-8 px-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                          safeCurrentPage === item
                            ? 'bg-slate-900 dark:bg-[#0077D4] text-white border-slate-900 dark:border-sky-500'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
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
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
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
