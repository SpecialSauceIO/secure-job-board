export const ECOSYSTEM_ACTIVATION_REQUIRED_MESSAGE =
  'Your identity is already verified. Unlock full ecosystem access to every Employer and Protected Role for a one-time $5 activation (or redeem a $5 Career Gift code)—no second ID scan required.'

export type ProfessionalDirectoryVisibility =
  | 'open_to_employers'
  | 'private_account'
  | 'this_application_only'

export interface EcosystemScopeStatus {
  isEmployerScoped: boolean
  ecosystemActivated: boolean
  sponsoredOrgIds: string[]
  directoryVisibility: ProfessionalDirectoryVisibility
}

export function extractProfessionalDirectoryVisibility(
  structuredSkills?: unknown,
  isDiscoverable?: boolean | null
): ProfessionalDirectoryVisibility {
  const arr = Array.isArray(structuredSkills) ? structuredSkills : []
  const meta =
    arr.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}

  const explicit = String(meta.directoryVisibility || meta.directory_visibility || '')
    .trim()
    .toLowerCase()
  if (
    explicit === 'open_to_employers' ||
    explicit === 'private_account' ||
    explicit === 'this_application_only'
  ) {
    return explicit
  }

  const ecosystemActivated = Boolean(
    meta.ecosystemActivated === true ||
      meta.ecosystemScope === 'full' ||
      meta.gift_voucher_code ||
      meta.stripeSubscriptionId ||
      ['professional', 'prestige', 'pro'].includes(String(meta.plan || '').toLowerCase())
  )

  if (meta.ecosystemScope === 'employer_scoped' && !ecosystemActivated) {
    return 'this_application_only'
  }
  if (isDiscoverable === false) {
    return 'private_account'
  }
  return 'open_to_employers'
}

export function extractEcosystemScope(structuredSkills?: unknown): EcosystemScopeStatus {
  const arr = Array.isArray(structuredSkills) ? structuredSkills : []
  const meta =
    arr.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}

  const orgIds = new Set<string>()
  if (typeof meta.sponsoredByOrgId === 'string' && meta.sponsoredByOrgId.trim()) {
    orgIds.add(meta.sponsoredByOrgId.trim())
  }
  if (Array.isArray(meta.sponsoredOrgIds)) {
    for (const id of meta.sponsoredOrgIds) {
      const clean = String(id || '').trim()
      if (clean) orgIds.add(clean)
    }
  }

  const explicitVisibility = String(meta.directoryVisibility || meta.directory_visibility || '')
    .trim()
    .toLowerCase()

  const ecosystemActivated = Boolean(
    explicitVisibility === 'open_to_employers' ||
      explicitVisibility === 'private_account' ||
      meta.ecosystemActivated === true ||
      meta.ecosystemScope === 'full' ||
      meta.gift_voucher_code ||
      meta.stripeSubscriptionId ||
      ['professional', 'prestige', 'pro'].includes(String(meta.plan || '').toLowerCase())
  )

  // Backward-compatible: ONLY accounts explicitly marked 'employer_scoped' / 'this_application_only' without activation are restricted.
  const isEmployerScoped = Boolean(
    (meta.ecosystemScope === 'employer_scoped' || explicitVisibility === 'this_application_only') &&
      !ecosystemActivated
  )

  const directoryVisibility = extractProfessionalDirectoryVisibility(
    structuredSkills,
    isEmployerScoped ? false : undefined
  )

  return {
    isEmployerScoped,
    ecosystemActivated: !isEmployerScoped,
    sponsoredOrgIds: Array.from(orgIds),
    directoryVisibility,
  }
}

export function canAccessEmployerInEcosystem(
  structuredSkills: unknown,
  targetOrgId?: string | null
): boolean {
  const scope = extractEcosystemScope(structuredSkills)
  if (!scope.isEmployerScoped) return true
  const cleanTarget = String(targetOrgId || '').trim()
  if (!cleanTarget) return false
  return scope.sponsoredOrgIds.includes(cleanTarget)
}

export interface FrozenResumeSnapshot {
  captured_at: string
  full_name: string | null
  resume_url: string | null
  bio: string | null
  experience_years: number | null
  location: string | null
  preferred_work_model: string | null
  skills: any[]
}

export function buildFrozenResumeSnapshot(
  profile: Record<string, any> | null | undefined,
  visibleSkills: any[] = []
): FrozenResumeSnapshot {
  return {
    captured_at: new Date().toISOString(),
    full_name: profile?.full_name ? String(profile.full_name).trim() : null,
    resume_url: profile?.resume_url ? String(profile.resume_url).trim() : null,
    bio: profile?.bio ? String(profile.bio).trim() : null,
    experience_years:
      typeof profile?.experience_years === 'number' ? profile.experience_years : null,
    location: profile?.location ? String(profile.location).trim() : null,
    preferred_work_model: profile?.preferred_work_model
      ? String(profile.preferred_work_model).trim()
      : null,
    skills: Array.isArray(visibleSkills) ? visibleSkills.slice(0, 60) : [],
  }
}
