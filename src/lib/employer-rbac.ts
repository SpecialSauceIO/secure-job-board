import { parseCompanyPortalConfig } from '@/lib/employer-ats'

export type EmployerAtsRole = 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer'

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
      'Full access to billing, company & portal settings, team seats, all roles, Talent Directory, pipeline, interviews, and formal offers.',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    id: 'recruiter',
    label: 'Recruiter / HR',
    shortLabel: 'Recruiter / HR',
    summary:
      'Create & edit all roles, assign hiring teams, search Talent Directory, manage pipeline & interviews, draft/send offers, and view billing usage.',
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
  canViewCompensationAndOffers: boolean
  canDraftOrSendOffer: boolean
  canViewReporting: boolean
  isRoleScoped: boolean
}

export function getEmployerRolePermissions(role: EmployerAtsRole): EmployerRolePermissions {
  return {
    role,
    canViewBilling: role === 'admin' || role === 'recruiter',
    canMutateBilling: role === 'admin',
    canViewCompanyAndTeam: role === 'admin' || role === 'recruiter',
    canManageCompanyAndTeam: role === 'admin',
    canCreateOrEditRoles: role === 'admin' || role === 'recruiter',
    canAssignRoleTeam: role === 'admin' || role === 'recruiter',
    canViewAllRoles: role === 'admin' || role === 'recruiter',
    canViewRolesWorkspace: role !== 'interviewer',
    canAccessTalentDirectory: role !== 'interviewer',
    canMovePipelineStage: role === 'admin' || role === 'recruiter' || role === 'hiring_manager',
    canScheduleInterviews: role === 'admin' || role === 'recruiter' || role === 'hiring_manager',
    canSubmitScorecard: true,
    canViewCompensationAndOffers: role !== 'interviewer',
    canDraftOrSendOffer: role === 'admin' || role === 'recruiter' || role === 'hiring_manager',
    canViewReporting: role !== 'interviewer',
    isRoleScoped: role === 'hiring_manager' || role === 'interviewer',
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
  return sanitizeEmailList(ssMeta.assigned_interviewer_emails)
}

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
