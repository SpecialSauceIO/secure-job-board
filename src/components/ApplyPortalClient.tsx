'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useShiftGateSession } from '@shiftgate/connect/react'
import { ShiftGateTrapLayer } from '@/components/ShiftGateTrapLayer'
import {
  evaluateBridgePreStripeResumeTrueFitAction,
  redeemEmployerTalentShieldLinkAction,
  savePostApplyPrivacyChoiceAction,
} from '@/app/dashboard/actions'
import {
  clearBridgeReturnCookie,
  persistBridgeReturnCookie,
} from '@/app/signup/actions'
import { recordFrontDoorChannelEventAction } from '@/app/dashboard/employer-ats-wave3-actions'
import {
  normalizeChannelTag,
  resolveChannelSourceFromParams,
  sanitizeReferralSeatCode,
} from '@/lib/ats-channel-attribution'
import { BRIDGE_RETURN_STORAGE_KEY } from '@/lib/trusted-origin'
import type { PublicApplyPortalData } from '@/lib/apply-portal'
import type { ProfessionalDirectoryVisibility } from '@/lib/ecosystem-scope'

export interface ApplyPortalViewerState {
  authenticated: boolean
  viewerRole: 'professional' | 'employer' | null
  fullName: string | null
  email: string | null
  isIdVerified: boolean
  hasStructuredSkills: boolean
  directoryVisibility: ProfessionalDirectoryVisibility
  alreadyRedeemed: boolean
  existingReferenceId: string | null
  existingPostVerifyRedirectUrl: string | null
  existingDestinationUrl: string | null
  lockedBelowThreshold: boolean
  preStripePassed: boolean
  preStripeWaived: boolean
}

function renderFormattedDescription(text: string) {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)

  if (blocks.length === 0) {
    return (
      <p className="text-sm text-slate-400">
        Full position details are available upon application.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {blocks.map((block, idx) => {
        const lines = block
          .split(/\n/)
          .map((l) => l.trim())
          .filter(Boolean)
        const bulletLines = lines.filter((l) => /^[-•*]\s+/.test(l))
        if (bulletLines.length >= Math.max(1, lines.length - 1) && bulletLines.length > 0) {
          const headingLine = !/^[-•*]\s+/.test(lines[0]) ? lines[0] : null
          return (
            <div key={idx} className="space-y-2">
              {headingLine && (
                <h3 className="text-sm sm:text-base font-bold text-white">{headingLine}</h3>
              )}
              <ul className="space-y-1.5 pl-4 list-disc marker:text-emerald-400 text-sm text-slate-300 leading-relaxed">
                {bulletLines.map((bl, bIdx) => (
                  <li key={bIdx}>{bl.replace(/^[-•*]\s+/, '')}</li>
                ))}
              </ul>
            </div>
          )
        }
        if (lines.length === 1 && lines[0].length < 80 && lines[0].endsWith(':')) {
          return (
            <h3 key={idx} className="text-sm sm:text-base font-bold text-white pt-2">
              {lines[0].replace(/:$/, '')}
            </h3>
          )
        }
        return (
          <p key={idx} className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
            {block}
          </p>
        )
      })}
    </div>
  )
}

