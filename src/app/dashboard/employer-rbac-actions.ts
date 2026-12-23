'use server'

import crypto from 'node:crypto'
import { revalidatePath, unstable_noStore as noStore } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  BUILT_IN_ROLE_CAPABILITIES,
  canSeatAccessApplicantHuddle,
  canSeatAccessApplication,
  parseStoredSeatsFromOrgDescription,
  resolveEmployerSeatAccess,
  sanitizeCapabilities,
  sanitizeCapabilityOverrides,
  sanitizeSeatDisplayName,
  type ConflictRecusalRecord,
  type CustomAtsRoleRecord,
  type EmployerAtsRole,
  type EmployerRbacPolicyVault,
  type EmployerSeatCapabilities,
  type ResolvedEmployerSeatAccess,
  type SeatPermissionOverrides,
} from '@/lib/employer-rbac'
import {
  mutateEmployerRbacPolicyVault,
  readEmployerRbacPolicyVault,
} from '@/lib/employer-rbac-vault'
import { isE2eTestArtifactTitle, parseCompanyPortalConfig } from '@/lib/employer-ats'

export interface RbacTargetRoleOption {
  id: string
  title: string
  isActive: boolean
}

export interface RbacTargetApplicationOption {
  id: string
  jobId: string
  applicantName: string
  roleTitle: string
}

export interface DossierSeatAccessSummary {
  email: string
  userId?: string
  name: string
  roleLabel: string
  isPrimaryOwner: boolean
  canViewDossier: boolean
  canViewHuddle: boolean
  isRecused: boolean
  recusalId?: string
  recusalScope?: 'job' | 'application'
  recusalReason?: string
  recusalInitiatedBy?: string
}

async function getAuthenticatedRbacContext(): Promise<
  | { error: string }
  | {
      supabase: any
      adminDb: any
      user: any
      organizationId: string
      org: any
      memberRole: string
      actorLabel: string
      vault: EmployerRbacPolicyVault
      access: ResolvedEmployerSeatAccess
    }
> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle()

  if (profile?.role !== 'employer') {
    return { error: 'Employer access required.' }
  }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role, organizations(*)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'Organization profile required.' }
  }

  const org: any = Array.isArray((member as any).organizations)
    ? (member as any).organizations[0]
    : (member as any).organizations
  const organizationId = String(member.organization_id)
  const memberRole = String((member as any).role || 'member')

  const vault = await readEmployerRbacPolicyVault(organizationId)
  const access = resolveEmployerSeatAccess({
    memberRole,
    userId: user.id,
    userEmail: user.email,
    orgDescription: org?.description,
    policyVault: vault,
  })

  const actorLabel =
    sanitizeSeatDisplayName(profile?.full_name) ||
    sanitizeSeatDisplayName(user.user_metadata?.full_name) ||
    String(user.email || 'Workspace Admin')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 80)

  return {
    supabase,
    adminDb: getOpsServiceClient() || supabase,
    user,
    organizationId,
    org,
    memberRole,
    actorLabel,
    vault,
    access,
  }
}

function revalidateEmployerRbacPaths() {
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/company')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/roles')
  revalidatePath('/dashboard/employer/jobs')
  revalidatePath('/dashboard/employer/search')
  revalidatePath('/dashboard/employer/reporting')
  revalidatePath('/dashboard/employer/billing')
  revalidatePath('/dashboard/employer/membership')
}

