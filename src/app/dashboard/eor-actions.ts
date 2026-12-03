'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import { resolveEmployerTierInfo } from '@/app/dashboard/actions'
import {
  OrganizationEorConfig,
  EorContractTrack,
  EOR_EQUIPMENT_POLICY_OPTIONS,
  DEFAULT_ORG_EOR_CONFIG,
  parseEorConfigFromDescription,
  hasExplicitEorConfigTag,
  embedEorConfigInDescription,
} from '@/lib/eor-config'
import {
  ASCEN_PASS_THROUGH_BILLING_NOTE,
  getAscenServiceClient,
  type AscenAssignmentStatus,
  type AscenClientAgreementStatus,
  type AscenOnboardingProgress,
} from '@/lib/ascen-eor'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ALLOWED_TRACKS = new Set<string>([
  'none',
  'trial_to_hire_90d',
  'fixed_term_w2',
  'open_ended_w2',
])

export async function getOrganizationEorSettings() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'No organization found' }
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', member.organization_id)
    .single()

  if (!org) return { error: 'Organization not found' }

  const tierInfo = await resolveEmployerTierInfo(org)
  const parsedCfg = parseEorConfigFromDescription(org.description)
  const ascenClientId =
    (typeof (org as any).ascen_client_id === 'string' && (org as any).ascen_client_id.trim()) ||
    parsedCfg.ascenClientId ||
    null
  const rawAgreement =
    (org as any).ascen_client_agreement_status || parsedCfg.ascenClientAgreementStatus || 'pending'
  const ascenClientAgreementStatus: AscenClientAgreementStatus =
    rawAgreement === 'signed' || rawAgreement === 'sent' ? rawAgreement : 'pending'
  const ascenClientAgreementSignedAt =
    (org as any).ascen_client_agreement_signed_at ||
    parsedCfg.ascenClientAgreementSignedAt ||
    null

  const config: OrganizationEorConfig = {
    ...parsedCfg,
    legalEntityName: parsedCfg.legalEntityName || String(org.name || '').trim(),
    ascenClientId,
    ascenClientAgreementStatus,
    ascenClientAgreementSignedAt,
  }

  return {
    organizationId: org.id,
    organizationName: org.name || org.domain || 'Verified Organization',
    tier: tierInfo.tier,
    tierLabel: tierInfo.label,
    hasSavedDefaults: hasExplicitEorConfigTag(org.description),
    ascenClientId,
    ascenClientAgreementStatus,
    ascenClientAgreementSignedAt,
    config,
  }
}

