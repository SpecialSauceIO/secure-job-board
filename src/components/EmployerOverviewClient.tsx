'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AtsPipelineStage } from '@/lib/employer-ats'

export interface OverviewRecentActivityItem {
  id: string
  jobId: string
  jobTitle: string
  displayName: string
  matchScore: number
  stage: AtsPipelineStage
  stageLabel: string
  updatedAtIso: string
}

export interface OverviewAnalyticsData {
  totalFrontDoorTraffic: number
  noiseFilteredCount: number
  estimatedHoursSaved: number
  stageCounts: {
    verified_shortlist: number
    interviewing: number
    offer: number
    hired: number
    archived: number
  }
  trueFitBuckets: {
    high: number
    strong: number
    floor: number
  }
  channelBreakdown: {
    inboundPortalCount: number
    outboundDirectoryCount: number
    verifiedTotalCount: number
    legalNameMatchCount: number
  }
  recentActivity: OverviewRecentActivityItem[]
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

export default function EmployerOverviewClient({
  companyName,
  portalSlug,
  isOrgVerified,
  domain,
  tierLabel,
  activeRolesCount,
  maxRolesCapacity,
  connectionCredits,
  sponsoredUsedTotal,
  sponsoredCapTotal,
  sponsoredRemainingTotal,
  lowBalanceRolesCount = 0,
  depletedRolesCount = 0,
  analytics,
}: {
  companyName: string
  portalSlug: string
  isOrgVerified: boolean
  domain: string
  tierLabel: string
  activeRolesCount: number
  maxRolesCapacity: number
  connectionCredits: number
  sponsoredUsedTotal: number
  sponsoredCapTotal: number
  sponsoredRemainingTotal?: number
  lowBalanceRolesCount?: number
  depletedRolesCount?: number
  analytics: OverviewAnalyticsData
}) {
  const [copiedPortal, setCopiedPortal] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const handleCopyCareersPortal = async () => {
    setCopyError(null)
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
    const url = `${origin}/careers/${encodeURIComponent(portalSlug)}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedPortal(true)
      setTimeout(() => setCopiedPortal(false), 2500)
    } catch {
      setCopyError(`Copy failed. Share this URL: ${url}`)
    }
  }

  const effectiveRemainingTotal =
    typeof sponsoredRemainingTotal === 'number'
      ? Math.max(0, sponsoredRemainingTotal)
      : Math.max(0, sponsoredCapTotal - sponsoredUsedTotal)
  const sponsoredPct =
    sponsoredCapTotal > 0
      ? Math.min(100, Math.round((effectiveRemainingTotal / sponsoredCapTotal) * 100))
      : 0

  const funnelMax = Math.max(
    1,
    analytics.totalFrontDoorTraffic,
    analytics.noiseFilteredCount,
    analytics.stageCounts.verified_shortlist,
    analytics.stageCounts.interviewing,
    analytics.stageCounts.offer,
    analytics.stageCounts.hired
  )

  const funnelRows: Array<{
    key: string
    label: string
    count: number
    pct: number
    barClass: string
    href: string | null
  }> = [
    {
      key: 'traffic',
      label: 'Total Front-Door Traffic',
      count: analytics.totalFrontDoorTraffic,
      pct: analytics.totalFrontDoorTraffic > 0 ? 100 : 0,
      barClass: 'bg-slate-400',
      href: null,
    },
    {
      key: 'noise',
      label: 'Noise Filtered at Front Gate',
      count: analytics.noiseFilteredCount,
      pct:
        analytics.totalFrontDoorTraffic > 0
          ? Math.round((analytics.noiseFilteredCount / analytics.totalFrontDoorTraffic) * 100)
          : 0,
      barClass: 'bg-rose-500',
      href: null,
    },
    {
      key: 'verified_shortlist',
      label: 'Verified Shortlist',
      count: analytics.stageCounts.verified_shortlist,
      pct:
        analytics.totalFrontDoorTraffic > 0
          ? Math.round((analytics.stageCounts.verified_shortlist / analytics.totalFrontDoorTraffic) * 100)
          : 0,
      barClass: 'bg-emerald-500',
      href: '/dashboard/employer/pipeline?stage=verified_shortlist',
    },
    {
      key: 'interviewing',
      label: 'Interviewing',
      count: analytics.stageCounts.interviewing,
      pct:
        analytics.totalFrontDoorTraffic > 0
          ? Math.round((analytics.stageCounts.interviewing / analytics.totalFrontDoorTraffic) * 100)
          : 0,
      barClass: 'bg-sky-500',
      href: '/dashboard/employer/pipeline?stage=interviewing',
    },
    {
      key: 'offer',
      label: 'Offer Extended',
      count: analytics.stageCounts.offer,
      pct:
        analytics.totalFrontDoorTraffic > 0
          ? Math.round((analytics.stageCounts.offer / analytics.totalFrontDoorTraffic) * 100)
          : 0,
      barClass: 'bg-amber-400',
      href: '/dashboard/employer/pipeline?stage=offer',
    },
    {
      key: 'hired',
      label: 'Hired',
      count: analytics.stageCounts.hired,
      pct:
        analytics.totalFrontDoorTraffic > 0
          ? Math.round((analytics.stageCounts.hired / analytics.totalFrontDoorTraffic) * 100)
          : 0,
      barClass: 'bg-emerald-400',
      href: '/dashboard/employer/pipeline?stage=hired',
    },
  ]

  const totalScored =
    analytics.trueFitBuckets.high +
    analytics.trueFitBuckets.strong +
    analytics.trueFitBuckets.floor
  const highPct = totalScored > 0 ? Math.round((analytics.trueFitBuckets.high / totalScored) * 100) : 0
  const strongPct =
    totalScored > 0 ? Math.round((analytics.trueFitBuckets.strong / totalScored) * 100) : 0
  const floorPct =
    totalScored > 0 ? Math.max(0, 100 - highPct - strongPct) : 0

  return (
    <div className="space-y-6">
      {/* Top Bar: Company Identity + Primary Action */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              {companyName}
            </h1>
            {isOrgVerified ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {domain || 'Verified Employer'}
              </span>
            ) : (
              <Link
                href="/dashboard/employer/company"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20 transition"
              >
                Complete Verification →
              </Link>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Employer ATS Workspace · Hiring Funnel &amp; Verified Front-Door Telemetry
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/employer/reporting"
            className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:text-white transition"
          >
            Open Reporting Studio
          </Link>
          <Link
            href="/dashboard/employer/roles?create=1"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
          >
            + New Role
          </Link>
        </div>
      </header>

      {/* Company Careers Portal Strip */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Company Careers Portal
            </span>
            <span className="text-xs text-slate-500">·</span>
            <span className="text-xs text-slate-400">Live Public Brand Page</span>
          </div>
          <p className="mt-1 font-mono text-sm text-sky-300 truncate">
            /careers/{portalSlug}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyCareersPortal}
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition cursor-pointer"
          >
            {copiedPortal ? '✓ Careers Link Copied' : 'Copy Careers Page Link'}
          </button>
          <a
            href={`/careers/${encodeURIComponent(portalSlug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-300 transition"
          >
            Open Live Portal ↗
          </a>
        </div>
      </section>

      {copyError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-200">
          {copyError}
        </div>
      )}

      {/* Today's Action Queue (4 Crisp Operational Tiles) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/dashboard/employer/pipeline?stage=verified_shortlist"
          className="group rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 p-5 transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Verified Shortlist Waiting</span>
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-white">
            {analytics.stageCounts.verified_shortlist}
          </p>
          <span className="mt-3 text-xs font-semibold text-emerald-400 group-hover:text-emerald-300">
            Review shortlist →
          </span>
        </Link>

        <Link
          href="/dashboard/employer/pipeline?stage=interviewing"
          className="group rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-sky-500/50 p-5 transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Active Interviews</span>
            <span className="h-2 w-2 rounded-full bg-sky-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-white">
            {analytics.stageCounts.interviewing}
          </p>
          <span className="mt-3 text-xs font-semibold text-sky-400 group-hover:text-sky-300">
            View interviewing →
          </span>
        </Link>

        <Link
          href="/dashboard/employer/pipeline?stage=offer"
          className="group rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-amber-400/50 p-5 transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Offers In Flight</span>
            <span className="h-2 w-2 rounded-full bg-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold text-white">
            {analytics.stageCounts.offer}
          </p>
          <span className="mt-3 text-xs font-semibold text-amber-300 group-hover:text-amber-200">
            Manage offers →
          </span>
        </Link>

        <Link
          href="/dashboard/employer/roles"
          className="group rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-slate-600 p-5 transition flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Active Open Roles</span>
            <span className="text-[11px] font-bold text-slate-400">
              {maxRolesCapacity > 0 && maxRolesCapacity < 500
                ? `${activeRolesCount}/${maxRolesCapacity}`
                : `${activeRolesCount}`}
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-white">{activeRolesCount}</p>
          <span className="mt-3 text-xs font-semibold text-slate-300 group-hover:text-white">
            Manage roles →
          </span>
        </Link>
      </section>

      {/* WAVE 1C REPORTING GRAPHICS: Funnel + TrueFit Distribution */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card A — Hiring Pipeline & Front-Gate Shield Funnel */}
        <div
          data-overview-card="funnel"
          className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0b1220] p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-extrabold text-white">
                Hiring Pipeline &amp; Front-Gate Shield Funnel
              </h2>
              <p className="text-xs text-slate-400">
                Real-time intake conversion and noise filtered before reaching your team.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300 shrink-0">
              ~{analytics.estimatedHoursSaved} hrs review time saved
            </span>
          </div>

          <div className="space-y-3">
            {funnelRows.map((row) => {
              const widthPct =
                row.count > 0 ? Math.max(6, Math.round((row.count / funnelMax) * 100)) : 0
              const content = (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{row.label}</span>
                    <span className="font-mono text-slate-300">
                      <strong className="text-white">{row.count}</strong>{' '}
                      <span className="text-slate-500">({row.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#0f172a] border border-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${row.barClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              )
              return row.href ? (
                <Link
                  key={row.key}
                  href={row.href}
                  className="block rounded-xl px-2 py-1 -mx-2 hover:bg-[#0f172a]/70 transition"
                >
                  {content}
                </Link>
              ) : (
                <div key={row.key} className="px-2 py-1 -mx-2">
                  {content}
                </div>
              )
            })}
          </div>
        </div>

        {/* Card B — TrueFit™ Match Quality & Intake Channel Breakdown */}
        <div
          data-overview-card="truefit-quality"
          className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0b1220] p-5 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-800">
              <h2 className="text-sm font-extrabold text-white">
                TrueFit™ Match Quality &amp; Intake Channels
              </h2>
              <p className="text-xs text-slate-400">
                Alignment breakdown across verified Professionals in your pipeline.
              </p>
            </div>

            {/* Segmented Bar Graphic */}
            <div className="space-y-2">
              <div className="h-3.5 w-full rounded-full bg-[#0f172a] border border-slate-800 overflow-hidden flex">
                {totalScored > 0 ? (
                  <>
                    {highPct > 0 && (
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${highPct}%` }}
                        title={`80-100% High Alignment: ${analytics.trueFitBuckets.high}`}
                      />
                    )}
                    {strongPct > 0 && (
                      <div
                        className="h-full bg-sky-500"
                        style={{ width: `${strongPct}%` }}
                        title={`60-79% Strong Fit: ${analytics.trueFitBuckets.strong}`}
                      />
                    )}
                    {floorPct > 0 && (
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${floorPct}%` }}
                        title={`40-59% Qualified Floor: ${analytics.trueFitBuckets.floor}`}
                      />
                    )}
                  </>
                ) : (
                  <div className="h-full w-full bg-slate-800/60" />
                )}
              </div>

              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                    80–100% High Alignment
                  </span>
                  <span className="font-mono font-bold text-white">
                    {analytics.trueFitBuckets.high}{' '}
                    <span className="text-slate-500 font-normal">({highPct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                    60–79% Strong Fit
                  </span>
                  <span className="font-mono font-bold text-white">
                    {analytics.trueFitBuckets.strong}{' '}
                    <span className="text-slate-500 font-normal">({strongPct}%)</span>
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
                    40–59% Qualified Floor
                  </span>
                  <span className="font-mono font-bold text-white">
                    {analytics.trueFitBuckets.floor}{' '}
                    <span className="text-slate-500 font-normal">({floorPct}%)</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Channel & Verification Integrity Pills */}
          <div className="pt-4 border-t border-slate-800 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Channel &amp; Verification Integrity
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-2.5">
                <p className="text-[11px] text-slate-400">Inbound Careers Portal</p>
                <p className="text-lg font-extrabold text-white mt-0.5">
                  {analytics.channelBreakdown.inboundPortalCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-3 py-2.5">
                <p className="text-[11px] text-slate-400">Accepted Outbound Directory</p>
                <p className="text-lg font-extrabold text-sky-300 mt-0.5">
                  {analytics.channelBreakdown.outboundDirectoryCount}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                100% ID-Verified Pipeline
              </span>
              <span className="rounded-md border border-slate-700 bg-[#0f172a] px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                {analytics.channelBreakdown.legalNameMatchCount}/
                {analytics.channelBreakdown.verifiedTotalCount} Legal Name Matched
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Card C — Recent Verified Pipeline Activity */}
      <section
        data-overview-card="recent-activity"
        className="rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-white">
              Recent Verified Pipeline Activity
            </h2>
            <p className="text-xs text-slate-400">
              Newest verified shortlist arrivals and stage updates across your openings.
            </p>
          </div>
          <Link
            href="/dashboard/employer/pipeline"
            className="text-xs font-bold text-sky-400 hover:text-sky-300 transition shrink-0"
          >
            View Full Pipeline →
          </Link>
        </div>

        {analytics.recentActivity.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-bold text-slate-200">
              No verified pipeline activity yet.
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Share your Company Careers Portal link above or grab a role-specific apply link and QR kit on the Roles tab.
            </p>
            <div className="flex justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyCareersPortal}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {copiedPortal ? '✓ Careers Link Copied' : 'Copy Careers Page Link'}
              </button>
              <Link
                href="/dashboard/employer/roles"
                className="rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200"
              >
                Go to Roles →
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {analytics.recentActivity.map((item) => (
              <Link
                key={item.id}
                href={`/dashboard/employer/pipeline?role=${encodeURIComponent(item.jobId)}`}
                className="px-5 py-3.5 bg-[#0f172a]/50 hover:bg-[#0f172a] transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-white truncate">
                    {item.displayName}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-xs text-slate-300 truncate">{item.jobTitle}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300">
                    {item.matchScore}% TrueFit™
                  </span>
                  <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-bold text-sky-300">
                    {item.stageLabel}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {formatShortDate(item.updatedAtIso)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Compact Single-Row Plan & Sponsored Verification Meter */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b1220] px-5 py-3.5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-bold text-white">{tierLabel}</span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-300">
              Active Role Slots:{' '}
              <strong className="text-white">
                {maxRolesCapacity > 0 && maxRolesCapacity < 500
                  ? `${activeRolesCount} / ${maxRolesCapacity}`
                  : `${activeRolesCount}`}
              </strong>
            </span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-300">
              <span>Applicant ID Checks:</span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                  depletedRolesCount > 0
                    ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                    : lowBalanceRolesCount > 0
                    ? 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {effectiveRemainingTotal} Remaining
              </span>
              <span className="rounded-md border border-slate-700 bg-[#0f172a] px-2 py-0.5 text-[11px] font-bold text-white">
                {sponsoredCapTotal} Allocated
              </span>
              <span className="rounded-md border border-slate-700 bg-[#0f172a] px-2 py-0.5 text-[11px] font-bold text-sky-300">
                {Math.max(0, sponsoredCapTotal - effectiveRemainingTotal)} Used
              </span>
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-300">
              Outbound Credits: <strong className="text-sky-300">{connectionCredits}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {sponsoredCapTotal > 0 && (
              <div className="w-24 h-1.5 rounded-full bg-slate-800 overflow-hidden hidden sm:block">
                <div
                  className={`h-full rounded-full ${depletedRolesCount > 0 ? 'bg-rose-500' : lowBalanceRolesCount > 0 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                  style={{ width: `${sponsoredPct}%` }}
                />
              </div>
            )}
            <Link
              href="/dashboard/employer/membership"
              className="text-xs font-bold text-sky-400 hover:text-sky-300 transition whitespace-nowrap"
            >
              Plan &amp; Billing →
            </Link>
          </div>
        </div>

        {depletedRolesCount > 0 ? (
          <div
            data-overview-id-check-warning="depleted"
            className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <p className="text-xs font-bold text-rose-200">
              Top-Up Needed: {depletedRolesCount} active {depletedRolesCount === 1 ? 'role has' : 'roles have'} 0 Applicant ID Checks remaining — add an Applicant ID Check Pack to keep accepting new unverified applicants.
            </p>
            <Link
              href="/dashboard/employer/membership"
              className="shrink-0 inline-flex items-center justify-center rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition"
            >
              Add ID Check Pack →
            </Link>
          </div>
        ) : lowBalanceRolesCount > 0 ? (
          <div
            data-overview-id-check-warning="low"
            className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <p className="text-xs font-semibold text-amber-200">
              Low ID Check Balance: {lowBalanceRolesCount} active {lowBalanceRolesCount === 1 ? 'role is' : 'roles are'} down to 5 or fewer Applicant ID Checks remaining.
            </p>
            <Link
              href="/dashboard/employer/membership"
              className="shrink-0 inline-flex items-center justify-center rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-bold text-amber-200 transition"
            >
              Add ID Check Pack →
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  )
}
