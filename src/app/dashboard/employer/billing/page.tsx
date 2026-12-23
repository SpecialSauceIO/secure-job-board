'use client'

import { trackAdConversion } from '@/components/MarketingPixels'
import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import {
  activateSandboxEmployerTier,
  allocateBridgeReserveChecks,
  closeEmployerActiveRoleAction,
  purchaseEmployerBridgePack,
  resolveEmployerTierInfo,
} from '@/app/dashboard/actions'
import {
  BridgeTopUpPackId,
  EMPLOYER_BRIDGE_TOPUP_PACKS,
  computeActiveRoleCycleStatus,
  getRoleCheckBudget,
  isPaidEmployerWorkspaceTier,
} from '@/lib/employer-billing'
import { extractRoleAtsMeta } from '@/lib/employer-ats'
import {
  EmployerAtsRole,
  getEmployerRolePermissions,
  resolveEffectiveEmployerRole,
} from '@/lib/employer-rbac'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'

type BillingAccordionKey = 'workspace' | 'roles' | 'bridge_packs'

interface ActiveRoleBillingRow {
  id: string
  title: string
  visibilityMode: 'public_branded' | 'confidential'
  countdownLabel: string
  renewalDateLabel: string
  isUrgent: boolean
  autoRenew: boolean
  used: number
  displayedRemaining: number
  isLowBalance: boolean
  isDisplayedDepleted: boolean
  baseLimit: number
  assignedPackChecks: number
  totalCap: number
}

