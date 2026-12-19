import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  verifyBridgeWaiveFloorParams,
  waiveBridgeTrueFitFloorForApplicant,
} from '@/lib/inbound-shield'

export const dynamic = 'force-dynamic'

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getAppBaseUrl(req: Request): string {
  const envUrl = String(process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '')
  if (envUrl.startsWith('https://') || envUrl.startsWith('http://localhost')) {
    return envUrl
  }
  try {
    const u = new URL(req.url)
    return `${u.protocol}//${u.host}`
  } catch {
    return 'https://www.specialsauce.io'
  }
}

function renderHtmlPage(params: {
  title: string
  badge: string
  badgeTone: 'sky' | 'emerald' | 'rose'
  heading: string
  bodyHtml: string
  status?: number
}): NextResponse {
  const badgeStyle =
    params.badgeTone === 'emerald'
      ? 'background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);color:#6ee7b7;'
      : params.badgeTone === 'rose'
        ? 'background:rgba(244,63,94,0.12);border:1px solid rgba(244,63,94,0.35);color:#fda4af;'
        : 'background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.35);color:#7dd3fc;'

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(params.title)} — SpecialSauce.io</title>
</head>
<body style="margin:0;min-height:100vh;background:#020617;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;">
  <main style="width:100%;max-width:540px;background:#0f172a;border:1px solid #1e293b;border-radius:20px;padding:32px;box-shadow:0 24px 60px rgba(0,0,0,0.45);">
    <div style="display:inline-block;padding:6px 12px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;${badgeStyle}">
      ${escapeHtml(params.badge)}
    </div>
    <h1 style="margin:18px 0 12px;font-size:22px;line-height:1.3;font-weight:800;color:#ffffff;">
      ${escapeHtml(params.heading)}
    </h1>
    ${params.bodyHtml}
    <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #1e293b;font-size:12px;color:#64748b;">
      SpecialSauce.io &middot; The World&apos;s First Secured Workforce Ecosystem&trade;
    </p>
  </main>
