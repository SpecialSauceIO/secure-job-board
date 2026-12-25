'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import EmployerAtsRoleBuilder from '@/components/EmployerAtsRoleBuilder'
import ContextualAlert from '@/components/ContextualAlert'
import { allocateBridgeReserveChecks } from '@/app/dashboard/actions'
import {
  ensureActiveApplyLinkForRoleAction,
  updateRoleTeamAssignmentsAction,
} from '@/app/dashboard/employer-ats-actions'
import {
  EmployerAtsRole,
  getEmployerRoleMeta,
  getEmployerRolePermissions,
  sanitizeSeatDisplayName,
} from '@/lib/employer-rbac'
import {
  SHARE_KIT_CHANNEL_PILLS,
  appendAttributionParamsToUrl,
  appendSrcTagToUrl,
  deriveSeatReferralCode,
  formatChannelTagLabel,
  normalizeChannelTag,
} from '@/lib/ats-channel-attribution'
import { buildQrSvgString } from '@/lib/qr-svg'
import { isE2eTestArtifactTitle } from '@/lib/employer-ats'

export interface AtsRoleListItem {
  id: string
  title: string
  workModel: string
  location: string
  formattedPay: string
  employmentType: string
  isActive: boolean
  isPracticeDraft: boolean
  isPracticeSample?: boolean
  isExpired: boolean
  daysRemaining: number
  cycleCountdownLabel?: string
  cycleRenewalLabel?: string
  cycleIsUrgent?: boolean
  autoRenew?: boolean
  applicantCount: number
  visibilityMode: 'public_branded' | 'confidential'
  bridgeGateMode: string
  frontDoorToken: string | null
  sponsoredUsed: number
  sponsoredCap: number
  displayedRemaining?: number
  isLowBalance?: boolean
  isDisplayedDepleted?: boolean
  assignedPackChecks?: number
  assignedHiringManagers?: string[]
  assignedInterviewers?: string[]
}

