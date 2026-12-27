'use server'

import Groq from 'groq-sdk'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { SUPPORT_FAQS, type SupportFaqItem } from '@/constants/faqs'
import {
  getOpsServiceClient,
  getUserOpsTickets,
  appendUserTicketReply,
  pushToOpsControlPlane,
  submitSupportTicketCsat,
  getMergedPublicSupportFaqs,
  recordKbTelemetryEvent,
  type UserVisibleTicket,
  type KbTelemetryOutcome,
  type KbTelemetrySurface,
  type KbTelemetryAudienceTier,
} from '@/lib/ops-bridge'
import {
  getOrgUnallocatedBridgeReserve,
  getPublicRoleCheckDisplay,
} from '@/lib/employer-billing'
import { resolveSupportEntitlementForUser } from '@/lib/support-entitlement'

function cleanEnvKey(val?: string | null): string {
  if (!val) return ''
  return val.trim().replace(/^["']+|["']+$/g, '').trim()
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`))
    }, ms)
    promise
      .then((val) => {
        clearTimeout(timer)
        resolve(val)
      })
      .catch((err) => {
        clearTimeout(timer)
        reject(err)
      })
  })
}

// Per-user in-memory rate limit buckets for AI Concierge & Telemetry
const conciergeRateBucket = new Map<string, number[]>()
const telemetryRateBucket = new Map<string, number[]>()

function checkRateLimit(
  bucket: Map<string, number[]>,
  key: string,
  windowMs: number,
  maxRequests: number
): boolean {
  const now = Date.now()
  const prev = (bucket.get(key) || []).filter((ts) => now - ts < windowMs)
  if (prev.length >= maxRequests) {
    bucket.set(key, prev)
    return false
  }
  prev.push(now)
  bucket.set(key, prev)
  if (bucket.size > 1500) {
    for (const [k, list] of bucket.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs)
      if (fresh.length === 0) bucket.delete(k)
      else bucket.set(k, fresh)
    }
  }
  return true
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'how',
  'what', 'why', 'when', 'where', 'can', 'not', 'are', 'was', 'were',
  'need', 'help', 'issue', 'problem', 'question', 'please', 'about', 'into',
  'our', 'your', 'you', 'they', 'them', 'does', 'cant', 'wont', 'didnt',
])

function scoreKbArticlesForQuery(
  faqs: SupportFaqItem[],
  queryText: string,
  platformArea?: string,
  targetRole?: 'candidate' | 'employer' | null,
  limit = 4
): SupportFaqItem[] {
  const raw = String(queryText || '').toLowerCase().trim()
  const areaLower = String(platformArea || '').toLowerCase()
  const tokens = raw
    .replace(/[^a-z0-9/]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))

  const scored = faqs
    .filter((f) => !targetRole || f.target === 'all' || f.target === targetRole)
    .map((faq) => {
      let score = 0
      const qLower = faq.question.toLowerCase()
      const aLower = faq.answer.toLowerCase()
      const cLower = faq.category.toLowerCase()
      const combined = `${qLower} ${aLower} ${cLower}`

      if (areaLower) {
        if (areaLower.includes('stripe') && (combined.includes('stripe') || combined.includes('id check'))) score += 3
        if (areaLower.includes('domain') && (combined.includes('domain') || combined.includes('dns') || combined.includes('ein'))) score += 4
        if (areaLower.includes('billing') && (combined.includes('$99') || combined.includes('reserve') || combined.includes('invoice'))) score += 3
        if (areaLower.includes('ats') && (combined.includes('pipeline') || combined.includes('payroll') || combined.includes('seat'))) score += 3
        if (areaLower.includes('truefit') && combined.includes('truefit')) score += 4
      }

      for (const tok of tokens) {
        if (qLower.includes(tok)) score += 6
        if (cLower.includes(tok)) score += 3
        if (aLower.includes(tok)) score += 2
      }

      if (raw.length >= 6 && qLower.includes(raw)) score += 10
      if (faq.audience_gate === 'paid_employer_ats' && score > 0) score += 2

      return { faq, score }
    })
    .filter((item) => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.faq)

  return scored
}

const CANONICAL_DASHBOARD_LINK_ALLOWLIST = new Set([
  '/dashboard/employer',
  '/dashboard/employer/roles',
  '/dashboard/employer/roles/new',
  '/dashboard/employer/membership',
  '/dashboard/employer/settings',
  '/dashboard/employer/invitations',
  '/dashboard/employer/reports',
  '/dashboard/employer/archive',
  '/dashboard/employer/talent',
  '/dashboard/support',
  '/dashboard/support?tab=security',
  '/dashboard/how-it-works',
  '/dashboard/profile',
  '/dashboard/preferences',
  '/dashboard/membership',
  '/dashboard/roles',
  '/dashboard/invitations',
])

function sanitizeActionLinks(
  rawLinks: unknown,
  seatRole?: string
): Array<{ label: string; href: string }> {
  if (!Array.isArray(rawLinks)) return []
  const out: Array<{ label: string; href: string }> = []
  const seen = new Set<string>()
  for (const item of rawLinks) {
    if (!item || typeof item !== 'object') continue
    const label = String((item as any).label || '').trim().slice(0, 64)
    const href = String((item as any).href || '').trim()
    if (!label || !href.startsWith('/dashboard/')) continue
    if (!CANONICAL_DASHBOARD_LINK_ALLOWLIST.has(href)) continue
    if (seatRole === 'interviewer' && href.includes('/membership')) continue
    if (seen.has(href)) continue
    seen.add(href)
    out.push({ label, href })
    if (out.length >= 3) break
  }
  return out
}

export async function fetchMySupportTicketsAction(): Promise<{
  tickets: UserVisibleTicket[]
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { tickets: [], error: 'Not authenticated' }
  }

  const tickets = await getUserOpsTickets(user.id, user.email)
  return { tickets }
}

export async function replyToSupportTicketAction(
  ticketId: string,
  replyText: string
): Promise<{
  ok: boolean
  error?: string
  tickets?: UserVisibleTicket[]
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to reply to a ticket.' }
  }

  const cleanText = (replyText || '').trim()
  if (!cleanText) {
    return { ok: false, error: 'Please enter a reply message.' }
  }

  // Tab 5 Guard: Enforce active paid subscription via centralized entitlement helper
  const entitlement = await resolveSupportEntitlementForUser(user)
  if (!entitlement.isPaidSubscriber) {
    return {
      ok: false,
      error:
        '2-way support ticket replies require an active paid monthly plan. Please use the Verification or Billing Blocker form if you are blocked on account access or checkout.',
    }
  }

  const res = await appendUserTicketReply({
    ticketId,
    userId: user.id,
    userEmail: user.email || '',
    replyText: cleanText,
  })

  if (!res.ok) {
    return { ok: false, error: res.error || 'Could not post reply.' }
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  if (resendKey && user.email) {
    const mainAppUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || 'https://specialsauce.io'
    ).replace(/\/+$/, '')
    const publicLogoUrl = `${mainAppUrl}/logo.png`
    const escapeHtml = (val: string) =>
      val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
    const safeTicketId = String(ticketId || '').replace(/[\r\n]+/g, '').trim()
    const escapedTicketId = escapeHtml(safeTicketId)
    const encodedTicketId = encodeURIComponent(safeTicketId)
    const escapedCleanText = escapeHtml(cleanText)

    const customerHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; padding: 32px 28px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
        <div style="margin-bottom: 24px; padding-bottom: 20px; border-bottom: 1px solid #f1f5f9;">
          <img src="${publicLogoUrl}" alt="Special Sauce" style="height: 52px; width: auto; display: block; margin-bottom: 14px;" />
          <div>
            <span style="display: inline-block; padding: 4px 10px; background-color: #0f172a; color: #f8fafc; border-radius: 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; margin-right: 8px;">
              SPECIAL SAUCE™ SUPPORT CENTER
            </span>
            <span style="display: inline-block; padding: 4px 10px; background-color: #eef2ff; color: #4338ca; border-radius: 6px; font-size: 12px; font-weight: 700; font-family: monospace;">
              Ref: ${escapedTicketId}
            </span>
          </div>
        </div>
        <h2 style="color: #0f172a; font-size: 19px; font-weight: 800; margin: 0 0 10px 0;">
          We received your update on ticket ${escapedTicketId}
        </h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 14px 0;">
          Your note has been added to your support ticket thread and our team has been notified. Here is a copy of what you submitted:
        </p>
        <div style="padding: 16px; background-color: #f8fafc; border-left: 4px solid #0077D4; border-radius: 8px; color: #1e293b; font-size: 14px; line-height: 1.6; margin: 16px 0; white-space: pre-wrap;">${escapedCleanText}</div>
        <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 16px 0 0 0;">
          You can view the live status of your ticket anytime in your dashboard Support Center, or reply directly to this email (keeping <strong>[${escapedTicketId}]</strong> in the subject line).
        </p>
        <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #f1f5f9;">
          <a href="${mainAppUrl}/dashboard/support?tab=ticket&ticket=${encodedTicketId}" style="display: inline-block; padding: 12px 20px; background-color: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; border-radius: 10px;">
            View Ticket in Support Center →
          </a>
        </div>
      </div>
    `

    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: user.email.toLowerCase().endsWith('@specialsauce.io')
            ? 'Special Sauce System <ops-alerts@specialsauce.io>'
            : 'Special Sauce Support <support@specialsauce.io>',
          to: [user.email],
          reply_to: 'support@specialsauce.io',
          subject: `[${safeTicketId}] Update Confirmation: Your reply has been posted`,
          html: customerHtml,
          text: `We received your update on ticket ${safeTicketId}:\n\n${cleanText}`,
        }),
      })
    } catch {}
  }

  revalidatePath('/dashboard/support')
  const tickets = await getUserOpsTickets(user.id, user.email)
  return { ok: true, tickets }
}

