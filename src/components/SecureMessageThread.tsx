'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { createClient } from '@/utils/supabase/client'
import {
  sendApplicationMessage,
  getVaultReleasedResumeUrl,
  getApplicationThreadState,
  recordDirectHirePlacement,
  ThreadMessage,
} from '@/app/dashboard/messaging-actions'
import type { RoleSeatSummary } from '@/constants/availability'

export default function SecureMessageThread({
  applicationId,
  referenceId,
  viewerRole: viewerRoleProp,
  initialMessages = [],
  initialVaultReleased = true,
  employerName = 'Verified Employer',
  candidateDisplayName = 'Verified Professional',
  candidatePreferredName: initialCandidatePreferredName,
  candidateFullName: initialCandidateFullName,
  candidateEmail: initialCandidateEmail,
  employerEmail: initialEmployerEmail,
  initialResumeUrl,
  compactDockMode = false,
  canSend = true,
  onThreadReadOrUpdated,
}: {
  applicationId: string
  referenceId: string
  viewerRole?: 'candidate' | 'employer' | 'professional'
  initialMessages?: ThreadMessage[]
  initialVaultReleased?: boolean
  employerName?: string
  employerDomain?: string | null
  candidateDisplayName?: string
  candidatePreferredName?: string | null
  candidateFullName?: string | null
  candidateEmail?: string | null
  employerEmail?: string | null
  initialResumeUrl?: string | null
  compactDockMode?: boolean
  canSend?: boolean
  onThreadReadOrUpdated?: () => void
}) {
  const viewerRole: 'candidate' | 'employer' =
    viewerRoleProp === 'employer' ? 'employer' : 'candidate'
  const isEmployer = viewerRole === 'employer'

  const [messages, setMessages] = useState<ThreadMessage[]>(
    Array.isArray(initialMessages) ? initialMessages : []
  )
  const [vaultReleased, setVaultReleased] = useState<boolean>(
    Boolean(initialVaultReleased ?? true)
  )
  const [candidatePreferredName, setCandidatePreferredName] = useState<
    string | null
  >(initialCandidatePreferredName || null)
  const [candidateFullName, setCandidateFullName] = useState<string | null>(
    initialCandidateFullName || null
  )
  const [candidateEmail, setCandidateEmail] = useState<string | null>(
    initialCandidateEmail || null
  )
  const [employerEmail, setEmployerEmail] = useState<string | null>(
    initialEmployerEmail || null
  )
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [justReceivedAlert, setJustReceivedAlert] = useState(false)
  const [liveResumeUrl, setLiveResumeUrl] = useState<string | null>(
    initialResumeUrl || null
  )
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [directHirePlaced, setDirectHirePlaced] = useState<boolean>(false)
  const [roleSeatSummary, setRoleSeatSummary] =
    useState<RoleSeatSummary | null>(null)
  const [isUpdatingPlacement, setIsUpdatingPlacement] = useState<boolean>(false)

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const prevMsgCountRef = useRef<number>(messages.length)
  const hasHydratedRef = useRef<boolean>(false)
  const syncInFlightRef = useRef<boolean>(false)
  const channelRef = useRef<any>(null)
  const onThreadReadOrUpdatedRef = useRef(onThreadReadOrUpdated)

  useEffect(() => {
    onThreadReadOrUpdatedRef.current = onThreadReadOrUpdated
  }, [onThreadReadOrUpdated])

  // Reset local state cleanly when switching active thread inside SecureChatDock
  useEffect(() => {
    const nextMsgs = Array.isArray(initialMessages) ? initialMessages : []
    setMessages(nextMsgs)
    setVaultReleased(Boolean(initialVaultReleased ?? true))
    setCandidatePreferredName(initialCandidatePreferredName || null)
    setCandidateFullName(initialCandidateFullName || null)
    setCandidateEmail(initialCandidateEmail || null)
    setEmployerEmail(initialEmployerEmail || null)
    setLiveResumeUrl(initialResumeUrl || null)
    setDraft('')
    setErrorMsg(null)
    setSuccessMsg(null)
    setJustReceivedAlert(false)
    prevMsgCountRef.current = nextMsgs.length
    hasHydratedRef.current = false
  }, [
    applicationId,
    initialCandidateEmail,
    initialCandidateFullName,
    initialCandidatePreferredName,
    initialEmployerEmail,
    initialResumeUrl,
    initialVaultReleased,
  ])

  // Keep messages in sync if parent re-fetches a longer list for the same thread
  useEffect(() => {
    if (
      Array.isArray(initialMessages) &&
      initialMessages.length > messages.length
    ) {
      setMessages(initialMessages)
    }
  }, [initialMessages, messages.length])

  // Auto-scroll when a new message arrives (100% silent — visual pulse only)
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop =
        scrollContainerRef.current.scrollHeight
    }

    if (messages.length > prevMsgCountRef.current) {
      const newestMsg = messages[messages.length - 1]
      if (
        hasHydratedRef.current &&
        newestMsg &&
        newestMsg.sender_role !== viewerRole
      ) {
        setJustReceivedAlert(true)
        const timer = setTimeout(() => setJustReceivedAlert(false), 3500)
        prevMsgCountRef.current = messages.length
        hasHydratedRef.current = true
        return () => clearTimeout(timer)
      }
    }
    prevMsgCountRef.current = messages.length
    hasHydratedRef.current = true
  }, [messages, viewerRole])

  // Direct, uncached server state pull with in-flight deduplication
  const syncLatestThreadState = useCallback(async () => {
    if (!applicationId || syncInFlightRef.current) return
    syncInFlightRef.current = true
    try {
      const res = await getApplicationThreadState(applicationId, viewerRole)
      if (!res.error) {
        setMessages((prev) => {
          if (
            res.messages.length !== prev.length ||
            res.messages[res.messages.length - 1]?.id !==
              prev[prev.length - 1]?.id
          ) {
            return res.messages
          }
          return prev
        })
        setVaultReleased(true)
        if (res.candidateFullName) setCandidateFullName(res.candidateFullName)
        if (res.candidatePreferredName !== undefined) {
          setCandidatePreferredName(res.candidatePreferredName || null)
        }
        if (res.candidateEmail) setCandidateEmail(res.candidateEmail)
        if (res.employerEmail) setEmployerEmail(res.employerEmail)
        if (typeof res.directHirePlaced === 'boolean') {
          setDirectHirePlaced(res.directHirePlaced)
        }
        if (res.roleSeatSummary !== undefined) {
          setRoleSeatSummary(res.roleSeatSummary || null)
        }
        onThreadReadOrUpdatedRef.current?.()
      }
    } catch {
      // Ignore transient network hiccups during polling
    } finally {
      syncInFlightRef.current = false
    }
  }, [applicationId, viewerRole])

  // Subscribe to Realtime WebSocket Broadcast + Postgres Changes + 8s visibility-gated poll
  useEffect(() => {
    if (!applicationId) return

    syncLatestThreadState()

    const supabase = createClient()
    const channel = supabase
      .channel(`ss-live-thread-${applicationId}`)
      .on('broadcast', { event: 'thread-update' }, () => {
        syncLatestThreadState()
      })
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'applications',
          filter: `id=eq.${applicationId}`,
        },
        () => {
          syncLatestThreadState()
        }
      )
      .subscribe()

    channelRef.current = channel

    const intervalId = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState !== 'visible'
      ) {
        return
      }
      syncLatestThreadState()
    }, 8000)

    return () => {
      clearInterval(intervalId)
      supabase.removeChannel(channel)
      channelRef.current = null
    }
  }, [applicationId, syncLatestThreadState])

  const broadcastInstantPing = async () => {
    try {
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'thread-update',
          payload: { updatedAt: Date.now() },
        })
      }
    } catch {
      // Fallback polling handles it
    }
  }

  const hasEmployerMessaged = messages.some((m) => m.sender_role === 'employer')

  const submitMessage = async () => {
    if (!canSend || !draft.trim() || isSending) return

    setIsSending(true)
    setErrorMsg(null)
    setSuccessMsg(null)

    const res = await sendApplicationMessage(applicationId, draft)
    if (res.error || res.ok === false) {
      setErrorMsg(res.error || 'Unable to send message.')
    } else if (res.messages) {
      setMessages(res.messages)
      setDraft('')
      await broadcastInstantPing()
      onThreadReadOrUpdatedRef.current?.()
    }
    setIsSending(false)
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    await submitMessage()
  }

  const handleComposerKeyDown = async (
    e: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      await submitMessage()
    }
  }

  const handleOpenResume = async () => {
    if (liveResumeUrl) {
      window.open(liveResumeUrl, '_blank', 'noopener,noreferrer')
      return
    }
    const res = await getVaultReleasedResumeUrl(applicationId)
    if (res.error) {
      setErrorMsg(res.error)
    } else if (res.signedUrl) {
      setLiveResumeUrl(res.signedUrl)
      window.open(res.signedUrl, '_blank', 'noopener,noreferrer')
    }
  }

  const handleDirectHirePlacementToggle = async (nextPlaced: boolean) => {
    setIsUpdatingPlacement(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    const res = await recordDirectHirePlacement(applicationId, nextPlaced)
    if (res.error) {
      setErrorMsg(res.error)
    } else {
      setDirectHirePlaced(Boolean(res.directHirePlaced))
      if (res.roleSeatSummary !== undefined) {
        setRoleSeatSummary(res.roleSeatSummary || null)
      }
      setSuccessMsg(
        nextPlaced
          ? 'Direct Hire placement recorded. Active role seat usage updated.'
          : 'Direct Hire placement reversed and role seat count recalculated.'
      )
      await syncLatestThreadState()
      await broadcastInstantPing()
    }
    setIsUpdatingPlacement(false)
  }

  const chatDisplayName = candidatePreferredName || candidateDisplayName

  return (
    <div
      className={
        compactDockMode
          ? 'flex flex-col h-full min-h-0 bg-[#0f172a] text-slate-100'
          : `ss-panel overflow-hidden transition-colors ${
              justReceivedAlert
                ? isEmployer
                  ? 'border-emerald-500/60'
                  : 'border-sky-500/60'
                : 'border-slate-800'
            }`
      }
    >
      {/* Top Status Header */}
      {compactDockMode ? (
        <div className="shrink-0 px-4 py-2 bg-[#0b1220] border-b border-slate-800 flex items-center justify-between gap-2">
          <span className={isEmployer ? 'ss-pill-emerald' : 'ss-pill-sky'}>
            {isEmployer
              ? 'External · Visible to Professional'
              : 'Verified Employer Thread'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            Live Sync
          </span>
        </div>
      ) : (
        <>
          <div className="px-4 py-3.5 bg-[#0b1220] border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-slate-100">
                  Secure Chat Active · Direct Contact &amp; Resume Shared
                </span>
                <span className="ss-pill-slate font-mono tabular-nums">
                  {referenceId}
                </span>
                <span className="ss-pill-emerald">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  Live Sync
                </span>
              </div>
              <p className="text-[13px] text-slate-400">
                {isEmployer
                  ? `Chatting with ${chatDisplayName}. Verified identity, direct contact details, and resume are ready.`
                  : `Your verified identity, direct contact details, and resume are shared privately with ${employerName}.`}
              </p>
            </div>

            {isEmployer && (
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={handleOpenResume}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  View Verified PDF Resume ↗
                </button>
              </div>
            )}
          </div>

          {/* Unlocked Contact Strip */}
          {vaultReleased && (
            <div className="px-4 py-2.5 bg-[#0f172a] border-b border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px]">
              {candidatePreferredName && (
                <span className="text-slate-400">
                  Chat Name:{' '}
                  <strong className="font-semibold text-sky-300">
                    {candidatePreferredName}
                  </strong>
                </span>
              )}
              {candidateFullName && (
                <span className="text-slate-400">
                  Verified Legal Name:{' '}
                  <strong className="font-semibold text-slate-100">
                    {candidateFullName}
                  </strong>
                </span>
              )}
              {candidateEmail && (
                <span className="text-slate-400">
                  Professional Email:{' '}
                  <a
                    href={`mailto:${candidateEmail}`}
                    className={`font-semibold hover:underline ${
                      isEmployer
                        ? 'text-emerald-400 hover:text-emerald-300'
                        : 'text-sky-400 hover:text-sky-300'
                    }`}
                  >
                    {candidateEmail}
                  </a>
                </span>
              )}
              {employerEmail && (
                <span className="text-slate-400">
                  Hiring Team Email:{' '}
                  <a
                    href={`mailto:${employerEmail}`}
                    className={`font-semibold hover:underline ${
                      isEmployer
                        ? 'text-emerald-400 hover:text-emerald-300'
                        : 'text-sky-400 hover:text-sky-300'
                    }`}
                  >
                    {employerEmail}
                  </a>
                </span>
              )}
            </div>
          )}

          {/* Role Seat Capacity & Direct Hire Placement Controls */}
          {vaultReleased && (isEmployer || directHirePlaced) && (
            <div className="px-4 py-2.5 bg-[#0b1220] border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="ss-pill-slate font-mono tabular-nums">
                  {roleSeatSummary
                    ? `${roleSeatSummary.filledCount}/${roleSeatSummary.openingsCount} ${
                        roleSeatSummary.openingsCount === 1 ? 'Seat' : 'Seats'
                      } Filled (${roleSeatSummary.remainingOpenings} Open)`
                    : 'Role Seat Tracking Active'}
                </span>
                {directHirePlaced && (
                  <span className="ss-pill-emerald">
                    ✓ Direct Hire Placement Recorded
                  </span>
                )}
                {isEmployer && !directHirePlaced && (
                  <span className="text-[13px] text-slate-400">
                    Hire directly through your own HR workflow. Mark placed to step down open seat count automatically.
                  </span>
                )}
              </div>
              {isEmployer && canSend && (
                <div className="flex items-center gap-2 shrink-0">
                  {directHirePlaced ? (
                    <button
                      type="button"
                      disabled={isUpdatingPlacement}
                      onClick={() => handleDirectHirePlacementToggle(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 text-[13px] font-semibold text-slate-300 disabled:opacity-50 cursor-pointer"
                    >
                      {isUpdatingPlacement ? 'Updating...' : 'Undo Placement'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        isUpdatingPlacement ||
                        Boolean(
                          roleSeatSummary &&
                            roleSeatSummary.remainingOpenings <= 0
                        )
                      }
                      onClick={() => handleDirectHirePlacementToggle(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      {isUpdatingPlacement
                        ? 'Saving...'
                        : '✓ Mark Direct Hire Placed'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Message History Feed */}
      <div
        ref={scrollContainerRef}
        className={`p-4 overflow-y-auto space-y-3 bg-[#020617]/60 ${
          compactDockMode ? 'flex-1 min-h-0' : 'max-h-72'
        }`}
      >
        {messages.length === 0 ? (
          <div className="text-center py-8 px-4">
            <p className="text-[14px] font-medium text-slate-400">
              {isEmployer
                ? `Start the conversation with ${chatDisplayName} to introduce the role or coordinate an interview.`
                : `No messages from ${employerName} yet. Send a quick note below to introduce yourself.`}
            </p>
          </div>
        ) : (
          messages.map((m) => {
            if (m.sender_role === 'system') {
              return (
                <div
                  key={m.id}
                  className="text-center py-2 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[13px] font-medium text-emerald-300"
                >
                  {m.text}
                </div>
              )
            }

            const isMe = m.sender_role === viewerRole
            const outgoingBubbleCls = isEmployer
              ? 'bg-emerald-500/12 border border-emerald-500/30 text-slate-100 rounded-br-sm'
              : 'bg-sky-500/12 border border-sky-500/30 text-slate-100 rounded-br-sm'

            return (
              <div
                key={m.id}
                className={`flex flex-col ${
                  isMe ? 'items-end' : 'items-start'
                }`}
              >
                <div className="flex items-center gap-2 mb-1 px-1">
                  <span className="text-[13px] font-semibold text-slate-300">
                    {isMe
                      ? 'You'
                      : m.sender_role === 'candidate'
                      ? chatDisplayName || m.sender_name
                      : m.sender_name}
                  </span>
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
                      ? outgoingBubbleCls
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

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="shrink-0 px-4 py-2.5 bg-rose-500/12 border-t border-rose-500/30 text-[13px] font-medium text-rose-300">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="shrink-0 px-4 py-2.5 bg-emerald-500/12 border-t border-emerald-500/30 text-[13px] font-medium text-emerald-300">
          {successMsg}
        </div>
      )}

      {/* Composer or Read-Only External Chat Access Notice */}
      {!canSend ? (
        <div
          data-chat-readonly-banner="true"
          className="shrink-0 px-4 py-3 bg-[#0b1220] border-t border-slate-800 flex items-center justify-between gap-2"
        >
          <span className="ss-pill-amber shrink-0">Read-Only External Chat Access</span>
          <span className="text-[13px] font-medium text-slate-400 truncate">
            You can read this conversation. Seats with Send &amp; Reply permission can message applicants.
          </span>
        </div>
      ) : (
        <form
          onSubmit={handleSend}
          className="shrink-0 p-3 bg-[#0b1220] border-t border-slate-800 flex items-end gap-2"
        >
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={
              isEmployer
                ? `Message ${String(chatDisplayName || 'Professional').split(/\s+/)[0]}...`
                : `Message ${employerName}...`
            }
            className="flex-1 min-w-0 max-h-28 resize-none rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2.5 text-[15px] leading-snug text-slate-100 placeholder:text-slate-500 focus:border-sky-500/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSending || !draft.trim()}
            className={`px-4 py-2.5 rounded-xl text-white text-[13px] font-semibold transition-colors disabled:opacity-40 cursor-pointer shrink-0 ${
              isEmployer
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-[#0077D4] hover:bg-sky-500'
            }`}
          >
            {isSending ? 'Sending...' : 'Send →'}
          </button>
        </form>
      )}
    </div>
  )
}
