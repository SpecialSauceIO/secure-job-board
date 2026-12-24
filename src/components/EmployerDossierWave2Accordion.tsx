'use client'

import { useState, useEffect, type RefObject } from 'react'
import Link from 'next/link'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import {
  AiInterviewBrief,
  BookingInviteEvent,
  FormalOfferMode,
  FormalOfferRecord,
  ScorecardCriterionRating,
  StructuredScorecard,
  draftDefaultOfferLetterBody,
  formatCentralTimestamp,
  getFormalOfferModeLabel,
  getTodayCentralYmd,
  isFormalOfferExpired,
} from '@/lib/employer-ats'
import {
  deleteStructuredScorecardAction,
  extendFormalOfferDeadlineAction,
  generateAiInterviewBriefAction,
  proposeInterviewSlotsAction,
  saveStructuredScorecardAction,
  sendDirectCalendarInviteAction,
  sendFormalOfferAction,
  sendInterviewBookingInviteAction,
  withdrawFormalOfferAction,
} from '@/app/dashboard/employer-ats-wave2-actions'
import {
  INTERVIEW_DURATION_OPTIONS,
  INTERVIEW_TIMEZONE_OPTIONS,
  getMeetingFormatLabel,
  type InterviewMeetingFormat,
} from '@/lib/interview-calendar'
import {
  deleteScorecardTemplateAction,
  getEmployerWorkspaceTemplatesAction,
  saveScorecardTemplateAction,
  setDefaultScorecardTemplateAction,
} from '@/app/dashboard/employer-workspace-templates-actions'
import {
  DEFAULT_SCORECARD_CRITERIA,
  type ScorecardTemplateRecord,
} from '@/lib/employer-workspace-templates-vault'
import { UnifiedPipelineCardItem } from '@/app/dashboard/employer-ats-actions'
import {
  EmployerAtsRole,
  EmployerSeatCapabilities,
  getEmployerRolePermissions,
  mapCapabilitiesToLegacyPermissions,
} from '@/lib/employer-rbac'

type Wave2SectionKey = 'brief' | 'booking' | 'scorecard' | 'offer'

