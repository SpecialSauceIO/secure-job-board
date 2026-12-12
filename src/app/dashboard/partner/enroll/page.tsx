import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import InstitutionalEnrollClient from '@/components/InstitutionalEnrollClient'
import type { InstitutionalPackageKey } from '@/lib/ops-bridge'

export const dynamic = 'force-dynamic'

export default async function DashboardPartnerEnrollPage({
  searchParams,
}: {
  searchParams: Promise<{ tier?: string; cancelled?: string }>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/dashboard/partner/enroll')
  }

  const resolvedParams = await searchParams
  const rawTier = String(resolvedParams?.tier || '').trim().toLowerCase()
  const initialTier: InstitutionalPackageKey =
    rawTier === 'regional_pack' || rawTier === 'workforce_board_pack'
      ? rawTier
      : 'campus_pilot'
  const cancelled = resolvedParams?.cancelled === '1'

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .maybeSingle()

  return (
    <div className="min-h-screen bg-[#020617] text-white px-4 py-8 sm:px-6">
      <InstitutionalEnrollClient
        initialTier={initialTier}
        cancelled={cancelled}
        defaultEmail={user.email || profile?.email || ''}
        defaultName={profile?.full_name || user.user_metadata?.full_name || ''}
        inDashboard
      />
    </div>
  )
}
