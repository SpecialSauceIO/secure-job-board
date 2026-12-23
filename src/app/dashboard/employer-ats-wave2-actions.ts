'use server'

import crypto from 'node:crypto'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { extractProfessionalBridgeMeta } from '@/lib/inbound-shield'
import {
  AiInterviewBrief,
  BookingInviteEvent,
  FormalOfferMode,
  FormalOfferRecord,
  StructuredScorecard,
  formatCentralTimestamp,
  parseCompanyPortalConfig,
  resolveAtsStageForApplication,
  resolveOnFileDisposition,
  sanitizeHttpsUrlBasic,
  upsertPortalConfigInOrgDescription,
} from '@/lib/employer-ats'

import {
  EmployerAtsRole,
  canSeatAccessApplication,
  canSeatAccessJob,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'

async function getAuthenticatedEmployerContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' as const }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle()
  if (profile?.role !== 'employer') {
    return { error: 'Employer access required.' as const }
  }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role, organizations(*)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  if (!member?.organization_id) {
    return { error: 'Organization profile required.' as const }
  }

  const org: any = Array.isArray(member.organizations)
    ? member.organizations[0]
    : member.organizations

  const organizationId = String(member.organization_id)
  const policyVault = await readEmployerRbacPolicyVault(organizationId)
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any)?.role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: org?.description,
    policyVault,
  })
  const atsRole: EmployerAtsRole = seatAccess.legacyAtsRole
  const perms = seatAccess.permissions

  return {
    supabase,
    adminDb: getOpsServiceClient() || supabase,
    user,
    employerDisplayName: String(profile?.full_name || user.email || 'Hiring Team'),
    organizationId,
    org,
    atsRole,
    perms,
    seatAccess,
  }
}

async function dispatchWave2Email(params: {
  to: string
  subject: string
  html: string
  text: string
}) {
  const recipient = String(params.to || '').trim().toLowerCase()
  const resendKey = String(process.env.RESEND_API_KEY || '').trim()
  if (!resendKey || !recipient || !recipient.includes('@') || recipient.endsWith('@example.com')) {
    return { sent: false, skipped: true }
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'SpecialSauce.io <no-reply@specialsauce.io>',
        reply_to: 'support@specialsauce.io',
        to: [recipient],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    })
    return { sent: res.ok, skipped: false }
  } catch {
    return { sent: false, skipped: false }
  }
}

// ============================================================================
// 1. AI INTERVIEW BRIEF (3-BULLET FIT & GAP + 4 TAILORED PROMPTS)
// ============================================================================

