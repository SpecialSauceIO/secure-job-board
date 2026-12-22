#!/usr/bin/env node
/**
 * SpecialSauce.io — Wave 3 Automated Playwright & API E2E Verification
 *
 * Verifies:
 *   1. Phase 1: Inherited 2-Way Workspace Support for active 4-role Employer ATS seats
 *      - Non-owner Hiring Manager seat on a paid Base Workspace loads /dashboard/support
 *      - Sees 2-Way Workspace Support badge & unlocked Ticket tab (even without personal ID verify)
 *      - Submits a ticket tagged with organization_id, organization_name, and seat_role in Ops Vault
 *   2. Phase 2: $0/mo Account Gating (Tab 5) + Structured Verification/Billing Blocker Intake
 *      - Explorer ($0/mo) user sees 1-Way Feedback gating & locked Ticket tab
 *      - Expands "Report a Verification or Billing Blocker", checks deflection acknowledgement,
 *        submits structured blocker report -> TKT-XXXXXX persisted in Ops Vault
 *   3. Phase 3: Logged-Out /apply/[token] Self-Help & Rate-Limited Blocker Intake
 *      - Collapsed by default -> expands 3 tips -> submits valid blocker report on Confidential role
 *      - Asserts HTTP 200 + TKT-XXXXXX + Ops Vault persistence + zero confidential org leak in response
 *      - Rapid duplicate hits HTTP 429 rate limit
 *      - Honeypot submission returns HTTP 200 silently without polluting Ops Vault
 *   4. Guaranteed `finally` teardown purges all ephemeral test tickets, snapshots, DB rows, and users.
 *
 * Usage:
 *   node scripts/verify_wave3_e2e.mjs --base-url=http://localhost:3015
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { chromium } from 'playwright'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')

const OPS_BUCKET = 'resumes'
const OPS_VAULT_DIR = '_isolated_ops_control_plane'
const OPS_VAULT_PATH = '_isolated_ops_control_plane/ops_vault_v2.json'
const OPS_VAULT_PREFIX = 'ops_vault_v2_'

function cleanEnvValue(val) {
  if (!val) return ''
  return String(val).trim().replace(/^["']+|["']+$/g, '').trim()
}

function loadEnvLocalIfUnset() {
  const envPath = path.join(REPO_ROOT, '.env.local')
  if (!fs.existsSync(envPath)) return
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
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

function parseBaseUrl(argv) {
  for (const arg of argv) {
    if (arg.startsWith('--base-url=')) {
      return arg.slice('--base-url='.length).trim().replace(/\/+$/, '')
    }
  }
  return 'http://localhost:3015'
}

function getOpsKey(serviceKey) {
  return crypto
    .createHash('sha256')
    .update(`specialsauce-ops-vault-v1:${serviceKey}`)
    .digest()
}

function parseOpsVaultJson(rawText, serviceKey) {
  const parsed = JSON.parse(rawText)
  if (parsed && typeof parsed === 'object' && parsed.__enc === 'aes-256-gcm-v1') {
    const key = getOpsKey(serviceKey)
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

function serializeOpsVaultBuffer(vault, serviceKey) {
  const plaintext = JSON.stringify(vault, null, 2)
  const key = getOpsKey(serviceKey)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ])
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

async function readOpsVault(sbAdmin, serviceKey) {
  const { data: fileList } = await sbAdmin.storage
    .from(OPS_BUCKET)
    .list(OPS_VAULT_DIR, { limit: 10, sortBy: { column: 'name', order: 'desc' } })

  const latestVersion = (fileList || [])
    .filter((f) => f.name.startsWith(OPS_VAULT_PREFIX) && f.name.endsWith('.json'))
    .sort((a, b) => b.name.localeCompare(a.name))[0]

  const targetPath = latestVersion
    ? `${OPS_VAULT_DIR}/${latestVersion.name}`
    : OPS_VAULT_PATH

  const { data, error } = await sbAdmin.storage
    .from(OPS_BUCKET)
    .download(targetPath)
  if (error || !data) {
    throw new Error(`Failed to download Ops Vault (${targetPath}): ${error?.message || 'empty'}`)
  }
  return parseOpsVaultJson(await data.text(), serviceKey)
}

async function purgeWave3TestTicketsFromVault(sbAdmin, serviceKey, { testTag, testEmails, createdTicketIds, runStartMs }) {
  const emailSet = new Set(testEmails.map((e) => e.toLowerCase()))
  const ticketIdSet = new Set(createdTicketIds.map((id) => String(id).toUpperCase()))

  const isTestItem = (w) => {
    if (!w) return false
    const id = String(w.id || '').toUpperCase()
    const subj = String(w.subject || '')
    const desc = String(w.description || '')
    const email = String(w.reporter_email || '').toLowerCase()
    return (
      ticketIdSet.has(id) ||
      subj.includes(testTag) ||
      desc.includes(testTag) ||
      emailSet.has(email)
    )
  }

  // Clean main ops_vault_v2.json
  const vault = await readOpsVault(sbAdmin, serviceKey)
  const beforeCount = (vault.work_items || []).length
  vault.work_items = (vault.work_items || []).filter((w) => !isTestItem(w))
  const removedMain = beforeCount - vault.work_items.length

  const payloadBuf = serializeOpsVaultBuffer(vault, serviceKey)
  await sbAdmin.storage.from(OPS_BUCKET).upload(OPS_VAULT_PATH, payloadBuf, {
    upsert: true,
    cacheControl: '0',
    contentType: 'application/json',
  })

  // Also remove any versioned snapshots created during this E2E run so loadMergedOpsVault cannot resurrect purged test items
  const { data: files } = await sbAdmin.storage
    .from(OPS_BUCKET)
    .list(OPS_VAULT_DIR, { limit: 100, sortBy: { column: 'name', order: 'desc' } })

  const toRemove = (files || [])
    .filter((f) => {
      if (!f.name.startsWith(OPS_VAULT_PREFIX) || !f.name.endsWith('.json')) return false
      const tsStr = f.name.slice(OPS_VAULT_PREFIX.length, -'.json'.length)
      const ts = Number(tsStr)
      return Number.isFinite(ts) && ts >= runStartMs - 2000
    })
    .map((f) => `${OPS_VAULT_DIR}/${f.name}`)

  if (toRemove.length > 0) {
    await sbAdmin.storage.from(OPS_BUCKET).remove(toRemove)
  }

  return { removedMain, removedSnapshots: toRemove.length }
}

async function createAuthenticatedContext(browser, { baseUrl, sbAdmin, sbUrl, sbAnonKey, email }) {
  const { data: linkData, error: linkErr } = await sbAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  })
  const tokenHash = linkData?.properties?.hashed_token
  if (linkErr || !tokenHash) {
    throw new Error(`Failed to generate magiclink for ${email}: ${linkErr?.message || 'missing token'}`)
  }

  const capturedCookies = []
  const ssrClient = createServerClient(sbUrl, sbAnonKey, {
    cookies: {
      getAll() {
        return []
      },
      setAll(cookiesToSet) {
        for (const c of cookiesToSet) capturedCookies.push(c)
      },
    },
  })

  const { error: otpErr } = await ssrClient.auth.verifyOtp({
    token_hash: tokenHash,
    type: 'magiclink',
  })
  if (otpErr) {
    throw new Error(`verifyOtp failed for ${email}: ${otpErr.message}`)
  }

  const parsedUrl = new URL(baseUrl)
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const pwCookies = capturedCookies
    .filter((c) => c?.name)
    .map((c) => ({
      name: c.name,
      value: String(c.value ?? ''),
      domain: parsedUrl.hostname,
      path: c.options?.path || '/',
      httpOnly: Boolean(c.options?.httpOnly),
      secure: parsedUrl.protocol === 'https:',
      sameSite: 'Lax',
    }))
  if (pwCookies.length > 0) {
    await context.addCookies(pwCookies)
  }
  return context
}

async function main() {
  loadEnvLocalIfUnset()
  const baseUrl = parseBaseUrl(process.argv.slice(2))
  const sbUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const sbAnonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const sbServiceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)

  assert.ok(sbUrl && sbAnonKey && sbServiceKey, 'Missing Supabase env vars in .env.local')

  const sbAdmin = createClient(sbUrl, sbServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const runId = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
  const runStartMs = Date.now()
  const testTag = `[E2E-WAVE3-${runId}]`
  const secretOrgName = `Wave3 Secret Corp ${runId}`
  const applyToken = `ss_inv_w3e2e_${runId.replace(/[^a-z0-9]/gi, '')}`

  const ownerEmail = `e2e-w3-owner-${runId}@e2ewave3.example.com`
  const hmEmail = `e2e-w3-hm-${runId}@e2ewave3.example.com`
  const explorerEmail = `e2e-w3-explorer-${runId}@example.com`
  const guestEmail = `e2e-w3-guest-${runId}@example.com`
  const honeypotEmail = `e2e-w3-bot-${runId}@example.com`

  const createdUserIds = []
  const createdTicketIds = []
  let createdOrgId = null
  let createdJobId = null
  let browser = null

  const results = []
  const pass = (label, detail = '') => {
    console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`)
    results.push({ ok: true, label })
  }

  try {
    console.log(`=== WAVE 3 E2E VERIFICATION (${baseUrl}) ===`)

    // 1. Seed ephemeral test accounts + paid Employer Workspace + Confidential Role
    const createTestUser = async ({ email, fullName, role, verified }) => {
      const { data, error } = await sbAdmin.auth.admin.createUser({
        email,
        password: `W3!${crypto.randomBytes(10).toString('hex')}`,
        email_confirm: true,
        user_metadata: { full_name: fullName, role, is_verified: verified },
      })
      if (error || !data?.user?.id) {
        throw new Error(`createUser failed for ${email}: ${error?.message}`)
      }
      const uid = data.user.id
      createdUserIds.push(uid)
      const { error: profErr } = await sbAdmin.from('profiles').upsert({
        id: uid,
        role,
        full_name: fullName,
        is_verified: verified,
        identity_verified: verified,
      })
      if (profErr) throw new Error(`profile upsert failed for ${email}: ${profErr.message}`)
      return uid
    }

    const ownerId = await createTestUser({
      email: ownerEmail,
      fullName: 'Wave3 Admin Owner',
      role: 'employer',
      verified: true,
    })
    const hmId = await createTestUser({
      email: hmEmail,
      fullName: 'Wave3 Hiring Manager',
      role: 'employer',
      verified: false, // Intentionally unverified personally to prove workspace inheritance!
    })
    const explorerId = await createTestUser({
      email: explorerEmail,
      fullName: 'Wave3 Explorer Pro',
      role: 'candidate',
      verified: true,
    })

    const seats = [
      {
        id: `seat-${hmId}`,
        email: hmEmail,
        name: 'Wave3 Hiring Manager',
        role: 'hiring_manager',
        atsRole: 'hiring_manager',
        status: 'active',
        addedAt: new Date().toISOString(),
      },
    ]
    const seatsB64 = Buffer.from(JSON.stringify(seats), 'utf8').toString('base64')
    const orgDesc = `Wave 3 E2E Workspace [TIER:employer_base] [SEATS:${seatsB64}]`

    const { data: orgRow, error: orgErr } = await sbAdmin
      .from('organizations')
      .insert({
        name: secretOrgName,
        domain: `e2ewave3-${runId}.example.com`,
        description: orgDesc,
        subscription_status: 'active',
        subscription_tier: 'employer_base',
        verification_status: 'verified',
      })
      .select('id')
      .single()
    if (orgErr || !orgRow?.id) {
      throw new Error(`Org insert failed: ${orgErr?.message}`)
    }
    createdOrgId = orgRow.id

    const { error: memErr } = await sbAdmin.from('organization_members').insert([
      { organization_id: createdOrgId, user_id: ownerId, role: 'owner' },
      { organization_id: createdOrgId, user_id: hmId, role: 'member' },
    ])
    if (memErr) throw new Error(`organization_members insert failed: ${memErr.message}`)

    const { data: jobRow, error: jobErr } = await sbAdmin
      .from('jobs')
      .insert({
        employer_id: ownerId,
        organization_id: createdOrgId,
        title: `Staff Platform Engineer ${runId}`,
        description: 'Confidential Wave 3 E2E role for apply portal blocker testing.',
        work_model: 'remote',
        location: 'United States',
        salary_min: 150000,
        salary_max: 185000,
        is_active: true,
        structured_requirements: [
          {
            _ss_job_meta: true,
            practice_draft: false,
            visibility_mode: 'confidential',
            base_checks_limit: 25,
            sponsored_used: 0,
            assigned_pack_checks: 0,
            bridge_gate_mode: 'credit_shield',
          },
          { skill: 'TypeScript', years: 5 },
        ],
      })
      .select('id')
      .single()
    if (jobErr || !jobRow?.id) {
      throw new Error(`Job insert failed: ${jobErr?.message}`)
    }
    createdJobId = jobRow.id

    browser = await chromium.launch({ headless: true })

    // ------------------------------------------------------------------
    // CHECK 1: Inherited 2-Way Workspace Support for Hiring Manager Seat
    // ------------------------------------------------------------------
    const hmCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: hmEmail,
    })
    const hmPage = await hmCtx.newPage()
    await hmPage.goto(`${baseUrl}/dashboard/support`, { waitUntil: 'networkidle' })

    const wsBadgeText = await hmPage
      .locator('[data-workspace-support-badge="true"]')
      .textContent()
    assert.ok(
      wsBadgeText &&
        wsBadgeText.includes('2-Way Human Support') &&
        wsBadgeText.includes(secretOrgName) &&
        wsBadgeText.includes('Hiring Manager'),
      `Expected inherited workspace support badge, got: ${wsBadgeText}`
    )
    pass('1a. Hiring Manager seat inherits 2-Way Workspace Support badge', wsBadgeText.trim())

    const ticketTabBtn = hmPage.getByRole('button', { name: /3\. Submit a Support Ticket/i })
    assert.equal(await ticketTabBtn.isDisabled(), false, 'Ticket tab should be unlocked for paid workspace Hiring Manager seat')
    await ticketTabBtn.click()

    await hmPage.locator('input[name="subject"]').fill(`${testTag} Hiring Manager Seat Ticket`)
    await hmPage
      .locator('textarea[name="message"]')
      .fill(`${testTag} Verifying inherited 2-way workspace support for Hiring Manager seat.`)
    await hmPage.getByRole('button', { name: /Submit Support Ticket/i }).click()

    await hmPage.waitForSelector('text=/Ticket submitted \\(Ref: TKT-\\d+\\)/i', { timeout: 20000 })
    const hmConfirmText = await hmPage.locator('text=/Ticket submitted \\(Ref: TKT-\\d+\\)/i').first().textContent()
    const hmTktMatch = String(hmConfirmText || '').match(/TKT-\d+/i)
    assert.ok(hmTktMatch, `Missing TKT ID in confirmation: ${hmConfirmText}`)
    const hmTicketId = hmTktMatch[0].toUpperCase()
    createdTicketIds.push(hmTicketId)

    const vaultAfterHm = await readOpsVault(sbAdmin, sbServiceKey)
    const hmVaultItem = (vaultAfterHm.work_items || []).find((w) => String(w.id).toUpperCase() === hmTicketId)
    assert.ok(hmVaultItem, `Expected ${hmTicketId} in Ops Vault`)
    assert.equal(hmVaultItem.state, 'open')
    assert.equal(hmVaultItem.organization_id, createdOrgId)
    assert.equal(hmVaultItem.seat_role, 'Hiring Manager')
    assert.ok(
      String(hmVaultItem.organization_context || '').includes(secretOrgName) &&
        String(hmVaultItem.organization_context || '').includes('Hiring Manager'),
      `Expected workspace + seat role in organization_context, got: ${hmVaultItem.organization_context}`
    )
    pass('1b. Hiring Manager ticket persisted with org + seat_role metadata', hmTicketId)
    await hmCtx.close()

    // ------------------------------------------------------------------
    // CHECK 2: Professional Tab 1 Clean KB + Unlocked Tab 3 Feedback & Blocker Intake
    // ------------------------------------------------------------------
    const expCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: explorerEmail,
    })
    const expPage = await expCtx.newPage()
    await expPage.goto(`${baseUrl}/dashboard/support`, { waitUntil: 'networkidle' })

    // Tab 1 (KB) must NOT be cluttered with feedback/blocker cards for Professionals
    assert.equal(await expPage.locator('[data-one-way-feedback-card="true"]').count(), 0, 'Tab 1 must not show 1-Way Feedback card for Professionals')
    assert.equal(await expPage.locator('[data-account-blocker-card="true"]').count(), 0, 'Tab 1 must not show Blocker card for Professionals')

    // Tab 3 must be unlocked, clickable, with zero lock icon and zero Paid Plan Only badge
    const expTab3 = expPage.locator('[data-support-tab-3="true"]')
    assert.equal(await expTab3.isDisabled(), false, 'Tab 3 must be unlocked and clickable for Professionals')
    const tab3Text = (await expTab3.textContent() || '').trim()
    assert.ok(tab3Text.includes('3. Feedback & Blocker Support'), `Expected "3. Feedback & Blocker Support", got "${tab3Text}"`)
    assert.ok(!tab3Text.includes('🔒') && !/paid plan only/i.test(tab3Text), `Tab 3 must not show lock icon or Paid Plan Only badge: "${tab3Text}"`)

    await expTab3.click()
    assert.equal(await expPage.locator('[data-one-way-feedback-card="true"]').isVisible(), true)
    assert.equal(await expPage.locator('[data-account-blocker-card="true"]').isVisible(), true)
    const feedbackCopy = (await expPage.locator('[data-one-way-feedback-card="true"]').innerText()) || ''
    assert.ok(
      !/included with active paid monthly plans/i.test(feedbackCopy),
      `Professional feedback card must not upsell paid monthly plans: ${feedbackCopy}`
    )
    pass('2a. Professional Tab 1 is clean KB & Tab 3 is unlocked Feedback & Blocker Support')

    await expPage.locator('[data-blocker-toggle-btn="true"]').click()
    await expPage.locator('[data-blocker-type-select="true"]').selectOption('plan_upgrade_checkout')
    assert.equal(
      await expPage.locator('[data-blocker-summary-input="true"]').isVisible(),
      false,
      'Blocker form should stay hidden until deflection checkbox is checked'
    )
    await expPage.locator('[data-blocker-deflection-checkbox="true"]').check()
    await expPage
      .locator('[data-blocker-summary-input="true"]')
      .fill(`${testTag} Checkout session refresh loop`)
    await expPage
      .locator('[data-blocker-detail-input="true"]')
      .fill(`${testTag} Clicked upgrade and Stripe checkout closed unexpectedly.`)
    await expPage.locator('[data-blocker-submit-btn="true"]').click()

    await expPage.waitForSelector('[data-blocker-ticket-confirmation="true"]', { timeout: 20000 })
    const expConfirm = await expPage.locator('[data-blocker-ticket-confirmation="true"]').textContent()
    const expTktMatch = String(expConfirm || '').match(/TKT-\d+/i)
    assert.ok(expTktMatch, `Expected TKT-XXXXXX in blocker confirmation, got: ${expConfirm}`)
    const expTicketId = expTktMatch[0].toUpperCase()
    createdTicketIds.push(expTicketId)

    const vaultAfterExp = await readOpsVault(sbAdmin, sbServiceKey)
    const expVaultItem = (vaultAfterExp.work_items || []).find((w) => String(w.id).toUpperCase() === expTicketId)
    assert.ok(expVaultItem, `Expected ${expTicketId} in Ops Vault`)
    assert.equal(expVaultItem.state, 'open')
    assert.ok(
      String(expVaultItem.subject || '').includes('[Account Blocker — Plan Upgrade or Checkout Issue]'),
      `Unexpected blocker subject: ${expVaultItem.subject}`
    )
    assert.ok(
      String(expVaultItem.account_tier || '').toUpperCase().includes('EXPLORER'),
      `Expected EXPLORER in account_tier, got: ${expVaultItem.account_tier}`
    )
    pass('2b. $0/mo Explorer structured blocker persisted as open TKT item', expTicketId)
    await expCtx.close()

    // ------------------------------------------------------------------
    // CHECK 3: Logged-Out /apply/[token] Self-Help, Privacy, Rate Limit & Honeypot
    // ------------------------------------------------------------------
    // Mint a real live front-door token for the confidential role via Admin Share & QR Kit
    const adminCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: ownerEmail,
    })
    const adminPage = await adminCtx.newPage()
    await adminPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle' })
    const roleCard = adminPage.locator(`[data-role-card-id="${createdJobId}"]`)
    await roleCard.waitFor({ state: 'visible', timeout: 15000 })
    await roleCard.getByRole('button', { name: /Share & QR Kit/i }).click()
    const applyUrlInput = adminPage.locator('[data-share-apply-url="true"]')
    await applyUrlInput.waitFor({ state: 'visible', timeout: 15000 })
    const mintedFullUrl = await applyUrlInput.inputValue()
    const tokenMatch = mintedFullUrl.match(/\/apply\/(ss_inv_[A-Za-z0-9_-]+)/)
    assert.ok(tokenMatch?.[1], `Could not extract ss_inv_ token from ${mintedFullUrl}`)
    const liveApplyToken = tokenMatch[1]
    await adminCtx.close()

    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const guestPage = await guestCtx.newPage()
    await guestPage.goto(`${baseUrl}/apply/${liveApplyToken}`, { waitUntil: 'networkidle' })

    const helpToggle = guestPage.locator('[data-apply-help-toggle="true"]')
    assert.equal(await helpToggle.isVisible(), true, 'Help drawer toggle should be visible')
    assert.equal(await helpToggle.getAttribute('aria-expanded'), 'false', 'Help drawer should be collapsed by default')
    await helpToggle.click()
    assert.equal(await helpToggle.getAttribute('aria-expanded'), 'true')
    await guestPage.locator('[data-apply-blocker-form-toggle="true"]').click()

    await guestPage.locator('[data-apply-blocker-name="true"]').fill('Wave3 Guest Applicant')
    await guestPage.locator('[data-apply-blocker-email="true"]').fill(guestEmail)
    await guestPage.locator('[data-apply-blocker-issue-type="true"]').selectOption('Resume PDF Upload')
    await guestPage
      .locator('[data-apply-blocker-details="true"]')
      .fill(`${testTag} PDF upload spinner stalls on mobile Safari.`)

    const [blockerResp] = await Promise.all([
      guestPage.waitForResponse(
        (r) => r.url().includes('/api/apply/blocker-report') && r.request().method() === 'POST'
      ),
      guestPage.locator('[data-apply-blocker-submit="true"]').click(),
    ])
    assert.equal(blockerResp.status(), 200, `Expected HTTP 200, got ${blockerResp.status()}`)
    const blockerJson = await blockerResp.json()
    assert.equal(blockerJson.ok, true)
    assert.match(String(blockerJson.ticketId || ''), /^TKT-\d+$/)
    assert.equal(
      JSON.stringify(blockerJson).includes(secretOrgName),
      false,
      'Confidential org name must NEVER leak in /api/apply/blocker-report response'
    )
    createdTicketIds.push(String(blockerJson.ticketId).toUpperCase())

    await guestPage.waitForSelector('[data-apply-blocker-confirmation="true"]', { timeout: 15000 })
    const guestConfirm = await guestPage.locator('[data-apply-blocker-confirmation="true"]').textContent()
    assert.ok(String(guestConfirm || '').includes(blockerJson.ticketId))

    const vaultAfterGuest = await readOpsVault(sbAdmin, sbServiceKey)
    const guestVaultItem = (vaultAfterGuest.work_items || []).find(
      (w) => String(w.id).toUpperCase() === String(blockerJson.ticketId).toUpperCase()
    )
    assert.ok(guestVaultItem, `Expected ${blockerJson.ticketId} in Ops Vault`)
    assert.equal(guestVaultItem.state, 'open')
    assert.ok(
      String(guestVaultItem.subject || '').includes('[Apply Portal Blocker — Resume PDF Upload]'),
      `Unexpected apply blocker subject: ${guestVaultItem.subject}`
    )
    pass('3a. Logged-out /apply/[token] blocker persisted with confidential privacy', blockerJson.ticketId)

    // Rapid duplicate rate-limit check -> HTTP 429
    const dupRes = await fetch(`${baseUrl}/api/apply/blocker-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: liveApplyToken,
        fullName: 'Wave3 Guest Applicant',
        email: guestEmail,
        issueType: 'Resume PDF Upload',
        details: `${testTag} Duplicate rapid spam attempt.`,
      }),
    })
    assert.equal(dupRes.status, 429, `Expected HTTP 429 for rapid duplicate, got ${dupRes.status}`)
    pass('3b. Rapid duplicate /api/apply/blocker-report rejected with HTTP 429')

    // Honeypot silent rejection -> HTTP 200 + zero Ops Vault pollution
    const hpRes = await fetch(`${baseUrl}/api/apply/blocker-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: liveApplyToken,
        fullName: 'Spam Bot',
        email: honeypotEmail,
        issueType: 'Other Technical Blocker',
        details: `${testTag} Automated bot spam payload.`,
        website: 'https://spam-bot.invalid',
      }),
    })
    assert.equal(hpRes.status, 200, `Expected HTTP 200 silent honeypot reject, got ${hpRes.status}`)
    const vaultAfterHp = await readOpsVault(sbAdmin, sbServiceKey)
    const hpFound = (vaultAfterHp.work_items || []).some(
      (w) => String(w.reporter_email || '').toLowerCase() === honeypotEmail.toLowerCase()
    )
    assert.equal(hpFound, false, 'Honeypot submission must NOT pollute Ops Vault')
    pass('3c. Honeypot submission silently rejected with zero Ops Vault pollution')

    await guestCtx.close()

    console.log(`\n[WAVE 3 E2E PASS] ${results.length}/${results.length} checks passed.`)
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }
    // Guaranteed cleanup of Ops Vault test tickets + snapshots + DB rows + users
    try {
      const purged = await purgeWave3TestTicketsFromVault(sbAdmin, sbServiceKey, {
        testTag,
        testEmails: [ownerEmail, hmEmail, explorerEmail, guestEmail, honeypotEmail],
        createdTicketIds,
        runStartMs,
      })
      console.log(
        `  [CLEANUP] Purged ${purged.removedMain} E2E ticket(s) from ops_vault_v2.json and ${purged.removedSnapshots} ephemeral snapshot(s).`
      )
    } catch (e) {
      console.error('  [CLEANUP WARN] Ops Vault purge failed:', e?.message || e)
    }

    if (createdJobId) {
      await sbAdmin.from('jobs').delete().eq('id', createdJobId)
    }
    if (createdOrgId) {
      await sbAdmin.from('organization_members').delete().eq('organization_id', createdOrgId)
      await sbAdmin.from('organizations').delete().eq('id', createdOrgId)
    }
    for (const uid of createdUserIds) {
      await sbAdmin.from('profiles').delete().eq('id', uid)
      await sbAdmin.auth.admin.deleteUser(uid).catch(() => {})
    }
    console.log('  [CLEANUP] Deleted ephemeral E2E job, org, seats, profiles, and auth users.')
  }
}

main().catch((err) => {
  console.error('\n[WAVE 3 E2E FAIL]', err)
  process.exit(1)
})