export default function EmployerBillingPage() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(true)
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingTarget, setProcessingTarget] = useState<string | null>(null)
  const [showQaControls, setShowQaControls] = useState(
    process.env.NODE_ENV === 'development'
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const isLocal =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    if (isLocal) setShowQaControls(true)
  }, [])

  const [orgData, setOrgData] = useState<any>(null)
  const [viewerAtsRole, setViewerAtsRole] = useState<EmployerAtsRole>('admin')
  const [activeTier, setActiveTier] = useState<string>('free')
  const [tierLabel, setTierLabel] = useState<string>('Interactive Practice Mode ($0/mo)')
  const [activeRoles, setActiveRoles] = useState<ActiveRoleBillingRow[]>([])
  const [unallocatedReserve, setUnallocatedReserve] = useState<number>(0)
  const [paidRoleCredits, setPaidRoleCredits] = useState<number>(0)
  const {
    openKey: openSection,
    toggleKey: toggleSection,
    openOnly: openSectionOnly,
    registerPanelRef,
    registerHeaderRef,
  } = useExclusiveStickyAccordion<BillingAccordionKey>({
    initialOpenKey: 'workspace',
    extraOffsetPx: 20,
  })
  const [allocInputs, setAllocInputs] = useState<Record<string, string>>({})
  const [packTargetJobId, setPackTargetJobId] = useState<string>('reserve')
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const loadBillingState = useCallback(async () => {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      router.replace('/login')
      return
    }

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (member?.organization_id) {
      const { data: fetchedOrg } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', member.organization_id)
        .single()

      if (fetchedOrg) {
        setOrgData(fetchedOrg)
        setViewerAtsRole(
          resolveEffectiveEmployerRole({
            memberRole: (member as any)?.role,
            userEmail: user.email,
            orgDescription: fetchedOrg.description,
          })
        )
        const resolved = await resolveEmployerTierInfo(fetchedOrg)
        setActiveTier(resolved.tier)
        setTierLabel(resolved.label)
        setUnallocatedReserve(resolved.bridgePackChecksRemaining || 0)
        setPaidRoleCredits(resolved.paidRoleCycleCredits || 0)
      }

      const { data: orgJobs } = await supabase
        .from('jobs')
        .select('id, title, created_at, is_active, structured_requirements')
        .eq('organization_id', member.organization_id)
        .order('created_at', { ascending: false })

      const liveRoles: ActiveRoleBillingRow[] = []
      for (const j of orgJobs || []) {
        if (j.is_active === false) continue
        const reqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
        const meta = reqs.find((r: any) => r && r._ss_job_meta === true) || {}
        if (meta?.practice_draft === true) continue
        const cycle = computeActiveRoleCycleStatus(j)
        const budget = getRoleCheckBudget(j)
        const atsMeta = extractRoleAtsMeta(reqs)
        liveRoles.push({
          id: String(j.id),
          title: String(j.title || 'Open Role'),
          visibilityMode: atsMeta.visibility_mode,
          countdownLabel: cycle.formattedCountdown,
          renewalDateLabel: cycle.renewalDateLabel,
          isUrgent: cycle.isUrgent,
          autoRenew: cycle.autoRenew,
          used: budget.displayedUsed,
          displayedRemaining: budget.displayedRemaining,
          isLowBalance: budget.isLowBalance,
          isDisplayedDepleted: budget.isDisplayedDepleted,
          baseLimit: budget.baseLimit,
          assignedPackChecks: budget.assignedPackChecks,
          totalCap: budget.totalAllocated,
        })
      }
      setActiveRoles(liveRoles)
    }

    setIsLoading(false)
  }, [router])

  useEffect(() => {
    loadBillingState()
  }, [loadBillingState])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const billingStatus = params.get('billing')
    const tierParam = params.get('tier')
    const packParam = params.get('pack') as BridgeTopUpPackId | null
    const targetJobParam = params.get('target_job') || undefined
    const sessionIdParam = params.get('session_id')

    if (billingStatus === 'success' && sessionIdParam) {
      window.history.replaceState({}, '', '/dashboard/employer/membership')
      const resolvedTarget =
        tierParam && ['employer_base', 'starter', 'growth', 'enterprise'].includes(tierParam)
          ? (tierParam as 'employer_base' | 'starter' | 'growth' | 'enterprise')
          : 'employer_base'
      activateSandboxEmployerTier(resolvedTarget, sessionIdParam).then((res) => {
        if (res?.error) {
          setFeedback({ type: 'error', text: res.error })
        } else {
          trackAdConversion('Purchase', {
            value: 99,
            currency: 'USD',
            plan: 'employer_base',
            role: 'employer',
          })
          setFeedback({
            type: 'success',
            text:
              res?.message ||
              'Subscription Confirmed: $99/mo Employer Workspace (Verification Included, Unlimited Team Seats) is now active.',
          })
        }
        loadBillingState()
      })
    } else if (billingStatus === 'active_role_success' && sessionIdParam) {
      window.history.replaceState({}, '', '/dashboard/employer/membership')
      trackAdConversion('Purchase', {
        value: 99,
        currency: 'USD',
        plan: 'active_role_cycle',
        role: 'employer',
      })
      setFeedback({
        type: 'success',
        text: 'Active Open Role (+$99 / 30-day cycle) confirmed with 25 pre-gated Sponsored Stripe ID Checks.',
      })
      loadBillingState()
    } else if (
      billingStatus === 'bridge_pack_success' &&
      sessionIdParam &&
      packParam &&
      Boolean(EMPLOYER_BRIDGE_TOPUP_PACKS[packParam])
    ) {
      window.history.replaceState({}, '', '/dashboard/employer/membership')
      purchaseEmployerBridgePack(packParam, sessionIdParam, targetJobParam).then((res) => {
        if (res?.error) {
          setFeedback({ type: 'error', text: res.error })
        } else {
          setFeedback({
            type: 'success',
            text:
              res?.message ||
              'Applicant ID Check Pack Confirmed: Extra applicant ID checks added to your workspace.',
          })
        }
        loadBillingState()
      })
    } else if (billingStatus === 'cancelled') {
      window.history.replaceState({}, '', '/dashboard/employer/membership')
      setFeedback({
        type: 'error',
        text: 'Checkout was cancelled. No billing changes were made.',
      })
    }
  }, [loadBillingState])

  const viewerPerms = getEmployerRolePermissions(viewerAtsRole)
  const isPaidWorkspace = isPaidEmployerWorkspaceTier(activeTier)
  const activeJobsCount = activeRoles.length
  const estimatedMonthlyTotal = isPaidWorkspace ? 99 + activeJobsCount * 99 : 0

  const plannedAllocTotal = useMemo(() => {
    return Object.values(allocInputs).reduce((sum, raw) => {
      const n = Math.max(0, Math.floor(Number(raw) || 0))
      return sum + n
    }, 0)
  }, [allocInputs])
  const remainingAfterAlloc = Math.max(0, unallocatedReserve - plannedAllocTotal)
  const allocExceedsReserve = plannedAllocTotal > unallocatedReserve

  const launchCheckout = async (
    targetId:
      | 'employer_base'
      | 'employer_base_plus_role'
      | 'active_role_cycle'
      | BridgeTopUpPackId
  ) => {
    if (!viewerPerms.canMutateBilling) {
      setFeedback({
        type: 'error',
        text: 'Ask a Workspace Admin to purchase packs or update billing.',
      })
      return
    }
    setIsProcessing(true)
    setProcessingTarget(targetId)
    setFeedback(null)
    try {
      const isBridgePack = Boolean(EMPLOYER_BRIDGE_TOPUP_PACKS[targetId as BridgeTopUpPackId])
      const response = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierId: targetId,
          ...(isBridgePack ? { targetJobId: packTargetJobId } : {}),
        }),
      })
      const data = await response.json()
      if (!response.ok || data.error) {
        setFeedback({
          type: 'error',
          text: data.error || 'Could not launch Stripe Checkout.',
        })
        setIsProcessing(false)
        setProcessingTarget(null)
        return
      }
      if (data.url) {
        window.location.href = data.url
        return
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Network error launching Stripe Checkout.',
      })
    }
    setIsProcessing(false)
    setProcessingTarget(null)
  }

  const openStripePortal = async () => {
    setIsProcessing(true)
    setProcessingTarget('portal')
    setFeedback(null)
    try {
      const res = await fetch('/api/billing/create-portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        setFeedback({
          type: 'error',
          text: data.error || 'Could not open Stripe Billing Portal.',
        })
      } else if (data.url) {
        window.location.href = data.url
        return
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Could not reach Stripe Billing Portal.',
      })
    }
    setIsProcessing(false)
    setProcessingTarget(null)
  }

  const handleApplyAllocation = async () => {
    if (plannedAllocTotal <= 0 || allocExceedsReserve) return
    setIsProcessing(true)
    setProcessingTarget('allocate')
    setFeedback(null)
    const allocations = activeRoles
      .map((r) => ({
        jobId: r.id,
        addChecks: Math.max(0, Math.floor(Number(allocInputs[r.id]) || 0)),
      }))
      .filter((a) => a.addChecks > 0)

    const res = await allocateBridgeReserveChecks({ allocations })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not apply allocation.' })
    } else {
      setAllocInputs({})
      setFeedback({
        type: 'success',
        text: res.message || 'Paid Sponsored ID Checks assigned to your active roles.',
      })
      await loadBillingState()
      router.refresh()
    }
    setIsProcessing(false)
    setProcessingTarget(null)
  }

  const handleSplitEvenly = () => {
    if (activeRoles.length === 0 || unallocatedReserve <= 0) return
    const base = Math.floor(unallocatedReserve / activeRoles.length)
    let rem = unallocatedReserve % activeRoles.length
    const next: Record<string, string> = {}
    for (const r of activeRoles) {
      const share = base + (rem > 0 ? 1 : 0)
      if (rem > 0) rem--
      next[r.id] = share > 0 ? String(share) : ''
    }
    setAllocInputs(next)
  }

  const handleAssignAllToRole = (roleId: string) => {
    if (unallocatedReserve <= 0) return
    setAllocInputs({ [roleId]: String(unallocatedReserve) })
  }

  const handleCloseRole = async (role: ActiveRoleBillingRow) => {
    setIsProcessing(true)
    setProcessingTarget(`close_${role.id}`)
    setFeedback(null)
    const res = await closeEmployerActiveRoleAction(role.id)
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not close role.' })
    } else {
      setFeedback({
        type: 'success',
        text: res.message || `Closed "${role.title}" and stopped auto-renewal.`,
      })
      await loadBillingState()
      router.refresh()
    }
    setIsProcessing(false)
    setProcessingTarget(null)
  }

  const handleQaSwitch = async (target: 'free' | 'employer_base') => {
    setIsProcessing(true)
    setProcessingTarget(`qa_${target}`)
    setFeedback(null)
    const res = await activateSandboxEmployerTier(target)
    if (res?.error) {
      setFeedback({ type: 'error', text: res.error })
    } else {
      setFeedback({
        type: 'success',
        text: res?.message || `Switched workspace to ${target}.`,
      })
      await loadBillingState()
      router.refresh()
    }
    setIsProcessing(false)
    setProcessingTarget(null)
  }

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto py-8 px-4 space-y-4">
        <div className="h-10 w-64 rounded-xl bg-slate-900 animate-pulse" />
        <div className="h-40 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
      </div>
    )
  }

  if (!viewerPerms.canViewBilling) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4">
        <div
          data-billing-access-restricted="true"
          className="rounded-2xl border border-amber-500/40 bg-[#0b1220] p-8 text-center space-y-3"
        >
          <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
            Workspace Billing Restricted
          </span>
          <h1 className="text-xl font-extrabold text-white">
            Billing &amp; Plan Settings Are Managed by Workspace Admins
          </h1>
          <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
            Your current seat role does not include billing access. Ask a Workspace Admin to purchase Applicant ID Check Packs or update workspace billing.
          </p>
          <div className="pt-2">
            <Link
              href="/dashboard/employer/pipeline"
              className="inline-flex items-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition"
            >
              Return to Hiring Pipeline →
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto pt-2 pb-8 px-3 sm:px-6 space-y-5 text-slate-100">
      {!viewerPerms.canMutateBilling && (
        <div
          data-billing-readonly-banner="true"
          className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs font-semibold text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            View-Only Billing Access (Recruiter / HR): You can inspect workspace balances and active role usage. Ask a Workspace Admin to purchase packs or update billing.
          </span>
        </div>
      )}
      {/* Compact Operational Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Membership &amp; Billing
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                isPaidWorkspace
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {isPaidWorkspace ? '● Employer Workspace Active ($99/mo)' : tierLabel}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Flat-access Employer ATS billing: $99/mo Employer Workspace (Verification Included · Unlimited Team Seats) + $99 per active 30-day open role.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/dashboard/employer/company?section=seats"
            className="rounded-xl border border-slate-700 bg-[#0f172a] hover:border-emerald-500/50 px-3.5 py-2 text-xs font-bold text-slate-200 transition"
          >
            Manage Team Seats ($0/user)
          </Link>
          {isPaidWorkspace && viewerPerms.canMutateBilling && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={openStripePortal}
              className="rounded-xl border border-slate-700 bg-[#0f172a] hover:border-emerald-400 px-3.5 py-2 text-xs font-bold text-emerald-300 transition cursor-pointer disabled:opacity-50"
            >
              {processingTarget === 'portal' ? 'Opening Portal...' : 'Stripe Billing Portal ↗'}
            </button>
          )}
        </div>
      </header>

      {/* Live Billing Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Workspace Plan
          </div>
          <div className="text-lg font-black text-white mt-1">
            {isPaidWorkspace ? '$99 / mo' : '$0 / mo'}
          </div>
          <div className="text-[11px] text-emerald-300 font-semibold mt-0.5">
            {isPaidWorkspace ? 'Unlimited Team Seats ($0)' : 'Interactive Practice Mode'}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Active Open Roles
          </div>
          <div className="text-lg font-black text-white mt-1">
            {activeJobsCount} {activeJobsCount === 1 ? 'Role' : 'Roles'}
          </div>
          <div className="text-[11px] text-slate-400 font-semibold mt-0.5">
            +$99 / 30d each · Stops on close
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Unallocated Reserve
          </div>
          <div className="text-lg font-black text-emerald-300 mt-1" data-unallocated-reserve="true">
            {unallocatedReserve} Checks
          </div>
          <div className="text-[11px] text-slate-400 font-semibold mt-0.5">
            +25 base included per active role
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Current Monthly Run-Rate
          </div>
          <div className="text-lg font-black text-white mt-1">
            ${estimatedMonthlyTotal}/mo
          </div>
          <div className="text-[11px] text-slate-400 font-semibold mt-0.5">
            $0 Direct W-2 &amp; 1099 Commission
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ACCORDION 1: Employer Workspace Subscription */}
      <section
        ref={registerPanelRef('workspace')}
        data-accordion-section="workspace"
        data-open={openSection === 'workspace' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('workspace')}
          data-accordion-trigger="workspace"
          aria-expanded={openSection === 'workspace'}
          onClick={() => toggleSection('workspace')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/50 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white">
              1. Employer Workspace Subscription ($99/mo · Verification Included)
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              {isPaidWorkspace
                ? 'Active — Company & Admin ID Verified, Unlimited Team Seats ($0/user), Branded Portal, Custom Reporting Studio & On-File Archive.'
                : 'Currently in $0 Interactive Practice Mode — activate $99/mo Employer Workspace (verification included, zero separate activation fee) to go live.'}
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-700 bg-[#0f172a] px-2.5 py-1 text-[11px] font-bold text-slate-300">
            {openSection === 'workspace' ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {openSection === 'workspace' && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-800 space-y-4">
            {isPaidWorkspace ? (
              <div
                data-active-workspace-card="true"
                className="rounded-xl border border-emerald-500/40 bg-[#0f172a] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                    <span>✓ $99/mo Employer Workspace Active</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Company &amp; Admin ID Verification included. Unlimited Team Seats ($0/user), live Branded Company Careers Portal, 24/7 Custom Reporting Studio, private On-File Archive, Ecosystem Search browsing, and $0 Direct W-2 &amp; 1099 / C2C Hiring Commission are active.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('active_role_cycle')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'active_role_cycle'
                      ? 'Launching Stripe...'
                      : '+ Publish Active Role (+$99 / 30 days)'}
                  </button>
                  <Link
                    href="/dashboard/employer/company?section=seats"
                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-2.5 text-xs font-extrabold text-emerald-300 transition"
                  >
                    Manage Team Seats ($0/user)
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-emerald-500/40 bg-[#0f172a] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                        Employer Workspace
                      </span>
                      <span className="text-xl font-black text-white">$99/mo</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Company &amp; Admin ID Verification is included with zero separate activation fee. Unlocks Unlimited Team Seats ($0/user), live Branded Careers Portal, 24/7 Custom Reporting Studio, private On-File Archive, Ecosystem Search browsing, and 2-way U.S. human support.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('employer_base')}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'employer_base'
                      ? 'Launching Stripe...'
                      : 'Activate Employer Workspace ($99/mo) →'}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                        Go Live + Start Hiring Now
                      </span>
                      <span className="text-xl font-black text-white">$198</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Activate your $99/mo Employer Workspace (verification included) together with your first +$99 30-day Active Open Role (includes 25 pre-gated Sponsored Stripe ID Checks and $0 unlimited single-profile 40%+ TrueFit™ Ecosystem Search outreach). Close the role anytime to drop right back to $99/mo.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('employer_base_plus_role')}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'employer_base_plus_role'
                      ? 'Launching Stripe...'
                      : 'Activate Workspace + First Active Role ($198) →'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ACCORDION 2: Active Open Roles (+$99 / 30-Day Cycle) */}
      <section
        ref={registerPanelRef('roles')}
        data-accordion-section="roles"
        data-open={openSection === 'roles' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('roles')}
          data-accordion-trigger="roles"
          aria-expanded={openSection === 'roles'}
          onClick={() => toggleSection('roles')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/50 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white">
              2. Active Open Roles (+$99 / 30-Day Active Hiring Cycle)
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              {activeJobsCount} active {activeJobsCount === 1 ? 'role' : 'roles'} live
              {paidRoleCredits > 0 ? ` · ${paidRoleCredits} prepaid role cycle(s) ready` : ''} · Closing any role stops auto-renewal &amp; returns unused paid checks to reserve.
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-700 bg-[#0f172a] px-2.5 py-1 text-[11px] font-bold text-slate-300">
            {openSection === 'roles' ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {openSection === 'roles' && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-300 max-w-2xl">
                Each active role bills <strong className="text-white">$99 per 30-day cycle</strong> with{' '}
                <strong className="text-emerald-300">25 pre-gated Sponsored Stripe ID Checks</strong> + $0 single-profile 40%+ TrueFit™ Ecosystem Search outreach. Close any role anytime to stop renewal immediately and roll unused paid checks back to your Unallocated Reserve Bucket.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/dashboard/employer/roles"
                  className="rounded-xl border border-slate-700 bg-[#0f172a] hover:border-emerald-500/50 px-3.5 py-2 text-xs font-bold text-white transition"
                >
                  Open Roles Manager →
                </Link>
                {isPaidWorkspace && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('active_role_cycle')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'active_role_cycle'
                      ? 'Launching Stripe...'
                      : '+ Add Active Role ($99/30d)'}
                  </button>
                )}
              </div>
            </div>

            {activeRoles.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 text-center text-xs text-slate-400">
                No active open roles right now. Publish a role from Roles Manager when you are ready to hire (+$99 / 30 days).
              </div>
            ) : (
              <div className="space-y-2.5" data-active-roles-billing-list="true">
                {activeRoles.map((role) => (
                  <div
                    key={role.id}
                    data-billing-role-row={role.id}
                    className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-white truncate">
                          {role.title}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            role.visibilityMode === 'confidential'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          {role.visibilityMode === 'confidential' ? 'Confidential Role' : 'Public Branded'}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            !role.autoRenew || role.isUrgent
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                              : 'border-emerald-500/30 bg-[#0b1220] text-emerald-300'
                          }`}
                        >
                          ⏱ {role.countdownLabel} · {role.renewalDateLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                            role.isDisplayedDepleted
                              ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                              : role.isLowBalance
                              ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          {role.displayedRemaining} Remaining
                        </span>
                        <span className="rounded-md border border-slate-700 bg-[#0b1220] px-2 py-0.5 text-[11px] font-bold text-white">
                          {role.totalCap} Allocated ({role.baseLimit} base
                          {role.assignedPackChecks > 0 ? ` + ${role.assignedPackChecks} pack` : ''})
                        </span>
                        <span className="rounded-md border border-slate-700 bg-[#0b1220] px-2 py-0.5 text-[11px] font-bold text-sky-300">
                          {Math.max(0, role.totalCap - role.displayedRemaining)} Used
                        </span>
                        {role.isDisplayedDepleted ? (
                          <span className="rounded-md border border-rose-500/40 bg-rose-950/40 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                            Top-Up Needed
                          </span>
                        ) : role.isLowBalance ? (
                          <span className="rounded-md border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                            Low Balance
                          </span>
                        ) : null}
                        <span className={role.autoRenew ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                          {role.autoRenew ? '● Auto-Renew On ($99 / 30d)' : '● Auto-Renew Off'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          openSectionOnly('bridge_packs')
                          setPackTargetJobId(role.id)
                        }}
                        className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300 transition cursor-pointer"
                      >
                        + Assign Checks
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleCloseRole(role)}
                        className="rounded-xl border border-slate-700 bg-[#0b1220] hover:border-rose-500/50 hover:text-rose-200 px-3 py-1.5 text-xs font-bold text-slate-300 transition cursor-pointer disabled:opacity-50"
                      >
                        {processingTarget === `close_${role.id}` ? 'Closing...' : 'Close & Stop Renewal'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ACCORDION 3: Sponsored ID Check Reserve & Bridge Packs */}
      <section
        ref={registerPanelRef('bridge_packs')}
        data-accordion-section="bridge_packs"
        data-open={openSection === 'bridge_packs' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('bridge_packs')}
          data-accordion-trigger="bridge_packs"
          aria-expanded={openSection === 'bridge_packs'}
          onClick={() => toggleSection('bridge_packs')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/50 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white">
              3. Applicant ID Check Reserve &amp; Packs
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              Unallocated Reserve Bucket: {unallocatedReserve} paid checks ready to assign · 25 Checks ($50), 50 Checks ($95), 150 Checks ($270).
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-700 bg-[#0f172a] px-2.5 py-1 text-[11px] font-bold text-slate-300">
            {openSection === 'bridge_packs' ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {openSection === 'bridge_packs' && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-800 space-y-5">
            {/* Prominent Unallocated Reserve Bucket Banner */}
            <div className="rounded-xl border border-emerald-500/40 bg-[#0f172a] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                  Unallocated Reserve Bucket
                </div>
                <div className="text-lg font-black text-white mt-0.5">
                  {unallocatedReserve} Paid Checks Ready to Assign
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Checks stay strictly isolated per role—one busy role can never drain another role or your reserve. Unused paid checks roll right back here when a role closes.
                </p>
              </div>
              {activeRoles.length > 0 && unallocatedReserve > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSplitEvenly}
                    className="rounded-lg border border-slate-700 bg-[#0b1220] hover:border-emerald-500/50 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    Split Evenly Across Active Roles
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAssignAllToRole(activeRoles[0].id)}
                    className="rounded-lg border border-slate-700 bg-[#0b1220] hover:border-emerald-500/50 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
                  >
                    Assign All to First Role
                  </button>
                </div>
              )}
            </div>

            {/* Interactive Multi-Role Check Allocator */}
            {activeRoles.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                    Assign &amp; Distribute Reserve Checks
                  </div>
                  <div
                    className={`text-xs font-bold ${
                      allocExceedsReserve ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {allocExceedsReserve
                      ? `Exceeds reserve by ${plannedAllocTotal - unallocatedReserve} checks`
                      : `Remaining in Reserve after allocation: ${remainingAfterAlloc}`}
                  </div>
                </div>

                <div className="space-y-2">
                  {activeRoles.map((role) => (
                    <div
                      key={role.id}
                      className="rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {role.title}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Current: {role.used} / {role.totalCap} ({role.baseLimit} base + {role.assignedPackChecks} assigned)
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="text-[11px] font-bold text-slate-400">
                          + Add checks
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={unallocatedReserve}
                          disabled={unallocatedReserve === 0}
                          value={allocInputs[role.id] || ''}
                          onChange={(e) =>
                            setAllocInputs((prev) => ({ ...prev, [role.id]: e.target.value }))
                          }
                          placeholder="0"
                          aria-label={`Add checks to ${role.title}`}
                          className="w-20 rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-xs font-bold text-white text-right focus:border-emerald-500 focus:outline-none disabled:opacity-40"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isProcessing || plannedAllocTotal <= 0 || allocExceedsReserve}
                    onClick={handleApplyAllocation}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-4 py-2 text-xs font-extrabold text-white transition cursor-pointer"
                  >
                    {processingTarget === 'allocate'
                      ? 'Applying Allocation...'
                      : 'Apply Check Allocation'}
                  </button>
                </div>
              </div>
            )}

            {/* Target Selector + Bridge Pack Purchase Cards */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0f172a] px-4 py-3">
                <label
                  htmlFor="bridge-pack-target"
                  className="text-xs font-bold text-slate-200"
                >
                  Deliver new pack to:
                </label>
                <select
                  id="bridge-pack-target"
                  value={packTargetJobId}
                  onChange={(e) => setPackTargetJobId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs font-bold text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="reserve">Unallocated Reserve Bucket (Split Anytime)</option>
                  {activeRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      Assign Directly to: {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {Object.values(EMPLOYER_BRIDGE_TOPUP_PACKS).map((pack) => (
                  <div
                    key={pack.id}
                    className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                          {pack.shortLabel.split(' (')[0]}
                        </span>
                        <span className="text-[11px] font-bold text-slate-300">
                          {pack.perCheckLabel}
                        </span>
                      </div>
                      <div className="text-2xl font-black text-white mt-1">
                        {pack.priceFormatted}
                      </div>
                      <div className="text-xs font-bold text-slate-300 mt-0.5">
                        +{pack.checks} Rollover Applicant ID Checks
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => launchCheckout(pack.id)}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
                    >
                      {processingTarget === pack.id
                        ? 'Launching Stripe...'
                        : `Purchase ${pack.shortLabel}`}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Local Dev / QA Controls */}
      {showQaControls && (
        <div className="rounded-2xl border border-amber-500/30 bg-[#0b1220] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold text-amber-300">
            Local QA Controls (Dev Only) · Org: {orgData?.name || 'N/A'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => handleQaSwitch('free')}
              className="rounded-lg border border-slate-700 bg-[#0f172a] hover:border-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer"
            >
              Set Practice Mode ($0/mo)
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => handleQaSwitch('employer_base')}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
            >
              Set Employer Workspace ($99/mo)
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