export async function generateAiInterviewBriefAction(params: {
  applicationId: string
  forceRefresh?: boolean
}): Promise<{ ok: boolean; brief?: AiInterviewBrief; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, seatAccess } = ctx
  const { data: appRow } = await adminDb
    .from('applications')
    .select(
      `
      id,
      match_score,
      match_data,
      jobs!inner (
        id,
        title,
        work_model,
        description,
        employer_id,
        organization_id,
        structured_requirements
      ),
      profiles:candidate_id (
        full_name,
        experience_years,
        location,
        bio,
        skills,
        structured_skills
      )
    `
    )
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, error: 'Application not found.' }
  const briefJobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: briefJobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: briefJobObj?.employer_id,
      jobStructuredRequirements: briefJobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this dossier.' }
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}

  if (!params.forceRefresh && ssMeta.ai_interview_brief?.bullets?.length === 3) {
    return { ok: true, brief: ssMeta.ai_interview_brief as AiInterviewBrief }
  }

  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const profObj: any = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles

  const roleTitle = String(jobObj?.title || 'this role')
  const score = Math.round(Number(appRow.match_score ?? md.overall_score ?? 70))
  const matchedSkills: string[] = Array.isArray(md.matched_skills)
    ? md.matched_skills.map(String).filter(Boolean)
    : []
  const missingSkills: string[] = Array.isArray(md.missing_skills)
    ? md.missing_skills.map(String).filter(Boolean)
    : []

  const reqSkills: string[] = Array.isArray(jobObj?.structured_requirements)
    ? jobObj.structured_requirements
        .filter((r: any) => r && !r._ss_job_meta && (r.skill || r.name))
        .map((r: any) => String(r.skill || r.name).trim())
        .filter(Boolean)
    : []

  const topAligned = (matchedSkills.length > 0 ? matchedSkills : reqSkills).slice(0, 3)
  const topGap = missingSkills.slice(0, 2)
  const expYears =
    typeof profObj?.experience_years === 'number' ? profObj.experience_years : null

  const bullet1 =
    topAligned.length > 0
      ? `Verified Core Alignment (${score}% TrueFit™): Direct hands-on overlap with ${topAligned.join(', ')} for ${roleTitle}.`
      : `Verified Core Alignment (${score}% TrueFit™): Profile aligns with core responsibilities for ${roleTitle}.`

  const bullet2 =
    expYears !== null
      ? `Transferable & Execution Signal: Brings ${expYears} years of verified practical experience (${profObj?.location || 'US-based'}) with a government-ID verified profile ready for direct team collaboration.`
      : `Transferable & Execution Signal: Government-ID verified Professional with structured background aligned to ${String(jobObj?.work_model || 'hybrid')} execution.`

  const bullet3 =
    topGap.length > 0
      ? `Key Practical Area to Probe: Validate depth and recent production ownership in ${topGap.join(' and ')} to confirm ramp-up speed during the first 60 days.`
      : `Key Practical Area to Probe: Explore hands-on decision-making, trade-offs, and cross-team ownership on complex ${roleTitle} deliverables.`

  const primarySkill = topAligned[0] || roleTitle
  const secondarySkill = topAligned[1] || 'cross-functional delivery'
  const gapSkill = topGap[0] || 'scaling reliability and edge cases'

  const brief: AiInterviewBrief = {
    bullets: [bullet1, bullet2, bullet3],
    questions: [
      `Walk me through the most complex project where you owned ${primarySkill} end-to-end—what trade-offs did you make and how did you measure success?`,
      `How have you paired ${primarySkill} with ${secondarySkill} under tight timelines or shifting priorities?`,
      `Our ${roleTitle} role touches ${gapSkill}—tell me about the closest related problem you have solved and how you ramped up quickly.`,
      `In your first 60 days in this role, what would you inspect first to deliver measurable value for the team?`,
    ],
    generated_at: new Date().toISOString(),
    model: 'truefit-brief-v2',
  }

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      ai_interview_brief: brief,
    },
  }

  await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  revalidatePath('/dashboard/employer/pipeline')
  return { ok: true, brief }
}

// ============================================================================
// 2. 1-CLICK CALENDAR BOOKING INVITE (AUTO-ADVANCE TO INTERVIEWING)
// ============================================================================

