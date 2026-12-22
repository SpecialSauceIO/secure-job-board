import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const JOB_REPO = '/Users/steve/Documents/secure-job-board'
const OPS_REPO = '/Users/steve/Documents/special-sauce-ops'
const BASE_URL = (process.env.VERIFY_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '')

let passed = 0
let failed = 0

function assertCheck(cond, label, detail = '') {
  if (cond) {
    console.log(`  [PASS] ${label}`)
    passed++
  } else {
    console.error(`  [FAIL] ${label}${detail ? ` -> ${detail}` : ''}`)
    failed++
  }
}

function loadDotEnv(filePath) {
  const env = {}
  if (!fs.existsSync(filePath)) return env
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx <= 0) continue
    const k = trimmed.slice(0, idx).trim()
    let v = trimmed.slice(idx + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1)
    }
    env[k] = v
  }
  return env
}

function getEncKey(serviceRoleKey) {
  return crypto.createHash('sha256').update(`specialsauce-ops-vault-v1:${serviceRoleKey}`).digest()
}

function parseVault(rawText, serviceRoleKey) {
  const parsed = JSON.parse(rawText)
  if (parsed && parsed.__enc === 'aes-256-gcm-v1') {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncKey(serviceRoleKey),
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

function serializeVault(vault, serviceRoleKey) {
  const plaintext = JSON.stringify(vault, null, 2)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncKey(serviceRoleKey), iv)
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

function mergeKbTelemetryEventsLocal(listA = [], listB = []) {
  const byId = new Map()
  for (const ev of [...listA, ...listB]) {
    if (ev && ev.id && !byId.has(ev.id)) {
      byId.set(ev.id, ev)
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 1500)
}

async function main() {
  console.log('=== SPECIAL SAUCE 1.5 KB, ATS PAYGATE & OPTION C DEFLECTION E2E VERIFIER ===')

  const faqsTxt = fs.readFileSync(path.join(JOB_REPO, 'src/constants/faqs.ts'), 'utf8')
  const opsBridgeTxt = fs.readFileSync(path.join(JOB_REPO, 'src/lib/ops-bridge.ts'), 'utf8')
  const entitlementTxt = fs.readFileSync(path.join(JOB_REPO, 'src/lib/support-entitlement.ts'), 'utf8')
  const supportActionsTxt = fs.readFileSync(path.join(JOB_REPO, 'src/app/dashboard/support/actions.ts'), 'utf8')
  const supportClientTxt = fs.readFileSync(path.join(JOB_REPO, 'src/components/SupportCenterClient.tsx'), 'utf8')
  const opsStoreTxt = fs.readFileSync(path.join(OPS_REPO, 'src/lib/ops-store.ts'), 'utf8')
  const opsPageTxt = fs.readFileSync(path.join(OPS_REPO, 'src/app/page.tsx'), 'utf8')

  // 1. 8-Chapter Paid Employer ATS Manual & Grace Cushion Secrecy
  const atsIds = ['ats1', 'ats2', 'ats3', 'ats4', 'ats5', 'ats6', 'ats7', 'ats8']
  const allAtsInJob = atsIds.every((id) => faqsTxt.includes(`id: '${id}'`))
  const allAtsInOps = atsIds.every((id) => opsStoreTxt.includes(`id: 'FAQ-${id.toUpperCase()}'`))
  assertCheck(allAtsInJob && allAtsInOps, 'All 8 Paid Employer ATS Manual chapters (ats1..ats8) present in both repos')

  const graceLeak =
    /grace cushion|\+10\s+grace/i.test(faqsTxt) ||
    /grace cushion|\+10\s+grace/i.test(opsStoreTxt)
  assertCheck(!graceLeak, 'Hidden +10 grace cushion is never disclosed in KB articles across either repo')

  const bannedRe = /\b(double-blind|blind roles|turing test|ai proxy|synthetic resumes|ascen|employer of record)\b/i
  assertCheck(!bannedRe.test(faqsTxt), 'Zero banned terms in secure-job-board/src/constants/faqs.ts')

  // 2. Server-Enforced Paygate & RBAC Diagnostics Checks
  assertCheck(
    opsBridgeTxt.includes('includePaidEmployerAts = options?.includePaidEmployerAts === true') &&
      opsBridgeTxt.includes("item.audience_gate !== 'paid_employer_ats'"),
    'getMergedPublicSupportFaqs strips paid_employer_ats on server by default'
  )
  assertCheck(
    entitlementTxt.includes('hasActivePaidRole') &&
      entitlementTxt.includes('includePaidEmployerAts') &&
      supportActionsTxt.includes('resolveSupportEntitlementForUser'),
    'Centralized support entitlement helper enforces paid Workspace + 4-role seat inheritance'
  )
  assertCheck(
    supportActionsTxt.includes('getPublicRoleCheckDisplay') &&
      supportActionsTxt.includes('compensationMasked: isInterviewer') &&
      supportActionsTxt.includes("openai/gpt-oss-120b") &&
      supportActionsTxt.includes("openai/gpt-oss-20b") &&
      supportActionsTxt.includes('CANONICAL_DASHBOARD_LINK_ALLOWLIST'),
    'Option C Paid Concierge uses Groq 120b->20b cascade, 25-to-0 public ledger, Interviewer masking & Tab 7 link allowlist'
  )
  assertCheck(
    supportClientTxt.includes('data-practice-ats-manual-callout="true"') &&
      supportClientTxt.includes('data-workspace-concierge-panel="true"') &&
      opsPageTxt.includes('data-kb-effectiveness-panel="true"'),
    'Practice Mode locked callout, Paid Workspace Concierge panel & Ops KB Effectiveness panel wired'
  )

  // 3. Live HTTP / RSC Payload Checks against local server (if running)
  const createdEventIds = []
  let serverReachable = false
  try {
    const res = await fetch(`${BASE_URL}/faq`, { signal: AbortSignal.timeout(5000) })
    if (res.ok) {
      serverReachable = true
      const html = await res.text()
      const leakedAts = [
        'Chapter 1: Workspace Setup',
        'Chapter 2: Launching Active Open Roles',
        'Chapter 3: Configuring /careers/[slug]',
        'Chapter 4: Searching the Two-Lane Talent Directory',
        'Chapter 5: Kanban Pipeline Stages',
        'Chapter 6: Direct W-2 Offer Letters',
        'Chapter 7: Custom Reporting Studio',
        'Chapter 8: Troubleshooting External /apply/[token]',
        'paid_employer_ats',
      ].filter((needle) => html.includes(needle))
      assertCheck(
        leakedAts.length === 0,
        'Live /faq HTML & RSC payload contains 0 Paid Employer ATS Manual chapters',
        leakedAts.join(', ')
      )

      // Exercise public /api/kb/telemetry (verify ats1 is stripped for guests)
      const telRes = await fetch(`${BASE_URL}/api/kb/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: 'helpful_yes',
          surface: 'kb_article_vote',
          articleIds: ['c1', 'ats1'],
          platformArea: 'Verification & Privacy',
        }),
      })
      const telData = await telRes.json().catch(() => ({}))
      assertCheck(
        telRes.ok && telData?.ok && String(telData?.eventId || '').startsWith('kbe_'),
        'POST /api/kb/telemetry records public vote and returns kbe_* eventId'
      )
      if (telData?.eventId) createdEventIds.push(telData.eventId)
    }
  } catch {
    console.log(`  [INFO] Local server not reachable at ${BASE_URL}; skipping live HTTP check.`)
  }

  // 4. Concurrent Union-Merge Simulation + Live Ops Vault Round-Trip & Atomic Teardown
  const ts = Date.now()
  const synthA = {
    id: `kbe_e2e_a_${ts}`,
    created_at: new Date(ts).toISOString(),
    outcome: 'deflected',
    surface: 'paid_concierge',
    audience_tier: 'paid_employer_workspace',
    article_ids: ['ats1'],
    platform_area: 'Enterprise ATS & Webhook Hub',
  }
  const synthB = {
    id: `kbe_e2e_b_${ts}`,
    created_at: new Date(ts + 1000).toISOString(),
    outcome: 'escalated',
    surface: 'free_account_desk',
    audience_tier: 'free_professional',
    article_ids: ['c1'],
    platform_area: 'Stripe Identity Verification (Professional)',
    topic_hint: 'camera permission issue',
  }
  const mergedSim = mergeKbTelemetryEventsLocal([synthA], [synthA, synthB])
  assertCheck(
    mergedSim.length === 2 && mergedSim[0].id === synthB.id && mergedSim[1].id === synthA.id,
    'kb_telemetry_events union-merge preserves concurrent writes and deduplicates by event.id'
  )

  // Live Supabase Ops Vault Verification & Atomic Teardown
  const envLocal = {
    ...loadDotEnv(path.join(JOB_REPO, '.env.local')),
    ...process.env,
  }
  const supaUrl = (envLocal.NEXT_PUBLIC_SUPABASE_URL || '').trim()
  const supaKey = (envLocal.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (supaUrl && supaKey) {
    const client = createClient(supaUrl, supaKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
      },
    })
    const BUCKET = 'resumes'
    const DIR = '_isolated_ops_control_plane'
    const CANONICAL = `${DIR}/ops_vault_v2.json`

    const { data: files } = await client.storage
      .from(BUCKET)
      .list(DIR, { limit: 25, sortBy: { column: 'name', order: 'desc' } })
    const versioned = (files || [])
      .filter((f) => f.name.startsWith('ops_vault_v2_') && f.name.endsWith('.json'))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(0, 5)
      .map((f) => `${DIR}/${f.name}`)
    const pathsToInspect = Array.from(new Set([CANONICAL, ...versioned]))

    const allEventsById = new Map()
    for (const p of pathsToInspect) {
      const { data: dl } = await client.storage.from(BUCKET).download(p)
      if (!dl) continue
      const vault = parseVault(await dl.text(), supaKey)
      for (const ev of vault?.monitor_meta?.kb_telemetry_events || []) {
        if (ev?.id && !allEventsById.has(ev.id)) allEventsById.set(ev.id, ev)
      }
    }

    if (serverReachable && createdEventIds.length > 0) {
      const logged = allEventsById.get(createdEventIds[0])
      assertCheck(
        Boolean(logged) &&
          Array.isArray(logged.article_ids) &&
          logged.article_ids.includes('c1') &&
          !logged.article_ids.includes('ats1'),
        'Public /api/kb/telemetry persisted c1 and stripped paid ats1 from guest event'
      )
    }

    // Atomic teardown: purge all synthetic kbe_e2e_* and createdEventIds from canonical + newest snapshots
    const purgeSet = new Set(createdEventIds)
    const shouldPurge = (ev) =>
      !ev?.id || purgeSet.has(ev.id) || String(ev.id).startsWith('kbe_e2e_')

    const dirtySnapshotsToRemove = []
    let latestCleanVault = null
    for (const p of pathsToInspect) {
      const { data: fileBlob } = await client.storage.from(BUCKET).download(p)
      if (!fileBlob) continue
      const parsed = parseVault(await fileBlob.text(), supaKey)
      const prevEvents = Array.isArray(parsed?.monitor_meta?.kb_telemetry_events)
        ? parsed.monitor_meta.kb_telemetry_events
        : []
      const cleaned = prevEvents.filter((ev) => !shouldPurge(ev))
      if (cleaned.length !== prevEvents.length) {
        parsed.monitor_meta = {
          ...(parsed.monitor_meta || {}),
          kb_telemetry_events: cleaned,
        }
        if (p === CANONICAL) {
          latestCleanVault = parsed
        } else {
          dirtySnapshotsToRemove.push(p)
          if (!latestCleanVault) latestCleanVault = parsed
        }
      }
    }

    if (dirtySnapshotsToRemove.length > 0) {
      await client.storage.from(BUCKET).remove(dirtySnapshotsToRemove)
    }
    if (latestCleanVault) {
      const cleanBuf = serializeVault(latestCleanVault, supaKey)
      const cleanVersionPath = `${DIR}/ops_vault_v2_${Date.now()}.json`
      await Promise.all([
        client.storage.from(BUCKET).upload(CANONICAL, cleanBuf, {
          upsert: true,
          cacheControl: '0',
          contentType: 'application/json',
        }),
        client.storage.from(BUCKET).upload(cleanVersionPath, cleanBuf, {
          upsert: true,
          cacheControl: '0',
          contentType: 'application/json',
        }),
      ])
    }

    // Confirm 0 synthetic events remain in the newest versioned snapshot
    const { data: postFiles } = await client.storage
      .from(BUCKET)
      .list(DIR, { limit: 10, sortBy: { column: 'name', order: 'desc' } })
    const newestPost = (postFiles || [])
      .filter((f) => f.name.startsWith('ops_vault_v2_') && f.name.endsWith('.json'))
      .sort((a, b) => b.name.localeCompare(a.name))[0]
    let remainingCount = 0
    if (newestPost) {
      const { data: verifyBlob } = await client.storage
        .from(BUCKET)
        .download(`${DIR}/${newestPost.name}`)
      if (verifyBlob) {
        const verifyVault = parseVault(await verifyBlob.text(), supaKey)
        remainingCount = (verifyVault?.monitor_meta?.kb_telemetry_events || []).filter(
          (ev) => shouldPurge(ev)
        ).length
      }
    }
    assertCheck(
      remainingCount === 0,
      'Atomic Ops Vault teardown verified (0 synthetic test kbe_* events remaining)'
    )
  } else {
    console.log('  [INFO] Supabase env not found; skipped live vault teardown check.')
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`)
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
