import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import SupportCenterClient from '@/components/SupportCenterClient'
import { SUPPORT_FAQS } from '@/constants/faqs'
import { getUserOpsTickets, getActiveSystemStatusBanner, getMergedPublicSupportFaqs } from '@/lib/ops-bridge'
import { isPaidEmployerWorkspaceTier } from '@/lib/employer-billing'
import { resolveCandidateTierInfo, resolveEmployerTierInfo } from '@/app/dashboard/actions'

export const dynamic = 'force-dynamic'

export default async function SupportPage({
  searchParams,
}: {
  searchParams?: Promise<{
    tab?: string
    ticket?: string
    rate?: string
  }>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const resolvedParams = searchParams ? await searchParams : {}

  const [{ data: profile }, initialTickets, liveFaqs] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single(),
    getUserOpsTickets(user.id, user.email),
    getMergedPublicSupportFaqs(SUPPORT_FAQS),
  ])

  const userRole = profile?.role as 'candidate' | 'employer' | null
  const activeStatusBanner = await getActiveSystemStatusBanner(userRole)
  const userName = profile?.full_name || user.email?.split('@')[0] || 'You'

  const isProfileVerified =
    profile?.identity_verified === true ||
    String(profile?.identity_verified) === 'true' ||
    profile?.is_verified === true ||
    String(profile?.is_verified) === 'true'

  let isPaidSubscriber = false
  let isVerifiedAccount = isProfileVerified

  if (userRole === 'employer') {
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (member?.organization_id) {
      const { data: org } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', member.organization_id)
        .single()
      if (org) {
        const tInfo = await resolveEmployerTierInfo(org)
        isPaidSubscriber = isPaidEmployerWorkspaceTier(tInfo.tier)
        if (Boolean((org as any)?.verification_status === 'verified' || (org as any)?.domain_verified === true || ['active', 'verified_sandbox', 'founding_launch'].includes(String((org as any)?.subscription_status || '').toLowerCase()) || ['explorer', 'employer_base', 'starter', 'growth', 'enterprise'].includes(String((org as any)?.subscription_tier || '').toLowerCase()))) {
          isVerifiedAccount = true
        }
      }
    }
  } else {
    const cInfo = await resolveCandidateTierInfo(user.id)
    isPaidSubscriber =
      cInfo.tier === 'professional' ||
      cInfo.tier === 'prestige' ||
      cInfo.tier === 'pro'
  }

  const canUploadAttachments = Boolean(isPaidSubscriber && isVerifiedAccount)

  const requestedTicketId = resolvedParams?.ticket
    ? String(resolvedParams.ticket).toUpperCase().trim()
    : undefined
  const requestedRate = resolvedParams?.rate
    ? Number(resolvedParams.rate)
    : undefined

  const rawTab = resolvedParams?.tab
  const initialTab: 'ticket' | 'guides' | 'kb' | 'security' =
    (rawTab === 'ticket' || requestedTicketId) && canUploadAttachments
      ? 'ticket'
      : rawTab === 'kb' || rawTab === 'security'
      ? rawTab
      : 'kb'

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-700 pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Help Center &amp; Support Desk
          </h1>
          <p className="text-sm sm:text-base text-slate-200 mt-1">
            Search the Knowledge Base, review our 2-Stage Privacy Vault &amp; Stripe security architecture, or manage your live support tickets.
          </p>
        </div>
      </header>

      <SupportCenterClient
        faqs={liveFaqs}
        userRole={userRole}
        activeStatusBanner={activeStatusBanner}
        userName={userName}
        userEmail={user.email || ''}
        initialTab={initialTab}
        initialTickets={canUploadAttachments ? initialTickets : []}
        initialSelectedTicketId={canUploadAttachments ? requestedTicketId : undefined}
        canUploadAttachments={canUploadAttachments}
        isVerifiedAccount={isVerifiedAccount}
        isPaidSubscriber={isPaidSubscriber}
        initialCsatRating={
          requestedRate && requestedRate >= 1 && requestedRate <= 5
            ? requestedRate
            : undefined
        }
      />
    </div>
  )
}
