'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import EmployerAtsRoleBuilder from '@/components/EmployerAtsRoleBuilder'
import { ensureActiveApplyLinkForRoleAction } from '@/app/dashboard/employer-ats-actions'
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
  isExpired: boolean
  daysRemaining: number
  applicantCount: number
  visibilityMode: 'public_branded' | 'confidential'
  bridgeGateMode: string
  frontDoorToken: string | null
  sponsoredUsed: number
  sponsoredCap: number
}

export default function EmployerAtsRolesWorkspaceClient({
  companyName,
  portalSlug,
  roles,
  activeSlotsUsed,
  maxActiveSlots,
  isPracticeMode,
  initialShowCreate = false,
  toggleOrRenewJobStatus,
}: {
  companyName: string
  portalSlug: string
  roles: AtsRoleListItem[]
  activeSlotsUsed: number
  maxActiveSlots: number
  isPracticeMode: boolean
  initialShowCreate?: boolean
  toggleOrRenewJobStatus: (formData: FormData) => Promise<void>
}) {
  const router = useRouter()
  const [showBuilder, setShowBuilder] = useState(initialShowCreate)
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
  const [shareKitLoading, setShareKitLoading] = useState(false)
  const [copiedSnippet, setCopiedSnippet] = useState(false)
  const [copiedKitUrl, setCopiedKitUrl] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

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
      const path =
        role.visibilityMode === 'confidential'
          ? `/shield/${encodeURIComponent(roleTokens[role.id])}`
          : `/careers/${encodeURIComponent(portalSlug)}/apply/${encodeURIComponent(roleTokens[role.id])}`
      return `${origin}${path}`
    }
    const res = await ensureActiveApplyLinkForRoleAction(role.id)
    if (!res.ok || !res.token || !res.applyPath) {
      setActionError(res.error || 'Could not prepare apply link.')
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
    setCopiedSnippet(false)
    setCopiedKitUrl(false)
    setShareKitLoading(true)
    try {
      const url = await resolveApplyUrl(role)
      setShareKitUrl(url)
    } finally {
      setShareKitLoading(false)
    }
  }

  const externalSnippet = useMemo(() => {
    if (!shareKitRole || !shareKitUrl) return ''
    const displayOrg =
      shareKitRole.visibilityMode === 'confidential' ? 'our hiring team' : companyName
    return `Applications for ${shareKitRole.title} are accepted directly through ${displayOrg}'s verified portal. Apply here in under 2 minutes: ${shareKitUrl}`
  }, [shareKitRole, shareKitUrl, companyName])

  const qrSvgMarkup = useMemo(() => {
    if (!shareKitUrl) return ''
    return buildQrSvgString(shareKitUrl, 200)
  }, [shareKitUrl])

  const handleDownloadQrSvg = () => {
    if (!qrSvgMarkup || !shareKitRole) return
    const blob = new Blob([qrSvgMarkup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${shareKitRole.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-apply-qr.svg`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrintQr = () => {
    if (!qrSvgMarkup || !shareKitRole || !shareKitUrl) return
    const win = window.open('', '_blank', 'width=520,height=640')
    if (!win) return
    win.document.write(
      `<!doctype html><html><head><title>Apply QR - ${shareKitRole.title}</title></head>` +
        `<body style="font-family:system-ui,sans-serif;text-align:center;padding:36px;color:#0f172a;">` +
        `<h2 style="margin:0 0 6px;">${shareKitRole.visibilityMode === 'confidential' ? 'Confidential Role' : companyName}</h2>` +
        `<h1 style="margin:0 0 18px;font-size:22px;">${shareKitRole.title}</h1>` +
        `<div style="display:inline-block;padding:16px;border:2px solid #cbd5e1;border-radius:16px;">${qrSvgMarkup}</div>` +
        `<p style="margin-top:16px;font-size:13px;color:#475569;">Scan to apply directly (${shareKitRole.formattedPay})</p>` +
        `<p style="font-size:11px;color:#64748b;word-break:break-all;">${shareKitUrl}</p>` +
        `<script>window.onload=function(){window.print();}</script></body></html>`
    )
    win.document.close()
  }

  return (
    <div className="space-y-6">
      {/* Compact Operational Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Roles
            </h1>
            <span className="rounded-full border border-slate-700 bg-[#0f172a] px-2.5 py-0.5 text-[11px] font-bold text-slate-300">
              {maxActiveSlots > 0 && maxActiveSlots < 500
                ? `${activeSlotsUsed} / ${maxActiveSlots} Active Slots`
                : `${activeSlotsUsed} Active`}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Publish Public Branded or Confidential roles, copy front-door apply links, and manage active openings.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!showBuilder && (
            <button
              type="button"
              onClick={() => setShowBuilder(true)}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition cursor-pointer"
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
          {actionError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-200">
              {actionError}
            </div>
          )}

          {/* Filter Pills + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b1220] p-1">
              <button
                type="button"
                onClick={() => setStatusTab('active')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusTab === 'active'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Active ({activeCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab('drafts')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusTab === 'drafts'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Practice Mode / Drafts ({draftCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusTab('closed')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusTab === 'closed'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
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
              className="w-full sm:w-64 rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Roles List */}
          {filteredRoles.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-200">
                {statusTab === 'active'
                  ? 'No active roles yet.'
                  : statusTab === 'drafts'
                  ? 'No Practice Mode drafts saved.'
                  : 'No closed roles.'}
              </p>
              {statusTab === 'active' && (
                <button
                  type="button"
                  onClick={() => setShowBuilder(true)}
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  + New Role
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRoles.map((role) => (
                <div
                  key={role.id}
                  className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-white truncate">
                        {role.title}
                      </h3>
                      {role.visibilityMode === 'confidential' ? (
                        <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Confidential Handshake
                        </span>
                      ) : (
                        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Public Branded
                        </span>
                      )}
                      {role.isActive && (
                        <span className="rounded-md border border-slate-700 bg-[#0b1220] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                          {role.daysRemaining}d fresh
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400">
                      {role.workModel} {role.location ? `· ${role.location}` : ''} · {role.formattedPay} · {role.employmentType}
                      {role.isActive ? ` · ${role.sponsoredUsed}/${role.sponsoredCap} ID checks used` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/dashboard/employer/pipeline?role=${encodeURIComponent(role.id)}`}
                      className="rounded-xl border border-slate-700 bg-[#0b1220] hover:border-sky-500/50 px-3 py-2 text-xs font-bold text-slate-200 transition"
                    >
                      Pipeline ({role.applicantCount})
                    </Link>

                    {role.isActive && (
                      <>
                        <button
                          type="button"
                          disabled={copyingId === role.id}
                          onClick={() => handleCopyApplyLink(role)}
                          className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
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
                          className="rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-300 transition cursor-pointer"
                        >
                          Share &amp; QR Kit
                        </button>
                      </>
                    )}

                    <Link
                      href={`/dashboard/employer/roles/${encodeURIComponent(role.id)}/edit`}
                      className="rounded-xl border border-slate-700 bg-[#0b1220] hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition"
                    >
                      Edit
                    </Link>

                    <form action={toggleOrRenewJobStatus}>
                      <input type="hidden" name="job_id" value={role.id} />
                      <input type="hidden" name="current_status" value={role.isActive ? 'true' : 'false'} />
                      <input type="hidden" name="action_type" value={role.isActive ? 'close' : 'toggle'} />
                      <button
                        type="submit"
                        className="rounded-xl border border-slate-700 bg-[#0b1220] hover:border-slate-500 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer"
                      >
                        {role.isActive ? 'Close' : 'Reopen'}
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Share & QR Kit Modal */}
      {shareKitRole && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0b1220] p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Share &amp; QR Kit
                </span>
                <h3 className="text-lg font-extrabold text-white mt-0.5">
                  {shareKitRole.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShareKitRole(null)}
                className="rounded-lg border border-slate-700 bg-[#0f172a] px-2.5 py-1 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {shareKitLoading || !shareKitUrl ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Generating verified front-door apply URL and QR code...
              </p>
            ) : (
              <>
                {/* Copyable Direct Apply URL */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Direct Apply URL (LinkedIn / Indeed / Website)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareKitUrl}
                      className="flex-1 rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 font-mono text-xs text-sky-300"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(shareKitUrl).catch(() => {})
                        setCopiedKitUrl(true)
                        setTimeout(() => setCopiedKitUrl(false), 2500)
                      }}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      {copiedKitUrl ? '✓ Copied' : 'Copy URL'}
                    </button>
                  </div>
                </div>

                {/* Ready-to-Paste 2-Sentence External Job-Post Snippet */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      External Job-Post Snippet
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(externalSnippet).catch(() => {})
                        setCopiedSnippet(true)
                        setTimeout(() => setCopiedSnippet(false), 2500)
                      }}
                      className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      {copiedSnippet ? '✓ Snippet Copied' : 'Copy Snippet'}
                    </button>
                  </div>
                  <p className="rounded-xl border border-slate-800 bg-[#0f172a] p-3 text-xs text-slate-200 leading-relaxed">
                    {externalSnippet}
                  </p>
                </div>

                {/* Scannable SVG QR Code */}
                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 flex flex-col sm:flex-row items-center gap-4">
                  <div
                    className="rounded-xl bg-white p-2 shrink-0"
                    dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                  />
                  <div className="space-y-2 text-center sm:text-left">
                    <p className="text-xs font-bold text-white">
                      Printable Workplace &amp; Event QR Code
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Scan to open the direct verified apply page on mobile (with 1-tap Email Link for Desktop).
                    </p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadQrSvg}
                        className="rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        Download SVG
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintQr}
                        className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300 cursor-pointer"
                      >
                        Print Poster
                      </button>
                    </div>
                  </div>
                </div>

                {shareKitRole.visibilityMode === 'public_branded' && (
                  <p className="text-[11px] text-slate-400">
                    Also live on your Company Careers Portal:{' '}
                    <span className="font-mono text-sky-300">/careers/{portalSlug}</span>
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
