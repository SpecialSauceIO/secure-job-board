'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ATS_PIPELINE_STAGES,
  AtsPipelineStage,
  InterviewHandoffRecord,
  ON_FILE_DISPOSITIONS,
  OnFileDisposition,
  normalizeAtsStage,
} from '@/lib/employer-ats'
import {
  UnifiedPipelineCardItem,
  assignInterviewersToApplicationAction,
  saveApplicationArchiveMetaAction,
  updateApplicationAtsStageAction,
} from '@/app/dashboard/employer-ats-actions'
import {
  EmployerAtsRole,
  formatTeammateDisplayLabel,
  getEmployerRoleMeta,
  getEmployerRolePermissions,
  sanitizeSeatDisplayName,
} from '@/lib/employer-rbac'
import { closeRoleAndNotifyRemainingApplicantsAction } from '@/app/dashboard/employer-ats-wave2-actions'
import EmployerDossierWave2Accordion from '@/components/EmployerDossierWave2Accordion'

function renderLegalMatchBadge(status: string | null) {
  if (!status) return null
  if (status === 'exact_match') {
    return (
      <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
        Verified Government ID — Exact Legal Name Match
      </span>
    )
  }
  if (status === 'variant_or_last_name_match') {
    return (
      <span className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">
        Verified Government ID — Name Variant Match
      </span>
    )
  }
  if (status === 'different_name_review') {
    return (
      <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
        Verified Government ID — Legal Name Review
      </span>
    )
  }
  return (
    <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
      Verified Government ID
    </span>
  )
}

