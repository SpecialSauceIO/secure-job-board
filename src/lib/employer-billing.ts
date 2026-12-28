import {
  INSTANT_BLOCKED_EMPLOYER_DOMAIN_SET,
  isInstantBlockedEmployerDomain,
} from '@/lib/employer-domain-client'

export type EmployerWorkspaceTierId =
  | 'free'
  | 'practice_mode'
  | 'employer_base'
  | 'starter'
  | 'growth'
  | 'enterprise'

export type BridgeTopUpPackId =
  | 'bridge_pack_25'
  | 'bridge_pack_50'
  | 'bridge_pack_150'

export const CONSUMER_EMAIL_DOMAINS = INSTANT_BLOCKED_EMPLOYER_DOMAIN_SET

export function isBlockedConsumerEmailDomain(
  email?: string | null,
  qaBypassList?: Array<string | { email?: string | null }> | null
): boolean {
  return isInstantBlockedEmployerDomain(email, qaBypassList)
}

export const PAID_EMPLOYER_TIERS = new Set<string>([
  'employer_base',
  'starter',
  'growth',
  'enterprise',
])

export function isPaidEmployerWorkspaceTier(tier?: string | null): boolean {
  return PAID_EMPLOYER_TIERS.has(String(tier || '').trim().toLowerCase())
}

export function normalizeEmployerWorkspaceTier(
  tier?: string | null
): EmployerWorkspaceTierId {
  const norm = String(tier || '').trim().toLowerCase()
  if (norm === 'employer_base' || norm === 'base' || norm === 'workspace') {
    return 'employer_base'
  }
  if (norm === 'starter' || norm === 'growth' || norm === 'enterprise') {
    return norm
  }
  return 'free'
}

export function isActivePaidEmployerOrg(
  org:
    | {
        subscription_status?: string | null
        subscription_tier?: string | null
        description?: string | null
      }
    | null
    | undefined
): boolean {
  if (!org) return false
  const status = String(org.subscription_status || '').trim().toLowerCase()
  const tier = String(org.subscription_tier || '').trim().toLowerCase()
  const descMatch = String(org.description || '').match(
    /\[TIER:(free|practice_mode|explorer|employer_base|starter|growth|enterprise)\]/i
  )
  const descTier = descMatch ? descMatch[1].toLowerCase() : ''
  const effectiveTier = isPaidEmployerWorkspaceTier(descTier)
    ? descTier
    : isPaidEmployerWorkspaceTier(tier)
    ? tier
    : ''
  return status === 'active' && Boolean(effectiveTier)
}

export function isPracticeModeEmployerOrg(
  org:
    | {
        subscription_status?: string | null
        subscription_tier?: string | null
        description?: string | null
      }
    | null
    | undefined
): boolean {
  return !isActivePaidEmployerOrg(org)
}

export const EMPLOYER_BASE_WORKSPACE = {
  id: 'employer_base' as const,
  name: 'Special Sauce — Employer Workspace ($99/mo · Verification Included)',
  shortLabel: 'Employer Workspace ($99/mo)',
  priceCents: 9900,
  priceFormatted: '$99/mo',
  envVar: 'STRIPE_PRICE_EMPLOYER_BASE_99',
  defaultPriceId: '',
  maxSeats: 999,
  description:
    '$99/mo Employer Workspace Subscription (Company & Admin ID Verification Included): Unlimited Team Seats ($0/user), live /careers/[slug] Company Careers Portal, 24/7 Custom Reporting Studio, private On-File Archive, Ecosystem Search browsing, and full in-house Direct W-2, Contract-to-Hire, and 1099 / C2C offer records.',
}

export const ACTIVE_ROLE_CYCLE = {
  id: 'active_role_cycle' as const,
  name: 'Special Sauce — Active Open Role (+$149 / 30-Day Active Hiring Cycle)',
  shortLabel: 'Active Open Role (+$149 / 30 days)',
  priceCents: 14900,
  priceFormatted: '$149 / 30 days',
  cycleDays: 30,
  sponsoredChecksIncluded: 25,
  envVar: 'STRIPE_PRICE_ACTIVE_ROLE_149',
  defaultPriceId: '',
  description:
    '+$149 per Active Open Role (30-day active hiring cycle): Includes 25 pre-gated Sponsored Stripe Identity Checks (0 consumed on Pre-ID logistics blocks, sub-40% TrueFit™ mismatches, or already-verified Fast Pass Professionals) plus $0 unlimited single-profile 40%+ TrueFit™ Ecosystem Search outreach while open. Closing or filling a role stops auto-renewal immediately.',
}

