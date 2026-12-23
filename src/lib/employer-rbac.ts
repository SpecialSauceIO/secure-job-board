import { parseCompanyPortalConfig } from '@/lib/employer-ats'

export type EmployerAtsRole = 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer'

export type PipelineScopeCapability = 'all_roles' | 'assigned_only'
export type ExternalApplicantChatCapability = 'send_reply' | 'read_only' | 'none'

export interface EmployerSeatCapabilities {
  // Group 1 — Pipeline & Dossier Scope
  pipelineScope: PipelineScopeCapability
  // Group 2 — Roles & Talent Directory
  canManageRolesAndTemplates: boolean
  canSearchDirectoryAndInvite: boolean
  // Group 3 — Evaluation & Pipeline Actions
  canMoveStagesAndAssign: boolean
  canSubmitScorecards: boolean
  canManageTeamScorecards: boolean
  // Group 4 — Secure Chat Access
  externalApplicantChat: ExternalApplicantChatCapability
  canAccessInternalGeneralAndDms: boolean
  canAccessApplicantHuddles: boolean
  // Group 5 — Offers, Compensation & Analytics
  canViewCompensationAndOffers: boolean
  canSendOffersAndExportPayroll: boolean
  canViewReportingStudio: boolean
  canManageTeamAndBilling: boolean
}

export type SeatPermissionOverrides = Partial<EmployerSeatCapabilities>

