'use server'

import { revalidatePath } from 'next/cache'
import { appendJobChannelAttributionEvent } from '@/app/dashboard/employer-ats-wave3-actions'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  inspectPublicEmployerTalentShieldToken,
  mintEmployerTalentShieldLink,
  listEmployerTalentShieldLinks,
  extractProfessionalBridgeMeta,
} from '@/lib/inbound-shield'
import {
  ATS_PIPELINE_STAGES,
  ATS_STAGE_RANK,
  AiInterviewBrief,
  AtsPipelineStage,
  BookingInviteEvent,
  CompanyPortalConfig,
  FormalOfferRecord,
  OnFileDisposition,
  StructuredScorecard,
  TeamSeatPortalSetting,
  TeamSeatRolePreset,
  extractRoleAtsMeta,
  normalizeAtsStage,
  normalizeOnFileDisposition,
  parseCompanyPortalConfig,
  resolveAtsStageForApplication,
  resolveOnFileDisposition,
  sanitizeHttpsUrlBasic,
  sanitizePortalSlug,
  upsertPortalConfigInOrgDescription,
} from '@/lib/employer-ats'

async function getAuthenticatedEmployerOrg() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' as const }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  if (profile?.role !== 'employer') {
    return { error: 'Employer access required.' as const }
  }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, organizations(*)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'Organization profile required.' as const }
  }

  const org = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations

  return {
    supabase,
    adminDb: getOpsServiceClient() || supabase,
    user,
    organizationId: String(member.organization_id),
    org,
  }
}

export async function ensureActiveApplyLinkForRoleAction(jobId: string): Promise<{
  ok: boolean
  token?: string
  applyPath?: string
  careersPath?: string
  error?: string
}> {
  const cleanJobId = String(jobId || '').trim()
  if (!cleanJobId) return { ok: false, error: 'Missing role ID.' }

  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, org } = ctx
  const { data: job } = await adminDb
    .from('jobs')
    .select('id, title, is_active, structured_requirements')
    .eq('id', cleanJobId)
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (!job) return { ok: false, error: 'Role not found.' }

  const reqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
  const meta =
    reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}

  const portalCfg = parseCompanyPortalConfig(org || {})
  const atsMeta = extractRoleAtsMeta(reqs)
  const buildRoleApplyPath = (tok: string) =>
    atsMeta.visibility_mode === 'confidential'
      ? `/shield/${encodeURIComponent(tok)}`
      : `/careers/${encodeURIComponent(portalCfg.slug)}/apply/${encodeURIComponent(tok)}`
  const existingToken = typeof meta.front_door_token === 'string' ? meta.front_door_token.trim() : ''

  if (existingToken && existingToken.startsWith('ss_inv_')) {
    const check = await inspectPublicEmployerTalentShieldToken(existingToken)
    if (check.active) {
      return {
        ok: true,
        token: existingToken,
        applyPath: buildRoleApplyPath(existingToken),
        careersPath: `/careers/${encodeURIComponent(portalCfg.slug)}?role=${encodeURIComponent(cleanJobId)}`,
      }
    }
  }

  const minted = await mintEmployerTalentShieldLink({
    organizationId,
    createdByUserId: user.id,
    jobId: cleanJobId,
    mode: 'inbound_dm_gate',
    privateMemo: `Front-Door Apply · ${String(job.title || 'Role').slice(0, 80)}`,
    ttlDays: 30,
  })

  if (!minted.token || !minted.record?.id) {
    return { ok: false, error: minted.error || 'Could not generate apply link.' }
  }

  const filtered = reqs.filter(
    (r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true)
  )
  const nextReqs = [
    ...filtered,
    {
      ...meta,
      _ss_job_meta: true,
      front_door_token: minted.token,
      front_door_link_id: minted.record.id,
      last_bridge_activity_at: new Date().toISOString(),
    },
  ]

  await adminDb
    .from('jobs')
    .update({ structured_requirements: nextReqs })
    .eq('id', cleanJobId)
    .eq('organization_id', organizationId)

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/roles')
  revalidatePath('/dashboard/employer/jobs')

  return {
    ok: true,
    token: minted.token,
    applyPath: buildRoleApplyPath(minted.token),
    careersPath: `/careers/${encodeURIComponent(portalCfg.slug)}?role=${encodeURIComponent(cleanJobId)}`,
  }
}

