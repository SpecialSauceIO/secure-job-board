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
import {
  canSeatAccessApplicantHuddle,
  canSeatAccessApplication,
  canSeatAccessExternalApplicantChat,
  resolveEmployerSeatAccess,
  sanitizeSeatDisplayName,
  type EmployerAtsRole,
  type EmployerRbacPolicyVault,
  type ExternalApplicantChatCapability,
  type ResolvedEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'
import { haltActiveRoleAutoRenewal } from '@/lib/employer-billing-server'
import {
  DEFAULT_CHAT_EMAIL_PREF,
  extractChatEmailPrefFromStructuredSkills,
  normalizeChatEmailPref,
  type ChatEmailNotificationPref,
} from '@/lib/chat-preferences'
import {
  buildDmThreadKey,
  mutateEmployerTeamChatVault,
  parseDmParticipantIds,
  readEmployerTeamChatVault,
  type InternalTeamMessage,
  type InternalTeamThreadKind,
} from '@/lib/employer-team-chat-vault'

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
        'ID Verification Required: Please complete your one-time $5 Stripe ID check ($0/mo free for life) on Membership & Plan Settings to message employers or unlock invitations.',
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
  ok?: boolean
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
        structured_requirements,
        organizations:organization_id (name, domain, description)
      ),
      profiles (*)
    `
    )
    .eq('id', applicationId)
    .single()

  if (fetchErr || !appRow) {
    return { ok: false, error: 'Application thread not found.' }
  }

  const isCandidate = appRow.candidate_id === user.id
  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const orgObj: any = Array.isArray(jobObj?.organizations)
    ? jobObj?.organizations[0]
    : jobObj?.organizations

  let isEmployerMember = false
  let employerMemberRole: string | null = null
  if (!isCandidate && jobObj?.organization_id) {
    const { data: member } = await supabase
      .from('organization_members')
      .select('id, role')
      .eq('organization_id', jobObj.organization_id)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    isEmployerMember = Boolean(member?.id)
    employerMemberRole = (member as any)?.role || null
  }

  if (!isCandidate && !isEmployerMember) {
    return {
      ok: false,
      error: 'Forbidden: You do not have permission to message this thread.',
    }
  }

  let employerPolicyVault: EmployerRbacPolicyVault | null = null
  if (!isCandidate && isEmployerMember && jobObj?.organization_id) {
    employerPolicyVault = await readEmployerRbacPolicyVault(String(jobObj.organization_id))
    const seatAccess = resolveEmployerSeatAccess({
      memberRole: employerMemberRole,
      userId: user.id,
      userEmail: user.email,
      orgDescription: orgObj?.description,
      policyVault: employerPolicyVault,
    })
    const chatMode = canSeatAccessExternalApplicantChat({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: jobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
    if (chatMode === 'none') {
      return {
        ok: false,
        error: 'Forbidden: You do not have access to this external applicant thread.',
      }
    }
    if (chatMode === 'read_only') {
      return {
        ok: false,
        error:
          'Read-Only External Chat Access: Your seat can read applicant threads, but cannot send external replies.',
      }
    }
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
  const adminDb = getAdminSupabaseClient() || supabase
  const nowMs = Date.now()
  const emailNotifiedByUser: Record<string, string> = {
    ...(existingMatchData.email_notified_by_user || {}),
  }
  const notifiedUserIds: string[] = []
  const batchPayloads: BatchChatEmailItem[] = []

  if (senderRole === 'employer') {
    const candPref = extractChatEmailPrefFromStructuredSkills(
      profileObj?.structured_skills
    )
    const candLastRead = existingMatchData.candidate_last_read_at || null
    const candLastNotified =
      emailNotifiedByUser[String(appRow.candidate_id)] || null

    if (
      resolvedCandidateEmail &&
      shouldNotifyRecipientFirstUnread({
        pref: candPref,
        isGeneral: false,
        lastReadAt: candLastRead,
        lastNotifiedAt: candLastNotified,
        nowMs,
      })
    ) {
      batchPayloads.push({
        to: resolvedCandidateEmail,
        subject: `[${refId}] New secure message from ${senderDisplayName} regarding ${roleTitle}`,
        badgeLabel: `Secure Chat · ${refId}`,
        heading: `New Secure Message from ${senderDisplayName}`,
        bodyLines: [
          `${senderDisplayName} sent you a new message regarding "${roleTitle}":`,
          `"${trimmed.slice(0, 260)}"`,
          'You will not receive another email for this thread until you open and read it in Special Sauce.',
        ],
        ctaUrl: `/dashboard?chat=${encodeURIComponent(applicationId)}`,
        ctaLabel: 'Open Secure Chat →',
      })
      notifiedUserIds.push(String(appRow.candidate_id))
    }
  } else if (jobObj?.organization_id) {
    // Notify eligible Employer owner/admin/recruiter seats using First-Unread cooldown + batch send
    const { data: orgMembers } = await adminDb
      .from('organization_members')
      .select('user_id, role')
      .eq('organization_id', jobObj.organization_id)

    const memberIds = Array.from(
      new Set(
        (orgMembers || [])
          .map((m: any) => String(m.user_id || ''))
          .filter((uid) => uid && uid !== user.id)
      )
    )

    if (memberIds.length > 0) {
      const { data: memberProfiles } = await adminDb
        .from('profiles')
        .select('id, structured_skills')
        .in('id', memberIds)
      const profById = new Map<string, any>()
      for (const p of memberProfiles || []) profById.set(p.id, p)

      const empLastRead = existingMatchData.employer_last_read_at || null
      const recipientPolicyVault =
        employerPolicyVault ||
        (await readEmployerRbacPolicyVault(String(jobObj.organization_id)))

      for (const m of orgMembers || []) {
        const uid = String(m.user_id || '')
        if (!uid || uid === user.id) continue
        const recipientEmail = await resolveAuthUserEmail(uid)
        if (!recipientEmail) continue
        const recSeatAccess = resolveEmployerSeatAccess({
          memberRole: m.role,
          userId: uid,
          userEmail: recipientEmail,
          orgDescription: orgObj?.description,
          policyVault: recipientPolicyVault,
        })
        const recChatMode = canSeatAccessExternalApplicantChat({
          access: recSeatAccess,
          userId: uid,
          userEmail: recipientEmail,
          jobId: jobObj?.id,
          applicationId: appRow.id,
          jobEmployerId: jobObj?.employer_id,
          jobStructuredRequirements: jobObj?.structured_requirements,
          appMatchData: appRow.match_data,
        })
        if (recChatMode !== 'send_reply') continue

        const recPref = extractChatEmailPrefFromStructuredSkills(
          profById.get(uid)?.structured_skills
        )
        const recLastNotified = emailNotifiedByUser[uid] || null

        if (
          shouldNotifyRecipientFirstUnread({
            pref: recPref,
            isGeneral: false,
            lastReadAt: empLastRead,
            lastNotifiedAt: recLastNotified,
            nowMs,
          })
        ) {
          batchPayloads.push({
            to: recipientEmail,
            subject: `[${refId}] New reply from ${senderDisplayName} for ${roleTitle}`,
            badgeLabel: `Applicant Chat · ${refId}`,
            heading: `New Reply from ${senderDisplayName}`,
            bodyLines: [
              `${senderDisplayName} replied regarding "${roleTitle}":`,
              `"${trimmed.slice(0, 260)}"`,
              'No further alerts will be sent for this thread until you view it in Secure Chat.',
            ],
            ctaUrl: `/dashboard/employer/pipeline?chat=${encodeURIComponent(
              applicationId
            )}`,
            ctaLabel: 'Reply in Secure Chat →',
          })
          notifiedUserIds.push(uid)
        }
      }
    }
  }

  if (batchPayloads.length > 0) {
    await sendResendBatchEmails(batchPayloads)
    for (const uid of notifiedUserIds) {
      emailNotifiedByUser[uid] = nowIso
    }
    await adminDb
      .from('applications')
      .update({
        match_data: {
          ...updatedMatchData,
          email_notified_by_user: emailNotifiedByUser,
        },
      })
      .eq('id', applicationId)
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/applications')
  revalidatePath('/dashboard/invitations')
  revalidatePath('/dashboard/requests')
  revalidatePath('/dashboard/employer/applications')
  revalidatePath('/dashboard/employer/invitations')
  revalidatePath('/dashboard/employer/pitches')

  return {
    ok: true,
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
    .select('id, organization_id, is_active, structured_requirements')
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

  if (allFilled && jobRow.is_active !== false && jobRow.organization_id) {
    await haltActiveRoleAutoRenewal({
      adminDb,
      organizationId: String(jobRow.organization_id),
      jobId,
    })
  }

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

export interface SecureChatThreadSummary {
  applicationId: string
  referenceId: string
  jobId: string
  roleTitle: string
  counterpartyChatName: string
  candidatePreferredName: string | null
  candidateFullName: string | null
  candidateEmail: string | null
  employerName: string
  employerEmail: string | null
  stageLabel: string
  channelType: 'application' | 'invitation'
  lastMessagePreview: string
  lastMessageAt: string
  unreadCount: number
  isUnread: boolean
  messages: ThreadMessage[]
  vaultReleased: boolean
}

function countUnreadMessagesForRole(
  app: any,
  viewerRole: 'employer' | 'candidate'
): number {
  const matchData = app?.match_data || {}
  const messages: ThreadMessage[] = Array.isArray(matchData.messages)
    ? matchData.messages
    : []
  if (messages.length === 0) return 0

  const readKey =
    viewerRole === 'candidate'
      ? 'candidate_last_read_at'
      : 'employer_last_read_at'
  const lastReadMs = matchData[readKey]
    ? new Date(matchData[readKey]).getTime()
    : 0

  return messages.filter((m) => {
    if (!m || m.sender_role === viewerRole || m.sender_role === 'system') {
      return false
    }
    const createdMs = new Date(m.created_at || 0).getTime()
    return !lastReadMs || createdMs > lastReadMs
  }).length
}

function resolveChatStageLabel(app: any): string {
  const md = app?.match_data || {}
  const rawStage = String(
    md.ats_stage || md._ss_meta?.ats_stage || app?.status || 'active'
  )
    .trim()
    .toLowerCase()

  const stageMap: Record<string, string> = {
    new: 'New',
    applied: 'Applied',
    screening: 'Screening',
    shortlisted: 'Shortlisted',
    interviewing: 'Interviewing',
    interview: 'Interviewing',
    offer: 'Offer',
    hired: 'Hired',
    accepted: 'Accepted',
    pending: 'Active',
  }
  return stageMap[rawStage] || 'Active'
}

export async function getSecureChatThreads(): Promise<{
  viewerRole: 'employer' | 'candidate' | null
  canSendMessages: boolean
  totalUnreadCount: number
  threads: SecureChatThreadSummary[]
  error?: string
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      viewerRole: null,
      canSendMessages: false,
      totalUnreadCount: 0,
      threads: [],
      error: 'Not authenticated',
    }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, identity_verified, is_verified, structured_skills')
    .eq('id', user.id)
    .single()

  if (!profile) {
    return {
      viewerRole: null,
      canSendMessages: false,
      totalUnreadCount: 0,
      threads: [],
    }
  }

  const adminDb = getAdminSupabaseClient() || supabase

  if (profile.role === 'employer') {
    const { data: members } = await supabase
      .from('organization_members')
      .select('organization_id, role, organizations:organization_id (id, name, domain, description)')
      .eq('user_id', user.id)

    const memberList = members || []
    if (memberList.length === 0) {
      return {
        viewerRole: 'employer',
        canSendMessages: false,
        totalUnreadCount: 0,
        threads: [],
      }
    }

    const primaryMember: any = memberList[0]
    const primaryOrg: any = Array.isArray(primaryMember?.organizations)
      ? primaryMember.organizations[0]
      : primaryMember?.organizations

    const primaryOrgId = String(primaryMember?.organization_id || '')
    const policyVault = primaryOrgId
      ? await readEmployerRbacPolicyVault(primaryOrgId)
      : null
    const seatAccess = resolveEmployerSeatAccess({
      memberRole: primaryMember?.role,
      userId: user.id,
      userEmail: user.email,
      orgDescription: primaryOrg?.description,
      policyVault,
    })
    const externalChatMode: ExternalApplicantChatCapability =
      seatAccess.capabilities.externalApplicantChat
    const canSendMessages = externalChatMode === 'send_reply'

    if (externalChatMode === 'none') {
      return {
        viewerRole: 'employer',
        canSendMessages: false,
        totalUnreadCount: 0,
        threads: [],
      }
    }

    const orgIds = Array.from(
      new Set(memberList.map((m: any) => m.organization_id).filter(Boolean))
    )

    const { data: jobs } = await adminDb
      .from('jobs')
      .select(
        'id, title, employer_id, organization_id, structured_requirements, organizations:organization_id (name, domain)'
      )
      .in('organization_id', orgIds)

    const jobList = jobs || []
    if (jobList.length === 0) {
      return {
        viewerRole: 'employer',
        canSendMessages,
        totalUnreadCount: 0,
        threads: [],
      }
    }

    const jobMap = new Map<string, any>()
    for (const j of jobList) {
      jobMap.set(j.id, j)
    }

    const { data: apps } = await adminDb
      .from('applications')
      .select(
        'id, job_id, candidate_id, status, is_revealed, initiated_by, match_data, created_at, profiles (full_name, structured_skills)'
      )
      .in('job_id', Array.from(jobMap.keys()))

    const threads: SecureChatThreadSummary[] = []
    for (const app of apps || []) {
      const normStatus = String(app.status || '').toLowerCase()
      if (normStatus === 'rejected' || normStatus === 'declined') continue

      const isInvitation = app.initiated_by === 'employer'
      const isUnlocked = isInvitation
        ? Boolean(
            app.is_revealed === true ||
              ['accepted', 'shortlisted', 'interviewing', 'offer', 'hired'].includes(
                normStatus
              )
          )
        : true

      if (!isUnlocked) continue

      const jobObj = jobMap.get(app.job_id)
      if (!jobObj) continue

      if (
        canSeatAccessExternalApplicantChat({
          access: seatAccess,
          userId: user.id,
          userEmail: user.email,
          jobId: jobObj.id,
          applicationId: app.id,
          jobEmployerId: jobObj.employer_id,
          jobStructuredRequirements: jobObj.structured_requirements,
          appMatchData: app.match_data,
        }) === 'none'
      ) {
        continue
      }

      const orgObj: any = Array.isArray(jobObj.organizations)
        ? jobObj.organizations[0]
        : jobObj.organizations
      const profObj: any = Array.isArray((app as any).profiles)
        ? (app as any).profiles[0]
        : (app as any).profiles
      const md = app.match_data || {}
      const messages: ThreadMessage[] = Array.isArray(md.messages)
        ? md.messages
        : []
      const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null
      const unreadCount = countUnreadMessagesForRole(app, 'employer')

      const legalName =
        md.candidate_full_name || profObj?.full_name || 'Verified Professional'
      const preferredName =
        extractPreferredNameFromStructuredSkills(profObj?.structured_skills) ||
        null
      const counterpartyChatName = formatChatCandidateDisplayName({
        legalName,
        preferredName,
        vaultReleased: true,
      })

      const employerName =
        orgObj?.name || md.employer_org_name || 'Hiring Team'
      const employerEmail =
        md.employer_contact_email ||
        (orgObj?.domain ? `hiring@${orgObj.domain}` : null)

      threads.push({
        applicationId: app.id,
        referenceId: formatReferenceId(app.id),
        jobId: app.job_id,
        roleTitle: jobObj.title || 'Protected Role',
        counterpartyChatName,
        candidatePreferredName: preferredName,
        candidateFullName: legalName,
        candidateEmail: md.candidate_contact_email || null,
        employerName,
        employerEmail,
        stageLabel: resolveChatStageLabel(app),
        channelType: isInvitation ? 'invitation' : 'application',
        lastMessagePreview: lastMsg?.text
          ? String(lastMsg.text).slice(0, 120)
          : isInvitation
          ? 'Invitation accepted — start the conversation.'
          : 'Application unlocked — start the conversation.',
        lastMessageAt:
          md.last_message_at ||
          lastMsg?.created_at ||
          app.created_at ||
          new Date(0).toISOString(),
        unreadCount,
        isUnread: unreadCount > 0,
        messages,
        vaultReleased: true,
      })
    }

    threads.sort(
      (a, b) =>
        new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    )

    const totalUnreadCount = threads.reduce((acc, t) => acc + t.unreadCount, 0)

    return {
      viewerRole: 'employer',
      canSendMessages,
      totalUnreadCount,
      threads,
    }
  }

  // Professional ('candidate') viewer
  const candGate = checkCandidateActivePlanAndVerification(profile)
  const { data: candApps } = await adminDb
    .from('applications')
    .select(
      'id, job_id, candidate_id, status, is_revealed, initiated_by, match_data, created_at, jobs (id, title, organization_id, organizations:organization_id (name, domain))'
    )
    .eq('candidate_id', user.id)

  const selfPreferredName =
    extractPreferredNameFromStructuredSkills(profile.structured_skills) || null
  const selfLegalName = profile.full_name || 'Verified Professional'

  const threads: SecureChatThreadSummary[] = []
  for (const app of candApps || []) {
    const normStatus = String(app.status || '').toLowerCase()
    if (normStatus === 'rejected' || normStatus === 'declined') continue

    const isInvitation = app.initiated_by === 'employer'
    const isUnlocked = isInvitation
      ? Boolean(
          app.is_revealed === true ||
            ['accepted', 'shortlisted', 'interviewing', 'offer', 'hired'].includes(
              normStatus
            )
        )
      : true

    if (!isUnlocked) continue

    const jobObj: any = Array.isArray((app as any).jobs)
      ? (app as any).jobs[0]
      : (app as any).jobs
    const orgObj: any = Array.isArray(jobObj?.organizations)
      ? jobObj.organizations[0]
      : jobObj?.organizations
    const md = app.match_data || {}
    const messages: ThreadMessage[] = Array.isArray(md.messages)
      ? md.messages
      : []
    const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null
    const unreadCount = countUnreadMessagesForRole(app, 'candidate')

    const employerName =
      orgObj?.name || md.employer_org_name || 'Verified Employer'
    const employerEmail =
      md.employer_contact_email ||
      (orgObj?.domain ? `hiring@${orgObj.domain}` : null)

    threads.push({
      applicationId: app.id,
      referenceId: formatReferenceId(app.id),
      jobId: app.job_id,
      roleTitle: jobObj?.title || 'Protected Role',
      counterpartyChatName: employerName,
      candidatePreferredName: selfPreferredName,
      candidateFullName: selfLegalName,
      candidateEmail: md.candidate_contact_email || user.email || null,
      employerName,
      employerEmail,
      stageLabel: resolveChatStageLabel(app),
      channelType: isInvitation ? 'invitation' : 'application',
      lastMessagePreview: lastMsg?.text
        ? String(lastMsg.text).slice(0, 120)
        : isInvitation
        ? 'Invitation accepted — send a note to the hiring team.'
        : 'Application active — send a note to the hiring team.',
      lastMessageAt:
        md.last_message_at ||
        lastMsg?.created_at ||
        app.created_at ||
        new Date(0).toISOString(),
      unreadCount,
      isUnread: unreadCount > 0,
      messages,
      vaultReleased: true,
    })
  }

  threads.sort(
    (a, b) =>
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  )

  const totalUnreadCount = threads.reduce((acc, t) => acc + t.unreadCount, 0)

  return {
    viewerRole: 'candidate',
    canSendMessages: candGate.allowed,
    totalUnreadCount,
    threads,
  }
}

// ============================================================================
// PER-USER CHAT EMAIL PREFERENCES + FIRST-UNREAD COOLDOWN + RESEND BATCH API
// ============================================================================

const ACTIVE_VIEWER_SKIP_MS = 2 * 60 * 1000 // 2 minutes
const RESEND_BATCH_CHUNK_SIZE = 100

interface BatchChatEmailItem {
  to: string
  subject: string
  badgeLabel: string
  heading: string
  bodyLines: string[]
  ctaUrl: string
  ctaLabel: string
}

function shouldNotifyRecipientFirstUnread(params: {
  pref: ChatEmailNotificationPref
  isGeneral: boolean
  lastReadAt?: string | null
  lastNotifiedAt?: string | null
  nowMs: number
}): boolean {
  if (params.pref === 'off') return false
  if (params.isGeneral && params.pref !== 'all_unread') return false

  const lastReadMs = params.lastReadAt
    ? new Date(params.lastReadAt).getTime()
    : 0
  const lastNotifiedMs = params.lastNotifiedAt
    ? new Date(params.lastNotifiedAt).getTime()
    : 0

  // Active-Viewer Skip: user read this thread within the last 2 minutes
  if (lastReadMs > 0 && params.nowMs - lastReadMs < ACTIVE_VIEWER_SKIP_MS) {
    return false
  }

  // First-Unread Gate: notify only if never notified OR user has read since last notification
  if (!lastNotifiedMs) return true
  return lastReadMs > lastNotifiedMs
}

function escapeHtmlSafe(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function sendResendBatchEmails(items: BatchChatEmailItem[]): Promise<void> {
  const resendKey = cleanEnvKey(process.env.RESEND_API_KEY)
  if (!resendKey || items.length === 0) return

  const fallbackInbox = cleanEnvKey(process.env.RESEND_TEST_TO_EMAIL)
  const fromAddress =
    cleanEnvKey(process.env.RESEND_FROM_EMAIL) ||
    'Special Sauce <support@specialsauce.io>'
  const prodBaseUrl = 'https://www.specialsauce.io'

  const payloads = items
    .map((item) => {
      const rawRecipient = (item.to || '').trim()
      if (!rawRecipient) return null
      const isFakeTestAddress =
        rawRecipient.endsWith('@test.com') ||
        rawRecipient.endsWith('@example.com') ||
        rawRecipient.endsWith('.demo@specialsauce.io') ||
        rawRecipient.endsWith('@specialsauce.test')
      const targetEmail =
        isFakeTestAddress && fallbackInbox ? fallbackInbox : rawRecipient
      if (!targetEmail) return null

      const fullUrl = item.ctaUrl.startsWith('http')
        ? item.ctaUrl
        : `${prodBaseUrl}${item.ctaUrl.startsWith('/') ? '' : '/'}${item.ctaUrl}`

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; padding: 28px; border: 1px solid #1e293b; border-radius: 12px; background-color: #0f172a; color: #f1f5f9;">
          <div style="margin-bottom: 18px; padding-bottom: 14px; border-bottom: 1px solid #1e293b;">
            <span style="display: inline-block; padding: 4px 10px; background-color: #0b1220; border: 1px solid #1e293b; color: #38bdf8; border-radius: 999px; font-size: 12px; font-weight: 700;">
              ${escapeHtmlSafe(item.badgeLabel)}
            </span>
          </div>
          <h2 style="color: #f8fafc; font-size: 19px; font-weight: 700; margin: 0 0 12px 0;">
            ${escapeHtmlSafe(item.heading)}
          </h2>
          ${item.bodyLines
            .map(
              (line) =>
                `<p style="color: #cbd5e1; font-size: 14px; line-height: 1.6; margin: 0 0 10px 0;">${escapeHtmlSafe(line)}</p>`
            )
            .join('')}
          <div style="margin-top: 22px; padding-top: 18px; border-top: 1px solid #1e293b;">
            <a href="${fullUrl}" style="display: inline-block; padding: 11px 18px; background-color: #10b981; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; border-radius: 10px;">
              ${escapeHtmlSafe(item.ctaLabel)}
            </a>
          </div>
        </div>
      `

      return {
        from: fromAddress,
        to: [targetEmail],
        reply_to: 'support@specialsauce.io',
        subject: item.subject,
        html,
      }
    })
    .filter(Boolean)

  for (let i = 0; i < payloads.length; i += RESEND_BATCH_CHUNK_SIZE) {
    const chunk = payloads.slice(i, i + RESEND_BATCH_CHUNK_SIZE)
    try {
      await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      })
    } catch (err) {
      console.warn('Resend batch chat email warning:', err)
    }
  }
}

