export type AtsPipelineStage =
  | 'verified_shortlist'
  | 'interviewing'
  | 'offer'
  | 'hired'
  | 'archived'

export const ATS_PIPELINE_STAGES: Array<{
  id: AtsPipelineStage
  label: string
  shortLabel: string
  description: string
}> = [
  {
    id: 'verified_shortlist',
    label: 'Verified Shortlist',
    shortLabel: 'Shortlist',
    description: 'ID-verified Professionals ready for hiring team review',
  },
  {
    id: 'interviewing',
    label: 'Interviewing',
    shortLabel: 'Interviewing',
    description: 'Active interviews and technical or team conversations',
  },
  {
    id: 'offer',
    label: 'Offer',
    shortLabel: 'Offer',
    description: 'Compensation and start-date details in progress',
  },
  {
    id: 'hired',
    label: 'Hired',
    shortLabel: 'Hired',
    description: 'Accepted direct hire through your company HR workflow',
  },
  {
    id: 'archived',
    label: 'Archived',
    shortLabel: 'Archived',
    description: 'Passed or closed for this opening',
  },
]

export type RoleVisibilityMode = 'public_branded' | 'confidential'

export type PreIdLogisticsMode = 'hard_stop' | 'advisory'

export interface PreIdLogisticsGate {
  id: string
  label: string
  mode: PreIdLogisticsMode
}

export const PRESET_PRE_ID_LOGISTICS: Array<{
  id: string
  label: string
  defaultMode: PreIdLogisticsMode
}> = [
  {
    id: 'us_work_auth',
    label: 'Authorized to work in the U.S. without sponsorship',
    defaultMode: 'hard_stop',
  },
  {
    id: 'eligible_location',
    label: 'Located in an eligible U.S. state or metro for this role',
    defaultMode: 'hard_stop',
  },
  {
    id: 'schedule_commitment',
    label: 'Able to meet the stated on-site or hybrid schedule',
    defaultMode: 'hard_stop',
  },
  {
    id: 'comp_alignment',
    label: 'Aligned with the published compensation band',
    defaultMode: 'advisory',
  },
]

export interface RoleAtsMeta {
  visibility_mode: RoleVisibilityMode
  confidential_teaser: string
  pre_id_logistics: PreIdLogisticsGate[]
  human_intent_prompt: string | null
}

export type TeamSeatRolePreset = 'owner_full' | 'interviewer' | 'hr_admin'

export interface TeamSeatPortalSetting {
  rolePreset: TeamSeatRolePreset
  bookingUrl: string | null
}

export interface CompanyPortalConfig {
  slug: string
  overview: string
  websiteUrl: string | null
  location: string
  industry: string
  seatSettings: Record<string, TeamSeatPortalSetting>
}

export function sanitizePortalSlug(raw?: string | null): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return cleaned
}

export function deriveDefaultOrgSlug(org: {
  id?: string | null
  name?: string | null
  domain?: string | null
}): string {
  const fromName = sanitizePortalSlug(org?.name)
  if (fromName && fromName.length >= 2) return fromName
  const domainRoot = String(org?.domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('.')[0]
  const fromDomain = sanitizePortalSlug(domainRoot)
  if (fromDomain && fromDomain.length >= 2) return fromDomain
  const fallbackId = String(org?.id || 'company')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()
    .slice(0, 8)
  return `org-${fallbackId || 'portal'}`
}

export function sanitizeHttpsUrlBasic(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return null
    if (parsed.username || parsed.password) return null
    const host = parsed.hostname.toLowerCase()
    if (!host || !host.includes('.') || host === 'localhost') return null
    return parsed.toString().slice(0, 500)
  } catch {
    return null
  }
}