export async function updateApplicationAtsStageAction(params: {
  applicationId: string
  stage: AtsPipelineStage
}): Promise<{ ok: boolean; stage?: AtsPipelineStage; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  const nextStage = normalizeAtsStage(params.stage)
  if (!cleanAppId || !nextStage) {
    return { ok: false, error: 'Invalid application ID or pipeline stage.' }
  }

  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId } = ctx
  const { data: appRow } = await adminDb
    .from('applications')
    .select('id, job_id, status, is_revealed, match_data, jobs!inner(id, organization_id)')
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) {
    return { ok: false, error: 'Application not found for your organization.' }
  }

  const existingMatchData =
    appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const existingSsMeta =
    existingMatchData._ss_meta && typeof existingMatchData._ss_meta === 'object'
      ? existingMatchData._ss_meta
      : {}

  const nowIso = new Date().toISOString()
  const nextMatchData = {
    ...existingMatchData,
    _ss_meta: {
      ...existingSsMeta,
      ats_stage: nextStage,
      ats_stage_updated_at: nowIso,
      ats_stage_updated_by: user.id,
    },
  }

  const syncedStatus = nextStage === 'archived' ? 'rejected' : 'accepted'

  const { error } = await adminDb
    .from('applications')
    .update({
      status: syncedStatus,
      match_data: nextMatchData,
    })
    .eq('id', cleanAppId)

  if (error) {
    return { ok: false, error: error.message || 'Could not update pipeline stage.' }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/applications')
  revalidatePath('/dashboard/employer/roles')
  revalidatePath('/dashboard/employer/jobs')

  return { ok: true, stage: nextStage }
}

export interface UnifiedPipelineCardItem {
  id: string
  candidateId: string
  jobId: string
  jobTitle: string
  channel: 'inbound' | 'outbound_accepted'
  atsStage: AtsPipelineStage
  matchScore: number
  createdAt: string
  updatedAt: string
  referenceId: string
  isRevealed: boolean
  fullName: string
  email: string | null
  location: string
  experienceYears: number | null
  resumeUrl: string | null
  bio: string
  matchedSkills: string[]
  missingSkills: string[]
  legalNameMatchStatus: string | null
  preIdLogisticsSummary: Array<{ label: string; answer: string; mode: string }>
  humanIntentAnswer: string | null
  humanIntentPasted: boolean
  onFileDisposition: OnFileDisposition
  interviewerName: string
  interviewNote: string
  interviewNoteUpdatedAt: string | null
  aiInterviewBrief: AiInterviewBrief | null
  bookingInvites: BookingInviteEvent[]
  scorecards: StructuredScorecard[]
  formalOffer: FormalOfferRecord | null
}