</body>
</html>`

  return new NextResponse(html, {
    status: params.status ?? 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

async function sendWaiverUnlockedEmail(params: {
  to: string
  organizationName: string
  roleTitle: string
  bridgeUrl: string
}): Promise<boolean> {
  const resendKey = String(process.env.RESEND_API_KEY || '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
  if (!resendKey || !params.to || !params.to.includes('@')) return false

  const fromEmail =
    String(process.env.RESEND_FROM_EMAIL || '').trim() ||
    'SpecialSauce.io <no-reply@specialsauce.io>'

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#020617;padding:32px 16px;color:#f8fafc;">
      <div style="max-width:560px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:28px;">
        <p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;">
          Verified Hiring Bridge &middot; Identity Verification Unlocked
        </p>
        <h2 style="margin:0 0 14px;font-size:20px;line-height:1.35;color:#ffffff;">
          ${escapeHtml(params.organizationName)} unlocked your $0 identity verification
        </h2>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
          <strong>${escapeHtml(params.organizationName)}</strong> reviewed your profile for
          <strong>${escapeHtml(params.roleTitle)}</strong> and unlocked your $0 employer-sponsored identity verification.
        </p>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#94a3b8;">
          Use the link below to complete your quick Real-Person ID check. As soon as you return, your Verified Dossier will be delivered automatically to ${escapeHtml(params.organizationName)}.
        </p>
        <a href="${escapeHtml(params.bridgeUrl)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#10b981;color:#020617;font-weight:700;font-size:14px;text-decoration:none;">
          Complete $0 Identity Verification &rarr;
        </a>
        <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #1e293b;font-size:12px;color:#64748b;">
          SpecialSauce.io &middot; The World&apos;s First Secured Workforce Ecosystem&trade;
        </p>
      </div>
    </div>
  `

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        reply_to: 'support@specialsauce.io',
        subject: `${params.organizationName} unlocked your $0 identity verification — ${params.roleTitle}`,
        html,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  const sp = url.searchParams
  const rawParams = {
    jobId: sp.get('jobId'),
    orgId: sp.get('orgId'),
    entryId: sp.get('entryId'),
    token: sp.get('token'),
    uid: sp.get('uid'),
    exp: sp.get('exp'),
    sig: sp.get('sig'),
  }

  const verified = verifyBridgeWaiveFloorParams(rawParams)
  if (!verified.valid || !verified.data) {
    return renderHtmlPage({
      title: 'Invalid Waiver Link',
      badge: 'Verified Hiring Bridge',
      badgeTone: 'rose',
      heading: 'This floor waiver link is invalid or expired',
      status: 400,
      bodyHtml: `<p style="margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;">${escapeHtml(
        verified.reason || 'Please use the latest Verified Hiring Bridge review email or manage applicants from your Employer Dashboard.'
      )}</p>`,
    })
  }

  const { jobId, organizationId, ledgerEntryId, bridgeToken, userId, exp } = verified.data

  let roleTitle = 'this Protected Role'
  let orgName = 'your organization'
  try {
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    if (sbUrl && sbKey) {
      const sbAdmin = createAdminClient(sbUrl, sbKey)
      const [{ data: jobRow }, { data: orgRow }] = await Promise.all([
        sbAdmin.from('jobs').select('title').eq('id', jobId).maybeSingle(),
        sbAdmin.from('organizations').select('name').eq('id', organizationId).maybeSingle(),
      ])
      if (jobRow?.title) roleTitle = String(jobRow.title)
      if (orgRow?.name) orgName = String(orgRow.name)
    }
  } catch {}

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
      Confirm below to waive the 40% TrueFit&trade; floor for this Professional on
      <strong>${escapeHtml(roleTitle)}</strong> (${escapeHtml(orgName)}) and invite them to complete
      $0 employer-sponsored identity verification.
    </p>
    <p style="margin:0 0 22px;font-size:13px;line-height:1.5;color:#94a3b8;">
      This confirmation step ensures automated email link scanners cannot consume your sponsored identity verification credits.
    </p>
    <form method="POST" action="/api/hiring-bridge/waive-floor">
      <input type="hidden" name="jobId" value="${escapeHtml(jobId)}" />
      <input type="hidden" name="orgId" value="${escapeHtml(organizationId)}" />
      <input type="hidden" name="entryId" value="${escapeHtml(ledgerEntryId)}" />
      <input type="hidden" name="token" value="${escapeHtml(bridgeToken)}" />
      <input type="hidden" name="uid" value="${escapeHtml(userId)}" />
      <input type="hidden" name="exp" value="${escapeHtml(String(exp))}" />
      <input type="hidden" name="sig" value="${escapeHtml(String(rawParams.sig || ''))}" />
      <button type="submit" style="width:100%;padding:14px 20px;border:none;border-radius:12px;background:#10b981;color:#020617;font-size:14px;font-weight:800;cursor:pointer;">
        Approve Waiver &amp; Invite Professional to Verify ID
      </button>
    </form>
  `

  return renderHtmlPage({
    title: 'Confirm Floor Waiver',
    badge: 'Verified Hiring Bridge · 1-Click Floor Waiver',
    badgeTone: 'sky',
    heading: 'Approve TrueFit™ Floor Waiver?',
    bodyHtml,
    status: 200,
  })
}

export async function POST(req: Request) {
  let rawParams: Record<string, string | null> = {}
  const contentType = String(req.headers.get('content-type') || '').toLowerCase()

  try {
    if (contentType.includes('application/json')) {
      const json = await req.json()
      rawParams = {
        jobId: json?.jobId ?? null,
        orgId: json?.orgId ?? null,
        entryId: json?.entryId ?? null,
        token: json?.token ?? null,
        uid: json?.uid ?? null,
        exp: json?.exp != null ? String(json.exp) : null,
        sig: json?.sig ?? null,
      }
    } else {
      const form = await req.formData()
      rawParams = {
        jobId: form.get('jobId')?.toString() ?? null,
        orgId: form.get('orgId')?.toString() ?? null,
        entryId: form.get('entryId')?.toString() ?? null,
        token: form.get('token')?.toString() ?? null,
        uid: form.get('uid')?.toString() ?? null,
        exp: form.get('exp')?.toString() ?? null,
        sig: form.get('sig')?.toString() ?? null,
      }
    }
  } catch {
    return renderHtmlPage({
      title: 'Invalid Request',
      badge: 'Verified Hiring Bridge',
      badgeTone: 'rose',
      heading: 'Unable to read waiver confirmation',
      status: 400,
      bodyHtml:
        '<p style="margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;">Please reopen the waiver link from your email and try again.</p>',
    })
  }

  const verified = verifyBridgeWaiveFloorParams(rawParams)
  if (!verified.valid || !verified.data) {
    return renderHtmlPage({
      title: 'Invalid Waiver Link',
      badge: 'Verified Hiring Bridge',
      badgeTone: 'rose',
      heading: 'This floor waiver link is invalid or expired',
      status: 400,
      bodyHtml: `<p style="margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;">${escapeHtml(
        verified.reason || 'Signature verification failed.'
      )}</p>`,
    })
  }

  const { jobId, organizationId, ledgerEntryId, bridgeToken, userId } = verified.data

  const waiveResult = await waiveBridgeTrueFitFloorForApplicant({
    jobId,
    organizationId,
    waivedByUserId: 'employer_email_waiver',
    userId,
    rawToken: bridgeToken,
    entryId: ledgerEntryId,
  })

  if (!waiveResult.ok) {
    return renderHtmlPage({
      title: 'Waiver Could Not Be Applied',
      badge: 'Verified Hiring Bridge',
      badgeTone: 'rose',
      heading: 'Could not apply floor waiver',
      status: 400,
      bodyHtml: `<p style="margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;">${escapeHtml(
        waiveResult.error || 'No matching locked alignment record was found for this role.'
      )}</p>`,
    })
  }

  let roleTitle = 'this Protected Role'
  let orgName = 'The Hiring Team'
  let professionalEmail = ''

  try {
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
    if (sbUrl && sbKey) {
      const sbAdmin = createAdminClient(sbUrl, sbKey)
      const [{ data: jobRow }, { data: orgRow }, { data: authData }] = await Promise.all([
        sbAdmin.from('jobs').select('title').eq('id', jobId).maybeSingle(),
        sbAdmin.from('organizations').select('name').eq('id', organizationId).maybeSingle(),
        sbAdmin.auth.admin.getUserById(userId),
      ])
      if (jobRow?.title) roleTitle = String(jobRow.title)
      if (orgRow?.name) orgName = String(orgRow.name)
      professionalEmail = String(authData?.user?.email || '').trim()
    }
  } catch {}

  const baseUrl = getAppBaseUrl(req)
  const bridgeUrl = `${baseUrl}/hiring-bridge/${encodeURIComponent(bridgeToken)}`
  if (professionalEmail) {
    await sendWaiverUnlockedEmail({
      to: professionalEmail,
      organizationName: orgName,
      roleTitle,
      bridgeUrl,
    })
  }

  return renderHtmlPage({
    title: 'Waiver Approved',
    badge: 'Floor Waiver Approved',
    badgeTone: 'emerald',
    heading: 'Professional Invited to Complete $0 Identity Verification',
    status: 200,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        The TrueFit&trade; floor has been waived for <strong>${escapeHtml(roleTitle)}</strong>.
        ${
          professionalEmail
            ? 'We have emailed the Professional with a direct link to complete their $0 employer-sponsored identity verification.'
            : 'Their verification lock has been cleared so they can return to the Verified Hiring Bridge link to verify.'
        }
      </p>
      <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">
        Once verified, their complete Verified Dossier will be delivered automatically to your team.
      </p>
    `,
  })
}
