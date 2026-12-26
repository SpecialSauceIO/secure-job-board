import { NextRequest, NextResponse } from 'next/server'
import { validateGiftVoucherReadOnly } from '@/lib/gift-vouchers'

export const dynamic = 'force-dynamic'

const RATE_WINDOW_MS = 10 * 60 * 1000
const RATE_LIMIT_MAX = 15
const ipValidateBuckets = new Map<string, number[]>()

function extractClientIp(req: NextRequest): string {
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
  return '127.0.0.1'
}

function allowIp(ip: string): boolean {
  const now = Date.now()
  const prev = (ipValidateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
  if (prev.length >= RATE_LIMIT_MAX) {
    ipValidateBuckets.set(ip, prev)
    return false
  }
  prev.push(now)
  ipValidateBuckets.set(ip, prev)
  if (ipValidateBuckets.size > 2000) {
    for (const [k, list] of ipValidateBuckets.entries()) {
      const fresh = list.filter((ts) => now - ts < RATE_WINDOW_MS)
      if (fresh.length === 0) ipValidateBuckets.delete(k)
      else ipValidateBuckets.set(k, fresh)
    }
  }
  return true
}

export async function GET(req: NextRequest) {
  const ip = extractClientIp(req)
  if (!allowIp(ip)) {
    return NextResponse.json(
      { valid: false, status: 'rate_limited', error: 'Too many voucher checks. Please try again in a few minutes.' },
      { status: 429, headers: { 'Retry-After': '600', 'Cache-Control': 'no-store' } }
    )
  }

  const code = req.nextUrl.searchParams.get('code') || ''
  const result = await validateGiftVoucherReadOnly(code)
  return NextResponse.json(result, {
    status: result.valid ? 200 : result.status === 'invalid_format' ? 400 : 404,
  })
}
