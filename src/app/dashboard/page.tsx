import CalibrationOpsCard from "@/components/CalibrationOpsCard"
import DashboardAnalyticsReport, { AnalyticsRecordItem } from '@/components/DashboardAnalyticsReport'
import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import Link from 'next/link'
import Stripe from 'stripe'
import { CandidateJobFeed } from '@/components/CandidateJobFeed'
import DashboardLiveSync from '@/components/DashboardLiveSync'
import ReputationBadgeCase, {
  RankAndFounderPill,
} from '@/components/ReputationBadgeCase'
import {
  calculateCandidateGamification,
  calculateEmployerGamification,
} from '@/constants/gamification'
import { sumActiveRoleSlots } from '@/constants/availability'
import { getPublicRoleCheckDisplay } from '@/lib/employer-billing'
import {
  claimInvitedOrganizationSeatIfAny,
  setRole,
  resolveEmployerTierInfo,
} from '@/app/dashboard/actions'
import VerifyButton from './VerifyButton'
import EmployerOverviewClient, {
  OverviewAnalyticsData,
  OverviewRecentActivityItem,
} from '@/components/EmployerOverviewClient'
import ProfessionalDirectoryControlsCard from '@/components/ProfessionalDirectoryControlsCard'
import ProfessionalInterviewSlotCard from '@/components/ProfessionalInterviewSlotCard'
import { GlossaryTerm } from '@/components/GlossaryTerm'
import {
  ATS_PIPELINE_STAGES,
  isE2eTestArtifactTitle,
  parseCompanyPortalConfig,
  resolveAtsStageForApplication,
} from '@/lib/employer-ats'
import {
  extractRoleBridgeJobMeta,
  isMirroredRoleFresh,
  extractProfessionalBridgeMeta,
  isProfessionalAvailabilityFresh,
  listEmployerTalentShieldLinks,
} from '@/lib/inbound-shield'
import { extractProfessionalDirectoryVisibility } from '@/lib/ecosystem-scope'
import {
  evaluateStripeSessionLegalNameMatch,
  mergeLegalNameMatchIntoStructuredSkills,
} from '@/lib/legal-name-match'

export const dynamic = 'force-dynamic'

function extractBookmarkCounts(profile: any): {
  savedJobsCount: number
  savedCandidatesCount: number
  savedJobIds: string[]
} {
  const rawSkills = Array.isArray(profile?.structured_skills)
    ? profile.structured_skills
    : []
  const prefMeta = rawSkills.find(
    (item: any) => item && item._ss_pref_meta === true
  )
  const savedJobIds = Array.isArray(prefMeta?.saved_job_ids)
    ? prefMeta.saved_job_ids.map(String)
    : []
  const savedCandidateIds = Array.isArray(prefMeta?.saved_candidate_ids)
    ? prefMeta.saved_candidate_ids.map(String)
    : []

  return {
    savedJobsCount: savedJobIds.length,
    savedCandidatesCount: savedCandidateIds.length,
    savedJobIds,
  }
}

