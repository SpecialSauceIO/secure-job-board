'use client'

import { EMPLOYER_ARCHIVE_REASONS } from '@/constants/feedback-reasons'
import { useState, useEffect, useRef } from 'react'
import {
  revealProfile,
  updateInboundApplicationDecision,
} from '@/app/dashboard/actions'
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

const PILLAR_SUBTITLES: Record<string, string> = {
  'Core Competencies': 'Role skills, tools & functional capabilities',
  'Skill Tenure': 'Years in core required skills + maturity',
  'Logistics & Pay': 'Work model, location, pay & start window',
  'Industry & Creds': 'Vertical familiarity, education & certs',
  'Execution & Comm.': 'Ownership, collaboration & language fluency',
}

function normalizePillarLabel(raw?: string): string {
  const s = String(raw || '').trim().toLowerCase()
  if (s.includes('technical') || s.includes('competenc')) return 'Core Competencies'
  if (s.includes('experience') || s.includes('tenure')) return 'Skill Tenure'
  if (s.includes('role') || s.includes('logistic') || s.includes('alignment')) return 'Logistics & Pay'
  if (s.includes('domain') || s.includes('industry') || s.includes('cred')) return 'Industry & Creds'
  if (s.includes('culture') || s.includes('soft') || s.includes('execution') || s.includes('comm')) return 'Execution & Comm.'
  return raw || 'Core Competencies'
}


function maskFirstInitial(fullName?: string | null): string {
  if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
    return 'Verified Professional'
  }
  const parts = fullName.trim().split(/\s+/)
  if (parts.length === 1) return parts[0]
  const lastPart = parts[parts.length - 1] || ''
  const lastInitial = lastPart.charAt(0).toUpperCase()
  return lastInitial ? `${parts[0]} ${lastInitial}.` : parts[0]
}

function safeFormatDate(rawDate?: any): string {
  if (!rawDate) return 'Recently'
  try {
    const d = new Date(rawDate)
    if (isNaN(d.getTime())) return 'Recently'
    return d.toLocaleDateString()
  } catch {
    return 'Recently'
  }
}

function normalizeCandidateAvailability(raw?: any): string {
  const val = String(raw || '').trim()
  if (!val) return '2 Weeks Notice (Standard)'
  const lower = val.toLowerCase()
  if (lower.includes('pause') || lower.includes('not accepting')) {
    return 'Paused (Not Accepting Invitations)'
  }
  if (lower.includes('immediate') || lower.includes('actively')) {
    return 'Actively Looking (Immediate)'
  }
  if (lower.includes('2 week') || lower.includes('two week') || lower.includes('standard')) {
    return '2 Weeks Notice (Standard)'
  }
  if (lower.includes('30') || lower.includes('open to offers') || lower.includes('passive')) {
    return 'Open to Offers (30+ Days)'
  }
  return val
}

function getAvailabilityBadgeClasses(raw?: any): string {
  const norm = normalizeCandidateAvailability(raw).toLowerCase()
  if (norm.includes('paused')) {
    return 'ss-pill-rose'
  }
  if (norm.includes('immediate') || norm.includes('actively')) {
    return 'ss-pill-emerald'
  }
  if (norm.includes('30+') || norm.includes('open to offers')) {
    return 'ss-pill-amber'
  }
  return 'ss-pill-sky'
}

