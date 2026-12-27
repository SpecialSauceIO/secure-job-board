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
import ContextualAlert from '@/components/ContextualAlert'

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
  const [tierLabel, setTierLabel] = useState<string>('Free Workspace Test-Drive ($0/mo)')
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
    scope?: 'page' | 'workspace' | 'roles' | 'bridge_packs'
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
        text: 'Active Open Role (+$149 / 30-day cycle) confirmed with 25 pre-gated Sponsored Stripe ID Checks.',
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
  const estimatedMonthlyTotal = isPaidWorkspace ? 99 + activeJobsCount * 149 : 0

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
    const isBridgePack = Boolean(EMPLOYER_BRIDGE_TOPUP_PACKS[targetId as BridgeTopUpPackId])
    const checkoutScope: 'workspace' | 'roles' | 'bridge_packs' = isBridgePack
      ? 'bridge_packs'
      : targetId === 'active_role_cycle' && openSection === 'roles'
      ? 'roles'
      : 'workspace'
    if (!viewerPerms.canMutateBilling) {
      setFeedback({
        type: 'error',
        text: 'Ask a Workspace Admin to purchase packs or update billing.',
        scope: checkoutScope,
      })
      return
    }
    setIsProcessing(true)
    setProcessingTarget(targetId)
    setFeedback(null)
    try {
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
          scope: checkoutScope,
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
        scope: checkoutScope,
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
      setFeedback({
        type: 'error',
        text: res.error || 'Could not apply allocation.',
        scope: 'bridge_packs',
      })
    } else {
      setAllocInputs({})
      setFeedback({
        type: 'success',
        text: res.message || 'Paid Sponsored ID Checks assigned to your active roles.',
        scope: 'bridge_packs',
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
      setFeedback({
        type: 'error',
        text: res.error || 'Could not close role.',
        scope: 'roles',
      })
    } else {
      setFeedback({
        type: 'success',
        text: res.message || `Closed "${role.title}" and stopped auto-renewal.`,
        scope: 'roles',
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
      setFeedback({ type: 'error', text: res.error, scope: 'workspace' })
    } else {
      setFeedback({
        type: 'success',
        text: res?.message || `Switched workspace to ${target}.`,
        scope: 'workspace',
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
        <div className="h-10 w-64 rounded-xl bg-[#0f172a] animate-pulse" />
        <div className="h-40 rounded-xl bg-[#0f172a] border border-slate-800 animate-pulse" />
      </div>
    )
  }

  if (!viewerPerms.canViewBilling) {
    return (
      <div className="max-w-3xl mx-auto py-12 px-4">
        <div
          data-billing-access-restricted="true"
          className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-8 text-center space-y-3"
        >
          <span className="ss-pill-amber inline-flex items-center">
            Workspace Billing Restricted
          </span>
          <h1 className="text-xl font-bold text-white">
            Billing &amp; Plan Settings Are Managed by Workspace Admins
          </h1>
          <p className="text-[15px] text-slate-300 max-w-md mx-auto leading-relaxed">
            Your current seat role does not include billing access. Ask a Workspace Admin to purchase Applicant ID Check Packs or update workspace billing.
          </p>
          <div className="pt-2">
            <Link
              href="/dashboard/employer/pipeline"
              className="inline-flex items-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition"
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
          className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber px-4 py-3 text-[13px] font-medium text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            View-Only Billing Access (Recruiter / HR): You can inspect workspace balances and active role usage. Ask a Workspace Admin to purchase packs or update billing.
          </span>
        </div>
      )}
      {/* Compact Operational Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Membership &amp; Billing
            </h1>
            <span
              className={
                isPaidWorkspace
                  ? 'ss-pill-emerald'
                  : 'ss-pill-amber'
              }
            >
              {isPaidWorkspace ? '● Employer Workspace Active ($99/mo)' : tierLabel}
            </span>
          </div>
          <p className="text-[15px] text-slate-400 mt-1.5">
            Flat-access Employer ATS billing: $99/mo Employer Workspace (Verification Included · Unlimited Team Seats) + $149 per active 30-day open role.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/employer/company?section=seats"
            className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 px-4 py-2 text-[13px] font-semibold text-slate-200 transition"
          >
            Manage Team Seats ($0/user)
          </Link>
          {isPaidWorkspace && viewerPerms.canMutateBilling && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={openStripePortal}
              className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-400 px-4 py-2 text-[13px] font-semibold text-emerald-300 transition cursor-pointer disabled:opacity-50"
            >
              {processingTarget === 'portal' ? 'Opening Portal...' : 'Stripe Billing Portal ↗'}
            </button>
          )}
        </div>
      </header>

      {/* Live Billing Telemetry Cards — Individual B2 Accent-Rail KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className={`rounded-xl border border-slate-800 bg-[#0f172a] ${
            isPaidWorkspace ? 'ss-rail-emerald' : 'ss-rail-amber'
          } p-5 flex flex-col justify-between`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-400">Workspace Plan</span>
            <span className={isPaidWorkspace ? 'ss-pill-emerald shrink-0' : 'ss-pill-amber shrink-0'}>
              {isPaidWorkspace ? 'Active' : 'Practice'}
            </span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-white mt-4">
            {isPaidWorkspace ? '$99' : '$0'}
            <span className="text-[15px] font-sans font-medium text-slate-400">/mo</span>
          </div>
          <div className="text-[13px] text-emerald-300 font-medium mt-3">
            {isPaidWorkspace ? 'Unlimited Team Seats ($0)' : 'Free Workspace Test-Drive'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-400">Active Open Roles</span>
            <span className={activeJobsCount > 0 ? 'ss-pill-emerald shrink-0' : 'ss-pill-slate shrink-0'}>
              {activeJobsCount > 0 ? 'Live' : '0 Live'}
            </span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-white mt-4">
            {activeJobsCount}
            <span className="text-[15px] font-sans font-medium text-slate-400 ml-1.5">
              {activeJobsCount === 1 ? 'Role' : 'Roles'}
            </span>
          </div>
          <div className="text-[13px] text-slate-400 mt-3">
            +$149 / 30d each · Stops on close
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-400">Unallocated Reserve</span>
            <span className="ss-pill-emerald shrink-0">Rollover</span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-emerald-300 mt-4" data-unallocated-reserve="true">
            {unallocatedReserve}
            <span className="text-[15px] font-sans font-medium text-slate-400 ml-1.5">Checks</span>
          </div>
          <div className="text-[13px] text-slate-400 mt-3">
            +25 base included per active role
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-slate-400">Monthly Run-Rate</span>
            <span className="ss-pill-slate shrink-0">$0 Fee</span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-white mt-4">
            ${estimatedMonthlyTotal}
            <span className="text-[15px] font-sans font-medium text-slate-400">/mo</span>
          </div>
          <div className="text-[13px] text-slate-400 mt-3">
            Direct W-2, Contract-to-Hire &amp; 1099 In-House Offers
          </div>
        </div>
      </div>

      {feedback && (!feedback.scope || feedback.scope === 'page') && (
        <ContextualAlert
          type={feedback.type}
          text={feedback.text}
          data-alert-scope="employer-billing-page"
        />
      )}

      {/* ACCORDION 1: Employer Workspace Subscription */}
      <section
        ref={registerPanelRef('workspace')}
        data-accordion-section="workspace"
        data-open={openSection === 'workspace' ? 'true' : 'false'}
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0b1220] overflow-hidden ${
          openSection === 'workspace' ? 'ss-rail-emerald' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('workspace')}
          data-accordion-trigger="workspace"
          aria-expanded={openSection === 'workspace'}
          onClick={() => toggleSection('workspace')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-white">
              1. Employer Workspace Subscription ($99/mo · Verification Included)
            </div>
            <div className="text-[13px] text-slate-400 truncate mt-0.5">
              {isPaidWorkspace
                ? 'Active — Company & Admin ID Verified, Unlimited Team Seats ($0/user), Branded Portal, Custom Reporting Studio & On-File Archive.'
                : 'Currently in your $0/mo free workspace test-drive — activate $99/mo Employer Workspace (verification included, zero separate activation fee) to go live.'}
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-semibold text-slate-300">
            {openSection === 'workspace' ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {openSection === 'workspace' && (
          <div className="px-5 pb-5 pt-4 border-t border-slate-800 space-y-4">
            {feedback && feedback.scope === 'workspace' && (
              <ContextualAlert
                type={feedback.type}
                text={feedback.text}
                data-alert-scope="employer-billing-workspace"
              />
            )}
            {isPaidWorkspace ? (
              <div
                data-active-workspace-card="true"
                className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-emerald-300">
                    <span>✓ $99/mo Employer Workspace Active</span>
                  </div>
                  <p className="text-[13px] text-slate-300 leading-relaxed">
                    Company &amp; Admin ID Verification included. Unlimited Team Seats ($0/user), live Branded Company Careers Portal, 24/7 Custom Reporting Studio, private On-File Archive, Ecosystem Search browsing, and Direct W-2, Contract-to-Hire &amp; 1099 In-House Offers are active.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('active_role_cycle')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'active_role_cycle'
                      ? 'Launching Stripe...'
                      : '+ Publish Active Role (+$149 / 30 days)'}
                  </button>
                  <Link
                    href="/dashboard/employer/company?section=seats"
                    className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-4 py-2.5 text-[13px] font-semibold text-emerald-300 transition"
                  >
                    Manage Team Seats ($0/user)
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-emerald-300">
                        Employer Workspace
                      </span>
                      <span className="text-3xl font-bold font-mono tabular-nums text-white">$99/mo</span>
                    </div>
                    <p className="text-[13px] text-slate-300 leading-relaxed">
                      Company &amp; Admin ID Verification is included with zero separate activation fee. Unlocks Unlimited Team Seats ($0/user), live Branded Careers Portal, 24/7 Custom Reporting Studio, private On-File Archive, Ecosystem Search browsing, and 2-way U.S. human support.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('employer_base')}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'employer_base'
                      ? 'Launching Stripe...'
                      : 'Activate Employer Workspace ($99/mo) →'}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-emerald-300">
                        Go Live + Start Hiring Now
                      </span>
                      <span className="text-3xl font-bold font-mono tabular-nums text-white">$248</span>
                    </div>
                    <p className="text-[13px] text-slate-300 leading-relaxed">
                      Activate your $99/mo Employer Workspace (verification included) together with your first +$149 30-day Active Open Role (includes 25 pre-gated Sponsored Stripe ID Checks and $0 unlimited single-profile 40%+ TrueFit™ Ecosystem Search outreach). Close the role anytime to drop right back to $99/mo.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('employer_base_plus_role')}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'employer_base_plus_role'
                      ? 'Launching Stripe...'
                      : 'Activate Workspace + First Active Role ($248) →'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ACCORDION 2: Active Open Roles (+$149 / 30-Day Cycle) */}
      <section
        ref={registerPanelRef('roles')}
        data-accordion-section="roles"
        data-open={openSection === 'roles' ? 'true' : 'false'}
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0b1220] overflow-hidden ${
          openSection === 'roles' ? 'ss-rail-emerald' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('roles')}
          data-accordion-trigger="roles"
          aria-expanded={openSection === 'roles'}
          onClick={() => toggleSection('roles')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-white">
              2. Active Open Roles (+$149 / 30-Day Active Hiring Cycle)
            </div>
            <div className="text-[13px] text-slate-400 truncate mt-0.5">
              {activeJobsCount} active {activeJobsCount === 1 ? 'role' : 'roles'} live
              {paidRoleCredits > 0 ? ` · ${paidRoleCredits} prepaid role cycle(s) ready` : ''} · Closing any role stops auto-renewal &amp; returns unused paid checks to reserve.
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-semibold text-slate-300">
            {openSection === 'roles' ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {openSection === 'roles' && (
          <div className="px-5 pb-5 pt-4 border-t border-slate-800 space-y-4">
            {feedback && feedback.scope === 'roles' && (
              <ContextualAlert
                type={feedback.type}
                text={feedback.text}
                data-alert-scope="employer-billing-roles"
              />
            )}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[13px] text-slate-300 max-w-2xl leading-relaxed">
                Each active role bills <strong className="text-white">$149 per 30-day cycle</strong> with{' '}
                <strong className="text-emerald-300">25 pre-gated Sponsored Stripe ID Checks</strong> + $0 single-profile 40%+ TrueFit™ Ecosystem Search outreach. Close any role anytime to stop renewal immediately and roll unused paid checks back to your Unallocated Reserve Bucket.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  href="/dashboard/employer/roles"
                  className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 px-4 py-2 text-[13px] font-semibold text-white transition"
                >
                  Open Roles Manager →
                </Link>
                {isPaidWorkspace && (
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => launchCheckout('active_role_cycle')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {processingTarget === 'active_role_cycle'
                      ? 'Launching Stripe...'
                      : '+ Add Active Role ($149/30d)'}
                  </button>
                )}
              </div>
            </div>

            {activeRoles.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 text-center text-[13px] text-slate-400">
                No active open roles right now. Publish a role from Roles Manager when you are ready to hire (+$149 / 30 days).
              </div>
            ) : (
              <div className="space-y-3" data-active-roles-billing-list="true">
                {activeRoles.map((role) => (
                  <div
                    key={role.id}
                    data-billing-role-row={role.id}
                    className={`rounded-xl border border-slate-800 bg-[#0f172a] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      role.isDisplayedDepleted
                        ? 'ss-rail-rose'
                        : role.isLowBalance || !role.autoRenew
                        ? 'ss-rail-amber'
                        : 'ss-rail-emerald'
                    }`}
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-bold text-white truncate">
                          {role.title}
                        </span>
                        <span
                          className={
                            role.visibilityMode === 'confidential'
                              ? 'ss-pill-amber'
                              : 'ss-pill-emerald'
                          }
                        >
                          {role.visibilityMode === 'confidential' ? 'Confidential Role' : 'Public Branded'}
                        </span>
                        <span
                          className={
                            !role.autoRenew || role.isUrgent
                              ? 'ss-pill-amber'
                              : 'ss-pill-slate'
                          }
                        >
                          ⏱ {role.countdownLabel} · {role.renewalDateLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-400">
                        <span
                          className={
                            role.isDisplayedDepleted
                              ? 'ss-pill-rose'
                              : role.isLowBalance
                              ? 'ss-pill-amber'
                              : 'ss-pill-emerald'
                          }
                        >
                          {role.displayedRemaining} Remaining
                        </span>
                        <span className="ss-pill-slate font-mono">
                          {role.totalCap} Allocated ({role.baseLimit} base
                          {role.assignedPackChecks > 0 ? ` + ${role.assignedPackChecks} pack` : ''})
                        </span>
                        <span className="ss-pill-sky font-mono">
                          {Math.max(0, role.totalCap - role.displayedRemaining)} Used
                        </span>
                        {role.isDisplayedDepleted ? (
                          <span className="ss-pill-rose">
                            Top-Up Needed
                          </span>
                        ) : role.isLowBalance ? (
                          <span className="ss-pill-amber">
                            Low Balance
                          </span>
                        ) : null}
                        <span className={role.autoRenew ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                          {role.autoRenew ? '● Auto-Renew On ($149 / 30d)' : '● Auto-Renew Off'}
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
                        className="rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 px-3.5 py-2 text-[13px] font-semibold text-emerald-300 transition cursor-pointer"
                      >
                        + Assign Checks
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleCloseRole(role)}
                        className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-rose-500/50 hover:text-rose-200 px-3.5 py-2 text-[13px] font-semibold text-slate-300 transition cursor-pointer disabled:opacity-50"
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
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0b1220] overflow-hidden ${
          openSection === 'bridge_packs' ? 'ss-rail-emerald' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('bridge_packs')}
          data-accordion-trigger="bridge_packs"
          aria-expanded={openSection === 'bridge_packs'}
          onClick={() => toggleSection('bridge_packs')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-white">
              3. Applicant ID Check Reserve &amp; Packs
            </div>
            <div className="text-[13px] text-slate-400 truncate mt-0.5">
              Unallocated Reserve Bucket: {unallocatedReserve} paid checks ready to assign · 25 Checks ($50), 50 Checks ($95), 150 Checks ($270).
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-semibold text-slate-300">
            {openSection === 'bridge_packs' ? 'Collapse' : 'Expand'}
          </span>
        </button>

        {openSection === 'bridge_packs' && (
          <div className="px-5 pb-5 pt-4 border-t border-slate-800 space-y-5">
            {feedback && feedback.scope === 'bridge_packs' && (
              <ContextualAlert
                type={feedback.type}
                text={feedback.text}
                data-alert-scope="employer-billing-packs"
              />
            )}
            {/* Prominent Unallocated Reserve Bucket Banner */}
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold text-emerald-400">
                  Unallocated Reserve Bucket
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-white mt-0.5">
                  {unallocatedReserve}{' '}
                  <span className="text-[15px] font-sans font-semibold text-slate-300">
                    Paid Checks Ready to Assign
                  </span>
                </div>
                <p className="text-[13px] text-slate-400 mt-1">
                  Checks stay strictly isolated per role—one busy role can never drain another role or your reserve. Unused paid checks roll right back here when a role closes.
                </p>
              </div>
              {activeRoles.length > 0 && unallocatedReserve > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSplitEvenly}
                    className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3.5 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer"
                  >
                    Split Evenly Across Active Roles
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAssignAllToRole(activeRoles[0].id)}
                    className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3.5 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer"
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
                  <div className="text-[13px] font-semibold text-slate-200">
                    Assign &amp; Distribute Reserve Checks
                  </div>
                  <div
                    className={`text-[13px] font-semibold ${
                      allocExceedsReserve ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {allocExceedsReserve
                      ? `Exceeds reserve by ${plannedAllocTotal - unallocatedReserve} checks`
                      : `Remaining in Reserve after allocation: ${remainingAfterAlloc}`}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0b1220] divide-y divide-slate-800 overflow-hidden">
                  {activeRoles.map((role) => (
                    <div
                      key={role.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-white truncate">
                          {role.title}
                        </div>
                        <div className="text-[13px] text-slate-400 font-mono">
                          Current: {role.used} / {role.totalCap} ({role.baseLimit} base + {role.assignedPackChecks} assigned)
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <label className="text-[13px] font-medium text-slate-400">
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
                          className="w-24 rounded-xl border border-slate-800 bg-[#020617] px-3 py-1.5 text-[13px] font-mono font-semibold text-white text-right focus:border-emerald-500 focus:outline-none disabled:opacity-40"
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
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-4 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer"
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
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#0f172a] px-4 py-3">
                <label
                  htmlFor="bridge-pack-target"
                  className="text-[13px] font-semibold text-slate-200"
                >
                  Deliver new pack to:
                </label>
                <select
                  id="bridge-pack-target"
                  value={packTargetJobId}
                  onChange={(e) => setPackTargetJobId(e.target.value)}
                  className="rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] font-medium text-white focus:border-emerald-500 focus:outline-none"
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
                    className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-emerald-300">
                          {pack.shortLabel.split(' (')[0]}
                        </span>
                        <span className="ss-pill-slate font-mono">
                          {pack.perCheckLabel}
                        </span>
                      </div>
                      <div className="text-3xl font-bold font-mono tabular-nums text-white mt-3">
                        {pack.priceFormatted}
                      </div>
                      <div className="text-[13px] font-medium text-slate-300 mt-1.5">
                        +{pack.checks} Rollover Applicant ID Checks
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => launchCheckout(pack.id)}
                      className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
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
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] font-semibold text-amber-300">
            Local QA Controls (Dev Only) · Org: {orgData?.name || 'N/A'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => handleQaSwitch('free')}
              className="rounded-xl border border-slate-800 bg-[#0f172a] hover:border-amber-400 px-3.5 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer"
            >
              Set Free Test-Drive ($0/mo)
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => handleQaSwitch('employer_base')}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-[13px] font-semibold text-white cursor-pointer"
            >
              Set Employer Workspace ($99/mo)
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
