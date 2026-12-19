#!/usr/bin/env node
/**
 * SpecialSauce.io — Unattended Daily End-to-End Browser & 3-Pillar Workflow Verifier
 *
 * Real headless Chromium (Playwright) walkthrough + backend invariants:
 *   Step 1: /api/ops-health (12 sensors: 7 core + WF1-WF5) + 45m Gmail Poller heartbeat
 *   Step 2: Professional Real-Browser Onboarding, Plan Buttons (Explorer/$5, Pro/$12, Prestige/$19),
 *           Stripe Checkout + Stripe Identity routing, immediate session expiry & /dashboard return
 *   Step 3: Employer Real-Browser Onboarding, Plan Buttons ($25 Pass/Founding, Starter/$299,
 *           Growth/$599, Enterprise/$999, Extra Role Slot/$199), Stripe Identity & /dashboard/employer return
 *   Step 4: Institutional Partner Real-Browser Enrollment ($2,250 / $4,450 / $9,450 Stripe routing),
 *           SS-PRO (90-day -> Day-91 Explorer) & SS-EMP ($25 waiver) redemption, /dashboard/partner return
 *   Step 5: Real-Browser Workspace Containment (/dashboard/support) & Tab 5 Support Gating (FB- vs TKT-)
 *   Step 6: Atomic Zero-Residue Teardown (Playwright + Stripe expiry + Supabase + Ops Vault + 12/12 audit)
 *
 * Usage:
 *   node scripts/verify_daily_workflows.mjs
 *   node scripts/verify_daily_workflows.mjs --target=prod
 *   node scripts/verify_daily_workflows.mjs --target=local --headed
 *   node scripts/verify_daily_workflows.mjs --base-url=https://www.specialsauce.io
 *   node scripts/verify_daily_workflows.mjs --no-alert
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { chromium } from 'playwright'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')

const OPS_BUCKET = 'resumes'
const OPS_VAULT_DIR = '_isolated_ops_control_plane'
const OPS_VAULT_PREFIX = 'ops_vault_v2_'
const OPS_VAULT_PATH = '_isolated_ops_control_plane/ops_vault_v2.json'
const DEFAULT_PROD_BASE_URL = 'https://www.specialsauce.io'
const MAX_GMAIL_HEARTBEAT_AGE_MIN = 45
const DAILY_VERIFIER_REF_ID = 'DAILY-WORKFLOW-VERIFIER'
const DAILY_VERIFIER_SUBJECT = '🚨 [SYSTEM OUTAGE] Daily 3-Pillar Workflow Verifier Failure'
const BANNED_DASHBOARD_PUBLIC_LINKS = [
  '/pricing',
  '/security',
  '/about',
  '/how-it-works',
  '/workflows',
  '/hiring-bridge',
  '/signup',
]

function cleanEnvValue(val) {
  if (!val) return ''
  return String(val).trim().replace(/^["']+|["']+$/g, '').trim()
}

function loadEnvLocalIfUnset() {
  const envPath = path.join(REPO_ROOT, '.env.local')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')
    if (eqIdx <= 0) continue
    const key = line.slice(0, eqIdx).trim()
    const val = cleanEnvValue(line.slice(eqIdx + 1))
    if (key && !process.env[key]) {
      process.env[key] = val
    }
  }
}

function parseCliArgs(argv) {
  let target = 'prod'
  let baseUrl = ''
  let noAlert = false
  let headed = false
  for (const arg of argv) {
    if (arg.startsWith('--target=')) {
      target = arg.slice('--target='.length).trim().toLowerCase()
    } else if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length).trim()
    } else if (arg === '--no-alert') {
      noAlert = true
    } else if (arg === '--headed') {
      headed = true
    }
  }
  if (!baseUrl) {
    baseUrl =
      target === 'local' || target === 'localhost'
        ? 'http://localhost:3000'
        : DEFAULT_PROD_BASE_URL
  }
  baseUrl = baseUrl.replace(/\/+$/, '')
  return { target, baseUrl, noAlert, headed }
}

function formatCentralTime(date = new Date()) {
  return (
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Chicago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(date)
  )
}

function getOpsVaultEncryptionKey() {
  const secret = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!secret) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY for Ops Vault encryption')
  return crypto.createHash('sha256').update(`specialsauce-ops-vault-v1:${secret}`).digest()
}

function parseOpsVaultJson(rawText) {
  const parsed = JSON.parse(rawText)
  if (parsed && typeof parsed === 'object' && parsed.__enc === 'aes-256-gcm-v1') {
    const key = getOpsVaultEncryptionKey()
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(String(parsed.iv || ''), 'base64')
    )
    decipher.setAuthTag(Buffer.from(String(parsed.tag || ''), 'base64'))
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(String(parsed.ciphertext || ''), 'base64')),
      decipher.final(),
    ]).toString('utf8')
    return JSON.parse(decrypted)
  }
  return parsed
}

function serializeOpsVaultBuffer(vault) {
  const plaintext = JSON.stringify(vault, null, 2)
  const key = getOpsVaultEncryptionKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.from(
    JSON.stringify({
      __enc: 'aes-256-gcm-v1',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    }),
    'utf8'
  )
}

function mergeThreadUnion(prevThread = [], nextThread = []) {
  const map = new Map()
  for (const msg of [...(Array.isArray(prevThread) ? prevThread : []), ...(Array.isArray(nextThread) ? nextThread : [])]) {
    if (msg && msg.id) map.set(String(msg.id), msg)
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
  )
}

function mergeWorkItemsUnion(listA = [], listB = []) {
  const map = new Map()
  for (const item of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
    if (!item?.id) continue
    const existing = map.get(item.id)
    if (!existing) {
      map.set(item.id, item)
    } else {
      const mergedThread = mergeThreadUnion(existing.thread, item.thread)
      const itemTs = new Date(item.updated_at || item.created_at || 0).getTime()
      const existTs = new Date(existing.updated_at || existing.created_at || 0).getTime()
      const winner = itemTs >= existTs ? { ...item } : { ...existing }
      winner.thread = mergedThread
      map.set(item.id, winner)
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  )
}

function mergeBlocksById(listA = [], listB = []) {
  const map = new Map()
  for (const blk of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
    if (!blk?.block_id) continue
    const existing = map.get(blk.block_id)
    if (!existing) {
      map.set(blk.block_id, blk)
    } else {
      const nextTs = new Date(blk.updated_at || blk.created_at || 0).getTime()
      const prevTs = new Date(existing.updated_at || existing.created_at || 0).getTime()
      map.set(blk.block_id, nextTs >= prevTs ? blk : existing)
    }
  }
  return Array.from(map.values())
}

function mergeQaBypassByEmail(listA = [], listB = []) {
  const map = new Map()
  for (const acc of [...(Array.isArray(listA) ? listA : []), ...(Array.isArray(listB) ? listB : [])]) {
    const key = String(acc?.email || '').trim().toLowerCase()
    if (!key) continue
    const existing = map.get(key)
    if (!existing) {
      map.set(key, acc)
    } else {
      const nextTs = new Date(acc.updated_at || acc.created_at || 0).getTime()
      const prevTs = new Date(existing.updated_at || existing.created_at || 0).getTime()
      map.set(key, nextTs >= prevTs ? acc : existing)
    }
  }
  return Array.from(map.values())
}

function mergeFoundingOffer(a, b) {
  const base = a && typeof a === 'object' ? a : {}
  const incoming = b && typeof b === 'object' ? b : {}
  const aTs = Date.parse(base.updated_at || '') || 0
  const bTs = Date.parse(incoming.updated_at || '') || 0
  const winner = bTs >= aTs ? { ...base, ...incoming } : { ...incoming, ...base }
  const redMap = new Map()
  for (const r of [...(Array.isArray(base.redemptions) ? base.redemptions : []), ...(Array.isArray(incoming.redemptions) ? incoming.redemptions : [])]) {
    if (!r?.org_id) continue
    redMap.set(r.org_id, r)
  }
  return {
    ...winner,
    redemptions: Array.from(redMap.values()),
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function downloadFreshVaultPath(supabase, storagePath) {
  const nonce = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const { data: signed, error: signErr } = await supabase.storage
    .from(OPS_BUCKET)
    .createSignedUrl(storagePath, 60)
  if (!signErr && signed?.signedUrl) {
    const sep = signed.signedUrl.includes('?') ? '&' : '?'
    const res = await fetch(`${signed.signedUrl}${sep}cb=${nonce}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        'x-cache-bust': nonce,
      },
    })
    if (res.ok) {
      return parseOpsVaultJson(await res.text())
    }
  }
  const { data, error } = await supabase.storage.from(OPS_BUCKET).download(storagePath)
  if (error || !data) {
    throw new Error(`Failed to download ${storagePath}: ${error?.message || 'empty response'}`)
  }
  return parseOpsVaultJson(await data.text())
}

async function readFreshPrimaryVault(supabase) {
  return downloadFreshVaultPath(supabase, OPS_VAULT_PATH)
}

async function readFreshMergedVault(supabase) {
  const { data: fileList } = await supabase.storage.from(OPS_BUCKET).list(OPS_VAULT_DIR, {
    limit: 25,
    sortBy: { column: 'name', order: 'desc' },
  })
  const versionedFiles = (fileList || [])
    .filter((f) => f.name.startsWith(OPS_VAULT_PREFIX) && f.name.endsWith('.json'))
    .sort((a, b) => b.name.localeCompare(a.name))
  const topVersionPaths = versionedFiles.slice(0, 3).map((f) => `${OPS_VAULT_DIR}/${f.name}`)
  const pathsToDownload = Array.from(new Set([OPS_VAULT_PATH, ...topVersionPaths.reverse()]))

  const results = await Promise.all(
    pathsToDownload.map(async (p) => {
      try {
        const parsed = await downloadFreshVaultPath(supabase, p)
        return { path: p, parsed }
      } catch {
        return null
      }
    })
  )

  let workItems = []
  let behavioralFlags = []
  let institutionalBlocks = []
  let qaBypassAccounts = []
  let monitorMeta = {}

  for (const entry of results) {
    if (!entry?.parsed) continue
    const parsed = entry.parsed
    workItems = mergeWorkItemsUnion(workItems, parsed.work_items)
    if (Array.isArray(parsed.behavioral_flags)) {
      const fMap = new Map(behavioralFlags.map((f) => [f.id, f]))
      for (const f of parsed.behavioral_flags) {
        if (f?.id) fMap.set(f.id, f)
      }
      behavioralFlags = Array.from(fMap.values())
    }
    const remoteMeta = parsed.monitor_meta && typeof parsed.monitor_meta === 'object' ? parsed.monitor_meta : {}
    const bestHb =
      String(monitorMeta.last_gmail_heartbeat_at || '') > String(remoteMeta.last_gmail_heartbeat_at || '')
        ? monitorMeta.last_gmail_heartbeat_at
        : remoteMeta.last_gmail_heartbeat_at
    const bestHm =
      String(monitorMeta.last_health_matrix_at || '') > String(remoteMeta.last_health_matrix_at || '')
        ? monitorMeta.last_health_matrix_at
        : remoteMeta.last_health_matrix_at

    institutionalBlocks = mergeBlocksById(
      institutionalBlocks,
      mergeBlocksById(parsed.institutional_blocks, remoteMeta.institutional_blocks)
    )
    qaBypassAccounts = mergeQaBypassByEmail(
      qaBypassAccounts,
      mergeQaBypassByEmail(parsed.qa_bypass_accounts, remoteMeta.qa_bypass_accounts)
    )
    monitorMeta = {
      ...monitorMeta,
      ...remoteMeta,
      ...(bestHb ? { last_gmail_heartbeat_at: bestHb } : {}),
      ...(bestHm ? { last_health_matrix_at: bestHm } : {}),
      founding_employer_offer: mergeFoundingOffer(
        monitorMeta.founding_employer_offer,
        remoteMeta.founding_employer_offer
      ),
      institutional_blocks: institutionalBlocks,
      qa_bypass_accounts: qaBypassAccounts,
    }
  }

  return {
    work_items: workItems,
    behavioral_flags: behavioralFlags,
    institutional_blocks: institutionalBlocks,
    qa_bypass_accounts: qaBypassAccounts,
    monitor_meta: monitorMeta,
    topVersionPaths,
  }
}

/**
 * Tab-1-safe locked read-modify-write on ops_vault_v2.json ONLY (does not spawn extra
 * versioned snapshots during synthetic QA writes, avoiding snapshot resurrection).
 * Supports bounded read-after-write consistency verification + retry when a concurrent
 * heartbeat/ops-health write races with the unversioned object upload.
 */
async function mutatePrimaryVaultSafely(supabase, mutatorFn, options = {}) {
  const {
    verifyPersisted = null,
    maxAttempts = 4,
    retryDelaysMs = [350, 500, 650, 750],
  } = options

  let lastVault = null

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const current = await readFreshPrimaryVault(supabase)
    const beforeHb = String(current?.monitor_meta?.last_gmail_heartbeat_at || '')
    const beforeHm = String(current?.monitor_meta?.last_health_matrix_at || '')

    const next = await mutatorFn(structuredClone(current))

    // Preserve newest heartbeat & health matrix timestamps + founding offer (Tab 1 invariants)
    const afterHb = String(next?.monitor_meta?.last_gmail_heartbeat_at || '')
    const afterHm = String(next?.monitor_meta?.last_health_matrix_at || '')
    const bestHb = beforeHb > afterHb ? beforeHb : afterHb
    const bestHm = beforeHm > afterHm ? beforeHm : afterHm

    const syncedBlocks = Array.isArray(next.institutional_blocks)
      ? next.institutional_blocks
      : Array.isArray(next?.monitor_meta?.institutional_blocks)
        ? next.monitor_meta.institutional_blocks
        : []
    const syncedQaBypass = Array.isArray(next.qa_bypass_accounts)
      ? next.qa_bypass_accounts
      : Array.isArray(next?.monitor_meta?.qa_bypass_accounts)
        ? next.monitor_meta.qa_bypass_accounts
        : []

    next.institutional_blocks = syncedBlocks
    next.qa_bypass_accounts = syncedQaBypass
    next.monitor_meta = {
      ...(next.monitor_meta || {}),
      ...(bestHb ? { last_gmail_heartbeat_at: bestHb } : {}),
      ...(bestHm ? { last_health_matrix_at: bestHm } : {}),
      founding_employer_offer: mergeFoundingOffer(
        current?.monitor_meta?.founding_employer_offer,
        next?.monitor_meta?.founding_employer_offer
      ),
      institutional_blocks: syncedBlocks,
      qa_bypass_accounts: syncedQaBypass,
    }
    delete next.monitor_meta.vault_reset_epoch

    const buf = serializeOpsVaultBuffer(next)
    const { error } = await supabase.storage.from(OPS_BUCKET).upload(OPS_VAULT_PATH, buf, {
      upsert: true,
      cacheControl: '0',
      contentType: 'application/json',
    })
    if (error) {
      throw new Error(`Failed to upload ${OPS_VAULT_PATH}: ${error.message}`)
    }

    if (typeof verifyPersisted !== 'function') {
      return next
    }

    const settleDelay = retryDelaysMs[Math.min(attempt - 1, retryDelaysMs.length - 1)] ?? 500
    await sleep(settleDelay)

    let verified = await readFreshPrimaryVault(supabase)
    if (verifyPersisted(verified)) {
      return verified
    }

    await sleep(350)
    verified = await readFreshPrimaryVault(supabase)
    if (verifyPersisted(verified)) {
      return verified
    }

    lastVault = verified
  }

  return lastVault
}

