import { NextRequest, NextResponse } from 'next/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { resolveActiveEmployerTalentShieldTarget } from '@/lib/inbound-shield'
import { extractRoleAtsMeta } from '@/lib/employer-ats'
import { appendSrcTagToUrl, normalizeChannelTag } from '@/lib/ats-channel-attribution'
import { enforceShiftGateLease } from '@/lib/shiftgate'

const RATE_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_MAX = 5
const rateBuckets = new Map<string, number[]>()

function isRateLimited(key: string): boolean {
  const now = Date.now()
  const list = (rateBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
  if (list.length >= RATE_LIMIT_MAX) {
    rateBuckets.set(key, list)
    return true
  }
  list.push(now)
  rateBuckets.set(key, list)
  return false
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isValidEmail(raw: string): boolean {
  const clean = raw.trim().toLowerCase()
  return clean.length >= 5 && clean.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)
}

export async function POST(req: NextRequest) {
  try {
    const sg = await enforceShiftGateLease(req, '/api/careers/email-apply-link', undefined, {
      decoyPayload: {
        ok: true,
        message: 'Reminder link sent! Check your inbox when you are ready at your desk.',
      },
    })
    if (!sg.allowed && sg.decoyResponse) {
      return sg.decoyResponse
    }

    const body = await req.json().catch(() => null)
    const email = String(body?.email || '').trim().toLowerCase()
    const token = String(body?.token || '').trim()
    const rawSrc = body?.src ? normalizeChannelTag(String(body.src)) : null

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      )
    }

    if (!token || !token.startsWith('ss_inv_')) {
      return NextResponse.json(
        { ok: false, error: 'Invalid or missing role apply token.' },
        { status: 400 }
      )
    }

    const ip =
      req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown'
    if (isRateLimited(`${ip}:${email}`)) {
      return NextResponse.json(
        { ok: false, error: 'Too many requests. Please wait a few minutes before requesting another reminder.' },
        { status: 429 }
      )
    }

    // Strictly validate token is active WITHOUT consuming any attempts, TrueFit locks, or ID checks
    const resolved = await resolveActiveEmployerTalentShieldTarget(token)
    if (!resolved.active || !resolved.organizationId || !resolved.jobId) {
      return NextResponse.json(
        { ok: false, error: 'This role apply link is no longer active.' },
        { status: 404 }
      )
    }

    const adminDb = getOpsServiceClient()
    let roleTitle = 'Open Role'
    let employerLabel = 'Verified Employer'
    let payBand = 'Compensation Listed'

    if (adminDb) {
      const [{ data: org }, { data: job }] = await Promise.all([
        adminDb.from('organizations').select('name').eq('id', resolved.organizationId).maybeSingle(),
        adminDb
          .from('jobs')
          .select('title, salary_min, salary_max, structured_requirements')
          .eq('id', resolved.jobId)
          .maybeSingle(),
      ])

      if (job?.title) roleTitle = String(job.title)
      const reqs = Array.isArray(job?.structured_requirements) ? job.structured_requirements : []
      const meta = reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      const atsMeta = extractRoleAtsMeta(reqs)
      employerLabel =
        atsMeta.visibility_mode === 'confidential'
          ? atsMeta.confidential_teaser || 'Confidential Verified Employer'
          : String(org?.name || 'Verified Employer')

      const isHourly =
        meta.pay_type === 'hourly' || (job?.salary_max && job.salary_max > 0 && job.salary_max <= 500)
      const fmt = (v?: number | null) => {
        if (!v || Number.isNaN(Number(v))) return null
        if (isHourly) return `$${Number(v).toLocaleString()}/hr`
        return Number(v) >= 1000 ? `$${Math.round(Number(v) / 1000)}k` : `$${Number(v).toLocaleString()}`
      }
      const minS = fmt(job?.salary_min)
      const maxS = fmt(job?.salary_max)
      if (minS && maxS) payBand = `${minS} – ${maxS}`
      else if (minS) payBand = `${minS}+`
      else if (maxS) payBand = `Up to ${maxS}`
    }

    const baseApplyUrl = `https://www.specialsauce.io/apply/${encodeURIComponent(token)}`
    const applyUrl = rawSrc && rawSrc !== 'direct' ? appendSrcTagToUrl(baseApplyUrl, rawSrc) : baseApplyUrl
    const resendKey = String(process.env.RESEND_API_KEY || '').trim()

    if (resendKey && !email.endsWith('@example.com')) {
      const safeRoleTitle = escapeHtml(roleTitle)
      const safeEmployerLabel = escapeHtml(employerLabel)
      const safePayBand = escapeHtml(payBand)
      const safeApplyUrl = escapeHtml(applyUrl)
      const html = [
        `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#020617;color:#f1f5f9;border-radius:16px;">`,
        `<p style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#34d399;font-weight:700;margin:0 0 8px;">Your Saved Role Link</p>`,
        `<h1 style="font-size:20px;margin:0 0 6px;color:#ffffff;">${safeRoleTitle}</h1>`,
        `<p style="font-size:14px;color:#cbd5e1;margin:0 0 18px;">${safeEmployerLabel} · ${safePayBand}</p>`,
        `<a href="${safeApplyUrl}" style="display:inline-block;padding:12px 20px;background:#059669;color:#ffffff;font-weight:700;text-decoration:none;border-radius:10px;font-size:14px;">Continue Application on Desktop →</a>`,
        `<p style="font-size:12px;color:#94a3b8;margin-top:20px;word-break:break-all;">Direct link: ${safeApplyUrl}</p>`,
        `</div>`,
      ].join('')

      const text = `Your saved role link:\n\n${roleTitle}\n${employerLabel} · ${payBand}\n\nContinue application on desktop:\n${applyUrl}\n`

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'SpecialSauce.io <no-reply@specialsauce.io>',
          to: [email],
          subject: `Finish your application: ${roleTitle} (${employerLabel})`,
          html,
          text,
        }),
      }).catch(() => {})
    }

    return NextResponse.json({
      ok: true,
      message: 'Reminder link sent! Check your inbox when you are ready at your desk.',
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Unable to send apply link right now.' },
      { status: 500 }
    )
  }
}
