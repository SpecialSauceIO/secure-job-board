import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
import {
  resolveEmployerTierInfo,
} from '@/app/dashboard/actions'
import { releaseSponsorExclusivityForCandidates } from '@/lib/server/internal-ats-helpers'
import { checkEmployerSilentUnlockQuota } from '@/app/dashboard/messaging-actions'
import {
  listEmployerTalentShieldLinks,
  revokeEmployerTalentShieldLink,
} from '@/lib/inbound-shield'
import {
  getOpsServiceClient,
  getFoundingEmployerOfferStatus,
  findFoundingOfferRedemption,
  markFoundingLaunchRoleConsumed,
} from '@/lib/ops-bridge'
import {
  EXTRA_PROTECTED_ROLE_SLOT,
  consumeOverflowRoleSlot,
  parseRolePassInventory,
} from '@/lib/sponsored-verification'
import { normalizeIndustryVertical } from '@/constants/industries'
import {
  resolveRoleSeatSummary,
  sumActiveRoleSlots,
} from '@/constants/availability'
import {
  extractRoleBridgeJobMeta,
  isMirroredRoleFresh,
} from '@/lib/inbound-shield'
import EmployerAtsRolesWorkspaceClient, {
  AtsRoleListItem,
} from '@/components/EmployerAtsRolesWorkspaceClient'
import {
  ACTIVE_ROLE_CYCLE,
  computeActiveRoleCycleStatus,
  getOrgUnallocatedBridgeReserve,
  getPublicRoleCheckDisplay,
  isPaidEmployerWorkspaceTier,
} from '@/lib/employer-billing'
import { getPracticeSampleRoles } from '@/lib/employer-practice-samples'
import { haltActiveRoleAutoRenewal } from '@/lib/employer-billing-server'
import { extractRoleAtsMeta, parseCompanyPortalConfig } from '@/lib/employer-ats'
import {
  EmployerAtsRole,
  canSeatAccessJob,
  extractRoleTeamAssignments,
  normalizeEmployerAtsRole,
  parseStoredSeatsFromOrgDescription,
  resolveEffectiveEmployerRole,
  resolveEmployerSeatAccess,
  sanitizeSeatDisplayName,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import EmployerRestrictedAccessPanel from '@/components/EmployerRestrictedAccessPanel'
import { EnrichedEmployerJobRow } from '@/components/EmployerJobsTableClient'

export const dynamic = 'force-dynamic'

const JOB_EXPIRATION_DAYS = 30
const RENEWAL_WINDOW_DAYS = 5
const MAX_JOB_RENEWALS = 2

function enrichJobForManagementTable(job: any): EnrichedEmployerJobRow {
  const rawReqs = Array.isArray(job?.structured_requirements)
    ? job.structured_requirements
    : []
  const metaItem =
    rawReqs.find(
      (r: any) => r && typeof r === 'object' && r._ss_job_meta === true
    ) || {}
  const visibleReqs = rawReqs.filter(
    (r: any) =>
      r &&
      typeof r === 'object' &&
      !r._ss_job_meta &&
      (r.skill || r.name) &&
      !String(r.skill || r.name).startsWith('__SS_')
  )

  const baseTimestamp =
    metaItem.renewed_at || job?.created_at || new Date().toISOString()
  const startMs = new Date(baseTimestamp).getTime()
  const expiresMs = startMs + JOB_EXPIRATION_DAYS * 24 * 60 * 60 * 1000
  const diffMs = expiresMs - Date.now()
  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
  const isExpired = diffMs <= 0

  const payType: 'annual' | 'hourly' =
    metaItem.pay_type === 'hourly' ||
    (job?.salary_max && job.salary_max > 0 && job.salary_max <= 500)
      ? 'hourly'
      : 'annual'

  const formatAmount = (val?: number | null) => {
    if (!val || isNaN(Number(val))) return null
    const num = Number(val)
    if (payType === 'hourly') return `$${num.toLocaleString()}`
    if (num >= 1000) {
      const kVal = num / 1000
      return `$${Number.isInteger(kVal) ? kVal : kVal.toFixed(1)}k`
    }
    return `$${num.toLocaleString()}`
  }

  const minStr = formatAmount(job?.salary_min)
  const maxStr = formatAmount(job?.salary_max)
  const unitSuffix = payType === 'hourly' ? '/hr' : '/yr'

  let formattedPay = 'Pay Open'
  if (minStr && maxStr) {
    formattedPay = `${minStr} – ${maxStr} ${unitSuffix}`
  } else if (minStr) {
    formattedPay = `${minStr}+ ${unitSuffix}`
  } else if (maxStr) {
    formattedPay = `Up to ${maxStr} ${unitSuffix}`
  }

  const rawMax = Number(job?.salary_max) || Number(job?.salary_min) || 0
  const rawMin = Number(job?.salary_min) || Number(job?.salary_max) || 0
  const annualizedMaxPay = payType === 'hourly' ? rawMax * 2080 : rawMax
  const annualizedMinPay = payType === 'hourly' ? rawMin * 2080 : rawMin

  const allRoleApps = Array.isArray(job?.applications) ? job.applications : []
  const seatSummary = resolveRoleSeatSummary(
    { ...job, is_active: Boolean(job?.is_active && !isExpired) },
    allRoleApps
  )
  const inboundApps = allRoleApps.filter(
    (a: any) => a.initiated_by !== 'employer'
  )
  const applicantCount = inboundApps.length

  const unactionedApplicantCount = inboundApps.filter((a: any) => {
    const st = String(a?.status || 'pending').toLowerCase()
    if (st === 'rejected' || st === 'declined') return false
    const md = a?.match_data || {}
    const msgs = Array.isArray(md.messages) ? md.messages : []
    const hasEmployerMsg =
      Boolean(md.employer_messaged_at) ||
      msgs.some((m: any) => m && m.sender_role === 'employer')
    const hasCandidateReply =
      Boolean(md.candidate_vault_released) ||
      msgs.some((m: any) => m && m.sender_role === 'candidate')
    if (md.employer_boilerplate_blast === true && !hasCandidateReply) {
      return true
    }
    return !hasEmployerMsg
  }).length

  const renewalCount = Math.max(0, Number(metaItem.renewal_count) || 0)

  const rawIndustry = metaItem.industry || job?.industry || ''
  const normalizedIndustry = rawIndustry
    ? normalizeIndustryVertical(rawIndustry)
    : ''

  return {
    id: String(job.id),
    title: job.title || 'Untitled Role',
    work_model: job.work_model || 'hybrid',
    created_at: job.created_at || new Date().toISOString(),
    is_active: Boolean(job.is_active && !isExpired),
    salary_min: job.salary_min ?? null,
    salary_max: job.salary_max ?? null,
    pay_type: payType,
    formattedPay,
    annualizedMaxPay,
    annualizedMinPay,
    location: metaItem.location || '',
    employmentType: metaItem.employment_type || 'Full-Time (W-2)',
    industry: normalizedIndustry,
    applicantCount,
    unactionedApplicantCount,
    renewalCount,
    maxRenewals: MAX_JOB_RENEWALS,
    inRenewalWindow: Boolean(isExpired || !job.is_active || daysRemaining <= RENEWAL_WINDOW_DAYS),
    daysRemaining,
    isExpired,
    expiresAtIso: new Date(expiresMs).toISOString(),
    renewedAtIso: metaItem.renewed_at || null,
    isPracticeDraft: Boolean(metaItem.practice_draft === true && !job.is_active),
    sponsoredCap: [10, 25, 50, 100].includes(Number(metaItem.sponsored_cap)) ? Number(metaItem.sponsored_cap) : 25,
    sponsoredUsed: Math.max(0, Math.floor(Number(metaItem.sponsored_used) || 0)),
    rolePassTier: typeof metaItem.role_pass_tier === 'string' ? metaItem.role_pass_tier : 'role_25',
    openingsCount: seatSummary.openingsCount,
    filledCount: seatSummary.filledCount,
    remainingOpenings: seatSummary.remainingOpenings,
    activeSlotsUsed: seatSummary.activeSlotsUsed,
    mirrorToDirectory: extractRoleBridgeJobMeta(job?.structured_requirements).mirror_to_directory,
    isMirroredDirectoryFresh: isMirroredRoleFresh(
      extractRoleBridgeJobMeta(job?.structured_requirements),
      job?.created_at
    ),
    bridgeGateMode: extractRoleBridgeJobMeta(job?.structured_requirements).bridge_gate_mode,
    skillsString: [
      ...visibleReqs.map((r: any) => r.skill || r.name || ''),
      metaItem.required_certifications || job?.required_certifications || '',
    ]
      .filter(Boolean)
      .join(', '),
  }
}

export default async function JobManagementPage() {
  const supabase = await createClient()

  // 1. Authenticate user
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // 2. Verify they are an employer
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'employer') redirect('/dashboard')

  // 3. Get their organization & verification status
  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role, organizations(*)')
    .eq('user_id', user.id)
    .single()

  if (!member?.organization_id) redirect('/dashboard/employer/company')

  const orgObj: any = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations

  const policyVault = await readEmployerRbacPolicyVault(String(member.organization_id))
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any)?.role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: orgObj?.description,
    policyVault,
  })
  const viewerAtsRole: EmployerAtsRole = seatAccess.legacyAtsRole
  if (!seatAccess.permissions.canViewRolesWorkspace) {
    return (
      <EmployerRestrictedAccessPanel
        title="Roles Workspace Restricted"
        description="Your current seat permissions are scoped to your assigned interviews in the Hiring Pipeline. Ask a Workspace Owner or Admin if you need Roles access."
        roleLabel={seatAccess.baseRoleLabel}
      />
    )
  }

  const isOrgVerified = Boolean(orgObj?.verification_status === 'verified' || (orgObj as any)?.domain_verified === true || ['active', 'verified_sandbox', 'founding_launch'].includes(String(orgObj?.subscription_status || '').toLowerCase()) || ['explorer', 'employer_base', 'starter', 'growth', 'enterprise'].includes(String(orgObj?.subscription_tier || '').toLowerCase()))
  const tierInfo = await resolveEmployerTierInfo(orgObj)

  // 4. Fetch all jobs belonging to this organization, plus a count of applications
  const { data: jobs } = await supabase
    .from('jobs')
    .select(
      `
      *,
      applications (id, initiated_by, status, is_revealed, created_at, match_data)
    `
    )
    .eq('organization_id', member.organization_id)
    .order('created_at', { ascending: false })

  // 5. Auto-close any active jobs whose 30-day window has elapsed
  const expiredActiveJobIds: string[] = []
  const enrichedRows: EnrichedEmployerJobRow[] = (jobs || []).map((job) => {
    const row = enrichJobForManagementTable(job)
    if (job.is_active && row.isExpired) {
      expiredActiveJobIds.push(job.id)
    }
    return row
  })

  if (expiredActiveJobIds.length > 0) {
    await supabase
      .from('jobs')
      .update({ is_active: false })
      .in('id', expiredActiveJobIds)
  }

  // INLINE SERVER ACTION: Toggle job active status or manually renew (+30 days)
  async function toggleOrRenewJobStatus(formData: FormData) {
    'use server'
    const supabaseAction = await createClient()
    const {
      data: { user: actionUser },
    } = await supabaseAction.auth.getUser()
    if (!actionUser) redirect('/login')

    const jobId = formData.get('job_id') as string
    const actionType = (formData.get('action_type') as string) || 'toggle'
    const currentStatus = formData.get('current_status') === 'true'

    if (!jobId) return

    const { data: memberRow } = await supabaseAction
      .from('organization_members')
      .select('organization_id, organizations(*)')
      .eq('user_id', actionUser.id)
      .single()

    if (!memberRow?.organization_id) return

    const orgRecord: any = Array.isArray(memberRow.organizations)
      ? memberRow.organizations[0]
      : memberRow.organizations

    if (actionType === 'delete') {
      const { data: roleCheck } = await supabaseAction
        .from('jobs')
        .select('id, organization_id, applications (id, initiated_by, status, match_data)')
        .eq('id', jobId)
        .eq('organization_id', memberRow.organization_id)
        .single()

      if (!roleCheck) return

      const roleApps = Array.isArray((roleCheck as any).applications)
        ? (roleCheck as any).applications
        : []

      const hasBlockingW2OrGear = roleApps.some((a: any) => {
        const t = a?.match_data?.trial_to_hire
        if (!t) return false
        return (
          t.status === 'accepted_pending_eor' ||
          t.equipment_return_status === 'return_requested'
        )
      })

      const hasUnactionedInbound = roleApps.some((a: any) => {
        if (a?.initiated_by === 'employer') return false
        const st = String(a?.status || 'pending').toLowerCase()
        if (st === 'rejected' || st === 'declined') return false
        const md = a?.match_data || {}
        const msgs = Array.isArray(md.messages) ? md.messages : []
        const hasEmployerMsg =
          Boolean(md.employer_messaged_at) ||
          msgs.some((m: any) => m && m.sender_role === 'employer')
        const hasCandidateReply =
          Boolean(md.candidate_vault_released) ||
          msgs.some((m: any) => m && m.sender_role === 'candidate')
        if (md.employer_boilerplate_blast === true && !hasCandidateReply) return true
        return !hasEmployerMsg
      })

      if (hasBlockingW2OrGear || hasUnactionedInbound) {
        revalidatePath('/dashboard/employer/roles')
        revalidatePath('/dashboard/employer/jobs')
        return
      }

      try {
        const shieldLinks = await listEmployerTalentShieldLinks(memberRow.organization_id)
        for (const link of shieldLinks) {
          if (link.job_id === jobId && link.status === 'active') {
            await revokeEmployerTalentShieldLink({
              organizationId: memberRow.organization_id,
              linkId: link.id,
            })
          }
        }
      } catch {
        // Non-fatal shield vault cleanup
      }

      const adminDb = getOpsServiceClient() || supabaseAction
      await haltActiveRoleAutoRenewal({
        adminDb,
        organizationId: String(memberRow.organization_id),
        jobId,
      })
      if (roleApps.length > 0) {
        await adminDb.from('applications').delete().eq('job_id', jobId)
      }
      await adminDb
        .from('jobs')
        .delete()
        .eq('id', jobId)
        .eq('organization_id', memberRow.organization_id)

      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      revalidatePath('/dashboard/employer/applications')
      revalidatePath('/dashboard/jobs')
      revalidatePath('/dashboard')
      return
    }

    if (actionType === 'close' || (actionType === 'toggle' && currentStatus)) {
      const adminDb = getOpsServiceClient() || supabaseAction
      await haltActiveRoleAutoRenewal({
        adminDb,
        organizationId: String(memberRow.organization_id),
        jobId,
      })

      // Early Exclusivity Release: release applicants sponsored under this closed role
      const { data: closedRoleApps } = await adminDb
        .from('applications')
        .select('candidate_id')
        .eq('job_id', jobId)
      const closedCandidateIds = (closedRoleApps || [])
        .map((a: any) => String(a?.candidate_id || ''))
        .filter(Boolean)
      if (closedCandidateIds.length > 0) {
        await releaseSponsorExclusivityForCandidates({
          organizationId: String(memberRow.organization_id),
          candidateIds: closedCandidateIds,
        })
      }

      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      revalidatePath('/dashboard/jobs')
      revalidatePath('/dashboard')
      return
    }

    // Reopening, Publishing, or Renewing a role for a fresh 30-day window: require active monthly plan OR unconsumed Founding Launch slot
    const actionTierNorm = String(orgRecord?.subscription_tier || '').toLowerCase()
    const actionStatusNorm = String(orgRecord?.subscription_status || '').toLowerCase()
    const currentTier = await resolveEmployerTierInfo(orgRecord)
    const isPaidActivePlan =
      actionStatusNorm === 'active' &&
      isPaidEmployerWorkspaceTier(actionTierNorm) &&
      currentTier.tier !== 'free' &&
      currentTier.maxActiveJobs >= 1
    const isUnconsumedFoundingLaunch = Boolean(
      !isPaidActivePlan &&
        currentTier.isFoundingLaunch &&
        !currentTier.foundingRoleConsumed &&
        currentTier.maxActiveJobs >= 1
    )
    if (!isPaidActivePlan && !isUnconsumedFoundingLaunch) {
      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      return
    }
    const { data: targetJob } = await supabaseAction
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .eq('organization_id', memberRow.organization_id)
      .single()

    if (!targetJob) return

    // Check Renewal Guardrails: (1) Days 25-30 Window, (2) Max 2 Renewals, (3) Active Professional Engagement
    const rawReqs = Array.isArray(targetJob.structured_requirements)
      ? targetJob.structured_requirements
      : []
    const existingMeta =
      rawReqs.find(
        (r: any) => r && typeof r === 'object' && r._ss_job_meta === true
      ) || { _ss_job_meta: true }
    const otherReqs = rawReqs.filter(
      (r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true)
    )

    const baseTimestamp =
      existingMeta.renewed_at || targetJob.created_at || new Date().toISOString()
    const startMs = new Date(baseTimestamp).getTime()
    const expiresMs = startMs + JOB_EXPIRATION_DAYS * 24 * 60 * 60 * 1000
    const diffMs = expiresMs - Date.now()
    const currentDaysRemaining = Math.max(
      0,
      Math.ceil(diffMs / (1000 * 60 * 60 * 24))
    )
    const isCurrentlyExpired = diffMs <= 0

    // Gate 1: Must be within final 5 days (Days 25-30) or already closed/expired
    if (
      targetJob.is_active &&
      !isCurrentlyExpired &&
      currentDaysRemaining > RENEWAL_WINDOW_DAYS
    ) {
      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      return
    }

    // Gate 2: Max consecutive renewals cap (2 renewals = 90 days max per listing)
    const currentRenewalCount = Math.max(0, Number(existingMeta.renewal_count) || 0)
    if (currentRenewalCount >= MAX_JOB_RENEWALS) {
      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      return
    }

    // Gate 3a: Organization-wide Silent Unlock Quota check
    const silentQuota = await checkEmployerSilentUnlockQuota(
      memberRow.organization_id
    )
    if (!silentQuota.allowed) {
      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      return
    }

    // Gate 3b: Job-specific Unactioned Inbound Applicants check
    const { data: jobApps } = await supabaseAction
      .from('applications')
      .select('id, initiated_by, status, match_data')
      .eq('job_id', jobId)

    const inboundJobApps = (jobApps || []).filter(
      (a: any) => a.initiated_by !== 'employer'
    )
    const unactionedApps = inboundJobApps.filter((a: any) => {
      const st = String(a?.status || 'pending').toLowerCase()
      if (st === 'rejected' || st === 'declined') return false
      const md = a?.match_data || {}
      const msgs = Array.isArray(md.messages) ? md.messages : []
      const hasEmployerMsg =
        Boolean(md.employer_messaged_at) ||
        msgs.some((m: any) => m && m.sender_role === 'employer')
      const hasCandidateReply =
        Boolean(md.candidate_vault_released) ||
        msgs.some((m: any) => m && m.sender_role === 'candidate')
      if (md.employer_boilerplate_blast === true && !hasCandidateReply) {
        return true
      }
      return !hasEmployerMsg
    })

    if (unactionedApps.length > 0) {
      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      return
    }

    // Gate 3c: If a role has 5+ inbound applicants, require real pipeline decisions
    // (at least 1 two-way thread/Conversation vault unlock OR formal declines on non-fits)
    if (inboundJobApps.length >= 5) {
      const hasRealProgressionOrDecision = inboundJobApps.some((a: any) => {
        const st = String(a?.status || 'pending').toLowerCase()
        if (st === 'rejected' || st === 'declined') return true
        const md = a?.match_data || {}
        const msgs = Array.isArray(md.messages) ? md.messages : []
        return (
          Boolean(md.candidate_vault_released) ||
          msgs.some((m: any) => m && m.sender_role === 'candidate')
        )
      })
      if (!hasRealProgressionOrDecision) {
        revalidatePath('/dashboard/employer/roles')
        revalidatePath('/dashboard/employer/jobs')
        return
      }
    }

    const nowIso = new Date().toISOString()
    const isInitialDraftPublish = Boolean(existingMeta.practice_draft === true && !targetJob.is_active)
    const isReactivatingInactiveRole = !targetJob.is_active || isCurrentlyExpired
    if (isUnconsumedFoundingLaunch && !isInitialDraftPublish) {
      revalidatePath('/dashboard/employer/roles')
      revalidatePath('/dashboard/employer/jobs')
      return
    }
    if (isUnconsumedFoundingLaunch) {
      const offerCheck = await getFoundingEmployerOfferStatus(true)
      const ledgerMatch = findFoundingOfferRedemption(offerCheck.offer.redemptions, {
        orgId: memberRow.organization_id,
        domain: orgRecord?.domain || '',
      })
      if (ledgerMatch?.record?.launch_role_id) {
        revalidatePath('/dashboard/employer/roles')
        revalidatePath('/dashboard/employer/jobs')
        return
      }
    }
    let overflowSlotsToConsume = 0
    let assignedSponsoredCap = isUnconsumedFoundingLaunch
      ? 10
      : [10, 25, 50, 100].includes(Number(existingMeta.sponsored_cap))
      ? Number(existingMeta.sponsored_cap)
      : actionTierNorm === 'enterprise'
      ? 100
      : actionTierNorm === 'growth'
      ? 50
      : 25
    let assignedSlotTag = isUnconsumedFoundingLaunch
      ? 'founding_launch'
      : typeof existingMeta.role_pass_tier === 'string' && existingMeta.role_pass_tier
      ? existingMeta.role_pass_tier
      : 'included_tier_slot'

    if (isReactivatingInactiveRole) {
      const adminDb = getOpsServiceClient() || supabaseAction
      const { data: otherActiveJobs } = await adminDb
        .from('jobs')
        .select('id, created_at, is_active, structured_requirements')
        .eq('organization_id', memberRow.organization_id)
        .eq('is_active', true)
        .neq('id', jobId)
      const liveOtherJobs = (otherActiveJobs || []).filter((rj: any) => {
        const reqs = Array.isArray(rj?.structured_requirements) ? rj.structured_requirements : []
        const meta = reqs.find((r: any) => r && r._ss_job_meta === true)
        if (meta?.practice_draft === true) return false
        const baseTs = meta?.renewed_at || rj?.created_at || nowIso
        if (new Date(baseTs).getTime() + JOB_EXPIRATION_DAYS * 86400000 <= Date.now()) return false
        return true
      })
      const appsByOtherJob: Record<string, any[]> = {}
      const otherIds = liveOtherJobs.map((j: any) => String(j.id)).filter(Boolean)
      if (otherIds.length > 0) {
        const { data: otherApps } = await adminDb
          .from('applications')
          .select('id, job_id, match_data')
          .in('job_id', otherIds)
        for (const a of otherApps || []) {
          const jid = String(a.job_id || '')
          if (!appsByOtherJob[jid]) appsByOtherJob[jid] = []
          appsByOtherJob[jid].push(a)
        }
      }
      const currentActiveSlots = sumActiveRoleSlots(liveOtherJobs, appsByOtherJob)
      const targetSeatSummary = resolveRoleSeatSummary(
        { ...targetJob, is_active: true },
        jobApps || []
      )
      const neededSlots = Math.max(1, targetSeatSummary.remainingOpenings)
      const remainingIncluded = Math.max(0, currentTier.maxActiveJobs - currentActiveSlots)
      overflowSlotsToConsume = Math.max(0, neededSlots - remainingIncluded)
      if (overflowSlotsToConsume > 0) {
        const inv = parseRolePassInventory(orgRecord?.description)
        if (inv.totalPasses < overflowSlotsToConsume) {
          revalidatePath('/dashboard/employer/roles')
          revalidatePath('/dashboard/employer/jobs')
          return
        }
        assignedSlotTag = EXTRA_PROTECTED_ROLE_SLOT.id
        if (isInitialDraftPublish) {
          assignedSponsoredCap = EXTRA_PROTECTED_ROLE_SLOT.cap
        }
      }
    }

    const updatedMeta = {
      ...existingMeta,
      _ss_job_meta: true,
      practice_draft: false,
      ...(isUnconsumedFoundingLaunch ? { openings_count: 1 } : {}),
      renewed_at: nowIso,
      renewal_count: isInitialDraftPublish ? currentRenewalCount : currentRenewalCount + 1,
      ...(isInitialDraftPublish
        ? {
            sponsored_cap: assignedSponsoredCap,
            sponsored_used: 0,
            role_pass_tier: assignedSlotTag,
          }
        : overflowSlotsToConsume > 0
        ? { role_pass_tier: assignedSlotTag }
        : {}),
    }

    await supabaseAction
      .from('jobs')
      .update({
        is_active: true,
        structured_requirements: [...otherReqs, updatedMeta],
      })
      .eq('id', jobId)
      .eq('organization_id', memberRow.organization_id)

    if (isUnconsumedFoundingLaunch) {
      const adminDb = getOpsServiceClient() || supabaseAction
      const baseDesc = String(orgRecord?.description || '')
        .replace(/\s*\[FOUNDING_ROLE_USED\]/gi, '')
        .replace(/\s*\[FOUNDING_ROLE_ID:[^\]]*\]/gi, '')
        .trim()
      const nextDesc = `${baseDesc} [FOUNDING_ROLE_USED] [FOUNDING_ROLE_ID:${jobId}]`
        .replace(/\s+/g, ' ')
        .trim()
      await adminDb
        .from('organizations')
        .update({ description: nextDesc })
        .eq('id', memberRow.organization_id)
      await markFoundingLaunchRoleConsumed({
        orgId: memberRow.organization_id,
        jobId,
        domain: orgRecord?.domain || '',
        adminUserId: actionUser.id,
      })
    } else if (overflowSlotsToConsume > 0) {
      const adminDb = getOpsServiceClient() || supabaseAction
      let nextDesc = String(orgRecord?.description || '')
      for (let i = 0; i < overflowSlotsToConsume; i++) {
        const consumedRes = consumeOverflowRoleSlot(nextDesc)
        if (consumedRes.consumed) {
          nextDesc = consumedRes.nextDescription
        }
      }
      await adminDb
        .from('organizations')
        .update({ description: nextDesc })
        .eq('id', memberRow.organization_id)
    }

    revalidatePath('/dashboard/employer/roles')
    revalidatePath('/dashboard/employer/jobs')
    revalidatePath('/dashboard/employer/membership')
    revalidatePath('/dashboard/employer/billing')
    revalidatePath('/dashboard/jobs')
    revalidatePath('/dashboard')
  }

  const orgTierNorm = String(orgObj?.subscription_tier || '').toLowerCase()
  const orgStatusNorm = String(orgObj?.subscription_status || '').toLowerCase()
  const hasPaidActivePlan =
    orgStatusNorm === 'active' && isPaidEmployerWorkspaceTier(orgTierNorm)
  const isPracticeMode = !hasPaidActivePlan
  const unallocatedReserveChecks = getOrgUnallocatedBridgeReserve(orgObj)
  const activeJobsCount = enrichedRows
    .filter((j) => j.is_active)
    .reduce((sum, j) => sum + Math.max(0, Number(j.activeSlotsUsed ?? 1)), 0)
  const portalCfg = parseCompanyPortalConfig(orgObj || {})

  const rawJobsById = new Map<string, any>()
  for (const j of jobs || []) {
    rawJobsById.set(String(j.id), j)
  }

  const teamMembersMap = new Map<string, { atsRole: EmployerAtsRole; name?: string }>()
  if (user.email) {
    const selfKey = user.email.toLowerCase()
    teamMembersMap.set(selfKey, {
      atsRole: viewerAtsRole,
      name:
        sanitizeSeatDisplayName(portalCfg.seatSettings?.[selfKey]?.name) ||
        sanitizeSeatDisplayName(user.user_metadata?.full_name) ||
        undefined,
    })
  }
  for (const s of parseStoredSeatsFromOrgDescription(orgObj?.description)) {
    const key = s.email.toLowerCase()
    const explicitName =
      sanitizeSeatDisplayName(portalCfg.seatSettings?.[key]?.name) ||
      sanitizeSeatDisplayName(s.name) ||
      undefined
    teamMembersMap.set(key, {
      atsRole: resolveEffectiveEmployerRole({
        memberRole: s.role,
        userEmail: s.email,
        orgDescription: orgObj?.description,
      }),
      name: explicitName,
    })
  }
  for (const [em, cfg] of Object.entries(portalCfg.seatSettings || {})) {
    const key = em.toLowerCase()
    const prev = teamMembersMap.get(key)
    const explicitName = sanitizeSeatDisplayName(cfg?.name) || prev?.name || undefined
    if (!prev || cfg?.atsRole || explicitName) {
      teamMembersMap.set(key, {
        atsRole: cfg?.atsRole
          ? normalizeEmployerAtsRole(cfg.atsRole, 'recruiter')
          : prev?.atsRole || normalizeEmployerAtsRole(cfg?.rolePreset, 'recruiter'),
        name: explicitName,
      })
    }
  }
  const teamMembers = Array.from(teamMembersMap.entries()).map(([email, info]) => ({
    email,
    ...(info.name ? { name: info.name } : {}),
    atsRole: info.atsRole,
  }))

  const realAtsRoles: AtsRoleListItem[] = enrichedRows
    .filter((row) => {
      const raw = rawJobsById.get(row.id)
      return canSeatAccessJob({
        access: seatAccess,
        userId: user.id,
        userEmail: user.email,
        jobId: row.id,
        jobEmployerId: raw?.employer_id,
        structuredRequirements: raw?.structured_requirements,
      })
    })
    .map((row) => {
    const raw = rawJobsById.get(row.id)
    const rawReqs = Array.isArray(raw?.structured_requirements) ? raw.structured_requirements : []
    const meta = rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    const atsMeta = extractRoleAtsMeta(rawReqs)
    const teamAssigned = extractRoleTeamAssignments(rawReqs)
    const cycle = computeActiveRoleCycleStatus(
      raw || { created_at: row.created_at, is_active: row.is_active, structured_requirements: rawReqs }
    )
    const budget = getPublicRoleCheckDisplay(raw || meta)
    return {
      id: row.id,
      title: row.title,
      workModel: String(row.work_model || 'hybrid').replace(/^\w/, (c) => c.toUpperCase()),
      location: row.location || '',
      formattedPay: row.formattedPay,
      employmentType: row.employmentType,
      isActive: row.is_active,
      isPracticeDraft: Boolean(row.isPracticeDraft),
      isPracticeSample: false,
      isExpired: row.isExpired,
      daysRemaining: cycle.remainingDays,
      cycleCountdownLabel: cycle.formattedCountdown,
      cycleRenewalLabel: cycle.renewalDateLabel,
      cycleIsUrgent: cycle.isUrgent,
      autoRenew: cycle.autoRenew,
      applicantCount: row.applicantCount,
      visibilityMode: atsMeta.visibility_mode,
      bridgeGateMode: row.bridgeGateMode || 'credit_shield',
      frontDoorToken: typeof meta.front_door_token === 'string' ? meta.front_door_token : null,
      sponsoredUsed: budget.displayedUsed,
      sponsoredCap: budget.totalAllocated,
      displayedRemaining: budget.displayedRemaining,
      isLowBalance: budget.isLowBalance,
      isDisplayedDepleted: budget.isDisplayedDepleted,
      assignedPackChecks: budget.assignedPackChecks,
      assignedHiringManagers: teamAssigned.hiringManagers,
      assignedInterviewers: teamAssigned.interviewers,
    }
  })

  const atsRoles: AtsRoleListItem[] = isPracticeMode
    ? [...getPracticeSampleRoles(), ...realAtsRoles]
    : realAtsRoles

  return (
    <div className="max-w-6xl mx-auto pt-2 pb-6 space-y-6">
      <EmployerAtsRolesWorkspaceClient
        companyName={String(orgObj?.name || orgObj?.domain || 'Your Company')}
        organizationId={String(member?.organization_id || orgObj?.id || '')}
        currentUserEmail={String(user.email || '')}
        portalSlug={portalCfg.slug}
        roles={atsRoles}
        activeSlotsUsed={activeJobsCount}
        maxActiveSlots={tierInfo.maxActiveJobs}
        isPracticeMode={isPracticeMode}
        unallocatedReserveChecks={unallocatedReserveChecks}
        viewerAtsRole={viewerAtsRole}
        teamMembers={teamMembers}
        toggleOrRenewJobStatus={toggleOrRenewJobStatus}
      />
    </div>
  )
}