export async function getEmployerRbacPolicyAction(): Promise<{
  ok: boolean
  vault?: EmployerRbacPolicyVault
  access?: ResolvedEmployerSeatAccess
  roleOptions?: RbacTargetRoleOption[]
  applicationOptions?: RbacTargetApplicationOption[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  let roleOptions: RbacTargetRoleOption[] = []
  let applicationOptions: RbacTargetApplicationOption[] = []

  if (ctx.access.capabilities.canManageTeamAndBilling) {
    const [{ data: orgJobs }, { data: orgApps }] = await Promise.all([
      ctx.adminDb
        .from('jobs')
        .select('id, title, is_active, structured_requirements')
        .eq('organization_id', ctx.organizationId)
        .order('created_at', { ascending: false }),
      ctx.adminDb
        .from('applications')
        .select('id, job_id, match_data, jobs!inner(id, title, organization_id), profiles:candidate_id(full_name)')
        .eq('jobs.organization_id', ctx.organizationId)
        .order('created_at', { ascending: false })
        .limit(120),
    ])

    roleOptions = (orgJobs || [])
      .filter((j: any) => !isE2eTestArtifactTitle(j.title))
      .map((j: any) => ({
        id: String(j.id),
        title: String(j.title || 'Protected Role'),
        isActive: Boolean(j.is_active),
      }))

    applicationOptions = (orgApps || []).map((a: any) => {
      const jobObj = Array.isArray(a.jobs) ? a.jobs[0] : a.jobs
      const profObj = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles
      const md = a.match_data && typeof a.match_data === 'object' ? a.match_data : {}
      const applicantName = String(
        md.candidate_full_name || profObj?.full_name || 'Verified Professional'
      ).trim()
      return {
        id: String(a.id),
        jobId: String(a.job_id),
        applicantName,
        roleTitle: String(jobObj?.title || 'Protected Role'),
      }
    })
  }

  return {
    ok: true,
    vault: ctx.vault,
    access: ctx.access,
    roleOptions,
    applicationOptions,
  }
}

export async function saveCustomAtsRoleAction(params: {
  id?: string | null
  name: string
  description?: string
  clonedFromPreset: EmployerAtsRole
  capabilities: EmployerSeatCapabilities
}): Promise<{
  ok: boolean
  role?: CustomAtsRoleRecord
  vault?: EmployerRbacPolicyVault
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      error: 'Forbidden: Only Workspace Owners or seats with Team & Billing permissions can manage custom roles.',
    }
  }

  const cleanName = String(params.name || '').replace(/[<>]/g, '').trim().slice(0, 48)
  if (!cleanName) {
    return { ok: false, error: 'Please enter a plain-English role name (up to 48 characters).' }
  }
  const cleanDesc = String(params.description || '').replace(/[<>]/g, '').trim().slice(0, 140)
  const preset: EmployerAtsRole =
    params.clonedFromPreset === 'admin' ||
    params.clonedFromPreset === 'recruiter' ||
    params.clonedFromPreset === 'hiring_manager' ||
    params.clonedFromPreset === 'interviewer'
      ? params.clonedFromPreset
      : 'interviewer'

  const cleanCaps = sanitizeCapabilities(params.capabilities, BUILT_IN_ROLE_CAPABILITIES[preset])
  const nowIso = new Date().toISOString()
  const targetId =
    String(params.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '') || `role_${crypto.randomBytes(5).toString('hex')}`

  if (['admin', 'recruiter', 'hiring_manager', 'interviewer'].includes(targetId.toLowerCase())) {
    return { ok: false, error: 'Built-in role presets cannot be overwritten.' }
  }

  let savedRole: CustomAtsRoleRecord | undefined
  const updated = await mutateEmployerRbacPolicyVault(
    ctx.organizationId,
    'customRoles',
    (vault) => {
      const existing = vault.customRoles.find((r) => r.id === targetId)
      const record: CustomAtsRoleRecord = {
        id: targetId,
        name: cleanName,
        description: cleanDesc,
        clonedFromPreset: preset,
        capabilities: cleanCaps,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: ctx.actorLabel,
      }
      savedRole = record
      const others = vault.customRoles.filter((r) => r.id !== targetId)
      return {
        ...vault,
        customRoles: [record, ...others],
      }
    }
  )

  revalidateEmployerRbacPaths()
  return { ok: true, role: savedRole, vault: updated }
}

