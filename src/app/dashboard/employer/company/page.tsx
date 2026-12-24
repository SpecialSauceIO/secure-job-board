import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import Stripe from 'stripe'
import { createClient } from '@/utils/supabase/server'
import {
  getOrganizationSeats,
  resolveEmployerTierInfo,
  stripTierTag,
} from '@/app/dashboard/actions'
import { parseCompanyPortalConfig, isE2eTestArtifactTitle } from '@/lib/employer-ats'
import {
  EmployerAtsRole,
  extractRoleTeamAssignments,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import { normalizeIndustryVertical } from '@/constants/industries'
import EmployerCompanyPortalClient from '@/components/EmployerCompanyPortalClient'
import EmployerRestrictedAccessPanel from '@/components/EmployerRestrictedAccessPanel'

export const dynamic = 'force-dynamic'

function extractOrgVerificationMeta(rawDescription?: string | null) {
  const raw = rawDescription || ''
  const indMatch = raw.match(/\[IND:([^\]]+)\]/i)
  const sizeMatch = raw.match(/\[SIZE:([^\]]+)\]/i)
  const einMatch = raw.match(/\[EIN:([^\]]+)\]/i)
  const stateMatch = raw.match(/\[INC_STATE:([^\]]+)\]/i)
  const rdapMatch = raw.match(/\[RDAP:([^\]]+)\]/i)

  const cleanDescription = raw
    .replace(/\s*\[IND:[^\]]*\]/gi, '')
    .replace(/\s*\[SIZE:[^\]]*\]/gi, '')
    .replace(/\s*\[EIN:[^\]]*\]/gi, '')
    .replace(/\s*\[INC_STATE:[^\]]*\]/gi, '')
    .replace(/\s*\[RDAP:[^\]]*\]/gi, '')
    .replace(/\s*\[ATS_CFG:[A-Za-z0-9+/=]+\]/gi, '')
    .replace(/\s*\[EOR_CFG:[A-Za-z0-9+/=]+\]/gi, '')
    .replace(/\s*\[PORTAL_CFG:[A-Za-z0-9_-]+\]/gi, '')
    .replace(/\s*\[(VERIFY_PAID|CREDIT25_USED|FOUNDING_LAUNCH|FOUNDING_ROLE_USED)\]/gi, '')
    .replace(/\s*\[FOUNDING_ROLE_ID:[^\]]*\]/gi, '')
    .trim()

  return {
    industry_vertical: indMatch?.[1]
      ? normalizeIndustryVertical(indMatch[1].trim())
      : 'Technology, Software & SaaS',
    company_size: sizeMatch?.[1]?.trim() || 'Growth (50–250 Employees)',
    ein: einMatch?.[1]?.trim() || '',
    incorporation_state: stateMatch?.[1]?.trim() || '',
    rdap_status: rdapMatch?.[1]?.trim() || '',
    cleanDescription,
  }
}

