import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { normalizeChannelTag } from '@/lib/ats-channel-attribution'
import {
  extractRoleAtsMeta,
  parseCompanyPortalConfig,
  sanitizePortalSlug,
} from '@/lib/employer-ats'
import {
  inspectPublicEmployerTalentShieldToken,
  mintEmployerTalentShieldLink,
} from '@/lib/inbound-shield'

export const dynamic = 'force-dynamic'

async function resolveVerifiedOrganizationBySlug(rawSlug: string) {
  const targetSlug = sanitizePortalSlug(rawSlug)
  if (!targetSlug) return null

  const adminDb = getOpsServiceClient()
  if (!adminDb) return null

  const { data: orgs } = await adminDb
    .from('organizations')
    .select('id, name, domain, logo_url, description, verification_status, subscription_status, subscription_tier')
    .limit(500)

  for (const org of orgs || []) {
    const isVerified = Boolean(
      org.verification_status === 'verified' ||
        ['active', 'verified_sandbox', 'founding_launch'].includes(
          String(org.subscription_status || '').toLowerCase()
        ) ||
        ['starter', 'growth', 'enterprise'].includes(
          String(org.subscription_tier || '').toLowerCase()
        )
    )
    if (!isVerified) continue
    const cfg = parseCompanyPortalConfig(org)
    if (cfg.slug === targetSlug) {
      return { org, portalCfg: cfg }
    }
  }
  return null
}

function formatRolePay(job: any, meta: any): {
  label: string
  unitText: 'YEAR' | 'HOUR'
  minValue: number | null
  maxValue: number | null
} {
  const isHourly =
    meta?.pay_type === 'hourly' ||
    (job?.salary_max && job.salary_max > 0 && job.salary_max <= 500)
  const minVal = job?.salary_min ? Number(job.salary_min) : null
  const maxVal = job?.salary_max ? Number(job.salary_max) : null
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
    unitText: isHourly ? 'HOUR' : 'YEAR',
    minValue: minVal,
    maxValue: maxVal,
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const resolved = await resolveVerifiedOrganizationBySlug(slug)
  if (!resolved) {
    return {
      title: 'Company Careers Portal | SpecialSauce.io',
      description: 'Verified employer careers portal.',
    }
  }
  const companyName = String(resolved.org.name || resolved.org.domain || 'Careers')
  return {
    title: `${companyName} Careers | Open Roles`,
    description:
      resolved.portalCfg.overview ||
      `Explore verified open roles and apply directly to ${companyName}.`,
  }
}