export async function deleteCustomAtsRoleAction(params: {
  roleId: string
}): Promise<{
  ok: boolean
  reassignedCount?: number
  vault?: EmployerRbacPolicyVault
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      error: 'Forbidden: Only Workspace Owners or Admins can delete custom roles.',
    }
  }

  const targetId = String(params.roleId || '').trim()
  if (!targetId) return { ok: false, error: 'Missing custom role ID.' }

  let reassignedCount = 0
  const updated = await mutateEmployerRbacPolicyVault(
    ctx.organizationId,
    'all',
    (vault) => {
      const nextCustomRoles = vault.customRoles.filter((r) => r.id !== targetId)
      const nextAssignments = { ...vault.seatAssignments }
      const nowIso = new Date().toISOString()
      for (const [emailKey, assignment] of Object.entries(nextAssignments)) {
        if (assignment.baseRoleId === targetId) {
          reassignedCount++
          nextAssignments[emailKey] = {
            ...assignment,
            baseRoleId: 'interviewer',
            updatedAt: nowIso,
            updatedBy: ctx.actorLabel,
          }
        }
      }
      return {
        ...vault,
        customRoles: nextCustomRoles,
        seatAssignments: nextAssignments,
      }
    }
  )

  revalidateEmployerRbacPaths()
  return { ok: true, reassignedCount, vault: updated }
}

export async function saveSeatPolicyAssignmentAction(params: {
  seatEmail: string
  seatUserId?: string | null
  baseRoleId: string
  overrides: SeatPermissionOverrides
}): Promise<{
  ok: boolean
  vault?: EmployerRbacPolicyVault
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      error: 'Forbidden: Only Workspace Owners or Admins can edit seat roles and permission overrides.',
    }
  }

  const emailKey = String(params.seatEmail || '').trim().toLowerCase()
  if (!emailKey || !emailKey.includes('@')) {
    return { ok: false, error: 'Invalid seat email.' }
  }

  // Primary Owner Lockout Guard: verify whether the target seat is the org primary owner
  const { data: ownerRows } = await ctx.adminDb
    .from('organization_members')
    .select('user_id, role')
    .eq('organization_id', ctx.organizationId)
    .eq('role', 'owner')

  let isTargetPrimaryOwner = false
  for (const row of ownerRows || []) {
    if (params.seatUserId && String(row.user_id) === String(params.seatUserId)) {
      isTargetPrimaryOwner = true
      break
    }
    if (ctx.adminDb.auth?.admin?.getUserById && row.user_id) {
      try {
        const { data } = await ctx.adminDb.auth.admin.getUserById(String(row.user_id))
        if (String(data?.user?.email || '').trim().toLowerCase() === emailKey) {
          isTargetPrimaryOwner = true
          break
        }
      } catch {}
    }
  }

  const cleanOverrides = sanitizeCapabilityOverrides(params.overrides)
  let targetBaseRoleId = String(params.baseRoleId || '').trim() || 'interviewer'

  if (isTargetPrimaryOwner) {
    // Primary Owner cannot be demoted or stripped of canManageTeamAndBilling
    targetBaseRoleId = 'admin'
    if (cleanOverrides.canManageTeamAndBilling === false) {
      delete cleanOverrides.canManageTeamAndBilling
    }
  }

  const nowIso = new Date().toISOString()
  const updated = await mutateEmployerRbacPolicyVault(
    ctx.organizationId,
    'seatAssignments',
    (vault) => {
      const validCustom = vault.customRoles.some((r) => r.id === targetBaseRoleId)
      const isBuiltIn = ['admin', 'recruiter', 'hiring_manager', 'interviewer'].includes(
        targetBaseRoleId
      )
      const resolvedBaseId = isBuiltIn || validCustom ? targetBaseRoleId : 'interviewer'
      return {
        ...vault,
        seatAssignments: {
          ...vault.seatAssignments,
          [emailKey]: {
            email: emailKey,
            ...(params.seatUserId ? { userId: String(params.seatUserId).trim() } : {}),
            baseRoleId: resolvedBaseId,
            overrides: cleanOverrides,
            updatedAt: nowIso,
            updatedBy: ctx.actorLabel,
          },
        },
      }
    }
  )

  revalidateEmployerRbacPaths()
  return { ok: true, vault: updated }
}

