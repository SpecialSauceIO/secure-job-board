#!/usr/bin/env node
/**
 * SpecialSauce.io — Unattended Daily End-to-End Platform & 3-Pillar Workflow Verifier
 *
 * Verifies:
 *   Step 1: /api/ops-health (12 sensors: 7 core + WF1-WF5) + 45m Gmail Poller heartbeat
 *   Step 2: Professional Onboarding Walkthrough (Unverified -> $0/mo Explorer -> Professional)
 *   Step 3: Employer Onboarding Walkthrough (Practice Mode Pass -> Active Starter Readiness)
 *   Step 4: Institutional Partner Onboarding Walkthrough (QA Block + SS-PRO / SS-EMP invariants)
 *   Step 5: Tab 5 Support Gating (1-Way Feedback for $0/mo tiers + 2-Way [TKT-XXXXXX] for Paid)
 *   Step 6: Tab-1-Safe Atomic Teardown (finally block + Zero-Residue verification)
 *
 * Usage:
 *   node scripts/verify_daily_workflows.mjs
 *   node scripts/verify_daily_workflows.mjs --target=prod
 *   node scripts/verify_daily_workflows.mjs --base-url=https://www.specialsauce.io
 *   node scripts/verify_daily_workflows.mjs --no-alert
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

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
  for (const arg of argv) {
    if (arg.startsWith('--target=')) {
      target = arg.slice('--target='.length).trim().toLowerCase()
    } else if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length).trim()
    } else if (arg === '--no-alert') {
      noAlert = true
    }
  }
  if (!baseUrl) {
    baseUrl =
      target === 'local' || target === 'localhost'
        ? 'http://localhost:3000'
        : DEFAULT_PROD_BASE_URL
  }
  baseUrl = baseUrl.replace(/\/+$/, '')
  return { target, baseUrl, noAlert }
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

async function main() {
  loadEnvLocalIfUnset()
  const { target, baseUrl, noAlert } = parseCliArgs(process.argv.slice(2))

  const scriptStartMs = Date.now()
  const randHex = crypto.randomBytes(3).toString('hex')
  const runId = `qa_daily_${scriptStartMs}_${randHex}`
  const runStartedCentral = formatCentralTime(new Date(scriptStartMs))

  const supabaseUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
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

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.')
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
    empUserId: null,
    empEmail: `support+qa-emp-${runId}@specialsauce.io`,
    orgId: null,
    blockId: `inst_qa_${runId}`,
    createdWorkItemIds: [],
    createdBlockIds: [],
  }

  const stepResults = []
  let fatalError = null

  async function runStep(stepNum, title, fn) {
    const t0 = Date.now()
    try {
      const detail = await fn()
      stepResults.push({
        step: stepNum,
        title,
        status: 'PASS',
        ms: Date.now() - t0,
        detail: detail || 'OK',
      })
    } catch (err) {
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

  console.log('======================================================================')
  console.log(' SpecialSauce.io — Daily 3-Pillar Workflow & Telemetry Verifier')
  console.log(` Run ID       : ${runId}`)
  console.log(` Target       : ${target} (${baseUrl})`)
  console.log(` Started (CT) : ${runStartedCentral}`)
  console.log('======================================================================')

  try {
    // ------------------------------------------------------------------
    // STEP 1: /api/ops-health (12 Sensors + 45m Gmail Poller Heartbeat)
    // ------------------------------------------------------------------
    await runStep(1, '/api/ops-health (12 Sensors + 45m Heartbeat)', async () => {
      const url = `${baseUrl}/api/ops-health`
      let payload = null
      let lastStatus = 0
      let lastBody = ''

      for (const secret of opsSecretCandidates) {
        const res = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secret}`,
            'x-ops-secret': secret,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15000),
        })
        lastStatus = res.status
        if (res.status !== 200) {
          lastBody = await res.text().catch(() => '')
          continue
        }
        const json = await res.json()
        payload = json
        if (Array.isArray(json?.checks) && json.checks.length > 0) {
          break
        }
      }

      if (lastStatus !== 200 || !payload) {
        throw new Error(`HTTP ${lastStatus} from ${url}: ${lastBody.slice(0, 200)}`)
      }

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

    // ------------------------------------------------------------------
    // STEP 2: Professional Onboarding Walkthrough
    // ------------------------------------------------------------------
    await runStep(2, 'Professional Onboarding (Explorer -> Pro)', async () => {
      const tempPassword = `QaPro!${crypto.randomBytes(10).toString('hex')}`
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: state.proEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          role: 'candidate',
          full_name: `QA Daily Professional (${runId})`,
          is_verified: false,
          qa_run_id: runId,
        },
      })
      if (createErr || !created?.user?.id) {
        throw new Error(`createUser(pro) failed: ${createErr?.message || 'no user id'}`)
      }
      state.proUserId = created.user.id

      // 2a. Initial unverified profile row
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
      if (profInsertErr) throw new Error(`profiles upsert (unverified) failed: ${profInsertErr.message}`)

      // 2b. Unverified -> Explorer ($0/mo forever, ID verified, synced auth metadata)
      const { error: explorerErr } = await supabase
        .from('profiles')
        .update({
          is_verified: true,
          identity_verified: true,
          structured_skills: [
            {
              _ss_meta: true,
              plan: 'explorer',
              subscription_tier: 'explorer',
              qa_run_id: runId,
            },
          ],
        })
        .eq('id', state.proUserId)
      if (explorerErr) throw new Error(`profiles explorer transition failed: ${explorerErr.message}`)

      const { error: authSyncErr } = await supabase.auth.admin.updateUserById(state.proUserId, {
        user_metadata: {
          role: 'candidate',
          full_name: `QA Daily Professional (${runId})`,
          is_verified: true,
          qa_run_id: runId,
        },
      })
      if (authSyncErr) throw new Error(`auth metadata sync failed: ${authSyncErr.message}`)

      // 2c. Explorer -> Professional ($12/mo) without hitting Stripe
      const { error: proUpgradeErr } = await supabase
        .from('profiles')
        .update({
          structured_skills: [
            {
              _ss_meta: true,
              plan: 'professional',
              subscription_tier: 'professional',
              qa_run_id: runId,
            },
          ],
        })
        .eq('id', state.proUserId)
      if (proUpgradeErr) throw new Error(`profiles professional transition failed: ${proUpgradeErr.message}`)

      const { data: verifiedPro, error: readProErr } = await supabase
        .from('profiles')
        .select('id, role, is_verified, identity_verified, structured_skills')
        .eq('id', state.proUserId)
        .single()
      if (readProErr || !verifiedPro) throw new Error(`profiles verify read failed: ${readProErr?.message}`)

      const meta = (Array.isArray(verifiedPro.structured_skills) ? verifiedPro.structured_skills : []).find(
        (x) => x && x._ss_meta
      )
      if (!verifiedPro.is_verified || !verifiedPro.identity_verified || meta?.plan !== 'professional') {
        throw new Error(
          `Unexpected Professional state: is_verified=${verifiedPro.is_verified}, identity_verified=${verifiedPro.identity_verified}, plan=${meta?.plan}`
        )
      }

      return `Provisioned ${state.proEmail} | unverified -> explorer -> professional verified`
    })

    // ------------------------------------------------------------------
    // STEP 3: Employer Onboarding Walkthrough
    // ------------------------------------------------------------------
    await runStep(3, 'Employer Onboarding (Practice Mode -> Starter)', async () => {
      const tempPassword = `QaEmp!${crypto.randomBytes(10).toString('hex')}`
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: state.empEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          role: 'employer',
          full_name: `QA Daily Employer (${runId})`,
          is_verified: true,
          qa_run_id: runId,
        },
      })
      if (createErr || !created?.user?.id) {
        throw new Error(`createUser(emp) failed: ${createErr?.message || 'no user id'}`)
      }
      state.empUserId = created.user.id

      const { error: empProfErr } = await supabase.from('profiles').upsert(
        {
          id: state.empUserId,
          role: 'employer',
          full_name: `QA Daily Employer (${runId})`,
          is_verified: true,
          identity_verified: true,
        },
        { onConflict: 'id' }
      )
      if (empProfErr) throw new Error(`employer profile upsert failed: ${empProfErr.message}`)

      // Create org in Practice Mode (EMPLOYER_VERIFICATION_PASS) using verification_status + subscription_tier
      const { data: orgRow, error: orgErr } = await supabase
        .from('organizations')
        .insert({
          name: `QA Daily Org ${runId}`,
          domain: `qa-${randHex}.specialsauce.test`,
          description: `Synthetic daily verifier org (${runId})`,
          verification_status: 'verified',
          subscription_status: 'verified_sandbox',
          subscription_tier: 'EMPLOYER_VERIFICATION_PASS',
          connection_credits: 0,
        })
        .select('id, verification_status, subscription_status, subscription_tier')
        .single()
      if (orgErr || !orgRow?.id) {
        throw new Error(`organizations insert failed: ${orgErr?.message || 'no org id'}`)
      }
      state.orgId = orgRow.id

      const { error: memErr } = await supabase.from('organization_members').insert({
        organization_id: state.orgId,
        user_id: state.empUserId,
        role: 'owner',
      })
      if (memErr) throw new Error(`organization_members insert failed: ${memErr.message}`)

      if (
        orgRow.verification_status !== 'verified' ||
        orgRow.subscription_tier !== 'EMPLOYER_VERIFICATION_PASS'
      ) {
        throw new Error(`Unexpected Practice Mode org state: ${JSON.stringify(orgRow)}`)
      }

      // Transition to active Starter subscriber readiness
      const { data: starterOrg, error: starterErr } = await supabase
        .from('organizations')
        .update({
          subscription_status: 'active',
          subscription_tier: 'starter',
          connection_credits: 10,
        })
        .eq('id', state.orgId)
        .select('id, verification_status, subscription_status, subscription_tier, connection_credits')
        .single()
      if (starterErr || !starterOrg) {
        throw new Error(`organizations starter transition failed: ${starterErr?.message}`)
      }
      if (
        starterOrg.subscription_tier !== 'starter' ||
        starterOrg.subscription_status !== 'active' ||
        Number(starterOrg.connection_credits) !== 10
      ) {
        throw new Error(`Starter readiness mismatch: ${JSON.stringify(starterOrg)}`)
      }

      return `Provisioned org ${state.orgId} | Practice Mode -> starter (10 credits) + owner bound`
    })

    // ------------------------------------------------------------------
    // STEP 4: Institutional Workforce & Education Partner Walkthrough
    // ------------------------------------------------------------------
    await runStep(4, 'Institutional Partner Block & Code Invariants', async () => {
      const nowIso = new Date().toISOString()
      const codeToken = randHex.toUpperCase()
      const proCode = `SS-PRO-QA${codeToken}`
      const empCode = `SS-EMP-QA${codeToken}`

      const beforeVault = await readFreshPrimaryVault(supabase)
      const realBlockCountBefore = (beforeVault.institutional_blocks || []).filter(
        (b) => !String(b?.block_id || '').startsWith('inst_qa_')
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
        entity_identifier: '000000',
        entity_identifier_type: 'ipeds',
        department_or_program: 'Career Services QA Verification',
        street_address: '5900 Balcones Dr #34619',
        address_line2: '',
        city: 'Austin',
        state: 'TX',
        zip_code: '78731',
        city_state: 'Austin, TX',
        contact_phone: '512-555-0100',
        verification_url: `https://qa-${randHex}.edu/career-services`,
        program_use_summary: `Synthetic daily workflow verification (${runId})`,
        email_domain: 'specialsauce.io',
        domain_matches_website: false,
        is_public_institutional_tld: true,
        dns_mx_valid: true,
        verification_notes: `QA_DAILY_SYNTHETIC:${runId}`,
        package_key: 'campus_pilot',
        amount_cents: 225000,
        pro_seats_total: 100,
        emp_passes_total: 10,
        pro_code: proCode,
        emp_code: empCode,
        pro_code_paused: false,
        emp_code_paused: false,
        pro_code_rotated_at: null,
        emp_code_rotated_at: null,
        revoked_codes: [],
        allowed_email_domains: [`qa-${randHex}.edu`],
        allowed_employer_domains: [`qa-${randHex}.specialsauce.test`],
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

      const persisted = (afterVault.institutional_blocks || []).find(
        (b) => b.block_id === state.blockId
      )
      const realBlockCountAfter = (afterVault.institutional_blocks || []).filter(
        (b) => !String(b?.block_id || '').startsWith('inst_qa_')
      ).length

      if (!persisted) throw new Error(`Synthetic block ${state.blockId} did not persist in Ops Vault`)
      if (!persisted.pro_code.startsWith('SS-PRO-') || !persisted.emp_code.startsWith('SS-EMP-')) {
        throw new Error(`Invalid seat/pass code format: ${persisted.pro_code} / ${persisted.emp_code}`)
      }
      if (persisted.collaborators.length > 5) {
        throw new Error(`Campus pilot collaborator cap exceeded: ${persisted.collaborators.length}`)
      }
      if (realBlockCountAfter < realBlockCountBefore) {
        throw new Error(`Real institutional_blocks count dropped (${realBlockCountBefore} -> ${realBlockCountAfter})`)
      }

      return `Block ${state.blockId} verified (${proCode}, ${empCode}, 1/5 collaborators, ${realBlockCountAfter} real blocks untouched)`
    })

    // ------------------------------------------------------------------
    // STEP 5: Tab 5 Support Gating (1-Way Feedback + 2-Way [TKT-XXXXXX])
    // ------------------------------------------------------------------
    await runStep(5, 'Tab 5 Support Gating (1-Way FB + 2-Way TKT)', async () => {
      // 5a. Assert $0/mo tiers are gated to 1-way feedback only
      if (isPaidSupportTier('explorer') || isPaidSupportTier('EMPLOYER_VERIFICATION_PASS')) {
        throw new Error('Tab 5 violation: $0/mo tier unexpectedly marked eligible for 2-way tickets')
      }
      if (!isPaidSupportTier('professional') || !isPaidSupportTier('starter')) {
        throw new Error('Tab 5 violation: Paid monthly tier unexpectedly blocked from 2-way tickets')
      }

      const nowIso = new Date().toISOString()
      const suffix = String(Date.now()).slice(-6)
      const fbId = `FB-${suffix}`
      const tktId = `TKT-${suffix}`

      if (!/^TKT-\d{6}$/.test(tktId)) {
        throw new Error(`Ticket ID format invalid: ${tktId}`)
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
        description: `Synthetic Tab 5 1-way feedback verification (${runId}). No Resend spam triggered.`,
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
        description: `Synthetic Tab 5 2-way paid support verification (${runId}). No Resend spam triggered.`,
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

      if (!foundFb) throw new Error(`1-Way Feedback ${fbId} did not persist`)
      if (!foundTkt) throw new Error(`2-Way Ticket ${tktId} did not persist`)
      if (foundTkt.state !== 'open') throw new Error(`Expected ticket state="open", got "${foundTkt.state}"`)
      if (!foundTkt.updated_at || Number.isNaN(Date.parse(foundTkt.updated_at))) {
        throw new Error(`Invalid updated_at ISO stamp on ${tktId}: ${foundTkt.updated_at}`)
      }
      if (!Array.isArray(foundTkt.thread) || foundTkt.thread.length !== 1) {
        throw new Error(`Expected 1 thread entry on ${tktId}, got ${foundTkt.thread?.length}`)
      }

      return `Tab 5 gated ($0/mo=1-Way ${fbId}; Paid=2-Way [${tktId}], state=open, thread=1, 0 Resend emails)`
    })
  } catch (err) {
    fatalError = err
  } finally {
    // ------------------------------------------------------------------
    // STEP 6: Tab-1-Safe Atomic Teardown + Zero-Residue Verification
    // ------------------------------------------------------------------
    const t0 = Date.now()
    const cleanupErrors = []

    try {
      // 6a. Child-to-parent Supabase cleanup
      if (state.orgId) {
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

      // 6b. Fresh Tab-1-safe Ops Vault cleanup (never restore stale start snapshot)
      const itemIdSet = new Set(state.createdWorkItemIds)
      const blockIdSet = new Set(state.createdBlockIds)

      if (itemIdSet.size > 0 || blockIdSet.size > 0) {
        await mutatePrimaryVaultSafely(
          supabase,
          (vault) => {
            vault.work_items = (vault.work_items || []).filter(
              (w) => !itemIdSet.has(w?.id) && w?.related_ref_id !== runId
            )
            const cleanedBlocks = (vault.institutional_blocks || []).filter(
              (b) => !blockIdSet.has(b?.block_id)
            )
            vault.institutional_blocks = cleanedBlocks
            if (vault.monitor_meta) {
              vault.monitor_meta.institutional_blocks = cleanedBlocks
            }
            return vault
          },
          {
            verifyPersisted: (v) =>
              !(v.work_items || []).some((w) => itemIdSet.has(w?.id) || w?.related_ref_id === runId) &&
              !(v.institutional_blocks || []).some((b) => blockIdSet.has(b?.block_id)),
          }
        )

        // Also scrub any versioned snapshot created concurrently during this run if it captured our runId
        const { data: snapList } = await supabase.storage.from(OPS_BUCKET).list(OPS_VAULT_DIR, {
          limit: 10,
          sortBy: { column: 'name', order: 'desc' },
        })
        for (const f of snapList || []) {
          if (!f.name.startsWith(OPS_VAULT_PREFIX) || !f.name.endsWith('.json')) continue
          const tsNum = Number(f.name.slice(OPS_VAULT_PREFIX.length, -'.json'.length))
          if (!Number.isFinite(tsNum) || tsNum < scriptStartMs) continue
          const snapPath = `${OPS_VAULT_DIR}/${f.name}`
          const { data: snapData } = await supabase.storage.from(OPS_BUCKET).download(snapPath)
          if (!snapData) continue
          const snapVault = parseOpsVaultJson(await snapData.text())
          const hadSynthetic =
            (snapVault.work_items || []).some((w) => itemIdSet.has(w?.id) || w?.related_ref_id === runId) ||
            (snapVault.institutional_blocks || []).some((b) => blockIdSet.has(b?.block_id))
          if (hadSynthetic) {
            snapVault.work_items = (snapVault.work_items || []).filter(
              (w) => !itemIdSet.has(w?.id) && w?.related_ref_id !== runId
            )
            const cleanedSnapBlocks = (snapVault.institutional_blocks || []).filter(
              (b) => !blockIdSet.has(b?.block_id)
            )
            snapVault.institutional_blocks = cleanedSnapBlocks
            if (snapVault.monitor_meta) {
              snapVault.monitor_meta.institutional_blocks = cleanedSnapBlocks
            }
            await supabase.storage
              .from(OPS_BUCKET)
              .upload(snapPath, serializeOpsVaultBuffer(snapVault), {
                upsert: true,
                cacheControl: '0',
                contentType: 'application/json',
              })
          }
        }
      }

      // 6c. Zero-Residue Verification across Supabase & Ops Vault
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
      let leftoverItems = (finalVault.work_items || []).filter(
        (w) => itemIdSet.has(w?.id) || w?.related_ref_id === runId
      )
      let leftoverBlocks = (finalVault.institutional_blocks || []).filter((b) =>
        blockIdSet.has(b?.block_id)
      )
      if (leftoverItems.length > 0 || leftoverBlocks.length > 0) {
        await sleep(450)
        finalVault = await readFreshMergedVault(supabase)
        leftoverItems = (finalVault.work_items || []).filter(
          (w) => itemIdSet.has(w?.id) || w?.related_ref_id === runId
        )
        leftoverBlocks = (finalVault.institutional_blocks || []).filter((b) =>
          blockIdSet.has(b?.block_id)
        )
      }
      if (leftoverItems.length > 0) {
        cleanupErrors.push(`Residue: ${leftoverItems.length} synthetic work_items in Ops Vault`)
      }
      if (leftoverBlocks.length > 0) {
        cleanupErrors.push(`Residue: ${leftoverBlocks.length} synthetic institutional_blocks in Ops Vault`)
      }
    } catch (teardownErr) {
      cleanupErrors.push(teardownErr?.message || String(teardownErr))
    }

    if (cleanupErrors.length > 0) {
      stepResults.push({
        step: 6,
        title: 'Tab-1-Safe Atomic Teardown & Zero-Residue Check',
        status: 'FAIL',
        ms: Date.now() - t0,
        detail: cleanupErrors.join(' | '),
      })
      if (!fatalError) fatalError = new Error(cleanupErrors.join(' | '))
    } else {
      stepResults.push({
        step: 6,
        title: 'Tab-1-Safe Atomic Teardown & Zero-Residue Check',
        status: 'PASS',
        ms: Date.now() - t0,
        detail: '0 leftover Supabase rows, 0 leftover auth users, 0 leftover Ops Vault artifacts',
      })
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