export function parseCompanyPortalConfig(org: {
  id?: string | null
  name?: string | null
  domain?: string | null
  description?: string | null
}): CompanyPortalConfig {
  const rawDesc = String(org?.description || '')
  const fallbackSlug = deriveDefaultOrgSlug(org)
  const indMatch = rawDesc.match(/\[IND:([^\]]+)\]/i)
  const defaultIndustry = indMatch?.[1]?.trim() || 'Technology, Software & SaaS'
  const defaultWebsite = org?.domain
    ? sanitizeHttpsUrlBasic(`https://${String(org.domain).replace(/^https?:\/\//i, '').replace(/^www\./i, '')}`)
    : null

  const cleanPlainDesc = rawDesc
    .replace(/\s*\[[A-Z0-9_]+(?::[^\]]*)?\]/gi, '')
    .trim()
    .slice(0, 420)

  const match = rawDesc.match(/\[PORTAL_CFG:([A-Za-z0-9_-]+)\]/i)
  if (match?.[1]) {
    try {
      const json = Buffer.from(match[1], 'base64url').toString('utf8')
      const parsed = JSON.parse(json)
      const slug = sanitizePortalSlug(parsed?.slug) || fallbackSlug
      const seatSettings: Record<string, TeamSeatPortalSetting> = {}
      if (parsed?.seatSettings && typeof parsed.seatSettings === 'object') {
        for (const [k, v] of Object.entries(parsed.seatSettings)) {
          const emailKey = String(k || '').trim().toLowerCase()
          if (!emailKey) continue
          const val = v as any
          const rolePreset: TeamSeatRolePreset =
            val?.rolePreset === 'interviewer' || val?.rolePreset === 'hr_admin'
              ? val.rolePreset
              : 'owner_full'
          seatSettings[emailKey] = {
            rolePreset,
            bookingUrl: sanitizeHttpsUrlBasic(val?.bookingUrl),
          }
        }
      }
      return {
        slug,
        overview:
          typeof parsed?.overview === 'string' && parsed.overview.trim()
            ? parsed.overview.trim().slice(0, 420)
            : cleanPlainDesc,
        websiteUrl: sanitizeHttpsUrlBasic(parsed?.websiteUrl) || defaultWebsite,
        location:
          typeof parsed?.location === 'string'
            ? parsed.location.trim().slice(0, 120)
            : '',
        industry:
          typeof parsed?.industry === 'string' && parsed.industry.trim()
            ? parsed.industry.trim().slice(0, 100)
            : defaultIndustry,
        seatSettings,
      }
    } catch {
      // Fallback to defaults if tag is malformed
    }
  }

  return {
    slug: fallbackSlug,
    overview: cleanPlainDesc,
    websiteUrl: defaultWebsite,
    location: '',
    industry: defaultIndustry,
    seatSettings: {},
  }
}

export function serializeCompanyPortalTag(config: CompanyPortalConfig): string {
  const compact = {
    slug: sanitizePortalSlug(config.slug),
    overview: String(config.overview || '').replace(/[<>]/g, '').trim().slice(0, 420),
    websiteUrl: sanitizeHttpsUrlBasic(config.websiteUrl),
    location: String(config.location || '').replace(/[<>]/g, '').trim().slice(0, 120),
    industry: String(config.industry || '').replace(/[<>]/g, '').trim().slice(0, 100),
    seatSettings: config.seatSettings || {},
  }
  const encoded = Buffer.from(JSON.stringify(compact), 'utf8').toString('base64url')
  return `[PORTAL_CFG:${encoded}]`
}

export function upsertPortalConfigInOrgDescription(
  existingDescription: string | null | undefined,
  config: CompanyPortalConfig
): string {
  const base = String(existingDescription || '')
    .replace(/\s*\[PORTAL_CFG:[A-Za-z0-9_-]+\]/gi, '')
    .trim()
  const tag = serializeCompanyPortalTag(config)
  return `${base} ${tag}`.replace(/\s+/g, ' ').trim()
}