export async function submitTicketCsatAction(
  ticketId: string,
  rating: number,
  comment: string
): Promise<{
  ok: boolean
  error?: string
  tickets?: UserVisibleTicket[]
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to rate a ticket.' }
  }

  const res = await submitSupportTicketCsat({
    ticketId,
    userId: user.id,
    userEmail: user.email || '',
    rating,
    comment,
  })

  if (!res.ok) {
    return { ok: false, error: res.error || 'Could not save feedback rating.' }
  }

  revalidatePath('/dashboard/support')
  const tickets = await getUserOpsTickets(user.id, user.email)
  return { ok: true, tickets }
}

// ============================================================================
// OPTION C TIER-1 CONCIERGE (PAID EMPLOYER WORKSPACE SEATS — GROQ + RBAC DIAGNOSTICS)
// ============================================================================

export interface PaidConciergeResult {
  ok: boolean
  error?: string
  source?: 'groq_120b' | 'groq_20b' | 'deterministic_fallback'
  summary?: string
  steps?: string[]
  diagnostics?: {
    seatRole: string
    seatRoleLabel: string
    organizationName: string
    domainVerified: boolean
    activeOpenRolesCount: number
    displayedChecksRemaining?: number
    displayedChecksAllocated?: number
    unallocatedReserveChecks?: number
    compensationMasked: boolean
  }
  matchedArticles?: Array<{
    id: string
    category: string
    question: string
    answer: string
    audience_gate?: 'public' | 'member' | 'paid_employer_ats'
  }>
  actionLinks?: Array<{ label: string; href: string }>
  zeroMatch?: boolean
}