export default function EmployerAtsRolesWorkspaceClient({
  companyName,
  organizationId = '',
  currentUserEmail = '',
  portalSlug,
  roles,
  activeSlotsUsed,
  maxActiveSlots,
  isPracticeMode,
  unallocatedReserveChecks = 0,
  initialShowCreate = false,
  viewerAtsRole = 'admin',
  teamMembers = [],
  toggleOrRenewJobStatus,
}: {
  companyName: string
  organizationId?: string
  currentUserEmail?: string
  portalSlug: string
  roles: AtsRoleListItem[]
  activeSlotsUsed: number
  maxActiveSlots: number
  isPracticeMode: boolean
  unallocatedReserveChecks?: number
  initialShowCreate?: boolean
  viewerAtsRole?: EmployerAtsRole
  teamMembers?: Array<{ email: string; name?: string; atsRole: EmployerAtsRole }>
  toggleOrRenewJobStatus: (formData: FormData) => Promise<void>
}) {
  const viewerPerms = getEmployerRolePermissions(viewerAtsRole)
  const router = useRouter()
  const [showBuilder, setShowBuilder] = useState(
    initialShowCreate && viewerPerms.canCreateOrEditRoles
  )
  const [statusTab, setStatusTab] = useState<'active' | 'drafts' | 'closed'>('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [roleTokens, setRoleTokens] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {}
    for (const r of roles) {
      if (r.frontDoorToken) map[r.id] = r.frontDoorToken
    }
    return map
  })
  const [copyingId, setCopyingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [shareKitRole, setShareKitRole] = useState<AtsRoleListItem | null>(null)
  const [shareKitUrl, setShareKitUrl] = useState<string | null>(null)
  const [shareKitChannel, setShareKitChannel] = useState<string>('company_website')
  const [isCustomChannelMode, setIsCustomChannelMode] = useState(false)
  const [shareKitCustomTag, setShareKitCustomTag] = useState('')
  const customChannelInputRef = useRef<HTMLInputElement | null>(null)
  const [shareKitLoading, setShareKitLoading] = useState(false)
  const [copiedSnippet, setCopiedSnippet] = useState(false)
  const [copiedKitUrl, setCopiedKitUrl] = useState(false)
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false)
  const [copiedMyReferral, setCopiedMyReferral] = useState(false)
  const mySeatReferralCode = useMemo(
    () =>
      organizationId && currentUserEmail
        ? deriveSeatReferralCode({ organizationId, email: currentUserEmail })
        : '',
    [organizationId, currentUserEmail]
  )
  const [actionError, setActionError] = useState<{ roleId?: string; text: string } | null>(null)
  const [assignModalRole, setAssignModalRole] = useState<AtsRoleListItem | null>(null)
  const [assignAmount, setAssignAmount] = useState<string>('10')
  const [assignBusy, setAssignBusy] = useState(false)
  const [assignFeedback, setAssignFeedback] = useState<string | null>(null)
  const [liveReserve, setLiveReserve] = useState<number>(unallocatedReserveChecks)
  const [teamModalRole, setTeamModalRole] = useState<AtsRoleListItem | null>(null)
  const [selectedHms, setSelectedHms] = useState<string[]>([])
  const [selectedInts, setSelectedInts] = useState<string[]>([])
  const [teamSaving, setTeamSaving] = useState(false)
  const [teamFeedback, setTeamFeedback] = useState<string | null>(null)

  const teamNameByEmail = useMemo(() => {
    const map = new Map<string, string>()
    for (const tm of teamMembers) {
      const clean = sanitizeSeatDisplayName(tm.name)
      if (clean) map.set(tm.email.toLowerCase(), clean)
    }
    return map
  }, [teamMembers])

  const formatAssignedNamesSummary = (emails: string[]) => {
    const unique = Array.from(new Set(emails.map((e) => e.toLowerCase())))
    const labels = unique.map((em) => teamNameByEmail.get(em) || em.split('@')[0] || em)
    if (labels.length <= 2) return labels.join(', ')
    return `${labels.slice(0, 2).join(', ')} +${labels.length - 2} more`
  }

  const handleSaveRoleTeam = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teamModalRole) return
    setTeamSaving(true)
    setTeamFeedback(null)
    const res = await updateRoleTeamAssignmentsAction({
      jobId: teamModalRole.id,
      hiringManagerEmails: selectedHms,
      interviewerEmails: selectedInts,
    })
    setTeamSaving(false)
    if (!res.ok) {
      setTeamFeedback(res.error || 'Could not update role team assignments.')
      return
    }
    setTeamModalRole(null)
    router.refresh()
  }

  useEffect(() => {
    setLiveReserve(unallocatedReserveChecks)
  }, [unallocatedReserveChecks])

  const handleAssignChecksToRole = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!assignModalRole) return
    const qty = Math.floor(Number(assignAmount) || 0)
    if (qty <= 0) {
      setAssignFeedback('Enter at least 1 check to assign.')
      return
    }
    setAssignBusy(true)
    setAssignFeedback(null)
    const res = await allocateBridgeReserveChecks({
      allocations: [{ jobId: assignModalRole.id, addChecks: qty }],
    })
    setAssignBusy(false)
    if (!res.ok) {
      setAssignFeedback(res.error || 'Could not assign checks.')
      return
    }
    if (typeof res.newReserveBalance === 'number') setLiveReserve(res.newReserveBalance)
    setAssignModalRole(null)
    router.refresh()
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('create') === '1') {
      setShowBuilder(true)
    }
  }, [])

  const visibleRoles = useMemo(() => {
    return roles.filter((r) => {
      if (isE2eTestArtifactTitle(r.title) && !r.isActive) return false
      return true
    })
  }, [roles])

  const activeCount = useMemo(
    () => visibleRoles.filter((r) => r.isActive && !r.isPracticeDraft && !isE2eTestArtifactTitle(r.title)).length,
    [visibleRoles]
  )
  const draftCount = useMemo(
    () => visibleRoles.filter((r) => r.isPracticeDraft).length,
    [visibleRoles]
  )
  const closedCount = useMemo(
    () => visibleRoles.filter((r) => !r.isActive && !r.isPracticeDraft).length,
    [visibleRoles]
  )

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return visibleRoles.filter((r) => {
      if (statusTab === 'active') {
        if (!r.isActive || r.isPracticeDraft) return false
        if (isE2eTestArtifactTitle(r.title) && !q) return false
      } else if (statusTab === 'drafts') {
        if (!r.isPracticeDraft) return false
      } else if (statusTab === 'closed') {
        if (r.isActive || r.isPracticeDraft) return false
      }
      if (q) {
        const hay = `${r.title} ${r.location} ${r.workModel}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [visibleRoles, statusTab, searchQuery])

  const resolveApplyUrl = async (role: AtsRoleListItem): Promise<string | null> => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
    if (roleTokens[role.id]) {
      return `${origin}/apply/${encodeURIComponent(roleTokens[role.id])}`
    }
    if (role.isPracticeSample) {
      const sampleToken = role.frontDoorToken || `ss_inv_sample_${role.id}`
      return `${origin}/apply/${encodeURIComponent(sampleToken)}`
    }
    const res = await ensureActiveApplyLinkForRoleAction(role.id)
    if (!res.ok || !res.token || !res.applyPath) {
      setActionError({ roleId: role.id, text: res.error || 'Could not prepare apply link.' })
      return null
    }
    setRoleTokens((prev) => ({ ...prev, [role.id]: res.token! }))
    return `${origin}${res.applyPath}`
  }

  const handleCopyApplyLink = async (role: AtsRoleListItem) => {
    setActionError(null)
    setCopyingId(role.id)
    try {
      const url = await resolveApplyUrl(role)
      if (url) {
        await navigator.clipboard.writeText(url).catch(() => {})
        setCopiedId(role.id)
        setTimeout(() => setCopiedId(null), 2500)
      }
    } finally {
      setCopyingId(null)
    }
  }

  const openShareKit = async (role: AtsRoleListItem) => {
    setActionError(null)
    setShareKitRole(role)
    setShareKitUrl(null)
    setShareKitChannel('company_website')
    setIsCustomChannelMode(false)
    setShareKitCustomTag('')
    setCopiedSnippet(false)
    setCopiedKitUrl(false)
    setCopiedPortalUrl(false)
    setCopiedMyReferral(false)
    setShareKitLoading(true)
    try {
      const url = await resolveApplyUrl(role)
      setShareKitUrl(url)
    } finally {
      setShareKitLoading(false)
    }
  }

  const activeShareTag = useMemo(() => {
    if (isCustomChannelMode) {
      const norm = normalizeChannelTag(shareKitCustomTag)
      return norm === 'direct' ? '' : norm
    }
    return normalizeChannelTag(shareKitChannel)
  }, [shareKitChannel, isCustomChannelMode, shareKitCustomTag])

  const activeShareDisplayLabel = useMemo(() => {
    if (isCustomChannelMode) {
      const trimmed = shareKitCustomTag.trim()
      return trimmed ? trimmed : 'Custom Label'
    }
    return formatChannelTagLabel(activeShareTag)
  }, [isCustomChannelMode, shareKitCustomTag, activeShareTag])

  const taggedShareKitUrl = useMemo(() => {
    if (!shareKitUrl) return ''
    if (!activeShareTag) return shareKitUrl
    return appendSrcTagToUrl(shareKitUrl, activeShareTag)
  }, [shareKitUrl, activeShareTag])

  const taggedCareersPortalUrl = useMemo(() => {
    if (!portalSlug) return ''
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
    const basePortalUrl = `${origin}/careers/${portalSlug}`
    if (!activeShareTag) return basePortalUrl
    return appendSrcTagToUrl(basePortalUrl, activeShareTag)
  }, [portalSlug, activeShareTag])

  const myReferralShareUrl = useMemo(() => {
    if (!shareKitUrl || !mySeatReferralCode) return ''
    return appendAttributionParamsToUrl(shareKitUrl, {
      src: 'referral',
      ref: mySeatReferralCode,
    })
  }, [shareKitUrl, mySeatReferralCode])

  const splitUrlForPreview = (fullUrl: string): { basePart: string; suffixPart: string } => {
    if (!fullUrl) return { basePart: '', suffixPart: '' }
    const qIdx = fullUrl.indexOf('?')
    if (qIdx === -1) return { basePart: fullUrl, suffixPart: '' }
    return {
      basePart: fullUrl.slice(0, qIdx),
      suffixPart: fullUrl.slice(qIdx),
    }
  }

  const directUrlParts = useMemo(
    () => splitUrlForPreview(taggedShareKitUrl),
    [taggedShareKitUrl]
  )
  const portalUrlParts = useMemo(
    () => splitUrlForPreview(taggedCareersPortalUrl),
    [taggedCareersPortalUrl]
  )
  const referralUrlParts = useMemo(
    () => splitUrlForPreview(myReferralShareUrl),
    [myReferralShareUrl]
  )

  const qrTargetUrl = useMemo(() => {
    if (!shareKitUrl) return ''
    if (activeShareTag) return appendSrcTagToUrl(shareKitUrl, activeShareTag)
    return appendSrcTagToUrl(shareKitUrl, 'storefront_qr')
  }, [shareKitUrl, activeShareTag])

  const externalSnippet = useMemo(() => {
    if (!shareKitRole || !taggedShareKitUrl) return ''
    const displayOrg =
      shareKitRole.visibilityMode === 'confidential' ? 'our hiring team' : companyName
    return `Applications for ${shareKitRole.title} are accepted directly through ${displayOrg}'s verified portal. Apply here in under 2 minutes: ${taggedShareKitUrl}`
  }, [shareKitRole, taggedShareKitUrl, companyName])

  const qrSvgMarkup = useMemo(() => {
    if (!qrTargetUrl) return ''
    return buildQrSvgString(qrTargetUrl, 152)
  }, [qrTargetUrl])

  useEffect(() => {
    if (!shareKitRole) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShareKitRole(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [shareKitRole])

  const handleDownloadQrSvg = () => {
    if (!qrSvgMarkup || !shareKitRole) return
    const blob = new Blob([qrSvgMarkup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const roleSlug = shareKitRole.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    a.download = `${roleSlug || 'role'}-qr-${activeShareTag || 'storefront_qr'}.svg`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintQr = () => {
    if (!qrSvgMarkup || !shareKitRole || !qrTargetUrl) return
    const win = window.open('', '_blank', 'width=640,height=820')
    if (!win) return
    const escapeHtml = (raw: string) =>
      String(raw || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
    const safeOrg = escapeHtml(
      shareKitRole.visibilityMode === 'confidential' ? 'Confidential Hiring Team' : companyName
    )
    const safeTitle = escapeHtml(shareKitRole.title)
    const safeMeta = escapeHtml(
      `${shareKitRole.workModel} · ${shareKitRole.location}${shareKitRole.formattedPay ? ` · ${shareKitRole.formattedPay}` : ''}`
    )
    const largeQr = buildQrSvgString(qrTargetUrl, 240)
    const displayShortUrl = escapeHtml(qrTargetUrl.replace(/^https?:\/\//i, ''))
    win.document.write(
      `<!doctype html><html><head><title>Scan to Apply Flyer - ${safeTitle}</title>` +
        `<style>@page{margin:0.5in;}body{font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:32px 24px;color:#0f172a;background:#ffffff;}` +
        `.card{max-width:520px;margin:0 auto;border:2px solid #0f172a;border-radius:24px;padding:36px 28px;}` +
        `.eyebrow{display:inline-block;font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#059669;border:1.5px solid #10b981;border-radius:999px;padding:5px 14px;margin-bottom:16px;}` +
        `.org{margin:0 0 6px;font-size:16px;font-weight:700;color:#475569;}` +
        `.title{margin:0 0 10px;font-size:28px;font-weight:900;line-height:1.15;color:#020617;}` +
        `.meta{margin:0 0 22px;font-size:15px;font-weight:600;color:#334155;}` +
        `.qr{display:inline-block;padding:18px;border:2px solid #cbd5e1;border-radius:20px;background:#ffffff;}` +
        `.cta{margin:20px 0 6px;font-size:18px;font-weight:800;color:#020617;}` +
        `.sub{margin:0 0 14px;font-size:13px;color:#475569;}` +
        `.url{font-family:ui-monospace,SFMono-Regular,monospace;font-size:11px;color:#334155;background:#f1f5f9;padding:8px 12px;border-radius:8px;word-break:break-all;}` +
        `.foot{margin-top:18px;font-size:11px;color:#64748b;}</style></head>` +
        `<body><div class="card">` +
        `<div class="eyebrow">WE&apos;RE HIRING · SCAN TO APPLY</div>` +
        `<p class="org">${safeOrg}</p>` +
        `<h1 class="title">${safeTitle}</h1>` +
        `<p class="meta">${safeMeta}</p>` +
        `<div class="qr">${largeQr}</div>` +
        `<p class="cta">Point your phone camera to apply directly</p>` +
        `<p class="sub">Ready for shop windows, front counters, hiring booths, or service vehicles.</p>` +
        `<div class="url">${displayShortUrl}</div>` +
        `<p class="foot">Direct employer hiring powered by SpecialSauce.io</p>` +
        `</div><script>window.onload=function(){window.print();}</script></body></html>`
    )
    win.document.close()
  }

  return (
    <div className="space-y-6">
      {/* Compact Operational Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
              Roles
            </h1>
            <span className="ss-pill-slate font-mono">
              {maxActiveSlots > 0 && maxActiveSlots < 500
                ? `${activeSlotsUsed} / ${maxActiveSlots} Active Slots`
                : `${activeSlotsUsed} Active`}
            </span>
          </div>
          <p className="text-[14px] text-slate-400 mt-1">
            Publish Public Branded or Confidential roles, copy front-door apply links, and manage active openings.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!showBuilder && viewerPerms.canCreateOrEditRoles && (
            <button
              type="button"
              onClick={() => setShowBuilder(true)}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer"
            >
              + New Role
            </button>
          )}
        </div>
      </header>

      {/* IN-PLACE ROLE BUILDER (Swaps cleanly at the top of the viewport — never below the fold) */}
      {showBuilder ? (
        <EmployerAtsRoleBuilder
          mode="create"
          isPracticeMode={isPracticeMode}
          onCancel={() => {
            setShowBuilder(false)
            router.refresh()
          }}
          onPublished={() => {
            router.refresh()
          }}
        />
      ) : (
        <>
          {actionError && !actionError.roleId && (
            <ContextualAlert
              type="error"
              text={actionError.text}
              data-alert-scope="roles-workspace"
            />
          )}

          {/* Filter Pills + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              data-ss-segmented="true"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b1220] p-1"
            >
              <button
                type="button"
                onClick={() => setStatusTab('active')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition cursor-pointer ${
                  statusTab === 'active'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Active ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab('drafts')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition cursor-pointer ${
                  statusTab === 'drafts'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Saved Drafts ({draftCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab('closed')}
                className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition cursor-pointer ${
                  statusTab === 'closed'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Closed ({closedCount})
              </button>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter roles by title or location..."
              className="w-full sm:w-72 rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Roles List */}
          {filteredRoles.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-10 text-center space-y-3">
              <p className="text-[15px] font-semibold text-slate-200">
                {statusTab === 'active'
                  ? 'No active roles yet.'
                  : statusTab === 'drafts'
                  ? 'No role drafts saved yet.'
                  : 'No closed roles.'}
              </p>
              {statusTab === 'active' && (
                <button
                  type="button"
                  onClick={() => setShowBuilder(true)}
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
                >
                  + New Role
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredRoles.map((role) => {
                const roleRemaining =
                  typeof role.displayedRemaining === 'number'
                    ? Math.max(0, role.displayedRemaining)
                    : Math.max(0, role.sponsoredCap - role.sponsoredUsed)
                const roleAllocated = Math.max(0, role.sponsoredCap)
                const roleDisplayedUsed = Math.max(0, roleAllocated - roleRemaining)
                const rolePctRemaining =
                  roleAllocated > 0
                    ? Math.min(100, Math.round((roleRemaining / roleAllocated) * 100))
                    : 0
                const roleIsDepleted =
                  role.isActive && !role.isPracticeDraft && !role.isPracticeSample && roleRemaining === 0
                const roleIsLow =
                  role.isActive && !role.isPracticeDraft && !role.isPracticeSample && roleRemaining >= 1 && roleRemaining <= 5
                const hmCount = role.assignedHiringManagers?.length || 0
                const intCount = role.assignedInterviewers?.length || 0
                return (
                <div
                  key={role.id}
                  data-role-card-id={role.id}
                  className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4 ${
                    role.isActive ? 'ss-rail-emerald' : role.isPracticeDraft ? 'ss-rail-amber' : ''
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-semibold text-slate-100 truncate">
                        {role.title}
                      </h3>
                      {role.isPracticeSample && (
                        <span className="ss-pill-amber">
                          Practice Sample
                        </span>
                      )}
                      {role.visibilityMode === 'confidential' ? (
                        <span className="ss-pill-amber">
                          Confidential Role
                        </span>
                      ) : (
                        <span className="ss-pill-emerald">
                          Public Branded
                        </span>
                      )}
                      {role.isActive ? (
                        <span
                          data-role-cycle-timer="true"
                          className={`font-mono ${
                            role.autoRenew === false || role.cycleIsUrgent
                              ? 'ss-pill-amber'
                              : 'ss-pill-emerald'
                          }`}
                        >
                          ⏱ {role.cycleCountdownLabel || `${role.daysRemaining}d 00h left`}
                          {role.cycleRenewalLabel ? ` · ${role.cycleRenewalLabel}` : ''}
                        </span>
                      ) : !role.isPracticeDraft ? (
                        <span className="ss-pill-slate">
                          Closed · Auto-renew halted
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-slate-300">
                      <span className="ss-pill-slate">
                        {role.workModel}
                      </span>
                      {role.location && (
                        <span className="ss-pill-slate">
                          {role.location}
                        </span>
                      )}
                      <span className="ss-pill-emerald font-mono">
                        {role.formattedPay}
                      </span>
                      <span className="ss-pill-slate">
                        {role.employmentType}
                      </span>
                    </div>
                    {actionError && actionError.roleId === role.id && (
                      <ContextualAlert
                        type="error"
                        text={actionError.text}
                        variant="tinted"
                        data-alert-scope={`role-card-${role.id}`}
                        className="mt-2"
                      />
                    )}
                  </div>

                  <div
                    data-role-actions-row="true"
                    className="flex flex-wrap items-center gap-2 shrink-0"
                  >
                    <Link
                      href={`/dashboard/employer/pipeline?role=${encodeURIComponent(role.id)}`}
                      className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3.5 py-2 text-[13px] font-semibold text-slate-200 transition"
                    >
                      Pipeline ({role.applicantCount})
                    </Link>

                    {role.isPracticeSample ? (
                      <Link
                        href="/dashboard/employer/membership"
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-[13px] font-semibold text-white transition"
                      >
                        Activate Live Workspace ($99/mo)
                      </Link>
                    ) : (
                      <>
                        {role.isActive && (
                          <>
                            <button
                              type="button"
                              disabled={copyingId === role.id}
                              onClick={() => handleCopyApplyLink(role)}
                              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-2 text-[13px] font-semibold text-white transition cursor-pointer"
                            >
                              {copiedId === role.id
                                ? '✓ Copied'
                                : copyingId === role.id
                                ? 'Preparing...'
                                : 'Copy Apply Link'}
                            </button>

                            <button
                              type="button"
                              onClick={() => openShareKit(role)}
                              className="rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3.5 py-2 text-[13px] font-semibold text-emerald-300 transition cursor-pointer"
                            >
                              Share &amp; QR Kit
                            </button>

                            {viewerPerms.canMutateBilling && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAssignModalRole(role)
                                  setAssignFeedback(null)
                                  setAssignAmount(String(Math.min(10, Math.max(1, liveReserve))))
                                }}
                                className="rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3.5 py-2 text-[13px] font-semibold text-emerald-300 transition cursor-pointer"
                              >
                                Assign Checks
                              </button>
                            )}

                            {viewerPerms.canAssignRoleTeam && (
                              <button
                                type="button"
                                data-assign-team-btn={role.id}
                                onClick={() => {
                                  setTeamModalRole(role)
                                  setSelectedHms(role.assignedHiringManagers || [])
                                  setSelectedInts(role.assignedInterviewers || [])
                                  setTeamFeedback(null)
                                }}
                                className="rounded-xl bg-amber-500/12 hover:bg-amber-500/20 px-3.5 py-2 text-[13px] font-semibold text-amber-300 transition cursor-pointer"
                              >
                                Assign Team ({(role.assignedHiringManagers?.length || 0) + (role.assignedInterviewers?.length || 0)})
                              </button>
                            )}
                          </>
                        )}

                        {viewerPerms.canCreateOrEditRoles && (
                          <>
                            <Link
                              href={`/dashboard/employer/roles/${encodeURIComponent(role.id)}/edit`}
                              className="rounded-xl border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3.5 py-2 text-[13px] font-medium text-slate-300 hover:text-white transition"
                            >
                              Edit
                            </Link>

                            <form action={toggleOrRenewJobStatus}>
                              <input type="hidden" name="job_id" value={role.id} />
                              <input type="hidden" name="current_status" value={role.isActive ? 'true' : 'false'} />
                              <input type="hidden" name="action_type" value={role.isActive ? 'close' : 'toggle'} />
                              <button
                                type="submit"
                                className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-slate-700 px-3.5 py-2 text-[13px] font-medium text-slate-400 hover:text-white transition cursor-pointer"
                              >
                                {role.isActive ? 'Close' : 'Reopen'}
                              </button>
                            </form>
                          </>
                        )}
                      </>
                    )}
                  </div>
                  </div>

                  {/* Cohesive Hairline-Divided Applicant ID-Check & Capacity Ledger Strip */}
                  {role.isActive && (
                    <div
                      data-role-id-check-strip="true"
                      data-role-check-meter="true"
                      data-displayed-remaining={roleRemaining}
                      className="w-full rounded-xl border border-slate-800 bg-[#0b1220] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800"
                    >
                      {/* Segment 1: Remaining ID Checks + Progress Bar + Low/Zero Action Pill */}
                      <div
                        data-id-check-segment="remaining"
                        className="px-4 py-3 space-y-2"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[13px] font-medium text-slate-400">
                            Remaining ID Checks
                          </span>
                          <span
                            className={`text-[15px] font-semibold font-mono ${
                              roleIsDepleted
                                ? 'text-rose-300'
                                : roleIsLow
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                            }`}
                          >
                            {roleRemaining} Remaining
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              roleIsDepleted
                                ? 'bg-rose-500'
                                : roleIsLow
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${rolePctRemaining}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <p className="text-[13px] text-slate-400">
                            {roleRemaining} of {roleAllocated} remaining
                          </p>
                          {roleIsDepleted ? (
                            <Link
                              href="/dashboard/employer/membership"
                              className="ss-pill-rose hover:bg-rose-500/20 transition"
                            >
                              Top Up Checks →
                            </Link>
                          ) : roleIsLow ? (
                            <Link
                              href="/dashboard/employer/membership"
                              className="ss-pill-amber hover:bg-amber-500/20 transition"
                            >
                              Top Up →
                            </Link>
                          ) : null}
                        </div>
                      </div>

                      {/* Segment 2: Allocated Total */}
                      <div
                        data-id-check-segment="allocated"
                        className="px-4 py-3 flex flex-col justify-between"
                      >
                        <span className="text-[13px] font-medium text-slate-400">
                          Allocated Total
                        </span>
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <span className="text-[15px] font-semibold font-mono text-slate-100">
                            {roleAllocated} Allocated
                          </span>
                          <span className="text-[13px] text-slate-400">
                            {(role.assignedPackChecks || 0) > 0
                              ? `Base 25 + Pack ${role.assignedPackChecks}`
                              : 'Base 25'}
                          </span>
                        </div>
                      </div>

                      {/* Segment 3: Checks Used */}
                      <div
                        data-id-check-segment="used"
                        className="px-4 py-3 flex flex-col justify-between"
                      >
                        <span className="text-[13px] font-medium text-slate-400">
                          Checks Used
                        </span>
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <span className="text-[15px] font-semibold font-mono text-sky-300">
                            {roleDisplayedUsed} Used
                          </span>
                          <span className="text-[13px] text-slate-400">
                            Verified applicants
                          </span>
                        </div>
                      </div>

                      {/* Segment 4: Assigned Hiring Team (Plain English) */}
                      <div
                        data-id-check-segment="team"
                        className="px-4 py-3 flex flex-col justify-between gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-medium text-slate-400">
                            Assigned Hiring Team
                          </span>
                          {viewerPerms.canAssignRoleTeam && !role.isPracticeSample && (
                            <button
                              type="button"
                              onClick={() => {
                                setTeamModalRole(role)
                                setSelectedHms(role.assignedHiringManagers || [])
                                setSelectedInts(role.assignedInterviewers || [])
                                setTeamFeedback(null)
                              }}
                              className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                            >
                              {hmCount + intCount > 0 ? 'Edit' : 'Assign Team'}
                            </button>
                          )}
                        </div>
                        {hmCount === 0 && intCount === 0 ? (
                          <div>
                            <p className="text-[14px] font-semibold text-slate-100">
                              Admins &amp; Recruiters
                            </p>
                            <p className="text-[13px] text-slate-400">
                              Workspace-wide access
                            </p>
                          </div>
                        ) : (
                          <div>
                            <p className="text-[14px] font-semibold text-slate-100">
                              {[
                                hmCount > 0
                                  ? `${hmCount} ${hmCount === 1 ? 'Hiring Manager' : 'Hiring Managers'}`
                                  : null,
                                intCount > 0
                                  ? `${intCount} ${intCount === 1 ? 'Interviewer' : 'Interviewers'}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            <p className="text-[13px] text-slate-400 truncate">
                              {formatAssignedNamesSummary([
                                ...(role.assignedHiringManagers || []),
                                ...(role.assignedInterviewers || []),
                              ])}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {roleIsLow && (
                    <div
                      data-id-check-warning="low"
                      className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <p className="text-[13px] font-medium text-amber-300">
                        Low ID Check Balance — {roleRemaining} of {role.sponsoredCap} Applicant ID Checks remaining for this opening. Add an Applicant ID Check Pack before checks run out.
                      </p>
                      <Link
                        href="/dashboard/employer/membership"
                        className="shrink-0 inline-flex items-center justify-center rounded-xl bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-1.5 text-[13px] font-semibold text-amber-300 transition"
                      >
                        Add ID Check Pack →
                      </Link>
                    </div>
                  )}

                  {roleIsDepleted && (
                    <div
                      data-id-check-warning="depleted"
                      className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-rose px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <p className="text-[13px] font-medium text-rose-300">
                        Top-Up Needed: 0 Applicant ID Checks remaining — add an Applicant ID Check Pack to keep accepting new unverified applicants.
                      </p>
                      <Link
                        href="/dashboard/employer/membership"
                        className="shrink-0 inline-flex items-center justify-center rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 text-[13px] font-semibold text-slate-950 transition"
                      >
                        Top Up ID Checks →
                      </Link>
                    </div>
                  )}
                </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Assign Sponsored ID Checks Modal */}
      {assignModalRole && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assign Sponsored ID Checks"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAssignModalRole(null)
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4 shadow-lg">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[13px] font-semibold text-emerald-400">
                  Assign Sponsored ID Checks
                </div>
                <h3 className="text-[16px] font-semibold text-slate-100 mt-0.5">
                  {assignModalRole.title}
                </h3>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Current: {assignModalRole.sponsoredUsed}/{assignModalRole.sponsoredCap} used (25 base + {assignModalRole.assignedPackChecks || 0} assigned)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalRole(null)}
                className="rounded-lg border border-slate-800 bg-[#0b1220] px-2.5 py-1 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-3 flex items-center justify-between text-[13px]">
              <span className="text-slate-300 font-medium">Unallocated Reserve Bucket</span>
              <span className="font-mono font-semibold text-emerald-300">{liveReserve} paid checks</span>
            </div>

            {assignFeedback && (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-rose px-3.5 py-2.5 text-[13px] font-medium text-rose-300">
                {assignFeedback}
              </div>
            )}

            {liveReserve > 0 ? (
              <form onSubmit={handleAssignChecksToRole} className="space-y-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                    Checks to assign from Reserve Bucket (max {liveReserve})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={liveReserve}
                    value={assignAmount}
                    onChange={(e) => setAssignAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[14px] font-mono font-semibold text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Link
                    href="/dashboard/employer/membership"
                    className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[13px] font-semibold text-slate-300 hover:text-white"
                  >
                    Buy ID Check Pack →
                  </Link>
                  <button
                    type="submit"
                    disabled={assignBusy}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
                  >
                    {assignBusy ? 'Assigning...' : 'Assign Checks'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-[13px] text-slate-400">
                  Your Unallocated Reserve Bucket is currently 0. Purchase an Applicant ID Check Pack ($50 / $95 / $270) in Membership &amp; Billing to assign extra checks directly to this role or split across roles.
                </p>
                <Link
                  href="/dashboard/employer/membership"
                  className="block w-full text-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white"
                >
                  Open Reserve &amp; ID Check Packs →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assign Hiring Team Modal */}
      {teamModalRole && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assign Hiring Team"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTeamModalRole(null)
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <form
            onSubmit={handleSaveRoleTeam}
            className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[13px] font-semibold text-amber-300">
                  Role Hiring Team Handoffs
                </div>
                <h3 className="text-[16px] font-semibold text-slate-100 mt-0.5">
                  {teamModalRole.title}
                </h3>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Assign Hiring Managers and Interviewers to scope their Roles &amp; Pipeline access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTeamModalRole(null)}
                className="rounded-lg border border-slate-800 bg-[#0b1220] px-2.5 py-1 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {teamFeedback && (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-rose px-3.5 py-2.5 text-[13px] font-medium text-rose-300">
                {teamFeedback}
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-amber-300">
                  Assigned Hiring Managers
                </p>
                {teamMembers.length === 0 ? (
                  <p className="text-[13px] text-slate-400">
                    No teammates invited yet. Add seats in Company &amp; Portal.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {teamMembers.map((tm) => {
                      const active = selectedHms.includes(tm.email)
                      const cleanName = sanitizeSeatDisplayName(tm.name)
                      return (
                        <button
                          key={`hm-${tm.email}`}
                          type="button"
                          onClick={() =>
                            setSelectedHms((prev) =>
                              prev.includes(tm.email)
                                ? prev.filter((e) => e !== tm.email)
                                : [...prev, tm.email]
                            )
                          }
                          className={`rounded-xl border px-3 py-1.5 text-[13px] font-medium transition cursor-pointer text-left ${
                            active
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                              : 'border-slate-800 bg-[#0b1220] text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span>
                            {active ? '✓ ' : '+ '}
                            {cleanName ? `${cleanName} · ` : ''}
                            {getEmployerRoleMeta(tm.atsRole).shortLabel}
                          </span>
                          <span className="ml-1.5 font-normal text-slate-400">
                            — {tm.email}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-[13px] font-semibold text-sky-300">
                  Assigned Interviewers
                </p>
                {teamMembers.length === 0 ? (
                  <p className="text-[13px] text-slate-400">No teammates available.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {teamMembers.map((tm) => {
                      const active = selectedInts.includes(tm.email)
                      const cleanName = sanitizeSeatDisplayName(tm.name)
                      return (
                        <button
                          key={`int-${tm.email}`}
                          type="button"
                          onClick={() =>
                            setSelectedInts((prev) =>
                              prev.includes(tm.email)
                                ? prev.filter((e) => e !== tm.email)
                                : [...prev, tm.email]
                            )
                          }
                          className={`rounded-xl border px-3 py-1.5 text-[13px] font-medium transition cursor-pointer text-left ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-800 bg-[#0b1220] text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span>
                            {active ? '✓ ' : '+ '}
                            {cleanName ? `${cleanName} · ` : ''}
                            {getEmployerRoleMeta(tm.atsRole).shortLabel}
                          </span>
                          <span className="ml-1.5 font-normal text-slate-400">
                            — {tm.email}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setSelectedHms([])
                  setSelectedInts([])
                }}
                className="text-[13px] font-semibold text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                Clear All Assignments
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTeamModalRole(null)}
                  className="rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={teamSaving}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
                >
                  {teamSaving ? 'Saving...' : 'Save Team Assignments'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Share & QR Kit Modal */}
      {shareKitRole && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share & QR Kit"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareKitRole(null)
          }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex items-start sm:items-center justify-center"
        >
          <div className="w-full max-w-lg max-h-[calc(100vh-2.5rem)] flex flex-col overflow-hidden my-auto rounded-xl border border-slate-800 bg-[#0f172a] shadow-lg">
            <div className="flex-shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-[#0b1220]">
              <div className="min-w-0">
                <span className="text-[13px] font-semibold text-emerald-400">
                  Share &amp; QR Kit
                </span>
                <h3 className="text-[16px] sm:text-lg font-semibold text-slate-100 mt-0.5 truncate">
                  {shareKitRole.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close Share & QR Kit"
                data-close-share-kit="true"
                onClick={() => setShareKitRole(null)}
                className="shrink-0 rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3 py-1.5 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
            {shareKitLoading || !shareKitUrl ? (
              <p className="text-[13px] text-slate-400 py-6 text-center">
                Generating verified front-door apply URL and QR code...
              </p>
            ) : (
              <>
                {/* Plain-English Channel Attribution Selector */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[13px] font-semibold text-slate-200">
                      Where are you sharing this link?
                    </label>
                    <span
                      data-share-active-tag={activeShareTag || 'untagged'}
                      className="ss-pill-emerald whitespace-nowrap"
                    >
                      Tracking: {activeShareDisplayLabel}
                    </span>
                  </div>
                  <p className="text-[12px] text-slate-400">
                    Pick where you plan to post so Reporting Studio tracks where your applicants came from.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SHARE_KIT_CHANNEL_PILLS.map((pill) => {
                      const active = !isCustomChannelMode && shareKitChannel === pill.id
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          aria-pressed={active}
                          data-share-channel-pill={pill.id}
                          onClick={() => {
                            setIsCustomChannelMode(false)
                            setShareKitChannel(pill.id)
                            setCopiedKitUrl(false)
                            setCopiedPortalUrl(false)
                            setCopiedSnippet(false)
                          }}
                          className={`rounded-xl border px-3 py-1.5 text-[13px] font-medium transition cursor-pointer ${
                            active
                              ? 'border-emerald-500 bg-emerald-600 text-white'
                              : 'border-slate-800 bg-[#0b1220] text-slate-300 hover:border-slate-700 hover:text-white'
                          }`}
                        >
                          {pill.label}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      aria-pressed={isCustomChannelMode}
                      data-share-channel-pill="custom"
                      onClick={() => {
                        setIsCustomChannelMode(true)
                        setCopiedKitUrl(false)
                        setCopiedPortalUrl(false)
                        setCopiedSnippet(false)
                        requestAnimationFrame(() => {
                          customChannelInputRef.current?.focus()
                        })
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-[13px] font-medium transition cursor-pointer ${
                        isCustomChannelMode
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-slate-800 bg-[#0b1220] text-emerald-300 hover:border-emerald-500/50'
                      }`}
                    >
                      + Custom Label
                    </button>
                  </div>
                  {isCustomChannelMode && (
                    <div className="pt-1">
                      <input
                        ref={customChannelInputRef}
                        type="text"
                        data-share-custom-tag-input="true"
                        value={shareKitCustomTag}
                        onChange={(e) => {
                          setShareKitCustomTag(e.target.value)
                          setCopiedKitUrl(false)
                          setCopiedPortalUrl(false)
                          setCopiedSnippet(false)
                        }}
                        maxLength={40}
                        placeholder="e.g. DFW Job Fair, Truck Magnet, or Front Window"
                        className="w-full rounded-xl border border-emerald-500/60 bg-[#020617] px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* Copyable Direct Apply Link (Pinned Live Suffix Chip) */}
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-slate-300">
                    Direct Apply Link ({activeShareDisplayLabel})
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div
                      data-share-apply-url="true"
                      title={taggedShareKitUrl}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#020617] px-3 py-2"
                    >
                      <span className="truncate font-mono text-[13px] text-sky-300">
                        {directUrlParts.basePart}
                      </span>
                      {directUrlParts.suffixPart && (
                        <span
                          data-share-url-suffix="direct"
                          className="shrink-0 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[12px] font-semibold text-emerald-300"
                        >
                          {directUrlParts.suffixPart}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(taggedShareKitUrl).catch(() => {})
                        setCopiedKitUrl(true)
                        setTimeout(() => setCopiedKitUrl(false), 2000)
                      }}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {copiedKitUrl ? `Copied (${activeShareDisplayLabel})` : 'Copy Link'}
                    </button>
                  </div>
                </div>

                {/* One-Click Personal Team Seat Referral Link */}
                {myReferralShareUrl && (
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-sky p-3.5 space-y-2">
                    <div>
                      <p className="text-[13px] font-semibold text-slate-100">
                        My Personal Team Referral Link
                      </p>
                      <p className="text-[12px] text-slate-400">
                        Credits applications to your seat in Reporting Studio.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div
                        data-share-my-referral-url="true"
                        title={myReferralShareUrl}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#020617] px-3 py-2"
                      >
                        <span className="truncate font-mono text-[13px] text-sky-300">
                          {referralUrlParts.basePart}
                        </span>
                        {referralUrlParts.suffixPart && (
                          <span
                            data-share-url-suffix="referral"
                            className="shrink-0 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[12px] font-semibold text-sky-300"
                          >
                            {referralUrlParts.suffixPart}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        data-copy-my-referral-btn="true"
                        onClick={async () => {
                          await navigator.clipboard.writeText(myReferralShareUrl).catch(() => {})
                          setCopiedMyReferral(true)
                          setTimeout(() => setCopiedMyReferral(false), 2000)
                        }}
                        className="rounded-xl bg-[#0077D4] hover:bg-sky-500 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {copiedMyReferral ? 'Copied (Referral)' : 'Copy My Referral Link'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Ready-to-Paste 2-Sentence External Job-Post Snippet */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[13px] font-semibold text-slate-300">
                      External Job-Post Snippet
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(externalSnippet).catch(() => {})
                        setCopiedSnippet(true)
                        setTimeout(() => setCopiedSnippet(false), 2000)
                      }}
                      className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      {copiedSnippet ? `Copied (${activeShareDisplayLabel})` : 'Copy Snippet'}
                    </button>
                  </div>
                  <p className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 text-[13px] text-slate-200 leading-relaxed break-words">
                    {externalSnippet}
                  </p>
                </div>

                {/* Scannable SVG QR Code */}
                <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 flex flex-col sm:flex-row items-center gap-4">
                  <div
                    className="rounded-xl bg-white p-1.5 shrink-0"
                    dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                  />
                  <div className="space-y-2 text-center sm:text-left">
                    <p className="text-[14px] font-semibold text-slate-100">
                      Printable Workplace &amp; Event QR Code
                    </p>
                    <p className="text-[13px] text-slate-400">
                      Scan to open the direct verified apply page on mobile (tracks to{' '}
                      <strong className="text-slate-200">
                        {activeShareTag ? activeShareDisplayLabel : 'Storefront QR'}
                      </strong>
                      ).
                    </p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={handleDownloadQrSvg}
                        className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-1.5 text-[13px] font-semibold text-slate-200 cursor-pointer"
                      >
                        Download SVG
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintQr}
                        className="rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-300 cursor-pointer"
                      >
                        Print &ldquo;Scan to Apply&rdquo; Flyer
                      </button>
                    </div>
                  </div>
                </div>

                {shareKitRole.visibilityMode === 'public_branded' && portalSlug && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-800">
                    <label className="block text-[13px] font-semibold text-slate-300">
                      Company Careers Portal Link ({activeShareDisplayLabel})
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div
                        data-share-careers-portal-url="true"
                        title={taggedCareersPortalUrl}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#020617] px-3 py-2"
                      >
                        <span className="truncate font-mono text-[13px] text-sky-300">
                          {portalUrlParts.basePart}
                        </span>
                        {portalUrlParts.suffixPart && (
                          <span
                            data-share-url-suffix="portal"
                            className="shrink-0 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[12px] font-semibold text-emerald-300"
                          >
                            {portalUrlParts.suffixPart}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        data-copy-careers-portal-btn="true"
                        onClick={async () => {
                          await navigator.clipboard.writeText(taggedCareersPortalUrl).catch(() => {})
                          setCopiedPortalUrl(true)
                          setTimeout(() => setCopiedPortalUrl(false), 2000)
                        }}
                        className="rounded-xl border border-slate-700 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        {copiedPortalUrl ? `Copied (${activeShareDisplayLabel})` : 'Copy Portal Link'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
