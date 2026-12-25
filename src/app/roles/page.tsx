import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { PublicRolesDirectoryClient } from '@/components/PublicRolesDirectoryClient'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { extractRoleAtsMeta, parseCompanyPortalConfig } from '@/lib/employer-ats'
import { isActivePaidEmployerOrg } from '@/lib/employer-billing'
import {
  getPublicRolesShowcaseItems,
  type PublicDirectoryRoleItem,
} from '@/lib/public-roles-showcase'

export const dynamic = 'force-dynamic'

function isPublicRolesDirectoryEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_PUBLIC_ROLES_DIRECTORY === 'true'
}

export async function generateMetadata(): Promise<Metadata> {
  if (!isPublicRolesDirectoryEnabled()) {
    return {
      title: 'Verified Open Roles | SpecialSauce.io',
      description: 'Verified open roles inside The World’s First Secured Workforce Ecosystem™.',
      robots: { index: false, follow: false },
    }
  }
  return {
    title: 'Verified Open Roles | SpecialSauce.io',
    description:
      'Explore active, non-expired open roles published directly from work-domain-verified Employer Workspaces inside The World’s First Secured Workforce Ecosystem™.',
  }
}

function normalizeWorkModel(raw?: string | null): 'Remote' | 'Hybrid' | 'On-Site' {
  const s = String(raw || '').trim().toLowerCase()
  if (s.includes('hybrid')) return 'Hybrid'
  if (s.includes('remote')) return 'Remote'
  return 'On-Site'
}

function normalizeEmploymentType(raw?: string | null): 'Direct W-2' | '1099 / C2C' | 'Contract-to-Hire' {
  const s = String(raw || '').trim().toLowerCase()
  if (s.includes('contract-to-hire') || s.includes('contract to hire')) return 'Contract-to-Hire'
  if (s.includes('1099') || s.includes('c2c') || s.includes('corp-to-corp') || s.includes('contract')) {
    return '1099 / C2C'
  }
  return 'Direct W-2'
}

function formatDirectoryPay(job: any, meta: any): {
  label: string
  payType: 'annual' | 'hourly'
  salaryMin: number | null
  salaryMax: number | null
} {
  const minVal = job?.salary_min ? Number(job.salary_min) : null
  const maxVal = job?.salary_max ? Number(job.salary_max) : null
  const isHourly =
    String(meta?.pay_type || '').toLowerCase() === 'hourly' ||
    (maxVal !== null && maxVal > 0 && maxVal <= 500)
  const fmt = (val: number | null) => {
    if (!val || Number.isNaN(val)) return null
    if (isHourly) return `$${val.toLocaleString()}/hr`
    return val >= 1000 ? `$${Math.round(val / 1000)}k` : `$${val.toLocaleString()}`
  }
  const minS = fmt(minVal)
  const maxS = fmt(maxVal)
  const label =
    minS && maxS
      ? `${minS} – ${maxS}${isHourly ? '' : '/yr'}`
      : minS
      ? `${minS}+${isHourly ? '' : '/yr'}`
      : maxS
      ? `Up to ${maxS}${isHourly ? '' : '/yr'}`
      : 'Compensation Listed'

  return {
    label,
    payType: isHourly ? 'hourly' : 'annual',
    salaryMin: minVal,
    salaryMax: maxVal,
  }
}

