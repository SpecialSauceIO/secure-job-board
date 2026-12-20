import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getUnifiedEmployerPipelineDataAction } from '@/app/dashboard/employer-ats-actions'
import EmployerPipelineBoardClient from '@/components/EmployerPipelineBoardClient'

export const dynamic = 'force-dynamic'

export default async function EmployerPipelinePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const data = await getUnifiedEmployerPipelineDataAction()

  return (
    <div className="max-w-6xl mx-auto py-3">
      <Suspense
        fallback={
          <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 text-center text-xs text-slate-400">
            Loading hiring pipeline...
          </div>
        }
      >
        <EmployerPipelineBoardClient
          initialItems={data.items}
          roles={data.roles}
          filteredGateCount={data.filteredGateCount}
          orgName={data.orgName}
          currentUserEmail={data.currentUserEmail}
          teamBookingLinks={data.teamBookingLinks}
        />
      </Suspense>
    </div>
  )
}
