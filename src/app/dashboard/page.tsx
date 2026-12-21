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
import { getInstitutionalBlocksForUser } from '@/lib/institutional-blocks'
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
    const partnerBlocks = await getInstitutionalBlocksForUser({
      userId: user.id,
      userEmail: user.email,
    }).catch(() => [])
    if (partnerBlocks.length > 0) {
      redirect('/dashboard/partner')
    }

    return (
      <div className="min-h-[80vh] flex items-center justify-center p-2 sm:p-6">
        <div className="max-w-5xl w-full bg-[#0b1220] rounded-3xl shadow-2xl border border-slate-800 overflow-hidden">
          <div className="p-6 sm:p-10 text-center bg-[#0f172a] border-b border-slate-800 text-white">
            <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 mb-3">
              The World&apos;s First Secured Workforce Ecosystem™
            </span>
            <h1 className="text-xl sm:text-2xl md:text-4xl font-extrabold mb-3 tracking-tight">
              Welcome to Special Sauce
            </h1>
            <p className="text-slate-400 text-base sm:text-lg max-w-2xl mx-auto">
              Select your account type below to launch your workspace.
            </p>
          </div>

          <div className="p-5 sm:p-8 bg-[#0b1220]">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <form action={setRole} className="contents">
                <button
                  type="submit"
                  name="role"
                  value="candidate"
                  className="group relative p-5 sm:p-7 border border-slate-800 bg-[#0f172a]/80 rounded-2xl hover:border-sky-500/60 hover:bg-[#0f172a] transition-all text-left shadow-sm hover:shadow-md cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 bg-sky-500/15 border border-sky-500/30 text-sky-400 rounded-xl flex items-center justify-center mb-5">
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
                    <h3 className="text-xl font-bold text-white mb-2">
                      I&apos;m a Professional
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Build your private skill profile, check your TrueFit Score™, and connect with verified employers.
                    </p>
                  </div>
                  <div className="mt-5 text-xs font-extrabold text-sky-400">
                    Launch Professional Workspace →
                  </div>
                </button>

                <button
                  type="submit"
                  name="role"
                  value="employer"
                  className="group relative p-5 sm:p-7 border border-slate-800 bg-[#0f172a]/80 rounded-2xl hover:border-emerald-500/60 hover:bg-[#0f172a] transition-all text-left shadow-sm hover:shadow-md cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="w-12 h-12 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 rounded-xl flex items-center justify-center mb-5">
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
                    <h3 className="text-xl font-bold text-white mb-2">
                      I&apos;m an Employer
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      Verify your organization, post Protected Roles with upfront pay, and invite matched professionals.
                    </p>
                  </div>
                  <div className="mt-5 text-xs font-extrabold text-emerald-400">
                    Launch Employer Workspace →
                  </div>
                </button>
              </form>

              <Link
                href="/dashboard/partner/enroll"
                className="group relative p-5 sm:p-7 border border-slate-800 bg-[#0f172a]/80 rounded-2xl hover:border-amber-400/60 hover:bg-[#0f172a] transition-all text-left shadow-sm hover:shadow-md flex flex-col justify-between"
              >
                <div>
                  <div className="w-12 h-12 bg-amber-500/15 border border-amber-500/30 text-amber-300 rounded-xl flex items-center justify-center mb-5">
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
                        d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z"
                      ></path>
                    </svg>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2">
                    I&apos;m a Workforce or Education Partner
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Purchase sponsored 90-day Professional seat blocks and Founding Employer Passes with FERPA and WIOA aggregate telemetry.
                  </p>
                </div>
                <div className="mt-5 text-xs font-extrabold text-amber-300">
                  Enroll Institutional Seat Block →
                </div>
              </Link>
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
    for (const job of orgJobsList) {
      if (job.is_active !== true || isE2eTestArtifactTitle(job.title)) continue
      const rawReqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
      const meta =
        rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      const cap = [10, 25, 50, 100].includes(Number(meta.sponsored_cap))
        ? Number(meta.sponsored_cap)
        : 25
      const used = Math.max(0, Math.floor(Number(meta.sponsored_used) || 0))
      sponsoredUsedTotal += used
      sponsoredCapTotal += cap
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

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      <DashboardLiveSync />

      {/* PROFESSIONAL HERO ROW */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-slate-300">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {candidateDisplayName}
            </h1>
            <RankAndFounderPill
              level={candidateGamification.level}
              tier={candidateGamification.tier}
              isFounder={candidateGamification.isFounder}
              founderText="Founding Member"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-xs font-semibold text-slate-500">
            {isVerified ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Identity Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-700 font-bold">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                ID Check Pending
              </span>
            )}
            <span>·</span>
            <span>Private Resume Vault Active</span>
            <span>·</span>
            <span
              title="Your Anonymous Ecosystem ID"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 font-mono text-[11px] font-bold text-indigo-800"
            >
              Protected ID: #{String(user.id).slice(0, 6).toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/roles?saved=true"
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl border-2 text-xs font-extrabold transition-colors shadow-xs ${
              activeSavedJobsCount > 0
                ? 'bg-amber-50 border-slate-300 text-amber-900 hover:bg-amber-100'
                : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
            }`}
          >
            <svg
              className={`w-3.5 h-3.5 ${
                activeSavedJobsCount > 0
                  ? 'text-amber-500 fill-amber-500'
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
            Saved Roles ({activeSavedJobsCount})
          </Link>

          <Link
            href="/dashboard/roles"
            className="inline-flex items-center justify-center px-4 sm:px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold shadow-sm transition-colors"
          >
            Browse Open Roles →
          </Link>
        </div>
      </header>

      {isReturningFromStripe && isVerified && (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/90 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
          <div>
            <h2 className="text-sm font-extrabold text-emerald-950">
              ✅ Identity Verified! Your Protected Profile Is Active
            </h2>
            <p className="mt-0.5 text-xs text-emerald-800">
              Your photo ID check succeeded. Your personal contact details remain hidden until you choose to share them.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="shrink-0 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-900 transition-all"
          >
            Dismiss
          </Link>
        </div>
      )}

      {isReturningFromStripe && !isVerified && stripeIdentityReturnState === 'processing' && (
        <div className="rounded-2xl border-2 border-sky-300 bg-sky-50/90 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
          <div>
            <h2 className="text-sm font-extrabold text-sky-950">
              ⏳ Stripe ID Check Processing
            </h2>
            <p className="mt-0.5 text-xs text-sky-800">
              Stripe is finishing your ID check (usually 15–45 seconds). Click Refresh Status below.
            </p>
          </div>
          <Link
            href="/dashboard?verification=pending"
            className="shrink-0 rounded-xl bg-sky-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-950 transition-all"
          >
            ↻ Refresh Status
          </Link>
        </div>
      )}

      {!isVerified && (() => {
        const metaItem = Array.isArray(profile?.structured_skills)
          ? profile.structured_skills.find((s: any) => s && s._ss_meta)
          : null
        const activeCandTier = String(metaItem?.plan || metaItem?.subscription_tier || "free").toLowerCase()
        const hasActiveTrialOrPlan =
          activeCandTier === "explorer" ||
          activeCandTier === "professional" ||
          activeCandTier === "prestige" ||
          activeCandTier === "pro" ||
          activeCandTier === "trial"

        return (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {hasActiveTrialOrPlan
                  ? "Final Step: Complete Your 1-Time Photo ID Check"
                  : "🛡️ Unlock Employer Invitations & Applications ($5 Once)"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {hasActiveTrialOrPlan
                  ? "Your $5 verification pass is active! Complete your 60-second Stripe ID check to go live in Employer Search and submit uncapped 40%+ Protected Applications at $0/mo for life."
                  : "Complete your one-time $5 ID check (or $0 via an Employer link) to unlock free-for-life 40%+ Protected Applications and unlimited employer invitations."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {hasActiveTrialOrPlan ? (
                <VerifyButton />
              ) : (
                <Link
                  href="/dashboard/membership"
                  className="inline-flex items-center justify-center rounded-xl bg-[#0077D4] hover:bg-sky-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors"
                >
                  Verify &amp; Unlock Free for Life ($5 Once) →
                </Link>
              )}
            </div>
          </div>
        )
      })()}

      {/* 3 PROFESSIONAL WIDGETS */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Card 1: Manage Profile */}
        <Link
          href="/dashboard/profile"
          className={`group p-4 sm:p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${
            a11yColorTiles
              ? 'bg-slate-100/90 hover:bg-slate-200/70 border-slate-400 hover:border-slate-500 shadow-xs'
              : 'bg-white hover:bg-slate-50/60 border-slate-300 hover:border-slate-400 shadow-xs'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <svg
                className="w-5 h-5 text-slate-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.75"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              <span
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                  hasProfileData
                    ? 'bg-slate-100 text-slate-800 border-slate-300 font-bold'
                    : 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                }`}
              >
                {hasProfileData ? 'Ready' : 'Setup'}
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              My Profile
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {hasProfileData
                ? 'Skills, resume & match preferences ready'
                : 'Upload your PDF resume & set preferences'}
            </p>
          </div>
          <p className="text-xs font-semibold text-slate-700 group-hover:text-slate-950 mt-5">
            {hasProfileData ? 'Profile & preferences →' : 'Upload resume →'}
          </p>
        </Link>

        {/* Card 2: Professional Invitations */}
        <Link
          href="/dashboard/invitations"
          className={`group p-4 sm:p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${
            a11yColorTiles
              ? 'bg-blue-100/75 hover:bg-blue-200/60 border-blue-400 hover:border-blue-500 shadow-xs'
              : 'bg-white hover:bg-slate-50/60 border-slate-300 hover:border-slate-400 shadow-xs'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <svg
                className={`w-5 h-5 ${
                  a11yColorTiles ? 'text-blue-800' : 'text-slate-600'
                }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.75"
                  d="M17 13l-5 5m0 0l-5-5m5 5V6"
                />
              </svg>
              <div className="flex items-center gap-1.5">
                {unreadPitchMsgsCount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold shadow-xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {unreadPitchMsgsCount} Unread
                    </span>
                  ) : pendingRequestsCount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-bold shadow-xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
                      {pendingRequestsCount} New
                    </span>
                  ) : null}
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                    a11yColorTiles
                      ? 'text-blue-950 bg-white/90 border-blue-300 font-bold'
                      : 'text-slate-800 bg-slate-100 border-slate-300 font-bold'
                  }`}
                >
                  {inboundEmployerPitches.length} Total
                </span>
              </div>
            </div>
            <h3
              className={`text-lg font-bold ${
                a11yColorTiles ? 'text-blue-950' : 'text-slate-900'
              }`}
            >
              Employer Invitations
            </h3>
            <p
              className={`text-xs mt-1 ${
                a11yColorTiles ? 'text-blue-900/80' : 'text-slate-500'
              }`}
            >
              {unreadPitchMsgsCount > 0
                ? 'An employer sent you a message'
                : pendingRequestsCount > 0
                ? `${pendingRequestsCount} pending invitation${pendingRequestsCount === 1 ? '' : 's'} waiting`
                : 'Direct invitations from verified employers'}
            </p>
          </div>
          <p
            className={`text-xs font-semibold mt-5 ${
              a11yColorTiles
                ? 'text-blue-900 group-hover:text-blue-950 font-bold'
                : 'text-slate-700 group-hover:text-slate-950'
            }`}
          >
            View invitations →
          </p>
        </Link>

        {/* Card 3: Outbound Applications */}
        <Link
          href="/dashboard/applications"
          className={`group p-4 sm:p-6 rounded-2xl border-2 transition-all flex flex-col justify-between ${
            a11yColorTiles
              ? 'bg-amber-100/80 hover:bg-amber-200/65 border-amber-400 hover:border-amber-300 shadow-xs'
              : 'bg-white hover:bg-slate-50/60 border-slate-300 hover:border-slate-400 shadow-xs'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <svg
                className={`w-5 h-5 ${
                  a11yColorTiles ? 'text-amber-900' : 'text-slate-600'
                }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.75"
                  d="M7 11l5-5m0 0l5 5m-5-5v12"
                />
              </svg>
              <div className="flex items-center gap-1.5">
                {unreadOutboundMsgsCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold shadow-xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {unreadOutboundMsgsCount} Unread
                  </span>
                ) : (
                  <>
                    {unlockedOutboundAppsCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold border border-emerald-300 shadow-xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        {unlockedOutboundAppsCount} Unlocked
                      </span>
                    )}
                    {archivedOutboundAppsCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-bold border border-rose-300 shadow-xs">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-200 animate-pulse" />
                        {archivedOutboundAppsCount} Archived
                      </span>
                    )}
                  </>
                )}
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                    a11yColorTiles
                      ? 'text-amber-950 bg-white/90 border-amber-300 font-bold'
                      : 'text-slate-800 bg-slate-100 border-slate-300 font-bold'
                  }`}
                >
                  {applicationCount} Sent
                </span>
              </div>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              My Applications
            </h3>
            <p
              className={`text-xs mt-1 ${
                a11yColorTiles ? 'text-amber-950/80' : 'text-slate-500'
              }`}
            >
              {unreadOutboundMsgsCount > 0
                ? 'An employer messaged you about your application'
                : unlockedOutboundAppsCount > 0 || archivedOutboundAppsCount > 0
                ? `${unlockedOutboundAppsCount} unlocked · ${archivedOutboundAppsCount} archived`
                : 'Track your applications & unlocked employers'}
            </p>
          </div>
          <p
            className={`text-xs font-semibold mt-5 ${
              a11yColorTiles
                ? 'text-amber-950 group-hover:text-slate-950 font-bold'
                : 'text-slate-700 group-hover:text-slate-950'
            }`}
          >
            Track applications →
          </p>
        </Link>
      </section>

      {isVerified && (
        <ProfessionalDirectoryControlsCard
          initialDiscoverable={profile?.is_discoverable !== false}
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
      <section className="pt-6 border-t-2 border-slate-300">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Recommended Roles
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Active roles matched to your skills—or test-drive your profile in Practice Mode.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/dashboard/roles?mode=practice"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-extrabold transition-colors"
            >
              ⚡ Practice Mode →
            </Link>
            <Link
              href="/dashboard/roles"
              className="text-xs font-extrabold text-indigo-600 hover:text-indigo-800 transition-colors"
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
