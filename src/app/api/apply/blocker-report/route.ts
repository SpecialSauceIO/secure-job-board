import { NextRequest, NextResponse } from 'next/server'
import { pushToOpsControlPlane, recordKbTelemetryEvent } from '@/lib/ops-bridge'
import { resolvePublicApplyPortalContext } from '@/lib/apply-portal'
import { enforceShiftGateLease } from '@/lib/shiftgate'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const ALLOWED_ISSUE_TYPES: Record<
  string,
  { label: string; platformArea: string; articleIds: string[] }
> = {
  'Resume PDF Upload': {
    label: 'Resume PDF Upload',
    platformArea: '2-Stage Resume & Contact Vault',
    articleIds: ['c16'],
  },
  'Government ID Scan': {
    label: 'Government ID Scan',
    platformArea: 'Stripe Identity Verification (Professional)',
    articleIds: ['c1', 'c9'],
  },
  'Existing Account Sign-In': {
    label: 'Existing Account Sign-In',
    platformArea: 'Onboarding & Authentication',
    articleIds: ['all3', 'all4'],
  },
  'Other Technical Blocker': {
    label: 'Other Technical Blocker',
    platformArea: 'Other / General Platform',
    articleIds: [],
  },
}

// In-memory rate-limit buckets (per-IP & per-email+token)
const ipBucket = new Map<string, number[]>()
const emailTokenBucket = new Map<string, number[]>()

const IP_WINDOW_MS = 10 * 60 * 1000 // 10 minutes
const IP_MAX_REQUESTS = 5
const EMAIL_TOKEN_WINDOW_MS = 2 * 60 * 1000 // 2 minutes
const EMAIL_TOKEN_MAX_REQUESTS = 1

function pruneAndCheckBucket(
  bucket: Map<string, number[]>,
  key: string,
  windowMs: number,
  maxRequests: number,
  now: number
): boolean {
  const prev = (bucket.get(key) || []).filter((ts) => now - ts < windowMs)
  if (prev.length >= maxRequests) {
    bucket.set(key, prev)
    return false
  }
  prev.push(now)
  bucket.set(key, prev)
  if (bucket.size > 2000) {
    for (const [k, list] of bucket.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs)
      if (fresh.length === 0) bucket.delete(k)
      else bucket.set(k, fresh)
    }
  }
  return true
}

function extractClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }
  const realIp = req.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 64)
  return 'unknown-ip'
}

