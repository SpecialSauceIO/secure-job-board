'use client'
import Link from 'next/link'

import { useState, useMemo, useEffect, useCallback } from 'react'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import {
  FAQ,
  PLAYBOOK_GUIDES,
  SECURITY_ARCHITECTURE_DATA,
  TECHNICAL_SECURITY_ARCHITECTURE_DATA,
} from '@/constants/faqs'
import { GLOSSARY_ENTRIES } from '@/constants/glossary'
import { submitSupportTicket } from '@/app/dashboard/actions'
import {
  fetchMySupportTicketsAction,
  replyToSupportTicketAction,
  submitAccountBlockerReportAction,
  submitTicketCsatAction,
  runPaidWorkspaceConciergeAction,
  runFreeAccountDiagnosticAction,
  logSupportDeflectionTelemetryAction,
  type PaidConciergeResult,
} from '@/app/dashboard/support/actions'
import type { UserVisibleTicket, SystemStatusBanner } from '@/lib/ops-bridge'
import { SubmitButton } from '@/components/SubmitButton'
import KbVisualAid from '@/components/KbVisualAid'

function getCustomerStatusMeta(ticket: UserVisibleTicket) {
  if (ticket.state === 'closed' || ticket.status === 'resolved') {
    return {
      label: 'Resolved',
      pillClasses: 'bg-emerald-500/[0.12] text-emerald-300',
      dotColor: 'bg-emerald-400',
    }
  }
  const lastMsg =
    ticket.thread.length > 0 ? ticket.thread[ticket.thread.length - 1] : null
  if (
    ticket.status === 'waiting_customer' ||
    lastMsg?.direction === 'outbound_reply'
  ) {
    return {
      label: 'Waiting on You',
      pillClasses: 'bg-amber-500/[0.12] text-amber-300',
      dotColor: 'bg-amber-400',
    }
  }
  if (ticket.status === 'pending_support') {
    return {
      label: 'Pending Support',
      pillClasses: 'bg-sky-500/[0.12] text-sky-300',
      dotColor: 'bg-sky-400',
    }
  }
  if (ticket.status === 'in_progress' || ticket.status === 'triaged') {
    return {
      label: 'In Progress',
      pillClasses: 'bg-sky-500/[0.12] text-sky-300',
      dotColor: 'bg-sky-400',
    }
  }
  return {
    label: 'Open',
    pillClasses: 'bg-sky-500/[0.12] text-sky-300',
    dotColor: 'bg-sky-400',
  }
}

function getPriorityDisplay(priorityRaw?: string) {
  if (priorityRaw === 'P0_Critical') {
    return { label: 'Critical', icon: '⇈', color: 'text-rose-400' }
  }
  if (priorityRaw === 'P1_High') {
    return { label: 'High', icon: '⌃', color: 'text-rose-400' }
  }
  if (priorityRaw === 'P3_Low') {
    return { label: 'Low', icon: '⌄', color: 'text-slate-400' }
  }
  return { label: 'Normal', icon: '⌃', color: 'text-amber-400' }
}

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}

function formatMessageTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function SupportCenterClient({
  faqs,
  userRole,
  userName = 'You',
  userEmail = '',
  initialTab = 'kb',
  initialSearchQuery = '',
  initialTickets = [],
  historicalTickets = [],
  initialSelectedTicketId,
  canUploadAttachments = false,
  isVerifiedAccount = false,
  isPaidSubscriber = false,
  workspaceSupportContext = null,
  initialCsatRating,
  activeStatusBanner = null,
}: {
  faqs: FAQ[]
  userRole: 'candidate' | 'employer' | null
  userName?: string
  userEmail?: string
  initialTab?: 'guides' | 'kb' | 'security' | 'ticket'
  initialSearchQuery?: string
  initialTickets?: UserVisibleTicket[]
  historicalTickets?: UserVisibleTicket[]
  initialSelectedTicketId?: string
  canUploadAttachments?: boolean
  isVerifiedAccount?: boolean
  isPaidSubscriber?: boolean
  workspaceSupportContext?: {
    organizationId: string
    organizationName: string
    seatRole: string
    seatRoleLabel: string
  } | null
  initialCsatRating?: number
  activeStatusBanner?: SystemStatusBanner | null
}) {
  const [activeTab, setActiveTab] = useState<
    'guides' | 'kb' | 'security' | 'ticket'
  >(initialTab === 'guides' ? 'kb' : initialTab)
  const [securityVaultTab, setSecurityVaultTab] = useState<'stripe' | 'platform'>('stripe')
  const [securityTechMode, setSecurityTechMode] = useState<'standard' | 'technical'>('standard')
  const activeSecurityData = securityTechMode === 'standard' ? SECURITY_ARCHITECTURE_DATA : TECHNICAL_SECURITY_ARCHITECTURE_DATA
  const [selectedGuide, setSelectedGuide] = useState<'employer' | 'candidate'>(
    userRole === 'employer' ? 'employer' : 'candidate'
  )
  const [copiedGuideId, setCopiedGuideId] = useState<string | null>(null)
  const [copiedSecurity, setCopiedSecurity] = useState(false)

  const [faqRoleFilter, setFaqRoleFilter] = useState<
    'all' | 'candidate' | 'employer' | 'glossary'
  >(
    userRole === 'employer'
      ? 'employer'
      : userRole === 'candidate'
      ? 'candidate'
      : 'all'
  )
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery)
  const {
    openKey: expandedFaqId,
    toggleKey: toggleKbFaq,
    registerPanelRef: registerKbFaqPanelRef,
    registerHeaderRef: registerKbFaqHeaderRef,
  } = useExclusiveStickyAccordion<string>({ initialOpenKey: null, extraOffsetPx: 20 })

  // Live Self-Service KB Deflector State inside New Ticket Composer
  const [draftCategory, setDraftCategory] = useState<string>(canUploadAttachments ? "General Support" : "Technical Issue / Bug Report")
  useEffect(() => {
    if (canUploadAttachments === false && draftCategory !== "Technical Issue / Bug Report" && draftCategory !== "Feature Request / Documentation Feedback") {
      setDraftCategory("Technical Issue / Bug Report")
    }
  }, [canUploadAttachments, draftCategory])
  const [draftPlatformArea, setDraftPlatformArea] = useState<string>('Onboarding & Authentication')
  const [draftSubject, setDraftSubject] = useState<string>('')
  const [draftMessage, setDraftMessage] = useState<string>('')
  const {
    openKey: expandedDeflectorFaqId,
    setOpenKey: setExpandedDeflectorFaqId,
    toggleKey: toggleDeflectorFaq,
    registerPanelRef: registerDeflectorPanelRef,
    registerHeaderRef: registerDeflectorHeaderRef,
  } = useExclusiveStickyAccordion<string>({ initialOpenKey: null, extraOffsetPx: 20 })
  const [dismissedDeflectorIds, setDismissedDeflectorIds] = useState<string[]>([])
  const [ticketStatus, setTicketStatus] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  const [myTickets, setMyTickets] = useState<UserVisibleTicket[]>(initialTickets)
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    initialSelectedTicketId || initialTickets[0]?.id || null
  )
  const [isComposingNewTicket, setIsComposingNewTicket] = useState<boolean>(
    initialTickets.length === 0
  )

  // Right sidebar collapsible sections matching template.webp
  const [openTicketInfo, setOpenTicketInfo] = useState(true)
  const [openAssignment, setOpenAssignment] = useState(true)
  const [openTags, setOpenTags] = useState(true)
  const [openRecentList, setOpenRecentList] = useState(true)

  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({})
  const [isSendingReply, setIsSendingReply] = useState(false)
  const [isRefreshingTickets, setIsRefreshingTickets] = useState(false)
  const [replyFeedback, setReplyFeedback] = useState<{
    ticketId: string
    type: 'success' | 'error'
    message: string
  } | null>(null)

  const [csatRatingMap, setCsatRatingMap] = useState<Record<string, number>>(
    () => {
      const init: Record<string, number> = {}
      for (const t of initialTickets) {
        if (t.csat_score) init[t.id] = t.csat_score
      }
      if (initialSelectedTicketId && initialCsatRating) {
        init[initialSelectedTicketId] = initialCsatRating
      }
      return init
    }
  )
  const [csatCommentMap, setCsatCommentMap] = useState<Record<string, string>>(
    () => {
      const init: Record<string, string> = {}
      for (const t of initialTickets) {
        if (t.csat_comment) init[t.id] = t.csat_comment
      }
      return init
    }
  )
  const [editingCsatMap, setEditingCsatMap] = useState<Record<string, boolean>>(
    () =>
      initialSelectedTicketId && initialCsatRating
        ? { [initialSelectedTicketId]: true }
        : {}
  )
  const [isSubmittingCsat, setIsSubmittingCsat] = useState(false)

  // Phase 2: $0/mo Verification & Billing Blocker Intake State (Tab 5 Safe)
  const [blockerOpen, setBlockerOpen] = useState(false)
  const [blockerType, setBlockerType] = useState<string>('government_id_check')
  const [blockerDeflectionChecked, setBlockerDeflectionChecked] = useState(false)
  const [blockerSummary, setBlockerSummary] = useState('')
  const [blockerDetail, setBlockerDetail] = useState('')
  const [blockerSubmitting, setBlockerSubmitting] = useState(false)
  const [blockerResult, setBlockerResult] = useState<{
    type: 'success' | 'error'
    message: string
    ticketId?: string
  } | null>(null)

  // Compact 1-Way Feedback Form for $0/mo accounts
  const [oneWayOpen, setOneWayOpen] = useState(false)
  const [oneWayCategory, setOneWayCategory] = useState<string>('Technical Issue / Bug Report')
  const [oneWaySubject, setOneWaySubject] = useState('')
  const [oneWayMessage, setOneWayMessage] = useState('')
  const [oneWaySubmitting, setOneWaySubmitting] = useState(false)
  const [oneWayResult, setOneWayResult] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  // Option C: Paid Workspace Support Concierge State
  const [conciergeLoading, setConciergeLoading] = useState(false)
  const [conciergeResult, setConciergeResult] = useState<PaidConciergeResult | null>(null)
  const [conciergeBypassed, setConciergeBypassed] = useState(false)

  // Option C: $0-Token Free Account Diagnostics State
  const [freeDiagLoading, setFreeDiagLoading] = useState(false)
  const [freeDiagHints, setFreeDiagHints] = useState<string[]>([])
  const [freeDiagArticles, setFreeDiagArticles] = useState<
    Array<{ id: string; category: string; question: string; answer: string }>
  >([])

  // Tab 1 KB Article Helpfulness Votes
  const [kbVoteMap, setKbVoteMap] = useState<Record<string, 'yes' | 'no'>>({})

  const handleKbArticleVote = async (faq: FAQ, vote: 'yes' | 'no') => {
    if (kbVoteMap[faq.id]) return
    setKbVoteMap((prev) => ({ ...prev, [faq.id]: vote }))
    try {
      await logSupportDeflectionTelemetryAction({
        outcome: vote === 'yes' ? 'helpful_yes' : 'helpful_no',
        surface: 'kb_article_vote',
        articleIds: [faq.id],
        platformArea: faq.category || 'Other / General Platform',
      })
    } catch {}
  }

  const handleRunWorkspaceConcierge = async () => {
    if (!canUploadAttachments || userRole !== 'employer') return
    setConciergeLoading(true)
    setTicketStatus(null)
    try {
      const res = await runPaidWorkspaceConciergeAction({
        subject: draftSubject,
        message: draftMessage,
        category: draftCategory,
        platformArea: draftPlatformArea,
      })
      setConciergeResult(res)
      if (res.ok && res.zeroMatch) {
        logSupportDeflectionTelemetryAction({
          outcome: 'zero_match',
          surface: 'paid_concierge',
          articleIds: [],
          platformArea: draftPlatformArea,
          topicHint: `${draftSubject} ${draftMessage}`.trim(),
        }).catch(() => {})
      }
    } catch (err: any) {
      setConciergeResult({
        ok: false,
        error: err?.message || 'Unable to run instant workspace check right now.',
      })
    } finally {
      setConciergeLoading(false)
    }
  }

  const handleConciergeSolved = async () => {
    const matchedIds = (conciergeResult?.matchedArticles || []).map((a) => a.id)
    logSupportDeflectionTelemetryAction({
      outcome: 'deflected',
      surface: 'paid_concierge',
      articleIds: matchedIds,
      platformArea: draftPlatformArea,
    }).catch(() => {})
    setDraftSubject('')
    setDraftMessage('')
    setExpandedDeflectorFaqId(null)
    setConciergeResult(null)
    setConciergeBypassed(false)
    ;(document.getElementById('support-form') as HTMLFormElement)?.reset()
    setTicketStatus({
      type: 'success',
      message: '✓ Glad Workspace Support Concierge resolved your question! Your draft was cleared — no ticket needed.',
    })
    if (myTickets.length > 0) {
      setIsComposingNewTicket(false)
    }
  }

  useEffect(() => {
    if (!blockerOpen || canUploadAttachments) return
    let cancelled = false
    setFreeDiagLoading(true)
    runFreeAccountDiagnosticAction({
      blockerType,
      query: blockerSummary,
    })
      .then((res) => {
        if (cancelled) return
        if (res.ok) {
          setFreeDiagHints(res.diagnosticHints || [])
          setFreeDiagArticles(res.matchedArticles || [])
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setFreeDiagLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [blockerOpen, blockerType, canUploadAttachments])

  const BLOCKER_DEFLECTION_GUIDES: Record<
    string,
    { label: string; tips: string[] }
  > = {
    government_id_check: {
      label: 'Government ID Check (Stripe Identity)',
      tips: [
        'Allow camera permissions in your browser settings and avoid private/incognito windows if the camera fails to load.',
        'Place your valid physical government photo ID on a flat surface under bright, glare-free lighting.',
        'Confirm your profile name matches the legal name on your photo ID, then click Refresh Status after finishing Stripe Identity.',
      ],
    },
    business_domain_ein: {
      label: 'Business Domain or EIN Verification',
      tips: [
        'Use a company work-domain email address (personal Gmail, Yahoo, or Outlook addresses are not accepted for Employer workspaces).',
        'Double-check your 9-digit Federal EIN and state of business registration against your IRS or Secretary of State filing.',
        'Make sure your company website domain matches your work email domain.',
      ],
    },
    plan_upgrade_checkout: {
      label: 'Plan Upgrade or Checkout Issue',
      tips: [
        'Check for a bank verification prompt (3D Secure) or card decline alert from your card issuer.',
        'Disable strict popup blockers temporarily and refresh your Billing & Plan page to start a fresh Stripe Checkout session.',
        'If your workspace is already active, allow 15–30 seconds and refresh to sync your updated plan status.',
      ],
    },
    resume_upload_application: {
      label: 'Resume Upload or Application Blocker',
      tips: [
        'Export your resume as a standard, unlocked .pdf file under 10 MB (avoid password-protected or scanned image-only PDFs).',
        'Try re-saving from Word, Google Docs, or Apple Pages using "Save as PDF" / "Download as PDF".',
        'Refresh the page and retry uploading on a stable connection.',
      ],
    },
  }

  const handleBlockerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBlockerResult(null)
    if (!blockerDeflectionChecked) {
      setBlockerResult({
        type: 'error',
        message: 'Please review the troubleshooting steps and confirm you are still blocked.',
      })
      return
    }
    setBlockerSubmitting(true)
    try {
      const res = await submitAccountBlockerReportAction({
        blockerType,
        summary: blockerSummary,
        errorDetail: blockerDetail,
        deflectionAcknowledged: blockerDeflectionChecked,
        suggestedArticleIds: freeDiagArticles.map((a) => a.id),
      })
      if (!res.ok) {
        setBlockerResult({
          type: 'error',
          message: res.error || 'Could not submit blocker report right now.',
        })
      } else {
        setBlockerResult({
          type: 'success',
          ticketId: res.ticketId,
          message: `Blocker report logged (Ref: ${res.ticketId}). Our support team will review your account and follow up by email if needed.`,
        })
        setBlockerSummary('')
        setBlockerDetail('')
        setBlockerDeflectionChecked(false)
      }
    } catch (err: any) {
      setBlockerResult({
        type: 'error',
        message: err?.message || 'Unable to submit blocker report right now.',
      })
    } finally {
      setBlockerSubmitting(false)
    }
  }

  const handleOneWayFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setOneWayResult(null)
    setOneWaySubmitting(true)
    try {
      const fd = new FormData()
      fd.set('category', oneWayCategory)
      fd.set('platform_area', 'Other / General Platform')
      fd.set('subject', oneWaySubject.trim())
      fd.set('message', oneWayMessage.trim())
      const res: any = await submitSupportTicket(fd)
      if (res?.error) {
        setOneWayResult({ type: 'error', message: res.error })
      } else {
        setOneWayResult({
          type: 'success',
          message: `1-Way Feedback Logged (Ref: ${res.feedbackId || res.ticketId}). Thank you — your note has been routed to our product team.`,
        })
        setOneWaySubject('')
        setOneWayMessage('')
      }
    } catch (err: any) {
      setOneWayResult({
        type: 'error',
        message: err?.message || 'Unable to submit feedback right now.',
      })
    } finally {
      setOneWaySubmitting(false)
    }
  }

  const isProfessionalFeedbackDesk = userRole !== 'employer' && !canUploadAttachments
  const canOpenTab3 = canUploadAttachments || isProfessionalFeedbackDesk

  const switchTab = (nextTab: 'ticket' | 'guides' | 'kb' | 'security') => {
    if (nextTab === 'ticket' && !canOpenTab3) return
    setActiveTab(nextTab)
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', nextTab)
      window.history.replaceState({}, '', url.toString())
    } catch {}
  }

  const selectTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId)
    setIsComposingNewTicket(false)
    setReplyFeedback(null)
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', 'ticket')
      url.searchParams.set('ticket', ticketId)
      window.history.replaceState({}, '', url.toString())
    } catch {}
  }

  const activeTicket = useMemo(() => {
    if (!myTickets.length) return null
    return (
      myTickets.find((t) => t.id === selectedTicketId) || myTickets[0] || null
    )
  }, [myTickets, selectedTicketId])

  const awaitingCustomerCount = useMemo(() => {
    return myTickets.filter((t) => {
      if (t.state === 'closed' || t.status === 'resolved') return false
      const lastMsg = t.thread.length > 0 ? t.thread[t.thread.length - 1] : null
      return (
        t.status === 'waiting_customer' ||
        lastMsg?.direction === 'outbound_reply'
      )
    }).length
  }, [myTickets])

  const currentGuide = PLAYBOOK_GUIDES[selectedGuide]

  const handleCopyGuide = async (guideId: 'employer' | 'candidate') => {
    try {
      await navigator.clipboard.writeText(PLAYBOOK_GUIDES[guideId].copyPasteText)
      setCopiedGuideId(guideId)
      setTimeout(() => setCopiedGuideId(null), 2500)
    } catch {}
  }

  const handleCopySecurityBrief = async () => {
    try {
      await navigator.clipboard.writeText(
        activeSecurityData.copyPasteSecurityBrief
      )
      setCopiedSecurity(true)
      setTimeout(() => setCopiedSecurity(false), 2500)
    } catch {}
  }

  const filteredFaqs = useMemo(() => {
    const rawTrimmed = searchQuery.trim().toLowerCase()
    const queryTokens = rawTrimmed
      ? rawTrimmed.split(/\s+/).filter(Boolean)
      : []
    const matchesToken = (haystack: string, needle: string) => {
      if (!needle) return true
      const h = haystack.toLowerCase()
      const hDehyphen = h.replace(/-/g, '')
      const nDehyphen = needle.replace(/-/g, '')
      if (needle.length <= 3 || /^[a-z0-9+.#/-]+$/i.test(needle)) {
        const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const boundaryRe = new RegExp(
          `(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`,
          'i'
        )
        if (boundaryRe.test(h)) return true
        if (nDehyphen.length >= 2) {
          const escDehyphen = nDehyphen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          const dehyphenRe = new RegExp(`(?:^|[^a-z0-9])${escDehyphen}(?:$|[^a-z0-9])`, 'i')
          if (dehyphenRe.test(hDehyphen)) return true
        }
        return needle.length > 3 && (h.includes(needle) || (nDehyphen.length > 3 && hDehyphen.includes(nDehyphen)))
      }
      return h.includes(needle)
    }
    return faqs.filter((faq) => {
      if (
        faqRoleFilter !== 'all' &&
        faq.target !== 'all' &&
        faq.target !== faqRoleFilter
      ) {
        return false
      }
      if (queryTokens.length > 0) {
        const combined = `${faq.question} ${faq.answer} ${faq.category}`
        if (rawTrimmed.includes(' ') && combined.toLowerCase().includes(rawTrimmed)) {
          return true
        }
        return queryTokens.every((tok) => matchesToken(combined, tok))
      }
      return true
    })
  }, [faqs, faqRoleFilter, searchQuery])

  const groupedFaqs = useMemo(() => {
    const groups: Record<string, FAQ[]> = {}
    filteredFaqs.forEach((faq) => {
      if (!groups[faq.category]) groups[faq.category] = []
      groups[faq.category].push(faq)
    })
    return groups
  }, [filteredFaqs])

  const suggestedTicketFaqs = useMemo(() => {
    const combinedTyped = `${draftSubject} ${draftMessage}`.toLowerCase().trim()
    const hasTypedContent = combinedTyped.length >= 3

    const STOP_WORDS = new Set([
      'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'how',
      'what', 'why', 'when', 'where', 'can', 'not', 'are', 'was', 'were',
      'need', 'help', 'issue', 'problem', 'question', 'please', 'about', 'into'
    ])

    const tokens = combinedTyped
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))

    const areaLower = draftPlatformArea.toLowerCase()
    const catLower = draftCategory.toLowerCase()

    const scored = faqs
      .filter((f) => !dismissedDeflectorIds.includes(f.id))
      .filter((f) => {
        if (!userRole) return true
        return f.target === 'all' || f.target === userRole
      })
      .map((faq) => {
        let score = 0
        const qLower = faq.question.toLowerCase()
        const aLower = faq.answer.toLowerCase()
        const cLower = faq.category.toLowerCase()
        const fullText = `${qLower} ${aLower} ${cLower}`

        // Boost by selected Category / Platform Area if user hasn't typed much yet or if it aligns
        if (
          (areaLower.includes('stripe') || catLower.includes('verification')) &&
          (fullText.includes('stripe') || fullText.includes('verify') || fullText.includes('id'))
        ) {
          score += 4
        }
        if (
          areaLower.includes('domain') &&
          (fullText.includes('domain') || fullText.includes('dns') || fullText.includes('ein'))
        ) {
          score += 5
        }
        if (
          (areaLower.includes('vault') || catLower.includes('vault')) &&
          (fullText.includes('vault') || fullText.includes('resume') || fullText.includes('introduction'))
        ) {
          score += 4
        }
        if (
          areaLower.includes('truefit') &&
          (fullText.includes('truefit') || fullText.includes('dealbreaker') || fullText.includes('minimum pay'))
        ) {
          score += 5
        }
        if (
          (areaLower.includes('billing') || catLower.includes('billing')) &&
          (fullText.includes('plan') || fullText.includes('credit') || fullText.includes('explorer') || fullText.includes('prestige') || fullText.includes('founding'))
        ) {
          score += 4
        }
        if (
          (areaLower.includes('sync') || catLower.includes('ats')) &&
          (fullText.includes('workday') || fullText.includes('greenhouse') || fullText.includes('seat'))
        ) {
          score += 5
        }

        // Token matching from live typing in Subject & Message
        for (const tok of tokens) {
          if (qLower.includes(tok)) score += 6
          if (cLower.includes(tok)) score += 3
          if (aLower.includes(tok)) score += 2
        }

        // Exact phrase match bonus
        if (hasTypedContent && qLower.includes(combinedTyped)) {
          score += 10
        }

        return { faq, score }
      })
      .filter((item) => (hasTypedContent ? item.score >= 5 : item.score >= 4))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => item.faq)

    return scored
  }, [faqs, userRole, draftCategory, draftPlatformArea, draftSubject, draftMessage, dismissedDeflectorIds])

  const handleRefreshTickets = useCallback(async () => {
    setIsRefreshingTickets(true)
    try {
      const res = await fetchMySupportTicketsAction()
      if (res.tickets) {
        setMyTickets(res.tickets)
        if (!selectedTicketId && res.tickets.length > 0) {
          setSelectedTicketId(res.tickets[0].id)
        }
      }
    } finally {
      setIsRefreshingTickets(false)
    }
  }, [selectedTicketId])

  useEffect(() => {
    setMyTickets(initialTickets)
  }, [initialTickets])

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const urlTab = params.get('tab')
      const urlTicket = params.get('ticket')
      if (
        urlTab === 'ticket' ||
        urlTicket ||
        (isProfessionalFeedbackDesk && (urlTab === 'support' || urlTab === 'blocker'))
      ) {
        switchTab('ticket')
        if (urlTicket) {
          setSelectedTicketId(urlTicket.toUpperCase().trim())
          setIsComposingNewTicket(false)
        }
      }
    } catch {}
    if (canUploadAttachments) {
      handleRefreshTickets()
    }
  }, [handleRefreshTickets, canUploadAttachments])

  useEffect(() => {
    if (activeTab !== 'ticket' || !canUploadAttachments) return
    const timer = setInterval(() => {
      fetchMySupportTicketsAction()
        .then((res) => {
          if (res.tickets) setMyTickets(res.tickets)
        })
        .catch(() => {})
    }, 5000)
    return () => clearInterval(timer)
  }, [activeTab, canUploadAttachments])

  const handleTicketSubmit = async (formData: FormData) => {
    setTicketStatus(null)
    if (
      canUploadAttachments &&
      userRole === 'employer' &&
      !conciergeBypassed &&
      !conciergeResult?.ok
    ) {
      await handleRunWorkspaceConcierge()
      return
    }
    if (activeStatusBanner?.active && activeStatusBanner.incident_ref) {
      const existingRef = String(formData.get('related_ref_id') || '').trim()
      if (!existingRef) {
        formData.set('related_ref_id', activeStatusBanner.incident_ref)
      }
    }
    const suggestedIds =
      conciergeResult?.matchedArticles && conciergeResult.matchedArticles.length > 0
        ? conciergeResult.matchedArticles.map((a) => a.id)
        : suggestedTicketFaqs.map((f) => f.id)
    if (suggestedIds.length > 0) {
      formData.set('concierge_suggested_articles', suggestedIds.join(', '))
    }
    const result: any = await submitSupportTicket(formData)

    if (result.error) {
      setTicketStatus({ type: 'error', message: result.error })
    } else if (result.oneWayOnly) {
      setTicketStatus({
        type: 'success',
        message: `1-Way Feedback Logged (Ref: ${result.feedbackId}). Thank you — your report has been routed directly to our engineering & product team.`,
      })
      ;(document.getElementById('support-form') as HTMLFormElement)?.reset()
      setDraftSubject('')
      setDraftMessage('')
      setExpandedDeflectorFaqId(null)
    } else {
      if (canUploadAttachments && userRole === 'employer') {
        logSupportDeflectionTelemetryAction({
          outcome: suggestedIds.length > 0 ? 'escalated' : 'zero_match',
          surface: 'paid_concierge',
          articleIds: suggestedIds,
          platformArea: draftPlatformArea,
          topicHint: `${draftSubject} ${draftMessage}`.trim(),
        }).catch(() => {})
      }
      setTicketStatus({
        type: 'success',
        message: `Ticket submitted (Ref: ${result.ticketId}). A confirmation receipt has been sent to your email.`,
      })
      ;(document.getElementById('support-form') as HTMLFormElement)?.reset()
      setDraftSubject('')
      setDraftMessage('')
      setExpandedDeflectorFaqId(null)
      setConciergeResult(null)
      setConciergeBypassed(false)
      if (canUploadAttachments) {
        const refreshed = await fetchMySupportTicketsAction()
        if (refreshed.tickets) {
          setMyTickets(refreshed.tickets)
          if (result.ticketId) {
            selectTicket(result.ticketId)
          }
        }
      }
    }
  }

  const handleSendInAppReply = async (ticketId: string) => {
    const text = (replyTextMap[ticketId] || '').trim()
    if (!text) return
    setIsSendingReply(true)
    setReplyFeedback(null)

    try {
      const res = await replyToSupportTicketAction(ticketId, text)
      if (!res.ok) {
        setReplyFeedback({
          ticketId,
          type: 'error',
          message: res.error || 'Failed to send reply.',
        })
      } else {
        if (res.tickets) {
          setMyTickets(res.tickets)
        }
        setReplyTextMap((prev) => ({ ...prev, [ticketId]: '' }))
        setReplyFeedback({
          ticketId,
          type: 'success',
          message: 'Reply posted to conversation thread.',
        })
      }
    } finally {
      setIsSendingReply(false)
    }
  }

  const handleSubmitCsat = async (ticketId: string) => {
    const rating = csatRatingMap[ticketId] || 0
    if (rating < 1 || rating > 5) {
      setReplyFeedback({
        ticketId,
        type: 'error',
        message: 'Please select 1 to 5 stars to rate your support experience.',
      })
      return
    }
    setIsSubmittingCsat(true)
    setReplyFeedback(null)

    try {
      const comment = (csatCommentMap[ticketId] || '').trim()
      const res = await submitTicketCsatAction(ticketId, rating, comment)
      if (!res.ok) {
        setReplyFeedback({
          ticketId,
          type: 'error',
          message: res.error || 'Could not submit rating.',
        })
      } else {
        if (res.tickets) {
          setMyTickets(res.tickets)
        }
        setEditingCsatMap((prev) => ({ ...prev, [ticketId]: false }))
        setIsComposingNewTicket(true)
        setTicketStatus({
          type: 'success',
          message: `✓ Thank you! Your ${rating}/5 star rating for #${ticketId} has been saved and your ticket is complete.`,
        })
        try {
          const url = new URL(window.location.href)
          url.searchParams.set('tab', 'ticket')
          url.searchParams.delete('ticket')
          url.searchParams.delete('rate')
          window.history.replaceState({}, '', url.toString())
        } catch {}
      }
    } finally {
      setIsSubmittingCsat(false)
    }
  }

  const userInitial = (userName || userEmail || 'U').charAt(0).toUpperCase()

  const atsManualCount = useMemo(
    () => faqs.filter((f) => f.audience_gate === 'paid_employer_ats').length,
    [faqs]
  )

  return (
    <div className="space-y-6">
      {/* Top B2 Accent-Rail KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5">
          <span className="text-[13px] font-medium text-slate-400 block">
            Knowledge Base Guides
          </span>
          <div className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-white mt-1">
            {faqs.length}
          </div>
          <p className="text-[13px] text-slate-400 mt-1">
            {atsManualCount > 0
              ? `Includes ${atsManualCount}-chapter Employer ATS Operations Manual`
              : 'Searchable FAQs + Security Vault architecture'}
          </p>
        </div>

        <div
          className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 ${
            canUploadAttachments ? 'ss-rail-emerald' : 'ss-rail-sky'
          }`}
        >
          <span className="text-[13px] font-medium text-slate-400 block">
            Support Channel
          </span>
          <div
            className={`text-[28px] font-mono tabular-nums font-semibold tracking-tight mt-1 ${
              canUploadAttachments ? 'text-emerald-300' : 'text-sky-300'
            }`}
          >
            {canUploadAttachments ? '2-Way' : '1-Way'}
          </div>
          <p className="text-[13px] text-slate-400 mt-1">
            {canUploadAttachments
              ? workspaceSupportContext
                ? `US Human Support · ${workspaceSupportContext.organizationName}`
                : 'US Human Support · Live [TKT] threads & attachments'
              : 'Product Feedback Stream + Blocker Escalation'}
          </p>
        </div>

        <div
          className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 ${
            awaitingCustomerCount > 0
              ? 'ss-rail-amber'
              : canUploadAttachments
              ? 'ss-rail-emerald'
              : 'ss-rail-sky'
          }`}
        >
          <span className="text-[13px] font-medium text-slate-400 block">
            {canUploadAttachments ? 'Support Conversations' : 'Historical Archive'}
          </span>
          <div className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-white mt-1">
            {canUploadAttachments ? myTickets.length : historicalTickets.length}
          </div>
          <p className="text-[13px] text-slate-400 mt-1">
            {canUploadAttachments
              ? awaitingCustomerCount > 0
                ? `${awaitingCustomerCount} awaiting your reply`
                : 'All conversations up to date'
              : historicalTickets.length > 0
              ? 'Read-only prior ticket history'
              : 'Self-service KB & instant diagnostics active'}
          </p>
        </div>
      </div>

      {/* Main Support Workspace Ledger */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden">
        {/* Top Sub-Navigation Tabs (Recessed #0b1220 3-Tab Bar) */}
        <div
          data-ss-segmented-tabs="true"
          className="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1.5 border-b border-slate-800 bg-[#0b1220]"
        >
          <button
            type="button"
            onClick={() => switchTab('kb')}
            className={`py-4 px-5 text-[14px] sm:text-[15px] font-semibold transition-colors border-b-2 cursor-pointer ${
              activeTab === 'kb'
                ? 'border-sky-400 text-white bg-sky-500/[0.10]'
                : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            1. Searchable FAQs &amp; Knowledge Base
          </button>

          <button
            type="button"
            onClick={() => switchTab('security')}
            className={`py-4 px-5 text-[14px] sm:text-[15px] font-semibold transition-colors border-b-2 cursor-pointer ${
              activeTab === 'security'
                ? 'border-emerald-400 text-white bg-emerald-500/[0.10]'
                : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            2. Data Privacy &amp; Stripe Security
          </button>

          <button
            type="button"
            data-support-tab-3="true"
            disabled={!canOpenTab3}
            onClick={() => switchTab('ticket')}
            title={
              isProfessionalFeedbackDesk
                ? 'Share product feedback or report a verification or account blocker'
                : !canUploadAttachments
                ? 'Available on active monthly Employer plans. Use the Knowledge Base or 1-Way Feedback Stream.'
                : 'Submit a support ticket'
            }
            className={`py-4 px-5 text-[14px] sm:text-[15px] font-semibold transition-colors border-b-2 whitespace-nowrap flex items-center justify-center gap-2 ${
              !canOpenTab3
                ? 'border-transparent text-slate-500 opacity-50 cursor-not-allowed select-none'
                : activeTab === 'ticket'
                ? 'border-sky-400 text-white bg-sky-500/[0.10] cursor-pointer'
                : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/40 cursor-pointer'
            }`}
          >
            <span>
              {canUploadAttachments
                ? '3. Submit a Support Ticket'
                : isProfessionalFeedbackDesk
                ? '3. Feedback & Blocker Support'
                : '🔒 3. Submit a Support Ticket'}
            </span>
            {!canOpenTab3 && (
              <span className="ss-pill-slate">
                Paid Plan Only
              </span>
            )}
            {canUploadAttachments && myTickets.length > 0 && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[13px] font-mono font-semibold ${
                  awaitingCustomerCount > 0
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {awaitingCustomerCount > 0
                  ? `${awaitingCustomerCount} Reply`
                  : myTickets.length}
              </span>
            )}
          </button>
        </div>

      {/* TAB 3 (PROFESSIONALS): DEDICATED FEEDBACK & BLOCKER SUPPORT WORKSPACE */}
      {activeTab === 'ticket' && isProfessionalFeedbackDesk && (
        <div className="p-6 md:p-8 space-y-6 bg-[#020617]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left Card: 1-Way Feedback Stream */}
            <div
              data-one-way-feedback-card="true"
              className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5 sm:p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <span className="ss-pill-sky">
                  Verified Professional · Direct Product Feedback
                </span>
                <h3 className="text-base sm:text-lg font-semibold text-white">
                  General Questions, Bug Reports &amp; Feature Ideas
                </h3>
                <p className="text-[14px] text-slate-300 leading-relaxed">
                  Verified Professional accounts include our full Knowledge Base and direct product feedback to our engineering team. Need help with an ID check or account snag? Use the Verification &amp; Account Blocker card alongside this form to escalate directly to Ops.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setOneWayOpen((prev) => !prev)}
                    className="px-4 py-2 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                  >
                    {oneWayOpen ? 'Hide Feedback Form' : 'Send Product Feedback'}
                  </button>
                </div>

                {oneWayResult && (
                  <div
                    className={`rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
                      oneWayResult.type === 'error'
                        ? 'border-rose-500/30 bg-rose-500/[0.12] text-rose-200'
                        : 'border-emerald-500/30 bg-emerald-500/[0.12] text-emerald-200'
                    }`}
                  >
                    {oneWayResult.message}
                  </div>
                )}

                {oneWayOpen && (
                  <form onSubmit={handleOneWayFeedbackSubmit} className="space-y-3 pt-3 border-t border-slate-800">
                    <select
                      value={oneWayCategory}
                      onChange={(e) => setOneWayCategory(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none"
                    >
                      <option value="Technical Issue / Bug Report">Technical Issue / Bug Report</option>
                      <option value="Feature Request / Documentation Feedback">Feature Request / Documentation Feedback</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={oneWaySubject}
                      onChange={(e) => setOneWaySubject(e.target.value)}
                      placeholder="Short subject for your feedback or bug report..."
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none"
                    />
                    <textarea
                      rows={3}
                      required
                      value={oneWayMessage}
                      onChange={(e) => setOneWayMessage(e.target.value)}
                      placeholder="Share what happened or what we can improve..."
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={oneWaySubmitting}
                      className="w-full rounded-lg bg-[#0077D4] hover:bg-sky-500 disabled:opacity-50 px-4 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                    >
                      {oneWaySubmitting ? 'Submitting...' : 'Submit Product Feedback →'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Right Card: Structured Verification & Billing Blocker Intake */}
            <div
              data-account-blocker-card="true"
              className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-5 sm:p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <span className="ss-pill-amber">
                  Account &amp; Verification Escalation
                </span>
                <h3 className="text-base sm:text-lg font-semibold text-white">
                  Report a Verification or Billing Blocker
                </h3>
                <p className="text-[14px] text-slate-300 leading-relaxed">
                  Stuck on Government ID verification, resume upload, or a checkout issue? Review the quick fix for your issue and escalate directly to Ops if you are still blocked.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  data-blocker-toggle-btn="true"
                  onClick={() => setBlockerOpen((prev) => !prev)}
                  className="px-4 py-2 rounded-lg border border-amber-500/40 bg-amber-500/[0.12] hover:bg-amber-500/20 text-amber-300 text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  {blockerOpen ? 'Hide Blocker Troubleshooter' : 'Report a Verification or Billing Blocker →'}
                </button>

                {blockerResult && (
                  <div
                    data-blocker-ticket-confirmation={blockerResult.type === 'success' ? 'true' : undefined}
                    className={`rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
                      blockerResult.type === 'error'
                        ? 'border-rose-500/30 bg-rose-500/[0.12] text-rose-200'
                        : 'border-emerald-500/30 bg-emerald-500/[0.12] text-emerald-200'
                    }`}
                  >
                    {blockerResult.message}
                  </div>
                )}

                {blockerOpen && (
                  <form onSubmit={handleBlockerSubmit} className="space-y-3.5 pt-3 border-t border-slate-800">
                    <div>
                      <label
                        htmlFor="pro-account-blocker-type"
                        className="block text-[13px] font-semibold text-slate-300 mb-1.5"
                      >
                        Select Blocker Type
                      </label>
                      <select
                        id="pro-account-blocker-type"
                        data-blocker-type-select="true"
                        value={blockerType}
                        onChange={(e) => {
                          setBlockerType(e.target.value)
                          setBlockerDeflectionChecked(false)
                          setBlockerResult(null)
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white px-3.5 py-2.5 text-[15px] focus:border-amber-400 focus:outline-none"
                      >
                        <option value="government_id_check">Government ID Check (Stripe Identity)</option>
                        <option value="business_domain_ein">Business Domain or EIN Verification</option>
                        <option value="plan_upgrade_checkout">Plan Upgrade or Checkout Issue</option>
                        <option value="resume_upload_application">Resume Upload or Application Blocker</option>
                      </select>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 space-y-2.5">
                      <p className="text-[13px] font-semibold text-sky-300">
                        Quick Fixes to Try First — {BLOCKER_DEFLECTION_GUIDES[blockerType]?.label}
                      </p>
                      <ul className="space-y-1.5 pl-4 list-disc marker:text-emerald-400 text-[14px] text-slate-300 leading-relaxed">
                        {(BLOCKER_DEFLECTION_GUIDES[blockerType]?.tips || []).map((tip, idx) => (
                          <li key={idx}>{tip}</li>
                        ))}
                      </ul>
                      {freeDiagLoading ? (
                        <p className="text-[13px] text-sky-300 font-medium pt-1">
                          Checking your live account status...
                        </p>
                      ) : (
                        <>
                          {freeDiagHints.length > 0 && (
                            <div className="rounded-lg border border-slate-800 bg-[#0f172a] ss-rail-sky p-3 space-y-1 text-[13px] text-sky-200">
                              <span className="font-semibold text-sky-300 block">
                                Live Account Check
                              </span>
                              {freeDiagHints.map((h, i) => (
                                <p key={i} className="leading-relaxed">{h}</p>
                              ))}
                            </div>
                          )}
                          {freeDiagArticles.length > 0 && (
                            <div className="space-y-2 pt-1">
                              <span className="text-[13px] font-semibold text-slate-400 block">
                                Related Knowledge Base Guides
                              </span>
                              {freeDiagArticles.map((art) => (
                                <div
                                  key={art.id}
                                  className="rounded-lg border border-slate-800 bg-[#0f172a] p-3 text-[13px] text-slate-300 space-y-1"
                                >
                                  <div className="font-semibold text-white">{art.question}</div>
                                  <p className="line-clamp-3 leading-relaxed">{art.answer}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                      <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-blocker-solved-btn="true"
                          onClick={() => {
                            logSupportDeflectionTelemetryAction({
                              outcome: 'deflected',
                              surface: 'free_account_desk',
                              articleIds: freeDiagArticles.map((a) => a.id),
                              platformArea: BLOCKER_DEFLECTION_GUIDES[blockerType]?.label || 'Other / General Platform',
                            }).catch(() => {})
                            setBlockerOpen(false)
                            setBlockerDeflectionChecked(false)
                            setBlockerSummary('')
                            setBlockerDetail('')
                            setBlockerResult({
                              type: 'success',
                              message: '✓ Glad those steps resolved your issue! No blocker ticket needed.',
                            })
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-500/[0.12] hover:bg-emerald-500/20 text-[13px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                        >
                          ✓ This Solved My Issue
                        </button>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            data-blocker-deflection-checkbox="true"
                            checked={blockerDeflectionChecked}
                            onChange={(e) => setBlockerDeflectionChecked(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#020617] text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-[13px] font-semibold text-white">
                            I tried these steps and I am still blocked
                          </span>
                        </label>
                      </div>
                    </div>

                    {blockerDeflectionChecked && (
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="pro-account-blocker-summary"
                            className="block text-[13px] font-semibold text-slate-300 mb-1"
                          >
                            Short Summary <span className="text-emerald-400">*</span>
                          </label>
                          <input
                            id="pro-account-blocker-summary"
                            data-blocker-summary-input="true"
                            type="text"
                            required
                            maxLength={140}
                            value={blockerSummary}
                            onChange={(e) => setBlockerSummary(e.target.value)}
                            placeholder="e.g. Stripe Identity camera fails on Safari mobile"
                            className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-emerald-400 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pro-account-blocker-detail"
                            className="block text-[13px] font-semibold text-slate-300 mb-1"
                          >
                            Error Message or Step <span className="text-slate-500">(Optional)</span>
                          </label>
                          <textarea
                            id="pro-account-blocker-detail"
                            data-blocker-detail-input="true"
                            rows={3}
                            maxLength={1200}
                            value={blockerDetail}
                            onChange={(e) => setBlockerDetail(e.target.value)}
                            placeholder="Paste any error text or describe the step where you got stuck..."
                            className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-emerald-400 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          data-blocker-submit-btn="true"
                          disabled={blockerSubmitting}
                          className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          {blockerSubmitting ? 'Logging Blocker Report...' : 'Submit Account / Verification Blocker →'}
                        </button>
                      </div>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>

          {historicalTickets.length > 0 && (
            <div
              data-historical-tickets-readonly="true"
              className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="ss-pill-slate">
                    Read-Only Archive
                  </span>
                  <h3 className="text-base font-semibold text-white mt-1.5">
                    Previous Support Tickets ({historicalTickets.length})
                  </h3>
                </div>
                <span className="text-[13px] text-slate-400">
                  Historical reference only
                </span>
              </div>
              <div className="divide-y divide-slate-800/80 border-t border-slate-800">
                {historicalTickets.slice(0, 10).map((t) => (
                  <div
                    key={t.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-2 text-[14px]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-sky-300 mr-2">#{t.id}</span>
                      <span className="font-medium text-white">{t.subject}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[13px] text-slate-400">
                      <span className="capitalize">{t.state === 'closed' ? 'Resolved' : t.status.replace(/_/g, ' ')}</span>
                      <span>·</span>
                      <span className="font-mono">{formatShortDate(t.updated_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3 (PAID): SPLIT-PANE HELPDESK WORKSPACE */}
      {activeTab === 'ticket' && !isProfessionalFeedbackDesk && !isVerifiedAccount && (
        <div className="p-8 sm:p-12 bg-[#0f172a] text-center max-w-2xl mx-auto space-y-5">
          <div className="w-14 h-14 rounded-xl bg-amber-500/[0.12] text-amber-300 flex items-center justify-center mx-auto text-2xl font-semibold">
            🔒
          </div>
          <span className="ss-pill-amber">
            One-Time ID Verification Required
          </span>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            Complete Verification to Unlock Support &amp; Feedback
          </h2>
          <p className="text-[15px] text-slate-300 leading-relaxed">
            {userRole === 'employer'
              ? 'To keep our support channels free of automated spam, please activate your $99/mo Employer Workspace on Membership & Plan Settings first (or use the Knowledge Base and 1-Way Feedback Stream in your free workspace test-drive).'
              : 'To keep our support channels free of automated spam, please complete your $5 One-Time Stripe ID Verification on Membership & Plan Settings first.'}
          </p>
          <div className="pt-2">
            <Link
              href={userRole === 'employer' ? '/dashboard/employer/membership' : '/dashboard/membership?select=explorer'}
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[14px] font-semibold transition-colors"
            >
              {userRole === 'employer' ? 'Activate Employer Workspace →' : 'Complete $5 One-Time ID Check →'}
            </Link>
          </div>
        </div>
      )}
      {activeTab === 'ticket' && !isProfessionalFeedbackDesk && isVerifiedAccount && (
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[680px] divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {/* LEFT 8 COLUMNS: CONVERSATION STREAM OR NEW TICKET COMPOSER */}
          <div className="lg:col-span-8 flex flex-col justify-between bg-[#0f172a]">
            {isComposingNewTicket || !activeTicket ? (
              <div className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <span className="text-[13px] font-semibold text-sky-400 block">
                      {canUploadAttachments ? "New Support Conversation" : "1-Way Product Feedback & Bug Stream"}
                    </span>
                    <h2 className="text-xl font-semibold text-white mt-0.5">
                      {canUploadAttachments ? "Open a New Support Ticket" : "Report a Bug or Share Feedback"}
                    </h2>
                    {canUploadAttachments && workspaceSupportContext && (
                      <p className="text-[13px] font-medium text-emerald-300 mt-1">
                        2-Way Human Support · Covered by {workspaceSupportContext.organizationName} Workspace ({workspaceSupportContext.seatRoleLabel})
                      </p>
                    )}
                    {canUploadAttachments && userRole === 'employer' && (
                      <p className="text-[13px] text-slate-400 mt-1">
                        Response SLA: Our U.S.-based human support team typically responds within 1 business day.
                      </p>
                    )}
                  </div>
                  {myTickets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsComposingNewTicket(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-[13px] font-semibold text-slate-200 cursor-pointer transition-colors"
                    >
                      ← Back to Ticket #{activeTicket?.id}
                    </button>
                  )}
                </div>

                {ticketStatus && (
                  <div
                    className={`p-4 rounded-xl text-[14px] font-medium border ${
                      ticketStatus.type === 'error'
                        ? 'bg-rose-500/[0.12] text-rose-200 border-rose-500/30'
                        : 'bg-emerald-500/[0.12] text-emerald-200 border-emerald-500/30'
                    }`}
                  >
                    {ticketStatus.message}
                  </div>
                )}

                {activeStatusBanner?.active && (
                  <div
                    role="status"
                    className={`p-4 sm:p-5 rounded-xl border border-slate-800 bg-[#0b1220] space-y-2 ${
                      activeStatusBanner.severity === 'outage'
                        ? 'ss-rail-rose'
                        : activeStatusBanner.severity === 'degraded'
                        ? 'ss-rail-amber'
                        : 'ss-rail-sky'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${
                          activeStatusBanner.severity === 'outage'
                            ? 'text-rose-300'
                            : activeStatusBanner.severity === 'degraded'
                            ? 'text-amber-300'
                            : 'text-sky-300'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full animate-pulse ${
                            activeStatusBanner.severity === 'outage'
                              ? 'bg-rose-400'
                              : activeStatusBanner.severity === 'degraded'
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                          }`}
                        />
                        {activeStatusBanner.severity === 'outage'
                          ? 'Active Service Disruption'
                          : activeStatusBanner.severity === 'degraded'
                          ? 'Known Service Advisory In Progress'
                          : 'Scheduled Maintenance Advisory'}
                        {activeStatusBanner.platform_area
                          ? ` · ${activeStatusBanner.platform_area}`
                          : ''}
                      </span>
                      {activeStatusBanner.incident_ref && (
                        <span className="ss-pill-slate font-mono">
                          Ref: {activeStatusBanner.incident_ref}
                        </span>
                      )}
                    </div>
                    <h3 className="text-[15px] font-semibold text-white">
                      {activeStatusBanner.title}
                    </h3>
                    <p className="text-[14px] text-slate-300 leading-relaxed">
                      {activeStatusBanner.message}
                    </p>
                    <p className="text-[13px] font-medium text-slate-400 pt-2 border-t border-slate-800">
                      ✓ Our engineering team is actively working on this—there is no need to open a duplicate support ticket unless you are experiencing a separate issue.
                    </p>
                  </div>
                )}

                <form
                  id="support-form"
                  action={handleTicketSubmit}
                  className="space-y-5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                        Category
                      </label>
                      <select
                        name="category"
                        required
                        value={draftCategory}
                        onChange={(e) => setDraftCategory(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white py-2.5 px-3.5 text-[15px] focus:border-sky-500 focus:outline-none"
                      >
                        {canUploadAttachments && (
                          <>
                            <option value="General Support">General Support &amp; Questions</option>
                            <option value="Intro/Convo Vault & Encrypted Messaging">Privacy Controls &amp; Secure Messaging</option>
                            <option value="Billing, Plans & Invitation Credits">Billing, Plans &amp; Invitation Credits</option>
                            <option value="Account & Domain Verification">Stripe ID / Corporate Domain Verification</option>
                            <option value="Enterprise ATS & Webhook Integration">HR Software Sync Hub</option>
                          </>
                        )}
                        <option value="Technical Issue / Bug Report">Technical Issue / Bug Report</option>
                        <option value="Feature Request / Documentation Feedback">Feature Request / Documentation Feedback</option>
                      </select>
                      {canUploadAttachments === false && (
                        <p className="mt-1.5 text-[13px] text-slate-400 leading-relaxed">
                          Verified Professional ($0/mo) accounts include 1-way Bug Reports &amp; Feature Requests directly to our engineering team. 1-on-1 Live Support Tickets are included with active monthly Employer Workspaces.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                        Platform Area / Feature
                      </label>
                      <select
                        name="platform_area"
                        required
                        value={draftPlatformArea}
                        onChange={(e) => setDraftPlatformArea(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white py-2.5 px-3.5 text-[15px] focus:border-sky-500 focus:outline-none"
                      >
                        <option value="Onboarding & Authentication">Onboarding &amp; Authentication</option>
                        <option value="Stripe Identity Verification (Professional)">Stripe Identity Verification (Professional)</option>
                        <option value="Corporate Domain / DNS Verification (Employer)">Corporate Domain / DNS Verification (Employer)</option>
                        <option value="2-Stage Resume & Contact Vault">Resume &amp; Contact Privacy</option>
                        <option value="TrueFit Score™ & Dealbreakers">TrueFit Score™ &amp; Dealbreakers</option>
                        <option value="Billing, Subscriptions & Credits">Billing, Subscriptions &amp; Credits</option>
                        <option value="HR Software Sync Hub">HR Software Sync Hub</option>
                        <option value="Private Intro & Conversation Messaging">Secure Chat &amp; Messaging</option>
                        <option value="Other / General Platform">Other / General Platform</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                        Subject
                      </label>
                      <input
                        type="text"
                        name="subject"
                        required
                        value={draftSubject}
                        onChange={(e) => setDraftSubject(e.target.value)}
                        placeholder="Brief summary of your question or issue..."
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 py-2.5 px-3.5 text-[15px] focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                        Ref ID <span className="text-slate-500 font-normal">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        name="related_ref_id"
                        placeholder="e.g. SS-8F92A1B0"
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 py-2.5 px-3.5 text-[15px] font-mono focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                      Message &amp; Steps to Reproduce
                    </label>
                    <textarea
                      name="message"
                      required
                      rows={5}
                      value={draftMessage}
                      onChange={(e) => setDraftMessage(e.target.value)}
                      placeholder="Provide as much detail as possible so our support team can assist you..."
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 py-3 px-3.5 text-[15px] focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  {/* LIVE SELF-SERVICE KNOWLEDGE BASE DEFLECTOR */}
                  {suggestedTicketFaqs.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-sky p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ss-pill-sky">
                            Instant Self-Service Answers
                          </span>
                          <span className="text-[13px] font-semibold text-white">
                            {draftSubject.trim().length >= 3 || draftMessage.trim().length >= 3
                              ? 'Recommended articles based on what you are typing:'
                              : `Helpful articles for ${draftPlatformArea}:`}
                          </span>
                        </div>
                        <span className="text-[13px] text-slate-400">
                          Click any question to view the answer
                        </span>
                      </div>

                      <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden">
                        {suggestedTicketFaqs.map((faq) => {
                          const isOpen = expandedDeflectorFaqId === faq.id
                          return (
                            <div
                              key={faq.id}
                              ref={registerDeflectorPanelRef(faq.id)}
                              data-open={isOpen ? 'true' : 'false'}
                              className="scroll-mt-36"
                            >
                              <button
                                type="button"
                                ref={registerDeflectorHeaderRef(faq.id)}
                                aria-expanded={isOpen}
                                onClick={() => toggleDeflectorFaq(faq.id)}
                                className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-800/50 transition-colors cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <span className="text-[13px] font-medium text-sky-400 block">
                                    {faq.category}
                                  </span>
                                  <span className="text-[14px] font-semibold text-white">
                                    {faq.question}
                                  </span>
                                </div>
                                <span className="text-[13px] font-semibold text-sky-400 shrink-0">
                                  {isOpen ? 'Hide ▲' : 'Read Answer ▼'}
                                </span>
                              </button>

                              {isOpen && (
                                <div className="px-4 pb-4 pt-3 border-t border-slate-800 bg-[#0b1220] space-y-3">
                                  <p className="text-[14px] text-slate-200 leading-relaxed">
                                    {faq.answer}
                                  </p>
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-800">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDraftSubject('')
                                        setDraftMessage('')
                                        setExpandedDeflectorFaqId(null)
                                        ;(
                                          document.getElementById(
                                            'support-form'
                                          ) as HTMLFormElement
                                        )?.reset()
                                        setTicketStatus({
                                          type: 'success',
                                          message:
                                            '✓ Glad that helped! Your draft ticket was cleared—no support ticket needed.',
                                        })
                                        if (myTickets.length > 0) {
                                          setIsComposingNewTicket(false)
                                        }
                                      }}
                                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                                    >
                                      ✓ This Solved My Issue (No Ticket Needed)
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDismissedDeflectorIds((prev) => [
                                          ...prev,
                                          faq.id,
                                        ])
                                      }
                                      className="text-[13px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
                                    >
                                      Not what I need · Dismiss
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                      Screenshots or File Attachments <span className="text-slate-500 font-normal">(Optional · Up to 3 files)</span>
                    </label>
                    {canUploadAttachments ? (
                      <input
                        type="file"
                        name="attachments"
                        multiple
                        accept="image/png,image/jpeg,image/webp,application/pdf,.txt"
                        className="w-full rounded-lg border border-dashed border-slate-700 bg-[#0b1220] text-slate-300 py-2.5 px-3.5 text-[13px] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[13px] file:font-semibold file:bg-sky-500/[0.15] file:text-sky-300 hover:file:bg-sky-500/25 cursor-pointer"
                      />
                    ) : (
                      <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber px-4 py-3 text-[13px] text-slate-300 flex items-start gap-2.5">
                        <span className="text-sm leading-none mt-0.5">🔒</span>
                        <div>
                          <span className="font-semibold text-amber-300 block mb-0.5">
                            File Attachments Locked (Paid &amp; ID-Verified Subscribers Only)
                          </span>
                          <span className="text-slate-300 leading-relaxed">
                            For platform security, file and screenshot uploads are restricted to ID-verified accounts on an active paid plan. You may still submit a plain-text bug report or feature request below.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* OPTION C: PAID WORKSPACE SUPPORT CONCIERGE (GROQ + LIVE RBAC DIAGNOSTICS) */}
                  {canUploadAttachments && userRole === 'employer' && conciergeResult && (
                    <div
                      data-workspace-concierge-panel="true"
                      className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald text-slate-100 p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="ss-pill-emerald">
                            Workspace Support Concierge
                          </span>
                          {conciergeResult.diagnostics && (
                            <span className="text-[13px] font-medium text-slate-300">
                              {conciergeResult.diagnostics.organizationName} · {conciergeResult.diagnostics.seatRoleLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-[13px] font-mono text-slate-400">
                          {conciergeResult.source === 'groq_120b' || conciergeResult.source === 'groq_20b'
                            ? 'Instant AI + Live Diagnostics'
                            : 'Live Workspace Diagnostics'}
                        </span>
                      </div>

                      {!conciergeResult.ok ? (
                        <p className="text-[14px] text-amber-300 font-medium">
                          {conciergeResult.error || 'Could not complete instant check. You can submit directly below.'}
                        </p>
                      ) : (
                        <>
                          {conciergeResult.diagnostics && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[13px]">
                              <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-3">
                                <span className="text-slate-400 block">Seat Role</span>
                                <span className="font-semibold text-white">
                                  {conciergeResult.diagnostics.seatRoleLabel}
                                </span>
                              </div>
                              <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-3">
                                <span className="text-slate-400 block">Domain Status</span>
                                <span className="font-semibold text-emerald-300">
                                  {conciergeResult.diagnostics.domainVerified ? 'Verified' : 'Pending'}
                                </span>
                              </div>
                              <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-3">
                                <span className="text-slate-400 block">Active Open Roles</span>
                                <span className="font-mono font-semibold text-white">
                                  {conciergeResult.diagnostics.activeOpenRolesCount}
                                </span>
                              </div>
                              {!conciergeResult.diagnostics.compensationMasked && (
                                <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-3">
                                  <span className="text-slate-400 block">ID Checks / Reserve</span>
                                  <span className="font-mono font-semibold text-sky-300">
                                    {conciergeResult.diagnostics.displayedChecksRemaining ?? 0} left · {conciergeResult.diagnostics.unallocatedReserveChecks ?? 0} reserve
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                          {conciergeResult.summary && (
                            <p className="text-[15px] font-medium text-white leading-relaxed">
                              {conciergeResult.summary}
                            </p>
                          )}

                          {conciergeResult.steps && conciergeResult.steps.length > 0 && (
                            <ol className="space-y-1.5 pl-4 list-decimal marker:text-emerald-400 text-[14px] text-slate-200 leading-relaxed">
                              {conciergeResult.steps.map((st, idx) => (
                                <li key={idx}>{st}</li>
                              ))}
                            </ol>
                          )}

                          {conciergeResult.actionLinks && conciergeResult.actionLinks.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {conciergeResult.actionLinks.map((lnk) => (
                                <Link
                                  key={lnk.href}
                                  href={lnk.href}
                                  className="px-3 py-1.5 rounded-lg bg-[#0f172a] hover:bg-slate-800 border border-slate-700 text-sky-300 text-[13px] font-semibold transition-colors"
                                >
                                  {lnk.label} →
                                </Link>
                              ))}
                            </div>
                          )}

                          {conciergeResult.matchedArticles && conciergeResult.matchedArticles.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-800">
                              <span className="text-[13px] font-semibold text-slate-400 block">
                                Matched Special Sauce Knowledge Base Articles
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {conciergeResult.matchedArticles.map((art) => (
                                  <div
                                    key={art.id}
                                    className="rounded-xl bg-[#0f172a] border border-slate-800 p-3.5 space-y-1"
                                  >
                                    <span className="text-[13px] font-semibold text-emerald-300 block">
                                      {art.audience_gate === 'paid_employer_ats' ? 'Employer ATS Manual' : art.category}
                                    </span>
                                    <div className="text-[14px] font-semibold text-white leading-snug">
                                      {art.question}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800">
                            <button
                              type="button"
                              data-concierge-solved-btn="true"
                              onClick={handleConciergeSolved}
                              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                            >
                              ✓ This Solved My Issue
                            </button>
                            <button
                              type="submit"
                              data-concierge-escalate-btn="true"
                              onClick={() => setConciergeBypassed(true)}
                              className="px-4 py-2 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                            >
                              Still Need US Human Support — Submit Ticket →
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    {canUploadAttachments && userRole === 'employer' && !conciergeResult?.ok && (
                      <button
                        type="button"
                        data-concierge-check-btn="true"
                        disabled={conciergeLoading || (draftSubject.trim().length + draftMessage.trim().length < 6)}
                        onClick={handleRunWorkspaceConcierge}
                        className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-6 py-3 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                      >
                        {conciergeLoading ? 'Checking Workspace & Knowledge Base...' : 'Check Instant Workspace Concierge →'}
                      </button>
                    )}
                    <SubmitButton
                      scrollToTopOnSuccess={false}
                      pendingText={canUploadAttachments ? 'Submitting Ticket...' : 'Submitting Feedback...'}
                      className="flex-1 rounded-lg bg-[#0077D4] hover:bg-sky-500 px-8 py-3 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                    >
                      {canUploadAttachments
                        ? conciergeResult?.ok
                          ? 'Still Need US Human Support — Submit Ticket →'
                          : 'Submit Support Ticket →'
                        : 'Submit Bug Report / Feedback →'}
                    </SubmitButton>
                  </div>
                </form>
              </div>
            ) : (
              <>
                {/* CONVERSATION PANE HEADER */}
                <div className="px-6 py-4 border-b border-slate-800 bg-[#0b1220] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <h2 className="text-base sm:text-lg font-semibold text-white truncate">
                      {activeTicket.subject}{' '}
                      <span className="text-sky-400 font-mono font-semibold">
                        #{activeTicket.id}
                      </span>
                    </h2>
                    {(() => {
                      const st = getCustomerStatusMeta(activeTicket)
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[13px] font-medium ${st.pillClasses}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${st.dotColor}`}
                          />
                          {st.label}
                        </span>
                      )
                    })()}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleRefreshTickets}
                      disabled={isRefreshingTickets}
                      title="Refresh Conversation"
                      className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0f172a] hover:bg-slate-800 text-[13px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {isRefreshingTickets ? '↻...' : '↻ Refresh'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsComposingNewTicket(true)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold cursor-pointer transition-colors"
                    >
                      + New Ticket
                    </button>
                  </div>
                </div>

                {/* MESSAGE BUBBLES STREAM */}
                <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[540px] bg-[#020617]/40">
                  {/* Prominent Resolved + CSAT Banner at Top of Stream when Ticket is Resolved */}
                  {(activeTicket.state === 'closed' ||
                    activeTicket.status === 'resolved' ||
                    editingCsatMap[activeTicket.id]) && (
                    <div className="p-5 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-emerald space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="ss-pill-emerald">
                            ✓ Resolved &amp; Closed
                          </span>
                          <h4 className="text-[15px] font-semibold text-white mt-1.5">
                            This support ticket has been marked as resolved. How was your support experience?
                          </h4>
                        </div>
                        {activeTicket.csat_score &&
                          !editingCsatMap[activeTicket.id] && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCsatMap((prev) => ({
                                  ...prev,
                                  [activeTicket.id]: true,
                                }))
                              }
                              className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 hover:underline cursor-pointer"
                            >
                              Update Rating
                            </button>
                          )}
                      </div>

                      {activeTicket.csat_score &&
                      !editingCsatMap[activeTicket.id] ? (
                        <div className="flex flex-wrap items-center gap-3 text-[14px]">
                          <span className="text-base text-amber-400 tracking-wider">
                            {'★'.repeat(activeTicket.csat_score)}
                            <span className="text-slate-600">
                              {'★'.repeat(5 - activeTicket.csat_score)}
                            </span>
                          </span>
                          <span className="font-mono font-semibold text-white">
                            {activeTicket.csat_score}/5 Stars Submitted
                          </span>
                          {activeTicket.csat_comment && (
                            <span className="text-slate-300 italic">
                              — &ldquo;{activeTicket.csat_comment}&rdquo;
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {[1, 2, 3, 4, 5].map((star) => {
                              const selectedScore =
                                csatRatingMap[activeTicket.id] ??
                                activeTicket.csat_score ??
                                0
                              const active = star <= selectedScore
                              return (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() =>
                                    setCsatRatingMap((prev) => ({
                                      ...prev,
                                      [activeTicket.id]: star,
                                    }))
                                  }
                                  className={`px-3.5 py-1.5 rounded-lg border text-[13px] font-mono font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                                    active
                                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                      : 'bg-[#0f172a] border-slate-700 text-slate-300 hover:border-amber-400/60'
                                  }`}
                                >
                                  <span>★</span>
                                  <span>{star}</span>
                                </button>
                              )
                            })}
                          </div>
                          <textarea
                            rows={2}
                            value={
                              csatCommentMap[activeTicket.id] ??
                              activeTicket.csat_comment ??
                              ''
                            }
                            onChange={(e) =>
                              setCsatCommentMap((prev) => ({
                                ...prev,
                                [activeTicket.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional: Add a comment about your support experience..."
                            className="w-full rounded-lg border border-slate-700 bg-[#0f172a] p-3 text-[15px] text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={
                                isSubmittingCsat ||
                                (csatRatingMap[activeTicket.id] ??
                                  activeTicket.csat_score ??
                                  0) < 1
                              }
                              onClick={() => handleSubmitCsat(activeTicket.id)}
                              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                            >
                              {isSubmittingCsat
                                ? 'Saving...'
                                : 'Submit Rating & Complete Ticket ★'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Initial Customer Request Bubble */}
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-[13px] font-semibold shrink-0 mt-0.5">
                      {userInitial}
                    </div>
                    <div className="space-y-1.5 max-w-[82%]">
                      <div className="flex items-center gap-2 text-[13px]">
                        <span className="font-semibold text-white">
                          {activeTicket.reporter_name || userName}
                        </span>
                        <span className="font-mono text-slate-400">
                          {formatMessageTime(activeTicket.created_at)}
                        </span>
                      </div>
                      <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 text-[15px] text-slate-200 space-y-2">
                        <div className="text-[13px] text-slate-400 space-y-0.5 pb-2 border-b border-slate-800">
                          <div>
                            From: {activeTicket.reporter_email || userEmail}
                          </div>
                          <div>Reply to: support@specialsauce.io</div>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {activeTicket.description}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Subsequent Thread Messages */}
                  {activeTicket.thread.map((msg) => {
                    const isSupport = msg.direction === 'outbound_reply'
                    if (isSupport) {
                      return (
                        <div
                          key={msg.id}
                          className="flex items-start justify-end gap-3.5"
                        >
                          <div className="space-y-1.5 max-w-[82%] flex flex-col items-end">
                            <div className="flex items-center gap-2 text-[13px]">
                              <span className="font-semibold text-white">
                                {msg.author || 'Special Sauce Support'}
                              </span>
                              <span className="font-mono text-slate-400">
                                {formatMessageTime(msg.created_at)}
                              </span>
                            </div>
                            <div className="p-4 rounded-xl bg-sky-500/[0.10] border border-sky-500/25 text-[15px] text-slate-100 whitespace-pre-wrap leading-relaxed">
                              {msg.text}
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-full bg-[#0077D4] text-white flex items-center justify-center text-[13px] font-semibold shrink-0 mt-0.5">
                            SS
                          </div>
                        </div>
                      )
                    }

                    return (
                      <div key={msg.id} className="flex items-start gap-3.5">
                        <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-[13px] font-semibold shrink-0 mt-0.5">
                          {userInitial}
                        </div>
                        <div className="space-y-1.5 max-w-[82%]">
                          <div className="flex items-center gap-2 text-[13px]">
                            <span className="font-semibold text-white">
                              {activeTicket.reporter_name || userName}
                            </span>
                            <span className="font-mono text-slate-400">
                              {formatMessageTime(msg.created_at)}
                            </span>
                          </div>
                          <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 text-[15px] text-slate-200 whitespace-pre-wrap leading-relaxed">
                            {msg.text}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* DOCKED BOTTOM COMPOSER */}
                <div className="p-4 sm:p-5 border-t border-slate-800 bg-[#0b1220] space-y-2.5">
                  {replyFeedback &&
                    replyFeedback.ticketId === activeTicket.id && (
                      <div
                        className={`p-3 rounded-lg text-[13px] font-medium border ${
                          replyFeedback.type === 'error'
                            ? 'bg-rose-500/[0.12] text-rose-200 border-rose-500/30'
                            : 'bg-emerald-500/[0.12] text-emerald-200 border-emerald-500/30'
                        }`}
                      >
                        {replyFeedback.message}
                      </div>
                    )}

                  <div className="rounded-xl border border-slate-700 bg-[#0f172a] p-3.5 space-y-2.5">
                    <div className="text-[13px] text-slate-400 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                      <span>
                        To: support@specialsauce.io · From:{' '}
                        {activeTicket.reporter_email || userEmail}
                      </span>
                      <span className="font-mono text-slate-300">
                        Subject: [{activeTicket.id}] Re: {activeTicket.subject}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={replyTextMap[activeTicket.id] || ''}
                      onChange={(e) =>
                        setReplyTextMap((prev) => ({
                          ...prev,
                          [activeTicket.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        activeTicket.state === 'closed' ||
                        activeTicket.status === 'resolved'
                          ? `Reply to reopen #${activeTicket.id}...`
                          : `Write a message to Special Sauce Support...`
                      }
                      className="w-full text-[15px] text-white placeholder:text-slate-500 bg-transparent focus:outline-none resize-none"
                    />
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCsatMap((prev) => ({
                            ...prev,
                            [activeTicket.id]: !prev[activeTicket.id],
                          }))
                        }
                        className="text-[13px] font-medium text-slate-400 hover:text-sky-300 cursor-pointer transition-colors"
                      >
                        ★ Rate Support Experience
                      </button>
                      <button
                        type="button"
                        disabled={
                          isSendingReply ||
                          !(replyTextMap[activeTicket.id] || '').trim()
                        }
                        onClick={() => handleSendInAppReply(activeTicket.id)}
                        className="px-4 py-2 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSendingReply ? 'Sending...' : 'Send Reply →'}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT 4 COLUMNS: STRUCTURED INSPECTOR SIDEBAR */}
          <div className="lg:col-span-4 bg-[#0b1220] divide-y divide-slate-800">
            {!canUploadAttachments && (
              <div className="p-6 space-y-4 bg-[#0f172a] ss-rail-sky">
                <span className="ss-pill-sky">
                  Verified Professional ($0/mo) · 1-Way Stream
                </span>
                <h3 className="text-[15px] font-semibold text-white">
                  Need 1-on-1 Human Support?
                </h3>
                <p className="text-[14px] text-slate-300 leading-relaxed">
                  Verified Professional ($0/mo) accounts include self-service FAQs and 1-way bug or feature reporting to our product team. Active monthly Employer Workspaces include live 2-way support tickets and file attachments.
                </p>
                <Link
                  href={userRole === 'employer' ? '/dashboard/employer/membership' : '/dashboard/membership'}
                  className="inline-flex w-full items-center justify-center px-4 py-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors"
                >
                  View Plans &amp; Membership →
                </Link>
              </div>
            )}
            {/* Reporter Identity Header */}
            <div className="p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-[14px] font-semibold shrink-0">
                  {userInitial}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-white truncate">
                    {activeTicket?.reporter_name || userName}
                  </div>
                  <div className="text-[13px] text-slate-400 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                    <span className="truncate">
                      {userEmail || 'Online now'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 1: Ticket info */}
            {activeTicket && (
              <div className="p-5 space-y-3">
                <button
                  type="button"
                  onClick={() => setOpenTicketInfo((prev) => !prev)}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-white">
                    Ticket info
                  </span>
                  <span className="text-[13px] text-slate-400">
                    {openTicketInfo ? '⌃' : '⌄'}
                  </span>
                </button>

                {openTicketInfo && (
                  <div className="space-y-2.5 pt-1 text-[13px]">
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Ticket ID</span>
                      <span className="font-mono font-semibold text-sky-300">
                        {activeTicket.id}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Creation date</span>
                      <span className="font-mono text-slate-200">
                        {formatShortDate(activeTicket.created_at)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Last message</span>
                      <span className="font-mono text-slate-200">
                        {formatShortDate(activeTicket.updated_at)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Status</span>
                      <div>
                        {(() => {
                          const st = getCustomerStatusMeta(activeTicket)
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[13px] font-medium ${st.pillClasses}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${st.dotColor}`}
                              />
                              {st.label}
                            </span>
                          )
                        })()}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Priority</span>
                      <div>
                        {(() => {
                          const pr = getPriorityDisplay(activeTicket.priority)
                          return (
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                              <span className={`font-semibold ${pr.color}`}>
                                {pr.icon}
                              </span>
                              {pr.label}
                            </span>
                          )
                        })()}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Source</span>
                      <span className="text-slate-200">
                        Support Portal
                      </span>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Rating</span>
                      <div>
                        {activeTicket.csat_score ? (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCsatMap((prev) => ({
                                ...prev,
                                [activeTicket.id]: true,
                              }))
                            }
                            className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline cursor-pointer"
                          >
                            <span className="font-mono">
                              {activeTicket.csat_score >= 4
                                ? 'Good'
                                : activeTicket.csat_score === 3
                                ? 'Neutral'
                                : 'Rated'}{' '}
                              ({activeTicket.csat_score}/5 ★)
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCsatMap((prev) => ({
                                ...prev,
                                [activeTicket.id]: true,
                              }))
                            }
                            className="text-sky-400 font-semibold hover:underline cursor-pointer"
                          >
                            + Rate experience
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Section 2: Assignment */}
            {activeTicket && (
              <div className="p-5 space-y-3">
                <button
                  type="button"
                  onClick={() => setOpenAssignment((prev) => !prev)}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-white">
                    Assignment
                  </span>
                  <span className="text-[13px] text-slate-400">
                    {openAssignment ? '⌃' : '⌄'}
                  </span>
                </button>

                {openAssignment && (
                  <div className="space-y-2.5 pt-1 text-[13px]">
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Team</span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                        <span className="w-5 h-5 rounded bg-[#0077D4] text-white text-[13px] font-semibold inline-flex items-center justify-center">
                          S
                        </span>
                        Support
                      </span>
                    </div>
                    <div className="grid grid-cols-2 items-center">
                      <span className="text-slate-400">Teammate</span>
                      <span className="text-slate-200 truncate">
                        {activeTicket.owned_by &&
                        activeTicket.owned_by !== 'Unassigned'
                          ? activeTicket.owned_by.replace(/\s*\(.*\)/, '')
                          : 'Special Sauce Support'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Section 3: Ticket tags */}
            {activeTicket && (
              <div className="p-5 space-y-3">
                <button
                  type="button"
                  onClick={() => setOpenTags((prev) => !prev)}
                  className="w-full flex items-center justify-between text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-white">
                    Ticket tags
                  </span>
                  <span className="text-[13px] text-slate-400">
                    {openTags ? '⌃' : '⌄'}
                  </span>
                </button>

                {openTags && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="ss-pill-slate">
                      {activeTicket.category
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '')}
                    </span>
                    <span className="ss-pill-slate">
                      {activeTicket.platform_area
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '')}
                    </span>
                    {activeTicket.related_ref_id && (
                      <span className="ss-pill-sky font-mono">
                        {activeTicket.related_ref_id}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Section 4: Recent conversations (Ticket Switcher) */}
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setOpenRecentList((prev) => !prev)}
                  className="flex items-center gap-2 text-left cursor-pointer"
                >
                  <span className="text-[13px] font-semibold text-white">
                    Recent conversations (<span className="font-mono">{myTickets.length}</span>)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsComposingNewTicket(true)}
                  className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 hover:underline cursor-pointer"
                >
                  + New
                </button>
              </div>

              {openRecentList && (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {myTickets.map((t) => {
                    const isSelected =
                      !isComposingNewTicket && activeTicket?.id === t.id
                    const st = getCustomerStatusMeta(t)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => selectTicket(t.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                          isSelected
                            ? 'bg-[#0f172a] border-sky-500/60 ss-rail-sky'
                            : 'bg-[#0f172a]/70 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${st.dotColor}`}
                            />
                            <span className="font-mono text-[13px] font-semibold text-sky-300">
                              #{t.id}
                            </span>
                            <span className="font-mono text-[13px] text-slate-400">
                              {formatShortDate(t.updated_at)}
                            </span>
                          </div>
                          <div className="text-[14px] font-medium text-white truncate mt-0.5">
                            {t.subject}
                          </div>
                        </div>
                        {t.csat_score && (
                          <span className="font-mono text-[13px] font-semibold text-amber-300 shrink-0">
                            {t.csat_score}★
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: SEARCHABLE FAQS & KNOWLEDGE BASE */}
      {activeTab === 'kb' && (
        <div className="p-6 md:p-8 space-y-6 bg-[#020617]/40">
          {/* Top Shortcut Banner to /dashboard/how-it-works + 1-Click Copy Team Brief */}
          <div className="p-5 sm:p-6 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-sky flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1 max-w-3xl">
              <span className="text-[13px] font-semibold text-sky-400 block">
                Step-by-Step Visual Walkthrough
              </span>
              <h3 className="text-lg font-semibold text-white">
                Explore the Interactive 5-Step Professional &amp; Employer Workflows
              </h3>
              <p className="text-[14px] text-slate-300 leading-relaxed">
                Our full visual walkthrough is available anytime in the interactive Platform Workflows guide—or copy a plain-text team briefing sheet below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyGuide(userRole === 'employer' ? 'employer' : 'candidate')}
                className={`px-4 py-2.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer border ${
                  copiedGuideId
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-[#0f172a] hover:bg-slate-800 text-slate-200 border-slate-700'
                }`}
              >
                {copiedGuideId ? '✓ Copied Quick-Start Brief' : 'Copy Quick-Start Brief'}
              </button>
              <Link
                href="/dashboard/how-it-works"
                className="px-4 py-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors"
              >
                How It Works →
              </Link>
            </div>
          </div>

          {/* Phase 2: $0/mo Employer Practice Mode 1-Way Feedback Stream + Structured Verification & Billing Blocker Intake (Tab 5 Safe) */}
          {!canUploadAttachments && !isProfessionalFeedbackDesk && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left Card: 1-Way Feedback Stream */}
              <div
                data-one-way-feedback-card="true"
                className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5 sm:p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <span className="ss-pill-sky">
                    $0/mo Tier · 1-Way Feedback Stream
                  </span>
                  <h3 className="text-base sm:text-lg font-semibold text-white">
                    General Questions, Bug Reports &amp; Feature Ideas
                  </h3>
                  <p className="text-[14px] text-slate-300 leading-relaxed">
                    {userRole === 'employer'
                      ? 'Free test-drive ($0/mo) workspaces include our full Knowledge Base and 1-way product feedback directly to our engineering team. Activate an Employer Workspace ($99/mo) for 2-way human support across all team seats.'
                      : 'Verified Professional ($0/mo) accounts include our full Knowledge Base and 1-way product feedback directly to our engineering team. Live 2-way support threads are included with active paid monthly plans.'}
                  </p>
                </div>

                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setOneWayOpen((prev) => !prev)}
                      className="px-4 py-2 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                    >
                      {oneWayOpen ? 'Hide 1-Way Feedback Form' : 'Send 1-Way Feedback'}
                    </button>
                    <Link
                      href={userRole === 'employer' ? '/dashboard/employer/membership' : '/dashboard/membership'}
                      className="px-4 py-2 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-slate-200 text-[13px] font-semibold transition-colors"
                    >
                      View Plans &amp; Membership →
                    </Link>
                  </div>

                  {oneWayResult && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
                        oneWayResult.type === 'error'
                          ? 'border-rose-500/30 bg-rose-500/[0.12] text-rose-200'
                          : 'border-emerald-500/30 bg-emerald-500/[0.12] text-emerald-200'
                      }`}
                    >
                      {oneWayResult.message}
                    </div>
                  )}

                  {oneWayOpen && (
                    <form onSubmit={handleOneWayFeedbackSubmit} className="space-y-3 pt-3 border-t border-slate-800">
                      <select
                        value={oneWayCategory}
                        onChange={(e) => setOneWayCategory(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none"
                      >
                        <option value="Technical Issue / Bug Report">Technical Issue / Bug Report</option>
                        <option value="Feature Request / Documentation Feedback">Feature Request / Documentation Feedback</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={oneWaySubject}
                        onChange={(e) => setOneWaySubject(e.target.value)}
                        placeholder="Short subject for your feedback or bug report..."
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none"
                      />
                      <textarea
                        rows={3}
                        required
                        value={oneWayMessage}
                        onChange={(e) => setOneWayMessage(e.target.value)}
                        placeholder="Share what happened or what we can improve..."
                        className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={oneWaySubmitting}
                        className="w-full rounded-lg bg-[#0077D4] hover:bg-sky-500 disabled:opacity-50 px-4 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                      >
                        {oneWaySubmitting ? 'Submitting...' : 'Submit 1-Way Feedback →'}
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {/* Right Card: Structured Verification & Billing Blocker Intake */}
              <div
                data-account-blocker-card="true"
                className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-5 sm:p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <span className="ss-pill-amber">
                    Account &amp; Checkout Escalation
                  </span>
                  <h3 className="text-base sm:text-lg font-semibold text-white">
                    Report a Verification or Billing Blocker
                  </h3>
                  <p className="text-[14px] text-slate-300 leading-relaxed">
                    Stuck on Government ID verification, company domain/EIN checks, checkout, or resume upload? Review the quick fix for your issue and escalate directly to Ops if you are still blocked.
                  </p>
                </div>

                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    data-blocker-toggle-btn="true"
                    onClick={() => setBlockerOpen((prev) => !prev)}
                    className="px-4 py-2 rounded-lg border border-amber-500/40 bg-amber-500/[0.12] hover:bg-amber-500/20 text-amber-300 text-[13px] font-semibold transition-colors cursor-pointer"
                  >
                    {blockerOpen ? 'Hide Blocker Troubleshooter' : 'Report a Verification or Billing Blocker →'}
                  </button>

                  {blockerResult && (
                    <div
                      data-blocker-ticket-confirmation={blockerResult.type === 'success' ? 'true' : undefined}
                      className={`rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
                        blockerResult.type === 'error'
                          ? 'border-rose-500/30 bg-rose-500/[0.12] text-rose-200'
                          : 'border-emerald-500/30 bg-emerald-500/[0.12] text-emerald-200'
                      }`}
                    >
                      {blockerResult.message}
                    </div>
                  )}

                  {blockerOpen && (
                    <form onSubmit={handleBlockerSubmit} className="space-y-3.5 pt-3 border-t border-slate-800">
                      <div>
                        <label
                          htmlFor="account-blocker-type"
                          className="block text-[13px] font-semibold text-slate-300 mb-1.5"
                        >
                          Select Blocker Type
                        </label>
                        <select
                          id="account-blocker-type"
                          data-blocker-type-select="true"
                          value={blockerType}
                          onChange={(e) => {
                            setBlockerType(e.target.value)
                            setBlockerDeflectionChecked(false)
                            setBlockerResult(null)
                          }}
                          className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white px-3.5 py-2.5 text-[15px] focus:border-amber-400 focus:outline-none"
                        >
                          <option value="government_id_check">Government ID Check (Stripe Identity)</option>
                          <option value="business_domain_ein">Business Domain or EIN Verification</option>
                          <option value="plan_upgrade_checkout">Plan Upgrade or Checkout Issue</option>
                          <option value="resume_upload_application">Resume Upload or Application Blocker</option>
                        </select>
                      </div>

                      {/* Pre-Submit Self-Help Deflection Tips */}
                      <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 space-y-2.5">
                        <p className="text-[13px] font-semibold text-sky-300">
                          Quick Fixes to Try First — {BLOCKER_DEFLECTION_GUIDES[blockerType]?.label}
                        </p>
                        <ul className="space-y-1.5 pl-4 list-disc marker:text-emerald-400 text-[14px] text-slate-300 leading-relaxed">
                          {(BLOCKER_DEFLECTION_GUIDES[blockerType]?.tips || []).map((tip, idx) => (
                            <li key={idx}>{tip}</li>
                          ))}
                        </ul>
                        {freeDiagLoading ? (
                          <p className="text-[13px] text-sky-300 font-medium pt-1">
                            Checking your live workspace status...
                          </p>
                        ) : (
                          <>
                            {freeDiagHints.length > 0 && (
                              <div className="rounded-lg border border-slate-800 bg-[#0f172a] ss-rail-sky p-3 space-y-1 text-[13px] text-sky-200">
                                <span className="font-semibold text-sky-300 block">
                                  Live Account Check
                                </span>
                                {freeDiagHints.map((h, i) => (
                                  <p key={i} className="leading-relaxed">{h}</p>
                                ))}
                              </div>
                            )}
                            {freeDiagArticles.length > 0 && (
                              <div className="space-y-2 pt-1">
                                <span className="text-[13px] font-semibold text-slate-400 block">
                                  Related Knowledge Base Guides
                                </span>
                                {freeDiagArticles.map((art) => (
                                  <div
                                    key={art.id}
                                    className="rounded-lg border border-slate-800 bg-[#0f172a] p-3 text-[13px] text-slate-300 space-y-1"
                                  >
                                    <div className="font-semibold text-white">{art.question}</div>
                                    <p className="line-clamp-3 leading-relaxed">{art.answer}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                        <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                          <button
                            type="button"
                            data-blocker-solved-btn="true"
                            onClick={() => {
                              logSupportDeflectionTelemetryAction({
                                outcome: 'deflected',
                                surface: 'free_account_desk',
                                articleIds: freeDiagArticles.map((a) => a.id),
                                platformArea: BLOCKER_DEFLECTION_GUIDES[blockerType]?.label || 'Other / General Platform',
                              }).catch(() => {})
                              setBlockerOpen(false)
                              setBlockerDeflectionChecked(false)
                              setBlockerSummary('')
                              setBlockerDetail('')
                              setBlockerResult({
                                type: 'success',
                                message: '✓ Glad those steps resolved your issue! No blocker ticket needed.',
                              })
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-500/[0.12] hover:bg-emerald-500/20 text-[13px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                          >
                            ✓ This Solved My Issue
                          </button>
                          <label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              data-blocker-deflection-checkbox="true"
                              checked={blockerDeflectionChecked}
                              onChange={(e) => setBlockerDeflectionChecked(e.target.checked)}
                              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#020617] text-emerald-500 focus:ring-emerald-500"
                            />
                            <span className="text-[13px] font-semibold text-white">
                              I tried these steps and I am still blocked
                            </span>
                          </label>
                        </div>
                      </div>

                      {blockerDeflectionChecked && (
                        <div className="space-y-3">
                          <div>
                            <label
                              htmlFor="account-blocker-summary"
                              className="block text-[13px] font-semibold text-slate-300 mb-1"
                            >
                              Short Summary <span className="text-emerald-400">*</span>
                            </label>
                            <input
                              id="account-blocker-summary"
                              data-blocker-summary-input="true"
                              type="text"
                              required
                              maxLength={140}
                              value={blockerSummary}
                              onChange={(e) => setBlockerSummary(e.target.value)}
                              placeholder="e.g. Stripe Identity camera fails on Safari mobile"
                              className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-emerald-400 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="account-blocker-detail"
                              className="block text-[13px] font-semibold text-slate-300 mb-1"
                            >
                              Error Message or Step <span className="text-slate-500">(Optional)</span>
                            </label>
                            <textarea
                              id="account-blocker-detail"
                              data-blocker-detail-input="true"
                              rows={3}
                              maxLength={1200}
                              value={blockerDetail}
                              onChange={(e) => setBlockerDetail(e.target.value)}
                              placeholder="Paste any error text or describe the step where you got stuck..."
                              className="w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 px-3.5 py-2.5 text-[15px] focus:border-emerald-400 focus:outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            data-blocker-submit-btn="true"
                            disabled={blockerSubmitting}
                            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
                          >
                            {blockerSubmitting ? 'Logging Blocker Report...' : 'Submit Account / Checkout Blocker →'}
                          </button>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Read-Only Historical Tickets Archive for $0/mo Employer Accounts With Prior Paid Tickets */}
          {!canUploadAttachments && !isProfessionalFeedbackDesk && historicalTickets.length > 0 && (
            <div
              data-historical-tickets-readonly="true"
              className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="ss-pill-slate">
                    Read-Only Archive
                  </span>
                  <h3 className="text-base font-semibold text-white mt-1.5">
                    Previous Support Tickets ({historicalTickets.length})
                  </h3>
                </div>
                <span className="text-[13px] text-slate-400">
                  Replies require an active paid plan
                </span>
              </div>
              <div className="divide-y divide-slate-800/80 border-t border-slate-800">
                {historicalTickets.slice(0, 10).map((t) => (
                  <div
                    key={t.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-2 text-[14px]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-sky-300 mr-2">#{t.id}</span>
                      <span className="font-medium text-white">{t.subject}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[13px] text-slate-400">
                      <span className="capitalize">{t.state === 'closed' ? 'Resolved' : t.status.replace(/_/g, ' ')}</span>
                      <span>·</span>
                      <span className="font-mono">{formatShortDate(t.updated_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Locked Callout: 8-Chapter Employer ATS Operations Manual (Practice Mode Employers Only) */}
          {userRole === 'employer' && !canUploadAttachments && (
            <div
              data-practice-ats-manual-callout="true"
              className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <span className="ss-pill-amber">
                  Locked in Free Test-Drive ($0/mo)
                </span>
                <h3 className="text-base sm:text-lg font-semibold text-white">
                  8-Chapter Employer ATS Operations Manual
                </h3>
                <p className="text-[14px] text-slate-300 leading-relaxed max-w-3xl">
                  Activate your Employer Workspace ($99/mo) to unlock the complete 8-chapter ATS Operations Manual (4-Role Team Seats Matrix, Active Role Capacity Strip, Careers Portals, Kanban Dossiers, W-2/1099 Offers &amp; Ready-for-Payroll Exports, and Reporting Studio) plus 2-Way U.S. Human Support &amp; Workspace Concierge across all team seats.
                </p>
              </div>
              <Link
                href="/dashboard/employer/membership"
                className="shrink-0 inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[14px] font-semibold transition-colors"
              >
                Activate Employer Workspace ($99/mo) →
              </Link>
            </div>
          )}

          {/* Recessed Search & Role Filter Bar */}
          <div className="flex flex-col md:flex-row gap-3 rounded-xl border border-slate-800 bg-[#0b1220] p-3">
            <div className="relative flex-1 flex items-center gap-2">
              <input
                type="text"
                placeholder={
                  faqRoleFilter === 'glossary'
                    ? 'Search Glossary terms (e.g. ATS, TrueFit, Pay Masking, Payroll Packet)...'
                    : 'Search FAQs (e.g. TrueFit, ATS Role Links, shortlist, W-2, Stripe)...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-700 bg-[#0f172a] focus:border-sky-500 focus:outline-none text-[15px] text-white placeholder:text-slate-500 transition-colors"
              />
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="shrink-0 px-3.5 py-2.5 rounded-lg border border-slate-700 bg-[#0f172a] hover:bg-slate-800 text-[13px] font-semibold text-slate-200 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div
              data-ss-segmented="true"
              className="inline-flex flex-wrap gap-1 rounded-lg bg-[#0f172a] p-1 border border-slate-800 shrink-0"
            >
              <button
                type="button"
                onClick={() => setFaqRoleFilter('all')}
                className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                  faqRoleFilter === 'all'
                    ? 'bg-[#0077D4] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All FAQs
              </button>
              {userRole !== 'candidate' && (
                <button
                  type="button"
                  onClick={() => setFaqRoleFilter('employer')}
                  className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                    faqRoleFilter === 'employer'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Employer FAQs
                </button>
              )}
              {userRole !== 'employer' && (
                <button
                  type="button"
                  onClick={() => setFaqRoleFilter('candidate')}
                  className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                    faqRoleFilter === 'candidate'
                      ? 'bg-[#0077D4] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Professional FAQs
                </button>
              )}
              <button
                type="button"
                onClick={() => setFaqRoleFilter('glossary')}
                className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                  faqRoleFilter === 'glossary'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Glossary
              </button>
            </div>
          </div>

          {faqRoleFilter === 'glossary' ? (
            <div className="space-y-4">
              {(() => {
                const q = searchQuery.trim().toLowerCase()
                const allowedFaqMap = new Map(faqs.map((f) => [f.id, f]))
                const matchingTerms = GLOSSARY_ENTRIES.filter((entry) => {
                  if (!q) return true
                  return (
                    entry.term.toLowerCase().includes(q) ||
                    entry.shortLabel.toLowerCase().includes(q) ||
                    entry.shortDefinition.toLowerCase().includes(q) ||
                    entry.fullExplanation.toLowerCase().includes(q) ||
                    entry.category.toLowerCase().includes(q)
                  )
                })
                if (matchingTerms.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-800 bg-[#0f172a] text-center py-10 px-6 text-slate-400 text-[15px]">
                      No glossary terms matched &ldquo;{searchQuery}&rdquo;.
                    </div>
                  )
                }
                return matchingTerms.map((entry) => {
                  const relatedArticles = entry.relatedFaqIds
                    .map((id) => allowedFaqMap.get(id))
                    .filter(Boolean) as FAQ[]
                  return (
                    <div
                      key={entry.slug}
                      className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[16px] sm:text-[17px] font-bold text-white">
                          {entry.term}
                        </h3>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          {entry.category}
                        </span>
                      </div>
                      <p className="text-[14px] text-slate-200 leading-relaxed">
                        {entry.shortDefinition}
                      </p>
                      <p className="text-[13px] text-slate-400 leading-relaxed">
                        {entry.fullExplanation}
                      </p>
                      {relatedArticles.length > 0 && (
                        <div className="pt-3 mt-2 border-t border-slate-800/80 space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Related Knowledge Base Guides
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {relatedArticles.map((art) => (
                              <button
                                key={art.id}
                                type="button"
                                onClick={() => {
                                  setFaqRoleFilter('all')
                                  setSearchQuery(art.question.slice(0, 48))
                                  toggleKbFaq(art.id)
                                }}
                                className="text-left rounded-lg border border-slate-800 bg-[#0b1220] hover:border-sky-500/50 px-3 py-1.5 text-[12px] font-semibold text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
                              >
                                {art.question} →
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              })()}
            </div>
          ) : Object.keys(groupedFaqs).length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] text-center py-12 px-6 text-slate-300 text-[15px]">
              No articles found matching &ldquo;{searchQuery}&rdquo;.
              <br />
              {canUploadAttachments ? (
                <button
                  type="button"
                  onClick={() => {
                    switchTab('ticket')
                    setIsComposingNewTicket(true)
                  }}
                  className="text-sky-400 font-semibold hover:underline mt-2 cursor-pointer"
                >
                  Submit a support ticket instead →
                </button>
              ) : isProfessionalFeedbackDesk ? (
                <button
                  type="button"
                  onClick={() => switchTab('ticket')}
                  className="text-sky-400 font-semibold hover:underline mt-2 cursor-pointer"
                >
                  Open Feedback &amp; Blocker Support →
                </button>
              ) : (
                <Link
                  href="/dashboard/employer/membership"
                  className="inline-block text-sky-400 font-semibold hover:underline mt-2"
                >
                  Activate an Employer Workspace for 2-way human support (or use Send Feedback above) →
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(groupedFaqs).map(([category, items]) => {
                const isAtsManualGroup = items.some((f) => f.audience_gate === 'paid_employer_ats')
                return (
                  <div key={category} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <h3
                        className={`text-[13px] font-semibold uppercase tracking-wider ${
                          isAtsManualGroup ? 'text-emerald-400' : 'text-sky-400'
                        }`}
                      >
                        {category}
                      </h3>
                      <span className="font-mono text-[13px] text-slate-500">
                        {items.length} {items.length === 1 ? 'guide' : 'guides'}
                      </span>
                    </div>
                    <div
                      className={`rounded-xl border border-slate-800 bg-[#0f172a] divide-y divide-slate-800/80 overflow-hidden ${
                        isAtsManualGroup ? 'ss-rail-emerald' : ''
                      }`}
                    >
                      {items.map((faq) => {
                        const isExpanded = expandedFaqId === faq.id
                        const atsMatch = /^ats(\d+)$/i.exec(faq.id)
                        const atsCode = atsMatch ? `ATS-${atsMatch[1].padStart(2, '0')}` : null
                        return (
                          <div
                            key={faq.id}
                            ref={registerKbFaqPanelRef(faq.id)}
                            data-open={isExpanded ? 'true' : 'false'}
                            className="scroll-mt-36"
                          >
                            <button
                              type="button"
                              ref={registerKbFaqHeaderRef(faq.id)}
                              data-ss-faq-trigger="true"
                              aria-expanded={isExpanded}
                              onClick={() => toggleKbFaq(faq.id)}
                              className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-800/40 focus:outline-none cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {atsCode && (
                                  <span className="ss-pill-emerald font-mono shrink-0">
                                    {atsCode}
                                  </span>
                                )}
                                <span className="font-semibold text-white text-[15px] leading-snug">
                                  {faq.question}
                                </span>
                              </div>
                              <span className="text-slate-400 font-semibold text-[13px] shrink-0">
                                {isExpanded ? 'Hide ▲' : 'View ▼'}
                              </span>
                            </button>
                            {isExpanded && (
                              <div className="px-5 pb-5 text-[15px] text-slate-200 leading-relaxed bg-[#0b1220] border-t border-slate-800 pt-4 space-y-4">
                                <KbVisualAid
                                  faqId={faq.id}
                                  category={faq.category}
                                  answer={faq.answer}
                                  sections={faq.sections}
                                />
                                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                                  <span className="text-slate-400 font-medium">
                                    Was this article helpful?
                                  </span>
                                  {kbVoteMap[faq.id] ? (
                                    <span className="text-emerald-300 font-semibold">
                                      ✓ Feedback recorded ({kbVoteMap[faq.id] === 'yes' ? 'Helpful' : 'Noted — we will review this guide'})
                                    </span>
                                  ) : (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        data-kb-vote-yes={faq.id}
                                        onClick={() => handleKbArticleVote(faq, 'yes')}
                                        className="px-3 py-1 rounded-lg border border-slate-700 bg-[#0f172a] hover:border-emerald-500/50 hover:text-emerald-300 text-slate-200 font-semibold transition-colors cursor-pointer"
                                      >
                                        Yes
                                      </button>
                                      <button
                                        type="button"
                                        data-kb-vote-no={faq.id}
                                        onClick={() => handleKbArticleVote(faq, 'no')}
                                        className="px-3 py-1 rounded-lg border border-slate-700 bg-[#0f172a] hover:border-rose-500/50 hover:text-rose-300 text-slate-200 font-semibold transition-colors cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 2-STAGE VAULT & STRIPE */}
      {activeTab === 'security' && (
        <div className="p-6 md:p-8 space-y-6">
          <div className="p-5 sm:p-6 rounded-xl bg-[#0f172a] text-white border border-slate-800 ss-rail-emerald space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <span className="ss-pill-emerald w-fit">
                {securityTechMode === "standard"
                  ? "Stripe Payment Protection · Stripe ID Verification · Private Resume Vault"
                  : "PCI-DSS Level 1 · AES-256 & TLS 1.3 · RLS Technical Architecture"}
              </span>
              <div
                data-ss-segmented="true"
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0b1220] border border-slate-800 w-full sm:w-auto"
              >
                <button
                  type="button"
                  onClick={() => setSecurityTechMode("standard")}
                  className={
                    "flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer " +
                    (securityTechMode === "standard"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white")
                  }
                >
                  Standard Overview
                </button>
                <button
                  type="button"
                  onClick={() => setSecurityTechMode("technical")}
                  className={
                    "flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer " +
                    (securityTechMode === "technical"
                      ? "bg-[#0077D4] text-white"
                      : "text-slate-400 hover:text-white")
                  }
                >
                  Technical Specs &amp; Cryptography
                </button>
              </div>
            </div>
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-white">
              {activeSecurityData.title}
            </h2>
            <p className="text-[15px] text-slate-300 max-w-4xl leading-relaxed">
              {activeSecurityData.subtitle}
            </p>
          </div>

          {/* Interactive Segmented Toggle: Stripe Vault (S) vs Special Sauce Vault (SS) */}
          <div
            data-ss-segmented="true"
            className="bg-[#0b1220] p-2 rounded-xl border border-slate-800"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSecurityVaultTab('stripe')}
                className={`flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
                  securityVaultTab === 'stripe'
                    ? 'bg-[#0077D4] text-white'
                    : 'bg-[#0f172a] text-slate-300 hover:text-white'
                }`}
              >
                <span
                  data-ss-vault-badge={securityVaultTab === 'stripe' ? 'active' : 'inactive'}
                  className={`w-6 h-6 rounded flex items-center justify-center text-[13px] font-mono font-semibold ${
                    securityVaultTab === 'stripe'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-800 text-slate-200 border border-slate-700'
                  }`}
                >
                  S
                </span>
                <span>Stored Exclusively in Stripe (3 Pillars)</span>
              </button>

              <button
                type="button"
                onClick={() => setSecurityVaultTab('platform')}
                className={`flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
                  securityVaultTab === 'platform'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0f172a] text-slate-300 hover:text-white'
                }`}
              >
                <span
                  data-ss-vault-badge={securityVaultTab === 'platform' ? 'active' : 'inactive'}
                  className={`w-6 h-6 rounded flex items-center justify-center text-[13px] font-mono font-semibold ${
                    securityVaultTab === 'platform'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-800 text-slate-200 border border-slate-700'
                  }`}
                >
                  SS
                </span>
                <span>Protected by Special Sauce (4 Pillars)</span>
              </button>
            </div>
          </div>

          {/* Active Vault Section */}
          {securityVaultTab === 'stripe' ? (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-3.5 border-b border-slate-800 pb-4">
                <div className="w-10 h-10 rounded-lg bg-[#0077D4] text-white flex items-center justify-center shrink-0 font-mono font-semibold text-[15px]">
                  S
                </div>
                <div>
                  <span className="text-[13px] font-semibold text-sky-400 block">
                    Zero Platform Access · Vaulted by Stripe
                  </span>
                  <h3 className="text-base sm:text-lg font-semibold text-white mt-0.5">
                    Stored Exclusively in Stripe
                  </h3>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {activeSecurityData.stripeVaultItems.map((item, i) => (
                  <div
                    key={i}
                    className="bg-[#0b1220] p-5 rounded-xl border border-slate-800 ss-rail-sky space-y-2.5"
                  >
                    <span className="ss-pill-sky font-mono">
                      Stripe Pillar 0{i + 1}
                    </span>
                    <h4 className="text-[15px] font-semibold text-white leading-snug">
                      {item.title}
                    </h4>
                    <p className="text-[14px] text-slate-300 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-3.5 border-b border-slate-800 pb-4">
                <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 font-mono font-semibold text-[15px]">
                  SS
                </div>
                <div>
                  <span className="text-[13px] font-semibold text-emerald-400 block">
                    Row-Level Security (RLS) &amp; Encrypted Data Vault
                  </span>
                  <h3 className="text-base sm:text-lg font-semibold text-white mt-0.5">
                    Protected by Special Sauce
                  </h3>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeSecurityData.platformStoredItems.map((item, i) => (
                  <div
                    key={i}
                    className="bg-[#0b1220] p-5 rounded-xl border border-slate-800 ss-rail-emerald space-y-2.5"
                  >
                    <span className="ss-pill-emerald font-mono">
                      Special Sauce Pillar 0{i + 1}
                    </span>
                    <h4 className="text-[15px] font-semibold text-white leading-snug">
                      {item.title}
                    </h4>
                    <p className="text-[14px] text-slate-300 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-[#0f172a] text-white p-6 sm:p-7 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="text-[13px] font-semibold text-emerald-400 block">
                  IT &amp; Procurement Security Summary
                </span>
                <h3 className="text-lg font-semibold text-white mt-0.5">
                  Copy-Paste Data Custody, Privacy &amp; Stripe Security Brief
                </h3>
              </div>

              <button
                type="button"
                onClick={handleCopySecurityBrief}
                className={`px-4 py-2.5 rounded-lg text-[14px] font-semibold transition-colors shrink-0 cursor-pointer ${
                  copiedSecurity
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0077D4] text-white hover:bg-sky-500'
                }`}
              >
                {copiedSecurity ? '✓ Copied Security Brief' : 'Copy Security Brief'}
              </button>
            </div>

            <pre className="text-[14px] text-slate-200 font-mono whitespace-pre-wrap leading-relaxed bg-[#020617] p-5 rounded-xl border border-slate-800 overflow-x-auto">
              {activeSecurityData.copyPasteSecurityBrief}
            </pre>
          </div>
        </div>
      )}
      </div>
    </div>
  )
}
