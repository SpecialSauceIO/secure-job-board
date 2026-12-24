import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  resolveActiveEmployerTalentShieldTarget,
  extractRoleBridgeJobMeta,
} from '@/lib/inbound-shield'
import {
  extractRoleAtsMeta,
  parseCompanyPortalConfig,
} from '@/lib/employer-ats'
import {
  getJobSponsoredVerificationStatus,
  getEmployerSponsoredVerificationBalance,
} from '@/lib/sponsored-verification'
import { getDevShowcaseRoleByToken } from '@/lib/public-roles-showcase'

export interface PublicApplyRoleSummary {
  id: string
  title: string
  description: string
  workModel: string
  location: string
  employmentType: string
  industryVertical: string
  paySummary: string | null
  salaryMin: number | null
  salaryMax: number | null
  payType: string
  skills: Array<{ skill: string; years?: number | null }>
  educationReq: string | null
  certificationsReq: string | null
  employerNote: string | null
  isConfidential: boolean
  isPracticeDraft?: boolean
  isExpired?: boolean
  createdAtIso?: string
  validThroughIso?: string
  bridgeGateMode: 'credit_shield' | 'advisory_score_verify' | 'identity_fast_pass'
  hasPostVerifyRedirect: boolean
  postVerifyRedirectHost: string | null
}

export interface PublicApplyPortalData {
  active: boolean
  token: string
  mode: 'outbound_sourcing' | 'inbound_dm_gate'
  organizationId: string
  companyName: string
  companyDomain: string | null
  companyWebsiteUrl?: string | null
  companyLogoUrl: string | null
  companySummary: string | null
  isConfidential: boolean
  employerSponsoredAvailable: boolean
  role: PublicApplyRoleSummary | null
  otherActiveRoles?: Array<{ id: string; title: string; token: string; location: string; workModel: string }>
}

