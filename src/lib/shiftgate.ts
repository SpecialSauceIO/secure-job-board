import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import {
  createRemoteShiftGateConnector,
  createShiftGateEdgeHandlers,
  verifyShiftGateActionLease,
} from '@shiftgate/connect/next'

function getShiftGateConfig() {
  return {
    siteId: (process.env.SHIFTGATE_SITE_ID || 'specialsauce.io').trim(),
    brainUrl: (
      process.env.SHIFTGATE_BRAIN_URL || 'https://meridian-portal-gate.vercel.app'
    ).trim(),
    connectorKey: (process.env.SHIFTGATE_CONNECTOR_KEY || '').trim(),
  }
}

export const SHIFTGATE_BYPASS_PATHS: string[] = [
  '/api/webhooks/stripe',
  '/api/ops-inbound-email',
  '/api/ops-health',
  '/api/cron/calibrate-matching',
  '/api/cron/daily-digest',
  '/auth/callback',
  '/api/sg-edge/handshake',
  '/api/sg-edge/verify',
  '/api/founding-offer',
  '/api/gift/validate',
  '/api/hiring-bridge/waive-floor',
  '/robots.txt',
  '/sitemap.xml',
  // Route-enforced single-use ShiftGate lease endpoints (avoid double-consuming token in proxy + route)
  '/api/auth/check-employer-domain',
  '/api/gift/create-checkout-session',
  '/api/careers/email-apply-link',
  '/api/apply/guest-intake',
  '/api/apply/blocker-report',
]

export const SHIFTGATE_BYPASS_PREFIXES: string[] = [
  '/api/sg-edge/',
  '/api/employer/payroll-packet/',
  '/api/offers/signed-pdf/',
  '/media/',
]

export const SHIFTGATE_HONEY_TRIPWIRES: readonly string[] = [
  '/.env',
  '/.env.production',
  '/.git',
  '/wp-admin',
  '/wp-login.php',
  '/xmlrpc.php',
  '/phpmyadmin',
  '/actuator/env',
  '/server-status',
  '/api/debug',
  '/api/internal',
]

export function isShiftGateHoneyTripwire(pathname: string): boolean {
  const normalized = pathname.toLowerCase()
  return SHIFTGATE_HONEY_TRIPWIRES.some(
    (trap) => normalized === trap || normalized.startsWith(`${trap}/`)
  )
}

function extractClientIpForBeacon(headers: Headers): string {
  const vercelXff = headers.get('x-vercel-forwarded-for')
  if (vercelXff) {
    const first = vercelXff.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  const xff = headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first
  }
  return '127.0.0.1'
}

/**
 * Non-blocking, fail-open honey-tripwire telemetry beacon to ShiftGate Cloud Brain.
 * Never throws and aborts after 750ms so scanner probes never impact edge latency.
 */
export async function reportShiftGateHoneyTripwire(
  pathname: string,
  headers: Headers
): Promise<void> {
  const cfg = getShiftGateConfig()
  if (!cfg.brainUrl || !cfg.connectorKey) return

  const endpoint = `${cfg.brainUrl.replace(/\/+$/, '')}/api/sg-brain/event`
  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-shiftgate-connector-key': cfg.connectorKey,
      },
      body: JSON.stringify({
        siteId: cfg.siteId,
        event: 'honey_tripwire',
        path: pathname.slice(0, 160),
        clientIp: extractClientIpForBeacon(headers),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(750),
    })
  } catch {
    // Fail-open: never block or throw on telemetry beacon timeout/failure
  }
}

export function getShiftGateProxy() {
  const cfg = getShiftGateConfig()
  return createRemoteShiftGateConnector({
    siteId: cfg.siteId,
    brainUrl: cfg.brainUrl,
    connectorKey: cfg.connectorKey,
    bypassPaths: SHIFTGATE_BYPASS_PATHS,
    bypassPrefixes: SHIFTGATE_BYPASS_PREFIXES,
    failOpenOnBrainTimeoutMs: 1500,
  })
}

