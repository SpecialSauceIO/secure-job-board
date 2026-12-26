import { NextRequest, NextResponse } from 'next/server'
import {
  recordKbTelemetryEvent,
  type KbTelemetryOutcome,
  type KbTelemetrySurface,
} from '@/lib/ops-bridge'

export const dynamic = 'force-dynamic'

const ipVoteBucket = new Map<string, number[]>()
const WINDOW_MS = 10 * 60 * 1000
const MAX_REQUESTS = 20

function extractIp(req: NextRequest): string {
  const vercelXff = req.headers.get('x-vercel-forwarded-for')
  if (vercelXff) {
    const first = vercelXff.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }
  const realIp = req.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp.slice(0, 64)
  const xff = req.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first.slice(0, 64)
  }
  return 'unknown-ip'
}

function allowIp(ip: string): boolean {
  const now = Date.now()
  const prev = (ipVoteBucket.get(ip) || []).filter((ts) => now - ts < WINDOW_MS)
  if (prev.length >= MAX_REQUESTS) {
    ipVoteBucket.set(ip, prev)
    return false
  }
  prev.push(now)
  ipVoteBucket.set(ip, prev)
  if (ipVoteBucket.size > 2000) {
    for (const [k, list] of ipVoteBucket.entries()) {
      const fresh = list.filter((ts) => now - ts < WINDOW_MS)
      if (fresh.length === 0) ipVoteBucket.delete(k)
      else ipVoteBucket.set(k, fresh)
    }
  }
  return true
}

const ALLOWED_PUBLIC_OUTCOMES = new Set<KbTelemetryOutcome>([
  'helpful_yes',
  'helpful_no',
  'deflected',
])

const ALLOWED_PUBLIC_SURFACES = new Set<KbTelemetrySurface>([
  'kb_article_vote',
  'guest_apply_drawer',
])

export async function POST(req: NextRequest) {
  try {
    const ip = extractIp(req)
    if (!allowIp(ip)) {
      return NextResponse.json(
        { ok: false, error: 'Too many feedback submissions. Please try again later.' },
        { status: 429 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const outcome = String(body?.outcome || '').trim() as KbTelemetryOutcome
    const surface = String(body?.surface || '').trim() as KbTelemetrySurface
    if (!ALLOWED_PUBLIC_OUTCOMES.has(outcome) || !ALLOWED_PUBLIC_SURFACES.has(surface)) {
      return NextResponse.json({ ok: false, error: 'Invalid telemetry payload.' }, { status: 400 })
    }

    const articleIds = Array.isArray(body?.articleIds)
      ? body.articleIds
          .map((a: any) => String(a || '').trim().slice(0, 48))
          .filter((id: string) => Boolean(id) && !id.toLowerCase().startsWith('ats'))
          .slice(0, 6)
      : []

    const res = await recordKbTelemetryEvent({
      outcome,
      surface,
      audience_tier: 'guest',
      article_ids: articleIds,
      platform_area: String(body?.platformArea || 'Other / General Platform').trim().slice(0, 80),
    })

    return NextResponse.json({ ok: res.ok, eventId: res.eventId })
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
