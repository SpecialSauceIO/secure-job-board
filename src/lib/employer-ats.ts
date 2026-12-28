export type AtsPipelineStage =
  | 'verified_shortlist'
  | 'interviewing'
  | 'offer'
  | 'hired'
  | 'archived'

/**
 * Permanent, human-readable Role Requisition Identifier (e.g. REQ-98E716)
 * so employers can distinguish identically named roles across quarters/years.
 * Respects an optional custom employer code if stored on structured_requirements.req_code.
 */
export function formatRoleReqCode(
  jobId: string,
  customReqCode?: string | null
): string {
  const cleanedCustom = String(customReqCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16)
  if (cleanedCustom.length >= 2) return cleanedCustom
  const hex = String(jobId || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase()
  return `REQ-${hex || '000000'}`
}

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
  atsRole?: 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer'
  name?: string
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
          const rawAtsRole = String(val?.atsRole || '').trim().toLowerCase()
          const atsRole =
            rawAtsRole === 'admin' ||
            rawAtsRole === 'recruiter' ||
            rawAtsRole === 'hiring_manager' ||
            rawAtsRole === 'interviewer'
              ? (rawAtsRole as 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer')
              : undefined
          const cleanName =
            typeof val?.name === 'string'
              ? val.name.replace(/[<>]/g, '').trim().slice(0, 80)
              : ''
          seatSettings[emailKey] = {
            rolePreset,
            ...(atsRole ? { atsRole } : {}),
            ...(cleanName ? { name: cleanName } : {}),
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

export interface AiInterviewBrief {
  bullets: [string, string, string]
  questions: string[]
  generated_at: string
  model: string
}

export interface BookingInviteEvent {
  id: string
  sent_at: string
  sent_by: string
  booking_url: string
  recipient_email: string
}

export interface InterviewHandoffRecord {
  id: string
  assigneeEmail: string
  focus: string
  note?: string
  assignedAt: string
  assignedBy?: string
}

export interface ScorecardCriterionRating {
  id: string
  label: string
  score: number
}

export interface StructuredScorecard {
  id: string
  signal: 'advance' | 'pass'
  ratings: {
    role_skill_match: number
    problem_solving: number
    communication: number
    team_pace_fit: number
  }
  criteria?: ScorecardCriterionRating[]
  template_name?: string
  average_score: number
  takeaway: string
  interviewer_name: string
  interviewer_email?: string
  created_at: string
  updated_at?: string
}

export type FormalOfferMode = 'w2_offer' | 'contractor_1099_c2c' | 'contract_to_hire'

export interface FormalOfferRecord {
  id: string
  version: number
  mode: FormalOfferMode
  status: 'pending_signature' | 'signed' | 'declined' | 'withdrawn'
  role_title: string
  compensation: string
  target_start_date: string
  work_arrangement: string
  reporting_manager: string
  expiration_date: string
  contract_duration?: string | null
  conversion_terms?: string | null
  letter_body: string
  include_contingency: boolean
  content_sha256: string
  sent_at: string
  sent_by: string
  employer_org_name: string
  signed_at?: string | null
  signed_at_cst?: string | null
  signed_legal_name?: string | null
  signer_user_id?: string | null
  signer_ip_hash?: string | null
  signer_ua_fingerprint?: string | null
  signer_identity_verified?: boolean
  signer_legal_name_match?: string | null
  declined_at?: string | null
  decline_note?: string | null
  withdrawn_at?: string | null
  withdrawn_by?: string | null
  deadline_extended_at?: string | null
  deadline_extended_by?: string | null
}

export function getFormalOfferModeLabel(mode: FormalOfferMode): string {
  if (mode === 'contractor_1099_c2c') return '1099 / C2C Engagement Summary'
  if (mode === 'contract_to_hire') return 'Contract-to-Hire Offer Summary'
  return 'Direct W-2 Offer Letter'
}

export function getFormalOfferClassificationLabel(mode: FormalOfferMode): string {
  if (mode === 'contractor_1099_c2c') return '1099 / C2C Contractor'
  if (mode === 'contract_to_hire') return 'Contract-to-Hire ($0 Conversion)'
  return 'Direct W-2 Hire'
}

export function isValidIsoDateYmd(value: string | null | undefined): boolean {
  const s = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [yStr, mStr, dStr] = s.split('-')
  const y = Number(yStr)
  const m = Number(mStr)
  const d = Number(dStr)
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  )
}

export function getTodayCentralYmd(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const year = parts.find((p) => p.type === 'year')?.value || '2026'
  const month = parts.find((p) => p.type === 'month')?.value || '01'
  const day = parts.find((p) => p.type === 'day')?.value || '01'
  return `${year}-${month}-${day}`
}

/**
 * Evaluates a YYYY-MM-DD expiration_date through 23:59:59 Central Time (America/Chicago).
 * An offer expiring today remains valid until the end of the day in Central Time.
 */
export function isFormalOfferExpired(
  expirationDate: string | null | undefined,
  now: Date = new Date()
): boolean {
  const clean = String(expirationDate || '').trim()
  if (!isValidIsoDateYmd(clean)) return false
  const todayCentral = getTodayCentralYmd(now)
  return clean < todayCentral
}

export function formatCentralTimestamp(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return (
      d.toLocaleString('en-US', {
        timeZone: 'America/Chicago',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' CT'
    )
  } catch {
    return iso
  }
}

export function draftDefaultOfferLetterBody(params: {
  mode: FormalOfferMode
  companyName: string
  professionalName: string
  roleTitle: string
  compensation: string
  targetStartDate: string
  workArrangement: string
  reportingManager: string
  expirationDate: string
  includeContingency: boolean
  contractDuration?: string
  conversionTerms?: string
}): string {
  const isW2 = params.mode === 'w2_offer'
  const isC2H = params.mode === 'contract_to_hire'
  const headerLine = isW2
    ? `Dear ${params.professionalName || 'Professional'},\n\nWe are pleased to extend this formal Direct W-2 Offer of Employment for the position of ${params.roleTitle || '[Role Title]'} with ${params.companyName}.`
    : isC2H
    ? `Dear ${params.professionalName || 'Professional'},\n\nWe are pleased to extend this formal Contract-to-Hire Offer Summary for the position of ${params.roleTitle || '[Role Title]'} with ${params.companyName}.`
    : `Dear ${params.professionalName || 'Professional'},\n\nWe are pleased to extend this 1099 / Corp-to-Corp Engagement Summary for the role of ${params.roleTitle || '[Role Title]'} with ${params.companyName}.`

  const termLines = [
    isC2H
      ? `Contract Rate & Pay Cadence: ${params.compensation || '[Contract Rate]'}`
      : `Compensation & Pay Cadence: ${params.compensation || '[Compensation]'}`,
    ...(isC2H
      ? [
          `Initial Contract Period: ${params.contractDuration || '[Initial Contract Period, e.g., 90 Days]'}`,
          `Target Direct W-2 Conversion Terms: ${params.conversionTerms || '[Target Direct W-2 Salary & $0 Conversion Terms]'}`,
        ]
      : []),
    `Target Start Date: ${params.targetStartDate || '[Start Date]'}`,
    `Work Arrangement & Location: ${params.workArrangement || '[Work Arrangement]'}`,
    `Reporting Contact / Manager: ${params.reportingManager || '[Reporting Manager]'}`,
    `Offer Expiration Date: ${params.expirationDate || '[Expiration Date]'} (11:59 PM Central Time)`,
  ]
  const terms = termLines.join('\n')

  const contingencyLine = params.includeContingency
    ? '\n\nContingency Notice: This offer is contingent upon completion of the employer’s standard off-platform reference or background verification.'
    : ''

  const closingLine = isW2
    ? '\n\nPlease review the terms above and sign electronically inside your SpecialSauce portal prior to the expiration date. Upon acceptance, our team will initiate standard direct-hire onboarding directly through our company HR and payroll workflow.'
    : isC2H
    ? '\n\nPlease review these Contract-to-Hire terms above and sign electronically inside your SpecialSauce portal prior to the expiration date. Upon acceptance, our team will coordinate initial contract onboarding and, upon mutual agreement at the end of the contract period, direct W-2 conversion through our company HR and payroll workflow with $0 conversion fee.'
    : '\n\nPlease review the engagement terms above and sign electronically inside your SpecialSauce portal prior to the expiration date. Upon acceptance, our team will coordinate direct invoicing and contractor onboarding directly through our company finance workflow.'

  return `${headerLine}\n\n${terms}${contingencyLine}${closingLine}\n\nSincerely,\n${params.reportingManager || params.companyName}\n${params.companyName}`
}

/**
 * Pure, privacy-isolated status update email builder for single-applicant On-File Archive actions.
 * Accepts ONLY non-sensitive display fields — never internal notes, scorecards, or reason codes.
 */
export function buildSingleApplicantArchiveStatusEmail(params: {
  firstName: string
  roleTitle: string
  companyName: string
  disposition: OnFileDisposition
}): { subject: string; html: string; text: string } {
  const safeFirstName = String(params.firstName || 'there').replace(/[<>]/g, '').trim() || 'there'
  const safeRole = String(params.roleTitle || 'this role').replace(/[<>]/g, '').trim() || 'this role'
  const safeCompany = String(params.companyName || 'The Hiring Team').replace(/[<>]/g, '').trim() || 'The Hiring Team'

  if (params.disposition === 'priority_on_file') {
    return {
      subject: `Update on ${safeRole} at ${safeCompany} — Kept on Priority File`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;"><h1 style="font-size:18px;color:#ffffff;margin:0 0 12px;">Thank you, ${safeFirstName}</h1><p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 12px;">We appreciate the time you spent sharing your verified profile for <strong>${safeRole}</strong> at <strong>${safeCompany}</strong>. While we are not moving forward on this specific opening right now, we wanted to follow up directly.</p><p style="font-size:14px;color:#fde68a;line-height:1.6;margin:0 0 12px;">Because our team was impressed with your verified profile, we have marked you as <strong>Priority On File</strong> so you are first in line when similar openings launch.</p><p style="font-size:12px;color:#94a3b8;margin-top:16px;">Explore other verified roles anytime at <a href="https://www.specialsauce.io/dashboard/roles" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/roles</a>.</p></div>`,
      text: `Hi ${safeFirstName},\n\nWe appreciate the time you spent sharing your verified profile for ${safeRole} at ${safeCompany}. While we are not moving forward on this specific opening right now, our team was impressed with your verified profile and has kept you as Priority On File for upcoming openings.\n\nExplore other verified roles: https://www.specialsauce.io/dashboard/roles`,
    }
  }

  return {
    subject: `Update on your application for ${safeRole} at ${safeCompany}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;"><h1 style="font-size:18px;color:#ffffff;margin:0 0 12px;">Thank you for applying, ${safeFirstName}</h1><p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 12px;">We appreciate the time you spent sharing your verified profile for <strong>${safeRole}</strong> at <strong>${safeCompany}</strong>. After careful review, we are moving forward with other applicants for this opening, and we wish you the very best in your next chapter.</p><p style="font-size:12px;color:#94a3b8;margin-top:16px;">Explore other verified roles anytime at <a href="https://www.specialsauce.io/dashboard/roles" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/roles</a>.</p></div>`,
    text: `Hi ${safeFirstName},\n\nThank you for sharing your verified profile for ${safeRole} at ${safeCompany}. After careful review, we are moving forward with other applicants for this opening, and we wish you the very best in your next chapter.\n\nExplore other verified roles: https://www.specialsauce.io/dashboard/roles`,
  }
}