export async function getUnifiedEmployerPipelineDataAction(): Promise<{
  ok: boolean
  items: UnifiedPipelineCardItem[]
  roles: Array<{ id: string; title: string; isActive: boolean; visibilityMode: string }>
  filteredGateCount: number
  orgName?: string
  currentUserEmail?: string
  teamBookingLinks?: Array<{ email: string; bookingUrl: string }>
  error?: string
}> {
  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) {
    return { ok: false, items: [], roles: [], filteredGateCount: 0, error: ctx.error }
  }

  const { adminDb, organizationId, org, user } = ctx
  const portalCfg = parseCompanyPortalConfig(org || {})
  const teamBookingLinks = Object.entries(portalCfg.seatSettings || {})
    .filter(([, v]) => Boolean(v?.bookingUrl))
    .map(([email, v]) => ({ email, bookingUrl: String(v.bookingUrl) }))

  const [{ data: orgJobs }, { data: rawApps }, shieldLinks] = await Promise.all([
    adminDb
      .from('jobs')
      .select('id, title, is_active, structured_requirements, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
    adminDb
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
          id,
          full_name,
          location,
          experience_years,
          bio,
          resume_url,
          structured_skills
        )
      `
      )
      .eq('jobs.organization_id', organizationId)
      .order('created_at', { ascending: false }),
    listEmployerTalentShieldLinks(organizationId).catch(() => []),
  ])

  const filteredGateCount = (shieldLinks || []).reduce(
    (sum, link) => sum + Number(link.below_threshold_attempts || 0),
    0
  )

  const roles = (orgJobs || []).map((j: any) => ({
    id: String(j.id),
    title: String(j.title || 'Untitled Role'),
    isActive: Boolean(j.is_active),
    visibilityMode: extractRoleAtsMeta(j.structured_requirements).visibility_mode,
  }))

  // Include all inbound applications + accepted/revealed outbound invitations
  const eligibleApps = (rawApps || []).filter((app: any) => {
    if (app.initiated_by !== 'employer') return true
    const st = String(app.status || '').toLowerCase()
    return app.is_revealed === true || st === 'accepted' || st === 'shortlisted' || st === 'interviewing' || st === 'offer' || st === 'hired'
  })

  // Resolve contact emails for revealed professionals
  const revealedIds = Array.from(
    new Set(
      eligibleApps
        .filter((a: any) => a.is_revealed === true && a.candidate_id)
        .map((a: any) => String(a.candidate_id))
    )
  )

  const emailByUserId = new Map<string, string>()
  if (revealedIds.length > 0 && adminDb.auth?.admin?.getUserById) {
    await Promise.all(
      revealedIds.slice(0, 60).map(async (uid) => {
        try {
          const { data } = await adminDb.auth.admin.getUserById(uid)
          if (data?.user?.email) {
            emailByUserId.set(uid, data.user.email)
          }
        } catch {}
      })
    )
  }

  const items: UnifiedPipelineCardItem[] = eligibleApps.map((app: any) => {
    const jobObj = Array.isArray(app.jobs) ? app.jobs[0] : app.jobs
    const profObj = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
    const md = app.match_data && typeof app.match_data === 'object' ? app.match_data : {}
    const proMeta = extractProfessionalBridgeMeta(profObj?.structured_skills)
    const isRevealed = Boolean(
      app.is_revealed === true ||
        md.direct_bridge_release === true ||
        md.candidate_vault_released === true
    )
    const refId =
      md.reference_id || `SS-${String(app.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`
    const matchedSkills = Array.isArray(md.matched_skills)
      ? md.matched_skills.map(String).slice(0, 8)
      : []
    const missingSkills = Array.isArray(md.missing_skills)
      ? md.missing_skills.map(String).slice(0, 6)
      : []
    const preIdLogisticsSummary = Array.isArray(md._ss_meta?.pre_id_logistics_answers)
      ? md._ss_meta.pre_id_logistics_answers
      : []

    const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
    const notesObj = ssMeta.interview_notes && typeof ssMeta.interview_notes === 'object' ? ssMeta.interview_notes : null

    return {
      id: String(app.id),
      candidateId: String(app.candidate_id || ''),
      jobId: String(app.job_id),
      jobTitle: String(jobObj?.title || 'Open Role'),
      channel: app.initiated_by === 'employer' ? 'outbound_accepted' : 'inbound',
      atsStage: resolveAtsStageForApplication(app),
      matchScore: Math.round(Number(app.match_score ?? md.overall_score ?? 0)),
      createdAt: String(app.created_at || new Date().toISOString()),
      updatedAt: String(ssMeta.ats_stage_updated_at || app.created_at || new Date().toISOString()),
      referenceId: refId,
      isRevealed,
      fullName: isRevealed
        ? String(profObj?.full_name || 'Verified Professional')
        : `Verified Professional ${refId}`,
      email: isRevealed ? emailByUserId.get(String(app.candidate_id)) || null : null,
      location: String(profObj?.location || 'Location on file'),
      experienceYears:
        typeof profObj?.experience_years === 'number' ? profObj.experience_years : null,
      resumeUrl: isRevealed ? (profObj?.resume_url ? String(profObj.resume_url) : null) : null,
      bio: String(profObj?.bio || '').slice(0, 400),
      matchedSkills,
      missingSkills,
      legalNameMatchStatus:
        md.legal_name_match_status || proMeta.legal_name_match_status || null,
      preIdLogisticsSummary,
      humanIntentAnswer:
        typeof ssMeta.human_intent_answer === 'string'
          ? ssMeta.human_intent_answer
          : null,
      humanIntentPasted: Boolean(ssMeta.human_intent_pasted === true),
      onFileDisposition: resolveOnFileDisposition(app),
      interviewerName: typeof ssMeta.interviewer_name === 'string' ? ssMeta.interviewer_name : '',
      interviewNote:
        typeof notesObj?.note === 'string'
          ? notesObj.note
          : typeof ssMeta.interview_notes === 'string'
          ? ssMeta.interview_notes
          : '',
      interviewNoteUpdatedAt:
        typeof notesObj?.updated_at === 'string' ? notesObj.updated_at : null,
      aiInterviewBrief:
        ssMeta.ai_interview_brief && Array.isArray(ssMeta.ai_interview_brief.bullets)
          ? (ssMeta.ai_interview_brief as AiInterviewBrief)
          : null,
      bookingInvites: Array.isArray(ssMeta.booking_invites)
        ? (ssMeta.booking_invites as BookingInviteEvent[])
        : [],
      scorecards: Array.isArray(ssMeta.scorecards)
        ? (ssMeta.scorecards as StructuredScorecard[])
        : [],
      formalOffer:
        ssMeta.formal_offer && typeof ssMeta.formal_offer === 'object'
          ? (ssMeta.formal_offer as FormalOfferRecord)
          : null,
    }
  })

  return {
    ok: true,
    items,
    roles,
    filteredGateCount,
    orgName: String(org?.name || 'Your Company'),
    currentUserEmail: String(user.email || ''),
    teamBookingLinks,
  }
}

export async function saveCompanyPortalSettingsAction(input: {
  slug: string
  overview: string
  websiteUrl?: string
  logoUrl?: string
  location?: string
  industry?: string
  seatSettings?: Record<string, { rolePreset: TeamSeatRolePreset; bookingUrl: string }>
}): Promise<{ ok: boolean; config?: CompanyPortalConfig; error?: string }> {
  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, organizationId, org } = ctx
  const cleanSlug = sanitizePortalSlug(input.slug)
  if (!cleanSlug || cleanSlug.length < 2) {
    return {
      ok: false,
      error: 'Please enter a valid company portal URL slug (at least 2 letters or numbers).',
    }
  }

  // Ensure slug is not already claimed by another verified organization
  const { data: otherOrgs } = await adminDb
    .from('organizations')
    .select('id, name, domain, description')
    .neq('id', organizationId)
    .limit(500)

  for (const other of otherOrgs || []) {
    const otherCfg = parseCompanyPortalConfig(other)
    if (otherCfg.slug === cleanSlug) {
      return {
        ok: false,
        error: `The portal slug "${cleanSlug}" is already in use. Please choose another.`,
      }
    }
  }

  const prevCfg = parseCompanyPortalConfig(org || {})
  const nextSeatSettings: Record<string, TeamSeatPortalSetting> = { ...prevCfg.seatSettings }
  if (input.seatSettings && typeof input.seatSettings === 'object') {
    for (const [emailKey, setting] of Object.entries(input.seatSettings)) {
      const normKey = String(emailKey || '').trim().toLowerCase()
      if (!normKey) continue
      const rolePreset: TeamSeatRolePreset =
        setting?.rolePreset === 'interviewer' || setting?.rolePreset === 'hr_admin'
          ? setting.rolePreset
          : 'owner_full'
      const rawUrl = String(setting?.bookingUrl || '').trim()
      if (rawUrl && !sanitizeHttpsUrlBasic(rawUrl)) {
        return {
          ok: false,
          error: `Calendar booking URL for ${normKey} must start with https:// and point to a valid domain.`,
        }
      }
      nextSeatSettings[normKey] = {
        rolePreset,
        bookingUrl: rawUrl ? sanitizeHttpsUrlBasic(rawUrl) : null,
      }
    }
  }

  const rawWebsite = String(input.websiteUrl || '').trim()
  if (rawWebsite && !sanitizeHttpsUrlBasic(rawWebsite)) {
    return {
      ok: false,
      error: 'Company Website URL must start with https:// and point to a valid domain.',
    }
  }

  const rawLogo = String(input.logoUrl || '').trim()
  if (rawLogo && !sanitizeHttpsUrlBasic(rawLogo)) {
    return {
      ok: false,
      error: 'Company Logo URL must start with https:// and point to a valid domain.',
    }
  }

  const nextConfig: CompanyPortalConfig = {
    slug: cleanSlug,
    overview: String(input.overview || '').replace(/[<>]/g, '').trim().slice(0, 420),
    websiteUrl: rawWebsite ? sanitizeHttpsUrlBasic(rawWebsite) : null,
    location: String(input.location || '').replace(/[<>]/g, '').trim().slice(0, 120),
    industry: String(input.industry || prevCfg.industry || '').replace(/[<>]/g, '').trim().slice(0, 100),
    seatSettings: nextSeatSettings,
  }

  const nextDescription = upsertPortalConfigInOrgDescription(org?.description, nextConfig)

  const updatePayload: Record<string, any> = { description: nextDescription }
  if (input.logoUrl !== undefined) {
    updatePayload.logo_url = rawLogo ? sanitizeHttpsUrlBasic(rawLogo) : null
  }

  const { error } = await adminDb
    .from('organizations')
    .update(updatePayload)
    .eq('id', organizationId)

  if (error) {
    return { ok: false, error: error.message || 'Could not save company portal settings.' }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/company')
  revalidatePath('/dashboard/employer/organization')
  revalidatePath(`/careers/${cleanSlug}`)

  return { ok: true, config: nextConfig }
}

