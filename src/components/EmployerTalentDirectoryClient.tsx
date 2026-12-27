'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import EmployerCandidateSearch from '@/components/EmployerCandidateSearch'
import EmployerPitchesPage from '@/app/dashboard/employer/pitches/page'
import {
  ATS_PIPELINE_STAGES,
  ATS_STAGE_RANK,
  AtsPipelineStage,
  ON_FILE_DISPOSITIONS,
  OnFileDisposition,
} from '@/lib/employer-ats'
import {
  OnFileProfessionalRecord,
  fastTrackArchivedProfessionalToRoleAction,
  saveApplicationArchiveMetaAction,
} from '@/app/dashboard/employer-ats-actions'

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return ''
  }
}

function dispositionBadgeClass(d: OnFileDisposition): string {
  if (d === 'priority_on_file') {
    return 'ss-pill-amber'
  }
  if (d === 'not_a_fit') {
    return 'ss-pill-rose'
  }
  return 'ss-pill-emerald'
}

function dispositionLabel(d: OnFileDisposition): string {
  return ON_FILE_DISPOSITIONS.find((x) => x.id === d)?.label || 'Keep on File'
}

export default function EmployerTalentDirectoryClient({
  activeJobs,
  credits,
  sentPitchesCount,
  isOrgVerified,
  initialArchiveRecords,
  allCompanyRoles,
  activeOpenRoles,
  knownInterviewers,
}: {
  activeJobs: any[]
  credits: number
  sentPitchesCount: number
  isOrgVerified: boolean
  initialArchiveRecords: OnFileProfessionalRecord[]
  allCompanyRoles: Array<{ id: string; title: string; isActive: boolean }>
  activeOpenRoles: Array<{ id: string; title: string }>
  knownInterviewers: string[]
}) {
  const [lane, setLane] = useState<'ecosystem' | 'archive'>('ecosystem')
  const [ecosystemSubView, setEcosystemSubView] = useState<'search' | 'invitations'>('search')

  // On-File Archive state
  const [records, setRecords] = useState<OnFileProfessionalRecord[]>(initialArchiveRecords)
  const [keyword, setKeyword] = useState('')
  const [dispositionFilter, setDispositionFilter] = useState<
    'active_on_file' | 'priority_on_file' | 'keep_on_file' | 'not_a_fit' | 'all'
  >('active_on_file')
  const [roleFilter, setRoleFilter] = useState<string>('all')
  const [stageFilter, setStageFilter] = useState<'all' | AtsPipelineStage>('all')
  const [interviewerFilter, setInterviewerFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<'recent' | 'truefit' | 'stage'>('recent')

  // Inline Edit state per record
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null)
  const [editDisposition, setEditDisposition] = useState<OnFileDisposition>('keep_on_file')
  const [editInterviewer, setEditInterviewer] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editSendStatusEmail, setEditSendStatusEmail] = useState(true)
  const [savingEdit, setSavingEdit] = useState(false)

  // Fast-Track state per record
  const [fastTrackCandidateId, setFastTrackCandidateId] = useState<string | null>(null)
  const [fastTrackRoleId, setFastTrackRoleId] = useState<string>(activeOpenRoles[0]?.id || '')
  const [fastTrackStage, setFastTrackStage] = useState<'interviewing' | 'verified_shortlist'>('interviewing')
  const [fastTracking, setFastTracking] = useState(false)
  const [archiveNotice, setArchiveNotice] = useState<{
    type: 'ok' | 'err'
    text: string
    pipelineHref?: string
  } | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const p = new URLSearchParams(window.location.search)
    if (p.get('lane') === 'archive') {
      setLane('archive')
    }
  }, [])

  const dynamicInterviewers = useMemo(() => {
    const s = new Set<string>(knownInterviewers)
    for (const r of records) {
      if (r.interviewerName.trim()) s.add(r.interviewerName.trim())
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b))
  }, [knownInterviewers, records])

  const filteredArchiveRecords = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    const list = records.filter((rec) => {
      if (dispositionFilter === 'active_on_file') {
        if (rec.disposition === 'not_a_fit') return false
      } else if (dispositionFilter !== 'all') {
        if (rec.disposition !== dispositionFilter) return false
      }

      if (roleFilter !== 'all') {
        if (!rec.roleHistory.some((h) => h.jobId === roleFilter)) return false
      }

      if (stageFilter !== 'all') {
        if (rec.highestStage !== stageFilter) return false
      }

      if (interviewerFilter !== 'all') {
        if (rec.interviewerName.toLowerCase() !== interviewerFilter.toLowerCase()) return false
      }

      if (q) {
        const hay = [
          rec.fullName,
          rec.location,
          rec.bio,
          rec.skills.join(' '),
          rec.interviewerName,
          rec.interviewNote,
          rec.roleHistory.map((h) => h.jobTitle).join(' '),
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }

      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'truefit') {
        return b.highestTrueFitScore - a.highestTrueFitScore
      }
      if (sortBy === 'stage') {
        return ATS_STAGE_RANK[b.highestStage] - ATS_STAGE_RANK[a.highestStage]
      }
      return new Date(b.latestDateIso).getTime() - new Date(a.latestDateIso).getTime()
    })
  }, [records, keyword, dispositionFilter, roleFilter, stageFilter, interviewerFilter, sortBy])

  const startEditingRecord = (rec: OnFileProfessionalRecord) => {
    setEditingCandidateId(rec.candidateId)
    setEditDisposition(rec.disposition)
    setEditInterviewer(rec.interviewerName)
    setEditNote(rec.interviewNote)
    setEditSendStatusEmail(!rec.antiGhostingNotifiedAt)
    setFastTrackCandidateId(null)
    setArchiveNotice(null)
  }

  const handleSaveRecordEdit = async (rec: OnFileProfessionalRecord) => {
    setSavingEdit(true)
    setArchiveNotice(null)
    const shouldSendStatusEmail = editSendStatusEmail && !rec.antiGhostingNotifiedAt
    try {
      const res = await saveApplicationArchiveMetaAction({
        applicationId: rec.primaryApplicationId,
        disposition: editDisposition,
        interviewerName: editInterviewer,
        noteText: editNote,
        sendStatusEmail: shouldSendStatusEmail,
      })
      if (!res.ok) {
        setArchiveNotice({ type: 'err', text: res.error || 'Could not update archive record.' })
      } else {
        setRecords((curr) =>
          curr.map((item) =>
            item.candidateId === rec.candidateId
              ? {
                  ...item,
                  disposition: res.disposition || editDisposition,
                  interviewerName: res.interviewerName ?? editInterviewer,
                  interviewNote: res.noteText ?? editNote,
                  interviewNoteUpdatedAt: res.updatedAt || new Date().toISOString(),
                  antiGhostingNotifiedAt:
                    res.antiGhostingNotifiedAt ?? item.antiGhostingNotifiedAt,
                }
              : item
          )
        )
        setEditingCandidateId(null)
        setArchiveNotice({
          type: 'ok',
          text: shouldSendStatusEmail
            ? `Updated On-File notes & archive status for ${rec.fullName} and sent polite status update email.`
            : `Updated On-File notes & archive status for ${rec.fullName}.`,
        })
      }
    } catch {
      setArchiveNotice({ type: 'err', text: 'Network error saving archive updates.' })
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmFastTrack = async (rec: OnFileProfessionalRecord) => {
    if (!fastTrackRoleId) {
      setArchiveNotice({ type: 'err', text: 'Select an active open role first.' })
      return
    }
    setFastTracking(true)
    setArchiveNotice(null)
    try {
      const res = await fastTrackArchivedProfessionalToRoleAction({
        sourceApplicationId: rec.primaryApplicationId,
        targetJobId: fastTrackRoleId,
        initialStage: fastTrackStage,
      })
      if (!res.ok) {
        setArchiveNotice({ type: 'err', text: res.error || 'Could not fast-track Professional.' })
      } else {
        const targetTitle =
          activeOpenRoles.find((r) => r.id === fastTrackRoleId)?.title || 'Open Role'
        setFastTrackCandidateId(null)
        setArchiveNotice({
          type: 'ok',
          text: `${rec.fullName} fast-tracked to "${targetTitle}" ($0 credit cost).`,
          pipelineHref: `/dashboard/employer/pipeline?role=${encodeURIComponent(fastTrackRoleId)}`,
        })
      }
    } catch {
      setArchiveNotice({ type: 'err', text: 'Network error fast-tracking Professional.' })
    } finally {
      setFastTracking(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Prominent Two-Lane Segmented Switcher */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
            Talent Directory
          </h1>
          <p className="text-[14px] text-slate-400 mt-1">
            Re-engage your company&apos;s verified On-File Archive at $0 credit cost or search the wider verified ecosystem.
          </p>
        </div>

        {isOrgVerified && (
          <div
            data-ss-segmented="true"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1220] p-1 shrink-0"
          >
            <button
              type="button"
              data-directory-lane="archive"
              onClick={() => setLane('archive')}
              className={`px-4 py-2 rounded-lg text-[13px] font-semibold transition cursor-pointer inline-flex items-center gap-2 ${
                lane === 'archive'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <span>On-File Archive</span>
              <span className="rounded-full bg-[#0f172a] px-2 py-0.5 text-[13px] font-mono font-semibold text-slate-200">
                {records.length}
              </span>
            </button>
            <button
              type="button"
              data-directory-lane="ecosystem"
              onClick={() => setLane('ecosystem')}
              className={`px-4 py-2 rounded-lg text-[13px] font-semibold transition cursor-pointer ${
                lane === 'ecosystem'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Ecosystem Search
            </button>
          </div>
        )}
      </header>

      {!isOrgVerified ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-10 text-center max-w-xl mx-auto space-y-4">
          <h2 className="text-lg font-semibold text-slate-100">Company Verification Required</h2>
          <p className="text-[14px] text-slate-400 leading-relaxed">
            Verify your business domain in Company &amp; Portal to browse verified Professionals and manage your On-File Archive.
          </p>
          <Link
            href="/dashboard/employer/company"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-[13px] font-semibold text-white transition"
          >
            Open Company &amp; Portal →
          </Link>
        </div>
      ) : lane === 'archive' ? (
        /* ===================================================================== */
        /* LANE 1: ON-FILE ARCHIVE                                               */
        /* ===================================================================== */
        <div className="space-y-4">
          {archiveNotice && (
            <div
              className={`rounded-xl border border-slate-800 bg-[#0f172a] px-4 py-3 text-[13px] font-medium flex flex-wrap items-center justify-between gap-2 ${
                archiveNotice.type === 'ok'
                  ? 'ss-rail-emerald text-emerald-300'
                  : 'ss-rail-rose text-rose-300'
              }`}
            >
              <span>{archiveNotice.text}</span>
              {archiveNotice.pipelineHref && (
                <Link
                  href={archiveNotice.pipelineHref}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-[13px] font-semibold text-white"
                >
                  Open in Pipeline →
                </Link>
              )}
            </div>
          )}

          {/* Filter & Sort Bar */}
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 sm:p-5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5">
                <input
                  type="text"
                  data-archive-search="true"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Search name, skills, role title, interviewer, or notes..."
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter by archive status"
                  data-archive-disposition-filter="true"
                  value={dispositionFilter}
                  onChange={(e) => setDispositionFilter(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="active_on_file">Active On-File (Priority + Keep)</option>
                  <option value="priority_on_file">Priority On File Only</option>
                  <option value="keep_on_file">Keep on File</option>
                  <option value="not_a_fit">Not a Fit</option>
                  <option value="all">All Historical</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="all">All Past &amp; Active Roles</option>
                  {allCompanyRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Sort archive"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="recent">Most Recent Date</option>
                  <option value="truefit">Highest TrueFit™ Score</option>
                  <option value="stage">Highest Pipeline Stage</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by highest stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as any)}
                className="rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">All Stages</option>
                {ATS_PIPELINE_STAGES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by interviewer"
                value={interviewerFilter}
                onChange={(e) => setInterviewerFilter(e.target.value)}
                className="rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">All Interviewers</option>
                {dynamicInterviewers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <span className="text-[13px] text-slate-400 ml-auto font-mono">
                Showing <strong className="text-slate-100">{filteredArchiveRecords.length}</strong> of{' '}
                {records.length} verified Professionals on file
              </span>
            </div>
          </div>

          {/* Archive Records List */}
          {filteredArchiveRecords.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-10 text-center space-y-2">
              <p className="text-[15px] font-semibold text-slate-200">
                No On-File Professionals match the current filters.
              </p>
              <p className="text-[13px] text-slate-400">
                Verified Professionals who enter your hiring pipeline are saved here automatically for $0-credit re-engagement.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredArchiveRecords.map((rec) => {
                const isEditing = editingCandidateId === rec.candidateId
                const isFastTracking = fastTrackCandidateId === rec.candidateId

                return (
                  <div
                    key={rec.candidateId}
                    data-archive-card={rec.candidateId}
                    className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-3.5 ${
                      rec.disposition === 'priority_on_file'
                        ? 'ss-rail-amber'
                        : rec.disposition === 'not_a_fit'
                        ? 'ss-rail-rose'
                        : 'ss-rail-emerald'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[16px] font-semibold text-slate-100">{rec.fullName}</h3>
                          <span className="ss-pill-emerald">
                            Verified Identity
                          </span>
                          <span className={dispositionBadgeClass(rec.disposition)}>
                            {dispositionLabel(rec.disposition)}
                          </span>
                          <span className="ss-pill-sky">
                            Highest Stage: {rec.highestStageLabel}
                          </span>
                          {rec.latestScorecard && (
                            <span
                              data-archive-scorecard-badge="true"
                              className={`font-mono ${
                                rec.latestScorecard.signal === 'advance'
                                  ? 'ss-pill-emerald'
                                  : 'ss-pill-rose'
                              }`}
                            >
                              {rec.latestScorecard.signal === 'advance' ? 'Advance' : 'Pass'} ·{' '}
                              {rec.latestScorecard.average_score}/5
                            </span>
                          )}
                        </div>

                        <p className="text-[13px] text-slate-400">
                          {rec.location}
                          {rec.experienceYears != null ? ` · ${rec.experienceYears} yrs exp` : ''}
                          {rec.email ? ` · ${rec.email}` : ''}
                          {' · '}Last Activity: {formatShortDate(rec.latestDateIso)}
                          {rec.interviewerName ? ` · Interviewer: ${rec.interviewerName}` : ''}
                        </p>

                        {/* Role History Pills */}
                        <div className="flex flex-wrap gap-2">
                          {rec.roleHistory.map((h) => (
                            <span
                              key={h.applicationId}
                              className="ss-pill-slate"
                            >
                              {h.jobTitle} · <strong className="font-mono text-sky-300">{h.matchScore}% TrueFit™</strong> ({h.stageLabel})
                            </span>
                          ))}
                        </div>

                        {/* Saved Interview Notes */}
                        {rec.interviewNote && (
                          <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3 text-[13px] text-slate-300 leading-relaxed">
                            <span className="font-semibold text-slate-100">Notes: </span>
                            {rec.interviewNote}
                          </div>
                        )}
                      </div>

                      {/* Card Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingCandidateId(null) : startEditingRecord(rec)
                          }
                          className="rounded-xl border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3.5 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer"
                        >
                          {isEditing ? 'Close Notes' : 'Edit Notes & Tag'}
                        </button>

                        {activeOpenRoles.length > 0 && (
                          <button
                            type="button"
                            data-fast-track-open={rec.candidateId}
                            onClick={() => {
                              setFastTrackCandidateId(isFastTracking ? null : rec.candidateId)
                              setEditingCandidateId(null)
                              if (!fastTrackRoleId && activeOpenRoles[0]?.id) {
                                setFastTrackRoleId(activeOpenRoles[0].id)
                              }
                            }}
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-[13px] font-semibold text-white cursor-pointer"
                          >
                            Fast-Track to Open Role ($0)
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Notes & Disposition Editor */}
                    {isEditing && (
                      <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 space-y-3">
                        <div className="flex flex-wrap gap-2">
                          {ON_FILE_DISPOSITIONS.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => setEditDisposition(d.id)}
                              className={`rounded-full px-3 py-1 text-[13px] font-medium cursor-pointer transition ${
                                editDisposition === d.id
                                  ? dispositionBadgeClass(d.id)
                                  : 'bg-[#0f172a] text-slate-400 hover:text-slate-100'
                              }`}
                            >
                              {d.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={editInterviewer}
                          onChange={(e) => setEditInterviewer(e.target.value)}
                          maxLength={80}
                          placeholder="Interviewer name..."
                          className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          maxLength={1500}
                          placeholder="Interview or archive notes..."
                          className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                        <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label
                            className={`inline-flex items-center gap-2 text-[13px] font-medium ${
                              rec.antiGhostingNotifiedAt
                                ? 'text-slate-400 cursor-not-allowed'
                                : 'text-slate-200 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={!rec.antiGhostingNotifiedAt && editSendStatusEmail}
                              disabled={Boolean(rec.antiGhostingNotifiedAt)}
                              onChange={(e) => setEditSendStatusEmail(e.target.checked)}
                            />
                            <span>Send polite status update email to Professional</span>
                          </label>
                          {rec.antiGhostingNotifiedAt ? (
                            <span className="ss-pill-slate">Status update email already sent</span>
                          ) : (
                            <span className="text-[12px] text-slate-400">
                              Private notes &amp; scorecards are never shared
                            </span>
                          )}
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCandidateId(null)}
                            className="rounded-xl border border-slate-800 px-3.5 py-1.5 text-[13px] font-semibold text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveRecordEdit(rec)}
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-1.5 text-[13px] font-semibold text-white cursor-pointer"
                          >
                            {savingEdit ? 'Saving...' : 'Save Notes & Status'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Fast-Track Panel ($0 Credit Cost) */}
                    {isFastTracking && (
                      <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4 flex flex-col md:flex-row md:items-center gap-3">
                        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <select
                            aria-label="Target open role"
                            data-fast-track-role-select="true"
                            value={fastTrackRoleId}
                            onChange={(e) => setFastTrackRoleId(e.target.value)}
                            className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] font-medium text-slate-100"
                          >
                            {activeOpenRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.title}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Starting pipeline stage"
                            value={fastTrackStage}
                            onChange={(e) =>
                              setFastTrackStage(
                                e.target.value as 'interviewing' | 'verified_shortlist'
                              )
                            }
                            className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] font-medium text-slate-100"
                          >
                            <option value="interviewing">Start in Interviewing</option>
                            <option value="verified_shortlist">Start in Verified Shortlist</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            data-fast-track-confirm="true"
                            disabled={fastTracking}
                            onClick={() => handleConfirmFastTrack(rec)}
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
                          >
                            {fastTracking ? 'Adding...' : 'Confirm Fast-Track ($0)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFastTrackCandidateId(null)}
                            className="rounded-xl border border-slate-800 px-3.5 py-2 text-[13px] font-semibold text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        /* ===================================================================== */
        /* LANE 2: ECOSYSTEM SEARCH + SENT OUTBOUND INVITATIONS SUB-PILL         */
        /* ===================================================================== */
        <div className="space-y-4">
          <div
            data-ss-segmented="true"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0b1220] p-1"
          >
            <button
              type="button"
              onClick={() => setEcosystemSubView('search')}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition cursor-pointer ${
                ecosystemSubView === 'search'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Search Verified Professionals
            </button>
            <button
              type="button"
              onClick={() => setEcosystemSubView('invitations')}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition cursor-pointer inline-flex items-center gap-2 ${
                ecosystemSubView === 'invitations'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <span>Sent Outbound Invitations</span>
              <span className="rounded-full bg-[#0f172a] px-2 py-0.5 text-[13px] font-mono font-semibold text-slate-200">
                {sentPitchesCount}
              </span>
            </button>
          </div>

          {ecosystemSubView === 'search' ? (
            <EmployerCandidateSearch activeJobs={activeJobs} credits={credits} />
          ) : (
            <EmployerPitchesPage />
          )}
        </div>
      )}
    </div>
  )
}