export async function sendInterviewBookingInviteAction(params: {
  applicationId: string
  bookingUrl: string
  interviewerName?: string
  customMessage?: string
  saveToSeat?: boolean
}): Promise<{
  ok: boolean
  event?: BookingInviteEvent
  nextStage?: string
  error?: string
}> {
  const cleanAppId = String(params.applicationId || '').trim()
  const safeUrl = sanitizeHttpsUrlBasic(params.bookingUrl)
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }
  if (!safeUrl) {
    return {
      ok: false,
      error: 'Please enter a valid https:// calendar booking link (Calendly, Google Calendar, or Microsoft Bookings).',
    }
  }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, org, employerDisplayName, seatAccess } = ctx
  if (!seatAccess.capabilities.canMoveStagesAndAssign) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to schedule interviews or advance pipeline stages.',
    }
  }
  const { data: appRow } = await adminDb
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      status,
      match_data,
      jobs!inner (
        id,
        title,
        employer_id,
        organization_id,
        structured_requirements
      )
    `
    )
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, error: 'Application not found for your organization.' }
  const jobObjPerm: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: jobObjPerm?.id,
      applicationId: appRow.id,
      jobEmployerId: jobObjPerm?.employer_id,
      jobStructuredRequirements: jobObjPerm?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this dossier.' }
  }

  // Optionally save booking URL to current user's seat in [PORTAL_CFG:...]
  if (params.saveToSeat && user.email) {
    const portalCfg = parseCompanyPortalConfig(org || {})
    const emailKey = user.email.trim().toLowerCase()
    const existingSeat = portalCfg.seatSettings[emailKey] || {
      rolePreset: 'owner_full' as const,
      bookingUrl: null,
    }
    portalCfg.seatSettings[emailKey] = {
      ...existingSeat,
      bookingUrl: safeUrl,
    }
    const nextOrgDesc = upsertPortalConfigInOrgDescription(org?.description, portalCfg)
    await adminDb
      .from('organizations')
      .update({ description: nextOrgDesc })
      .eq('id', organizationId)
  }

  let recipientEmail = ''
  if (appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      recipientEmail = String(data?.user?.email || '').trim().toLowerCase()
    } catch {}
  }

  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const roleTitle = String(jobObj?.title || 'Open Role')
  const companyName = String(org?.name || 'Hiring Team')
  const interviewer = String(params.interviewerName || employerDisplayName)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 80)
  const customMsg = String(params.customMessage || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 600)

  const nowIso = new Date().toISOString()
  const event: BookingInviteEvent = {
    id: `inv_${crypto.randomBytes(6).toString('hex')}`,
    sent_at: nowIso,
    sent_by: interviewer,
    booking_url: safeUrl,
    recipient_email: recipientEmail || 'verified-professional',
  }

  if (recipientEmail) {
    const html = [
      `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
      `<p style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Interview Invitation · ${companyName}</p>`,
      `<h1 style="font-size:20px;margin:0 0 10px;color:#ffffff;">Schedule Your Interview for ${roleTitle}</h1>`,
      `<p style="font-size:14px;color:#cbd5e1;line-height:1.5;margin:0 0 14px;">${customMsg || `${interviewer} at ${companyName} would like to schedule an interview with you for the ${roleTitle} position.`}</p>`,
      `<a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#10b981;color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;font-size:14px;">Pick an Interview Time →</a>`,
      `<p style="font-size:12px;color:#94a3b8;margin-top:20px;">You can also track your application anytime at <a href="https://www.specialsauce.io/dashboard/applications" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/applications</a>.</p>`,
      `</div>`,
    ].join('')
    const text = `Interview Invitation from ${companyName} for ${roleTitle}\n\n${customMsg || `${interviewer} would like to schedule an interview with you.`}\n\nBook your time: ${safeUrl}\n\nTrack your application: https://www.specialsauce.io/dashboard/applications`

    await dispatchWave2Email({
      to: recipientEmail,
      subject: `Interview Invitation: ${roleTitle} at ${companyName}`,
      html,
      text,
    })
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const currentStage = resolveAtsStageForApplication(appRow)
  const shouldAdvanceToInterviewing =
    currentStage !== 'interviewing' && currentStage !== 'offer' && currentStage !== 'hired'
  const nextStage = shouldAdvanceToInterviewing ? 'interviewing' : currentStage

  const prevInvites: BookingInviteEvent[] = Array.isArray(ssMeta.booking_invites)
    ? ssMeta.booking_invites
    : []
  const prevNoteObj =
    ssMeta.interview_notes && typeof ssMeta.interview_notes === 'object'
      ? ssMeta.interview_notes
      : null
  const existingNoteText =
    typeof prevNoteObj?.note === 'string'
      ? prevNoteObj.note
      : typeof ssMeta.interview_notes === 'string'
      ? ssMeta.interview_notes
      : ''
  const logLine = `[${formatCentralTimestamp(nowIso)}] Interview booking link sent by ${interviewer}.`
  const combinedNote = existingNoteText
    ? `${existingNoteText}\n${logLine}`.slice(0, 1500)
    : logLine

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      ats_stage: nextStage,
      ats_stage_updated_at: nowIso,
      ats_stage_updated_by: user.id,
      interviewer_name: ssMeta.interviewer_name || interviewer,
      booking_invites: [event, ...prevInvites].slice(0, 15),
      interview_notes: {
        author: interviewer,
        note: combinedNote,
        updated_at: nowIso,
      },
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({
      status: 'accepted',
      match_data: nextMatchData,
    })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not record booking invite.' }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')
  revalidatePath('/dashboard/employer/company')

  return { ok: true, event, nextStage }
}

// ============================================================================
// 3. STRUCTURED INTERVIEW SCORECARDS (SYNCED TO ON-FILE ARCHIVE)
// ============================================================================