export async function resetSeatPermissionOverridesAction(params: {
  seatEmail: string
}): Promise<{
  ok: boolean
  vault?: EmployerRbacPolicyVault
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      error: 'Forbidden: Only Workspace Owners or Admins can reset seat overrides.',
    }
  }

  const emailKey = String(params.seatEmail || '').trim().toLowerCase()
  if (!emailKey) return { ok: false, error: 'Missing seat email.' }

  const nowIso = new Date().toISOString()
  const updated = await mutateEmployerRbacPolicyVault(
    ctx.organizationId,
    'seatAssignments',
    (vault) => {
      const existing = vault.seatAssignments[emailKey]
      if (!existing) return vault
      return {
        ...vault,
        seatAssignments: {
          ...vault.seatAssignments,
          [emailKey]: {
            ...existing,
            overrides: {},
            updatedAt: nowIso,
            updatedBy: ctx.actorLabel,
          },
        },
      }
    }
  )

  revalidateEmployerRbacPaths()
  return { ok: true, vault: updated }
}

export async function createConflictRecusalAction(params: {
  seatEmail: string
  seatUserId?: string | null
  seatName?: string | null
  targetType: 'job' | 'application'
  targetId: string
  targetLabel?: string | null
  reason?: string | null
}): Promise<{
  ok: boolean
  recusal?: ConflictRecusalRecord
  vault?: EmployerRbacPolicyVault
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      error: 'Forbidden: Only Workspace Owners or Admins can assign teammate recusals.',
    }
  }

  const emailKey = String(params.seatEmail || '').trim().toLowerCase()
  const targetId = String(params.targetId || '').trim()
  const targetType = params.targetType === 'job' ? 'job' : 'application'
  if (!emailKey || !targetId) {
    return { ok: false, error: 'Please select a seat and a target role or applicant dossier.' }
  }

  // Verify target belongs to this organization
  let resolvedLabel = String(params.targetLabel || '').replace(/[<>]/g, '').trim().slice(0, 140)
  if (targetType === 'job') {
    const { data: jobRow } = await ctx.adminDb
      .from('jobs')
      .select('id, title')
      .eq('id', targetId)
      .eq('organization_id', ctx.organizationId)
      .maybeSingle()
    if (!jobRow) {
      return { ok: false, error: 'Protected Role not found in your workspace.' }
    }
    if (!resolvedLabel) resolvedLabel = String(jobRow.title || 'Protected Role')
  } else {
    const { data: appRow } = await ctx.adminDb
      .from('applications')
      .select('id, match_data, jobs!inner(id, title, organization_id), profiles:candidate_id(full_name)')
      .eq('id', targetId)
      .eq('jobs.organization_id', ctx.organizationId)
      .maybeSingle()
    if (!appRow) {
      return { ok: false, error: 'Applicant Dossier not found in your workspace.' }
    }
    if (!resolvedLabel) {
      const jobObj = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
      const profObj = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles
      const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
      const appName = String(md.candidate_full_name || profObj?.full_name || 'Verified Professional')
      resolvedLabel = `${appName} · ${String(jobObj?.title || 'Protected Role')}`
    }
  }

  const cleanReason = String(params.reason || '').replace(/[<>]/g, '').trim().slice(0, 200)
  const nowIso = new Date().toISOString()
  const record: ConflictRecusalRecord = {
    id: `rec_${crypto.randomBytes(5).toString('hex')}`,
    seatUserId: params.seatUserId ? String(params.seatUserId).trim() : undefined,
    seatEmail: emailKey,
    seatName: sanitizeSeatDisplayName(params.seatName) || undefined,
    targetType,
    targetId,
    targetLabel: resolvedLabel,
    reason: cleanReason || 'Conflict of interest recusal',
    initiatedBy: ctx.actorLabel,
    initiatedByUserId: String(ctx.user.id),
    createdAt: nowIso,
  }

  const updated = await mutateEmployerRbacPolicyVault(
    ctx.organizationId,
    'recusals',
    (vault) => {
      const filtered = vault.recusals.filter(
        (r) =>
          !(
            r.seatEmail.toLowerCase() === emailKey &&
            r.targetType === targetType &&
            r.targetId === targetId
          )
      )
      return {
        ...vault,
        recusals: [record, ...filtered],
      }
    }
  )

  revalidateEmployerRbacPaths()
  return { ok: true, recusal: record, vault: updated }
}