export function extractRoleAtsMeta(structuredRequirements: unknown): RoleAtsMeta {
  const list = Array.isArray(structuredRequirements) ? structuredRequirements : []
  const meta =
    list.find((item: any) => item && typeof item === 'object' && item._ss_job_meta === true) || {}

  const visibility_mode: RoleVisibilityMode =
    meta.visibility_mode === 'confidential' ? 'confidential' : 'public_branded'

  const confidential_teaser =
    typeof meta.confidential_teaser === 'string'
      ? meta.confidential_teaser.replace(/[<>]/g, '').trim().slice(0, 140)
      : ''

  const rawGates = Array.isArray(meta.pre_id_logistics) ? meta.pre_id_logistics : []
  const pre_id_logistics: PreIdLogisticsGate[] = rawGates
    .slice(0, 4)
    .map((g: any, idx: number) => ({
      id: String(g?.id || `gate_${idx + 1}`).trim().slice(0, 40),
      label: String(g?.label || '').replace(/[<>]/g, '').trim().slice(0, 140),
      mode: (g?.mode === 'advisory' ? 'advisory' : 'hard_stop') as PreIdLogisticsMode,
    }))
    .filter((g: PreIdLogisticsGate) => g.label.length > 0)

  const human_intent_prompt =
    typeof meta.human_intent_prompt === 'string' && meta.human_intent_prompt.trim()
      ? meta.human_intent_prompt.replace(/[<>]/g, '').trim().slice(0, 240)
      : null

  return {
    visibility_mode,
    confidential_teaser,
    pre_id_logistics,
    human_intent_prompt,
  }
}

export function normalizeAtsStage(raw?: string | null): AtsPipelineStage | null {
  const val = String(raw || '').trim().toLowerCase()
  if (
    val === 'verified_shortlist' ||
    val === 'interviewing' ||
    val === 'offer' ||
    val === 'hired' ||
    val === 'archived'
  ) {
    return val
  }
  return null
}

export function resolveAtsStageForApplication(app: {
  status?: string | null
  match_data?: Record<string, any> | null
}): AtsPipelineStage {
  const explicit = normalizeAtsStage(app?.match_data?._ss_meta?.ats_stage)
  if (explicit) return explicit

  const status = String(app?.status || '').trim().toLowerCase()
  if (status === 'hired') return 'hired'
  if (status === 'offer' || status === 'offer_extended') return 'offer'
  if (status === 'interviewing' || status === 'interview') return 'interviewing'
  if (status === 'rejected' || status === 'declined' || status === 'archived') {
    return 'archived'
  }
  return 'verified_shortlist'
}

export function isE2eTestArtifactTitle(title?: string | null): boolean {
  const clean = String(title || '').trim()
  return /^E2E[\s_-]/i.test(clean)
}

export type OnFileDisposition = 'priority_on_file' | 'keep_on_file' | 'not_a_fit'

export const ON_FILE_DISPOSITIONS: Array<{
  id: OnFileDisposition
  label: string
}> = [
  { id: 'priority_on_file', label: 'Priority On File' },
  { id: 'keep_on_file', label: 'Keep on File' },
  { id: 'not_a_fit', label: 'Not a Fit' },
]

export function normalizeOnFileDisposition(raw?: string | null): OnFileDisposition | null {
  const v = String(raw || '').trim().toLowerCase()
  if (v === 'priority_on_file' || v === 'keep_on_file' || v === 'not_a_fit') {
    return v
  }
  return null
}

export function resolveOnFileDisposition(app: {
  match_data?: Record<string, any> | null
}): OnFileDisposition {
  const explicit = normalizeOnFileDisposition(app?.match_data?._ss_meta?.on_file_disposition)
  return explicit || 'keep_on_file'
}

export const ATS_STAGE_RANK: Record<AtsPipelineStage, number> = {
  hired: 5,
  offer: 4,
  interviewing: 3,
  verified_shortlist: 2,
  archived: 1,
}

