'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  getEmployerTalentShieldWorkspaceAction,
  createEmployerTalentShieldLinkAction,
  revokeEmployerTalentShieldLinkAction,
} from '@/app/dashboard/actions'
import type {
  EmployerTalentShieldLinkView,
  EmployerTalentShieldMode,
} from '@/lib/inbound-shield'

type EnrichedEmployerShieldLink = EmployerTalentShieldLinkView & {
  job_title?: string
}

type ActiveProtectedRoleOption = {
  id: string
  title: string
  work_model: string
  salary_min: number | null
  salary_max: number | null
}

export default function EmployerTalentShieldPage() {
  const [loading, setLoading] = useState(true)
  const [organizationName, setOrganizationName] = useState('')
  const [isFullyVerified3of3, setIsFullyVerified3of3] = useState(true)
  const [hasActivePaidPlan, setHasActivePaidPlan] = useState(true)
  const [tierLabel, setTierLabel] = useState('')
  const [credits, setCredits] = useState(0)
  const [activeJobs, setActiveJobs] = useState<ActiveProtectedRoleOption[]>([])
  const [links, setLinks] = useState<EnrichedEmployerShieldLink[]>([])

  const [selectedJobId, setSelectedJobId] = useState('')
  const mode: EmployerTalentShieldMode = 'inbound_dm_gate'
  const [privateMemo, setPrivateMemo] = useState('')
  const [ttlDays, setTtlDays] = useState<number>(14)

  const [minting, setMinting] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [freshLinkId, setFreshLinkId] = useState<string | null>(null)
  const [freshLinkUrl, setFreshLinkUrl] = useState<string | null>(null)
  const [freshLinkMemo, setFreshLinkMemo] = useState('')
  const [freshRoleTitle, setFreshRoleTitle] = useState('')
  const [copiedMode, setCopiedMode] = useState<'url' | 'dm' | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'redeemed' | 'inactive'>('all')

  const loadWorkspace = useCallback(async () => {
    const res = await getEmployerTalentShieldWorkspaceAction()
    if (res.error) {
      setErrorMsg(res.error)
    } else {
      setOrganizationName(res.organizationName || '')
      setIsFullyVerified3of3(Boolean(res.isFullyVerified3of3))
      setHasActivePaidPlan(Boolean(res.hasActivePaidPlan))
      setTierLabel(String(res.tierLabel || ''))
      setCredits(Number(res.credits || 0))
      const jobList = res.activeJobs || []
      setActiveJobs(jobList)
      setSelectedJobId((prev) => {
        if (prev && jobList.some((j) => j.id === prev)) return prev
        return jobList[0]?.id || ''
      })
      setLinks(res.links || [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadWorkspace()
  }, [loadWorkspace])

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setFreshLinkUrl(null)
    if (!selectedJobId) {
      setErrorMsg('Select an active published Protected Role first.')
      return
    }
    setMinting(true)
    const res = await createEmployerTalentShieldLinkAction({
      jobId: selectedJobId,
      mode,
      employerPitch: '',
      privateMemo,
      ttlDays,
    })
    setMinting(false)

    if (res.error || !res.token || !res.record) {
      setErrorMsg(res.error || 'Could not create direct ATS role link.')
      return
    }

    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
    setFreshLinkId(res.record.id)
    setFreshLinkUrl(`${origin}/apply/${res.token}`)
    setFreshLinkMemo(res.record.private_memo || '')
    setFreshRoleTitle(res.record.job_title || 'Protected Role')
    setPrivateMemo('')
    setLinks((prev) => [res.record!, ...prev])
    await loadWorkspace()
  }

  const handleRevoke = async (linkId: string) => {
    setErrorMsg(null)
    setRevokingId(linkId)
    const res = await revokeEmployerTalentShieldLinkAction(linkId)
    setRevokingId(null)
    if (res.error) {
      setErrorMsg(res.error)
      return
    }
    if (!freshLinkId || freshLinkId === linkId) {
      setFreshLinkId(null)
      setFreshLinkUrl(null)
      setCopiedMode(null)
    }
    setLinks((prev) =>
      prev.map((item) =>
        item.id === linkId
          ? { ...item, status: 'revoked', revoked_at: new Date().toISOString() }
          : item
      )
    )
    await loadWorkspace()
  }

  const buildReadyToSendMessage = (url: string) => {
    return `Apply directly through our SpecialSauce.io ATS role link (The World's First Secured Workforce Ecosystem). Complete a quick Real-Person ID check ($0 cost to you) and check your TrueFit Score™ alignment here: ${url}`
  }

  const copyText = async (text: string, which: 'url' | 'dm') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedMode(which)
      setTimeout(() => setCopiedMode(null), 2500)
    } catch {
      setErrorMsg('Clipboard permission blocked. Please highlight and copy manually.')
    }
  }

  const counts = useMemo(() => {
    const active = links.filter((l) => l.status === 'active').length
    const redeemed = links.filter((l) => l.status === 'redeemed').length
    const inactive = links.filter((l) => l.status === 'revoked' || l.status === 'expired').length
    return { all: links.length, active, redeemed, inactive }
  }, [links])

  const filteredLinks = useMemo(() => {
    if (statusFilter === 'active') return links.filter((l) => l.status === 'active')
    if (statusFilter === 'redeemed') return links.filter((l) => l.status === 'redeemed')
    if (statusFilter === 'inactive') {
      return links.filter((l) => l.status === 'revoked' || l.status === 'expired')
    }
    return links
  }, [links, statusFilter])

  const canMint =
    isFullyVerified3of3 &&
    hasActivePaidPlan &&
    activeJobs.length > 0

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <span className="ss-pill-emerald">
            🛡️ Direct ATS Role Links · Included With Every Active Role
          </span>
          <Link
            href="/dashboard/how-it-works"
            className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 hover:underline transition-colors"
          >
            How direct ATS role links work →
          </Link>
        </div>

        <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
          Direct ATS Role Links
        </h1>
        <p className="mt-2 text-[14px] sm:text-[15px] text-slate-400 max-w-3xl leading-relaxed">
          Drop a direct ATS role link on your company careers page, LinkedIn post, or external listing—or send it directly to a standout person. Qualified external applicants clear your 40%+ TrueFit Score™ before using one of your role&apos;s 25 included Applicant ID Checks (expandable via rollover Applicant ID Check Packs).
        </p>

        <div className="mt-5 rounded-xl border border-slate-800 bg-[#0b1220] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 text-[13px]">
          <div className="p-4">
            <p className="font-semibold text-slate-100">1. Share One Link Anywhere</p>
            <p className="mt-1 text-slate-400">
              Post on your careers page, LinkedIn, or any external job listing—or send directly to someone you want to invite.
            </p>
          </div>
          <div className="p-4">
            <p className="font-semibold text-slate-100">2. Stop Bots ($0 to Applicants)</p>
            <p className="mt-1 text-slate-400">
              External applicants verify their real identity via Stripe for $0 up to your role&apos;s sponsored cap, while Ecosystem Professionals apply unlimited at $0.
            </p>
          </div>
          <div className="p-4">
            <p className="font-semibold text-slate-100">3. 40%+ TrueFit™ Gate</p>
            <p className="mt-1 text-slate-400">
              Qualified, ID-verified applicants land directly in Inbound Applications with zero per-applicant fees and 0 outbound credits used.
            </p>
          </div>
        </div>

        {!loading && (
          <div className="mt-5 flex flex-wrap items-center gap-2.5 text-[13px]">
            <Link
              href="/dashboard/employer/company"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1220] border border-slate-800 hover:border-emerald-500/50 hover:text-emerald-300 px-3.5 py-2 font-medium text-slate-200 transition-colors"
            >
              <span>
                Organization: <strong className="text-slate-100">{organizationName || 'Employer'}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-500">
                →
              </span>
            </Link>
            <Link
              href="/dashboard/employer/membership"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1220] border border-slate-800 hover:border-emerald-500/50 hover:text-emerald-300 px-3.5 py-2 font-medium text-slate-200 transition-colors"
            >
              <span>
                Plan: <strong className="text-slate-100">{tierLabel || 'Free Workspace Test-Drive'}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-500">
                →
              </span>
            </Link>
            <span className="ss-pill-emerald font-mono">
              Outbound Credits Available: {credits}
            </span>
          </div>
        )}
      </div>

      {!loading && !isFullyVerified3of3 && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[15px] font-semibold text-amber-300">
              Complete 3/3 Organization &amp; Admin ID Verification First
            </p>
            <p className="mt-1 text-[13px] text-slate-400">
              Verify your corporate domain, Federal EIN / State of Incorporation, and Admin Real-Person ID on Company Profile before issuing direct ATS role links.
            </p>
          </div>
          <Link
            href="/dashboard/employer/company"
            className="shrink-0 inline-flex items-center justify-center rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-[13px] font-semibold text-slate-950 transition"
          >
            Complete 3/3 Verification →
          </Link>
        </div>
      )}

      {!loading && isFullyVerified3of3 && !hasActivePaidPlan && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[15px] font-semibold text-slate-100">
              Activate Employer Workspace to Issue Direct ATS Role Links
            </p>
            <p className="mt-1 text-[13px] text-slate-400">
              Activate your $99/mo Employer Workspace and publish a live Active Open Role (+$149/30 days) in Membership &amp; Plan Settings to issue direct ATS role links.
            </p>
          </div>
          <Link
            href="/dashboard/employer/membership"
            className="shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition"
          >
            View Employer Plans →
          </Link>
        </div>
      )}

      {!loading && isFullyVerified3of3 && hasActivePaidPlan && activeJobs.length === 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[15px] font-semibold text-slate-100">
              Publish an Active Protected Role First
            </p>
            <p className="mt-1 text-[13px] text-slate-400">
              Direct ATS role links attach to a live published Protected Role so Special Sauce can run verified 40%+ TrueFit™ scoring.
            </p>
          </div>
          <Link
            href="/dashboard/employer/roles"
            className="shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 text-[13px] font-semibold transition"
          >
            Manage Roles →
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-rose px-4 py-3 text-[13px] text-rose-300">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-slate-800 bg-[#0f172a] p-6 space-y-5"
      >
        <div>
          <h2 className="text-[17px] font-semibold text-slate-100">
            Generate a Direct ATS Role Link
          </h2>
          <p className="mt-1 text-[13px] text-slate-400">
            Attach a shareable ss_inv_ link to any active Protected Role. Uses 0 Employer outbound credits—verified applicants land directly in Inbound Applications.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
              Active Protected Role
            </label>
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              disabled={activeJobs.length === 0}
              className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[14px] text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              {activeJobs.length === 0 ? (
                <option value="">No active published Protected Roles available</option>
              ) : (
                activeJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({String(j.work_model || 'remote').toUpperCase()})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
              Auto-Expire Window
            </label>
            <select
              value={ttlDays}
              onChange={(e) => setTtlDays(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[14px] text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days (Recommended)</option>
              <option value={30}>30 Days</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
            Private Context Note (Encrypted — Visible Only to Your Hiring Team)
          </label>
          <input
            type="text"
            maxLength={140}
            value={privateMemo}
            onChange={(e) => setPrivateMemo(e.target.value)}
            placeholder="e.g., Distributed Systems lead from GitHub PR #412 — Tuesday outreach"
            className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[14px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[13px] text-slate-400">
            0 Employer outbound credits used. Applicants complete Real-Person ID verification ($0 to them) and 40%+ TrueFit™ before entering Inbound Applications.
          </p>
          <button
            type="submit"
            disabled={minting || !canMint}
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer"
          >
            {minting ? 'Generating Link...' : 'Generate Bridge Link'}
          </button>
        </div>
      </form>

      {freshLinkUrl && (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-emerald-300">
                ✅ Direct ATS Role Link Ready ({freshRoleTitle})
              </p>
              <p className="text-[13px] text-slate-400 mt-1">
                Copy this link or ready-to-send message now—raw tokens are not stored in plain text once you leave this page.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
              <span className="ss-pill-emerald">
                0 Outbound Credits
              </span>
              <button
                type="button"
                onClick={() => {
                  setFreshLinkId(null)
                  setFreshLinkUrl(null)
                  setCopiedMode(null)
                }}
                className="rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-1.5 text-[13px] font-semibold text-slate-300 hover:bg-slate-800 transition cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>

          {freshLinkMemo && (
            <p className="text-[13px] font-medium text-slate-300">
              Private Team Note: <span className="font-normal text-slate-400">{freshLinkMemo}</span>
            </p>
          )}

          <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3 font-mono text-[13px] text-sky-300 break-all">
            {freshLinkUrl}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => copyText(freshLinkUrl, 'url')}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition cursor-pointer"
            >
              {copiedMode === 'url' ? 'Copied Link!' : 'Copy Bridge Link'}
            </button>
            <button
              type="button"
              onClick={() => copyText(buildReadyToSendMessage(freshLinkUrl), 'dm')}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-4 py-2 text-[13px] font-semibold text-emerald-300 transition cursor-pointer"
            >
              {copiedMode === 'dm' ? 'Copied Ready-to-Send Message!' : 'Copy Ready-to-Send Message'}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold text-slate-100">
            Issued Direct ATS Role Links
          </h2>
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-[#0b1220] p-1">
            {(
              [
                { key: 'all', label: `All (${counts.all})` },
                { key: 'active', label: `Active (${counts.active})` },
                { key: 'redeemed', label: `Redeemed (${counts.redeemed})` },
                { key: 'inactive', label: `Retired / Expired (${counts.inactive})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold transition cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-[14px] text-slate-400 py-6 text-center">
            Loading direct ATS role links...
          </p>
        ) : filteredLinks.length === 0 ? (
          <p className="text-[14px] text-slate-400 py-6 text-center">
            No direct ATS role links in this filter yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {filteredLinks.map((item) => {
              const statusBadge =
                item.status === 'active'
                  ? 'ss-pill-emerald'
                  : item.status === 'redeemed'
                    ? 'ss-pill-sky'
                    : 'ss-pill-slate'

              return (
                <div
                  key={item.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`${statusBadge} capitalize`}>
                        {item.status === 'revoked' ? 'retired' : item.status}
                      </span>
                      <span className="ss-pill-slate">
                        Direct ATS Role Link
                      </span>
                      <span className="text-[15px] font-semibold text-slate-100">
                        {item.job_title || 'Protected Role'}
                      </span>
                      {item.status === 'active' && Number(item.below_threshold_attempts || 0) > 0 && (
                        <span
                          title="A verified Professional checked this link and did not meet the 40% TrueFit™ threshold. Zero personal identity was shared and this link remains active."
                          className="ss-pill-amber"
                        >
                          Checked · Below 40% TrueFit™
                          {typeof item.last_below_threshold_score === 'number'
                            ? ` (${item.last_below_threshold_score}%)`
                            : ''}
                        </span>
                      )}
                    </div>

                    {item.private_memo ? (
                      <p className="text-[13px] text-slate-300">
                        🔒 Private Team Note: <span className="font-medium text-slate-200">{item.private_memo}</span>
                      </p>
                    ) : (
                      <p className="text-[13px] text-slate-500 italic">No private team note recorded</p>
                    )}

                    <p className="text-[13px] text-slate-400 font-mono">
                      Created {new Date(item.created_at).toLocaleDateString()} · Expires{' '}
                      {new Date(item.expires_at).toLocaleDateString()}
                      {item.redeemed_at
                        ? ` · Redeemed ${new Date(item.redeemed_at).toLocaleDateString()}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'redeemed' && (
                      <Link
                        href={
                          item.mode === 'inbound_dm_gate'
                            ? '/dashboard/employer/applications'
                            : '/dashboard/employer/invitations'
                        }
                        className="rounded-xl bg-emerald-500/12 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
                      >
                        {item.mode === 'inbound_dm_gate'
                          ? 'View Application →'
                          : 'View Invitation →'}
                      </Link>
                    )}
                    {item.status === 'active' && (
                      <button
                        type="button"
                        disabled={revokingId === item.id}
                        onClick={() => handleRevoke(item.id)}
                        className="rounded-xl bg-rose-500/12 px-3.5 py-1.5 text-[13px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition cursor-pointer"
                      >
                        {revokingId === item.id ? 'Retiring...' : 'Retire Link'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