export async function getChatEmailNotificationPreference(): Promise<{
  ok: boolean
  pref: ChatEmailNotificationPref
  error?: string
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      ok: false,
      pref: DEFAULT_CHAT_EMAIL_PREF,
      error: 'Not authenticated',
    }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('structured_skills')
    .eq('id', user.id)
    .maybeSingle()

  return {
    ok: true,
    pref: extractChatEmailPrefFromStructuredSkills(profile?.structured_skills),
  }
}

export async function updateChatEmailNotificationPreference(
  rawPref: ChatEmailNotificationPref
): Promise<{
  ok: boolean
  pref: ChatEmailNotificationPref
  error?: string
}> {
  noStore()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      ok: false,
      pref: DEFAULT_CHAT_EMAIL_PREF,
      error: 'Not authenticated',
    }
  }

  const pref = normalizeChatEmailPref(rawPref)
  const adminDb = getAdminSupabaseClient() || supabase

  const { data: profile } = await adminDb
    .from('profiles')
    .select('structured_skills')
    .eq('id', user.id)
    .maybeSingle()

  const existingSkills = Array.isArray(profile?.structured_skills)
    ? profile.structured_skills
    : []
  const existingPrefObj =
    existingSkills.find(
      (item: any) => item && typeof item === 'object' && item._ss_pref_meta === true
    ) || {}
  const otherItems = existingSkills.filter(
    (item: any) => !(item && typeof item === 'object' && item._ss_pref_meta === true)
  )

  const nextSkills = [
    ...otherItems,
    {
      ...existingPrefObj,
      _ss_pref_meta: true,
      chat_email_pref: pref,
    },
  ]

  const { error } = await adminDb
    .from('profiles')
    .update({ structured_skills: nextSkills })
    .eq('id', user.id)

  if (error) {
    return { ok: false, pref, error: error.message }
  }

  revalidatePath('/dashboard/profile')
  return { ok: true, pref }
}