function isPaidSupportTier(tierValue) {
  const upper = String(tierValue || '').trim().toUpperCase()
  if (!upper) return false
  if (
    upper.includes('FREE') ||
    upper.includes('EXPLORER') ||
    upper.includes('SANDBOX') ||
    upper.includes('UNVERIFIED') ||
    upper.includes('EMPLOYER_VERIFICATION_PASS')
  ) {
    return false
  }
  return ['PROFESSIONAL', 'PRESTIGE', 'PRO', 'STARTER', 'GROWTH', 'ENTERPRISE'].some((t) =>
    upper.includes(t)
  )
}

function isDailyVerifierOutage(item) {
  if (!item || item.work_item_type !== 'System_Outage') return false
  return (
    item.related_ref_id === DAILY_VERIFIER_REF_ID ||
    (typeof item.subject === 'string' && item.subject.includes('Daily 3-Pillar Workflow Verifier'))
  )
}

async function upsertDailyVerifierOutageAlert(supabase, { runId, target, baseUrl, failedStepLabel, errorMessage, centralTimestamp }) {
  const nowIso = new Date().toISOString()
  let alertId = ''
  let action = 'created'

  const description = [
    `Unattended Daily 3-Pillar Workflow Verifier detected a failure.`,
    ``,
    `Run ID: ${runId}`,
    `Target: ${target} (${baseUrl})`,
    `Failed Step: ${failedStepLabel}`,
    `Timestamp (America/Chicago): ${centralTimestamp}`,
    `Error Detail: ${errorMessage}`,
  ].join('\n')

  const threadEntry = {
    id: `msg-daily-fail-${runId}`,
    author: 'Daily Workflow Verifier',
    direction: 'internal_note',
    text: `[${centralTimestamp}] Run ${runId} (${target}) failed at ${failedStepLabel}: ${errorMessage}`,
    created_at: nowIso,
  }

  await mutatePrimaryVaultSafely(supabase, (vault) => {
    const items = Array.isArray(vault.work_items) ? vault.work_items : []
    const existing = items.find((w) => w.state === 'open' && isDailyVerifierOutage(w))
    if (existing) {
      alertId = existing.id
      action = 'updated'
      existing.state = 'open'
      existing.status = existing.status === 'resolved' ? 'new' : existing.status || 'new'
      existing.priority = 'P0_Critical'
      existing.subject = DAILY_VERIFIER_SUBJECT
      existing.related_ref_id = DAILY_VERIFIER_REF_ID
      existing.description = description
      existing.closed_at = null
      existing.updated_at = nowIso
      existing.thread = mergeThreadUnion(existing.thread, [threadEntry])
    } else {
      alertId = `INC-${Date.now().toString().slice(-6)}`
      action = 'created'
      items.unshift({
        id: alertId,
        work_item_type: 'System_Outage',
        state: 'open',
        status: 'new',
        priority: 'P0_Critical',
        owned_by: 'Steve Briley (Founder / Lead Ops)',
        subject: DAILY_VERIFIER_SUBJECT,
        category: 'Technical Issue / Bug Report',
        platform_area: 'Other / General Platform',
        root_cause: 'Confirmed Bug / Technical Defect',
        related_ref_id: DAILY_VERIFIER_REF_ID,
        account_tier: 'SYSTEM WATCHDOG',
        description,
        reporter_user_id: 'system-daily-verifier',
        reporter_name: 'Daily Workflow Verifier',
        reporter_email: 'support@specialsauce.io',
        reporter_role: 'SYSTEM',
        organization_context: 'Unattended Daily E2E Verifier',
        page_url: '/api/ops-health',
        user_agent: 'SpecialSauce-Daily-Workflow-Verifier',
        attachments: [],
        parent_ticket_id: null,
        child_ticket_ids: [],
        created_at: nowIso,
        updated_at: nowIso,
        closed_at: null,
        thread: [threadEntry],
      })
    }
    vault.work_items = items
    return vault
  })

  return { alertId, action }
}

async function autoResolveDailyVerifierOutages(supabase, { runId, target, baseUrl, centralTimestamp }) {
  const current = await readFreshPrimaryVault(supabase)
  const openAlerts = (current.work_items || []).filter(
    (w) => w.state === 'open' && isDailyVerifierOutage(w)
  )
  if (openAlerts.length === 0) return []

  const nowIso = new Date().toISOString()
  const resolvedIdSet = new Set()

  await mutatePrimaryVaultSafely(
    supabase,
    (vault) => {
      const items = Array.isArray(vault.work_items) ? vault.work_items : []
      for (const w of items) {
        if (w.state === 'open' && isDailyVerifierOutage(w)) {
          w.state = 'closed'
          w.status = 'resolved'
          w.closed_at = nowIso
          w.updated_at = nowIso
          w.thread = mergeThreadUnion(w.thread, [
            {
              id: `msg-daily-resolved-${runId}`,
              author: 'Daily Workflow Verifier',
              direction: 'internal_note',
              text: `[${centralTimestamp}] Auto-resolved: Daily 3-Pillar Workflow Verifier passed 6/6 steps on ${target} (${baseUrl}) with zero residue (Run ID: ${runId}).`,
              created_at: nowIso,
            },
          ])
          resolvedIdSet.add(w.id)
        }
      }
      vault.work_items = items
      return vault
    },
    {
      verifyPersisted: (v) =>
        !(v.work_items || []).some((w) => w.state === 'open' && isDailyVerifierOutage(w)),
    }
  )

  return Array.from(resolvedIdSet)
}

async function sendResendFailureAlert({ runId, target, baseUrl, failedStepLabel, errorMessage, centralTimestamp, alertId }) {
  const resendApiKey = cleanEnvValue(process.env.RESEND_API_KEY)
  if (!resendApiKey) return { sent: false, reason: 'RESEND_API_KEY not configured' }

  const bodyLines = [
    'SpecialSauce.io Daily 3-Pillar Workflow Verifier FAILED',
    '',
    `Alert ID    : ${alertId || 'N/A'}`,
    `Run ID      : ${runId}`,
    `Target      : ${target} (${baseUrl})`,
    `Timestamp   : ${centralTimestamp}`,
    `Failed Step : ${failedStepLabel}`,
    `Error       : ${errorMessage}`,
    '',
    'Atomic QA teardown completed before this alert was dispatched.',
    'Review the open System_Outage work item in Special Sauce Ops.',
  ]

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Special Sauce Daily Verifier <no-reply@specialsauce.io>',
      to: ['support@specialsauce.io'],
      reply_to: 'support@specialsauce.io',
      subject: `[SYSTEM OUTAGE] Daily Workflow Verifier Failed (${failedStepLabel})`,
      text: bodyLines.join('\n'),
    }),
    signal: AbortSignal.timeout(10000),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    return { sent: false, reason: `Resend HTTP ${res.status}: ${errText.slice(0, 160)}` }
  }
  return { sent: true, reason: 'dispatched' }
}

// ============================================================================
// Stripe Session Tracking & Immediate Cleanup Helpers
// ============================================================================

function extractStripeCheckoutSessionId(raw) {
  if (!raw) return null
  const m = String(raw).match(/\b(cs_(?:live|test)_[A-Za-z0-9]+)\b/)
  return m ? m[1] : null
}

function extractStripeIdentitySessionId(raw) {
  if (!raw) return null
  const m = String(raw).match(/\b(vs_[A-Za-z0-9]+)\b/)
  return m ? m[1] : null
}

async function expireStripeCheckoutSession(stripeSecretKey, sessionId, { timeoutMs = 25000, retries = 1 } = {}) {
  if (!stripeSecretKey || !sessionId || !/^cs_(live|test)_[A-Za-z0-9]+$/.test(sessionId)) {
    return { ok: false, skipped: true, reason: 'invalid_or_missing_key' }
  }
  let lastReason = 'unknown_error'
  let retried = false
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      retried = true
      await sleep(1000)
    }
    try {
      const res = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecretKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          signal: AbortSignal.timeout(timeoutMs),
        }
      )
      if (res.ok) {
        return { ok: true, status: res.status, recoveredOnRetry: retried }
      }
      const errText = await res.text().catch(() => '')
      if (res.status === 400 && /already expired|not open|status of `expired`/i.test(errText)) {
        return { ok: true, status: res.status, alreadyExpired: true, recoveredOnRetry: retried }
      }
      lastReason = `HTTP ${res.status}: ${errText.slice(0, 200)}`
      if (res.status >= 500 || res.status === 429) {
        continue
      }
      return { ok: false, status: res.status, reason: lastReason }
    } catch (err) {
      lastReason = err?.message || String(err)
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError' || /timeout|aborted/i.test(lastReason)
      if (isTimeout && attempt < retries) {
        continue
      }
      return { ok: false, status: 0, reason: lastReason, timedOut: isTimeout }
    }
  }
  return { ok: false, status: 0, reason: lastReason }
}

async function cancelStripeIdentitySession(stripeIdentityKey, sessionId, { timeoutMs = 25000, retries = 1 } = {}) {
  if (!stripeIdentityKey || !sessionId || !/^vs_[A-Za-z0-9]+$/.test(sessionId)) {
    return { ok: false, skipped: true, reason: 'invalid_or_missing_key' }
  }
  let lastReason = 'unknown_error'
  let retried = false
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      retried = true
      await sleep(1000)
    }
    try {
      const res = await fetch(
        `https://api.stripe.com/v1/identity/verification_sessions/${encodeURIComponent(sessionId)}/cancel`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeIdentityKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          signal: AbortSignal.timeout(timeoutMs),
        }
      )
      if (res.ok) {
        return { ok: true, status: res.status, recoveredOnRetry: retried }
      }
      const errText = await res.text().catch(() => '')
      if (res.status === 400 && /already canceled|cannot be canceled|status/i.test(errText)) {
        return { ok: true, status: res.status, alreadyCanceled: true, recoveredOnRetry: retried }
      }
      lastReason = `HTTP ${res.status}: ${errText.slice(0, 200)}`
      if (res.status >= 500 || res.status === 429) {
        continue
      }
      return { ok: false, status: res.status, reason: lastReason }
    } catch (err) {
      lastReason = err?.message || String(err)
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError' || /timeout|aborted/i.test(lastReason)
      if (isTimeout && attempt < retries) {
        continue
      }
      return { ok: false, status: 0, reason: lastReason, timedOut: isTimeout }
    }
  }
  return { ok: false, status: 0, reason: lastReason }
}

async function runWithBoundedConcurrency(items, concurrency, workerFn) {
  const results = new Array(items.length)
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++
      try {
        const value = await workerFn(items[idx], idx)
        results[idx] = { status: 'fulfilled', value }
      } catch (reason) {
        results[idx] = { status: 'rejected', reason }
      }
    }
  })
  await Promise.allSettled(workers)
  return results
}

// ============================================================================
// Playwright Browser + Supabase SSR Auth + Hydration-Safe Resilience Helpers
// ============================================================================

function attachPageErrorCollector(page) {
  const errors = []
  page.on('pageerror', (err) => {
    errors.push(err?.message || String(err))
  })
  return errors
}

function createLabeledTimeoutError(label, cause, detail = '') {
  const raw = cause?.message || String(cause || 'Timed out')
  const suffix = detail ? ` (${detail})` : ''
  const err = new Error(`[${label}] ${raw}${suffix}`)
  err.name = 'TimeoutError'
  err.isTransientTimeout = true
  return err
}

function createNonRetryableError(message) {
  const err = new Error(message)
  err.isNonRetryable = true
  return err
}

function isTransientPlaywrightTimeoutError(err) {
  if (!err || err.isNonRetryable) return false
  if (err.isTransientTimeout === true) return true
  const msg = String(err.message || err)
  if (/\bHTTP\s+[45]\d\d\b/i.test(msg)) return false
  if (/Client runtime crash|Tab 5 violation|Tab 7 containment leak|Residue:|state mismatch|Stripe/i.test(msg) && !/Timeout \d+ms exceeded/i.test(msg)) {
    return false
  }
  return (
    err.name === 'TimeoutError' ||
    /Timeout \d+ms exceeded/i.test(msg) ||
    /ERR_TIMED_OUT|ETIMEDOUT|Navigation timeout/i.test(msg)
  )
}

async function warmUpApiEndpoints(baseUrl) {
  const t0 = Date.now()
  const probes = [
    {
      label: 'GET /api/ops-health',
      url: `${baseUrl}/api/ops-health`,
      init: {
        method: 'GET',
        cache: 'no-store',
        headers: { 'User-Agent': 'SpecialSauce-Daily-Workflow-Verifier-Warmup/2.0' },
        signal: AbortSignal.timeout(20000),
      },
    },
    {
      label: 'POST /api/billing/create-checkout-session (401 preflight)',
      url: `${baseUrl}/api/billing/create-checkout-session`,
      init: {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'SpecialSauce-Daily-Workflow-Verifier-Warmup/2.0',
        },
        body: JSON.stringify({ tierId: 'explorer', warmup: true }),
        signal: AbortSignal.timeout(20000),
      },
    },
  ]
  const results = await Promise.all(
    probes.map(async (p) => {
      const p0 = Date.now()
      try {
        const res = await fetch(p.url, p.init)
        return `${p.label} -> HTTP ${res.status} (${Date.now() - p0}ms)`
      } catch (err) {
        return `${p.label} -> warmup-err (${err?.name || 'timeout'}, ${Date.now() - p0}ms)`
      }
    })
  )
  console.log(`🔥 Pre-flight API warm-up (${Date.now() - t0}ms): ${results.join(' | ')}`)
}

async function warmUpBrowserRoutes(baseUrl) {
  const routes = ['/signup', '/onboarding', '/partners/enroll']
  const t0 = Date.now()
  const results = await Promise.all([
    ...routes.map(async (route) => {
      try {
        const res = await fetch(`${baseUrl}${route}`, {
          method: 'GET',
          redirect: 'manual',
          cache: 'no-store',
          headers: { 'User-Agent': 'SpecialSauce-Daily-Workflow-Verifier-Warmup/2.0' },
          signal: AbortSignal.timeout(20000),
        })
        return `${route} (${res.status})`
      } catch (err) {
        return `${route} (warmup-err: ${err?.name || 'timeout'})`
      }
    }),
    fetch(`${baseUrl}/api/billing/create-checkout-session`, {
      method: 'OPTIONS',
      cache: 'no-store',
      headers: { 'User-Agent': 'SpecialSauce-Daily-Workflow-Verifier-Warmup/2.0' },
      signal: AbortSignal.timeout(15000),
    })
      .then((res) => `OPTIONS /api/billing/create-checkout-session (${res.status})`)
      .catch((err) => `OPTIONS /api/billing/create-checkout-session (warmup-err: ${err?.name || 'timeout'})`),
    fetch(`${baseUrl}/api/stripe/create-institutional-checkout`, {
      method: 'OPTIONS',
      cache: 'no-store',
      headers: { 'User-Agent': 'SpecialSauce-Daily-Workflow-Verifier-Warmup/2.0' },
      signal: AbortSignal.timeout(15000),
    })
      .then((res) => `OPTIONS /api/stripe/create-institutional-checkout (${res.status})`)
      .catch((err) => `OPTIONS /api/stripe/create-institutional-checkout (warmup-err: ${err?.name || 'timeout'})`),
  ])
  console.log(`🔥 Cold-start warm-up (${Date.now() - t0}ms): ${results.join(' | ')}`)
}