export async function saveOrganizationEorSettings(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'Save your company profile first before configuring W-2 & EOR defaults.' }
  }
  if (member.role === 'bpo_partner') {
    return { error: 'Forbidden: External recruiting partner seats cannot modify organization legal or payroll settings.' }
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('*')
    .eq('id', member.organization_id)
    .single()

  if (!org) return { error: 'Organization not found.' }

  const existingCfg = parseEorConfigFromDescription(org.description)

  const rawTrack = String(formData.get('defaultContractTrack') || 'none').trim()
  const defaultContractTrack: EorContractTrack = ALLOWED_TRACKS.has(rawTrack)
    ? (rawTrack as EorContractTrack)
    : 'none'

  const defaultDurationMonths = Math.min(
    24,
    Math.max(1, Number(formData.get('defaultDurationMonths')) || 6)
  )
  const defaultBgCheck = String(formData.get('defaultBgCheck')) === 'true'
  const defaultDrugCheck = String(formData.get('defaultDrugCheck')) === 'true'

  const rawEq = String(
    formData.get('defaultEquipmentPolicy') ||
      DEFAULT_ORG_EOR_CONFIG.defaultEquipmentPolicy
  ).trim()
  const defaultEquipmentPolicy = EOR_EQUIPMENT_POLICY_OPTIONS.includes(rawEq)
    ? rawEq
    : DEFAULT_ORG_EOR_CONFIG.defaultEquipmentPolicy

  const defaultEquipmentNotes = String(formData.get('defaultEquipmentNotes') || '')
    .trim()
    .slice(0, 240)
  const timecardApproverName = String(formData.get('timecardApproverName') || '')
    .trim()
    .slice(0, 120)
  const timecardApproverEmail = String(formData.get('timecardApproverEmail') || '')
    .trim()
    .toLowerCase()
    .slice(0, 160)
  const billingApEmail = String(formData.get('billingApEmail') || '')
    .trim()
    .toLowerCase()
    .slice(0, 160)

  if (timecardApproverEmail && !EMAIL_PATTERN.test(timecardApproverEmail)) {
    return { error: 'Enter a valid Timecard Approver email address or leave it blank.' }
  }
  if (billingApEmail && !EMAIL_PATTERN.test(billingApEmail)) {
    return { error: 'Enter a valid Billing / Accounts Payable email address or leave it blank.' }
  }

  const legalEntityName = String(formData.get('legalEntityName') || '').trim().slice(0, 128)
  const defaultSupervisorName = String(formData.get('defaultSupervisorName') || '').trim().slice(0, 120)
  const defaultPoNumber = String(formData.get('defaultPoNumber') || '').trim().slice(0, 64)
  const billingStreet1 = String(formData.get('billingStreet1') || '').trim().slice(0, 120)
  const billingCity = String(formData.get('billingCity') || '').trim().slice(0, 80)
  const billingState = String(formData.get('billingState') || '').trim().toUpperCase().slice(0, 2)
  const billingZip = String(formData.get('billingZip') || '').trim().slice(0, 16)
  const defaultWcCode = String(formData.get('defaultWcCode') || '8810').trim().slice(0, 10) || '8810'
  const diffWorksite = String(formData.get('diffWorksite')) === 'true'
  const worksiteStreet1 = String(formData.get('worksiteStreet1') || '').trim().slice(0, 120)
  const worksiteCity = String(formData.get('worksiteCity') || '').trim().slice(0, 80)
  const worksiteState = String(formData.get('worksiteState') || '').trim().toUpperCase().slice(0, 2)
  const worksiteZip = String(formData.get('worksiteZip') || '').trim().slice(0, 16)

  const nextConfig: OrganizationEorConfig = {
    defaultContractTrack,
    defaultDurationMonths,
    defaultBgCheck,
    defaultDrugCheck,
    defaultEquipmentPolicy,
    defaultEquipmentNotes,
    legalEntityName,
    timecardApproverName,
    timecardApproverEmail,
    billingApEmail,
    defaultSupervisorName,
    defaultPoNumber,
    billingStreet1,
    billingCity,
    billingState,
    billingZip,
    defaultWcCode,
    diffWorksite,
    worksiteStreet1,
    worksiteCity,
    worksiteState,
    worksiteZip,
    ascenClientId:
      (typeof (org as any).ascen_client_id === 'string' && (org as any).ascen_client_id.trim()) ||
      existingCfg.ascenClientId ||
      null,
    ascenClientAgreementStatus:
      (org as any).ascen_client_agreement_status === 'signed' ||
      existingCfg.ascenClientAgreementStatus === 'signed'
        ? 'signed'
        : (org as any).ascen_client_agreement_status === 'sent' ||
          existingCfg.ascenClientAgreementStatus === 'sent'
        ? 'sent'
        : 'pending',
    ascenClientAgreementSignedAt:
      (org as any).ascen_client_agreement_signed_at ||
      existingCfg.ascenClientAgreementSignedAt ||
      null,
  }

  const updatedDescription = embedEorConfigInDescription(org.description, nextConfig)

  const { error: updateErr } = await supabase
    .from('organizations')
    .update({ description: updatedDescription })
    .eq('id', org.id)

  if (updateErr) {
    return { error: updateErr.message }
  }

  revalidatePath('/dashboard/employer/organization')
  revalidatePath('/dashboard/employer/roles/new')
  revalidatePath('/dashboard/employer/roles')
  revalidatePath('/dashboard/employer/invitations')
  revalidatePath('/dashboard/employer/jobs/new')
  revalidatePath('/dashboard/employer/jobs')
  revalidatePath('/dashboard/employer/requests')
  revalidatePath('/dashboard/placements')

  return { success: true, config: nextConfig }
}