export async function saveApplicationArchiveMetaAction(params: {
  applicationId: string
  disposition: OnFileDisposition
  interviewerName?: string
  noteText?: string
}): Promise<{
  ok: boolean
  disposition?: OnFileDisposition
  interviewerName?: string
  noteText?: string
  updatedAt?: string
  error?: string
}> {
  const cleanAppId = String(params.applicationId || '').trim()
  const cleanDisposition = normalizeOnFileDisposition(params.disposition)
  if (!cleanAppId || !cleanDisposition) {
    return { ok: false, error: 'Invalid application ID or On-File disposition.' }
  }

  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId } = ctx
  const { data: appRow } = await adminDb
    .from('applications')
    .select('id, match_data, jobs!inner(id, organization_id)')
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) {
    return { ok: false, error: 'Application record not found for your organization.' }
  }

  const cleanInterviewer = String(params.interviewerName || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 80)
  const cleanNote = String(params.noteText || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 1500)
  const nowIso = new Date().toISOString()

  const existingMatchData =
    appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const existingSsMeta =
    existingMatchData._ss_meta && typeof existingMatchData._ss_meta === 'object'
      ? existingMatchData._ss_meta
      : {}

  const nextMatchData = {
    ...existingMatchData,
    _ss_meta: {
      ...existingSsMeta,
      on_file_disposition: cleanDisposition,
      interviewer_name: cleanInterviewer,
      interview_notes: {
        author: cleanInterviewer || user.email || 'Hiring Team',
        note: cleanNote,
        updated_at: nowIso,
      },
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  if (error) {
    return { ok: false, error: error.message || 'Could not save interview notes & disposition.' }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')
  revalidatePath('/dashboard/employer/applications')

  return {
    ok: true,
    disposition: cleanDisposition,
    interviewerName: cleanInterviewer,
    noteText: cleanNote,
    updatedAt: nowIso,
  }
}

export async function fastTrackArchivedProfessionalToRoleAction(params: {
  sourceApplicationId: string
  targetJobId: string
  initialStage?: 'verified_shortlist' | 'interviewing'
}): Promise<{
  ok: boolean
  success?: boolean
  applicationId?: string
  alreadyExisted?: boolean
  error?: string
}> {
  const sourceAppId = String(params.sourceApplicationId || '').trim()
  const targetJobId = String(params.targetJobId || '').trim()
  const initialStage: AtsPipelineStage =
    params.initialStage === 'verified_shortlist' ? 'verified_shortlist' : 'interviewing'

  if (!sourceAppId || !targetJobId) {
    return { ok: false, error: 'Source record and target open role are required.' }
  }

  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId } = ctx

  const [{ data: sourceApp }, { data: targetJob }] = await Promise.all([
    adminDb
      .from('applications')
      .select('id, candidate_id, match_score, match_data, is_revealed, jobs!inner(id, organization_id)')
      .eq('id', sourceAppId)
      .eq('jobs.organization_id', organizationId)
      .maybeSingle(),
    adminDb
      .from('jobs')
      .select('id, title, is_active, organization_id')
      .eq('id', targetJobId)
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ])

  if (!sourceApp?.candidate_id) {
    return { ok: false, error: 'Source On-File Professional record not found.' }
  }
  if (!targetJob || targetJob.is_active !== true) {
    return { ok: false, error: 'Target role must be an active open role in your organization.' }
  }

  const nowIso = new Date().toISOString()
  const srcMd = sourceApp.match_data && typeof sourceApp.match_data === 'object' ? sourceApp.match_data : {}
  const srcSsMeta = srcMd._ss_meta && typeof srcMd._ss_meta === 'object' ? srcMd._ss_meta : {}

  // Check if Professional already has an application row on targetJobId
  const { data: existingTargetApp } = await adminDb
    .from('applications')
    .select('id, match_data')
    .eq('job_id', targetJobId)
    .eq('candidate_id', sourceApp.candidate_id)
    .maybeSingle()

  if (existingTargetApp?.id) {
    const existingMd =
      existingTargetApp.match_data && typeof existingTargetApp.match_data === 'object'
        ? existingTargetApp.match_data
        : {}
    const existingSsMeta =
      existingMd._ss_meta && typeof existingMd._ss_meta === 'object' ? existingMd._ss_meta : {}

    const { error: updErr } = await adminDb
      .from('applications')
      .update({
        status: 'accepted',
        is_revealed: true,
        match_data: {
          ...existingMd,
          direct_bridge_release: true,
          candidate_vault_released: true,
          _ss_meta: {
            ...existingSsMeta,
            ats_stage: initialStage,
            ats_stage_updated_at: nowIso,
            ats_stage_updated_by: user.id,
            source_channel: 'on_file_fast_track',
            channel_source: 'on_file_archive',
            intake_mode: 'on_file_fast_track',
            fast_tracked_from_app_id: sourceAppId,
          },
        },
      })
      .eq('id', existingTargetApp.id)

    if (updErr) {
      return { ok: false, error: updErr.message || 'Could not fast-track Professional onto role.' }
    }

    await appendJobChannelAttributionEvent({
    jobId: targetJobId,
    channelSource: 'on_file_archive',
    outcome: 'verified_shortlist',
    intakeMode: 'on_file_fast_track',
  }).catch(() => {})

  revalidatePath('/dashboard')
    revalidatePath('/dashboard/employer/pipeline')
    revalidatePath('/dashboard/employer/search')
    revalidatePath('/dashboard/employer/roles')

    return { ok: true, success: true, applicationId: String(existingTargetApp.id), alreadyExisted: true }
  }

  // Create new verified application row at $0 credit cost and 0 sponsored ID checks
  const refId = `SS-${Math.random().toString(16).slice(2, 8).toUpperCase()}`
  const { data: inserted, error: insErr } = await adminDb
    .from('applications')
    .insert({
      job_id: targetJobId,
      candidate_id: sourceApp.candidate_id,
      status: 'accepted',
      is_revealed: true,
      initiated_by: 'candidate',
      match_score: typeof sourceApp.match_score === 'number' ? sourceApp.match_score : 75,
      match_data: {
        overall_score: typeof sourceApp.match_score === 'number' ? sourceApp.match_score : 75,
        matched_skills: Array.isArray(srcMd.matched_skills) ? srcMd.matched_skills : [],
        missing_skills: Array.isArray(srcMd.missing_skills) ? srcMd.missing_skills : [],
        reference_id: refId,
        direct_bridge_release: true,
        candidate_vault_released: true,
        legal_name_match_status: srcMd.legal_name_match_status || null,
        _ss_meta: {
          ats_stage: initialStage,
          ats_stage_updated_at: nowIso,
          ats_stage_updated_by: user.id,
          source_channel: 'on_file_fast_track',
          channel_source: 'on_file_archive',
          intake_mode: 'on_file_fast_track',
          fast_tracked_from_app_id: sourceAppId,
          on_file_disposition: resolveOnFileDisposition(sourceApp),
          interviewer_name: typeof srcSsMeta.interviewer_name === 'string' ? srcSsMeta.interviewer_name : '',
          ...(srcSsMeta.interview_notes ? { interview_notes: srcSsMeta.interview_notes } : {}),
        },
      },
    })
    .select('id')
    .single()

  if (insErr || !inserted?.id) {
    return { ok: false, error: insErr?.message || 'Could not create fast-track pipeline record.' }
  }

  await appendJobChannelAttributionEvent({
    jobId: targetJobId,
    channelSource: 'on_file_archive',
    outcome: 'verified_shortlist',
    intakeMode: 'on_file_fast_track',
  }).catch(() => {})

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')
  revalidatePath('/dashboard/employer/roles')

  return { ok: true, success: true, applicationId: String(inserted.id), alreadyExisted: false }
}

export interface OnFileRoleHistoryItem {
  applicationId: string
  jobId: string
  jobTitle: string
  matchScore: number
  stage: AtsPipelineStage
  stageLabel: string
  appliedAtIso: string
  isActiveRole: boolean
}

export interface OnFileProfessionalRecord {
  candidateId: string
  primaryApplicationId: string
  fullName: string
  email: string | null
  location: string
  experienceYears: number | null
  resumeUrl: string | null
  bio: string
  skills: string[]
  legalNameMatchStatus: string | null
  disposition: OnFileDisposition
  highestStage: AtsPipelineStage
  highestStageLabel: string
  highestTrueFitScore: number
  latestDateIso: string
  interviewerName: string
  interviewNote: string
  interviewNoteUpdatedAt: string | null
  latestScorecard: StructuredScorecard | null
  scorecards: StructuredScorecard[]
  roleHistory: OnFileRoleHistoryItem[]
}

export async function getEmployerOnFileArchiveDataAction(): Promise<{
  ok: boolean
  records: OnFileProfessionalRecord[]
  allRoles: Array<{ id: string; title: string; isActive: boolean }>
  activeOpenRoles: Array<{ id: string; title: string }>
  knownInterviewers: string[]
  error?: string
}> {
  const ctx = await getAuthenticatedEmployerOrg()
  if ('error' in ctx) {
    return {
      ok: false,
      records: [],
      allRoles: [],
      activeOpenRoles: [],
      knownInterviewers: [],
      error: ctx.error,
    }
  }

  const { adminDb, organizationId } = ctx
  const [{ data: orgJobs }, { data: rawApps }] = await Promise.all([
    adminDb
      .from('jobs')
      .select('id, title, is_active, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false }),
    adminDb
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
          is_active,
          organization_id
        ),
        profiles:candidate_id (
          id,
          full_name,
          location,
          experience_years,
          bio,
          skills,
          resume_url,
          identity_verified,
          is_verified,
          structured_skills
        )
      `
      )
      .eq('jobs.organization_id', organizationId)
      .order('created_at', { ascending: false }),
  ])

  const allRoles = (orgJobs || []).map((j: any) => ({
    id: String(j.id),
    title: String(j.title || 'Untitled Role'),
    isActive: Boolean(j.is_active),
  }))
  const activeOpenRoles = allRoles
    .filter((r) => r.isActive)
    .map((r) => ({ id: r.id, title: r.title }))

  // Strictly include verified Professionals who entered this company's pipeline
  const eligibleApps = (rawApps || []).filter((app: any) => {
    const profObj = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
    const isVerifiedPro = Boolean(
      profObj?.identity_verified === true ||
        profObj?.is_verified === true ||
        app.is_revealed === true
    )
    if (!isVerifiedPro) return false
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

  const revealedIds = Array.from(
    new Set(
      eligibleApps
        .filter((a: any) => a.is_revealed === true && a.candidate_id)
        .map((a: any) => String(a.candidate_id))
    )
  )
  const emailByUserId = new Map<string, string>()
  if (revealedIds.length > 0 && adminDb.auth?.admin?.getUserById) {
    await Promise.all(
      revealedIds.slice(0, 60).map(async (uid) => {
        try {
          const { data } = await adminDb.auth.admin.getUserById(uid)
          if (data?.user?.email) emailByUserId.set(uid, data.user.email)
        } catch {}
      })
    )
  }

  // Group multiple past applications by candidate_id into one unified On-File record
  const grouped = new Map<string, any[]>()
  for (const app of eligibleApps) {
    const cid = String(app.candidate_id || '')
    if (!cid) continue
    if (!grouped.has(cid)) grouped.set(cid, [])
    grouped.get(cid)!.push(app)
  }

  const interviewerSet = new Set<string>()
  const records: OnFileProfessionalRecord[] = []

  for (const [cid, apps] of grouped.entries()) {
    const sortedApps = [...apps].sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    )
    const primary = sortedApps[0]
    const profObj = Array.isArray(primary.profiles) ? primary.profiles[0] : primary.profiles
    const proMeta = extractProfessionalBridgeMeta(profObj?.structured_skills)
    const anyRevealed = sortedApps.some((a) => a.is_revealed === true)

    let highestStage: AtsPipelineStage = 'archived'
    let highestTrueFitScore = 0
    let chosenDisposition: OnFileDisposition = 'keep_on_file'
    let latestDispositionTs = -1
    let latestInterviewer = ''
    let latestNote = ''
    let latestNoteUpdatedAt: string | null = null
    let legalNameMatchStatus: string | null = proMeta.legal_name_match_status || null
    const allScorecards: StructuredScorecard[] = []

    const roleHistory: OnFileRoleHistoryItem[] = sortedApps.map((a) => {
      const jobObj = Array.isArray(a.jobs) ? a.jobs[0] : a.jobs
      const md = a.match_data && typeof a.match_data === 'object' ? a.match_data : {}
      const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
      const stage = resolveAtsStageForApplication(a)
      const stageLabel =
        ATS_PIPELINE_STAGES.find((s) => s.id === stage)?.label || 'Verified Shortlist'
      const score = Math.round(Number(a.match_score ?? md.overall_score ?? 0))

      if (ATS_STAGE_RANK[stage] > ATS_STAGE_RANK[highestStage]) {
        highestStage = stage
      }
      if (score > highestTrueFitScore) {
        highestTrueFitScore = score
      }
      if (md.legal_name_match_status && !legalNameMatchStatus) {
        legalNameMatchStatus = md.legal_name_match_status
      }

      const notesObj =
        ssMeta.interview_notes && typeof ssMeta.interview_notes === 'object'
          ? ssMeta.interview_notes
          : null
      const noteTs = notesObj?.updated_at
        ? new Date(notesObj.updated_at).getTime()
        : new Date(a.created_at || 0).getTime()

      if (ssMeta.on_file_disposition && noteTs >= latestDispositionTs) {
        chosenDisposition = resolveOnFileDisposition(a)
        latestDispositionTs = noteTs
      }
      if (typeof ssMeta.interviewer_name === 'string' && ssMeta.interviewer_name.trim()) {
        const cleanInt = ssMeta.interviewer_name.trim()
        interviewerSet.add(cleanInt)
        if (!latestInterviewer) latestInterviewer = cleanInt
      }
      const noteStr =
        typeof notesObj?.note === 'string'
          ? notesObj.note
          : typeof ssMeta.interview_notes === 'string'
          ? ssMeta.interview_notes
          : ''
      if (noteStr && !latestNote) {
        latestNote = noteStr
        latestNoteUpdatedAt = typeof notesObj?.updated_at === 'string' ? notesObj.updated_at : null
      }
      if (Array.isArray(ssMeta.scorecards)) {
        for (const sc of ssMeta.scorecards) {
          if (sc && sc.id) allScorecards.push(sc as StructuredScorecard)
        }
      }

      return {
        applicationId: String(a.id),
        jobId: String(a.job_id),
        jobTitle: String(jobObj?.title || 'Open Role'),
        matchScore: score,
        stage,
        stageLabel,
        appliedAtIso: String(a.created_at || new Date().toISOString()),
        isActiveRole: Boolean(jobObj?.is_active),
      }
    })

    const rawSkills: string[] = []
    if (Array.isArray(profObj?.structured_skills)) {
      for (const s of profObj.structured_skills) {
        if (s && !s._ss_meta && !s._ss_pref_meta && (s.skill || s.name)) {
          rawSkills.push(String(s.skill || s.name).trim())
        }
      }
    } else if (typeof profObj?.skills === 'string') {
      for (const s of profObj.skills.split(',')) {
        if (s.trim()) rawSkills.push(s.trim())
      }
    }

    allScorecards.sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    )
    const refId = `SS-${cid.replace(/-/g, '').slice(0, 6).toUpperCase()}`
    records.push({
      candidateId: cid,
      primaryApplicationId: String(primary.id),
      fullName: anyRevealed
        ? String(profObj?.full_name || 'Verified Professional')
        : `Verified Professional ${refId}`,
      email: anyRevealed ? emailByUserId.get(cid) || null : null,
      location: String(profObj?.location || 'Location on file'),
      experienceYears:
        typeof profObj?.experience_years === 'number' ? profObj.experience_years : null,
      resumeUrl: anyRevealed ? (profObj?.resume_url ? String(profObj.resume_url) : null) : null,
      bio: String(profObj?.bio || '').slice(0, 320),
      skills: Array.from(new Set(rawSkills)).slice(0, 8),
      legalNameMatchStatus,
      disposition: chosenDisposition,
      highestStage,
      highestStageLabel:
        ATS_PIPELINE_STAGES.find((s) => s.id === highestStage)?.label || 'Verified Shortlist',
      highestTrueFitScore,
      latestDateIso: String(primary.created_at || new Date().toISOString()),
      interviewerName: latestInterviewer,
      interviewNote: latestNote,
      interviewNoteUpdatedAt: latestNoteUpdatedAt,
      latestScorecard: allScorecards[0] || null,
      scorecards: allScorecards,
      roleHistory,
    })
  }

  return {
    ok: true,
    records,
    allRoles,
    activeOpenRoles,
    knownInterviewers: Array.from(interviewerSet).sort((a, b) => a.localeCompare(b)),
  }
}