function hasUnreadThreadMessage(
  app: any,
  viewerRole: 'employer' | 'candidate'
): boolean {
  const matchData = app?.match_data || {}
  const messages = Array.isArray(matchData.messages) ? matchData.messages : []
  if (messages.length === 0) return false

  const lastMsg = messages[messages.length - 1]
  if (!lastMsg || lastMsg.sender_role === viewerRole) return false

  const readKey =
    viewerRole === 'candidate'
      ? 'candidate_last_read_at'
      : 'employer_last_read_at'
  const lastReadIso = matchData[readKey]
  if (!lastReadIso) return true

  return (
    new Date(lastMsg.created_at).getTime() > new Date(lastReadIso).getTime()
  )
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ verification?: string; session_id?: string }>
}) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const resolvedParams = searchParams ? await searchParams : {}
  const isReturningFromStripe = Boolean(
    resolvedParams?.verification === 'pending' || resolvedParams?.session_id
  )
  let stripeIdentityReturnState: 'verified' | 'processing' | 'requires_input' | null = null

  await claimInvitedOrganizationSeatIfAny(user.id, user.email)

  let { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  // ============================================================================
  // AUTOMATIC STRIPE IDENTITY SYNC
  // ============================================================================
  const stripeKey =
    process.env.STRIPE_IDENTITY_SECRET_KEY || process.env.STRIPE_SECRET_KEY

  if ((profile?.role === 'candidate' || profile?.role === 'employer') && isReturningFromStripe && stripeKey) {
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

      let matchedSession: any = null

      const cookieStore = await cookies()
      const cookieSessionId =
        cookieStore.get('stripe_vs_id')?.value || resolvedParams?.session_id

      if (cookieSessionId) {
        try {
          const retrieved =
            await stripe.identity.verificationSessions.retrieve(cookieSessionId)
          if (
            belongsToCurrentUser(retrieved) &&
            isCompletedStatus(retrieved.status)
          ) {
            matchedSession = retrieved
          }
        } catch (retrieveErr: any) {
          console.warn(
            '[STRIPE IDENTITY SYNC] Retrieve by cookie ID warning:',
            retrieveErr.message
          )
        }
      }

      if (!matchedSession) {
        try {
          const sessions = await stripe.identity.verificationSessions.list({
            limit: 10,
          })
          matchedSession = sessions.data.find(
            (s) => belongsToCurrentUser(s) && isCompletedStatus(s.status)
          )
        } catch (listErr: any) {
          console.warn(
            '[STRIPE IDENTITY SYNC] List sessions warning:',
            listErr.message
          )
        }
      }

      if (matchedSession) {
        stripeIdentityReturnState = 'verified'
        let nextStructuredSkills: any[] | null = null
        if (profile?.role !== 'employer' && matchedSession.status === 'verified') {
          const submittedFullName =
            profile?.full_name ||
            (user.user_metadata?.full_name as string | undefined) ||
            (user.user_metadata?.name as string | undefined) ||
            null
          const nameMatch = await evaluateStripeSessionLegalNameMatch(
            stripe,
            matchedSession.id,
            submittedFullName
          )
          nextStructuredSkills = mergeLegalNameMatchIntoStructuredSkills(
            profile?.structured_skills,
            nameMatch.status
          )
        }
        await supabase
          .from('profiles')
          .update(
            profile?.role === 'employer'
              ? { identity_verified: true, is_verified: true }
              : {
                  identity_verified: true,
                  is_verified: true,
                  is_discoverable: true,
                  ...(nextStructuredSkills ? { structured_skills: nextStructuredSkills } : {}),
                }
          )
          .eq('id', user.id)

        profile = {
          ...profile,
          identity_verified: true,
          is_verified: true,
          is_discoverable: true,
          ...(nextStructuredSkills ? { structured_skills: nextStructuredSkills } : {}),
        }
      } else {
        stripeIdentityReturnState = 'processing'
      }
    } catch (err: any) {
      console.warn('[STRIPE IDENTITY SYNC] Error:', err.message || err)
    }
  }

  // ============================================================================
  // ROLE SELECTION INTERCEPTOR
  // ============================================================================
  if (!profile?.role) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-2 sm:p-6">
        <div className="max-w-4xl w-full bg-[#0b1220] rounded-xl border border-slate-800 overflow-hidden">
          <div className="p-6 sm:p-10 text-center bg-[#0f172a] border-b border-slate-800 text-white">
            <span className="ss-pill-emerald mb-3">
              The World&apos;s First Secured Workforce Ecosystem™
            </span>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-semibold mb-3 tracking-tight">
              Welcome to Special Sauce
            </h1>
            <p className="text-slate-400 text-[15px] leading-relaxed max-w-2xl mx-auto">
              Select your account type below to launch your workspace.
            </p>
          </div>

          <div className="p-5 sm:p-8 bg-[#0b1220]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form action={setRole} className="contents">
                <button
                  type="submit"
                  name="role"
                  value="candidate"
                  className="group relative p-5 sm:p-7 border border-slate-800 ss-rail-sky bg-[#0f172a] rounded-xl hover:border-sky-500/60 transition-colors text-left cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="w-11 h-11 bg-sky-500/[0.12] text-sky-400 rounded-lg flex items-center justify-center mb-5">
                      <svg
                        className="w-6 h-6"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        ></path>
                      </svg>
                    </div>
                    <h3 className="text-lg font-semibold text-white mb-2">
                      I&apos;m a Professional
                    </h3>
                    <p className="text-[15px] text-slate-400 leading-relaxed">
                      Build your private skill profile, check your TrueFit Score™, and connect with verified employers.
                    </p>
                  </div>
                  <div className="mt-5 text-[13px] font-semibold text-sky-400">
                    Launch Professional Workspace →
                  </div>
                </button>

                <button
                  type="submit"
                  name="role"
                  value="employer"
                  className="group relative p-5 sm:p-7 border border-slate-800 ss-rail-emerald bg-[#0f172a] rounded-xl hover:border-emerald-500/60 transition-colors text-left cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="w-11 h-11 bg-emerald-500/[0.12] text-emerald-400 rounded-lg flex items-center justify-center mb-5">
                      <svg
                        className="w-6 h-6"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                        ></path>
                      </svg>
                    </div>
                    <h3 className="text-lg font-semibold text-white mb-2">
                      I&apos;m an Employer
                    </h3>
                    <p className="text-[15px] text-slate-400 leading-relaxed">
                      Verify your organization, post Protected Roles with upfront pay, and invite matched professionals.
                    </p>
                  </div>
                  <div className="mt-5 text-[13px] font-semibold text-emerald-400">
                    Launch Employer Workspace →
                  </div>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const viewerEmailLower = (user?.email || '').toLowerCase().trim()
  const isFounderAdminViewer =
    Boolean(viewerEmailLower) &&
    (viewerEmailLower === 'sbriley79.ph@gmail.com' ||
      (viewerEmailLower.endsWith('@specialsauce.io') &&
        !viewerEmailLower.includes('.demo@')))

  const cookieStoreForA11y = await cookies()
  const a11yColorTiles = cookieStoreForA11y.get('ss_a11y_color_tiles')?.value === '1'

  const { savedJobsCount, savedCandidatesCount, savedJobIds } = extractBookmarkCounts(profile)

  // ============================================================================
  // EMPLOYER DASHBOARD (ATS WAVE 1 — OPERATIONAL OVERVIEW)
  // ============================================================================
  if (profile?.role === 'employer') {
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    let orgData: any = null
    if (member?.organization_id) {
      const { data: fetchedOrg } = await supabase
        .from('organizations')
        .select('*')
        .eq('id', member.organization_id)
        .single()
      orgData = fetchedOrg
    }

    const isOrgVerified = Boolean(
      orgData?.verification_status === 'verified' ||
        (orgData as any)?.domain_verified === true ||
        ['active', 'verified_sandbox', 'founding_launch'].includes(
          String(orgData?.subscription_status || '').toLowerCase()
        ) ||
        ['explorer', 'starter', 'growth', 'enterprise'].includes(
          String(orgData?.subscription_tier || '').toLowerCase()
        )
    )
    const connectionCredits = orgData?.connection_credits ?? 0
    const tierInfo = await resolveEmployerTierInfo(orgData)
    const portalCfg = parseCompanyPortalConfig(orgData || { id: user.id, name: 'Your Company' })

    let orgAppsList: any[] = []
    let orgJobsList: any[] = []
    let noiseFilteredCount = 0

    if (member?.organization_id) {
      const [{ data: allApps }, { data: fetchedOrgJobs }, shieldLinks] = await Promise.all([
        supabase
          .from('applications')
          .select(
            `
            id,
            job_id,
            candidate_id,
            status,
            is_revealed,
            initiated_by,
            match_score,
            match_data,
            created_at,
            jobs!inner (
              id,
              title,
              organization_id
            ),
            profiles:candidate_id (
              full_name,
              structured_skills
            )
          `
          )
          .eq('jobs.organization_id', member.organization_id)
          .order('created_at', { ascending: false }),
        supabase
          .from('jobs')
          .select('id, title, work_model, is_active, salary_min, salary_max, created_at, structured_requirements')
          .eq('organization_id', member.organization_id)
          .order('created_at', { ascending: false }),
        listEmployerTalentShieldLinks(String(member.organization_id)).catch(() => []),
      ])

      orgAppsList = allApps || []
      orgJobsList = fetchedOrgJobs || []
      noiseFilteredCount = (shieldLinks || []).reduce(
        (sum, link) => sum + Number(link.below_threshold_attempts || 0),
        0
      )
    }

    const pipelineApps = orgAppsList.filter((app: any) => {
      if (app.initiated_by !== 'employer') return true
      const st = String(app.status || '').toLowerCase()
      return (
        app.is_revealed === true ||
        st === 'accepted' ||
        st === 'shortlisted' ||
        st === 'interviewing' ||
        st === 'offer' ||
        st === 'hired'
      )
    })

    const stageCounts = {
      verified_shortlist: 0,
      interviewing: 0,
      offer: 0,
      hired: 0,
      archived: 0,
    }
    const trueFitBuckets = { high: 0, strong: 0, floor: 0 }
    let inboundPortalCount = 0
    let outboundDirectoryCount = 0
    let legalNameMatchCount = 0

    for (const app of pipelineApps) {
      const stage = resolveAtsStageForApplication(app)
      stageCounts[stage] = (stageCounts[stage] || 0) + 1

      const md = app.match_data && typeof app.match_data === 'object' ? app.match_data : {}
      const score = Math.round(Number(app.match_score ?? md.overall_score ?? 0))
      if (score >= 80) trueFitBuckets.high++
      else if (score >= 60) trueFitBuckets.strong++
      else trueFitBuckets.floor++

      if (app.initiated_by === 'employer') outboundDirectoryCount++
      else inboundPortalCount++

      const profObj = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
      const proMeta = extractProfessionalBridgeMeta(profObj?.structured_skills)
      const legalStatus = md.legal_name_match_status || proMeta.legal_name_match_status
      if (legalStatus === 'exact_match' || legalStatus === 'variant_or_last_name_match') {
        legalNameMatchCount++
      }
    }

    const recentActivity: OverviewRecentActivityItem[] = [...pipelineApps]
      .sort((a, b) => {
        const aIso = a?.match_data?._ss_meta?.ats_stage_updated_at || a?.created_at || ''
        const bIso = b?.match_data?._ss_meta?.ats_stage_updated_at || b?.created_at || ''
        return new Date(bIso).getTime() - new Date(aIso).getTime()
      })
      .slice(0, 5)
      .map((app: any) => {
        const jobObj = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs
        const profObj = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
        const md = app.match_data && typeof app.match_data === 'object' ? app.match_data : {}
        const stage = resolveAtsStageForApplication(app)
        const stageLabel =
          ATS_PIPELINE_STAGES.find((s) => s.id === stage)?.label || 'Verified Shortlist'
        const refId =
          md.reference_id || `SS-${String(app.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`
        const isRevealed = Boolean(
          app.is_revealed === true ||
            md.direct_bridge_release === true ||
            md.candidate_vault_released === true
        )
        return {
          id: String(app.id),
          jobId: String(app.job_id),
          jobTitle: String(jobObj?.title || 'Open Role'),
          displayName: isRevealed
            ? String(profObj?.full_name || 'Verified Professional')
            : `Verified Professional ${refId}`,
          matchScore: Math.round(Number(app.match_score ?? md.overall_score ?? 0)),
          stage,
          stageLabel,
          updatedAtIso: String(
            md._ss_meta?.ats_stage_updated_at || app.created_at || new Date().toISOString()
          ),
        }
      })

    const appsByJobId: Record<string, any[]> = {}
    for (const app of orgAppsList) {
      const jid = String(app?.job_id || '')
      if (!jid) continue
      if (!appsByJobId[jid]) appsByJobId[jid] = []
      appsByJobId[jid].push(app)
    }

    const activeJobsCount = sumActiveRoleSlots(orgJobsList, appsByJobId)
    const totalRoleSlotCapacity =
      Math.max(activeJobsCount, tierInfo.maxActiveJobs) + tierInfo.rolePasses.totalPasses

    let sponsoredUsedTotal = 0
    let sponsoredCapTotal = 0
    let sponsoredRemainingTotal = 0
    let lowBalanceRolesCount = 0
    let depletedRolesCount = 0
    for (const job of orgJobsList) {
      if (job.is_active !== true || isE2eTestArtifactTitle(job.title)) continue
      const displayBudget = getPublicRoleCheckDisplay(job)
      sponsoredUsedTotal += displayBudget.displayedUsed
      sponsoredCapTotal += displayBudget.totalAllocated
      sponsoredRemainingTotal += displayBudget.displayedRemaining
      if (displayBudget.isDisplayedDepleted) depletedRolesCount += 1
      else if (displayBudget.isLowBalance) lowBalanceRolesCount += 1
    }

    const verifiedPipelineTotal = pipelineApps.length
    const totalFrontDoorTraffic = verifiedPipelineTotal + noiseFilteredCount
    const estimatedHoursSaved =
      Math.round(((noiseFilteredCount * 15 + verifiedPipelineTotal * 10) / 60) * 10) / 10

    const analytics: OverviewAnalyticsData = {
      totalFrontDoorTraffic,
      noiseFilteredCount,
      estimatedHoursSaved,
      stageCounts,
      trueFitBuckets,
      channelBreakdown: {
        inboundPortalCount,
        outboundDirectoryCount,
        verifiedTotalCount: verifiedPipelineTotal,
        legalNameMatchCount,
      },
      recentActivity,
    }

    const companyDisplayName = orgData?.name || orgData?.domain || 'Set Up Your Company'

    return (
      <div className="max-w-6xl mx-auto py-3 space-y-6">
        <DashboardLiveSync />
        <EmployerOverviewClient
          companyName={companyDisplayName}
          portalSlug={portalCfg.slug}
          isOrgVerified={isOrgVerified}
          domain={String(orgData?.domain || '')}
          tierLabel={tierInfo.label}
          activeRolesCount={activeJobsCount}
          maxRolesCapacity={totalRoleSlotCapacity}
          connectionCredits={connectionCredits}
          sponsoredUsedTotal={sponsoredUsedTotal}
          sponsoredCapTotal={sponsoredCapTotal}
          sponsoredRemainingTotal={sponsoredRemainingTotal}
          lowBalanceRolesCount={lowBalanceRolesCount}
          depletedRolesCount={depletedRolesCount}
          analytics={analytics}
        />
        {isFounderAdminViewer && <CalibrationOpsCard />}
      </div>
    )
  }

  // ============================================================================
  // PROFESSIONAL VIEW
  // ============================================================================
  const isVerified = Boolean(
      profile?.identity_verified === true ||
        String(profile?.identity_verified) === 'true' ||
        profile?.is_verified === true ||
        String(profile?.is_verified) === 'true' ||
        (Array.isArray(profile?.structured_skills) && profile.structured_skills.some((s: any) => s && typeof s === "object" && (s.verifiedExplorerPaid === true || ["explorer", "professional", "prestige", "pro"].includes(String(s.plan || "").toLowerCase()) || s._ss_meta?.verifiedExplorerPaid === true || ["explorer", "professional", "prestige", "pro"].includes(String(s._ss_meta?.plan || "").toLowerCase())))) || ["explorer", "professional", "prestige", "pro"].includes(String((profile as any)?.subscription_tier || "").toLowerCase())
    )

  const { data: allCandidateApps } = await supabase
    .from('applications')
    .select(
      'id, job_id, status, is_revealed, initiated_by, match_score, match_data'
    )
    .eq('candidate_id', user.id)

  const candidateRecords = allCandidateApps || []
  const outboundCandidateApps = candidateRecords.filter(
    (a) => a.initiated_by !== 'employer'
  )
  const inboundEmployerPitches = candidateRecords.filter(
    (a) => a.initiated_by === 'employer'
  )

  const applicationCount = outboundCandidateApps.length
  const unlockedOutboundAppsCount = outboundCandidateApps.filter(
    (a) => a.status === 'accepted' || a.status === 'shortlisted' || a.is_revealed === true
  ).length
  const archivedOutboundAppsCount = outboundCandidateApps.filter(
    (a) => a.status === 'rejected' || a.status === 'declined'
  ).length
  const pendingRequestsCount = inboundEmployerPitches.filter(
    (a) => a.status === 'pending' && !a.is_revealed
  ).length

  const unreadOutboundMsgsCount = outboundCandidateApps.filter((a) =>
    hasUnreadThreadMessage(a, 'candidate')
  ).length
  const unreadPitchMsgsCount = inboundEmployerPitches.filter((a) =>
    hasUnreadThreadMessage(a, 'candidate')
  ).length

  const candidateGamification = calculateCandidateGamification(
    profile,
    candidateRecords
  )

  const candidateAnalyticsRecords: AnalyticsRecordItem[] = candidateRecords.map((app: any) => {
    const stage2Released = Boolean(app.match_data?.stage_2_released || app.match_data?.contact_released)
    const stage1Unlocked = Boolean(app.is_revealed || app.status === 'accepted' || app.status === 'shortlisted')
    return {
      id: String(app.id),
      referenceId: app.match_data?.reference_id || `#${String(app.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
      roleTitle: app.match_data?.job_title || app.match_data?.employer_org_name || `Role #${String(app.job_id || app.id).slice(0, 6).toUpperCase()}`,
      channel: app.initiated_by === 'employer' ? 'Employer Invitation' : 'My Application',
      counterpartyId: app.match_data?.employer_org_domain || `#${String(app.job_id || app.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`,
      matchScore: typeof app.match_score === 'number' ? app.match_score : null,
      status: String(app.status || 'pending'),
      vaultStage: stage2Released ? 'The Conversation (Resume Shared)' : stage1Unlocked ? 'The Introduction (Chat Active)' : 'Identity Protected',
    }
  })

  const rawStructuredSkills = Array.isArray(profile?.structured_skills)
    ? profile.structured_skills
    : []
  const visibleStructuredSkills = rawStructuredSkills.filter(
    (s: any) =>
      s &&
      typeof s === 'object' &&
      !s._ss_meta &&
      !s._ss_pref_meta &&
      (s.skill || s.name) &&
      !String(s.skill || s.name).startsWith('__SS_')
  )
  const hasAnySkills =
    (Array.isArray(profile?.skills) && profile.skills.length > 0) ||
    (typeof profile?.skills === 'string' && profile.skills.trim().length > 0) ||
    visibleStructuredSkills.length > 0
  const hasProfileData = Boolean(hasAnySkills && profile?.bio)
  const appliedJobIds = new Set(candidateRecords.map((a) => String(a.job_id)))
  let recommendedJobs: any[] = []
  let activeSavedJobsCount = savedJobsCount

  if (hasAnySkills || savedJobIds.length > 0) {
    const { data: allActiveJobs } = await supabase
      .from('jobs')
      .select('*, organizations:organization_id (*)')
      .eq('is_active', true)
      .not('title', 'ilike', '[CALIBRATION]%')
      .order('created_at', { ascending: false })

    const liveActiveJobs = (allActiveJobs || []).filter((job: any) => {
      const rawReqs = Array.isArray(job.structured_requirements)
        ? job.structured_requirements
        : []
      const metaItem =
        rawReqs.find((r: any) => r && r._ss_job_meta === true) || job.job_meta || {}
      const isBench = Boolean(
        job.is_sandbox_benchmark ||
          metaItem?.is_sandbox_benchmark ||
          String(job.title || '').includes('(Demo)') ||
          rawReqs.some((r: any) => r?.is_sandbox_benchmark)
      )
      if (isBench) return false
      const roleBridgeMeta = extractRoleBridgeJobMeta(rawReqs)
      if (roleBridgeMeta.mirror_to_directory === false) return false
      if (!isMirroredRoleFresh(roleBridgeMeta, job.created_at)) return false
      const baseDateIso =
        job.renewed_at || metaItem?.renewed_at || job.created_at || new Date().toISOString()
      const expiresMs = new Date(baseDateIso).getTime() + 30 * 24 * 60 * 60 * 1000
      return expiresMs > Date.now()
    })

    const savedIdSet = new Set(savedJobIds)
    activeSavedJobsCount = liveActiveJobs.filter((job: any) =>
      savedIdSet.has(String(job.uuid || job.id))
    ).length

    if (hasAnySkills) {
      const prefMeta =
        rawStructuredSkills.find((item: any) => item && item._ss_pref_meta === true) || {}
      const savedEmpTypes: string[] =
        Array.isArray(profile?.preferred_employment_types) &&
        profile.preferred_employment_types.length > 0
          ? profile.preferred_employment_types
          : Array.isArray(prefMeta?.employment_types)
          ? prefMeta.employment_types
          : []
      const savedWorkModel = profile?.preferred_work_model
        ? String(profile.preferred_work_model).toLowerCase()
        : ''
      const savedMinSalary = Number(profile?.min_salary_expectation) || 0

      const normalizeEmpKey = (val: string) => {
        const v = String(val || '').toLowerCase()
        if (v.includes('1099') || v.includes('c2c') || v.includes('corp-to-corp')) return 'contract_1099'
        if (v.includes('contract-to-hire')) return 'c2h'
        if (v.includes('full-time')) return 'full_time'
        if (v.includes('part-time')) return 'part_time'
        if (v.includes('seasonal') || v.includes('temporary')) return 'seasonal'
        return v
      }

      const unappliedJobs = liveActiveJobs.filter((job: any) => {
        if (appliedJobIds.has(String(job.uuid || job.id))) return false
        const rawReqs = Array.isArray(job.structured_requirements)
          ? job.structured_requirements
          : []
        const metaItem =
          rawReqs.find((r: any) => r && r._ss_job_meta === true) || job.job_meta || {}
        const jobEmpType =
          job.employment_type || metaItem?.employment_type || 'Full-Time (W-2)'
        if (savedEmpTypes.length > 0) {
          const matchesEmp = savedEmpTypes.some(
            (t) => normalizeEmpKey(t) === normalizeEmpKey(jobEmpType)
          )
          if (!matchesEmp) return false
        }
        if (savedWorkModel && savedWorkModel !== 'any' && savedWorkModel !== 'all') {
          if (String(job.work_model || '').toLowerCase() !== savedWorkModel) return false
        }
        if (savedMinSalary > 0) {
          const payType =
            job.pay_type === 'hourly' ||
            metaItem?.pay_type === 'hourly' ||
            (job.salary_max && job.salary_max > 0 && job.salary_max <= 500)
              ? 'hourly'
              : 'annual'
          const rawMax = Number(job.salary_max) || Number(job.salary_min) || 0
          const annualizedMaxPay = payType === 'hourly' ? rawMax * 2080 : rawMax
          if (annualizedMaxPay > 0 && annualizedMaxPay < savedMinSalary) return false
        }
        return true
      })

      const candidateTerms: string[] = []
      for (const s of visibleStructuredSkills) {
        const label = String(s.skill || s.name || '').trim().toLowerCase()
        if (label && !candidateTerms.includes(label)) candidateTerms.push(label)
      }
      if (Array.isArray(profile?.skills)) {
        for (const s of profile.skills) {
          const label = String(s || '').trim().toLowerCase()
          if (label && !candidateTerms.includes(label)) candidateTerms.push(label)
        }
      } else if (typeof profile?.skills === 'string') {
        for (const s of profile.skills.split(',')) {
          const label = s.trim().toLowerCase()
          if (label && !candidateTerms.includes(label)) candidateTerms.push(label)
        }
      }
      if (Array.isArray(profile?.certifications)) {
        for (const c of profile.certifications) {
          const label = String(typeof c === 'string' ? c : c?.name || '').trim().toLowerCase()
          if (label && !candidateTerms.includes(label)) candidateTerms.push(label)
        }
      }

      const topTerms = candidateTerms.slice(0, 12)
      const matchesWholeTerm = (haystack: string, needle: string) => {
        const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const rx = new RegExp(`(^|[^a-z0-9])${escaped}(?![a-z0-9])`, 'i')
        return rx.test(haystack)
      }

      let matchedJobs = unappliedJobs
      if (topTerms.length > 0) {
        const scored = unappliedJobs
          .map((job: any) => {
            const haystack = [
              job.title || '',
              job.description || '',
              job.structured_requirements ? JSON.stringify(job.structured_requirements) : '',
            ].join(' ')
            let hits = 0
            for (const term of topTerms) {
              if (matchesWholeTerm(haystack, term)) hits++
            }
            return { job, hits }
          })
          .filter((item) => item.hits > 0)
          .sort((a, b) => b.hits - a.hits)

        if (scored.length > 0) {
          matchedJobs = scored.map((item) => item.job)
        }
      }

      recommendedJobs = matchedJobs.slice(0, 3).map((job: any) => ({
        ...job,
        id: job.uuid || job.id,
        has_applied: false,
      }))
    }
  }

  const candidateDisplayName =
    profile?.full_name || profile?.name || 'Professional Workspace'
  const candidateDirVisibility = extractProfessionalDirectoryVisibility(
    profile?.structured_skills,
    profile?.is_discoverable
  )
  void a11yColorTiles

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      <DashboardLiveSync />

      {/* PROFESSIONAL HERO ROW */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
              {candidateDisplayName}
            </h1>
            <RankAndFounderPill
              level={candidateGamification.level}
              tier={candidateGamification.tier}
              isFounder={candidateGamification.isFounder}
              founderText="Founding Member"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2 text-[13px] text-slate-400">
            {isVerified ? (
              <span className="ss-pill-emerald">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <GlossaryTerm slug="stripe-identity" inDashboard={true} tone="sky">Identity Verified</GlossaryTerm>
              </span>
            ) : (
              <span className="ss-pill-amber">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                ID Check Pending
              </span>
            )}
            <span>Private Resume Storage Active</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span
              title="Your Anonymous Ecosystem ID"
              className="font-mono tabular-nums text-sky-300"
            >
              Protected ID #{String(user.id).slice(0, 6).toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/roles?saved=true"
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border text-[13px] font-semibold transition-colors ${
              activeSavedJobsCount > 0
                ? 'bg-sky-500/[0.12] border-sky-500/30 text-sky-300 hover:bg-sky-500/20'
                : 'bg-[#0f172a] border-slate-800 text-slate-200 hover:border-slate-700'
            }`}
          >
            <svg
              className={`w-4 h-4 ${
                activeSavedJobsCount > 0
                  ? 'text-sky-400 fill-sky-400'
                  : 'text-slate-400'
              }`}
              fill={activeSavedJobsCount > 0 ? 'currentColor' : 'none'}
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
              />
            </svg>
            <span className="font-mono tabular-nums">Saved Roles ({activeSavedJobsCount})</span>
          </Link>

          <Link
            href="/dashboard/roles"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors"
          >
            Browse Open Roles →
          </Link>
        </div>
      </header>

      {isReturningFromStripe && isVerified && (
        <div className="rounded-xl border border-slate-800 ss-rail-emerald bg-[#0f172a] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-emerald-300">
              Identity Verified — Your Protected Profile Is Active
            </h2>
            <p className="mt-1 text-[14px] text-slate-300 leading-relaxed">
              Your photo ID check succeeded. Your personal contact details remain hidden until you choose to share them.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-emerald-500 transition-colors"
          >
            Dismiss
          </Link>
        </div>
      )}

      {isReturningFromStripe && !isVerified && stripeIdentityReturnState === 'processing' && (
        <div className="rounded-xl border border-slate-800 ss-rail-sky bg-[#0f172a] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-sky-300">
              Stripe ID Check Processing
            </h2>
            <p className="mt-1 text-[14px] text-slate-300 leading-relaxed">
              Stripe is finishing your ID check (usually 15–45 seconds). Click Refresh Status below.
            </p>
          </div>
          <Link
            href="/dashboard?verification=pending"
            className="shrink-0 rounded-lg bg-[#0077D4] px-4 py-2 text-[13px] font-semibold text-white hover:bg-sky-500 transition-colors"
          >
            ↻ Refresh Status
          </Link>
        </div>
      )}

      {!isVerified && (() => {
        const metaItem = Array.isArray(profile?.structured_skills)
          ? profile.structured_skills.find((s: any) => s && s._ss_meta)
          : null
        const activeCandTier = String(metaItem?.plan || metaItem?.subscription_tier || 'free').toLowerCase()
        const hasActivePass =
          activeCandTier === 'explorer' ||
          activeCandTier === 'professional' ||
          activeCandTier === 'prestige' ||
          activeCandTier === 'pro' ||
          activeCandTier === 'trial'

        return (
          <div className="rounded-xl border border-slate-800 ss-rail-amber bg-[#0f172a] p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <h2 className="text-[15px] font-semibold text-amber-300">
                {hasActivePass
                  ? 'Final Step: Complete Your One-Time Photo ID Check'
                  : 'Unlock Employer Invitations & Applications ($5 Once)'}
              </h2>
              <p className="mt-1 text-[14px] text-slate-300 leading-relaxed">
                {hasActivePass
                  ? 'Your $5 verification pass is active! Complete your 60-second Stripe ID check to go live in Employer Search and submit unlimited 40%+ Protected Applications at $0/mo for life.'
                  : 'Complete your one-time $5 ID check (or $0 via an Employer link) to unlock free-for-life 40%+ Protected Applications and unlimited employer invitations.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {hasActivePass ? (
                <VerifyButton />
              ) : (
                <Link
                  href="/dashboard/membership"
                  className="inline-flex items-center justify-center rounded-lg bg-[#0077D4] hover:bg-sky-500 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors"
                >
                  Verify &amp; Unlock Free for Life ($5 Once) →
                </Link>
              )}
            </div>
          </div>
        )
      })()}

      {/* Pending Proposed Interview Slots (1-Click Confirmation) */}
      {candidateRecords.some(
        (app: any) => app?.match_data?._ss_meta?.direct_interview?.status === 'proposed'
      ) && (
        <section className="space-y-4">
          {candidateRecords
            .filter(
              (app: any) => app?.match_data?._ss_meta?.direct_interview?.status === 'proposed'
            )
            .map((app: any) => (
              <ProfessionalInterviewSlotCard
                key={`dash-interview-${app.id}`}
                applicationId={String(app.id)}
                initialInterview={app.match_data._ss_meta.direct_interview}
              />
            ))}
        </section>
      )}

      {/* 3 PROFESSIONAL KPI RAIL CARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Manage Profile */}
        <Link
          href="/dashboard/profile"
          className={`group p-5 rounded-xl border border-slate-800 bg-[#0f172a] hover:border-slate-700 transition-colors flex flex-col justify-between ${
            hasProfileData ? 'ss-rail-emerald' : 'ss-rail-amber'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[13px] font-medium text-slate-400">
                My Profile
              </span>
              <span className={hasProfileData ? 'ss-pill-emerald' : 'ss-pill-amber'}>
                {hasProfileData ? 'Ready' : 'Setup Needed'}
              </span>
            </div>
            <div className="text-[28px] sm:text-[32px] font-mono tabular-nums font-semibold tracking-tight text-white">
              {visibleStructuredSkills.length}
              <span className="text-[14px] font-sans font-normal text-slate-400 ml-1.5">
                {visibleStructuredSkills.length === 1 ? 'skill' : 'skills'}
              </span>
            </div>
            <p className="text-[14px] text-slate-400 mt-1.5 leading-relaxed">
              {hasProfileData
                ? 'Skills, resume & match preferences ready'
                : 'Upload your PDF resume & set preferences'}
            </p>
          </div>
          <p className="text-[13px] font-semibold text-sky-400 group-hover:text-sky-300 mt-4">
            {hasProfileData ? 'Profile & preferences →' : 'Upload resume →'}
          </p>
        </Link>

        {/* Card 2: Professional Invitations */}
        <Link
          href="/dashboard/invitations"
          className="group p-5 rounded-xl border border-slate-800 bg-[#0f172a] hover:border-slate-700 ss-rail-sky transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[13px] font-medium text-slate-400">
                Employer Invitations
              </span>
              <div className="flex items-center gap-1.5">
                {unreadPitchMsgsCount > 0 ? (
                  <span className="ss-pill-emerald font-mono tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {unreadPitchMsgsCount} Unread
                  </span>
                ) : pendingRequestsCount > 0 ? (
                  <span className="ss-pill-sky font-mono tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
                    {pendingRequestsCount} New
                  </span>
                ) : (
                  <span className="ss-pill-slate">Inbox</span>
                )}
              </div>
            </div>
            <div className="text-[28px] sm:text-[32px] font-mono tabular-nums font-semibold tracking-tight text-white">
              {inboundEmployerPitches.length}
              <span className="text-[14px] font-sans font-normal text-slate-400 ml-1.5">
                total
              </span>
            </div>
            <p className="text-[14px] text-slate-400 mt-1.5 leading-relaxed">
              {unreadPitchMsgsCount > 0
                ? 'An employer sent you a message'
                : pendingRequestsCount > 0
                ? `${pendingRequestsCount} pending invitation${pendingRequestsCount === 1 ? '' : 's'} waiting`
                : 'Direct invitations from verified employers'}
            </p>
          </div>
          <p className="text-[13px] font-semibold text-sky-400 group-hover:text-sky-300 mt-4">
            View invitations →
          </p>
        </Link>

        {/* Card 3: Outbound Applications */}
        <Link
          href="/dashboard/applications"
          className="group p-5 rounded-xl border border-slate-800 bg-[#0f172a] hover:border-slate-700 ss-rail-sky transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[13px] font-medium text-slate-400">
                My Applications
              </span>
              <div className="flex items-center gap-1.5">
                {unreadOutboundMsgsCount > 0 ? (
                  <span className="ss-pill-emerald font-mono tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {unreadOutboundMsgsCount} Unread
                  </span>
                ) : unlockedOutboundAppsCount > 0 ? (
                  <span className="ss-pill-emerald font-mono tabular-nums">
                    {unlockedOutboundAppsCount} Unlocked
                  </span>
                ) : (
                  <span className="ss-pill-slate">Tracker</span>
                )}
              </div>
            </div>
            <div className="text-[28px] sm:text-[32px] font-mono tabular-nums font-semibold tracking-tight text-white">
              {applicationCount}
              <span className="text-[14px] font-sans font-normal text-slate-400 ml-1.5">
                sent
              </span>
            </div>
            <p className="text-[14px] text-slate-400 mt-1.5 leading-relaxed">
              {unreadOutboundMsgsCount > 0
                ? 'An employer messaged you about your application'
                : unlockedOutboundAppsCount > 0 || archivedOutboundAppsCount > 0
                ? `${unlockedOutboundAppsCount} unlocked · ${archivedOutboundAppsCount} archived`
                : 'Track your applications & unlocked employers'}
            </p>
          </div>
          <p className="text-[13px] font-semibold text-sky-400 group-hover:text-sky-300 mt-4">
            Track applications →
          </p>
        </Link>
      </section>

      {isVerified && (
        <ProfessionalDirectoryControlsCard
          initialDiscoverable={profile?.is_discoverable !== false}
          initialDirectoryVisibility={candidateDirVisibility}
          initialMaskNameInSearch={
            extractProfessionalBridgeMeta(profile?.structured_skills).mask_name_in_search
          }
          initialAvailabilityFresh={isProfessionalAvailabilityFresh(
            extractProfessionalBridgeMeta(profile?.structured_skills),
            profile?.updated_at || profile?.created_at || null
          )}
          initialAvailabilityConfirmedAt={
            extractProfessionalBridgeMeta(profile?.structured_skills).availability_confirmed_at
          }
        />
      )}

      <ReputationBadgeCase summary={candidateGamification} />
      <DashboardAnalyticsReport
        mode="candidate"
        orgOrBlindId={`#${String(user.id).replace(/-/g, '').slice(0, 6).toUpperCase()}`}
        records={candidateAnalyticsRecords}
      />
      {isFounderAdminViewer && <CalibrationOpsCard />}

      {/* RECOMMENDED ROLES SECTION */}
      <section className="pt-6 border-t border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Recommended Protected Roles
            </h2>
            <p className="text-[14px] text-slate-400 mt-0.5">
              Active roles matched via <GlossaryTerm slug="truefit" inDashboard={true} tone="sky">TrueFit™</GlossaryTerm> with <GlossaryTerm slug="privacy-handshake" inDashboard={true} tone="sky">2-Stage Privacy Handshake</GlossaryTerm> protection—or preview Sample Roles anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/roles?mode=practice"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/30 bg-sky-500/[0.12] text-sky-300 hover:bg-sky-500/20 text-[13px] font-semibold transition-colors"
            >
              Sample Roles Preview →
            </Link>
            <Link
              href="/dashboard/roles"
              className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 transition-colors"
            >
              View all roles →
            </Link>
          </div>
        </div>

        <CandidateJobFeed
          jobs={recommendedJobs}
          isVerified={isVerified}
          showSortControls={false}
        />
      </section>
    </div>
  )
}
