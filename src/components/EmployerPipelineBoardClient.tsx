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
  formatRoleReqCode,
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
  EmployerSeatCapabilities,
  formatTeammateDisplayLabel,
  getEmployerRoleMeta,
  getEmployerRolePermissions,
  mapCapabilitiesToLegacyPermissions,
  sanitizeSeatDisplayName,
} from '@/lib/employer-rbac'
import {
  createConflictRecusalAction,
  getApplicationDossierSeatAccessAction,
  liftConflictRecusalAction,
  selfRecuseFromApplicationAction,
  type DossierSeatAccessSummary,
} from '@/app/dashboard/employer-rbac-actions'
import { closeRoleAndNotifyRemainingApplicantsAction } from '@/app/dashboard/employer-ats-wave2-actions'
import EmployerDossierWave2Accordion, {
  type Wave2SectionKey,
} from '@/components/EmployerDossierWave2Accordion'
import SectionTabBar, { type SectionTabItem } from '@/components/SectionTabBar'

type DossierTabKey = 'overview' | 'brief' | 'booking' | 'scorecard' | 'offer' | 'notes'

function renderLegalMatchBadge(status: string | null) {
  if (!status) return null
  if (status === 'exact_match') {
    return (
      <span className="ss-pill-emerald">
        Verified Government ID — Exact Legal Name Match
      </span>
    )
  }
  if (status === 'variant_or_last_name_match') {
    return (
      <span className="ss-pill-sky">
        Verified Government ID — Name Variant Match
      </span>
    )
  }
  if (status === 'different_name_review') {
    return (
      <span className="ss-pill-amber">
        Verified Government ID — Legal Name Review
      </span>
    )
  }
  return (
    <span className="ss-pill-slate">
      Verified Government ID
    </span>
  )
}

const DEFAULT_DOSSIER_WIDTH_PX = 576
const MIN_DOSSIER_WIDTH_PX = 360
const DOSSIER_WIDTH_STORAGE_KEY = 'ss_dossier_drawer_width_v1'

const DEFAULT_RESUME_WIDTH_PX = 560
const MIN_RESUME_WIDTH_PX = 340
const RESUME_WIDTH_STORAGE_KEY = 'ss_resume_drawer_width_v1'

const MIN_CHAT_COMPANION_RESERVE_PX = 376

function buildInlinePdfViewerSrc(rawUrl: string): string {
  const hashIdx = rawUrl.indexOf('#')
  const baseUrl = hashIdx === -1 ? rawUrl : rawUrl.slice(0, hashIdx)
  const existingFragment = hashIdx === -1 ? '' : rawUrl.slice(hashIdx + 1)
  if (!existingFragment) {
    return `${baseUrl}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`
  }
  const params = new URLSearchParams(existingFragment)
  params.set('toolbar', '0')
  params.set('navpanes', '0')
  params.set('scrollbar', '1')
  params.set('view', 'FitH')
  return `${baseUrl}#${params.toString()}`
}