async function waitForButtonReady(button, timeoutMs = 15000, label = 'Button readiness') {
  try {
    await button.waitFor({ state: 'visible', timeout: timeoutMs })
  } catch (err) {
    throw createLabeledTimeoutError(label, err, 'waiting for button visible')
  }
  await button.scrollIntoViewIfNeeded().catch(() => {})
  const deadline = Date.now() + Math.min(timeoutMs, 10000)
  while (Date.now() < deadline) {
    const disabled = await button.isDisabled().catch(() => true)
    if (!disabled) return
    await new Promise((r) => setTimeout(r, 150))
  }
  throw createLabeledTimeoutError(label, new Error('Button remained disabled after hydration'))
}

async function gotoHydratedPage(
  page,
  url,
  {
    label,
    readyLocator = null,
    readyText = '',
    readyButton = null,
    timeoutMs = 30000,
    networkIdleTimeoutMs = 12000,
    readyTimeoutMs = 20000,
  } = {}
) {
  let res = null
  try {
    res = await page.goto(url, { waitUntil: 'load', timeout: timeoutMs })
  } catch (err) {
    throw createLabeledTimeoutError(label || `GET ${url}`, err, `navigating to ${url}`)
  }

  const status = res?.status() || 0
  if (status >= 400) {
    throw createNonRetryableError(`[${label || url}] GET ${url} returned HTTP ${status}`)
  }

  await page.waitForLoadState('networkidle', { timeout: networkIdleTimeoutMs }).catch(() => {})

  if (readyText) {
    try {
      await page.getByText(readyText, { exact: false }).first().waitFor({
        state: 'visible',
        timeout: readyTimeoutMs,
      })
    } catch (err) {
      throw createLabeledTimeoutError(
        label || `GET ${url}`,
        err,
        `waiting for ready text "${readyText}" at ${page.url()}`
      )
    }
  }

  if (readyLocator) {
    try {
      await readyLocator.waitFor({ state: 'visible', timeout: readyTimeoutMs })
    } catch (err) {
      throw createLabeledTimeoutError(
        label || `GET ${url}`,
        err,
        `waiting for ready control at ${page.url()}`
      )
    }
  }

  if (readyButton) {
    await waitForButtonReady(readyButton, readyTimeoutMs, `${label || url} ready button`)
  }

  return res
}

async function fillAndVerifyFields(page, fields, { label, retries = 2 } = {}) {
  const applyField = async (f) => {
    const type = f.type || 'input'
    try {
      await f.locator.waitFor({ state: 'visible', timeout: 15000 })
    } catch (err) {
      throw createLabeledTimeoutError(label || 'Form fill', err, `field "${f.name}" not visible`)
    }
    if (type === 'select') {
      await f.locator.selectOption(String(f.value))
    } else if (type === 'checkbox') {
      const wantChecked = Boolean(f.value)
      const isChecked = await f.locator.isChecked().catch(() => false)
      if (wantChecked && !isChecked) await f.locator.check()
      if (!wantChecked && isChecked) await f.locator.uncheck()
    } else {
      await f.locator.fill(String(f.value))
    }
  }

  const readMismatch = async () => {
    const mismatched = []
    for (const f of fields) {
      const type = f.type || 'input'
      if (type === 'checkbox') {
        const isChecked = await f.locator.isChecked().catch(() => false)
        if (isChecked !== Boolean(f.value)) mismatched.push(f)
      } else {
        const cur = await f.locator.inputValue().catch(() => '')
        const expected = String(f.value)
        const norm = typeof f.normalize === 'function' ? f.normalize : (v) => (f.caseInsensitive ? v.toUpperCase() : v)
        if (norm(cur) !== norm(expected)) {
          mismatched.push(f)
        }
      }
    }
    return mismatched
  }

  for (const f of fields) {
    await applyField(f)
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    await page.waitForTimeout(200)
    const mismatched = await readMismatch()
    if (mismatched.length === 0) return
    if (attempt === retries) {
      const names = mismatched.map((f) => f.name).join(', ')
      throw createLabeledTimeoutError(
        label || 'Form fill',
        new Error(`Post-hydration input verification mismatch for: ${names}`),
        `url=${page.url()}`
      )
    }
    for (const f of mismatched) {
      await applyField(f)
    }
  }
}

async function createAuthenticatedBrowserContext(
  browser,
  { baseUrl, supabaseUrl, anonKey, email, password, trackedContexts }
) {
  const capturedCookies = new Map()
  const ssrClient = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return Array.from(capturedCookies.values()).map((c) => ({ name: c.name, value: c.value }))
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          if (!value) {
            capturedCookies.delete(name)
          } else {
            capturedCookies.set(name, { name, value, options: options || {} })
          }
        }
      },
    },
  })

  const { data, error } = await ssrClient.auth.signInWithPassword({ email, password })
  if (error || !data?.session) {
    throw createNonRetryableError(
      `Supabase SSR signInWithPassword(${email}) failed: ${error?.message || 'no session'}`
    )
  }

  const parsedUrl = new URL(baseUrl)
  const isHttps = parsedUrl.protocol === 'https:'
  const pwCookies = Array.from(capturedCookies.values()).map((c) => ({
    name: c.name,
    value: c.value,
    domain: parsedUrl.hostname,
    path: c.options?.path || '/',
    httpOnly: false,
    secure: isHttps,
    sameSite: 'Lax',
  }))

  pwCookies.push({
    name: 'ss_session_policy',
    value: JSON.stringify({ remember: false, exp: Date.now() + 12 * 60 * 60 * 1000 }),
    domain: parsedUrl.hostname,
    path: '/',
    httpOnly: false,
    secure: isHttps,
    sameSite: 'Lax',
  })

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'UTC',
    userAgent: 'SpecialSauce-Daily-Workflow-Verifier-Playwright/2.0',
  })
  trackedContexts.push(context)
  await context.addCookies(pwCookies)
  return context
}

async function assertPublicRouteRenders(
  context,
  url,
  { label = '', expectEmailInput = false, expectedText = '' } = {}
) {
  const page = await context.newPage()
  const pageErrors = attachPageErrorCollector(page)
  const routeLabel = label || `Public route ${new URL(url).pathname}`
  try {
    await gotoHydratedPage(page, url, {
      label: routeLabel,
      readyLocator: expectEmailInput ? page.locator('input[type="email"]').first() : null,
      readyText: expectedText,
      timeoutMs: 30000,
    })
    if (pageErrors.length > 0) {
      throw createNonRetryableError(`[${routeLabel}] Client runtime crash on ${url}: ${pageErrors[0]}`)
    }
  } finally {
    await page.close().catch(() => {})
  }
}

async function clickAndWaitForPostResponse(
  page,
  { label, button, apiPathSubstring, timeoutMs = 50000 }
) {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await waitForButtonReady(button, 15000, label)
  await page.waitForTimeout(250)

  let requestFired = false
  let requestStartMs = Date.now()
  let resolveRequestFired = null
  const requestFiredPromise = new Promise((resolve) => {
    resolveRequestFired = resolve
  })
  const onRequest = (req) => {
    if (req.url().includes(apiPathSubstring) && req.method() === 'POST') {
      requestFired = true
      requestStartMs = Date.now()
      if (resolveRequestFired) resolveRequestFired(true)
    }
  }
  page.on('request', onRequest)

  try {
    const responsePromise = page.waitForResponse(
      (r) => r.url().includes(apiPathSubstring) && r.request().method() === 'POST',
      { timeout: timeoutMs }
    )
    await button.click()

    // Safe 1x hydration click retry: ONLY if zero matching POST left Chromium within 5s.
    // Never retries once a POST has been dispatched, preventing duplicate Stripe sessions/redemptions.
    const firedQuickly = await Promise.race([
      requestFiredPromise,
      new Promise((resolve) => setTimeout(() => resolve(false), 5000)),
    ])
    if (!firedQuickly && !requestFired) {
      await waitForButtonReady(button, 5000, `${label} (retry click)`).catch(() => {})
      await button.click()
    }

    try {
      const res = await responsePromise
      const elapsedMs = Date.now() - requestStartMs
      console.log(`   ↳ [${label}] POST ${apiPathSubstring} -> HTTP ${res.status()} (${elapsedMs}ms)`)
      return res
    } catch (err) {
      const uiErr = await page
        .locator('[role="alert"], .text-rose-200')
        .first()
        .innerText({ timeout: 1500 })
        .catch(() => '')
      const btnDiag = await button
        .evaluate((el) => ({
          disabled: Boolean(el?.disabled),
          ariaDisabled: el?.getAttribute?.('aria-disabled') ?? null,
          dataHydrated: el?.getAttribute?.('data-hydrated') ?? null,
        }))
        .catch(() => null)
      const formDiag = await page
        .evaluate(() => {
          const form = document.querySelector('form[data-institutional-enroll-form="true"]') || document.querySelector('form')
          const invalidNodes = form ? Array.from(form.querySelectorAll(':invalid')) : []
          return {
            formHydrated: form?.getAttribute('data-hydrated') ?? null,
            invalidFields: invalidNodes.slice(0, 6).map((el) =>
              el.getAttribute('name') || el.getAttribute('placeholder') || el.tagName.toLowerCase()
            ),
          }
        })
        .catch(() => null)
      const diagParts = [
        `api=${apiPathSubstring}`,
        `requestFired=${requestFired}`,
        `url=${page.url()}`,
        btnDiag
          ? `btnDisabled=${btnDiag.disabled}, btnAriaDisabled=${btnDiag.ariaDisabled ?? 'null'}${btnDiag.dataHydrated !== null ? `, btnHydrated=${btnDiag.dataHydrated}` : ''}`
          : null,
        formDiag?.formHydrated !== null && formDiag?.formHydrated !== undefined
          ? `formHydrated=${formDiag.formHydrated}`
          : null,
        formDiag?.invalidFields?.length
          ? `invalidFields=[${formDiag.invalidFields.join(', ')}]`
          : null,
        uiErr ? `uiErr="${uiErr.trim().slice(0, 160)}"` : null,
      ].filter(Boolean)
      throw createLabeledTimeoutError(label, err, diagParts.join(', '))
    }
  } finally {
    page.off('request', onRequest)
  }
}

async function finalizeStripeRedirect(
  page,
  apiRes,
  {
    label,
    apiPathSubstring,
    expectedHost,
    stripeSecretKey,
    stripeIdentityKey,
    state,
  }
) {
  const apiStatus = apiRes.status()
  const apiBody = await apiRes.json().catch(() => ({}))
  const setCookieHeader = apiRes.headers()['set-cookie'] || ''

  if (apiStatus !== 200) {
    throw createNonRetryableError(
      `[${label}] ${apiPathSubstring} failed (HTTP ${apiStatus}): ${apiBody?.error || JSON.stringify(apiBody).slice(0, 180)}`
    )
  }

  if (apiBody?.block_id) {
    state.createdBlockIds.push(String(apiBody.block_id))
  }

  try {
    await page.waitForURL((u) => u.hostname.includes(expectedHost), { timeout: 30000 })
    await page.waitForLoadState('domcontentloaded', { timeout: 20000 })
  } catch (err) {
    throw createLabeledTimeoutError(
      label,
      err,
      `waiting for redirect to ${expectedHost}, currentUrl=${page.url()}`
    )
  }

  const finalUrl = page.url()
  if (!new URL(finalUrl).hostname.includes(expectedHost)) {
    throw createNonRetryableError(
      `[${label}] Expected navigation to ${expectedHost}, landed on ${finalUrl}`
    )
  }

  const bodyLen = await page.evaluate(() => (document.body?.innerText || '').trim().length).catch(() => 0)
  if (bodyLen === 0) {
    // Hosted Stripe SPA can hydrate asynchronously; give it a brief settle
    await page.waitForTimeout(1200)
  }

  const csId =
    extractStripeCheckoutSessionId(apiBody?.session_id) ||
    extractStripeCheckoutSessionId(apiBody?.url) ||
    extractStripeCheckoutSessionId(finalUrl) ||
    extractStripeCheckoutSessionId(setCookieHeader)

  if (csId) {
    state.stripeCheckoutSessions.set(csId, { label, expired: false })
    const expRes = await expireStripeCheckoutSession(stripeSecretKey, csId)
    if (expRes.ok) {
      state.stripeCheckoutSessions.set(csId, { label, expired: true })
    } else if (!expRes.skipped) {
      throw createNonRetryableError(
        `[${label}] Failed to expire Stripe Checkout Session ${csId}: ${expRes.reason}`
      )
    }
  }

  let vsId =
    extractStripeIdentitySessionId(apiBody?.url) ||
    extractStripeIdentitySessionId(finalUrl) ||
    extractStripeIdentitySessionId(setCookieHeader)
  if (!vsId && expectedHost.includes('verify.stripe.com')) {
    const cookies = await page.context().cookies().catch(() => [])
    const vsCookie = cookies.find((c) => c.name === 'stripe_vs_id')
    if (vsCookie?.value) {
      vsId = extractStripeIdentitySessionId(vsCookie.value)
    }
  }
  if (vsId) {
    state.stripeIdentitySessions.set(vsId, { label, canceled: false })
    const cancelRes = await cancelStripeIdentitySession(stripeIdentityKey || stripeSecretKey, vsId)
    if (cancelRes.ok) {
      state.stripeIdentitySessions.set(vsId, { label, canceled: true })
    }
  }

  return {
    label,
    host: new URL(finalUrl).hostname,
    csId,
    vsId,
    blockId: apiBody?.block_id || null,
  }
}

/**
 * Clicks a real UI button that triggers a Stripe Checkout or Stripe Identity API call,
 * verifies HTTP 200 JSON `{ url }`, waits for Chromium to physically land on
 * `checkout.stripe.com` or `verify.stripe.com`, asserts the hosted page renders cleanly,
 * and immediately expires/cancels the live session via the Stripe API.
 */
async function clickAndVerifyLiveStripeRedirect(
  page,
  {
    label,
    button,
    apiPathSubstring,
    expectedHost,
    stripeSecretKey,
    stripeIdentityKey,
    state,
    responseTimeoutMs = 50000,
    maxTransientRetries = 1,
    beforeRetry = null,
  }
) {
  let apiRes = null
  const startUrl = page.url()
  for (let attempt = 0; attempt <= maxTransientRetries; attempt++) {
    try {
      apiRes = await clickAndWaitForPostResponse(page, {
        label: attempt > 0 ? `${label} (retry ${attempt})` : label,
        button,
        apiPathSubstring,
        timeoutMs: responseTimeoutMs,
      })
      const status = apiRes.status()
      if ((status === 502 || status === 504) && attempt < maxTransientRetries) {
        console.log(`⚠️  [${label}] Transient HTTP ${status} from ${apiPathSubstring} — retrying once after 1.5s...`)
        await sleep(1500)
        if (!page.url().includes(expectedHost)) {
          await gotoHydratedPage(page, startUrl, {
            label: `${label} reload for retry`,
            readyButton: button,
            timeoutMs: 30000,
          })
          if (typeof beforeRetry === 'function') {
            await beforeRetry()
          }
        }
        continue
      }
      break
    } catch (err) {
      const isTimeout = isTransientPlaywrightTimeoutError(err)
      if (isTimeout && attempt < maxTransientRetries) {
        console.log(`⚠️  [${label}] Transient timeout waiting for ${apiPathSubstring} — retrying once after 1.5s...`)
        await sleep(1500)
        if (!page.url().includes(expectedHost)) {
          await gotoHydratedPage(page, startUrl, {
            label: `${label} reload for retry`,
            readyButton: button,
            timeoutMs: 30000,
          })
          if (typeof beforeRetry === 'function') {
            await beforeRetry()
          }
        }
        continue
      }
      throw err
    }
  }
  return await finalizeStripeRedirect(page, apiRes, {
    label,
    apiPathSubstring,
    expectedHost,
    stripeSecretKey,
    stripeIdentityKey,
    state,
  })
}