export interface CustomAtsRoleRecord {
  id: string
  name: string
  description: string
  clonedFromPreset: EmployerAtsRole
  capabilities: EmployerSeatCapabilities
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface SeatPolicyAssignmentRecord {
  email: string
  userId?: string
  baseRoleId: string // built-in EmployerAtsRole or CustomAtsRoleRecord.id
  overrides: SeatPermissionOverrides
  updatedAt: string
  updatedBy?: string
}

export interface ConflictRecusalRecord {
  id: string
  seatUserId?: string
  seatEmail: string
  seatName?: string
  targetType: 'job' | 'application'
  targetId: string
  targetLabel: string
  reason: string
  initiatedBy: 'self' | string
  initiatedByUserId?: string
  createdAt: string
}

export interface EmployerRbacPolicyVault {
  version: 1
  organization_id: string
  updated_at: string
  customRoles: CustomAtsRoleRecord[]
  seatAssignments: Record<string, SeatPolicyAssignmentRecord>
  recusals: ConflictRecusalRecord[]
}

export interface EmployerRoleMeta {
  id: EmployerAtsRole
  label: string
  shortLabel: string
  summary: string
  badgeClass: string
}

export const EMPLOYER_ATS_ROLES: EmployerRoleMeta[] = [
  {
    id: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    summary:
      'Full access to billing, company & portal settings, team seats, custom roles, all openings, Talent Directory, pipeline, interviews, and formal offers.',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    id: 'recruiter',
    label: 'Recruiter / HR',
    shortLabel: 'Recruiter / HR',
    summary:
      'Create & edit all roles, assign hiring teams, search Talent Directory, manage pipeline & interviews, draft/send offers, and view reporting.',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  {
    id: 'hiring_manager',
    label: 'Hiring Manager',
    shortLabel: 'Hiring Manager',
    summary:
      'Manage assigned roles, review & move applicants in assigned pipelines, schedule interviews, submit scorecards, and view/approve offers on assigned roles.',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  {
    id: 'interviewer',
    label: 'Interviewer',
    shortLabel: 'Interviewer',
    summary:
      'View assigned interviews, resumes, and interview briefs, and submit or edit your own structured scorecards. Billing, stage moves, and compensation stay hidden.',
    badgeClass: 'border-slate-600 bg-slate-800/80 text-slate-200',
  },
]

export const BUILT_IN_ROLE_CAPABILITIES: Record<EmployerAtsRole, EmployerSeatCapabilities> = {
  admin: {
    pipelineScope: 'all_roles',
    canManageRolesAndTemplates: true,
    canSearchDirectoryAndInvite: true,
    canMoveStagesAndAssign: true,
    canSubmitScorecards: true,
    canManageTeamScorecards: true,
    externalApplicantChat: 'send_reply',
    canAccessInternalGeneralAndDms: true,
    canAccessApplicantHuddles: true,
    canViewCompensationAndOffers: true,
    canSendOffersAndExportPayroll: true,
    canViewReportingStudio: true,
    canManageTeamAndBilling: true,
  },
  recruiter: {
    pipelineScope: 'all_roles',
    canManageRolesAndTemplates: true,
    canSearchDirectoryAndInvite: true,
    canMoveStagesAndAssign: true,
    canSubmitScorecards: true,
    canManageTeamScorecards: true,
    externalApplicantChat: 'send_reply',
    canAccessInternalGeneralAndDms: true,
    canAccessApplicantHuddles: true,
    canViewCompensationAndOffers: true,
    canSendOffersAndExportPayroll: true,
    canViewReportingStudio: true,
    canManageTeamAndBilling: false,
  },
  hiring_manager: {
    pipelineScope: 'assigned_only',
    canManageRolesAndTemplates: false,
    canSearchDirectoryAndInvite: true,
    canMoveStagesAndAssign: true,
    canSubmitScorecards: true,
    canManageTeamScorecards: true,
    externalApplicantChat: 'send_reply',
    canAccessInternalGeneralAndDms: true,
    canAccessApplicantHuddles: true,
    canViewCompensationAndOffers: true,
    canSendOffersAndExportPayroll: true,
    canViewReportingStudio: true,
    canManageTeamAndBilling: false,
  },
  interviewer: {
    pipelineScope: 'assigned_only',
    canManageRolesAndTemplates: false,
    canSearchDirectoryAndInvite: false,
    canMoveStagesAndAssign: false,
    canSubmitScorecards: true,
    canManageTeamScorecards: false,
    externalApplicantChat: 'read_only',
    canAccessInternalGeneralAndDms: true,
    canAccessApplicantHuddles: true,
    canViewCompensationAndOffers: false,
    canSendOffersAndExportPayroll: false,
    canViewReportingStudio: false,
    canManageTeamAndBilling: false,
  },
}

export interface CustomRoleStarterTemplate {
  key: string
  name: string
  description: string
  clonedFromPreset: EmployerAtsRole
  capabilities: EmployerSeatCapabilities
}

export const CUSTOM_ROLE_STARTER_TEMPLATES: CustomRoleStarterTemplate[] = [
  {
    key: 'outside_recruiting_consultant',
    name: 'Outside Recruiting Consultant',
    description:
      'Assigned roles only. Can source, invite, move stages, and chat with applicants, without access to compensation, offers, or internal #general.',
    clonedFromPreset: 'recruiter',
    capabilities: {
      pipelineScope: 'assigned_only',
      canManageRolesAndTemplates: false,
      canSearchDirectoryAndInvite: true,
      canMoveStagesAndAssign: true,
      canSubmitScorecards: true,
      canManageTeamScorecards: false,
      externalApplicantChat: 'send_reply',
      canAccessInternalGeneralAndDms: false,
      canAccessApplicantHuddles: true,
      canViewCompensationAndOffers: false,
      canSendOffersAndExportPayroll: false,
      canViewReportingStudio: false,
      canManageTeamAndBilling: false,
    },
  },
  {
    key: 'executive_reviewer',
    name: 'Executive Reviewer',
    description:
      'All workspace roles, Reporting Studio, and compensation visibility with read-only external chat and scorecard submission.',
    clonedFromPreset: 'interviewer',
    capabilities: {
      pipelineScope: 'all_roles',
      canManageRolesAndTemplates: false,
      canSearchDirectoryAndInvite: false,
      canMoveStagesAndAssign: false,
      canSubmitScorecards: true,
      canManageTeamScorecards: false,
      externalApplicantChat: 'read_only',
      canAccessInternalGeneralAndDms: true,
      canAccessApplicantHuddles: true,
      canViewCompensationAndOffers: true,
      canSendOffersAndExportPayroll: false,
      canViewReportingStudio: true,
      canManageTeamAndBilling: false,
    },
  },
  {
    key: 'hr_payroll_ops',
    name: 'HR & Payroll Ops',
    description:
      'Full visibility across roles for sending formal e-sign offers, exporting Ready-for-Payroll packets, and reviewing Reporting Studio.',
    clonedFromPreset: 'recruiter',
    capabilities: {
      pipelineScope: 'all_roles',
      canManageRolesAndTemplates: false,
      canSearchDirectoryAndInvite: false,
      canMoveStagesAndAssign: true,
      canSubmitScorecards: false,
      canManageTeamScorecards: false,
      externalApplicantChat: 'read_only',
      canAccessInternalGeneralAndDms: true,
      canAccessApplicantHuddles: false,
      canViewCompensationAndOffers: true,
      canSendOffersAndExportPayroll: true,
      canViewReportingStudio: true,
      canManageTeamAndBilling: false,
    },
  },
]

export const CAPABILITY_KEYS: Array<keyof EmployerSeatCapabilities> = [
  'pipelineScope',
  'canManageRolesAndTemplates',
  'canSearchDirectoryAndInvite',
  'canMoveStagesAndAssign',
  'canSubmitScorecards',
  'canManageTeamScorecards',
  'externalApplicantChat',
  'canAccessInternalGeneralAndDms',
  'canAccessApplicantHuddles',
  'canViewCompensationAndOffers',
  'canSendOffersAndExportPayroll',
  'canViewReportingStudio',
  'canManageTeamAndBilling',
]

export function sanitizeCapabilities(
  raw: unknown,
  fallback: EmployerSeatCapabilities = BUILT_IN_ROLE_CAPABILITIES.interviewer
): EmployerSeatCapabilities {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {}
  return {
    pipelineScope:
      src.pipelineScope === 'all_roles' || src.pipelineScope === 'assigned_only'
        ? src.pipelineScope
        : fallback.pipelineScope,
    canManageRolesAndTemplates:
      typeof src.canManageRolesAndTemplates === 'boolean'
        ? src.canManageRolesAndTemplates
        : fallback.canManageRolesAndTemplates,
    canSearchDirectoryAndInvite:
      typeof src.canSearchDirectoryAndInvite === 'boolean'
        ? src.canSearchDirectoryAndInvite
        : fallback.canSearchDirectoryAndInvite,
    canMoveStagesAndAssign:
      typeof src.canMoveStagesAndAssign === 'boolean'
        ? src.canMoveStagesAndAssign
        : fallback.canMoveStagesAndAssign,
    canSubmitScorecards:
      typeof src.canSubmitScorecards === 'boolean'
        ? src.canSubmitScorecards
        : fallback.canSubmitScorecards,
    canManageTeamScorecards:
      typeof src.canManageTeamScorecards === 'boolean'
        ? src.canManageTeamScorecards
        : fallback.canManageTeamScorecards,
    externalApplicantChat:
      src.externalApplicantChat === 'send_reply' ||
      src.externalApplicantChat === 'read_only' ||
      src.externalApplicantChat === 'none'
        ? src.externalApplicantChat
        : fallback.externalApplicantChat,
    canAccessInternalGeneralAndDms:
      typeof src.canAccessInternalGeneralAndDms === 'boolean'
        ? src.canAccessInternalGeneralAndDms
        : fallback.canAccessInternalGeneralAndDms,
    canAccessApplicantHuddles:
      typeof src.canAccessApplicantHuddles === 'boolean'
        ? src.canAccessApplicantHuddles
        : fallback.canAccessApplicantHuddles,
    canViewCompensationAndOffers:
      typeof src.canViewCompensationAndOffers === 'boolean'
        ? src.canViewCompensationAndOffers
        : fallback.canViewCompensationAndOffers,
    canSendOffersAndExportPayroll:
      typeof src.canSendOffersAndExportPayroll === 'boolean'
        ? src.canSendOffersAndExportPayroll
        : fallback.canSendOffersAndExportPayroll,
    canViewReportingStudio:
      typeof src.canViewReportingStudio === 'boolean'
        ? src.canViewReportingStudio
        : fallback.canViewReportingStudio,
    canManageTeamAndBilling:
      typeof src.canManageTeamAndBilling === 'boolean'
        ? src.canManageTeamAndBilling
        : fallback.canManageTeamAndBilling,
  }
}

export function sanitizeCapabilityOverrides(raw: unknown): SeatPermissionOverrides {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {}
  const out: SeatPermissionOverrides = {}
  if (src.pipelineScope === 'all_roles' || src.pipelineScope === 'assigned_only') {
    out.pipelineScope = src.pipelineScope
  }
  if (
    src.externalApplicantChat === 'send_reply' ||
    src.externalApplicantChat === 'read_only' ||
    src.externalApplicantChat === 'none'
  ) {
    out.externalApplicantChat = src.externalApplicantChat
  }
  const boolKeys: Array<
    Exclude<keyof EmployerSeatCapabilities, 'pipelineScope' | 'externalApplicantChat'>
  > = [
    'canManageRolesAndTemplates',
    'canSearchDirectoryAndInvite',
    'canMoveStagesAndAssign',
    'canSubmitScorecards',
    'canManageTeamScorecards',
    'canAccessInternalGeneralAndDms',
    'canAccessApplicantHuddles',
    'canViewCompensationAndOffers',
    'canSendOffersAndExportPayroll',
    'canViewReportingStudio',
    'canManageTeamAndBilling',
  ]
  for (const k of boolKeys) {
    if (typeof src[k] === 'boolean') {
      out[k] = src[k]
    }
  }
  return out
}

export function getEmployerRoleMeta(role: EmployerAtsRole): EmployerRoleMeta {
  return EMPLOYER_ATS_ROLES.find((r) => r.id === role) || EMPLOYER_ATS_ROLES[1]
}

export function normalizeEmployerAtsRole(
  rawRole?: string | null,
  fallback: EmployerAtsRole = 'recruiter'
): EmployerAtsRole {
  const norm = String(rawRole || '')
    .trim()
    .toLowerCase()
  if (
    norm === 'admin' ||
    norm === 'owner' ||
    norm === 'org_admin' ||
    norm === 'owner_full' ||
    norm === 'workspace_admin'
  ) {
    return 'admin'
  }
  if (
    norm === 'recruiter' ||
    norm === 'hr' ||
    norm === 'hr_admin' ||
    norm === 'talent' ||
    norm === 'member' ||
    norm === 'bpo_partner'
  ) {
    return 'recruiter'
  }
  if (norm === 'hiring_manager' || norm === 'manager' || norm === 'hm') {
    return 'hiring_manager'
  }
  if (norm === 'interviewer' || norm === 'reviewer' || norm === 'collaborator') {
    return 'interviewer'
  }
  return fallback
}

export interface StoredSeatEntry {
  id: string
  email: string
  name?: string
  role: string
  atsRole?: EmployerAtsRole
  status: 'active' | 'invited'
  addedAt?: string
}

export function sanitizeSeatDisplayName(raw?: string | null): string {
  const cleaned = String(raw || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  if (!cleaned) return ''
  const lower = cleaned.toLowerCase()
  if (
    lower === 'employer' ||
    lower === 'hiring team' ||
    lower === 'admin' ||
    lower === 'user' ||
    lower === 'unknown'
  ) {
    return ''
  }
  return cleaned
}

export function formatTeammateDisplayLabel(
  member: { email: string; name?: string | null },
  roleShortLabel?: string
): string {
  const cleanName = sanitizeSeatDisplayName(member.name)
  if (cleanName) {
    return roleShortLabel ? `${cleanName} (${roleShortLabel})` : cleanName
  }
  return roleShortLabel ? `${member.email} (${roleShortLabel})` : member.email
}

export function parseStoredSeatsFromOrgDescription(desc?: string | null): StoredSeatEntry[] {
  const m = String(desc || '').match(/\[SEATS:([A-Za-z0-9+/=_-]+)\]/i)
  if (!m?.[1]) return []
  try {
    const raw = Buffer.from(m[1], 'base64').toString('utf8')
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((s: any) => s && typeof s.email === 'string')
      .map((s: any) => ({
        id: String(s.id || `seat-${s.email}`),
        email: String(s.email).trim().toLowerCase(),
        name: sanitizeSeatDisplayName(s.name) || undefined,
        role: String(s.role || 'hiring_manager'),
        atsRole: s.atsRole
          ? normalizeEmployerAtsRole(s.atsRole)
          : normalizeEmployerAtsRole(s.role),
        status: s.status === 'active' ? 'active' : 'invited',
        addedAt: typeof s.addedAt === 'string' ? s.addedAt : undefined,
      }))
  } catch {
    return []
  }
}

export function resolveEffectiveEmployerRole(params: {
  memberRole?: string | null
  userEmail?: string | null
  orgDescription?: string | null
}): EmployerAtsRole {
  const rawMember = String(params.memberRole || '').trim().toLowerCase()
  if (rawMember === 'owner' || rawMember === 'org_admin' || rawMember === 'admin') {
    return 'admin'
  }

  const emailKey = String(params.userEmail || '').trim().toLowerCase()
  if (emailKey && params.orgDescription) {
    // 1. Check explicit seatSettings in [PORTAL_CFG:...]
    const portalCfg = parseCompanyPortalConfig({ description: params.orgDescription })
    const seatCfg = portalCfg.seatSettings?.[emailKey]
    if (seatCfg?.atsRole) {
      return normalizeEmployerAtsRole(seatCfg.atsRole)
    }

    // 2. Check [SEATS:...] stored seat entry
    const storedSeats = parseStoredSeatsFromOrgDescription(params.orgDescription)
    const matchedSeat = storedSeats.find((s) => s.email === emailKey)
    if (matchedSeat?.atsRole) {
      return normalizeEmployerAtsRole(matchedSeat.atsRole)
    }
    if (matchedSeat?.role) {
      return normalizeEmployerAtsRole(matchedSeat.role)
    }

    // 3. Fallback to legacy rolePreset in [PORTAL_CFG:...]
    if (seatCfg?.rolePreset) {
      return normalizeEmployerAtsRole(seatCfg.rolePreset)
    }
  }

  return normalizeEmployerAtsRole(params.memberRole, 'recruiter')
}

export interface EmployerRolePermissions {
  role: EmployerAtsRole
  canViewBilling: boolean
  canMutateBilling: boolean
  canViewCompanyAndTeam: boolean
  canManageCompanyAndTeam: boolean
  canCreateOrEditRoles: boolean
  canAssignRoleTeam: boolean
  canViewAllRoles: boolean
  canViewRolesWorkspace: boolean
  canAccessTalentDirectory: boolean
  canMovePipelineStage: boolean
  canScheduleInterviews: boolean
  canSubmitScorecard: boolean
  canManageTeamScorecards: boolean
  canViewCompensationAndOffers: boolean
  canDraftOrSendOffer: boolean
  canViewReporting: boolean
  isRoleScoped: boolean
  externalApplicantChat: ExternalApplicantChatCapability
  canAccessInternalGeneralAndDms: boolean
  canAccessApplicantHuddles: boolean
}

export function mapCapabilitiesToLegacyPermissions(
  capabilities: EmployerSeatCapabilities,
  fallbackRole: EmployerAtsRole = 'recruiter'
): EmployerRolePermissions {
  return {
    role: fallbackRole,
    canViewBilling:
      capabilities.canManageTeamAndBilling || capabilities.canManageRolesAndTemplates,
    canMutateBilling: capabilities.canManageTeamAndBilling,
    canViewCompanyAndTeam:
      capabilities.canManageTeamAndBilling || capabilities.canManageRolesAndTemplates,
    canManageCompanyAndTeam: capabilities.canManageTeamAndBilling,
    canCreateOrEditRoles: capabilities.canManageRolesAndTemplates,
    canAssignRoleTeam:
      capabilities.canManageRolesAndTemplates || capabilities.canMoveStagesAndAssign,
    canViewAllRoles: capabilities.pipelineScope === 'all_roles',
    canViewRolesWorkspace:
      capabilities.canManageRolesAndTemplates ||
      capabilities.pipelineScope === 'all_roles' ||
      capabilities.canMoveStagesAndAssign,
    canAccessTalentDirectory: capabilities.canSearchDirectoryAndInvite,
    canMovePipelineStage: capabilities.canMoveStagesAndAssign,
    canScheduleInterviews: capabilities.canMoveStagesAndAssign,
    canSubmitScorecard: capabilities.canSubmitScorecards,
    canManageTeamScorecards: capabilities.canManageTeamScorecards,
    canViewCompensationAndOffers: capabilities.canViewCompensationAndOffers,
    canDraftOrSendOffer: capabilities.canSendOffersAndExportPayroll,
    canViewReporting: capabilities.canViewReportingStudio,
    isRoleScoped: capabilities.pipelineScope === 'assigned_only',
    externalApplicantChat: capabilities.externalApplicantChat,
    canAccessInternalGeneralAndDms: capabilities.canAccessInternalGeneralAndDms,
    canAccessApplicantHuddles: capabilities.canAccessApplicantHuddles,
  }
}

export function getEmployerRolePermissions(role: EmployerAtsRole): EmployerRolePermissions {
  return mapCapabilitiesToLegacyPermissions(BUILT_IN_ROLE_CAPABILITIES[role], role)
}

export interface ResolvedEmployerSeatAccess {
  isPrimaryOwner: boolean
  baseRoleId: string
  baseRoleLabel: string
  isCustomRole: boolean
  legacyAtsRole: EmployerAtsRole
  baseCapabilities: EmployerSeatCapabilities
  capabilities: EmployerSeatCapabilities
  overrides: SeatPermissionOverrides
  overrideCount: number
  activeRecusals: ConflictRecusalRecord[]
  recusedJobIds: string[]
  recusedApplicationIds: string[]
  permissions: EmployerRolePermissions
}

/**
 * Central Wave 3B Capability & Recusal Resolver.
 * Combines built-in presets, Named Custom Roles, per-seat overrides,
 * Primary Owner lockout protection, and Conflict-of-Interest recusals.
 */
export function resolveEmployerSeatAccess(params: {
  memberRole?: string | null
  userId?: string | null
  userEmail?: string | null
  orgDescription?: string | null
  policyVault?: EmployerRbacPolicyVault | null
}): ResolvedEmployerSeatAccess {
  const rawMember = String(params.memberRole || '').trim().toLowerCase()
  const isPrimaryOwner = rawMember === 'owner'
  const emailKey = String(params.userEmail || '').trim().toLowerCase()
  const uid = String(params.userId || '').trim()

  const fallbackPreset: EmployerAtsRole = resolveEffectiveEmployerRole({
    memberRole: params.memberRole,
    userEmail: params.userEmail,
    orgDescription: params.orgDescription,
  })

  const vault = params.policyVault || null
  const customRoles = vault?.customRoles || []
  const seatAssignment = emailKey ? vault?.seatAssignments?.[emailKey] : undefined

  let baseRoleId: string = isPrimaryOwner ? 'admin' : seatAssignment?.baseRoleId || fallbackPreset
  let baseRoleLabel = getEmployerRoleMeta(fallbackPreset).label
  let isCustomRole = false
  let legacyAtsRole: EmployerAtsRole = isPrimaryOwner ? 'admin' : fallbackPreset
  let baseCapabilities: EmployerSeatCapabilities = {
    ...BUILT_IN_ROLE_CAPABILITIES[legacyAtsRole],
  }

  if (!isPrimaryOwner && seatAssignment?.baseRoleId) {
    const candidateId = seatAssignment.baseRoleId
    if (
      candidateId === 'admin' ||
      candidateId === 'recruiter' ||
      candidateId === 'hiring_manager' ||
      candidateId === 'interviewer'
    ) {
      baseRoleId = candidateId
      baseRoleLabel = getEmployerRoleMeta(candidateId).label
      legacyAtsRole = candidateId
      baseCapabilities = { ...BUILT_IN_ROLE_CAPABILITIES[candidateId] }
    } else {
      const matchedCustom = customRoles.find((r) => r.id === candidateId)
      if (matchedCustom) {
        baseRoleId = matchedCustom.id
        baseRoleLabel = matchedCustom.name
        isCustomRole = true
        legacyAtsRole = matchedCustom.clonedFromPreset
        baseCapabilities = { ...matchedCustom.capabilities }
      } else {
        // Safe fallback when a deleted custom role was previously assigned
        baseRoleId = 'interviewer'
        baseRoleLabel = getEmployerRoleMeta('interviewer').label
        legacyAtsRole = 'interviewer'
        baseCapabilities = { ...BUILT_IN_ROLE_CAPABILITIES.interviewer }
      }
    }
  } else if (isPrimaryOwner) {
    baseRoleId = 'admin'
    baseRoleLabel = 'Admin (Owner)'
    legacyAtsRole = 'admin'
    baseCapabilities = { ...BUILT_IN_ROLE_CAPABILITIES.admin }
  }

  const rawOverrides = sanitizeCapabilityOverrides(seatAssignment?.overrides)
  const effectiveOverrides: SeatPermissionOverrides = {}
  for (const key of CAPABILITY_KEYS) {
    const val = rawOverrides[key]
    if (val !== undefined && val !== baseCapabilities[key]) {
      ;(effectiveOverrides as any)[key] = val
    }
  }

  const mergedCapabilities: EmployerSeatCapabilities = {
    ...baseCapabilities,
    ...effectiveOverrides,
  }

  // Primary Owner Lockout Guard: primary owner can NEVER lose canManageTeamAndBilling
  if (isPrimaryOwner) {
    mergedCapabilities.canManageTeamAndBilling = true
    delete effectiveOverrides.canManageTeamAndBilling
  }

  const overrideCount = Object.keys(effectiveOverrides).length

  // Match active Conflict-of-Interest recusals by userId OR normalized email
  const activeRecusals = (vault?.recusals || []).filter((r) => {
    const recEmail = String(r.seatEmail || '').trim().toLowerCase()
    const recUid = String(r.seatUserId || '').trim()
    if (uid && recUid && uid === recUid) return true
    if (emailKey && recEmail && emailKey === recEmail) return true
    return false
  })

  const recusedJobIds = Array.from(
    new Set(
      activeRecusals
        .filter((r) => r.targetType === 'job')
        .map((r) => String(r.targetId))
    )
  )
  const recusedApplicationIds = Array.from(
    new Set(
      activeRecusals
        .filter((r) => r.targetType === 'application')
        .map((r) => String(r.targetId))
    )
  )

  return {
    isPrimaryOwner,
    baseRoleId,
    baseRoleLabel,
    isCustomRole,
    legacyAtsRole,
    baseCapabilities,
    capabilities: mergedCapabilities,
    overrides: effectiveOverrides,
    overrideCount,
    activeRecusals,
    recusedJobIds,
    recusedApplicationIds,
    permissions: mapCapabilitiesToLegacyPermissions(mergedCapabilities, legacyAtsRole),
  }
}

export interface RoleTeamAssignments {
  hiringManagers: string[]
  interviewers: string[]
}

function sanitizeEmailList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return Array.from(
    new Set(
      raw
        .map((v) => String(v || '').trim().toLowerCase())
        .filter((e) => e.includes('@'))
    )
  ).slice(0, 30)
}

export function extractRoleTeamAssignments(structuredRequirements: unknown): RoleTeamAssignments {
  const list = Array.isArray(structuredRequirements) ? structuredRequirements : []
  const meta =
    list.find((item: any) => item && typeof item === 'object' && item._ss_job_meta === true) || {}
  return {
    hiringManagers: sanitizeEmailList(meta.assigned_hiring_manager_emails),
    interviewers: sanitizeEmailList(meta.assigned_interviewer_emails),
  }
}

export function extractApplicationInterviewerAssignments(matchData: unknown): string[] {
  const md = matchData && typeof matchData === 'object' ? (matchData as any) : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const direct = sanitizeEmailList(ssMeta.assigned_interviewer_emails)
  const handoffs = Array.isArray(ssMeta.interview_handoffs)
    ? sanitizeEmailList(ssMeta.interview_handoffs.map((h: any) => h?.assigneeEmail))
    : []
  return Array.from(new Set([...direct, ...handoffs]))
}

export function isSeatRecusedFromJob(
  access: Pick<ResolvedEmployerSeatAccess, 'recusedJobIds'>,
  jobId?: string | null
): boolean {
  const cleanId = String(jobId || '').trim()
  if (!cleanId) return false
  return access.recusedJobIds.includes(cleanId)
}

export function isSeatRecusedFromApplication(
  access: Pick<ResolvedEmployerSeatAccess, 'recusedJobIds' | 'recusedApplicationIds'>,
  jobId?: string | null,
  applicationId?: string | null
): boolean {
  if (isSeatRecusedFromJob(access, jobId)) return true
  const cleanAppId = String(applicationId || '').trim()
  if (!cleanAppId) return false
  return access.recusedApplicationIds.includes(cleanAppId)
}

export function canSeatAccessJob(params: {
  access: ResolvedEmployerSeatAccess
  userId?: string | null
  userEmail?: string | null
  jobId?: string | null
  jobEmployerId?: string | null
  structuredRequirements: unknown
}): boolean {
  if (isSeatRecusedFromJob(params.access, params.jobId)) {
    return false
  }
  if (params.access.capabilities.pipelineScope === 'all_roles') {
    return true
  }
  if (params.userId && params.jobEmployerId && String(params.userId) === String(params.jobEmployerId)) {
    return true
  }
  const email = String(params.userEmail || '').trim().toLowerCase()
  if (!email) return false
  const assigned = extractRoleTeamAssignments(params.structuredRequirements)
  return assigned.hiringManagers.includes(email) || assigned.interviewers.includes(email)
}

export function canSeatAccessApplication(params: {
  access: ResolvedEmployerSeatAccess
  userId?: string | null
  userEmail?: string | null
  jobId?: string | null
  applicationId?: string | null
  jobEmployerId?: string | null
  jobStructuredRequirements: unknown
  appMatchData?: unknown
}): boolean {
  if (isSeatRecusedFromApplication(params.access, params.jobId, params.applicationId)) {
    return false
  }
  if (params.access.capabilities.pipelineScope === 'all_roles') {
    return true
  }
  if (params.userId && params.jobEmployerId && String(params.userId) === String(params.jobEmployerId)) {
    return true
  }
  const email = String(params.userEmail || '').trim().toLowerCase()
  if (!email) return false
  const roleAssigned = extractRoleTeamAssignments(params.jobStructuredRequirements)
  const appInterviewers = extractApplicationInterviewerAssignments(params.appMatchData)
  return (
    roleAssigned.hiringManagers.includes(email) ||
    roleAssigned.interviewers.includes(email) ||
    appInterviewers.includes(email)
  )
}

export function canSeatAccessExternalApplicantChat(params: {
  access: ResolvedEmployerSeatAccess
  userId?: string | null
  userEmail?: string | null
  jobId?: string | null
  applicationId?: string | null
  jobEmployerId?: string | null
  jobStructuredRequirements: unknown
  appMatchData?: unknown
}): ExternalApplicantChatCapability {
  if (params.access.capabilities.externalApplicantChat === 'none') {
    return 'none'
  }
  if (!canSeatAccessApplication(params)) {
    return 'none'
  }
  return params.access.capabilities.externalApplicantChat
}

export function canSeatAccessApplicantHuddle(params: {
  access: ResolvedEmployerSeatAccess
  userId?: string | null
  userEmail?: string | null
  jobId?: string | null
  applicationId?: string | null
  jobEmployerId?: string | null
  jobStructuredRequirements: unknown
  appMatchData?: unknown
}): boolean {
  if (!params.access.capabilities.canAccessApplicantHuddles) {
    return false
  }
  return canSeatAccessApplication(params)
}

/** Legacy helper preserved for backward compatibility */
export function canUserAccessJob(params: {
  role: EmployerAtsRole
  userEmail?: string | null
  structuredRequirements: unknown
}): boolean {
  if (params.role === 'admin' || params.role === 'recruiter') return true
  const email = String(params.userEmail || '').trim().toLowerCase()
  if (!email) return false
  const assigned = extractRoleTeamAssignments(params.structuredRequirements)
  if (params.role === 'hiring_manager') {
    return assigned.hiringManagers.includes(email)
  }
  return assigned.interviewers.includes(email)
}

/** Legacy helper preserved for backward compatibility */
export function canUserAccessApplication(params: {
  role: EmployerAtsRole
  userEmail?: string | null
  jobStructuredRequirements: unknown
  appMatchData?: unknown
}): boolean {
  if (params.role === 'admin' || params.role === 'recruiter') return true
  const email = String(params.userEmail || '').trim().toLowerCase()
  if (!email) return false
  const roleAssigned = extractRoleTeamAssignments(params.jobStructuredRequirements)
  if (params.role === 'hiring_manager') {
    return roleAssigned.hiringManagers.includes(email)
  }
  const appInterviewers = extractApplicationInterviewerAssignments(params.appMatchData)
  return appInterviewers.includes(email) || roleAssigned.interviewers.includes(email)
}
