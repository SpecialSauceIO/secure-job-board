import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  formatRoleReqCode,
  resolveAtsStageForApplication,
  resolveOnFileDisposition,
} from '@/lib/employer-ats'
import { listEmployerTalentShieldLinks } from '@/lib/inbound-shield'
import {
  AtsIntakeMode,
  ChannelAttributionEvent,
  extractJobChannelEvents,
  normalizeChannelTag,
  parseReportingStudioConfig,
} from '@/lib/ats-channel-attribution'
import {
  getPublicRoleCheckDisplay,
  isPracticeModeEmployerOrg,
} from '@/lib/employer-billing'
import { getPracticeSampleReportingData } from '@/lib/employer-practice-samples'
import {
  canSeatAccessApplication,
  canSeatAccessJob,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import EmployerRestrictedAccessPanel from '@/components/EmployerRestrictedAccessPanel'
import EmployerReportingStudioClient, {
  ReportingInterviewEventRecord,
  ReportingPipelineRecord,
  ReportingRoleEconomicsRecord,
} from '@/components/EmployerReportingStudioClient'

export const dynamic = 'force-dynamic'

export default async function EmployerReportingPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'employer') {
    redirect('/dashboard')
  }

  const adminDb = getOpsServiceClient() || supabase
  const { data: member } = await adminDb
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    redirect('/dashboard/employer/company')
  }

  const orgId = String(member.organization_id)

  const [{ data: orgData }, { data: orgJobs }, { data: allApps }, { data: orgMembers }, shieldLinks] =
    await Promise.all([
      adminDb
        .from('organizations')
        .select('id, name, domain, description, subscription_status, subscription_tier')
        .eq('id', orgId)
        .maybeSingle(),
      adminDb
        .from('jobs')
        .select('id, title, is_active, created_at, structured_requirements')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false }),
      adminDb
        .from('applications')
        .select(
          'id, job_id, candidate_id, status, created_at, is_revealed, initiated_by, match_score, match_data, profiles(full_name), jobs!inner(id, title, is_active, organization_id)'
        )
        .eq('jobs.organization_id', orgId)
        .order('created_at', { ascending: false }),
      adminDb
        .from('organization_members')
        .select('user_id')
        .eq('organization_id', orgId),
      listEmployerTalentShieldLinks(orgId).catch(() => []),
    ])

  const policyVault = await readEmployerRbacPolicyVault(orgId)
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any)?.role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: orgData?.description,
    policyVault,
  })
  if (!seatAccess.capabilities.canViewReportingStudio) {
    return (
      <EmployerRestrictedAccessPanel
        title="Reporting Studio Access Restricted"
        description="Your current seat permissions do not include Reporting Studio analytics. You can continue working in your assigned Hiring Pipeline."
        roleLabel={seatAccess.baseRoleLabel}
      />
    )
  }

  const orgJobsList = (orgJobs || []).filter((j: any) =>
    canSeatAccessJob({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: j.id,
      structuredRequirements: j.structured_requirements,
    })
  )
  const accessibleJobIds = new Set(orgJobsList.map((j: any) => String(j.id)))
  const orgAppsList = (allApps || []).filter((app: any) => {
    if (!accessibleJobIds.has(String(app.job_id))) return false
    const matchedJob = orgJobsList.find((j: any) => String(j.id) === String(app.job_id))
    return canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: app.job_id,
      applicationId: app.id,
      jobStructuredRequirements: matchedJob?.structured_requirements,
      appMatchData: app.match_data,
    })
  })

  // Fetch team member display names for Interviewer slicer
  const memberUserIds = Array.from(
    new Set((orgMembers || []).map((m: any) => String(m.user_id || '')).filter(Boolean))
  )
  let teamInterviewers: string[] = []
  if (memberUserIds.length > 0) {
    const { data: memberProfiles } = await adminDb
      .from('profiles')
      .select('full_name')
      .in('id', memberUserIds)
    teamInterviewers = (memberProfiles || [])
      .map((p: any) => String(p?.full_name || '').trim())
      .filter(Boolean)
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

  const legacyNoiseCount = (shieldLinks || []).reduce(
    (sum, link) => sum + Number(link.below_threshold_attempts || 0),
    0
  )

  const allChannelEvents: ChannelAttributionEvent[] = []
  for (const job of orgJobsList) {
    const evts = extractJobChannelEvents(job.structured_requirements)
    for (const e of evts) {
      allChannelEvents.push({ ...e, roleId: e.roleId || String(job.id) })
    }
  }

  const studioRecords: ReportingPipelineRecord[] = pipelineApps.map((app: any) => {
    const jobObj = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs
    const profObj = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
    const md = app.match_data && typeof app.match_data === 'object' ? app.match_data : {}
    const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
    const stage = resolveAtsStageForApplication(app)
    const score = Math.round(Number(app.match_score ?? md.overall_score ?? 0))
    const refId =
      md.reference_id || `SS-${String(app.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`
    const isRevealed = Boolean(
      app.is_revealed === true ||
        md.direct_bridge_release === true ||
        md.candidate_vault_released === true
    )
    const professionalName = isRevealed
      ? String(md.candidate_full_name || profObj?.full_name || 'Verified Professional')
      : `Verified Professional ${refId}`

    const rawChannel =
      ssMeta.channel_source ||
      ssMeta.source_channel ||
      (app.initiated_by === 'employer' ? 'ecosystem_search' : 'direct')
    const channelSource = normalizeChannelTag(rawChannel)

    const intakeMode: AtsIntakeMode =
      ssMeta.intake_mode === 'on_file_fast_track' || ssMeta.source_channel === 'on_file_fast_track'
        ? 'on_file_fast_track'
        : ssMeta.intake_mode === 'verified_fast_pass' || md.identity_fast_pass_only === true
        ? 'verified_fast_pass'
        : ssMeta.intake_mode === 'ecosystem_search_invite' || app.initiated_by === 'employer'
        ? 'ecosystem_search_invite'
        : 'sponsored_id_check'

    const interviewerSet = new Set<string>()
    if (typeof ssMeta.interviewer_name === 'string' && ssMeta.interviewer_name.trim()) {
      interviewerSet.add(ssMeta.interviewer_name.trim())
    }
    if (Array.isArray(ssMeta.booking_invites)) {
      for (const b of ssMeta.booking_invites) {
        if (b?.interviewer_name) interviewerSet.add(String(b.interviewer_name).trim())
      }
    }
    const scorecards = Array.isArray(ssMeta.scorecards) ? ssMeta.scorecards : []
    let scorecardAvg: number | null = null
    if (scorecards.length > 0) {
      const avgs: number[] = []
      for (const sc of scorecards) {
        if (sc?.interviewer_name) interviewerSet.add(String(sc.interviewer_name).trim())
        if (typeof sc?.average_score === 'number') avgs.push(sc.average_score)
      }
      if (avgs.length > 0) {
        scorecardAvg =
          Math.round((avgs.reduce((s, v) => s + v, 0) / avgs.length) * 10) / 10
      }
    }

    const formalOffer =
      ssMeta.formal_offer && typeof ssMeta.formal_offer === 'object' ? ssMeta.formal_offer : null
    const bookingInvites = Array.isArray(ssMeta.booking_invites) ? ssMeta.booking_invites : []
    const interviewingAtIso =
      bookingInvites[0]?.sent_at ||
      (stage === 'interviewing' ? ssMeta.ats_stage_updated_at || null : null)
    const offerSentAtIso =
      formalOffer?.sent_at || (stage === 'offer' ? ssMeta.ats_stage_updated_at || null : null)
    const hiredAtIso =
      formalOffer?.signed_at || (stage === 'hired' ? ssMeta.ats_stage_updated_at || null : null)

    const roleReqCode = formatRoleReqCode(
      String(app.job_id),
      (orgJobsList.find((j: any) => String(j.id) === String(app.job_id))?.structured_requirements as any)
        ?.req_code
    )

    return {
      id: String(app.id),
      jobId: String(app.job_id),
      roleReqCode,
      jobTitle: String(jobObj?.title || 'Open Role'),
      jobIsActive: Boolean(jobObj?.is_active === true),
      professionalName,
      referenceId: String(refId),
      isRevealed,
      createdAtIso: String(app.created_at || new Date().toISOString()),
      stageUpdatedAtIso: String(
        ssMeta.ats_stage_updated_at || app.created_at || new Date().toISOString()
      ),
      stage,
      channelSource,
      intakeMode,
      matchScore: score,
      disposition: resolveOnFileDisposition(app),
      interviewerNames: Array.from(interviewerSet),
      referrerDisplayName:
        typeof ssMeta.referrer_display_name === 'string' && ssMeta.referrer_display_name.trim()
          ? ssMeta.referrer_display_name.trim()
          : null,
      scorecardAvg,
      scorecardCount: scorecards.length,
      offerSentAtIso: offerSentAtIso ? String(offerSentAtIso) : null,
      hiredAtIso: hiredAtIso ? String(hiredAtIso) : null,
      interviewingAtIso: interviewingAtIso ? String(interviewingAtIso) : null,
    }
  })

  // Dataset 3: Event-level Interview & Scorecard records
  const studioInterviewEvents: ReportingInterviewEventRecord[] = []
  for (const app of pipelineApps) {
    const jobObj = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs
    const profObj = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
    const md = app.match_data && typeof app.match_data === 'object' ? app.match_data : {}
    const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
    const stage = resolveAtsStageForApplication(app)
    const refId =
      md.reference_id || `SS-${String(app.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`
    const isRevealed = Boolean(
      app.is_revealed === true ||
        md.direct_bridge_release === true ||
        md.candidate_vault_released === true
    )
    const professionalName = isRevealed
      ? String(md.candidate_full_name || profObj?.full_name || 'Verified Professional')
      : `Verified Professional ${refId}`
    const matchedJob = orgJobsList.find((j: any) => String(j.id) === String(app.job_id))
    const roleReqCode = formatRoleReqCode(
      String(app.job_id),
      (matchedJob?.structured_requirements as any)?.req_code
    )
    const jobTitle = String(jobObj?.title || 'Open Role')

    const scorecards = Array.isArray(ssMeta.scorecards) ? ssMeta.scorecards : []
    scorecards.forEach((sc: any, idx: number) => {
      const interviewerName = String(sc?.interviewer_name || sc?.submitted_by || 'Team Member').trim()
      const eventAtIso = String(sc?.created_at || sc?.submitted_at || app.created_at || new Date().toISOString())
      const recRaw = String(sc?.recommendation || '').toLowerCase()
      const recommendation: 'advance' | 'pass' | 'scheduled' =
        recRaw.includes('pass') || recRaw.includes('no') ? 'pass' : 'advance'
      studioInterviewEvents.push({
        id: `sc_${app.id}_${sc?.id || idx}`,
        applicationId: String(app.id),
        jobId: String(app.job_id),
        roleReqCode,
        jobTitle,
        professionalName,
        referenceId: String(refId),
        interviewerName,
        eventType: 'scorecard_completed',
        eventAtIso,
        scoreAvg: typeof sc?.average_score === 'number' ? sc.average_score : null,
        recommendation,
        stage,
      })
    })

    const bookingInvites = Array.isArray(ssMeta.booking_invites) ? ssMeta.booking_invites : []
    bookingInvites.forEach((b: any, idx: number) => {
      const interviewerName = String(b?.interviewer_name || b?.sent_by || 'Team Member').trim()
      const eventAtIso = String(b?.sent_at || app.created_at || new Date().toISOString())
      studioInterviewEvents.push({
        id: `bk_${app.id}_${b?.id || idx}`,
        applicationId: String(app.id),
        jobId: String(app.job_id),
        roleReqCode,
        jobTitle,
        professionalName,
        referenceId: String(refId),
        interviewerName,
        eventType: 'interview_scheduled',
        eventAtIso,
        scoreAvg: null,
        recommendation: 'scheduled',
        stage,
      })
    })
  }

  // Dataset 2: Role-level ID-Check Economics & Efficiency
  const studioRoleEconomics: ReportingRoleEconomicsRecord[] = orgJobsList.map((j: any) => {
    const jid = String(j.id)
    const reqCode = formatRoleReqCode(jid, (j.structured_requirements as any)?.req_code)
    const displayBudget = getPublicRoleCheckDisplay(j)
    const roleApps = studioRecords.filter((r) => r.jobId === jid)
    const roleEvents = allChannelEvents.filter((e) => e.roleId === jid)
    const blockedNoiseCount = roleEvents.filter(
      (e) => e.outcome === 'gate_blocked_logistics' || e.outcome === 'gate_blocked_truefit'
    ).length
    const interviewsCount = roleApps.filter(
      (r) => r.interviewingAtIso || r.stage === 'interviewing' || r.stage === 'offer' || r.stage === 'hired'
    ).length
    const offersCount = roleApps.filter(
      (r) => r.offerSentAtIso || r.stage === 'offer' || r.stage === 'hired'
    ).length
    const hiresCount = roleApps.filter((r) => r.stage === 'hired').length
    const avgTrueFit =
      roleApps.length > 0
        ? Math.round(roleApps.reduce((s, r) => s + r.matchScore, 0) / roleApps.length)
        : null
    const latestTs = [
      String(j.created_at || ''),
      ...roleApps.map((r) => r.stageUpdatedAtIso),
      ...roleEvents.map((e) => e.ts),
    ]
      .filter(Boolean)
      .sort()
      .pop() || String(j.created_at || new Date().toISOString())

    const baseAllowance = Math.max(0, displayBudget.totalAllocated - displayBudget.assignedPackChecks)
    const requiredTopUp =
      displayBudget.assignedPackChecks > 0 || displayBudget.displayedUsed > baseAllowance
    const hiredWithinBase25 = hiresCount > 0 && !requiredTopUp

    return {
      jobId: jid,
      reqCode,
      title: String(j.title || 'Open Role'),
      isActive: Boolean(j.is_active === true),
      createdAtIso: String(j.created_at || new Date().toISOString()),
      latestActivityAtIso: latestTs,
      baseAllowance,
      assignedPackChecks: displayBudget.assignedPackChecks,
      totalAllocated: displayBudget.totalAllocated,
      checksUsed: displayBudget.displayedUsed,
      checksRemaining: displayBudget.displayedRemaining,
      requiredTopUp,
      hiredWithinBase25,
      applicationsCount: roleApps.length,
      interviewsCount,
      offersCount,
      hiresCount,
      blockedNoiseCount,
      avgTrueFit,
    }
  })

  const roleEcoById = new Map(studioRoleEconomics.map((re) => [re.jobId, re]))
  const studioRoles = orgJobsList.map((j: any) => {
    const eco = roleEcoById.get(String(j.id))
    return {
      id: String(j.id),
      reqCode: eco?.reqCode || formatRoleReqCode(String(j.id), (j.structured_requirements as any)?.req_code),
      title: String(j.title || 'Open Role'),
      isActive: Boolean(j.is_active === true),
      createdAtIso: String(j.created_at || new Date().toISOString()),
      latestActivityAtIso: eco?.latestActivityAtIso || String(j.created_at || new Date().toISOString()),
    }
  })

  const isPracticeMode = isPracticeModeEmployerOrg(orgData)
  const practiceSample = isPracticeMode ? getPracticeSampleReportingData() : null
  const finalRecords = isPracticeMode && practiceSample ? practiceSample.records : studioRecords
  const finalEvents = isPracticeMode && practiceSample ? practiceSample.events : allChannelEvents
  const finalRoles = isPracticeMode && practiceSample ? practiceSample.roles : studioRoles
  const finalInterviewers = isPracticeMode && practiceSample ? practiceSample.interviewers : teamInterviewers
  const finalRoleEconomics = isPracticeMode ? [] : studioRoleEconomics
  const finalInterviewEvents = isPracticeMode ? [] : studioInterviewEvents

  const initialStudioConfig = parseReportingStudioConfig(orgData?.description)
  const companyDisplayName = String(orgData?.name || orgData?.domain || 'Employer Workspace')

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-[28px] font-bold text-slate-100 tracking-tight">
              Reporting Studio
            </h1>
            {isPracticeMode && (
              <span className="ss-pill-amber">
                Practice Sample
              </span>
            )}
          </div>
          <p className="text-[14px] text-slate-400 mt-1">
            {companyDisplayName} · Auto-Tagged Channel Attribution, Front-Gate ROI &amp; Custom Insights
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/employer/roles"
            className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-200 hover:text-white transition"
          >
            Share &amp; QR Kits
          </Link>
          <Link
            href="/dashboard/employer/pipeline"
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition"
          >
            Open Pipeline →
          </Link>
        </div>
      </header>

      <EmployerReportingStudioClient
        companyName={companyDisplayName}
        records={finalRecords}
        channelEvents={finalEvents}
        roles={finalRoles}
        roleEconomics={finalRoleEconomics}
        interviewEvents={finalInterviewEvents}
        teamInterviewers={finalInterviewers}
        legacyNoiseCount={legacyNoiseCount}
        initialConfig={initialStudioConfig}
      />
    </div>
  )
}
