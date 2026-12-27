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
  extractRoleAtsMeta,
  formatCentralTimestamp,
  getFormalOfferModeLabel,
  isFormalOfferExpired,
  isValidIsoDateYmd,
  parseCompanyPortalConfig,
  resolveAtsStageForApplication,
  resolveOnFileDisposition,
  sanitizeHttpsUrlBasic,
  upsertPortalConfigInOrgDescription,
} from '@/lib/employer-ats'
import {
  DirectInterviewRecord,
  InterviewMeetingFormat,
  InterviewScheduleSlot,
  buildInterviewIcsPayload,
  buildInterviewSlot,
  getMeetingFormatLabel,
  sanitizeInterviewDuration,
  sanitizeInterviewTimezone,
} from '@/lib/interview-calendar'

import {
  EmployerAtsRole,
  canSeatAccessApplication,
  canSeatAccessJob,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import { haltActiveRoleAutoRenewal } from '@/lib/employer-billing-server'

function escapeHtmlWave2(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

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
  attachments?: Array<{
    filename: string
    content: string
    content_type?: string
  }>
}) {
  const recipient = String(params.to || '').trim().toLowerCase()
  const resendKey = String(process.env.RESEND_API_KEY || '').trim()
  if (!resendKey || !recipient || !recipient.includes('@') || recipient.endsWith('@example.com')) {
    return { sent: false, skipped: true }
  }
  try {
    const payload: Record<string, any> = {
      from: 'SpecialSauce.io <no-reply@specialsauce.io>',
      reply_to: 'support@specialsauce.io',
      to: [recipient],
      subject: params.subject,
      html: params.html,
      text: params.text,
    }
    if (Array.isArray(params.attachments) && params.attachments.length > 0) {
      payload.attachments = params.attachments
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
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
// 2B. DIRECT CALENDAR INVITE (.ICS) — CONFIRMED TIME (CALENDLY-FREE)
// ============================================================================

function validateDirectMeetingLocation(
  format: InterviewMeetingFormat,
  rawLocation: string
): { ok: true; location: string } | { ok: false; error: string } {
  const trimmed = String(rawLocation || '').replace(/[<>]/g, '').trim().slice(0, 400)
  if (!trimmed) {
    return {
      ok: false,
      error:
        format === 'video'
          ? 'Please provide an https:// video meeting link (Zoom, Google Meet, or Microsoft Teams).'
          : format === 'phone'
          ? 'Please enter phone call instructions or dial-in details.'
          : 'Please enter the on-site interview address or location.',
    }
  }
  if (format === 'video') {
    const safeUrl = sanitizeHttpsUrlBasic(trimmed)
    if (!safeUrl) {
      return {
        ok: false,
        error: 'Video meeting link must be a valid https:// URL.',
      }
    }
    return { ok: true, location: safeUrl }
  }
  return { ok: true, location: trimmed }
}

export async function sendDirectCalendarInviteAction(params: {
  applicationId: string
  dateYmd: string
  startTimeHm: string
  timezone?: string
  durationMinutes?: number
  meetingFormat: InterviewMeetingFormat
  meetingLocation: string
  prepNote?: string
  interviewerName?: string
}): Promise<{
  ok: boolean
  interview?: DirectInterviewRecord
  nextStage?: string
  error?: string
}> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const format: InterviewMeetingFormat =
    params.meetingFormat === 'phone' || params.meetingFormat === 'onsite'
      ? params.meetingFormat
      : 'video'
  const locCheck = validateDirectMeetingLocation(format, params.meetingLocation)
  if (!locCheck.ok) return { ok: false, error: locCheck.error }

  const timezone = sanitizeInterviewTimezone(params.timezone)
  const durationMinutes = sanitizeInterviewDuration(params.durationMinutes)
  const interviewId = `int_${crypto.randomBytes(6).toString('hex')}`
  const slot = buildInterviewSlot({
    id: `slot_${crypto.randomBytes(4).toString('hex')}`,
    dateYmd: String(params.dateYmd || '').trim(),
    startTimeHm: String(params.startTimeHm || '').trim(),
    timeZone: timezone,
    durationMinutes,
  })
  if (!slot) {
    return { ok: false, error: 'Please select a valid interview date and start time.' }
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
      is_revealed,
      match_data,
      jobs!inner (
        id,
        title,
        employer_id,
        organization_id,
        structured_requirements
      ),
      profiles:candidate_id (
        full_name
      )
    `
    )
    .eq('id', cleanAppId)
    .eq('jobs.organization_id', organizationId)
    .maybeSingle()

  if (!appRow) return { ok: false, error: 'Application not found for your organization.' }
  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: jobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this dossier.' }
  }

  const profObj: any = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles
  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const isStage2Revealed = Boolean(
    appRow.is_revealed === true ||
      md.direct_bridge_release === true ||
      md.candidate_vault_released === true
  )
  const roleAtsMeta = extractRoleAtsMeta(jobObj?.structured_requirements)
  const isConfidentialRole = roleAtsMeta.visibility_mode === 'confidential'
  const refId =
    md.reference_id || `SS-${String(appRow.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`

  const roleTitle = String(jobObj?.title || 'Open Role').replace(/[<>]/g, '').trim()
  const companyName = String(org?.name || 'Hiring Team').replace(/[<>]/g, '').trim()
  const stageSafeCompany =
    isConfidentialRole && !isStage2Revealed ? 'Verified Employer' : companyName
  const interviewer = String(params.interviewerName || employerDisplayName)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 80)
  const prepNote = String(params.prepNote || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 600)
  const proDisplayName = isStage2Revealed
    ? String(profObj?.full_name || `Verified Professional ${refId}`).replace(/[<>]/g, '').trim()
    : `Verified Professional ${refId}`

  const nowIso = new Date().toISOString()
  const record: DirectInterviewRecord = {
    id: interviewId,
    mode: 'direct_ics',
    status: 'confirmed',
    timezone,
    durationMinutes,
    meetingFormat: format,
    meetingLocation: locCheck.location,
    prepNote: prepNote || null,
    interviewerName: interviewer,
    employerOrgName: stageSafeCompany,
    roleTitle,
    sentByUserId: user.id,
    sentByEmail: user.email || null,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    confirmedSlot: slot,
    confirmedAtIso: nowIso,
    confirmedByUserId: user.id,
    icsUid: `ss-interview-${interviewId}@specialsauce.io`,
  }

  // Generate stage-safe RFC 5545 .ics attachments for each party
  const proIcs = buildInterviewIcsPayload({
    interviewId,
    roleTitle,
    employerOrgName: companyName,
    interviewerName: interviewer,
    professionalDisplayName: proDisplayName,
    referenceId: refId,
    isStage2Revealed,
    isConfidentialRole,
    recipientSide: 'professional',
    startIsoUtc: slot.startIsoUtc,
    endIsoUtc: slot.endIsoUtc,
    timezone,
    durationMinutes,
    meetingFormat: format,
    meetingLocation: locCheck.location,
    prepNote: prepNote || null,
    dtStampIsoUtc: nowIso,
  })
  const empIcs = buildInterviewIcsPayload({
    interviewId,
    roleTitle,
    employerOrgName: companyName,
    interviewerName: interviewer,
    professionalDisplayName: proDisplayName,
    referenceId: refId,
    isStage2Revealed,
    isConfidentialRole,
    recipientSide: 'employer',
    startIsoUtc: slot.startIsoUtc,
    endIsoUtc: slot.endIsoUtc,
    timezone,
    durationMinutes,
    meetingFormat: format,
    meetingLocation: locCheck.location,
    prepNote: prepNote || null,
    dtStampIsoUtc: nowIso,
  })

  let recipientEmail = ''
  if (appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      recipientEmail = String(data?.user?.email || '').trim().toLowerCase()
    } catch {}
  }

  const formatLabel = getMeetingFormatLabel(format)
  const emailPromises: Promise<any>[] = []

  if (recipientEmail) {
    emailPromises.push(
      dispatchWave2Email({
        to: recipientEmail,
        subject: `Confirmed Interview: ${roleTitle} — ${stageSafeCompany}`,
        html: [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Calendar Invite Attached (.ics) · ${stageSafeCompany}</p>`,
          `<h1 style="font-size:20px;margin:0 0 12px;color:#ffffff;">Interview Confirmed: ${roleTitle}</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>When:</strong> ${slot.displayLabel}</p>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Format:</strong> ${formatLabel} — ${locCheck.location}</p>`,
          prepNote
            ? `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 12px;"><strong>Prep Note:</strong> ${prepNote}</p>`
            : '',
          `<p style="font-size:13px;color:#94a3b8;margin-top:16px;">Open the attached <strong>interview-invite.ics</strong> file to add this interview directly to Google Calendar, Outlook, or Apple Calendar. Track your application at <a href="https://www.specialsauce.io/dashboard/applications" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/applications</a>.</p>`,
          `</div>`,
        ].join(''),
        text: `Interview Confirmed: ${roleTitle} — ${stageSafeCompany}\n\nWhen: ${slot.displayLabel}\nFormat: ${formatLabel}\nDetails: ${locCheck.location}${prepNote ? `\nPrep Note: ${prepNote}` : ''}\n\nAn interview-invite.ics calendar file is attached.\nTrack your application: https://www.specialsauce.io/dashboard/applications`,
        attachments: [
          {
            filename: 'interview-invite.ics',
            content: Buffer.from(proIcs, 'utf8').toString('base64'),
            content_type: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      })
    )
  }

  if (user.email) {
    emailPromises.push(
      dispatchWave2Email({
        to: user.email,
        subject: `Calendar Copy: Interview with ${proDisplayName} (${roleTitle})`,
        html: [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#38bdf8;font-weight:700;margin:0 0 8px;">Employer Calendar Copy (.ics)</p>`,
          `<h1 style="font-size:20px;margin:0 0 12px;color:#ffffff;">${roleTitle} — ${proDisplayName}</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>When:</strong> ${slot.displayLabel}</p>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Format:</strong> ${formatLabel} — ${locCheck.location}</p>`,
          prepNote
            ? `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 12px;"><strong>Prep Note:</strong> ${prepNote}</p>`
            : '',
          `<p style="font-size:13px;color:#94a3b8;margin-top:16px;">Open the attached <strong>interview-invite.ics</strong> file to add this interview to your calendar.</p>`,
          `</div>`,
        ].join(''),
        text: `Employer Calendar Copy: ${roleTitle} with ${proDisplayName}\n\nWhen: ${slot.displayLabel}\nFormat: ${formatLabel}\nDetails: ${locCheck.location}${prepNote ? `\nPrep Note: ${prepNote}` : ''}\n\nAn interview-invite.ics calendar file is attached.`,
        attachments: [
          {
            filename: 'interview-invite.ics',
            content: Buffer.from(empIcs, 'utf8').toString('base64'),
            content_type: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      })
    )
  }

  await Promise.all(emailPromises)

  const currentStage = resolveAtsStageForApplication(appRow)
  const shouldAdvanceToInterviewing =
    currentStage !== 'interviewing' && currentStage !== 'offer' && currentStage !== 'hired'
  const nextStage = shouldAdvanceToInterviewing ? 'interviewing' : currentStage

  const prevHistory: DirectInterviewRecord[] = Array.isArray(ssMeta.direct_interview_history)
    ? ssMeta.direct_interview_history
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
  const logLine = `[${formatCentralTimestamp(nowIso)}] Direct calendar invite (.ics) sent by ${interviewer} for ${slot.displayLabel}.`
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
      direct_interview: record,
      direct_interview_history: [record, ...prevHistory].slice(0, 10),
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

  if (error) {
    return { ok: false, error: error.message || 'Could not save direct calendar invite.' }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/employer/search')

  return { ok: true, interview: record, nextStage }
}

// ============================================================================
// 2C. PROPOSE INTERVIEW SLOTS (1 TO 3 OPTIONS) + PROFESSIONAL 1-CLICK CONFIRM
// ============================================================================

export async function proposeInterviewSlotsAction(params: {
  applicationId: string
  slots: Array<{ dateYmd: string; startTimeHm: string }>
  timezone?: string
  durationMinutes?: number
  meetingFormat: InterviewMeetingFormat
  meetingLocation: string
  prepNote?: string
  interviewerName?: string
}): Promise<{
  ok: boolean
  interview?: DirectInterviewRecord
  error?: string
}> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const rawSlots = Array.isArray(params.slots) ? params.slots : []
  if (rawSlots.length < 1 || rawSlots.length > 3) {
    return { ok: false, error: 'Please propose between 1 and 3 interview time options.' }
  }

  const format: InterviewMeetingFormat =
    params.meetingFormat === 'phone' || params.meetingFormat === 'onsite'
      ? params.meetingFormat
      : 'video'
  const locCheck = validateDirectMeetingLocation(format, params.meetingLocation)
  if (!locCheck.ok) return { ok: false, error: locCheck.error }

  const timezone = sanitizeInterviewTimezone(params.timezone)
  const durationMinutes = sanitizeInterviewDuration(params.durationMinutes)

  const seenKeys = new Set<string>()
  const builtSlots: InterviewScheduleSlot[] = []
  for (let i = 0; i < rawSlots.length; i++) {
    const d = String(rawSlots[i]?.dateYmd || '').trim()
    const t = String(rawSlots[i]?.startTimeHm || '').trim()
    const key = `${d}_${t}`
    if (seenKeys.has(key)) {
      return { ok: false, error: 'Each proposed slot must have a distinct date or start time.' }
    }
    seenKeys.add(key)
    const built = buildInterviewSlot({
      id: `slot_${i + 1}_${crypto.randomBytes(4).toString('hex')}`,
      dateYmd: d,
      startTimeHm: t,
      timeZone: timezone,
      durationMinutes,
    })
    if (!built) {
      return { ok: false, error: `Proposed option #${i + 1} has an invalid date or time.` }
    }
    builtSlots.push(built)
  }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, org, employerDisplayName, seatAccess } = ctx
  if (!seatAccess.capabilities.canMoveStagesAndAssign) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to propose interview times.',
    }
  }

  const { data: appRow } = await adminDb
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      status,
      is_revealed,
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
  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  if (
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: jobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return { ok: false, error: 'Forbidden: You do not have access to this dossier.' }
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const isStage2Revealed = Boolean(
    appRow.is_revealed === true ||
      md.direct_bridge_release === true ||
      md.candidate_vault_released === true
  )
  const roleAtsMeta = extractRoleAtsMeta(jobObj?.structured_requirements)
  const isConfidentialRole = roleAtsMeta.visibility_mode === 'confidential'

  const roleTitle = String(jobObj?.title || 'Open Role').replace(/[<>]/g, '').trim()
  const companyName = String(org?.name || 'Hiring Team').replace(/[<>]/g, '').trim()
  const stageSafeCompany =
    isConfidentialRole && !isStage2Revealed ? 'Verified Employer' : companyName
  const interviewer = String(params.interviewerName || employerDisplayName)
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 80)
  const prepNote = String(params.prepNote || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 600)

  const nowIso = new Date().toISOString()
  const interviewId = `int_${crypto.randomBytes(6).toString('hex')}`
  const record: DirectInterviewRecord = {
    id: interviewId,
    mode: 'proposed_slots',
    status: 'proposed',
    timezone,
    durationMinutes,
    meetingFormat: format,
    meetingLocation: locCheck.location,
    prepNote: prepNote || null,
    interviewerName: interviewer,
    employerOrgName: stageSafeCompany,
    roleTitle,
    sentByUserId: user.id,
    sentByEmail: user.email || null,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    proposedSlots: builtSlots,
    confirmedSlot: null,
    confirmedAtIso: null,
    confirmedByUserId: null,
    icsUid: `ss-interview-${interviewId}@specialsauce.io`,
  }

  let recipientEmail = ''
  if (appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      recipientEmail = String(data?.user?.email || '').trim().toLowerCase()
    } catch {}
  }

  if (recipientEmail) {
    const formatLabel = getMeetingFormatLabel(format)
    const slotListHtml = builtSlots
      .map(
        (s, idx) =>
          `<li style="margin:6px 0;color:#e2e8f0;"><strong>Option ${idx + 1}:</strong> ${s.displayLabel}</li>`
      )
      .join('')
    const slotListText = builtSlots
      .map((s, idx) => `- Option ${idx + 1}: ${s.displayLabel}`)
      .join('\n')

    await dispatchWave2Email({
      to: recipientEmail,
      subject: `Choose Your Interview Time: ${roleTitle} — ${stageSafeCompany}`,
      html: [
        `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
        `<p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#38bdf8;font-weight:700;margin:0 0 8px;">1-Click Interview Slot Selection · ${stageSafeCompany}</p>`,
        `<h1 style="font-size:20px;margin:0 0 12px;color:#ffffff;">Pick Your Preferred Interview Time</h1>`,
        `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 12px;">The hiring team for <strong>${roleTitle}</strong> (${formatLabel}) proposed the following options:</p>`,
        `<ul style="padding-left:18px;margin:0 0 16px;font-size:14px;">${slotListHtml}</ul>`,
        prepNote
          ? `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 14px;"><strong>Prep Note:</strong> ${prepNote}</p>`
          : '',
        `<a href="https://www.specialsauce.io/dashboard/applications" style="display:inline-block;padding:12px 20px;background:#10b981;color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;font-size:14px;">Confirm a Time Slot in 1 Click →</a>`,
        `<p style="font-size:12px;color:#94a3b8;margin-top:16px;">Once you confirm a slot inside your SpecialSauce dashboard, a calendar invite (.ics) will be emailed automatically to both sides.</p>`,
        `</div>`,
      ].join(''),
      text: `Pick Your Preferred Interview Time for ${roleTitle} — ${stageSafeCompany}\n\nFormat: ${formatLabel}\nOptions:\n${slotListText}${prepNote ? `\n\nPrep Note: ${prepNote}` : ''}\n\nConfirm a slot in 1 click at: https://www.specialsauce.io/dashboard/applications`,
    })
  }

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
  const logLine = `[${formatCentralTimestamp(nowIso)}] ${builtSlots.length} interview time option${builtSlots.length === 1 ? '' : 's'} proposed by ${interviewer}.`
  const combinedNote = existingNoteText
    ? `${existingNoteText}\n${logLine}`.slice(0, 1500)
    : logLine

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      interviewer_name: ssMeta.interviewer_name || interviewer,
      direct_interview: record,
      interview_notes: {
        author: interviewer,
        note: combinedNote,
        updated_at: nowIso,
      },
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  if (error) {
    return { ok: false, error: error.message || 'Could not save proposed interview slots.' }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/employer/pipeline')

  return { ok: true, interview: record }
}

export async function confirmProposedInterviewSlotAction(params: {
  applicationId: string
  slotId: string
}): Promise<{
  ok: boolean
  interview?: DirectInterviewRecord
  error?: string
}> {
  const cleanAppId = String(params.applicationId || '').trim()
  const cleanSlotId = String(params.slotId || '').trim()
  if (!cleanAppId || !cleanSlotId) {
    return { ok: false, error: 'Missing application or time slot selection.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Please sign in to confirm your interview time.' }

  const adminDb = getOpsServiceClient() || supabase
  const { data: appRow } = await adminDb
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      status,
      is_revealed,
      match_data,
      jobs!inner (
        id,
        title,
        organization_id,
        structured_requirements,
        organizations:organization_id (
          name
        )
      ),
      profiles:candidate_id (
        full_name
      )
    `
    )
    .eq('id', cleanAppId)
    .eq('candidate_id', user.id)
    .maybeSingle()

  if (!appRow) {
    return { ok: false, error: 'Application not found for your account.' }
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const ssMeta = md._ss_meta && typeof md._ss_meta === 'object' ? md._ss_meta : {}
  const existing = ssMeta.direct_interview as DirectInterviewRecord | undefined

  if (!existing || existing.mode !== 'proposed_slots') {
    return { ok: false, error: 'No proposed interview slots are pending for this application.' }
  }
  if (existing.status === 'confirmed' && existing.confirmedSlot) {
    return {
      ok: false,
      error: `An interview time (${existing.confirmedSlot.displayLabel}) has already been confirmed.`,
    }
  }

  const chosenSlot = (existing.proposedSlots || []).find((s) => s.id === cleanSlotId)
  if (!chosenSlot) {
    return { ok: false, error: 'Selected interview time slot was not found.' }
  }

  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const orgObj: any = Array.isArray(jobObj?.organizations)
    ? jobObj.organizations[0]
    : jobObj?.organizations
  const profObj: any = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles

  const isStage2Revealed = Boolean(
    appRow.is_revealed === true ||
      md.direct_bridge_release === true ||
      md.candidate_vault_released === true
  )
  const roleAtsMeta = extractRoleAtsMeta(jobObj?.structured_requirements)
  const isConfidentialRole = roleAtsMeta.visibility_mode === 'confidential'
  const refId =
    md.reference_id || `SS-${String(appRow.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`

  const roleTitle = String(existing.roleTitle || jobObj?.title || 'Open Role')
  const companyName = String(orgObj?.name || existing.employerOrgName || 'Hiring Team')
  const stageSafeCompany =
    isConfidentialRole && !isStage2Revealed ? 'Verified Employer' : companyName
  const proDisplayName = isStage2Revealed
    ? String(profObj?.full_name || `Verified Professional ${refId}`).replace(/[<>]/g, '').trim()
    : `Verified Professional ${refId}`

  const nowIso = new Date().toISOString()
  const confirmedRecord: DirectInterviewRecord = {
    ...existing,
    status: 'confirmed',
    confirmedSlot: chosenSlot,
    confirmedAtIso: nowIso,
    confirmedByUserId: user.id,
    updatedAtIso: nowIso,
  }

  const proIcs = buildInterviewIcsPayload({
    interviewId: confirmedRecord.id,
    roleTitle,
    employerOrgName: companyName,
    interviewerName: confirmedRecord.interviewerName,
    professionalDisplayName: proDisplayName,
    referenceId: refId,
    isStage2Revealed,
    isConfidentialRole,
    recipientSide: 'professional',
    startIsoUtc: chosenSlot.startIsoUtc,
    endIsoUtc: chosenSlot.endIsoUtc,
    timezone: confirmedRecord.timezone,
    durationMinutes: confirmedRecord.durationMinutes,
    meetingFormat: confirmedRecord.meetingFormat,
    meetingLocation: confirmedRecord.meetingLocation,
    prepNote: confirmedRecord.prepNote,
    dtStampIsoUtc: nowIso,
  })
  const empIcs = buildInterviewIcsPayload({
    interviewId: confirmedRecord.id,
    roleTitle,
    employerOrgName: companyName,
    interviewerName: confirmedRecord.interviewerName,
    professionalDisplayName: proDisplayName,
    referenceId: refId,
    isStage2Revealed,
    isConfidentialRole,
    recipientSide: 'employer',
    startIsoUtc: chosenSlot.startIsoUtc,
    endIsoUtc: chosenSlot.endIsoUtc,
    timezone: confirmedRecord.timezone,
    durationMinutes: confirmedRecord.durationMinutes,
    meetingFormat: confirmedRecord.meetingFormat,
    meetingLocation: confirmedRecord.meetingLocation,
    prepNote: confirmedRecord.prepNote,
    dtStampIsoUtc: nowIso,
  })

  const currentStage = resolveAtsStageForApplication(appRow)
  const shouldAdvanceToInterviewing =
    currentStage !== 'interviewing' && currentStage !== 'offer' && currentStage !== 'hired'
  const nextStage = shouldAdvanceToInterviewing ? 'interviewing' : currentStage

  const prevHistory: DirectInterviewRecord[] = Array.isArray(ssMeta.direct_interview_history)
    ? ssMeta.direct_interview_history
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
  const logLine = `[${formatCentralTimestamp(nowIso)}] Interview time confirmed by ${proDisplayName}: ${chosenSlot.displayLabel}.`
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
      direct_interview: confirmedRecord,
      direct_interview_history: [confirmedRecord, ...prevHistory].slice(0, 10),
      interview_notes: {
        author: confirmedRecord.interviewerName,
        note: combinedNote,
        updated_at: nowIso,
      },
    },
  }

  const { error: updErr } = await adminDb
    .from('applications')
    .update({
      status: 'accepted',
      match_data: nextMatchData,
    })
    .eq('id', cleanAppId)
    .eq('candidate_id', user.id)

  if (updErr) {
    return { ok: false, error: updErr.message || 'Could not confirm interview slot.' }
  }

  // Resolve Employer recipient email
  let employerEmail = String(confirmedRecord.sentByEmail || '').trim().toLowerCase()
  if (!employerEmail && confirmedRecord.sentByUserId && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(confirmedRecord.sentByUserId))
      employerEmail = String(data?.user?.email || '').trim().toLowerCase()
    } catch {}
  }

  const formatLabel = getMeetingFormatLabel(confirmedRecord.meetingFormat)
  const emailPromises: Promise<any>[] = []

  if (user.email) {
    emailPromises.push(
      dispatchWave2Email({
        to: user.email,
        subject: `Interview Confirmed: ${roleTitle} — ${stageSafeCompany}`,
        html: [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Calendar Invite Attached (.ics) · ${stageSafeCompany}</p>`,
          `<h1 style="font-size:20px;margin:0 0 12px;color:#ffffff;">Your Interview Time Is Confirmed</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Role:</strong> ${roleTitle}</p>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>When:</strong> ${chosenSlot.displayLabel}</p>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Format:</strong> ${formatLabel} — ${confirmedRecord.meetingLocation}</p>`,
          confirmedRecord.prepNote
            ? `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 12px;"><strong>Prep Note:</strong> ${confirmedRecord.prepNote}</p>`
            : '',
          `<p style="font-size:13px;color:#94a3b8;margin-top:16px;">Open the attached <strong>interview-invite.ics</strong> file to add this event to your calendar.</p>`,
          `</div>`,
        ].join(''),
        text: `Your Interview Time Is Confirmed\n\nRole: ${roleTitle} (${stageSafeCompany})\nWhen: ${chosenSlot.displayLabel}\nFormat: ${formatLabel}\nDetails: ${confirmedRecord.meetingLocation}${confirmedRecord.prepNote ? `\nPrep Note: ${confirmedRecord.prepNote}` : ''}\n\nAn interview-invite.ics calendar file is attached.`,
        attachments: [
          {
            filename: 'interview-invite.ics',
            content: Buffer.from(proIcs, 'utf8').toString('base64'),
            content_type: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      })
    )
  }

  if (employerEmail) {
    emailPromises.push(
      dispatchWave2Email({
        to: employerEmail,
        subject: `Slot Confirmed: ${proDisplayName} — ${roleTitle}`,
        html: [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Interview Confirmed (.ics Attached)</p>`,
          `<h1 style="font-size:20px;margin:0 0 12px;color:#ffffff;">${proDisplayName} Confirmed an Interview Time</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Role:</strong> ${roleTitle}</p>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Confirmed Slot:</strong> ${chosenSlot.displayLabel}</p>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 10px;"><strong>Format:</strong> ${formatLabel} — ${confirmedRecord.meetingLocation}</p>`,
          `<p style="font-size:13px;color:#94a3b8;margin-top:16px;">Open the attached <strong>interview-invite.ics</strong> file to add this interview to your calendar, or open the applicant profile in <a href="https://www.specialsauce.io/dashboard/employer/pipeline" style="color:#38bdf8;">Hiring Pipeline</a>.</p>`,
          `</div>`,
        ].join(''),
        text: `${proDisplayName} confirmed an interview time for ${roleTitle}.\n\nWhen: ${chosenSlot.displayLabel}\nFormat: ${formatLabel}\nDetails: ${confirmedRecord.meetingLocation}\n\nAn interview-invite.ics calendar file is attached.`,
        attachments: [
          {
            filename: 'interview-invite.ics',
            content: Buffer.from(empIcs, 'utf8').toString('base64'),
            content_type: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      })
    )
  }

  await Promise.all(emailPromises)

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/employer/pipeline')

  return { ok: true, interview: confirmedRecord }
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
// 4. FORMAL W-2 / CONTRACT-TO-HIRE / 1099 C2C OFFER BUILDER, SEND, EXTEND & WITHDRAW
// ============================================================================

function computeFormalOfferContentSha256(params: {
  applicationId: string
  version: number
  mode: FormalOfferMode
  roleTitle: string
  compensation: string
  targetStartDate: string
  workArrangement: string
  reportingManager: string
  expirationDate: string
  contractDuration?: string | null
  conversionTerms?: string | null
  letterBody: string
  includeContingency: boolean
  companyName: string
}): string {
  const canonicalPayload = JSON.stringify({
    applicationId: params.applicationId,
    version: params.version,
    mode: params.mode,
    roleTitle: params.roleTitle,
    compensation: params.compensation,
    targetStartDate: params.targetStartDate,
    workArrangement: params.workArrangement,
    reportingManager: params.reportingManager,
    expirationDate: params.expirationDate,
    ...(params.mode === 'contract_to_hire'
      ? {
          contractDuration: params.contractDuration || '',
          conversionTerms: params.conversionTerms || '',
        }
      : {}),
    letterBody: params.letterBody,
    includeContingency: Boolean(params.includeContingency),
    companyName: params.companyName,
  })
  return crypto.createHash('sha256').update(canonicalPayload).digest('hex')
}

export async function sendFormalOfferAction(params: {
  applicationId: string
  mode: FormalOfferMode
  roleTitle: string
  compensation: string
  targetStartDate: string
  workArrangement: string
  reportingManager: string
  expirationDate: string
  contractDuration?: string
  conversionTerms?: string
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
  const contractDuration = String(params.contractDuration || '').replace(/[<>]/g, '').trim().slice(0, 120)
  const conversionTerms = String(params.conversionTerms || '').replace(/[<>]/g, '').trim().slice(0, 240)
  const letterBody = String(params.letterBody || '').replace(/[<>]/g, '').trim().slice(0, 6000)

  if (!roleTitle || !compensation || !targetStartDate || !workArrangement || !reportingManager || !expirationDate || !letterBody) {
    return { ok: false, error: 'Please complete all required offer fields and the letter body before sending.' }
  }

  if (isValidIsoDateYmd(expirationDate) && isFormalOfferExpired(expirationDate)) {
    return {
      ok: false,
      error: 'Offer expiration date cannot be in the past. Choose today or a future date (Central Time).',
    }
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
    params.mode === 'contractor_1099_c2c'
      ? 'contractor_1099_c2c'
      : params.mode === 'contract_to_hire'
      ? 'contract_to_hire'
      : 'w2_offer'

  if (mode === 'contract_to_hire' && (!contractDuration || !conversionTerms)) {
    return {
      ok: false,
      error: 'Please enter the initial contract period and target Direct W-2 conversion terms for a Contract-to-Hire offer.',
    }
  }

  const version = (prevOffer?.version || 0) + 1
  const nowIso = new Date().toISOString()
  const companyName = String(org?.name || 'Verified Employer')

  const contentSha256 = computeFormalOfferContentSha256({
    applicationId: cleanAppId,
    version,
    mode,
    roleTitle,
    compensation,
    targetStartDate,
    workArrangement,
    reportingManager,
    expirationDate,
    contractDuration: mode === 'contract_to_hire' ? contractDuration : null,
    conversionTerms: mode === 'contract_to_hire' ? conversionTerms : null,
    letterBody,
    includeContingency: Boolean(params.includeContingency),
    companyName,
  })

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
    ...(mode === 'contract_to_hire'
      ? {
          contract_duration: contractDuration,
          conversion_terms: conversionTerms,
        }
      : {}),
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
    withdrawn_at: null,
    withdrawn_by: null,
    deadline_extended_at: null,
    deadline_extended_by: null,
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
        const offerKindLabel = getFormalOfferModeLabel(mode)
        const c2hExtraHtml =
          mode === 'contract_to_hire'
            ? `<p style="font-size:13px;color:#cbd5e1;margin:0 0 12px;">Initial Contract Period: <strong>${contractDuration}</strong> · Target Direct W-2 Conversion: <strong>${conversionTerms}</strong></p>`
            : ''
        const c2hExtraText =
          mode === 'contract_to_hire'
            ? `\nInitial Contract Period: ${contractDuration}\nTarget Direct W-2 Conversion: ${conversionTerms}`
            : ''
        const html = [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Formal ${offerKindLabel}</p>`,
          `<h1 style="font-size:20px;margin:0 0 8px;color:#ffffff;">${companyName} Sent You an Offer for ${roleTitle}</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;margin:0 0 10px;">Compensation: <strong>${compensation}</strong> · Target Start: <strong>${targetStartDate}</strong> · Expires: <strong>${expirationDate} (11:59 PM CT)</strong></p>`,
          c2hExtraHtml,
          `<a href="https://www.specialsauce.io/dashboard/applications" style="display:inline-block;padding:12px 20px;background:#10b981;color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;font-size:14px;">Review &amp; E-Sign in Your Portal →</a>`,
          `</div>`,
        ].join('')
        const text = `${companyName} sent you a formal ${offerKindLabel} for ${roleTitle}.\nCompensation: ${compensation}${c2hExtraText}\nTarget Start: ${targetStartDate}\nExpires: ${expirationDate} (11:59 PM CT)\n\nReview and e-sign inside your SpecialSauce portal: https://www.specialsauce.io/dashboard/applications`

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

export async function extendFormalOfferDeadlineAction(params: {
  applicationId: string
  newExpirationDate: string
}): Promise<{ ok: boolean; offer?: FormalOfferRecord; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  const newExpirationDate = String(params.newExpirationDate || '').replace(/[<>]/g, '').trim().slice(0, 60)
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }
  if (!isValidIsoDateYmd(newExpirationDate) || isFormalOfferExpired(newExpirationDate)) {
    return {
      ok: false,
      error: 'Please choose a valid today-or-future expiration date (YYYY-MM-DD, Central Time).',
    }
  }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, employerDisplayName, seatAccess } = ctx
  if (!seatAccess.capabilities.canSendOffersAndExportPayroll || !seatAccess.capabilities.canViewCompensationAndOffers) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to update formal offer deadlines.',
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
  const existingOffer = ssMeta.formal_offer as FormalOfferRecord | undefined
  if (!existingOffer) return { ok: false, error: 'No formal offer found on this application.' }
  if (existingOffer.status === 'signed') {
    return { ok: false, error: 'Signed offers are locked and cannot have their expiration date changed.' }
  }
  if (existingOffer.status === 'withdrawn') {
    return { ok: false, error: 'This offer was withdrawn. Send a revised offer to extend new terms.' }
  }

  const nowIso = new Date().toISOString()
  const updatedSha = computeFormalOfferContentSha256({
    applicationId: cleanAppId,
    version: existingOffer.version,
    mode: existingOffer.mode,
    roleTitle: existingOffer.role_title,
    compensation: existingOffer.compensation,
    targetStartDate: existingOffer.target_start_date,
    workArrangement: existingOffer.work_arrangement,
    reportingManager: existingOffer.reporting_manager,
    expirationDate: newExpirationDate,
    contractDuration: existingOffer.contract_duration,
    conversionTerms: existingOffer.conversion_terms,
    letterBody: existingOffer.letter_body,
    includeContingency: existingOffer.include_contingency,
    companyName: existingOffer.employer_org_name,
  })

  const nextOffer: FormalOfferRecord = {
    ...existingOffer,
    status: 'pending_signature',
    expiration_date: newExpirationDate,
    content_sha256: updatedSha,
    deadline_extended_at: nowIso,
    deadline_extended_by: employerDisplayName,
  }

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      formal_offer: nextOffer,
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not extend offer deadline.' }

  // Send polite Resend update email to Professional
  if (appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      const proEmail = String(data?.user?.email || '').trim().toLowerCase()
      if (proEmail) {
        const html = [
          `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;border:1px solid #1e293b;">`,
          `<p style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Offer Deadline Updated · ${existingOffer.employer_org_name}</p>`,
          `<h1 style="font-size:20px;margin:0 0 8px;color:#ffffff;">Updated Deadline for ${existingOffer.role_title}</h1>`,
          `<p style="font-size:14px;color:#cbd5e1;line-height:1.6;margin:0 0 14px;">${existingOffer.employer_org_name} has updated the expiration deadline for your formal offer to <strong>${newExpirationDate} (11:59 PM Central Time)</strong>. You can review and sign electronically anytime before the updated deadline.</p>`,
          `<a href="https://www.specialsauce.io/dashboard/applications" style="display:inline-block;padding:12px 20px;background:#10b981;color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;font-size:14px;">Review &amp; E-Sign in Your Portal →</a>`,
          `</div>`,
        ].join('')
        const text = `${existingOffer.employer_org_name} updated the expiration deadline for your ${existingOffer.role_title} offer to ${newExpirationDate} (11:59 PM Central Time).\n\nReview and e-sign in your SpecialSauce portal: https://www.specialsauce.io/dashboard/applications`

        await dispatchWave2Email({
          to: proEmail,
          subject: `Offer Deadline Updated: ${existingOffer.role_title} at ${existingOffer.employer_org_name}`,
          html,
          text,
        })
      }
    } catch {}
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/applications')
  return { ok: true, offer: nextOffer }
}

export async function withdrawFormalOfferAction(params: {
  applicationId: string
}): Promise<{ ok: boolean; offer?: FormalOfferRecord; error?: string }> {
  const cleanAppId = String(params.applicationId || '').trim()
  if (!cleanAppId) return { ok: false, error: 'Missing application ID.' }

  const ctx = await getAuthenticatedEmployerContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, user, organizationId, employerDisplayName, seatAccess } = ctx
  if (!seatAccess.capabilities.canSendOffersAndExportPayroll || !seatAccess.capabilities.canViewCompensationAndOffers) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to withdraw formal offers.',
    }
  }

  const { data: appRow } = await adminDb
    .from('applications')
    .select('id, match_data, jobs!inner(id, employer_id, organization_id, structured_requirements)')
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
  const existingOffer = ssMeta.formal_offer as FormalOfferRecord | undefined
  if (!existingOffer) return { ok: false, error: 'No formal offer found on this application.' }
  if (existingOffer.status === 'signed') {
    return { ok: false, error: 'Signed offers are locked and cannot be withdrawn.' }
  }

  const nowIso = new Date().toISOString()
  const nextOffer: FormalOfferRecord = {
    ...existingOffer,
    status: 'withdrawn',
    withdrawn_at: nowIso,
    withdrawn_by: employerDisplayName,
  }

  const nextMatchData = {
    ...md,
    _ss_meta: {
      ...ssMeta,
      formal_offer: nextOffer,
    },
  }

  const { error } = await adminDb
    .from('applications')
    .update({ match_data: nextMatchData })
    .eq('id', cleanAppId)

  if (error) return { ok: false, error: error.message || 'Could not withdraw formal offer.' }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/pipeline')
  revalidatePath('/dashboard/applications')
  return { ok: true, offer: nextOffer }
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
  if (existingOffer.status === 'withdrawn') {
    return {
      ok: false,
      error:
        'This offer has been withdrawn by the hiring team and can no longer be signed. Please message the hiring team in Secure Chat if you have questions or need an updated offer.',
    }
  }
  if (params.decision === 'accept' && isFormalOfferExpired(existingOffer.expiration_date)) {
    return {
      ok: false,
      error: `This offer expired after ${existingOffer.expiration_date} (11:59 PM Central Time) and can no longer be signed. Please message the hiring team in Secure Chat if you need an updated deadline.`,
    }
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
        const safeSignerName = escapeHtmlWave2(nextOffer.signed_legal_name || 'Verified Professional')
        const safeOfferRoleTitle = escapeHtmlWave2(nextOffer.role_title)
        const safeDeclineNote = escapeHtmlWave2(
          nextOffer.decline_note || 'The Professional declined the formal offer.'
        )
        const html =
          params.decision === 'accept'
            ? `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><p style="color:#34d399;font-size:12px;font-weight:700;text-transform:uppercase;">Signed Offer Locked</p><h1 style="font-size:20px;color:#fff;">${safeSignerName} Accepted ${safeOfferRoleTitle}</h1><p style="font-size:14px;color:#cbd5e1;">Signed electronically on ${escapeHtmlWave2(nowCst)}. Your 1-Click Ready-for-Payroll New Hire Packet is now ready inside your Hiring Pipeline.</p><a href="https://www.specialsauce.io/dashboard/employer/pipeline" style="display:inline-block;padding:12px 20px;background:#10b981;color:#fff;font-weight:700;text-decoration:none;border-radius:10px;">Open Pipeline &amp; Download Payroll Packet →</a></div>`
            : `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><h1 style="font-size:18px;color:#fff;">Offer Declined for ${safeOfferRoleTitle}</h1><p style="font-size:14px;color:#cbd5e1;">${safeDeclineNote}</p><a href="https://www.specialsauce.io/dashboard/employer/pipeline" style="color:#38bdf8;">Return to Pipeline →</a></div>`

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

  // Mark role filled/closed, halt $149 30-day auto-renewal, and return unused paid check packs to company reserve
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

  await haltActiveRoleAutoRenewal({
    adminDb,
    organizationId,
    jobId: cleanJobId,
  })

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

        const safeFirstName = escapeHtmlWave2(firstName)
        const safeRoleTitle = escapeHtmlWave2(roleTitle)
        const safeCompanyName = escapeHtmlWave2(companyName)

        if (disposition === 'priority_on_file') {
          priorityNotifiedCount++
          if (proEmail) {
            await dispatchWave2Email({
              to: proEmail,
              subject: `Update on ${roleTitle} at ${companyName} — Kept on Priority File`,
              html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><h1 style="font-size:18px;color:#fff;">Thank you, ${safeFirstName}</h1><p style="font-size:14px;color:#cbd5e1;line-height:1.6;">We wanted to let you know directly that the <strong>${safeRoleTitle}</strong> position at <strong>${safeCompanyName}</strong> has been filled.</p><p style="font-size:14px;color:#fde68a;line-height:1.6;">Because our team was impressed with your verified profile, we have marked you as <strong>Priority On File</strong> so you are first in line when similar openings launch.</p><p style="font-size:12px;color:#94a3b8;margin-top:16px;">Explore other verified roles anytime at <a href="https://www.specialsauce.io/dashboard/roles" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/roles</a>.</p></div>`,
              text: `Hi ${firstName},\n\nWe wanted to let you know directly that the ${roleTitle} position at ${companyName} has been filled. Because our team was impressed with your verified profile, we have kept you as Priority On File for upcoming openings.\n\nExplore other verified roles: https://www.specialsauce.io/dashboard/roles`,
            })
          }
        } else {
          standardNotifiedCount++
          if (proEmail) {
            await dispatchWave2Email({
              to: proEmail,
              subject: `Update on your application for ${roleTitle} at ${companyName}`,
              html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;"><h1 style="font-size:18px;color:#fff;">Thank you for applying, ${safeFirstName}</h1><p style="font-size:14px;color:#cbd5e1;line-height:1.6;">We appreciate the time you spent sharing your verified profile for <strong>${safeRoleTitle}</strong> at <strong>${safeCompanyName}</strong>. We have filled this position, and we wish you the very best in your next chapter.</p><p style="font-size:12px;color:#94a3b8;margin-top:16px;">Explore other verified roles at <a href="https://www.specialsauce.io/dashboard/roles" style="color:#38bdf8;">https://www.specialsauce.io/dashboard/roles</a>.</p></div>`,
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