function stripInternalOrgTags(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw
    .replace(/\[(?:TIER|TOPUP|BRIDGE_RESERVE|BRIDGE_PACK_CHECKS|FOUNDING_LAUNCH|PORTAL_CFG|ATS_PORTAL|SEATS|ROLE_SLOTS)[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned.length > 0 ? cleaned.slice(0, 320) : null
}

function formatPublicPayRange(job: any, meta: any): { summary: string | null; payType: string } {
  const minVal = Number(job?.salary_min || 0)
  const maxVal = Number(job?.salary_max || 0)
  const payType =
    String(meta?.pay_type || '').toLowerCase() === 'hourly' ||
    (maxVal > 0 && maxVal <= 500)
      ? 'hourly'
      : 'annual'

  const fmt = (val: number) => {
    if (!val || Number.isNaN(val)) return null
    if (payType === 'hourly') return `$${val.toLocaleString()}/hr`
    return `$${Math.round(val / 1000)}k/yr`
  }

  const minStr = fmt(minVal)
  const maxStr = fmt(maxVal)
  if (minStr && maxStr) return { summary: `${minStr} – ${maxStr}`, payType }
  if (maxStr) return { summary: `Up to ${maxStr}`, payType }
  if (minStr) return { summary: `From ${minStr}`, payType }
  return { summary: null, payType }
}

function formatWorkModelLabel(raw?: string | null): string {
  const s = String(raw || '').trim().toLowerCase()
  if (s === 'remote' || s.includes('remote')) return 'Remote'
  if (s === 'hybrid' || s.includes('hybrid')) return 'Hybrid'
  if (s === 'onsite' || s === 'on-site' || s.includes('site')) return 'On-Site'
  return 'Flexible'
}

function formatEmploymentTypeLabel(raw?: string | null): string {
  const s = String(raw || '').trim()
  if (!s) return 'Direct W-2'
  const lower = s.toLowerCase()
  if (lower.includes('1099') || lower.includes('c2c') || lower.includes('corp-to-corp')) {
    return '1099 / C2C'
  }
  if (lower.includes('contract-to-hire')) return 'Contract-to-Hire'
  if (lower.includes('part-time') || lower.includes('part time')) return 'Part-Time (Direct W-2)'
  if (lower.includes('w-2') || lower.includes('full-time') || lower.includes('full time')) {
    return 'Direct W-2'
  }
  return s
}

export async function resolvePublicApplyPortalContext(
  rawToken: string
): Promise<PublicApplyPortalData> {
  const token = String(rawToken || '').trim()
  const inactiveFallback: PublicApplyPortalData = {
    active: false,
    token,
    mode: 'inbound_dm_gate',
    organizationId: '',
    companyName: '',
    companyDomain: null,
    companyLogoUrl: null,
    companySummary: null,
    isConfidential: false,
    employerSponsoredAvailable: false,
    role: null,
  }

  if (!token || !token.startsWith('ss_inv_')) {
    return inactiveFallback
  }

  // Dev-only walkthrough showcase preview (never active in production)
  if (process.env.NODE_ENV !== 'production' && token.startsWith('ss_inv_showcase_')) {
    const showcase = getDevShowcaseRoleByToken(token)
    if (showcase) {
      const isConf = Boolean(showcase.isConfidential)
      return {
        active: true,
        token,
        mode: 'inbound_dm_gate',
        organizationId: `showcase_org_${showcase.id}`,
        companyName: isConf
          ? 'Confidential Employer — Verified Organization'
          : showcase.companyName,
        companyDomain: isConf ? null : showcase.companyDomain,
        companyWebsiteUrl: isConf ? null : `https://${showcase.companyDomain}`,
        companyLogoUrl: null,
        companySummary: isConf
          ? null
          : `${showcase.companyName} hires directly through SpecialSauce.io.`,
        isConfidential: isConf,
        employerSponsoredAvailable: true,
        role: {
          id: showcase.id,
          title: showcase.title,
          description: showcase.description,
          workModel: showcase.workModel,
          location: showcase.location,
          employmentType: showcase.employmentType,
          industryVertical: showcase.industry,
          paySummary: showcase.payLabel,
          salaryMin: showcase.salaryMin,
          salaryMax: showcase.salaryMax,
          payType: showcase.payType,
          skills: showcase.skills.map((skill) => ({ skill, years: null })),
          educationReq: null,
          certificationsReq: null,
          employerNote: null,
          isConfidential: isConf,
          isPracticeDraft: false,
          isExpired: false,
          createdAtIso: showcase.createdAtIso,
          validThroughIso: showcase.validThroughIso,
          bridgeGateMode: 'credit_shield',
          hasPostVerifyRedirect: false,
          postVerifyRedirectHost: null,
        },
      }
    }
  }

  const adminDb = getOpsServiceClient()
  if (!adminDb) return inactiveFallback

  const resolved = await resolveActiveEmployerTalentShieldTarget(token)
  if (!resolved.active || !resolved.organizationId) {
    return inactiveFallback
  }

  const { data: org } = await adminDb
    .from('organizations')
    .select(
      'id, name, domain, description, logo_url, subscription_status, subscription_tier, sponsored_verifications_monthly_allowance, sponsored_verifications_monthly_remaining, sponsored_verifications_rollover_balance'
    )
    .eq('id', resolved.organizationId)
    .maybeSingle()

  if (!org) return inactiveFallback

  let jobRow: any = null
  let otherActiveRoles: Array<{
    id: string
    title: string
    token: string
    location: string
    workModel: string
  }> = []

  if (resolved.jobId) {
    const { data: job } = await adminDb
      .from('jobs')
      .select(
        'id, title, description, work_model, location, salary_min, salary_max, is_active, structured_requirements, created_at'
      )
      .eq('id', resolved.jobId)
      .maybeSingle()
    jobRow = job
  } else {
    // Graceful org-level token fallback: pick primary active open role + list siblings
    const { data: orgJobs } = await adminDb
      .from('jobs')
      .select(
        'id, title, description, work_model, location, salary_min, salary_max, is_active, structured_requirements, created_at'
      )
      .eq('organization_id', org.id)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(10)

    const liveJobs = (orgJobs || []).filter((j: any) => {
      const reqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
      const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      return meta.practice_draft !== true
    })
    jobRow = liveJobs[0] || null
    otherActiveRoles = liveJobs.slice(1).map((j: any) => {
      const reqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
      const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      return {
        id: String(j.id),
        title: String(j.title || 'Open Role'),
        token: typeof meta.front_door_token === 'string' ? meta.front_door_token : token,
        location: String(meta.location || j.location || 'United States'),
        workModel: formatWorkModelLabel(j.work_model),
      }
    })
  }

  if (!jobRow || jobRow.is_active === false) {
    return inactiveFallback
  }

  const reqs = Array.isArray(jobRow.structured_requirements) ? jobRow.structured_requirements : []
  const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
  const atsMeta = extractRoleAtsMeta(reqs)
  const roleBridgeMeta = extractRoleBridgeJobMeta(reqs)
  const isConfidential = atsMeta.visibility_mode === 'confidential'

  const portalCfg = parseCompanyPortalConfig(org || {})
  const realCompanyName = String(org.name || org.domain || 'Verified Employer').trim()
  const companyName = isConfidential
    ? 'Confidential Employer — Verified Organization'
    : realCompanyName
  const companyDomain = isConfidential ? null : (org.domain ? String(org.domain).trim() : null)
  const companyWebsiteUrl = isConfidential ? null : portalCfg.websiteUrl
  const companyLogoUrl = isConfidential
    ? null
    : ((org as any).logo_url || null)
  const companySummary = isConfidential
    ? null
    : (portalCfg.overview || stripInternalOrgTags(org.description))

  const baseDateIso = String(meta.renewed_at || jobRow.created_at || new Date().toISOString())
  const validThroughMs = new Date(baseDateIso).getTime() + 30 * 24 * 60 * 60 * 1000
  const validThroughIso = Number.isFinite(validThroughMs)
    ? new Date(validThroughMs).toISOString()
    : undefined
  const isPracticeDraft = meta.practice_draft === true
  const isExpired = Number.isFinite(validThroughMs) ? validThroughMs <= Date.now() : false

  const visibleSkills = reqs
    .filter((r: any) => r && typeof r === 'object' && !r._ss_job_meta && !r._ss_meta && (r.skill || r.name))
    .map((r: any) => ({
      skill: String(r.skill || r.name || '').trim(),
      years: typeof r.years === 'number' && r.years > 0 ? r.years : null,
    }))
    .filter((s: any) => Boolean(s.skill))
    .slice(0, 24)

  const { summary: paySummary, payType } = formatPublicPayRange(jobRow, meta)

  const isFoundingLaunchSponsor =
    (String(org?.subscription_status || '').toLowerCase() === 'founding_launch' ||
      /\[FOUNDING_LAUNCH\]/i.test(String(org?.description || ''))) &&
    String(meta?.role_pass_tier || '').toLowerCase() === 'founding_launch'

  const isSponsorActive =
    (String(org?.subscription_status || '').toLowerCase() === 'active' &&
      ['starter', 'growth', 'enterprise', 'employer_base'].includes(
        String(org?.subscription_tier || '').toLowerCase()
      )) ||
    isFoundingLaunchSponsor

  const jobCapAvailable = Boolean(
    jobRow.is_active !== false && getJobSponsoredVerificationStatus(jobRow).hardCapRemaining > 0
  )
  const employerSponsoredAvailable = Boolean(isSponsorActive && jobCapAvailable)

  let postVerifyRedirectHost: string | null = null
  if (roleBridgeMeta.post_verify_redirect_url) {
    try {
      postVerifyRedirectHost = new URL(roleBridgeMeta.post_verify_redirect_url).hostname
    } catch {}
  }

  return {
    active: true,
    token,
    mode: resolved.mode || 'inbound_dm_gate',
    organizationId: String(org.id),
    companyName,
    companyDomain,
    companyWebsiteUrl,
    companyLogoUrl,
    companySummary,
    isConfidential,
    employerSponsoredAvailable,
    role: {
      id: String(jobRow.id),
      title: String(jobRow.title || 'Open Position').trim(),
      description: String(jobRow.description || '').trim(),
      workModel: formatWorkModelLabel(jobRow.work_model),
      location: String(meta.location || jobRow.location || 'United States').trim(),
      employmentType: formatEmploymentTypeLabel(meta.employment_type || jobRow.employment_type),
      industryVertical: String(meta.industry || '').trim(),
      paySummary,
      salaryMin: jobRow.salary_min ? Number(jobRow.salary_min) : null,
      salaryMax: jobRow.salary_max ? Number(jobRow.salary_max) : null,
      payType,
      skills: visibleSkills,
      educationReq: meta.education_req ? String(meta.education_req).trim() : null,
      certificationsReq: meta.required_certifications
        ? String(meta.required_certifications).trim()
        : null,
      employerNote: resolved.employerPitch ? String(resolved.employerPitch).trim() : null,
      isConfidential,
      isPracticeDraft,
      isExpired,
      createdAtIso: String(jobRow.created_at || new Date().toISOString()),
      validThroughIso,
      bridgeGateMode: roleBridgeMeta.bridge_gate_mode || 'credit_shield',
      hasPostVerifyRedirect: Boolean(roleBridgeMeta.post_verify_redirect_url),
      postVerifyRedirectHost,
    },
    otherActiveRoles: otherActiveRoles.length > 0 ? otherActiveRoles : undefined,
  }
}