// ============================================================================
// STRICTLY EMPLOYER-ISOLATED HIRING TEAM CHAT (#general, Team Huddles, 1-on-1 DMs)
// ============================================================================

export interface EmployerTeammateContact {
  userId: string
  email: string
  displayName: string
  atsRole: EmployerAtsRole
  roleLabel: string
}

export interface InternalTeamThreadSummary {
  threadKey: string
  kind: InternalTeamThreadKind
  title: string
  subtitle: string
  applicationId?: string | null
  applicantName?: string | null
  roleTitle?: string | null
  participantUserIds?: string[]
  audienceSummary?: string
  audienceNames?: string[]
  lastMessagePreview: string
  lastMessageAt: string
  unreadCount: number
  isUnread: boolean
  messages: InternalTeamMessage[]
}

async function resolveAuthenticatedEmployerContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle()

  if (profile?.role !== 'employer') return null

  const { data: member } = await supabase
    .from('organization_members')
    .select(
      'organization_id, role, organizations:organization_id (id, name, description)'
    )
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) return null

  const orgObj: any = Array.isArray((member as any).organizations)
    ? (member as any).organizations[0]
    : (member as any).organizations

  const organizationId = String(member.organization_id)
  const policyVault = await readEmployerRbacPolicyVault(organizationId)
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any).role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: orgObj?.description,
    policyVault,
  })

  const displayName =
    sanitizeSeatDisplayName(profile?.full_name) ||
    sanitizeSeatDisplayName(user.user_metadata?.full_name) ||
    user.email?.split('@')[0] ||
    'Teammate'

  return {
    user,
    organizationId,
    organizationName: String(orgObj?.name || 'Hiring Workspace'),
    orgDescription: String(orgObj?.description || ''),
    effectiveRole: seatAccess.legacyAtsRole,
    roleLabel: seatAccess.baseRoleLabel,
    displayName,
    policyVault,
    seatAccess,
  }
}