function extractLivePlacementCompliance(
  eorRow: Record<string, any> | null,
  handshake: Record<string, any>,
  orgAgreementStatus: AscenClientAgreementStatus
) {
  const meta = (eorRow?.metadata && typeof eorRow.metadata === 'object' ? eorRow.metadata : {}) as Record<string, any>
  const v2 = (meta.ascen_v2 && typeof meta.ascen_v2 === 'object' ? meta.ascen_v2 : {}) as Record<string, any>
  const rowProgress =
    (eorRow?.onboarding_progress && typeof eorRow.onboarding_progress === 'object'
      ? eorRow.onboarding_progress
      : v2.onboarding_progress && typeof v2.onboarding_progress === 'object'
      ? v2.onboarding_progress
      : handshake.eor_onboarding_progress && typeof handshake.eor_onboarding_progress === 'object'
      ? handshake.eor_onboarding_progress
      : {}) as Partial<AscenOnboardingProgress>

  const rawAssignmentStatus = String(
    eorRow?.assignment_status ||
      v2.assignment_status ||
      handshake.eor_assignment_status ||
      (handshake.status === 'converted_direct' || handshake.status === 'ended' ? 'complete' : 'pending')
  )
    .trim()
    .toLowerCase()

  const assignmentStatus: AscenAssignmentStatus =
    rawAssignmentStatus === 'awaiting_approval' ||
    rawAssignmentStatus === 'live' ||
    rawAssignmentStatus === 'complete' ||
    rawAssignmentStatus === 'denied'
      ? (rawAssignmentStatus as AscenAssignmentStatus)
      : 'pending'

  const canEnterTime = Boolean(
    eorRow?.can_enter_time ?? v2.can_enter_time ?? handshake.eor_can_enter_time ?? false
  )
  const hasCompletedScreenings = Boolean(
    eorRow?.has_completed_screenings ??
      v2.has_completed_screenings ??
      handshake.eor_has_completed_screenings ??
      false
  )
  const effectiveHasCompletedI9 = Boolean(
    eorRow?.effective_has_completed_i9 ??
      v2.effective_has_completed_i9 ??
      handshake.eor_effective_has_completed_i9 ??
      false
  )

  const requiredItems = Array.isArray(rowProgress.required_items)
    ? rowProgress.required_items.map(String)
    : []
  const completedItems = Array.isArray(rowProgress.completed_items)
    ? rowProgress.completed_items.map(String)
    : []

  const endReason =
    (typeof rowProgress.end_reason === 'string' && rowProgress.end_reason) ||
    (typeof handshake.eor_end_reason === 'string' && handshake.eor_end_reason) ||
    (handshake.status === 'converted_direct' ? 'Hired permanently by client' : null)

  const onboardingUrl =
    (typeof eorRow?.ascen_onboarding_url === 'string' && eorRow.ascen_onboarding_url) ||
    (typeof handshake.eor_onboarding_url === 'string' && handshake.eor_onboarding_url) ||
    null

  const resolvedAgreementStatus: AscenClientAgreementStatus =
    rowProgress.has_signed_client_agreement === true || orgAgreementStatus === 'signed'
      ? 'signed'
      : orgAgreementStatus === 'sent'
      ? 'sent'
      : 'pending'

  return {
    assignment_status: assignmentStatus,
    can_enter_time: canEnterTime,
    has_completed_screenings: hasCompletedScreenings,
    effective_has_completed_i9: effectiveHasCompletedI9,
    onboarding_url: onboardingUrl,
    required_items: requiredItems,
    completed_items: completedItems,
    end_reason: endReason,
    ended_at: typeof rowProgress.ended_at === 'string' ? rowProgress.ended_at : handshake.eor_ended_at || null,
    duplicate_contractor_conflict: Boolean(rowProgress.duplicate_contractor_conflict),
    client_agreement_status: resolvedAgreementStatus,
    pass_through_billing_note:
      typeof rowProgress.pass_through_billing_note === 'string'
        ? rowProgress.pass_through_billing_note
        : ASCEN_PASS_THROUGH_BILLING_NOTE,
  }
}

function formatRef(applicationId: string): string {
  const clean = (applicationId || '').replace(/-/g, '').substring(0, 8).toUpperCase()
  return `SS-${clean || '00000000'}`
}