export async function POST(req: NextRequest) {
  try {
    const sg = await enforceShiftGateLease(req, '/api/apply/blocker-report', undefined, {
      decoyPayload: {
        ok: true,
        ticketId: 'TKT-000000',
        message: 'Thank you. Your report has been received.',
      },
    })
    if (!sg.allowed && sg.decoyResponse) {
      return sg.decoyResponse
    }

    const body = await req.json().catch(() => ({}))

    // 1. Silent honeypot rejection (never pollute Ops Vault)
    const honeypot = String(
      body?.website ?? body?.company_website ?? body?.hp ?? ''
    ).trim()
    if (honeypot.length > 0) {
      return NextResponse.json({
        ok: true,
        ticketId: 'TKT-000000',
        message: 'Thank you. Your report has been received.',
      })
    }

    // 2. Strict input validation & trimming
    const token = String(body?.token || '').trim().slice(0, 120)
    const fullName = String(body?.fullName || '').trim().slice(0, 100)
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 160)
    const rawIssueType = String(body?.issueType || '').trim().slice(0, 80)
    const details = String(body?.details || '').trim().slice(0, 1000)

    if (!token || !token.startsWith('ss_inv_')) {
      return NextResponse.json(
        { ok: false, error: 'Invalid application link.' },
        { status: 400 }
      )
    }
    if (fullName.length < 2) {
      return NextResponse.json(
        { ok: false, error: 'Please enter your full name.' },
        { status: 400 }
      )
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      )
    }

    const issueMeta = ALLOWED_ISSUE_TYPES[rawIssueType]
    if (!issueMeta) {
      return NextResponse.json(
        { ok: false, error: 'Please select a valid issue type.' },
        { status: 400 }
      )
    }
    if (details.length < 8) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Please briefly describe what happened (at least 8 characters).',
        },
        { status: 400 }
      )
    }

    // 3. Per-IP and per-email+token rate limiting
    const now = Date.now()
    const clientIp = extractClientIp(req)
    const emailTokenKey = `${email}|${token}`

    const emailAllowed = pruneAndCheckBucket(
      emailTokenBucket,
      emailTokenKey,
      EMAIL_TOKEN_WINDOW_MS,
      EMAIL_TOKEN_MAX_REQUESTS,
      now
    )
    if (!emailAllowed) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'A technical blocker report for this email and role was just submitted. Please wait a couple of minutes before submitting another report.',
        },
        { status: 429 }
      )
    }

    const ipAllowed = pruneAndCheckBucket(
      ipBucket,
      clientIp,
      IP_WINDOW_MS,
      IP_MAX_REQUESTS,
      now
    )
    if (!ipAllowed) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Too many blocker reports from this connection. Please wait a few minutes and try again.',
        },
        { status: 429 }
      )
    }

    // 4. Verify token maps to a real active job opening (never leak confidential org or internal check counts)
    const portal = await resolvePublicApplyPortalContext(token)
    if (!portal.active || !portal.role || !portal.organizationId) {
      return NextResponse.json(
        { ok: false, error: 'This application link is no longer active.' },
        { status: 404 }
      )
    }

    const maskedTokenPrefix = `${token.slice(0, 14)}...`
    const ticketId = `TKT-${Date.now().toString().slice(-6)}`
    const subjectTag = `[Apply Portal Blocker — ${issueMeta.label}] ${portal.role.title}`

    const orgLabelForOps = portal.isConfidential
      ? `Confidential Employer (Org ID: ${portal.organizationId})`
      : `${portal.companyName} (Org ID: ${portal.organizationId})`

    const descriptionText = [
      `Issue Type: ${issueMeta.label}`,
      `Applicant Name: ${fullName}`,
      `Applicant Email: ${email}`,
      `Job Opening: ${portal.role.title} (Job ID: ${portal.role.id})`,
      `Organization: ${orgLabelForOps}`,
      `Confidential Mode: ${portal.isConfidential ? 'Yes' : 'No'}`,
      `Apply Token Prefix: ${maskedTokenPrefix}`,
      '',
      '--- WHAT HAPPENED ---',
      details,
    ].join('\n')

    await pushToOpsControlPlane({
      event_type: 'work_item',
      id: ticketId,
      work_item_type: 'Support_Ticket',
      state: 'open',
      status: 'new',
      priority: 'P1_High',
      owned_by: 'Unassigned',
      subject: subjectTag,
      category: 'Apply Portal Technical Blocker',
      platform_area: issueMeta.platformArea,
      root_cause: 'Account / Access Assistance',
      related_ref_id: portal.role.id,
      account_tier: 'External Applicant (Apply Portal)',
      description: descriptionText,
      reporter_user_id: 'guest-apply-portal',
      reporter_name: fullName,
      reporter_email: email,
      reporter_role: 'APPLICANT',
      organization_context: `${orgLabelForOps} | Role: ${portal.role.title} (${portal.role.id}) | Token: ${maskedTokenPrefix}`,
      organization_id: portal.organizationId,
      page_url: `/apply/${maskedTokenPrefix}`,
      attachments: [],
    })

    // Record escalated or zero_match telemetry for guest /apply/[token] drawer
    await recordKbTelemetryEvent({
      outcome: issueMeta.articleIds.length > 0 ? 'escalated' : 'zero_match',
      surface: 'guest_apply_drawer',
      audience_tier: 'guest',
      article_ids: issueMeta.articleIds,
      platform_area: issueMeta.platformArea,
      topic_hint: details,
    }).catch(() => {})

    // 5. Outbound Ops notification strictly per Tab 3 (graceful no-throw in local dev)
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
              `Applicant: ${fullName} (${email})`,
              `Role: ${portal.role.title} (${portal.role.id})`,
              `Organization ID: ${portal.organizationId}${portal.isConfidential ? ' (Confidential Mode)' : ''}`,
              `Token Prefix: ${maskedTokenPrefix}`,
              `Issue Type: ${issueMeta.label}`,
              '',
              details,
            ].join('\n'),
          }),
        })
      } catch {}
    }

    // Response strictly omits any confidential org details or internal check counts
    return NextResponse.json({
      ok: true,
      ticketId,
      message: `Report logged (${ticketId}). Our support team will review and reach out by email if needed.`,
    })
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        error: err?.message || 'Unable to submit blocker report right now. Please try again.',
      },
      { status: 500 }
    )
  }
}