async function fetchOpsHealthStatus(baseUrl, opsSecretCandidates, { timeoutMs = 25000, retries = 1 } = {}) {
  const url = `${baseUrl}/api/ops-health`
  let payload = null
  let lastStatus = 0
  let lastBody = ''
  let lastErr = null

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      await sleep(1200)
    }
    for (const secret of opsSecretCandidates) {
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secret}`,
            'x-ops-secret': secret,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(timeoutMs),
        })
        lastStatus = res.status
        if (res.status !== 200) {
          lastBody = await res.text().catch(() => '')
          continue
        }
        const json = await res.json()
        payload = json
        if (Array.isArray(json?.checks) && json.checks.length > 0) {
          return payload
        }
      } catch (err) {
        lastErr = err
      }
    }
    if (payload) return payload
  }

  if (lastErr && !lastStatus) {
    throw lastErr
  }
  if (lastStatus !== 200 || !payload) {
    throw new Error(`HTTP ${lastStatus} from ${url}: ${lastBody.slice(0, 200)}`)
  }
  return payload
}

async function fillInstitutionalEnrollForm(
  page,
  { orgName, domain, contactEmail, contactName, label = 'Step 4b: Institutional Enroll Form' }
) {
  await fillAndVerifyFields(
    page,
    [
      { name: 'orgName', locator: page.locator('input[placeholder*="Midwest State University"]').first(), value: orgName },
      { name: 'websiteUrl', locator: page.locator('input[placeholder="https://career.midweststate.edu"]'), value: `https://${domain}` },
      { name: 'contactEmail', locator: page.locator('input[placeholder="director@midweststate.edu"]'), value: contactEmail },
      { name: 'contactName', locator: page.locator('input[placeholder="Jordan Taylor"]'), value: contactName },
      { name: 'contactTitle', locator: page.locator('input[placeholder="Director of Career Services"]'), value: 'Director of Career Services' },
      { name: 'department', locator: page.locator('input[placeholder*="Career Services — Engineering"]').first(), value: 'Career Services QA Verification' },
      { name: 'phone', locator: page.locator('input[placeholder="(512) 555-0148"]'), value: '(512) 555-0148', normalize: (v) => String(v).replace(/\D/g, '') },
      { name: 'ipeds', locator: page.locator('input[placeholder="228723"]'), value: '228723' },
      { name: 'verificationUrl', locator: page.locator('input[placeholder="https://career.midweststate.edu/staff"]'), value: `https://${domain}/staff` },
      { name: 'street', locator: page.locator('input[placeholder="501 W Mitchell St"]'), value: '5900 Balcones Dr' },
      { name: 'city', locator: page.locator('input[placeholder="Austin"]'), value: 'Austin' },
      { name: 'state', type: 'select', locator: page.locator('select:has(option[value="TX"])').first(), value: 'TX' },
      { name: 'zip', locator: page.locator('input[placeholder="78731"]'), value: '78731' },
      { name: 'attestation', type: 'checkbox', locator: page.locator('input[type="checkbox"]').first(), value: true },
    ],
    { label, retries: 2 }
  )
}

