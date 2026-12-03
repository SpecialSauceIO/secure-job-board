import {
  ASCEN_PASS_THROUGH_BILLING_NOTE,
  getAscenServiceClient,
  isAscenLiveConfigured,
  isMissingColumnError,
  provisionAscenW2Placement,
  type AscenAddressPayload,
  type AscenAssignmentStatus,
  type AscenOnboardingProgress,
} from '@/lib/ascen-eor'
import {
  embedEorConfigInDescription,
  parseEorConfigFromDescription,
} from '@/lib/eor-config'
import { pushToOpsControlPlane } from '@/lib/ops-bridge'

export interface EorPostalAddress {
  street1: string
  street2?: string | null
  city: string
  state: string
  postalcode: string
}

export interface EorPlacementHandoffInput {
  packetId: string
  referenceId: string
  roleTitle: string
  roleDescription?: string | null
  roleCategory?: string | null
  contractTrack: 'trial_to_hire_90d' | 'fixed_term_w2' | 'open_ended_w2'
  trialDays: number
  targetStartDate: string
  hourlyPayRate: number
  employerBillRate: number
  weeklyHours: number
  wcCode?: string | null
  poNumber?: string | null
  workFromHome?: boolean
  worksiteAddress?: EorPostalAddress | null
  requireBackgroundCheck: boolean
  requireDrugScreening: boolean
  scopeNote?: string | null
  professionalUserId?: string | null
  employer: {
    orgId?: string | null
    name: string
    legalEntityName?: string | null
    domain?: string | null
    website?: string | null
    natureOfBusiness?: string | null
    contactName?: string | null
    contactEmail: string
    contactPhone?: string | null
    timecardApproverName?: string | null
    timecardApproverEmail?: string | null
    supervisorName?: string | null
    invoiceCcEmail?: string | null
    address?: EorPostalAddress | null
    cachedPartnerClientId?: string | number | null
  }
  professional: {
    fullName: string
    email: string
    mobilePhone?: string | null
    workState: string
    address: EorPostalAddress
    cachedPartnerAssociateId?: string | number | null
  }
}

export interface EorPlacementHandoffResult {
  syncStatus: 'synced' | 'pending_rates' | 'manual_fallback'
  clientId: string | number | null
  contactId: string | number | null
  associateId: string | number | null
  assignmentId: string | number | null
  placementId: string | number | null
  jobId?: string | null
  workLocationId?: string | null
  assignmentStatus?: AscenAssignmentStatus
  canEnterTime?: boolean
  hasCompletedScreenings?: boolean
  effectiveHasCompletedI9?: boolean
  onboardingUrl?: string | null
  onboardingProgress?: AscenOnboardingProgress | null
  duplicateContractorConflict?: boolean
  usedExistingAssociate: boolean
  summaryNote: string
  errorDetail?: string | null
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

export function buildMinimalPlacementOrderPdfBase64(lines: string[]): string {
  const safeLines = lines.slice(0, 22).map((line) => escapePdfText(line.slice(0, 92)))
  const streamOps = [
    'BT',
    '/F1 10 Tf',
    '50 740 Td',
    '14 TL',
    ...safeLines.map((line, idx) => (idx === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)),
    'ET',
  ].join('\n')

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, 'utf8')} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += obj
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return Buffer.from(pdf, 'utf8').toString('base64')
}

function splitFullName(fullName?: string | null, fallbackFirst = 'Hiring', fallbackLast = 'Lead'): {
  firstName: string
  lastName: string
} {
  const cleaned = String(fullName || '').trim()
  if (!cleaned) return { firstName: fallbackFirst, lastName: fallbackLast }
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return { firstName: parts[0], lastName: fallbackLast }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  }
}

function toAscenAddress(addr?: EorPostalAddress | null): AscenAddressPayload | null {
  if (!addr || !addr.street1 || !addr.city || !addr.postalcode) return null
  return {
    street_address_line_1: addr.street1,
    street_address_line_2: addr.street2 || null,
    city: addr.city,
    state: addr.state,
    zipcode: addr.postalcode,
    country: 'US',
  }
}