export async function selfRecuseFromApplicationAction(params: {
  applicationId: string
  reason?: string | null
}): Promise<{
  ok: boolean
  recusal?: ConflictRecusalRecord
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const { data: appRow } = await ctx.adminDb
    .from('applications')
    .select(
      'id, job_id, match_data, jobs!inner(id, title, employer_id, organization_id, structured_requirements), profiles:candidate_id(full_name)'
    )
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', ctx.organizationId)
    .maybeSingle()

  if (!appRow) {
    return { ok: false, error: 'Applicant Dossier not found in your workspace.' }
  }

  const jobObj = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const profObj = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles
  if (
    !canSeatAccessApplication({
      access: ctx.access,
      userId: ctx.user.id,
      userEmail: ctx.user.email,
      jobId: jobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'You do not currently have access to this dossier.' }
  }

  const emailKey = String(ctx.user.email || '').trim().toLowerCase()
  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const appName = String(md.candidate_full_name || profObj?.full_name || 'Verified Professional')
  const roleTitle = String(jobObj?.title || 'Protected Role')
  const cleanReason =
    String(params.reason || '').replace(/[<>]/g, '').trim().slice(0, 200) ||
    'Self-reported conflict of interest'

  const record: ConflictRecusalRecord = {
    id: `rec_${crypto.randomBytes(5).toString('hex')}`,
    seatUserId: String(ctx.user.id),
    seatEmail: emailKey,
    seatName: ctx.actorLabel,
    targetType: 'application',
    targetId: cleanAppId,
    targetLabel: `${appName} · ${roleTitle}`,
    reason: cleanReason,
    initiatedBy: 'self',
    initiatedByUserId: String(ctx.user.id),
    createdAt: new Date().toISOString(),
  }

  await mutateEmployerRbacPolicyVault(ctx.organizationId, 'recusals', (vault) => {
    const filtered = vault.recusals.filter(
      (r) =>
        !(
          (r.seatUserId === String(ctx.user.id) || r.seatEmail.toLowerCase() === emailKey) &&
          r.targetType === 'application' &&
          r.targetId === cleanAppId
        )
    )
    return {
      ...vault,
      recusals: [record, ...filtered],
    }
  })

  revalidateEmployerRbacPaths()
  return { ok: true, recusal: record }
}

export async function liftConflictRecusalAction(params: {
  recusalId: string
}): Promise<{
  ok: boolean
  vault?: EmployerRbacPolicyVault
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      error: 'Forbidden: Only a Workspace Owner or Admin can lift a Conflict-of-Interest recusal.',
    }
  }

  const cleanId = String(params.recusalId || '').trim()
  if (!cleanId) return { ok: false, error: 'Missing recusal ID.' }

  const updated = await mutateEmployerRbacPolicyVault(
    ctx.organizationId,
    'recusals',
    (vault) => ({
      ...vault,
      recusals: vault.recusals.filter((r) => r.id !== cleanId),
    })
  )

  revalidateEmployerRbacPaths()
  return { ok: true, vault: updated }
}

