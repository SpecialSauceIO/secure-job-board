'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SubmitButton } from '@/components/SubmitButton'
import { purchaseEmployerRolePass } from '@/app/dashboard/actions'
import {
  EXTRA_PROTECTED_ROLE_SLOT,
  ProtectedRolePassId,
  RolePassInventory,
} from '@/lib/sponsored-verification'
import {
  STANDARD_INDUSTRY_VERTICALS,
  normalizeIndustryVertical,
} from '@/constants/industries'

type EmployerJobSortOption =
  | 'closing_soon'
  | 'newest'
  | 'applicants_high'
  | 'pay_high'
  | 'pay_low'
  | 'status_active'

const EMPLOYMENT_TYPES = [
  'Full-Time (W-2)',
  'Contract-to-Hire',
  'Contract (W-2 Fixed-Term)',
  'Contract (W-2 Open-Ended)',
  'Contract (1099 / Corp-to-Corp)',
  'Part-Time',
  'Seasonal / Temporary',
]

export interface ActiveW2EngagementSummary {
  applicationId: string
  professionalLabel: string
  status: string
  contractTrack: string
  durationMonths: number | null
  extensionCount: number
  hourlyPayRate: number
  employerBillRate: number
  targetStartDate: string
  equipmentPolicy: string
  equipmentReturnStatus: string
}

export interface EnrichedEmployerJobRow {
  id: string
  title: string
  work_model: string
  created_at: string
  is_active: boolean
  salary_min: number | null
  salary_max: number | null
  pay_type: 'annual' | 'hourly'
  formattedPay: string
  annualizedMaxPay: number
  annualizedMinPay: number
  location: string
  employmentType: string
  industry: string
  applicantCount: number
  unactionedApplicantCount: number
  renewalCount: number
  maxRenewals: number
  inRenewalWindow: boolean
  daysRemaining: number
  isExpired: boolean
  expiresAtIso: string
  renewedAtIso: string | null
  skillsString: string
  isPracticeDraft?: boolean
  eorContractTrack?: string
  eorDurationMonths?: number
  equipmentPolicy?: string
  equipmentNotes?: string
  w2Engagements?: ActiveW2EngagementSummary[]
  openingsCount?: number
  filledCount?: number
  remainingOpenings?: number
  activeSlotsUsed?: number
  sponsoredCap?: number
  sponsoredUsed?: number
  rolePassTier?: string
}

