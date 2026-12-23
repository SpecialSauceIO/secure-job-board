import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import EmployerTalentDirectoryClient from '@/components/EmployerTalentDirectoryClient'
import { getEmployerOnFileArchiveDataAction } from '@/app/dashboard/employer-ats-actions'
import { isPracticeModeEmployerOrg } from '@/lib/employer-billing'
import { getPracticeSampleArchiveData } from '@/lib/employer-practice-samples'
import {
  canSeatAccessJob,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import EmployerRestrictedAccessPanel from '@/components/EmployerRestrictedAccessPanel'

export const dynamic = 'force-dynamic'

export default async function EmployerSearchPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  let activeJobs: any[] = []
  let credits = 0
  let sentPitchesCount = 0
  let isOrgVerified = false
  let isPracticeMode = true

  const { data: member } = await supabase
    .from('organization_members')
    .select(
      'organization_id, role, organizations(connection_credits, verification_status, subscription_status, subscription_tier, description)'
    )
    .eq('user_id', user.id)
    .maybeSingle()

  if (member?.organization_id) {
    const orgObj: any = Array.isArray(member.organizations)
      ? member.organizations[0]
      : member.organizations

    const policyVault = await readEmployerRbacPolicyVault(String(member.organization_id))
    const seatAccess = resolveEmployerSeatAccess({
      memberRole: (member as any)?.role,
      userId: user.id,
      userEmail: user.email,
      orgDescription: orgObj?.description,
      policyVault,
    })
    if (!seatAccess.capabilities.canSearchDirectoryAndInvite) {
      return (
        <EmployerRestrictedAccessPanel
          title="Talent Directory & Outbound Invitations Restricted"
          description="Your current seat permissions do not include searching the Talent Directory or sending outbound invitations. Ask a Workspace Owner or Admin if you need sourcing access."
          roleLabel={seatAccess.baseRoleLabel}
        />
      )
    }

    credits = orgObj?.connection_credits || 0
    isPracticeMode = isPracticeModeEmployerOrg(orgObj)
    isOrgVerified = Boolean(
      orgObj?.verification_status === 'verified' ||
        (orgObj as any)?.domain_verified === true ||
        ['active', 'verified_sandbox', 'founding_launch'].includes(
          String(orgObj?.subscription_status || '').toLowerCase()
        ) ||
        ['explorer', 'employer_base', 'starter', 'growth', 'enterprise'].includes(
          String(orgObj?.subscription_tier || '').toLowerCase()
        )
    )

    if (isOrgVerified) {
      const { data: jobs } = await supabase
        .from('jobs')
        .select('*')
        .eq('organization_id', member.organization_id)

      if (jobs && jobs.length > 0) {
        activeJobs = jobs
          .filter(
            (j) =>
              j.is_active === true &&
              canSeatAccessJob({
                access: seatAccess,
                userId: user.id,
                userEmail: user.email,
                jobId: j.id,
                jobEmployerId: j.employer_id,
                structuredRequirements: j.structured_requirements,
              })
          )
          .map((j: any) => {
            const rawReqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
            const meta = rawReqs.find((r: any) => r && r._ss_job_meta === true) || {}
            const visibleReqs = rawReqs.filter((r: any) => !r || (!r._ss_job_meta && !r._ss_meta))
            const industryVal = meta.industry || j.industry_vertical || j.industry || ''
            const eduVal = meta.education_req || j.education_level || j.education_req || ''
            return {
              ...j,
              industry_vertical: industryVal,
              industry: industryVal,
              education_level: eduVal,
              education_req: eduVal,
              required_certifications: meta.required_certifications || j.required_certifications || '',
              location: meta.location || j.location || '',
              experience_level: meta.experience_level || j.experience_level || '',
              employment_type: meta.employment_type || j.employment_type || 'Full-Time (W-2)',
              required_languages: meta.required_languages || j.required_languages || [],
              job_meta: meta,
              structured_requirements: visibleReqs,
            }
          })

        const allOrgJobIds = jobs.map((j) => j.id)
        const { count } = await supabase
          .from('applications')
          .select('*', { count: 'exact', head: true })
          .in('job_id', allOrgJobIds)
          .eq('initiated_by', 'employer')

        sentPitchesCount = count || 0
      }
    }
  }

  const archiveData = isPracticeMode
    ? getPracticeSampleArchiveData()
    : isOrgVerified
    ? await getEmployerOnFileArchiveDataAction()
    : { records: [], allRoles: [], activeOpenRoles: [], knownInterviewers: [] }

  return (
    <div className="max-w-6xl mx-auto py-3">
      <EmployerTalentDirectoryClient
        activeJobs={activeJobs}
        credits={credits}
        sentPitchesCount={sentPitchesCount}
        isOrgVerified={isOrgVerified}
        initialArchiveRecords={archiveData.records}
        allCompanyRoles={archiveData.allRoles}
        activeOpenRoles={archiveData.activeOpenRoles}
        knownInterviewers={archiveData.knownInterviewers}
      />
    </div>
  )
}
