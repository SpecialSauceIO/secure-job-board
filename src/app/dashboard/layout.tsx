import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import DashboardNav from '@/components/DashboardNav'
import { getActiveSystemStatusBanner } from '@/lib/ops-bridge'
import { getInstitutionalBlocksForUser } from '@/lib/institutional-blocks'
import {
  resolveCandidateTierInfo,
  resolveEmployerTierInfo,
  claimInvitedOrganizationSeatIfAny,
} from '@/app/dashboard/actions'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // MASTER AUTH GATE: Block all unauthenticated access to any /dashboard/* route
  if (!user) {
    redirect('/login')
  }

  async function signOut() {
    'use server'
    const supabaseAction = await createClient()
    await supabaseAction.auth.signOut()
    redirect('/login')
  }

  const [seatClaim, initialProfileRes, initialMemberRes] = await Promise.all([
    claimInvitedOrganizationSeatIfAny(user.id, user.email),
    supabase
      .from('profiles')
      .select('role, identity_verified, is_verified')
      .eq('id', user.id)
      .single(),
    supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
  ])

  let profile = initialProfileRes.data
  let member = initialMemberRes.data
  if (seatClaim.claimed) {
    const [refreshedProfile, refreshedMember] = await Promise.all([
      supabase
        .from('profiles')
        .select('role, identity_verified, is_verified')
        .eq('id', user.id)
        .single(),
      supabase
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle(),
    ])
    profile = refreshedProfile.data
    member = refreshedMember.data
  }

  const role: 'candidate' | 'employer' | null =
    (profile?.role as 'candidate' | 'employer' | null) || null
  let tierLabel = ''
  const statusBannerPromise = getActiveSystemStatusBanner(role)
  const partnerBlocks = await getInstitutionalBlocksForUser({
    userId: user.id,
    userEmail: user.email,
  }).catch(() => [])
  const hasPartnerBlocks = partnerBlocks.length > 0
  const isPartnerOnly = hasPartnerBlocks && role !== 'employer' && role !== 'candidate'
  if (isPartnerOnly) {
    tierLabel = `Institutional Partner · ${partnerBlocks.length} ${partnerBlocks.length === 1 ? 'Seat Block' : 'Seat Blocks'}`
  }

  if (role === 'employer') {

    let orgData = null
    if (member?.organization_id) {
      const { data: org } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', member.organization_id)
        .single()
      orgData = org
    }

    const tInfo = await resolveEmployerTierInfo(orgData)
    const isEmpVerified = Boolean(((profile as any)?.identity_verified === true || (profile as any)?.is_verified === true) && ((orgData as any)?.verification_status === 'verified' || (orgData as any)?.domain_verified || tInfo.isFoundingLaunch || tInfo.tier !== 'free'))
      if (isEmpVerified === false && !hasPartnerBlocks) {
        redirect('/onboarding')
      }
    const shortTierMap = {
      enterprise: "Enterprise",
      growth: "Growth",
      starter: "Starter",
      free: tInfo.isFoundingLaunch
        ? "Founding Pass ($0/mo)"
        : isEmpVerified
        ? "Verification Pass ($0/mo)"
        : "Inactive",
    }
    const shortLabel = shortTierMap[tInfo.tier] || tInfo.label
    const seatText =
      tInfo.tier === "free"
        ? isEmpVerified
          ? "1 Admin Seat"
          : "Activate Membership"
        : tInfo.maxSeats >= 100
        ? "Unlimited Seats"
        : `${tInfo.maxSeats} ${tInfo.maxSeats === 1 ? "Seat" : "Seats"}`
    const empAllowance =
      tInfo.tier === "free"
        ? tInfo.isFoundingLaunch
          ? tInfo.foundingRoleConsumed
            ? `Free Role Used · ${seatText}`
            : `1 Free Role Ready · ${seatText}`
          : isEmpVerified
          ? `Practice Mode · ${seatText}`
          : "Activate Membership"
        : `${tInfo.totalCreditsRemaining} Invitations · ${seatText}`
    tierLabel = `${shortLabel} · ${empAllowance}`
  } else if (role === 'candidate') {
    const cInfo = await resolveCandidateTierInfo(user.id)
    const isCandVerified = Boolean((profile as any)?.identity_verified === true || (profile as any)?.is_verified === true)
      if (isCandVerified === false && !hasPartnerBlocks) {
        redirect('/onboarding')
      }
    tierLabel = cInfo.tier === "prestige" || cInfo.tier === "pro" ? "Prestige · Unlimited Protected Applications" : cInfo.tier === "professional" || cInfo.tier === "trial" ? `Professional · ${cInfo.freeAppsRemaining} of 15 Protected Applications` : cInfo.tier === "explorer" ? "Explorer ($0/mo) · 0 Monthly Applications · Verified Vault" : "Inactive · Activate Membership"
  }

  const initialStatusBanner = await statusBannerPromise

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Persistent Top Navigation Bar with Logo, Tagline, Security, Role Links & Proactive Incident Banner */}
      <DashboardNav
        role={role}
        userEmail={user.email || ''}
        tierLabel={tierLabel}
        hasPartnerBlocks={hasPartnerBlocks}
        isPartnerOnly={isPartnerOnly}
        initialStatusBanner={initialStatusBanner}
        signOutAction={signOut}
      />

      {/* Main Page Content */}
      <main className="flex-1 px-4 py-6 sm:p-6 md:p-8">{children}</main>

      {/* Subtle Dashboard Footer */}
      <footer className="border-t border-slate-300 bg-white py-5 px-6 sm:px-8 mt-auto w-full [overflow-anchor:none]">
          <div className="max-w-7xl w-full mx-auto flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4 text-xs font-medium text-slate-500">
            <div className="w-full xl:w-auto text-xs font-medium text-slate-500 text-left leading-tight space-y-1 shrink-0">
              <p className="whitespace-nowrap">5900 Balcones Dr #34619</p>
              <p className="whitespace-nowrap">Austin, TX 78731</p>
              <p className="whitespace-nowrap">
                <a
                  href="mailto:info@specialsauce.io"
                  className="text-slate-500 hover:text-slate-900 transition-colors underline-offset-4 hover:underline"
                >
                  info@specialsauce.io
                </a>
              </p>
            </div>
            <div className="min-w-0 flex flex-wrap items-center justify-start xl:justify-center gap-x-5 gap-y-2 text-left xl:text-center">
              <Link
                href="/dashboard/support"
                className="text-xs font-bold text-[#0077D4] dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors whitespace-nowrap"
              >
                Help Center &amp; Playbooks
              </Link>
              <Link
                href="/dashboard/support?tab=security"
                className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors whitespace-nowrap"
              >
                Data Security &amp; Stripe Vault
              </Link>
              <Link
                href="/terms"
                className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Terms of Service
              </Link>
              <Link
                href="/privacy"
                className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Privacy Policy
              </Link>
            </div>
            <p className="w-full xl:w-auto text-xs font-medium text-slate-500 text-left xl:text-right whitespace-nowrap shrink-0">
              © {new Date().getFullYear()} Special Sauce Solutions LLC. All rights reserved.
            </p>
          </div>
        </footer>
    </div>
  )
}