export const EMPLOYER_BRIDGE_TOPUP_PACKS: Record<
  BridgeTopUpPackId,
  {
    id: BridgeTopUpPackId
    name: string
    shortLabel: string
    checks: number
    priceCents: number
    priceFormatted: string
    perCheckLabel: string
    envVar: string
    defaultPriceId: string
    description: string
  }
> = {
  bridge_pack_25: {
    id: 'bridge_pack_25',
    name: '25 Applicant ID Check Pack (+25 Rollover ID Checks)',
    shortLabel: '25 ID Check Pack ($50)',
    checks: 25,
    priceCents: 5000,
    priceFormatted: '$50',
    perCheckLabel: '$2.00/ID check',
    envVar: 'STRIPE_PRICE_BRIDGE_PACK_25',
    defaultPriceId: '',
    description:
      '+25 non-expiring rollover Applicant ID Checks ($2.00/check). Assign directly to an active role or hold in your Unallocated Reserve Bucket to split across roles anytime.',
  },
  bridge_pack_50: {
    id: 'bridge_pack_50',
    name: '50 Applicant ID Check Pack (+50 Rollover ID Checks)',
    shortLabel: '50 ID Check Pack ($95)',
    checks: 50,
    priceCents: 9500,
    priceFormatted: '$95',
    perCheckLabel: '$1.90/ID check',
    envVar: 'STRIPE_PRICE_BRIDGE_PACK_50',
    defaultPriceId: '',
    description:
      '+50 non-expiring rollover Applicant ID Checks ($1.90/check). Assign directly to an active role or hold in your Unallocated Reserve Bucket to split across roles anytime.',
  },
  bridge_pack_150: {
    id: 'bridge_pack_150',
    name: '150 Applicant ID Check Pack (+150 Rollover ID Checks)',
    shortLabel: '150 ID Check Pack ($270)',
    checks: 150,
    priceCents: 27000,
    priceFormatted: '$270',
    perCheckLabel: '$1.80/ID check',
    envVar: 'STRIPE_PRICE_BRIDGE_PACK_150',
    defaultPriceId: '',
    description:
      '+150 non-expiring rollover Applicant ID Checks ($1.80/check). Assign directly to an active role or hold in your Unallocated Reserve Bucket to split across roles anytime.',
  },
}

// ============================================================================
// ORG UNALLOCATED RESERVE BUCKET ([BRIDGE_RESERVE:N] with legacy [BRIDGE_PACK_CHECKS:N] read)
// ============================================================================
export function parseBridgeReserveTag(desc?: string | null): number {
  const raw = String(desc || '')
  const resMatch = raw.match(/\[BRIDGE_RESERVE:(\d+)\]/i)
  if (resMatch) return Math.max(0, parseInt(resMatch[1], 10) || 0)
  const legacyMatch = raw.match(/\[BRIDGE_PACK_CHECKS:(\d+)\]/i)
  return legacyMatch ? Math.max(0, parseInt(legacyMatch[1], 10) || 0) : 0
}

