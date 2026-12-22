'use client'

import { useState, useEffect, type RefObject } from 'react'
import Link from 'next/link'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import {
  AiInterviewBrief,
  BookingInviteEvent,
  FormalOfferMode,
  FormalOfferRecord,
  StructuredScorecard,
  draftDefaultOfferLetterBody,
  formatCentralTimestamp,
} from '@/lib/employer-ats'
import {
  generateAiInterviewBriefAction,
  saveStructuredScorecardAction,
  sendFormalOfferAction,
  sendInterviewBookingInviteAction,
} from '@/app/dashboard/employer-ats-wave2-actions'
import { UnifiedPipelineCardItem } from '@/app/dashboard/employer-ats-actions'
import {
  EmployerAtsRole,
  getEmployerRolePermissions,
} from '@/lib/employer-rbac'

type Wave2SectionKey = 'brief' | 'booking' | 'scorecard' | 'offer'

export default function EmployerDossierWave2Accordion({
  dossier,
  orgName,
  currentUserEmail,
  viewerAtsRole = 'admin',
  teamBookingLinks,
  scrollContainerRef,
  stickyHeaderRef,
  onDossierUpdated,
}: {
  dossier: UnifiedPipelineCardItem
  orgName: string
  currentUserEmail: string
  viewerAtsRole?: EmployerAtsRole
  teamBookingLinks: Array<{ email: string; bookingUrl: string }>
  scrollContainerRef?: RefObject<HTMLElement | null>
  stickyHeaderRef?: RefObject<HTMLElement | null>
  onDossierUpdated: (patch: Partial<UnifiedPipelineCardItem>) => void
}) {
  const viewerPerms = getEmployerRolePermissions(viewerAtsRole)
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

  // Section 2: Booking Invite
  const defaultSeatUrl =
    teamBookingLinks.find((t) => t.email.toLowerCase() === currentUserEmail.toLowerCase())
      ?.bookingUrl ||
    teamBookingLinks[0]?.bookingUrl ||
    ''
  const [bookingUrl, setBookingUrl] = useState(defaultSeatUrl)
  const [bookingInterviewer, setBookingInterviewer] = useState(
    dossier.interviewerName || currentUserEmail.split('@')[0] || 'Hiring Manager'
  )
  const [saveBookingToSeat, setSaveBookingToSeat] = useState(!defaultSeatUrl)
  const [showInvitePreview, setShowInvitePreview] = useState(false)
  const [bookingMessage, setBookingMessage] = useState('')
  const [sendingInvite, setSendingInvite] = useState(false)
  const [bookingFeedback, setBookingFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Section 3: Structured Scorecard
  const [scSignal, setScSignal] = useState<'advance' | 'pass'>('advance')
  const [scSkill, setScSkill] = useState(4)
  const [scProblem, setScProblem] = useState(4)
  const [scComm, setScComm] = useState(4)
  const [scPace, setScPace] = useState(4)
  const [scTakeaway, setScTakeaway] = useState('')
  const [scInterviewer, setScInterviewer] = useState(
    dossier.interviewerName || currentUserEmail.split('@')[0] || 'Hiring Manager'
  )
  const [savingSc, setSavingSc] = useState(false)
  const [scFeedback, setScFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Section 4: Formal Offer / Engagement Builder
  const existingOffer = dossier.formalOffer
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
    existingOffer?.expiration_date || '2027-01-05'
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
        expirationDate: existingOffer?.expiration_date || '2027-01-05',
        includeContingency: existingOffer?.include_contingency ?? false,
      })
  )
  const [sendingOffer, setSendingOffer] = useState(false)
  const [offerFeedback, setOfferFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Reset state when switching to a different dossier
  useEffect(() => {
    setBrief(dossier.aiInterviewBrief)
    setBriefError(null)
    setBookingFeedback(null)
    setScFeedback(null)
    setOfferFeedback(null)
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
    setOfferExp(fo?.expiration_date || '2027-01-05')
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
          expirationDate: fo?.expiration_date || '2027-01-05',
          includeContingency: fo?.include_contingency ?? false,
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

  const computedScAvg =
    Math.round(((scSkill + scProblem + scComm + scPace) / 4) * 10) / 10

  const handleSaveScorecard = async () => {
    setSavingSc(true)
    setScFeedback(null)
    try {
      const res = await saveStructuredScorecardAction({
        applicationId: dossier.id,
        signal: scSignal,
        ratings: {
          role_skill_match: scSkill,
          problem_solving: scProblem,
          communication: scComm,
          team_pace_fit: scPace,
        },
        takeaway: scTakeaway,
        interviewerName: scInterviewer,
      })
      if (!res.ok || !res.scorecard) {
        setScFeedback({ type: 'err', text: res.error || 'Could not save scorecard.' })
      } else {
        const nextList: StructuredScorecard[] = [res.scorecard, ...(dossier.scorecards || [])]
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

  const handleResetOfferBody = () => {
    setOfferBody(
      draftDefaultOfferLetterBody({
        mode: offerMode,
        companyName: orgName,
        professionalName: dossier.fullName,
        roleTitle: offerRoleTitle,
        compensation: offerComp,
        targetStartDate: offerStart,
        workArrangement: offerWorkArr,
        reportingManager: offerManager,
        expirationDate: offerExp,
        includeContingency: offerContingency,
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
          text: `Formal ${res.offer.mode === 'w2_offer' ? 'Direct W-2 Offer' : '1099 / C2C Engagement'} sent (v${res.offer.version}) — awaiting Professional e-signature.`,
        })
      }
    } catch {
      setOfferFeedback({ type: 'err', text: 'Network error sending formal offer.' })
    } finally {
      setSendingOffer(false)
    }
  }

  const latestSc = dossier.scorecards?.[0] || null
  const offerStatusSummary = dossier.formalOffer
    ? dossier.formalOffer.status === 'signed'
      ? `Signed & Locked (${dossier.formalOffer.signed_legal_name || 'Verified'}) · Ready for Payroll`
      : dossier.formalOffer.status === 'declined'
      ? `Declined · v${dossier.formalOffer.version}`
      : `Pending Signature · ${dossier.formalOffer.compensation}`
    : 'Draft W-2 Offer or 1099 / C2C Engagement ($0 commission)'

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
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/40 transition cursor-pointer"
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <span className="h-6 w-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[11px] font-extrabold flex items-center justify-center shrink-0">
            {num}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white">{title}</p>
            <p className="text-[11px] text-slate-400 truncate">{summary}</p>
          </div>
        </div>
        <span
          data-wave2-label={key}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold shrink-0 ${
            isOpen
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-700 bg-[#0b1220] text-slate-300'
          }`}
        >
          <span>{isOpen ? 'Collapse' : 'Expand'}</span>
          <svg
            className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`}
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
    <div className="space-y-2.5">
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
          <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3">
            {loadingBrief ? (
              <p className="text-xs text-slate-400 py-2">Generating role-grounded Fit &amp; Gap Brief...</p>
            ) : briefError ? (
              <p className="text-xs text-rose-300">{briefError}</p>
            ) : brief ? (
              <>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    3-Bullet Fit &amp; Gap Brief
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-200 leading-relaxed list-disc pl-4">
                    {brief.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    4 Tailored Interview Questions
                  </p>
                  <ol className="space-y-1.5 text-xs text-slate-300 leading-relaxed list-decimal pl-4">
                    {brief.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ol>
                </div>
              </>
            ) : null}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={loadingBrief}
                onClick={() => handleGenerateBrief(true)}
                className="rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                {loadingBrief ? 'Refreshing...' : 'Refresh Brief'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. 1-CLICK CALENDAR BOOKING INVITE (Hidden for Interviewers) */}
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
          '1-Click Interview Booking Invite',
          dossier.bookingInvites?.length
            ? `${dossier.bookingInvites.length} invite${dossier.bookingInvites.length === 1 ? '' : 's'} sent`
            : bookingUrl
            ? 'Booking link ready · Auto-advances to Interviewing'
            : 'Add your calendar link to send in 1 click'
        )}
        {openKey === 'booking' && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3">
            {teamBookingLinks.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Team Seat Calendar Link
                </label>
                <select
                  value={bookingUrl}
                  onChange={(e) => setBookingUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                >
                  {teamBookingLinks.map((t) => (
                    <option key={t.email} value={t.bookingUrl}>
                      {t.email} ({t.bookingUrl})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Booking URL (HTTPS) *
                </label>
                <input
                  type="url"
                  name="booking_invite_url"
                  value={bookingUrl}
                  onChange={(e) => setBookingUrl(e.target.value)}
                  placeholder="https://calendly.com/your-name"
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Interviewer Name
                </label>
                <input
                  type="text"
                  value={bookingInterviewer}
                  onChange={(e) => setBookingInterviewer(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveBookingToSeat}
                  onChange={(e) => setSaveBookingToSeat(e.target.checked)}
                />
                Save link to my seat profile
              </label>
              <Link
                href="/dashboard/employer/company?section=seats"
                className="text-sky-400 hover:text-sky-300 font-bold"
              >
                Manage Seat Links →
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setShowInvitePreview((p) => !p)}
              className="text-[11px] font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              {showInvitePreview ? '▾ Hide Email Preview' : '▸ Preview / Customize Invite Message'}
            </button>

            {showInvitePreview && (
              <textarea
                rows={2}
                value={bookingMessage}
                onChange={(e) => setBookingMessage(e.target.value)}
                placeholder={`${bookingInterviewer} at ${orgName} would like to schedule an interview for ${dossier.jobTitle}.`}
                className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
              />
            )}

            {bookingFeedback && (
              <p
                className={`text-[11px] font-semibold ${
                  bookingFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {bookingFeedback.text}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                data-send-booking-invite="true"
                disabled={sendingInvite}
                onClick={handleSendBookingInvite}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                {sendingInvite ? 'Sending Invite...' : '1-Click Send Interview Invite'}
              </button>
            </div>

            {dossier.bookingInvites?.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-1">
                {dossier.bookingInvites.slice(0, 3).map((ev) => (
                  <p key={ev.id} className="text-[11px] text-slate-400">
                    ✓ Sent by <strong className="text-slate-200">{ev.sent_by}</strong> on{' '}
                    {formatCentralTimestamp(ev.sent_at)}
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
            : 'Rate 4 criteria (1–5) + Advance / Pass signal'
        )}
        {openKey === 'scorecard' && (
          <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  data-scorecard-signal="advance"
                  onClick={() => setScSignal('advance')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    scSignal === 'advance'
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-[#0b1220] text-slate-400'
                  }`}
                >
                  👍 Advance
                </button>
                <button
                  type="button"
                  data-scorecard-signal="pass"
                  onClick={() => setScSignal('pass')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    scSignal === 'pass'
                      ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                      : 'border-slate-700 bg-[#0b1220] text-slate-400'
                  }`}
                >
                  👎 Pass
                </button>
              </div>
              <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-extrabold text-sky-300">
                Avg: {computedScAvg} / 5.0
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Role Skill Match', val: scSkill, set: setScSkill },
                { label: 'Problem Solving', val: scProblem, set: setScProblem },
                { label: 'Communication', val: scComm, set: setScComm },
                { label: 'Team & Pace Fit', val: scPace, set: setScPace },
              ].map((row) => (
                <div key={row.label} className="rounded-lg border border-slate-800 bg-[#0b1220] p-2.5">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="font-bold text-slate-300">{row.label}</span>
                    <span className="font-mono text-emerald-300">{row.val}/5</span>
                  </div>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => row.set(n)}
                        className={`flex-1 rounded py-0.5 text-[11px] font-bold cursor-pointer ${
                          row.val >= n
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={scInterviewer}
                onChange={(e) => setScInterviewer(e.target.value)}
                placeholder="Interviewer name"
                className="rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
              />
              <input
                type="text"
                name="scorecard_takeaway"
                value={scTakeaway}
                onChange={(e) => setScTakeaway(e.target.value)}
                placeholder="Key scorecard takeaway..."
                className="rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
              />
            </div>

            {scFeedback && (
              <p
                className={`text-[11px] font-semibold ${
                  scFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {scFeedback.text}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                data-save-scorecard="true"
                disabled={savingSc}
                onClick={handleSaveScorecard}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                {savingSc ? 'Saving...' : 'Save Scorecard'}
              </button>
            </div>

            {dossier.scorecards?.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                {dossier.scorecards.slice(0, 3).map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2 text-[11px] text-slate-300"
                  >
                    <span
                      className={`font-extrabold ${
                        sc.signal === 'advance' ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {sc.signal === 'advance' ? 'Advance' : 'Pass'} · {sc.average_score}/5
                    </span>{' '}
                    by {sc.interviewer_name} ({formatCentralTimestamp(sc.created_at)})
                    {sc.takeaway ? <p className="text-slate-400 mt-0.5">{sc.takeaway}</p> : null}
                  </div>
                ))}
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
          <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3">
            {dossier.formalOffer?.status === 'signed' ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 space-y-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-300">
                    ✓ Electronically Signed &amp; Locked
                  </span>
                  <p className="text-sm font-extrabold text-white mt-1.5">
                    {dossier.formalOffer.signed_legal_name} — {dossier.formalOffer.role_title}
                  </p>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {dossier.formalOffer.compensation} · Start: {dossier.formalOffer.target_start_date} · Signed{' '}
                    {dossier.formalOffer.signed_at_cst || dossier.formalOffer.signed_at}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/employer/payroll-packet/${encodeURIComponent(dossier.id)}`}
                    data-download-payroll-packet="true"
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white transition"
                  >
                    Download Ready-for-Payroll Packet (ZIP)
                  </a>
                  <a
                    href={`/api/offers/signed-pdf/${encodeURIComponent(dossier.id)}`}
                    data-download-signed-pdf="true"
                    className="inline-flex items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3.5 py-2 text-xs font-bold text-sky-300 transition"
                  >
                    Locked Signed PDF
                  </a>
                </div>
                <p className="text-[11px] text-slate-400">
                  Includes Signed Offer PDF + Audit Certificate, Resume, Verified Identity Confirmation, and Gusto/QuickBooks/ADP/Paychex CSV. Tax &amp; I-9 onboarding run directly in your payroll platform.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOfferMode('w2_offer')}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                      offerMode === 'w2_offer'
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-700 bg-[#0b1220] text-slate-400'
                    }`}
                  >
                    Direct W-2 Offer ($0 Commission)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOfferMode('contractor_1099_c2c')}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                      offerMode === 'contractor_1099_c2c'
                        ? 'border-sky-500 bg-sky-500/15 text-sky-200'
                        : 'border-slate-700 bg-[#0b1220] text-slate-400'
                    }`}
                  >
                    1099 / C2C Engagement ($0 Commission)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      1. Role / Engagement Title *
                    </label>
                    <input
                      type="text"
                      name="offer_role_title"
                      value={offerRoleTitle}
                      onChange={(e) => setOfferRoleTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      2. Compensation &amp; Pay Cadence *
                    </label>
                    <input
                      type="text"
                      name="offer_compensation"
                      value={offerComp}
                      onChange={(e) => setOfferComp(e.target.value)}
                      placeholder="$150,000 / year salaried"
                      className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      3. Target Start Date *
                    </label>
                    <input
                      type="text"
                      name="offer_start_date"
                      value={offerStart}
                      onChange={(e) => setOfferStart(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      4. Work Arrangement &amp; Location *
                    </label>
                    <input
                      type="text"
                      name="offer_work_arrangement"
                      value={offerWorkArr}
                      onChange={(e) => setOfferWorkArr(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      5. Reporting Contact / Manager *
                    </label>
                    <input
                      type="text"
                      name="offer_reporting_manager"
                      value={offerManager}
                      onChange={(e) => setOfferManager(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      6. Offer Expiration Date *
                    </label>
                    <input
                      type="text"
                      name="offer_expiration_date"
                      value={offerExp}
                      onChange={(e) => setOfferExp(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offerContingency}
                    onChange={(e) => setOfferContingency(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Contingent on completion of employer&apos;s standard off-platform reference or background verification
                  </span>
                </label>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-400">
                      Editable Plain-English Letter Body
                    </label>
                    <button
                      type="button"
                      onClick={handleResetOfferBody}
                      className="text-[11px] font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Reset from Fields
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={offerBody}
                    onChange={(e) => setOfferBody(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white leading-relaxed"
                  />
                </div>

                {offerFeedback && (
                  <p
                    className={`text-[11px] font-semibold ${
                      offerFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {offerFeedback.text}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    data-send-formal-offer="true"
                    disabled={sendingOffer}
                    onClick={handleSendOffer}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    {sendingOffer ? 'Sending Offer...' : 'Send Formal Offer / Engagement'}
                  </button>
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