export default function EmployerDossierWave2Accordion({
  dossier,
  orgName,
  currentUserEmail,
  viewerAtsRole = 'admin',
  viewerCapabilities,
  teamBookingLinks,
  scrollContainerRef,
  stickyHeaderRef,
  onDossierUpdated,
}: {
  dossier: UnifiedPipelineCardItem
  orgName: string
  currentUserEmail: string
  viewerAtsRole?: EmployerAtsRole
  viewerCapabilities?: EmployerSeatCapabilities
  teamBookingLinks: Array<{ email: string; bookingUrl: string }>
  scrollContainerRef?: RefObject<HTMLElement | null>
  stickyHeaderRef?: RefObject<HTMLElement | null>
  onDossierUpdated: (patch: Partial<UnifiedPipelineCardItem>) => void
}) {
  const viewerPerms = viewerCapabilities
    ? mapCapabilitiesToLegacyPermissions(viewerCapabilities, viewerAtsRole)
    : getEmployerRolePermissions(viewerAtsRole)
  const {
    openKey,
    toggleKey,
    registerPanelRef,
    registerHeaderRef,
  } = useExclusiveStickyAccordion<Wave2SectionKey>({
    initialOpenKey: 'brief',
    scrollContainerRef,
    stickyHeaderRef,
    extraOffsetPx: 16,
  })

  // Section 1: AI Interview Brief
  const [brief, setBrief] = useState<AiInterviewBrief | null>(dossier.aiInterviewBrief)
  const [loadingBrief, setLoadingBrief] = useState(false)
  const [briefError, setBriefError] = useState<string | null>(null)
  const [copiedBriefPart, setCopiedBriefPart] = useState<'all' | 'bullets' | 'questions' | null>(null)

  const handleCopyBriefText = async (
    part: 'all' | 'bullets' | 'questions',
    text: string
  ) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {}
    setCopiedBriefPart(part)
    setTimeout(() => {
      setCopiedBriefPart((cur) => (cur === part ? null : cur))
    }, 2000)
  }

  // Section 2: Interview Scheduling (Mode A: External Booking Link | Mode B: Direct .ics | Mode C: Propose 1-3 Slots)
  const defaultSeatUrl =
    teamBookingLinks.find((t) => t.email.toLowerCase() === currentUserEmail.toLowerCase())
      ?.bookingUrl ||
    teamBookingLinks[0]?.bookingUrl ||
    ''
  const defaultInterviewDateYmd = (() => {
    const d = new Date()
    d.setDate(d.getDate() + 2)
    return getTodayCentralYmd(d)
  })()
  const [calendarMode, setCalendarMode] = useState<'booking_link' | 'direct_ics' | 'propose_slots'>(
    dossier.directInterview?.mode === 'proposed_slots'
      ? 'propose_slots'
      : dossier.directInterview?.mode === 'direct_ics'
      ? 'direct_ics'
      : defaultSeatUrl
      ? 'booking_link'
      : 'direct_ics'
  )
  const [bookingUrl, setBookingUrl] = useState(defaultSeatUrl)
  const [bookingInterviewer, setBookingInterviewer] = useState(
    dossier.interviewerName || currentUserEmail.split('@')[0] || 'Hiring Manager'
  )
  const [saveBookingToSeat, setSaveBookingToSeat] = useState(!defaultSeatUrl)
  const [showInvitePreview, setShowInvitePreview] = useState(false)
  const [bookingMessage, setBookingMessage] = useState('')
  const [sendingInvite, setSendingInvite] = useState(false)
  const [bookingFeedback, setBookingFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Direct .ics & Proposed Slots shared fields
  const [directDateYmd, setDirectDateYmd] = useState(
    dossier.directInterview?.confirmedSlot?.dateYmd || defaultInterviewDateYmd
  )
  const [directStartTime, setDirectStartTime] = useState(
    dossier.directInterview?.confirmedSlot?.startTimeHm || '10:00'
  )
  const [directTimezone, setDirectTimezone] = useState(
    dossier.directInterview?.timezone || 'America/Chicago'
  )
  const [directDuration, setDirectDuration] = useState<number>(
    dossier.directInterview?.durationMinutes || 30
  )
  const [directFormat, setDirectFormat] = useState<InterviewMeetingFormat>(
    dossier.directInterview?.meetingFormat || 'video'
  )
  const [directLocation, setDirectLocation] = useState(
    dossier.directInterview?.meetingLocation || ''
  )
  const [directPrepNote, setDirectPrepNote] = useState(
    dossier.directInterview?.prepNote || ''
  )
  const [proposedSlotsDraft, setProposedSlotsDraft] = useState<
    Array<{ dateYmd: string; startTimeHm: string }>
  >(() => {
    if (dossier.directInterview?.proposedSlots && dossier.directInterview.proposedSlots.length > 0) {
      return dossier.directInterview.proposedSlots.slice(0, 3).map((s) => ({
        dateYmd: s.dateYmd,
        startTimeHm: s.startTimeHm,
      }))
    }
    const d2 = new Date()
    d2.setDate(d2.getDate() + 3)
    return [
      { dateYmd: defaultInterviewDateYmd, startTimeHm: '10:00' },
      { dateYmd: getTodayCentralYmd(d2), startTimeHm: '14:00' },
    ]
  })

  // Section 3: Structured Scorecard + Shared Org Templates
  const [scSignal, setScSignal] = useState<'advance' | 'pass'>('advance')
  const [scCriteria, setScCriteria] = useState<ScorecardCriterionRating[]>(() =>
    DEFAULT_SCORECARD_CRITERIA.map((c) => ({ ...c, score: 4 }))
  )
  const [newCriterionLabel, setNewCriterionLabel] = useState('')
  const [scTemplates, setScTemplates] = useState<ScorecardTemplateRecord[]>([])
  const [selectedScTemplateId, setSelectedScTemplateId] = useState<string>('standard')
  const [showSaveScTemplate, setShowSaveScTemplate] = useState(false)
  const [scTemplateNameDraft, setScTemplateNameDraft] = useState('')
  const [scTemplateSetDefault, setScTemplateSetDefault] = useState(false)
  const [savingScTemplate, setSavingScTemplate] = useState(false)
  const [confirmDeleteScId, setConfirmDeleteScId] = useState<string | null>(null)
  const [deletingScId, setDeletingScId] = useState<string | null>(null)
  const [scTakeaway, setScTakeaway] = useState('')
  const [scInterviewer, setScInterviewer] = useState(
    dossier.interviewerName || currentUserEmail.split('@')[0] || 'Hiring Manager'
  )
  const [savingSc, setSavingSc] = useState(false)
  const [scFeedback, setScFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Load org-shared scorecard templates & auto-apply starred Workspace Default
  useEffect(() => {
    let active = true
    getEmployerWorkspaceTemplatesAction()
      .then((res) => {
        if (!active || !res.ok) return
        setScTemplates(res.scorecardTemplates)
        const defTpl = res.scorecardTemplates.find((t) => t.isDefault)
        if (defTpl && defTpl.criteria.length > 0) {
          setSelectedScTemplateId(defTpl.id)
          setScCriteria(defTpl.criteria.map((c) => ({ id: c.id, label: c.label, score: 4 })))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Section 4: Formal Offer / Engagement Builder
  const existingOffer = dossier.formalOffer
  const defaultFutureExpYmd = (() => {
    const d = new Date()
    d.setDate(d.getDate() + 7)
    return getTodayCentralYmd(d)
  })()
  const [offerMode, setOfferMode] = useState<FormalOfferMode>(
    existingOffer?.mode || 'w2_offer'
  )
  const [offerRoleTitle, setOfferRoleTitle] = useState(
    existingOffer?.role_title || dossier.jobTitle
  )
  const [offerComp, setOfferComp] = useState(
    existingOffer?.compensation || '$150,000 / year salaried'
  )
  const [offerStart, setOfferStart] = useState(
    existingOffer?.target_start_date || '2027-01-15'
  )
  const [offerWorkArr, setOfferWorkArr] = useState(
    existingOffer?.work_arrangement || '100% Remote (US)'
  )
  const [offerManager, setOfferManager] = useState(
    existingOffer?.reporting_manager ||
      dossier.interviewerName ||
      currentUserEmail.split('@')[0] ||
      'Hiring Manager'
  )
  const [offerExp, setOfferExp] = useState(
    existingOffer?.expiration_date || defaultFutureExpYmd
  )
  const [offerContractDuration, setOfferContractDuration] = useState(
    existingOffer?.contract_duration || '90 days (3 months)'
  )
  const [offerConversionTerms, setOfferConversionTerms] = useState(
    existingOffer?.conversion_terms || 'Target Direct W-2 salary $155,000/yr ($0 conversion fee)'
  )
  const [offerContingency, setOfferContingency] = useState(
    existingOffer?.include_contingency ?? false
  )
  const [offerBody, setOfferBody] = useState(
    existingOffer?.letter_body ||
      draftDefaultOfferLetterBody({
        mode: existingOffer?.mode || 'w2_offer',
        companyName: orgName,
        professionalName: dossier.fullName,
        roleTitle: existingOffer?.role_title || dossier.jobTitle,
        compensation: existingOffer?.compensation || '$150,000 / year salaried',
        targetStartDate: existingOffer?.target_start_date || '2027-01-15',
        workArrangement: existingOffer?.work_arrangement || '100% Remote (US)',
        reportingManager:
          existingOffer?.reporting_manager ||
          dossier.interviewerName ||
          currentUserEmail.split('@')[0] ||
          'Hiring Manager',
        expirationDate: existingOffer?.expiration_date || defaultFutureExpYmd,
        includeContingency: existingOffer?.include_contingency ?? false,
        contractDuration: existingOffer?.contract_duration || '90 days (3 months)',
        conversionTerms:
          existingOffer?.conversion_terms ||
          'Target Direct W-2 salary $155,000/yr ($0 conversion fee)',
      })
  )
  const [sendingOffer, setSendingOffer] = useState(false)
  const [extendDeadlineDraft, setExtendDeadlineDraft] = useState(defaultFutureExpYmd)
  const [extendingDeadline, setExtendingDeadline] = useState(false)
  const [withdrawingOffer, setWithdrawingOffer] = useState(false)
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false)
  const [offerFeedback, setOfferFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Reset state when switching to a different dossier
  useEffect(() => {
    setBrief(dossier.aiInterviewBrief)
    setBriefError(null)
    setBookingFeedback(null)
    setScFeedback(null)
    setOfferFeedback(null)
    setConfirmWithdrawOpen(false)
    const fo = dossier.formalOffer
    setOfferMode(fo?.mode || 'w2_offer')
    setOfferRoleTitle(fo?.role_title || dossier.jobTitle)
    setOfferComp(fo?.compensation || '$150,000 / year salaried')
    setOfferStart(fo?.target_start_date || '2027-01-15')
    setOfferWorkArr(fo?.work_arrangement || '100% Remote (US)')
    setOfferManager(
      fo?.reporting_manager ||
        dossier.interviewerName ||
        currentUserEmail.split('@')[0] ||
        'Hiring Manager'
    )
    setOfferExp(fo?.expiration_date || defaultFutureExpYmd)
    setExtendDeadlineDraft(defaultFutureExpYmd)
    setOfferContractDuration(fo?.contract_duration || '90 days (3 months)')
    setOfferConversionTerms(
      fo?.conversion_terms || 'Target Direct W-2 salary $155,000/yr ($0 conversion fee)'
    )
    setOfferContingency(fo?.include_contingency ?? false)
    setOfferBody(
      fo?.letter_body ||
        draftDefaultOfferLetterBody({
          mode: fo?.mode || 'w2_offer',
          companyName: orgName,
          professionalName: dossier.fullName,
          roleTitle: fo?.role_title || dossier.jobTitle,
          compensation: fo?.compensation || '$150,000 / year salaried',
          targetStartDate: fo?.target_start_date || '2027-01-15',
          workArrangement: fo?.work_arrangement || '100% Remote (US)',
          reportingManager:
            fo?.reporting_manager ||
            dossier.interviewerName ||
            currentUserEmail.split('@')[0] ||
            'Hiring Manager',
          expirationDate: fo?.expiration_date || defaultFutureExpYmd,
          includeContingency: fo?.include_contingency ?? false,
          contractDuration: fo?.contract_duration || '90 days (3 months)',
          conversionTerms:
            fo?.conversion_terms || 'Target Direct W-2 salary $155,000/yr ($0 conversion fee)',
        })
    )
  }, [dossier.id])

  // Auto-generate AI Interview Brief when section 1 opens and none cached
  useEffect(() => {
    if (openKey === 'brief' && !brief && !loadingBrief) {
      void handleGenerateBrief(false)
    }
  }, [openKey, dossier.id])

  const handleGenerateBrief = async (forceRefresh: boolean) => {
    setLoadingBrief(true)
    setBriefError(null)
    try {
      const res = await generateAiInterviewBriefAction({
        applicationId: dossier.id,
        forceRefresh,
      })
      if (!res.ok || !res.brief) {
        setBriefError(res.error || 'Could not generate AI Interview Brief.')
      } else {
        setBrief(res.brief)
        onDossierUpdated({ aiInterviewBrief: res.brief })
      }
    } catch {
      setBriefError('Network error generating brief.')
    } finally {
      setLoadingBrief(false)
    }
  }

  const handleSendBookingInvite = async () => {
    setSendingInvite(true)
    setBookingFeedback(null)
    try {
      const res = await sendInterviewBookingInviteAction({
        applicationId: dossier.id,
        bookingUrl,
        interviewerName: bookingInterviewer,
        customMessage: bookingMessage,
        saveToSeat: saveBookingToSeat,
      })
      if (!res.ok || !res.event) {
        setBookingFeedback({ type: 'err', text: res.error || 'Could not send invite.' })
      } else {
        const nextInvites: BookingInviteEvent[] = [res.event, ...(dossier.bookingInvites || [])]
        onDossierUpdated({
          bookingInvites: nextInvites,
          ...(res.nextStage ? { atsStage: res.nextStage as any } : {}),
        })
        setBookingFeedback({
          type: 'ok',
          text: `Interview booking invite sent! Stage set to ${res.nextStage === 'interviewing' ? 'Interviewing' : dossier.atsStage}.`,
        })
      }
    } catch {
      setBookingFeedback({ type: 'err', text: 'Network error sending booking invite.' })
    } finally {
      setSendingInvite(false)
    }
  }

  const handleSendDirectIcs = async () => {
    setSendingInvite(true)
    setBookingFeedback(null)
    try {
      const res = await sendDirectCalendarInviteAction({
        applicationId: dossier.id,
        dateYmd: directDateYmd,
        startTimeHm: directStartTime,
        timezone: directTimezone,
        durationMinutes: directDuration,
        meetingFormat: directFormat,
        meetingLocation: directLocation,
        prepNote: directPrepNote,
        interviewerName: bookingInterviewer,
      })
      if (!res.ok || !res.interview) {
        setBookingFeedback({ type: 'err', text: res.error || 'Could not send calendar invite.' })
      } else {
        onDossierUpdated({
          directInterview: res.interview,
          ...(res.nextStage ? { atsStage: res.nextStage as any } : {}),
        })
        setBookingFeedback({
          type: 'ok',
          text: `Direct calendar invite (.ics) emailed to both sides for ${res.interview.confirmedSlot?.displayLabel || directDateYmd}. Stage set to Interviewing.`,
        })
      }
    } catch {
      setBookingFeedback({ type: 'err', text: 'Network error sending direct calendar invite.' })
    } finally {
      setSendingInvite(false)
    }
  }

  const handleProposeSlots = async () => {
    setSendingInvite(true)
    setBookingFeedback(null)
    try {
      const res = await proposeInterviewSlotsAction({
        applicationId: dossier.id,
        slots: proposedSlotsDraft,
        timezone: directTimezone,
        durationMinutes: directDuration,
        meetingFormat: directFormat,
        meetingLocation: directLocation,
        prepNote: directPrepNote,
        interviewerName: bookingInterviewer,
      })
      if (!res.ok || !res.interview) {
        setBookingFeedback({ type: 'err', text: res.error || 'Could not send proposed interview slots.' })
      } else {
        onDossierUpdated({ directInterview: res.interview })
        setBookingFeedback({
          type: 'ok',
          text: `Sent ${res.interview.proposedSlots?.length || proposedSlotsDraft.length} proposed time options. Once the Professional confirms in 1 click, both sides receive the .ics calendar invite.`,
        })
      }
    } catch {
      setBookingFeedback({ type: 'err', text: 'Network error sending proposed interview slots.' })
    } finally {
      setSendingInvite(false)
    }
  }

  const computedScAvg =
    scCriteria.length > 0
      ? Math.round(
          (scCriteria.reduce((acc, c) => acc + c.score, 0) / scCriteria.length) * 10
        ) / 10
      : 0

  const handleAddCriterion = () => {
    const clean = newCriterionLabel.replace(/[<>]/g, '').trim().slice(0, 60)
    if (!clean || scCriteria.length >= 12) return
    const nextId = `crit_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
    setScCriteria((prev) => [...prev, { id: nextId, label: clean, score: 4 }])
    setNewCriterionLabel('')
  }

  const handleRemoveCriterion = (id: string) => {
    if (scCriteria.length <= 1) return
    setScCriteria((prev) => prev.filter((c) => c.id !== id))
  }

  const handleSelectScorecardTemplate = (templateId: string) => {
    setSelectedScTemplateId(templateId)
    setScFeedback(null)
    if (templateId === 'standard') {
      setScCriteria(DEFAULT_SCORECARD_CRITERIA.map((c) => ({ ...c, score: 4 })))
      return
    }
    const found = scTemplates.find((t) => t.id === templateId)
    if (found && found.criteria.length > 0) {
      setScCriteria(found.criteria.map((c) => ({ id: c.id, label: c.label, score: 4 })))
    }
  }

  const handleSaveScorecardTemplate = async () => {
    const cleanName = scTemplateNameDraft.trim()
    if (!cleanName) {
      setScFeedback({ type: 'err', text: 'Please enter a name for this scorecard template.' })
      return
    }
    setSavingScTemplate(true)
    setScFeedback(null)
    try {
      const existingMatch = scTemplates.find(
        (t) =>
          t.id === selectedScTemplateId &&
          t.name.toLowerCase() === cleanName.toLowerCase()
      )
      const res = await saveScorecardTemplateAction({
        id: existingMatch?.id || null,
        name: cleanName,
        criteria: scCriteria.map((c) => ({ id: c.id, label: c.label })),
        setAsDefault: scTemplateSetDefault,
      })
      if (!res.ok || !res.templates || !res.template) {
        setScFeedback({ type: 'err', text: res.error || 'Could not save template.' })
      } else {
        setScTemplates(res.templates)
        setSelectedScTemplateId(res.template.id)
        setShowSaveScTemplate(false)
        setScTemplateNameDraft('')
        setScTemplateSetDefault(false)
        setScFeedback({
          type: 'ok',
          text: `Saved shared template "${res.template.name}"${res.template.isDefault ? ' as Workspace Default' : ''}.`,
        })
      }
    } catch {
      setScFeedback({ type: 'err', text: 'Network error saving template.' })
    } finally {
      setSavingScTemplate(false)
    }
  }

  const handleToggleDefaultScorecardTemplate = async (templateId: string) => {
    const target = scTemplates.find((t) => t.id === templateId)
    if (!target) return
    setSavingScTemplate(true)
    setScFeedback(null)
    try {
      const nextDefaultId = target.isDefault ? null : target.id
      const res = await setDefaultScorecardTemplateAction({ templateId: nextDefaultId })
      if (!res.ok || !res.templates) {
        setScFeedback({ type: 'err', text: res.error || 'Could not update workspace default.' })
      } else {
        setScTemplates(res.templates)
        setScFeedback({
          type: 'ok',
          text: nextDefaultId
            ? `"${target.name}" is now the Workspace Default scorecard template.`
            : 'Cleared Workspace Default scorecard template.',
        })
      }
    } catch {
      setScFeedback({ type: 'err', text: 'Network error updating default template.' })
    } finally {
      setSavingScTemplate(false)
    }
  }

  const handleDeleteScorecardTemplate = async (templateId: string) => {
    setSavingScTemplate(true)
    setScFeedback(null)
    try {
      const res = await deleteScorecardTemplateAction({ templateId })
      if (!res.ok || !res.templates) {
        setScFeedback({ type: 'err', text: res.error || 'Could not delete template.' })
      } else {
        setScTemplates(res.templates)
        if (selectedScTemplateId === templateId) {
          setSelectedScTemplateId('standard')
          setScCriteria(DEFAULT_SCORECARD_CRITERIA.map((c) => ({ ...c, score: 4 })))
        }
        setScFeedback({ type: 'ok', text: 'Deleted saved scorecard template.' })
      }
    } catch {
      setScFeedback({ type: 'err', text: 'Network error deleting template.' })
    } finally {
      setSavingScTemplate(false)
    }
  }

  const handleSaveScorecard = async () => {
    if (scCriteria.length === 0) {
      setScFeedback({ type: 'err', text: 'Add at least 1 criterion before saving.' })
      return
    }
    setSavingSc(true)
    setScFeedback(null)
    try {
      const activeTemplate = scTemplates.find((t) => t.id === selectedScTemplateId)
      const res = await saveStructuredScorecardAction({
        applicationId: dossier.id,
        signal: scSignal,
        criteria: scCriteria,
        templateName: activeTemplate?.name,
        takeaway: scTakeaway,
        interviewerName: scInterviewer,
      })
      if (!res.ok || !res.scorecard) {
        setScFeedback({ type: 'err', text: res.error || 'Could not save scorecard.' })
      } else {
        const nextList: StructuredScorecard[] =
          res.scorecards || [res.scorecard, ...(dossier.scorecards || [])]
        onDossierUpdated({ scorecards: nextList })
        setScTakeaway('')
        setScFeedback({
          type: 'ok',
          text: `Scorecard saved (${res.scorecard.signal === 'advance' ? 'Advance' : 'Pass'} · ${res.scorecard.average_score}/5) and synced to On-File Archive.`,
        })
      }
    } catch {
      setScFeedback({ type: 'err', text: 'Network error saving scorecard.' })
    } finally {
      setSavingSc(false)
    }
  }

  const handleDeleteScorecardEntry = async (scorecardId: string) => {
    setDeletingScId(scorecardId)
    setScFeedback(null)
    try {
      const res = await deleteStructuredScorecardAction({
        applicationId: dossier.id,
        scorecardId,
      })
      if (!res.ok || !res.scorecards) {
        setScFeedback({ type: 'err', text: res.error || 'Could not delete scorecard.' })
      } else {
        onDossierUpdated({ scorecards: res.scorecards })
        setConfirmDeleteScId(null)
        setScFeedback({ type: 'ok', text: 'Scorecard entry removed.' })
      }
    } catch {
      setScFeedback({ type: 'err', text: 'Network error removing scorecard.' })
    } finally {
      setDeletingScId(null)
    }
  }

  const handleResetOfferBody = (overrideMode?: FormalOfferMode) => {
    const modeToUse = overrideMode || offerMode
    setOfferBody(
      draftDefaultOfferLetterBody({
        mode: modeToUse,
        companyName: orgName,
        professionalName: dossier.fullName,
        roleTitle: offerRoleTitle,
        compensation: offerComp,
        targetStartDate: offerStart,
        workArrangement: offerWorkArr,
        reportingManager: offerManager,
        expirationDate: offerExp,
        includeContingency: offerContingency,
        contractDuration: offerContractDuration,
        conversionTerms: offerConversionTerms,
      })
    )
  }

  const handleSendOffer = async () => {
    setSendingOffer(true)
    setOfferFeedback(null)
    try {
      const res = await sendFormalOfferAction({
        applicationId: dossier.id,
        mode: offerMode,
        roleTitle: offerRoleTitle,
        compensation: offerComp,
        targetStartDate: offerStart,
        workArrangement: offerWorkArr,
        reportingManager: offerManager,
        expirationDate: offerExp,
        contractDuration: offerMode === 'contract_to_hire' ? offerContractDuration : undefined,
        conversionTerms: offerMode === 'contract_to_hire' ? offerConversionTerms : undefined,
        letterBody: offerBody,
        includeContingency: offerContingency,
      })
      if (!res.ok || !res.offer) {
        setOfferFeedback({ type: 'err', text: res.error || 'Could not send formal offer.' })
      } else {
        onDossierUpdated({
          formalOffer: res.offer,
          atsStage: 'offer',
        })
        setOfferFeedback({
          type: 'ok',
          text: `Formal ${getFormalOfferModeLabel(res.offer.mode)} sent (v${res.offer.version}) — awaiting Professional e-signature.`,
        })
      }
    } catch {
      setOfferFeedback({ type: 'err', text: 'Network error sending formal offer.' })
    } finally {
      setSendingOffer(false)
    }
  }

  const handleExtendOfferDeadline = async () => {
    setExtendingDeadline(true)
    setOfferFeedback(null)
    try {
      const res = await extendFormalOfferDeadlineAction({
        applicationId: dossier.id,
        newExpirationDate: extendDeadlineDraft,
      })
      if (!res.ok || !res.offer) {
        setOfferFeedback({ type: 'err', text: res.error || 'Could not extend offer deadline.' })
      } else {
        onDossierUpdated({ formalOffer: res.offer })
        setOfferExp(res.offer.expiration_date)
        setOfferFeedback({
          type: 'ok',
          text: `Offer deadline updated to ${res.offer.expiration_date} (11:59 PM CT). Polite email sent to Professional.`,
        })
      }
    } catch {
      setOfferFeedback({ type: 'err', text: 'Network error updating offer deadline.' })
    } finally {
      setExtendingDeadline(false)
    }
  }

  const handleWithdrawOffer = async () => {
    setWithdrawingOffer(true)
    setOfferFeedback(null)
    try {
      const res = await withdrawFormalOfferAction({ applicationId: dossier.id })
      if (!res.ok || !res.offer) {
        setOfferFeedback({ type: 'err', text: res.error || 'Could not withdraw formal offer.' })
      } else {
        onDossierUpdated({ formalOffer: res.offer })
        setConfirmWithdrawOpen(false)
        setOfferFeedback({
          type: 'ok',
          text: 'Unsigned offer withdrawn. The Professional can no longer sign it, and you may send a revised offer anytime.',
        })
      }
    } catch {
      setOfferFeedback({ type: 'err', text: 'Network error withdrawing offer.' })
    } finally {
      setWithdrawingOffer(false)
    }
  }

  const latestSc = dossier.scorecards?.[0] || null
  const offerIsExpired = Boolean(
    dossier.formalOffer &&
      dossier.formalOffer.status === 'pending_signature' &&
      isFormalOfferExpired(dossier.formalOffer.expiration_date)
  )
  const offerIsWithdrawn = dossier.formalOffer?.status === 'withdrawn'
  const offerStatusSummary = dossier.formalOffer
    ? dossier.formalOffer.status === 'signed'
      ? `Signed & Locked (${dossier.formalOffer.signed_legal_name || 'Verified'}) · Ready for Payroll`
      : offerIsWithdrawn
      ? `Offer Withdrawn · v${dossier.formalOffer.version}`
      : dossier.formalOffer.status === 'declined'
      ? `Declined · v${dossier.formalOffer.version}`
      : offerIsExpired
      ? `Offer Expired (${dossier.formalOffer.expiration_date}) · v${dossier.formalOffer.version}`
      : `Pending Signature · ${dossier.formalOffer.compensation}`
    : 'Draft Direct W-2, Contract-to-Hire, or 1099 / C2C Offer'

  const renderHeader = (
    key: Wave2SectionKey,
    num: string,
    title: string,
    summary: string
  ) => {
    const isOpen = openKey === key
    return (
      <button
        type="button"
        ref={registerHeaderRef(key)}
        data-wave2-trigger={key}
        aria-expanded={isOpen}
        onClick={() => toggleKey(key)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/70 transition cursor-pointer"
      >
        <div className="min-w-0 flex items-center gap-3">
          <span className="h-7 w-7 rounded-lg bg-emerald-500/[0.12] text-emerald-300 font-mono tabular-nums text-[13px] font-bold flex items-center justify-center shrink-0">
            {num}
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-white">{title}</p>
            <p className="text-[13px] text-slate-400 truncate mt-0.5">{summary}</p>
          </div>
        </div>
        <span
          data-wave2-label={key}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold shrink-0 transition ${
            isOpen
              ? 'bg-emerald-500/[0.12] text-emerald-300'
              : 'border border-slate-800 bg-[#0b1220] text-slate-300'
          }`}
        >
          <span>{isOpen ? 'Collapse' : 'Expand'}</span>
          <svg
            className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
          </svg>
        </span>
      </button>
    )
  }

  return (
    <div className="space-y-3">
      {/* 1. AI INTERVIEW BRIEF */}
      <div
        ref={registerPanelRef('brief')}
        data-wave2-section="brief"
        data-open={openKey === 'brief' ? 'true' : 'false'}
        className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        {renderHeader(
          'brief',
          '1',
          'AI Interview Brief & Tailored Prompts',
          brief ? '3-bullet Fit & Gap Brief + 4 tailored questions ready' : 'Generate 3-bullet Fit & Gap Brief'
        )}
        {openKey === 'brief' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
            {loadingBrief ? (
              <p className="text-[15px] text-slate-400 py-2">Generating role-grounded Fit &amp; Gap Brief...</p>
            ) : briefError ? (
              <p className="text-sm text-rose-300">{briefError}</p>
            ) : brief ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <span className="text-[13px] text-slate-400">
                    Role-grounded brief for <strong className="text-slate-200">{dossier.fullName}</strong> · {dossier.jobTitle}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-copy-brief="all"
                      onClick={() => {
                        const formattedAll = [
                          `AI Interview Brief — ${dossier.fullName} (${dossier.jobTitle})`,
                          '',
                          '3-Bullet Fit & Gap Brief:',
                          ...brief.bullets.map((b) => `- ${b}`),
                          '',
                          '4 Tailored Interview Questions:',
                          ...brief.questions.map((q, i) => `${i + 1}. ${q}`),
                        ].join('\n')
                        void handleCopyBriefText('all', formattedAll)
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-[13px] font-semibold transition cursor-pointer ${
                        copiedBriefPart === 'all'
                          ? 'border-emerald-500/50 bg-emerald-500/[0.12] text-emerald-300'
                          : 'border-slate-800 bg-[#0b1220] hover:bg-slate-800 text-slate-200'
                      }`}
                    >
                      {copiedBriefPart === 'all' ? (
                        <span>Copied ✓</span>
                      ) : (
                        <>
                          <svg className="h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                          <span>Copy All</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={loadingBrief}
                      onClick={() => handleGenerateBrief(true)}
                      className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1 text-[13px] font-semibold text-slate-200 transition cursor-pointer"
                    >
                      {loadingBrief ? 'Refreshing...' : 'Refresh Brief'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold uppercase tracking-wider text-emerald-400">
                      3-Bullet Fit &amp; Gap Brief
                    </p>
                    <button
                      type="button"
                      data-copy-brief="bullets"
                      onClick={() => {
                        const formattedBullets = brief.bullets.map((b) => `- ${b}`).join('\n')
                        void handleCopyBriefText('bullets', formattedBullets)
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[13px] font-semibold transition cursor-pointer ${
                        copiedBriefPart === 'bullets'
                          ? 'border-emerald-500/50 bg-emerald-500/[0.12] text-emerald-300'
                          : 'border-slate-800 bg-[#0b1220] hover:bg-slate-800 text-slate-300'
                      }`}
                    >
                      {copiedBriefPart === 'bullets' ? (
                        <span>Copied ✓</span>
                      ) : (
                        <>
                          <svg className="h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <ul className="space-y-2 text-[15px] text-slate-200 leading-relaxed list-disc pl-5">
                    {brief.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold uppercase tracking-wider text-sky-400">
                      4 Tailored Interview Questions
                    </p>
                    <button
                      type="button"
                      data-copy-brief="questions"
                      onClick={() => {
                        const formattedQuestions = brief.questions
                          .map((q, i) => `${i + 1}. ${q}`)
                          .join('\n')
                        void handleCopyBriefText('questions', formattedQuestions)
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[13px] font-semibold transition cursor-pointer ${
                        copiedBriefPart === 'questions'
                          ? 'border-emerald-500/50 bg-emerald-500/[0.12] text-emerald-300'
                          : 'border-slate-800 bg-[#0b1220] hover:bg-slate-800 text-slate-300'
                      }`}
                    >
                      {copiedBriefPart === 'questions' ? (
                        <span>Copied ✓</span>
                      ) : (
                        <>
                          <svg className="h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <ol className="space-y-2 text-[15px] text-slate-300 leading-relaxed list-decimal pl-5">
                    {brief.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ol>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={loadingBrief}
                  onClick={() => handleGenerateBrief(true)}
                  className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3.5 py-1.5 text-[13px] font-semibold text-slate-200 transition cursor-pointer"
                >
                  {loadingBrief ? 'Generating...' : 'Generate Brief'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. INTERVIEW SCHEDULING & DIRECT CALENDAR INVITES (Hidden for Interviewers) */}
      {viewerPerms.canScheduleInterviews && (
      <div
        ref={registerPanelRef('booking')}
        data-wave2-section="booking"
        data-open={openKey === 'booking' ? 'true' : 'false'}
        className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        {renderHeader(
          'booking',
          '2',
          'Interview Scheduling & Calendar Invites',
          dossier.directInterview?.status === 'confirmed' && dossier.directInterview.confirmedSlot
            ? `Confirmed: ${dossier.directInterview.confirmedSlot.displayLabel}`
            : dossier.directInterview?.status === 'proposed'
            ? `${dossier.directInterview.proposedSlots?.length || 0} proposed slots awaiting Professional confirmation`
            : dossier.bookingInvites?.length
            ? `${dossier.bookingInvites.length} booking invite${dossier.bookingInvites.length === 1 ? '' : 's'} sent`
            : 'Send a direct .ics invite, propose 1–3 slots, or share a booking link'
        )}
        {openKey === 'booking' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-3.5">
            {/* Active Direct Interview Status Banner */}
            {dossier.directInterview && (
              <div
                data-direct-interview-status={dossier.directInterview.status}
                className={`rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 space-y-2 ${
                  dossier.directInterview.status === 'confirmed' ? 'ss-rail-emerald' : 'ss-rail-sky'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={
                      dossier.directInterview.status === 'confirmed'
                        ? 'ss-pill-emerald'
                        : 'ss-pill-sky'
                    }
                  >
                    {dossier.directInterview.status === 'confirmed'
                      ? '✓ Interview Confirmed (.ics Sent)'
                      : '⏳ Proposed Slots Pending Confirmation'}
                  </span>
                  <span className="text-[13px] text-slate-400">
                    {getMeetingFormatLabel(dossier.directInterview.meetingFormat)} ·{' '}
                    {dossier.directInterview.durationMinutes} min
                  </span>
                </div>
                {dossier.directInterview.status === 'confirmed' &&
                dossier.directInterview.confirmedSlot ? (
                  <p className="text-[14px] font-semibold text-white">
                    {dossier.directInterview.confirmedSlot.displayLabel}
                  </p>
                ) : (
                  <ul className="space-y-1 text-[13px] text-slate-200">
                    {(dossier.directInterview.proposedSlots || []).map((slot, idx) => (
                      <li key={slot.id} className="font-mono tabular-nums">
                        Option {idx + 1}: {slot.displayLabel}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[13px] text-slate-400 break-all">
                  Details: <span className="text-slate-200">{dossier.directInterview.meetingLocation}</span>
                </p>
              </div>
            )}

            {/* 3-Mode Calendar Selector */}
            <div
              data-ss-segmented="true"
              className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-[#0b1220] p-1"
            >
              {(
                [
                  { id: 'direct_ics', label: 'Direct Invite (.ics)' },
                  { id: 'propose_slots', label: 'Propose 1–3 Slots' },
                  { id: 'booking_link', label: 'External Booking Link' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  data-calendar-mode-tab={mode.id}
                  onClick={() => {
                    setCalendarMode(mode.id)
                    setBookingFeedback(null)
                  }}
                  className={`rounded-lg px-3 py-2 text-[13px] font-semibold transition cursor-pointer ${
                    calendarMode === mode.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {calendarMode === 'booking_link' ? (
              <>
                {teamBookingLinks.length > 0 && (
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Team Seat Calendar Link
                    </label>
                    <select
                      value={bookingUrl}
                      onChange={(e) => setBookingUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                    >
                      {teamBookingLinks.map((t) => (
                        <option key={t.email} value={t.bookingUrl}>
                          {t.email} ({t.bookingUrl})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Booking URL (HTTPS) *
                    </label>
                    <input
                      type="url"
                      name="booking_invite_url"
                      value={bookingUrl}
                      onChange={(e) => setBookingUrl(e.target.value)}
                      placeholder="https://calendly.com/your-name"
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Interviewer Name
                    </label>
                    <input
                      type="text"
                      value={bookingInterviewer}
                      onChange={(e) => setBookingInterviewer(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveBookingToSeat}
                      onChange={(e) => setSaveBookingToSeat(e.target.checked)}
                    />
                    Save link to my seat profile
                  </label>
                  <Link
                    href="/dashboard/employer/company?section=seats"
                    className="text-sky-400 hover:text-sky-300 font-semibold"
                  >
                    Manage Seat Links →
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setShowInvitePreview((p) => !p)}
                  className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {showInvitePreview ? '▾ Hide Email Preview' : '▸ Preview / Customize Invite Message'}
                </button>

                {showInvitePreview && (
                  <textarea
                    rows={2}
                    value={bookingMessage}
                    onChange={(e) => setBookingMessage(e.target.value)}
                    placeholder={`${bookingInterviewer} at ${orgName} would like to schedule an interview for ${dossier.jobTitle}.`}
                    className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    data-send-booking-invite="true"
                    disabled={sendingInvite}
                    onClick={handleSendBookingInvite}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
                  >
                    {sendingInvite ? 'Sending Invite...' : '1-Click Send Interview Invite'}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3.5">
                {calendarMode === 'direct_ics' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                        Interview Date *
                      </label>
                      <input
                        type="date"
                        value={directDateYmd}
                        onChange={(e) => setDirectDateYmd(e.target.value)}
                        className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                        Start Time *
                      </label>
                      <input
                        type="time"
                        value={directStartTime}
                        onChange={(e) => setDirectStartTime(e.target.value)}
                        className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[13px] font-semibold text-slate-300">
                        Proposed Time Options ({proposedSlotsDraft.length} of 3)
                      </label>
                      {proposedSlotsDraft.length < 3 && (
                        <button
                          type="button"
                          onClick={() =>
                            setProposedSlotsDraft((prev) => [
                              ...prev,
                              { dateYmd: defaultInterviewDateYmd, startTimeHm: '15:00' },
                            ])
                          }
                          className="rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 px-3 py-1 text-[13px] font-semibold text-sky-300 cursor-pointer"
                        >
                          + Add Option
                        </button>
                      )}
                    </div>
                    {proposedSlotsDraft.map((slot, idx) => (
                      <div
                        key={`slot-opt-${idx}`}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-800 bg-[#0b1220] p-2.5"
                      >
                        <span className="sm:col-span-2 text-[13px] font-semibold text-slate-300">
                          Option {idx + 1}
                        </span>
                        <input
                          type="date"
                          value={slot.dateYmd}
                          onChange={(e) =>
                            setProposedSlotsDraft((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, dateYmd: e.target.value } : s
                              )
                            )
                          }
                          className="sm:col-span-5 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                        />
                        <input
                          type="time"
                          value={slot.startTimeHm}
                          onChange={(e) =>
                            setProposedSlotsDraft((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, startTimeHm: e.target.value } : s
                              )
                            )
                          }
                          className="sm:col-span-4 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                        />
                        <div className="sm:col-span-1 flex justify-end">
                          {proposedSlotsDraft.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove option ${idx + 1}`}
                              onClick={() =>
                                setProposedSlotsDraft((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="rounded-md px-2 py-1 text-[13px] font-semibold text-slate-400 hover:text-rose-300 cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Timezone
                    </label>
                    <select
                      value={directTimezone}
                      onChange={(e) => setDirectTimezone(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                    >
                      {INTERVIEW_TIMEZONE_OPTIONS.map((tz) => (
                        <option key={tz.id} value={tz.id}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Duration
                    </label>
                    <select
                      value={directDuration}
                      onChange={(e) => setDirectDuration(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                    >
                      {INTERVIEW_DURATION_OPTIONS.map((mins) => (
                        <option key={mins} value={mins}>
                          {mins} minutes
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Meeting Format
                    </label>
                    <select
                      value={directFormat}
                      onChange={(e) => setDirectFormat(e.target.value as InterviewMeetingFormat)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="video">Video Link (HTTPS)</option>
                      <option value="phone">Phone Call</option>
                      <option value="onsite">On-Site Location</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      {directFormat === 'video'
                        ? 'Video Meeting Link (HTTPS) *'
                        : directFormat === 'phone'
                        ? 'Phone Call Instructions *'
                        : 'On-Site Interview Address *'}
                    </label>
                    <input
                      type={directFormat === 'video' ? 'url' : 'text'}
                      value={directLocation}
                      onChange={(e) => setDirectLocation(e.target.value)}
                      placeholder={
                        directFormat === 'video'
                          ? 'https://meet.google.com/abc-defg-hij'
                          : directFormat === 'phone'
                          ? 'We will call your phone or dial (555) 123-4567'
                          : '1200 Main St, Suite 400, Austin, TX'
                      }
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[14px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      Interviewer Name
                    </label>
                    <input
                      type="text"
                      value={bookingInterviewer}
                      onChange={(e) => setBookingInterviewer(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[14px] text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                    Prep Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={directPrepNote}
                    onChange={(e) => setDirectPrepNote(e.target.value)}
                    placeholder="Share agenda topics, who will join, or parking/check-in details..."
                    className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[14px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] text-slate-400">
                    {calendarMode === 'direct_ics'
                      ? 'Sends RFC 5545 .ics calendar invites to both sides and advances to Interviewing.'
                      : 'Professional picks 1 slot in their dashboard; both sides receive .ics invites automatically.'}
                  </span>
                  <button
                    type="button"
                    data-send-direct-calendar={calendarMode}
                    disabled={sendingInvite}
                    onClick={calendarMode === 'direct_ics' ? handleSendDirectIcs : handleProposeSlots}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer shrink-0"
                  >
                    {sendingInvite
                      ? 'Sending...'
                      : calendarMode === 'direct_ics'
                      ? 'Send Direct Calendar Invite (.ics)'
                      : dossier.directInterview?.status === 'proposed'
                      ? 'Update & Resend Proposed Slots'
                      : 'Send Proposed Time Options'}
                  </button>
                </div>
              </div>
            )}

            {bookingFeedback && (
              <p
                className={`text-sm font-medium ${
                  bookingFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {bookingFeedback.text}
              </p>
            )}

            {dossier.bookingInvites?.length > 0 && (
              <div className="pt-2.5 border-t border-slate-800 divide-y divide-slate-800/80">
                {dossier.bookingInvites.slice(0, 3).map((ev) => (
                  <p key={ev.id} className="py-1.5 text-[13px] text-slate-400">
                    ✓ Booking link sent by <strong className="text-slate-200">{ev.sent_by}</strong> on{' '}
                    <span className="font-mono tabular-nums text-slate-300">
                      {formatCentralTimestamp(ev.sent_at)}
                    </span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* 3. STRUCTURED INTERVIEW SCORECARD */}
      <div
        ref={registerPanelRef('scorecard')}
        data-wave2-section="scorecard"
        data-open={openKey === 'scorecard' ? 'true' : 'false'}
        className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        {renderHeader(
          'scorecard',
          '3',
          'Structured Interview Scorecard',
          latestSc
            ? `${latestSc.signal === 'advance' ? 'Advance' : 'Pass'} · ${latestSc.average_score}/5 (${dossier.scorecards.length} logged)`
            : `Rate ${scCriteria.length} ${scCriteria.length === 1 ? 'criterion' : 'criteria'} (1–5) + Advance / Pass signal`
        )}
        {openKey === 'scorecard' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
            {/* Shared Workspace Scorecard Template Selector & Manager */}
            <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <label className="text-[13px] font-semibold text-slate-400 shrink-0">
                    Template
                  </label>
                  <select
                    data-scorecard-template-select="true"
                    value={selectedScTemplateId}
                    onChange={(e) => handleSelectScorecardTemplate(e.target.value)}
                    className="rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none min-w-[200px]"
                  >
                    <option value="standard">Standard 4 Criteria (Built-In)</option>
                    {scTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.isDefault ? '★ ' : ''}
                        {tpl.name}
                        {tpl.isDefault ? ' (Workspace Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedScTemplateId !== 'standard' &&
                    (() => {
                      const activeTpl = scTemplates.find((t) => t.id === selectedScTemplateId)
                      if (!activeTpl) return null
                      return (
                        <>
                          <button
                            type="button"
                            disabled={savingScTemplate}
                            onClick={() => handleToggleDefaultScorecardTemplate(activeTpl.id)}
                            className={`rounded-lg px-2.5 py-1 text-[13px] font-semibold transition cursor-pointer ${
                              activeTpl.isDefault
                                ? 'bg-amber-500/[0.12] text-amber-300'
                                : 'border border-slate-800 bg-[#0f172a] hover:bg-slate-800 text-slate-300'
                            }`}
                          >
                            {activeTpl.isDefault ? '★ Workspace Default' : '☆ Set Default'}
                          </button>
                          <button
                            type="button"
                            disabled={savingScTemplate}
                            onClick={() => handleDeleteScorecardTemplate(activeTpl.id)}
                            className="rounded-lg border border-slate-800 bg-[#0f172a] hover:border-rose-500/40 hover:text-rose-300 px-2.5 py-1 text-[13px] font-semibold text-slate-400 transition cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      )
                    })()}
                  <button
                    type="button"
                    data-scorecard-save-template-toggle="true"
                    onClick={() => {
                      const activeTpl = scTemplates.find((t) => t.id === selectedScTemplateId)
                      if (!showSaveScTemplate && activeTpl) {
                        setScTemplateNameDraft(activeTpl.name)
                        setScTemplateSetDefault(activeTpl.isDefault)
                      }
                      setShowSaveScTemplate((prev) => !prev)
                    }}
                    className="rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-3 py-1 text-[13px] font-semibold text-sky-300 transition cursor-pointer"
                  >
                    {showSaveScTemplate ? 'Close' : 'Save as Template'}
                  </button>
                </div>
              </div>

              {showSaveScTemplate && (
                <div className="pt-2.5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={scTemplateNameDraft}
                    onChange={(e) => setScTemplateNameDraft(e.target.value)}
                    maxLength={80}
                    placeholder="Template name (e.g., Senior Engineering Loop)..."
                    className="flex-1 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[15px] text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <label className="inline-flex items-center gap-2 text-[13px] text-slate-300 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={scTemplateSetDefault}
                      onChange={(e) => setScTemplateSetDefault(e.target.checked)}
                    />
                    Workspace Default
                  </label>
                  <button
                    type="button"
                    disabled={savingScTemplate}
                    onClick={handleSaveScorecardTemplate}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 py-1.5 text-[13px] font-semibold text-white transition cursor-pointer shrink-0"
                  >
                    {savingScTemplate ? 'Saving...' : 'Save Shared Template'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  data-scorecard-signal="advance"
                  onClick={() => setScSignal('advance')}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
                    scSignal === 'advance'
                      ? 'border-emerald-500/50 bg-emerald-500/[0.12] text-emerald-300'
                      : 'border-slate-800 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  👍 Advance
                </button>
                <button
                  type="button"
                  data-scorecard-signal="pass"
                  onClick={() => setScSignal('pass')}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${
                    scSignal === 'pass'
                      ? 'border-rose-500/50 bg-rose-500/[0.12] text-rose-300'
                      : 'border-slate-800 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  👎 Pass
                </button>
              </div>
              <span className="ss-pill-sky font-mono tabular-nums">
                Avg: {computedScAvg.toFixed(1)} / 5.0
              </span>
            </div>

            {/* Dynamic Editable Criteria Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {scCriteria.map((row) => (
                <div key={row.id} className="rounded-xl border border-slate-800 bg-[#0b1220] p-3">
                  <div className="flex items-center justify-between gap-2 text-[13px] mb-2">
                    <span className="font-semibold text-slate-200 truncate">{row.label}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums font-semibold text-emerald-300">
                        {row.score}/5
                      </span>
                      {scCriteria.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCriterion(row.id)}
                          aria-label={`Remove ${row.label}`}
                          title="Remove criterion"
                          className="rounded-md px-1.5 py-0.5 text-[13px] font-semibold text-slate-400 hover:text-rose-300 hover:bg-rose-500/[0.12] transition cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setScCriteria((prev) =>
                            prev.map((c) => (c.id === row.id ? { ...c, score: n } : c))
                          )
                        }
                        className={`flex-1 rounded-lg py-1 text-[13px] font-mono tabular-nums font-bold transition cursor-pointer ${
                          row.score >= n
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Add Custom Criterion Row */}
            {scCriteria.length < 12 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCriterionLabel}
                  onChange={(e) => setNewCriterionLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddCriterion()
                    }
                  }}
                  maxLength={60}
                  placeholder="Add custom criterion (e.g., Active CPA License, Kubernetes Ops)..."
                  className="flex-1 rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  data-add-scorecard-criterion="true"
                  onClick={handleAddCriterion}
                  className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-200 transition cursor-pointer shrink-0"
                >
                  + Add Criterion
                </button>
              </div>
            )}

            {/* Interviewer Name */}
            <div>
              <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                Interviewer Name
              </label>
              <input
                type="text"
                value={scInterviewer}
                onChange={(e) => setScInterviewer(e.target.value)}
                placeholder="Interviewer name"
                className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Full-Width Expandable Interview Feedback & Key Takeaways */}
            <div>
              <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                Interview Feedback &amp; Key Takeaways
              </label>
              <textarea
                rows={4}
                name="scorecard_takeaway"
                value={scTakeaway}
                onChange={(e) => setScTakeaway(e.target.value)}
                maxLength={2500}
                placeholder="Capture strengths, technical depth, risks, and next-round focus areas..."
                className="w-full min-h-[108px] resize-y rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[15px] leading-relaxed text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {scFeedback && (
              <p
                className={`text-sm font-medium ${
                  scFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {scFeedback.text}
              </p>
            )}

            <div className="flex justify-end">
              {viewerPerms.canSubmitScorecard ? (
                <button
                  type="button"
                  data-save-scorecard="true"
                  disabled={savingSc}
                  onClick={handleSaveScorecard}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
                >
                  {savingSc ? 'Saving...' : 'Save Scorecard'}
                </button>
              ) : (
                <span className="ss-pill-amber">
                  Scorecard Submission Restricted for Your Seat
                </span>
              )}
            </div>

            {dossier.scorecards?.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] divide-y divide-slate-800/80 overflow-hidden">
                {dossier.scorecards.map((sc) => {
                  const isAuthor =
                    Boolean(currentUserEmail) &&
                    String(sc.interviewer_email || '').trim().toLowerCase() ===
                      currentUserEmail.trim().toLowerCase()
                  const canDeleteEntry =
                    isAuthor || viewerPerms.canManageTeamScorecards
                  const displayCriteria: ScorecardCriterionRating[] =
                    Array.isArray(sc.criteria) && sc.criteria.length > 0
                      ? sc.criteria
                      : [
                          { id: 'role_skill_match', label: 'Role Skill Match', score: sc.ratings.role_skill_match },
                          { id: 'problem_solving', label: 'Problem Solving', score: sc.ratings.problem_solving },
                          { id: 'communication', label: 'Communication', score: sc.ratings.communication },
                          { id: 'team_pace_fit', label: 'Team & Pace Fit', score: sc.ratings.team_pace_fit },
                        ]

                  return (
                    <div
                      key={sc.id}
                      data-scorecard-entry={sc.id}
                      className="px-3.5 py-3 text-[13px] text-slate-300 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              sc.signal === 'advance'
                                ? 'ss-pill-emerald font-mono tabular-nums'
                                : 'ss-pill-rose font-mono tabular-nums'
                            }
                          >
                            {sc.signal === 'advance' ? 'Advance' : 'Pass'} · {sc.average_score}/5
                          </span>
                          {sc.template_name && (
                            <span className="ss-pill-slate">{sc.template_name}</span>
                          )}
                          <span className="text-slate-300">by {sc.interviewer_name}</span>
                          <span className="font-mono tabular-nums text-slate-400">
                            ({formatCentralTimestamp(sc.created_at)})
                          </span>
                        </div>

                        {canDeleteEntry && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {confirmDeleteScId === sc.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={deletingScId === sc.id}
                                  onClick={() => handleDeleteScorecardEntry(sc.id)}
                                  className="rounded-lg bg-rose-500/[0.12] hover:bg-rose-500/20 px-2.5 py-1 text-[13px] font-semibold text-rose-300 transition cursor-pointer"
                                >
                                  {deletingScId === sc.id ? 'Removing...' : 'Confirm Delete'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteScId(null)}
                                  className="rounded-lg border border-slate-800 bg-[#0f172a] px-2.5 py-1 text-[13px] font-semibold text-slate-400 hover:text-slate-200 transition cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                data-delete-scorecard={sc.id}
                                onClick={() => setConfirmDeleteScId(sc.id)}
                                className="rounded-lg px-2 py-1 text-[13px] font-semibold text-slate-400 hover:text-rose-300 hover:bg-rose-500/[0.12] transition cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {displayCriteria.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1.5 rounded-full bg-slate-800/70 px-2.5 py-0.5 text-[13px] text-slate-300"
                          >
                            <span>{c.label}</span>
                            <span className="font-mono tabular-nums font-semibold text-emerald-300">
                              {c.score}/5
                            </span>
                          </span>
                        ))}
                      </div>

                      {sc.takeaway ? (
                        <p className="text-[15px] text-slate-200 leading-relaxed whitespace-pre-wrap">
                          {sc.takeaway}
                        </p>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. FORMAL OFFER / ENGAGEMENT & READY-FOR-PAYROLL PACKET (Hidden & Masked for Interviewers) */}
      {viewerPerms.canViewCompensationAndOffers && (
      <div
        ref={registerPanelRef('offer')}
        data-wave2-section="offer"
        data-open={openKey === 'offer' ? 'true' : 'false'}
        className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        {renderHeader(
          'offer',
          '4',
          'Offer / Engagement Letter & Payroll Packet',
          offerStatusSummary
        )}
        {openKey === 'offer' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-3.5">
            {dossier.formalOffer?.status === 'signed' ? (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4 space-y-3">
                <div>
                  <span className="ss-pill-emerald">
                    ✓ Electronically Signed &amp; Locked
                  </span>
                  <p className="text-[15px] font-bold text-white mt-2">
                    {dossier.formalOffer.signed_legal_name} — {dossier.formalOffer.role_title}
                  </p>
                  <p className="text-sm font-mono tabular-nums text-slate-300 mt-1">
                    {dossier.formalOffer.compensation} · Start: {dossier.formalOffer.target_start_date} · Signed{' '}
                    {dossier.formalOffer.signed_at_cst || dossier.formalOffer.signed_at}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {viewerPerms.canDraftOrSendOffer ? (
                    <a
                      href={`/api/employer/payroll-packet/${encodeURIComponent(dossier.id)}`}
                      data-download-payroll-packet="true"
                      className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition"
                    >
                      Download Ready-for-Payroll Packet (ZIP)
                    </a>
                  ) : (
                    <span className="ss-pill-amber">
                      View-Only Offer Access · Payroll Export Restricted
                    </span>
                  )}
                  <a
                    href={`/api/offers/signed-pdf/${encodeURIComponent(dossier.id)}`}
                    data-download-signed-pdf="true"
                    className="inline-flex items-center justify-center rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-4 py-2 text-sm font-semibold text-sky-300 transition"
                  >
                    Locked Signed PDF
                  </a>
                </div>
                <p className="text-[13px] text-slate-400 leading-relaxed">
                  Includes Signed Offer PDF + Audit Certificate, Resume, Verified Identity Confirmation, and Gusto/QuickBooks/ADP/Paychex CSV. Tax &amp; I-9 onboarding run directly in your payroll platform.
                </p>
              </div>
            ) : (
              <>
                {/* Existing Unsigned / Expired / Withdrawn Offer Status + Extend / Withdraw Controls */}
                {dossier.formalOffer && dossier.formalOffer.status !== 'declined' && (
                  <div
                    data-offer-lifecycle-bar="true"
                    className={`rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 space-y-3 ${
                      offerIsWithdrawn
                        ? 'ss-rail-rose'
                        : offerIsExpired
                        ? 'ss-rail-amber'
                        : 'ss-rail-sky'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={
                            offerIsWithdrawn
                              ? 'ss-pill-rose'
                              : offerIsExpired
                              ? 'ss-pill-amber'
                              : 'ss-pill-sky'
                          }
                        >
                          {offerIsWithdrawn
                            ? 'Offer Withdrawn'
                            : offerIsExpired
                            ? 'Offer Expired'
                            : `Active Offer Sent (v${dossier.formalOffer.version})`}
                        </span>
                        <span className="text-[13px] text-slate-300">
                          {getFormalOfferModeLabel(dossier.formalOffer.mode)} · Expires{' '}
                          <span className="font-mono tabular-nums text-slate-100">
                            {dossier.formalOffer.expiration_date}
                          </span>{' '}
                          (11:59 PM CT)
                        </span>
                      </div>
                    </div>

                    {offerIsWithdrawn ? (
                      <p className="text-[13px] text-slate-400">
                        This offer was withdrawn and can no longer be signed. You can draft and send a revised offer below anytime.
                      </p>
                    ) : viewerPerms.canDraftOrSendOffer ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-[12px] font-semibold text-slate-400">
                            Extend Deadline:
                          </label>
                          <input
                            type="date"
                            aria-label="New offer expiration date"
                            data-extend-offer-date-input="true"
                            min={getTodayCentralYmd()}
                            value={extendDeadlineDraft}
                            onChange={(e) => setExtendDeadlineDraft(e.target.value)}
                            className="rounded-lg border border-slate-800 bg-[#0f172a] px-2.5 py-1 text-[13px] font-mono tabular-nums text-white focus:border-emerald-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            data-extend-offer-deadline-btn="true"
                            disabled={extendingDeadline}
                            onClick={handleExtendOfferDeadline}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-[13px] font-semibold text-white transition cursor-pointer"
                          >
                            {extendingDeadline ? 'Updating...' : 'Update Deadline'}
                          </button>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {confirmWithdrawOpen ? (
                            <>
                              <button
                                type="button"
                                data-confirm-withdraw-offer-btn="true"
                                disabled={withdrawingOffer}
                                onClick={handleWithdrawOffer}
                                className="rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 px-3 py-1.5 text-[13px] font-semibold text-white transition cursor-pointer"
                              >
                                {withdrawingOffer ? 'Withdrawing...' : 'Confirm Withdraw'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmWithdrawOpen(false)}
                                className="rounded-lg border border-slate-800 bg-[#0f172a] px-2.5 py-1.5 text-[13px] font-semibold text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              data-withdraw-offer-btn="true"
                              onClick={() => setConfirmWithdrawOpen(true)}
                              className="rounded-lg border border-rose-500/40 bg-rose-500/[0.12] hover:bg-rose-500/20 px-3 py-1.5 text-[13px] font-semibold text-rose-300 transition cursor-pointer"
                            >
                              Withdraw Unsigned Offer
                            </button>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    data-offer-mode="w2_offer"
                    onClick={() => setOfferMode('w2_offer')}
                    className={`rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition cursor-pointer ${
                      offerMode === 'w2_offer'
                        ? 'border-emerald-500/50 bg-emerald-500/[0.12] text-emerald-300'
                        : 'border-slate-800 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Direct W-2 Offer
                  </button>
                  <button
                    type="button"
                    data-offer-mode="contract_to_hire"
                    onClick={() => setOfferMode('contract_to_hire')}
                    className={`rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition cursor-pointer ${
                      offerMode === 'contract_to_hire'
                        ? 'border-amber-500/50 bg-amber-500/[0.12] text-amber-300'
                        : 'border-slate-800 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Contract-to-Hire
                  </button>
                  <button
                    type="button"
                    data-offer-mode="contractor_1099_c2c"
                    onClick={() => setOfferMode('contractor_1099_c2c')}
                    className={`rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition cursor-pointer ${
                      offerMode === 'contractor_1099_c2c'
                        ? 'border-sky-500/50 bg-sky-500/[0.12] text-sky-300'
                        : 'border-slate-800 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    1099 / C2C Engagement
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      1. Role / Engagement Title *
                    </label>
                    <input
                      type="text"
                      name="offer_role_title"
                      value={offerRoleTitle}
                      onChange={(e) => setOfferRoleTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      {offerMode === 'contract_to_hire'
                        ? '2. Contract Rate & Pay Cadence *'
                        : '2. Compensation & Pay Cadence *'}
                    </label>
                    <input
                      type="text"
                      name="offer_compensation"
                      value={offerComp}
                      onChange={(e) => setOfferComp(e.target.value)}
                      placeholder={
                        offerMode === 'contract_to_hire'
                          ? '$85 / hr bi-weekly contract rate'
                          : '$150,000 / year salaried'
                      }
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  {offerMode === 'contract_to_hire' && (
                    <>
                      <div>
                        <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                          Initial Contract Period *
                        </label>
                        <input
                          type="text"
                          name="offer_contract_duration"
                          value={offerContractDuration}
                          onChange={(e) => setOfferContractDuration(e.target.value)}
                          placeholder="e.g., 90 days (3 months)"
                          className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                          Target Direct W-2 Conversion Terms *
                        </label>
                        <input
                          type="text"
                          name="offer_conversion_terms"
                          value={offerConversionTerms}
                          onChange={(e) => setOfferConversionTerms(e.target.value)}
                          placeholder="e.g., Target Direct W-2 at $155,000/yr ($0 conversion fee)"
                          className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      3. Target Start Date *
                    </label>
                    <input
                      type="text"
                      name="offer_start_date"
                      value={offerStart}
                      onChange={(e) => setOfferStart(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      4. Work Arrangement &amp; Location *
                    </label>
                    <input
                      type="text"
                      name="offer_work_arrangement"
                      value={offerWorkArr}
                      onChange={(e) => setOfferWorkArr(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      5. Reporting Contact / Manager *
                    </label>
                    <input
                      type="text"
                      name="offer_reporting_manager"
                      value={offerManager}
                      onChange={(e) => setOfferManager(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                      6. Offer Expiration Date (CT) *
                    </label>
                    <input
                      type="date"
                      name="offer_expiration_date"
                      value={offerExp}
                      onChange={(e) => setOfferExp(e.target.value)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-[13px] text-slate-300 leading-relaxed cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offerContingency}
                    onChange={(e) => setOfferContingency(e.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    Contingent on completion of employer&apos;s standard off-platform reference or background verification
                  </span>
                </label>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[13px] font-semibold text-slate-400">
                      Editable Plain-English Letter Body
                    </label>
                    <button
                      type="button"
                      onClick={() => handleResetOfferBody()}
                      className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Reset from Fields
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={offerBody}
                    onChange={(e) => setOfferBody(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[15px] text-white leading-relaxed focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                {offerFeedback && (
                  <p
                    className={`text-sm font-medium ${
                      offerFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {offerFeedback.text}
                  </p>
                )}

                <div className="flex justify-end">
                  {viewerPerms.canDraftOrSendOffer ? (
                    <button
                      type="button"
                      data-send-formal-offer="true"
                      disabled={sendingOffer}
                      onClick={handleSendOffer}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
                    >
                      {sendingOffer ? 'Sending Offer...' : 'Send Formal Offer / Engagement'}
                    </button>
                  ) : (
                    <span className="ss-pill-amber">
                      View-Only Compensation Access · Sending Offers Restricted
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      )}
    </div>
  )
}