export function ApplicationRevealCard({
  app: appProp,
  application: applicationProp,
  onStatusUpdated,
}: {
  app?: any
  application?: any
  onStatusChange?: (
    applicationId: string,
    newStatus: 'unrevealed' | 'unlocked' | 'shortlisted' | 'rejected'
  ) => void
  onStatusUpdated?: (
    applicationId: string,
    newStatus: 'unrevealed' | 'unlocked' | 'shortlisted' | 'rejected'
  ) => void
}) {
  const app = appProp || applicationProp || {}

  const [isMounted, setIsMounted] = useState(false)
  const [isRevealed, setIsRevealed] = useState<boolean>(true)
  const [status, setStatus] = useState<
    'unrevealed' | 'unlocked' | 'shortlisted' | 'rejected'
  >(
    app?.status === 'rejected' || app?.status === 'declined'
      ? 'rejected'
      : app?.status === 'accepted' || app?.status === 'shortlisted' || app?.normalized_status === 'shortlisted'
      ? 'shortlisted'
      : 'unlocked'
  )
  const [isProcessing, setIsProcessing] = useState(false)
  const [showRadar, setShowRadar] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showArchivePrompt, setShowArchivePrompt] = useState(false)
  const [archiveReason, setArchiveReason] = useState<string>(
    app?.match_data?.employer_archive_reason || EMPLOYER_ARCHIVE_REASONS[0]
  )

  const [unlockedName, setUnlockedName] = useState<string | null>(
    app?.unlocked_candidate_name || app?.profiles?.full_name || null
  )
  const [unlockedEmail, setUnlockedEmail] = useState<string | null>(
    app?.unlocked_candidate_email || null
  )
  const [unlockedResumeUrl, setUnlockedResumeUrl] = useState<string | null>(
    app?.profiles?.resume_url || null
  )

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    setIsRevealed(true)
    if (app?.normalized_status) {
      setStatus(app.normalized_status === 'unrevealed' ? 'unlocked' : app.normalized_status)
    }
    if (app?.unlocked_candidate_name || app?.profiles?.full_name) {
      setUnlockedName(app.unlocked_candidate_name || app.profiles?.full_name)
    }
    if (app?.unlocked_candidate_email) {
      setUnlockedEmail(app.unlocked_candidate_email)
    }
    if (app?.profiles?.resume_url) {
      setUnlockedResumeUrl(app.profiles.resume_url)
    }
  }, [app])

  const candidate =
    (Array.isArray(app?.profiles) ? app.profiles[0] : app?.profiles) || {}
  const job = (Array.isArray(app?.jobs) ? app.jobs[0] : app?.jobs) || {}

  const displayId = String(app?.candidate_id || candidate?.id || 'ANON')
    .split('-')[0]
    .toUpperCase()

  const referenceId =
    app?.reference_id ||
    `SS-${String(app?.id || '00000000')
      .replace(/-/g, '')
      .substring(0, 8)
      .toUpperCase()}`

  const matchScore =
    app?.match_score ?? app?.match_data?.overall_score ?? null
  const radarData = Array.isArray(app?.match_data?.radar_data)
    ? app.match_data.radar_data.map((d: any) => ({
        ...d,
        subject: normalizePillarLabel(d?.subject),
      }))
    : null
  const briefAnalysis = toEmployerPerspective(
    app?.match_data?.employer_brief_analysis ||
      app?.match_data?.brief_analysis ||
      app?.employer_pitch ||
      "Professional profile evaluated against role requirements."
  )

  const vaultReleased = true
  const legalNameMatchStatus = String(
    app?.match_data?.legal_name_match_status || ''
  )
  const legalNameMatchLabel = String(
    app?.match_data?.legal_name_match_label || ''
  )
  const threadMessages = Array.isArray(app?.match_data?.messages)
    ? app.match_data.messages
    : []

  const rawCandidateIndustry =
    candidate?.industry_vertical ||
    job?.industry ||
    job?.job_meta?.industry ||
    ''
  const candidateIndustry = rawCandidateIndustry
    ? normalizeIndustryVertical(rawCandidateIndustry)
    : ''

  const candidateEducation = candidate?.education_level
    ? normalizeCandidateEducation(candidate.education_level)
    : ''
  const candidateCertifications = candidate?.certifications
    ? String(candidate.certifications).trim()
    : ''
  const candidateLanguages = normalizeLanguageList(candidate?.languages, true)
  const jobEducationReq =
    job?.education_req || job?.job_meta?.education_req
      ? normalizeJobEducationReq(
          job.education_req || job.job_meta?.education_req
        )
      : ''

  const rankInfo = getQuickCandidateCardRank(candidate)

  const candidateSkills: string[] =
    Array.isArray(candidate?.structured_skills) &&
    candidate.structured_skills.length > 0
      ? candidate.structured_skills
          .filter((s: any) => !(s && (s._ss_meta || s._ss_pref_meta)))
          .map((s: any) =>
            typeof s === 'string' ? s : s?.skill || s?.name || ''
          )
          .filter((str: string) => str && !String(str).startsWith('__SS_'))
      : typeof candidate?.skills === 'string'
      ? candidate.skills
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean)
      : []

  const isCandidateVerified = Boolean(
    candidate?.identity_verified === true ||
      String(candidate?.identity_verified) === 'true' ||
      candidate?.is_verified === true ||
      String(candidate?.is_verified) === 'true'
  )

  const stageAwareDisplayName =
    unlockedName ||
    app?.match_data?.candidate_full_name ||
    candidate?.full_name ||
    'Verified Professional'

  const handleUnlock = async () => {
    if (!app?.id) return
    setIsProcessing(true)
    setErrorMsg(null)

    const formData = new FormData()
    formData.append('application_id', String(app.id))

    const res: any = await revealProfile(formData)
    if (res?.error) {
      setErrorMsg(res.error)
      setIsProcessing(false)
      return
    }

    setIsRevealed(true)
    setStatus('unlocked')
    if (res?.candidate_full_name) setUnlockedName(res.candidate_full_name)
    if (res?.candidate_contact_email)
      setUnlockedEmail(res.candidate_contact_email)
    if (res?.resume_url) setUnlockedResumeUrl(res.resume_url)

    onStatusUpdated?.(String(app.id), 'unlocked')
    setIsProcessing(false)
  }

  const [archiveUndoSeconds, setArchiveUndoSeconds] = useState<number | null>(null)
  const archiveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pendingArchiveReasonRef = useRef<string>(archiveReason)

  const clearArchiveTimer = () => {
    if (archiveTimerRef.current) {
      clearInterval(archiveTimerRef.current)
      archiveTimerRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      clearArchiveTimer()
    }
  }, [])

  const startArchiveWithUndo = (selectedReason?: string) => {
    const chosen = selectedReason || archiveReason
    pendingArchiveReasonRef.current = chosen
    setArchiveReason(chosen)
    setShowArchivePrompt(false)
    setErrorMsg(null)
    clearArchiveTimer()
    setArchiveUndoSeconds(10)

    let remaining = 10
    archiveTimerRef.current = setInterval(() => {
      remaining -= 1
      if (remaining <= 0) {
        clearArchiveTimer()
        setArchiveUndoSeconds(null)
        void commitDecision('rejected', pendingArchiveReasonRef.current)
      } else {
        setArchiveUndoSeconds(remaining)
      }
    }, 1000)
  }

  const handleUndoArchive = () => {
    clearArchiveTimer()
    setArchiveUndoSeconds(null)
  }

  const commitDecision = async (
    decision: 'shortlisted' | 'rejected' | 'unlocked',
    selectedReason?: string
  ) => {
    if (!app?.id) return
    setIsProcessing(true)
    setErrorMsg(null)
    try {
      const res: any = await updateInboundApplicationDecision(
        String(app.id),
        decision,
        selectedReason || archiveReason
      )
      if (res?.error) {
        setErrorMsg(res.error)
        return
      }

      setStatus(decision)
      if (decision === 'shortlisted' || decision === 'unlocked') {
        setIsRevealed(true)
      }
      setShowArchivePrompt(false)
      onStatusUpdated?.(String(app.id), decision)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update application status.')
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDecision = async (
    decision: 'shortlisted' | 'rejected' | 'unlocked',
    selectedReason?: string
  ) => {
    if (decision === 'rejected') {
      startArchiveWithUndo(selectedReason)
      return
    }
    await commitDecision(decision, selectedReason)
  }

  return (
    <div
      className={`bg-[#0f172a] rounded-xl border border-slate-800 overflow-hidden transition-all ${
        status === 'shortlisted'
          ? 'ss-rail-emerald'
          : status === 'unlocked'
          ? 'ss-rail-emerald'
          : status === 'rejected'
          ? 'ss-rail-rose opacity-85'
          : 'ss-rail-amber'
      }`}
    >
      <div className="p-5 sm:p-6 space-y-4">
        {/* Top Row: Role, Ref, Date, and Match Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800 text-[13px] font-medium text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-slate-300 font-semibold">Ref: {referenceId}</span>
            <span className="hidden sm:inline text-slate-700">·</span>
            <span>Applied {safeFormatDate(app?.created_at)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {Boolean(app?.via_talent_shield || app?.match_data?.via_talent_shield) && (
              <span className="ss-pill-emerald">
                🛡️ Direct ATS Role Link
              </span>
            )}
            {matchScore !== null && (
              <span className="ss-pill-sky font-mono">
                {matchScore}% TrueFit™
              </span>
            )}
            {status === 'unrevealed' && (
              <span className="ss-pill-amber">
                Protected Application
              </span>
            )}
            {status === 'unlocked' && (
              <span className="ss-pill-emerald">
                💬 Private Chat Open
              </span>
            )}
            {status === 'shortlisted' && (
              <span className="ss-pill-emerald">
                ★ Shortlisted
              </span>
            )}
            {status === 'rejected' && (
              <span className="ss-pill-rose">Archived</span>
            )}
          </div>
        </div>

        {/* Professional Identity Header + Rank & Verified */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold text-slate-100">
                {stageAwareDisplayName}
              </h2>

              <RankAndFounderPill
                level={rankInfo.level}
                tier={rankInfo.tier}
                isFounder={rankInfo.isFounder}
                founderText="Founding Member"
                size="xs"
              />

              {isCandidateVerified && (
                <span className="ss-pill-emerald">
                  ✓ Verified
                </span>
              )}
            </div>

            {/* Clean Inline Metadata */}
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-slate-400">
              {candidateIndustry && <span className="text-slate-200">{candidateIndustry}</span>}
              {candidateIndustry && <span className="text-slate-700">·</span>}
              {candidate?.experience_years && (
                <>
                  <span className="font-mono text-slate-200">{candidate.experience_years} Yrs Exp</span>
                  <span className="text-slate-700">·</span>
                </>
              )}
              <span className="text-emerald-300 font-mono font-semibold">
                Min: $
                {(candidate?.min_salary_expectation || candidate?.min_salary || candidate?.desired_salary)
                  ? (Number(candidate?.min_salary_expectation || candidate?.min_salary || candidate?.desired_salary) / 1000).toFixed(
                      0
                    ) + 'k'
                  : 'Open'}
              </span>
              <span className="text-slate-700">·</span>
              <span className="capitalize">
                Prefers {candidate?.preferred_work_model || 'Any'}
              </span>
              <span className="text-slate-700">·</span>
              <span
                className={getAvailabilityBadgeClasses(
                  candidate?.availability_window
                )}
              >
                ⚡ {normalizeCandidateAvailability(candidate?.availability_window)}
              </span>
              {candidate?.location && (
                <>
                  <span className="text-slate-700">·</span>
                  <span>{candidate.location}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Clean Inline Credentials Line (Education, Certs, Languages) */}
        {(candidateEducation ||
          candidateCertifications ||
          candidateLanguages.length > 0) && (
          <div className="text-[13px] text-slate-400 pt-1 font-medium flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {candidateEducation && (
              <span>
                <strong className="text-slate-200">Education:</strong>{' '}
                {candidateEducation}
              </span>
            )}
            {candidateCertifications && (
              <span>
                <strong className="text-slate-200">Certs:</strong>{' '}
                {candidateCertifications}
              </span>
            )}
            {candidateLanguages.length > 0 && (
              <span>
                <strong className="text-slate-200">Languages:</strong>{' '}
                {candidateLanguages
                  .map(
                    (l) =>
                      `${l.language} (${String(l?.modality || 'Spoken & Written').split(' ')[0]} · ${
                        l.proficiency
                      })`
                  )
                  .join(', ')}
              </span>
            )}
          </div>
        )}

        {Boolean(app?.talent_shield_memo) && (
          <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber px-4 py-3 text-[13px] text-slate-300">
            <strong className="text-amber-300 font-semibold">🔒 Private Hiring-Team Note (Employer-Only):</strong>{' '}
            {String(app.talent_shield_memo)}
          </div>
        )}

        {/* VERIFIED DOSSIER BAR (FULL IDENTITY FROM SECOND ONE) */}
        {status !== 'rejected' && (
          <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[14px]">
                <span className="font-semibold text-slate-100">
                  {stageAwareDisplayName}
                </span>
                {unlockedEmail && (
                  <>
                    <span className="text-slate-600">·</span>
                    <a
                      href={`mailto:${unlockedEmail}`}
                      className="font-medium text-emerald-400 hover:text-emerald-300 hover:underline"
                    >
                      {unlockedEmail}
                    </a>
                  </>
                )}
              </div>
              {unlockedResumeUrl && (
                <a
                  href={unlockedResumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-300 transition"
                >
                  Download Resume ↗
                </a>
              )}
            </div>
            {legalNameMatchLabel && (
              <div>
                <span
                  className={
                    legalNameMatchStatus === 'different_name_review'
                      ? 'ss-pill-amber'
                      : 'ss-pill-emerald'
                  }
                >
                  {legalNameMatchStatus === 'different_name_review' ? '⚠️' : '✓'}{' '}
                  {legalNameMatchLabel}
                </span>
              </div>
            )}
          </div>
        )}

        {/* SECURE MESSAGE THREAD */}
        {status !== 'rejected' && app?.id && (
          <div className="space-y-2">
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(
                      new CustomEvent('ss:open-secure-chat', {
                        detail: { applicationId: String(app.id) },
                      })
                    )
                  }
                }}
                className="rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3 py-1.5 text-[13px] font-semibold text-emerald-300 transition cursor-pointer"
              >
                Open in Secure Chat →
              </button>
            </div>
            <SecureMessageThread
              applicationId={String(app.id)}
              referenceId={referenceId}
              viewerRole="employer"
              initialMessages={threadMessages}
              initialVaultReleased={true}
              candidateDisplayName={stageAwareDisplayName}
              candidateFullName={stageAwareDisplayName}
              candidateEmail={unlockedEmail}
              employerEmail={app?.unlocked_employer_email || null}
              initialResumeUrl={unlockedResumeUrl}
            />
          </div>
        )}

        {/* TrueFit Score™ Summary */}
        <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-sky text-[13px] text-slate-300 space-y-1.5">
          <div className="flex items-center justify-between font-semibold text-sky-300">
            <span>TrueFit Score™ Summary</span>
            {radarData && (
              <button
                type="button"
                onClick={() => setShowRadar((prev) => !prev)}
                className="underline cursor-pointer hover:text-sky-200"
              >
                {showRadar ? 'Hide TrueFit™ Breakdown' : 'View TrueFit™ Breakdown'}
              </button>
            )}
          </div>
          <p className="leading-relaxed">{briefAnalysis}</p>
        </div>

        {/* Expandable Radar */}
        {isMounted && showRadar && radarData && (
          <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 flex flex-col lg:flex-row items-center gap-4">
            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
              {radarData.map((item: any, idx: number) => (
                <div
                  key={idx}
                  className="bg-[#0f172a] px-3.5 py-2.5 rounded-xl border border-slate-800 flex justify-between items-center text-[13px]"
                >
                  <div>
                    <span className="font-semibold text-slate-200 block">
                      {item.subject}
                    </span>
                    {PILLAR_SUBTITLES[item.subject] && (
                      <span className="text-[13px] text-slate-400 block">
                        {PILLAR_SUBTITLES[item.subject]}
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-semibold text-sky-300">
                    {item.score}%
                  </span>
                </div>
              ))}
            </div>
            <div className="w-full max-w-[340px] h-[220px] shrink-0 mx-auto">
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
                    tick={{ fill: '#cbd5e1', fontSize: 10, fontWeight: 600 }}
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

        {/* Professional Bio Preview */}
        <p className="text-[14px] text-slate-300 leading-relaxed line-clamp-2">
          {candidate?.bio || 'No summary bio provided.'}
        </p>

        {/* Error Banner */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-rose text-rose-300 text-[13px] font-medium">
            {errorMsg}
          </div>
        )}

        {/* Action Bar */}
        {status === 'rejected' && archiveReason && (
          <div className="px-4 py-3 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-rose text-[13px] text-rose-300 flex items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-rose-200">Archived Reason Shared with Professional:</strong> {archiveReason}
            </span>
          </div>
        )}
        {showArchivePrompt && status !== 'rejected' && (
          <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-rose flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
            <div className="flex-1 space-y-1.5">
              <label className="font-semibold text-rose-200 block">
                Select Reason for Archiving (Shared with Professional):
              </label>
              <select
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] font-medium text-slate-100 focus:outline-none focus:border-rose-500"
              >
                {EMPLOYER_ARCHIVE_REASONS.map((r: string) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => setShowArchivePrompt(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-800 bg-[#0f172a] text-slate-300 font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleDecision('rejected', archiveReason)}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-semibold hover:bg-rose-500 cursor-pointer"
              >
                {isProcessing ? 'Archiving...' : 'Confirm Archive'}
              </button>
            </div>
          </div>
        )}
        <div className="pt-3.5 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
          {archiveUndoSeconds !== null ? (
            <div className="w-full p-3.5 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-amber flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-200 font-medium">
                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono font-semibold text-[13px]">
                  {archiveUndoSeconds}s
                </span>
                <span>
                  Archiving application (&ldquo;{archiveReason}&rdquo;) in {archiveUndoSeconds}s...
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleUndoArchive}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors cursor-pointer"
                >
                  ↺ Undo Archive ({archiveUndoSeconds}s)
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full">
              <span className="text-slate-400 font-medium">
                {status === 'shortlisted'
                  ? '★ Professional is Shortlisted.'
                  : status === 'rejected'
                  ? `Archived (${archiveReason})`
                  : '✓ Verified Dossier & Private Chat Active.'}
              </span>
              <div className="flex items-center gap-2">
                {status !== 'shortlisted' && status !== 'rejected' && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleDecision('shortlisted')}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-500 cursor-pointer"
                  >
                    ★ Shortlist
                  </button>
                )}
                {status !== 'rejected' ? (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setShowArchivePrompt(true)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-800 bg-[#0b1220] text-slate-300 font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    Archive
                  </button>
                ) : (
                  <span className="ss-pill-slate">
                    Decision Finalized
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ApplicationRevealCard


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
