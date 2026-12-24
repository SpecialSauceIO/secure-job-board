import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Manrope, JetBrains_Mono } from 'next/font/google'
import DashboardNav from '@/components/DashboardNav'
import SecureChatDock from '@/components/SecureChatDock'

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-manrope',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})
import { getActiveSystemStatusBanner } from '@/lib/ops-bridge'
import { isPaidEmployerWorkspaceTier } from '@/lib/employer-billing'
import {
  EmployerAtsRole,
  EmployerSeatCapabilities,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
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
      .select('organization_id, role')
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
        .select('organization_id, role')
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
  let isEmployerPracticeMode = false
  let employerAtsRole: EmployerAtsRole = 'admin'
  let employerCapabilities: EmployerSeatCapabilities | undefined = undefined
  let employerRoleLabel: string | undefined = undefined
  const statusBannerPromise = getActiveSystemStatusBanner(role)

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

    const policyVault = member?.organization_id
      ? await readEmployerRbacPolicyVault(String(member.organization_id))
      : null
    const seatAccess = resolveEmployerSeatAccess({
      memberRole: (member as any)?.role,
      userId: user.id,
      userEmail: user.email,
      orgDescription: orgData?.description,
      policyVault,
    })
    employerAtsRole = seatAccess.legacyAtsRole
    employerCapabilities = seatAccess.capabilities
    employerRoleLabel = seatAccess.baseRoleLabel

    const tInfo = await resolveEmployerTierInfo(orgData)
    const isPaidEmpWorkspace = isPaidEmployerWorkspaceTier(tInfo.tier)
    isEmployerPracticeMode = !isPaidEmpWorkspace
    const shortTierMap: Record<string, string> = {
      employer_base: "Employer Workspace ($99/mo)",
      enterprise: "Employer Workspace ($99/mo)",
      growth: "Employer Workspace ($99/mo)",
      starter: "Employer Workspace ($99/mo)",
      free: "Free Workspace Test-Drive ($0/mo)",
    }
    const shortLabel = shortTierMap[tInfo.tier] || "Free Workspace Test-Drive ($0/mo)"
    const seatText = isPaidEmpWorkspace ? "Unlimited Seats ($0/user)" : "1 Admin Seat"
    const empAllowance = isPaidEmpWorkspace
      ? `${seatText} · +$149/Active Role`
      : `Sample Workspace · ${seatText}`
    tierLabel = `${shortLabel} · ${empAllowance}`
  } else if (role === 'candidate') {
    const cInfo = await resolveCandidateTierInfo(user.id)
    const isCandVerified = Boolean((profile as any)?.identity_verified === true || (profile as any)?.is_verified === true)
      if (isCandVerified === false) {
        redirect('/onboarding')
      }
    tierLabel = (isCandVerified || cInfo.canApply) ? "Verified Professional · $0/mo Free for Life" : "Unverified · Complete $5 ID Check"
  }

  const initialStatusBanner = await statusBannerPromise

  return (
    <div
      id="ss-internal-workspace-root"
      suppressHydrationWarning
      className={`${manrope.variable} ${jetbrainsMono.variable} ss-internal-ui min-h-screen bg-[#020617] text-slate-100 flex flex-col`}
    >
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){try{var el=document.getElementById('ss-internal-workspace-root');if(!el)return;el.removeAttribute('data-ss-text');localStorage.removeItem('ss_internal_text_scale');if(localStorage.getItem('ss_internal_theme')==='light-slate'){el.setAttribute('data-ss-theme','light-slate');}}catch(e){}})();`,
        }}
      />
      {/* Persistent Top Navigation Bar with Logo, Tagline, Security, Role Links & Proactive Incident Banner */}
      <DashboardNav
        role={role}
        employerAtsRole={role === 'employer' ? employerAtsRole : undefined}
        employerCapabilities={role === 'employer' ? employerCapabilities : undefined}
        employerRoleLabel={role === 'employer' ? employerRoleLabel : undefined}
        userEmail={user.email || ''}
        tierLabel={tierLabel}
        initialStatusBanner={initialStatusBanner}
        signOutAction={signOut}
      />

      {/* Subtle Top Interactive Practice Mode Banner for Unpaid Employer Orgs */}
      {isEmployerPracticeMode && (
        <div
          data-practice-mode-banner="true"
          className="w-full border-b border-slate-800 bg-[#0b1220] px-4 sm:px-6 md:px-8 py-3 ss-rail-amber"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-slate-300">
              <span className="ss-pill-amber shrink-0">
                Practice Sample
              </span>
              <span>
                <strong className="text-slate-100 font-semibold">Free Workspace Test-Drive ($0)</strong> — Exploring pre-filled sample hiring data. Your own portal settings and up to 5 role drafts save automatically.
              </span>
            </div>
            <Link
              href="/dashboard/employer/membership"
              className="shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition"
            >
              Activate Live Workspace ($99/mo)
            </Link>
          </div>
        </div>
      )}

      {/* Main Page Content */}
      <main className="flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-7 md:px-8 md:pt-8">{children}</main>

      {/* Drawer-Aware Floating Secure Chat Dock */}
      {(role === 'employer' || role === 'candidate') && (
        <SecureChatDock role={role} />
      )}

      {/* Subtle Dashboard Footer */}
      <footer className="border-t border-slate-800 bg-[#0b1220] py-5 px-6 sm:px-8 mt-auto w-full [overflow-anchor:none]">
          <div className="max-w-7xl w-full mx-auto flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4 text-[13px] font-medium text-slate-400">
            <div className="w-full xl:w-auto text-[13px] font-medium text-slate-400 text-left leading-relaxed space-y-0.5 shrink-0">
              <p className="whitespace-nowrap">5900 Balcones Dr #34619</p>
              <p className="whitespace-nowrap">Austin, TX 78731</p>
              <p className="whitespace-nowrap">
                <a
                  href="mailto:info@specialsauce.io"
                  className="text-slate-400 hover:text-slate-100 transition-colors underline-offset-4 hover:underline"
                >
                  info@specialsauce.io
                </a>
              </p>
            </div>
            <div className="min-w-0 flex flex-wrap items-center justify-start xl:justify-center gap-x-6 gap-y-2 text-left xl:text-center">
              <Link
                href="/dashboard/support"
                className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 transition-colors whitespace-nowrap"
              >
                Help Center &amp; Playbooks
              </Link>
              <Link
                href="/dashboard/support?tab=security"
                className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
              >
                Data Security &amp; Stripe Vault
              </Link>
              <Link
                href="/terms"
                className="text-[13px] font-medium text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                Terms of Service
              </Link>
              <Link
                href="/privacy"
                className="text-[13px] font-medium text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                Privacy Policy
              </Link>
            </div>
            <p className="w-full xl:w-auto text-[13px] font-medium text-slate-400 text-left xl:text-right whitespace-nowrap shrink-0">
              © {new Date().getFullYear()} Special Sauce Solutions LLC. All rights reserved.
            </p>
          </div>
        </footer>
    </div>
  )
}