export default async function EmployerCompanyPortalPage({
  searchParams,
}: {
  searchParams?: Promise<{ section?: string; verification?: string; session_id?: string }>
}) {
  const resolvedParams = searchParams ? await searchParams : {}
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  let { data: profile } = await supabase
    .from('profiles')
    .select('role, identity_verified, is_verified')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'employer') redirect('/dashboard')

  // Sync Stripe Identity if returning from verification checkout
  const isReturningFromStripe = Boolean(
    resolvedParams?.verification === 'pending' || resolvedParams?.session_id
  )
  const stripeKey =
    process.env.STRIPE_IDENTITY_SECRET_KEY || process.env.STRIPE_SECRET_KEY

  if (isReturningFromStripe && stripeKey) {
    try {
      const stripe = new Stripe(stripeKey, {
        apiVersion: '2026-09-30.endive' as any,
      })
      const isTestKey = stripeKey.includes('_test_')
      const isCompletedStatus = (status?: string) =>
        status === 'verified' || (isTestKey && status === 'processing')
      const belongsToCurrentUser = (s: any) =>
        s &&
        (s.metadata?.userId === user.id ||
          s.metadata?.user_id === user.id ||
          s.client_reference_id === user.id)

      const cookieStore = await cookies()
      const cookieSessionId =
        cookieStore.get('stripe_vs_id')?.value || resolvedParams?.session_id

      let matchedSession: any = null
      if (cookieSessionId) {
        try {
          const retrieved =
            await stripe.identity.verificationSessions.retrieve(cookieSessionId)
          if (belongsToCurrentUser(retrieved) && isCompletedStatus(retrieved.status)) {
            matchedSession = retrieved
          }
        } catch {}
      }
      if (!matchedSession) {
        try {
          const sessions = await stripe.identity.verificationSessions.list({ limit: 10 })
          matchedSession = sessions.data.find(
            (s) => belongsToCurrentUser(s) && isCompletedStatus(s.status)
          )
        } catch {}
      }
      if (matchedSession) {
        await supabase
          .from('profiles')
          .update({ identity_verified: true, is_verified: true })
          .eq('id', user.id)
        profile = { ...profile, identity_verified: true, is_verified: true }
      }
    } catch {}
  }

  const isAdminIdVerified = Boolean(
    profile?.identity_verified === true ||
      String(profile?.identity_verified) === 'true' ||
      profile?.is_verified === true ||
      String(profile?.is_verified) === 'true'
  )

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role, organizations(*)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  const org: any = member?.organization_id
    ? Array.isArray(member.organizations)
      ? member.organizations[0]
      : member.organizations
    : null

  const policyVault = member?.organization_id
    ? await readEmployerRbacPolicyVault(String(member.organization_id))
    : null
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any)?.role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: org?.description,
    policyVault,
  })
  const viewerAtsRole: EmployerAtsRole = seatAccess.legacyAtsRole
  if (!seatAccess.permissions.canViewCompanyAndTeam) {
    return (
      <EmployerRestrictedAccessPanel
        title="Company, Portal & Team Settings Restricted"
        description="Your current seat permissions do not include Company & Portal or Team Seats administration. Contact your Workspace Owner or Admin if you need access."
        roleLabel={seatAccess.baseRoleLabel}
      />
    )
  }

  const isOrgVerified = Boolean(
    org?.verification_status === 'verified' ||
      (org as any)?.domain_verified === true ||
      ['active', 'verified_sandbox', 'founding_launch'].includes(
        String(org?.subscription_status || '').toLowerCase()
      ) ||
      ['starter', 'growth', 'enterprise'].includes(
        String(org?.subscription_tier || '').toLowerCase()
      )
  )

  const verMeta = extractOrgVerificationMeta(org?.description)
  const strippedAllTags = await stripTierTag(org?.description)
  const { cleanDescription } = extractOrgVerificationMeta(strippedAllTags)
  const cleanOrgForForm = org
    ? {
        ...org,
        industry_vertical: org.industry_vertical || org.industry || verMeta.industry_vertical,
        company_size: org.company_size || verMeta.company_size,
        ein: verMeta.ein,
        incorporation_state: verMeta.incorporation_state,
        rdap_status: verMeta.rdap_status,
        description: cleanDescription,
      }
    : null

  const [tierInfo, seats, activeJobsRes] = await Promise.all([
    resolveEmployerTierInfo(org),
    getOrganizationSeats(),
    org?.id
      ? supabase
          .from('jobs')
          .select('id, title, is_active, structured_requirements')
          .eq('organization_id', org.id)
          .eq('is_active', true)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
  ])

  const activeRolesForMatrix = (activeJobsRes?.data || [])
    .filter((j: any) => {
      if (isE2eTestArtifactTitle(j.title)) return false
      const reqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
      const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      return meta.practice_draft !== true
    })
    .map((j: any) => {
      const assigned = extractRoleTeamAssignments(j.structured_requirements)
      return {
        id: String(j.id),
        title: String(j.title || 'Active Role'),
        assignedHiringManagers: assigned.hiringManagers,
        assignedInterviewers: assigned.interviewers,
      }
    })

  const initialConfig = parseCompanyPortalConfig(org || { id: user.id, name: 'Your Company' })
  const sectionParam = resolvedParams?.section
  const initialSection =
    sectionParam === 'portal' ||
    sectionParam === 'seats' ||
    sectionParam === 'verification' ||
    sectionParam === 'support'
      ? sectionParam
      : null

  return (
    <div className="max-w-5xl mx-auto py-3">
      <EmployerCompanyPortalClient
        organizationId={String(org?.id || member?.organization_id || '')}
        orgName={String(org?.name || org?.domain || 'Your Company')}
        domain={String(org?.domain || '')}
        logoUrl={org?.logo_url ? String(org.logo_url) : null}
        isOrgVerified={isOrgVerified}
        isDomainVerified={Boolean(isOrgVerified && org?.domain)}
        hasEntityVerified={Boolean(isOrgVerified || verMeta.ein)}
        isAdminIdVerified={isAdminIdVerified}
        einDisplay={verMeta.ein}
        incorporationState={verMeta.incorporation_state}
        tier={tierInfo.tier}
        tierLabel={tierInfo.label}
        maxSeats={tierInfo.maxSeats}
        initialConfig={initialConfig}
        initialSeats={seats}
        activeRolesForMatrix={activeRolesForMatrix}
        viewerAtsRole={viewerAtsRole}
        viewerCapabilities={seatAccess.capabilities}
        initialRbacVault={policyVault || undefined}
        userEmail={user.email || ''}
        cleanOrgForVerificationForm={cleanOrgForForm}
        initialSection={initialSection}
      />
    </div>
  )
}