async function fetchLiveVerifiedPublicRoles(): Promise<PublicDirectoryRoleItem[]> {
  const adminDb = getOpsServiceClient()
  if (!adminDb) return []

  const [{ data: rawOrgs }, { data: rawJobs }] = await Promise.all([
    adminDb
      .from('organizations')
      .select('id, name, domain, description, verification_status, subscription_status, subscription_tier')
      .limit(500),
    adminDb
      .from('jobs')
      .select(
        'id, organization_id, title, description, work_model, location, salary_min, salary_max, is_active, created_at, structured_requirements'
      )
      .eq('is_active', true)
      .not('title', 'ilike', '[CALIBRATION]%')
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  const verifiedOrgMap = new Map<string, any>()
  for (const org of rawOrgs || []) {
    const isVerified =
      String(org.verification_status || '').toLowerCase() === 'verified' ||
      isActivePaidEmployerOrg(org)
    if (isVerified) {
      verifiedOrgMap.set(String(org.id), org)
    }
  }

  const nowMs = Date.now()
  const items: PublicDirectoryRoleItem[] = []

  for (const job of rawJobs || []) {
    const org = verifiedOrgMap.get(String(job.organization_id || ''))
    if (!org) continue

    const reqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
    const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    if (meta.practice_draft === true) continue

    const atsMeta = extractRoleAtsMeta(reqs)
    // Strictly exclude confidential roles from public directory
    if (atsMeta.visibility_mode === 'confidential') continue

    const baseIso = String(meta.renewed_at || job.created_at || new Date().toISOString())
    const expiresMs = new Date(baseIso).getTime() + 30 * 24 * 60 * 60 * 1000
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) continue

    const token = typeof meta.front_door_token === 'string' ? meta.front_door_token.trim() : ''
    if (!token || !token.startsWith('ss_inv_')) continue

    const portalCfg = parseCompanyPortalConfig(org)
    const pay = formatDirectoryPay(job, meta)
    const skills = reqs
      .filter((r: any) => r && typeof r === 'object' && !r._ss_job_meta && !r._ss_meta && (r.skill || r.name))
      .map((r: any) => String(r.skill || r.name || '').trim())
      .filter(Boolean)
      .slice(0, 6)

    items.push({
      id: String(job.id),
      token,
      applyHref: `/apply/${encodeURIComponent(token)}?src=ecosystem_directory`,
      title: String(job.title || 'Open Role').trim(),
      companyName: String(org.name || org.domain || 'Verified Employer').trim(),
      companyDomain: String(org.domain || '').trim(),
      companySlug: portalCfg.slug || null,
      industry: String(meta.industry || portalCfg.industry || 'Verified Employer').trim(),
      workModel: normalizeWorkModel(job.work_model),
      location: String(meta.location || job.location || 'United States').trim(),
      employmentType: normalizeEmploymentType(meta.employment_type),
      payLabel: pay.label,
      salaryMin: pay.salaryMin,
      salaryMax: pay.salaryMax,
      payType: pay.payType,
      skills,
      description: String(job.description || '').trim(),
      daysRemaining: Math.max(1, Math.ceil((expiresMs - nowMs) / 86400000)),
      createdAtIso: String(job.created_at || new Date().toISOString()),
      validThroughIso: new Date(expiresMs).toISOString(),
    })
  }

  return items
}

export default async function VerifiedOpenRolesPage({
  searchParams,
}: {
  searchParams?: Promise<{ showcase?: string }>
}) {
  const sp = searchParams ? await searchParams : {}
  const directoryEnabled = isPublicRolesDirectoryEnabled()
  const isDevShowcase =
    process.env.NODE_ENV !== 'production' &&
    process.env.VERCEL_ENV !== 'production' &&
    sp?.showcase === '1'

  if (!directoryEnabled && !isDevShowcase) {
    redirect('/')
  }

  const roles = isDevShowcase
    ? getPublicRolesShowcaseItems()
    : await fetchLiveVerifiedPublicRoles()

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col">
      <PublicHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
        {/* Trust Header */}
        <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Verified Open Roles
            </span>
            <span className="text-xs font-semibold text-slate-400">
              The World&apos;s First Secured Workforce Ecosystem™
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Apply Directly to Verified Employers
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
            Every opening below is published directly from a work-domain-verified Employer Workspace
            during an active 30-day hiring window—no scraped listings, no third-party staffing
            middlemen, and no expired ghost roles. Each role uses automatic resume matching
            (TrueFit™) at 40%+ before a one-time photo ID check is ever requested.
          </p>
        </section>

        <PublicRolesDirectoryClient roles={roles} isDevShowcase={isDevShowcase} />
      </main>

      <PublicFooter />
    </div>
  )
}