export default function EmployerPipelineBoardClient({
  initialItems,
  roles,
  filteredGateCount,
  orgName = 'Your Company',
  currentUserEmail = '',
  viewerAtsRole = 'admin',
  teamBookingLinks = [],
  teamMembers = [],
}: {
  initialItems: UnifiedPipelineCardItem[]
  roles: Array<{ id: string; title: string; isActive: boolean; visibilityMode: string }>
  filteredGateCount: number
  orgName?: string
  currentUserEmail?: string
  viewerAtsRole?: EmployerAtsRole
  teamBookingLinks?: Array<{ email: string; bookingUrl: string }>
  teamMembers?: Array<{ email: string; name?: string; atsRole: EmployerAtsRole }>
}) {
  const viewerPerms = getEmployerRolePermissions(viewerAtsRole)
  const searchParams = useSearchParams()
  const [items, setItems] = useState<UnifiedPipelineCardItem[]>(initialItems)
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    () => searchParams?.get('role') || 'all'
  )
  const [selectedStage, setSelectedStage] = useState<'all' | AtsPipelineStage>(
    () => normalizeAtsStage(searchParams?.get('stage')) || 'all'
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [activeDossierId, setActiveDossierId] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [stageError, setStageError] = useState<string | null>(null)
  const [noteDisposition, setNoteDisposition] = useState<OnFileDisposition>('keep_on_file')
  const [noteInterviewer, setNoteInterviewer] = useState('')
  const [noteText, setNoteText] = useState('')
  const [savingNotes, setSavingNotes] = useState(false)
  const [notesFeedback, setNotesFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [confirmRoleCloseOpen, setConfirmRoleCloseOpen] = useState(false)
  const [closingRole, setClosingRole] = useState(false)
  const [roleCloseNotice, setRoleCloseNotice] = useState<string | null>(null)

  // Pinned Dossier Header & Scrollable Body Refs + Active Handoff Edit/Cancel State
  const dossierStickyHeaderRef = useRef<HTMLDivElement | null>(null)
  const dossierScrollBodyRef = useRef<HTMLDivElement | null>(null)
  const [handoffFocusInput, setHandoffFocusInput] = useState('Technical Screen')
  const [handoffNoteInput, setHandoffNoteInput] = useState('')
  const [handoffSaving, setHandoffSaving] = useState(false)
  const [handoffFeedback, setHandoffFeedback] = useState<string | null>(null)
  const [editingHandoffId, setEditingHandoffId] = useState<string | null>(null)
  const [editAssigneeEmail, setEditAssigneeEmail] = useState('')
  const [editFocus, setEditFocus] = useState('')
  const [editNote, setEditNote] = useState('')

  const persistHandoffs = async (appId: string, nextHandoffs: InterviewHandoffRecord[]) => {
    setHandoffSaving(true)
    setHandoffFeedback(null)
    try {
      const res = await assignInterviewersToApplicationAction({
        applicationId: appId,
        handoffs: nextHandoffs,
      })
      if (!res.ok) {
        setHandoffFeedback(res.error || 'Could not update handoffs.')
        return false
      }
      setItems((curr) =>
        curr.map((it) =>
          it.id === appId
            ? {
                ...it,
                assignedInterviewers: res.assignedInterviewers || nextHandoffs.map((h) => h.assigneeEmail),
                interviewHandoffs: res.interviewHandoffs || nextHandoffs,
              }
            : it
        )
      )
      return true
    } finally {
      setHandoffSaving(false)
    }
  }

  const selectedRoleObj = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || null,
    [roles, selectedRoleId]
  )
  const remainingActiveApplicantsForSelectedRole = useMemo(() => {
    if (!selectedRoleObj) return 0
    return items.filter(
      (i) => i.jobId === selectedRoleObj.id && i.atsStage !== 'hired' && i.atsStage !== 'archived'
    ).length
  }, [items, selectedRoleObj])

  const handleConfirmCloseRoleAndNotify = async () => {
    if (!selectedRoleObj) return
    setClosingRole(true)
    setStageError(null)
    try {
      const res = await closeRoleAndNotifyRemainingApplicantsAction({
        jobId: selectedRoleObj.id,
      })
      if (!res.ok) {
        setStageError(res.error || 'Could not close role and notify remaining applicants.')
      } else {
        setItems((curr) =>
          curr.map((it) =>
            it.jobId === selectedRoleObj.id && it.atsStage !== 'hired'
              ? { ...it, atsStage: 'archived' }
              : it
          )
        )
        setConfirmRoleCloseOpen(false)
        setRoleCloseNotice(
          `Role marked filled. ${res.closedCount || 0} remaining applicant(s) moved to Archived (${res.priorityNotifiedCount || 0} Priority On File, ${res.standardNotifiedCount || 0} polite closure notices).`
        )
      }
    } catch {
      setStageError('Network error closing role.')
    } finally {
      setClosingRole(false)
    }
  }

  useEffect(() => {
    const roleParam = searchParams?.get('role')
    if (roleParam) setSelectedRoleId(roleParam)
    const stageParam = normalizeAtsStage(searchParams?.get('stage'))
    if (stageParam) setSelectedStage(stageParam)
  }, [searchParams])

  const roleFilteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (selectedRoleId !== 'all' && item.jobId !== selectedRoleId) return false
      if (q) {
        const hay = `${item.fullName} ${item.jobTitle} ${item.referenceId} ${item.location} ${item.matchedSkills.join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, selectedRoleId, searchQuery])

  const stageCounts = useMemo(() => {
    const counts: Record<AtsPipelineStage, number> = {
      verified_shortlist: 0,
      interviewing: 0,
      offer: 0,
      hired: 0,
      archived: 0,
    }
    for (const it of roleFilteredItems) {
      counts[it.atsStage] = (counts[it.atsStage] || 0) + 1
    }
    return counts
  }, [roleFilteredItems])

  const visibleItems = useMemo(() => {
    if (selectedStage === 'all') {
      return roleFilteredItems.filter((it) => it.atsStage !== 'archived')
    }
    return roleFilteredItems.filter((it) => it.atsStage === selectedStage)
  }, [roleFilteredItems, selectedStage])

  const activeDossier = useMemo(
    () => items.find((i) => i.id === activeDossierId) || null,
    [items, activeDossierId]
  )

  useEffect(() => {
    if (!activeDossier) return
    setNoteDisposition(activeDossier.onFileDisposition || 'keep_on_file')
    setNoteInterviewer(activeDossier.interviewerName || '')
    setNoteText(activeDossier.interviewNote || '')
    setNotesFeedback(null)
  }, [activeDossier?.id])

  const handleSaveDossierNotes = async () => {
    if (!activeDossier) return
    setSavingNotes(true)
    setNotesFeedback(null)
    try {
      const res = await saveApplicationArchiveMetaAction({
        applicationId: activeDossier.id,
        disposition: noteDisposition,
        interviewerName: noteInterviewer,
        noteText,
      })
      if (!res.ok) {
        setNotesFeedback({ type: 'err', text: res.error || 'Could not save notes.' })
      } else {
        setItems((curr) =>
          curr.map((it) =>
            it.id === activeDossier.id
              ? {
                  ...it,
                  onFileDisposition: res.disposition || noteDisposition,
                  interviewerName: res.interviewerName ?? noteInterviewer,
                  interviewNote: res.noteText ?? noteText,
                  interviewNoteUpdatedAt: res.updatedAt || new Date().toISOString(),
                }
              : it
          )
        )
        setNotesFeedback({ type: 'ok', text: 'Saved to On-File Archive.' })
      }
    } catch {
      setNotesFeedback({ type: 'err', text: 'Network error saving notes.' })
    } finally {
      setSavingNotes(false)
    }
  }

  const handleMoveStage = async (appId: string, nextStage: AtsPipelineStage) => {
    setStageError(null)
    setUpdatingId(appId)
    const prevItems = items
    setItems((curr) =>
      curr.map((it) => (it.id === appId ? { ...it, atsStage: nextStage } : it))
    )
    try {
      const res = await updateApplicationAtsStageAction({
        applicationId: appId,
        stage: nextStage,
      })
      if (!res.ok) {
        setItems(prevItems)
        setStageError(res.error || 'Could not move stage.')
      }
    } catch {
      setItems(prevItems)
      setStageError('Network error updating pipeline stage.')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Operational Bar */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Pipeline
            </h1>
            <span className="rounded-full border border-slate-700 bg-[#0f172a] px-2.5 py-0.5 text-[11px] font-bold text-slate-300">
              {filteredGateCount} filtered at front gate
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Verified inbound applicants and accepted outbound invitations in one 5-stage workflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Filter by role"
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs font-bold text-white focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Active Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
                {r.isActive ? '' : ' (Closed)'}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, skill, or ref ID..."
            className="w-52 rounded-xl border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </header>

      {/* 5-Stage Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedStage('all')}
          className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
            selectedStage === 'all'
              ? 'border-emerald-500 bg-emerald-600 text-white'
              : 'border-slate-800 bg-[#0b1220] text-slate-300 hover:border-slate-700'
          }`}
        >
          All Active ({roleFilteredItems.filter((i) => i.atsStage !== 'archived').length})
        </button>

        {ATS_PIPELINE_STAGES.map((stage) => {
          const isSelected = selectedStage === stage.id
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setSelectedStage(stage.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-[#0b1220] text-slate-300 hover:border-slate-700'
              }`}
            >
              <span>{stage.label}</span>
              <span className="rounded-md bg-[#0f172a] px-1.5 py-0.5 text-[10px] font-extrabold text-slate-300">
                {stageCounts[stage.id]}
              </span>
            </button>
          )
        })}
      </div>

      {stageError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {stageError}
        </div>
      )}

      {roleCloseNotice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          {roleCloseNotice}
        </div>
      )}

      {/* Anti-Ghosting Role Fill Closure Bar when a specific active role is selected */}
      {selectedRoleObj && selectedRoleObj.isActive && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-300">
            <strong className="text-white">{selectedRoleObj.title}</strong> ·{' '}
            {remainingActiveApplicantsForSelectedRole} remaining active applicant
            {remainingActiveApplicantsForSelectedRole === 1 ? '' : 's'}
          </div>
          {!confirmRoleCloseOpen ? (
            <button
              type="button"
              data-mark-role-filled="true"
              onClick={() => setConfirmRoleCloseOpen(true)}
              className="shrink-0 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3.5 py-1.5 text-xs font-bold text-amber-200 cursor-pointer"
            >
              Mark Role Filled &amp; Close Remaining Applicants
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-amber-200">
                Notify &amp; archive {remainingActiveApplicantsForSelectedRole} remaining applicant(s)?
              </span>
              <button
                type="button"
                data-confirm-role-filled="true"
                disabled={closingRole}
                onClick={handleConfirmCloseRoleAndNotify}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-xs font-bold text-white cursor-pointer"
              >
                {closingRole ? 'Closing...' : 'Confirm & Send Polite Notices'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRoleCloseOpen(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pipeline Cards */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-10 text-center space-y-3">
          <p className="text-sm font-bold text-slate-200">
            No Professionals in this pipeline view yet.
          </p>
          <p className="text-xs text-slate-400">
            Share your role apply links from Roles or invite verified talent from Talent Directory.
          </p>
          <div className="flex justify-center gap-2.5 pt-1">
            <Link
              href="/dashboard/employer/roles"
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white"
            >
              Go to Roles
            </Link>
            <Link
              href="/dashboard/employer/search"
              className="rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200"
            >
              Open Talent Directory
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const stageObj =
              ATS_PIPELINE_STAGES.find((s) => s.id === item.atsStage) || ATS_PIPELINE_STAGES[0]
            return (
              <div
                key={item.id}
                data-app-id={item.id}
                className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveDossierId(item.id)}
                      className="text-base font-extrabold text-white hover:text-emerald-300 transition text-left cursor-pointer"
                    >
                      {item.fullName}
                    </button>
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300">
                      {item.matchScore}% TrueFit™
                    </span>
                    <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {stageObj.label}
                    </span>
                    <span className="rounded-md border border-slate-700 bg-[#0b1220] px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                      {item.channel === 'outbound_accepted'
                        ? 'Accepted Invitation'
                        : 'Verified Inbound'}
                    </span>
                    {(item.interviewHandoffs?.length || 0) > 0 && (
                      <span
                        data-pipeline-handoff-count={item.interviewHandoffs?.length || 0}
                        className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200"
                      >
                        {item.interviewHandoffs?.length}{' '}
                        {item.interviewHandoffs?.length === 1 ? 'Handoff' : 'Handoffs'}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400">
                    <strong className="text-slate-200">{item.jobTitle}</strong> · {item.location}
                    {item.experienceYears != null ? ` · ${item.experienceYears} yrs exp` : ''}
                    {item.email ? ` · ${item.email}` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {renderLegalMatchBadge(item.legalNameMatchStatus)}
                    {item.matchedSkills.slice(0, 4).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border border-slate-800 bg-[#0b1220] px-2 py-0.5 text-[10px] text-slate-300"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 1-Click Stage Controls + Open Dossier */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {viewerPerms.canMovePipelineStage && (
                    <div className="inline-flex flex-wrap gap-1">
                      {ATS_PIPELINE_STAGES.map((st) => {
                        const active = item.atsStage === st.id
                        return (
                          <button
                            key={st.id}
                            type="button"
                            data-stage-btn={st.id}
                            disabled={updatingId === item.id || active}
                            onClick={() => handleMoveStage(item.id, st.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                              active
                                ? 'border-emerald-500 bg-emerald-600 text-white cursor-default'
                                : 'border-slate-700 bg-[#0b1220] text-slate-300 hover:border-emerald-500/50 hover:text-white'
                            }`}
                          >
                            {st.shortLabel}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveDossierId(item.id)}
                    className="rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-300 cursor-pointer"
                  >
                    Dossier →
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Slide-Over Professional Dossier Drawer (Pinned Applicant Header + Scrollable Lower Body) */}
      {activeDossier && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-[#0b1220] border-l border-slate-800 h-full max-h-screen flex flex-col overflow-hidden shadow-2xl">
            {/* PINNED TOP APPLICANT HEADER — Always visible while scrolling */}
            <div
              ref={dossierStickyHeaderRef}
              data-dossier-sticky-header="true"
              className="shrink-0 z-30 bg-[#0b1220]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4 shadow-lg space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                      ✓ Verified Shield · {activeDossier.referenceId}
                    </span>
                    <span className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                      {activeDossier.matchScore}% TrueFit™
                    </span>
                  </div>
                  <h2
                    data-dossier-applicant-name="true"
                    className="text-lg sm:text-xl font-extrabold text-white mt-1 truncate"
                  >
                    {activeDossier.fullName}
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    {activeDossier.jobTitle} · {activeDossier.location}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close Dossier"
                  data-dossier-close-btn="true"
                  onClick={() => {
                    setEditingHandoffId(null)
                    setActiveDossierId(null)
                  }}
                  className="shrink-0 rounded-lg border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3 py-1.5 text-xs font-extrabold text-slate-200 hover:text-white cursor-pointer transition"
                >
                  ✕
                </button>
              </div>
              {activeDossier.email && viewerPerms.canViewCompensationAndOffers && (
                <p className="text-[11px] text-slate-300 truncate">
                  Direct Email:{' '}
                  <a
                    href={`mailto:${activeDossier.email}`}
                    className="font-bold text-sky-300 hover:underline"
                  >
                    {activeDossier.email}
                  </a>
                </p>
              )}
            </div>

            {/* INDEPENDENTLY SCROLLABLE LOWER BODY */}
            <div
              ref={dossierScrollBodyRef}
              data-dossier-scroll-body="true"
              className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
            >
            {/* Stage Switcher inside Drawer (Hidden for Interviewers) */}
            {viewerPerms.canMovePipelineStage && (
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Pipeline Stage
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ATS_PIPELINE_STAGES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={updatingId === activeDossier.id}
                      onClick={() => handleMoveStage(activeDossier.id, st.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        activeDossier.atsStage === st.id
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-slate-700 bg-[#0f172a] text-slate-300 hover:border-emerald-500/50'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Verification Badge & Bio Summary */}
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {renderLegalMatchBadge(activeDossier.legalNameMatchStatus)}
              </div>

              {activeDossier.bio && (
                <p className="text-xs text-slate-300 leading-relaxed">{activeDossier.bio}</p>
              )}
            </div>

            {/* Matched & Missing Skills */}
            {(activeDossier.matchedSkills.length > 0 || activeDossier.missingSkills.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    Matched Skills
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeDossier.matchedSkills.length > 0 ? (
                      activeDossier.matchedSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">None listed</span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Gaps to Explore
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeDossier.missingSkills.length > 0 ? (
                      activeDossier.missingSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">No gaps flagged</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Pre-ID Logistics & Human-Intent Answers (when present) */}
            {activeDossier.preIdLogisticsSummary.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Pre-ID Logistics Responses
                </p>
                {activeDossier.preIdLogisticsSummary.map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-slate-300">{row.label}</span>
                    <span className="font-bold text-emerald-300 uppercase">{row.answer}</span>
                  </div>
                ))}
              </div>
            )}

            {activeDossier.humanIntentAnswer && (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Human-Intent Response
                  </p>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      activeDossier.humanIntentPasted
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {activeDossier.humanIntentPasted ? 'Pasted (Advisory)' : 'Typed Directly'}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {activeDossier.humanIntentAnswer}
                </p>
              </div>
            )}

            {/* Active Handoffs & Interview Assignments (Edit / Cancel / Quick Assign) */}
            {viewerPerms.canScheduleInterviews && teamMembers.length > 0 && (() => {
              const activeHandoffs = activeDossier.interviewHandoffs || []
              const assignedEmailSet = new Set(activeHandoffs.map((h) => h.assigneeEmail))
              const unassignedMembers = teamMembers.filter((tm) => !assignedEmailSet.has(tm.email))
              return (
                <div
                  data-handoffs-card="true"
                  className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                        Active Handoffs &amp; Interview Assignments
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Assign, edit focus/assignee, or cancel interview handoffs cleanly.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-md border border-slate-700 bg-[#0b1220] px-2 py-0.5 text-[10px] font-bold text-slate-300">
                        {activeHandoffs.length} active
                      </span>
                      {activeHandoffs.length >= 2 && (
                        <button
                          type="button"
                          data-cancel-all-handoffs="true"
                          disabled={handoffSaving}
                          onClick={async () => {
                            await persistHandoffs(activeDossier.id, [])
                            setEditingHandoffId(null)
                          }}
                          className="rounded-lg border border-rose-500/40 bg-rose-950/30 hover:bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-300 cursor-pointer disabled:opacity-50"
                        >
                          Cancel All Handoffs
                        </button>
                      )}
                    </div>
                  </div>

                  {handoffFeedback && (
                    <p className="text-[11px] font-semibold text-rose-300">{handoffFeedback}</p>
                  )}

                  {/* Active Handoff Rows with Edit & Cancel Handoff */}
                  {activeHandoffs.length > 0 && (
                    <div className="space-y-2">
                      {activeHandoffs.map((ho) => {
                        const memberMeta = teamMembers.find((tm) => tm.email === ho.assigneeEmail)
                        const isEditing = editingHandoffId === ho.id
                        return (
                          <div
                            key={ho.id}
                            data-handoff-row={ho.id}
                            className="rounded-xl border border-slate-800 bg-[#0b1220] p-3 space-y-2"
                          >
                            {isEditing ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <select
                                    aria-label="Reassign teammate"
                                    data-edit-handoff-assignee="true"
                                    value={editAssigneeEmail}
                                    onChange={(e) => setEditAssigneeEmail(e.target.value)}
                                    className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-xs font-semibold text-white"
                                  >
                                    {teamMembers.map((tm) => {
                                      const roleLabel = getEmployerRoleMeta(tm.atsRole).shortLabel
                                      const cleanName = sanitizeSeatDisplayName(tm.name)
                                      return (
                                        <option key={tm.email} value={tm.email}>
                                          {cleanName
                                            ? `${cleanName} (${roleLabel}) — ${tm.email}`
                                            : `${tm.email} (${roleLabel})`}
                                        </option>
                                      )
                                    })}
                                  </select>
                                  <input
                                    type="text"
                                    data-edit-handoff-focus="true"
                                    value={editFocus}
                                    onChange={(e) => setEditFocus(e.target.value)}
                                    placeholder="Handoff focus (e.g., System Design)"
                                    className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-xs text-white"
                                  />
                                </div>
                                <input
                                  type="text"
                                  data-edit-handoff-note="true"
                                  value={editNote}
                                  onChange={(e) => setEditNote(e.target.value)}
                                  placeholder="Optional handoff note..."
                                  className="w-full rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-xs text-white"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingHandoffId(null)}
                                    className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-300 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    data-save-handoff-edit="true"
                                    disabled={handoffSaving}
                                    onClick={async () => {
                                      const updated = activeHandoffs.map((item) =>
                                        item.id === ho.id
                                          ? {
                                              ...item,
                                              assigneeEmail: editAssigneeEmail,
                                              focus: editFocus.trim() || 'Interview Evaluation',
                                              note: editNote.trim(),
                                            }
                                          : item
                                      )
                                      const ok = await persistHandoffs(activeDossier.id, updated)
                                      if (ok) setEditingHandoffId(null)
                                    }}
                                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                                  >
                                    {handoffSaving ? 'Saving...' : 'Save Handoff'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-extrabold text-white truncate">
                                      {sanitizeSeatDisplayName(memberMeta?.name) || ho.assigneeEmail}
                                    </span>
                                    {memberMeta && (
                                      <span className="rounded-md border border-slate-700 bg-[#0f172a] px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                                        {getEmployerRoleMeta(memberMeta.atsRole).shortLabel}
                                      </span>
                                    )}
                                    <span className="rounded-md border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                                      {ho.focus}
                                    </span>
                                  </div>
                                  {sanitizeSeatDisplayName(memberMeta?.name) && (
                                    <p className="text-[11px] text-slate-400 truncate">
                                      {ho.assigneeEmail}
                                    </p>
                                  )}
                                  {ho.note && (
                                    <p className="text-[11px] text-slate-300">{ho.note}</p>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    data-edit-handoff-btn={ho.id}
                                    disabled={handoffSaving}
                                    onClick={() => {
                                      setEditingHandoffId(ho.id)
                                      setEditAssigneeEmail(ho.assigneeEmail)
                                      setEditFocus(ho.focus)
                                      setEditNote(ho.note || '')
                                    }}
                                    className="rounded-lg border border-slate-700 bg-[#0f172a] hover:border-sky-400 px-2.5 py-1 text-[11px] font-bold text-sky-300 cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    data-cancel-handoff-btn={ho.id}
                                    disabled={handoffSaving}
                                    onClick={async () => {
                                      const nextList = activeHandoffs.filter((item) => item.id !== ho.id)
                                      await persistHandoffs(activeDossier.id, nextList)
                                    }}
                                    className="rounded-lg border border-rose-500/40 bg-rose-950/30 hover:bg-rose-950/60 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer disabled:opacity-50"
                                  >
                                    Cancel Handoff ×
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Fast 1-Click Assign Bar for Unassigned Teammates */}
                  {unassignedMembers.length > 0 && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          aria-label="Handoff Focus"
                          value={handoffFocusInput}
                          onChange={(e) => setHandoffFocusInput(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                        >
                          <option value="Technical Screen">Focus: Technical Screen</option>
                          <option value="System Design">Focus: System Design</option>
                          <option value="Culture / Final">Focus: Culture / Final</option>
                          <option value="Hiring Manager Review">Focus: Hiring Manager Review</option>
                        </select>
                        <input
                          type="text"
                          value={handoffNoteInput}
                          onChange={(e) => setHandoffNoteInput(e.target.value)}
                          placeholder="Optional handoff note..."
                          className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {unassignedMembers.map((tm) => (
                          <button
                            key={tm.email}
                            type="button"
                            data-assign-interviewer-chip={tm.email}
                            disabled={handoffSaving}
                            onClick={async () => {
                              const nextHo: InterviewHandoffRecord = {
                                id: `ho_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                assigneeEmail: tm.email,
                                focus: handoffFocusInput || 'Technical Screen',
                                note: handoffNoteInput.trim(),
                                assignedAt: new Date().toISOString(),
                                assignedBy: currentUserEmail || 'Hiring Team',
                              }
                              const ok = await persistHandoffs(activeDossier.id, [...activeHandoffs, nextHo])
                              if (ok) setHandoffNoteInput('')
                            }}
                            className="rounded-lg border border-slate-700 bg-[#0b1220] hover:border-emerald-500/50 hover:text-white px-2.5 py-1 text-[11px] font-bold text-slate-300 transition cursor-pointer disabled:opacity-50"
                          >
                            + {formatTeammateDisplayLabel(tm, getEmployerRoleMeta(tm.atsRole).shortLabel)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Wave 2 Single-Open Closing Accordion (Container-Aware Scroll under Sticky Header) */}
            <EmployerDossierWave2Accordion
              dossier={activeDossier}
              orgName={orgName}
              currentUserEmail={currentUserEmail}
              viewerAtsRole={viewerAtsRole}
              teamBookingLinks={teamBookingLinks}
              scrollContainerRef={dossierScrollBodyRef}
              stickyHeaderRef={dossierStickyHeaderRef}
              onDossierUpdated={(patch) => {
                setItems((curr) =>
                  curr.map((it) => (it.id === activeDossier.id ? { ...it, ...patch } : it))
                )
              }}
            />

            {/* On-File Archive Disposition & Interview Notes (Hidden for Interviewers) */}
            {viewerPerms.canMovePipelineStage && (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  On-File Archive &amp; Interview Notes
                </p>
                <span className="text-[10px] text-slate-400">Synced with Talent Directory</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ON_FILE_DISPOSITIONS.map((d) => {
                  const selected = noteDisposition === d.id
                  const activeCls =
                    d.id === 'priority_on_file'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : d.id === 'not_a_fit'
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                  return (
                    <button
                      key={d.id}
                      type="button"
                      data-disposition-pill={d.id}
                      onClick={() => setNoteDisposition(d.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        selected
                          ? activeCls
                          : 'border-slate-700 bg-[#0b1220] text-slate-400 hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  )
                })}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Interviewer
                </label>
                <input
                  type="text"
                  name="dossier_interviewer"
                  value={noteInterviewer}
                  onChange={(e) => setNoteInterviewer(e.target.value)}
                  maxLength={80}
                  placeholder="e.g., Jordan Lee (VP Engineering)"
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Private Interview &amp; Archive Notes
                </label>
                <textarea
                  name="dossier_interview_notes"
                  rows={3}
                  maxLength={1500}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Key strengths, technical takeaways, or timing for future roles..."
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {notesFeedback && (
                <p
                  className={`text-[11px] font-semibold ${
                    notesFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {notesFeedback.text}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={handleSaveDossierNotes}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {savingNotes ? 'Saving...' : 'Save Notes & Disposition'}
                </button>
              </div>
            </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-slate-800">
              <Link
                href="/dashboard/employer/applications"
                className="text-xs font-bold text-sky-400 hover:text-sky-300"
              >
                Open Full Messaging Thread →
              </Link>
              <button
                type="button"
                onClick={() => {
                  setEditingHandoffId(null)
                  setActiveDossierId(null)
                }}
                className="rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
