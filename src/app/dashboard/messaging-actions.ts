'use server'

import { createClient } from '@/utils/supabase/server'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'
import { revalidatePath, unstable_noStore as noStore } from 'next/cache'
import { autoSyncStage2VaultToEnterpriseAts } from '@/app/dashboard/ats-actions'
import {
  clampRoleOpenings,
  extractRoleMetaItem,
  isApplicationSeatPlaced,
  resolveRoleSeatSummary,
  type RoleSeatSummary,
} from '@/constants/availability'
import { inspectStage1TextForContactLeakOrInjection, raiseSecurityAlertAndFlag, recordHandshakeTelemetry } from '@/lib/security-telemetry'
import {
  extractPreferredNameFromStructuredSkills,
  formatChatCandidateDisplayName,
} from '@/lib/preferred-name'

const MAX_SILENT_UNLOCKS = 5

export interface ThreadMessage {
  id: string
  sender_role: 'employer' | 'candidate' | 'system'
  sender_name: string
  text: string
  created_at: string
}

function cleanEnvKey(rawKey?: string | null): string {
  if (!rawKey) return ''
  return rawKey.trim().replace(/^["']+|["']+$/g, '').trim()
}

function getAdminSupabaseClient() {
  const supabaseUrl = cleanEnvKey(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const serviceRoleKey = cleanEnvKey(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!supabaseUrl || !serviceRoleKey) return null
  return createSupabaseAdminClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function resolveAuthUserEmail(userId?: string | null): Promise<string | null> {
  if (!userId) return null
  const adminClient = getAdminSupabaseClient()
  if (!adminClient) return null
  try {
    const { data } = await adminClient.auth.admin.getUserById(userId)
    return data?.user?.email || null
  } catch {
    return null
  }
}

async function resolveOrganizationOwnerEmail(
  supabase: any,
  organizationId?: string | null
): Promise<string | null> {
  if (!organizationId) return null
  try {
    const { data: members } = await supabase
      .from('organization_members')
      .select('user_id, role')
      .eq('organization_id', organizationId)

    if (!members || members.length === 0) return null
    const owner = members.find((m: any) => m.role === 'owner') || members[0]
    return await resolveAuthUserEmail(owner.user_id)
  } catch {
    return null
  }
}

function formatReferenceId(applicationId: string): string {
  const clean = (applicationId || '').replace(/-/g, '').substring(0, 8).toUpperCase()
  return `SS-${clean || '00000000'}`
}

function checkCandidateActivePlanAndVerification(profileObj: any): {
  allowed: boolean
  error?: string
} {
  const skillsArr = Array.isArray(profileObj?.structured_skills)
    ? profileObj.structured_skills
    : []
  const metaItem = skillsArr.find((item: any) => item && item._ss_meta === true)
  const rawPlan = String(metaItem?.plan || 'free').toLowerCase()
  const hasActivePlan = ['explorer', 'professional', 'prestige', 'trial', 'pro'].includes(rawPlan)

  if (!hasActivePlan) {
    return {
      allowed: false,
      error:
        'Verification Pass Required: Please complete your one-time $5 Stripe ID check ($0/mo free for life) on Membership & Plan Settings to message employers or unlock invitations.',
    }
  }

  const isVerified = Boolean(
    profileObj?.identity_verified === true ||
      String(profileObj?.identity_verified) === 'true' ||
      profileObj?.is_verified === true ||
      String(profileObj?.is_verified) === 'true'
  )

  if (!isVerified) {
    return {
      allowed: false,
      error:
        'Verification Required: Please complete your 1-time Stripe Real-Person ID Verification on your Dashboard before messaging employers or releasing your vault.',
    }
  }

  return { allowed: true }
}

function maskCandidateNameForStage1(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return 'Verified Professional'
  const parts = fullName.trim().split(/\s+/)
  if (parts.length === 1) return parts[0]
  const firstName = parts[0]
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || ''
  return `${firstName} ${lastInitial}.`
}

function extractResumeStoragePath(rawUrlOrPath?: string | null): string | null {
  if (!rawUrlOrPath) return null
  const trimmed = rawUrlOrPath.trim()
  if (!trimmed) return null

  const bucketMarker = '/resumes/'
  const idx = trimmed.indexOf(bucketMarker)
  if (idx !== -1) {
    const afterBucket = trimmed.slice(idx + bucketMarker.length).split('?')[0]
    return decodeURIComponent(afterBucket)
  }

  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return trimmed.replace(/^\/+/, '')
  }

  return null
}

async function mintSignedResumeUrl(
  rawUrlOrPath?: string | null,
  expiresInSeconds = 3600
): Promise<string | null> {
  const storagePath = extractResumeStoragePath(rawUrlOrPath)
  if (!storagePath) return rawUrlOrPath || null

  const adminClient = getAdminSupabaseClient()
  if (adminClient) {
    try {
      const { data, error } = await adminClient.storage
        .from('resumes')
        .createSignedUrl(storagePath, expiresInSeconds)

      if (!error && data?.signedUrl) {
        return data.signedUrl
      }
    } catch (err) {
      console.warn('Admin signed URL fallback triggered:', err)
    }
  }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase.storage
      .from('resumes')
      .createSignedUrl(storagePath, expiresInSeconds)

    if (!error && data?.signedUrl) {
      return data.signedUrl
    }
  } catch (err) {
    console.warn('Standard signed URL error:', err)
  }

  return null
}

function hasUnreadMsgForRole(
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

function scanMessageForSuspiciousContent(text: string): {
  flagged: boolean
  reason?: string
} {
  const lower = text.toLowerCase()

  if (
    /\b(ssn|social security|bank account|routing number|wire transfer|whatsapp|telegram|signal app|crypto|usdt)\b/i.test(
      lower
    )
  ) {
    return {
      flagged: true,
      reason:
        'Security Guardrail: Messages requesting SSNs, banking details, or off-platform encrypted chat apps (WhatsApp/Telegram) are blocked to protect users.',
    }
  }

  if (/\b(forms\.gle|docs\.google\.com\/forms|bit\.ly|tinyurl\.com)\b/i.test(lower)) {
    return {
      flagged: true,
      reason:
        'Anti-Harvesting Guardrail: External survey/form shortlinks are blocked inside initial messages. Please converse directly in the thread.',
    }
  }

  return { flagged: false }
}

async function sendThreadEmailNotification({
  to,
  subject,
  referenceId,
  heading,
  bodyLines,
  ctaUrl,
  ctaLabel,
}: {
  to?: string | null
  subject: string
  referenceId: string
  heading: string
  bodyLines: string[]
  ctaUrl: string
  ctaLabel: string
}) {
  const rawRecipient = (to || '').trim()
  const fallbackInbox = cleanEnvKey(process.env.RESEND_TEST_TO_EMAIL)
  const resendKey = cleanEnvKey(process.env.RESEND_API_KEY)

  const isFakeTestAddress =
    rawRecipient.endsWith('@test.com') || rawRecipient.endsWith('@example.com') || rawRecipient.endsWith('.demo@specialsauce.io') || rawRecipient.endsWith('@specialsauce.test')
  const primaryRecipient =
    !rawRecipient || (isFakeTestAddress && fallbackInbox)
      ? fallbackInbox || rawRecipient
      : rawRecipient

  const rawAppUrl =
    cleanEnvKey(process.env.NEXT_PUBLIC_SITE_URL) || 'https://specialsauce.io'
  const appUrl = rawAppUrl.replace(/\/+$/, '')
  const publicLogoBase = appUrl.includes('localhost')
    ? 'https://specialsauce.io'
    : appUrl
  const publicLogoUrl = `${publicLogoBase}/logo.png`
  const fullUrl = `${appUrl}${ctaUrl}`

  if (!resendKey || !primaryRecipient) {
    return
  }

  const fromAddress =
    cleanEnvKey(process.env.RESEND_FROM_EMAIL) ||
    'Special Sauce <support@specialsauce.io>'

  const buildHtml = (intendedNote?: string) => `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; padding: 28px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
      ${
        intendedNote
          ? `<div style="margin-bottom: 14px; padding: 8px 12px; background-color: #fef3c7; color: #92400e; border-radius: 8px; font-size: 11px; font-weight: 700;">${intendedNote}</div>`
          : ''
      }
      <div style="margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid #f1f5f9;">
        <img src="${publicLogoUrl}" alt="Special Sauce" style="height: 48px; width: auto; display: block; margin-bottom: 12px;" />
        <span style="display: inline-block; padding: 4px 10px; background-color: #eef2ff; color: #4338ca; border-radius: 6px; font-size: 12px; font-weight: 700; font-family: monospace;">
          Encrypted Thread: ${referenceId}
        </span>
      </div>
      <h2 style="color: #0f172a; font-size: 20px; font-weight: 800; margin: 0 0 12px 0;">
        ${heading}
      </h2>
      ${bodyLines
        .map(
          (line) =>
            `<p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 10px 0;">${line}</p>`
        )
        .join('')}
      <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #f1f5f9;">
        <a href="${fullUrl}" style="display: inline-block; padding: 12px 20px; background-color: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; border-radius: 10px;">
          ${ctaLabel}
        </a>
      </div>
    </div>
  `

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [primaryRecipient],
        reply_to: 'support@specialsauce.io',
        subject: `[${referenceId}] ${subject}`,
        html: buildHtml(
          primaryRecipient !== rawRecipient && rawRecipient
            ? `Sandbox Routing: Originally addressed to ${rawRecipient}`
            : undefined
        ),
      }),
    })

    if (!response.ok && fallbackInbox && fallbackInbox !== primaryRecipient) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [fallbackInbox],
          reply_to: 'support@specialsauce.io',
          subject: `[${referenceId}] ${subject}`,
          html: buildHtml(
            `Sandbox Fallback: Originally addressed to ${rawRecipient}`
          ),
        }),
      })
    }
  } catch (err) {
    console.warn('Thread email notification warning:', err)
  }
}

export async function checkEmployerSilentUnlockQuota(organizationId: string): Promise<{
  allowed: boolean
  silentCount: number
  error?: string
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { allowed: false, silentCount: 0, error: 'Not authenticated' }
  }
  const { data: member } = await supabase
    .from('organization_members')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  if (!member) {
    return { allowed: false, silentCount: 0, error: 'Forbidden' }
  }

  const { data: jobs } = await supabase
    .from('jobs')
    .select('id')
    .eq('organization_id', organizationId)

  if (!jobs || jobs.length === 0) {
    return { allowed: true, silentCount: 0 }
  }

  const jobIds = jobs.map((j) => j.id)
  const { data: unlockedApps } = await supabase
    .from('applications')
    .select('id, status, is_revealed, match_data')
    .in('job_id', jobIds)
    .eq('is_revealed', true)

  const silentUnlocks = (unlockedApps || []).filter((app: any) => {
    if (app.status === 'rejected' || app.status === 'declined') return false
    const md = app.match_data || {}
    const messages = Array.isArray(md.messages) ? md.messages : []
    const hasEmployerMessage = messages.some(
      (m: any) => m.sender_role === 'employer'
    )
    const hasCandidateReply = messages.some(
      (m: any) => m.sender_role === 'candidate'
    )
    if (md.employer_boilerplate_blast === true && !hasCandidateReply && !md.candidate_vault_released) {
      return true
    }
    return !hasEmployerMessage
  })

  if (silentUnlocks.length >= MAX_SILENT_UNLOCKS) {
    return {
      allowed: false,
      silentCount: silentUnlocks.length,
      error: `Anti-Harvesting Guardrail: You have ${silentUnlocks.length} unlocked professionals awaiting an initial message. Please send an introductory message in your active threads before unlocking additional profiles.`,
    }
  }

  return { allowed: true, silentCount: silentUnlocks.length }
}

export async function sendApplicationMessage(
  applicationId: string,
  messageText: string
): Promise<{
  success?: boolean
  error?: string
  messages?: ThreadMessage[]
  employerMessagedAt?: string | null
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const trimmed = (messageText || '').trim()
  if (!trimmed) return { error: 'Please enter a message.' }
  if (trimmed.length > 2000) {
    return { error: 'Message is too long (max 2,000 characters).' }
  }

  const safetyScan = scanMessageForSuspiciousContent(trimmed)
  if (safetyScan.flagged) {
    await raiseSecurityAlertAndFlag({
      flagType: "Phishing_Or_OffPlatform_Lure",
      severity: "high",
      actorEmail: user.email || "authenticated-user",
      actorRole: "unknown",
      userId: user.id,
      platformArea: "Encrypted Intro/Convo Messaging",
      summary: safetyScan.reason || "Blocked phishing/off-platform lure in thread",
      evidenceSnippet: `Thread ${applicationId}: "${trimmed.slice(0, 180)}"`,
      createSecTicket: true,
    })
    return { error: safetyScan.reason }
  }

  const { data: appRow, error: fetchErr } = await supabase
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      initiated_by,
      is_revealed,
      status,
      match_data,
      jobs (
        id,
        title,
        employer_id,
        organization_id,
        organizations:organization_id (name, domain)
      ),
      profiles (*)
    `
    )
    .eq('id', applicationId)
    .single()

  if (fetchErr || !appRow) {
    return { error: 'Application thread not found.' }
  }

  const isCandidate = appRow.candidate_id === user.id
  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const orgObj: any = Array.isArray(jobObj?.organizations)
    ? jobObj?.organizations[0]
    : jobObj?.organizations

  let isEmployerMember = false
  if (!isCandidate && jobObj?.organization_id) {
    const { data: member } = await supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', jobObj.organization_id)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    isEmployerMember = Boolean(member?.id)
  }

  if (!isCandidate && !isEmployerMember) {
    return { error: 'Forbidden: You do not have permission to message this thread.' }
  }

  const senderRole: 'employer' | 'candidate' = isCandidate ? 'candidate' : 'employer'
  const profileObj: any = Array.isArray(appRow.profiles)
    ? appRow.profiles[0]
    : appRow.profiles

  if (isCandidate) {
    const gate = checkCandidateActivePlanAndVerification(profileObj)
    if (!gate.allowed) {
      return { error: gate.error }
    }
  }

  const existingMatchData = appRow.match_data || {}
  const isVaultReleased = Boolean(existingMatchData.candidate_vault_released === true)

  const stage1LeakScan = await inspectStage1TextForContactLeakOrInjection({
    userId: user.id,
    userEmail: user.email || '',
    actorRole: senderRole,
    text: trimmed,
    platformArea: 'Encrypted Intro/Convo Messaging',
    contextLabel: `The Introduction Encrypted Thread (${applicationId.slice(0, 8)})`,
    isStage2Unlocked: isVaultReleased,
  })
  if (stage1LeakScan.blocked) {
    return { error: stage1LeakScan.reason }
  }

  const rawCandidateName =
    profileObj?.full_name ||
    profileObj?.name ||
    existingMatchData.candidate_full_name ||
    'Verified Professional'
  const candidatePreferredName = extractPreferredNameFromStructuredSkills(
    profileObj?.structured_skills
  )

  const senderDisplayName =
    senderRole === 'employer'
      ? orgObj?.name || existingMatchData.employer_org_name || 'Hiring Team'
      : formatChatCandidateDisplayName({
          legalName: rawCandidateName,
          preferredName: candidatePreferredName,
          vaultReleased: isVaultReleased,
        })

  const existingMessages: ThreadMessage[] = Array.isArray(existingMatchData.messages)
    ? existingMatchData.messages
    : []

  const nowIso = new Date().toISOString()
  const newMsg: ThreadMessage = {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sender_role: senderRole,
    sender_name: senderDisplayName,
    text: trimmed,
    created_at: nowIso,
  }

  const updatedMessages = [...existingMessages, newMsg]
  const hadPriorEmployerMsg = existingMessages.some(
    (m: any) => m.sender_role === 'employer'
  )

  // Silent Behavioral Check: Detect verbatim copy-pasted employer intro blasts across 4+ candidate threads
  let isBoilerplateBlast = Boolean(existingMatchData.employer_boilerplate_blast)
  if (senderRole === 'employer' && !hadPriorEmployerMsg && jobObj?.organization_id) {
    const normalizeText = (s: string) =>
      String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
    const normalizedCurrent = normalizeText(trimmed)

    if (normalizedCurrent.length >= 12) {
      const { data: orgJobs } = await supabase
        .from('jobs')
        .select('id')
        .eq('organization_id', jobObj.organization_id)
      const orgJobIds = (orgJobs || []).map((j: any) => j.id)

      if (orgJobIds.length > 0) {
        const { data: recentOrgApps } = await supabase
          .from('applications')
          .select('id, match_data')
          .in('job_id', orgJobIds)
          .neq('id', applicationId)
          .limit(40)

        let identicalIntroCount = 0
        for (const otherApp of recentOrgApps || []) {
          const otherMsgs = Array.isArray(otherApp?.match_data?.messages)
            ? otherApp.match_data.messages
            : []
          const firstEmpMsg = otherMsgs.find(
            (m: any) => m && m.sender_role === 'employer'
          )
          if (
            firstEmpMsg &&
            normalizeText(firstEmpMsg.text) === normalizedCurrent
          ) {
            identicalIntroCount++
          }
        }

        if (identicalIntroCount >= 3) {
          isBoilerplateBlast = true
          await raiseSecurityAlertAndFlag({
            flagType: 'Manual_Trust_Audit',
            severity: 'medium',
            actorEmail: user.email || 'employer-user',
            actorRole: 'employer',
            userId: user.id,
            organizationId: jobObj.organization_id,
            platformArea: 'Anti-Harvesting Behavioral Telemetry',
            summary: `Employer sent identical verbatim intro message across ${identicalIntroCount + 1} professional threads`,
            evidenceSnippet: `Org ${orgObj?.name || jobObj.organization_id} pasted identical intro in thread ${applicationId.slice(0, 8)}: "${trimmed.slice(0, 180)}"`,
            createSecTicket: true,
          })
        }
      }
    }
  } else if (senderRole === 'candidate') {
    // Once a candidate replies back, it is a genuine 2-way conversation
    isBoilerplateBlast = false
  }

  const employerMessagedAt =
    senderRole === 'employer'
      ? existingMatchData.employer_messaged_at || nowIso
      : existingMatchData.employer_messaged_at || null

  const resolvedCandidateEmail =
    existingMatchData.candidate_contact_email ||
    profileObj?.contact_email ||
    profileObj?.email ||
    (isCandidate ? user.email : await resolveAuthUserEmail(appRow.candidate_id)) ||
    null

  const resolvedEmployerEmail =
    existingMatchData.employer_contact_email ||
    (!isCandidate ? user.email : null) ||
    (await resolveAuthUserEmail(jobObj?.employer_id)) ||
    (await resolveOrganizationOwnerEmail(supabase, jobObj?.organization_id)) ||
    (orgObj?.domain ? `hiring@${orgObj.domain}` : null)

  const updatedMatchData = {
    ...existingMatchData,
    messages: updatedMessages,
    employer_messaged_at: employerMessagedAt,
    employer_boilerplate_blast: isBoilerplateBlast,
    last_message_at: nowIso,
    last_message_sender: senderRole,
    ...(resolvedCandidateEmail
      ? { candidate_contact_email: resolvedCandidateEmail }
      : {}),
    ...(resolvedEmployerEmail
      ? { employer_contact_email: resolvedEmployerEmail }
      : {}),
    ...(senderRole === 'employer'
      ? { employer_last_read_at: nowIso }
      : { candidate_last_read_at: nowIso }),
  }

  const { error: updateErr } = await supabase
    .from('applications')
    .update({
      is_revealed: true,
      match_data: updatedMatchData,
    })
    .eq('id', applicationId)

  if (updateErr) {
    await recordHandshakeTelemetry({
      handshakeId: 'marketplace_pitch_application_engine',
      label: 'Intro/Convo Encrypted Messaging Handshake',
      platformArea: 'Encrypted Intro/Convo Messaging',
      ok: false,
      errorDetail: updateErr.message,
    })
    return { error: updateErr.message }
  }
  await recordHandshakeTelemetry({
    handshakeId: 'marketplace_pitch_application_engine',
    label: 'Intro/Convo Encrypted Messaging Handshake',
    platformArea: 'Encrypted Intro/Convo Messaging',
    ok: true,
  })

  const refId = formatReferenceId(applicationId)
  const roleTitle = jobObj?.title || 'Open Role'
  const isEmployerInitiatedPitch = appRow.initiated_by === 'employer'

  if (senderRole === 'employer') {
    await sendThreadEmailNotification({
      to: resolvedCandidateEmail,
      subject: `New secure message from ${senderDisplayName} regarding ${roleTitle}`,
      referenceId: refId,
      heading: `New Secure Message from ${senderDisplayName}`,
      bodyLines: [
        `${senderDisplayName} sent you a secure message regarding "${roleTitle}":`,
        `"${trimmed}"`,
        isVaultReleased
          ? 'Your contact card and resume are unlocked for this employer.'
          : '🔒 Privacy Lock Active: Your raw email and PDF resume are still vaulted. You can reply in the thread and release your full resume whenever you are ready.',
      ],
      ctaUrl: isEmployerInitiatedPitch
        ? '/dashboard/invitations'
        : '/dashboard/applications',
      ctaLabel: 'View & Reply in Secure Thread →',
    })
  } else {
    await sendThreadEmailNotification({
      to: resolvedEmployerEmail,
      subject: `New reply from ${senderDisplayName} for ${roleTitle}`,
      referenceId: refId,
      heading: `Professional Reply for ${roleTitle}`,
      bodyLines: [
        `${senderDisplayName} replied in your encrypted thread (${refId}):`,
        `"${trimmed}"`,
      ],
      ctaUrl: isEmployerInitiatedPitch
        ? '/dashboard/employer/invitations'
        : '/dashboard/employer/applications',
      ctaLabel: 'Open Secure Thread →',
    })
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/invitations')
  revalidatePath('/dashboard/requests')
  revalidatePath('/dashboard/employer/applications')
  revalidatePath('/dashboard/employer/invitations')
  revalidatePath('/dashboard/employer/pitches')

  return {
    success: true,
    messages: updatedMessages,
    employerMessagedAt,
  }
}

export async function releaseCandidateVaultToEmployer(
  applicationId: string
): Promise<{
  success?: boolean
  error?: string
  releasedAt?: string
  atsSynced?: boolean
  atsSyncStatus?: string | null
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: appRow, error: fetchErr } = await supabase
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      initiated_by,
      match_score,
      match_data,
      jobs (
        id,
        title,
        employer_id,
        organization_id,
        organizations:organization_id (name, domain)
      ),
      profiles (*)
    `
    )
    .eq('id', applicationId)
    .eq('candidate_id', user.id)
    .single()

  if (fetchErr || !appRow) {
    return { error: 'Application not found or access denied.' }
  }

  const profileObj: any = Array.isArray(appRow.profiles)
    ? appRow.profiles[0]
    : appRow.profiles
  const vaultGate = checkCandidateActivePlanAndVerification(profileObj)
  if (!vaultGate.allowed) {
    return { error: vaultGate.error }
  }
  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const orgObj: any = Array.isArray(jobObj?.organizations)
    ? jobObj?.organizations[0]
    : jobObj?.organizations

  const existingMatchData = appRow.match_data || {}
  const fullName =
    profileObj?.full_name ||
    profileObj?.name ||
    existingMatchData.candidate_full_name ||
    'Verified Professional'
  const candidateEmail =
    user.email ||
    profileObj?.contact_email ||
    profileObj?.email ||
    existingMatchData.candidate_contact_email ||
    null

  const signedResumeUrl = await mintSignedResumeUrl(profileObj?.resume_url)
  const nowIso = new Date().toISOString()
  const existingMessages: ThreadMessage[] = Array.isArray(existingMatchData.messages)
    ? existingMatchData.messages
    : []

  const systemMessage: ThreadMessage = {
    id: `sys-${Date.now()}`,
    sender_role: 'system',
    sender_name: 'Special Sauce Vault',
    text: `🔓 ${fullName} released their full Identity Vault (Direct Email & Signed Resume PDF) to ${
      orgObj?.name || 'the Hiring Team'
    }.`,
    created_at: nowIso,
  }

  const updatedMatchData = {
    ...existingMatchData,
    candidate_vault_released: true,
    candidate_vault_released_at: nowIso,
    candidate_full_name: fullName,
    candidate_contact_email: candidateEmail,
    candidate_email: candidateEmail,
    candidate_resume_url: signedResumeUrl || profileObj?.resume_url || null,
    last_message_at: nowIso,
    last_message_sender: 'candidate',
    messages: [...existingMessages, systemMessage],
  }

  const { error: updateErr } = await supabase
    .from('applications')
    .update({
      is_revealed: true,
      match_data: updatedMatchData,
    })
    .eq('id', applicationId)
    .eq('candidate_id', user.id)

  if (updateErr) {
    return { error: updateErr.message }
  }

  const atsSyncResult = await autoSyncStage2VaultToEnterpriseAts(applicationId, {
    fullName,
    email: candidateEmail || undefined,
    resumeUrl: signedResumeUrl || undefined,
  })

  const refId = formatReferenceId(applicationId)
  const employerEmail =
    existingMatchData.employer_contact_email ||
    (await resolveAuthUserEmail(jobObj?.employer_id)) ||
    (await resolveOrganizationOwnerEmail(supabase, jobObj?.organization_id)) ||
    (orgObj?.domain ? `hiring@${orgObj.domain}` : null)

  await sendThreadEmailNotification({
    to: employerEmail,
    subject: `🔓 ${fullName} released their Resume & Contact Vault for ${
      jobObj?.title || 'Open Role'
    }!`,
    referenceId: refId,
    heading: 'Professional Released Full Resume & Contact Vault!',
    bodyLines: [
      `${fullName} has shared their full Resume & Contact Info for "${
        jobObj?.title || 'Open Role'
      }".`,
      `Professional Full Name: ${fullName}`,
      `Direct Email: ${candidateEmail || 'Available in dashboard'}`,
      atsSyncResult?.success
        ? `✓ Enterprise HR Software Auto-Sync: Professional vault & TrueFit Score™ were automatically pushed to your connected HR software (${atsSyncResult.syncStatus}).`
        : `You can now download their original PDF resume and contact them directly.`,
    ],
    ctaUrl:
      appRow.initiated_by === 'employer'
        ? '/dashboard/employer/invitations'
        : '/dashboard/employer/applications',
    ctaLabel: 'View Released Resume & Contact Card →',
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/invitations')
  revalidatePath('/dashboard/requests')
  revalidatePath('/dashboard/employer/applications')
  revalidatePath('/dashboard/employer/invitations')
  revalidatePath('/dashboard/employer/pitches')

  return {
    success: true,
    releasedAt: nowIso,
    atsSynced: Boolean(atsSyncResult?.success),
    atsSyncStatus: atsSyncResult?.syncStatus || null,
  }
}