export function upsertBridgeReserveTag(
  desc: string | null | undefined,
  checks: number
): string {
  const cleanCount = Math.max(0, Math.floor(checks || 0))
  const base = String(desc || '')
    .replace(/\s*\[BRIDGE_RESERVE:\d+\]/gi, '')
    .replace(/\s*\[BRIDGE_PACK_CHECKS:\d+\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleanCount <= 0) return base
  return `${base} [BRIDGE_RESERVE:${cleanCount}]`.replace(/\s+/g, ' ').trim()
}

// Backward-compatible aliases
export const parseBridgePackChecksTag = parseBridgeReserveTag
export const upsertBridgePackChecksTag = upsertBridgeReserveTag

export function getOrgUnallocatedBridgeReserve(
  org:
    | {
        description?: string | null
        sponsored_verifications_rollover_balance?: number | null
      }
    | null
    | undefined
): number {
  const raw = String(org?.description || '')
  const hasExplicitReserveTag = /\[BRIDGE_RESERVE:(\d+)\]/i.test(raw)
  const tagVal = parseBridgeReserveTag(raw)
  const colVal = Math.max(
    0,
    Math.floor(Number(org?.sponsored_verifications_rollover_balance || 0))
  )
  // If explicit [BRIDGE_RESERVE:N] tag is present, trust it when synchronized; otherwise take max with column
  return hasExplicitReserveTag ? tagVal : Math.max(tagVal, colVal)
}

export const getOrgRolloverBridgeChecksBalance = getOrgUnallocatedBridgeReserve

export function parsePaidRoleCycleCreditsTag(desc?: string | null): number {
  const m = String(desc || '').match(/\[PAID_ROLE_CREDITS:(\d+)\]/i)
  return m ? Math.max(0, parseInt(m[1], 10) || 0) : 0
}

export function upsertPaidRoleCycleCreditsTag(
  desc: string | null | undefined,
  count: number
): string {
  const cleanCount = Math.max(0, Math.floor(count || 0))
  const base = String(desc || '')
    .replace(/\s*\[PAID_ROLE_CREDITS:\d+\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleanCount <= 0) return base
  return `${base} [PAID_ROLE_CREDITS:${cleanCount}]`.replace(/\s+/g, ' ').trim()
}

// ============================================================================
// PER-ROLE CHECK ACCOUNTING, DISPLAY LEDGER & HIDDEN GRACE CUSHION
// ============================================================================
export const HIDDEN_ID_CHECK_GRACE_CUSHION = 10

export interface RoleCheckBudget {
  baseLimit: number
  assignedPackChecks: number
  totalCap: number
  totalAllocated: number
  used: number
  usedOrReserved: number
  displayedUsed: number
  displayedRemaining: number
  hardCapRemaining: number
  isLowBalance: boolean
  isDisplayedDepleted: boolean
  isHardCapReached: boolean
  baseUsed: number
  paidUsed: number
  baseRemaining: number
  paidRemaining: number
  totalRemaining: number
}

export interface PublicRoleCheckDisplay {
  baseLimit: number
  assignedPackChecks: number
  totalAllocated: number
  displayedUsed: number
  displayedRemaining: number
  isLowBalance: boolean
  isDisplayedDepleted: boolean
}

export function getRoleCheckBudget(jobRowOrMeta: any): RoleCheckBudget {
  const rawReqs = Array.isArray(jobRowOrMeta?.structured_requirements)
    ? jobRowOrMeta.structured_requirements
    : null
  const meta = rawReqs
    ? rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    : jobRowOrMeta || {}

  const explicitBase = Number(meta?.base_checks_limit)
  const baseLimit =
    Number.isFinite(explicitBase) && explicitBase > 0 ? Math.floor(explicitBase) : 25
  const assignedPackChecks = Math.max(
    0,
    Math.floor(Number(meta?.assigned_pack_checks) || 0)
  )
  const totalAllocated = baseLimit + assignedPackChecks
  const totalCap = totalAllocated
  const rawUsed = Math.max(0, Math.floor(Number(meta?.sponsored_used) || 0))
  const rawReserved = Math.max(0, Math.floor(Number(meta?.sponsored_reserved) || 0))
  const usedOrReserved = rawUsed + rawReserved
  const used = usedOrReserved

  const displayedRemaining = Math.max(0, totalAllocated - usedOrReserved)
  const displayedUsed = Math.min(totalAllocated, usedOrReserved)
  const hardCapRemaining = Math.max(
    0,
    totalAllocated + HIDDEN_ID_CHECK_GRACE_CUSHION - usedOrReserved
  )
  const isLowBalance = displayedRemaining >= 1 && displayedRemaining <= 5
  const isDisplayedDepleted = displayedRemaining === 0
  const isHardCapReached = hardCapRemaining === 0

  const baseUsed = Math.min(baseLimit, usedOrReserved)
  const paidUsed = Math.max(0, usedOrReserved - baseLimit)
  const baseRemaining = Math.max(0, baseLimit - baseUsed)
  const paidRemaining = Math.max(0, assignedPackChecks - paidUsed)
  const totalRemaining = displayedRemaining

  return {
    baseLimit,
    assignedPackChecks,
    totalCap,
    totalAllocated,
    used,
    usedOrReserved,
    displayedUsed,
    displayedRemaining,
    hardCapRemaining,
    isLowBalance,
    isDisplayedDepleted,
    isHardCapReached,
    baseUsed,
    paidUsed,
    baseRemaining,
    paidRemaining,
    totalRemaining,
  }
}

export function getPublicRoleCheckDisplay(jobRowOrMeta: any): PublicRoleCheckDisplay {
  const b = getRoleCheckBudget(jobRowOrMeta)
  return {
    baseLimit: b.baseLimit,
    assignedPackChecks: b.assignedPackChecks,
    totalAllocated: b.totalAllocated,
    displayedUsed: b.displayedUsed,
    displayedRemaining: b.displayedRemaining,
    isLowBalance: b.isLowBalance,
    isDisplayedDepleted: b.isDisplayedDepleted,
  }
}

export function computeRoleCloseReserveRollback(jobRowOrMeta: any): {
  alreadyReconciled: boolean
  totalUsed: number
  paidUsed: number
  currentAssignedPackChecks: number
  unusedPaidToReturn: number
  nextAssignedPackChecks: number
} {
  const rawReqs = Array.isArray(jobRowOrMeta?.structured_requirements)
    ? jobRowOrMeta.structured_requirements
    : null
  const meta = rawReqs
    ? rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    : jobRowOrMeta || {}

  const alreadyReconciled = Boolean(meta?.reserve_reconciled_at)
  const budget = getRoleCheckBudget(meta)
  const unusedPaidToReturn = alreadyReconciled
    ? 0
    : Math.max(0, budget.assignedPackChecks - budget.paidUsed)

  return {
    alreadyReconciled,
    totalUsed: budget.used,
    paidUsed: budget.paidUsed,
    currentAssignedPackChecks: budget.assignedPackChecks,
    unusedPaidToReturn,
    nextAssignedPackChecks: alreadyReconciled
      ? budget.assignedPackChecks
      : Math.min(budget.assignedPackChecks, budget.paidUsed),
  }
}

// ============================================================================
// 30-DAY PAID CYCLE COUNTDOWN TIMER
// ============================================================================
export interface ActiveRoleCycleStatus {
  remainingDays: number
  remainingHours: number
  formattedCountdown: string
  renewalDateLabel: string
  isUrgent: boolean
  autoRenew: boolean
  cycleStartedAtIso: string
  cycleEndsAtIso: string
}

export function computeActiveRoleCycleStatus(
  job: {
    created_at?: string | null
    is_active?: boolean | null
    structured_requirements?: unknown
  },
  nowMs: number = Date.now()
): ActiveRoleCycleStatus {
  const reqs = Array.isArray(job?.structured_requirements)
    ? job.structured_requirements
    : []
  const meta =
    reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}

  const CYCLE_MS = 30 * 24 * 60 * 60 * 1000
  const autoRenew = meta.auto_renew !== false && job?.is_active !== false

  const rawStart =
    meta.active_role_cycle_started_at ||
    meta.cycle_started_at ||
    meta.renewed_at ||
    meta.published_at ||
    job?.created_at ||
    new Date(nowMs).toISOString()

  let startMs = Date.parse(String(rawStart))
  if (Number.isNaN(startMs) || startMs <= 0) startMs = nowMs

  const rawEnd = meta.active_role_cycle_ends_at || meta.cycle_ends_at || null
  let endMs = rawEnd ? Date.parse(String(rawEnd)) : NaN

  if (Number.isNaN(endMs) || endMs <= 0) {
    // Derive current 30-day rolling cycle window cleanly so existing roles always show 0d–30d remaining
    if (nowMs >= startMs) {
      const elapsedCycles = Math.floor((nowMs - startMs) / CYCLE_MS)
      startMs = startMs + elapsedCycles * CYCLE_MS
    }
    endMs = startMs + CYCLE_MS
  }

  const diffMs = Math.max(0, endMs - nowMs)
  const totalHours = Math.floor(diffMs / (60 * 60 * 1000))
  const remainingDays = Math.floor(totalHours / 24)
  const remainingHours = totalHours % 24
  const padHrs = String(remainingHours).padStart(2, '0')
  const formattedCountdown = `${remainingDays}d ${padHrs}h left`
  const isUrgent = totalHours < 72

  const endDateFormatted = new Date(endMs).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/Chicago',
  })

  const renewalDateLabel = autoRenew
    ? `Renews ${endDateFormatted}`
    : `Ends ${endDateFormatted} · Auto-renew off`

  return {
    remainingDays,
    remainingHours,
    formattedCountdown,
    renewalDateLabel,
    isUrgent,
    autoRenew,
    cycleStartedAtIso: new Date(startMs).toISOString(),
    cycleEndsAtIso: new Date(endMs).toISOString(),
  }
}