interface TeammateWithAccess extends EmployerTeammateContact {
  memberRole: string
  seatAccess: ResolvedEmployerSeatAccess
}

async function fetchOrganizationTeammates(
  organizationId: string,
  orgDescription: string,
  policyVault: EmployerRbacPolicyVault
): Promise<TeammateWithAccess[]> {
  const adminDb = getAdminSupabaseClient()
  if (!adminDb || !organizationId) return []

  const { data: members } = await adminDb
    .from('organization_members')
    .select('user_id, role')
    .eq('organization_id', organizationId)

  const memberList = members || []
  const userIds = Array.from(
    new Set(memberList.map((m: any) => String(m.user_id || '')).filter(Boolean))
  )
  if (userIds.length === 0) return []

  const { data: profiles } = await adminDb
    .from('profiles')
    .select('id, full_name')
    .in('id', userIds)
  const profMap = new Map<string, string>()
  for (const p of profiles || []) {
    if (p?.id && p?.full_name) profMap.set(p.id, String(p.full_name))
  }

  const contacts: TeammateWithAccess[] = []
  for (const m of memberList) {
    const uid = String(m.user_id || '')
    if (!uid) continue
    const email = (await resolveAuthUserEmail(uid)) || ''
    const seatAccess = resolveEmployerSeatAccess({
      memberRole: m.role,
      userId: uid,
      userEmail: email,
      orgDescription,
      policyVault,
    })
    const cleanName =
      sanitizeSeatDisplayName(profMap.get(uid)) ||
      (email ? email.split('@')[0] : 'Teammate')
    contacts.push({
      userId: uid,
      email,
      displayName: cleanName,
      atsRole: seatAccess.legacyAtsRole,
      roleLabel: seatAccess.baseRoleLabel,
      memberRole: String(m.role || 'member'),
      seatAccess,
    })
  }

  return contacts.sort((a, b) => a.displayName.localeCompare(b.displayName))
}