export async function getVaultReleasedResumeUrl(
  applicationId: string
): Promise<{ signedUrl?: string | null; error?: string }> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: appRow } = await supabase
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      match_data,
      jobs (employer_id, organization_id),
      profiles (resume_url)
    `
    )
    .eq('id', applicationId)
    .single()

  if (!appRow) return { error: 'Application not found' }

  const isCandidateOwner = appRow.candidate_id === user.id
  const resumeJobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  let isAuthorizedEmployer = resumeJobObj?.employer_id === user.id
  if (!isCandidateOwner && !isAuthorizedEmployer && resumeJobObj?.organization_id) {
    const { data: member } = await supabase
      .from('organization_members')
      .select('id')
      .eq('organization_id', resumeJobObj.organization_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (member) isAuthorizedEmployer = true
  }

  if (!isCandidateOwner && !isAuthorizedEmployer) {
    return { error: 'Forbidden: You do not have permission to access this resume vault.' }
  }

  const profileObj: any = Array.isArray(appRow.profiles)
    ? appRow.profiles[0]
    : appRow.profiles

  const signedUrl = await mintSignedResumeUrl(profileObj?.resume_url)
  return { signedUrl }
}

export async function getApplicationThreadState(
  applicationId: string,
  viewerRole?: 'employer' | 'candidate'
): Promise<{
  messages: ThreadMessage[]
  vaultReleased: boolean
  isRevealed: boolean
  status?: string
  candidateFullName?: string | null
  candidatePreferredName?: string | null
  candidateEmail?: string | null
  employerEmail?: string | null
  jobEmploymentType?: string | null
  employerPlanActive?: boolean
  directHirePlaced?: boolean
  roleSeatSummary?: RoleSeatSummary | null
  error?: string
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      messages: [],
      vaultReleased: false,
      isRevealed: false,
      error: 'Not authenticated',
    }
  }

  const adminDb = getAdminSupabaseClient() || supabase
  const { data: appRow, error } = await adminDb
    .from('applications')
    .select('id, candidate_id, is_revealed, initiated_by, status, match_data, profiles (full_name, structured_skills), jobs (id, is_active, title, employer_id, organization_id, salary_min, salary_max, location, structured_requirements, organizations:organization_id (name, subscription_tier, description))')
    .eq('id', applicationId)
    .single()

  if (error || !appRow) {
    return {
      messages: [],
      vaultReleased: false,
      isRevealed: false,
      error: error?.message || 'Thread not found',
    }
  }

  const isThreadCandidate = appRow.candidate_id === user.id
  const threadJobObj: any = Array.isArray((appRow as any).jobs)
    ? (appRow as any).jobs[0]
    : (appRow as any).jobs
  let isThreadEmployer = threadJobObj?.employer_id === user.id
  if (!isThreadCandidate && !isThreadEmployer && threadJobObj?.organization_id) {
    const { data: member } = await adminDb
      .from('organization_members')
      .select('id')
      .eq('organization_id', threadJobObj.organization_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (member) isThreadEmployer = true
  }

  if (!isThreadCandidate && !isThreadEmployer) {
    return {
      messages: [],
      vaultReleased: false,
      isRevealed: false,
      error: 'Forbidden: Access denied to this application thread.',
    }
  }

  const matchData = appRow.match_data || {}
  const messages: ThreadMessage[] = Array.isArray(matchData.messages)
    ? matchData.messages
    : []
  const isAcceptedOrInbound =
    (appRow as any).initiated_by !== 'employer' ||
    ['accepted', 'shortlisted', 'interviewing', 'offer', 'hired'].includes(
      String(appRow.status || '').toLowerCase()
    ) ||
    appRow.is_revealed === true
  const vaultReleased = Boolean(
    isAcceptedOrInbound || matchData.candidate_vault_released === true
  )

  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null
  const role: 'employer' | 'candidate' = isThreadCandidate ? 'candidate' : 'employer'

  if (lastMsg && lastMsg.sender_role !== role) {
    const readKey =
      role === 'candidate' ? 'candidate_last_read_at' : 'employer_last_read_at'
    const lastReadIso = matchData[readKey]
    if (
      !lastReadIso ||
      new Date(lastReadIso).getTime() < new Date(lastMsg.created_at).getTime()
    ) {
      await supabase
        .from('applications')
        .update({
          match_data: {
            ...matchData,
            [readKey]: new Date().toISOString(),
          },
        })
        .eq('id', applicationId)
    }
  }

  const resolvedEmployerEmail =
    matchData.employer_contact_email ||
    (matchData.employer_org_domain
      ? `hiring@${matchData.employer_org_domain}`
      : null)

  const structArr = Array.isArray(threadJobObj?.structured_requirements) ? threadJobObj.structured_requirements : []
  const jobSkillsArr = Array.isArray(threadJobObj?.required_skills) ? threadJobObj.required_skills : []
  const metaItem = structArr.find((x: any) => x && typeof x === 'object' && x._ss_job_meta === true) || jobSkillsArr.find((x: any) => x && typeof x === 'object' && x._job_meta === true) || jobSkillsArr.find((x: any) => x && typeof x === 'object' && x.employment_type) || {}
  const empTypeStr = String(metaItem?.employment_type || '')
  const jobOrgObj: any = Array.isArray(threadJobObj?.organizations) ? threadJobObj.organizations[0] : threadJobObj?.organizations
  const descTierMatch = String(jobOrgObj?.description || '').match(/\[TIER:(free|starter|growth|enterprise)\]/i)
  const subTier = (descTierMatch ? descTierMatch[1] : String(jobOrgObj?.subscription_tier || '')).toLowerCase().trim()
  const employerPlanActive = ['starter', 'growth', 'enterprise'].includes(subTier)

  let roleSeatSummary: RoleSeatSummary | null = null
  if (threadJobObj?.id) {
    const { data: roleApps } = await adminDb
      .from('applications')
      .select('id, job_id, match_data')
      .eq('job_id', threadJobObj.id)
    roleSeatSummary = resolveRoleSeatSummary(threadJobObj, roleApps || [])
  }

  const threadProfileObj: any = Array.isArray((appRow as any).profiles)
    ? (appRow as any).profiles[0]
    : (appRow as any).profiles
  const candidatePreferredName =
    extractPreferredNameFromStructuredSkills(threadProfileObj?.structured_skills) || null
  const resolvedCandidateFullName =
    matchData.candidate_full_name || threadProfileObj?.full_name || null
  let resolvedCandidateEmail: string | null = matchData.candidate_contact_email || null
  if (vaultReleased && !resolvedCandidateEmail && appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data: candAuth } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      if (candAuth?.user?.email) resolvedCandidateEmail = candAuth.user.email
    } catch {}
  }

  return {
    messages,
    vaultReleased,
    isRevealed: Boolean(isAcceptedOrInbound || appRow.is_revealed),
    status: appRow.status,
    candidateFullName: vaultReleased ? resolvedCandidateFullName : null,
    candidatePreferredName,
    candidateEmail: vaultReleased ? resolvedCandidateEmail : null,
    employerEmail: vaultReleased ? resolvedEmployerEmail : null,
    jobEmploymentType: empTypeStr || null,
    employerPlanActive,
    directHirePlaced: Boolean(matchData.direct_hire_placed === true),
    roleSeatSummary,
  }
}

export async function getDashboardLivePulse() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      signature: "anon",
      totalUnreadMessages: 0,
      role: "anon" as const,
      primaryUnreadCount: 0,
      secondaryUnreadCount: 0,
      pendingActionCount: 0,
    }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  if (profile?.role === "employer") {
    const { data: members } = await supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)

    const orgIds = Array.from(
      new Set((members || []).map((m: any) => m.organization_id).filter(Boolean))
    )

    if (orgIds.length === 0) {
      return {
        signature: "emp-none",
        totalUnreadMessages: 0,
        role: "employer" as const,
        primaryUnreadCount: 0,
        secondaryUnreadCount: 0,
        pendingActionCount: 0,
      }
    }

    const { data: jobs } = await supabase
      .from("jobs")
      .select("id")
      .in("organization_id", orgIds)

    const jobIds = (jobs || []).map((j: any) => j.id)
    if (jobIds.length === 0) {
      return {
        signature: "emp-0",
        totalUnreadMessages: 0,
        role: "employer" as const,
        primaryUnreadCount: 0,
        secondaryUnreadCount: 0,
        pendingActionCount: 0,
      }
    }

    const { data: apps } = await supabase
      .from("applications")
      .select("id, status, is_revealed, initiated_by, match_data")
      .in("job_id", jobIds)

    const list = apps || []
    const inboundApps = list.filter((a: any) => a.initiated_by !== "employer")
    const outboundPitches = list.filter((a: any) => a.initiated_by === "employer")

    const inboundUnread = inboundApps.filter((a: any) =>
      hasUnreadMsgForRole(a, "employer")
    ).length
    const pitchesUnread = outboundPitches.filter((a: any) =>
      hasUnreadMsgForRole(a, "employer")
    ).length
    const unreadCount = inboundUnread + pitchesUnread

    const unlockedCount = list.filter(
      (a: any) => a.is_revealed || a.status === "accepted"
    ).length
    const pendingInbound = inboundApps.filter(
      (a: any) => !a.is_revealed && a.status !== "rejected" && a.status !== "declined"
    ).length

    return {
      signature: `emp:${list.length}:${unlockedCount}:${unreadCount}:${pendingInbound}`,
      totalUnreadMessages: unreadCount,
      role: "employer" as const,
      primaryUnreadCount: inboundUnread,
      secondaryUnreadCount: pitchesUnread,
      pendingActionCount: pendingInbound,
    }
  }

  const { data: candidateApps } = await supabase
    .from("applications")
    .select("id, status, is_revealed, initiated_by, match_data")
    .eq("candidate_id", user.id)

  const list = candidateApps || []
  const outboundApps = list.filter((a: any) => a.initiated_by !== "employer")
  const inboundPitches = list.filter((a: any) => a.initiated_by === "employer")

  const outboundUnread = outboundApps.filter((a: any) =>
    hasUnreadMsgForRole(a, "candidate")
  ).length
  const pitchesUnread = inboundPitches.filter((a: any) =>
    hasUnreadMsgForRole(a, "candidate")
  ).length
  const unreadCount = outboundUnread + pitchesUnread

  const revealedCount = list.filter(
    (a: any) => a.is_revealed || a.status === "accepted"
  ).length
  const pendingPitches = inboundPitches.filter(
    (a: any) => a.status === "pending" && !a.is_revealed
  ).length

  return {
    signature: `cand:${list.length}:${revealedCount}:${pendingPitches}:${unreadCount}`,
    totalUnreadMessages: unreadCount,
    role: "candidate" as const,
    primaryUnreadCount: outboundUnread,
    secondaryUnreadCount: pitchesUnread,
    pendingActionCount: pendingPitches,
  }
}

async function syncJobRoleSeatFillState(
  adminDb: any,
  jobId: string | null | undefined
): Promise<RoleSeatSummary | null> {
  if (!jobId) return null
  const { data: jobRow } = await adminDb
    .from('jobs')
    .select('id, is_active, structured_requirements')
    .eq('id', jobId)
    .maybeSingle()
  if (!jobRow) return null

  const { data: roleApps } = await adminDb
    .from('applications')
    .select('id, job_id, match_data')
    .eq('job_id', jobId)

  const placedIds = Array.from(
    new Set(
      (roleApps || [])
        .filter((a: any) => isApplicationSeatPlaced(a))
        .map((a: any) => String(a.id || '').trim())
        .filter(Boolean)
    )
  )

  const rawReqs = Array.isArray(jobRow.structured_requirements)
    ? jobRow.structured_requirements
    : []
  const prevMeta = extractRoleMetaItem(rawReqs)
  const openingsCount = clampRoleOpenings(prevMeta.openings_count, 1)
  const visibleReqs = rawReqs.filter(
    (r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true)
  )
  const nextMeta = {
    ...prevMeta,
    _ss_job_meta: true,
    openings_count: openingsCount,
    filled_application_ids: placedIds,
  }
  const nextStructured = [...visibleReqs, nextMeta]
  const allFilled = placedIds.length >= openingsCount
  const nextIsActive = allFilled ? false : jobRow.is_active !== false

  await adminDb
    .from('jobs')
    .update({
      structured_requirements: nextStructured,
      ...(allFilled && jobRow.is_active !== false ? { is_active: false } : {}),
    })
    .eq('id', jobId)

  return resolveRoleSeatSummary(
    { id: jobId, is_active: nextIsActive, structured_requirements: nextStructured },
    roleApps || []
  )
}

export async function recordDirectHirePlacement(
  applicationId: string,
  placed: boolean
): Promise<{
  success?: boolean
  error?: string
  directHirePlaced?: boolean
  roleSeatSummary?: RoleSeatSummary | null
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const adminDb = getAdminSupabaseClient() || supabase
  const { data: appRow } = await adminDb
    .from('applications')
    .select(
      'id, initiated_by, match_data, jobs (id, is_active, title, employer_id, organization_id, structured_requirements, organizations:organization_id (name))'
    )
    .eq('id', applicationId)
    .maybeSingle()

  if (!appRow) return { error: 'Application thread not found.' }
  const jobObj: any = Array.isArray((appRow as any).jobs)
    ? (appRow as any).jobs[0]
    : (appRow as any).jobs
  const orgObj: any = Array.isArray(jobObj?.organizations)
    ? jobObj.organizations[0]
    : jobObj?.organizations

  let isEmployer = jobObj?.employer_id === user.id
  if (!isEmployer && jobObj?.organization_id) {
    const { data: member } = await adminDb
      .from('organization_members')
      .select('id')
      .eq('organization_id', jobObj.organization_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (member) isEmployer = true
  }
  if (!isEmployer) return { error: 'Only the hiring team can update placement status.' }

  const matchData = appRow.match_data || {}

  if (placed && !isApplicationSeatPlaced(appRow) && jobObj?.id) {
    const { data: currentApps } = await adminDb
      .from('applications')
      .select('id, job_id, match_data')
      .eq('job_id', jobObj.id)
    const currentSummary = resolveRoleSeatSummary(jobObj, currentApps || [])
    if (currentSummary.remainingOpenings <= 0) {
      return {
        error: `All ${currentSummary.openingsCount} ${currentSummary.openingsCount === 1 ? 'opening on this role is' : 'openings on this role are'} already filled. Edit the role to increase total openings first if you are hiring an additional Professional.`,
      }
    }
  }

  const nowIso = new Date().toISOString()
  const orgName = orgObj?.name || 'Verified Employer'
  const roleTitle = jobObj?.title || 'Protected Role'
  const existingMsgs: ThreadMessage[] = Array.isArray(matchData.messages)
    ? matchData.messages
    : []
  const noteText = placed
    ? `🎉 Marked Direct Hire placement complete for "${roleTitle}". Role seat count updated automatically.`
    : `🔄 Reversed Direct Hire placement status for "${roleTitle}". Role seat count recalculated.`

  const { error: updErr } = await adminDb
    .from('applications')
    .update({
      match_data: {
        ...matchData,
        direct_hire_placed: placed,
        direct_hire_placed_at: placed ? nowIso : null,
        messages: [
          ...existingMsgs,
          {
            id: `sys-dh-${Date.now()}`,
            sender_role: 'employer',
            sender_name: orgName,
            text: noteText,
            created_at: nowIso,
          },
        ],
      },
    })
    .eq('id', applicationId)

  if (updErr) return { error: updErr.message }

  const roleSeatSummary = await syncJobRoleSeatFillState(adminDb, jobObj?.id)

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/employer/roles')
  revalidatePath('/dashboard/employer/jobs')
  revalidatePath('/dashboard/employer/membership')
  revalidatePath('/dashboard/employer/billing')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/invitations')
  revalidatePath('/dashboard/requests')
  revalidatePath('/dashboard/employer/applications')
  revalidatePath('/dashboard/employer/invitations')
  revalidatePath('/dashboard/employer/pitches')

  return { success: true, directHirePlaced: placed, roleSeatSummary }
}
