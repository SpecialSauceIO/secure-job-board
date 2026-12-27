import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import GlossaryClient from '@/components/GlossaryClient'
import { SUPPORT_FAQS } from '@/constants/faqs'
import { getMergedPublicSupportFaqs } from '@/lib/ops-bridge'
import { resolveSupportEntitlementForUser } from '@/lib/support-entitlement'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Platform Glossary',
}

export default async function DashboardGlossaryPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const entitlement = await resolveSupportEntitlementForUser(user, {
    claimInvitedSeat: true,
  })

  const allowedFaqs = await getMergedPublicSupportFaqs(SUPPORT_FAQS, {
    includePaidEmployerAts: entitlement.includePaidEmployerAts,
    includeMemberGuides: true,
    viewerRole: entitlement.userRole,
  })

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] text-white">
      <GlossaryClient
        inDashboard={true}
        hasPaidEmployerAts={entitlement.includePaidEmployerAts}
        allowedFaqs={allowedFaqs.map((f) => ({
          id: f.id,
          question: f.question,
          category: f.category,
        }))}
      />
    </div>
  )
}