async function resolveOrgAscenClientId(
  orgId?: string | null,
  cachedPartnerClientId?: string | number | null
): Promise<string | null> {
  if (cachedPartnerClientId) return String(cachedPartnerClientId).trim() || null
  if (!orgId) return null

  const supabase = getAscenServiceClient()
  if (!supabase) return null

  try {
    const { data: org } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', orgId)
      .maybeSingle()

    if (!org) return null
    if (typeof org.ascen_client_id === 'string' && org.ascen_client_id.trim()) {
      return org.ascen_client_id.trim()
    }
    const cfg = parseEorConfigFromDescription(org.description)
    if (cfg.ascenClientId) return cfg.ascenClientId
  } catch {
    // Non-fatal fallback
  }
  return null
}

async function persistOrgAscenClientMetadata(
  orgId: string | null | undefined,
  ascenClientId: string | null,
  hasSignedClientAgreement: boolean | null
): Promise<void> {
  if (!orgId || !ascenClientId) return
  const supabase = getAscenServiceClient()
  if (!supabase) return

  const nowIso = new Date().toISOString()
  const agreementStatus: 'sent' | 'signed' = hasSignedClientAgreement === true ? 'signed' : 'sent'

  try {
    const { data: org } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', orgId)
      .maybeSingle()

    if (!org) return

    const existingCfg = parseEorConfigFromDescription(org.description)
    const nextCfg = {
      ...existingCfg,
      ascenClientId,
      ascenClientAgreementStatus:
        existingCfg.ascenClientAgreementStatus === 'signed' ? ('signed' as const) : agreementStatus,
      ascenClientAgreementSignedAt:
        hasSignedClientAgreement === true
          ? nowIso
          : existingCfg.ascenClientAgreementSignedAt || null,
    }
    const updatedDescription = embedEorConfigInDescription(org.description, nextCfg)

    const colPatch: Record<string, unknown> = {
      description: updatedDescription,
      ascen_client_id: ascenClientId,
      ascen_client_agreement_status:
        org.ascen_client_agreement_status === 'signed' ? 'signed' : agreementStatus,
    }
    if (hasSignedClientAgreement === true) {
      colPatch.ascen_client_agreement_signed_at = nowIso
    }

    const res = await supabase
      .from('organizations')
      .update(colPatch)
      .eq('id', orgId)

    if (res.error && isMissingColumnError(res.error)) {
      await supabase
        .from('organizations')
        .update({ description: updatedDescription })
        .eq('id', orgId)
    }
  } catch (err) {
    console.warn('organizations Ascen client_id persist skipped:', err)
  }
}

async function upsertEorPlacementResilient(params: {
  input: EorPlacementHandoffInput
  eorStatus:
    | 'pending_sync'
    | 'onboarding_invited'
    | 'i9_pending'
    | 'w4_pending'
    | 'active_w2'
    | 'converted_direct'
    | 'ended'
    | 'sync_failed'
  ascenClientId: string | null
  ascenJobId: string | null
  ascenWorkLocationId: string | null
  ascenContractorId: string | null
  ascenAssignmentId: string | null
  ascenOnboardingUrl: string | null
  assignmentStatus: AscenAssignmentStatus
  canEnterTime: boolean
  hasCompletedScreenings: boolean
  effectiveHasCompletedI9: boolean
  workFromHome: boolean
  onboardingProgress: AscenOnboardingProgress
}): Promise<void> {
  const supabase = getAscenServiceClient()
  if (!supabase) return

  const nowIso = new Date().toISOString()
  const metadata = {
    roleTitle: params.input.roleTitle,
    employerName: params.input.employer.legalEntityName || params.input.employer.name,
    professionalEmail: params.input.professional.email,
    workState: params.input.professional.workState,
    passThroughBillingNote: ASCEN_PASS_THROUGH_BILLING_NOTE,
    ascen_v2: {
      ascen_client_id: params.ascenClientId,
      ascen_job_id: params.ascenJobId,
      ascen_work_location_id: params.ascenWorkLocationId,
      ascen_contractor_id: params.ascenContractorId,
      ascen_assignment_id: params.ascenAssignmentId,
      assignment_status: params.assignmentStatus,
      can_enter_time: params.canEnterTime,
      has_completed_screenings: params.hasCompletedScreenings,
      effective_has_completed_i9: params.effectiveHasCompletedI9,
      work_from_home: params.workFromHome,
      onboarding_progress: params.onboardingProgress,
      last_synced_at: nowIso,
    },
  }

  const baseRow: Record<string, unknown> = {
    packet_id: params.input.packetId,
    reference_id: params.input.referenceId,
    organization_id: params.input.employer.orgId || null,
    professional_user_id: params.input.professionalUserId || null,
    provider: 'ascen',
    ascen_company_id: params.ascenClientId,
    ascen_worker_id: params.ascenContractorId,
    ascen_placement_id: params.ascenAssignmentId,
    ascen_onboarding_url: params.ascenOnboardingUrl,
    contract_track: params.input.contractTrack,
    eor_status: params.eorStatus,
    hourly_pay_rate: params.input.hourlyPayRate,
    employer_bill_rate: params.input.employerBillRate,
    weekly_hours: params.input.weeklyHours,
    target_start_date: params.input.targetStartDate || null,
    last_synced_at: nowIso,
    metadata,
    updated_at: nowIso,
  }

  const fullRow: Record<string, unknown> = {
    ...baseRow,
    ascen_client_id: params.ascenClientId,
    ascen_contractor_id: params.ascenContractorId,
    ascen_assignment_id: params.ascenAssignmentId,
    ascen_job_id: params.ascenJobId,
    ascen_work_location_id: params.ascenWorkLocationId,
    assignment_status: params.assignmentStatus,
    can_enter_time: params.canEnterTime,
    has_completed_screenings: params.hasCompletedScreenings,
    effective_has_completed_i9: params.effectiveHasCompletedI9,
    work_from_home: params.workFromHome,
    onboarding_progress: params.onboardingProgress,
  }

  const res = await supabase
    .from('eor_placements')
    .upsert(fullRow, { onConflict: 'packet_id' })

  if (res.error && isMissingColumnError(res.error)) {
    const fallbackRes = await supabase
      .from('eor_placements')
      .upsert(baseRow, { onConflict: 'packet_id' })
    if (fallbackRes.error) {
      console.warn('eor_placements fallback upsert skipped:', fallbackRes.error.message)
    }
  } else if (res.error) {
    console.warn('eor_placements upsert skipped:', res.error.message)
  }
}