export async function saveStructuredScorecardAction(params: {
  applicationId: string
  signal: 'advance' | 'pass'
  ratings?: {
    role_skill_match: number
    problem_solving: number
    communication: number
    team_pace_fit: number
  }
  criteria?: Array<{ id: string; label: string; score: number }>
  templateName?: string
  takeaway?: string
  interviewerName?: string
}): Promise<{
  ok: boolean
  scorecard?: StructuredScorecard
  scorecards?: StructuredScorecard[]
  error?: string
}> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, employerDisplayName, seatAccess } = ctx
  if (!seatAccess.capabilities.canSubmitScorecards) {
    return { ok: false, error: 'Forbidden: Your seat does not have permission to submit scorecards.' }
  }
  const { data: appRow } = await adminDb
    .from('applications')
    .select('id, match_data, jobs!inner(id, employer_id, organization_id, structured_requirements)')
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, error: 'Application not found.' }
  const scJobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: scJobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: scJobObj?.employer_id,
      jobStructuredRequirements: scJobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this interview.' }
  }

  const clampRating = (n: number) => Math.max(1, Math.min(5, Math.round(Number(n) || 3)))

  const dynamicCriteria = Array.isArray(params.criteria)
    ? params.criteria
        .slice(0, 12)
        .map((c, idx) => ({
          id: String(c?.id || `crit_${idx + 1}`).trim().slice(0, 50) || `crit_${idx + 1}`,
          label: String(c?.label || '').replace(/[<>]/g, '').trim().slice(0, 60),
          score: clampRating(c?.score),
        }))
        .filter((c) => c.label.length > 0)
    : []

  const ratings = {
    role_skill_match: clampRating(
      params.ratings?.role_skill_match ??
        dynamicCriteria.find((c) => c.id === 'role_skill_match')?.score ??
        dynamicCriteria[0]?.score ??
        4
    ),
    problem_solving: clampRating(
      params.ratings?.problem_solving ??
        dynamicCriteria.find((c) => c.id === 'problem_solving')?.score ??
        dynamicCriteria[1]?.score ??
        4
    ),
    communication: clampRating(
      params.ratings?.communication ??
        dynamicCriteria.find((c) => c.id === 'communication')?.score ??
        dynamicCriteria[2]?.score ??
        4
    ),
    team_pace_fit: clampRating(
      params.ratings?.team_pace_fit ??
        dynamicCriteria.find((c) => c.id === 'team_pace_fit')?.score ??
        dynamicCriteria[3]?.score ??
        4
    ),
  }

  const avg =
    dynamicCriteria.length > 0
      ? Math.round(
          (dynamicCriteria.reduce((acc, c) => acc + c.score, 0) / dynamicCriteria.length) * 10
        ) / 10
      : Math.round(
          ((ratings.role_skill_match +
            ratings.problem_solving +
            ratings.communication +
            ratings.team_pace_fit) /
            4) *
            10
        ) / 10

  const interviewer = String(params.interviewerName || employerDisplayName)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 80)
  const takeaway = String(params.takeaway || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 2500)
  const templateName = params.templateName
    ? String(params.templateName).replace(/[<>]/g, '').trim().slice(0, 80)
    : undefined
  const nowIso = new Date().toISOString()

  const viewerEmail = String(user.email || '').trim().toLowerCase()
  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const prevScorecards: StructuredScorecard[] = Array.isArray(ssMeta.scorecards)
    ? ssMeta.scorecards
    : []

  const scorecard: StructuredScorecard = {
    id: `sc_${crypto.randomBytes(6).toString('hex')}`,
    signal: params.signal === 'pass' ? 'pass' : 'advance',
    ratings,
    ...(dynamicCriteria.length > 0 ? { criteria: dynamicCriteria } : {}),
    ...(templateName ? { template_name: templateName } : {}),
    average_score: avg,
    takeaway,
    interviewer_name: interviewer,
    interviewer_email: viewerEmail || undefined,
    created_at: nowIso,
    updated_at: nowIso,
  }

  const nextScorecards = [scorecard, ...prevScorecards].slice(0, 20)

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      interviewer_name: ssMeta.interviewer_name || interviewer,
      scorecards: nextScorecards,
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not save scorecard.' }

  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')
  return { ok: true, scorecard, scorecards: nextScorecards }
}

export async function deleteStructuredScorecardAction(params: {
  applicationId: string
  scorecardId: string
}): Promise<{ ok: boolean; scorecards?: StructuredScorecard[]; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  const cleanScId = String(params.scorecardId || '').trim()
  if (!cleanAppId || !cleanScId) {
    return { ok: false, error: 'Missing application or scorecard ID.' }
  }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, seatAccess } = ctx
  const { data: appRow } = await adminDb
    .from('applications')
    .select('id, match_data, jobs!inner(id, employer_id, organization_id, structured_requirements)')
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, error: 'Application not found.' }
  const scJobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: scJobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: scJobObj?.employer_id,
      jobStructuredRequirements: scJobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this dossier.' }
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const prevScorecards: StructuredScorecard[] = Array.isArray(ssMeta.scorecards)
    ? ssMeta.scorecards
    : []

  const target = prevScorecards.find((sc) => sc.id === cleanScId)
  if (!target) return { ok: false, error: 'Scorecard entry not found.' }

  const viewerEmail = String(user.email || '').trim().toLowerCase()
  const isAuthor =
    Boolean(viewerEmail) &&
    String(target.interviewer_email || '').trim().toLowerCase() === viewerEmail
  const canManageTeamScorecards = seatAccess.capabilities.canManageTeamScorecards

  if (!isAuthor && !canManageTeamScorecards) {
    return {
      ok: false,
      error: 'Forbidden: Only the scorecard author or a seat with Team Scorecard Management can remove this entry.',
    }
  }

  const nextScorecards = prevScorecards.filter((sc) => sc.id !== cleanScId)
  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      scorecards: nextScorecards,
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not delete scorecard.' }

  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')
  return { ok: true, scorecards: nextScorecards }
}