export interface RoleCycleBillingMeta {
  active_role_stripe_subscription_id: string | null
  active_role_cycle_started_at: string | null
  active_role_cycle_ends_at: string | null
  auto_renew: boolean
  closed_at: string | null
  sponsored_cap: number
  sponsored_used: number
  assigned_pack_checks: number
}

export function extractRoleCycleBillingMeta(
  structuredRequirements: unknown
): RoleCycleBillingMeta {
  const reqs = Array.isArray(structuredRequirements) ? structuredRequirements : []
  const meta =
    reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
  const budget = getRoleCheckBudget(meta)
  return {
    active_role_stripe_subscription_id:
      typeof meta.active_role_stripe_subscription_id === 'string' &&
      meta.active_role_stripe_subscription_id.trim()
        ? meta.active_role_stripe_subscription_id.trim()
        : null,
    active_role_cycle_started_at:
      typeof meta.active_role_cycle_started_at === 'string'
        ? meta.active_role_cycle_started_at
        : null,
    active_role_cycle_ends_at:
      typeof meta.active_role_cycle_ends_at === 'string'
        ? meta.active_role_cycle_ends_at
        : null,
    auto_renew: meta.auto_renew === true,
    closed_at: typeof meta.closed_at === 'string' ? meta.closed_at : null,
    sponsored_cap: budget.totalCap,
    sponsored_used: budget.used,
    assigned_pack_checks: budget.assignedPackChecks,
  }
}