export async function runPaidWorkspaceConciergeAction(input: {
  subject: string
  message: string
  category?: string
  platformArea?: string
}): Promise<PaidConciergeResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to use Workspace Support Concierge.' }
  }

  const entitlement = await resolveSupportEntitlementForUser(user)
  if (!entitlement.canUploadAttachments || entitlement.userRole !== 'employer' || !entitlement.org) {
    return {
      ok: false,
      error: 'Workspace Support Concierge is available on active paid Employer Workspaces.',
    }
  }

  if (!checkRateLimit(conciergeRateBucket, user.id, 5 * 60 * 1000, 8)) {
    return {
      ok: false,
      error: 'You have run several instant checks in a row. Please wait a minute or submit your ticket directly below.',
    }
  }

  const subject = String(input.subject || '').trim().slice(0, 180)
  const message = String(input.message || '').trim().slice(0, 1500)
  const platformArea = String(input.platformArea || 'Other / General Platform').trim()

  if (subject.length + message.length < 6) {
    return {
      ok: false,
      error: 'Please enter a brief subject or description so Concierge can inspect your workspace.',
    }
  }

  const org = entitlement.org
  const seatRole = entitlement.workspaceSupportContext?.seatRole || 'recruiter'
  const seatRoleLabel = entitlement.workspaceSupportContext?.seatRoleLabel || 'Recruiter / HR'
  const isInterviewer = seatRole === 'interviewer'
  const domainVerified = Boolean(
    org.domain_verified === true || org.verification_status === 'verified'
  )

  const dbReader = getOpsServiceClient() || supabase
  const { data: activeJobs } = await dbReader
    .from('jobs')
    .select('id, is_active, structured_requirements')
    .eq('organization_id', org.id)
    .eq('is_active', true)
    .limit(50)

  const activeList = (activeJobs || []).filter((j: any) => {
    const reqs = Array.isArray(j.structured_requirements) ? j.structured_requirements : []
    const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    return meta.practice_draft !== true
  })

  // Strictly use getPublicRoleCheckDisplay (25 down to 0) — NEVER expose hidden grace cushion
  let displayedChecksRemaining = 0
  let displayedChecksAllocated = 0
  for (const job of activeList) {
    const pub = getPublicRoleCheckDisplay(job)
    displayedChecksRemaining += pub.displayedRemaining
    displayedChecksAllocated += pub.totalAllocated
  }
  const unallocatedReserveChecks = getOrgUnallocatedBridgeReserve(org)

  const diagnostics: PaidConciergeResult['diagnostics'] = {
    seatRole,
    seatRoleLabel,
    organizationName: entitlement.workspaceSupportContext?.organizationName || 'Employer Workspace',
    domainVerified,
    activeOpenRolesCount: activeList.length,
    ...(isInterviewer
      ? {}
      : {
          displayedChecksRemaining,
          displayedChecksAllocated,
          unallocatedReserveChecks,
        }),
    compensationMasked: isInterviewer,
  }

  const allPaidFaqs = await getMergedPublicSupportFaqs(SUPPORT_FAQS, {
    includePaidEmployerAts: true,
    includeMemberGuides: true,
    viewerRole: 'employer',
  })
  const matched = scoreKbArticlesForQuery(
    allPaidFaqs,
    `${subject} ${message}`,
    platformArea,
    'employer',
    4
  )

  const defaultLinks: Array<{ label: string; href: string }> = isInterviewer
    ? [
        { label: 'Employer Dashboard', href: '/dashboard/employer' },
        { label: 'Security & Privacy Docs', href: '/dashboard/support?tab=security' },
      ]
    : [
        { label: 'Manage Roles', href: '/dashboard/employer/roles' },
        { label: 'Company & Team Settings', href: '/dashboard/employer/settings' },
        { label: 'Membership & Billing', href: '/dashboard/employer/membership' },
      ]

  const buildDeterministicFallback = (): PaidConciergeResult => {
    if (matched.length === 0) {
      return {
        ok: true,
        source: 'deterministic_fallback',
        summary:
          'We checked your live workspace diagnostics and did not find an exact Knowledge Base match for this question. You can submit directly to our U.S. human support team below.',
        steps: [
          `Verified seat role: ${seatRoleLabel} on ${diagnostics.organizationName} (Domain ${domainVerified ? 'Verified' : 'Pending'}).`,
          `Active Open Roles: ${activeList.length}${
            !isInterviewer
              ? ` · Displayed Sponsored ID Checks remaining: ${displayedChecksRemaining} of ${displayedChecksAllocated} · Unallocated Reserve: ${unallocatedReserveChecks}.`
              : '.'
          }`,
          'Click "Still Need US Human Support — Submit Ticket" below to open a 2-way ticket immediately.',
        ],
        diagnostics,
        matchedArticles: [],
        actionLinks: defaultLinks,
        zeroMatch: true,
      }
    }

    const top = matched[0]
    return {
      ok: true,
      source: 'deterministic_fallback',
      summary: `Based on your ${seatRoleLabel} seat and "${top.question}", here is the recommended resolution:`,
      steps: [
        top.answer.split('\n')[0].slice(0, 320),
        `Live workspace status: Domain ${domainVerified ? 'Verified' : 'Pending'} · ${activeList.length} Active Open Role(s)${
          !isInterviewer
            ? ` · ${displayedChecksRemaining}/${displayedChecksAllocated} Sponsored ID Checks remaining (${unallocatedReserveChecks} in Reserve).`
            : '.'
        }`,
        'If this resolves your question, click "This Solved My Issue" below. Otherwise, submit directly to our U.S. human support team in 1 click.',
      ],
      diagnostics,
      matchedArticles: matched.map((m) => ({
        id: m.id,
        category: m.category,
        question: m.question,
        answer: m.answer,
        audience_gate: m.audience_gate,
      })),
      actionLinks: defaultLinks,
      zeroMatch: false,
    }
  }

  const groqKey = cleanEnvKey(process.env.GROQ_API_KEY)
  if (!groqKey || matched.length === 0) {
    return buildDeterministicFallback()
  }

  const kbContext = matched
    .map(
      (a) =>
        `[${a.id}] (${a.category}) Q: ${a.question}\nA: ${a.answer}`
    )
    .join('\n\n')

  const diagSummary = isInterviewer
    ? JSON.stringify({
        seatRole: seatRoleLabel,
        domainVerified,
        activeOpenRolesCount: activeList.length,
        note: 'Interviewer seat: NEVER mention billing amounts, reserve packs, or compensation/offer figures.',
      })
    : JSON.stringify({
        seatRole: seatRoleLabel,
        domainVerified,
        activeOpenRolesCount: activeList.length,
        displayedChecksRemaining,
        displayedChecksAllocated,
        unallocatedReserveChecks,
      })

  const systemPrompt =
    'You are the Special Sauce Workspace Support Concierge for paid Employer Workspace seats. ' +
    'Answer strictly using the provided Special Sauce Knowledge Base articles and live workspace diagnostics. ' +
    'Use plain English. NEVER use the word "candidate" (use "Professional"), NEVER mention any hidden grace cushion, and NEVER reveal compensation/offer figures or billing details to an Interviewer seat. ' +
    'Return ONLY valid JSON: {"summary": string, "steps": string[], "action_links": [{"label": string, "href": string}]}. ' +
    'Every href in action_links MUST be one of: /dashboard/employer, /dashboard/employer/roles, /dashboard/employer/roles/new, /dashboard/employer/membership, /dashboard/employer/settings, /dashboard/employer/invitations, /dashboard/employer/reports, /dashboard/employer/archive, /dashboard/employer/talent, /dashboard/support?tab=security, /dashboard/how-it-works.'

  const userPrompt =
    `Category: ${input.category || 'General Support'}\n` +
    `Platform Area: ${platformArea}\n` +
    `Subject: ${subject}\n` +
    `Message: ${message}\n\n` +
    `Live RBAC-Safe Workspace Diagnostics:\n${diagSummary}\n\n` +
    `Retrieved Special Sauce Knowledge Base Articles:\n${kbContext}`

  const attempts: Array<{
    model: string
    source: 'groq_120b' | 'groq_20b'
    sdkTimeout: number
    wrapTimeout: number
  }> = [
    { model: 'openai/gpt-oss-120b', source: 'groq_120b', sdkTimeout: 4500, wrapTimeout: 4800 },
    { model: 'openai/gpt-oss-20b', source: 'groq_20b', sdkTimeout: 3800, wrapTimeout: 4000 },
  ]

  for (const att of attempts) {
    try {
      const groq = new Groq({
        apiKey: groqKey,
        timeout: att.sdkTimeout,
        maxRetries: 0,
      })
      const completion = await withTimeout(
        (groq.chat.completions as any).create({
          model: att.model,
          temperature: 0.1,
          max_tokens: 1024,
          reasoning_effort: 'low',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        att.wrapTimeout,
        `Concierge (${att.model})`
      )
      const raw = String((completion as any)?.choices?.[0]?.message?.content || '').trim()
      if (!raw) continue
      const parsed = JSON.parse(raw)
      const summary = String(parsed?.summary || '').trim()
      const steps = Array.isArray(parsed?.steps)
        ? parsed.steps.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 5)
        : []
      if (!summary || steps.length === 0) continue

      const safeLinks = sanitizeActionLinks(parsed?.action_links, seatRole)
      return {
        ok: true,
        source: att.source,
        summary,
        steps,
        diagnostics,
        matchedArticles: matched.map((m) => ({
          id: m.id,
          category: m.category,
          question: m.question,
          answer: m.answer,
          audience_gate: m.audience_gate,
        })),
        actionLinks: safeLinks.length > 0 ? safeLinks : defaultLinks,
        zeroMatch: false,
      }
    } catch {}
  }

  return buildDeterministicFallback()
}

