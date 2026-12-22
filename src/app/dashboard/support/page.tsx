import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import SupportCenterClient from '@/components/SupportCenterClient'
import { SUPPORT_FAQS } from '@/constants/faqs'
import {
  getUserOpsTickets,
  getActiveSystemStatusBanner,
  getMergedPublicSupportFaqs,
} from '@/lib/ops-bridge'
import { resolveSupportEntitlementForUser } from '@/lib/support-entitlement'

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

  const entitlement = await resolveSupportEntitlementForUser(user, {
    claimInvitedSeat: true,
  })

  const [initialTickets, liveFaqs, activeStatusBanner] = await Promise.all([
    getUserOpsTickets(user.id, user.email),
    getMergedPublicSupportFaqs(SUPPORT_FAQS, {
      includePaidEmployerAts: entitlement.includePaidEmployerAts,
    }),
    getActiveSystemStatusBanner(entitlement.userRole),
  ])

  const {
    userRole,
    userName,
    isPaidSubscriber,
    isVerifiedAccount,
    canUploadAttachments,
    workspaceSupportContext,
  } = entitlement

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
            Search the Knowledge Base, review our Security &amp; Stripe protection architecture, or manage your live support tickets.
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