function countInternalUnread(
  messages: InternalTeamMessage[],
  userId: string,
  lastReadAtMap: Record<string, string>
): number {
  const lastReadMs = lastReadAtMap?.[userId]
    ? new Date(lastReadAtMap[userId]).getTime()
    : 0
  return (messages || []).filter((m) => {
    if (!m || m.sender_user_id === userId) return false
    const createdMs = new Date(m.created_at || 0).getTime()
    return !lastReadMs || createdMs > lastReadMs
  }).length
}

export async function getEmployerInternalTeamChatData(): Promise<{
  ok: boolean
  organizationId?: string
  organizationName?: string
  currentUserId?: string
  canAccessGeneralAndDms?: boolean
  canAccessHuddles?: boolean
  teammates: EmployerTeammateContact[]
  threads: InternalTeamThreadSummary[]
  totalInternalUnreadCount: number
  error?: string
}> {
  noStore()
  const ctx = await resolveAuthenticatedEmployerContext()
  if (!ctx) {
    return {
      ok: false,
      teammates: [],
      threads: [],
      totalInternalUnreadCount: 0,
      error: 'Forbidden: Employer workspace membership required.',
    }
  }

  const canAccessGeneralAndDms = ctx.seatAccess.capabilities.canAccessInternalGeneralAndDms
  const canAccessHuddles = ctx.seatAccess.capabilities.canAccessApplicantHuddles

  const adminDb = getAdminSupabaseClient()
  const [vault, teammatesWithAccess, orgJobsRes] = await Promise.all([
    readEmployerTeamChatVault(ctx.organizationId),
    fetchOrganizationTeammates(ctx.organizationId, ctx.orgDescription, ctx.policyVault),
    adminDb
      ? adminDb
          .from('jobs')
          .select('id, title, employer_id, structured_requirements')
          .eq('organization_id', ctx.organizationId)
      : Promise.resolve({ data: [] as any[] }),
  ])

  const generalPermittedSeats = teammatesWithAccess.filter(
    (t) => t.seatAccess.capabilities.canAccessInternalGeneralAndDms
  )
  const generalAudienceSummary = `Visible to ${generalPermittedSeats.length} permitted Hiring Team ${
    generalPermittedSeats.length === 1 ? 'seat' : 'seats'
  } · Applicants can never see internal rooms`

  const jobMap = new Map<string, any>()
  for (const j of orgJobsRes.data || []) {
    if (j?.id) jobMap.set(String(j.id), j)
  }

  // Auto-provision per-applicant Hiring Team channels for every accessible active pipeline item
  const accessibleAppsById = new Map<
    string,
    {
      applicationId: string
      applicantName: string
      roleTitle: string
      stageLabel: string
      recencyIso: string
      audienceSummary: string
      audienceNames: string[]
    }
  >()

  if (canAccessHuddles && adminDb && jobMap.size > 0) {
    const { data: orgApps } = await adminDb
      .from('applications')
      .select(
        'id, job_id, status, is_revealed, initiated_by, match_data, created_at, profiles (full_name)'
      )
      .in('job_id', Array.from(jobMap.keys()))

    for (const app of orgApps || []) {
      const normStatus = String(app.status || '').toLowerCase()
      if (normStatus === 'rejected' || normStatus === 'declined') continue

      const isInvitation = app.initiated_by === 'employer'
      const isUnlocked = isInvitation
        ? Boolean(
            app.is_revealed === true ||
              ['accepted', 'shortlisted', 'interviewing', 'offer', 'hired'].includes(
                normStatus
              )
          )
        : true
      if (!isUnlocked) continue

      const jobObj = jobMap.get(String(app.job_id))
      if (!jobObj) continue

      if (
        !canSeatAccessApplicantHuddle({
          access: ctx.seatAccess,
          userId: ctx.user.id,
          userEmail: ctx.user.email,
          jobId: jobObj.id,
          applicationId: app.id,
          jobEmployerId: jobObj.employer_id,
          jobStructuredRequirements: jobObj.structured_requirements,
          appMatchData: app.match_data,
        })
      ) {
        continue
      }

      const permittedHuddleSeats = teammatesWithAccess.filter((t) =>
        canSeatAccessApplicantHuddle({
          access: t.seatAccess,
          userId: t.userId,
          userEmail: t.email,
          jobId: jobObj.id,
          applicationId: app.id,
          jobEmployerId: jobObj.employer_id,
          jobStructuredRequirements: jobObj.structured_requirements,
          appMatchData: app.match_data,
        })
      )
      const audienceNames = permittedHuddleSeats.map((t) => t.displayName)
      const audienceSummary = `Visible to ${permittedHuddleSeats.length} permitted Hiring Team ${
        permittedHuddleSeats.length === 1 ? 'seat' : 'seats'
      } · Excludes recused & restricted seats`

      const profObj: any = Array.isArray((app as any).profiles)
        ? (app as any).profiles[0]
        : (app as any).profiles
      const md = app.match_data || {}
      const legalName = String(
        md.candidate_full_name || profObj?.full_name || 'Verified Professional'
      ).trim()
      const roleTitle = String(jobObj.title || 'Protected Role').trim()
      const stageLabel = resolveChatStageLabel(app)
      const recencyIso = String(
        md._ss_meta?.ats_stage_updated_at ||
          md.last_message_at ||
          app.created_at ||
          new Date(0).toISOString()
      )

      accessibleAppsById.set(String(app.id), {
        applicationId: String(app.id),
        applicantName: legalName,
        roleTitle,
        stageLabel,
        recencyIso,
        audienceSummary,
        audienceNames,
      })
    }
  }

  const teammateMap = new Map<string, TeammateWithAccess>()
  for (const t of teammatesWithAccess) teammateMap.set(t.userId, t)

  const threads: InternalTeamThreadSummary[] = []
  const seenHuddleAppIds = new Set<string>()

  for (const rec of Object.values(vault.threads || {})) {
    if (rec.kind === 'dm') {
      if (!canAccessGeneralAndDms) continue
      const participants =
        rec.participant_user_ids || parseDmParticipantIds(rec.thread_key) || []
      if (!participants.includes(ctx.user.id)) continue
      const peerId = participants.find((id) => id !== ctx.user.id) || ctx.user.id
      const peer = teammateMap.get(peerId)
      const unreadCount = countInternalUnread(
        rec.messages,
        ctx.user.id,
        rec.last_read_at
      )
      const lastMsg =
        rec.messages.length > 0 ? rec.messages[rec.messages.length - 1] : null
      threads.push({
        threadKey: rec.thread_key,
        kind: 'dm',
        title: peer ? peer.displayName : rec.title || 'Teammate DM',
        subtitle: peer ? `${peer.roleLabel} · 1-on-1 DM` : '1-on-1 Teammate DM',
        participantUserIds: participants,
        audienceSummary: peer
          ? `Private 1-on-1 DM between you and ${peer.displayName}`
          : 'Private 1-on-1 teammate conversation',
        lastMessagePreview: lastMsg
          ? `${lastMsg.sender_name}: ${lastMsg.text}`.slice(0, 120)
          : 'Private 1-on-1 teammate conversation',
        lastMessageAt: rec.last_message_at,
        unreadCount,
        isUnread: unreadCount > 0,
        messages: rec.messages,
      })
      continue
    }

    if (rec.kind === 'huddle') {
      if (!canAccessHuddles) continue
      const huddleAppId =
        rec.application_id ||
        (rec.thread_key.startsWith('huddle:')
          ? rec.thread_key.slice('huddle:'.length)
          : null)
      const liveApp = huddleAppId ? accessibleAppsById.get(huddleAppId) : null
      // Strictly require live dossier + huddle access (blocks recused & out-of-scope seats)
      if (!liveApp) {
        continue
      }
      if (huddleAppId) seenHuddleAppIds.add(huddleAppId)

      const unreadCount = countInternalUnread(
        rec.messages,
        ctx.user.id,
        rec.last_read_at
      )
      const lastMsg =
        rec.messages.length > 0 ? rec.messages[rec.messages.length - 1] : null
      const displayApplicantName =
        liveApp.applicantName || rec.applicant_name || rec.title.replace(/\s*·\s*Huddle$/i, '')
      const displayRoleTitle = liveApp.roleTitle || rec.role_title || 'Protected Role'

      threads.push({
        threadKey: rec.thread_key,
        kind: 'huddle',
        title: displayApplicantName,
        subtitle: `${displayRoleTitle} · ${liveApp.stageLabel}`,
        applicationId: huddleAppId,
        applicantName: displayApplicantName,
        roleTitle: displayRoleTitle,
        audienceSummary: liveApp.audienceSummary,
        audienceNames: liveApp.audienceNames,
        lastMessagePreview: lastMsg
          ? `${lastMsg.sender_name}: ${lastMsg.text}`.slice(0, 120)
          : 'No team notes yet — start an internal huddle',
        lastMessageAt: lastMsg ? rec.last_message_at : liveApp.recencyIso || rec.last_message_at,
        unreadCount,
        isUnread: unreadCount > 0,
        messages: rec.messages,
      })
      continue
    }

    if (!canAccessGeneralAndDms) continue

    const unreadCount = countInternalUnread(
      rec.messages,
      ctx.user.id,
      rec.last_read_at
    )
    const lastMsg =
      rec.messages.length > 0 ? rec.messages[rec.messages.length - 1] : null
    threads.push({
      threadKey: rec.thread_key,
      kind: rec.kind,
      title: rec.title,
      subtitle: rec.subtitle || 'Workspace-wide hiring team room',
      applicationId: rec.application_id || null,
      applicantName: rec.applicant_name || null,
      roleTitle: rec.role_title || null,
      audienceSummary: generalAudienceSummary,
      audienceNames: generalPermittedSeats.map((t) => t.displayName),
      lastMessagePreview: lastMsg
        ? `${lastMsg.sender_name}: ${lastMsg.text}`.slice(0, 120)
        : 'Announcements & quick workspace syncs',
      lastMessageAt: rec.last_message_at,
      unreadCount,
      isUnread: unreadCount > 0,
      messages: rec.messages,
    })
  }

  // Append auto-provisioned applicant channels that have not been messaged yet
  for (const [appId, info] of accessibleAppsById.entries()) {
    if (seenHuddleAppIds.has(appId)) continue
    threads.push({
      threadKey: `huddle:${appId}`,
      kind: 'huddle',
      title: info.applicantName,
      subtitle: `${info.roleTitle} · ${info.stageLabel}`,
      applicationId: appId,
      applicantName: info.applicantName,
      roleTitle: info.roleTitle,
      audienceSummary: info.audienceSummary,
      audienceNames: info.audienceNames,
      lastMessagePreview: 'No team notes yet — start an internal huddle',
      lastMessageAt: info.recencyIso,
      unreadCount: 0,
      isUnread: false,
      messages: [],
    })
  }

  // Keep #general pinned at top; within huddles, prioritize active message threads first, then pipeline recency
  threads.sort((a, b) => {
    if (a.threadKey === 'general') return -1
    if (b.threadKey === 'general') return 1
    if (a.kind === 'huddle' && b.kind === 'huddle') {
      const aHasMsg = a.messages.length > 0 ? 1 : 0
      const bHasMsg = b.messages.length > 0 ? 1 : 0
      if (aHasMsg !== bHasMsg) return bHasMsg - aHasMsg
    }
    return (
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    )
  })

  const totalInternalUnreadCount = threads.reduce(
    (sum, t) => sum + t.unreadCount,
    0
  )

  return {
    ok: true,
    organizationId: ctx.organizationId,
    organizationName: ctx.organizationName,
    currentUserId: ctx.user.id,
    canAccessGeneralAndDms,
    canAccessHuddles,
    teammates: canAccessGeneralAndDms
      ? teammatesWithAccess
          .filter(
            (t) =>
              t.userId !== ctx.user.id &&
              t.seatAccess.capabilities.canAccessInternalGeneralAndDms
          )
          .map(({ userId, email, displayName, atsRole, roleLabel }) => ({
            userId,
            email,
            displayName,
            atsRole,
            roleLabel,
          }))
      : [],
    threads,
    totalInternalUnreadCount,
  }
}

