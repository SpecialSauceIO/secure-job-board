'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { getEmployerPitches } from '@/app/dashboard/actions'
import SecureMessageThread from '@/components/SecureMessageThread'
import { normalizeIndustryVertical } from '@/constants/industries'
import {
  normalizeCandidateEducation,
  normalizeJobEducationReq,
} from '@/constants/education'
import { normalizeLanguageList } from '@/constants/languages'
import { getQuickCandidateCardRank } from '@/constants/gamification'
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

export default function EmployerSentPitchesPage() {
  const [isMounted, setIsMounted] = useState(false)
  const [pitches, setPitches] = useState<any[]>([])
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
  const hasInitialTopLockRef = useRef(false)

  useEffect(() => {
    setIsMounted(true)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    }
    try {
      const saved = Number(localStorage.getItem('ss_emp_pitches_per_page_v1'))
      if ([5, 10, 25, 50].includes(saved)) setItemsPerPage(saved)
    } catch {}
  }, [])

  const pollInFlightRef = useRef(false)

  const fetchPitches = useCallback(
    async (silent = false) => {
      if (silent) {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
        const navUntil = typeof window !== 'undefined' ? ((window as unknown as { __ssNavPendingUntil?: number }).__ssNavPendingUntil || 0) : 0
        if (Date.now() < navUntil || pollInFlightRef.current) return
      }
      pollInFlightRef.current = true
      if (!silent) setIsLoading(true)
      try {
        const res = await getEmployerPitches('all', daysFilter, appliedSearch)
        if (res?.data) {
          setPitches(res.data)
        }
      } finally {
        pollInFlightRef.current = false
        if (!silent) {
          setIsLoading(false)
          if (!hasInitialTopLockRef.current && typeof window !== 'undefined') {
            hasInitialTopLockRef.current = true
            requestAnimationFrame(() => {
              window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
            })
          }
        }
      }
    },
    [daysFilter, appliedSearch]
  )

  useEffect(() => {
    void fetchPitches(false)
    const intervalId = setInterval(() => {
      void fetchPitches(true)
    }, 8000)
    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible') {
        void fetchPitches(true)
      }
    }
    window.addEventListener('focus', handleFocusRefresh)
    document.addEventListener('visibilitychange', handleFocusRefresh)
    return () => {
      clearInterval(intervalId)
      window.removeEventListener('focus', handleFocusRefresh)
      document.removeEventListener('visibilitychange', handleFocusRefresh)
    }
  }, [fetchPitches])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setAppliedSearch(searchQuery.trim())
  }

  const statusCounts = useMemo(() => {
    let accepted = 0
    let pending = 0
    let declined = 0
    for (const p of pitches) {
      const st = p.normalized_status || (p.status === 'rejected' || p.status === 'declined' ? 'declined' : p.status === 'accepted' || p.is_revealed === true ? 'accepted' : 'pending')
      if (st === 'accepted') accepted++
      else if (st === 'declined') declined++
      else pending++
    }
    return { all: pitches.length, accepted, pending, declined }
  }, [pitches])

  const filteredPitches = useMemo(() => {
    if (statusFilter === 'all') return pitches
    return pitches.filter((p) => {
      const st = p.normalized_status || (p.status === 'rejected' || p.status === 'declined' ? 'declined' : p.status === 'accepted' || p.is_revealed === true ? 'accepted' : 'pending')
      return st === statusFilter
    })
  }, [pitches, statusFilter])

  const hasActiveFilters = statusFilter !== 'all' || daysFilter !== 0 || appliedSearch !== '' || searchQuery.trim() !== ''

  const clearAllFilters = () => {
    setStatusFilter('all')
    setDaysFilter(0)
    setSearchQuery('')
    setAppliedSearch('')
  }

  const toggleRadar = (id: string) => {
    setExpandedRadarIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  useEffect(() => {
    setCurrentPage(1)
  }, [statusFilter, daysFilter, appliedSearch, filteredPitches.length])

  const totalSentPitches = filteredPitches.length
  const totalPages = Math.max(1, Math.ceil(totalSentPitches / itemsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const startIndex = (safeCurrentPage - 1) * itemsPerPage
  const endIndex = Math.min(startIndex + itemsPerPage, totalSentPitches)
  const paginatedPitches = filteredPitches.slice(startIndex, startIndex + itemsPerPage)

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6 [overflow-anchor:none]">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
            Sent Professional Invitations
          </h1>
          <p className="text-[14px] text-slate-400 mt-1">
            Track role invitations sent to matched professionals, message accepted matches in private chat, and access unlocked resumes and contact info.
          </p>
        </div>

        <Link
          href="/dashboard/employer/search"
          className="shrink-0 inline-flex items-center px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-500 transition-colors"
        >
          + Search &amp; Invite Talent →
        </Link>
      </header>

      {/* Filter & Search Bar */}
      <div className="bg-[#0f172a] p-4 sm:p-5 rounded-xl border border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Pills */}
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b1220] p-1">
            {[
              { id: 'all', label: `All Sent Invitations (${statusCounts.all})` },
              { id: 'accepted', label: `🔓 Accepted / Thread Open (${statusCounts.accepted})` },
              { id: 'pending', label: `⏳ Pending Professional Reply (${statusCounts.pending})` },
              { id: 'declined', label: `Declined (${statusCounts.declined})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Timeframe Filter */}
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-slate-400">
              Timeframe:
            </span>
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(Number(e.target.value))}
              className="rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value={0}>All Time</option>
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
            </select>
          </div>
        </div>

        {/* Keyword Search */}
        <form
          onSubmit={handleSearchSubmit}
          className="pt-3.5 border-t border-slate-800 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by role title, skill, certification, language, Reference ID (SS-...), or unlocked professional name..."
            className="w-full min-w-0 sm:flex-1 rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 sm:px-4 py-2.5 text-[14px] font-medium text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-500 transition-colors cursor-pointer shrink-0"
          >
            Filter
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-4 py-2.5 rounded-xl border border-slate-800 bg-[#0b1220] text-slate-300 text-[13px] font-semibold hover:bg-slate-800 cursor-pointer shrink-0"
            >
              Clear Filters
            </button>
          )}
        </form>
      </div>

      {/* Pitches List */}
      {isLoading ? (
        <div className="bg-[#0f172a] p-12 rounded-xl border border-slate-800 text-center">
          <div className="inline-block w-8 h-8 border-4 border-slate-800 border-t-emerald-500 rounded-full animate-spin mb-3" />
          <p className="text-[14px] font-medium text-slate-400">
            Loading sent invitations...
          </p>
        </div>
      ) : filteredPitches.length === 0 ? (
        <div className="bg-[#0f172a] p-12 rounded-xl border border-slate-800 text-center space-y-3">
          <h3 className="text-lg font-semibold text-slate-100">
            No sent invitations match your current filter
          </h3>
          <p className="text-[14px] text-slate-400 max-w-md mx-auto">
            Browse the anonymous passive talent directory to run TrueFit Score™ checks and send direct Professional Invitations.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center px-4 py-2.5 rounded-xl border border-slate-800 bg-[#0b1220] text-slate-300 text-[13px] font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
            <Link
              href="/dashboard/employer/search"
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-500 transition-colors"
            >
              Search Passive Talent Pool →
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {paginatedPitches.map((pitch) => {
            const candidate = pitch.profiles || {}
            const job = pitch.jobs || {}
            const isAccepted = pitch.normalized_status === 'accepted'
            const isDeclined = pitch.normalized_status === 'declined'
            const vaultReleased = Boolean(
              pitch.match_data?.candidate_vault_released === true
            )
            const displayId = String(pitch.candidate_id || 'ANON')
              .split('-')[0]
              .toUpperCase()

            const rankInfo = getQuickCandidateCardRank(candidate)

            const rawIndustry =
              candidate.industry_vertical ||
              job.industry ||
              job.job_meta?.industry ||
              ''
            const industryLabel = rawIndustry
              ? normalizeIndustryVertical(rawIndustry)
              : ''

            const candidateEdu = candidate.education_level
              ? normalizeCandidateEducation(candidate.education_level)
              : ''
            const candidateCerts = candidate.certifications
              ? String(candidate.certifications).trim()
              : ''
            const candidateLanguages = normalizeLanguageList(
              candidate.languages,
              true
            )
            const jobEduReq =
              job.education_req || job.job_meta?.education_req
                ? normalizeJobEducationReq(
                    job.education_req || job.job_meta?.education_req
                  )
                : ''

            const candidateSkills: string[] =
              Array.isArray(candidate.structured_skills) &&
              candidate.structured_skills.length > 0
                ? candidate.structured_skills
                    .filter((s: any) => !(s && (s._ss_meta || s._ss_pref_meta)))
                    .map((s: any) =>
                      typeof s === 'string' ? s : s.skill || s.name || ''
                    )
                    .filter(Boolean)
                : typeof candidate.skills === 'string'
                ? candidate.skills
                    .split(',')
                    .map((s: string) => s.trim())
                    .filter(Boolean)
                : []

            const matchScore =
              pitch.match_score ?? pitch.match_data?.overall_score ?? null
            const radarData = pitch.match_data?.radar_data || null
            const showRadar = Boolean(expandedRadarIds[pitch.id])
            const threadMessages = Array.isArray(pitch.match_data?.messages)
              ? pitch.match_data.messages
              : []

            const candidateDisplayName =
              pitch.unlocked_candidate_name ||
              candidate?.full_name ||
              'Verified Professional'

            return (
              <div
                key={pitch.id}
                className={`bg-[#0f172a] rounded-xl border border-slate-800 overflow-hidden transition-all ${
                  isAccepted
                    ? 'ss-rail-emerald'
                    : isDeclined
                    ? 'ss-rail-rose opacity-85'
                    : 'ss-rail-amber'
                }`}
              >
                <div className="p-5 sm:p-6 space-y-4">
                  {/* Top Bar: Clean Inline Role, Ref, Date + Match & Status */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800 text-[13px] font-medium text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-slate-100 font-semibold">
                        Invited Role: {job.title || 'Open Role'}
                      </span>
                      <span className="text-slate-700">·</span>
                      <span className="font-mono text-slate-400">
                        Ref: {pitch.reference_id}
                      </span>
                      <span className="text-slate-700">·</span>
                      <span>
                        Sent {new Date(pitch.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {Boolean(pitch?.via_talent_shield || pitch?.match_data?.via_talent_shield) && (
                        <span className="ss-pill-emerald">
                          🛡️ Verified Hiring Bridge
                        </span>
                      )}
                      {matchScore !== null && (
                        <span className="ss-pill-sky font-mono">
                          {matchScore}% TrueFit™
                        </span>
                      )}

                      {isAccepted && (
                        <span className="ss-pill-emerald">
                          ✓ Accepted · Full Identity &amp; Resume Shared
                        </span>
                      )}

                      {!isAccepted && !isDeclined && (
                        <span className="ss-pill-amber">
                          ⏳ Awaiting Professional Reply
                        </span>
                      )}

                      {isDeclined && (
                        <span className="ss-pill-rose">
                          Declined
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Professional Header + Rank & Verified */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl font-semibold text-slate-100">
                          {candidateDisplayName}
                        </h2>

                        <RankAndFounderPill
                          level={rankInfo.level}
                          tier={rankInfo.tier}
                          isFounder={rankInfo.isFounder}
                          founderText="Founding Member"
                          size="xs"
                        />

                        {(Boolean(candidate?.identity_verified === true || String(candidate?.identity_verified) === "true" || candidate?.is_verified === true || String(candidate?.is_verified) === "true" || isAccepted)) ? (
                            <span className="ss-pill-emerald">
                              ✓ Biometric ID Verified
                            </span>
                          ) : (
                            <span className="ss-pill-sky">
                              Verified Profile
                            </span>
                          )}
                      </div>

                      {/* Clean Inline Metadata Row */}
                      <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-slate-400">
                        {industryLabel && (
                          <>
                            <span className="text-slate-200">{industryLabel}</span>
                            <span className="text-slate-700">·</span>
                          </>
                        )}
                        {candidate.experience_years && (
                          <>
                            <span className="font-mono text-slate-200">{candidate.experience_years} Yrs Exp</span>
                            <span className="text-slate-700">·</span>
                          </>
                        )}
                        <span className="text-emerald-300 font-mono font-semibold">
                          Min: $
                          {candidate.min_salary_expectation
                            ? (candidate.min_salary_expectation / 1000).toFixed(
                                0
                              ) + 'k'
                            : 'Open'}
                        </span>
                        <span className="text-slate-700">·</span>
                        <span className="capitalize">
                          Prefers {candidate.preferred_work_model || 'Flexible'}
                        </span>
                        {candidate.location && (
                          <>
                            <span className="text-slate-700">·</span>
                            <span>{candidate.location}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {Boolean(pitch?.talent_shield_memo) && (
                    <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber px-4 py-3 text-[13px] text-slate-300">
                      <strong className="text-amber-300 font-semibold">🔒 Private Hiring-Team Note (Employer-Only):</strong>{' '}
                      {String(pitch.talent_shield_memo)}
                    </div>
                  )}

                  {/* Clean Inline Credentials Row (Education, Certs, Languages) */}
                  {(candidateEdu ||
                    candidateCerts ||
                    candidateLanguages.length > 0 ||
                    jobEduReq) && (
                    <div className="text-[13px] text-slate-400 pt-1 font-medium flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {candidateEdu && (
                        <span>
                          <strong className="text-slate-200">Education:</strong>{' '}
                          {candidateEdu}
                        </span>
                      )}
                      {candidateCerts && (
                        <span>
                          <strong className="text-slate-200">Certs:</strong>{' '}
                          {candidateCerts}
                        </span>
                      )}
                      {candidateLanguages.length > 0 && (
                        <span>
                          <strong className="text-slate-200">Languages:</strong>{' '}
                          {candidateLanguages
                            .map(
                              (l) =>
                                `${l.language} (${l.modality.split(' ')[0]} · ${
                                  l.proficiency
                                })`
                            )
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Professional Decline Feedback Banner */}
                  {isDeclined && (
                    <div className="px-4 py-3 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-rose text-[13px] text-rose-300 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-rose-200 mr-2">
                          📋 Professional Decline Reason:
                        </span>
                        <span className="font-medium">
                          {pitch.match_data?.candidate_decline_reason ||
                            'Professional passed on this Professional Invitation'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Private Chat Thread (When Accepted) */}
                  {isAccepted && (
                    <SecureMessageThread
                      applicationId={pitch.id}
                      referenceId={pitch.reference_id}
                      viewerRole="employer"
                      initialMessages={threadMessages}
                      initialVaultReleased={true}
                      candidateDisplayName={candidateDisplayName}
                      candidateFullName={candidateDisplayName}
                      candidateEmail={pitch.unlocked_candidate_email || null}
                      employerEmail={pitch.unlocked_employer_email || null}
                      initialResumeUrl={candidate.resume_url || null}
                    />
                  )}

                  {/* TrueFit Score™ Summary & 5-Point Radar Toggle */}
                  <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-sky text-[13px] text-slate-300 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-sky-300">
                      <span>5-Point TrueFit Score™ Assessment</span>
                      {radarData && (
                        <button
                          type="button"
                          onClick={() => toggleRadar(pitch.id)}
                          className="underline cursor-pointer hover:text-sky-200"
                        >
                          {showRadar ? 'Hide TrueFit™ Breakdown' : 'View TrueFit™ Breakdown'}
                        </button>
                      )}
                    </div>
                    <p className="leading-relaxed">
                      {toEmployerPerspective(
    pitch.match_data?.employer_brief_analysis ||
      pitch.match_data?.brief_analysis ||
      "Professional matched role requirements and dealbreakers."
  )}
                    </p>
                  </div>

                  {isMounted && showRadar && radarData && (
                    <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 flex flex-col lg:flex-row items-center gap-4">
                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {radarData.map((item: any, idx: number) => (
                          <div
                            key={idx}
                            className="bg-[#0f172a] px-3.5 py-2.5 rounded-xl border border-slate-800 flex justify-between items-center text-[13px]"
                          >
                            <span className="font-medium text-slate-300">
                              {item.subject}
                            </span>
                            <span className="font-mono font-semibold text-sky-300">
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
                            outerRadius="44%" margin={{ top: 14, right: 62, bottom: 14, left: 62 }}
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
                              name="Match"
                              dataKey="score"
                              stroke="#38bdf8"
                              strokeWidth={2}
                              fill="#10b981"
                              fillOpacity={0.3}
                            />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {/* Professional Bio & Clean Skill List */}
                  {candidate.bio && (
                    <p className="text-[14px] text-slate-300 leading-relaxed line-clamp-2">
                      {candidate.bio}
                    </p>
                  )}

                  {candidateSkills.length > 0 && (
                    <div className="text-[13px] text-slate-400 pt-2 border-t border-slate-800">
                      <strong className="text-slate-200">Core Skills:</strong>{' '}
                      {candidateSkills.join(' · ')}
                    </div>
                  )}
                </div>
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
                  {totalSentPitches}
                </strong>{' '}
                {totalSentPitches === 1 ? 'invitation' : 'invitations'}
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
                      localStorage.setItem('ss_emp_pitches_per_page_v1', String(nextSize))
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
  )
}

function toEmployerPerspective(text?: string | null): string {
  if (!text) return "";
  let s = String(text).trim();
  if (!s) return "";
  s = s
    .replace(/\bYour anonymous profile and skill matrix\b/gi, "This professional's anonymous profile and skill matrix")
    .replace(/\bYour profile\b/g, "The professional's profile")
    .replace(/\byour profile\b/g, "the professional's profile")
    .replace(/\bYour background\b/g, "The professional's background")
    .replace(/\byour background\b/g, "the professional's background")
    .replace(/\bYour experience\b/g, "The professional's experience")
    .replace(/\byour experience\b/g, "the professional's experience")
    .replace(/\bYou are\b/g, "This professional is")
    .replace(/\byou are\b/g, "this professional is")
    .replace(/\bYou're\b/g, "This professional is")
    .replace(/\byou're\b/g, "this professional is")
    .replace(/\bYou have\b/g, "This professional has")
    .replace(/\byou have\b/g, "this professional has")
    .replace(/\bYou've\b/g, "This professional has")
    .replace(/\byou've\b/g, "this professional has")
    .replace(/\bYou bring\b/g, "This professional brings")
    .replace(/\byou bring\b/g, "this professional brings")
    .replace(/\bYou matched\b/g, "This professional matched")
    .replace(/\byou matched\b/g, "this professional matched")
    .replace(/\bYou demonstrate\b/g, "This professional demonstrates")
    .replace(/\byou demonstrate\b/g, "this professional demonstrates")
    .replace(/\bYou possess\b/g, "This professional possesses")
    .replace(/\byou possess\b/g, "this professional possesses")
    .replace(/\bYou meet\b/g, "This professional meets")
    .replace(/\byou meet\b/g, "this professional meets")
    .replace(/\bYou exceed\b/g, "This professional exceeds")
    .replace(/\byou exceed\b/g, "this professional exceeds")
    .replace(/\bYou lack\b/g, "This professional lacks")
    .replace(/\byou lack\b/g, "this professional lacks")
    .replace(/\bYou hold\b/g, "This professional holds")
    .replace(/\byou hold\b/g, "this professional holds")
    .replace(/\bYou\b/g, "This professional")
    .replace(/\byou\b/g, "the professional")
    .replace(/\bYour\b/g, "The professional's")
    .replace(/\byour\b/g, "their");
  return s;
}
