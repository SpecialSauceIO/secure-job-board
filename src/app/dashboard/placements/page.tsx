'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { getPlacementsDashboardData } from '@/app/dashboard/eor-actions'
import SecureMessageThread from '@/components/SecureMessageThread'

type FilterTab = 'all' | 'proposed' | 'active' | 'completed'
type ViewerRole = 'professional' | 'employer'

interface PlacementCompliance {
  assignment_status: 'pending' | 'awaiting_approval' | 'live' | 'complete' | 'denied'
  can_enter_time: boolean
  has_completed_screenings: boolean
  effective_has_completed_i9: boolean
  onboarding_url: string | null
  required_items: string[]
  completed_items: string[]
  end_reason: string | null
  ended_at: string | null
  duplicate_contractor_conflict: boolean
  client_agreement_status: 'pending' | 'sent' | 'signed'
  pass_through_billing_note: string
}

function formatTrackLabel(track?: string | null, durationMonths?: number | null): string {
  if (track === 'fixed_term_w2') {
    const mos = Number(durationMonths) || 6
    return `Fixed-Term W-2 Contract (${mos} Mos)`
  }
  if (track === 'open_ended_w2') {
    return 'Open-Ended W-2 Contract'
  }
  return 'W-2 Contract-to-Hire ($0 Conversion)'
}

function formatStatusMeta(
  status?: string | null,
  compliance?: PlacementCompliance | null,
  partnerStatusDisplay?: string | null
) {
  if (
    status === 'converted_direct' ||
    String(compliance?.end_reason || '').toLowerCase().includes('hired permanently')
  ) {
    return {
      label: 'Converted to Direct Hire ($0 Fee)',
      badgeClass:
        'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40',
      dotClass: 'bg-emerald-500',
    }
  }
  if (status === 'ended' || compliance?.assignment_status === 'complete') {
    return {
      label: 'Assignment Completed',
      badgeClass:
        'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700',
      dotClass: 'bg-slate-400',
    }
  }
  if (compliance?.assignment_status === 'denied') {
    return {
      label: 'Compliance Review Attention Needed',
      badgeClass:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-500/40',
      dotClass: 'bg-rose-500',
    }
  }

  switch (status) {
    case 'proposed':
      return {
        label: 'Offer Pending Review',
        badgeClass:
          'bg-emerald-600 text-white border-emerald-700 dark:border-emerald-500/60',
        dotClass: 'bg-amber-300 animate-pulse',
      }
    case 'accepted_pending_eor':
      if (compliance?.assignment_status === 'live' && compliance?.can_enter_time) {
        return {
          label: 'Cleared to Start & Log Hours',
          badgeClass:
            'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40',
          dotClass: 'bg-emerald-500',
        }
      }
      if (compliance?.assignment_status === 'awaiting_approval') {
        return {
          label: 'Awaiting Employer & Compliance Approval',
          badgeClass:
            'bg-amber-100 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200 border-amber-300 dark:border-amber-500/40',
          dotClass: 'bg-amber-400',
        }
      }
      return {
        label: partnerStatusDisplay
          ? partnerStatusDisplay.replace(/\bEOR\b/g, 'W-2 Payroll').trim()
          : 'Active W-2 Payroll Onboarding',
        badgeClass: 'bg-[#0077D4] text-white border-sky-500',
        dotClass: 'bg-sky-200',
      }
    case 'declined':
      return {
        label: 'Offer Declined',
        badgeClass:
          'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-500/40',
        dotClass: 'bg-rose-500',
      }
    case 'withdrawn':
      return {
        label: 'Offer Withdrawn',
        badgeClass:
          'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700',
        dotClass: 'bg-slate-400',
      }
    default:
      return {
        label: 'W-2 Engagement',
        badgeClass:
          'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700',
        dotClass: 'bg-slate-500',
      }
  }
}