export default function ApplyPortalClient({
  portal,
  initialViewer,
  initialIdentityComplete,
  initialSrc,
  initialRef,
}: {
  portal: PublicApplyPortalData
  initialViewer: ApplyPortalViewerState
  initialIdentityComplete?: boolean
  initialSrc?: string | null
  initialRef?: string | null
}) {
  const initialPortalRef = useRef(portal)
  const { handshake: sgHandshake, acquireToken: acquireShiftGateToken } =
    useShiftGateSession()
  const effectivePortal = portal.active && portal.role ? portal : initialPortalRef.current
  const token = effectivePortal.token
  const role = effectivePortal.role
  const companyName = effectivePortal.companyName

  const [viewer, setViewer] = useState<ApplyPortalViewerState>(initialViewer)
  const [channelSource, setChannelSource] = useState<string>(
    normalizeChannelTag(initialSrc || (initialRef ? 'referral' : 'direct'))
  )
  const [referralSeatCode, setReferralSeatCode] = useState<string | null>(
    sanitizeReferralSeatCode(initialRef)
  )
  const returnPath = (() => {
    const qs = new URLSearchParams()
    if (channelSource && channelSource !== 'direct') qs.set('src', channelSource)
    if (referralSeatCode) qs.set('ref', referralSeatCode)
    const suffix = qs.toString()
    return `/apply/${encodeURIComponent(token)}${suffix ? `?${suffix}` : ''}`
  })()
  const intakeLoggedRef = useRef(false)
  const autoRedeemAttemptedRef = useRef(false)

  // Guest Step 1 fields
  const [guestFullName, setGuestFullName] = useState(initialViewer.fullName || '')
  const [guestEmail, setGuestEmail] = useState(initialViewer.email || '')
  const [guestPhone, setGuestPhone] = useState('')
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const resumeInputRef = useRef<HTMLInputElement | null>(null)
  const [applicantNote, setApplicantNote] = useState('')

  // Step & status state
  const [submitting, setSubmitting] = useState(false)
  const [identitySyncing, setIdentitySyncing] = useState(Boolean(initialIdentityComplete))
  const [identityProcessingNote, setIdentityProcessingNote] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [alreadyVerifiedEmailPrompt, setAlreadyVerifiedEmailPrompt] = useState<string | null>(null)
  const [belowThresholdClosed, setBelowThresholdClosed] = useState(
    Boolean(initialViewer.lockedBelowThreshold)
  )
  const [readyForIdentity, setReadyForIdentity] = useState(
    Boolean(
      initialViewer.preStripePassed ||
        (role?.bridgeGateMode === 'identity_fast_pass' && initialViewer.authenticated)
    )
  )
  const [waiverApproved, setWaiverApproved] = useState(Boolean(initialViewer.preStripeWaived))

  // Delivered + Option C state
  const [delivered, setDelivered] = useState<{
    referenceId: string
    organizationName: string
    postVerifyRedirectUrl: string | null
    destinationUrl: string
  } | null>(
    initialViewer.alreadyRedeemed && initialViewer.existingReferenceId
      ? {
          referenceId: initialViewer.existingReferenceId,
          organizationName: companyName,
          postVerifyRedirectUrl: initialViewer.existingPostVerifyRedirectUrl,
          destinationUrl: initialViewer.existingDestinationUrl || '/dashboard/applications',
        }
      : null
  )
  const [selectedPrivacyChoice, setSelectedPrivacyChoice] =
    useState<ProfessionalDirectoryVisibility>(
      initialViewer.directoryVisibility || 'this_application_only'
    )
  const [savingPrivacyChoice, setSavingPrivacyChoice] = useState(false)
  const [savedPrivacyChoice, setSavedPrivacyChoice] =
    useState<ProfessionalDirectoryVisibility | null>(null)
  const [privacyChoiceNotice, setPrivacyChoiceNotice] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  // Desktop reminder helper
  const [desktopLinkOpen, setDesktopLinkOpen] = useState(false)
  const [desktopLinkEmail, setDesktopLinkEmail] = useState('')
  const [desktopLinkSending, setDesktopLinkSending] = useState(false)
  const [desktopLinkMsg, setDesktopLinkMsg] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  // Phase 3: Compact Self-Help & Blocker Drawer (collapsed by default)
  const [helpDrawerOpen, setHelpDrawerOpen] = useState(false)
  const [blockerFormOpen, setBlockerFormOpen] = useState(false)
  const [blockerFullName, setBlockerFullName] = useState(initialViewer.fullName || '')
  const [blockerEmail, setBlockerEmail] = useState(initialViewer.email || '')
  const [blockerIssueType, setBlockerIssueType] = useState<string>('Resume PDF Upload')
  const [blockerDetails, setBlockerDetails] = useState('')
  const [blockerHoneypot, setBlockerHoneypot] = useState('')
  const [blockerSubmitting, setBlockerSubmitting] = useState(false)
  const [guestSelfResolved, setGuestSelfResolved] = useState(false)
  const [blockerNotice, setBlockerNotice] = useState<{
    type: 'ok' | 'err'
    text: string
    ticketId?: string
  } | null>(null)

  // Record front-door channel click once & preserve ?src= / ?utm_source= / ?ref= across redirects
  useEffect(() => {
    if (typeof window === 'undefined' || !token || !portal.active) return
    const storageKey = `ss_src_${token}`
    const refStorageKey = `ss_ref_${token}`
    const params = new URLSearchParams(window.location.search)
    const rawSrc = params.get('src')
    const rawUtm = params.get('utm_source')
    const rawRef = sanitizeReferralSeatCode(params.get('ref'))

    let resolvedRef = referralSeatCode
    if (rawRef) {
      resolvedRef = rawRef
      try {
        window.sessionStorage.setItem(refStorageKey, rawRef)
      } catch {}
    } else if (!resolvedRef) {
      try {
        const savedRef = sanitizeReferralSeatCode(window.sessionStorage.getItem(refStorageKey))
        if (savedRef) resolvedRef = savedRef
      } catch {}
    }
    if (resolvedRef !== referralSeatCode) {
      setReferralSeatCode(resolvedRef)
    }

    let resolved = channelSource
    if (rawSrc || rawUtm || rawRef) {
      resolved = resolveChannelSourceFromParams({
        src: rawSrc,
        utm_source: rawUtm,
        ref: resolvedRef,
      })
      try {
        window.sessionStorage.setItem(storageKey, resolved)
      } catch {}
    } else {
      try {
        const saved = window.sessionStorage.getItem(storageKey)
        if (saved) {
          resolved = normalizeChannelTag(saved)
        } else if (resolvedRef && resolved === 'direct') {
          resolved = 'referral'
        }
      } catch {}
    }
    if (resolved !== channelSource) {
      setChannelSource(resolved)
    }

    if (!intakeLoggedRef.current && token.startsWith('ss_inv_')) {
      intakeLoggedRef.current = true
      recordFrontDoorChannelEventAction({
        token,
        channelSource: resolved,
        outcome: 'intake_click',
      }).catch(() => {})
    }
  }, [token, portal.active, channelSource, referralSeatCode])

  // Auto-finalize when returning from Stripe Identity (?identity=complete)
  const finalizeAfterIdentityReturn = useCallback(async () => {
    if (!initialIdentityComplete || autoRedeemAttemptedRef.current || delivered) return
    autoRedeemAttemptedRef.current = true
    setIdentitySyncing(true)
    setIdentityProcessingNote(false)
    setErrorMsg(null)

    try {
      let verifiedNow = viewer.isIdVerified
      if (!verifiedNow) {
        const putRes = await fetch('/api/identity/create-session', { method: 'PUT' })
        const putData = await putRes.json().catch(() => ({}))
        if (putData?.verified) {
          verifiedNow = true
          setViewer((prev) => ({ ...prev, isIdVerified: true }))
        } else if (putData?.status === 'processing') {
          setIdentityProcessingNote(true)
          setIdentitySyncing(false)
          return
        }
      }

      if (typeof window !== 'undefined') {
        try {
          const cleanedUrl = new URL(window.location.href)
          cleanedUrl.searchParams.delete('identity')
          window.history.replaceState({}, '', `${cleanedUrl.pathname}${cleanedUrl.search}`)
        } catch {}
      }

      if (verifiedNow) {
        const redeemRes = await redeemEmployerTalentShieldLinkAction({
          rawToken: token,
          candidateNote: applicantNote,
          allowDirectoryDiscoverable: false,
          maskNameInSearch: false,
          channelSource,
          referrerSeatCode: referralSeatCode || undefined,
        })
        if ('belowThreshold' in redeemRes && redeemRes.belowThreshold) {
          setBelowThresholdClosed(true)
        } else if ('error' in redeemRes && redeemRes.error) {
          setErrorMsg(redeemRes.error)
        } else if ('success' in redeemRes && redeemRes.success && redeemRes.referenceId) {
          clearBridgeReturnCookie().catch(() => {})
          try {
            window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
          } catch {}
          const initChoice: ProfessionalDirectoryVisibility =
            ('initialPrivacyChoice' in redeemRes && redeemRes.initialPrivacyChoice) ||
            'this_application_only'
          setSelectedPrivacyChoice(initChoice)
          setDelivered({
            referenceId: redeemRes.referenceId,
            organizationName:
              ('organizationName' in redeemRes && redeemRes.organizationName) || companyName,
            postVerifyRedirectUrl:
              'postVerifyRedirectUrl' in redeemRes
                ? redeemRes.postVerifyRedirectUrl || null
                : null,
            destinationUrl: String(redeemRes.destinationUrl || '/dashboard/applications'),
          })
        }
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Unable to finalize your application automatically. Please try again.'
      )
    } finally {
      setIdentitySyncing(false)
    }
  }, [initialIdentityComplete, delivered, viewer.isIdVerified, token, applicantNote, channelSource, companyName])

  useEffect(() => {
    if (initialIdentityComplete) {
      void finalizeAfterIdentityReturn()
    }
  }, [initialIdentityComplete, finalizeAfterIdentityReturn])

  // Optional Employer external redirect (e.g. scheduler) after fresh delivery only
  useEffect(() => {
    if (initialViewer.alreadyRedeemed) return
    const redirectUrl = delivered?.postVerifyRedirectUrl
    if (!redirectUrl || typeof window === 'undefined') return
    const timer = window.setTimeout(() => {
      window.location.assign(redirectUrl)
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [delivered?.postVerifyRedirectUrl, initialViewer.alreadyRedeemed])

  const handleSelectResume = (file: File | null) => {
    setErrorMsg(null)
    if (!file) {
      setResumeFile(null)
      return
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      setErrorMsg('Please upload a PDF, DOCX, or TXT resume file.')
      return
    }
    if (file.size === 0) {
      setErrorMsg('That file appears to be empty. Please select a valid resume.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Resume file must be 10 MB or smaller.')
      return
    }
    setResumeFile(file)
  }

  // Step 1: Guest Intake -> Resume Parse & Alignment Check
  const handleGuestStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setAlreadyVerifiedEmailPrompt(null)

    const cleanName = guestFullName.trim()
    const cleanEmail = guestEmail.trim().toLowerCase()

    if (!viewer.authenticated) {
      if (cleanName.length < 2) {
        setErrorMsg('Please enter your full name.')
        return
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorMsg('Please enter a valid email address.')
        return
      }
    }

    const isFastPass = role?.bridgeGateMode === 'identity_fast_pass'
    if (!isFastPass && !resumeFile) {
      setErrorMsg('Please upload your resume (PDF, DOCX, or TXT) to continue.')
      return
    }

    setSubmitting(true)
    try {
      // 1. Provision or attach guest session if visitor is logged out
      if (!viewer.authenticated) {
        const sgToken = await acquireShiftGateToken()
        const intakeRes = await fetch('/api/apply/guest-intake', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(sgToken ? { 'x-shiftgate-token': sgToken } : {}),
          },
          body: JSON.stringify({
            token,
            fullName: cleanName,
            email: cleanEmail,
            phone: guestPhone.trim(),
          }),
        })
        const intakeData = await intakeRes.json().catch(() => ({}))
        if (!intakeRes.ok || !intakeData?.ok) {
          setErrorMsg(intakeData?.error || 'Could not start your application right now.')
          return
        }
        if (intakeData.alreadyVerifiedAccount || intakeData.existingAccountSignInRequired) {
          setAlreadyVerifiedEmailPrompt(cleanEmail)
          return
        }
        setViewer((prev) => ({
          ...prev,
          authenticated: true,
          viewerRole: 'professional',
          fullName: cleanName,
          email: cleanEmail,
        }))
      }

      // 2. Parse resume once on server & evaluate alignment (unless fast-pass with no resume)
      if (resumeFile) {
        const fd = new FormData()
        fd.set('rawToken', token)
        fd.set('workModelConfirmed', 'true')
        fd.set('payRangeConfirmed', 'true')
        fd.set('src', channelSource)
        fd.set('resume', resumeFile)

        const evalRes = await evaluateBridgePreStripeResumeTrueFitAction(fd)
        if ('belowThreshold' in evalRes && evalRes.belowThreshold) {
          setBelowThresholdClosed(true)
          return
        }
        if ('error' in evalRes && evalRes.error) {
          setErrorMsg(evalRes.error)
          return
        }
        if ('passed' in evalRes && evalRes.passed) {
          setReadyForIdentity(true)
          return
        }
      } else if (isFastPass) {
        setReadyForIdentity(true)
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to process your application right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Step 2: Launch Stripe Identity Verification
  const handleLaunchIdentity = async () => {
    setErrorMsg(null)
    setSubmitting(true)
    try {
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(BRIDGE_RETURN_STORAGE_KEY, returnPath)
        } catch {}
      }
      persistBridgeReturnCookie(returnPath).catch(() => {})

      const res = await fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bridgeToken: token,
          returnTo: returnPath.includes('?')
            ? `${returnPath}&identity=complete`
            : `${returnPath}?identity=complete`,
          gateConfirmed: true,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      setErrorMsg(data?.error || 'Unable to start identity verification right now. Please try again.')
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error starting identity verification.')
    } finally {
      setSubmitting(false)
    }
  }

  // Returning Verified Professional: 1-Click Direct Submission (0 employer ID checks used)
  const handleVerifiedOneClickApply = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSubmitting(true)
    try {
      const res = await redeemEmployerTalentShieldLinkAction({
        rawToken: token,
        candidateNote: applicantNote,
        allowDirectoryDiscoverable: viewer.directoryVisibility === 'open_to_employers',
        maskNameInSearch: false,
        channelSource,
        referrerSeatCode: referralSeatCode || undefined,
      })
      if ('belowThreshold' in res && res.belowThreshold) {
        setBelowThresholdClosed(true)
        return
      }
      if ('error' in res && res.error) {
        setErrorMsg(res.error)
        return
      }
      if ('success' in res && res.success && res.referenceId) {
        const initChoice: ProfessionalDirectoryVisibility =
          ('initialPrivacyChoice' in res && res.initialPrivacyChoice) ||
          viewer.directoryVisibility ||
          'this_application_only'
        setSelectedPrivacyChoice(initChoice)
        setDelivered({
          referenceId: res.referenceId,
          organizationName:
            ('organizationName' in res && res.organizationName) || companyName,
          postVerifyRedirectUrl:
            'postVerifyRedirectUrl' in res ? res.postVerifyRedirectUrl || null : null,
          destinationUrl: String(res.destinationUrl || '/dashboard/applications'),
        })
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to submit application right now.')
    } finally {
      setSubmitting(false)
    }
  }

  // Step 3: Save Option C 3-Way Privacy Choice
  const handleSavePrivacyChoice = async (choice: ProfessionalDirectoryVisibility) => {
    setSavingPrivacyChoice(true)
    setPrivacyChoiceNotice(null)
    try {
      const res = await savePostApplyPrivacyChoiceAction({
        choice,
        organizationName: delivered?.organizationName || companyName,
        jobTitle: role?.title,
        referenceId: delivered?.referenceId,
      })
      if (res?.error) {
        setPrivacyChoiceNotice({ type: 'err', text: res.error })
      } else {
        setSavedPrivacyChoice(choice)
        setPrivacyChoiceNotice({
          type: 'ok',
          text:
            choice === 'open_to_employers'
              ? 'Saved: Your Free-for-Life Verified Professional profile is Open to Employers.'
              : choice === 'private_account'
                ? 'Saved: Your Free-for-Life Verified account is set to Private Account (hidden from search).'
                : `Saved: Your application stays strictly inside ${delivered?.organizationName || companyName}'s hiring pipeline.`,
        })
      }
    } catch (err: any) {
      setPrivacyChoiceNotice({
        type: 'err',
        text: err?.message || 'Unable to save privacy preference right now.',
      })
    } finally {
      setSavingPrivacyChoice(false)
    }
  }

  const handleSendDesktopLink = async () => {
    const clean = desktopLinkEmail.trim()
    if (!clean) {
      setDesktopLinkMsg({ type: 'err', text: 'Please enter your email address.' })
      return
    }
    setDesktopLinkSending(true)
    setDesktopLinkMsg(null)
    try {
      const sgToken = await acquireShiftGateToken()
      const r = await fetch('/api/careers/email-apply-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sgToken ? { 'x-shiftgate-token': sgToken } : {}),
        },
        body: JSON.stringify({ email: clean, token, src: channelSource }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok || !data?.ok) {
        setDesktopLinkMsg({ type: 'err', text: data?.error || 'Could not send reminder email.' })
      } else {
        setDesktopLinkMsg({
          type: 'ok',
          text: data?.message || 'Link emailed! Open it when you are at your computer.',
        })
        setDesktopLinkEmail('')
      }
    } catch {
      setDesktopLinkMsg({ type: 'err', text: 'Network error sending email.' })
    } finally {
      setDesktopLinkSending(false)
    }
  }

  const handleApplyBlockerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBlockerNotice(null)
    setBlockerSubmitting(true)
    try {
      const sgToken = await acquireShiftGateToken()
      const res = await fetch('/api/apply/blocker-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sgToken ? { 'x-shiftgate-token': sgToken } : {}),
        },
        body: JSON.stringify({
          token,
          fullName: blockerFullName.trim(),
          email: blockerEmail.trim(),
          issueType: blockerIssueType,
          details: blockerDetails.trim(),
          website: blockerHoneypot,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) {
        setBlockerNotice({
          type: 'err',
          text: data?.error || 'Could not submit your technical blocker report right now.',
        })
      } else {
        setBlockerNotice({
          type: 'ok',
          ticketId: data.ticketId,
          text:
            data.message ||
            `Report logged (${data.ticketId}). Our support team will review and reach out by email if needed.`,
        })
        setBlockerDetails('')
        setBlockerFormOpen(false)
      }
    } catch {
      setBlockerNotice({
        type: 'err',
        text: 'Network error submitting your blocker report. Please try again.',
      })
    } finally {
      setBlockerSubmitting(false)
    }
  }

  // Distraction-Free Employer Portal Header (Zero Marketing Navbar)
  const PortalHeader = (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#020617]/95 backdrop-blur-md">
      <ShiftGateTrapLayer handshake={sgHandshake} />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {effectivePortal.companyLogoUrl && !effectivePortal.isConfidential && (
            <img
              src={effectivePortal.companyLogoUrl}
              alt={`${companyName} logo`}
              className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl object-contain bg-white/95 p-1 border border-slate-700 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold text-white truncate">
                {effectivePortal.active || delivered ? companyName : 'Position Closed'}
              </span>
              {(effectivePortal.active || delivered) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 shrink-0">
                  ✓ Verified Employer
                </span>
              )}
            </div>
            {effectivePortal.companyDomain && !effectivePortal.isConfidential && (
              <p className="text-[11px] text-slate-400 truncate">{effectivePortal.companyDomain}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline-flex items-center rounded-full border border-slate-800 bg-[#0b1220] px-3 py-1 text-[11px] font-semibold text-slate-400">
            Powered by <strong className="text-slate-200 ml-1">SpecialSauce.io</strong>
          </span>
          {viewer.authenticated ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white transition"
            >
              {viewer.viewerRole === 'employer' ? 'Employer Workspace →' : 'My Dashboard →'}
            </Link>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(returnPath)}`}
              className="inline-flex items-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:text-white transition"
            >
              Already Verified? Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  )

  if (!role || (!effectivePortal.active && !delivered)) {
    return (
      <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#020617] text-white">
        {PortalHeader}
        <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 sm:p-10 text-center space-y-4">
            <span className="inline-flex items-center rounded-full bg-slate-800 border border-slate-700 px-3 py-1 text-xs font-semibold text-slate-300">
              Position Closed
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              This position is no longer accepting applications
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
              This role has been filled or closed by the hiring team. If you are looking for other verified roles, you can explore open opportunities on SpecialSauce.io.
            </p>
            <div className="pt-2">
              <Link
                href="/professional-pricing"
                className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white transition"
              >
                Explore Verified Roles on SpecialSauce.io →
              </Link>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#020617] text-white selection:bg-emerald-500/30 selection:text-white">
      {PortalHeader}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT / MAIN COLUMN — Full Job Posting (Visible Logged-Out) */}
          <article className="lg:col-span-7 space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {companyName}
                  {role.industryVertical ? ` · ${role.industryVertical}` : ''}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {role.title}
                </h1>
              </div>

              {/* Role Metadata Badges */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-1.5 font-semibold text-slate-200">
                  {role.workModel} · {role.location}
                </span>
                <span className="inline-flex items-center rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-1.5 font-semibold text-slate-200">
                  {role.employmentType}
                </span>
                {role.paySummary && (
                  <span className="inline-flex items-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 font-bold text-emerald-300">
                    {role.paySummary}
                  </span>
                )}
              </div>

              {portal.companySummary && !portal.isConfidential && (
                <p className="text-xs sm:text-sm text-slate-400 border-t border-slate-800/90 pt-4 leading-relaxed">
                  {portal.companySummary}
                </p>
              )}

              {role.employerNote && (
                <div className="rounded-xl border border-slate-700 bg-[#0f172a] p-4 text-xs sm:text-sm text-slate-300">
                  <strong className="text-white block mb-1">Note from the Hiring Team</strong>
                  {role.employerNote}
                </div>
              )}
            </div>

            {/* Full Job Description */}
            <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-5">
              <h2 className="text-lg font-bold text-white border-b border-slate-800 pb-3">
                About the Role
              </h2>
              {renderFormattedDescription(role.description)}
            </section>

            {/* Structured Requirements & Key Skills */}
            {(role.skills.length > 0 || role.educationReq || role.certificationsReq) && (
              <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-4">
                <h2 className="text-lg font-bold text-white border-b border-slate-800 pb-3">
                  Key Qualifications &amp; Skills
                </h2>
                {role.skills.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {role.skills.map((item, idx) => (
                      <span
                        key={`${item.skill}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-1.5 text-xs font-semibold text-slate-200"
                      >
                        <span>{item.skill}</span>
                        {item.years ? (
                          <span className="text-slate-400 font-normal">({item.years}+ yrs)</span>
                        ) : null}
                      </span>
                    ))}
                  </div>
                )}
                {(role.educationReq || role.certificationsReq) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                    {role.educationReq && (
                      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Education
                        </span>
                        <span className="font-semibold text-slate-200">{role.educationReq}</span>
                      </div>
                    )}
                    {role.certificationsReq && (
                      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                          Certifications
                        </span>
                        <span className="font-semibold text-slate-200">
                          {role.certificationsReq}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Other Active Open Roles (when org-level token was used) */}
            {portal.otherActiveRoles && portal.otherActiveRoles.length > 0 && (
              <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                  More Open Positions at {companyName}
                </h2>
                <div className="space-y-2">
                  {portal.otherActiveRoles.map((r) => (
                    <Link
                      key={r.id}
                      href={`/apply/${encodeURIComponent(r.token)}`}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/40 px-4 py-3 text-sm transition"
                    >
                      <span className="font-semibold text-white">{r.title}</span>
                      <span className="text-xs text-slate-400">
                        {r.workModel} · {r.location}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </article>

          {/* RIGHT / STICKY ACTION COLUMN — Guest-First Application Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
            {identitySyncing ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-7 text-center space-y-3">
                <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-sm font-semibold text-slate-200">
                  Confirming your identity and delivering your application to {companyName}...
                </p>
              </div>
            ) : delivered ? (
              /* STEP 3 — POST-VERIFICATION CONFIRMATION + OPTION C 3-WAY PRIVACY CHOICE */
              <div className="space-y-5">
                {/* Top Emerald Card */}
                <div className="rounded-2xl border border-emerald-500/50 bg-[#0b1220] p-6 space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300">
                      ✓ Application Received
                    </span>
                    <span className="inline-flex items-center rounded-full bg-[#0f172a] border border-slate-700 px-2.5 py-1 text-[11px] font-mono text-slate-300">
                      Ref: {delivered.referenceId}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    Application Delivered to {delivered.organizationName}
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Your verified resume and application for{' '}
                    <strong className="text-white">{role.title}</strong> are now with{' '}
                    <strong className="text-white">{delivered.organizationName}</strong>&apos;s hiring team.
                  </p>
                  {delivered.postVerifyRedirectUrl && (
                    <a
                      href={delivered.postVerifyRedirectUrl}
                      className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition"
                    >
                      Continue to Next Step →
                    </a>
                  )}
                </div>

                {/* Bottom Cobalt/Sky Card — Option C 3-Way Privacy Choice */}
                <div className="rounded-2xl border border-sky-500/45 bg-[#0f172a] p-6 space-y-4 shadow-xl">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-400/35 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                      Optional Perk · $5 Fee Waived
                    </span>
                    <h3 className="text-lg font-bold text-white leading-snug">
                      How should SpecialSauce.io handle your Verified status?
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Because your identity is now verified, the normal $5 verification fee is waived if you want a Free-for-Life ($0/mo) SpecialSauce profile. By default, your details stay strictly with {delivered.organizationName}.
                    </p>
                  </div>

                  <div className="space-y-2.5" role="radiogroup" aria-label="Verified status privacy choice">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selectedPrivacyChoice === 'open_to_employers'}
                      data-privacy-choice="open_to_employers"
                      onClick={() => setSelectedPrivacyChoice('open_to_employers')}
                      className={`w-full text-left flex items-start gap-3 rounded-xl border p-3.5 transition cursor-pointer ${
                        selectedPrivacyChoice === 'open_to_employers'
                          ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400/40'
                          : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selectedPrivacyChoice === 'open_to_employers'
                            ? 'border-sky-400 bg-[#0077D4]'
                            : 'border-slate-600 bg-[#020617]'
                        }`}
                      >
                        {selectedPrivacyChoice === 'open_to_employers' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        )}
                      </span>
                      <span className="space-y-0.5">
                        <span className="block text-xs sm:text-sm font-bold text-white">
                          Open to Employers ($0/mo Forever)
                        </span>
                        <span className="block text-[11px] text-slate-300 leading-relaxed">
                          Claim your pre-filled profile and let other verified employers discover your name and work summary in search. Contact details stay private until you accept an invite.
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={selectedPrivacyChoice === 'private_account'}
                      data-privacy-choice="private_account"
                      onClick={() => setSelectedPrivacyChoice('private_account')}
                      className={`w-full text-left flex items-start gap-3 rounded-xl border p-3.5 transition cursor-pointer ${
                        selectedPrivacyChoice === 'private_account'
                          ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400/40'
                          : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selectedPrivacyChoice === 'private_account'
                            ? 'border-sky-400 bg-[#0077D4]'
                            : 'border-slate-600 bg-[#020617]'
                        }`}
                      >
                        {selectedPrivacyChoice === 'private_account' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        )}
                      </span>
                      <span className="space-y-0.5">
                        <span className="block text-xs sm:text-sm font-bold text-white">
                          Private Account ($0/mo Forever — Hidden from Search)
                        </span>
                        <span className="block text-[11px] text-slate-300 leading-relaxed">
                          Save your pre-filled Verified account for future 1-click applications while staying completely hidden from Employer Directory Search.
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={selectedPrivacyChoice === 'this_application_only'}
                      data-privacy-choice="this_application_only"
                      onClick={() => setSelectedPrivacyChoice('this_application_only')}
                      className={`w-full text-left flex items-start gap-3 rounded-xl border p-3.5 transition cursor-pointer ${
                        selectedPrivacyChoice === 'this_application_only'
                          ? 'border-sky-400 bg-sky-950/40 ring-1 ring-sky-400/40'
                          : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selectedPrivacyChoice === 'this_application_only'
                            ? 'border-sky-400 bg-[#0077D4]'
                            : 'border-slate-600 bg-[#020617]'
                        }`}
                      >
                        {selectedPrivacyChoice === 'this_application_only' && (
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        )}
                      </span>
                      <span className="space-y-0.5">
                        <span className="block text-xs sm:text-sm font-bold text-white">
                          This Application Only (No SpecialSauce Profile)
                        </span>
                        <span className="block text-[11px] text-slate-300 leading-relaxed">
                          Keep your information strictly inside {delivered.organizationName}&apos;s hiring pipeline with no searchable or portable SpecialSauce.io profile.
                        </span>
                      </span>
                    </button>
                  </div>

                  {privacyChoiceNotice && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                        privacyChoiceNotice.type === 'err'
                          ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                          : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                      }`}
                    >
                      {privacyChoiceNotice.text}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={savingPrivacyChoice}
                      onClick={() => handleSavePrivacyChoice(selectedPrivacyChoice)}
                      className="flex-1 inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition cursor-pointer"
                    >
                      {savingPrivacyChoice ? 'Saving...' : 'Save Privacy Choice'}
                    </button>

                    {(savedPrivacyChoice === 'open_to_employers' ||
                      savedPrivacyChoice === 'private_account' ||
                      selectedPrivacyChoice === 'open_to_employers' ||
                      selectedPrivacyChoice === 'private_account') && (
                      <Link
                        href="/dashboard/profile"
                        className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition"
                      >
                        Review &amp; Complete Free Profile →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-5 shadow-xl">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3.5">
                  <h2 className="text-lg font-bold text-white">Apply for This Position</h2>
                  {!viewer.authenticated && (
                    <Link
                      href={`/login?next=${encodeURIComponent(returnPath)}`}
                      className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 hover:underline shrink-0"
                    >
                      Sign in for 1-click apply
                    </Link>
                  )}
                </div>

                {identityProcessingNote && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-emerald-200">
                      Your ID verification is finalizing with Stripe (usually 15–30 seconds). Click below to check status.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        autoRedeemAttemptedRef.current = false
                        void finalizeAfterIdentityReturn()
                      }}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Refresh Status →
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                    {errorMsg}
                  </div>
                )}

                {viewer.viewerRole === 'employer' ? (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 space-y-3">
                    <p className="text-xs font-bold text-emerald-300">
                      ✓ Employer Public Job Preview
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      You are viewing this public application portal while signed in as an Employer. Applicants see the full job posting and guest-first application form here.
                    </p>
                    <Link
                      href="/dashboard/employer/roles"
                      className="inline-flex items-center text-xs font-semibold text-emerald-400 hover:underline"
                    >
                      ← Back to Active Roles
                    </Link>
                  </div>
                ) : belowThresholdClosed ? (
                  /* Polite ATS Sub-Threshold Close-Out + Quiet $5 Ecosystem Card */
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-2">
                      <h3 className="text-sm font-bold text-white">
                        Thank you for your interest in {role.title} at {companyName}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Based on the core qualifications required for this specific opening, your resume did not qualify for immediate fast-track verification. Your resume has been shared with {companyName}&apos;s hiring team for optional manual review.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#020617]/70 p-4 space-y-2.5">
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Want to match against other verified employers? Activate a Free-for-Life Verified Professional profile ($5 one-time ID check, $0/mo forever).
                      </p>
                      <Link
                        href="/professional-pricing"
                        className="inline-flex items-center rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3.5 py-2 text-xs font-semibold text-sky-300 transition"
                      >
                        Explore Verified Professional Profile →
                      </Link>
                    </div>
                  </div>
                ) : viewer.authenticated && viewer.isIdVerified ? (
                  /* Returning Already-Verified Professional: 1-Click Direct Submit */
                  <form onSubmit={handleVerifiedOneClickApply} className="space-y-4">
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-emerald-300">
                          ✓ Verified SpecialSauce Profile Active
                        </p>
                        <p className="text-sm font-bold text-white truncate mt-0.5">
                          {viewer.fullName || viewer.email || 'Verified Professional'}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 shrink-0">
                        1-Click Apply
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Optional Note for {companyName}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={600}
                        value={applicantNote}
                        onChange={(e) => setApplicantNote(e.target.value)}
                        placeholder="Share a brief note about your experience or interest in this role..."
                        className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-3 text-sm font-bold text-white shadow-sm transition cursor-pointer"
                    >
                      {submitting
                        ? 'Submitting Application...'
                        : `Submit Verified Application to ${companyName} →`}
                    </button>
                  </form>
                ) : alreadyVerifiedEmailPrompt ? (
                  /* Email belongs to an existing verified account -> prompt sign-in for 1-click */
                  <div className="rounded-xl border border-sky-500/40 bg-[#0f172a] p-5 space-y-3.5">
                    <p className="text-sm font-bold text-white">
                      You already have a Verified SpecialSauce profile
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong className="text-white">{alreadyVerifiedEmailPrompt}</strong> is already identity-verified. Sign in to submit your application to {companyName} in one click without verifying your ID again.
                    </p>
                    <Link
                      href={`/login?next=${encodeURIComponent(returnPath)}`}
                      className="w-full inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition"
                    >
                      Sign In for 1-Click Apply →
                    </Link>
                  </div>
                ) : readyForIdentity ? (
                  /* STEP 2 — Verify Identity & Submit Application */
                  <div className="space-y-4">
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4 space-y-2">
                      <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                        ✓ Step 1 Complete ·{' '}
                        {waiverApproved ? 'Hiring Team Invite Approved' : 'Resume Attached'}
                      </span>
                      <h3 className="text-base font-bold text-white">
                        Step 2: Verify Identity &amp; Submit Application
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Your resume is ready. Completing a quick government ID check via Stripe delivers your application directly to{' '}
                        <strong className="text-white">{companyName}</strong>&apos;s hiring team and unlocks the optional perk of claiming a Free-for-Life Verified profile.
                      </p>
                    </div>

                    {portal.employerSponsoredAvailable ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleLaunchIdentity}
                        className="w-full inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-3 text-sm font-bold text-white shadow-sm transition cursor-pointer"
                      >
                        {submitting
                          ? 'Starting Stripe Identity...'
                          : `Verify Identity & Submit Application to ${companyName} →`}
                      </button>
                    ) : (
                      <div
                        data-capacity-paused-banner="true"
                        className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 space-y-2.5"
                      >
                        <p className="text-xs font-bold text-amber-300">
                          Role Verification Capacity Temporarily Paused
                        </p>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          New identity-verified submissions for this opening are temporarily paused while the hiring team updates role capacity. Already-verified SpecialSauce Professionals can still sign in and submit a 1-click application.
                        </p>
                        <Link
                          href={`/login?next=${encodeURIComponent(returnPath)}`}
                          className="inline-flex items-center rounded-lg bg-[#0077D4] hover:bg-sky-500 px-4 py-2 text-xs font-semibold text-white transition"
                        >
                          Already Verified? Sign In for 1-Click Apply →
                        </Link>
                      </div>
                    )}
                  </div>
                ) : !portal.employerSponsoredAvailable ? (
                  <div
                    data-capacity-paused-banner="true"
                    className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-5 space-y-3"
                  >
                    <p className="text-sm font-bold text-amber-300">
                      New Unverified Submissions Temporarily Paused
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      New identity-verified submissions for this opening are temporarily paused while the hiring team updates role capacity.
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Already have a Verified SpecialSauce profile? Sign in below to submit your 1-click application immediately.
                    </p>
                    <Link
                      href={`/login?next=${encodeURIComponent(returnPath)}`}
                      className="w-full inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2.5 text-xs font-bold text-white transition"
                    >
                      Already Verified? Sign In for 1-Click Apply →
                    </Link>
                  </div>
                ) : (
                  /* STEP 1 — Guest-First Application Intake (Zero Account Wall) */
                  <form onSubmit={handleGuestStep1Submit} className="space-y-4">
                    {!viewer.authenticated && (
                      <>
                        <div>
                          <label
                            htmlFor="apply-full-name"
                            className="block text-xs font-semibold text-slate-300 mb-1"
                          >
                            Full Name <span className="text-emerald-400">*</span>
                          </label>
                          <input
                            id="apply-full-name"
                            type="text"
                            required
                            value={guestFullName}
                            onChange={(e) => setGuestFullName(e.target.value)}
                            placeholder="Jordan Taylor"
                            className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="apply-email"
                            className="block text-xs font-semibold text-slate-300 mb-1"
                          >
                            Email Address <span className="text-emerald-400">*</span>
                          </label>
                          <input
                            id="apply-email"
                            type="email"
                            required
                            value={guestEmail}
                            onChange={(e) => setGuestEmail(e.target.value)}
                            placeholder="jordan@example.com"
                            className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="apply-phone"
                            className="block text-xs font-semibold text-slate-300 mb-1"
                          >
                            Phone Number <span className="text-slate-500">(Optional)</span>
                          </label>
                          <input
                            id="apply-phone"
                            type="tel"
                            value={guestPhone}
                            onChange={(e) => setGuestPhone(e.target.value)}
                            placeholder="(555) 123-4567"
                            className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      </>
                    )}

                    {/* Resume Upload Dropzone */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Resume (PDF, DOCX, or TXT){' '}
                        {role.bridgeGateMode !== 'identity_fast_pass' && (
                          <span className="text-emerald-400">*</span>
                        )}
                      </label>
                      <input
                        ref={resumeInputRef}
                        type="file"
                        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                        className="hidden"
                        onChange={(e) => handleSelectResume(e.target.files?.[0] || null)}
                      />
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => !submitting && resumeInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && !submitting) {
                            e.preventDefault()
                            resumeInputRef.current?.click()
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault()
                          if (!submitting) setIsDragging(true)
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault()
                          setIsDragging(false)
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          setIsDragging(false)
                          if (!submitting) handleSelectResume(e.dataTransfer?.files?.[0] || null)
                        }}
                        className={`rounded-xl border-2 border-dashed p-5 text-center transition cursor-pointer ${
                          isDragging
                            ? 'border-sky-400 bg-sky-950/30'
                            : resumeFile
                              ? 'border-emerald-500/50 bg-emerald-950/20'
                              : 'border-slate-700 bg-[#0f172a] hover:border-emerald-500/50'
                        }`}
                      >
                        {resumeFile ? (
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-emerald-300">✓ Resume Selected</p>
                            <p className="text-xs font-semibold text-white break-all">
                              {resumeFile.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {(resumeFile.size / 1024).toFixed(0)} KB · Click to replace
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <p className="text-xs sm:text-sm font-semibold text-white">
                              Drop your resume here or click to upload
                            </p>
                            <p className="text-[11px] text-slate-400">
                              PDF, DOCX, or TXT · Max 10 MB
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-3 text-sm font-bold text-white shadow-sm transition cursor-pointer"
                    >
                      {submitting ? 'Reviewing Resume...' : 'Continue Application →'}
                    </button>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {companyName} uses SpecialSauce.io to verify real applicants so qualified resumes go straight to the hiring team instead of getting buried under automated spam.
                    </p>

                    {/* Mobile Helper: Email Link to Apply at Desktop */}
                    <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => setDesktopLinkOpen((prev) => !prev)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        <span>On your phone? Email this job to finish at your desk</span>
                        <span className="text-slate-500">{desktopLinkOpen ? '▾' : '▸'}</span>
                      </button>
                      {desktopLinkOpen && (
                        <div className="mt-2.5 space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="email"
                              value={desktopLinkEmail}
                              onChange={(e) => setDesktopLinkEmail(e.target.value)}
                              placeholder="you@email.com"
                              className="flex-1 rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={desktopLinkSending}
                              onClick={handleSendDesktopLink}
                              className="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              {desktopLinkSending ? 'Sending...' : 'Send Link'}
                            </button>
                          </div>
                          {desktopLinkMsg && (
                            <p
                              className={`text-[11px] font-semibold ${
                                desktopLinkMsg.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {desktopLinkMsg.text}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </form>
                )}

                {/* Phase 3: Compact Low-Glare Self-Help & Blocker Drawer (Collapsed by Default) */}
                {viewer.viewerRole !== 'employer' && (
                  <div
                    data-apply-help-drawer="true"
                    className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
                  >
                    <button
                      type="button"
                      data-apply-help-toggle="true"
                      aria-expanded={helpDrawerOpen}
                      onClick={() => {
                        setHelpDrawerOpen((prev) => {
                          const next = !prev
                          if (!next) setBlockerFormOpen(false)
                          return next
                        })
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/60 transition cursor-pointer"
                    >
                      <span>Having trouble verifying or applying?</span>
                      <span className="text-slate-500 shrink-0">{helpDrawerOpen ? '▾' : '▸'}</span>
                    </button>

                    {helpDrawerOpen && (
                      <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-800 space-y-3 bg-[#0b1220]">
                        <ul className="space-y-2 text-[11px] text-slate-300 leading-relaxed">
                          <li>
                            <strong className="text-white">1. Resume PDF Tips:</strong> Export a standard, unlocked <code className="text-sky-300">.pdf</code> file (not a scanned image-only file or password-protected PDF).
                          </li>
                          <li>
                            <strong className="text-white">2. Government ID Scan Tips:</strong> Use bright, even lighting with a valid physical government photo ID; employers cover the ID check cost ($0 to you).
                          </li>
                          <li>
                            <strong className="text-white">3. Already Verified on SpecialSauce.io?</strong> Use the{' '}
                            <Link
                              href={`/login?next=${encodeURIComponent(returnPath)}`}
                              className="text-sky-300 hover:text-sky-200 underline font-semibold"
                            >
                              sign-in option
                            </Link>{' '}
                            to apply in 1 click without scanning your ID again.
                          </li>
                        </ul>

                        {blockerNotice && (
                          <div
                            data-apply-blocker-confirmation={blockerNotice.type === 'ok' ? 'true' : undefined}
                            className={`rounded-lg border px-3 py-2 text-[11px] font-semibold ${
                              blockerNotice.type === 'err'
                                ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                                : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                            }`}
                          >
                            {blockerNotice.text}
                          </div>
                        )}

                        <div className="pt-1 border-t border-slate-800/80 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {guestSelfResolved ? (
                              <span className="text-[11px] font-bold text-emerald-300">
                                ✓ Glad those steps helped!
                              </span>
                            ) : (
                              <button
                                type="button"
                                data-apply-blocker-solved-btn="true"
                                onClick={async () => {
                                  setGuestSelfResolved(true)
                                  setBlockerFormOpen(false)
                                  try {
                                    await fetch('/api/kb/telemetry', {
                                      method: 'POST',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        outcome: 'deflected',
                                        surface: 'guest_apply_drawer',
                                        articleIds: ['c1', 'c9', 'c16'],
                                        platformArea: 'Stripe Identity Verification (Professional)',
                                      }),
                                    })
                                  } catch {}
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 transition cursor-pointer"
                              >
                                ✓ These steps solved my issue
                              </button>
                            )}
                            <button
                              type="button"
                              data-apply-blocker-form-toggle="true"
                              onClick={() => {
                                setBlockerFormOpen((prev) => !prev)
                                if (!blockerFullName && guestFullName) setBlockerFullName(guestFullName)
                                if (!blockerEmail && guestEmail) setBlockerEmail(guestEmail)
                              }}
                              className="text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                            >
                              {blockerFormOpen
                                ? 'Hide technical blocker form ▴'
                                : 'Still stuck? Report a technical blocker →'}
                            </button>
                          </div>

                          {blockerFormOpen && (
                            <form
                              onSubmit={handleApplyBlockerSubmit}
                              className="mt-3 space-y-2.5"
                            >
                              {/* Hidden honeypot field */}
                              <div className="hidden" aria-hidden="true">
                                <label htmlFor="apply-blocker-website">Website</label>
                                <input
                                  id="apply-blocker-website"
                                  name="company_website"
                                  type="text"
                                  tabIndex={-1}
                                  autoComplete="off"
                                  value={blockerHoneypot}
                                  onChange={(e) => setBlockerHoneypot(e.target.value)}
                                />
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  required
                                  data-apply-blocker-name="true"
                                  value={blockerFullName}
                                  onChange={(e) => setBlockerFullName(e.target.value)}
                                  placeholder="Full Name"
                                  className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                                />
                                <input
                                  type="email"
                                  required
                                  data-apply-blocker-email="true"
                                  value={blockerEmail}
                                  onChange={(e) => setBlockerEmail(e.target.value)}
                                  placeholder="Email Address"
                                  className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                                />
                              </div>

                              <select
                                data-apply-blocker-issue-type="true"
                                value={blockerIssueType}
                                onChange={(e) => setBlockerIssueType(e.target.value)}
                                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
                              >
                                <option value="Resume PDF Upload">Resume PDF Upload</option>
                                <option value="Government ID Scan">Government ID Scan</option>
                                <option value="Existing Account Sign-In">Existing Account Sign-In</option>
                                <option value="Other Technical Blocker">Other Technical Blocker</option>
                              </select>

                              <textarea
                                rows={3}
                                required
                                maxLength={1000}
                                data-apply-blocker-details="true"
                                value={blockerDetails}
                                onChange={(e) => setBlockerDetails(e.target.value)}
                                placeholder="What happened? Include any error message or browser/device details..."
                                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                              />

                              <button
                                type="submit"
                                data-apply-blocker-submit="true"
                                disabled={blockerSubmitting}
                                className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
                              >
                                {blockerSubmitting ? 'Sending Report...' : 'Submit Technical Blocker Report →'}
                              </button>
                            </form>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      </main>
    </div>
  )
}