export async function markInternalTeamChatThreadRead(
  threadKey: string
): Promise<{ ok: boolean; error?: string }> {
  noStore()
  const ctx = await resolveAuthenticatedEmployerContext()
  if (!ctx) return { ok: false, error: 'Forbidden' }

  const cleanKey = String(threadKey || '').trim()
  if (!cleanKey) return { ok: false, error: 'Missing threadKey' }

  if (cleanKey === 'general' && !ctx.seatAccess.capabilities.canAccessInternalGeneralAndDms) {
    return { ok: false, error: 'Forbidden: Your seat does not have access to #general.' }
  }
  if (cleanKey.startsWith('dm:')) {
    if (!ctx.seatAccess.capabilities.canAccessInternalGeneralAndDms) {
      return { ok: false, error: 'Forbidden: Your seat does not have access to teammate DMs.' }
    }
    const participants = parseDmParticipantIds(cleanKey)
    if (!participants || !participants.includes(ctx.user.id)) {
      return { ok: false, error: 'Forbidden: Not a participant in this DM.' }
    }
  }
  if (cleanKey.startsWith('huddle:') && !ctx.seatAccess.capabilities.canAccessApplicantHuddles) {
    return { ok: false, error: 'Forbidden: Your seat does not have access to Applicant Team Chats.' }
  }

  const nowIso = new Date().toISOString()
  await mutateEmployerTeamChatVault(ctx.organizationId, (vault) => {
    const existing = vault.threads[cleanKey]
    if (!existing) return vault
    return {
      ...vault,
      threads: {
        ...vault.threads,
        [cleanKey]: {
          ...existing,
          last_read_at: {
            ...(existing.last_read_at || {}),
            [ctx.user.id]: nowIso,
          },
        },
      },
    }
  })

  return { ok: true }
}

