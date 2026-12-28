'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import {
  getChatEmailNotificationPreference,
  getEmployerInternalTeamChatData,
  getSecureChatThreads,
  markInternalTeamChatThreadRead,
  sendInternalTeamChatMessage,
  updateChatEmailNotificationPreference,
  type EmployerTeammateContact,
  type InternalTeamThreadSummary,
  type SecureChatThreadSummary,
} from '@/app/dashboard/messaging-actions'
import {
  CHAT_EMAIL_PREF_OPTIONS,
  DEFAULT_CHAT_EMAIL_PREF,
  type ChatEmailNotificationPref,
} from '@/lib/chat-preferences'
import SecureMessageThread from '@/components/SecureMessageThread'

type ChatFilter = 'all' | 'unread' | 'application' | 'invitation'
type EmployerLane = 'applicants' | 'team'
type StandaloneSize = 'compact' | 'maximized'

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return ''
  const ms = new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return 'now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay < 7) return `${diffDay}d`
  return new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function buildClientDmKey(userA: string, userB: string): string {
  const sorted = [userA.trim(), userB.trim()].sort()
  return `dm:${sorted[0]}_${sorted[1]}`
}

const DEFAULT_DOCK_WIDTH_PX = 680
const MIN_DOCK_WIDTH_PX = 360
const SPLIT_VIEW_MIN_WIDTH_PX = 580
const WIDTH_STORAGE_KEY = 'ss_chat_dock_width_v1'