export async function submitW2PlacementHandoff(
  input: EorPlacementHandoffInput
): Promise<EorPlacementHandoffResult> {
  const workFromHome =
    typeof input.workFromHome === 'boolean'
      ? input.workFromHome
      : !Boolean(input.worksiteAddress?.street1)

  const existingClientId = await resolveOrgAscenClientId(
    input.employer.orgId,
    input.employer.cachedPartnerClientId
  )
  const existingContractorId = input.professional.cachedPartnerAssociateId
    ? String(input.professional.cachedPartnerAssociateId).trim() || null
    : null

  const defaultProgress: AscenOnboardingProgress = {
    required_items: [],
    completed_items: [],
    pass_through_billing_note: ASCEN_PASS_THROUGH_BILLING_NOTE,
  }

  // Clean manual fallback when live Ascen API credentials are unset (local/staging safety)
  if (!isAscenLiveConfigured()) {
    await upsertEorPlacementResilient({
      input,
      eorStatus: 'pending_sync',
      ascenClientId: existingClientId,
      ascenJobId: null,
      ascenWorkLocationId: null,
      ascenContractorId: existingContractorId,
      ascenAssignmentId: null,
      ascenOnboardingUrl: null,
      assignmentStatus: 'pending',
      canEnterTime: false,
      hasCompletedScreenings: false,
      effectiveHasCompletedI9: false,
      workFromHome,
      onboardingProgress: defaultProgress,
    })

    return {
      syncStatus: 'manual_fallback',
      clientId: existingClientId,
      contactId: null,
      associateId: existingContractorId,
      assignmentId: null,
      placementId: null,
      jobId: null,
      workLocationId: null,
      assignmentStatus: 'pending',
      canEnterTime: false,
      hasCompletedScreenings: false,
      effectiveHasCompletedI9: false,
      onboardingUrl: null,
      onboardingProgress: defaultProgress,
      duplicateContractorConflict: false,
      usedExistingAssociate: Boolean(existingContractorId),
      summaryNote: `Packet ${input.packetId} queued in SpecialSauce Operations Console for U.S. W-2 Payroll onboarding dispatch.`,
      errorDetail: null,
    }
  }

  const empContact = splitFullName(
    input.employer.contactName || input.employer.timecardApproverName,
    'Hiring',
    'Manager'
  )
  const profName = splitFullName(input.professional.fullName, 'Verified', 'Professional')

  const prov = await provisionAscenW2Placement({
    packetId: input.packetId,
    referenceId: input.referenceId,
    roleTitle: input.roleTitle,
    roleDescription: input.roleDescription || null,
    roleCategory: input.roleCategory || null,
    targetStartDate: input.targetStartDate,
    hourlyPayRate: input.hourlyPayRate,
    employerBillRate: input.employerBillRate,
    weeklyHours: input.weeklyHours,
    wcCode: input.wcCode || '8810',
    poNumber: input.poNumber || null,
    workFromHome,
    worksiteAddress: workFromHome ? null : toAscenAddress(input.worksiteAddress),
    scopeNote: input.scopeNote || null,
    employer: {
      existingAscenClientId: existingClientId,
      entityName: input.employer.legalEntityName || input.employer.name,
      contactFirstName: empContact.firstName,
      contactLastName: empContact.lastName,
      contactEmail: input.employer.contactEmail,
      contactPhoneNumber: input.employer.contactPhone || '512-555-0100',
      contactTitle: 'Hiring Manager',
      website: input.employer.website || input.employer.domain || 'https://www.specialsauce.io',
      natureOfBusiness: input.employer.natureOfBusiness || 'Professional & Technology Services',
      billingEmail: input.employer.invoiceCcEmail || input.employer.contactEmail,
      timecardApproverEmail: input.employer.timecardApproverEmail || input.employer.contactEmail,
      address: toAscenAddress(input.employer.address),
    },
    professional: {
      existingAscenContractorId: existingContractorId,
      firstName: profName.firstName,
      lastName: profName.lastName,
      email: input.professional.email,
      phoneNumber: input.professional.mobilePhone || null,
      address: toAscenAddress(input.professional.address),
    },
  })

  if (prov.ascenClientId) {
    await persistOrgAscenClientMetadata(
      input.employer.orgId,
      prov.ascenClientId,
      prov.hasSignedClientAgreement
    )
  }

  if (prov.status === 'duplicate_contractor_email') {
    await upsertEorPlacementResilient({
      input,
      eorStatus: 'pending_sync',
      ascenClientId: prov.ascenClientId,
      ascenJobId: prov.ascenJobId,
      ascenWorkLocationId: prov.ascenWorkLocationId,
      ascenContractorId: null,
      ascenAssignmentId: null,
      ascenOnboardingUrl: null,
      assignmentStatus: 'pending',
      canEnterTime: false,
      hasCompletedScreenings: false,
      effectiveHasCompletedI9: false,
      workFromHome,
      onboardingProgress: prov.onboardingProgress,
    })

    await pushToOpsControlPlane({
      event_type: 'work_item',
      id: `TKT-${Date.now().toString().slice(-6)}`,
      work_item_type: 'EOR_Placement_Order',
      priority: 'high',
      owned_by: 'Special Sauce Support',
      reporter_name: input.employer.name,
      reporter_email: input.employer.contactEmail || 'support@specialsauce.io',
      subject: `[Partner Migration Needed ${input.packetId}] Existing W-2 Worker Email (${input.professional.email})`,
      category: 'W-2 Payroll',
      platform_area: 'EOR Partner Migration',
      related_ref_id: input.referenceId,
      description: [
        `Ascen returned a duplicate-email conflict when provisioning Professional ${input.professional.fullName} (${input.professional.email}) for ${input.employer.legalEntityName || input.employer.name} — "${input.roleTitle}".`,
        `Steps 1–3 were recorded cleanly so no duplicate Employer/Job records will be created on retry: Client=${prov.ascenClientId || 'n/a'}, Job=${prov.ascenJobId || 'n/a'}, WorkLocation=${prov.ascenWorkLocationId || 'WFH'}.`,
        `Action Required: Coordinate manual Ascen partner account migration / contractor linking for ${input.professional.email} and bind the assignment for Packet ${input.packetId}.`,
        prov.errorDetail ? `API Detail: ${prov.errorDetail}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
    }).catch((err) => {
      console.error('Duplicate contractor Ops escalation failed:', err)
    })

    return {
      syncStatus: 'manual_fallback',
      clientId: prov.ascenClientId,
      contactId: null,
      associateId: null,
      assignmentId: null,
      placementId: null,
      jobId: prov.ascenJobId,
      workLocationId: prov.ascenWorkLocationId,
      assignmentStatus: 'pending',
      canEnterTime: false,
      hasCompletedScreenings: false,
      effectiveHasCompletedI9: false,
      onboardingUrl: null,
      onboardingProgress: prov.onboardingProgress,
      duplicateContractorConflict: true,
      usedExistingAssociate: false,
      summaryNote: `Packet ${input.packetId} accepted and routed to SpecialSauce Operations to link an existing W-2 payroll account for this Professional.`,
      errorDetail: prov.errorDetail,
    }
  }

  if (prov.status === 'provisioned' && prov.ascenAssignmentId) {
    const initialEorStatus =
      prov.assignmentStatus === 'live' && prov.canEnterTime
        ? 'active_w2'
        : prov.assignmentStatus === 'denied'
        ? 'sync_failed'
        : 'onboarding_invited'

    await upsertEorPlacementResilient({
      input,
      eorStatus: initialEorStatus,
      ascenClientId: prov.ascenClientId,
      ascenJobId: prov.ascenJobId,
      ascenWorkLocationId: prov.ascenWorkLocationId,
      ascenContractorId: prov.ascenContractorId,
      ascenAssignmentId: prov.ascenAssignmentId,
      ascenOnboardingUrl: prov.onboardingUrl,
      assignmentStatus: prov.assignmentStatus,
      canEnterTime: prov.canEnterTime,
      hasCompletedScreenings: prov.hasCompletedScreenings,
      effectiveHasCompletedI9: prov.effectiveHasCompletedI9,
      workFromHome,
      onboardingProgress: prov.onboardingProgress,
    })

    return {
      syncStatus: 'synced',
      clientId: prov.ascenClientId,
      contactId: null,
      associateId: prov.ascenContractorId,
      assignmentId: prov.ascenAssignmentId,
      placementId: prov.ascenAssignmentId,
      jobId: prov.ascenJobId,
      workLocationId: prov.ascenWorkLocationId,
      assignmentStatus: prov.assignmentStatus,
      canEnterTime: prov.canEnterTime,
      hasCompletedScreenings: prov.hasCompletedScreenings,
      effectiveHasCompletedI9: prov.effectiveHasCompletedI9,
      onboardingUrl: prov.onboardingUrl,
      onboardingProgress: prov.onboardingProgress,
      duplicateContractorConflict: false,
      usedExistingAssociate: prov.reusedContractor,
      summaryNote:
        prov.assignmentStatus === 'awaiting_approval'
          ? `W-2 Assignment ${prov.ascenAssignmentId} submitted (Awaiting Employer & Compliance Approval). Professional onboarding paperwork is active while routine Employer verification completes.`
          : `W-2 Assignment ${prov.ascenAssignmentId} provisioned and submitted for W-2 onboarding.`,
      errorDetail: null,
    }
  }

  // Graceful fallback on transient or unexpected API failure (preserve partial IDs)
  await upsertEorPlacementResilient({
    input,
    eorStatus: 'pending_sync',
    ascenClientId: prov.ascenClientId,
    ascenJobId: prov.ascenJobId,
    ascenWorkLocationId: prov.ascenWorkLocationId,
    ascenContractorId: prov.ascenContractorId,
    ascenAssignmentId: prov.ascenAssignmentId,
    ascenOnboardingUrl: null,
    assignmentStatus: 'pending',
    canEnterTime: false,
    hasCompletedScreenings: false,
    effectiveHasCompletedI9: false,
    workFromHome,
    onboardingProgress: prov.onboardingProgress,
  })

  return {
    syncStatus: 'manual_fallback',
    clientId: prov.ascenClientId,
    contactId: null,
    associateId: prov.ascenContractorId,
    assignmentId: prov.ascenAssignmentId,
    placementId: prov.ascenAssignmentId,
    jobId: prov.ascenJobId,
    workLocationId: prov.ascenWorkLocationId,
    assignmentStatus: 'pending',
    canEnterTime: false,
    hasCompletedScreenings: false,
    effectiveHasCompletedI9: false,
    onboardingUrl: null,
    onboardingProgress: prov.onboardingProgress,
    duplicateContractorConflict: false,
    usedExistingAssociate: prov.reusedContractor,
    summaryNote: `Packet ${input.packetId} accepted and queued in SpecialSauce Operations Console for W-2 payroll completion.`,
    errorDetail: prov.errorDetail,
  }
}