// ============================================================================
// $0-TOKEN DETERMINISTIC DIAGNOSTIC FOR FREE-FOR-LIFE PROS & PRACTICE EMPLOYERS
// ============================================================================

export async function runFreeAccountDiagnosticAction(input: {
  blockerType: string
  query?: string
}): Promise<{
  ok: boolean
  diagnosticHints: string[]
  matchedArticles: Array<{
    id: string
    category: string
    question: string
    answer: string
  }>
  zeroMatch: boolean
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, diagnosticHints: [], matchedArticles: [], zeroMatch: true }
  }

  const entitlement = await resolveSupportEntitlementForUser(user)
  const hints: string[] = []

  if (entitlement.userRole === 'employer') {
    const domainVerified = Boolean(
      entitlement.org?.domain_verified === true ||
        entitlement.org?.verification_status === 'verified'
    )
    hints.push(
      domainVerified
        ? 'Your company work-domain is verified. You can activate your $99/mo Employer Workspace anytime under Membership & Plan Settings.'
        : 'Your company domain is not yet verified. Confirm you signed in with a corporate work-domain email (free Gmail/Yahoo/Outlook addresses are blocked) or add the DNS TXT record on your root domain (@).'
    )
    if (input.blockerType === 'business_domain_ein') {
      hints.push(
        'Double-check your 9-digit Federal EIN and State of Incorporation match your official IRS or Secretary of State filing.'
      )
    }
  } else {
    const idVerified = Boolean(
      entitlement.profile?.identity_verified === true ||
        entitlement.profile?.is_verified === true
    )
    hints.push(
      idVerified
        ? 'Your Verified Professional Shield is active ($0/mo free for life). If your legal name changed, you can run a $5 self-service legal-name ID recheck in Membership & Plan Settings.'
        : 'Your one-time Stripe Identity check is not yet complete. You can verify for $5 direct, redeem a $5 Career Gift Voucher (SS-GIFT-XXXX-XXXX), or verify at $0 when applying through an Employer /apply/[token] link.'
    )
    if (input.blockerType === 'government_id_check') {
      hints.push(
        'Stripe Identity checks usually sync in 15–60 seconds. Click "Refresh Status" on your Dashboard after completing the photo ID scan.'
      )
    }
  }

  // Strictly General Public KB ONLY (includePaidEmployerAts: false)
  const publicFaqs = await getMergedPublicSupportFaqs(SUPPORT_FAQS, {
    includePaidEmployerAts: false,
  })
  const querySeed =
    String(input.query || '').trim() ||
    (input.blockerType === 'government_id_check'
      ? 'stripe photo id check processing legal name'
      : input.blockerType === 'business_domain_ein'
      ? 'corporate domain dns txt ein verification'
      : input.blockerType === 'plan_upgrade_checkout'
      ? 'payment card billing practice mode employer workspace'
      : 'pdf resume upload visibility')

  const matched = scoreKbArticlesForQuery(
    publicFaqs,
    querySeed,
    undefined,
    entitlement.userRole,
    3
  )

  return {
    ok: true,
    diagnosticHints: hints,
    matchedArticles: matched.map((m) => ({
      id: m.id,
      category: m.category,
      question: m.question,
      answer: m.answer,
    })),
    zeroMatch: matched.length === 0,
  }
}