function getClearanceBadge(status?: string | null, compliance?: PlacementCompliance | null) {
  if (!compliance || status === 'proposed' || status === 'declined' || status === 'withdrawn') {
    return null
  }
  if (
    status === 'converted_direct' ||
    String(compliance.end_reason || '').toLowerCase().includes('hired permanently')
  ) {
    return {
      label: 'Converted to Direct Hire ($0 Fee)',
      detail: 'Hired permanently by client — W-2 payroll engagement closed with $0 conversion fee.',
      tone: 'emerald' as const,
    }
  }
  if (status === 'ended' || compliance.assignment_status === 'complete') {
    return {
      label: 'Assignment Completed',
      detail: compliance.end_reason
        ? `Closed (${compliance.end_reason}).`
        : 'W-2 engagement completed and final timesheets closed.',
      tone: 'slate' as const,
    }
  }
  if (compliance.assignment_status === 'denied') {
    return {
      label: 'Compliance Review Attention Needed',
      detail:
        'Our W-2 compliance operations team has been notified to review underwriting, classification, or verification details.',
      tone: 'rose' as const,
    }
  }
  if (compliance.can_enter_time && compliance.assignment_status === 'live') {
    return {
      label: 'Cleared to Start & Log Hours',
      detail:
        'Form I-9, screenings, tax setup, and Employer approval are verified. Weekly time entry is unlocked.',
      tone: 'emerald' as const,
    }
  }
  return {
    label: 'Onboarding & I-9 Clearance Pending — Hours Locked Until Verified',
    detail:
      'Time entry unlocks automatically once Form I-9 verification, background screening, and required W-2 onboarding steps are complete.',
    tone: compliance.assignment_status === 'awaiting_approval' ? ('amber' as const) : ('sky' as const),
  }
}

