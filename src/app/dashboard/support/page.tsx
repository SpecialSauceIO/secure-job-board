import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import SupportCenterClient from '@/components/SupportCenterClient'
import { SUPPORT_FAQS } from '@/constants/faqs'
import {
  getOpsServiceClient,
  getUserOpsTickets,
  getActiveSystemStatusBanner,
  getMergedPublicSupportFaqs,
} from '@/lib/ops-bridge'
import {
  isActivePaidEmployerOrg,
  isPaidEmployerWorkspaceTier,
} from '@/lib/employer-billing'
import {
  getEmployerRoleMeta,
  resolveEffectiveEmployerRole,
  type EmployerAtsRole,
} from '@/lib/employer-rbac'
import {
  claimInvitedOrganizationSeatIfAny,
  resolveCandidateTierInfo,
  resolveEmployerTierInfo,
} from '@/app/dashboard/actions'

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

  const dbReader = getOpsServiceClient() || supabase
  const seatClaim = await claimInvitedOrganizationSeatIfAny(user.id, user.email)

  const [{ data: profile }, { data: member }, initialTickets, liveFaqs] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single(),
    dbReader
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
    getUserOpsTickets(user.id, user.email),
    getMergedPublicSupportFaqs(SUPPORT_FAQS),
  ])

  const userRole = (
    seatClaim.claimed || member?.organization_id
      ? 'employer'
      : profile?.role
  ) as 'candidate' | 'employer' | null
  const activeStatusBanner = await getActiveSystemStatusBanner(userRole)
  const userName = profile?.full_name || user.email?.split('@')[0] || 'You'

  const isProfileVerified =
    profile?.identity_verified === true ||
    String(profile?.identity_verified) === 'true' ||
    profile?.is_verified === true ||
    String(profile?.is_verified) === 'true'

  let isPaidSubscriber = false
  let isVerifiedAccount = isProfileVerified
  let workspaceSupportContext: {
    organizationId: string
    organizationName: string
    seatRole: EmployerAtsRole
    seatRoleLabel: string
  } | null = null

  if (userRole === 'employer' && member?.organization_id) {
    const { data: org } = await dbReader
      .from('organizations')
      .select('*')
      .eq('id', member.organization_id)
      .single()
    if (org) {
      const tInfo = await resolveEmployerTierInfo(org)
      const atsRole = resolveEffectiveEmployerRole({
        memberRole: (member as any)?.role,
        userEmail: user.email,
        orgDescription: org.description,
      })
      const seatRoleMeta = getEmployerRoleMeta(atsRole)

      let hasActivePaidRole = tInfo.paidRoleCycleCredits > 0
      if (!hasActivePaidRole && !isPaidEmployerWorkspaceTier(tInfo.tier)) {
        const { data: activeJobs } = await dbReader
          .from('jobs')
          .select('id, structured_requirements')
          .eq('organization_id', org.id)
          .eq('is_active', true)
          .limit(20)
        hasActivePaidRole = (activeJobs || []).some((j: any) => {
          const reqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
          const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
          return Boolean(meta.active_role_stripe_subscription_id && meta.practice_draft !== true)
        })
      }

      isPaidSubscriber = Boolean(
        isPaidEmployerWorkspaceTier(tInfo.tier) ||
          isActivePaidEmployerOrg(org) ||
          hasActivePaidRole
      )

      if (
        isPaidSubscriber ||
        Boolean(
          (org as any)?.verification_status === 'verified' ||
            (org as any)?.domain_verified === true ||
            ['active', 'verified_sandbox', 'founding_launch'].includes(
              String((org as any)?.subscription_status || '').toLowerCase()
            ) ||
            ['explorer', 'employer_base', 'starter', 'growth', 'enterprise'].includes(
              String((org as any)?.subscription_tier || '').toLowerCase()
            )
        )
      ) {
        isVerifiedAccount = true
      }

      workspaceSupportContext = {
        organizationId: String(org.id),
        organizationName: String(org.name || org.domain || 'Employer Workspace').trim(),
        seatRole: atsRole,
        seatRoleLabel: seatRoleMeta.label,
      }
    }
  } else if (userRole !== 'employer') {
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

  const isProfessionalFeedbackDesk = userRole !== 'employer' && !canUploadAttachments
  const rawTab = resolvedParams?.tab
  const initialTab: 'ticket' | 'guides' | 'kb' | 'security' =
    ((rawTab === 'ticket' || requestedTicketId) && canUploadAttachments) ||
    (isProfessionalFeedbackDesk &&
      (rawTab === 'ticket' || rawTab === 'support' || rawTab === 'blocker'))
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
        {canUploadAttachments && workspaceSupportContext && (
          <div
            data-workspace-support-badge="true"
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-300 shrink-0"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
            <span>
              2-Way Human Support · Covered by {workspaceSupportContext.organizationName} Workspace ({workspaceSupportContext.seatRoleLabel})
            </span>
          </div>
        )}
      </header>

      <SupportCenterClient
        faqs={liveFaqs}
        userRole={userRole}
        activeStatusBanner={activeStatusBanner}
        userName={userName}
        userEmail={user.email || ''}
        initialTab={initialTab}
        initialTickets={canUploadAttachments ? initialTickets : []}
        historicalTickets={!canUploadAttachments ? initialTickets : []}
        initialSelectedTicketId={canUploadAttachments ? requestedTicketId : undefined}
        canUploadAttachments={canUploadAttachments}
        isVerifiedAccount={isVerifiedAccount}
        isPaidSubscriber={isPaidSubscriber}
        workspaceSupportContext={workspaceSupportContext}
        initialCsatRating={
          requestedRate && requestedRate >= 1 && requestedRate <= 5
            ? requestedRate
            : undefined
        }
      />
    </div>
  )
}