export async function logSupportDeflectionTelemetryAction(input: {
  outcome: KbTelemetryOutcome
  surface: KbTelemetrySurface
  articleIds?: string[]
  platformArea?: string
  topicHint?: string
}): Promise<{ ok: boolean; eventId?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { ok: false }
  if (!checkRateLimit(telemetryRateBucket, user.id, 10 * 60 * 1000, 30)) {
    return { ok: false }
  }

  const entitlement = await resolveSupportEntitlementForUser(user)
  const audienceTier: KbTelemetryAudienceTier =
    entitlement.userRole === 'employer'
      ? entitlement.canUploadAttachments
        ? 'paid_employer_workspace'
        : 'practice_employer'
      : 'free_professional'

  return recordKbTelemetryEvent({
    outcome: input.outcome,
    surface: input.surface,
    audience_tier: audienceTier,
    article_ids: input.articleIds || [],
    platform_area: input.platformArea || 'Other / General Platform',
    topic_hint: input.topicHint,
  })
}

const ACCOUNT_BLOCKER_TYPE_MAP: Record<
  string,
  { label: string; platformArea: string; defaultArticles: string[] }
> = {
  government_id_check: {
    label: 'Government ID Check (Stripe Identity)',
    platformArea: 'Stripe Identity Verification (Professional)',
    defaultArticles: ['c1', 'c9', 'all1'],
  },
  business_domain_ein: {
    label: 'Business Domain or EIN Verification',
    platformArea: 'Corporate Domain / DNS Verification (Employer)',
    defaultArticles: ['e1', 'e8'],
  },
  plan_upgrade_checkout: {
    label: 'Plan Upgrade or Checkout Issue',
    platformArea: 'Billing, Subscriptions & Credits',
    defaultArticles: ['e4', 'all5', 'c7'],
  },
  resume_upload_application: {
    label: 'Resume Upload or Application Blocker',
    platformArea: '2-Stage Resume & Contact Vault',
    defaultArticles: ['c16', 'c10'],
  },
}