// ============================================================================
// 4. FORMAL W-2 OFFER / 1099 C2C ENGAGEMENT BUILDER & SEND
// ============================================================================

export async function sendFormalOfferAction(params: {
  applicationId: string
  mode: FormalOfferMode
  roleTitle: string
  compensation: string
  targetStartDate: string
  workArrangement: string
  reportingManager: string
  expirationDate: string
  letterBody: string
  includeContingency: boolean
}): Promise<{ ok: boolean; offer?: FormalOfferRecord; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const roleTitle = String(params.roleTitle || '').replace(/[<>]/g, '').trim().slice(0, 140)
  const compensation = String(params.compensation || '').replace(/[<>]/g, '').trim().slice(0, 140)
  const targetStartDate = String(params.targetStartDate || '').replace(/[<>]/g, '').trim().slice(0, 60)
  const workArrangement = String(params.workArrangement || '').replace(/[<>]/g, '').trim().slice(0, 140)
  const reportingManager = String(params.reportingManager || '').replace(/[<>]/g, '').trim().slice(0, 100)
  const expirationDate = String(params.expirationDate || '').replace(/[<>]/g, '').trim().slice(0, 60)
  const letterBody = String(params.letterBody || '').replace(/[<>]/g, '').trim().slice(0, 6000)

  if (!roleTitle || !compensation || !targetStartDate || !workArrangement || !reportingManager || !expirationDate || !letterBody) {
    return { ok: false, error: 'Please complete all 6 offer fields and the letter body before sending.' }
  }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, org, employerDisplayName, seatAccess } = ctx
  if (!seatAccess.capabilities.canSendOffersAndExportPayroll || !seatAccess.capabilities.canViewCompensationAndOffers) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to create or send formal offers.',
    }
  }
  const { data: appRow } = await adminDb
    .from('applications')
    .select('id, candidate_id, match_data, jobs!inner(id, employer_id, organization_id, structured_requirements)')
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, error: 'Application not found.' }
  const offerJobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: offerJobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: offerJobObj?.employer_id,
      jobStructuredRequirements: offerJobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this dossier.' }
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const prevOffer = ssMeta.formal_offer as FormalOfferRecord | undefined
  if (prevOffer?.status === 'signed') {
    return { ok: false, error: 'This offer has already been electronically signed and locked.' }
  }

  const mode: FormalOfferMode =
    params.mode === 'contractor_1099_c2c' ? 'contractor_1099_c2c' : 'w2_offer'
  const version = (prevOffer?.version || 0) + 1
  const nowIso = new Date().toISOString()
  const companyName = String(org?.name || 'Verified Employer')

  const canonicalPayload = JSON.stringify({
    applicationId: cleanAppId,
    version,
    mode,
    roleTitle,
    compensation,
    targetStartDate,
    workArrangement,
    reportingManager,
    expirationDate,
    letterBody,
    includeContingency: Boolean(params.includeContingency),
    companyName,
  })
  const contentSha256 = crypto.createHash('sha256').update(canonicalPayload).digest('hex')

  const offer: FormalOfferRecord = {
    id: `off_${crypto.randomBytes(6).toString('hex')}`,
    version,
    mode,
    status: 'pending_signature',
    role_title: roleTitle,
    compensation,
    target_start_date: targetStartDate,
    work_arrangement: workArrangement,
    reporting_manager: reportingManager,
    expiration_date: expirationDate,
    letter_body: letterBody,
    include_contingency: Boolean(params.includeContingency),
    content_sha256: contentSha256,
    sent_at: nowIso,
    sent_by: employerDisplayName,
    employer_org_name: companyName,
    signed_at: null,
    signed_at_cst: null,
    signed_legal_name: null,
    signer_user_id: null,
    declined_at: null,
    decline_note: null,
  }

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      ats_stage: 'offer',
      ats_stage_updated_at: nowIso,
      ats_stage_updated_by: user.id,
      formal_offer: offer,
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({
      status: 'accepted',
      is_revealed: true,
      match_data: nextMatchData,
    })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not send formal offer.' }

  // Notify Professional via Resend
  if (appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      const proEmail = String(data?.user?.email || '').trim().toLowerCase()
      if (proEmail) {
        const offerKindLabel =
          mode === 'contractor_1099_c2c'
            ? '1099 / C2C Engagement Summary'
            : 'Direct W-2 Offer Letter'
        const html = [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Formal ${offerKindLabel}</p>`,
          `<h1 style="font-size:20px;margin:0 0 8px;color:#ffffff;">${companyName} Sent You an Offer for ${roleTitle}</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;margin:0 0 14px;">Compensation: <strong>${compensation}</strong> · Target Start: <strong>${targetStartDate}</strong> · Expires: <strong>${expirationDate}</strong></p>`,
          `<a href="https://www.specialsauce.io/dashboard/applications" style="display:inline-block;padding:12px 20px;background:#10b981;color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;font-size:14px;">Review &amp; E-Sign in Your Portal →</a>`,
          `</div>`,
        ].join('')
        const text = `${companyName} sent you a formal ${offerKindLabel} for ${roleTitle}.\nCompensation: ${compensation}\nTarget Start: ${targetStartDate}\nExpires: ${expirationDate}\n\nReview and e-sign inside your SpecialSauce portal: https://www.specialsauce.io/dashboard/applications`

        await dispatchWave2Email({
          to: proEmail,
          subject: `Formal ${offerKindLabel}: ${roleTitle} at ${companyName}`,
          html,
          text,
        })
      }
    } catch {}
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/applications')
  return { ok: true, offer }
}