export default function EmployerJobsTableClient({
  jobs,
  activeJobsCount,
  maxActiveJobs,
  slotsFull,
  isPracticeMode = false,
  rolePasses,
  toggleOrRenewJobStatus,
  manageActiveW2Engagement,
}: {
  jobs: EnrichedEmployerJobRow[]
  activeJobsCount: number
  maxActiveJobs: number
  slotsFull: boolean
  isPracticeMode?: boolean
  rolePasses?: RolePassInventory
  toggleOrRenewJobStatus: (formData: FormData) => Promise<void>
  manageActiveW2Engagement?: (formData: FormData) => Promise<void>
}) {
  const router = useRouter()
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'placed' | 'closed'
  >('all')
  const [industryFilter, setIndustryFilter] = useState<string>('all')
  const [employmentTypeFilter, setEmploymentTypeFilter] =
    useState<string>('all')
  const [sortBy, setSortBy] = useState<EmployerJobSortOption>('closing_soon')
  const [searchQuery, setSearchQuery] = useState('')
  const [pendingContractConfirm, setPendingContractConfirm] = useState<{
    jobTitle: string
    eng: ActiveW2EngagementSummary
    action: 'extend_90d' | 'convert_direct' | 'wrap_up_assignment' | 'mark_gear_returned' | 'request_gear_return' | 'reopen_assignment'
  } | null>(null)
  const [confirmIntentChecked, setConfirmIntentChecked] = useState(false)
  const [pendingRoleDelete, setPendingRoleDelete] = useState<EnrichedEmployerJobRow | null>(null)
  const [confirmRoleDeleteChecked, setConfirmRoleDeleteChecked] = useState(false)
  const [pendingFoundingClose, setPendingFoundingClose] = useState<EnrichedEmployerJobRow | null>(null)
  const [confirmFoundingCloseChecked, setConfirmFoundingCloseChecked] = useState(false)
  const [pendingDraftPublish, setPendingDraftPublish] = useState<EnrichedEmployerJobRow | null>(null)
  const [buyingPassId, setBuyingPassId] = useState<string | null>(null)
  const [passNotice, setPassNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const effectivePasses: RolePassInventory = rolePasses || {
    extraRoleSlots: 0,
    role_25: 0,
    role_50: 0,
    role_100: 0,
    totalPasses: 0,
    firstRoleGranted: false,
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const billingStatus = params.get('billing')
    const passParam = params.get('pass') as ProtectedRolePassId | 'extra_role_slot' | null
    const sessionIdParam = params.get('session_id')
    if (
      billingStatus === 'role_pass_success' &&
      sessionIdParam &&
      passParam &&
      ['extra_role_slot', 'role_25', 'role_50', 'role_100'].includes(passParam)
    ) {
      window.history.replaceState({}, '', '/dashboard/employer/roles')
      purchaseEmployerRolePass(passParam, sessionIdParam).then((res) => {
        if (res?.error) {
          setPassNotice({ type: 'error', text: res.error })
        } else {
          setPassNotice({
            type: 'success',
            text: res?.message || `✓ Added 1 ${EXTRA_PROTECTED_ROLE_SLOT.shortLabel} to your overflow bank.`,
          })
          router.refresh()
        }
      })
    } else if (billingStatus === 'cancelled') {
      window.history.replaceState({}, '', '/dashboard/employer/roles')
    }
  }, [router])

  const openDraftPublishModal = (job: EnrichedEmployerJobRow) => {
    setPendingDraftPublish(job)
  }

  const handleBuyExtraSlotFromJobs = async () => {
    setBuyingPassId(EXTRA_PROTECTED_ROLE_SLOT.id)
    setPassNotice(null)
    try {
      const res = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: EXTRA_PROTECTED_ROLE_SLOT.id, returnTo: 'manage_jobs' }),
      })
      const data = await res.json()
      if (!res.ok || data?.error) {
        setPassNotice({ type: 'error', text: data?.error || 'Could not start Extra Protected Role Slot checkout.' })
        setBuyingPassId(null)
        return
      }
      if (data?.url) {
        window.location.href = data.url
        return
      }
    } catch (err: any) {
      setPassNotice({ type: 'error', text: err?.message || 'Network error launching checkout.' })
    }
    setBuyingPassId(null)
  }

  const getRoleDeleteBlockReason = (job: EnrichedEmployerJobRow): string | null => {
    if ((job.w2Engagements || []).some((e) => e.status === 'accepted_pending_eor')) {
      return 'Wrap up or convert the active W-2 assignment before deleting this role.'
    }
    if ((job.w2Engagements || []).some((e) => e.equipmentReturnStatus === 'return_requested')) {
      return 'Confirm hardware return before deleting this role.'
    }
    if (job.unactionedApplicantCount > 0) {
      return 'Reply to or decline waiting applicants before deleting this role.'
    }
    return null
  }

  const openRoleDeleteConfirm = (job: EnrichedEmployerJobRow) => {
    setConfirmRoleDeleteChecked(false)
    setPendingRoleDelete(job)
  }

  const openFoundingCloseConfirm = (job: EnrichedEmployerJobRow) => {
    setConfirmFoundingCloseChecked(false)
    setPendingFoundingClose(job)
  }

  const openContractConfirm = (
    jobTitle: string,
    eng: ActiveW2EngagementSummary,
    action: 'extend_90d' | 'convert_direct' | 'wrap_up_assignment' | 'mark_gear_returned' | 'request_gear_return' | 'reopen_assignment'
  ) => {
    setConfirmIntentChecked(false)
    setPendingContractConfirm({ jobTitle, eng, action })
  }

  const getSeatsTotal = (j: EnrichedEmployerJobRow) => Math.max(1, Number(j.openingsCount) || 1)
  const getSeatsFilled = (j: EnrichedEmployerJobRow) => Math.max(0, Number(j.filledCount) || 0)
  const getSeatsRemaining = (j: EnrichedEmployerJobRow) =>
    j.remainingOpenings !== undefined
      ? Math.max(0, Number(j.remainingOpenings))
      : Math.max(0, getSeatsTotal(j) - getSeatsFilled(j))
  const remainingPlanSlots = Math.max(0, maxActiveJobs - activeJobsCount)
  const totalAvailableCapacity = remainingPlanSlots + effectivePasses.totalPasses
  void slotsFull

  const hasAnyPlacement = (j: EnrichedEmployerJobRow) =>
    getSeatsFilled(j) > 0 ||
    Boolean(
      j.w2Engagements?.some(
        (e) => e.status === 'accepted_pending_eor' || e.status === 'converted_direct'
      )
    )
  const isJobPlaced = (j: EnrichedEmployerJobRow) =>
    hasAnyPlacement(j) && (!j.is_active || getSeatsRemaining(j) === 0)
  const isJobConvertedDirect = (j: EnrichedEmployerJobRow) =>
    getSeatsRemaining(j) === 0 &&
    (Boolean(j.w2Engagements?.some((e) => e.status === 'converted_direct')) ||
      (getSeatsFilled(j) > 0 && !j.w2Engagements?.some((e) => e.status === 'accepted_pending_eor')))

  const activeCount = useMemo(
    () => jobs.filter((j) => j.is_active && !isJobPlaced(j)).length,
    [jobs]
  )
  const placedCount = useMemo(
    () => jobs.filter((j) => isJobPlaced(j)).length,
    [jobs]
  )
  const closedCount = useMemo(
    () => jobs.filter((j) => !j.is_active && !isJobPlaced(j)).length,
    [jobs]
  )

  const filteredAndSortedJobs = useMemo(() => {
    const filtered = jobs.filter((job) => {
      const placed = isJobPlaced(job)
      if (statusFilter === 'active' && (!job.is_active || placed)) return false
      if (statusFilter === 'placed' && !placed) return false
      if (statusFilter === 'closed' && (job.is_active || placed)) return false

      if (industryFilter !== 'all') {
        const normInd = job.industry
          ? normalizeIndustryVertical(job.industry)
          : ''
        if (normInd.toLowerCase() !== industryFilter.toLowerCase()) {
          return false
        }
      }

      if (employmentTypeFilter !== 'all') {
        if (
          !job.employmentType
            .toLowerCase()
            .includes(employmentTypeFilter.toLowerCase())
        ) {
          return false
        }
      }

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim()
        const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const shortWordRx =
          q.length <= 3
            ? new RegExp(`(^|[^a-z0-9])${escapedQ}([^a-z0-9]|$)`, 'i')
            : null
        const matchesText = (val: string) => {
          const str = String(val || '').toLowerCase()
          if (!str) return false
          return shortWordRx ? shortWordRx.test(str) : str.includes(q)
        }
        const titleMatch = matchesText(job.title)
        const locMatch = matchesText(job.location)
        const indMatch = matchesText(job.industry)
        const empMatch = matchesText(job.employmentType)
        const skillMatch = matchesText(job.skillsString)
        if (!titleMatch && !locMatch && !indMatch && !empMatch && !skillMatch) {
          return false
        }
      }

      return true
    })

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'closing_soon': {
          if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
          if (a.is_active && b.is_active) {
            return a.daysRemaining - b.daysRemaining
          }
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        }
        case 'newest': {
          const aTime = new Date(a.renewedAtIso || a.created_at).getTime()
          const bTime = new Date(b.renewedAtIso || b.created_at).getTime()
          return bTime - aTime
        }
        case 'applicants_high':
          return b.applicantCount - a.applicantCount
        case 'pay_high':
          return b.annualizedMaxPay - a.annualizedMaxPay
        case 'pay_low': {
          const aMin = a.annualizedMinPay || Number.MAX_SAFE_INTEGER
          const bMin = b.annualizedMinPay || Number.MAX_SAFE_INTEGER
          return aMin - bMin
        }
        case 'status_active': {
          if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        }
        default:
          return 0
      }
    })
  }, [
    jobs,
    statusFilter,
    industryFilter,
    employmentTypeFilter,
    sortBy,
    searchQuery,
  ])

  return (
    <div className="space-y-5">
      {passNotice && (
        <div
          className={`p-4 rounded-2xl text-xs font-extrabold border ${
            passNotice.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-500/40'
              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-500/40'
          }`}
        >
          {passNotice.text}
        </div>
      )}

      {!isPracticeMode && (
        <div className="bg-slate-900 dark:bg-[#0b1220] text-white px-4 py-3.5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-emerald-400 uppercase tracking-wider">
              🛡️ Active Protected Role Capacity:
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 font-bold text-slate-200">
              Plan Slots: {Math.min(activeJobsCount, maxActiveJobs)} / {maxActiveJobs} Active
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 font-bold text-sky-300">
              Extra Role Slots Banked: {effectivePasses.totalPasses}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={buyingPassId !== null}
              onClick={handleBuyExtraSlotFromJobs}
              className="px-3 py-1.5 rounded-lg bg-[#0077D4] hover:bg-sky-600 text-white font-extrabold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
            >
              {buyingPassId ? 'Opening Checkout...' : '+ Add Extra Role Slot ($199)'}
            </button>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-900 dark:bg-[#0077D4] text-white shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
              }`}
            >
              All Roles ({jobs.length})
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('active')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-slate-900 dark:bg-[#0077D4] text-white shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
              }`}
            >
              Active Hiring ({activeCount})
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('placed')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'placed'
                  ? 'bg-[#0077D4] text-white shadow-2xs'
                  : 'bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-500/30'
              }`}
            >
              Filled / Placed ({placedCount})
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('closed')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                statusFilter === 'closed'
                  ? 'bg-slate-900 dark:bg-[#0077D4] text-white shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
              }`}
            >
              Closed / Expired ({closedCount})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1 min-w-0">
              <svg
                className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search roles by title, US metro, skill, or certification..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none"
              />
            </div>
            {(statusFilter !== 'all' ||
              industryFilter !== 'all' ||
              employmentTypeFilter !== 'all' ||
              searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setIndustryFilter('all')
                  setEmploymentTypeFilter('all')
                  setSearchQuery('')
                }}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-3 flex items-center gap-2">
            <label
              htmlFor="manage-jobs-industry"
              className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
            >
              Industry:
            </label>
            <select
              id="manage-jobs-industry"
              value={industryFilter}
              onChange={(e) => setIndustryFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none cursor-pointer"
            >
              <option value="all">All Industries</option>
              {STANDARD_INDUSTRY_VERTICALS.map((vertical) => (
                <option key={vertical} value={vertical}>
                  {vertical}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label
              htmlFor="manage-jobs-emp-type"
              className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
            >
              Type:
            </label>
            <select
              id="manage-jobs-emp-type"
              value={employmentTypeFilter}
              onChange={(e) => setEmploymentTypeFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none cursor-pointer"
            >
              <option value="all">All Employment Types</option>
              {EMPLOYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 flex items-center gap-2">
            <label
              htmlFor="manage-jobs-sort"
              className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
            >
              Sort:
            </label>
            <select
              id="manage-jobs-sort"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as EmployerJobSortOption)
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950 focus:border-sky-500 focus:outline-none cursor-pointer"
            >
              <option value="closing_soon">
                Closing Soonest (30-Day Countdown)
              </option>
              <option value="newest">Newest Posted / Renewed First</option>
              <option value="applicants_high">Most Applicants First</option>
              <option value="pay_high">
                Highest Compensation ($/yr &amp; $/hr)
              </option>
              <option value="pay_low">Lowest Compensation First</option>
              <option value="status_active">Active Status First</option>
            </select>
          </div>

          <div className="md:col-span-1 text-right whitespace-nowrap">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Showing{' '}
              <strong className="text-slate-900 dark:text-white">
                {filteredAndSortedJobs.length}
              </strong>{' '}
              of {jobs.length}
            </span>
          </div>
        </div>
      </div>

      {/* Protected Roles Table or Empty Filter State */}
      {filteredAndSortedJobs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center shadow-sm">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-2">
            No Protected Roles match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all')
              setIndustryFilter('all')
              setEmploymentTypeFilter('all')
              setSearchQuery('')
            }}
            className="px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 text-[#0077D4] dark:text-sky-300 text-xs font-extrabold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer"
          >
            Reset Filters →
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Mobile Stacked Cards */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filteredAndSortedJobs.map((job) => {
              const isExpiringSoon =
                job.is_active && !job.isExpired && job.daysRemaining <= 7
              return (
                <div key={job.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-extrabold text-slate-900 dark:text-white text-sm leading-snug">
                      {job.title}
                    </p>
                    <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 text-xs font-black shrink-0">
                      {job.formattedPay}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {job.industry && (
                      <span className="font-bold text-slate-700 dark:text-slate-200">{job.industry}</span>
                    )}
                    <span className="font-semibold text-slate-700 dark:text-slate-200 capitalize">
                      • {job.work_model}
                    </span>
                    {job.employmentType && <span>• {job.employmentType}</span>}
                    {job.location && <span>• {job.location}</span>}
                  </div>

                  {(!job.isPracticeDraft || getSeatsTotal(job) > 1 || getSeatsFilled(job) > 0 || (job.eorContractTrack && job.eorContractTrack !== 'none') || (job.equipmentPolicy && job.equipmentPolicy !== 'No Equipment Needed / Not Applicable')) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!job.isPracticeDraft && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            (job.sponsoredUsed ?? 0) >= (job.sponsoredCap ?? 25)
                              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          🎟️ Sponsored Bridge IDs: {job.sponsoredUsed ?? 0}/{job.sponsoredCap ?? 25} • Ecosystem Pros: Unlimited ($0)
                        </span>
                      )}
                      {(getSeatsTotal(job) > 1 || getSeatsFilled(job) > 0) && (
                        <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${getSeatsRemaining(job) === 0 ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-300' : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'}`}>
                          👥 {getSeatsFilled(job)}/{getSeatsTotal(job)} Filled{getSeatsTotal(job) > 1 && getSeatsRemaining(job) > 0 ? ` • ${getSeatsRemaining(job)} Open` : ''}
                        </span>
                      )}
                      {job.eorContractTrack && job.eorContractTrack !== 'none' && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                          🛡️{' '}
                          {job.eorContractTrack === 'fixed_term_w2'
                            ? `${job.eorDurationMonths || 6}-Mo Fixed-Term W-2`
                            : job.eorContractTrack === 'open_ended_w2'
                            ? 'Open-Ended W-2 Contract'
                            : job.eorDurationMonths
                            ? `${job.eorDurationMonths}-Mo W-2 Contract-to-Hire ($0 Conversion)`
                            : 'W-2 Contract-to-Hire ($0 Conversion)'}
                        </span>
                      )}
                      {job.equipmentPolicy && job.equipmentPolicy !== 'No Equipment Needed / Not Applicable' && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          💻 {job.equipmentPolicy.replace(' (Laptop / Security Key)', '').replace(' (Virtual Desktop & Passkey Only)', '').replace('Request EOR Managed Laptop Add-On', 'Request Managed Laptop Add-On')}
                        </span>
                      )}
                    </div>
                  )}

                  {job.eorContractTrack && job.eorContractTrack !== 'none' && (!job.w2Engagements || job.w2Engagements.length === 0) && (
                    <div className="rounded-lg border border-sky-200/80 dark:border-sky-500/30 bg-sky-50/40 dark:bg-sky-950/30 px-2.5 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        <strong className="text-sky-900 dark:text-sky-200">W-2 Lifecycle Controls:</strong> Unlocks on active W-2 offer
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 dark:text-slate-500">Extend Term</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 dark:text-slate-500">Convert ($0)</span>
                        <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 dark:text-slate-500">Wrap Up</span>
                      </div>
                    </div>
                  )}

                  {manageActiveW2Engagement && Array.isArray(job.w2Engagements) && job.w2Engagements.length > 0 && (
                    <div className="space-y-2">
                      {job.w2Engagements.map((eng) => (
                        <div key={eng.applicationId} className="rounded-lg border border-sky-200 dark:border-sky-500/30 bg-sky-50/50 dark:bg-sky-950/30 px-2.5 py-2 text-xs space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-extrabold text-sky-950 dark:text-white">{eng.professionalLabel}</span>
                            <span className="rounded bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-500/30 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                              {eng.status === 'proposed' ? 'Offer Pending Review' : eng.status === 'converted_direct' ? 'Converted Direct ($0 Fee)' : eng.status === 'ended' ? 'Assignment Wrapped Up' : `Active W-2${eng.extensionCount > 0 ? ` (+${eng.extensionCount * Math.max(1, Number(eng.durationMonths) || 3)}mo Ext)` : ''}`}
                            </span>
                          </div>
                          {eng.status === 'accepted_pending_eor' && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button type="button" onClick={() => openContractConfirm(job.title, eng, 'extend_90d')} className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-500/40 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 cursor-pointer">Extend +{Math.max(1, Number(eng.durationMonths) || 3)}mo</button>
                              <button type="button" onClick={() => openContractConfirm(job.title, eng, 'convert_direct')} className="px-2 py-1 rounded bg-emerald-600 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer">Convert Direct ($0)</button>
                              <button type="button" onClick={() => openContractConfirm(job.title, eng, 'wrap_up_assignment')} className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer">Wrap Up</button>
                            </div>
                          )}
                          {(eng.status === 'converted_direct' || eng.status === 'ended' || eng.equipmentReturnStatus === 'return_requested' || eng.equipmentReturnStatus === 'returned') && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {eng.equipmentReturnStatus === 'return_requested' && (
                                <span className="rounded bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 dark:text-amber-200">📦 Hardware Return Pending</span>
                              )}
                              {eng.equipmentReturnStatus === 'returned' && (
                                <span className="rounded bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">✓ Hardware Returned</span>
                              )}
                              {eng.status === 'converted_direct' && (
                                <button type="button" onClick={() => openContractConfirm(job.title, eng, 'wrap_up_assignment')} className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer">Wrap Up</button>
                              )}
                              {eng.equipmentReturnStatus === 'return_requested' && (
                                <button type="button" onClick={() => openContractConfirm(job.title, eng, 'mark_gear_returned')} className="px-2 py-1 rounded bg-amber-600 text-[11px] font-bold text-white hover:bg-amber-500 cursor-pointer">Confirm Gear Returned</button>
                              )}
                              {eng.status === 'ended' && eng.equipmentReturnStatus !== 'return_requested' && eng.equipmentReturnStatus !== 'returned' && (
                                <button type="button" onClick={() => openContractConfirm(job.title, eng, 'request_gear_return')} className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer">Request Gear Return</button>
                              )}
                              {eng.status === 'ended' && (
                                <button type="button" onClick={() => openContractConfirm(job.title, eng, 'reopen_assignment')} className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-500/40 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 cursor-pointer">Reopen W-2</button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <div className="flex flex-col gap-0.5">
                      {isJobPlaced(job) ? (
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0077D4] dark:text-sky-400">
                          <span className="w-2 h-2 rounded-full bg-[#0077D4] dark:bg-sky-400"></span>
                          {isJobConvertedDirect(job) ? 'Filled • Direct Hire' : 'Active Placement'}
                        </span>
                      ) : job.is_active ? (
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-400">
                          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                          Active ({job.daysRemaining}d left)
                        </span>
                      ) : job.isPracticeDraft ? (
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0077D4] dark:text-sky-400">
                          <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                          Practice Draft
                        </span>
                      ) : job.isExpired ? (
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-700 dark:text-amber-400">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          Expired (30d Limit)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-500 dark:text-slate-400">
                          <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></span>
                          Closed
                        </span>
                      )}
                      {job.is_active && (
                        <span className={`text-[11px] font-semibold ${isExpiringSoon ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                          Closes {new Date(job.expiresAtIso).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <Link
                      href="/dashboard/employer/applications"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 hover:border-sky-400 dark:hover:border-sky-500/50 transition-colors"
                    >
                      <span className="font-extrabold">{job.applicantCount}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {job.applicantCount === 1 ? 'applicant' : 'applicants'}
                      </span>
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2 pt-1">
                    <Link
                      href={`/dashboard/employer/roles/${job.id}/edit`}
                      className="px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-center"
                    >
                      Edit Role
                    </Link>

                    {job.is_active && (
                      job.renewalCount >= job.maxRenewals ? (
                        <span
                          title="Maximum of 2 consecutive renewals (90 days total) reached for this Protected Role."
                          className="w-full px-3 py-2 text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-center select-none cursor-not-allowed"
                        >
                          🔒 Max 2 Renewals Used
                        </span>
                      ) : job.unactionedApplicantCount > 0 ? (
                        <Link
                          href="/dashboard/employer/applications"
                          title="Please message or decline waiting applicants on this role before renewing."
                          className="w-full px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/30 rounded-xl text-center"
                        >
                          ⚡ Reply to {job.unactionedApplicantCount} Applicant{job.unactionedApplicantCount === 1 ? '' : 's'} to Renew
                        </Link>
                      ) : !job.inRenewalWindow ? (
                        <span
                          title={`Renewals open during the final 5 days of a Protected Role (Days 25–30). Opens in ${job.daysRemaining - 5} day(s).`}
                          className="w-full px-3 py-2 text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-center select-none cursor-not-allowed"
                        >
                          🔒 Renews at ≤5d ({job.renewalCount}/{job.maxRenewals})
                        </span>
                      ) : (
                        <form action={toggleOrRenewJobStatus} className="w-full">
                          <input type="hidden" name="job_id" value={job.id} />
                          <input type="hidden" name="action_type" value="renew" />
                          <input type="hidden" name="current_status" value="true" />
                          <SubmitButton
                            pendingText="Renewing..."
                            className="w-full px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            ↻ Renew +30d ({job.renewalCount}/{job.maxRenewals})
                          </SubmitButton>
                        </form>
                      )
                    )}

                    <form
                      action={toggleOrRenewJobStatus}
                      className={job.is_active ? 'col-span-2' : 'w-full'}
                    >
                      <input type="hidden" name="job_id" value={job.id} />
                      <input
                        type="hidden"
                        name="current_status"
                        value={job.is_active.toString()}
                      />
                      {job.is_active ? (
                        job.rolePassTier === 'founding_launch' ? (
                          <button
                            type="button"
                            onClick={() => openFoundingCloseConfirm(job)}
                            className="w-full px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
                          >
                            Close Role
                          </button>
                        ) : (
                          <>
                            <input type="hidden" name="action_type" value="close" />
                            <SubmitButton
                              pendingText="..."
                              className="w-full px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
                            >
                              Close Role
                            </SubmitButton>
                          </>
                        )
                      ) : isPracticeMode ? (
                        <Link
                          href="/dashboard/employer/membership"
                          className="block w-full text-center px-3 py-2 text-xs font-bold text-[#0077D4] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 rounded-xl hover:bg-sky-100 dark:hover:bg-sky-900/50"
                        >
                          Activate Plan to Publish →
                        </Link>
                      ) : job.isPracticeDraft ? (
                        <button
                          type="button"
                          onClick={() => openDraftPublishModal(job)}
                          className="w-full px-3 py-2 text-xs font-extrabold text-white bg-[#0077D4] rounded-xl hover:bg-sky-600 cursor-pointer"
                        >
                          Publish Live (30d) →
                        </button>
                      ) : (
                        <>
                          <input type="hidden" name="action_type" value="renew" />
                          <SubmitButton
                            pendingText="Renewing..."
                            className="w-full px-3 py-2 text-xs font-extrabold text-white bg-[#0077D4] rounded-xl hover:bg-sky-600 cursor-pointer"
                          >
                            ↻ Reopen (+30d)
                          </SubmitButton>
                        </>
                      )}
                    </form>
                  </div>
                  <div className="pt-1 flex justify-end">
                    {(() => {
                      const blockReason = getRoleDeleteBlockReason(job)
                      return blockReason ? (
                        <span
                          title={blockReason}
                          className="px-2.5 py-1 text-[11px] font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg select-none cursor-not-allowed"
                        >
                          🔒 Delete Protected
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openRoleDeleteConfirm(job)}
                          className="px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-500/30 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-500/50 transition-colors cursor-pointer"
                        >
                          Delete Role
                        </button>
                      )
                    })()}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0b1220] border-b border-slate-200 dark:border-slate-800">
                  <th className="py-4 px-6 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Role, Pay Band &amp; Details
                  </th>
                  <th className="py-4 px-6 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Status &amp; 30-Day Window
                  </th>
                  <th className="py-4 px-6 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Applicants
                  </th>
                  <th className="py-4 px-6 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredAndSortedJobs.map((job) => {
                  const isExpiringSoon =
                    job.is_active && !job.isExpired && job.daysRemaining <= 7

                  return (
                    <tr
                      key={job.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <p className="font-extrabold text-slate-900 dark:text-white">
                            {job.title}
                          </p>
                          <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 text-xs font-black">
                            {job.formattedPay}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                          {job.industry && (
                            <>
                              <span className="font-bold text-slate-700 dark:text-slate-200">
                                {job.industry}
                              </span>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                            </>
                          )}
                          <span className="font-semibold text-slate-700 dark:text-slate-200 capitalize">
                            {job.work_model}
                          </span>
                          {job.employmentType && (
                            <>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                              <span>{job.employmentType}</span>
                            </>
                          )}
                          {job.location && (
                            <>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                              <span>{job.location}</span>
                            </>
                          )}
                          <span className="text-slate-300 dark:text-slate-700">•</span>
                          <span className="text-slate-400 dark:text-slate-500">
                            Posted{' '}
                            {new Date(job.created_at).toLocaleDateString()}
                          </span>
                          {job.renewedAtIso && (
                            <>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                              <span className="text-[#0077D4] dark:text-sky-400 font-semibold">
                                Renewed{' '}
                                {new Date(
                                  job.renewedAtIso
                                ).toLocaleDateString()}
                              </span>
                            </>
                          )}
                        </div>

                        {(!job.isPracticeDraft || getSeatsTotal(job) > 1 || getSeatsFilled(job) > 0 || (job.eorContractTrack && job.eorContractTrack !== 'none') || (job.equipmentPolicy && job.equipmentPolicy !== 'No Equipment Needed / Not Applicable')) && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {!job.isPracticeDraft && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                                  (job.sponsoredUsed ?? 0) >= (job.sponsoredCap ?? 25)
                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                                }`}
                              >
                                🎟️ Sponsored Bridge IDs: {job.sponsoredUsed ?? 0}/{job.sponsoredCap ?? 25} • Ecosystem Pros: Unlimited ($0)
                              </span>
                            )}
                            {(getSeatsTotal(job) > 1 || getSeatsFilled(job) > 0) && (
                              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${getSeatsRemaining(job) === 0 ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-sky-300' : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'}`}>
                                👥 {getSeatsFilled(job)}/{getSeatsTotal(job)} Filled{getSeatsTotal(job) > 1 && getSeatsRemaining(job) > 0 ? ` • ${getSeatsRemaining(job)} Open` : ''}
                              </span>
                            )}
                            {job.eorContractTrack && job.eorContractTrack !== 'none' && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                                🛡️{' '}
                                {job.eorContractTrack === 'fixed_term_w2'
                                  ? `${job.eorDurationMonths || 6}-Mo Fixed-Term W-2`
                                  : job.eorContractTrack === 'open_ended_w2'
                                  ? 'Open-Ended W-2 Contract'
                                  : job.eorDurationMonths
                                  ? `${job.eorDurationMonths}-Mo W-2 Contract-to-Hire ($0 Conversion)`
                                  : 'W-2 Contract-to-Hire ($0 Conversion)'}
                              </span>
                            )}
                            {job.equipmentPolicy && job.equipmentPolicy !== 'No Equipment Needed / Not Applicable' && (
                              <span
                                title={job.equipmentNotes || job.equipmentPolicy}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                💻 {job.equipmentPolicy.replace(' (Laptop / Security Key)', '').replace(' (Virtual Desktop & Passkey Only)', '').replace('Request EOR Managed Laptop Add-On', 'Request Managed Laptop Add-On')}
                              </span>
                            )}
                          </div>
                        )}

                        {job.eorContractTrack && job.eorContractTrack !== 'none' && (!job.w2Engagements || job.w2Engagements.length === 0) && (
                          <div className="mt-2 rounded-lg border border-sky-200/80 dark:border-sky-500/30 bg-sky-50/40 dark:bg-sky-950/30 px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                              <strong className="text-sky-900 dark:text-sky-200">W-2 Lifecycle Controls Ready:</strong> Unlocks here once a W-2 offer is accepted.
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 dark:text-slate-500">Extend Term</span>
                              <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 dark:text-slate-500">Convert Direct ($0)</span>
                              <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400 dark:text-slate-500">Wrap Up &amp; Gear</span>
                            </div>
                          </div>
                        )}

                        {manageActiveW2Engagement && Array.isArray(job.w2Engagements) && job.w2Engagements.length > 0 && (
                          <div className="mt-2.5 space-y-2">
                            {job.w2Engagements.map((eng) => (
                              <div
                                key={eng.applicationId}
                                className="rounded-lg border border-sky-200 dark:border-sky-500/30 bg-sky-50/50 dark:bg-sky-950/30 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-extrabold text-sky-950 dark:text-white">
                                      {eng.professionalLabel}
                                    </span>
                                    <span className="rounded bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-500/30 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                      {eng.status === 'proposed'
                                        ? 'Offer Pending Review'
                                        : eng.status === 'converted_direct'
                                        ? 'Converted Direct ($0 Fee)'
                                        : eng.status === 'ended'
                                        ? 'Assignment Wrapped Up'
                                        : `Active W-2${eng.extensionCount > 0 ? ` (+${eng.extensionCount * Math.max(1, Number(eng.durationMonths) || 3)}mo Ext)` : ''}`}
                                    </span>
                                    {eng.equipmentReturnStatus === 'return_requested' && (
                                      <span className="rounded bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 dark:text-amber-200">
                                        📦 Hardware Return Pending
                                      </span>
                                    )}
                                    {eng.equipmentReturnStatus === 'returned' && (
                                      <span className="rounded bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                                        ✓ Hardware Returned
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                    ${eng.hourlyPayRate.toFixed(2)}/hr W-2 (${eng.employerBillRate.toFixed(2)}/hr bill) · Start {eng.targetStartDate}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {eng.status === 'accepted_pending_eor' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openContractConfirm(job.title, eng, 'extend_90d')}
                                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-500/40 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 cursor-pointer"
                                      >
                                        Extend +{Math.max(1, Number(eng.durationMonths) || 3)}mo
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openContractConfirm(job.title, eng, 'convert_direct')}
                                        className="px-2.5 py-1 rounded-md bg-emerald-600 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                                      >
                                        Convert Direct ($0)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openContractConfirm(job.title, eng, 'wrap_up_assignment')}
                                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-300 dark:hover:border-rose-500/40 cursor-pointer"
                                      >
                                        Wrap Up
                                      </button>
                                    </>
                                  )}
                                  {eng.status === 'converted_direct' && (
                                    <button
                                      type="button"
                                      onClick={() => openContractConfirm(job.title, eng, 'wrap_up_assignment')}
                                      className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-300 dark:hover:border-rose-500/40 cursor-pointer"
                                    >
                                      Wrap Up
                                    </button>
                                  )}
                                  {eng.equipmentReturnStatus === 'return_requested' && (
                                    <button
                                      type="button"
                                      onClick={() => openContractConfirm(job.title, eng, 'mark_gear_returned')}
                                      className="px-2.5 py-1 rounded-md bg-amber-600 text-[11px] font-bold text-white hover:bg-amber-500 cursor-pointer"
                                    >
                                      Confirm Gear Returned
                                    </button>
                                  )}
                                  {eng.status === 'ended' && eng.equipmentReturnStatus !== 'return_requested' && eng.equipmentReturnStatus !== 'returned' && (
                                    <button
                                      type="button"
                                      onClick={() => openContractConfirm(job.title, eng, 'request_gear_return')}
                                      className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                                    >
                                      Request Gear Return
                                    </button>
                                  )}
                                  {eng.status === 'ended' && (
                                    <button
                                      type="button"
                                      onClick={() => openContractConfirm(job.title, eng, 'reopen_assignment')}
                                      className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-500/40 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 cursor-pointer"
                                    >
                                      Reopen W-2
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-6">
                        <div className="flex flex-col items-start gap-1">
                          {isJobPlaced(job) ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0077D4] dark:text-sky-400">
                              <span className="w-2 h-2 rounded-full bg-[#0077D4] dark:bg-sky-400"></span>
                              {isJobConvertedDirect(job) ? 'Filled • Direct Hire' : 'Active Placement'}
                            </span>
                          ) : job.is_active ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              Active
                            </span>
                          ) : job.isPracticeDraft ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0077D4] dark:text-sky-400">
                              <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                              Practice Draft
                            </span>
                          ) : job.isExpired ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700 dark:text-amber-400">
                              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                              Expired (30d Limit)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                              <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></span>
                              Closed
                            </span>
                          )}

                          {isJobPlaced(job) ? (
                            <span className="text-[11px] text-[#0077D4] dark:text-sky-300 font-semibold">
                              {isJobConvertedDirect(job)
                                ? 'Converted to direct full-time W-2 hire'
                                : job.is_active
                                ? `Active W-2 engagement • Role open (${job.daysRemaining}d left)`
                                : 'Active W-2 contract engagement in progress'}
                            </span>
                          ) : job.is_active ? (
                            <span
                              className={`text-[11px] font-semibold ${
                                isExpiringSoon
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              Closes in {job.daysRemaining}{' '}
                              {job.daysRemaining === 1 ? 'day' : 'days'} (
                              {new Date(job.expiresAtIso).toLocaleDateString()})
                            </span>
                          ) : job.isPracticeDraft ? (
                            <span className="text-[11px] text-[#0077D4] dark:text-sky-300 font-semibold">
                              {isPracticeMode ? 'Activate Base Membership to publish live' : 'Publish live using an available Protected Role slot'}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                              Reopen to accept new applications
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-6">
                        <Link
                          href="/dashboard/employer/applications"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="View inbound applicants"
                        >
                          <span className="font-extrabold text-slate-800 dark:text-white text-sm">
                            {job.applicantCount}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                            {job.applicantCount === 1
                              ? 'applicant'
                              : 'applicants'}
                          </span>
                        </Link>
                      </td>

                      <td className="py-4 px-6 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <Link
                            href={`/dashboard/employer/roles/${job.id}/edit`}
                            className="px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-[#0077D4] dark:hover:text-sky-300 transition-colors"
                          >
                            Edit
                          </Link>

                          {job.is_active && (
                            job.renewalCount >= job.maxRenewals ? (
                              <span
                                title="Maximum of 2 consecutive renewals (90 days total) reached for this Protected Role."
                                className="px-3 py-1.5 text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg select-none cursor-not-allowed"
                              >
                                🔒 Max 2 Renewals Used
                              </span>
                            ) : job.unactionedApplicantCount > 0 ? (
                              <Link
                                href="/dashboard/employer/applications"
                                title="Please message or decline waiting applicants on this role before renewing."
                                className="px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/30 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
                              >
                                ⚡ Reply to {job.unactionedApplicantCount} Applicant{job.unactionedApplicantCount === 1 ? '' : 's'} to Renew
                              </Link>
                            ) : !job.inRenewalWindow ? (
                              <span
                                title={`Renewals open during the final 5 days of a Protected Role (Days 25–30). Opens in ${job.daysRemaining - 5} day(s).`}
                                className="px-3 py-1.5 text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg select-none cursor-not-allowed"
                              >
                                🔒 Renews at ≤5d
                              </span>
                            ) : (
                              <form action={toggleOrRenewJobStatus}>
                                <input
                                  type="hidden"
                                  name="job_id"
                                  value={job.id}
                                />
                                <input
                                  type="hidden"
                                  name="action_type"
                                  value="renew"
                                />
                                <input
                                  type="hidden"
                                  name="current_status"
                                  value="true"
                                />
                                <SubmitButton
                                  pendingText="Renewing..."
                                  className="px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                  ↻ Renew +30d ({job.renewalCount}/{job.maxRenewals})
                                </SubmitButton>
                              </form>
                            )
                          )}

                          <form action={toggleOrRenewJobStatus}>
                            <input type="hidden" name="job_id" value={job.id} />
                            <input
                              type="hidden"
                              name="current_status"
                              value={job.is_active.toString()}
                            />

                            {job.is_active ? (
                              job.rolePassTier === 'founding_launch' ? (
                                <button
                                  type="button"
                                  onClick={() => openFoundingCloseConfirm(job)}
                                  className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-300 dark:hover:border-rose-500/40 transition-colors cursor-pointer"
                                >
                                  Close
                                </button>
                              ) : (
                                <>
                                  <input
                                    type="hidden"
                                    name="action_type"
                                    value="close"
                                  />
                                  <SubmitButton
                                    pendingText="..."
                                    className="px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-300 hover:border-rose-300 dark:hover:border-rose-500/40 transition-colors cursor-pointer"
                                  >
                                    Close
                                  </SubmitButton>
                                </>
                              )
                            ) : isPracticeMode ? (
                              <Link
                                href="/dashboard/employer/membership"
                                className="px-3 py-1.5 text-xs font-bold text-[#0077D4] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 rounded-lg hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors"
                              >
                                Activate Plan to Publish →
                              </Link>
                            ) : job.isPracticeDraft ? (
                              <button
                                type="button"
                                onClick={() => openDraftPublishModal(job)}
                                className="px-3 py-1.5 text-xs font-extrabold text-white bg-[#0077D4] rounded-lg hover:bg-sky-600 transition-colors cursor-pointer"
                              >
                                Publish Live (30d) →
                              </button>
                            ) : job.renewalCount >= job.maxRenewals ? (
                              <span
                                title="This role has already used its maximum 2 renewals (90 days total)."
                                className="px-3 py-1.5 text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg select-none cursor-not-allowed"
                              >
                                🔒 Max 2 Renewals Reached
                              </span>
                            ) : job.unactionedApplicantCount > 0 ? (
                              <Link
                                href="/dashboard/employer/applications"
                                title="Please message or decline waiting applicants on this role before reopening."
                                className="px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/30 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
                              >
                                ⚡ Reply to {job.unactionedApplicantCount} Applicant{job.unactionedApplicantCount === 1 ? '' : 's'} to Reopen
                              </Link>
                            ) : Math.max(1, getSeatsRemaining(job)) > totalAvailableCapacity ? (
                              <button
                                type="button"
                                disabled={buyingPassId !== null}
                                onClick={handleBuyExtraSlotFromJobs}
                                title="All included plan slots are active. Add a $199 Extra Protected Role Slot or close another active role to reopen."
                                className="px-3 py-1.5 text-xs font-extrabold text-[#0077D4] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-500/30 rounded-lg hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {buyingPassId ? 'Opening...' : '+ Add Extra Slot ($199) to Reopen'}
                              </button>
                            ) : (
                              <>
                                <input
                                  type="hidden"
                                  name="action_type"
                                  value="renew"
                                />
                                <SubmitButton
                                  pendingText={job.isPracticeDraft ? 'Publishing...' : 'Renewing...'}
                                  className="px-3 py-1.5 text-xs font-extrabold text-white bg-[#0077D4] rounded-lg hover:bg-sky-600 transition-colors cursor-pointer"
                                >
                                  {job.isPracticeDraft ? 'Publish Live (30d)' : `↻ Reopen (+30d • ${job.renewalCount}/${job.maxRenewals})`}
                                </SubmitButton>
                              </>
                            )}
                          </form>
                          {(() => {
                            const blockReason = getRoleDeleteBlockReason(job)
                            return blockReason ? (
                              <span
                                title={blockReason}
                                className="px-2.5 py-1.5 text-xs font-bold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg select-none cursor-not-allowed"
                              >
                                🔒 Delete
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openRoleDeleteConfirm(job)}
                                title="Permanently delete this Protected Role"
                                className="px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-500/30 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-300 dark:hover:border-rose-500/50 transition-colors cursor-pointer"
                              >
                                Delete
                              </button>
                            )
                          })()}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pendingContractConfirm && manageActiveW2Engagement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                  pendingContractConfirm.action === 'convert_direct'
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40'
                    : pendingContractConfirm.action === 'wrap_up_assignment'
                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-500/40'
                    : pendingContractConfirm.action === 'mark_gear_returned' || pendingContractConfirm.action === 'request_gear_return'
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40'
                    : 'bg-sky-100 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border border-sky-300 dark:border-sky-500/40'
              }`}>
                Contract Action Safeguard
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {pendingContractConfirm.action === 'extend_90d'
                  ? `Confirm +${Math.max(1, Number(pendingContractConfirm.eng.durationMonths) || 3)}-Month W-2 Contract Extension`
                  : pendingContractConfirm.action === 'convert_direct'
                  ? 'Confirm $0 Direct W-2 Hire Conversion'
                  : pendingContractConfirm.action === 'wrap_up_assignment'
                  ? 'Confirm W-2 Assignment Wrap-Up'
                  : pendingContractConfirm.action === 'request_gear_return'
                  ? 'Request Assigned Hardware Return'
                  : pendingContractConfirm.action === 'reopen_assignment'
                  ? 'Reopen Active W-2 Assignment'
                  : 'Confirm Assigned Hardware Returned'}
              </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingContractConfirm(null)
                  setConfirmIntentChecked(false)
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm font-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1.5">
              <p className="text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">Role:</strong> {pendingContractConfirm.jobTitle}
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">Professional:</strong> {pendingContractConfirm.eng.professionalLabel}
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">Locked W-2 Rate:</strong> ${pendingContractConfirm.eng.hourlyPayRate.toFixed(2)}/hr W-2 (${pendingContractConfirm.eng.employerBillRate.toFixed(2)}/hr all-in bill)
              </p>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {pendingContractConfirm.action === 'extend_90d'
                ? `This extends the active W-2 engagement by an additional ${Math.max(1, Number(pendingContractConfirm.eng.durationMonths) || 3)} ${Math.max(1, Number(pendingContractConfirm.eng.durationMonths) || 3) === 1 ? 'month' : 'months'} through W-2 Payroll at the current hourly rate. Do not choose this option if you meant to convert this Professional to your direct W-2 payroll.`
                : pendingContractConfirm.action === 'convert_direct'
                ? 'This initiates a $0-fee direct W-2 hire transition onto your company payroll and notifies our W-2 Payroll team to coordinate final weekly electronic timesheet approval and closeout billing.'
                : pendingContractConfirm.action === 'wrap_up_assignment'
                ? 'This concludes the active W-2 contract assignment, notifies the Professional and W-2 Payroll team for final weekly electronic timesheet approval and closeout billing, and opens IT hardware return tracking if equipment was issued.'
                : pendingContractConfirm.action === 'request_gear_return'
                ? 'This opens IT hardware return tracking for this assignment and posts an offboarding return reminder in the secure message thread.'
                : pendingContractConfirm.action === 'reopen_assignment'
                ? 'This restores this W-2 engagement to Active W-2 status and re-enables contract term extension, $0 direct conversion, and wrap-up controls.'
                : 'This records verified receipt of all company-shipped or managed hardware and closes open asset-return tracking for this assignment.'}
            </p>

            <label className="flex items-start gap-2.5 rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/50 dark:bg-sky-950/35 p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmIntentChecked}
                onChange={(e) => setConfirmIntentChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-400 dark:border-slate-600 text-[#0077D4] focus:ring-sky-500 cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {pendingContractConfirm.action === 'extend_90d'
                  ? `I confirm I intend to extend ${pendingContractConfirm.eng.professionalLabel}'s W-2 contract by +${Math.max(1, Number(pendingContractConfirm.eng.durationMonths) || 3)} ${Math.max(1, Number(pendingContractConfirm.eng.durationMonths) || 3) === 1 ? 'month' : 'months'} (not convert or end the assignment).`
                  : pendingContractConfirm.action === 'convert_direct'
                  ? `I confirm I intend to convert ${pendingContractConfirm.eng.professionalLabel} to a direct W-2 hire ($0 conversion fee).`
                  : pendingContractConfirm.action === 'wrap_up_assignment'
                  ? `I confirm I intend to wrap up and end ${pendingContractConfirm.eng.professionalLabel}'s active W-2 assignment.`
                  : pendingContractConfirm.action === 'request_gear_return'
                  ? `I confirm I want to open hardware return tracking for ${pendingContractConfirm.eng.professionalLabel}.`
                  : pendingContractConfirm.action === 'reopen_assignment'
                  ? `I confirm I want to reopen ${pendingContractConfirm.eng.professionalLabel}'s W-2 assignment and restore active controls.`
                  : `I confirm all assigned hardware from ${pendingContractConfirm.eng.professionalLabel} has been returned and verified.`}
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingContractConfirm(null)
                  setConfirmIntentChecked(false)
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              {confirmIntentChecked ? (
                <form
                  action={async (fd) => {
                    await manageActiveW2Engagement(fd)
                    setPendingContractConfirm(null)
                    setConfirmIntentChecked(false)
                  }}
                >
                  <input type="hidden" name="application_id" value={pendingContractConfirm.eng.applicationId} />
                  <input type="hidden" name="lifecycle_action" value={pendingContractConfirm.action} />
                  <SubmitButton
                    pendingText="Processing..."
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer ${
                      pendingContractConfirm.action === 'convert_direct'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : pendingContractConfirm.action === 'wrap_up_assignment'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : pendingContractConfirm.action === 'mark_gear_returned' || pendingContractConfirm.action === 'request_gear_return'
                        ? 'bg-amber-600 hover:bg-amber-500'
                        : 'bg-[#0077D4] hover:bg-sky-600'
                    }`}
                  >
                    {pendingContractConfirm.action === 'extend_90d'
                      ? `Confirm +${Math.max(1, Number(pendingContractConfirm.eng.durationMonths) || 3)}mo Extension`
                      : pendingContractConfirm.action === 'convert_direct'
                      ? 'Confirm $0 Direct Conversion'
                      : pendingContractConfirm.action === 'wrap_up_assignment'
                      ? 'Confirm Assignment Wrap-Up'
                      : pendingContractConfirm.action === 'request_gear_return'
                      ? 'Request Gear Return'
                      : pendingContractConfirm.action === 'reopen_assignment'
                      ? 'Confirm Reopen W-2'
                      : 'Confirm Hardware Returned'}
                  </SubmitButton>
                </form>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-extrabold text-slate-400 dark:text-slate-500 cursor-not-allowed"
                >
                  Check Box Above to Confirm
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {pendingRoleDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
            <div className="space-y-1">
              <span className="inline-flex items-center rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 px-2 py-0.5 text-[11px] font-extrabold text-rose-800 dark:text-rose-200">
                Permanent Role Cleanup
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Delete Protected Role?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                <strong className="text-slate-900 dark:text-white">{pendingRoleDelete.title}</strong>
                {pendingRoleDelete.applicantCount > 0
                  ? ` · ${pendingRoleDelete.applicantCount} archived application record${pendingRoleDelete.applicantCount === 1 ? '' : 's'}`
                  : ' · 0 inbound applications'}
              </p>
            </div>

            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/35 p-3 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
              <p>
                Deleting this Protected Role permanently removes it from your Protected Roles table, automatically retires any open Verified Hiring Bridge links tied to it, and clears its archived application threads.
              </p>
              {pendingRoleDelete.rolePassTier === 'founding_launch' && (
                <p className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-2.5 font-bold text-amber-200">
                  Founding Launch Offer Notice: Your 1 free Founding Launch Protected Role slot is one-time and non-reusable. Deleting this role will NOT restore a free Active Protected Role slot—publishing another live role requires activating Starter, Growth, or Enterprise.
                </p>
              )}
              {pendingRoleDelete.is_active && pendingRoleDelete.rolePassTier !== 'founding_launch' && (
                <p className="font-semibold text-rose-900 dark:text-rose-200">
                  Note: If you just want to pause new applications while keeping history, click Cancel and use Close instead.
                </p>
              )}
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmRoleDeleteChecked}
                onChange={(e) => setConfirmRoleDeleteChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-rose-600 focus:ring-rose-500"
              />
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                I confirm I want to permanently delete {pendingRoleDelete.title} and retire any linked invite tokens.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingRoleDelete(null)
                  setConfirmRoleDeleteChecked(false)
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer">
                Cancel
              </button>
              {confirmRoleDeleteChecked ? (
                <form
                  action={async (fd) => {
                    await toggleOrRenewJobStatus(fd)
                    setPendingRoleDelete(null)
                    setConfirmRoleDeleteChecked(false)
                  }}
                >
                  <input type="hidden" name="job_id" value={pendingRoleDelete.id} />
                  <input type="hidden" name="action_type" value="delete" />
                  <input type="hidden" name="current_status" value={pendingRoleDelete.is_active.toString()} />
                  <SubmitButton
                    pendingText="Deleting..."
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Permanently Delete Role
                  </SubmitButton>
                </form>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-extrabold text-slate-400 dark:text-slate-500 cursor-not-allowed"
                >
                  Check Box Above to Confirm
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {pendingFoundingClose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl p-6 space-y-4 text-white">
            <div className="space-y-1">
              <span className="inline-flex items-center rounded-md bg-amber-500/15 border border-amber-500/35 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                Founding Launch Offer Safeguard
              </span>
              <h3 className="text-lg font-extrabold text-white">
                Close Your One-Time Founding Launch Role?
              </h3>
              <p className="text-xs text-slate-300">
                <strong className="text-white">{pendingFoundingClose.title}</strong>
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-950/35 p-3.5 text-xs text-amber-100 space-y-1.5 leading-relaxed">
              <p>
                Your 1 free Founding Employer Launch Protected Role slot is <strong>one-time and non-reusable</strong>.
              </p>
              <p className="text-slate-200">
                Closing this role stops new inbound applications and permanently ends your free launch slot. You will not be able to reopen this role or publish another live role until you activate Starter ($299/mo), Growth ($599/mo), or Enterprise ($999/mo).
              </p>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950 p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmFoundingCloseChecked}
                onChange={(e) => setConfirmFoundingCloseChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 text-amber-500 focus:ring-amber-500"
              />
              <span className="text-xs font-semibold text-slate-200">
                I understand my free Founding Launch slot is one-time and closing {pendingFoundingClose.title} will not restore a free Active Protected Role slot.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingFoundingClose(null)
                  setConfirmFoundingCloseChecked(false)
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Keep Role Open
              </button>
              {confirmFoundingCloseChecked ? (
                <form
                  action={async (fd) => {
                    await toggleOrRenewJobStatus(fd)
                    setPendingFoundingClose(null)
                    setConfirmFoundingCloseChecked(false)
                  }}
                >
                  <input type="hidden" name="job_id" value={pendingFoundingClose.id} />
                  <input type="hidden" name="action_type" value="close" />
                  <input type="hidden" name="current_status" value="true" />
                  <SubmitButton
                    pendingText="Closing..."
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Confirm Close Role
                  </SubmitButton>
                </form>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-extrabold text-slate-500 cursor-not-allowed"
                >
                  Check Box Above to Confirm
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {pendingDraftPublish && (() => {
        const neededDraftSlots = Math.max(1, getSeatsRemaining(pendingDraftPublish))
        const overflowNeeded = Math.max(0, neededDraftSlots - remainingPlanSlots)
        const shortfall = Math.max(0, overflowNeeded - effectivePasses.totalPasses)
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-sky-100 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border border-sky-300 dark:border-sky-500/40">
                    Publish Protected Role Draft
                  </span>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Publish {pendingDraftPublish.title} Live (30 Days)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Verified Ecosystem Professionals apply unlimited at $0, and external Verified Hiring Bridge applicants verify free up to your role&apos;s sponsored cap.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDraftPublish(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-sm font-black cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {overflowNeeded === 0 ? (
                <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/40 p-3.5 text-xs text-emerald-950 dark:text-emerald-200 font-semibold leading-relaxed">
                  ✓ <strong>Covered by Your Plan ($0 Extra):</strong> Uses {neededDraftSlots} of your {remainingPlanSlots} open included plan {remainingPlanSlots === 1 ? 'slot' : 'slots'}.
                </div>
              ) : shortfall === 0 ? (
                <div className="rounded-xl border border-sky-300 dark:border-sky-500/40 bg-sky-50/80 dark:bg-sky-950/40 p-3.5 text-xs text-sky-950 dark:text-sky-200 font-semibold leading-relaxed">
                  ★ <strong>Uses {overflowNeeded} Banked Extra Protected Role {overflowNeeded === 1 ? 'Slot' : 'Slots'}:</strong> You currently have {effectivePasses.totalPasses} banked overflow {effectivePasses.totalPasses === 1 ? 'slot' : 'slots'} available.
                </div>
              ) : (
                <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-3.5 space-y-2.5">
                  <p className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                    All {maxActiveJobs} Included Plan Slots Are Currently Active
                  </p>
                  <p className="text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
                    Close an active role to free a plan slot, or add {shortfall === 1 ? '1 Extra Protected Role Slot ($199)' : `${shortfall} Extra Protected Role Slots ($199 each)`} below to publish this draft immediately.
                  </p>
                  <button
                    type="button"
                    disabled={buyingPassId !== null}
                    onClick={handleBuyExtraSlotFromJobs}
                    className="px-3.5 py-2 rounded-xl bg-[#0077D4] hover:bg-sky-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {buyingPassId ? 'Opening Checkout...' : '+ Add Extra Role Slot ($199) →'}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPendingDraftPublish(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                {shortfall === 0 ? (
                  <form
                    action={async (fd) => {
                      await toggleOrRenewJobStatus(fd)
                      setPendingDraftPublish(null)
                    }}
                  >
                    <input type="hidden" name="job_id" value={pendingDraftPublish.id} />
                    <input type="hidden" name="action_type" value="renew" />
                    <input type="hidden" name="current_status" value="false" />
                    <SubmitButton
                      pendingText="Publishing..."
                      className="px-4 py-2 rounded-xl bg-[#0077D4] hover:bg-sky-600 text-xs font-extrabold text-white cursor-pointer"
                    >
                      Publish Live for 30 Days →
                    </SubmitButton>
                  </form>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-extrabold text-slate-400 dark:text-slate-500 cursor-not-allowed"
                  >
                    Add Extra Role Slot ($199) Above
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
