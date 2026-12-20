import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  extractRoleAtsMeta,
  isE2eTestArtifactTitle,
  parseCompanyPortalConfig,
} from '@/lib/employer-ats'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Verified Employer Careers Directory | SpecialSauce.io',
  description:
    'Explore verified employers hiring directly with upfront compensation and protected applications.',
}

export default async function CareersIndexPage() {
  // 1. If an authenticated Employer visits /careers or /careers/, redirect straight to their live portal
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user?.id) {
      const { data: member } = await supabase
        .from('organization_members')
        .select('organization_id, organizations(id, name, domain, description)')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

      if (member?.organization_id) {
        const orgObj: any = Array.isArray(member.organizations)
          ? member.organizations[0]
          : member.organizations
        if (orgObj) {
          const cfg = parseCompanyPortalConfig(orgObj)
          if (cfg.slug) {
            redirect(`/careers/${encodeURIComponent(cfg.slug)}`)
          }
        }
      }
    }
  } catch (err: any) {
    // Re-throw Next.js redirect sentinel
    if (err && typeof err === 'object' && 'digest' in err && String(err.digest).startsWith('NEXT_REDIRECT')) {
      throw err
    }
  }

  // 2. Public / Professional visitor: render Verified Employer Careers Directory
  const adminDb = getOpsServiceClient()
  const directoryOrgs: Array<{
    id: string
    name: string
    slug: string
    industry: string
    location: string
    overview: string
    openRolesCount: number
  }> = []

  if (adminDb) {
    const [{ data: orgs }, { data: activeJobs }] = await Promise.all([
      adminDb
        .from('organizations')
        .select('id, name, domain, description, verification_status, subscription_status, subscription_tier')
        .limit(300),
      adminDb
        .from('jobs')
        .select('id, organization_id, title, is_active, created_at, structured_requirements')
        .eq('is_active', true)
        .limit(500),
    ])

    const nowMs = Date.now()
    const publicRoleCountByOrg = new Map<string, number>()

    for (const job of activeJobs || []) {
      if (isE2eTestArtifactTitle(job.title)) continue
      const reqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
      const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      if (meta.practice_draft === true) continue
      if (extractRoleAtsMeta(reqs).visibility_mode === 'confidential') continue
      const baseIso = meta.renewed_at || job.created_at || new Date().toISOString()
      const expiresMs = new Date(baseIso).getTime() + 30 * 24 * 60 * 60 * 1000
      if (expiresMs <= nowMs) continue
      const oid = String(job.organization_id || '')
      if (oid) {
        publicRoleCountByOrg.set(oid, (publicRoleCountByOrg.get(oid) || 0) + 1)
      }
    }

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
      const count = publicRoleCountByOrg.get(String(org.id)) || 0
      if (count === 0) continue
      const cfg = parseCompanyPortalConfig(org)
      directoryOrgs.push({
        id: String(org.id),
        name: String(org.name || org.domain || 'Verified Employer'),
        slug: cfg.slug,
        industry: cfg.industry,
        location: cfg.location,
        overview: cfg.overview,
        openRolesCount: count,
      })
    }

    directoryOrgs.sort((a, b) => b.openRolesCount - a.openRolesCount || a.name.localeCompare(b.name))
  }

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-[#0b1220]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Verified Employer Careers Directory
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-2">
              Open Branded Careers Portals
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Apply directly to verified employers with upfront compensation and zero ghost listings.
            </p>
          </div>
          <Link
            href="/login"
            className="shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 transition"
          >
            Sign In →
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 sm:px-8 py-8">
        {directoryOrgs.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-10 text-center space-y-2">
            <p className="text-base font-bold text-white">No public company portals listed yet.</p>
            <p className="text-xs text-slate-400">
              Check back soon as verified employers publish new open roles.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {directoryOrgs.map((org) => (
              <Link
                key={org.id}
                href={`/careers/${encodeURIComponent(org.slug)}`}
                className="group rounded-2xl border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 p-5 transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-white group-hover:text-emerald-300 transition">
                      {org.name}
                    </h2>
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 shrink-0">
                      {org.openRolesCount} {org.openRolesCount === 1 ? 'Open Role' : 'Open Roles'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {org.industry}
                    {org.location ? ` · ${org.location}` : ''}
                  </p>
                  {org.overview && (
                    <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                      {org.overview}
                    </p>
                  )}
                </div>
                <span className="text-xs font-bold text-sky-400 group-hover:text-sky-300">
                  View Careers Portal →
                </span>
              </Link>
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-5 px-5 text-center text-[11px] text-slate-500">
        The World&apos;s First Secured Workforce Ecosystem™ · SpecialSauce.io
      </footer>
    </div>
  )
}