export function getShiftGateEdgeHandlers() {
  const cfg = getShiftGateConfig()
  return createShiftGateEdgeHandlers({
    siteId: cfg.siteId,
    brainUrl: cfg.brainUrl,
    connectorKey: cfg.connectorKey,
    timeoutMs: 2500,
  })
}

export interface EnforceLeaseOptions {
  /** Custom zero-feedback HTTP 200 JSON payload returned when a request is silently decoyed */
  decoyPayload?: Record<string, unknown>
  method?: string
}

export interface EnforceLeaseResult {
  allowed: boolean
  failOpen?: boolean
  internalBypass?: boolean
  decoyResponse?: NextResponse
  decoyJson?: Record<string, unknown>
}

function cleanOpsBypassSecret(val?: string | null): string {
  if (!val) return ''
  return val.trim().replace(/^["']+|["']+$/g, '').trim()
}

function safeBypassSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false
  const ba = Buffer.from(a, 'utf8')
  const bb = Buffer.from(b, 'utf8')
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

/**
 * Validates a single-use ShiftGate lease (`x-shiftgate-token` header or `_sg_token` form field)
 * against the remote Cloud Brain.
 *
 * - Fails open ONLY when env vars are unset in a bare CI environment or if the Cloud Brain
 *   itself times out (>1500ms) or returns 5xx.
 * - Honors internal QA bypass ONLY when `x-ops-health-secret` matches a configured ops/cron
 *   secret (`OPS_HEALTH_SECRET`, `CRON_SECRET`, `OPS_WEBHOOK_SECRET`, `OPS_SYNC_SECRET`, or
 *   `OPS_INGEST_SECRET`) via constant-time comparison.
 * - On bot/missing/forged/replayed tokens, returns `allowed: false` + a realistic zero-feedback
 *   HTTP 200 `decoyResponse` so attackers cannot tell their submission was dropped and never
 *   touch Supabase, Resend, or Stripe.
 */
export async function enforceShiftGateLease(
  requestOrHeaders: Request | Headers,
  pathname: string,
  explicitToken?: string | null,
  options: EnforceLeaseOptions = {}
): Promise<EnforceLeaseResult> {
  const headers =
    requestOrHeaders instanceof Headers
      ? requestOrHeaders
      : requestOrHeaders.headers

  // Internal QA/smoke-test bypass ONLY with valid configured ops/cron secret (constant-time comparison)
  const validOpsSecrets = [
    process.env.OPS_HEALTH_SECRET,
    process.env.CRON_SECRET,
    process.env.OPS_WEBHOOK_SECRET,
    process.env.OPS_SYNC_SECRET,
    process.env.OPS_INGEST_SECRET,
  ]
    .map((s) => cleanOpsBypassSecret(s))
    .filter(Boolean)
  const providedOpsSecret = cleanOpsBypassSecret(headers.get('x-ops-health-secret'))
  if (
    providedOpsSecret &&
    validOpsSecrets.some((sec) => safeBypassSecretEqual(sec, providedOpsSecret))
  ) {
    return { allowed: true, internalBypass: true }
  }

  const cfg = getShiftGateConfig()
  if (!cfg.connectorKey || !cfg.brainUrl) {
    return { allowed: true, failOpen: true }
  }

  const token =
    (typeof explicitToken === 'string' ? explicitToken.trim() : '') ||
    (headers.get('x-shiftgate-token') || '').trim()

  const lease = await verifyShiftGateActionLease({
    siteId: cfg.siteId,
    brainUrl: cfg.brainUrl,
    connectorKey: cfg.connectorKey,
    token,
    pathname,
    headers,
    method: options.method || 'POST',
    failOpenOnBrainTimeoutMs: 1500,
  })

  if (lease.allowed) {
    return { allowed: true, failOpen: lease.failOpen }
  }

  const decoyJson = options.decoyPayload ??
    lease.decoyJson ?? {
      ok: true,
      status: 'queued',
    }

  const decoyResponse = NextResponse.json(decoyJson, {
    status: 200,
    headers: {
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Cache-Control': 'no-store, max-age=0',
    },
  })

  return {
    allowed: false,
    decoyResponse,
    decoyJson,
  }
}