export async function submitAccountBlockerReportAction(input: {
  blockerType: string
  summary: string
  errorDetail?: string
  deflectionAcknowledged: boolean
  suggestedArticleIds?: string[]
}): Promise<{
  ok: boolean
  ticketId?: string
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false,
      error: 'You must be signed in to report an account or checkout blocker.',
    }
  }

  const blockerKey = String(input.blockerType || '').trim()
  const blockerMeta = ACCOUNT_BLOCKER_TYPE_MAP[blockerKey]
  if (!blockerMeta) {
    return {
      ok: false,
      error: 'Please select the blocker category that matches your issue.',
    }
  }

  if (!input.deflectionAcknowledged) {
    return {
      ok: false,
      error:
        'Please review the troubleshooting steps above and confirm you are still blocked before submitting.',
    }
  }

  const summary = String(input.summary || '').trim().slice(0, 140)
  const errorDetail = String(input.errorDetail || '').trim().slice(0, 1200)
  if (summary.length < 6) {
    return {
      ok: false,
      error: 'Please enter a short summary of what is blocking you (at least 6 characters).',
    }
  }

  const entitlement = await resolveSupportEntitlementForUser(user)
  const profile = entitlement.profile
  const org = entitlement.org

  let accountTierLabel = 'Professional • FREE FOR LIFE ($0/mo)'
  let orgContext = ''
  let orgIdForOps = ''
  let orgNameForOps = ''
  let seatRoleLabel = ''

  if (entitlement.userRole === 'employer') {
    if (org && entitlement.workspaceSupportContext) {
      seatRoleLabel = entitlement.workspaceSupportContext.seatRoleLabel
      orgIdForOps = entitlement.workspaceSupportContext.organizationId
      orgNameForOps = entitlement.workspaceSupportContext.organizationName
      accountTierLabel = entitlement.isPaidSubscriber
        ? `Employer • ${String(entitlement.employerTierInfo?.tier || 'employer_base').toUpperCase()} (${seatRoleLabel})`
        : `Employer • FREE WORKSPACE TEST-DRIVE ($0/mo · ${seatRoleLabel})`
      orgContext = `${orgNameForOps} (Org ID: ${orgIdForOps}${org.domain ? ` | ${org.domain}` : ''}) | Seat Role: ${seatRoleLabel}`
    } else {
      accountTierLabel = 'Employer • FREE WORKSPACE TEST-DRIVE ($0/mo)'
    }
  } else {
    accountTierLabel = `Professional • ${String(entitlement.candidateTierInfo?.tier || 'explorer').toUpperCase()} ($0/mo)`
  }

  const ticketId = `TKT-${Date.now().toString().slice(-6)}`
  const reporterName = String(
    profile?.full_name || profile?.name || user.email?.split('@')[0] || 'Account Member'
  ).trim()
  const reporterEmail = String(
    profile?.contact_email || profile?.email || user.email || ''
  )
    .trim()
    .toLowerCase()
  const subjectTag = `[Account Blocker — ${blockerMeta.label}] ${summary}`

  const descriptionLines = [
    `Blocker Type: ${blockerMeta.label}`,
    `Account Tier: ${accountTierLabel}`,
    `Account ID: ${user.id}`,
    orgContext ? `Workspace Context: ${orgContext}` : '',
    `Self-Help Deflection Confirmed: Yes`,
    '',
    '--- SUMMARY ---',
    summary,
    errorDetail ? '' : '',
    errorDetail ? '--- ERROR MESSAGE / STEP ---' : '',
    errorDetail || '',
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))

  await pushToOpsControlPlane({
    event_type: 'work_item',
    id: ticketId,
    work_item_type: 'Support_Ticket',
    state: 'open',
    status: 'new',
    priority: 'P1_High',
    owned_by: 'Unassigned',
    subject: subjectTag,
    category: 'Account / Checkout Blocker',
    platform_area: blockerMeta.platformArea,
    root_cause: 'Account / Access Assistance',
    related_ref_id: '',
    account_tier: accountTierLabel,
    description: descriptionLines.join('\n'),
    reporter_user_id: user.id,
    reporter_name: reporterName,
    reporter_email: reporterEmail || 'unknown@user',
    reporter_role: seatRoleLabel
      ? `EMPLOYER (${seatRoleLabel.toUpperCase()})`
      : String(profile?.role || 'professional').toUpperCase(),
    organization_context: orgContext,
    organization_id: orgIdForOps || undefined,
    organization_name: orgNameForOps || undefined,
    seat_role: seatRoleLabel || undefined,
    page_url: '/dashboard/support',
    attachments: [],
  })

  // Record escalated telemetry against suggested General KB articles
  const articleIds =
    Array.isArray(input.suggestedArticleIds) && input.suggestedArticleIds.length > 0
      ? input.suggestedArticleIds
      : blockerMeta.defaultArticles
  await recordKbTelemetryEvent({
    outcome: articleIds.length > 0 ? 'escalated' : 'zero_match',
    surface: 'free_account_desk',
    audience_tier:
      entitlement.userRole === 'employer'
        ? entitlement.canUploadAttachments
          ? 'paid_employer_workspace'
          : 'practice_employer'
        : 'free_professional',
    article_ids: articleIds,
    platform_area: blockerMeta.platformArea,
    topic_hint: summary,
  }).catch(() => {})

  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  if (resendKey) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Special Sauce System <ops-alerts@specialsauce.io>',
          to: ['support@specialsauce.io'],
          reply_to: 'support@specialsauce.io',
          subject: `[${ticketId}] ${subjectTag}`,
          text: [
            `Ticket ID: ${ticketId}`,
            `Reporter: ${reporterName} (${reporterEmail || 'unknown'})`,
            `Account ID: ${user.id}`,
            `Account Tier: ${accountTierLabel}`,
            orgContext ? `Workspace: ${orgContext}` : '',
            `Blocker Type: ${blockerMeta.label}`,
            '',
            summary,
            errorDetail ? `\nError / Step Detail:\n${errorDetail}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        }),
      })
    } catch {}
  }

  revalidatePath('/dashboard/support')
  return { ok: true, ticketId }
}