export default function SecureChatDock({
  role,
}: {
  role: 'candidate' | 'employer' | null
}) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const [standaloneSize, setStandaloneSize] =
    useState<StandaloneSize>('compact')
  const [loading, setLoading] = useState(false)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [viewerRole, setViewerRole] = useState<'employer' | 'candidate' | null>(
    role
  )
  const [canSendApplicantMessages, setCanSendApplicantMessages] = useState(true)

  // External Applicant Threads
  const [threads, setThreads] = useState<SecureChatThreadSummary[]>([])
  const [externalUnreadCount, setExternalUnreadCount] = useState(0)
  const [activeAppId, setActiveAppId] = useState<string | null>(null)
  const [filter, setFilter] = useState<ChatFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Employer Internal Hiring Team Chat
  const [activeLane, setActiveLane] = useState<EmployerLane>('applicants')
  const [teamOrgId, setTeamOrgId] = useState<string | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [teammates, setTeammates] = useState<EmployerTeammateContact[]>([])
  const [teamThreads, setTeamThreads] = useState<InternalTeamThreadSummary[]>(
    []
  )
  const [internalUnreadCount, setInternalUnreadCount] = useState(0)
  const [activeTeamKey, setActiveTeamKey] = useState<string>('general')
  const [teamSearchQuery, setTeamSearchQuery] = useState('')
  const [dmPickerOpen, setDmPickerOpen] = useState(false)
  const [huddleMetaContext, setHuddleMetaContext] = useState<{
    applicationId: string
    applicantName: string
    roleTitle: string
  } | null>(null)
  const [dmDraftTarget, setDmDraftTarget] =
    useState<EmployerTeammateContact | null>(null)
  const [teamDraft, setTeamDraft] = useState('')
  const [teamSending, setTeamSending] = useState(false)
  const [teamError, setTeamError] = useState<string | null>(null)

  // Email Notification Preferences & Chat Permissions Popovers
  const [emailPref, setEmailPref] = useState<ChatEmailNotificationPref>(
    DEFAULT_CHAT_EMAIL_PREF
  )
  const [emailPrefOpen, setEmailPrefOpen] = useState(false)
  const [permissionsOpen, setPermissionsOpen] = useState(false)
  const [emailPrefSaving, setEmailPrefSaving] = useState(false)

  // Single-column narrow mode, horizontal drag-resize & right-drawer awareness
  const [singleColView, setSingleColView] = useState<'list' | 'thread'>('list')
  const [viewportWidth, setViewportWidth] = useState<number>(1440)
  const [rightDrawerWidth, setRightDrawerWidth] = useState<number>(0)
  const [isRightPaneResizing, setIsRightPaneResizing] = useState<boolean>(false)
  const [userWidthPx, setUserWidthPx] = useState<number>(DEFAULT_DOCK_WIDTH_PX)
  const [isResizingWidth, setIsResizingWidth] = useState<boolean>(false)

  const fetchInFlightRef = useRef(false)
  const teamFetchInFlightRef = useRef(false)
  const teamScrollRef = useRef<HTMLDivElement | null>(null)
  const teamChannelRef = useRef<any>(null)
  const latestWidthRef = useRef<number>(DEFAULT_DOCK_WIDTH_PX)

  const isEmployer = (viewerRole || role) === 'employer'
  const totalUnreadCount =
    externalUnreadCount + (isEmployer ? internalUnreadCount : 0)

  // Hydrate standalone size & horizontal width preferences from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const savedSize = window.localStorage.getItem('ss_chat_dock_size')
      if (savedSize === 'maximized' || savedSize === 'compact') {
        setStandaloneSize(savedSize)
      }
      const savedWidth = Number(window.localStorage.getItem(WIDTH_STORAGE_KEY))
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_DOCK_WIDTH_PX) {
        const clamped = Math.round(savedWidth)
        setUserWidthPx(clamped)
        latestWidthRef.current = clamped
      }
    } catch {}
  }, [])

  // Safety cleanup if unmounted mid-resize
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.userSelect = ''
        document.body.style.cursor = ''
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('ss:chat-dock-state', {
            detail: { open: false, isResizing: false },
          })
        )
      }
    }
  }, [])

  // Broadcast SecureChatDock open & resizing state for triple-pane viewport clamping + iframe drag guard
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.dispatchEvent(
      new CustomEvent('ss:chat-dock-state', {
        detail: { open: isOpen, isResizing: isResizingWidth },
      })
    )
  }, [isOpen, isResizingWidth])

  const toggleStandaloneSize = () => {
    const next: StandaloneSize =
      standaloneSize === 'maximized' ? 'compact' : 'maximized'
    setStandaloneSize(next)
    try {
      window.localStorage.setItem('ss_chat_dock_size', next)
    } catch {}
  }

  // Load user's chat email notification preference
  useEffect(() => {
    if (!role) return
    getChatEmailNotificationPreference()
      .then((res) => {
        if (res.ok) setEmailPref(res.pref)
      })
      .catch(() => {})
  }, [role])

  const handleChangeEmailPref = async (next: ChatEmailNotificationPref) => {
    if (emailPrefSaving) return
    setEmailPref(next)
    setEmailPrefSaving(true)
    try {
      await updateChatEmailNotificationPreference(next)
    } catch {}
    setEmailPrefSaving(false)
    setEmailPrefOpen(false)
  }

  // Fetch external applicant threads
  const refreshThreads = useCallback(async () => {
    if (!role || fetchInFlightRef.current) return
    fetchInFlightRef.current = true
    if (!hasLoadedOnce) setLoading(true)
    try {
      const res = await getSecureChatThreads()
      if (!res.error) {
        setViewerRole(res.viewerRole || role)
        setCanSendApplicantMessages(res.canSendMessages)
        setThreads(res.threads)
        setExternalUnreadCount(res.totalUnreadCount)
        setHasLoadedOnce(true)
      }
    } catch {
      // Ignore transient network hiccups
    } finally {
      setLoading(false)
      fetchInFlightRef.current = false
    }
  }, [role, hasLoadedOnce])

  // Fetch Employer internal Hiring Team threads
  const refreshTeamThreads = useCallback(async () => {
    if (role !== 'employer' || teamFetchInFlightRef.current) return
    teamFetchInFlightRef.current = true
    try {
      const res = await getEmployerInternalTeamChatData()
      if (res.ok) {
        if (res.organizationId) setTeamOrgId(res.organizationId)
        if (res.currentUserId) setCurrentUserId(res.currentUserId)
        setTeammates(res.teammates)
        setTeamThreads(res.threads)
        setInternalUnreadCount(res.totalInternalUnreadCount)
      }
    } catch {
      // Ignore transient hiccups
    } finally {
      teamFetchInFlightRef.current = false
    }
  }, [role])

  // Initial load + visibility restore + Applications Realtime sync
  useEffect(() => {
    if (!role) return
    refreshThreads()
    if (role === 'employer') refreshTeamThreads()

    const supabase = createClient()
    const channel = supabase
      .channel('ss-chat-dock-sync')
      .on('broadcast', { event: 'dashboard-update' }, () => {
        refreshThreads()
        if (role === 'employer') refreshTeamThreads()
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'applications',
        },
        () => {
          refreshThreads()
        }
      )
      .subscribe()

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshThreads()
        if (role === 'employer') refreshTeamThreads()
      }
    }
    const handleRbacRefresh = () => {
      refreshThreads()
      if (role === 'employer') refreshTeamThreads()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('ss-rbac-refresh', handleRbacRefresh)

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshThreads()
        if (role === 'employer') refreshTeamThreads()
      }
    }, 15000)

    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('ss-rbac-refresh', handleRbacRefresh)
      supabase.removeChannel(channel)
    }
  }, [role, refreshThreads, refreshTeamThreads])

  // Org-scoped Supabase Realtime channel for internal Hiring Team messages
  useEffect(() => {
    if (role !== 'employer' || !teamOrgId) return
    const supabase = createClient()
    const ch = supabase
      .channel(`ss-org-team-chat-${teamOrgId}`)
      .on('broadcast', { event: 'team-chat-update' }, () => {
        refreshTeamThreads()
      })
      .subscribe()
    teamChannelRef.current = ch
    return () => {
      supabase.removeChannel(ch)
      teamChannelRef.current = null
    }
  }, [role, teamOrgId, refreshTeamThreads])

  // Mark internal team thread read when viewing it
  useEffect(() => {
    if (!isOpen || !isEmployer || activeLane !== 'team' || !activeTeamKey) {
      return
    }
    const existing = teamThreads.find((t) => t.threadKey === activeTeamKey)
    if (existing && existing.unreadCount > 0) {
      markInternalTeamChatThreadRead(activeTeamKey)
        .then(() => refreshTeamThreads())
        .catch(() => {})
    }
  }, [isOpen, isEmployer, activeLane, activeTeamKey, teamThreads, refreshTeamThreads])

  // Auto-scroll internal team message feed
  const activeTeamThreadObj = useMemo(
    () => teamThreads.find((t) => t.threadKey === activeTeamKey) || null,
    [teamThreads, activeTeamKey]
  )

  useEffect(() => {
    if (teamScrollRef.current) {
      teamScrollRef.current.scrollTop = teamScrollRef.current.scrollHeight
    }
  }, [activeTeamKey, activeTeamThreadObj?.messages.length, activeLane, isOpen])

  // Track viewport width + [data-ss-right-drawer="open"] (including adjacent Resume Drawer offset) dynamically
  useEffect(() => {
    if (typeof window === 'undefined') return
    let activeResizeObserver: ResizeObserver | null = null

    const measureDrawer = () => {
      setViewportWidth(window.innerWidth)
      const drawerEl = document.querySelector<HTMLElement>(
        '[data-ss-right-drawer="open"]'
      )
      if (!drawerEl) {
        setRightDrawerWidth(0)
        setIsRightPaneResizing(false)
        if (activeResizeObserver) {
          activeResizeObserver.disconnect()
          activeResizeObserver = null
        }
        return
      }
      const attrOffset = Number(
        drawerEl.getAttribute('data-ss-right-drawer-offset') || 0
      )
      const attrWidth = Number(
        drawerEl.getAttribute('data-ss-right-drawer-width') || 0
      )
      const rectWidth = Math.round(drawerEl.getBoundingClientRect().width)
      const resumeEl = document.querySelector<HTMLElement>(
        '[data-ss-resume-drawer="open"]'
      )
      const resumeRectWidth = resumeEl
        ? Math.round(resumeEl.getBoundingClientRect().width)
        : 0
      const resolvedOffset =
        attrOffset > 0
          ? attrOffset
          : (rectWidth > 0 ? rectWidth : attrWidth) + resumeRectWidth
      setRightDrawerWidth(resolvedOffset)

      if (!activeResizeObserver && typeof ResizeObserver !== 'undefined') {
        activeResizeObserver = new ResizeObserver(() => {
          measureDrawer()
        })
        activeResizeObserver.observe(drawerEl)
      }
    }

    measureDrawer()
    const handleResize = () => measureDrawer()
    const handleDrawerEvent = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          open?: boolean
          width?: number
          isResizing?: boolean
        }>
      )?.detail
      if (detail && detail.open === false) {
        setRightDrawerWidth(0)
        setIsRightPaneResizing(false)
      } else {
        if (typeof detail?.isResizing === 'boolean') {
          setIsRightPaneResizing(detail.isResizing)
        }
        if (typeof detail?.width === 'number' && detail.width > 0) {
          setRightDrawerWidth(Math.round(detail.width))
        } else {
          requestAnimationFrame(measureDrawer)
        }
      }
    }

    const mutationObserver = new MutationObserver(() => measureDrawer())
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'data-ss-right-drawer',
        'data-ss-right-drawer-width',
        'data-ss-right-drawer-offset',
        'data-ss-resume-drawer',
      ],
    })

    window.addEventListener('resize', handleResize)
    window.addEventListener('ss:right-drawer-state', handleDrawerEvent)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('ss:right-drawer-state', handleDrawerEvent)
      mutationObserver.disconnect()
      if (activeResizeObserver) activeResizeObserver.disconnect()
    }
  }, [pathname])

  // Global open trigger: `ss:open-secure-chat`
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOpenEvent = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          applicationId?: string
          mode?: 'applicant' | 'huddle'
          applicantName?: string
          roleTitle?: string
          teamThreadKey?: string
        }>
      )?.detail
      setIsOpen(true)
      setEmailPrefOpen(false)
      setPermissionsOpen(false)
      setDmPickerOpen(false)
      setDmDraftTarget(null)
      const viewerIsEmployer = (viewerRole || role) === 'employer'
      if (detail?.teamThreadKey && viewerIsEmployer) {
        setActiveLane('team')
        setActiveTeamKey(detail.teamThreadKey)
        setSingleColView('thread')
        refreshTeamThreads()
        return
      }
      if (detail?.applicationId) {
        setActiveAppId(detail.applicationId)
        if (detail.applicantName || detail.roleTitle) {
          setHuddleMetaContext({
            applicationId: detail.applicationId,
            applicantName: detail.applicantName || 'Applicant',
            roleTitle: detail.roleTitle || 'Protected Role',
          })
        }
        if (detail.mode === 'huddle' && viewerIsEmployer) {
          setActiveLane('team')
          setActiveTeamKey(`huddle:${detail.applicationId}`)
        } else {
          setActiveLane('applicants')
        }
        setSingleColView('thread')
      }
      refreshThreads()
      if (viewerIsEmployer) refreshTeamThreads()
    }
    window.addEventListener('ss:open-secure-chat', handleOpenEvent)
    return () => {
      window.removeEventListener('ss:open-secure-chat', handleOpenEvent)
    }
  }, [role, viewerRole, refreshThreads, refreshTeamThreads])

  // Deep-link via `?chat=<applicationId>` or `?teamChat=<threadKey>`
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const chatParam = params.get('chat')
    const teamChatParam = params.get('teamChat')
    if (teamChatParam && role === 'employer') {
      setIsOpen(true)
      setActiveLane('team')
      setActiveTeamKey(teamChatParam)
      setSingleColView('thread')
      refreshTeamThreads()
    } else if (chatParam) {
      setIsOpen(true)
      setActiveLane('applicants')
      setActiveAppId(chatParam)
      setSingleColView('thread')
      refreshThreads()
    }
  }, [pathname, role, refreshThreads, refreshTeamThreads])

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return threads.filter((t) => {
      if (filter === 'unread' && !t.isUnread) return false
      if (filter === 'application' && t.channelType !== 'application')
        return false
      if (filter === 'invitation' && t.channelType !== 'invitation')
        return false
      if (!q) return true
      return (
        t.counterpartyChatName.toLowerCase().includes(q) ||
        t.roleTitle.toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q) ||
        t.referenceId.toLowerCase().includes(q)
      )
    })
  }, [threads, filter, searchQuery])

  const filteredTeamThreads = useMemo(() => {
    const q = teamSearchQuery.trim().toLowerCase()
    if (!q) return teamThreads
    return teamThreads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        (t.roleTitle || '').toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q)
    )
  }, [teamThreads, teamSearchQuery])

  const workspaceChannels = useMemo(
    () => filteredTeamThreads.filter((t) => t.kind === 'general'),
    [filteredTeamThreads]
  )
  const applicantChannels = useMemo(
    () => filteredTeamThreads.filter((t) => t.kind === 'huddle'),
    [filteredTeamThreads]
  )
  const dmChannels = useMemo(
    () => filteredTeamThreads.filter((t) => t.kind === 'dm'),
    [filteredTeamThreads]
  )

  const activeThread = useMemo(
    () => threads.find((t) => t.applicationId === activeAppId) || null,
    [threads, activeAppId]
  )

  const submitTeamMessage = async () => {
    if (!teamDraft.trim() || teamSending || !activeTeamKey) return
    setTeamSending(true)
    setTeamError(null)

    const huddleAppId = activeTeamKey.startsWith('huddle:')
      ? activeTeamKey.slice('huddle:'.length)
      : null
    const linkedExternal = huddleAppId
      ? threads.find((t) => t.applicationId === huddleAppId)
      : null

    const res = await sendInternalTeamChatMessage({
      threadKey: activeTeamKey,
      text: teamDraft,
      applicationId: huddleAppId,
      applicantName:
        activeTeamThreadObj?.applicantName ||
        (huddleMetaContext?.applicationId === huddleAppId
          ? huddleMetaContext.applicantName
          : linkedExternal?.candidateFullName ||
            linkedExternal?.counterpartyChatName ||
            null),
      roleTitle:
        activeTeamThreadObj?.roleTitle ||
        (huddleMetaContext?.applicationId === huddleAppId
          ? huddleMetaContext.roleTitle
          : linkedExternal?.roleTitle || null),
      dmTargetUserId: dmDraftTarget?.userId || null,
    })

    if (!res.ok) {
      setTeamError(res.error || 'Could not send message.')
    } else {
      setTeamDraft('')
      setDmDraftTarget(null)
      await refreshTeamThreads()
      try {
        await teamChannelRef.current?.send({
          type: 'broadcast',
          event: 'team-chat-update',
          payload: { threadKey: activeTeamKey, at: Date.now() },
        })
      } catch {}
    }
    setTeamSending(false)
  }

  if (!role) return null

  const drawerActive = rightDrawerWidth > 0
  const isDesktop = viewportWidth >= 960
  const maxDossierLeftWidth =
    drawerActive && isDesktop
      ? Math.max(0, viewportWidth - rightDrawerWidth - 16)
      : 0

  const isDossierCompanionMode =
    drawerActive && isDesktop && maxDossierLeftWidth >= MIN_DOCK_WIDTH_PX
  const useBottomSheet =
    !isDesktop || (drawerActive && !isDossierCompanionMode)

  const rightOffsetPx = isDossierCompanionMode
    ? rightDrawerWidth
    : standaloneSize === 'maximized'
    ? 0
    : 24

  const maxAvailableWidth = isDossierCompanionMode
    ? Math.max(MIN_DOCK_WIDTH_PX, viewportWidth - rightDrawerWidth - 16)
    : standaloneSize === 'maximized'
    ? Math.max(MIN_DOCK_WIDTH_PX, viewportWidth - 24)
    : Math.max(MIN_DOCK_WIDTH_PX, viewportWidth - 48)

  const effectiveWidthPx = Math.min(
    Math.max(MIN_DOCK_WIDTH_PX, userWidthPx),
    maxAvailableWidth
  )

  const isSplitView =
    !useBottomSheet && effectiveWidthPx >= SPLIT_VIEW_MIN_WIDTH_PX

  const persistDockWidth = (nextWidth: number) => {
    latestWidthRef.current = nextWidth
    try {
      window.localStorage.setItem(WIDTH_STORAGE_KEY, String(nextWidth))
    } catch {}
  }

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
    setIsResizingWidth(true)
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = 'none'
      document.body.style.cursor = 'ew-resize'
    }
  }

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizingWidth) return
    e.preventDefault()
    e.stopPropagation()
    const rightEdgePx = window.innerWidth - rightOffsetPx
    const rawWidth = Math.round(rightEdgePx - e.clientX)
    const clamped = Math.min(
      Math.max(MIN_DOCK_WIDTH_PX, rawWidth),
      maxAvailableWidth
    )
    latestWidthRef.current = clamped
    setUserWidthPx(clamped)
  }

  const finishResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizingWidth) return
    e.stopPropagation()
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {}
    setIsResizingWidth(false)
    if (typeof document !== 'undefined') {
      document.body.style.userSelect = ''
      document.body.style.cursor = ''
    }
    persistDockWidth(latestWidthRef.current)
  }

  const handleResizeDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const resetWidth = Math.min(DEFAULT_DOCK_WIDTH_PX, maxAvailableWidth)
    setUserWidthPx(resetWidth)
    persistDockWidth(resetWidth)
  }

  const LAUNCHER_ESTIMATED_WIDTH_PX = 180
  const LAUNCHER_LEFT_MARGIN_PX = 16
  const maxCollapsedRightOffset = Math.max(
    24,
    viewportWidth - LAUNCHER_ESTIMATED_WIDTH_PX - LAUNCHER_LEFT_MARGIN_PX
  )
  const collapsedRightOffset =
    isDesktop && drawerActive
      ? Math.min(rightDrawerWidth + 20, maxCollapsedRightOffset)
      : 24

  // Collapsed Launcher Pill
  if (!isOpen) {
    return (
      <div
        data-ss-chat-dock="true"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{ right: `${collapsedRightOffset}px` }}
        className="fixed bottom-5 z-[60] transition-[right,width] duration-200"
      >
        <button
          type="button"
          data-ss-chat-launcher="true"
          onClick={() => {
            setIsOpen(true)
            refreshThreads()
            if (isEmployer) refreshTeamThreads()
          }}
          className={`h-11 px-4 rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800/80 hover:border-slate-700 text-slate-100 inline-flex items-center gap-2.5 shadow-lg transition-colors cursor-pointer ${
            isEmployer ? 'ss-rail-emerald' : 'ss-rail-sky'
          }`}
        >
          <svg
            className={`w-4 h-4 shrink-0 ${
              isEmployer ? 'text-emerald-400' : 'text-sky-400'
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M8 10h8m-8 4h5m8-2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span className="text-[14px] font-semibold tracking-tight whitespace-nowrap">
            Secure Chat
          </span>
          {totalUnreadCount > 0 && (
            <span
              data-ss-chat-unread-badge="true"
              className={`font-mono tabular-nums px-2 py-0.5 rounded-full text-[13px] font-semibold ${
                isEmployer
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-sky-500/20 text-sky-300'
              }`}
            >
              {totalUnreadCount}
            </span>
          )}
        </button>
      </div>
    )
  }

  // Determine active conversation title/subtitle for header
  const isTeamLaneActive = isEmployer && activeLane === 'team'
  const activeHuddleAppId =
    isTeamLaneActive && activeTeamKey.startsWith('huddle:')
      ? activeTeamKey.slice('huddle:'.length)
      : !isTeamLaneActive
      ? activeAppId
      : null

  const activeTeamTitle =
    activeTeamThreadObj?.title ||
    (activeTeamKey === 'general'
      ? '#general'
      : activeTeamKey.startsWith('huddle:')
      ? `${
          huddleMetaContext?.applicantName ||
          threads.find((t) => t.applicationId === activeHuddleAppId)
            ?.candidateFullName ||
          'Applicant'
        } · Team Chat`
      : dmDraftTarget?.displayName || 'Teammate DM')

  const activeTeamSubtitle =
    activeTeamThreadObj?.subtitle ||
    (activeTeamKey === 'general'
      ? 'Workspace-wide hiring team room'
      : activeTeamKey.startsWith('huddle:')
      ? huddleMetaContext?.roleTitle || 'Internal Team Chat'
      : dmDraftTarget
      ? `${dmDraftTarget.roleLabel} · 1-on-1 DM`
      : 'Internal Hiring Team')

  const headerTitle = isTeamLaneActive
    ? activeTeamTitle
    : activeThread
    ? activeThread.counterpartyChatName
    : 'Secure Chat'

  const headerSubtitle = isTeamLaneActive
    ? activeTeamSubtitle
    : activeThread
    ? `${activeThread.roleTitle} · ${activeThread.stageLabel}`
    : null

  const showThreadList =
    isSplitView ||
    singleColView === 'list' ||
    (!isTeamLaneActive && !activeThread)
  const showActivePane =
    isSplitView ||
    singleColView === 'thread' && (isTeamLaneActive || Boolean(activeThread))

  // Container positioning classes & inline geometry
  const containerStyle = useBottomSheet
    ? undefined
    : {
        right: `${rightOffsetPx}px`,
        width: `${effectiveWidthPx}px`,
      }

  const transitionCls =
    isResizingWidth || isRightPaneResizing
      ? ''
      : 'transition-[right,width,height] duration-200'

  const containerClassName = useBottomSheet
    ? 'fixed bottom-3 left-3 right-3 z-[60] h-[min(80vh,560px)] ss-panel border border-slate-800 shadow-lg flex flex-col overflow-visible'
    : isDossierCompanionMode
    ? `fixed top-0 bottom-0 h-screen z-[60] bg-[#0f172a] rounded-none border-y-0 border-l border-r border-slate-800 shadow-lg flex flex-col overflow-visible ${transitionCls}`
    : standaloneSize === 'maximized'
    ? `fixed top-0 bottom-0 h-screen z-[60] bg-[#0f172a] rounded-none border-y-0 border-r-0 border-l border-slate-800 shadow-lg flex flex-col overflow-visible ${transitionCls}`
    : `fixed bottom-5 h-[min(450px,calc(100vh-8.5rem))] min-h-[340px] z-[60] ss-panel border border-slate-800 shadow-lg flex flex-col overflow-visible ${transitionCls}`

  const teamComposerPlaceholder =
    activeTeamKey === 'general'
      ? 'Message #general...'
      : activeTeamKey.startsWith('huddle:')
      ? 'Message Team Chat...'
      : `Message ${activeTeamTitle.split(/\s+/)[0]}...`

  const showResizeHandle = !useBottomSheet && viewportWidth >= 768

  return (
    <div
      data-ss-chat-dock="true"
      data-ss-chat-mode={
        isDossierCompanionMode
          ? 'dossier-full-height'
          : isSplitView
          ? 'split'
          : 'single'
      }
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={containerStyle}
      className={containerClassName}
    >
      {/* Left-Edge Horizontal Drag-Resize Handle */}
      {showResizeHandle && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Secure Chat width"
          data-ss-chat-resize-handle="true"
          title="Drag to resize width · Double-click to reset"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={finishResize}
          onPointerCancel={finishResize}
          onDoubleClick={handleResizeDoubleClick}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="group absolute -left-2 top-0 bottom-0 w-4 cursor-ew-resize z-30 select-none touch-none"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-[8px] top-0 bottom-0 w-[3px] transition-colors ${
              isResizingWidth
                ? isEmployer
                  ? 'bg-[#10b981]/60'
                  : 'bg-[#38bdf8]/60'
                : isEmployer
                ? 'bg-transparent group-hover:bg-[#10b981]/45'
                : 'bg-transparent group-hover:bg-[#38bdf8]/45'
            }`}
          />
          <span
            aria-hidden="true"
            data-ss-chat-resize-grip="true"
            className={`pointer-events-none absolute left-[5px] top-1/2 -translate-y-1/2 w-[6px] h-[27px] ${
              isEmployer ? 'bg-[#10b981]' : 'bg-[#38bdf8]'
            }`}
          />
        </div>
      )}

      <div className="flex h-full w-full flex-col overflow-hidden rounded-[inherit]">
      {/* Top Chrome Bar */}
      <div
        className={`shrink-0 px-3.5 py-2.5 bg-[#0b1220] border-b border-slate-800 flex items-center justify-between gap-2 relative ${
          isTeamLaneActive
            ? 'ss-rail-sky'
            : isEmployer
            ? 'ss-rail-emerald'
            : 'ss-rail-sky'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isSplitView && singleColView === 'thread' ? (
            <button
              type="button"
              onClick={() => {
                setSingleColView('list')
                setPermissionsOpen(false)
                setEmailPrefOpen(false)
              }}
              className="shrink-0 rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1 text-[13px] font-semibold text-slate-200 hover:text-white cursor-pointer transition whitespace-nowrap"
            >
              ← Threads
            </button>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[14px] font-semibold text-slate-100 truncate">
                Secure Chat
              </span>
              {totalUnreadCount > 0 && (
                <span
                  className={`font-mono tabular-nums px-2 py-0.5 rounded-full text-[12px] font-semibold shrink-0 ${
                    isTeamLaneActive || !isEmployer
                      ? 'bg-sky-500/15 text-sky-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {totalUnreadCount}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right Chrome Controls: Permissions, Alerts, Maximize/Compact, Minimize */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isEmployer && (isTeamLaneActive || activeThread) && (
            <button
              type="button"
              aria-label="Chat visibility and seat permissions"
              data-ss-chat-permissions-btn="true"
              onClick={() => {
                setPermissionsOpen((prev) => !prev)
                setEmailPrefOpen(false)
              }}
              className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-semibold cursor-pointer transition whitespace-nowrap ${
                permissionsOpen
                  ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-300'
                  : 'border-slate-800 bg-[#0f172a] hover:bg-slate-800 text-slate-300 hover:text-white'
              }`}
              title="View who has permission to see this chat"
            >
              Permissions
            </button>
          )}

          <button
            type="button"
            aria-label="Chat email notification preferences"
            data-ss-chat-email-pref-btn="true"
            onClick={() => {
              setEmailPrefOpen((prev) => !prev)
              setPermissionsOpen(false)
            }}
            className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-semibold cursor-pointer transition whitespace-nowrap ${
              emailPrefOpen
                ? 'border-sky-500/60 bg-sky-500/12 text-sky-300'
                : 'border-slate-800 bg-[#0f172a] hover:bg-slate-800 text-slate-300 hover:text-white'
            }`}
            title="Secure Chat email alert preferences"
          >
            Alerts
          </button>

          {!isDossierCompanionMode && !useBottomSheet && (
            <button
              type="button"
              aria-label={
                standaloneSize === 'maximized'
                  ? 'Restore compact Secure Chat'
                  : 'Maximize Secure Chat to full height'
              }
              data-ss-chat-maximize="true"
              onClick={toggleStandaloneSize}
              className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1 text-[12.5px] font-semibold text-slate-300 hover:text-white cursor-pointer transition whitespace-nowrap"
              title={
                standaloneSize === 'maximized'
                  ? 'Restore Compact'
                  : 'Full Height'
              }
            >
              {standaloneSize === 'maximized' ? 'Compact' : 'Full Height'}
            </button>
          )}

          <button
            type="button"
            aria-label="Minimize Secure Chat"
            data-ss-chat-minimize="true"
            onClick={() => {
              setEmailPrefOpen(false)
              setPermissionsOpen(false)
              setIsOpen(false)
            }}
            className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer transition"
          >
            —
          </button>
        </div>

        {/* Permissions Popover — Clamped cleanly inside chat dock width */}
        {permissionsOpen && (
          <div
            data-ss-chat-permissions-popover="true"
            className="absolute left-3 right-3 top-full mt-2 max-w-[340px] ml-auto rounded-xl border border-slate-700 bg-[#0f172a] shadow-2xl p-3.5 z-50 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <span className="text-[13px] font-semibold text-slate-100">
                Chat Visibility &amp; Permissions
              </span>
              <button
                type="button"
                aria-label="Close permissions"
                onClick={() => setPermissionsOpen(false)}
                className="text-[12px] text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            {isTeamLaneActive ? (
              <div className="space-y-2">
                <span className="ss-pill-sky">Internal · Hiring Team Only</span>
                <p
                  data-ss-huddle-audience-summary="true"
                  className="text-[13px] text-slate-200 leading-relaxed"
                >
                  {activeTeamThreadObj?.audienceSummary ||
                    (activeTeamKey.startsWith('huddle:')
                      ? 'Visible only to permitted Hiring Team seats. Excludes recused & restricted seats.'
                      : 'Visible only to permitted Hiring Team seats in your workspace.')}
                </p>
                {activeTeamThreadObj?.kind === 'huddle' &&
                  activeTeamThreadObj.audienceNames &&
                  activeTeamThreadObj.audienceNames.length > 0 && (
                    <div className="rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Permitted Seats
                      </p>
                      <p className="text-[12.5px] text-slate-200 leading-snug">
                        {activeTeamThreadObj.audienceNames.join(', ')}
                      </p>
                    </div>
                  )}
                <p className="text-[12px] text-slate-400 leading-relaxed">
                  Applicants can never see messages sent in Hiring Team channels, huddles, or teammate DMs.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="ss-pill-emerald">External · Visible to Professional</span>
                <p className="text-[13px] text-slate-200 leading-relaxed">
                  Messages in this thread are visible to{' '}
                  <strong className="text-white">
                    {activeThread?.counterpartyChatName || 'this Professional'}
                  </strong>{' '}
                  and permitted Hiring Team seats assigned to this role.
                </p>
                <p className="text-[12px] text-slate-400 leading-relaxed">
                  Recused and restricted seats are automatically excluded. Use the Hiring Team tab for private internal discussion.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Email Alerts Popover — Clamped cleanly inside chat dock width (never clipped on left) */}
        {emailPrefOpen && (
          <div
            data-ss-chat-email-pref-popover="true"
            className="absolute left-3 right-3 top-full mt-2 max-w-[340px] ml-auto rounded-xl border border-slate-700 bg-[#0f172a] shadow-2xl p-3 z-50 space-y-2"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-[13px] font-semibold text-slate-100">
                Chat Email Alerts
              </span>
              <span className="text-[12px] text-slate-400">
                First-unread only
              </span>
            </div>
            <div className="space-y-1.5">
              {CHAT_EMAIL_PREF_OPTIONS.map((opt) => {
                const active = emailPref === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={emailPrefSaving}
                    onClick={() => handleChangeEmailPref(opt.value)}
                    className={`w-full text-left rounded-xl border px-3 py-2 transition cursor-pointer space-y-0.5 ${
                      active
                        ? 'border-sky-500/60 bg-sky-500/12 ss-rail-sky'
                        : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`block text-[13px] font-semibold ${
                        active ? 'text-sky-300' : 'text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span className="block text-[12.5px] text-slate-400 leading-snug">
                      {opt.description}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Employer-Only 2-Lane Switcher (Applicants vs. Hiring Team) */}
      {isEmployer && (
        <div className="shrink-0 px-3 py-2 bg-[#0b1220] border-b border-slate-800 flex items-center gap-2">
          <button
            type="button"
            data-ss-chat-lane="applicants"
            onClick={() => {
              setActiveLane('applicants')
              setDmPickerOpen(false)
            }}
            className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
              activeLane === 'applicants'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                : 'bg-[#0f172a] text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <span>Applicants</span>
            {externalUnreadCount > 0 && (
              <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[13px]">
                {externalUnreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            data-ss-chat-lane="team"
            onClick={() => {
              setActiveLane('team')
              setEmailPrefOpen(false)
              setPermissionsOpen(false)
              if (activeAppId && (!activeTeamKey || activeTeamKey === 'general')) {
                setActiveTeamKey(`huddle:${activeAppId}`)
                setSingleColView('thread')
              }
              refreshTeamThreads()
            }}
            className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
              activeLane === 'team'
                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/35'
                : 'bg-[#0f172a] text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <span>Hiring Team</span>
            {internalUnreadCount > 0 && (
              <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[13px]">
                {internalUnreadCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Main Dock Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT COLUMN: Thread List */}
        {showThreadList && (
          <div
            className={`${
              isSplitView
                ? 'w-[268px] shrink-0 border-r border-slate-800'
                : 'w-full'
            } flex flex-col min-h-0 bg-[#0b1220]/70`}
          >
            {isTeamLaneActive ? (
              <>
                <div className="shrink-0 p-3 border-b border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="ss-pill-sky">Internal Only</span>
                    <button
                      type="button"
                      data-ss-new-dm-btn="true"
                      onClick={() => setDmPickerOpen((prev) => !prev)}
                      className="rounded-lg bg-sky-500/12 hover:bg-sky-500/20 px-2.5 py-1 text-[13px] font-semibold text-sky-300 transition cursor-pointer"
                    >
                      {dmPickerOpen ? 'Close Picker' : '+ Teammate DM'}
                    </button>
                  </div>

                  {dmPickerOpen && (
                    <div className="rounded-xl border border-slate-800 bg-[#020617] p-2 space-y-1 max-h-44 overflow-y-auto">
                      {teammates.length === 0 ? (
                        <p className="px-2 py-1.5 text-[13px] text-slate-400">
                          No other teammates on this workspace yet. Invite seats in Company &amp; Portal.
                        </p>
                      ) : (
                        teammates.map((tm) => (
                          <button
                            key={tm.userId}
                            type="button"
                            onClick={() => {
                              if (!currentUserId) return
                              const key = buildClientDmKey(
                                currentUserId,
                                tm.userId
                              )
                              setDmDraftTarget(tm)
                              setActiveTeamKey(key)
                              setDmPickerOpen(false)
                              setSingleColView('thread')
                            }}
                            className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-[#0f172a] transition cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[13px] font-semibold text-slate-100 truncate">
                                {tm.displayName}
                              </span>
                              <span className="ss-pill-slate shrink-0">
                                {tm.roleLabel}
                              </span>
                            </div>
                            <p className="text-[13px] text-slate-500 truncate">
                              {tm.email}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  <input
                    type="text"
                    value={teamSearchQuery}
                    onChange={(e) => setTeamSearchQuery(e.target.value)}
                    placeholder="Search rooms, team chats, DMs..."
                    className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3 py-1.5 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-sky-500/70 focus:outline-none"
                  />
                </div>

                <div className="flex-1 overflow-y-auto">
                  {/* 1. Workspace Channel (#general) */}
                  {workspaceChannels.length > 0 && (
                    <div data-ss-team-section="workspace">
                      <div className="px-3.5 py-2 bg-[#020617]/60 border-b border-slate-800/80 flex items-center justify-between">
                        <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                          Workspace Channel
                        </span>
                      </div>
                      <div className="divide-y divide-slate-800/80 border-b border-slate-800">
                        {workspaceChannels.map((t) => {
                          const isSelected = activeTeamKey === t.threadKey
                          return (
                            <button
                              key={t.threadKey}
                              type="button"
                              data-ss-team-thread-row={t.threadKey}
                              onClick={() => {
                                setActiveTeamKey(t.threadKey)
                                setDmDraftTarget(null)
                                setSingleColView('thread')
                              }}
                              className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer space-y-1 ${
                                isSelected || t.isUnread ? 'ss-rail-sky' : ''
                              } ${
                                isSelected ? 'bg-[#0f172a]' : 'hover:bg-[#0f172a]/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[14px] font-semibold text-slate-100 truncate">
                                  {t.title}
                                </span>
                                <span className="text-[13px] font-mono tabular-nums text-slate-500 shrink-0">
                                  {formatRelativeTime(t.lastMessageAt)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] text-slate-400 truncate">
                                  {t.subtitle}
                                </span>
                                {t.unreadCount > 0 && (
                                  <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full text-[13px] font-semibold bg-sky-500/20 text-sky-300 shrink-0">
                                    {t.unreadCount}
                                  </span>
                                )}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. Applicant Channels (Auto-Provisioned per Pipeline Applicant) */}
                  <div data-ss-team-section="applicants">
                    <div className="px-3.5 py-2 bg-[#020617]/60 border-b border-slate-800/80 flex items-center justify-between">
                      <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                        Applicant Channels
                      </span>
                      <span className="font-mono tabular-nums text-[13px] text-slate-500">
                        {applicantChannels.length}
                      </span>
                    </div>
                    {applicantChannels.length === 0 ? (
                      <div className="px-3.5 py-3 border-b border-slate-800 text-[13px] text-slate-500">
                        {teamSearchQuery.trim()
                          ? 'No matching applicant channels.'
                          : 'Active pipeline applicants appear here automatically.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800/80 border-b border-slate-800">
                        {applicantChannels.map((t) => {
                          const isSelected = activeTeamKey === t.threadKey
                          return (
                            <button
                              key={t.threadKey}
                              type="button"
                              data-ss-team-thread-row={t.threadKey}
                              onClick={() => {
                                setActiveTeamKey(t.threadKey)
                                setDmDraftTarget(null)
                                setSingleColView('thread')
                              }}
                              className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer space-y-1 ${
                                isSelected || t.isUnread ? 'ss-rail-sky' : ''
                              } ${
                                isSelected ? 'bg-[#0f172a]' : 'hover:bg-[#0f172a]/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[14px] font-semibold text-slate-100 truncate">
                                  {t.title}
                                </span>
                                <span className="text-[13px] font-mono tabular-nums text-slate-500 shrink-0">
                                  {formatRelativeTime(t.lastMessageAt)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] text-slate-400 truncate">
                                  {t.subtitle}
                                </span>
                                {t.unreadCount > 0 && (
                                  <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full text-[13px] font-semibold bg-sky-500/20 text-sky-300 shrink-0">
                                    {t.unreadCount}
                                  </span>
                                )}
                              </div>
                              {t.messages.length > 0 && (
                                <p className="text-[13px] text-slate-500 truncate">
                                  {t.lastMessagePreview}
                                </p>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* 3. Direct Messages (1-on-1 Teammate DMs) */}
                  <div data-ss-team-section="dms">
                    <div className="px-3.5 py-2 bg-[#020617]/60 border-b border-slate-800/80 flex items-center justify-between">
                      <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                        Direct Messages
                      </span>
                      <span className="font-mono tabular-nums text-[13px] text-slate-500">
                        {dmChannels.length}
                      </span>
                    </div>
                    {dmChannels.length === 0 ? (
                      <div className="px-3.5 py-3 text-[13px] text-slate-500">
                        {teamSearchQuery.trim()
                          ? 'No matching teammate DMs.'
                          : 'Use + Teammate DM above to start a 1-on-1 conversation.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800/80">
                        {dmChannels.map((t) => {
                          const isSelected = activeTeamKey === t.threadKey
                          return (
                            <button
                              key={t.threadKey}
                              type="button"
                              data-ss-team-thread-row={t.threadKey}
                              onClick={() => {
                                setActiveTeamKey(t.threadKey)
                                setDmDraftTarget(null)
                                setSingleColView('thread')
                              }}
                              className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer space-y-1 ${
                                isSelected || t.isUnread ? 'ss-rail-sky' : ''
                              } ${
                                isSelected ? 'bg-[#0f172a]' : 'hover:bg-[#0f172a]/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[14px] font-semibold text-slate-100 truncate">
                                  {t.title}
                                </span>
                                <span className="text-[13px] font-mono tabular-nums text-slate-500 shrink-0">
                                  {formatRelativeTime(t.lastMessageAt)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] text-slate-400 truncate">
                                  {t.subtitle}
                                </span>
                                {t.unreadCount > 0 && (
                                  <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full text-[13px] font-semibold bg-sky-500/20 text-sky-300 shrink-0">
                                    {t.unreadCount}
                                  </span>
                                )}
                              </div>
                              <p className="text-[13px] text-slate-500 truncate">
                                {t.lastMessagePreview}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="shrink-0 p-3 border-b border-slate-800 space-y-2.5">
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'unread', label: 'Unread' },
                        { id: 'application', label: 'Apps' },
                        { id: 'invitation', label: 'Invites' },
                      ] as const
                    ).map((pill) => {
                      const selected = filter === pill.id
                      const activeCls = isEmployer
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-sky-500/15 text-sky-300'
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setFilter(pill.id)}
                          className={`rounded-lg px-2 py-1 text-[13px] font-medium transition cursor-pointer text-center whitespace-nowrap ${
                            selected
                              ? activeCls
                              : 'bg-[#0f172a] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {pill.label}
                        </button>
                      )
                    })}
                  </div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name or role..."
                    className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3 py-1.5 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-sky-500/70 focus:outline-none"
                  />
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
                  {loading && !hasLoadedOnce ? (
                    <div className="p-4 text-[13px] text-slate-400">
                      Loading threads...
                    </div>
                  ) : filteredThreads.length === 0 ? (
                    <div className="p-5 text-center space-y-1">
                      <p className="text-[14px] font-medium text-slate-300">
                        No matching threads
                      </p>
                      <p className="text-[13px] text-slate-500">
                        Unlocked applications and accepted invitations appear here automatically.
                      </p>
                    </div>
                  ) : (
                    filteredThreads.map((t) => {
                      const isSelected = activeAppId === t.applicationId
                      const railCls =
                        isSelected || t.isUnread
                          ? isEmployer
                            ? 'ss-rail-emerald'
                            : 'ss-rail-sky'
                          : ''
                      return (
                        <button
                          key={t.applicationId}
                          type="button"
                          data-ss-chat-thread-row={t.applicationId}
                          onClick={() => {
                            setActiveAppId(t.applicationId)
                            setHuddleMetaContext({
                              applicationId: t.applicationId,
                              applicantName:
                                t.candidateFullName || t.counterpartyChatName,
                              roleTitle: t.roleTitle,
                            })
                            setSingleColView('thread')
                          }}
                          className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer space-y-1 ${railCls} ${
                            isSelected
                              ? 'bg-[#0f172a]'
                              : 'hover:bg-[#0f172a]/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-slate-100 truncate">
                              {t.counterpartyChatName}
                            </span>
                            <span className="text-[13px] font-mono tabular-nums text-slate-500 shrink-0">
                              {formatRelativeTime(t.lastMessageAt)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] text-slate-400 truncate">
                              {t.roleTitle}
                            </span>
                            {t.unreadCount > 0 && (
                              <span
                                className={`font-mono tabular-nums px-1.5 py-0.5 rounded-full text-[13px] font-semibold shrink-0 ${
                                  isEmployer
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-sky-500/20 text-sky-300'
                                }`}
                              >
                                {t.unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] text-slate-500 truncate">
                            {t.lastMessagePreview}
                          </p>
                        </button>
                      )
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* RIGHT COLUMN: Active Conversation Pane */}
        {showActivePane && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0f172a]">
            {isTeamLaneActive ? (
              <div className="flex-1 min-h-0 flex flex-col bg-[#0f172a]">
                {/* Clean Full-Width Conversation Header (Name + Role clearly readable, Permissions moved to top popover) */}
                <div className="shrink-0 px-4 py-3 bg-[#0b1220] border-b border-slate-800 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-slate-100 leading-snug break-words">
                        {activeTeamTitle}
                      </p>
                      {activeTeamSubtitle && (
                        <p className="text-[12.5px] text-slate-400 leading-snug break-words mt-0.5">
                          {activeTeamSubtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="ss-pill-sky">
                      Internal · Hiring Team Only
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-400 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                      Live Sync
                    </span>
                  </div>
                </div>

                {/* Internal Team Message Feed */}
                <div
                  ref={teamScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-[#020617]/60"
                >
                  {!activeTeamThreadObj ||
                  activeTeamThreadObj.messages.length === 0 ? (
                    <div className="text-center py-8 px-4 space-y-1.5">
                      <p className="text-[14px] font-medium text-slate-300">
                        {activeTeamKey === 'general'
                          ? 'Welcome to #general'
                          : activeTeamKey.startsWith('huddle:')
                          ? 'Start a private Hiring Team chat'
                          : `Start a private 1-on-1 DM with ${activeTeamTitle}`}
                      </p>
                      <p className="text-[12.5px] text-slate-500">
                        Private internal team thread · Click Permissions above to review seat access.
                      </p>
                    </div>
                  ) : (
                    activeTeamThreadObj.messages.map((m) => {
                      const isMe = m.sender_user_id === currentUserId
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${
                            isMe ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1 px-1">
                            <span className="text-[13px] font-semibold text-slate-300">
                              {isMe ? 'You' : m.sender_name}
                            </span>
                            {!isMe && m.sender_role_label && (
                              <span className="ss-pill-slate">
                                {m.sender_role_label}
                              </span>
                            )}
                            <span className="text-[13px] font-mono tabular-nums text-slate-500">
                              {new Date(m.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                              isMe
                                ? 'bg-sky-500/12 border border-sky-500/30 text-slate-100 rounded-br-sm'
                                : 'bg-[#0b1220] border border-slate-800 text-slate-200 rounded-bl-sm'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                {teamError && (
                  <div className="shrink-0 px-4 py-2 bg-rose-500/12 border-t border-rose-500/30 text-[13px] font-medium text-rose-300">
                    {teamError}
                  </div>
                )}

                {/* Internal Team Composer (Enabled for ALL 4 Employer Seat Roles) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    submitTeamMessage()
                  }}
                  className="shrink-0 p-3 bg-[#0b1220] border-t border-slate-800 flex items-end gap-2"
                >
                  <textarea
                    rows={1}
                    value={teamDraft}
                    onChange={(e) => setTeamDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        submitTeamMessage()
                      }
                    }}
                    placeholder={teamComposerPlaceholder}
                    className="flex-1 min-w-0 max-h-28 resize-none rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2.5 text-[15px] leading-snug text-slate-100 placeholder:text-slate-500 focus:border-sky-500/70 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={teamSending || !teamDraft.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {teamSending ? 'Sending...' : 'Send →'}
                  </button>
                </form>
              </div>
            ) : activeThread ? (
              <div className="flex-1 min-h-0 flex flex-col">
                {/* Clean Full-Width Applicant Context Banner (Full Name + Full Role Title always readable) */}
                <div className="shrink-0 px-4 py-2.5 bg-[#0b1220] border-b border-slate-800 space-y-0.5">
                  <p className="text-[14px] font-semibold text-slate-100 leading-snug break-words">
                    {activeThread.counterpartyChatName}
                  </p>
                  <p className="text-[12.5px] text-slate-400 leading-snug break-words">
                    {activeThread.roleTitle}
                  </p>
                </div>
                <div className="flex-1 min-h-0 flex flex-col">
                  <SecureMessageThread
                    key={activeThread.applicationId}
                    applicationId={activeThread.applicationId}
                    referenceId={activeThread.referenceId}
                    viewerRole={viewerRole || role}
                    initialMessages={activeThread.messages}
                    initialVaultReleased={activeThread.vaultReleased}
                    employerName={activeThread.employerName}
                    candidateDisplayName={activeThread.counterpartyChatName}
                    candidatePreferredName={activeThread.candidatePreferredName}
                    candidateFullName={activeThread.candidateFullName}
                    candidateEmail={activeThread.candidateEmail}
                    employerEmail={activeThread.employerEmail}
                    compactDockMode={true}
                    canSend={canSendApplicantMessages}
                    onThreadReadOrUpdated={refreshThreads}
                  />
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
                <p className="text-[15px] font-semibold text-slate-200">
                  Select a conversation
                </p>
                <p className="text-[13px] text-slate-400 max-w-xs">
                  Choose any unlocked thread on the left to read messages, coordinate interviews, or share next steps.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  )
}
