import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getUnifiedEmployerPipelineDataAction } from '@/app/dashboard/employer-ats-actions'
import { isPracticeModeEmployerOrg } from '@/lib/employer-billing'
import { getPracticeSamplePipelineData } from '@/lib/employer-practice-samples'
import EmployerPipelineBoardClient from '@/components/EmployerPipelineBoardClient'

export const dynamic = 'force-dynamic'

export default async function EmployerPipelinePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: member }, data] = await Promise.all([
    supabase
      .from('organization_members')
      .select('organization_id, organizations(subscription_status, subscription_tier, description)')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
    getUnifiedEmployerPipelineDataAction(),
  ])

  const orgObj: any = Array.isArray(member?.organizations)
    ? member?.organizations[0]
    : member?.organizations
  const isPracticeMode = isPracticeModeEmployerOrg(orgObj)
  const sampleData = isPracticeMode ? getPracticeSamplePipelineData(data.orgName || 'Your Company') : null

  const initialItems = isPracticeMode && sampleData ? sampleData.items : data.items
  const roles = isPracticeMode && sampleData ? sampleData.roles : data.roles
  const filteredGateCount = isPracticeMode && sampleData ? sampleData.filteredGateCount : data.filteredGateCount

  return (
    <div className="max-w-6xl mx-auto py-3">
      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-8 text-center text-[15px] text-slate-400">
            Loading hiring pipeline...
          </div>
        }
      >
        <EmployerPipelineBoardClient
          initialItems={initialItems}
          roles={roles}
          filteredGateCount={filteredGateCount}
          orgName={data.orgName}
          currentUserEmail={data.currentUserEmail}
          viewerAtsRole={data.viewerAtsRole || 'admin'}
          viewerCapabilities={data.viewerCapabilities}
          viewerRoleLabel={data.viewerRoleLabel}
          teamBookingLinks={data.teamBookingLinks}
          teamMembers={data.teamMembers}
        />
      </Suspense>
    </div>
  )
}
