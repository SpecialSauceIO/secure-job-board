import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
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

export interface SupportWorkspaceContext {
  organizationId: string
  organizationName: string
  seatRole: EmployerAtsRole
  seatRoleLabel: string
}

export interface SupportEntitlementResult {
  userId: string
  userEmail: string
  userName: string
  userRole: 'candidate' | 'employer' | null
  profile: any
  org: any | null
  employerTierInfo: Awaited<ReturnType<typeof resolveEmployerTierInfo>> | null
  candidateTierInfo: Awaited<ReturnType<typeof resolveCandidateTierInfo>> | null
  isPaidSubscriber: boolean
  isVerifiedAccount: boolean
  canUploadAttachments: boolean
  includePaidEmployerAts: boolean
  workspaceSupportContext: SupportWorkspaceContext | null
}

export async function resolveSupportEntitlementForUser(
  user: { id: string; email?: string | null },
  options?: { claimInvitedSeat?: boolean }
): Promise<SupportEntitlementResult> {
  const supabase = await createClient()
  const dbReader = getOpsServiceClient() || supabase

  const seatClaim = options?.claimInvitedSeat
    ? await claimInvitedOrganizationSeatIfAny(user.id, user.email)
    : { claimed: false }

  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    dbReader
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
  ])

  const userRole = (
    seatClaim.claimed || member?.organization_id
      ? 'employer'
      : profile?.role
  ) as 'candidate' | 'employer' | null

  const userName = profile?.full_name || user.email?.split('@')[0] || 'You'

  const isProfileVerified =
    profile?.identity_verified === true ||
    String(profile?.identity_verified) === 'true' ||
    profile?.is_verified === true ||
    String(profile?.is_verified) === 'true'

  let isPaidSubscriber = false
  let isVerifiedAccount = isProfileVerified
  let workspaceSupportContext: SupportWorkspaceContext | null = null
  let org: any | null = null
  let employerTierInfo: Awaited<ReturnType<typeof resolveEmployerTierInfo>> | null = null
  let candidateTierInfo: Awaited<ReturnType<typeof resolveCandidateTierInfo>> | null = null

  if (userRole === 'employer' && member?.organization_id) {
    const { data: orgRow } = await dbReader
      .from('organizations')
      .select('*')
      .eq('id', member.organization_id)
      .maybeSingle()

    if (orgRow) {
      org = orgRow
      const tInfo = await resolveEmployerTierInfo(orgRow)
      employerTierInfo = tInfo
      const atsRole = resolveEffectiveEmployerRole({
        memberRole: (member as any)?.role,
        userEmail: user.email,
        orgDescription: orgRow.description,
      })
      const seatRoleMeta = getEmployerRoleMeta(atsRole)

      let hasActivePaidRole = tInfo.paidRoleCycleCredits > 0
      if (!hasActivePaidRole && !isPaidEmployerWorkspaceTier(tInfo.tier)) {
        const { data: activeJobs } = await dbReader
          .from('jobs')
          .select('id, structured_requirements')
          .eq('organization_id', orgRow.id)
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
          isActivePaidEmployerOrg(orgRow) ||
          hasActivePaidRole
      )

      if (
        isPaidSubscriber ||
        Boolean(
          (orgRow as any)?.verification_status === 'verified' ||
            (orgRow as any)?.domain_verified === true ||
            ['active', 'verified_sandbox', 'founding_launch'].includes(
              String((orgRow as any)?.subscription_status || '').toLowerCase()
            ) ||
            ['explorer', 'employer_base', 'starter', 'growth', 'enterprise'].includes(
              String((orgRow as any)?.subscription_tier || '').toLowerCase()
            )
        )
      ) {
        isVerifiedAccount = true
      }

      workspaceSupportContext = {
        organizationId: String(orgRow.id),
        organizationName: String(orgRow.name || orgRow.domain || 'Employer Workspace').trim(),
        seatRole: atsRole,
        seatRoleLabel: seatRoleMeta.label,
      }
    }
  } else if (userRole !== 'employer') {
    const cInfo = await resolveCandidateTierInfo(user.id)
    candidateTierInfo = cInfo
    isPaidSubscriber =
      cInfo.tier === 'professional' ||
      cInfo.tier === 'prestige' ||
      cInfo.tier === 'pro'
  }

  const canUploadAttachments = Boolean(isPaidSubscriber && isVerifiedAccount)
  const includePaidEmployerAts = Boolean(
    userRole === 'employer' && isPaidSubscriber && isVerifiedAccount
  )

  return {
    userId: user.id,
    userEmail: user.email || '',
    userName,
    userRole,
    profile,
    org,
    employerTierInfo,
    candidateTierInfo,
    isPaidSubscriber,
    isVerifiedAccount,
    canUploadAttachments,
    includePaidEmployerAts,
    workspaceSupportContext,
  }
}