export default async function PublicCompanyCareersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams?: Promise<{ role?: string; src?: string }>
}) {
  const { slug } = await params
  const sp = searchParams ? await searchParams : {}
  const highlightedRoleId = sp?.role ? String(sp.role) : null
  const forwardedSrc = sp?.src ? normalizeChannelTag(String(sp.src)) : 'company_website'

  const resolved = await resolveVerifiedOrganizationBySlug(slug)
  if (!resolved) {
    notFound()
  }

  const { org, portalCfg } = resolved
  const companyName = String(org.name || org.domain || 'Verified Employer')
  const adminDb = getOpsServiceClient()!

  const { data: rawJobs } = await adminDb
    .from('jobs')
    .select('id, title, work_model, location, description, salary_min, salary_max, is_active, created_at, employer_id, structured_requirements')
    .eq('organization_id', org.id)
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  const nowMs = Date.now()
  const publicJobs = (rawJobs || []).filter((job: any) => {
    const reqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
    const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    if (meta.practice_draft === true) return false
    const atsMeta = extractRoleAtsMeta(reqs)
    // Strictly exclude Confidential roles from the public branded company page
    if (atsMeta.visibility_mode === 'confidential') return false
    const baseIso = meta.renewed_at || job.created_at || new Date().toISOString()
    const expiresMs = new Date(baseIso).getTime() + 30 * 24 * 60 * 60 * 1000
    if (expiresMs <= nowMs) return false
    return true
  })

  // Ensure each public open role has an active front-door apply token
  const enrichedRoles = await Promise.all(
    publicJobs.map(async (job: any) => {
      const reqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
      const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      const skills = reqs
        .filter((r: any) => r && typeof r === 'object' && !r._ss_job_meta && (r.skill || r.name))
        .map((r: any) => String(r.skill || r.name || '').trim())
        .filter(Boolean)
        .slice(0, 6)

      let token = typeof meta.front_door_token === 'string' ? meta.front_door_token.trim() : ''
      let tokenActive = false
      if (token && token.startsWith('ss_inv_')) {
        const inspect = await inspectPublicEmployerTalentShieldToken(token)
        tokenActive = Boolean(inspect.active)
      }

      if (!tokenActive && job.employer_id) {
        const minted = await mintEmployerTalentShieldLink({
          organizationId: String(org.id),
          createdByUserId: String(job.employer_id),
          jobId: String(job.id),
          mode: 'inbound_dm_gate',
          privateMemo: `Portal Apply · ${String(job.title || 'Role').slice(0, 80)}`,
          ttlDays: 30,
        })
        if (minted.token && minted.record?.id) {
          token = minted.token
          const filtered = reqs.filter(
            (r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true)
          )
          await adminDb
            .from('jobs')
            .update({
              structured_requirements: [
                ...filtered,
                {
                  ...meta,
                  _ss_job_meta: true,
                  front_door_token: minted.token,
                  front_door_link_id: minted.record.id,
                },
              ],
            })
            .eq('id', job.id)
        }
      }

      const pay = formatRolePay(job, meta)
      const baseIso = meta.renewed_at || job.created_at || new Date().toISOString()
      const validThroughIso = new Date(
        new Date(baseIso).getTime() + 30 * 24 * 60 * 60 * 1000
      ).toISOString()

      return {
        id: String(job.id),
        title: String(job.title || 'Open Role'),
        workModel: String(job.work_model || 'hybrid'),
        location: String(meta.location || job.location || 'United States'),
        employmentType: String(meta.employment_type || 'Full-Time (W-2)'),
        description: String(job.description || ''),
        skills,
        pay,
        createdAtIso: String(job.created_at || new Date().toISOString()),
        validThroughIso,
        applyHref: token
          ? `/careers/${encodeURIComponent(portalCfg.slug)}/apply/${encodeURIComponent(token)}?src=${encodeURIComponent(forwardedSrc)}`
          : '/login',
      }
    })
  )

  // Google for Jobs schema.org/JobPosting JSON-LD
  const jobPostingJsonLd = enrichedRoles.map((role) => {
    const isRemote = role.workModel.toLowerCase() === 'remote'
    const empTypeSchema = role.employmentType.toLowerCase().includes('part-time')
      ? 'PART_TIME'
      : role.employmentType.toLowerCase().includes('contract')
      ? 'CONTRACTOR'
      : 'FULL_TIME'

    return {
      '@context': 'https://schema.org/',
      '@type': 'JobPosting',
      title: role.title,
      description: role.description || `${role.title} at ${companyName}`,
      datePosted: role.createdAtIso,
      validThrough: role.validThroughIso,
      employmentType: empTypeSchema,
      hiringOrganization: {
        '@type': 'Organization',
        name: companyName,
        ...(portalCfg.websiteUrl ? { sameAs: portalCfg.websiteUrl } : {}),
        ...(org.logo_url ? { logo: org.logo_url } : {}),
      },
      ...(isRemote
        ? {
            jobLocationType: 'TELECOMMUTE',
            applicantLocationRequirements: {
              '@type': 'Country',
              name: 'USA',
            },
          }
        : {
            jobLocation: {
              '@type': 'Place',
              address: {
                '@type': 'PostalAddress',
                addressLocality: role.location || 'United States',
                addressCountry: 'US',
              },
            },
          }),
      ...(role.pay.minValue || role.pay.maxValue
        ? {
            baseSalary: {
              '@type': 'MonetaryAmount',
              currency: 'USD',
              value: {
                '@type': 'QuantitativeValue',
                ...(role.pay.minValue ? { minValue: role.pay.minValue } : {}),
                ...(role.pay.maxValue ? { maxValue: role.pay.maxValue } : {}),
                unitText: role.pay.unitText,
              },
            },
          }
        : {}),
      directApply: true,
    }
  })

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col">
      {/* Google for Jobs Structured Data */}
      {jobPostingJsonLd.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              jobPostingJsonLd.length === 1 ? jobPostingJsonLd[0] : jobPostingJsonLd
            ),
          }}
        />
      )}

      {/* Distraction-Free Company Careers Header */}
      <header className="border-b border-slate-800 bg-[#0b1220]">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {org.logo_url ? (
                <img
                  src={org.logo_url}
                  alt={`${companyName} logo`}
                  className="h-14 w-14 rounded-2xl border border-slate-700 bg-white object-contain p-1.5 shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-center text-xl font-black text-emerald-300 shrink-0">
                  {companyName.slice(0, 1).toUpperCase()}
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    {companyName}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-0.5 text-xs font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    Verified Employer
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-slate-400">
                  {portalCfg.industry && <span>{portalCfg.industry}</span>}
                  {portalCfg.location && (
                    <>
                      <span>·</span>
                      <span>{portalCfg.location}</span>
                    </>
                  )}
                  {portalCfg.websiteUrl && (
                    <>
                      <span>·</span>
                      <a
                        href={portalCfg.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
                      >
                        {portalCfg.websiteUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                      </a>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {portalCfg.overview && (
            <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
              {portalCfg.overview}
            </p>
          )}
        </div>
      </header>

      {/* Open Public Roles List */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-8 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300">
            Open Positions ({enrichedRoles.length})
          </h2>
          <span className="text-xs text-slate-400">Direct Employer Application</span>
        </div>

        {enrichedRoles.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-10 text-center space-y-2">
            <p className="text-base font-bold text-white">No public roles open right now.</p>
            <p className="text-xs text-slate-400">
              Check back soon for new openings at {companyName}.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {enrichedRoles.map((role) => {
              const isHighlighted = highlightedRoleId === role.id
              return (
                <article
                  key={role.id}
                  className={`rounded-2xl border p-5 sm:p-6 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isHighlighted
                      ? 'border-emerald-500 bg-[#0f172a]'
                      : 'border-slate-800 bg-[#0f172a] hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-2 min-w-0">
                    <h3 className="text-lg font-extrabold text-white">{role.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <span className="rounded-md border border-slate-700 bg-[#0b1220] px-2.5 py-0.5 font-semibold capitalize">
                        {role.workModel}
                      </span>
                      <span>{role.location}</span>
                      <span className="text-slate-600">·</span>
                      <span className="font-bold text-emerald-300">{role.pay.label}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{role.employmentType}</span>
                    </div>

                    {role.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {role.skills.map((skill: string) => (
                          <span
                            key={skill}
                            className="rounded-md border border-slate-800 bg-[#0b1220] px-2 py-0.5 text-[11px] text-slate-300"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <Link
                    href={role.applyHref}
                    className="shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition"
                  >
                    Apply Now →
                  </Link>
                </article>
              )
            })}
          </div>
        )}
      </main>

      {/* Subtle Footer */}
      <footer className="border-t border-slate-800/80 py-5 px-5 text-center text-[11px] text-slate-500">
        Direct hiring portal for {companyName} · Verified by SpecialSauce.io
      </footer>
    </div>
  )
}
