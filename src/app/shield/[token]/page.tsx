'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import {
  getAirlockEmployerContextAction,
  submitEmployerAirlockInvitationAction,
  getTalentShieldProfessionalContextAction,
  evaluateBridgePreStripeResumeTrueFitAction,
  redeemEmployerTalentShieldLinkAction,
} from '@/app/dashboard/actions'
import {
  clearBridgeReturnCookie,
  persistBridgeReturnCookie,
} from '@/app/signup/actions'
import { recordFrontDoorChannelEventAction } from '@/app/dashboard/employer-ats-wave3-actions'
import { normalizeChannelTag } from '@/lib/ats-channel-attribution'
import { BRIDGE_RETURN_STORAGE_KEY } from '@/lib/trusted-origin'

interface AirlockLiveJob {
  id: string
  title: string
  work_model: string
  salary_min: number | null
  salary_max: number | null
  pay_type: string
}

interface AirlockState {
  active: boolean
  authenticated?: boolean
  viewerRole?: string | null
  hasOrg?: boolean
  orgName?: string
  isDomainVerified?: boolean
  hasEntityMeta?: boolean
  isAdminIdVerified?: boolean
  tier?: string
  credits?: number
  liveJobs?: AirlockLiveJob[]
}

function ShieldWorkspaceHeader({ viewerRole }: { viewerRole?: string | null }) {
  const isEmployer = viewerRole === 'employer'
  const dashboardHref = '/dashboard'
  const secondaryHref = isEmployer ? '/dashboard/employer/roles' : '/dashboard/profile'
  const secondaryLabel = isEmployer ? 'Roles' : 'My Profile'
  const primaryLabel = isEmployer ? 'Employer Workspace →' : 'Professional Dashboard →'

  return (
    <nav className="fixed top-0 inset-x-0 z-40 bg-[#070d1f]/90 backdrop-blur-md border-b border-slate-800/90">
      <div className="max-w-7xl mx-auto px-5 sm:px-6 md:px-10 h-20 sm:h-24 flex items-center justify-between gap-3">
        <div className="flex items-center min-w-0">
          <Link
            href={dashboardHref}
            className="flex items-center hover:opacity-90 transition-opacity focus:outline-none"
          >
            <img
              src="/logo.png?v=20261024"
              alt="specialsauce.io Logo"
              width={420}
              height={105}
              className="h-11 sm:h-15 md:h-[68px] w-auto max-w-[220px] sm:max-w-none object-contain"
            />
          </Link>
        </div>

        <div className="hidden xl:flex items-center justify-center gap-3 mx-auto px-2 pointer-events-none shrink-0">
          <span className="h-5 w-px bg-slate-700" />
          <p className="text-[11px] font-semibold text-slate-300 tracking-[0.12em] uppercase whitespace-nowrap">
            THE WORLD&apos;S FIRST SECURED WORKFORCE ECOSYSTEM™
          </p>
          <span className="h-5 w-px bg-slate-700" />
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <Link
            href={secondaryHref}
            className="hidden sm:inline-flex items-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition"
          >
            {secondaryLabel}
          </Link>
          <Link
            href={dashboardHref}
            className={`inline-flex items-center rounded-xl px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition ${isEmployer ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-[#0077D4] hover:bg-sky-500'}`}
          >
            {primaryLabel}
          </Link>
        </div>
      </div>
    </nav>
  )
}

function formatRolePaySummary(job: AirlockLiveJob): string {
  const isHourly = job.pay_type === 'hourly' || (job.salary_max !== null && job.salary_max > 0 && job.salary_max <= 500)
  const fmt = (val: number | null) => {
    if (!val || Number.isNaN(Number(val))) return null
    if (isHourly) return `$${Number(val).toLocaleString()}/hr`
    const k = Math.round(Number(val) / 1000)
    return `$${k}k`
  }
  const minStr = fmt(job.salary_min)
  const maxStr = fmt(job.salary_max)
  if (minStr && maxStr) return `${minStr} – ${maxStr}`
  if (maxStr) return `Up to ${maxStr}`
  if (minStr) return `From ${minStr}`
  return 'Compensation Listed Inside Role'
}

interface TalentShieldProfessionalState {
  active: boolean
  mode?: 'outbound_sourcing' | 'inbound_dm_gate'
  bridgeGateMode?: 'credit_shield' | 'advisory_score_verify' | 'identity_fast_pass'
  organizationName?: string
  hasPostVerifyRedirect?: boolean
  postVerifyRedirectHost?: string | null
  directoryPreferences?: {
    isDiscoverable: boolean
    maskNameInSearch: boolean
  }
  authenticated?: boolean
  viewerRole?: string | null
  isIdVerified?: boolean
  alreadyRedeemed?: boolean
  existingReferenceId?: string | null
  existingMatchScore?: number | null
  existingPostVerifyRedirectUrl?: string | null
  existingDestinationUrl?: string | null
  lockedBelowThreshold?: boolean
  heldForReview?: boolean
  employerSponsoredAvailable?: boolean
  preStripeTrueFitPassed?: boolean
  preStripeTrueFitWaived?: boolean
  preStripeMatchScore?: number | null
  initialStructuredSkills?: Array<{ skill: string; years: number }>
  initialExperienceYears?: number | null
  initialBio?: string
  sponsorshipGate?: {
    minYearsExperience: number | null
    minYearsField: string
    topSkills?: string[]
    workModel: string
    salaryMin: number | null
    salaryMax: number | null
    payType: string
  } | null
  hasStructuredSkills?: boolean
  canApplyOutbound?: boolean
  tierLabel?: string
  protectedRolePreview?: {
    title: string
    work_model: string
    salary_min: number | null
    salary_max: number | null
    industry_vertical: string
    employer_pitch: string
  }
}