async function main() {
  loadEnvLocalIfUnset()
  const { target, baseUrl, noAlert, headed } = parseCliArgs(process.argv.slice(2))

  const scriptStartMs = Date.now()
  const randHex = crypto.randomBytes(3).toString('hex')
  const runId = `qa_daily_${scriptStartMs}_${randHex}`
  const runStartedCentral = formatCentralTime(new Date(scriptStartMs))

  const supabaseUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const supabaseAnonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const stripeSecretKey = cleanEnvValue(process.env.STRIPE_SECRET_KEY)
  const stripeIdentityKey = cleanEnvValue(process.env.STRIPE_IDENTITY_SECRET_KEY) || stripeSecretKey

  const opsSecretCandidates = Array.from(
    new Set(
      [
        cleanEnvValue(process.env.CRON_SECRET),
        cleanEnvValue(process.env.OPS_WEBHOOK_SECRET),
        cleanEnvValue(process.env.OPS_SYNC_SECRET),
        cleanEnvValue(process.env.OPS_INGEST_SECRET),
        serviceRoleKey,
      ].filter(Boolean)
    )
  )

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY.')
    process.exit(1)
  }
  if (!stripeSecretKey) {
    console.error('❌ Missing STRIPE_SECRET_KEY (required to expire temporary live Stripe Checkout Sessions).')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  })

  const state = {
    proUserId: null,
    proEmail: `support+qa-pro-${runId}@specialsauce.io`,
    proPassword: `QaPro!${crypto.randomBytes(10).toString('hex')}`,
    empUserId: null,
    empEmail: `support+qa-emp-${runId}@specialsauce.io`,
    empPassword: `QaEmp!${crypto.randomBytes(10).toString('hex')}`,
    orgId: null,
    blockId: `inst_qa_${runId}`,
    createdWorkItemIds: [],
    createdBlockIds: [],
    createdSnapshotPaths: [],
    stripeCheckoutSessions: new Map(), // cs_id -> { label, expired }
    stripeIdentitySessions: new Map(), // vs_id -> { label, canceled }
    verifiedButtons: [],
  }

  const trackedContexts = []
  let browser = null
  const stepResults = []
  let fatalError = null

  async function expireTrackedStripeSessionsFrom(checkoutStartIdx, identityStartIdx) {
    const csEntries = Array.from(state.stripeCheckoutSessions.entries()).slice(checkoutStartIdx)
    for (const [csId, meta] of csEntries) {
      if (!meta.expired) {
        const expRes = await expireStripeCheckoutSession(stripeSecretKey, csId).catch(() => ({ ok: false }))
        if (expRes.ok) meta.expired = true
      }
    }
    const vsEntries = Array.from(state.stripeIdentitySessions.entries()).slice(identityStartIdx)
    for (const [vsId, meta] of vsEntries) {
      if (!meta.canceled) {
        const cancelRes = await cancelStripeIdentitySession(stripeIdentityKey, vsId).catch(() => ({ ok: false }))
        if (cancelRes.ok) meta.canceled = true
      }
    }
  }

  async function closeTrackedContextsFrom(ctxStartIdx) {
    const slice = trackedContexts.splice(ctxStartIdx)
    for (const ctx of slice) {
      await ctx.close().catch(() => {})
    }
  }

  async function runStep(stepNum, title, fn, options = {}) {
    const { onTransientTimeoutTeardown = null } = options
    const t0 = Date.now()
    const maxAttempts = typeof onTransientTimeoutTeardown === 'function' ? 2 : 1

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const ctxStartIdx = trackedContexts.length
      const csStartIdx = state.stripeCheckoutSessions.size
      const vsStartIdx = state.stripeIdentitySessions.size
      const btnStartIdx = state.verifiedButtons.length

      try {
        const detail = await fn(attempt)
        stepResults.push({
          step: stepNum,
          title,
          status: 'PASS',
          ms: Date.now() - t0,
          detail: `${detail || 'OK'}${attempt > 1 ? ' [passed on transient timeout retry 2/2]' : ''}`,
        })
        return
      } catch (err) {
        const canRetry = attempt < maxAttempts && isTransientPlaywrightTimeoutError(err)
        if (canRetry) {
          console.log(
            `⚠️  Step ${stepNum} transient Playwright timeout on attempt ${attempt}/${maxAttempts}: ${err?.message || err}`
          )
          console.log(`   Tearing down partial Step ${stepNum} state before single clean retry...`)
          await closeTrackedContextsFrom(ctxStartIdx)
          await expireTrackedStripeSessionsFrom(csStartIdx, vsStartIdx)
          state.verifiedButtons.length = btnStartIdx
          await onTransientTimeoutTeardown().catch((teardownErr) => {
            console.log(`   Partial teardown notice for Step ${stepNum}: ${teardownErr?.message || teardownErr}`)
          })
          await sleep(1000)
          continue
        }

        stepResults.push({
          step: stepNum,
          title,
          status: 'FAIL',
          ms: Date.now() - t0,
          detail: err?.message || String(err),
        })
        throw err
      }
    }
  }

  console.log('======================================================================')
  console.log(' SpecialSauce.io — Daily 3-Pillar Browser & Stripe Workflow Verifier')
  console.log(` Run ID       : ${runId}`)
  console.log(` Target       : ${target} (${baseUrl})`)
  console.log(` Browser Mode : Chromium (${headed ? 'headed' : 'headless'})`)
  console.log(` Started (CT) : ${runStartedCentral}`)
  console.log('======================================================================')

  try {
    // Pre-Flight Cold-Start Warm-Up before Step 1 & Step 2
    await warmUpApiEndpoints(baseUrl)

    // ------------------------------------------------------------------
    // STEP 1: /api/ops-health (12 Sensors + 45m Gmail Poller Heartbeat)
    // ------------------------------------------------------------------
    await runStep(1, '/api/ops-health (12 Sensors + 45m Heartbeat)', async () => {
      const payload = await fetchOpsHealthStatus(baseUrl, opsSecretCandidates)
      const checks = Array.isArray(payload?.checks) ? payload.checks : []
      const overallStatus = payload?.overallStatus || payload?.status || 'unknown'

      if (checks.length < 12) {
        throw new Error(
          `Expected 12 sensors from /api/ops-health, received ${checks.length} (check auth secret parity).`
        )
      }

      const wf5Check = checks.find((c) => c.id === 'workflow_institutional_partner_integrity')
      if (!wf5Check) {
        throw new Error(
          'Missing WF5 sensor (workflow_institutional_partner_integrity) in /api/ops-health response.'
        )
      }
      if (wf5Check.status !== 'healthy') {
        throw new Error(
          `WF5 sensor workflow_institutional_partner_integrity is ${wf5Check.status}: ${wf5Check.detail}`
        )
      }

      const nonHealthy = checks.filter((c) => c.status !== 'healthy')
      if (nonHealthy.length > 0 || overallStatus !== 'healthy') {
        const diag = nonHealthy
          .map((c) => `  - [${String(c.status).toUpperCase()}] ${c.id}: ${c.detail}`)
          .join('\n')
        throw new Error(
          `overallStatus="${overallStatus}" (${checks.length - nonHealthy.length}/${checks.length} healthy)\n${diag}`
        )
      }

      const mergedVault = await readFreshMergedVault(supabase)
      const lastHbIso = String(mergedVault?.monitor_meta?.last_gmail_heartbeat_at || '').trim()
      const lastHbMs = lastHbIso ? Date.parse(lastHbIso) : 0
      const hbAgeMin = lastHbMs > 0 ? Math.max(0, Math.round((Date.now() - lastHbMs) / 60000)) : 99999
      if (!lastHbMs || hbAgeMin > MAX_GMAIL_HEARTBEAT_AGE_MIN) {
        throw new Error(
          `Gmail Poller heartbeat stale: ${lastHbIso || 'MISSING'} (${hbAgeMin}m > ${MAX_GMAIL_HEARTBEAT_AGE_MIN}m limit)`
        )
      }

      return `HTTP 200 | overallStatus=healthy | ${checks.length}/12 sensors PASS (incl. WF5 Institutional) | Gmail heartbeat ${hbAgeMin}m ago`
    })

    // Cold-start warm-up + launch headless Chromium for Steps 2–5
    await warmUpBrowserRoutes(baseUrl)
    browser = await chromium.launch({ headless: !headed })

    // ------------------------------------------------------------------
    // STEP 2: Professional Real-Browser Onboarding, Stripe Routing & Return
    // ------------------------------------------------------------------
    await runStep(
      2,
      'Professional Browser Onboarding, Stripe & /dashboard',
      async () => {
        // 2a. Public /signup/professional check
        const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
        trackedContexts.push(pubCtx)
        await assertPublicRouteRenders(pubCtx, `${baseUrl}/signup/professional`, {
          label: 'Step 2a: /signup/professional',
          expectEmailInput: true,
        })
        await pubCtx.close()

        // 2b. Provision temporary QA Professional user
        const { data: created, error: createErr } = await supabase.auth.admin.createUser({
          email: state.proEmail,
          password: state.proPassword,
          email_confirm: true,
          user_metadata: {
            role: 'candidate',
            full_name: `QA Daily Professional (${runId})`,
            is_verified: false,
            qa_run_id: runId,
          },
        })
        if (createErr || !created?.user?.id) {
          throw createNonRetryableError(`createUser(pro) failed: ${createErr?.message || 'no user id'}`)
        }
        state.proUserId = created.user.id

        const { error: profInsertErr } = await supabase.from('profiles').upsert(
          {
            id: state.proUserId,
            role: 'candidate',
            full_name: `QA Daily Professional (${runId})`,
            is_verified: false,
            identity_verified: false,
            structured_skills: [
              {
                _ss_meta: true,
                plan: 'free',
                subscription_tier: 'free',
                qa_run_id: runId,
              },
            ],
          },
          { onConflict: 'id' }
        )
        if (profInsertErr) {
          throw createNonRetryableError(`profiles upsert (unverified) failed: ${profInsertErr.message}`)
        }

        const proCtx = await createAuthenticatedBrowserContext(browser, {
          baseUrl,
          supabaseUrl,
          anonKey: supabaseAnonKey,
          email: state.proEmail,
          password: state.proPassword,
          trackedContexts,
        })
        const page = await proCtx.newPage()
        const pageErrors = attachPageErrorCollector(page)

        // 2c. Click Explorer ($5), Professional ($12/mo), Prestige ($19/mo) on /onboarding
        const onboardingProTiers = [
          { label: 'Step 2c: Pro Explorer ($5)', btnText: 'Verify & Start Explorer ($5 One-Time)' },
          { label: 'Step 2c: Pro Professional ($12/mo)', btnText: 'Start Professional ($12/mo)' },
          { label: 'Step 2c: Pro Prestige ($19/mo)', btnText: 'Start Prestige ($19/mo)' },
        ]

        for (const tier of onboardingProTiers) {
          const btn = page.getByRole('button', { name: tier.btnText, exact: false }).first()
          await gotoHydratedPage(page, `${baseUrl}/onboarding`, {
            label: `${tier.label} load`,
            readyButton: btn,
            timeoutMs: 30000,
          })
          const res = await clickAndVerifyLiveStripeRedirect(page, {
            label: tier.label,
            button: btn,
            apiPathSubstring: '/api/billing/create-checkout-session',
            expectedHost: 'checkout.stripe.com',
            stripeSecretKey,
            stripeIdentityKey,
            state,
            responseTimeoutMs: 50000,
            maxTransientRetries: 1,
          })
          state.verifiedButtons.push(`${res.label} -> ${res.host}`)
        }

        // 2d. Trigger Stripe Identity (verify.stripe.com) via /onboarding "Verify Government ID Now"
        const { error: paidMetaErr } = await supabase
          .from('profiles')
          .update({
            is_verified: false,
            identity_verified: false,
            structured_skills: [
              {
                _ss_meta: true,
                plan: 'explorer',
                subscription_tier: 'explorer',
                verifiedExplorerPaid: true,
                qa_run_id: runId,
              },
            ],
          })
          .eq('id', state.proUserId)
        if (paidMetaErr) {
          throw createNonRetryableError(`profiles explorer-paid transition failed: ${paidMetaErr.message}`)
        }

        const verifyIdBtn = page.getByRole('button', { name: 'Verify Government ID Now', exact: false }).first()
        await gotoHydratedPage(page, `${baseUrl}/onboarding`, {
          label: 'Step 2d: Pro Stripe Identity load',
          readyButton: verifyIdBtn,
          timeoutMs: 30000,
        })
        const proIdRes = await clickAndVerifyLiveStripeRedirect(page, {
          label: 'Step 2d: Pro Stripe Identity',
          button: verifyIdBtn,
          apiPathSubstring: '/api/identity/create-session',
          expectedHost: 'verify.stripe.com',
          stripeSecretKey,
          stripeIdentityKey,
          state,
        })
        state.verifiedButtons.push(`${proIdRes.label} -> ${proIdRes.host}`)

        // 2e. Mark Explorer verified & verify /dashboard/membership upgrade button ($5 credit applied)
        const { error: explorerVerifiedErr } = await supabase
          .from('profiles')
          .update({
            is_verified: true,
            identity_verified: true,
            structured_skills: [
              {
                _ss_meta: true,
                plan: 'explorer',
                subscription_tier: 'explorer',
                verifiedExplorerPaid: true,
                qa_run_id: runId,
              },
            ],
          })
          .eq('id', state.proUserId)
        if (explorerVerifiedErr) {
          throw createNonRetryableError(`profiles explorer verify failed: ${explorerVerifiedErr.message}`)
        }

        await supabase.auth.admin.updateUserById(state.proUserId, {
          user_metadata: {
            role: 'candidate',
            full_name: `QA Daily Professional (${runId})`,
            is_verified: true,
            qa_run_id: runId,
          },
        })

        const upgradeProBtn = page
          .locator('button')
          .filter({ hasText: /Upgrade for \$7 Month 1|Activate Professional \(\$12\/mo\)/i })
          .first()
        await gotoHydratedPage(page, `${baseUrl}/dashboard/membership`, {
          label: 'Step 2e: /dashboard/membership load',
          readyText: 'Explorer Plan Active',
          readyButton: upgradeProBtn,
          timeoutMs: 30000,
          readyTimeoutMs: 25000,
        })
        const memProRes = await clickAndVerifyLiveStripeRedirect(page, {
          label: 'Step 2e: Membership Pro Upgrade ($12/mo w/ $5 credit)',
          button: upgradeProBtn,
          apiPathSubstring: '/api/billing/create-checkout-session',
          expectedHost: 'checkout.stripe.com',
          stripeSecretKey,
          stripeIdentityKey,
          state,
        })
        state.verifiedButtons.push(`${memProRes.label} -> ${memProRes.host}`)

        // 2f. Apply Professional tier & verify post-verification/payment return lands on /dashboard
        const { error: proUpgradeErr } = await supabase
          .from('profiles')
          .update({
            structured_skills: [
              {
                _ss_meta: true,
                plan: 'professional',
                subscription_tier: 'professional',
                verifiedExplorerPaid: true,
                firstMonthCreditUsed: true,
                qa_run_id: runId,
              },
            ],
          })
          .eq('id', state.proUserId)
        if (proUpgradeErr) {
          throw createNonRetryableError(`profiles professional transition failed: ${proUpgradeErr.message}`)
        }

        await gotoHydratedPage(page, `${baseUrl}/dashboard?verification=pending`, {
          label: 'Step 2f: Professional /dashboard return',
          readyLocator: page.locator('nav, aside').first(),
          timeoutMs: 30000,
        })
        await page.waitForTimeout(800)
        const landedUrl = new URL(page.url())
        if (landedUrl.pathname !== '/dashboard') {
          throw createNonRetryableError(
            `Expected Professional return to stay on /dashboard, bounced to ${landedUrl.pathname}`
          )
        }
        if (pageErrors.length > 0) {
          throw createNonRetryableError(`Client runtime crash in Professional flow: ${pageErrors[0]}`)
        }

        await page.close()
        await proCtx.close()

        return `Chromium verified /signup/professional, Explorer($5)+Pro($12)+Prestige($19)+Membership upgrade -> checkout.stripe.com, Identity -> verify.stripe.com, return -> /dashboard`
      },
      {
        onTransientTimeoutTeardown: async () => {
          if (state.proUserId) {
            await supabase.from('profiles').delete().eq('id', state.proUserId)
            await supabase.auth.admin.deleteUser(state.proUserId)
            state.proUserId = null
          }
        },
      }
    )

    // ------------------------------------------------------------------
    // STEP 3: Employer Real-Browser Onboarding, Stripe Routing & Return
    // ------------------------------------------------------------------
    await runStep(
      3,
      'Employer Browser Onboarding, Stripe & /dashboard/employer',
      async () => {
        // 3a. Public /signup/employer check
        const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
        trackedContexts.push(pubCtx)
        await assertPublicRouteRenders(pubCtx, `${baseUrl}/signup/employer`, {
          label: 'Step 3a: /signup/employer',
          expectEmailInput: true,
        })
        await pubCtx.close()

        // 3b. Provision temporary QA Employer user + unverified org
        const { data: created, error: createErr } = await supabase.auth.admin.createUser({
          email: state.empEmail,
          password: state.empPassword,
          email_confirm: true,
          user_metadata: {
            role: 'employer',
            full_name: `QA Daily Employer (${runId})`,
            company_name: `QA Daily Org ${runId}`,
            is_verified: false,
            qa_run_id: runId,
          },
        })
        if (createErr || !created?.user?.id) {
          throw createNonRetryableError(`createUser(emp) failed: ${createErr?.message || 'no user id'}`)
        }
        state.empUserId = created.user.id

        const { error: empProfErr } = await supabase.from('profiles').upsert(
          {
            id: state.empUserId,
            role: 'employer',
            full_name: `QA Daily Employer (${runId})`,
            is_verified: false,
            identity_verified: false,
          },
          { onConflict: 'id' }
        )
        if (empProfErr) {
          throw createNonRetryableError(`employer profile upsert failed: ${empProfErr.message}`)
        }

        const { data: orgRow, error: orgErr } = await supabase
          .from('organizations')
          .insert({
            name: `QA Daily Org ${runId}`,
            domain: `qa-${randHex}.specialsauce.test`,
            description: `Synthetic daily verifier org (${runId})`,
            verification_status: 'unverified',
            subscription_status: 'inactive',
            subscription_tier: 'free',
            connection_credits: 0,
          })
          .select('id')
          .single()
        if (orgErr || !orgRow?.id) {
          throw createNonRetryableError(`organizations insert failed: ${orgErr?.message || 'no org id'}`)
        }
        state.orgId = orgRow.id

        const { error: memErr } = await supabase.from('organization_members').insert({
          organization_id: state.orgId,
          user_id: state.empUserId,
          role: 'owner',
        })
        if (memErr) {
          throw createNonRetryableError(`organization_members insert failed: ${memErr.message}`)
        }

        const empCtx = await createAuthenticatedBrowserContext(browser, {
          baseUrl,
          supabaseUrl,
          anonKey: supabaseAnonKey,
          email: state.empEmail,
          password: state.empPassword,
          trackedContexts,
        })
        const page = await empCtx.newPage()
        const pageErrors = attachPageErrorCollector(page)

        // 3c. Employer $25 Verification Pass (wait for /api/founding-offer to settle so card doesn't swap mid-click)
        const starterReadyBtn = page
          .getByRole('button', { name: 'Start Starter ($299/mo)', exact: false })
          .first()
        await gotoHydratedPage(page, `${baseUrl}/onboarding`, {
          label: 'Step 3c: Employer /onboarding load',
          readyButton: starterReadyBtn,
          timeoutMs: 30000,
        })

        const foundingBtn = page
          .getByRole('button', { name: 'Claim Founding Employer Pass ($25)', exact: false })
          .first()
        const standardVerifyBtn = page
          .getByRole('button', { name: 'Verify Company ($25)', exact: false })
          .first()

        if (await foundingBtn.isVisible().catch(() => false)) {
          const syntheticEin = `74-${String(scriptStartMs).slice(-7)}`
          await waitForButtonReady(foundingBtn, 15000, 'Step 3c: Claim Founding Employer Pass ($25)')
          await foundingBtn.click()

          const companyInput = page.locator('input[placeholder*="Acme Robotics"]').first()
          const einField = page.locator('input[placeholder="XX-XXXXXXX"]').first()
          await fillAndVerifyFields(
            page,
            [
              { name: 'companyName', locator: companyInput, value: `QA Daily Org ${runId}` },
              { name: 'ein', locator: einField, value: syntheticEin },
            ],
            { label: 'Step 3c: Founding Employer Form', retries: 2 }
          )

          const submitFoundingBtn = page
            .getByRole('button', { name: 'Continue to $25 Verification Checkout', exact: false })
            .first()
          await waitForButtonReady(
            submitFoundingBtn,
            10000,
            'Step 3c: Continue to $25 Verification Checkout'
          )

          // Submit the Founding form and deterministically observe either:
          //  (1) Direct Founding Stripe Checkout POST (/api/billing/create-checkout-session), OR
          //  (2) Domain/slot fallback to the standard $25 Verification Pass button (Verify Company ($25)).
          // Avoid racing two un-cancellable clickAndVerifyLiveStripeRedirect calls against each other.
          let serverActionDispatched = false
          let serverActionFailed = ''
          let checkoutDispatched = false
          let checkoutResponse = null
          let serverActionStatus = null

          const isOnboardingActionUrl = (rawUrl) => {
            try {
              const u = new URL(rawUrl)
              return u.origin === new URL(baseUrl).origin && u.pathname === '/onboarding'
            } catch {
              return false
            }
          }

          const onFoundingRequest = (req) => {
            if (req.method() !== 'POST') return
            if (isOnboardingActionUrl(req.url())) serverActionDispatched = true
            if (req.url().includes('/api/billing/create-checkout-session')) checkoutDispatched = true
          }
          const onFoundingResponse = (res) => {
            if (res.request().method() !== 'POST') return
            if (isOnboardingActionUrl(res.url())) serverActionStatus = res.status()
            if (res.url().includes('/api/billing/create-checkout-session')) checkoutResponse = res
          }
          const onFoundingRequestFailed = (req) => {
            if (req.method() !== 'POST') return
            if (isOnboardingActionUrl(req.url())) {
              serverActionFailed = req.failure()?.errorText || 'requestfailed'
            }
          }
          page.on('request', onFoundingRequest)
          page.on('response', onFoundingResponse)
          page.on('requestfailed', onFoundingRequestFailed)

          let foundingOutcome = 'timeout'
          let nonFallbackUiErr = ''
          try {
            await submitFoundingBtn.click()

            // Safe 1x hydration/transport click retry: ONLY if neither Server Action nor checkout POST
            // succeeded/fired within 5s (or the Server Action transport failed immediately).
            const dispatchDeadline = Date.now() + 5000
            while (!serverActionDispatched && !checkoutDispatched && Date.now() < dispatchDeadline) {
              if (await standardVerifyBtn.isVisible().catch(() => false)) break
              await page.waitForTimeout(150)
            }
            if (
              ((!serverActionDispatched && !checkoutDispatched) || Boolean(serverActionFailed)) &&
              !(await standardVerifyBtn.isVisible().catch(() => false))
            ) {
              serverActionFailed = ''
              await waitForButtonReady(
                submitFoundingBtn,
                5000,
                'Step 3c: Continue to $25 Verification Checkout (retry)'
              ).catch(() => {})
              await submitFoundingBtn.click()
            }

            const settleDeadline = Date.now() + 40000
            while (Date.now() < settleDeadline) {
              if (checkoutResponse) {
                foundingOutcome = 'founding_checkout'
                break
              }
              if (await standardVerifyBtn.isVisible().catch(() => false)) {
                foundingOutcome = 'fallback'
                break
              }
              const errBannerVisible = await page.locator('.text-rose-200').first().isVisible().catch(() => false)
              if (errBannerVisible && !checkoutDispatched) {
                await page.waitForTimeout(250)
                if (await standardVerifyBtn.isVisible().catch(() => false)) {
                  foundingOutcome = 'fallback'
                  break
                }
                nonFallbackUiErr = await page
                  .locator('.text-rose-200')
                  .first()
                  .innerText({ timeout: 2000 })
                  .catch(() => '')
                foundingOutcome = 'ui_error'
                break
              }
              await page.waitForTimeout(200)
            }
          } finally {
            page.off('request', onFoundingRequest)
            page.off('response', onFoundingResponse)
            page.off('requestfailed', onFoundingRequestFailed)
          }

          if (foundingOutcome === 'founding_checkout' && checkoutResponse) {
            const res = await finalizeStripeRedirect(page, checkoutResponse, {
              label: 'Step 3c: Employer Founding Verification Pass ($25)',
              apiPathSubstring: '/api/billing/create-checkout-session',
              expectedHost: 'checkout.stripe.com',
              stripeSecretKey,
              stripeIdentityKey,
              state,
            })
            state.verifiedButtons.push(`${res.label} -> ${res.host}`)
          } else if (foundingOutcome === 'fallback') {
            const res = await clickAndVerifyLiveStripeRedirect(page, {
              label: 'Step 3c: Employer Verification Pass ($25 Fallback)',
              button: standardVerifyBtn,
              apiPathSubstring: '/api/billing/create-checkout-session',
              expectedHost: 'checkout.stripe.com',
              stripeSecretKey,
              stripeIdentityKey,
              state,
            })
            state.verifiedButtons.push(`${res.label} -> ${res.host}`)
          } else if (foundingOutcome === 'timeout') {
            throw createLabeledTimeoutError(
              'Step 3c: Employer $25 Founding Pass submit',
              new Error('Timed out waiting for checkout or standard $25 fallback'),
              `actionDispatched=${serverActionDispatched}, actionStatus=${serverActionStatus}, actionFailed=${serverActionFailed || 'none'}, checkoutDispatched=${checkoutDispatched}, url=${page.url()}`
            )
          } else {
            const uiErr =
              nonFallbackUiErr ||
              (await page.locator('.text-rose-200').first().innerText({ timeout: 2000 }).catch(() => ''))
            throw createNonRetryableError(
              `[Step 3c: Employer $25 Founding Pass] UI error (actionDispatched=${serverActionDispatched}, actionStatus=${serverActionStatus}): ${uiErr || 'unknown error'}`
            )
          }
        } else {
          const res = await clickAndVerifyLiveStripeRedirect(page, {
            label: 'Step 3c: Employer Verification Pass ($25)',
            button: standardVerifyBtn,
            apiPathSubstring: '/api/billing/create-checkout-session',
            expectedHost: 'checkout.stripe.com',
            stripeSecretKey,
            stripeIdentityKey,
            state,
          })
          state.verifiedButtons.push(`${res.label} -> ${res.host}`)
        }

        // 3d. Click Starter ($299/mo), Growth ($599/mo), Enterprise ($999/mo) on /onboarding
        const empTiers = [
          { label: 'Step 3d: Employer Starter ($299/mo)', btnText: 'Start Starter ($299/mo)' },
          { label: 'Step 3d: Employer Growth ($599/mo)', btnText: 'Start Growth ($599/mo)' },
          { label: 'Step 3d: Employer Enterprise ($999/mo)', btnText: 'Start Enterprise ($999/mo)' },
        ]

        for (const tier of empTiers) {
          const btn = page.getByRole('button', { name: tier.btnText, exact: false }).first()
          await gotoHydratedPage(page, `${baseUrl}/onboarding`, {
            label: `${tier.label} load`,
            readyButton: btn,
            timeoutMs: 30000,
          })
          const res = await clickAndVerifyLiveStripeRedirect(page, {
            label: tier.label,
            button: btn,
            apiPathSubstring: '/api/billing/create-checkout-session',
            expectedHost: 'checkout.stripe.com',
            stripeSecretKey,
            stripeIdentityKey,
            state,
            responseTimeoutMs: 50000,
            maxTransientRetries: 1,
          })
          state.verifiedButtons.push(`${res.label} -> ${res.host}`)
        }

        // 3e. Transition org to Practice Mode (EMPLOYER_VERIFICATION_PASS) and verify Admin Stripe Identity
        const { error: pmErr } = await supabase
          .from('organizations')
          .update({
            verification_status: 'verified',
            subscription_status: 'verified_sandbox',
            subscription_tier: 'EMPLOYER_VERIFICATION_PASS',
            connection_credits: 0,
          })
          .eq('id', state.orgId)
        if (pmErr) {
          throw createNonRetryableError(`organizations Practice Mode update failed: ${pmErr.message}`)
        }

        const empIdBtn = page.getByRole('button', { name: 'Verify Government ID Now', exact: false }).first()
        await gotoHydratedPage(page, `${baseUrl}/onboarding`, {
          label: 'Step 3e: Employer Admin Stripe Identity load',
          readyButton: empIdBtn,
          timeoutMs: 30000,
        })
        const empIdRes = await clickAndVerifyLiveStripeRedirect(page, {
          label: 'Step 3e: Employer Admin Stripe Identity',
          button: empIdBtn,
          apiPathSubstring: '/api/identity/create-session',
          expectedHost: 'verify.stripe.com',
          stripeSecretKey,
          stripeIdentityKey,
          state,
        })
        state.verifiedButtons.push(`${empIdRes.label} -> ${empIdRes.host}`)

        // 3f. Complete Employer verification & transition to Active Starter (10 credits)
        const { error: empVerifyErr } = await supabase
          .from('profiles')
          .update({ is_verified: true, identity_verified: true })
          .eq('id', state.empUserId)
        if (empVerifyErr) {
          throw createNonRetryableError(`employer profile verify update failed: ${empVerifyErr.message}`)
        }

        await supabase.auth.admin.updateUserById(state.empUserId, {
          user_metadata: {
            role: 'employer',
            full_name: `QA Daily Employer (${runId})`,
            company_name: `QA Daily Org ${runId}`,
            is_verified: true,
            qa_run_id: runId,
          },
        })

        const { error: starterErr } = await supabase
          .from('organizations')
          .update({
            verification_status: 'verified',
            subscription_status: 'active',
            subscription_tier: 'starter',
            connection_credits: 10,
          })
          .eq('id', state.orgId)
        if (starterErr) {
          throw createNonRetryableError(`organizations starter update failed: ${starterErr.message}`)
        }

        // 3g. Visit /dashboard/employer/membership and click Extra Protected Role Slot ($199)
        const extraSlotBtn = page
          .getByRole('button', { name: 'Add Extra Protected Role Slot ($199)', exact: false })
          .first()
        await gotoHydratedPage(page, `${baseUrl}/dashboard/employer/membership`, {
          label: 'Step 3g: /dashboard/employer/membership load',
          readyText: 'Starter Plan Active',
          readyButton: extraSlotBtn,
          timeoutMs: 30000,
          readyTimeoutMs: 25000,
        })
        const slotRes = await clickAndVerifyLiveStripeRedirect(page, {
          label: 'Step 3g: Employer Extra Protected Role Slot ($199)',
          button: extraSlotBtn,
          apiPathSubstring: '/api/billing/create-checkout-session',
          expectedHost: 'checkout.stripe.com',
          stripeSecretKey,
          stripeIdentityKey,
          state,
        })
        state.verifiedButtons.push(`${slotRes.label} -> ${slotRes.host}`)

        // 3h. Navigate post-verification / post-payment return into /dashboard/employer (canonical root redirects to /dashboard Employer Command Center)
        await gotoHydratedPage(page, `${baseUrl}/dashboard/employer`, {
          label: 'Step 3h: Employer /dashboard/employer return',
          readyLocator: page.locator('a[href*="/dashboard/employer/"]').first(),
          timeoutMs: 30000,
        })
        await page.waitForTimeout(800)
        const empUrl = new URL(page.url())
        if (empUrl.pathname !== '/dashboard' && !empUrl.pathname.startsWith('/dashboard/employer')) {
          throw createNonRetryableError(
            `Expected Employer return on /dashboard or /dashboard/employer, bounced to ${empUrl.pathname}`
          )
        }
        if (pageErrors.length > 0) {
          throw createNonRetryableError(`Client runtime crash in Employer flow: ${pageErrors[0]}`)
        }

        await page.close()
        await empCtx.close()

        return `Chromium verified /signup/employer, $25 Pass+Starter($299)+Growth($599)+Enterprise($999)+Extra Role Slot($199) -> checkout.stripe.com, Admin ID -> verify.stripe.com, return -> /dashboard/employer`
      },
      {
        onTransientTimeoutTeardown: async () => {
          if (state.orgId) {
            await supabase.from('jobs').delete().eq('organization_id', state.orgId)
            await supabase.from('organization_members').delete().eq('organization_id', state.orgId)
          }
          if (state.empUserId) {
            await supabase.from('organization_members').delete().eq('user_id', state.empUserId)
          }
          if (state.orgId) {
            await supabase.from('organizations').delete().eq('id', state.orgId)
            state.orgId = null
          }
          if (state.empUserId) {
            await supabase.from('profiles').delete().eq('id', state.empUserId)
            await supabase.auth.admin.deleteUser(state.empUserId)
            state.empUserId = null
          }
        },
      }
    )

    // ------------------------------------------------------------------
    // STEP 4: Institutional Partner Real-Browser Enrollment, Redemption & Dashboard
    // ------------------------------------------------------------------
    await runStep(
      4,
      'Institutional Partner Enrollment, Codes & /dashboard/partner',
      async () => {
        // 4a. Public /partners & /signup/partner render checks
        const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
        trackedContexts.push(pubCtx)
        await assertPublicRouteRenders(pubCtx, `${baseUrl}/partners`, {
          label: 'Step 4a: /partners',
          expectedText: '$2,250',
        })
        await assertPublicRouteRenders(pubCtx, `${baseUrl}/signup/partner`, {
          label: 'Step 4a: /signup/partner',
          expectEmailInput: true,
        })
        await pubCtx.close()

        // 4b. Authenticated partner enrollment: test all 3 micro-purchase tiers ($2,250 / $4,450 / $9,450)
        const partnerCtx = await createAuthenticatedBrowserContext(browser, {
          baseUrl,
          supabaseUrl,
          anonKey: supabaseAnonKey,
          email: state.empEmail,
          password: state.empPassword,
          trackedContexts,
        })
        const page = await partnerCtx.newPage()
        const pageErrors = attachPageErrorCollector(page)

        // Confirm authenticated /dashboard/partner/enroll also renders cleanly
        await gotoHydratedPage(page, `${baseUrl}/dashboard/partner/enroll`, {
          label: 'Step 4b: /dashboard/partner/enroll load',
          readyText: 'Campus & Chapter Pilot',
          timeoutMs: 30000,
        })

        const partnerTiers = [
          { key: 'campus_pilot', name: 'Campus & Chapter Pilot', price: '$2,250' },
          { key: 'regional_pack', name: 'Regional Program Pack', price: '$4,450' },
          { key: 'workforce_board_pack', name: 'Workforce Board Pack', price: '$9,450' },
        ]

        for (const pkg of partnerTiers) {
          const hydratedForm = page
            .locator('form[data-institutional-enroll-form="true"][data-hydrated="true"]')
            .first()
          const cardBtn = page.getByRole('button', { name: pkg.name, exact: false }).first()
          const payBtn = page
            .getByRole('button', { name: `Continue to Secure Payment (${pkg.price})`, exact: false })
            .first()

          const prepareTierForm = async () => {
            await hydratedForm.waitFor({ state: 'visible', timeout: 20000 })
            await waitForButtonReady(cardBtn, 15000, `Step 4b: ${pkg.name} card button`)
            await cardBtn.click()
            await waitForButtonReady(payBtn, 15000, `Step 4b: ${pkg.name} pay button pre-fill`)
            await fillInstitutionalEnrollForm(page, {
              orgName: `QA Daily Partner ${pkg.key} (${runId})`,
              domain: `qa-${randHex}.edu`,
              contactEmail: state.empEmail,
              contactName: 'QA Daily Verifier',
              label: `Step 4b: Partner ${pkg.name} form`,
            })
            await waitForButtonReady(payBtn, 15000, `Step 4b: ${pkg.name} pay button ready`)
          }

          await gotoHydratedPage(page, `${baseUrl}/partners/enroll?tier=${pkg.key}`, {
            label: `Step 4b: /partners/enroll?tier=${pkg.key} load`,
            readyLocator: hydratedForm,
            readyButton: payBtn,
            timeoutMs: 30000,
          })
          await prepareTierForm()

          const res = await clickAndVerifyLiveStripeRedirect(page, {
            label: `Step 4b: Partner ${pkg.name} (${pkg.price})`,
            button: payBtn,
            apiPathSubstring: '/api/stripe/create-institutional-checkout',
            expectedHost: 'checkout.stripe.com',
            stripeSecretKey,
            stripeIdentityKey,
            state,
            beforeRetry: prepareTierForm,
          })
          state.verifiedButtons.push(`${res.label} -> ${res.host}`)
        }

        // 4c. Seed active synthetic QA Institutional Block for real-browser SS-PRO & SS-EMP redemption
        const nowIso = new Date().toISOString()
        const codeToken = randHex.toUpperCase()
        const proCode = `SS-PRO-QA${codeToken}`
        const empCode = `SS-EMP-QA${codeToken}`

        const beforeVault = await readFreshPrimaryVault(supabase)
        const realBlockCountBefore = (beforeVault.institutional_blocks || []).filter(
          (b) => !String(b?.block_id || '').startsWith('inst_qa_') && !String(b?.org_name || '').includes(runId)
        ).length

        const qaBlock = {
          block_id: state.blockId,
          org_name: `QA Daily Partner Institution (${runId})`,
          org_category: 'higher_education',
          official_domain: `qa-${randHex}.edu`,
          website_url: `https://qa-${randHex}.edu`,
          contact_name: 'QA Daily Verifier',
          contact_title: 'Director of Career Services',
          contact_email: state.empEmail,
          user_id: state.empUserId,
          no_fee_attestation: true,
          entity_identifier: '228723',
          entity_identifier_type: 'ipeds',
          department_or_program: 'Career Services QA Verification',
          street_address: '5900 Balcones Dr #34619',
          address_line2: '',
          city: 'Austin',
          state: 'TX',
          zip_code: '78731',
          city_state: 'Austin, TX 78731',
          contact_phone: '(512) 555-0100',
          verification_url: `https://qa-${randHex}.edu/career-services`,
          program_use_summary: `Synthetic daily workflow verification (${runId})`,
          email_domain: 'specialsauce.io',
          domain_matches_website: false,
          is_public_institutional_tld: true,
          dns_mx_valid: true,
          verification_notes: `QA_DAILY_SYNTHETIC:${runId}`,
          package_key: 'campus_pilot',
          amount_cents: 225000,
          pro_seats_total: 50,
          emp_passes_total: 10,
          pro_code: proCode,
          emp_code: empCode,
          pro_code_paused: false,
          emp_code_paused: false,
          pro_code_rotated_at: null,
          emp_code_rotated_at: null,
          revoked_codes: [],
          allowed_email_domains: ['specialsauce.io'],
          allowed_employer_domains: ['specialsauce.io', `qa-${randHex}.specialsauce.test`],
          collaborators: [
            {
              collaborator_id: `collab_qa_${randHex}`,
              email: state.proEmail,
              name: 'QA Coordinator',
              role: 'coordinator',
              status: 'active',
              added_by_email: state.empEmail,
              added_at: nowIso,
              updated_at: nowIso,
            },
          ],
          status: 'active',
          stripe_checkout_session_id: null,
          stripe_payment_intent_id: null,
          paid_at: nowIso,
          approved_at: nowIso,
          approved_by: 'qa_daily_verifier',
          refunded_at: null,
          rejection_reason: null,
          ops_ticket_id: null,
          archived: false,
          created_at: nowIso,
          updated_at: nowIso,
          pro_redemptions: [],
          employer_redemptions: [],
        }

        state.createdBlockIds.push(state.blockId)

        const afterVault = await mutatePrimaryVaultSafely(
          supabase,
          (vault) => {
            vault.institutional_blocks = mergeBlocksById(vault.institutional_blocks || [], [qaBlock])
            return vault
          },
          {
            verifyPersisted: (v) =>
              (v.institutional_blocks || []).some((b) => b.block_id === state.blockId),
          }
        )

        // Also write a temporary versioned snapshot so /api/institutional/redeem (which reads
        // top-3 versioned snapshots via loadMergedOpsVault) sees qaBlock immediately with zero CDN lag.
        // Teardown removes all snapshots containing this runId after union-merging real data into ops_vault_v2.json.
        const tempSnapPath = `${OPS_VAULT_DIR}/${OPS_VAULT_PREFIX}${Date.now()}.json`
        await supabase.storage
          .from(OPS_BUCKET)
          .upload(tempSnapPath, serializeOpsVaultBuffer(afterVault), {
            upsert: true,
            cacheControl: '0',
            contentType: 'application/json',
          })
        state.createdSnapshotPaths.push(tempSnapPath)

        const realBlockCountAfter = (afterVault.institutional_blocks || []).filter(
          (b) => !String(b?.block_id || '').startsWith('inst_qa_') && !String(b?.org_name || '').includes(runId)
        ).length
        if (realBlockCountAfter < realBlockCountBefore) {
          throw createNonRetryableError(
            `Real institutional_blocks count dropped (${realBlockCountBefore} -> ${realBlockCountAfter})`
          )
        }

        // 4d. Real-browser SS-PRO redemption on /onboarding?code=SS-PRO-...
        await supabase
          .from('profiles')
          .update({
            is_verified: false,
            identity_verified: false,
            structured_skills: [{ _ss_meta: true, plan: 'free', subscription_tier: 'free', qa_run_id: runId }],
          })
          .eq('id', state.proUserId)

        const proRedeemCtx = await createAuthenticatedBrowserContext(browser, {
          baseUrl,
          supabaseUrl,
          anonKey: supabaseAnonKey,
          email: state.proEmail,
          password: state.proPassword,
          trackedContexts,
        })
        const proRedeemPage = await proRedeemCtx.newPage()
        const proRedeemErrors = attachPageErrorCollector(proRedeemPage)

        const applyProBtn = proRedeemPage.getByRole('button', { name: 'Apply Partner Code', exact: false }).first()
        await gotoHydratedPage(proRedeemPage, `${baseUrl}/onboarding?code=${encodeURIComponent(proCode)}`, {
          label: 'Step 4d: SS-PRO /onboarding?code load',
          readyButton: applyProBtn,
          timeoutMs: 30000,
        })
        await fillAndVerifyFields(
          proRedeemPage,
          [
            {
              name: 'proPartnerCode',
              locator: proRedeemPage.locator('input[placeholder*="SS-PRO-"]').first(),
              value: proCode,
              caseInsensitive: true,
            },
          ],
          { label: 'Step 4d: SS-PRO Partner Code input', retries: 2 }
        )
        const redeemProRes = await clickAndWaitForPostResponse(proRedeemPage, {
          label: 'Step 4d: SS-PRO Partner Code Redemption',
          button: applyProBtn,
          apiPathSubstring: '/api/institutional/redeem',
          timeoutMs: 35000,
        })
        const redeemProJson = await redeemProRes.json().catch(() => ({}))
        if (redeemProRes.status() !== 200 || !redeemProJson?.ok || redeemProJson?.kind !== 'pro') {
          throw createNonRetryableError(
            `SS-PRO browser redemption failed (HTTP ${redeemProRes.status()}): ${redeemProJson?.error || JSON.stringify(redeemProJson)}`
          )
        }
        if (
          !String(redeemProJson.sponsor_banner || '').includes('90-Day') ||
          !String(redeemProJson.sponsor_banner || '').includes('Explorer')
        ) {
          throw createNonRetryableError(
            `SS-PRO banner missing 90-day / Explorer transition rule: ${redeemProJson.sponsor_banner}`
          )
        }

        // Cancel any auto-launched Stripe Identity session from SS-PRO redemption if triggered
        await proRedeemPage.waitForTimeout(1500)
        const proCookies = await proRedeemCtx.cookies().catch(() => [])
        const proRedeemVs = extractStripeIdentitySessionId(
          proCookies.find((c) => c.name === 'stripe_vs_id')?.value
        )
        if (proRedeemVs && !state.stripeIdentitySessions.has(proRedeemVs)) {
          state.stripeIdentitySessions.set(proRedeemVs, { label: 'SS-PRO Post-Redeem Identity', canceled: false })
          const cancelRes = await cancelStripeIdentitySession(stripeIdentityKey, proRedeemVs)
          if (cancelRes.ok) {
            state.stripeIdentitySessions.set(proRedeemVs, { label: 'SS-PRO Post-Redeem Identity', canceled: true })
          }
        }

        // Restore verified flag & confirm redeemed Professional lands cleanly on /dashboard
        await supabase
          .from('profiles')
          .update({ is_verified: true, identity_verified: true })
          .eq('id', state.proUserId)
        await gotoHydratedPage(proRedeemPage, `${baseUrl}/dashboard`, {
          label: 'Step 4d: SS-PRO /dashboard return',
          readyLocator: proRedeemPage.locator('nav, aside').first(),
          timeoutMs: 30000,
        })
        await proRedeemPage.waitForTimeout(600)
        if (new URL(proRedeemPage.url()).pathname !== '/dashboard') {
          throw createNonRetryableError(
            `Redeemed SS-PRO user bounced from /dashboard to ${new URL(proRedeemPage.url()).pathname}`
          )
        }
        if (proRedeemErrors.length > 0) {
          throw createNonRetryableError(`Client runtime crash during SS-PRO redemption: ${proRedeemErrors[0]}`)
        }
        await proRedeemPage.close()
        await proRedeemCtx.close()

        // 4e. Real-browser SS-EMP redemption on /onboarding?code=SS-EMP-...
        await supabase
          .from('profiles')
          .update({ is_verified: false, identity_verified: false })
          .eq('id', state.empUserId)
        await supabase
          .from('organizations')
          .update({
            verification_status: 'unverified',
            subscription_status: 'inactive',
            subscription_tier: 'free',
            description: `Synthetic daily verifier org (${runId})`,
          })
          .eq('id', state.orgId)

        const applyEmpBtn = page.getByRole('button', { name: 'Apply Partner Code', exact: false }).first()
        await gotoHydratedPage(page, `${baseUrl}/onboarding?code=${encodeURIComponent(empCode)}`, {
          label: 'Step 4e: SS-EMP /onboarding?code load',
          readyButton: applyEmpBtn,
          timeoutMs: 30000,
        })
        await fillAndVerifyFields(
          page,
          [
            {
              name: 'empPartnerCode',
              locator: page.locator('input[placeholder*="SS-EMP-"]').first(),
              value: empCode,
              caseInsensitive: true,
            },
          ],
          { label: 'Step 4e: SS-EMP Partner Code input', retries: 2 }
        )
        const redeemEmpRes = await clickAndWaitForPostResponse(page, {
          label: 'Step 4e: SS-EMP Partner Code Redemption',
          button: applyEmpBtn,
          apiPathSubstring: '/api/institutional/redeem',
          timeoutMs: 35000,
        })
        const redeemEmpJson = await redeemEmpRes.json().catch(() => ({}))
        if (redeemEmpRes.status() !== 200 || redeemEmpJson?.ok === false) {
          throw createNonRetryableError(
            `SS-EMP browser redemption failed (HTTP ${redeemEmpRes.status()}): ${redeemEmpJson?.error || JSON.stringify(redeemEmpJson)}`
          )
        }

        const { data: redeemedOrg } = await supabase
          .from('organizations')
          .select('subscription_status, subscription_tier, description')
          .eq('id', state.orgId)
          .single()
        if (
          redeemedOrg?.subscription_status !== 'founding_launch' ||
          /\[VERIFY_PAID\]/i.test(String(redeemedOrg?.description || '')) ||
          !/\[INST_EMP_PASS:/i.test(String(redeemedOrg?.description || ''))
        ) {
          throw createNonRetryableError(`SS-EMP org state mismatch: ${JSON.stringify(redeemedOrg)}`)
        }

        // Restore verified flag & confirm redeemed Employer lands on /dashboard/employer + Partner Admin on /dashboard/partner
        await supabase
          .from('profiles')
          .update({ is_verified: true, identity_verified: true })
          .eq('id', state.empUserId)
        await gotoHydratedPage(page, `${baseUrl}/dashboard/employer`, {
          label: 'Step 4e: SS-EMP /dashboard/employer return',
          readyLocator: page.locator('a[href*="/dashboard/employer/"]').first(),
          timeoutMs: 30000,
        })
        await page.waitForTimeout(600)
        const empRedeemPath = new URL(page.url()).pathname
        if (empRedeemPath !== '/dashboard' && !empRedeemPath.startsWith('/dashboard/employer')) {
          throw createNonRetryableError(
            `Redeemed SS-EMP user bounced from /dashboard/employer to ${empRedeemPath}`
          )
        }

        await gotoHydratedPage(page, `${baseUrl}/dashboard/partner`, {
          label: 'Step 4e: /dashboard/partner return',
          readyText: `QA Daily Partner Institution (${runId})`,
          timeoutMs: 30000,
        })
        await page.waitForTimeout(600)
        if (new URL(page.url()).pathname !== '/dashboard/partner') {
          throw createNonRetryableError(
            `Partner admin bounced from /dashboard/partner to ${new URL(page.url()).pathname}`
          )
        }

        if (pageErrors.length > 0) {
          throw createNonRetryableError(`Client runtime crash in Institutional Partner flow: ${pageErrors[0]}`)
        }

        await page.close()
        await partnerCtx.close()

        return `Chromium verified /partners, /signup/partner, $2,250+$4,450+$9,450 -> checkout.stripe.com, SS-PRO (90d->Explorer) & SS-EMP ($25 waiver) UI redemption, /dashboard/partner return`
      },
      {
        onTransientTimeoutTeardown: async () => {
          const blkSet = new Set(state.createdBlockIds)
          const isStep4Block = (b) =>
            blkSet.has(b?.block_id) ||
            String(b?.org_name || '').includes(runId) ||
            String(b?.verification_notes || '').includes(runId)

          await mutatePrimaryVaultSafely(supabase, (vault) => {
            const cleaned = (vault.institutional_blocks || []).filter((b) => !isStep4Block(b))
            vault.institutional_blocks = cleaned
            if (vault.monitor_meta) vault.monitor_meta.institutional_blocks = cleaned
            return vault
          }).catch(() => {})

          if (state.createdSnapshotPaths.length > 0) {
            await supabase.storage.from(OPS_BUCKET).remove(state.createdSnapshotPaths).catch(() => {})
            state.createdSnapshotPaths.length = 0
          }
          state.createdBlockIds.length = 0

          if (state.proUserId) {
            await supabase
              .from('profiles')
              .update({ is_verified: true, identity_verified: true })
              .eq('id', state.proUserId)
          }
          if (state.empUserId) {
            await supabase
              .from('profiles')
              .update({ is_verified: true, identity_verified: true })
              .eq('id', state.empUserId)
          }
          if (state.orgId) {
            await supabase
              .from('organizations')
              .update({
                verification_status: 'verified',
                subscription_status: 'active',
                subscription_tier: 'starter',
                connection_credits: 10,
                description: `Synthetic daily verifier org (${runId})`,
              })
              .eq('id', state.orgId)
          }
        },
      }
    )

    // ------------------------------------------------------------------
    // STEP 5: Real-Browser Workspace Containment & Tab 5 Support Gating
    // ------------------------------------------------------------------
    await runStep(
      5,
      'Browser Containment (/dashboard/support) & Tab 5 Gating',
      async () => {
        // 5a. Browser check of /dashboard/support + Tab 7 containment
        const supCtx = await createAuthenticatedBrowserContext(browser, {
          baseUrl,
          supabaseUrl,
          anonKey: supabaseAnonKey,
          email: state.proEmail,
          password: state.proPassword,
          trackedContexts,
        })
        const supPage = await supCtx.newPage()
        const supErrors = attachPageErrorCollector(supPage)

        await gotoHydratedPage(supPage, `${baseUrl}/dashboard/support`, {
          label: 'Step 5a: /dashboard/support containment',
          readyLocator: supPage.locator('nav, aside, main').first(),
          timeoutMs: 30000,
        })
        await supPage.waitForTimeout(600)
        if (!new URL(supPage.url()).pathname.startsWith('/dashboard/support')) {
          throw createNonRetryableError(
            `Expected /dashboard/support, bounced to ${new URL(supPage.url()).pathname}`
          )
        }
        const leakedLinks = await supPage.evaluate((banned) => {
          const anchors = Array.from(document.querySelectorAll('a[href]'))
          const found = []
          for (const a of anchors) {
            const href = (a.getAttribute('href') || '').trim()
            if (banned.some((b) => href === b || href.startsWith(`${b}?`) || href.startsWith(`${b}/`))) {
              found.push(href)
            }
          }
          return Array.from(new Set(found))
        }, BANNED_DASHBOARD_PUBLIC_LINKS)

        if (leakedLinks.length > 0) {
          throw createNonRetryableError(`Tab 7 containment leak on /dashboard/support: ${leakedLinks.join(', ')}`)
        }
        if (supErrors.length > 0) {
          throw createNonRetryableError(`Client runtime crash on /dashboard/support: ${supErrors[0]}`)
        }
        await supPage.close()
        await supCtx.close()

        // 5b. Tab 5 Support Gating invariants + Tab-1-safe Ops Vault write (0 Resend emails)
        if (isPaidSupportTier('explorer') || isPaidSupportTier('EMPLOYER_VERIFICATION_PASS')) {
          throw createNonRetryableError(
            'Tab 5 violation: $0/mo tier unexpectedly marked eligible for 2-way tickets'
          )
        }
        if (!isPaidSupportTier('professional') || !isPaidSupportTier('starter')) {
          throw createNonRetryableError(
            'Tab 5 violation: Paid monthly tier unexpectedly blocked from 2-way tickets'
          )
        }

        const nowIso = new Date().toISOString()
        const suffix = String(Date.now()).slice(-6)
        const fbId = `FB-${suffix}`
        const tktId = `TKT-${suffix}`

        if (!/^TKT-\d{6}$/.test(tktId)) {
          throw createNonRetryableError(`Ticket ID format invalid: ${tktId}`)
        }

        const syntheticFeedback = {
          id: fbId,
          work_item_type: 'Bug_Defect',
          state: 'open',
          status: 'new',
          priority: 'P2_Normal',
          owned_by: 'Unassigned',
          subject: `[QA Daily 1-Way Feedback] ${runId}`,
          category: 'Technical Issue / Bug Report',
          platform_area: 'Other / General Platform',
          root_cause: 'Unclassified',
          related_ref_id: runId,
          account_tier: 'Professional • EXPLORER',
          description: `Synthetic Tab 5 1-way feedback verification (${runId}). No Resend emails dispatched.`,
          reporter_user_id: state.proUserId,
          reporter_name: 'QA Daily Professional',
          reporter_email: state.proEmail,
          reporter_role: 'CANDIDATE',
          organization_context: '',
          page_url: '/dashboard/support',
          attachments: [],
          created_at: nowIso,
          updated_at: nowIso,
          closed_at: null,
          thread: [],
        }

        const syntheticTicket = {
          id: tktId,
          work_item_type: 'Support_Ticket',
          state: 'open',
          status: 'new',
          priority: 'P2_Normal',
          owned_by: 'Special Sauce Support',
          subject: `[${tktId}] QA Daily 2-Way Support Verification (${runId})`,
          category: 'Account & Billing',
          platform_area: 'Subscriptions, Billing & Credits',
          root_cause: 'Unclassified',
          related_ref_id: runId,
          account_tier: 'Professional • PROFESSIONAL',
          description: `Synthetic Tab 5 2-way paid support verification (${runId}). No Resend emails dispatched.`,
          reporter_user_id: state.proUserId,
          reporter_name: 'QA Daily Professional',
          reporter_email: state.proEmail,
          reporter_role: 'CANDIDATE',
          organization_context: '',
          page_url: '/dashboard/support?tab=ticket',
          attachments: [],
          created_at: nowIso,
          updated_at: nowIso,
          closed_at: null,
          thread: [
            {
              id: `msg-qa-${runId}`,
              author: state.proEmail,
              direction: 'inbound_customer',
              text: `Synthetic 2-way thread verification message for ${runId}.`,
              created_at: nowIso,
            },
          ],
        }

        state.createdWorkItemIds.push(fbId, tktId)

        const verifyVault = await mutatePrimaryVaultSafely(
          supabase,
          (vault) => {
            vault.work_items = mergeWorkItemsUnion(vault.work_items || [], [
              syntheticFeedback,
              syntheticTicket,
            ])
            return vault
          },
          {
            verifyPersisted: (v) =>
              (v.work_items || []).some((w) => w.id === fbId) &&
              (v.work_items || []).some((w) => w.id === tktId),
          }
        )

        const foundFb = (verifyVault.work_items || []).find((w) => w.id === fbId)
        const foundTkt = (verifyVault.work_items || []).find((w) => w.id === tktId)

        if (!foundFb) throw createNonRetryableError(`1-Way Feedback ${fbId} did not persist`)
        if (!foundTkt) throw createNonRetryableError(`2-Way Ticket ${tktId} did not persist`)
        if (foundTkt.state !== 'open') {
          throw createNonRetryableError(`Expected ticket state="open", got "${foundTkt.state}"`)
        }
        if (!foundTkt.updated_at || Number.isNaN(Date.parse(foundTkt.updated_at))) {
          throw createNonRetryableError(`Invalid updated_at ISO stamp on ${tktId}: ${foundTkt.updated_at}`)
        }
        if (!Array.isArray(foundTkt.thread) || foundTkt.thread.length !== 1) {
          throw createNonRetryableError(`Expected 1 thread entry on ${tktId}, got ${foundTkt.thread?.length}`)
        }

        return `/dashboard/support PASS (0 Tab 7 leaks) | Tab 5 gated ($0/mo=1-Way ${fbId}; Paid=2-Way [${tktId}], 0 Resend emails)`
      },
      {
        onTransientTimeoutTeardown: async () => {
          if (state.createdWorkItemIds.length > 0) {
            const idSet = new Set(state.createdWorkItemIds)
            await mutatePrimaryVaultSafely(supabase, (vault) => {
              vault.work_items = (vault.work_items || []).filter(
                (w) => !idSet.has(w?.id) && w?.related_ref_id !== runId
              )
              return vault
            }).catch(() => {})
            state.createdWorkItemIds.length = 0
          }
        },
      }
    )
  } catch (err) {
    fatalError = err
  } finally {
    // ------------------------------------------------------------------
    // STEP 6: Atomic Zero-Residue Teardown & Post-Run Audit
    // ------------------------------------------------------------------
    const t0 = Date.now()
    const cleanupErrors = []

    try {
      // 6a. Close all Playwright contexts and Chromium instance cleanly
      for (const ctx of trackedContexts) {
        await ctx.close().catch(() => {})
      }
      if (browser) {
        await browser.close().catch(() => {})
        browser = null
      }

      // 6b. Expire any remaining open Stripe Checkout Sessions & cancel Identity sessions
      // Batched via bounded concurrency with independent per-operation timeouts (25s) + 1x retry
      let expiredCheckoutCount = 0
      const recoveredTeardownNotes = []
      const pendingCheckoutEntries = []
      for (const [csId, meta] of state.stripeCheckoutSessions.entries()) {
        if (meta.expired) {
          expiredCheckoutCount++
        } else {
          pendingCheckoutEntries.push([csId, meta])
        }
      }
      if (pendingCheckoutEntries.length > 0) {
        const expResults = await runWithBoundedConcurrency(
          pendingCheckoutEntries,
          4,
          async ([csId, meta]) => {
            const expRes = await expireStripeCheckoutSession(stripeSecretKey, csId, {
              timeoutMs: 25000,
              retries: 1,
            })
            return { csId, meta, expRes }
          }
        )
        for (const r of expResults) {
          if (r.status === 'fulfilled') {
            const { csId, meta, expRes } = r.value
            if (expRes.ok) {
              meta.expired = true
              expiredCheckoutCount++
              if (expRes.recoveredOnRetry) {
                recoveredTeardownNotes.push(`Stripe expire(${csId}) recovered on retry`)
              }
            } else if (!expRes.skipped) {
              cleanupErrors.push(`Stripe expire(${csId}): ${expRes.reason}`)
            }
          } else {
            cleanupErrors.push(`Stripe expire exception: ${r.reason?.message || String(r.reason)}`)
          }
        }
      }

      let canceledIdentityCount = 0
      const pendingIdentityEntries = []
      for (const [vsId, meta] of state.stripeIdentitySessions.entries()) {
        if (meta.canceled) {
          canceledIdentityCount++
        } else {
          pendingIdentityEntries.push([vsId, meta])
        }
      }
      if (pendingIdentityEntries.length > 0) {
        const cancelResults = await runWithBoundedConcurrency(
          pendingIdentityEntries,
          4,
          async ([vsId, meta]) => {
            const cancelRes = await cancelStripeIdentitySession(stripeIdentityKey, vsId, {
              timeoutMs: 25000,
              retries: 1,
            })
            return { vsId, meta, cancelRes }
          }
        )
        for (const r of cancelResults) {
          if (r.status === 'fulfilled') {
            const { vsId, meta, cancelRes } = r.value
            if (cancelRes.ok) {
              meta.canceled = true
              canceledIdentityCount++
              if (cancelRes.recoveredOnRetry) {
                recoveredTeardownNotes.push(`Stripe Identity cancel(${vsId}) recovered on retry`)
              }
            }
          }
        }
      }

      // 6c. Child-to-parent Supabase cleanup
      if (state.orgId) {
        const { error: jobsDelErr } = await supabase
          .from('jobs')
          .delete()
          .eq('organization_id', state.orgId)
        if (jobsDelErr) cleanupErrors.push(`jobs delete: ${jobsDelErr.message}`)

        const { error: memDelErr } = await supabase
          .from('organization_members')
          .delete()
          .eq('organization_id', state.orgId)
        if (memDelErr) cleanupErrors.push(`organization_members delete: ${memDelErr.message}`)
      }
      if (state.empUserId) {
        const { error: memUserDelErr } = await supabase
          .from('organization_members')
          .delete()
          .eq('user_id', state.empUserId)
        if (memUserDelErr) cleanupErrors.push(`organization_members(user) delete: ${memUserDelErr.message}`)
      }
      if (state.orgId) {
        const { error: orgDelErr } = await supabase
          .from('organizations')
          .delete()
          .eq('id', state.orgId)
        if (orgDelErr) cleanupErrors.push(`organizations delete: ${orgDelErr.message}`)
      }
      for (const uid of [state.proUserId, state.empUserId].filter(Boolean)) {
        const { error: profDelErr } = await supabase.from('profiles').delete().eq('id', uid)
        if (profDelErr) cleanupErrors.push(`profiles(${uid}) delete: ${profDelErr.message}`)
        const { error: authDelErr } = await supabase.auth.admin.deleteUser(uid)
        if (authDelErr) cleanupErrors.push(`auth.deleteUser(${uid}): ${authDelErr.message}`)
      }

      // 6d. Fresh Tab-1-safe Ops Vault cleanup (union-merge real data into primary, then delete polluted snapshots)
      const itemIdSet = new Set(state.createdWorkItemIds)
      const blockIdSet = new Set(state.createdBlockIds)

      const isRunArtifactBlock = (b) =>
        blockIdSet.has(b?.block_id) ||
        String(b?.org_name || '').includes(runId) ||
        String(b?.verification_notes || '').includes(runId)

      const isRunArtifactItem = (w) =>
        itemIdSet.has(w?.id) ||
        w?.related_ref_id === runId ||
        String(w?.subject || '').includes(runId)

      const preCleanMerged = await readFreshMergedVault(supabase)
      const realWorkItemsFromMerged = (preCleanMerged.work_items || []).filter((w) => !isRunArtifactItem(w))
      const realBlocksFromMerged = (preCleanMerged.institutional_blocks || []).filter((b) => !isRunArtifactBlock(b))

      const removePollutedSnapshots = async () => {
        const snapshotsToRemove = new Set(state.createdSnapshotPaths)
        const { data: snapList } = await supabase.storage.from(OPS_BUCKET).list(OPS_VAULT_DIR, {
          limit: 30,
          sortBy: { column: 'name', order: 'desc' },
        })
        for (const f of snapList || []) {
          if (!f.name.startsWith(OPS_VAULT_PREFIX) || !f.name.endsWith('.json')) continue
          const snapPath = `${OPS_VAULT_DIR}/${f.name}`
          if (snapshotsToRemove.has(snapPath)) continue
          let snapVault = null
          try {
            snapVault = await downloadFreshVaultPath(supabase, snapPath)
          } catch {
            continue
          }
          const hadSynthetic =
            (snapVault.work_items || []).some((w) => isRunArtifactItem(w)) ||
            (snapVault.institutional_blocks || []).some((b) => isRunArtifactBlock(b)) ||
            (snapVault.monitor_meta?.institutional_blocks || []).some((b) => isRunArtifactBlock(b))
          if (hadSynthetic) {
            snapshotsToRemove.add(snapPath)
          }
        }
        if (snapshotsToRemove.size > 0) {
          const removeList = Array.from(snapshotsToRemove)
          const { error: rmErr } = await supabase.storage.from(OPS_BUCKET).remove(removeList)
          if (rmErr) {
            cleanupErrors.push(`storage.remove(${removeList.length} snapshots): ${rmErr.message}`)
          }
          state.createdSnapshotPaths.length = 0
        }
      }

      const cleanPrimaryVaultOnce = async () => {
        await mutatePrimaryVaultSafely(
          supabase,
          (vault) => {
            const cleanPrimaryItems = (vault.work_items || []).filter((w) => !isRunArtifactItem(w))
            vault.work_items = mergeWorkItemsUnion(cleanPrimaryItems, realWorkItemsFromMerged)
            const cleanPrimaryBlocks = (vault.institutional_blocks || []).filter((b) => !isRunArtifactBlock(b))
            const mergedCleanBlocks = mergeBlocksById(cleanPrimaryBlocks, realBlocksFromMerged)
            vault.institutional_blocks = mergedCleanBlocks
            if (vault.monitor_meta) {
              vault.monitor_meta.institutional_blocks = mergedCleanBlocks
            }
            return vault
          },
          {
            verifyPersisted: (v) =>
              !(v.work_items || []).some((w) => isRunArtifactItem(w)) &&
              !(v.institutional_blocks || []).some((b) => isRunArtifactBlock(b)) &&
              !(v.monitor_meta?.institutional_blocks || []).some((b) => isRunArtifactBlock(b)),
          }
        )
      }

      // Delete polluted versioned snapshots BEFORE cleaning ops_vault_v2.json so a concurrent
      // heartbeat/ops-health write cannot resurrect synthetic blocks from an older snapshot,
      // then run one follow-up sweep in case a background write raced during the removal window.
      await removePollutedSnapshots()
      await cleanPrimaryVaultOnce()
      await removePollutedSnapshots()

      // 6e. Zero-Residue Verification across Supabase, Ops Vault, and 12/12 Telemetry
      if (state.orgId) {
        const { data: remOrg } = await supabase
          .from('organizations')
          .select('id')
          .eq('id', state.orgId)
          .maybeSingle()
        if (remOrg) cleanupErrors.push(`Residue: organization ${state.orgId} still exists`)

        const { data: remMem } = await supabase
          .from('organization_members')
          .select('user_id')
          .eq('organization_id', state.orgId)
        if (Array.isArray(remMem) && remMem.length > 0) {
          cleanupErrors.push(`Residue: ${remMem.length} organization_members row(s) still exist`)
        }
      }

      for (const uid of [state.proUserId, state.empUserId].filter(Boolean)) {
        const { data: remProf } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', uid)
          .maybeSingle()
        if (remProf) cleanupErrors.push(`Residue: profile ${uid} still exists`)
        const { data: remAuth } = await supabase.auth.admin.getUserById(uid)
        if (remAuth?.user) cleanupErrors.push(`Residue: auth user ${uid} still exists`)
      }

      let finalVault = await readFreshMergedVault(supabase)
      let leftoverItems = (finalVault.work_items || []).filter((w) => isRunArtifactItem(w))
      let leftoverBlocks = (finalVault.institutional_blocks || []).filter((b) => isRunArtifactBlock(b))
      if (leftoverItems.length > 0 || leftoverBlocks.length > 0) {
        await removePollutedSnapshots()
        await cleanPrimaryVaultOnce()
        await removePollutedSnapshots()
        await sleep(500)
        finalVault = await readFreshMergedVault(supabase)
        leftoverItems = (finalVault.work_items || []).filter((w) => isRunArtifactItem(w))
        leftoverBlocks = (finalVault.institutional_blocks || []).filter((b) => isRunArtifactBlock(b))
      }
      if (leftoverItems.length > 0) {
        cleanupErrors.push(`Residue: ${leftoverItems.length} synthetic work_items in Ops Vault`)
      }
      if (leftoverBlocks.length > 0) {
        cleanupErrors.push(`Residue: ${leftoverBlocks.length} synthetic institutional_blocks in Ops Vault`)
      }

      // Post-run 12/12 telemetry health confirmation (independent 25s timeout + 1x retry)
      const postHealth = await fetchOpsHealthStatus(baseUrl, opsSecretCandidates, {
        timeoutMs: 25000,
        retries: 1,
      })
      const postChecks = Array.isArray(postHealth?.checks) ? postHealth.checks : []
      const postNonHealthy = postChecks.filter((c) => c.status !== 'healthy')
      if (postChecks.length < 12 || postNonHealthy.length > 0) {
        cleanupErrors.push(
          `Post-run telemetry check degraded: ${postChecks.length - postNonHealthy.length}/${postChecks.length} healthy`
        )
      }

      if (cleanupErrors.length === 0) {
        const recoverySuffix =
          recoveredTeardownNotes.length > 0
            ? ` | Recovered (${recoveredTeardownNotes.length}): ${recoveredTeardownNotes.join('; ')}`
            : ''
        stepResults.push({
          step: 6,
          title: 'Atomic Teardown, Stripe Expiry & Zero-Residue Audit',
          status: 'PASS',
          ms: Date.now() - t0,
          detail: `Chromium closed | ${expiredCheckoutCount}/${state.stripeCheckoutSessions.size} Stripe Checkout expired | ${canceledIdentityCount}/${state.stripeIdentitySessions.size} Identity canceled | 0 DB/Vault residue | ${postChecks.length}/12 sensors healthy${recoverySuffix}`,
        })
      }
    } catch (teardownErr) {
      cleanupErrors.push(teardownErr?.message || String(teardownErr))
    }

    if (cleanupErrors.length > 0) {
      stepResults.push({
        step: 6,
        title: 'Atomic Teardown, Stripe Expiry & Zero-Residue Audit',
        status: 'FAIL',
        ms: Date.now() - t0,
        detail: cleanupErrors.join(' | '),
      })
      if (!fatalError) fatalError = new Error(cleanupErrors.join(' | '))
    }
  }

  const totalMs = Date.now() - scriptStartMs
  const finishedCentral = formatCentralTime(new Date())

  // Post-teardown Tab-1-safe System_Outage alerting & auto-resolution
  let alertNotice = ''
  if (fatalError) {
    if (noAlert) {
      alertNotice = 'Alerting skipped (--no-alert flag set).'
    } else {
      const failedSteps = stepResults.filter((r) => r.status === 'FAIL')
      const failedStepLabel =
        failedSteps.length > 0
          ? failedSteps.map((s) => `Step ${s.step}: ${s.title}`).join('; ')
          : 'Unhandled Execution Error'
      const errorMessage = fatalError?.message || String(fatalError)

      try {
        const { alertId, action } = await upsertDailyVerifierOutageAlert(supabase, {
          runId,
          target,
          baseUrl,
          failedStepLabel,
          errorMessage,
          centralTimestamp: finishedCentral,
        })
        const emailResult = await sendResendFailureAlert({
          runId,
          target,
          baseUrl,
          failedStepLabel,
          errorMessage,
          centralTimestamp: finishedCentral,
          alertId,
        })
        alertNotice = `System_Outage ${action} (${alertId}) | Resend alert: ${emailResult.sent ? 'sent to support@specialsauce.io' : emailResult.reason}`
      } catch (alertErr) {
        alertNotice = `Alert dispatch warning: ${alertErr?.message || String(alertErr)}`
      }
    }
  } else {
    try {
      const resolvedIds = await autoResolveDailyVerifierOutages(supabase, {
        runId,
        target,
        baseUrl,
        centralTimestamp: finishedCentral,
      })
      if (resolvedIds.length > 0) {
        alertNotice = `Auto-resolved prior Daily Workflow Verifier System_Outage item(s): ${resolvedIds.join(', ')}`
      }
    } catch (resolveErr) {
      alertNotice = `Auto-resolve warning: ${resolveErr?.message || String(resolveErr)}`
    }
  }

  console.log('\n--- DAILY VERIFICATION SUMMARY (America/Chicago) ---')
  console.log('Step | Status | Elapsed | Check')
  console.log('-----|--------|---------|-----------------------------------------------')
  for (const r of stepResults) {
    console.log(
      `  ${r.step}  |  ${r.status.padEnd(4)}  | ${String(r.ms + 'ms').padStart(7)} | ${r.title}`
    )
    console.log(`     |        |         | -> ${r.detail}`)
  }
  if (state.verifiedButtons.length > 0) {
    console.log('----------------------------------------------------------------------')
    console.log(`Verified Live Stripe Routes (${state.verifiedButtons.length}):`)
    for (const entry of state.verifiedButtons) {
      console.log(`  ✓ ${entry}`)
    }
  }
  console.log('----------------------------------------------------------------------')
  console.log(`Finished (CT): ${finishedCentral} | Total Elapsed: ${totalMs}ms`)
  if (alertNotice) {
    console.log(`Ops Alert    : ${alertNotice}`)
  }
  console.log(
    fatalError
      ? `RESULT: FAIL (${fatalError.message})`
      : 'RESULT: PASS (All 6/6 steps passed with zero residue)'
  )
  console.log('======================================================================')

  process.exit(fatalError ? 1 : 0)
}

main().catch((err) => {
  console.error('Unhandled verifier error:', err)
  process.exit(1)
})
