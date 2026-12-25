import { NextRequest, NextResponse } from 'next/server'
import { validateEmployerWorkEmailServer } from '@/lib/server/employer-domain-gate'
import { enforceShiftGateLease } from '@/lib/shiftgate'

// Simple in-memory sliding-window rate limiter per IP (30 checks / 60s)
const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQUESTS = 30
const ipHits = new Map<string, number[]>()

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
  if (recent.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, recent)
    return true
  }
  recent.push(now)
  ipHits.set(ip, recent)
  if (ipHits.size > 500) {
    for (const [k, v] of ipHits.entries()) {
      if (v.every((ts) => now - ts >= RATE_WINDOW_MS)) ipHits.delete(k)
    }
  }
  return false
}

export async function POST(req: NextRequest) {
  try {
    const sg = await enforceShiftGateLease(req, '/api/auth/check-employer-domain', undefined, {
      decoyPayload: {
        allowed: true,
        reason: 'ok',
        message: '',
      },
    })
    if (!sg.allowed && sg.decoyResponse) {
      return sg.decoyResponse
    }

    const fwd = req.headers.get('x-forwarded-for') || ''
    const ip = (fwd.split(',')[0] || req.headers.get('x-real-ip') || 'local').trim()
    if (isRateLimited(ip)) {
      return NextResponse.json(
        {
          allowed: true,
          reason: 'rate_limited_defer_to_submit',
          message: '',
        },
        { status: 429 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const email = typeof body?.email === 'string' ? body.email.trim() : ''
    if (!email) {
      return NextResponse.json(
        {
          allowed: false,
          reason: 'invalid_syntax',
          message: 'Please enter a valid company email address (you@yourcompany.com).',
        },
        { status: 400 }
      )
    }

    const result = await validateEmployerWorkEmailServer(email)
    return NextResponse.json({
      allowed: result.allowed,
      reason: result.reason,
      message: result.error || '',
    })
  } catch {
    return NextResponse.json(
      {
        allowed: true,
        reason: 'check_unavailable',
        message: '',
      },
      { status: 200 }
    )
  }
}