export async function getPlacementsDashboardData(requestedView?: 'professional' | 'employer') {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      viewerRole: 'professional' as const,
      hasEmployerOrg: false,
      employerAgreementStatus: 'pending' as AscenClientAgreementStatus,
      data: [],
      error: 'Not authenticated',
    }
  }

  const db = getAscenServiceClient() || supabase

  const { data: orgMember } = await db
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const orgId = orgMember?.organization_id ? String(orgMember.organization_id) : null

  let orgRecord: Record<string, any> | null = null
  let orgAgreementStatus: AscenClientAgreementStatus = 'pending'
  if (orgId) {
    const { data: orgRow } = await db
      .from('organizations')
      .select('*')
      .eq('id', orgId)
      .maybeSingle()
    if (orgRow) {
      orgRecord = orgRow
      const cfg = parseEorConfigFromDescription(orgRow.description)
      const rawAgr = (orgRow as any).ascen_client_agreement_status || cfg.ascenClientAgreementStatus || 'pending'
      orgAgreementStatus = rawAgr === 'signed' || rawAgr === 'sent' ? rawAgr : 'pending'
    }
  }

  // Fetch Professional placements and Employer placements to detect default role cleanly
  const { data: profAppsRaw } = await db
    .from('applications')
    .select('*')
    .eq('candidate_id', user.id)
    .order('created_at', { ascending: false })

  const profPlacementApps = (profAppsRaw || []).filter((a: any) =>
    Boolean(a?.match_data?.trial_to_hire)
  )

  let employerPlacementApps: any[] = []
  const employerJobsById: Record<string, any> = {}
  if (orgId) {
    const { data: orgJobs } = await db
      .from('jobs')
      .select('*')
      .eq('organization_id', orgId)

    const orgJobIds = (orgJobs || []).map((j: any) => String(j.id)).filter(Boolean)
    for (const j of orgJobs || []) {
      employerJobsById[String(j.id)] = { ...j, organizations: orgRecord }
    }
    if (orgJobIds.length > 0) {
      const { data: empAppsRaw } = await db
        .from('applications')
        .select('*')
        .in('job_id', orgJobIds)
        .order('created_at', { ascending: false })
      employerPlacementApps = (empAppsRaw || []).filter((a: any) =>
        Boolean(a?.match_data?.trial_to_hire)
      )
    }
  }

  const viewerRole: 'professional' | 'employer' =
    requestedView === 'employer' && orgId
      ? 'employer'
      : requestedView === 'professional'
      ? 'professional'
      : profPlacementApps.length > 0
      ? 'professional'
      : orgId && employerPlacementApps.length > 0
      ? 'employer'
      : orgId && !profAppsRaw?.length
      ? 'employer'
      : 'professional'

  const targetApps = viewerRole === 'employer' ? employerPlacementApps : profPlacementApps

  if (targetApps.length === 0) {
    return {
      viewerRole,
      hasEmployerOrg: Boolean(orgId),
      employerAgreementStatus: orgAgreementStatus,
      data: [],
      error: null,
    }
  }

  // Load jobs + orgs for professional view
  const jobsById: Record<string, any> = { ...employerJobsById }
  const missingJobIds = Array.from(
    new Set(targetApps.map((a: any) => String(a.job_id || '')).filter((id) => id && !jobsById[id]))
  )
  if (missingJobIds.length > 0) {
    const { data: jobRows } = await db
      .from('jobs')
      .select('*')
      .in('id', missingJobIds)

    const orgIds = Array.from(
      new Set((jobRows || []).map((j: any) => j.organization_id).filter(Boolean))
    )
    const orgsById: Record<string, any> = {}
    if (orgIds.length > 0) {
      const { data: orgRows } = await db
        .from('organizations')
        .select('*')
        .in('id', orgIds)
      for (const o of orgRows || []) orgsById[o.id] = o
    }
    for (const j of jobRows || []) {
      jobsById[String(j.id)] = {
        ...j,
        organizations: j.organization_id ? orgsById[j.organization_id] || null : null,
      }
    }
  }

  // Load live public.eor_placements rows for these packet_ids / user / org
  const packetIds = Array.from(
    new Set(
      targetApps
        .map((a: any) => a?.match_data?.trial_to_hire?.eor_packet_id)
        .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
    )
  )
  const eorByPacketId: Record<string, any> = {}
  if (packetIds.length > 0) {
    const { data: eorRows } = await db
      .from('eor_placements')
      .select('*')
      .in('packet_id', packetIds)
    for (const row of eorRows || []) {
      if (row.packet_id) eorByPacketId[String(row.packet_id)] = row
    }
  }

  const statusRank: Record<string, number> = {
    proposed: 0,
    accepted_pending_eor: 1,
    converted_direct: 2,
    ended: 3,
    declined: 4,
    withdrawn: 5,
  }

  const items = targetApps.map((app: any) => {
    const matchData = app.match_data || {}
    const rawHandshake = matchData.trial_to_hire || {}
    const rawJob = jobsById[String(app.job_id || '')] || null
    const rawOrg = rawJob
      ? Array.isArray(rawJob.organizations)
        ? rawJob.organizations[0]
        : rawJob.organizations || {}
      : {}

    const rowOrgCfg = rawOrg?.description ? parseEorConfigFromDescription(rawOrg.description) : null
    const rawRowAgreement =
      rawOrg?.ascen_client_agreement_status ||
      rowOrgCfg?.ascenClientAgreementStatus ||
      (viewerRole === 'employer' ? orgAgreementStatus : 'pending')
    const resolvedOrgAgreement: AscenClientAgreementStatus =
      rawRowAgreement === 'signed' || rawRowAgreement === 'sent' ? rawRowAgreement : 'pending'

    const eorRow = rawHandshake.eor_packet_id
      ? eorByPacketId[String(rawHandshake.eor_packet_id)] || null
      : null
    const liveCompliance = extractLivePlacementCompliance(eorRow, rawHandshake, resolvedOrgAgreement)

    const safeHandshake =
      viewerRole === 'employer'
        ? { ...rawHandshake }
        : {
            ...rawHandshake,
            employer_bill_rate: 0,
            po_number: null,
            invoice_cc_email: null,
          }

    const isUnlocked = Boolean(
      viewerRole === 'employer' ||
        app.is_revealed ||
        matchData.candidate_vault_released ||
        rawHandshake.status === 'proposed' ||
        rawHandshake.status === 'accepted_pending_eor' ||
        rawHandshake.status === 'converted_direct'
    )

    const realOrgName =
      rawOrg?.name ||
      rawHandshake?.legal_entity_name ||
      matchData?.employer_org_name ||
      'Verified Employer'
    const realOrgDomain = rawOrg?.domain || matchData?.employer_org_domain || null

    const messages = Array.isArray(matchData.messages) ? matchData.messages : []
    const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null
    const lastReadIso =
      viewerRole === 'employer' ? matchData.employer_last_read_at : matchData.candidate_last_read_at
    const isInboundMessage =
      viewerRole === 'employer'
        ? lastMsg?.sender_role === 'candidate' || lastMsg?.sender_role === 'system'
        : lastMsg?.sender_role === 'employer' || lastMsg?.sender_role === 'system'
    const hasUnread = Boolean(
      lastMsg &&
        isInboundMessage &&
        (!lastReadIso ||
          new Date(lastMsg.created_at).getTime() > new Date(lastReadIso).getTime())
    )

    return {
      id: app.id,
      job_id: app.job_id,
      status: app.status,
      initiated_by: app.initiated_by === 'employer' ? 'employer' : 'outbound',
      is_revealed: Boolean(app.is_revealed),
      match_score: app.match_score,
      created_at: app.created_at,
      reference_id: formatRef(app.id),
      job_title: rawJob?.title || 'Protected W-2 Role',
      job_location: rawJob?.location || safeHandshake.work_state || 'Remote / US',
      job_work_model: rawJob?.work_model || null,
      employer_name: isUnlocked ? realOrgName : 'Verified Employer',
      employer_domain: isUnlocked ? realOrgDomain : null,
      employer_email: isUnlocked ? matchData?.employer_contact_email || null : null,
      professional_full_name: matchData?.candidate_full_name || 'Verified Professional',
      professional_email:
        viewerRole === 'employer'
          ? matchData?.candidate_contact_email || null
          : matchData?.candidate_contact_email || user.email || null,
      vault_released: Boolean(matchData?.candidate_vault_released),
      messages,
      has_unread: hasUnread,
      placement: safeHandshake,
      compliance: liveCompliance,
    }
  })

  items.sort((a: any, b: any) => {
    const rankA = statusRank[String(a.placement?.status || '')] ?? 99
    const rankB = statusRank[String(b.placement?.status || '')] ?? 99
    if (rankA !== rankB) return rankA - rankB
    const tsA = new Date(
      a.placement?.lifecycle_updated_at ||
        a.placement?.responded_at ||
        a.placement?.proposed_at ||
        a.created_at ||
        0
    ).getTime()
    const tsB = new Date(
      b.placement?.lifecycle_updated_at ||
        b.placement?.responded_at ||
        b.placement?.proposed_at ||
        b.created_at ||
        0
    ).getTime()
    return tsB - tsA
  })

  return {
    viewerRole,
    hasEmployerOrg: Boolean(orgId),
    employerAgreementStatus: orgAgreementStatus,
    data: items,
    error: null,
  }
}