export default function ProfessionalPlacementsPage() {
  const [records, setRecords] = useState<any[]>([])
  const [viewerRole, setViewerRole] = useState<ViewerRole>('professional')
  const [hasEmployerOrg, setHasEmployerOrg] = useState(false)
  const [requestedView, setRequestedView] = useState<ViewerRole | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  const loadPlacements = useCallback(async (viewOverride?: ViewerRole) => {
    setLoading(true)
    setErrorMsg(null)
    const res = await getPlacementsDashboardData(viewOverride)
    if (res.error) {
      setErrorMsg(res.error)
    } else {
      setViewerRole(res.viewerRole)
      setHasEmployerOrg(Boolean(res.hasEmployerOrg))
      setRecords(Array.isArray(res.data) ? res.data : [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadPlacements(requestedView)
  }, [loadPlacements, requestedView])

  const counts = useMemo(() => {
    const proposed = records.filter((r) => r.placement?.status === 'proposed').length
    const active = records.filter(
      (r) =>
        r.placement?.status === 'accepted_pending_eor' ||
        r.placement?.status === 'converted_direct'
    ).length
    const completed = records.filter(
      (r) =>
        r.placement?.status === 'ended' ||
        r.placement?.status === 'declined' ||
        r.placement?.status === 'withdrawn'
    ).length
    return { all: records.length, proposed, active, completed }
  }, [records])

  const filteredRecords = useMemo(() => {
    if (activeTab === 'proposed') {
      return records.filter((r) => r.placement?.status === 'proposed')
    }
    if (activeTab === 'active') {
      return records.filter(
        (r) =>
          r.placement?.status === 'accepted_pending_eor' ||
          r.placement?.status === 'converted_direct'
      )
    }
    if (activeTab === 'completed') {
      return records.filter(
        (r) =>
          r.placement?.status === 'ended' ||
          r.placement?.status === 'declined' ||
          r.placement?.status === 'withdrawn'
      )
    }
    return records
  }, [records, activeTab])

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-14">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider mb-2.5 ${
                viewerRole === 'employer'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-500/30 text-[#0077D4] dark:text-sky-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  viewerRole === 'employer'
                    ? 'bg-emerald-500'
                    : 'bg-[#0077D4] dark:bg-sky-400'
                }`}
              />
              {viewerRole === 'employer'
                ? 'Employer W-2 Placements & Payroll Clearance'
                : 'Protected W-2 Placements & Payroll'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {viewerRole === 'employer' ? 'W-2 Placements' : 'My Placements'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              {viewerRole === 'employer'
                ? 'Track W-2 Contract-to-Hire onboarding progress, Employer compliance approvals, Form I-9 time-entry clearance, and $0 permanent direct conversions.'
                : 'Review protected W-2 Contract-to-Hire offers, track W-2 onboarding checklists and Form I-9 clearance, and manage active engagements with $0 direct-hire conversion fees.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {hasEmployerOrg && (
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1220] p-1">
                <button
                  type="button"
                  onClick={() => setRequestedView('professional')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    viewerRole === 'professional'
                      ? 'bg-[#0077D4] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Professional
                </button>
                <button
                  type="button"
                  onClick={() => setRequestedView('employer')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    viewerRole === 'employer'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Employer
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => loadPlacements(requestedView)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Refresh Status
            </button>
            <Link
              href={
                viewerRole === 'employer'
                  ? '/dashboard/employer/roles'
                  : '/dashboard/profile'
              }
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                viewerRole === 'employer'
                  ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-[#0077D4] dark:text-sky-300'
              }`}
            >
              {viewerRole === 'employer' ? 'Manage Roles →' : 'Profile & Preferences →'}
            </Link>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0b1220] hover:border-sky-400 dark:hover:border-sky-500/50 p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Engagements
            </p>
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{counts.all}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('proposed')}
            className="text-left rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/35 hover:border-emerald-400 dark:hover:border-emerald-400/60 p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              Pending Offers
            </p>
            <p className="text-2xl font-extrabold text-emerald-950 dark:text-emerald-200 mt-1">{counts.proposed}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className="text-left rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-950/35 hover:border-sky-400 dark:hover:border-sky-400/60 p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
              Active / Converted
            </p>
            <p className="text-2xl font-extrabold text-sky-950 dark:text-sky-200 mt-1">{counts.active}</p>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0b1220] hover:border-sky-400 dark:hover:border-sky-500/50 p-3.5 transition-colors cursor-pointer"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Past / Closed
            </p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-slate-200 mt-1">{counts.completed}</p>
          </button>
        </div>
      </div>

      {/* Employer Billing & Pass-Through Transparency Banner (Employer View Only) */}
      {viewerRole === 'employer' && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 dark:bg-[#0b1220] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Built-In W-2 Payroll Billing Transparency
            </p>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              The required <strong className="text-slate-900 dark:text-white">pre-start background check</strong> is billed at cost (typically $6.75 to $12.39, depending on state and screening package), and any applicable{' '}
              <strong className="text-slate-900 dark:text-white">statutory municipal surcharges</strong> also pass through at cost on your Employer payroll invoice with{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">$0 SpecialSauce markup</strong> and{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">$0 permanent conversion fees</strong>.
            </p>
          </div>
          <Link
            href="/dashboard/w2-hiring"
            className="shrink-0 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 transition-colors"
          >
            W-2 Hiring Guide →
          </Link>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { key: 'all', label: `All (${counts.all})` },
          { key: 'proposed', label: `Offers Pending (${counts.proposed})` },
          { key: 'active', label: `Active & Direct (${counts.active})` },
          { key: 'completed', label: `Past / Closed (${counts.completed})` },
        ] as { key: FilterTab; label: string }[]).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
              activeTab === tab.key
                ? 'bg-slate-900 dark:bg-[#0077D4] text-white border-slate-900 dark:border-sky-500 shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-bold text-rose-900 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
          <p className="text-sm font-bold text-slate-600 dark:text-slate-400">
            Loading W-2 placements &amp; onboarding status...
          </p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
            <svg
              className="w-6 h-6 text-slate-600 dark:text-slate-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.75"
                d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {records.length === 0
                ? 'No W-2 Placements Yet'
                : 'No Placements Match This Filter'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl mx-auto">
              {viewerRole === 'employer'
                ? 'When you extend a Protected W-2 Contract-to-Hire or W-2 Contract offer inside a Secure Thread, live onboarding progress, compliance approval status, and time-entry clearance appear right here.'
                : 'When a Verified Employer extends a protected W-2 Contract-to-Hire or W-2 Contract offer inside your conversation thread, your pay rate, start date, onboarding checklist, and clearance status appear right here.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {viewerRole === 'employer' ? (
              <>
                <Link
                  href="/dashboard/employer/roles"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition-colors"
                >
                  Open Manage Roles →
                </Link>
                <Link
                  href="/dashboard/employer/organization"
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold transition-colors"
                >
                  Configure W-2 Payroll Defaults →
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/dashboard/invitations"
                  className="px-4 py-2 rounded-xl bg-[#0077D4] hover:bg-sky-600 text-white text-xs font-extrabold transition-colors"
                >
                  Check Professional Invitations →
                </Link>
                <Link
                  href="/dashboard/roles"
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold transition-colors"
                >
                  Browse Protected Roles →
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredRecords.map((item) => {
            const p = item.placement || {}
            const c: PlacementCompliance | null = item.compliance || null
            const statusMeta = formatStatusMeta(
              p.status,
              c,
              p.eor_placement_status_display
            )
            const clearance = getClearanceBadge(p.status, c)
            const trackLabel = formatTrackLabel(p.contract_track, p.duration_months)
            const payRate = Number(p.hourly_pay_rate || 0)
            const billRate = Number(p.employer_bill_rate || 0)
            const weeklyHours = Number(p.weekly_hours || 40)
            const estWeeklyGross = Math.round(payRate * weeklyHours * 100) / 100
            const estWeeklyBill = Math.round(billRate * weeklyHours * 100) / 100
            const isExpanded = Boolean(expandedIds[item.id])

            const requiredCount = c?.required_items?.length || 0
            const completedCount = c?.completed_items?.length || 0
            const showComplianceStrip =
              p.status === 'accepted_pending_eor' ||
              p.status === 'converted_direct' ||
              p.status === 'ended'

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
              >
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Card Top Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          {trackLabel}
                        </span>
                        {p.eor_packet_id && (
                          <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-500/30 text-[11px] font-mono font-extrabold text-[#0077D4] dark:text-sky-300">
                            Packet {p.eor_packet_id}
                          </span>
                        )}
                        {item.has_unread && (
                          <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 text-[11px] font-extrabold text-amber-950 dark:text-amber-200">
                            Unread Message
                          </span>
                        )}
                      </div>
                      <h2 className="text-xl font-extrabold text-slate-900 dark:text-white pt-1">
                        {item.job_title}
                      </h2>
                      <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
                        {viewerRole === 'employer'
                          ? `${item.professional_full_name} • ${item.employer_name}`
                          : `${item.employer_name}${item.employer_domain ? ` (${item.employer_domain})` : ''}`}{' '}
                        • Ref {item.reference_id}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start">
                      {c?.onboarding_url && p.status === 'accepted_pending_eor' && (
                        <a
                          href={c.onboarding_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs font-extrabold transition-colors"
                        >
                          Complete W-2 Onboarding ↗
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleExpanded(item.id)}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-sky-400 dark:hover:border-sky-500/50 text-xs font-extrabold text-slate-900 dark:text-white transition-colors cursor-pointer"
                      >
                        {isExpanded
                          ? 'Hide Offer & Thread'
                          : p.status === 'proposed'
                          ? 'Review & Accept Offer →'
                          : 'Open Placement & Thread →'}
                      </button>
                    </div>
                  </div>

                  {/* Live Clearance, Compliance Approval & Onboarding Progress Panel */}
                  {showComplianceStrip && c && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0b1220] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {clearance && (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                                clearance.tone === 'emerald'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40'
                                  : clearance.tone === 'amber'
                                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200 border-amber-300 dark:border-amber-500/40'
                                  : clearance.tone === 'rose'
                                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-500/40'
                                  : clearance.tone === 'sky'
                                  ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0077D4] dark:text-sky-200 border-sky-200 dark:border-sky-500/40'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {clearance.label}
                            </span>
                          )}
                          {viewerRole === 'employer' && p.status === 'accepted_pending_eor' && (
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                c.client_agreement_status === 'signed'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-500/30'
                              }`}
                            >
                              {c.client_agreement_status === 'signed'
                                ? '3-Party Payroll Agreement Signed'
                                : '3-Party Payroll Agreement Pending Signature'}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {requiredCount > 0
                            ? `W-2 Checklist: ${completedCount}/${requiredCount} items completed`
                            : 'W-4, Direct Deposit, I-9, & Background Check'}
                        </span>
                      </div>

                      {clearance && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {clearance.detail}
                        </p>
                      )}

                      {/* awaiting_approval plain-English explanation */}
                      {p.status === 'accepted_pending_eor' &&
                        c.assignment_status === 'awaiting_approval' && (
                          <div className="rounded-lg border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                            <strong>Awaiting Employer &amp; Compliance Approval:</strong> Routine Employer
                            verification, 3-party payroll agreement signature, or Workers&apos; Comp code
                            review is in progress. This is a standard step and does not block W-2
                            onboarding paperwork.
                          </div>
                        )}

                      {/* Duplicate-contractor manual partner migration notice */}
                      {c.duplicate_contractor_conflict && p.status === 'accepted_pending_eor' && (
                        <div className="rounded-lg border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                          <strong>Payroll Profile Linking In Progress:</strong> Our Operations team is
                          linking this Professional&apos;s existing W-2 payroll account so no onboarding data is
                          duplicated.
                        </div>
                      )}

                      {/* Granular W-4, Direct Deposit, I-9 & Background Check Checklist Pills */}
                      {p.status === 'accepted_pending_eor' && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                          <span
                            className={`px-2.5 py-1 rounded-md border font-bold ${
                              c.effective_has_completed_i9
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {c.effective_has_completed_i9 ? '✓ Form I-9 Verified' : '○ Form I-9 Pending'}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-md border font-bold ${
                              c.has_completed_screenings
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {c.has_completed_screenings
                              ? '✓ Background Check Cleared'
                              : '○ Background Check Pending'}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-md border font-bold ${
                              c.can_enter_time
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                                : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-500/30 text-[#0077D4] dark:text-sky-300'
                            }`}
                          >
                            {c.can_enter_time
                              ? '✓ W-4 & Direct Deposit Ready (Time Entry Unlocked)'
                              : '○ W-4 & Direct Deposit Verification Pending'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Terms Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1220] p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {viewerRole === 'employer' ? 'All-In Employer Bill Rate' : 'Gross W-2 Pay Rate'}
                      </p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                        {viewerRole === 'employer' && billRate > 0
                          ? `$${billRate.toFixed(2)}/hr`
                          : `$${payRate.toFixed(2)}/hr`}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {viewerRole === 'employer' && billRate > 0
                          ? `Pro Pay $${payRate.toFixed(2)}/hr • ~$${estWeeklyBill.toLocaleString()}/wk`
                          : `~$${estWeeklyGross.toLocaleString()}/wk (${weeklyHours} hrs/wk)`}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1220] p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Target Start &amp; State
                      </p>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                        {p.target_start_date || 'TBD'}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Work State: {p.work_state || 'US'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1220] p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Direct Conversion Fee
                      </p>
                      <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        ${Number(p.conversion_fee_usd || 0).toLocaleString()}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Zero agency buyout penalty
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b1220] p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Onboarding &amp; Equipment
                      </p>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5 line-clamp-2">
                        {c?.can_enter_time && c?.assignment_status === 'live'
                          ? 'Cleared to Start & Log Hours'
                          : p.eor_associate_onboarded
                          ? 'W-2 Payroll Onboarded'
                          : p.eor_packet_id
                          ? `Packet Active (${p.eor_packet_id})`
                          : 'Awaiting Offer Acceptance'}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate">
                        {(p.equipment_policy || 'Standard Equipment Policy').replace(
                          'Request EOR Managed Laptop Add-On',
                          'Request Managed Laptop Add-On'
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Employer Pass-Through Cost Transparency Note (Employer view only) */}
                  {viewerRole === 'employer' && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0b1220] px-4 py-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-900 dark:text-slate-200">
                        Pass-Through Compliance Billing:
                      </strong>{' '}
                      The required pre-start background check is billed at cost (typically $6.75
                      to $12.39, depending on state and screening package), and any applicable
                      statutory municipal surcharges also pass through at cost on the Employer
                      payroll invoice with $0 SpecialSauce markup and $0 permanent conversion fees.
                    </div>
                  )}

                  {/* Additional W-2 Metadata Bar */}
                  {(p.supervisor_name || p.timecard_approver_name || p.scope_note) && (
                    <div className="rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/50 dark:bg-sky-950/30 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                      <div className="flex flex-wrap gap-x-5 gap-y-1">
                        {p.supervisor_name && (
                          <span>
                            <strong className="text-slate-900 dark:text-white">Supervisor:</strong>{' '}
                            {p.supervisor_name}
                          </span>
                        )}
                        {p.timecard_approver_name && (
                          <span>
                            <strong className="text-slate-900 dark:text-white">
                              Timecard Approver:
                            </strong>{' '}
                            {p.timecard_approver_name}
                          </span>
                        )}
                        {(p.require_background_check || p.require_drug_screening) && (
                          <span>
                            <strong className="text-slate-900 dark:text-white">Screenings:</strong>{' '}
                            {[
                              p.require_background_check ? 'Background Check' : null,
                              p.require_drug_screening ? 'Drug Screening' : null,
                            ]
                              .filter(Boolean)
                              .join(' + ')}
                          </span>
                        )}
                      </div>
                      {p.scope_note && (
                        <p className="text-slate-700 dark:text-slate-300 pt-0.5">
                          <strong className="text-slate-900 dark:text-white">
                            Engagement Scope:
                          </strong>{' '}
                          {p.scope_note}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Expandable Live Placement & Message Thread */}
                  {isExpanded && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                      <SecureMessageThread
                        applicationId={item.id}
                        referenceId={item.reference_id}
                        viewerRole={viewerRole}
                        initialMessages={item.messages}
                        initialVaultReleased={item.vault_released}
                        employerName={item.employer_name}
                        employerDomain={item.employer_domain}
                        candidateFullName={item.professional_full_name}
                        candidateEmail={item.professional_email}
                        employerEmail={item.employer_email}
                        initialTrialToHire={item.placement}
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
