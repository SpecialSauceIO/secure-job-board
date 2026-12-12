import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import InstitutionalEnrollClient from '@/components/InstitutionalEnrollClient'
import type { InstitutionalPackageKey } from '@/lib/ops-bridge'

export const dynamic = 'force-dynamic'

export default async function PartnersEnrollPage({
  searchParams,
}: {
  searchParams: Promise<{ tier?: string; cancelled?: string }>
}) {
  const resolvedParams = await searchParams
  const rawTier = String(resolvedParams?.tier || '').trim().toLowerCase()
  const initialTier: InstitutionalPackageKey =
    rawTier === 'regional_pack' || rawTier === 'workforce_board_pack'
      ? rawTier
      : 'campus_pilot'
  const cancelled = resolvedParams?.cancelled === '1'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const nextPath = `/partners/enroll?tier=${encodeURIComponent(initialTier)}`
    redirect(`/signup/partner?next=${encodeURIComponent(nextPath)}`)
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .maybeSingle()

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />
      <main className="flex-1 px-4 pt-28 pb-16 sm:px-6 sm:pt-32 sm:pb-24">
        <InstitutionalEnrollClient
          initialTier={initialTier}
          cancelled={cancelled}
          defaultEmail={user.email || profile?.email || ''}
          defaultName={profile?.full_name || user.user_metadata?.full_name || ''}
        />
      </main>
      <PublicFooter />
    </div>
  )
}
