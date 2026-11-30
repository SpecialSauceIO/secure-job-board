import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
import { resolveEmployerTierInfo } from '@/app/dashboard/actions'
import {
  checkEmployerSilentUnlockQuota,
  manageActiveW2Engagement,
} from '@/app/dashboard/messaging-actions'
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
import EmployerJobsTableClient, {
  EnrichedEmployerJobRow,
  ActiveW2EngagementSummary,
} from '@/components/EmployerJobsTableClient'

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
    eorContractTrack:
      metaItem.eor_contract_track && metaItem.eor_contract_track !== 'none'
        ? metaItem.eor_contract_track
        : String(metaItem.employment_type || '') === 'Contract-to-Hire'
        ? 'trial_to_hire_90d'
        : String(metaItem.employment_type || '').startsWith('Contract (W-2 Fixed-Term') ||
          String(metaItem.employment_type || '') === 'Seasonal / Temporary'
        ? 'fixed_term_w2'
        : String(metaItem.employment_type || '').startsWith('Contract (W-2 Open-Ended')
        ? 'open_ended_w2'
        : 'none',
    eorDurationMonths: Number(metaItem.eor_duration_months) || 6,
    equipmentPolicy: metaItem.equipment_policy || 'No Equipment Needed / Not Applicable',
    equipmentNotes: metaItem.equipment_notes || '',
    w2Engagements: allRoleApps
      .filter((a: any) => {
        const t = a?.match_data?.trial_to_hire
        if (!t) return false
        return (
          t.status === 'proposed' ||
          t.status === 'accepted_pending_eor' ||
          t.status === 'converted_direct' ||
          t.status === 'ended' ||
          t.equipment_return_status === 'return_requested'
        )
      })
      .map((a: any): ActiveW2EngagementSummary => {
        const md = a?.match_data || {}
        const t = md.trial_to_hire || {}
        const rawTrialEquip = String(t.equipment_policy || '').trim()
        const resolvedEquipPolicy =
          rawTrialEquip && rawTrialEquip !== 'No Equipment Needed / Not Applicable'
            ? rawTrialEquip
            : String(metaItem.equipment_policy || rawTrialEquip || 'No Equipment Needed / Not Applicable')
        return {
          applicationId: String(a.id),
          professionalLabel: String(md.candidate_full_name || `Verified Professional #${String(a.id).slice(0, 6).toUpperCase()}`),
          status: String(t.status || 'proposed'),
          contractTrack: String(t.contract_track || 'trial_to_hire_90d'),
          durationMonths: t.duration_months ? Number(t.duration_months) : null,
          extensionCount: Number(t.extension_count) || 0,
          hourlyPayRate: Number(t.hourly_pay_rate) || 0,
          employerBillRate: Number(t.employer_bill_rate) || 0,
          targetStartDate: String(t.target_start_date || 'TBD'),
          equipmentPolicy: resolvedEquipPolicy,
          equipmentReturnStatus: String(t.equipment_return_status || 'not_applicable'),
        }
      }),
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
    .select('organization_id, organizations(*)')
    .eq('user_id', user.id)
    .single()

  if (!member?.organization_id) redirect('/dashboard/employer/organization')

  const orgObj: any = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations

  const isOrgVerified = Boolean(orgObj?.verification_status === 'verified' || (orgObj as any)?.domain_verified === true || ['active', 'verified_sandbox'].includes(String(orgObj?.subscription_status || '').toLowerCase()) || ['explorer', 'starter', 'growth', 'enterprise'].includes(String(orgObj?.subscription_tier || '').toLowerCase()))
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
      await supabaseAction
        .from('jobs')
        .update({ is_active: false })
        .eq('id', jobId)
        .eq('organization_id', memberRow.organization_id)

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
      ['starter', 'growth', 'enterprise'].includes(actionTierNorm) &&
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
    orgStatusNorm === 'active' &&
    ['starter', 'growth', 'enterprise'].includes(orgTierNorm)
  const hasUnconsumedFoundingSlot = Boolean(
    tierInfo.isFoundingLaunch && !tierInfo.foundingRoleConsumed
  )
  const isPracticeMode = !(hasPaidActivePlan || hasUnconsumedFoundingSlot)
  const practiceDraftCount = enrichedRows.filter((j) => j.isPracticeDraft).length
  const activeJobsCount = enrichedRows
    .filter((j) => j.is_active)
    .reduce((sum, j) => sum + Math.max(0, Number(j.activeSlotsUsed ?? 1)), 0)
  const slotsFull =
    !isPracticeMode &&
    activeJobsCount >= tierInfo.maxActiveJobs + tierInfo.rolePasses.totalPasses

  return (
    <div className="py-2">
      <div className="max-w-6xl mx-auto py-3 space-y-6">
        <header className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/dashboard"
              className="text-[#0077D4] dark:text-sky-400 font-bold text-sm inline-flex items-center gap-1 mb-3 hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Back to Employer Dashboard
            </Link>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Protected Roles
            </h1>
            <p className="text-slate-600 dark:text-slate-400 mt-1 text-sm">
              {isPracticeMode ? (
                <>
                  <strong className="text-slate-900 dark:text-slate-200">Practice Mode ($0/mo):</strong> Draft Protected Roles ({practiceDraftCount} saved) and preview verified professional match counts before activating a monthly plan.
                </>
              ) : (
                <>
                  Manage your Protected Roles (<strong className="text-slate-900 dark:text-slate-200">{Math.min(activeJobsCount, tierInfo.maxActiveJobs)} / {tierInfo.maxActiveJobs} included plan slots active</strong>{tierInfo.rolePasses.totalPasses > 0 ? <> • <strong className="text-slate-900 dark:text-slate-200">+{tierInfo.rolePasses.totalPasses} Extra Slot{tierInfo.rolePasses.totalPasses === 1 ? '' : 's'} banked</strong></> : null}). Add flat $199 Extra Protected Role Slots anytime; roles auto-close after{' '}
                  <strong className="text-slate-900 dark:text-slate-200">{JOB_EXPIRATION_DAYS} days</strong> unless manually renewed.
                </>
              )}
            </p>
          </div>
          <div className="flex gap-3 shrink-0">
            {isOrgVerified ? (
              <Link
                href="/dashboard/employer/roles/new"
                className="w-full sm:w-auto text-center justify-center px-5 py-2.5 bg-[#0077D4] text-white font-bold rounded-xl hover:bg-sky-600 shadow-sm transition-all text-sm"
              >
                {isPracticeMode ? '+ Draft New Protected Role' : '+ Post Protected Role'}
              </Link>
            ) : (
              <Link
                href="/dashboard/employer/organization"
                className="px-5 py-2.5 bg-amber-600 text-white font-bold rounded-xl hover:bg-amber-500 shadow-sm transition-all text-sm inline-flex items-center gap-2"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
                Verify Domain to Post Roles →
              </Link>
            )}
          </div>
        </header>

        {isPracticeMode && isOrgVerified && (
          <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="text-xs text-sky-950 dark:text-sky-100 leading-relaxed">
              <span className="font-extrabold block text-sm mb-0.5 text-sky-950 dark:text-white">
                Practice Mode Active ($0/mo)
              </span>
              Build and refine up to 5 Protected Role drafts right now at $0/mo. Activate Starter ($299/mo · 2 Active Roles), Growth ($599/mo · 5 Active Roles), or Enterprise ($999/mo · 15 Active Roles) whenever you are ready to publish live.
            </div>
            <Link
              href="/dashboard/employer/membership"
              className="shrink-0 px-4 py-2 bg-[#0077D4] text-white text-xs font-bold rounded-lg hover:bg-sky-600 transition-colors text-center"
            >
              Activate Monthly Plan →
            </Link>
          </div>
        )}

        {/* Anti-Harvesting 30-Day Expiration Policy Callout */}
        <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-[#0b1220] border border-sky-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-xl bg-[#0077D4] text-white flex items-center justify-center shrink-0 text-xs font-black mt-0.5">
              30d
            </span>
            <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <span className="font-extrabold text-slate-900 dark:text-white block">
                Anti-Harvesting Freshness Policy (30-Day Auto-Expiry)
              </span>
              Every open role is active for 30 days and automatically closes at Day 30 so professionals never apply to ghost roles. To prevent perpetual role resets and passive resume harvesting, renewals unlock only during the final 5 days of a cycle (Days 25–30), require zero unanswered applicants in your inbox, and are capped at 2 renewals (90 days max per role).
            </div>
          </div>
        </div>

        {!isOrgVerified && (
          <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-start gap-3">
              <svg
                className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
              <div>
                <h3 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  Corporate Domain Verification Required to Post Protected Roles
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                  You must verify your company domain on your Company Profile before creating new Protected Roles.
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/employer/organization"
              className="shrink-0 px-4 py-2 bg-amber-600 text-white text-xs font-bold rounded-lg hover:bg-amber-500 transition-colors text-center"
            >
              Verify Domain →
            </Link>
          </div>
        )}

        <section>
          {enrichedRows.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-center">
              <div className="w-16 h-16 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-8 h-8 text-slate-400 dark:text-slate-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  ></path>
                </svg>
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                {isPracticeMode ? 'No Protected Role drafts saved yet' : 'No Protected Roles posted yet'}
              </h3>
              <p className="text-slate-600 dark:text-slate-400 mb-6">
                {!isOrgVerified
                  ? 'Verify your corporate domain first to unlock Protected Roles.'
                  : isPracticeMode
                    ? 'Draft your first Protected Role in Practice Mode and preview verified match counts before activating a monthly plan.'
                    : 'Create your first Protected Role to start receiving verified applications.'}
              </p>
              {isOrgVerified ? (
                <Link
                  href="/dashboard/employer/roles/new"
                  className="inline-flex items-center justify-center px-6 py-3 bg-[#0077D4] text-white font-bold rounded-xl hover:bg-sky-600 shadow-sm transition-all"
                >
                  {isPracticeMode ? 'Draft your first Protected Role' : 'Post your first Protected Role'}
                </Link>
              ) : (
                <Link
                  href="/dashboard/employer/organization"
                  className="inline-flex items-center justify-center px-6 py-3 bg-slate-900 dark:bg-[#0077D4] text-white font-bold rounded-xl hover:bg-sky-600 shadow-sm transition-all"
                >
                  Verify Corporate Domain →
                </Link>
              )}
            </div>
          ) : (
            <EmployerJobsTableClient
              jobs={enrichedRows}
              activeJobsCount={activeJobsCount}
              maxActiveJobs={tierInfo.maxActiveJobs}
              slotsFull={slotsFull}
              isPracticeMode={isPracticeMode}
              rolePasses={tierInfo.rolePasses}
              toggleOrRenewJobStatus={toggleOrRenewJobStatus}
              manageActiveW2Engagement={manageActiveW2Engagement}
            />
          )}
        </section>
      </div>
    </div>
  )
}