export function buildClosedRoleRequirements(
  structuredRequirements: unknown,
  nowIso: string = new Date().toISOString(),
  rollback?: {
    nextAssignedPackChecks?: number
    returnedToReserveChecks?: number
  }
): any[] {
  const reqs = Array.isArray(structuredRequirements) ? structuredRequirements : []
  let foundMeta = false
  const nextReqs = reqs.map((item: any) => {
    if (item && typeof item === 'object' && item._ss_job_meta === true) {
      foundMeta = true
      return {
        ...item,
        auto_renew: false,
        closed_at: nowIso,
        auto_renew_halted_at: nowIso,
        ...(typeof rollback?.nextAssignedPackChecks === 'number'
          ? {
              assigned_pack_checks: rollback.nextAssignedPackChecks,
              sponsored_cap: 25 + rollback.nextAssignedPackChecks,
            }
          : {}),
        ...(typeof rollback?.returnedToReserveChecks === 'number'
          ? {
              returned_to_reserve_checks: rollback.returnedToReserveChecks,
              reserve_reconciled_at: item.reserve_reconciled_at || nowIso,
            }
          : {}),
      }
    }
    return item
  })
  if (!foundMeta) {
    nextReqs.push({
      _ss_job_meta: true,
      auto_renew: false,
      closed_at: nowIso,
      auto_renew_halted_at: nowIso,
      ...(typeof rollback?.nextAssignedPackChecks === 'number'
        ? {
            assigned_pack_checks: rollback.nextAssignedPackChecks,
            sponsored_cap: 25 + rollback.nextAssignedPackChecks,
          }
        : {}),
      ...(typeof rollback?.returnedToReserveChecks === 'number'
        ? {
            returned_to_reserve_checks: rollback.returnedToReserveChecks,
            reserve_reconciled_at: nowIso,
          }
        : {}),
    })
  }
  return nextReqs
}