export default function PublicInboundShieldAirlockPage() {
  const params = useParams()
  const rawTokenParam = params?.token
  const token = Array.isArray(rawTokenParam) ? rawTokenParam[0] || '' : String(rawTokenParam || '')
  const isEmployerInviteToken = token.startsWith('ss_inv_')

  const [loading, setLoading] = useState(true)
  const [ctx, setCtx] = useState<AirlockState | null>(null)
  const [profCtx, setProfCtx] = useState<TalentShieldProfessionalState | null>(null)
  const [selectedJobId, setSelectedJobId] = useState('')
  const [employerPitch, setEmployerPitch] = useState('')
  const [professionalNote, setProfessionalNote] = useState('')
  const [gateWorkModelOk, setGateWorkModelOk] = useState<'yes' | 'no' | null>(null)
  const [gatePayRangeOk, setGatePayRangeOk] = useState<'yes' | 'no' | null>(null)
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [isDraggingResume, setIsDraggingResume] = useState(false)
  const resumeInputRef = useRef<HTMLInputElement | null>(null)
  const [checkingPreStripeFit, setCheckingPreStripeFit] = useState(false)
  const [preStripePassInfo, setPreStripePassInfo] = useState<{
    matchScore: number
    extractedSkillsCount?: number
  } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [identitySyncing, setIdentitySyncing] = useState(false)
  const [autoFinalizing, setAutoFinalizing] = useState(false)
  const [identityProcessingNote, setIdentityProcessingNote] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [belowThresholdLocked, setBelowThresholdLocked] = useState(false)
  const [allowDirectoryDiscoverable, setAllowDirectoryDiscoverable] = useState(true)
  const [maskNameInSearch, setMaskNameInSearch] = useState(false)
  const [desktopLinkOpen, setDesktopLinkOpen] = useState(false)
  const [desktopLinkEmail, setDesktopLinkEmail] = useState('')
  const [desktopLinkSending, setDesktopLinkSending] = useState(false)
  const [desktopLinkMsg, setDesktopLinkMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const autoRedeemAttemptedRef = useRef(false)
  const intakeLoggedRef = useRef(false)
  const [channelSource, setChannelSource] = useState<string>('direct')

  useEffect(() => {
    if (typeof window === 'undefined' || !token) return
    const storageKey = `ss_src_${token}`
    const params = new URLSearchParams(window.location.search)
    const rawSrc = params.get('src')
    let resolved = 'direct'
    if (rawSrc) {
      resolved = normalizeChannelTag(rawSrc)
      try {
        window.sessionStorage.setItem(storageKey, resolved)
      } catch {
        // Ignore storage errors
      }
    } else {
      try {
        const saved = window.sessionStorage.getItem(storageKey)
        if (saved) resolved = normalizeChannelTag(saved)
      } catch {
        // Ignore storage errors
      }
    }
    setChannelSource(resolved)

    if (!intakeLoggedRef.current && token.startsWith('ss_inv_')) {
      intakeLoggedRef.current = true
      recordFrontDoorChannelEventAction({
        token,
        channelSource: resolved,
        outcome: 'intake_click',
      }).catch(() => {})
    }
  }, [token])

  const handleSendDesktopApplyLink = async () => {
    const cleanEmail = desktopLinkEmail.trim()
    if (!cleanEmail) {
      setDesktopLinkMsg({ type: 'err', text: 'Please enter your email address.' })
      return
    }
    setDesktopLinkSending(true)
    setDesktopLinkMsg(null)
    try {
      const r = await fetch('/api/careers/email-apply-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, token, src: channelSource }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok || !data?.ok) {
        setDesktopLinkMsg({
          type: 'err',
          text: data?.error || 'Could not send link right now.',
        })
      } else {
        setDesktopLinkMsg({
          type: 'ok',
          text: data?.message || 'Link emailed! Open it when you are at your desk.',
        })
        setDesktopLinkEmail('')
      }
    } catch {
      setDesktopLinkMsg({ type: 'err', text: 'Network error sending reminder email.' })
    } finally {
      setDesktopLinkSending(false)
    }
  }
  const [deliverySuccess, setDeliverySuccess] = useState<{
    referenceId: string
    remainingCredits: number
  } | null>(null)
  const [profRedeemSuccess, setProfRedeemSuccess] = useState<{
    mode: 'outbound_sourcing' | 'inbound_dm_gate'
    referenceId: string
    matchScore: number | null
    organizationName: string
    postVerifyRedirectUrl?: string | null
    destinationUrl: string
  } | null>(null)

  const prefsStorageKey = token ? `ss_bridge_prefs_${token}` : ''

  const persistBridgePrefs = useCallback(
    (next: { note?: string; allowDirectoryDiscoverable?: boolean; maskNameInSearch?: boolean }) => {
      if (typeof window === 'undefined' || !prefsStorageKey) return
      try {
        const payload = JSON.stringify({
          note: next.note ?? professionalNote,
          allowDirectoryDiscoverable:
            next.allowDirectoryDiscoverable ?? allowDirectoryDiscoverable,
          maskNameInSearch: next.maskNameInSearch ?? maskNameInSearch,
        })
        window.sessionStorage.setItem(prefsStorageKey, payload)
        window.localStorage.setItem(prefsStorageKey, payload)
      } catch {}
    },
    [prefsStorageKey, professionalNote, allowDirectoryDiscoverable, maskNameInSearch]
  )

  const readSavedBridgePrefs = useCallback((): {
    note: string
    allowDirectoryDiscoverable: boolean
    maskNameInSearch: boolean
  } => {
    if (typeof window === 'undefined' || !prefsStorageKey) {
      return { note: '', allowDirectoryDiscoverable: true, maskNameInSearch: false }
    }
    try {
      const raw =
        window.sessionStorage.getItem(prefsStorageKey) ||
        window.localStorage.getItem(prefsStorageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        return {
          note: typeof parsed?.note === 'string' ? parsed.note : '',
          allowDirectoryDiscoverable: parsed?.allowDirectoryDiscoverable !== false,
          maskNameInSearch: Boolean(parsed?.maskNameInSearch === true),
        }
      }
    } catch {}
    return { note: '', allowDirectoryDiscoverable: true, maskNameInSearch: false }
  }, [prefsStorageKey])

  const clearPendingBridgeMemory = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
        if (prefsStorageKey) {
          window.sessionStorage.removeItem(prefsStorageKey)
          window.localStorage.removeItem(prefsStorageKey)
        }
      } catch {}
    }
    clearBridgeReturnCookie().catch(() => {})
  }, [prefsStorageKey])

  const loadContext = useCallback(async () => {
    if (!token) {
      setCtx({ active: false })
      setProfCtx({ active: false })
      setLoading(false)
      return
    }
    if (token.startsWith('ss_inv_')) {
      const searchParams =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
      const previewGate = searchParams?.get('preview_gate') === '1'
      const returningFromIdentity = searchParams?.get('identity') === 'complete'
      let identityJustConfirmed = false
      if (returningFromIdentity) {
        setIdentitySyncing(true)
        setIdentityProcessingNote(false)
        try {
          const putRes = await fetch('/api/identity/create-session', { method: 'PUT' })
          const putData = await putRes.json().catch(() => ({}))
          if (putData?.verified) {
            identityJustConfirmed = true
          } else if (putData?.status === 'processing' && !putData?.verified) {
            setIdentityProcessingNote(true)
          }
        } catch {}
        setIdentitySyncing(false)
        if (typeof window !== 'undefined') {
          try {
            const cleanedUrl = new URL(window.location.href)
            cleanedUrl.searchParams.delete('identity')
            window.history.replaceState({}, '', `${cleanedUrl.pathname}${cleanedUrl.search}`)
          } catch {}
        }
      }

      const res = (await getTalentShieldProfessionalContextAction(token, previewGate)) as TalentShieldProfessionalState
      setProfCtx(res)

      const savedPrefs = readSavedBridgePrefs()
      if (savedPrefs.note) setProfessionalNote(savedPrefs.note)
      if (res?.directoryPreferences) {
        setAllowDirectoryDiscoverable(
          savedPrefs.allowDirectoryDiscoverable ?? res.directoryPreferences.isDiscoverable
        )
        setMaskNameInSearch(
          savedPrefs.maskNameInSearch || res.directoryPreferences.maskNameInSearch
        )
      }

      if (!res?.active || res?.lockedBelowThreshold) {
        clearPendingBridgeMemory()
      } else if (res?.viewerRole !== 'employer' && !res?.isIdVerified) {
        const canonicalReturn = `/hiring-bridge/${encodeURIComponent(token)}`
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem(BRIDGE_RETURN_STORAGE_KEY, canonicalReturn)
          } catch {}
        }
        persistBridgeReturnCookie(canonicalReturn).catch(() => {})
      }
      if (res?.lockedBelowThreshold || res?.heldForReview) {
        setBelowThresholdLocked(true)
      }
      if (res?.preStripeTrueFitPassed) {
        setPreStripePassInfo({
          matchScore: Number(res.preStripeMatchScore ?? 40),
        })
      }

      if (res?.alreadyRedeemed && res?.existingReferenceId && res?.mode) {
        clearPendingBridgeMemory()
        setProfRedeemSuccess({
          mode: res.mode,
          referenceId: res.existingReferenceId,
          matchScore:
            typeof res.existingMatchScore === 'number' ? res.existingMatchScore : null,
          organizationName: res.organizationName || 'the Employer',
          postVerifyRedirectUrl: res.existingPostVerifyRedirectUrl || null,
          destinationUrl: String(res.existingDestinationUrl || '/dashboard'),
        })
        setLoading(false)
        return
      }

      // Zero-click auto-redemption when returning from Stripe Identity verified
      if (
        (returningFromIdentity || identityJustConfirmed) &&
        res?.active &&
        res?.authenticated &&
        res?.viewerRole === 'professional' &&
        res?.isIdVerified &&
        !res?.lockedBelowThreshold &&
        !autoRedeemAttemptedRef.current
      ) {
        autoRedeemAttemptedRef.current = true
        setAutoFinalizing(true)
        setLoading(false)
        try {
          const redeemRes = await redeemEmployerTalentShieldLinkAction({
            rawToken: token,
            candidateNote: savedPrefs.note || '',
            allowDirectoryDiscoverable: savedPrefs.allowDirectoryDiscoverable,
            maskNameInSearch: savedPrefs.maskNameInSearch,
          })
          if ('belowThreshold' in redeemRes && redeemRes.belowThreshold) {
            clearPendingBridgeMemory()
            setBelowThresholdLocked(true)
          } else if ('error' in redeemRes && redeemRes.error) {
            setErrorMsg(redeemRes.error)
          } else if ('success' in redeemRes && redeemRes.success && redeemRes.referenceId && redeemRes.mode) {
            clearPendingBridgeMemory()
            setProfRedeemSuccess({
              mode: redeemRes.mode,
              referenceId: redeemRes.referenceId,
              matchScore:
                typeof redeemRes.matchScore === 'number' ? redeemRes.matchScore : null,
              organizationName:
                ('organizationName' in redeemRes && redeemRes.organizationName) ||
                res.organizationName ||
                'the Employer',
              postVerifyRedirectUrl:
                'postVerifyRedirectUrl' in redeemRes ? redeemRes.postVerifyRedirectUrl : null,
              destinationUrl: String(redeemRes.destinationUrl || '/dashboard'),
            })
          }
        } catch (autoErr: any) {
          setErrorMsg(autoErr?.message || 'Unable to finalize your Verified Dossier automatically. Please click submit below.')
        } finally {
          setAutoFinalizing(false)
        }
        return
      }

      setLoading(false)
      return
    }
    setCtx({ active: false })
    setLoading(false)
  }, [token, clearPendingBridgeMemory, readSavedBridgePrefs])

  useEffect(() => {
    loadContext()
  }, [loadContext])

  const scrollViewportToTop = useCallback(() => {
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    })
  }, [])

  useEffect(() => {
    if (belowThresholdLocked || preStripePassInfo || profRedeemSuccess || deliverySuccess) {
      scrollViewportToTop()
    }
  }, [belowThresholdLocked, preStripePassInfo, profRedeemSuccess, deliverySuccess, scrollViewportToTop])

  useEffect(() => {
    const redirectUrl = profRedeemSuccess?.postVerifyRedirectUrl
    if (!redirectUrl || typeof window === 'undefined') return
    const timer = window.setTimeout(() => {
      window.location.assign(redirectUrl)
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [profRedeemSuccess?.postVerifyRedirectUrl])

  const handleSubmitInvitation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedJobId) {
      setErrorMsg('Please select an active Protected Role to submit.')
      return
    }
    setErrorMsg(null)
    setSubmitting(true)
    const res = await submitEmployerAirlockInvitationAction({
      rawToken: token,
      jobId: selectedJobId,
      employerPitch,
    })
    setSubmitting(false)
    if (res.error) {
      setErrorMsg(res.error)
      return
    }
    if (res.success && res.referenceId) {
      setDeliverySuccess({
        referenceId: res.referenceId,
        remainingCredits: Number(res.remainingCredits ?? 0),
      })
    }
  }

  const handleRedeemProtectedRole = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSubmitting(true)
    const res = await redeemEmployerTalentShieldLinkAction({
      rawToken: token,
      candidateNote: professionalNote,
      allowDirectoryDiscoverable,
      maskNameInSearch,
      channelSource,
    })
    setSubmitting(false)
    if ('belowThreshold' in res && res.belowThreshold) {
      clearPendingBridgeMemory()
      setBelowThresholdLocked(true)
      return
    }
    if ('error' in res && res.error) {
      setErrorMsg(res.error)
      return
    }
    if ('success' in res && res.success && res.referenceId && res.mode) {
      clearPendingBridgeMemory()
      setProfRedeemSuccess({
        mode: res.mode,
        referenceId: res.referenceId,
        matchScore: typeof res.matchScore === 'number' ? res.matchScore : null,
        organizationName:
          ('organizationName' in res && res.organizationName) ||
          profCtx?.organizationName ||
          'the Employer',
        postVerifyRedirectUrl:
          'postVerifyRedirectUrl' in res ? res.postVerifyRedirectUrl : null,
        destinationUrl: String(res.destinationUrl || '/dashboard'),
      })
    }
  }

  const returnPath = `/hiring-bridge/${encodeURIComponent(token)}`

  const handleSelectResumeFile = (file: File | null) => {
    setErrorMsg(null)
    if (!file) {
      setResumeFile(null)
      return
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      setErrorMsg('Please select a PDF, DOCX, or TXT resume file (no alignment attempt was used).')
      return
    }
    if (file.size === 0) {
      setErrorMsg('That file appears to be empty. Please choose a valid PDF, DOCX, or TXT resume.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Resume file must be 10 MB or smaller.')
      return
    }
    setResumeFile(file)
  }

  const handleEvaluatePreStripeTrueFit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!resumeFile) {
      setErrorMsg('Please upload your PDF, DOCX, or TXT resume before checking TrueFit™ alignment.')
      return
    }
    setCheckingPreStripeFit(true)
    try {
      const fd = new FormData()
      fd.set('rawToken', token)
      fd.set('workModelConfirmed', gateWorkModelOk === 'yes' ? 'true' : 'false')
      fd.set('payRangeConfirmed', gatePayRangeOk === 'yes' ? 'true' : 'false')
      fd.set('src', channelSource)
      fd.set('resume', resumeFile)
      const res = await evaluateBridgePreStripeResumeTrueFitAction(fd)
      if ('belowThreshold' in res && res.belowThreshold) {
        clearPendingBridgeMemory()
        setBelowThresholdLocked(true)
        return
      }
      if ('error' in res && res.error) {
        setErrorMsg(res.error)
        return
      }
      if ('passed' in res && res.passed) {
        setPreStripePassInfo({
          matchScore: Number(res.matchScore ?? 40),
          extractedSkillsCount:
            'extractedSkillsCount' in res ? Number(res.extractedSkillsCount || 0) : undefined,
        })
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to parse your resume and check TrueFit™ alignment right now. Please try again (no alignment attempt was used).')
    } finally {
      setCheckingPreStripeFit(false)
    }
  }

  const handleLaunchSponsoredIdentity = async () => {
    setErrorMsg(null)
    setSubmitting(true)
    try {
      persistBridgePrefs({
        note: professionalNote,
        allowDirectoryDiscoverable,
        maskNameInSearch,
      })
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(BRIDGE_RETURN_STORAGE_KEY, returnPath)
      }
      persistBridgeReturnCookie(returnPath).catch(() => {})

      // Mode 3 optional resume upload prior to launching Stripe Identity
      if (profCtx?.bridgeGateMode === 'identity_fast_pass' && resumeFile && !preStripePassInfo) {
        const fd = new FormData()
        fd.set('rawToken', token)
        fd.set('workModelConfirmed', 'true')
        fd.set('payRangeConfirmed', 'true')
        fd.set('resume', resumeFile)
        const optRes = await evaluateBridgePreStripeResumeTrueFitAction(fd)
        if ('error' in optRes && optRes.error) {
          setErrorMsg(optRes.error)
          setSubmitting(false)
          return
        }
      }

      const res = await fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bridgeToken: token,
          returnTo: `${returnPath}?identity=complete`,
          gateConfirmed: true,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      setErrorMsg(data?.error || 'Unable to launch Employer-Sponsored ID Verification. Please try again.')
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error launching Employer-Sponsored ID Verification.')
    } finally {
      setSubmitting(false)
    }
  }

  if (isEmployerInviteToken) {
    const preview = profCtx?.protectedRolePreview
    const previewPay = preview
      ? formatRolePaySummary({
          id: 'preview',
          title: preview.title,
          work_model: preview.work_model,
          salary_min: preview.salary_min,
          salary_max: preview.salary_max,
          pay_type: 'annual',
        })
      : ''
    const isDmGate = profCtx?.mode === 'inbound_dm_gate'
    const orgName = profCtx?.organizationName || 'this Employer'
    const bridgeGateMode = profCtx?.bridgeGateMode || 'credit_shield'
    const isFastPassMode = bridgeGateMode === 'identity_fast_pass'
    const isAdvisoryMode = bridgeGateMode === 'advisory_score_verify'

    const consentAndPrefsBlock = (
      <div className="rounded-xl border border-slate-800 bg-[#020617]/80 p-4 sm:p-5 space-y-3.5">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Verified Dossier Delivery Disclosure · {orgName}
          </p>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Completing this $0 employer-sponsored check automatically delivers your Verified Dossier (confirmed Legal Name Match status, direct contact email, resume, and TrueFit™ summary) directly to <strong className="text-white">{orgName}</strong> and activates your reusable <strong className="text-white">SpecialSauce Verified Shield</strong> ($0 1-click fast pass on future roles).
            {profCtx?.hasPostVerifyRedirect && profCtx?.postVerifyRedirectHost
              ? ` After delivery, you will be routed to ${profCtx.postVerifyRedirectHost} for your next step.`
              : ''}
          </p>
        </div>

        <div className="space-y-2.5 pt-1 border-t border-slate-800/90">
          <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-slate-200">
            <input
              type="checkbox"
              checked={allowDirectoryDiscoverable}
              onChange={(e) => {
                const nextVal = e.target.checked
                setAllowDirectoryDiscoverable(nextVal)
                persistBridgePrefs({ allowDirectoryDiscoverable: nextVal })
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0f172a] text-emerald-500 focus:ring-emerald-500/40"
            />
            <span>
              Make my verified profile discoverable in the Secured Workforce Ecosystem directory after {orgName}&apos;s 30-day review window
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-slate-300">
            <input
              type="checkbox"
              checked={maskNameInSearch}
              onChange={(e) => {
                const nextVal = e.target.checked
                setMaskNameInSearch(nextVal)
                persistBridgePrefs({ maskNameInSearch: nextVal })
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0f172a] text-sky-500 focus:ring-sky-500/40"
            />
            <span>
              Mask my name in passive directory search until I accept an outreach
            </span>
          </label>
        </div>
      </div>
    )

    return (
      <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#020617] text-white selection:bg-emerald-500/30 selection:text-white">
        {profCtx?.authenticated ? (
          <ShieldWorkspaceHeader viewerRole={profCtx.viewerRole} />
        ) : (
          <PublicHeader fixed />
        )}

        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 pt-28 pb-14 sm:pt-32 sm:pb-20">
          {loading || identitySyncing || autoFinalizing ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 sm:p-10 shadow-2xl text-center space-y-3">
              <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                {autoFinalizing
                  ? `Finalizing & delivering your Verified Dossier to ${orgName}...`
                  : identitySyncing
                    ? 'Confirming your Real-Person ID check and preparing your Verified Dossier...'
                    : 'Checking Verified Hiring Bridge link...'}
              </p>
            </div>
          ) : profRedeemSuccess ? (
            <div className="rounded-2xl border border-emerald-500/50 bg-[#0b1220] p-8 sm:p-10 shadow-2xl space-y-6">
              <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300">
                ✓{' '}
                {profRedeemSuccess.matchScore !== null
                  ? `${profRedeemSuccess.matchScore}% TrueFit™ · Verified Dossier Delivered`
                  : 'Real-Person ID Verified · Fast Pass Dossier Delivered'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {profRedeemSuccess.postVerifyRedirectUrl
                  ? `Verified Dossier delivered to ${profRedeemSuccess.organizationName} — opening next step...`
                  : `Verified Dossier Delivered to ${profRedeemSuccess.organizationName}`}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Your Verified Dossier (Ref: {profRedeemSuccess.referenceId}) has been delivered directly to{' '}
                <strong className="text-white">{profRedeemSuccess.organizationName}</strong>, and your reusable SpecialSauce Verified Shield is active for $0 1-click verification on future roles.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {profRedeemSuccess.postVerifyRedirectUrl && (
                  <a
                    href={profRedeemSuccess.postVerifyRedirectUrl}
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
                  >
                    Continue to Next Step →
                  </a>
                )}
                <Link
                  href={profRedeemSuccess.destinationUrl}
                  className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
                >
                  {profRedeemSuccess.mode === 'inbound_dm_gate'
                    ? 'View My Applications →'
                    : 'Open Professional Invitations →'}
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:text-white transition"
                >
                  Dashboard Overview
                </Link>
              </div>
            </div>
          ) : !profCtx?.active ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 sm:p-10 shadow-2xl space-y-5">
              <span className="inline-flex items-center rounded-full bg-rose-500/15 border border-rose-400/35 px-3 py-1 text-xs font-semibold text-rose-300">
                Verification Link Inactive
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                This Protected Role link is no longer active.
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                SpecialSauce.io Verified Hiring Bridge links are time-limited and tied to active Protected Roles. Once expired or retired by the verified Employer, the link closes permanently.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/signup/professional"
                  className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
                >
                  Join as a Verified Professional →
                </Link>
                <Link
                  href="/how-it-works?tab=professional"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:text-white transition"
                >
                  How the 2-Stage Privacy Handshake Works
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-10 shadow-2xl space-y-6">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-semibold text-emerald-300">
                  🛡️ SpecialSauce.io Verified Hiring Bridge •{' '}
                  {isDmGate ? 'Verified Hiring-Manager Gate' : 'Verified Protected Role Invitation'}
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  Verified Hiring Bridge — Real-Person &amp; Role Alignment Check
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Complete your $0 employer-sponsored check to deliver your Verified Dossier directly to the hiring team and activate your reusable SpecialSauce Verified Shield.
                </p>
              </div>

              {identityProcessingNote && !profCtx.isIdVerified && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-semibold text-emerald-200">
                    Your Real-Person ID check is still finalizing with Stripe (usually 15–30 seconds). Refresh right here—no need to restart.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true)
                      fetch('/api/identity/create-session', { method: 'PUT' })
                        .catch(() => {})
                        .finally(() => loadContext())
                    }}
                    className="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
                  >
                    Refresh Verification Status →
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              {belowThresholdLocked || profCtx.lockedBelowThreshold || profCtx.heldForReview ? (
                <div className="rounded-2xl border border-sky-500/40 bg-[#0f172a] p-6 sm:p-7 space-y-5">
                  <div className="space-y-2.5">
                    <span className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-400/35 px-3 py-1 text-xs font-semibold text-sky-300">
                      Held for Manual Review · {orgName}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      Your Resume Has Been Routed for Manual Review
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      Your resume has been routed to <strong className="text-white">{orgName}&apos;s</strong> hiring team for manual review prior to identity verification. Their team has been notified and can unlock your $0 employer-sponsored identity check with one click if they choose to move forward.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#020617]/80 p-5 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-sky-300">
                      {profCtx.isIdVerified
                        ? 'Your Verified Profile Is Active in the Ecosystem'
                        : 'Or Activate Your Reusable Verified Shield Today — $5 Once ($0/mo Forever)'}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {profCtx.isIdVerified
                        ? 'Explore stronger Protected Role matches in your workspace, stay discoverable behind our 2-Stage Privacy Vault, and receive unlimited direct invitations from verified employers.'
                        : 'Verify once with our $5 Explorer Verification ($0/mo forever — 100% credited toward Month 1 if you ever upgrade). Appear in Employer Search, receive unlimited direct employer invitations, and check TrueFit™ alignment across open Protected Roles.'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link
                        href={
                          !profCtx.authenticated
                            ? '/signup/professional?plan=explorer'
                            : profCtx.isIdVerified
                              ? '/dashboard/membership'
                              : '/onboarding?plan=explorer'
                        }
                        className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition"
                      >
                        {profCtx.isIdVerified
                          ? 'View Membership & Plan Settings →'
                          : 'Verify Once for $5 Explorer ($0/mo Forever) →'}
                      </Link>
                      <Link
                        href="/dashboard"
                        className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white transition"
                      >
                        Back to Dashboard
                      </Link>
                    </div>
                  </div>
                </div>
              ) : !profCtx.authenticated ? (
                <div className="rounded-xl border border-sky-500/30 bg-[#0f172a] p-6 space-y-4">
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    Sign In or Create Your Professional Account
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {isDmGate
                      ? 'Sign in or create your SpecialSauce Professional account to check your 40%+ TrueFit™ alignment first. If you qualify, this Employer covers your one-time Real-Person ID check at $0 cost so you can submit your Protected Application.'
                      : 'Sign in or create your SpecialSauce Professional account to check your 40%+ TrueFit™ alignment first. If you qualify, this Employer covers your one-time Real-Person ID check at $0 cost so you can receive this Protected Role invitation.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href={`/login?next=${encodeURIComponent(returnPath)}`}
                      className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
                    >
                      Professional Sign In →
                    </Link>
                    <Link
                      href={`/signup/professional?next=${encodeURIComponent(returnPath)}`}
                      className="inline-flex items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-5 py-2.5 text-sm font-semibold text-emerald-300 transition"
                    >
                      Create Verified Professional Account
                    </Link>
                  </div>
                </div>
              ) : profCtx.viewerRole === 'employer' ? (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-5 space-y-3">
                  <p className="text-sm font-bold text-emerald-300">
                    ✓ Employer Link Preview Active
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    You are viewing this Verified Hiring Bridge link while signed in with an Employer account. Unverified applicants complete a 40%+ TrueFit™ alignment check first (one attempt per role) before unlocking a $0 Employer-Sponsored ID check—so unqualified applicants never consume your sponsored allowance.
                  </p>
                  <Link
                    href="/dashboard/employer/hiring-bridge"
                    className="inline-flex items-center text-xs sm:text-sm font-semibold text-emerald-400 hover:text-emerald-300 hover:underline"
                  >
                    ← Back to Verified Hiring Bridge
                  </Link>
                </div>
              ) : !profCtx.isIdVerified ? (
                profCtx.employerSponsoredAvailable ? (
                  (() => {
                    const gate = profCtx.sponsorshipGate
                    const gateFailed = gateWorkModelOk === 'no' || gatePayRangeOk === 'no'
                    const gatePassed = gateWorkModelOk === 'yes' && gatePayRangeOk === 'yes'
                    const gateWorkModelLabel = String(gate?.workModel || 'remote').replace(/_/g, '-')
                    const gatePaySummary = gate
                      ? formatRolePaySummary({
                          id: 'gate',
                          title: 'Role',
                          work_model: gate.workModel,
                          salary_min: gate.salaryMin,
                          salary_max: gate.salaryMax,
                          pay_type: gate.payType,
                        })
                      : 'Listed inside role'
                    const isPreStripePassed = Boolean(preStripePassInfo || profCtx.preStripeTrueFitPassed)
                    const verifiedPreStripeScore =
                      preStripePassInfo?.matchScore ?? profCtx.preStripeMatchScore ?? 40

                    if (isFastPassMode) {
                      return (
                        <div className="rounded-xl border border-emerald-500/45 bg-[#0f172a] p-5 sm:p-6 space-y-5">
                          <div className="space-y-2">
                            <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300">
                              ✓ Identity Fast Pass · $0 Sponsored by {orgName}
                            </span>
                            <h2 className="text-lg sm:text-xl font-bold text-white">
                              Complete Your $0 Real-Person ID Check for {orgName}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                              {orgName} covers your one-time government ID check at $0 cost. As soon as Stripe confirms your identity, your Verified Dossier delivers automatically with zero extra clicks.
                            </p>
                          </div>

                          {preview && (
                            <div className="rounded-xl border border-slate-800 bg-[#020617]/80 p-4 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-white">{preview.title}</p>
                                <p className="text-xs text-slate-400 mt-0.5">{orgName}</p>
                              </div>
                              <span className="rounded-full bg-[#0f172a] border border-slate-700 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                                {String(preview.work_model || 'remote').toUpperCase()} • {previewPay}
                              </span>
                            </div>
                          )}

                          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#020617]/80 p-4">
                            <p className="text-xs font-bold text-white">
                              Optional Resume Attachment (PDF, DOCX, or TXT)
                            </p>
                            <p className="text-xs text-slate-400">
                              Not required for Identity Fast Pass—attach a resume only if you also want an advisory TrueFit™ summary included in your Verified Dossier.
                            </p>
                            <input
                              ref={resumeInputRef}
                              type="file"
                              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                              className="hidden"
                              onChange={(e) => handleSelectResumeFile(e.target.files?.[0] || null)}
                            />
                            <button
                              type="button"
                              onClick={() => resumeInputRef.current?.click()}
                              className="inline-flex items-center rounded-lg border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 transition cursor-pointer"
                            >
                              {resumeFile ? `✓ ${resumeFile.name} (Click to replace)` : 'Attach Optional Resume'}
                            </button>
                          </div>

                          {consentAndPrefsBlock}

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleLaunchSponsoredIdentity}
                            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition cursor-pointer"
                          >
                            {submitting ? 'Launching $0 Stripe Identity...' : `Verify Real-Person ID for $0 & Send to ${orgName} →`}
                          </button>
                        </div>
                      )
                    }

                    if (isPreStripePassed) {
                      return (
                        <div className="rounded-xl border border-emerald-500/45 bg-[#0f172a] p-5 sm:p-6 space-y-5">
                          <div className="space-y-2">
                            <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300">
                              ✓ Step 1 Complete ·{' '}
                              {profCtx.preStripeTrueFitWaived
                                ? 'Employer Floor Waiver Approved'
                                : isAdvisoryMode
                                  ? `${verifiedPreStripeScore}% Advisory TrueFit™ Recorded`
                                  : `${verifiedPreStripeScore}% TrueFit™ Alignment Verified`}
                            </span>
                            <h2 className="text-lg sm:text-xl font-bold text-white">
                              Step 2: Complete Your $0 Employer-Sponsored Real-Person ID Check
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                              Your resume is safely stored and your profile is ready—you won&apos;t need to upload it again. Complete your quick one-time government ID check at $0 cost (covered by {orgName}) and your Verified Dossier will be delivered automatically when you return.
                            </p>
                          </div>

                          {consentAndPrefsBlock}

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleLaunchSponsoredIdentity}
                            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition cursor-pointer"
                          >
                            {submitting ? 'Launching $0 Stripe Identity...' : `Verify Real-Person ID for $0 & Deliver to ${orgName} →`}
                          </button>
                        </div>
                      )
                    }

                    return (
                      <form
                        onSubmit={handleEvaluatePreStripeTrueFit}
                        className="rounded-xl border border-emerald-500/35 bg-[#0f172a] p-5 sm:p-6 space-y-5"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-400/35 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                              Step 1 of 2 · Resume TrueFit™ Check
                            </span>
                            <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                              $0 Employer-Sponsored ID Unlocks at 40%+ Match
                            </span>
                          </div>
                          <p className="text-sm sm:text-base font-bold text-white pt-1">
                            Confirm Role Fit &amp; Upload Your Resume to Check 40%+ TrueFit™
                          </p>
                          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                            Confirm these quick role details and upload your resume. If your background clears 40%+ TrueFit™, this Employer covers your one-time government ID check at $0 cost. Each Protected Role allows one alignment check.
                          </p>
                        </div>

                        {preview && (
                          <div className="rounded-xl border border-slate-800 bg-[#020617]/80 p-4 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-white">{preview.title}</p>
                              {preview.industry_vertical && (
                                <p className="text-xs text-slate-400 mt-0.5">{preview.industry_vertical}</p>
                              )}
                            </div>
                            <span className="rounded-full bg-[#0f172a] border border-slate-700 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                              {String(preview.work_model || 'remote').toUpperCase()} • {previewPay}
                            </span>
                          </div>
                        )}

                        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#020617]/80 p-4">
                          <div className="space-y-2">
                            <p className="text-xs sm:text-sm font-semibold text-white">
                              1. This role is <span className="uppercase text-emerald-300">{gateWorkModelLabel}</span>. Are you comfortable with this work model?
                            </p>
                            <div className="flex gap-2.5">
                              <button
                                type="button"
                                onClick={() => setGateWorkModelOk('yes')}
                                className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                                  gateWorkModelOk === 'yes'
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setGateWorkModelOk('no')}
                                className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                                  gateWorkModelOk === 'no'
                                    ? 'bg-rose-600 text-white border-rose-500'
                                    : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                No
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <p className="text-xs sm:text-sm font-semibold text-white">
                              2. The pay range for this role is <span className="text-emerald-300">{gatePaySummary}</span>. Are you comfortable with this pay range?
                            </p>
                            <div className="flex gap-2.5">
                              <button
                                type="button"
                                onClick={() => setGatePayRangeOk('yes')}
                                className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                                  gatePayRangeOk === 'yes'
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setGatePayRangeOk('no')}
                                className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                                  gatePayRangeOk === 'no'
                                    ? 'bg-rose-600 text-white border-rose-500'
                                    : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                No
                              </button>
                            </div>
                          </div>
                        </div>

                        {gateFailed ? (
                          <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 space-y-2.5">
                            <p className="text-sm font-bold text-amber-300">
                              Not Eligible for Employer-Sponsored Verification on This Role
                            </p>
                            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                              Because this role&apos;s requirements do not match your answers, this Employer&apos;s $0 sponsorship does not apply. You can still join The World&apos;s First Secured Workforce Ecosystem™ on your own with the one-time $5 Explorer Verification ($0/mo forever — 100% credited toward Month 1 if you ever upgrade) to receive unlimited invitations behind our 2-Stage Privacy Vault.
                            </p>
                            <Link
                              href="/onboarding?plan=explorer"
                              className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition"
                            >
                              Verify on Your Own ($5 Explorer · $0/mo Forever) →
                            </Link>
                          </div>
                        ) : (
                          <>
                            <div className="space-y-3 rounded-xl border border-slate-800 bg-[#020617]/80 p-4 sm:p-5">
                              <div className="space-y-1">
                                <p className="text-xs sm:text-sm font-bold text-white">
                                  Upload Your Resume (PDF, DOCX, or TXT)
                                </p>
                                <p className="text-xs text-slate-300 leading-relaxed">
                                  Upload your resume to check your 40%+ TrueFit™ alignment in seconds. Your name, contact info, and resume file stay locked inside your private vault and are never shared unless you qualify, verify, and submit.
                                </p>
                              </div>

                              <input
                                ref={resumeInputRef}
                                type="file"
                                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                                className="hidden"
                                onChange={(e) => {
                                  const picked = e.target.files?.[0] || null
                                  handleSelectResumeFile(picked)
                                }}
                              />

                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() => !checkingPreStripeFit && resumeInputRef.current?.click()}
                                onKeyDown={(e) => {
                                  if ((e.key === 'Enter' || e.key === ' ') && !checkingPreStripeFit) {
                                    e.preventDefault()
                                    resumeInputRef.current?.click()
                                  }
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault()
                                  if (!checkingPreStripeFit) setIsDraggingResume(true)
                                }}
                                onDragLeave={(e) => {
                                  e.preventDefault()
                                  setIsDraggingResume(false)
                                }}
                                onDrop={(e) => {
                                  e.preventDefault()
                                  setIsDraggingResume(false)
                                  if (checkingPreStripeFit) return
                                  const dropped = e.dataTransfer?.files?.[0] || null
                                  handleSelectResumeFile(dropped)
                                }}
                                className={`rounded-xl border-2 border-dashed p-5 sm:p-6 text-center transition cursor-pointer ${
                                  isDraggingResume
                                    ? 'border-sky-400 bg-sky-950/35'
                                    : resumeFile
                                      ? 'border-emerald-500/50 bg-emerald-950/20 hover:border-emerald-400/70'
                                      : 'border-slate-700 bg-[#0f172a] hover:border-sky-500/60 hover:bg-slate-900'
                                }`}
                              >
                                {resumeFile ? (
                                  <div className="space-y-1.5">
                                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                                      ✓ Resume Ready for Private TrueFit™ Check
                                    </p>
                                    <p className="text-sm font-bold text-white break-all">
                                      {resumeFile.name}
                                    </p>
                                    <p className="text-xs text-slate-400">
                                      {(resumeFile.size / 1024).toFixed(0)} KB · Click or drop another file to replace
                                    </p>
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    <p className="text-sm font-bold text-white">
                                      Drop your resume here or click to browse
                                    </p>
                                    <p className="text-xs text-slate-400">
                                      Supports PDF, DOCX, or TXT (up to 10 MB) · Private 2-Stage Vault Protected
                                    </p>
                                  </div>
                                )}
                              </div>

                              {/* Mobile Helper: Email Link for Desktop (0 attempts / 0 ID checks consumed) */}
                              <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => setDesktopLinkOpen((prev) => !prev)}
                                  className="w-full flex items-center justify-between text-xs font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                                >
                                  <span>On your phone? Email this role to finish at your desk</span>
                                  <span className="text-slate-500">{desktopLinkOpen ? '▾' : '▸'}</span>
                                </button>
                                {desktopLinkOpen && (
                                  <div className="mt-2.5 space-y-2">
                                    <div className="flex flex-col sm:flex-row gap-2">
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
                                        onClick={handleSendDesktopApplyLink}
                                        className="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                                      >
                                        {desktopLinkSending ? 'Sending...' : 'Email Me This Link'}
                                      </button>
                                    </div>
                                    {desktopLinkMsg && (
                                      <p
                                        className={`text-[11px] font-semibold ${
                                          desktopLinkMsg.type === 'ok'
                                            ? 'text-emerald-300'
                                            : 'text-rose-300'
                                        }`}
                                      >
                                        {desktopLinkMsg.text}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>

                              {checkingPreStripeFit && (
                                <div className="rounded-xl border border-sky-500/35 bg-sky-950/30 px-4 py-3 flex items-center gap-3">
                                  <div className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin shrink-0" />
                                  <p className="text-xs sm:text-sm font-medium text-sky-200">
                                    Securing your resume in your private vault, extracting skills &amp; experience, and checking 40%+ TrueFit™...
                                  </p>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <p className="text-xs text-slate-400">
                                One TrueFit™ alignment check per Protected Role • Zero identity data shared
                              </p>
                              <button
                                type="submit"
                                disabled={checkingPreStripeFit || !gatePassed || !resumeFile}
                                className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition cursor-pointer"
                              >
                                {checkingPreStripeFit
                                  ? 'Parsing Resume & Checking TrueFit™...'
                                  : 'Upload Resume & Check 40%+ TrueFit™ Alignment →'}
                              </button>
                            </div>
                          </>
                        )}
                      </form>
                    )
                  })()
                ) : (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-5 space-y-3">
                    <p className="text-sm font-bold text-amber-300">
                      Complete Real-Person ID Verification First
                    </p>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      This Employer has used their included Sponsored Verification allowance for this role. You can still verify directly with the one-time $5 Explorer Verification ($0/mo forever — 100% credited toward Month 1 if you ever upgrade), then reopen this link.
                    </p>
                    <Link
                      href="/onboarding?plan=explorer"
                      className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition"
                    >
                      Verify Once for $5 Explorer ($0/mo Forever) →
                    </Link>
                  </div>
                )
              ) : !profCtx.hasStructuredSkills && !isFastPassMode ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-5 space-y-3">
                  <p className="text-sm font-bold text-amber-300">
                    Add Your Anonymous Structured Skills First
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    Add your Structured Skills on My Profile so Special Sauce can verify your 40%+ TrueFit™ alignment before delivering your Verified Dossier.
                  </p>
                  <Link
                    href="/dashboard/profile"
                    className="inline-flex items-center justify-center rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition"
                  >
                    Complete Structured Skills →
                  </Link>
                </div>
              ) : isDmGate && !profCtx.canApplyOutbound ? (
                <div className="rounded-xl border border-sky-500/35 bg-[#0f172a] p-5 space-y-3">
                  <p className="text-sm font-bold text-white">
                    Active Application Plan Required
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    This link is an Inbound Hiring-Manager DM Gate. Activate Professional ($12/mo — 15 Protected Applications/mo, with your $5 verification fee 100% credited toward Month 1) or Prestige ($19/mo — Unlimited) on Membership &amp; Plan Settings, then reopen this link.
                  </p>
                  <Link
                    href="/dashboard/membership"
                    className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition"
                  >
                    Upgrade Plan →
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleRedeemProtectedRole} className="space-y-5">
                  {preview && (
                    <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-base font-bold text-white">{preview.title}</p>
                        <span className="rounded-full bg-[#020617] border border-slate-700 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                          {String(preview.work_model || 'remote').toUpperCase()} • {previewPay}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Sponsoring Employer: <strong className="text-slate-200">{orgName}</strong>
                        {preview.industry_vertical ? ` • ${preview.industry_vertical}` : ''}
                      </p>
                      {preview.employer_pitch && (
                        <div className="mt-2 rounded-lg border border-slate-700 bg-[#020617]/80 p-3 text-xs sm:text-sm text-slate-300">
                          <strong className="text-white">Hiring Team Note:</strong> {preview.employer_pitch}
                        </div>
                      )}
                    </div>
                  )}

                  {consentAndPrefsBlock}

                  {isDmGate && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wide text-slate-300 mb-1.5">
                        Optional Introductory Note for {orgName} (Max 600 Characters)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={600}
                        value={professionalNote}
                        onChange={(e) => {
                          setProfessionalNote(e.target.value)
                          persistBridgePrefs({ note: e.target.value })
                        }}
                        placeholder="Highlight relevant systems, outcomes, or why you are excited about this role..."
                        className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-emerald-300 font-semibold">
                      ✓ Your SpecialSauce Verified Shield Is Active · $0 1-Click Delivery
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer"
                    >
                      {submitting
                        ? `Delivering Verified Dossier to ${orgName}...`
                        : `Send Verified Dossier to ${orgName} →`}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </main>

        <PublicFooter />
      </div>
    )
  }
  const isEmployerReady =
    Boolean(ctx?.isDomainVerified) &&
    Boolean(ctx?.hasEntityMeta) &&
    Boolean(ctx?.isAdminIdVerified) &&
    Boolean(ctx?.tier && ctx.tier !== 'free') &&
    Number(ctx?.credits || 0) >= 1

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#020617] text-white selection:bg-emerald-500/30 selection:text-white">
      {ctx?.authenticated ? (
        <ShieldWorkspaceHeader viewerRole={ctx.viewerRole} />
      ) : (
        <PublicHeader fixed />
      )}

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 pt-28 pb-14 sm:pt-32 sm:pb-20">
        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 sm:p-10 shadow-2xl text-center space-y-3">
            <p className="text-sm font-semibold text-slate-300">
              Checking verification link...
            </p>
          </div>
        ) : deliverySuccess ? (
          <div className="rounded-2xl border border-emerald-500/50 bg-[#0b1220] p-8 sm:p-10 shadow-2xl space-y-6">
            <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300">
              ✓ Protected Role Delivered • Single-Use Link Retired
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Verified Invitation Sent
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Your Protected Role invitation has been delivered to this Professional's private inbox (Ref: {deliverySuccess.referenceId}), and this one-time Inbound Shield link is now permanently retired.
            </p>
            <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-4 text-xs sm:text-sm text-slate-300 space-y-1.5">
              <p>
                <strong className="text-white">2-Stage Privacy Handshake:</strong> If the Professional accepts your invitation, a secure conversation opens immediately. Under our Accepted-Only Guarantee, declined or unanswered invitations are protected.
              </p>
              <p>
                <strong className="text-white">Remaining Outbound Credits:</strong> {deliverySuccess.remainingCredits}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/dashboard/employer/invitations"
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
              >
                View Sent Invitations →
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:text-white transition"
              >
                Employer Overview
              </Link>
            </div>
          </div>
        ) : !ctx?.active ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 sm:p-10 shadow-2xl space-y-5">
            <span className="inline-flex items-center rounded-full bg-rose-500/15 border border-rose-400/35 px-3 py-1 text-xs font-semibold text-rose-300">
              Verification Link Inactive
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              This verification link is no longer active.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              SpecialSauce.io Verified Hiring Bridge links are time-limited and tied to active Protected Roles. Legacy personal recruiter links have been retired, and expired or retired links close permanently while revealing zero member details.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/signup/employer"
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
              >
                Explore Verified Employer Access →
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:text-white transition"
              >
                How the 2-Stage Privacy Handshake Works
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-10 shadow-2xl space-y-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-semibold text-emerald-300">
                🛡️ SpecialSauce.io Inbound Shield • Verified Employer Gate
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Submit a Verified Protected Role
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                A verified Professional in The World&apos;s First Secured Workforce Ecosystem™ shared this single-use link to review your opportunity privately. To protect member privacy, this page displays zero personal, company, or profile details—personal contact info stays private until the member chooses to unlock it.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  1. Verify Organization
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Confirm your corporate domain, business entity, and real-person admin ID ($25 verification fee, 100% credited toward Month 1 upon subscribing).
                </p>
              </div>
              <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  2. Select Live Role
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Choose an active Protected Role with transparent pay band and work model—no cold spam or vague pitches.
                </p>
              </div>
              <div className="rounded-xl bg-[#0f172a] border border-slate-800 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  3. Mutual Handshake
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Backed by our Accepted-Only Guarantee—your invitation delivers privately and this single-use link retires immediately.
                </p>
              </div>
            </div>

            {!ctx.authenticated ? (
              <div className="rounded-xl border border-emerald-500/30 bg-[#0f172a] p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  Sign In or Verify Your Employer Account
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Already a verified SpecialSauce Employer? Sign in below and you will return right back to this one-time link to submit your Protected Role. New to SpecialSauce? Create your Employer account in minutes.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/login?next=${encodeURIComponent(returnPath)}`}
                    className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
                  >
                    Employer Sign In →
                  </Link>
                  <Link
                    href={`/signup/employer?next=${encodeURIComponent(returnPath)}`}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#020617] hover:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:text-white transition"
                  >
                    Create Verified Employer Account
                  </Link>
                </div>
              </div>
            ) : ctx.viewerRole !== 'employer' ? (
              <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 p-5 space-y-3">
                <p className="text-sm font-bold text-sky-300">
                  ✓ Link Preview Active (Zero Personal Details Exposed)
                </p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  You are viewing this page while signed in with a Professional account. External recruiters who open this URL see zero personal or profile details and must sign in with a verified Employer account to submit a Protected Role.
                </p>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center text-xs sm:text-sm font-semibold text-sky-400 hover:text-sky-300 hover:underline">
                  ← Back to Professional Dashboard
                </Link>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-white">
                      Organization: {ctx.orgName || 'Employer Workspace'}
                    </p>
                    <span className="text-xs font-semibold text-slate-300">
                      Outbound Credits Available: {Number(ctx.credits || 0)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className={ctx.isDomainVerified ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                      {ctx.isDomainVerified ? '✓ Corporate Domain Verified' : '○ Step 1: Verify Corporate Domain'}
                    </div>
                    <div className={ctx.hasEntityMeta ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                      {ctx.hasEntityMeta ? '✓ Federal EIN & Entity Saved' : '○ Step 2: Save Federal EIN & State'}
                    </div>
                    <div className={ctx.isAdminIdVerified ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                      {ctx.isAdminIdVerified ? '✓ Admin Real-Person ID Verified' : '○ Step 3: Verify Admin Real-Person ID'}
                    </div>
                    <div className={ctx.tier && ctx.tier !== 'free' && Number(ctx.credits || 0) >= 1 ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                      {ctx.tier && ctx.tier !== 'free' && Number(ctx.credits || 0) >= 1
                        ? `✓ Active Plan (${String(ctx.tier).toUpperCase()})`
                        : '○ Step 4: Active Plan & Outbound Credit Required'}
                    </div>
                  </div>

                  {!isEmployerReady && (
                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      {(!ctx.isDomainVerified || !ctx.hasEntityMeta || !ctx.isAdminIdVerified) && (
                        <Link
                          href="/dashboard/employer/organization"
                          className="inline-flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-semibold text-white transition"
                        >
                          Complete Company Verification →
                        </Link>
                      )}
                      {(!ctx.tier || ctx.tier === 'free' || Number(ctx.credits || 0) < 1) && (
                        <Link
                          href="/dashboard/employer/membership"
                          className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition"
                        >
                          Activate Plan ($25 Fee 100% Credited Toward Month 1) →
                        </Link>
                      )}
                    </div>
                  )}
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm font-semibold text-rose-200">
                    {errorMsg}
                  </div>
                )}

                {isEmployerReady && (!ctx.liveJobs || ctx.liveJobs.length === 0) ? (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-5 space-y-3">
                    <p className="text-sm font-bold text-amber-300">
                      Publish an Active Protected Role First
                    </p>
                    <p className="text-xs sm:text-sm text-slate-300">
                      You do not have an active published Protected Role yet. Publish your role on Manage Roles, then reopen this link to deliver your verified invitation.
                    </p>
                    <Link
                      href="/dashboard/employer/roles"
                      className="inline-flex items-center justify-center rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition"
                    >
                      Go to Manage Roles →
                    </Link>
                  </div>
                ) : isEmployerReady ? (
                  <form onSubmit={handleSubmitInvitation} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wide text-slate-300 mb-1.5">
                        Select Active Protected Role
                      </label>
                      <select
                        value={selectedJobId}
                        onChange={(e) => setSelectedJobId(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      >
                        {(ctx.liveJobs || []).map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.title} ({j.work_model} • {formatRolePaySummary(j)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wide text-slate-300 mb-1.5">
                        Optional Context Note for the Professional (Max 600 Characters)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={600}
                        value={employerPitch}
                        onChange={(e) => setEmployerPitch(e.target.value)}
                        placeholder="Share why you reached out and what makes this team and Protected Role compelling..."
                        className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-slate-400">
                        Uses 1 Outbound Credit • Protected by our Accepted-Only Guarantee
                      </p>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer"
                      >
                        {submitting ? 'Verifying Alignment & Sending...' : 'Send Verified Role Invitation →'}
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            )}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  )
}