export async function sendInternalTeamChatMessage(params: {
  threadKey: string
  text: string
  applicationId?: string | null
  applicantName?: string | null
  roleTitle?: string | null
  dmTargetUserId?: string | null
}): Promise<{
  ok: boolean
  messages?: InternalTeamMessage[]
  threadKey?: string
  error?: string
}> {
  noStore()
  const ctx = await resolveAuthenticatedEmployerContext()
  if (!ctx) {
    return {
      ok: false,
      error: 'Forbidden: Employer workspace membership required.',
    }
  }

  const trimmed = String(params.text || '').trim()
  if (!trimmed) return { ok: false, error: 'Please enter a message.' }
  if (trimmed.length > 2000) {
    return { ok: false, error: 'Message is too long (max 2,000 characters).' }
  }

  const adminDb = getAdminSupabaseClient()
  const teammates = await fetchOrganizationTeammates(
    ctx.organizationId,
    ctx.orgDescription,
    ctx.policyVault
  )
  const teammateById = new Map<string, TeammateWithAccess>()
  for (const t of teammates) teammateById.set(t.userId, t)

  let resolvedKey = String(params.threadKey || '').trim()
  let kind: InternalTeamThreadKind = 'general'
  let title = '#general'
  let subtitle = 'Workspace-wide hiring team room'
  let participantUserIds: string[] | undefined
  let appId: string | null = params.applicationId || null
  let applicantName: string | null = params.applicantName || null
  let roleTitle: string | null = params.roleTitle || null
  let huddleJobObj: any = null
  let huddleAppMatchData: any = null

  if (resolvedKey === 'general') {
    if (!ctx.seatAccess.capabilities.canAccessInternalGeneralAndDms) {
      return { ok: false, error: 'Forbidden: Your seat does not have access to #general.' }
    }
    kind = 'general'
  } else if (resolvedKey.startsWith('huddle:')) {
    if (!ctx.seatAccess.capabilities.canAccessApplicantHuddles) {
      return {
        ok: false,
        error: 'Forbidden: Your seat does not have access to internal Applicant Team Chats.',
      }
    }
    kind = 'huddle'
    appId = appId || resolvedKey.slice('huddle:'.length)
    // Verify the application belongs to this Employer's organization & seat RBAC + recusal policy
    if (adminDb && appId) {
      const { data: appCheck } = await adminDb
        .from('applications')
        .select(
          'id, match_data, jobs!inner(id, employer_id, organization_id, title, structured_requirements), profiles(full_name)'
        )
        .eq('id', appId)
        .maybeSingle()
      const jobRow: any = Array.isArray((appCheck as any)?.jobs)
        ? (appCheck as any).jobs[0]
        : (appCheck as any)?.jobs
      const profRow: any = Array.isArray((appCheck as any)?.profiles)
        ? (appCheck as any).profiles[0]
        : (appCheck as any)?.profiles
      if (!appCheck || String(jobRow?.organization_id || '') !== ctx.organizationId) {
        return {
          ok: false,
          error: 'Forbidden: Application does not belong to your workspace.',
        }
      }
      if (
        !canSeatAccessApplicantHuddle({
          access: ctx.seatAccess,
          userId: ctx.user.id,
          userEmail: ctx.user.email,
          jobId: jobRow?.id,
          applicationId: appCheck.id,
          jobEmployerId: jobRow?.employer_id,
          jobStructuredRequirements: jobRow?.structured_requirements,
          appMatchData: (appCheck as any)?.match_data,
        })
      ) {
        return {
          ok: false,
          error: 'Forbidden: You do not have access to this applicant huddle.',
        }
      }
      huddleJobObj = jobRow
      huddleAppMatchData = (appCheck as any)?.match_data
      applicantName =
        applicantName ||
        String(
          (appCheck as any)?.match_data?.candidate_full_name ||
            profRow?.full_name ||
            'Verified Professional'
        )
      roleTitle = roleTitle || String(jobRow?.title || 'Protected Role')
    }
    title = applicantName || 'Applicant'
    subtitle = roleTitle || 'Internal Team Chat'
  } else if (resolvedKey.startsWith('dm:') || params.dmTargetUserId) {
    if (!ctx.seatAccess.capabilities.canAccessInternalGeneralAndDms) {
      return {
        ok: false,
        error: 'Forbidden: Your seat does not have access to 1-on-1 teammate DMs.',
      }
    }
    kind = 'dm'
    let participants = parseDmParticipantIds(resolvedKey)
    if (!participants && params.dmTargetUserId) {
      resolvedKey = buildDmThreadKey(ctx.user.id, params.dmTargetUserId)
      participants = parseDmParticipantIds(resolvedKey)
    }
    if (!participants || !participants.includes(ctx.user.id)) {
      return { ok: false, error: 'Forbidden: Invalid 1-on-1 DM participants.' }
    }
    const otherId = participants.find((id) => id !== ctx.user.id)
    if (!otherId || !teammateById.has(otherId)) {
      return {
        ok: false,
        error: 'Teammate must belong to your active Employer workspace.',
      }
    }
    participantUserIds = participants
    const otherPeer = teammateById.get(otherId)!
    title = otherPeer.displayName
    subtitle = `${otherPeer.roleLabel} · 1-on-1 DM`
  } else {
    return { ok: false, error: 'Unsupported team thread type.' }
  }

  const nowIso = new Date().toISOString()
  const nowMs = Date.now()
  const newMsg: InternalTeamMessage = {
    id: `tm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sender_user_id: ctx.user.id,
    sender_name: ctx.displayName,
    sender_role_label: ctx.roleLabel,
    text: trimmed,
    created_at: nowIso,
  }

  const updatedVault = await mutateEmployerTeamChatVault(
    ctx.organizationId,
    (vault) => {
      const prev = vault.threads[resolvedKey]
      const prevMsgs = prev?.messages || []
      return {
        ...vault,
        threads: {
          ...vault.threads,
          [resolvedKey]: {
            thread_key: resolvedKey,
            kind,
            title: prev?.title || title,
            subtitle: prev?.subtitle || subtitle,
            application_id: appId || prev?.application_id || null,
            applicant_name: applicantName || prev?.applicant_name || null,
            role_title: roleTitle || prev?.role_title || null,
            participant_user_ids:
              participantUserIds || prev?.participant_user_ids,
            messages: [...prevMsgs, newMsg],
            last_message_at: nowIso,
            last_read_at: {
              ...(prev?.last_read_at || {}),
              [ctx.user.id]: nowIso,
            },
            last_email_notified_at: {
              ...(prev?.last_email_notified_at || {}),
            },
          },
        },
      }
    }
  )

  const threadRecord = updatedVault.threads[resolvedKey]

  // First-Unread Cooldown + Resend Batch API notification for eligible teammates
  if (adminDb && threadRecord) {
    let candidateRecipientIds: string[] = []
    if (kind === 'dm') {
      candidateRecipientIds = (participantUserIds || []).filter((uid) => {
        if (uid === ctx.user.id) return false
        const peer = teammateById.get(uid)
        return Boolean(peer?.seatAccess.capabilities.canAccessInternalGeneralAndDms)
      })
    } else if (kind === 'general') {
      candidateRecipientIds = teammates
        .filter(
          (t) =>
            t.userId !== ctx.user.id &&
            t.seatAccess.capabilities.canAccessInternalGeneralAndDms
        )
        .map((t) => t.userId)
    } else {
      // Huddle: ONLY teammates who pass canSeatAccessApplicantHuddle (never recused or huddle-blocked seats!)
      const activeSet = new Set<string>()
      for (const m of threadRecord.messages) {
        if (m.sender_user_id && m.sender_user_id !== ctx.user.id) {
          activeSet.add(m.sender_user_id)
        }
      }
      for (const t of teammates) {
        if (
          t.userId !== ctx.user.id &&
          t.seatAccess.capabilities.pipelineScope === 'all_roles'
        ) {
          activeSet.add(t.userId)
        }
      }
      if (appId) {
        const handoffs: any[] = Array.isArray(
          huddleAppMatchData?._ss_meta?.interview_handoffs
        )
          ? huddleAppMatchData._ss_meta.interview_handoffs
          : []
        const handoffEmails = new Set(
          handoffs
            .map((h) => String(h?.assigneeEmail || '').trim().toLowerCase())
            .filter(Boolean)
        )
        for (const t of teammates) {
          if (
            t.userId !== ctx.user.id &&
            t.email &&
            handoffEmails.has(t.email.toLowerCase())
          ) {
            activeSet.add(t.userId)
          }
        }
      }
      candidateRecipientIds = Array.from(activeSet).filter((uid) => {
        const peer = teammateById.get(uid)
        if (!peer) return false
        return canSeatAccessApplicantHuddle({
          access: peer.seatAccess,
          userId: peer.userId,
          userEmail: peer.email,
          jobId: huddleJobObj?.id,
          applicationId: appId,
          jobEmployerId: huddleJobObj?.employer_id,
          jobStructuredRequirements: huddleJobObj?.structured_requirements,
          appMatchData: huddleAppMatchData,
        })
      })
    }

    if (candidateRecipientIds.length > 0) {
      const { data: recProfiles } = await adminDb
        .from('profiles')
        .select('id, structured_skills')
        .in('id', candidateRecipientIds)
      const recPrefMap = new Map<string, ChatEmailNotificationPref>()
      for (const p of recProfiles || []) {
        recPrefMap.set(
          p.id,
          extractChatEmailPrefFromStructuredSkills(p.structured_skills)
        )
      }

      const batchItems: BatchChatEmailItem[] = []
      const notifiedIds: string[] = []
      const roomLabel =
        kind === 'general'
          ? '#general'
          : kind === 'dm'
          ? `1-on-1 DM from ${ctx.displayName}`
          : `Team Huddle (${applicantName || 'Pipeline Applicant'})`

      for (const uid of candidateRecipientIds) {
        const peer = teammateById.get(uid)
        if (!peer?.email) continue
        const pref = recPrefMap.get(uid) || DEFAULT_CHAT_EMAIL_PREF
        const lastReadAt = threadRecord.last_read_at?.[uid] || null
        const lastNotifiedAt =
          threadRecord.last_email_notified_at?.[uid] || null

        if (
          shouldNotifyRecipientFirstUnread({
            pref,
            isGeneral: kind === 'general',
            lastReadAt,
            lastNotifiedAt,
            nowMs,
          })
        ) {
          batchItems.push({
            to: peer.email,
            subject: `[${ctx.organizationName}] New internal message in ${roomLabel}`,
            badgeLabel: 'Hiring Team · Internal Only',
            heading: `${ctx.displayName} posted in ${roomLabel}`,
            bodyLines: [
              `You have an unread internal Hiring Team message in ${ctx.organizationName}.`,
              'Open Secure Chat in your Employer workspace to view and reply. No further alerts will be sent for this thread until you read it.',
            ],
            ctaUrl: `/dashboard/employer/pipeline?teamChat=${encodeURIComponent(
              resolvedKey
            )}`,
            ctaLabel: 'Open Hiring Team Chat →',
          })
          notifiedIds.push(uid)
        }
      }

      if (batchItems.length > 0) {
        await sendResendBatchEmails(batchItems)
        await mutateEmployerTeamChatVault(ctx.organizationId, (v) => {
          const cur = v.threads[resolvedKey]
          if (!cur) return v
          const nextNotified = { ...(cur.last_email_notified_at || {}) }
          for (const uid of notifiedIds) nextNotified[uid] = nowIso
          return {
            ...v,
            threads: {
              ...v.threads,
              [resolvedKey]: {
                ...cur,
                last_email_notified_at: nextNotified,
              },
            },
          }
        })
      }
    }
  }

  return {
    ok: true,
    threadKey: resolvedKey,
    messages: threadRecord?.messages || [newMsg],
  }
}