// ============================================================================
// 5. PROFESSIONAL PORTAL: IDENTITY-BACKED ELECTRONIC ACCEPTANCE / DECLINE
// ============================================================================

export async function respondToFormalOfferAction(params: {
  applicationId: string
  decision: 'accept' | 'decline'
  legalFullName?: string
  consentChecked?: boolean
  declineNote?: string
}): Promise<{ ok: boolean; offer?: FormalOfferRecord; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Unauthorized' }

  const adminDb = getOpsServiceClient() || supabase
  const [{ data: appRow }, { data: proProfile }] = await Promise.all([
    adminDb
      .from('applications')
      .select('id, candidate_id, job_id, match_data, jobs(id, title, employer_id, organization_id)')
      .eq('id', cleanAppId)
      .eq('candidate_id', user.id)
      .maybeSingle(),
    adminDb
      .from('profiles')
      .select('full_name, identity_verified, is_verified, structured_skills')
      .eq('id', user.id)
      .maybeSingle(),
  ])

  if (!appRow) return { ok: false, error: 'Offer record not found.' }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const existingOffer = ssMeta.formal_offer as FormalOfferRecord | undefined
  if (!existingOffer) return { ok: false, error: 'No formal offer exists on this application.' }
  if (existingOffer.status === 'signed') {
    return { ok: false, error: 'This offer has already been electronically signed and locked.' }
  }

  const nowIso = new Date().toISOString()
  const nowCst = formatCentralTimestamp(nowIso)

  let nextOffer: FormalOfferRecord
  let nextStage: 'hired' | 'offer' = 'offer'

  if (params.decision === 'accept') {
    const typedName = String(params.legalFullName || '').replace(/[<>]/g, '').trim().slice(0, 120)
    if (!typedName || typedName.length < 2) {
      return { ok: false, error: 'Please type your full legal name to sign electronically.' }
    }
    if (!params.consentChecked) {
      return { ok: false, error: 'Please check the electronic signature consent box before signing.' }
    }

    const reqHeaders = await headers()
    const rawIp =
      reqHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      reqHeaders.get('x-real-ip') ||
      'unknown'
    const rawUa = reqHeaders.get('user-agent') || 'unknown'
    const ipHash = crypto.createHash('sha256').update(`ss_ip:${rawIp}`).digest('hex').slice(0, 16)
    const uaFingerprint = crypto.createHash('sha256').update(`ss_ua:${rawUa}`).digest('hex').slice(0, 16)

    const proMeta = extractProfessionalBridgeMeta(proProfile?.structured_skills)
    const isIdVerified = Boolean(
      proProfile?.identity_verified === true || proProfile?.is_verified === true
    )

    nextOffer = {
      ...existingOffer,
      status: 'signed',
      signed_at: nowIso,
      signed_at_cst: nowCst,
      signed_legal_name: typedName,
      signer_user_id: user.id,
      signer_ip_hash: ipHash,
      signer_ua_fingerprint: uaFingerprint,
      signer_identity_verified: isIdVerified,
      signer_legal_name_match:
        md.legal_name_match_status || proMeta.legal_name_match_status || 'verified_on_file',
    }
    nextStage = 'hired'
  } else {
    const cleanDeclineNote = String(params.declineNote || '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 500)
    nextOffer = {
      ...existingOffer,
      status: 'declined',
      declined_at: nowIso,
      decline_note: cleanDeclineNote || null,
    }
  }

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      ats_stage: nextStage,
      ats_stage_updated_at: nowIso,
      ats_stage_updated_by: user.id,
      formal_offer: nextOffer,
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({
      status: 'accepted',
      match_data: nextMatchData,
    })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not record offer response.' }

  // Notify Employer via Resend
  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (jobObj?.employer_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(jobObj.employer_id))
      const empEmail = String(data?.user?.email || '').trim().toLowerCase()
      if (empEmail) {
        const subject =
          params.decision === 'accept'
            ? `Offer Signed & Accepted: ${nextOffer.signed_legal_name} for ${nextOffer.role_title}`
            : `Offer Declined: ${nextOffer.role_title}`
        const html =
          params.decision === 'accept'
            ? `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><p style="color:#34d399;font-size:12px;font-weight:700;text-transform:uppercase;">Signed Offer Locked</p><h1 style="font-size:20px;color:#fff;">${nextOffer.signed_legal_name} Accepted ${nextOffer.role_title}</h1><p style="font-size:14px;color:#cbd5e1;">Signed electronically on ${nowCst}. Your 1-Click Ready-for-Payroll New Hire Packet is now ready inside your Hiring Pipeline.</p><a href="https://www.specialsauce.io/dashboard/employer/pipeline" style="display:inline-block;padding:12px 20px;background:#10b981;color:#fff;font-weight:700;text-decoration:none;border-radius:10px;">Open Pipeline &amp; Download Payroll Packet →</a></div>`
            : `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><h1 style="font-size:18px;color:#fff;">Offer Declined for ${nextOffer.role_title}</h1><p style="font-size:14px;color:#cbd5e1;">${nextOffer.decline_note || 'The Professional declined the formal offer.'}</p><a href="https://www.specialsauce.io/dashboard/employer/pipeline" style="color:#38bdf8;">Return to Pipeline →</a></div>`

        await dispatchWave2Email({
          to: empEmail,
          subject,
          html,
          text: `${subject}\n\nOpen Pipeline: https://www.specialsauce.io/dashboard/employer/pipeline`,
        })
      }
    } catch {}
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')
  return { ok: true, offer: nextOffer }
}