export async function getApplicationDossierSeatAccessAction(
  applicationId: string
): Promise<{
  ok: boolean
  seats: DossierSeatAccessSummary[]
  jobId?: string
  roleTitle?: string
  applicantName?: string
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedRbacContext()
  if ('error' in ctx) return { ok: false, seats: [], error: ctx.error }
  if (!ctx.access.capabilities.canManageTeamAndBilling) {
    return {
      ok: false,
      seats: [],
      error: 'Forbidden: Only Workspace Owners or Admins can inspect per-seat dossier access.',
    }
  }

  const cleanAppId = String(applicationId || '').trim()
  if (!cleanAppId) return { ok: false, seats: [], error: 'Missing application ID.' }

  const { data: appRow } = await ctx.adminDb
    .from('applications')
    .select(
      'id, job_id, match_data, jobs!inner(id, title, employer_id, organization_id, structured_requirements), profiles:candidate_id(full_name)'
    )
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', ctx.organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, seats: [], error: 'Applicant Dossier not found.' }

  const jobObj = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const profObj = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles
  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const applicantName = String(md.candidate_full_name || profObj?.full_name || 'Verified Professional')
  const roleTitle = String(jobObj?.title || 'Protected Role')

  const { data: members } = await ctx.adminDb
    .from('organization_members')
    .select('user_id, role')
    .eq('organization_id', ctx.organizationId)

  const memberIds = Array.from(
    new Set((members || []).map((m: any) => String(m.user_id || '')).filter(Boolean))
  )
  const { data: profiles } =
    memberIds.length > 0
      ? await ctx.adminDb.from('profiles').select('id, full_name').in('id', memberIds)
      : { data: [] as any[] }

  const profNameById = new Map<string, string>()
  for (const p of profiles || []) {
    if (p?.id && p?.full_name) profNameById.set(String(p.id), String(p.full_name))
  }

  const portalCfg = parseCompanyPortalConfig(ctx.org || {})
  const storedSeats = parseStoredSeatsFromOrgDescription(ctx.org?.description)
  const seatMap = new Map<
    string,
    { email: string; userId?: string; memberRole: string; name: string }
  >()

  for (const m of members || []) {
    const uid = String(m.user_id || '')
    if (!uid) continue
    let email = ''
    if (ctx.adminDb.auth?.admin?.getUserById) {
      try {
        const { data } = await ctx.adminDb.auth.admin.getUserById(uid)
        email = String(data?.user?.email || '').trim().toLowerCase()
      } catch {}
    }
    if (!email) continue
    const displayName =
      sanitizeSeatDisplayName(portalCfg.seatSettings?.[email]?.name) ||
      sanitizeSeatDisplayName(profNameById.get(uid)) ||
      email.split('@')[0]
    seatMap.set(email, {
      email,
      userId: uid,
      memberRole: String(m.role || 'member'),
      name: displayName,
    })
  }

  for (const s of storedSeats) {
    const email = s.email.toLowerCase()
    if (!seatMap.has(email)) {
      seatMap.set(email, {
        email,
        memberRole: s.role || 'member',
        name:
          sanitizeSeatDisplayName(portalCfg.seatSettings?.[email]?.name) ||
          sanitizeSeatDisplayName(s.name) ||
          email.split('@')[0],
      })
    }
  }

  const summaries: DossierSeatAccessSummary[] = []
  for (const entry of seatMap.values()) {
    const seatAccess = resolveEmployerSeatAccess({
      memberRole: entry.memberRole,
      userId: entry.userId,
      userEmail: entry.email,
      orgDescription: ctx.org?.description,
      policyVault: ctx.vault,
    })

    const matchedRecusal =
      seatAccess.activeRecusals.find(
        (r) => r.targetType === 'application' && r.targetId === cleanAppId
      ) ||
      seatAccess.activeRecusals.find(
        (r) => r.targetType === 'job' && r.targetId === String(jobObj?.id || '')
      )

    const canViewDossier = canSeatAccessApplication({
      access: seatAccess,
      userId: entry.userId,
      userEmail: entry.email,
      jobId: jobObj?.id,
      applicationId: cleanAppId,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
    const canViewHuddle = canSeatAccessApplicantHuddle({
      access: seatAccess,
      userId: entry.userId,
      userEmail: entry.email,
      jobId: jobObj?.id,
      applicationId: cleanAppId,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })

    summaries.push({
      email: entry.email,
      userId: entry.userId,
      name: entry.name,
      roleLabel: seatAccess.baseRoleLabel,
      isPrimaryOwner: seatAccess.isPrimaryOwner,
      canViewDossier,
      canViewHuddle,
      isRecused: Boolean(matchedRecusal),
      recusalId: matchedRecusal?.id,
      recusalScope: matchedRecusal?.targetType,
      recusalReason: matchedRecusal?.reason,
      recusalInitiatedBy: matchedRecusal?.initiatedBy,
    })
  }

  summaries.sort((a, b) => {
    if (a.isPrimaryOwner !== b.isPrimaryOwner) return a.isPrimaryOwner ? -1 : 1
    if (a.isRecused !== b.isRecused) return a.isRecused ? 1 : -1
    return a.name.localeCompare(b.name)
  })

  return {
    ok: true,
    seats: summaries,
    jobId: String(jobObj?.id || ''),
    roleTitle,
    applicantName,
  }
}
