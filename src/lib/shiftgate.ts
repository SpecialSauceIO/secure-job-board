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

/**
 * Validates a single-use ShiftGate lease (`x-shiftgate-token` header or `_sg_token` form field)
 * against the remote Cloud Brain.
 *
 * - Fails open ONLY when env vars are unset in a bare CI environment or if the Cloud Brain
 *   itself times out (>1500ms) or returns 5xx.
 * - Honors internal QA bypass ONLY when `OPS_HEALTH_SECRET` is configured and matches
 *   `x-ops-health-secret`.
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

  // Internal QA/smoke-test bypass ONLY with valid OPS_HEALTH_SECRET
  const opsSecret = (process.env.OPS_HEALTH_SECRET || '').trim()
  const providedOpsSecret = (headers.get('x-ops-health-secret') || '').trim()
  if (opsSecret && providedOpsSecret && providedOpsSecret === opsSecret) {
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