// ============================================================================
// 6. POLITE AUTOMATED ANTI-GHOSTING CLOSURE WHEN A ROLE FILLS
// ============================================================================

export async function closeRoleAndNotifyRemainingApplicantsAction(params: {
  jobId: string
}): Promise<{
  ok: boolean
  closedCount?: number
  priorityNotifiedCount?: number
  standardNotifiedCount?: number
  error?: string
}> {
  const cleanJobId = String(params.jobId || '').trim()
  if (!cleanJobId) return { ok: false, error: 'Missing role ID.' }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, org, seatAccess } = ctx
  if (!seatAccess.capabilities.canMoveStagesAndAssign) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to close roles or notify applicants.',
    }
  }
  const { data: jobRow } = await adminDb
    .from('jobs')
    .select('id, title, is_active, employer_id, structured_requirements')
    .eq('id', cleanJobId)
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (!jobRow) return { ok: false, error: 'Role not found for your organization.' }
  if (
    !canSeatAccessJob({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: jobRow.id,
      jobEmployerId: jobRow.employer_id,
      structuredRequirements: jobRow.structured_requirements,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to close this role.' }
  }

  const nowIso = new Date().toISOString()
  const reqs = Array.isArray(jobRow.structured_requirements) ? jobRow.structured_requirements : []
  const prevMeta =
    reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
  const filteredReqs = reqs.filter(
    (r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true)
  )

  // Mark role filled/closed
  await adminDb
    .from('jobs')
    .update({
      is_active: false,
      structured_requirements: [
        ...filteredReqs,
        {
          ...prevMeta,
          _ss_job_meta: true,
          role_filled_at: nowIso,
          anti_ghosting_closed_at: nowIso,
        },
      ],
    })
    .eq('id', cleanJobId)
    .eq('organization_id', organizationId)

  const { data: roleApps } = await adminDb
    .from('applications')
    .select('id, candidate_id, status, match_data, profiles:candidate_id(full_name)')
    .eq('job_id', cleanJobId)

  const companyName = String(org?.name || 'The Hiring Team')
  const roleTitle = String(jobRow.title || 'this role')
  let closedCount = 0
  let priorityNotifiedCount = 0
  let standardNotifiedCount = 0

  for (const app of roleApps || []) {
    const stage = resolveAtsStageForApplication(app)
    if (stage === 'hired' || stage === 'archived') continue

    const md = app.match_data && typeof app.match_data === 'object' ? app.match_data : {}
    const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
    const alreadyNotified = Boolean(ssMeta.anti_ghosting_notified_at)
    const disposition = resolveOnFileDisposition(app)

    await adminDb
      .from('applications')
      .update({
        status: 'rejected',
        match_data: {
          ...md,
          _ss_meta: {
            ...ssMeta,
            ats_stage: 'archived',
            ats_stage_updated_at: nowIso,
            ats_stage_updated_by: user.id,
            on_file_disposition: disposition,
            anti_ghosting_notified_at: ssMeta.anti_ghosting_notified_at || nowIso,
          },
        },
      })
      .eq('id', app.id)

    closedCount++

    if (!alreadyNotified && app.candidate_id && adminDb.auth?.admin?.getUserById) {
      try {
        const { data } = await adminDb.auth.admin.getUserById(String(app.candidate_id))
        const proEmail = String(data?.user?.email || '').trim().toLowerCase()
        const profObj: any = Array.isArray(app.profiles) ? app.profiles[0] : app.profiles
        const firstName = String(profObj?.full_name || 'there').trim().split(/\s+/)[0] || 'there'

        if (disposition === 'priority_on_file') {
          priorityNotifiedCount++
          if (proEmail) {
            await dispatchWave2Email({
              to: proEmail,
              subject: `Update on ${roleTitle} at ${companyName} — Kept on Priority File`,
              html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><h1 style="font-size:18px;color:#fff;">Thank you, ${firstName}</h1><p style="font-size:14px;color:#cbd5e1;line-height:1.6;">We wanted to let you know directly that the <strong>${roleTitle}</strong> position at <strong>${companyName}</strong> has been filled.</p><p style="font-size:14px;color:#fde68a;line-height:1.6;">Because our team was impressed with your verified profile, we have marked you as <strong>Priority On File</strong> so you are first in line when similar openings launch.</p><p style="font-size:12px;color:#94a3b8;margin-top:16px;">Explore other verified roles anytime at <a href="https://www.specialsauce.io/dashboard/roles" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/roles</a>.</p></div>`,
              text: `Hi ${firstName},\n\nWe wanted to let you know directly that the ${roleTitle} position at ${companyName} has been filled. Because our team was impressed with your verified profile, we have kept you as Priority On File for upcoming openings.\n\nExplore other verified roles: https://www.specialsauce.io/dashboard/roles`,
            })
          }
        } else {
          standardNotifiedCount++
          if (proEmail) {
            await dispatchWave2Email({
              to: proEmail,
              subject: `Update on your application for ${roleTitle} at ${companyName}`,
              html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><h1 style="font-size:18px;color:#fff;">Thank you for applying, ${firstName}</h1><p style="font-size:14px;color:#cbd5e1;line-height:1.6;">We appreciate the time you spent sharing your verified profile for <strong>${roleTitle}</strong> at <strong>${companyName}</strong>. We have filled this position, and we wish you the very best in your next chapter.</p><p style="font-size:12px;color:#94a3b8;margin-top:16px;">Explore other verified roles at <a href="https://www.specialsauce.io/dashboard/roles" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/roles</a>.</p></div>`,
              text: `Hi ${firstName},\n\nThank you for sharing your verified profile for ${roleTitle} at ${companyName}. We have filled this position and appreciate your time.\n\nExplore other verified roles: https://www.specialsauce.io/dashboard/roles`,
            })
          }
        }
      } catch {}
    }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/roles')
  revalidatePath('/dashboard/employer/jobs')
  revalidatePath('/dashboard/employer/search')
  revalidatePath('/dashboard/applications')

  return {
    ok: true,
    closedCount,
    priorityNotifiedCount,
    standardNotifiedCount,
  }
}