export default function EmployerPipelineBoardClient({
  initialItems,
  roles,
  filteredGateCount,
  orgName = 'Your Company',
  currentUserEmail = '',
  viewerAtsRole = 'admin',
  viewerCapabilities,
  viewerRoleLabel,
  teamBookingLinks = [],
  teamMembers = [],
}: {
  initialItems: UnifiedPipelineCardItem[]
  roles: Array<{ id: string; title: string; isActive: boolean; visibilityMode: string }>
  filteredGateCount: number
  orgName?: string
  currentUserEmail?: string
  viewerAtsRole?: EmployerAtsRole
  viewerCapabilities?: EmployerSeatCapabilities
  viewerRoleLabel?: string
  teamBookingLinks?: Array<{ email: string; bookingUrl: string }>
  teamMembers?: Array<{ email: string; name?: string; atsRole: EmployerAtsRole }>
}) {
  const viewerPerms = viewerCapabilities
    ? mapCapabilitiesToLegacyPermissions(viewerCapabilities, viewerAtsRole)
    : getEmployerRolePermissions(viewerAtsRole)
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
  const [activeDossierTab, setActiveDossierTab] = useState<DossierTabKey>('overview')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [stageError, setStageError] = useState<string | null>(null)
  const [noteDisposition, setNoteDisposition] = useState<OnFileDisposition>('keep_on_file')
  const [noteInterviewer, setNoteInterviewer] = useState('')
  const [noteText, setNoteText] = useState('')
  const [sendArchiveStatusEmail, setSendArchiveStatusEmail] = useState(true)
  const [savingNotes, setSavingNotes] = useState(false)
  const [notesFeedback, setNotesFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [showResumePreview, setShowResumePreview] = useState(false)
  const [resumeViewMode, setResumeViewMode] = useState<'pdf' | 'summary'>('pdf')
  const [resumePdfLoaded, setResumePdfLoaded] = useState(false)
  const [bioExpanded, setBioExpanded] = useState(false)
  const [viewportWidth, setViewportWidth] = useState<number>(1440)
  const [dossierWidthPx, setDossierWidthPx] = useState<number>(DEFAULT_DOSSIER_WIDTH_PX)
  const [resumeWidthPx, setResumeWidthPx] = useState<number>(DEFAULT_RESUME_WIDTH_PX)
  const [activeResizePane, setActiveResizePane] = useState<'dossier' | 'resume' | null>(null)
  const [isChatDockOpen, setIsChatDockOpen] = useState<boolean>(false)
  const [isChatDockResizing, setIsChatDockResizing] = useState<boolean>(false)
  const latestDossierWidthRef = useRef<number>(DEFAULT_DOSSIER_WIDTH_PX)
  const latestResumeWidthRef = useRef<number>(DEFAULT_RESUME_WIDTH_PX)
  const [confirmRoleCloseOpen, setConfirmRoleCloseOpen] = useState(false)
  const [closingRole, setClosingRole] = useState(false)
  const [roleCloseNotice, setRoleCloseNotice] = useState<string | null>(null)

  // Pinned Dossier Header & Scrollable Body Refs + Active Handoff Edit/Cancel State
  const dossierStickyHeaderRef = useRef<HTMLDivElement | null>(null)
  const dossierScrollBodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setActiveDossierTab('overview')
    setResumeViewMode('pdf')
    setResumePdfLoaded(false)
    setBioExpanded(false)
    if (dossierScrollBodyRef.current) {
      dossierScrollBodyRef.current.scrollTop = 0
    }
  }, [activeDossierId])

  const handleSelectDossierTab = (tab: DossierTabKey) => {
    setActiveDossierTab(tab)
    if (dossierScrollBodyRef.current) {
      dossierScrollBodyRef.current.scrollTop = 0
    }
  }
  const [handoffFocusInput, setHandoffFocusInput] = useState('Technical Screen')
  const [handoffNoteInput, setHandoffNoteInput] = useState('')
  const [handoffSaving, setHandoffSaving] = useState(false)
  const [handoffFeedback, setHandoffFeedback] = useState<string | null>(null)
  const [editingHandoffId, setEditingHandoffId] = useState<string | null>(null)
  const [editAssigneeEmail, setEditAssigneeEmail] = useState('')
  const [editFocus, setEditFocus] = useState('')
  const [editNote, setEditNote] = useState('')

  // Wave 3B: Self-Recusal & Owner/Admin Seat Access Popover State
  const [accessMenuOpen, setAccessMenuOpen] = useState(false)
  const [selfRecusalOpen, setSelfRecusalOpen] = useState(false)
  const [selfRecusalReason, setSelfRecusalReason] = useState('')
  const [selfRecusalSubmitting, setSelfRecusalSubmitting] = useState(false)
  const [selfRecusalError, setSelfRecusalError] = useState<string | null>(null)
  const [seatAccessPanelOpen, setSeatAccessPanelOpen] = useState(false)
  const [seatAccessLoading, setSeatAccessLoading] = useState(false)
  const [seatAccessList, setSeatAccessList] = useState<DossierSeatAccessSummary[]>([])
  const [seatAccessMutatingEmail, setSeatAccessMutatingEmail] = useState<string | null>(null)
  const [seatAccessFeedback, setSeatAccessFeedback] = useState<string | null>(null)

  const loadDossierSeatAccess = async (appId: string) => {
    setSeatAccessLoading(true)
    setSeatAccessFeedback(null)
    const res = await getApplicationDossierSeatAccessAction(appId)
    if (res.ok) {
      setSeatAccessList(res.seats)
    } else {
      setSeatAccessFeedback(res.error || 'Could not load seat access summary.')
    }
    setSeatAccessLoading(false)
  }

  const handleConfirmSelfRecusal = async (dossier: UnifiedPipelineCardItem) => {
    setSelfRecusalSubmitting(true)
    setSelfRecusalError(null)
    const res = await selfRecuseFromApplicationAction({
      applicationId: dossier.id,
      reason: selfRecusalReason,
    })
    if (!res.ok) {
      setSelfRecusalError(res.error || 'Could not complete self-recusal.')
      setSelfRecusalSubmitting(false)
      return
    }
    setSelfRecusalSubmitting(false)
    setSelfRecusalOpen(false)
    setSelfRecusalReason('')
    setSeatAccessPanelOpen(false)
    setActiveDossierId(null)
    setItems((curr) => curr.filter((it) => it.id !== dossier.id))
    setRoleCloseNotice(
      `Self-recusal recorded for ${dossier.fullName}. Access to this dossier, scorecards, offers, and chat channels has been removed.`
    )
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ss-rbac-refresh'))
    }
  }

  const handleAdminToggleSeatRecusal = async (
    dossier: UnifiedPipelineCardItem,
    seat: DossierSeatAccessSummary
  ) => {
    setSeatAccessMutatingEmail(seat.email)
    setSeatAccessFeedback(null)
    if (seat.isRecused && seat.recusalId) {
      const res = await liftConflictRecusalAction({ recusalId: seat.recusalId })
      if (!res.ok) {
        setSeatAccessFeedback(res.error || 'Could not restore access.')
      } else {
        setSeatAccessFeedback(`Restored access for ${seat.name}.`)
        await loadDossierSeatAccess(dossier.id)
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('ss-rbac-refresh'))
        }
      }
    } else {
      const res = await createConflictRecusalAction({
        seatEmail: seat.email,
        seatUserId: seat.userId,
        seatName: seat.name,
        targetType: 'application',
        targetId: dossier.id,
        targetLabel: `${dossier.fullName} · ${dossier.jobTitle}`,
        reason: 'Conflict of interest recusal assigned from Dossier',
      })
      if (!res.ok) {
        setSeatAccessFeedback(res.error || 'Could not recuse seat.')
      } else {
        setSeatAccessFeedback(`Recused ${seat.name} from this dossier & applicant huddle.`)
        await loadDossierSeatAccess(dossier.id)
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('ss-rbac-refresh'))
        }
      }
    }
    setSeatAccessMutatingEmail(null)
  }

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

  const isResumeDrawerOpen = Boolean(
    activeDossier &&
      activeDossier.isRevealed &&
      activeDossier.resumeUrl &&
      showResumePreview
  )

  // Hydrate persisted Dossier & Resume widths + track viewport width & SecureChatDock state
  useEffect(() => {
    if (typeof window === 'undefined') return
    setViewportWidth(window.innerWidth)
    setIsChatDockOpen(Boolean(document.querySelector('[data-ss-chat-dock="true"][data-ss-chat-mode]')))
    try {
      const savedDossier = Number(window.localStorage.getItem(DOSSIER_WIDTH_STORAGE_KEY))
      if (Number.isFinite(savedDossier) && savedDossier >= MIN_DOSSIER_WIDTH_PX) {
        const rounded = Math.round(savedDossier)
        setDossierWidthPx(rounded)
        latestDossierWidthRef.current = rounded
      }
      const savedResume = Number(window.localStorage.getItem(RESUME_WIDTH_STORAGE_KEY))
      if (Number.isFinite(savedResume) && savedResume >= MIN_RESUME_WIDTH_PX) {
        const rounded = Math.round(savedResume)
        setResumeWidthPx(rounded)
        latestResumeWidthRef.current = rounded
      }
    } catch {}

    const handleWinResize = () => setViewportWidth(window.innerWidth)
    const handleChatDockState = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean; isResizing?: boolean }>)?.detail
      if (typeof detail?.open === 'boolean') setIsChatDockOpen(detail.open)
      if (typeof detail?.isResizing === 'boolean') setIsChatDockResizing(detail.isResizing)
    }
    window.addEventListener('resize', handleWinResize)
    window.addEventListener('ss:chat-dock-state', handleChatDockState)
    return () => {
      window.removeEventListener('resize', handleWinResize)
      window.removeEventListener('ss:chat-dock-state', handleChatDockState)
    }
  }, [])

  // Viewport-safe triple-pane width clamping so no pane or pull-tab ever goes unreachable off-screen
  const { effectiveDossierWidth, effectiveResumeWidth, totalRightPanesOffset } = useMemo(() => {
    if (!activeDossier) {
      return {
        effectiveDossierWidth: 0,
        effectiveResumeWidth: 0,
        totalRightPanesOffset: 0,
      }
    }
    const vw = Math.max(360, viewportWidth)
    const reserveChat =
      isChatDockOpen && vw >= MIN_DOSSIER_WIDTH_PX + (isResumeDrawerOpen ? MIN_RESUME_WIDTH_PX : 0) + MIN_CHAT_COMPANION_RESERVE_PX
        ? MIN_CHAT_COMPANION_RESERVE_PX
        : 0
    const maxCombined = Math.max(MIN_DOSSIER_WIDTH_PX, vw - reserveChat - (reserveChat > 0 ? 0 : 16))

    if (!isResumeDrawerOpen) {
      const d = Math.min(Math.max(MIN_DOSSIER_WIDTH_PX, dossierWidthPx), maxCombined)
      return {
        effectiveDossierWidth: d,
        effectiveResumeWidth: 0,
        totalRightPanesOffset: d,
      }
    }

    const desiredDossier = Math.max(MIN_DOSSIER_WIDTH_PX, dossierWidthPx)
    const desiredResume = Math.max(MIN_RESUME_WIDTH_PX, resumeWidthPx)
    if (desiredDossier + desiredResume <= maxCombined) {
      return {
        effectiveDossierWidth: desiredDossier,
        effectiveResumeWidth: desiredResume,
        totalRightPanesOffset: desiredDossier + desiredResume,
      }
    }

    // Proportionally scale Dossier + Resume within available width while honoring minimums
    const minSum = MIN_DOSSIER_WIDTH_PX + MIN_RESUME_WIDTH_PX
    if (maxCombined <= minSum) {
      const half = Math.max(260, Math.floor(maxCombined / 2))
      return {
        effectiveDossierWidth: half,
        effectiveResumeWidth: Math.max(260, maxCombined - half),
        totalRightPanesOffset: maxCombined,
      }
    }

    const ratio = maxCombined / (desiredDossier + desiredResume)
    let scaledDossier = Math.max(MIN_DOSSIER_WIDTH_PX, Math.round(desiredDossier * ratio))
    let scaledResume = Math.max(MIN_RESUME_WIDTH_PX, maxCombined - scaledDossier)
    if (scaledDossier + scaledResume > maxCombined) {
      scaledDossier = Math.max(MIN_DOSSIER_WIDTH_PX, maxCombined - scaledResume)
    }
    return {
      effectiveDossierWidth: scaledDossier,
      effectiveResumeWidth: scaledResume,
      totalRightPanesOffset: scaledDossier + scaledResume,
    }
  }, [activeDossier, isResumeDrawerOpen, viewportWidth, dossierWidthPx, resumeWidthPx, isChatDockOpen])

  // Publish shared CSS custom properties + right-drawer state event for SecureChatDock coordination
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    const root = document.documentElement
    if (!activeDossier) {
      root.style.removeProperty('--ss-dossier-width')
      root.style.removeProperty('--ss-resume-width')
      root.style.removeProperty('--ss-right-panes-offset')
      window.dispatchEvent(
        new CustomEvent('ss:right-drawer-state', {
          detail: { open: false, width: 0, dossierWidth: 0, resumeWidth: 0, isResizing: false },
        })
      )
      return
    }
    root.style.setProperty('--ss-dossier-width', `${effectiveDossierWidth}px`)
    root.style.setProperty('--ss-resume-width', `${effectiveResumeWidth}px`)
    root.style.setProperty('--ss-right-panes-offset', `${totalRightPanesOffset}px`)
    window.dispatchEvent(
      new CustomEvent('ss:right-drawer-state', {
        detail: {
          open: true,
          width: totalRightPanesOffset,
          dossierWidth: effectiveDossierWidth,
          resumeWidth: effectiveResumeWidth,
          isResizing: Boolean(activeResizePane),
        },
      })
    )
  }, [activeDossier, effectiveDossierWidth, effectiveResumeWidth, totalRightPanesOffset, activeResizePane])

  // Safety cleanup on unmount
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.userSelect = ''
        document.body.style.cursor = ''
        document.documentElement.style.removeProperty('--ss-dossier-width')
        document.documentElement.style.removeProperty('--ss-resume-width')
        document.documentElement.style.removeProperty('--ss-right-panes-offset')
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('ss:right-drawer-state', {
            detail: { open: false, width: 0, dossierWidth: 0, resumeWidth: 0, isResizing: false },
          })
        )
      }
    }
  }, [])

  // Window-level pointer drag listeners for Dossier & Resume left-edge pull tabs (immune to iframe mouse capture)
  useEffect(() => {
    if (!activeResizePane || typeof window === 'undefined') return
    const handleWindowPointerMove = (e: PointerEvent) => {
      e.preventDefault()
      const vw = window.innerWidth
      if (activeResizePane === 'dossier') {
        const reserveForOthers =
          (isResumeDrawerOpen ? MIN_RESUME_WIDTH_PX : 0) +
          (isChatDockOpen ? MIN_CHAT_COMPANION_RESERVE_PX : 16)
        const maxAllowed = Math.max(MIN_DOSSIER_WIDTH_PX, vw - reserveForOthers)
        const rawWidth = Math.round(vw - e.clientX)
        const clamped = Math.min(Math.max(MIN_DOSSIER_WIDTH_PX, rawWidth), maxAllowed)
        latestDossierWidthRef.current = clamped
        setDossierWidthPx(clamped)
      } else if (activeResizePane === 'resume') {
        const rightEdgePx = vw - effectiveDossierWidth
        const reserveLeft = isChatDockOpen ? MIN_CHAT_COMPANION_RESERVE_PX : 16
        const maxAllowed = Math.max(MIN_RESUME_WIDTH_PX, rightEdgePx - reserveLeft)
        const rawWidth = Math.round(rightEdgePx - e.clientX)
        const clamped = Math.min(Math.max(MIN_RESUME_WIDTH_PX, rawWidth), maxAllowed)
        latestResumeWidthRef.current = clamped
        setResumeWidthPx(clamped)
      }
    }

    const handleWindowPointerUp = () => {
      const finishedPane = activeResizePane
      setActiveResizePane(null)
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
      try {
        if (finishedPane === 'dossier') {
          window.localStorage.setItem(
            DOSSIER_WIDTH_STORAGE_KEY,
            String(latestDossierWidthRef.current)
          )
        } else if (finishedPane === 'resume') {
          window.localStorage.setItem(
            RESUME_WIDTH_STORAGE_KEY,
            String(latestResumeWidthRef.current)
          )
        }
      } catch {}
    }

    window.addEventListener('pointermove', handleWindowPointerMove)
    window.addEventListener('pointerup', handleWindowPointerUp)
    window.addEventListener('pointercancel', handleWindowPointerUp)
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove)
      window.removeEventListener('pointerup', handleWindowPointerUp)
      window.removeEventListener('pointercancel', handleWindowPointerUp)
    }
  }, [activeResizePane, effectiveDossierWidth, isResumeDrawerOpen, isChatDockOpen])

  const startPaneResize = (
    pane: 'dossier' | 'resume',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
    setActiveResizePane(pane)
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = 'none'
      document.body.style.cursor = 'ew-resize'
    }
  }

  const resetPaneWidth = (
    pane: 'dossier' | 'resume',
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    e.preventDefault()
    e.stopPropagation()
    if (pane === 'dossier') {
      latestDossierWidthRef.current = DEFAULT_DOSSIER_WIDTH_PX
      setDossierWidthPx(DEFAULT_DOSSIER_WIDTH_PX)
      try {
        window.localStorage.setItem(DOSSIER_WIDTH_STORAGE_KEY, String(DEFAULT_DOSSIER_WIDTH_PX))
      } catch {}
    } else {
      latestResumeWidthRef.current = DEFAULT_RESUME_WIDTH_PX
      setResumeWidthPx(DEFAULT_RESUME_WIDTH_PX)
      try {
        window.localStorage.setItem(RESUME_WIDTH_STORAGE_KEY, String(DEFAULT_RESUME_WIDTH_PX))
      } catch {}
    }
  }

  const isAnyPaneResizing = Boolean(activeResizePane) || isChatDockResizing

  const openSecureChatForApplication = (
    dossier: { id: string; fullName: string; jobTitle: string },
    mode: 'applicant' | 'huddle' = 'applicant'
  ) => {
    if (typeof window === 'undefined') return
    window.dispatchEvent(
      new CustomEvent('ss:open-secure-chat', {
        detail: {
          applicationId: dossier.id,
          mode,
          applicantName: dossier.fullName,
          roleTitle: dossier.jobTitle,
        },
      })
    )
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!activeDossier) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const activeEl = document.activeElement as HTMLElement | null
      if (activeEl?.closest?.('[data-ss-chat-dock="true"]')) return
      setEditingHandoffId(null)
      setShowResumePreview(false)
      setActiveDossierId(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeDossier])

  useEffect(() => {
    if (!activeDossier) return
    setNoteDisposition(activeDossier.onFileDisposition || 'keep_on_file')
    setNoteInterviewer(activeDossier.interviewerName || '')
    setNoteText(activeDossier.interviewNote || '')
    setSendArchiveStatusEmail(!activeDossier.antiGhostingNotifiedAt)
    setShowResumePreview(false)
    setNotesFeedback(null)
  }, [activeDossier?.id])

  const handleSaveDossierNotes = async () => {
    if (!activeDossier) return
    setSavingNotes(true)
    setNotesFeedback(null)
    const shouldSendStatusEmail =
      sendArchiveStatusEmail && !activeDossier.antiGhostingNotifiedAt
    try {
      const res = await saveApplicationArchiveMetaAction({
        applicationId: activeDossier.id,
        disposition: noteDisposition,
        interviewerName: noteInterviewer,
        noteText,
        sendStatusEmail: shouldSendStatusEmail,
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
                  antiGhostingNotifiedAt:
                    res.antiGhostingNotifiedAt ?? it.antiGhostingNotifiedAt,
                }
              : it
          )
        )
        if (res.antiGhostingNotifiedAt) {
          setSendArchiveStatusEmail(false)
        }
        setNotesFeedback({
          type: 'ok',
          text: shouldSendStatusEmail
            ? 'Saved to On-File Archive and sent polite status update email to Professional.'
            : 'Saved to On-File Archive.',
        })
      }
    } catch {
      setNotesFeedback({ type: 'err', text: 'Network error saving notes.' })
    } finally {
      setSavingNotes(false)
    }
  }

  const handleMoveStage = async (
    appId: string,
    nextStage: AtsPipelineStage,
    opts?: { sendStatusEmail?: boolean; disposition?: OnFileDisposition }
  ) => {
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
        sendStatusEmail: opts?.sendStatusEmail,
        disposition: opts?.disposition,
      })
      if (!res.ok) {
        setItems(prevItems)
        setStageError(res.error || 'Could not move stage.')
      } else if (res.antiGhostingNotifiedAt) {
        setItems((curr) =>
          curr.map((it) =>
            it.id === appId
              ? { ...it, antiGhostingNotifiedAt: res.antiGhostingNotifiedAt ?? it.antiGhostingNotifiedAt }
              : it
          )
        )
        if (activeDossierId === appId) {
          setSendArchiveStatusEmail(false)
        }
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
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
              Pipeline
            </h1>
            <span className="ss-pill-slate font-mono">
              {filteredGateCount} filtered at front gate
            </span>
          </div>
          <p className="text-[14px] text-slate-400 mt-1">
            Verified inbound applicants and accepted outbound invitations in one 5-stage workflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Filter by role"
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Active Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {formatRoleReqCode(r.id)} · {r.title}
                {r.isActive ? '' : ' (Closed)'}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, skill, or ref ID..."
            className="w-56 rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </header>

      {/* 5-Stage Filter Bar */}
      <div
        data-ss-segmented="true"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b1220] p-1"
      >
        <button
          type="button"
          onClick={() => setSelectedStage('all')}
          className={`rounded-lg px-3.5 py-2 text-[13px] font-semibold transition cursor-pointer ${
            selectedStage === 'all'
              ? 'bg-emerald-600 text-white'
              : 'text-slate-400 hover:text-slate-100'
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
              className={`rounded-lg px-3.5 py-2 text-[13px] font-semibold transition cursor-pointer inline-flex items-center gap-2 ${
                isSelected
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <span>{stage.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-[13px] font-mono font-semibold ${isSelected ? 'bg-white/20 text-white' : 'bg-[#0f172a] text-slate-300'}`}>
                {stageCounts[stage.id]}
              </span>
            </button>
          )
        })}
      </div>

      {stageError && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-rose px-4 py-3 text-[13px] font-medium text-rose-300">
          {stageError}
        </div>
      )}

      {roleCloseNotice && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald px-4 py-3 text-[13px] font-medium text-emerald-300">
          {roleCloseNotice}
        </div>
      )}

      {/* Anti-Ghosting Role Fill Closure Bar when a specific active role is selected */}
      {selectedRoleObj && selectedRoleObj.isActive && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[13px] text-slate-300">
            <strong className="text-slate-100 font-semibold">{selectedRoleObj.title}</strong> ·{' '}
            <span className="font-mono">{remainingActiveApplicantsForSelectedRole}</span> remaining active applicant
            {remainingActiveApplicantsForSelectedRole === 1 ? '' : 's'}
          </div>
          {!confirmRoleCloseOpen ? (
            <button
              type="button"
              data-mark-role-filled="true"
              onClick={() => setConfirmRoleCloseOpen(true)}
              className="shrink-0 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 px-4 py-2 text-[13px] font-semibold text-amber-300 cursor-pointer"
            >
              Mark Role Filled &amp; Close Remaining Applicants
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-amber-300">
                Notify &amp; archive {remainingActiveApplicantsForSelectedRole} remaining applicant(s)?
              </span>
              <button
                type="button"
                data-confirm-role-filled="true"
                disabled={closingRole}
                onClick={handleConfirmCloseRoleAndNotify}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-[13px] font-semibold text-white cursor-pointer"
              >
                {closingRole ? 'Closing...' : 'Confirm & Send Polite Notices'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRoleCloseOpen(false)}
                className="rounded-xl border border-slate-800 px-3 py-1.5 text-[13px] font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pipeline Cards */}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-10 text-center space-y-3">
          <p className="text-[15px] font-semibold text-slate-200">
            No Professionals in this pipeline view yet.
          </p>
          <p className="text-[13px] text-slate-400">
            Share your role apply links from Roles or invite verified talent from Talent Directory.
          </p>
          <div className="flex justify-center gap-2.5 pt-1">
            <Link
              href="/dashboard/employer/roles"
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white"
            >
              Go to Roles
            </Link>
            <Link
              href="/dashboard/employer/search"
              className="rounded-xl border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-200"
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
                className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  item.atsStage === 'archived'
                    ? 'ss-rail-rose'
                    : item.atsStage === 'offer'
                    ? 'ss-rail-amber'
                    : 'ss-rail-emerald'
                }`}
              >
                <div className="min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveDossierId(item.id)}
                      className="text-[16px] font-semibold text-slate-100 hover:text-emerald-300 transition text-left cursor-pointer"
                    >
                      {item.fullName}
                    </button>
                    <span className="ss-pill-sky font-mono">
                      {item.matchScore}% TrueFit™
                    </span>
                    <span className="ss-pill-emerald">
                      {stageObj.label}
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      {item.channel === 'outbound_accepted'
                        ? 'Accepted Invitation'
                        : 'Verified Inbound'}
                    </span>
                    {item.referrerDisplayName && (
                      <span
                        data-pipeline-referred-by={item.referrerDisplayName}
                        className="text-xs font-medium text-slate-300"
                      >
                        · Referred by {item.referrerDisplayName}
                      </span>
                    )}
                    {(item.interviewHandoffs?.length || 0) > 0 && (
                      <span
                        data-pipeline-handoff-count={item.interviewHandoffs?.length || 0}
                        className="text-xs font-medium text-sky-300"
                      >
                        · {item.interviewHandoffs?.length}{' '}
                        {item.interviewHandoffs?.length === 1 ? 'Handoff' : 'Handoffs'}
                      </span>
                    )}
                  </div>

                  <p className="text-[13px] text-slate-400">
                    <strong className="text-slate-200 font-semibold">{item.jobTitle}</strong> · {item.location}
                    {item.experienceYears != null ? ` · ${item.experienceYears} yrs exp` : ''}
                    {item.email ? ` · ${item.email}` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {renderLegalMatchBadge(item.legalNameMatchStatus)}
                    {item.matchedSkills.slice(0, 4).map((skill) => (
                      <span
                        key={skill}
                        className="ss-pill-slate"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 1-Click Stage Controls + Open Dossier */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {viewerPerms.canMovePipelineStage && (
                    <div
                      data-ss-segmented="true"
                      className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0b1220] p-1"
                    >
                      {ATS_PIPELINE_STAGES.map((st) => {
                        const active = item.atsStage === st.id
                        return (
                          <button
                            key={st.id}
                            type="button"
                            data-stage-btn={st.id}
                            disabled={updatingId === item.id || active}
                            onClick={() => handleMoveStage(item.id, st.id)}
                            className={`rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white cursor-default'
                                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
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
                    className="rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3.5 py-2 text-[13px] font-semibold text-emerald-300 cursor-pointer transition"
                  >
                    Profile →
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Slide-Over Professional Dossier Drawer + Adjacent Side-by-Side Resume Drawer */}
      {activeDossier && (
        <div
          onClick={(e) => {
            if (e.target !== e.currentTarget) return
            const targetEl = e.target as HTMLElement | null
            if (
              targetEl?.closest?.('[data-ss-chat-dock="true"]') ||
              targetEl?.closest?.('[data-ss-resume-drawer="open"]')
            ) {
              return
            }
            setEditingHandoffId(null)
            setShowResumePreview(false)
            setActiveDossierId(null)
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs"
        >
          {/* Transparent Full-Screen Drag Shield while actively resizing Dossier or Resume */}
          {activeResizePane && (
            <div
              aria-hidden="true"
              className="fixed inset-0 z-[70] cursor-ew-resize select-none"
            />
          )}

          {/* ADJACENT SIDE-BY-SIDE RESUME SLIDE-OUT DRAWER */}
          {isResumeDrawerOpen && activeDossier.resumeUrl && (
            <div
              data-ss-resume-drawer="open"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              style={{
                right: `${effectiveDossierWidth}px`,
                width: `${effectiveResumeWidth}px`,
              }}
              className={`fixed top-0 bottom-0 h-screen z-[52] bg-[#0f172a] border-l border-slate-800 shadow-lg flex flex-col overflow-visible ${
                isAnyPaneResizing ? '' : 'transition-[right,width] duration-200'
              }`}
            >
              {/* Matching 6px x 27px Flat Left-Edge Resize Pull Tab (Resume Drawer) */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize Resume panel width"
                data-ss-resume-resize-handle="true"
                title="Drag to resize width · Double-click to reset"
                onPointerDown={(e) => startPaneResize('resume', e)}
                onDoubleClick={(e) => resetPaneWidth('resume', e)}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="group absolute -left-2 top-0 bottom-0 w-4 cursor-ew-resize z-30 select-none touch-none"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-[8px] top-0 bottom-0 w-[3px] transition-colors ${
                    activeResizePane === 'resume'
                      ? 'bg-[#10b981]/60'
                      : 'bg-transparent group-hover:bg-[#10b981]/45'
                  }`}
                />
                <span
                  aria-hidden="true"
                  data-ss-resume-resize-grip="true"
                  className="pointer-events-none absolute left-[5px] top-1/2 -translate-y-1/2 w-[6px] h-[27px] bg-[#10b981]"
                />
              </div>

              <div className="flex h-full w-full flex-col overflow-hidden">
                <div className="shrink-0 bg-[#0b1220] border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-2.5 ss-rail-emerald">
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-emerald-400">
                      Resume Document
                    </p>
                    <p
                      data-resume-drawer-applicant-name="true"
                      className="text-[15px] font-semibold text-slate-100 truncate mt-0.5"
                    >
                      {activeDossier.isRevealed
                        ? activeDossier.fullName
                        : `Verified Professional ${activeDossier.referenceId}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      data-ss-segmented="true"
                      className="inline-flex items-center rounded-lg border border-slate-800 bg-[#020617] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setResumeViewMode('pdf')}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition cursor-pointer ${
                          resumeViewMode === 'pdf'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setResumeViewMode('summary')}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition cursor-pointer ${
                          resumeViewMode === 'summary'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Summary
                      </button>
                    </div>
                    <a
                      href={activeDossier.resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-resume-drawer-new-tab="true"
                      className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1.5 text-[12px] font-semibold text-sky-300 transition whitespace-nowrap"
                    >
                      New Tab ↗
                    </a>
                    <button
                      type="button"
                      aria-label="Close Resume Panel"
                      data-resume-drawer-close-btn="true"
                      onClick={() => setShowResumePreview(false)}
                      className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1.5 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer transition"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 bg-[#0b1220] relative overflow-y-auto">
                  {resumeViewMode === 'pdf' ? (
                    <>
                      {!resumePdfLoaded && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0b1220] px-6 text-center">
                          <div className="h-6 w-6 rounded-full border-2 border-emerald-500/30 border-t-emerald-400 animate-spin" />
                          <p className="text-[13px] font-medium text-slate-300">
                            Loading signed resume PDF...
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <button
                              type="button"
                              onClick={() => setResumeViewMode('summary')}
                              className="rounded-lg bg-emerald-500/12 hover:bg-emerald-500/20 px-3 py-1.5 text-[12.5px] font-semibold text-emerald-300 cursor-pointer transition"
                            >
                              View Structured Summary
                            </button>
                            <a
                              href={activeDossier.resumeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3 py-1.5 text-[12.5px] font-semibold text-sky-300 transition"
                            >
                              Open PDF in New Tab ↗
                            </a>
                          </div>
                        </div>
                      )}
                      <iframe
                        src={buildInlinePdfViewerSrc(activeDossier.resumeUrl)}
                        title={`Resume PDF for ${activeDossier.fullName}`}
                        onLoad={() => setResumePdfLoaded(true)}
                        className={`w-full h-full bg-white border-0 ${
                          isAnyPaneResizing ? 'pointer-events-none' : ''
                        }`}
                      />
                    </>
                  ) : (
                    <div className="p-5 space-y-5">
                      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="ss-pill-emerald font-mono">
                            {activeDossier.matchScore}% TrueFit™ Match
                          </span>
                          {activeDossier.experienceYears != null && (
                            <span className="ss-pill-slate font-mono">
                              {activeDossier.experienceYears} yrs experience
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-slate-400">
                          {activeDossier.location}
                          {activeDossier.email ? ` · ${activeDossier.email}` : ''}
                        </p>
                        {activeDossier.bio && (
                          <p className="text-[14px] text-slate-200 leading-relaxed pt-1">
                            {activeDossier.bio}
                          </p>
                        )}
                      </div>

                      {activeDossier.matchedSkills.length > 0 && (
                        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2.5">
                          <p className="text-[13px] font-semibold text-emerald-400">
                            Matched Role Skills ({activeDossier.matchedSkills.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeDossier.matchedSkills.map((s) => (
                              <span key={s} className="ss-pill-emerald">
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {activeDossier.missingSkills.length > 0 && (
                        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2.5">
                          <p className="text-[13px] font-semibold text-amber-300">
                            Skills to Explore ({activeDossier.missingSkills.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {activeDossier.missingSkills.map((s) => (
                              <span key={s} className="ss-pill-amber">
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 flex items-center justify-between gap-3">
                        <span className="text-[13px] text-slate-400">
                          Need the original formatted resume file?
                        </span>
                        <a
                          href={activeDossier.resumeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition whitespace-nowrap"
                        >
                          Open Signed PDF ↗
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MAIN RIGHT-SIDE DOSSIER DRAWER */}
          <div
            data-ss-right-drawer="open"
            data-ss-right-drawer-width={effectiveDossierWidth}
            data-ss-right-drawer-offset={totalRightPanesOffset}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              right: '0px',
              width: `${effectiveDossierWidth}px`,
            }}
            className={`fixed top-0 bottom-0 h-screen z-[53] bg-[#0f172a] border-l border-slate-800 flex flex-col overflow-visible shadow-lg ${
              isAnyPaneResizing ? '' : 'transition-[width] duration-200'
            }`}
          >
            {/* Matching 6px x 27px Flat Left-Edge Resize Pull Tab (Dossier Drawer) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Applicant Profile panel width"
              data-ss-dossier-resize-handle="true"
              title="Drag to resize width · Double-click to reset"
              onPointerDown={(e) => startPaneResize('dossier', e)}
              onDoubleClick={(e) => resetPaneWidth('dossier', e)}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="group absolute -left-2 top-0 bottom-0 w-4 cursor-ew-resize z-30 select-none touch-none"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute left-[8px] top-0 bottom-0 w-[3px] transition-colors ${
                  activeResizePane === 'dossier'
                    ? 'bg-[#10b981]/60'
                    : 'bg-transparent group-hover:bg-[#10b981]/45'
                }`}
              />
              <span
                aria-hidden="true"
                data-ss-dossier-resize-grip="true"
                className="pointer-events-none absolute left-[5px] top-1/2 -translate-y-1/2 w-[6px] h-[27px] bg-[#10b981]"
              />
            </div>

            <div className="flex h-full w-full flex-col overflow-hidden">
            {/* PINNED TOP APPLICANT HEADER — Always visible while scrolling */}
            <div
              ref={dossierStickyHeaderRef}
              data-dossier-sticky-header="true"
              className="shrink-0 z-30 bg-[#0b1220]/95 backdrop-blur-md border-b border-slate-800 px-6 pt-4 pb-0"
            >
              {/* Row 1 — Applicant Identity & Close Button Only */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="ss-pill-emerald font-mono whitespace-nowrap shrink-0">
                      ✓ Verified Shield · {activeDossier.referenceId}
                    </span>
                    <span className="ss-pill-sky font-mono whitespace-nowrap shrink-0">
                      {activeDossier.matchScore}% TrueFit™
                    </span>
                    {activeDossier.referrerDisplayName && (
                      <span
                        data-dossier-referred-by={activeDossier.referrerDisplayName}
                        className="ss-pill-emerald whitespace-nowrap shrink-0"
                      >
                        Referred by {activeDossier.referrerDisplayName}
                      </span>
                    )}
                  </div>
                  <h2
                    data-dossier-applicant-name="true"
                    className="mt-2 text-lg font-semibold leading-snug text-slate-100 break-words"
                  >
                    {activeDossier.fullName}
                  </h2>
                  <p className="mt-0.5 text-[14px] text-slate-400 break-words">
                    {activeDossier.jobTitle} · {activeDossier.location}
                  </p>
                  {activeDossier.email && viewerPerms.canViewCompensationAndOffers && (
                    <p className="mt-1 text-[13px] text-slate-400 break-all">
                      Direct Email:{' '}
                      <a
                        href={`mailto:${activeDossier.email}`}
                        className="font-semibold text-emerald-400 hover:text-emerald-300 hover:underline"
                      >
                        {activeDossier.email}
                      </a>
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  <button
                    type="button"
                    aria-label="Close Applicant Profile"
                    data-dossier-close-btn="true"
                    onClick={() => {
                      setEditingHandoffId(null)
                      setSelfRecusalOpen(false)
                      setSeatAccessPanelOpen(false)
                      setShowResumePreview(false)
                      setActiveDossierId(null)
                    }}
                    className="shrink-0 rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3 py-1.5 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer transition"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Row 2 — Dedicated Dossier Action Bar */}
              <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {viewerPerms.canAccessApplicantHuddles && (
                    <button
                      type="button"
                      data-dossier-open-huddle-btn="true"
                      onClick={() => openSecureChatForApplication(activeDossier, 'huddle')}
                      className="whitespace-nowrap rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-3 py-1.5 text-[13px] font-semibold text-sky-300 cursor-pointer transition"
                    >
                      Team Chat
                    </button>
                  )}
                  {viewerPerms.externalApplicantChat !== 'none' && (
                    <button
                      type="button"
                      data-dossier-open-chat-btn="true"
                      onClick={() => openSecureChatForApplication(activeDossier, 'applicant')}
                      className="whitespace-nowrap rounded-lg bg-emerald-500/[0.12] hover:bg-emerald-500/20 px-3 py-1.5 text-[13px] font-semibold text-emerald-300 cursor-pointer transition"
                    >
                      Secure Chat
                    </button>
                  )}
                </div>
                <div className="relative flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={accessMenuOpen}
                    onClick={() => setAccessMenuOpen((v) => !v)}
                    className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-[13px] font-semibold cursor-pointer transition ${
                      accessMenuOpen || seatAccessPanelOpen || selfRecusalOpen
                        ? 'border-sky-500/40 bg-sky-500/[0.12] text-sky-300'
                        : 'border-slate-800 bg-[#0f172a] text-slate-300 hover:text-white'
                    }`}
                  >
                    ⋯ Access
                  </button>
                  {accessMenuOpen && (
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl border border-slate-700 bg-[#0b1220] p-1.5 shadow-2xl space-y-1">
                      {viewerPerms.canManageCompanyAndTeam && (
                        <button
                          type="button"
                          data-dossier-seat-access-btn="true"
                          onClick={() => {
                            const nextOpen = !seatAccessPanelOpen
                            setSeatAccessPanelOpen(nextOpen)
                            setSelfRecusalOpen(false)
                            setAccessMenuOpen(false)
                            if (nextOpen) {
                              void loadDossierSeatAccess(activeDossier.id)
                            }
                          }}
                          className="w-full text-left rounded-lg px-3 py-2 text-[13px] font-semibold text-slate-200 hover:bg-slate-800 hover:text-white cursor-pointer transition"
                        >
                          Seat Access &amp; Blocks
                        </button>
                      )}
                      <button
                        type="button"
                        data-dossier-self-recuse-btn="true"
                        onClick={() => {
                          setSelfRecusalOpen((v) => !v)
                          setSeatAccessPanelOpen(false)
                          setAccessMenuOpen(false)
                          setSelfRecusalError(null)
                        }}
                        className="w-full text-left rounded-lg px-3 py-2 text-[13px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer transition"
                      >
                        Step Away (Conflict)
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Row 3 — Full-Width Inline Governance Panels */}
              {/* Inline 1-Click Self-Recusal Confirmation Banner */}
              {selfRecusalOpen && (
                <div
                  data-dossier-self-recuse-panel="true"
                  className="w-full mt-3 rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-rose p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="ss-pill-rose">Conflict of Interest — Step Away</span>
                    {viewerRoleLabel ? (
                      <span className="text-[13px] text-slate-400">Seat: {viewerRoleLabel}</span>
                    ) : null}
                  </div>
                  <p className="text-[13px] text-slate-300 leading-relaxed">
                    You will immediately lose access to this applicant profile, scorecards, offers, and applicant chat channels. Only a Workspace Owner or Admin can restore access.
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      maxLength={200}
                      value={selfRecusalReason}
                      onChange={(e) => setSelfRecusalReason(e.target.value)}
                      placeholder="Optional 1-line reason (e.g. Former colleague / personal conflict)"
                      className="flex-1 h-9 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[13px] text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={selfRecusalSubmitting}
                      onClick={() => handleConfirmSelfRecusal(activeDossier)}
                      className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-[13px] font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {selfRecusalSubmitting ? 'Updating...' : 'Confirm Step Away'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelfRecusalOpen(false)}
                      className="h-9 px-3 rounded-lg border border-slate-800 bg-[#0b1220] text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                  {selfRecusalError && (
                    <p className="text-[13px] text-rose-300 font-medium">{selfRecusalError}</p>
                  )}
                </div>
              )}

              {/* Owner/Admin Inline Seat Access & Recusals Panel */}
              {seatAccessPanelOpen && viewerPerms.canManageCompanyAndTeam && (
                <div
                  data-dossier-seat-access-panel="true"
                  className="w-full mt-3 rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-300">
                      Seat Access &amp; Conflict Blocks · This Profile &amp; Team Chat
                    </span>
                    <button
                      type="button"
                      onClick={() => setSeatAccessPanelOpen(false)}
                      className="text-[13px] font-semibold text-slate-400 hover:text-white cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  {seatAccessFeedback && (
                    <p className="text-[13px] text-emerald-300 font-medium">{seatAccessFeedback}</p>
                  )}
                  {seatAccessLoading ? (
                    <p className="text-[13px] text-slate-400">Checking live seat permissions...</p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#0b1220]">
                      {seatAccessList.map((s) => (
                        <div
                          key={s.email}
                          className="px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[13px] font-semibold text-white truncate">
                                {s.name}
                              </span>
                              <span className="ss-pill-slate">{s.roleLabel}</span>
                              {s.isRecused ? (
                                <span className="ss-pill-rose">
                                  Conflict Block ({s.recusalScope === 'job' ? 'Role' : 'Profile'})
                                </span>
                              ) : s.canViewDossier ? (
                                <span className="ss-pill-emerald">
                                  {s.canViewHuddle ? 'Profile + Team Chat' : 'Profile Only'}
                                </span>
                              ) : (
                                <span className="ss-pill-amber">Out of Scope</span>
                              )}
                            </div>
                            <p className="text-[13px] text-slate-500 truncate">{s.email}</p>
                          </div>
                          <button
                            type="button"
                            disabled={seatAccessMutatingEmail === s.email}
                            onClick={() => handleAdminToggleSeatRecusal(activeDossier, s)}
                            className={`px-2.5 py-1 rounded-lg border text-[13px] font-semibold cursor-pointer disabled:opacity-50 shrink-0 ${
                              s.isRecused
                                ? 'border-emerald-500/40 bg-emerald-500/[0.12] text-emerald-300 hover:bg-emerald-500/20'
                                : 'border-rose-500/40 bg-rose-500/[0.12] text-rose-300 hover:bg-rose-500/20'
                            }`}
                          >
                            {seatAccessMutatingEmail === s.email
                              ? '...'
                              : s.isRecused
                              ? 'Restore'
                              : 'Recuse'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Row 4 — Pinned Overlapping Folder Tabs flush on header bottom edge */}
              <div className="mt-4 -mx-6 px-6">
                <SectionTabBar<DossierTabKey>
                  ariaLabel="Applicant profile sections"
                  accent="emerald"
                  compact
                  activeSurfaceClass="bg-[#0f172a]"
                  className="border-b-0"
                  activeKey={activeDossierTab}
                  onSelect={handleSelectDossierTab}
                  tabs={[
                    { key: 'overview', label: 'Overview' },
                    {
                      key: 'brief',
                      label: 'AI Brief',
                      badge: activeDossier.aiInterviewBrief ? '✓' : undefined,
                      badgeTone: 'emerald',
                    },
                    ...(viewerPerms.canScheduleInterviews
                      ? [
                          {
                            key: 'booking' as const,
                            label: 'Schedule',
                            badge:
                              activeDossier.directInterview?.status === 'confirmed'
                                ? 'Booked'
                                : activeDossier.directInterview?.status === 'proposed'
                                ? 'Sent'
                                : undefined,
                            badgeTone:
                              activeDossier.directInterview?.status === 'confirmed'
                                ? ('emerald' as const)
                                : ('sky' as const),
                          },
                        ]
                      : []),
                    {
                      key: 'scorecard',
                      label: 'Scorecard',
                      badge: activeDossier.scorecards.length > 0 ? activeDossier.scorecards.length : undefined,
                      badgeTone: 'emerald',
                    },
                    ...(viewerPerms.canViewCompensationAndOffers
                      ? [
                          {
                            key: 'offer' as const,
                            label: 'Offer',
                            badge:
                              activeDossier.formalOffer?.status === 'signed'
                                ? 'Signed'
                                : activeDossier.formalOffer?.status === 'pending_signature'
                                ? 'Sent'
                                : undefined,
                            badgeTone:
                              activeDossier.formalOffer?.status === 'signed'
                                ? ('emerald' as const)
                                : ('amber' as const),
                          },
                        ]
                      : []),
                    ...(viewerPerms.canMovePipelineStage
                      ? [
                          {
                            key: 'notes' as const,
                            label: 'Notes',
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </div>

            {/* INDEPENDENTLY SCROLLABLE LOWER BODY */}
            <div
              ref={dossierScrollBodyRef}
              data-dossier-scroll-body="true"
              className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
            >
            {activeDossierTab === 'overview' && (
            <>
            {/* Stage Switcher inside Drawer (Hidden for Interviewers) */}
            {viewerPerms.canMovePipelineStage && (
              <div className="space-y-2">
                <span className="block text-[13px] font-semibold text-slate-400">
                  Pipeline Stage
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ATS_PIPELINE_STAGES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={updatingId === activeDossier.id}
                      onClick={() =>
                        handleMoveStage(
                          activeDossier.id,
                          st.id,
                          st.id === 'archived'
                            ? {
                                sendStatusEmail:
                                  sendArchiveStatusEmail && !activeDossier.antiGhostingNotifiedAt,
                                disposition: noteDisposition,
                              }
                            : undefined
                        )
                      }
                      className={`rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
                        activeDossier.atsStage === st.id
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-slate-800 bg-[#0f172a] text-slate-300 hover:border-emerald-500/50'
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
                <div className="space-y-1.5">
                  <p
                    className={`text-[14px] text-slate-300 leading-relaxed ${
                      bioExpanded ? '' : 'line-clamp-4'
                    }`}
                  >
                    {activeDossier.bio}
                  </p>
                  {activeDossier.bio.length > 220 && (
                    <button
                      type="button"
                      onClick={() => setBioExpanded((prev) => !prev)}
                      className="text-[12.5px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      {bioExpanded ? 'Show less' : 'Show full summary'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Resume Document Bar (Opens Adjacent Side-by-Side Resume Drawer) */}
            <div
              data-dossier-resume-bar="true"
              className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <p className="text-[14px] font-semibold text-slate-100">
                    Resume Document
                  </p>
                  <p className="text-[13px] text-slate-400">
                    {!activeDossier.isRevealed
                      ? 'Protected until this application is unlocked for review.'
                      : activeDossier.resumeUrl
                      ? 'Signed PDF ready for side-by-side review or new-tab viewing.'
                      : 'No uploaded PDF resume is currently on file for this Professional.'}
                  </p>
                </div>

                {activeDossier.isRevealed && activeDossier.resumeUrl && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-toggle-resume-preview="true"
                      onClick={() => setShowResumePreview((prev) => !prev)}
                      className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
                        showResumePreview
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-emerald-500/[0.12] hover:bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {showResumePreview ? 'Close Resume Panel' : 'Open Resume Side-by-Side'}
                    </button>
                    <a
                      href={activeDossier.resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-open-resume-new-tab="true"
                      className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-[13px] font-semibold text-sky-300 transition"
                    >
                      Open PDF in New Tab ↗
                    </a>
                  </div>
                )}
              </div>

              {!activeDossier.isRevealed ? (
                <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber px-3.5 py-2.5 text-[13px] text-amber-200">
                  Resume PDF preview is protected until this application is unlocked for review.
                </div>
              ) : !activeDossier.resumeUrl ? (
                <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[13px] text-slate-400">
                  This Professional applied with a verified structured profile and does not have a PDF resume uploaded on file.
                </div>
              ) : null}
            </div>

            {/* Matched & Missing Skills */}
            {(activeDossier.matchedSkills.length > 0 || activeDossier.missingSkills.length > 0) && (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
                <div className="p-4 space-y-2">
                  <p className="text-[13px] font-semibold text-emerald-400">
                    Matched Skills
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeDossier.matchedSkills.length > 0 ? (
                      activeDossier.matchedSkills.map((s) => (
                        <span
                          key={s}
                          className="ss-pill-emerald"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[13px] text-slate-500">None listed</span>
                    )}
                  </div>
                </div>
                <div className="p-4 space-y-2">
                  <p className="text-[13px] font-semibold text-amber-300">
                    Gaps to Explore
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeDossier.missingSkills.length > 0 ? (
                      activeDossier.missingSkills.map((s) => (
                        <span
                          key={s}
                          className="ss-pill-amber"
                        >
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-[13px] text-slate-500">No gaps flagged</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Pre-ID Logistics & Human-Intent Answers (when present) */}
            {activeDossier.preIdLogisticsSummary.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2">
                <p className="text-[13px] font-semibold text-slate-400">
                  Pre-ID Logistics Responses
                </p>
                {activeDossier.preIdLogisticsSummary.map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[13px] gap-2">
                    <span className="text-slate-300">{row.label}</span>
                    <span className="font-semibold text-emerald-300 uppercase">{row.answer}</span>
                  </div>
                ))}
              </div>
            )}

            {activeDossier.humanIntentAnswer && (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-slate-400">
                    Human-Intent Response
                  </p>
                  <span
                    className={
                      activeDossier.humanIntentPasted
                        ? 'ss-pill-amber'
                        : 'ss-pill-emerald'
                    }
                  >
                    {activeDossier.humanIntentPasted ? 'Pasted (Advisory)' : 'Typed Directly'}
                  </span>
                </div>
                <p className="text-[14px] text-slate-200 leading-relaxed">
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
                      <p className="text-[14px] font-semibold text-emerald-400">
                        Active Handoffs &amp; Interview Assignments
                      </p>
                      <p className="text-[13px] text-slate-400">
                        Assign, edit focus/assignee, or cancel interview handoffs cleanly.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="ss-pill-slate font-mono">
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
                          className="rounded-full bg-rose-500/12 hover:bg-rose-500/20 px-3 py-1 text-[13px] font-medium text-rose-300 cursor-pointer disabled:opacity-50"
                        >
                          Cancel All
                        </button>
                      )}
                    </div>
                  </div>

                  {handoffFeedback && (
                    <p className="text-[13px] font-medium text-rose-300">{handoffFeedback}</p>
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
                            className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 space-y-2"
                          >
                            {isEditing ? (
                              <div className="space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <select
                                    aria-label="Reassign teammate"
                                    data-edit-handoff-assignee="true"
                                    value={editAssigneeEmail}
                                    onChange={(e) => setEditAssigneeEmail(e.target.value)}
                                    className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] font-medium text-slate-100"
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
                                    className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] text-slate-100"
                                  />
                                </div>
                                <input
                                  type="text"
                                  data-edit-handoff-note="true"
                                  value={editNote}
                                  onChange={(e) => setEditNote(e.target.value)}
                                  placeholder="Optional handoff note..."
                                  className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] text-slate-100"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingHandoffId(null)}
                                    className="rounded-xl border border-slate-800 px-3 py-1.5 text-[13px] font-semibold text-slate-300 cursor-pointer"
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
                                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-[13px] font-semibold text-white cursor-pointer disabled:opacity-50"
                                  >
                                    {handoffSaving ? 'Saving...' : 'Save Handoff'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[14px] font-semibold text-slate-100 truncate">
                                      {sanitizeSeatDisplayName(memberMeta?.name) || ho.assigneeEmail}
                                    </span>
                                    {memberMeta && (
                                      <span className="ss-pill-slate">
                                        {getEmployerRoleMeta(memberMeta.atsRole).shortLabel}
                                      </span>
                                    )}
                                    <span className="ss-pill-sky">
                                      {ho.focus}
                                    </span>
                                  </div>
                                  {sanitizeSeatDisplayName(memberMeta?.name) && (
                                    <p className="text-[13px] text-slate-400 truncate">
                                      {ho.assigneeEmail}
                                    </p>
                                  )}
                                  {ho.note && (
                                    <p className="text-[13px] text-slate-300">{ho.note}</p>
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
                                    className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 px-3 py-1 text-[13px] font-semibold text-emerald-300 cursor-pointer"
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
                                    className="rounded-xl bg-rose-500/12 hover:bg-rose-500/20 px-3 py-1 text-[13px] font-semibold text-rose-300 cursor-pointer disabled:opacity-50"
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
                    <div className="pt-2.5 border-t border-slate-800 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          aria-label="Handoff Focus"
                          value={handoffFocusInput}
                          onChange={(e) => setHandoffFocusInput(e.target.value)}
                          className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] font-medium text-slate-100"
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
                          className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500"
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
                            className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 hover:text-white px-3 py-1.5 text-[13px] font-medium text-slate-300 transition cursor-pointer disabled:opacity-50"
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
            </>
            )}

            {/* Wave 2 Tabbed Sections (Kept mounted so unsaved drafts persist when switching tabs) */}
            <EmployerDossierWave2Accordion
              dossier={activeDossier}
              orgName={orgName}
              currentUserEmail={currentUserEmail}
              viewerAtsRole={viewerAtsRole}
              viewerCapabilities={viewerCapabilities}
              teamBookingLinks={teamBookingLinks}
              activeSection={
                activeDossierTab === 'brief' ||
                activeDossierTab === 'booking' ||
                activeDossierTab === 'scorecard' ||
                activeDossierTab === 'offer'
                  ? (activeDossierTab as Wave2SectionKey)
                  : null
              }
              onDossierUpdated={(patch) => {
                setItems((curr) =>
                  curr.map((it) => (it.id === activeDossier.id ? { ...it, ...patch } : it))
                )
              }}
            />

            {/* On-File Archive Disposition & Interview Notes (Hidden for Interviewers) */}
            {activeDossierTab === 'notes' && viewerPerms.canMovePipelineStage && (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[14px] font-semibold text-emerald-400">
                  On-File Archive &amp; Interview Notes
                </p>
                <span className="text-[13px] text-slate-400">Synced with Talent Directory</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {ON_FILE_DISPOSITIONS.map((d) => {
                  const selected = noteDisposition === d.id
                  const activeCls =
                    d.id === 'priority_on_file'
                      ? 'ss-pill-amber'
                      : d.id === 'not_a_fit'
                      ? 'ss-pill-rose'
                      : 'ss-pill-emerald'
                  return (
                    <button
                      key={d.id}
                      type="button"
                      data-disposition-pill={d.id}
                      onClick={() => setNoteDisposition(d.id)}
                      className={`rounded-full px-3 py-1 text-[13px] font-medium transition cursor-pointer ${
                        selected
                          ? activeCls
                          : 'bg-[#0b1220] text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {d.label}
                    </button>
                  )
                })}
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-400 mb-1">
                  Interviewer
                </label>
                <input
                  type="text"
                  name="dossier_interviewer"
                  value={noteInterviewer}
                  onChange={(e) => setNoteInterviewer(e.target.value)}
                  maxLength={80}
                  placeholder="e.g., Jordan Lee (VP Engineering)"
                  className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-400 mb-1">
                  Private Interview &amp; Archive Notes
                </label>
                <textarea
                  name="dossier_interview_notes"
                  rows={3}
                  maxLength={1500}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Key strengths, technical takeaways, or timing for future roles..."
                  className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
                <label
                  className={`inline-flex items-center gap-2.5 text-[13px] font-medium ${
                    activeDossier.antiGhostingNotifiedAt
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-200 cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    data-send-archive-status-email="true"
                    checked={!activeDossier.antiGhostingNotifiedAt && sendArchiveStatusEmail}
                    disabled={Boolean(activeDossier.antiGhostingNotifiedAt)}
                    onChange={(e) => setSendArchiveStatusEmail(e.target.checked)}
                  />
                  <span>Send polite status update email to Professional</span>
                </label>
                {activeDossier.antiGhostingNotifiedAt ? (
                  <span
                    data-archive-email-already-sent="true"
                    className="ss-pill-slate"
                  >
                    Status update email already sent
                  </span>
                ) : (
                  <span className="text-[12px] text-slate-400">
                    Private notes &amp; scorecards are never shared
                  </span>
                )}
              </div>

              {notesFeedback && (
                <p
                  className={`text-[13px] font-medium ${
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
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
                >
                  {savingNotes ? 'Saving...' : 'Save Notes & Status'}
                </button>
              </div>
            </div>
            )}

            <div className="pt-3 flex items-center justify-end border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setEditingHandoffId(null)
                  setShowResumePreview(false)
                  setActiveDossierId(null)
                }}
                className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer transition"
              >
                Close
              </button>
            </div>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
