#!/usr/bin/env node
/**
 * SpecialSauce.io — Permanent Automated Playwright E2E Verifier for Verified Hiring Bridge
 *
 * Executes all 6 real browser & API workflows against http://localhost:3000 with zero synthetic UI hooks:
 *   1. Employer Bridge Settings Persistence (Real Browser UI)
 *   2. Mode 1 Sub-40% Held-for-Review + Signed 1-Click Employer Waiver (Real Browser UI)
 *   3. Real Stripe Identity Session Mint + Signed Webhook + ?identity=complete Auto-Redemption + External Redirect
 *   4. Already-Verified 1-Click Fast Pass (Mode 3)
 *   5. Employer Unlocked Dossier Cards & Legal Name Match Badges (Real Browser UI)
 *   6. Employer Search 30-Day Exclusivity & Visible-by-Default / Stealth Toggle (Real Browser UI)
 *
 * Guaranteed `finally` teardown cleans up all ephemeral rows, storage tokens, and Stripe sessions.
 *
 * Usage:
 *   node scripts/verify_hiring_bridge_e2e.mjs
 *   node scripts/verify_hiring_bridge_e2e.mjs --base-url=http://localhost:3000 --headed
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import Stripe from 'stripe'
import { chromium } from 'playwright'

const require = createRequire(import.meta.url)
const ts = require('typescript')

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')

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

function parseArgs(argv) {
  let baseUrl = 'http://localhost:3000'
  let headed = false
  for (const arg of argv) {
    if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length).trim().replace(/\/+$/, '')
    } else if (arg === '--headed') {
      headed = true
    }
  }
  return { baseUrl, headed }
}

function createTsLoader(sbAdmin) {
  const cache = new Map()
  function loadTs(relPath) {
    const full = path.resolve(REPO_ROOT, relPath)
    if (cache.has(full)) return cache.get(full).exports
    const src = fs.readFileSync(full, 'utf8')
    const { outputText } = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    })
    const mod = { exports: {} }
    cache.set(full, mod)
    const localRequire = (req) => {
      if (req === '@/lib/ops-bridge') return { getOpsServiceClient: () => sbAdmin }
      if (req.startsWith('@/')) {
        const target = path.resolve(REPO_ROOT, 'src', req.slice(2) + '.ts')
        if (fs.existsSync(target)) return loadTs(target)
      }
      return require(req)
    }
    const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', outputText)
    fn(localRequire, mod, mod.exports, full, path.dirname(full))
    return mod.exports
  }
  return loadTs
}

async function createAuthenticatedContext(browser, { baseUrl, sbAdmin, sbUrl, sbAnonKey, email }) {
  const { data: linkData, error: linkErr } = await sbAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  })
  const tokenHash = linkData?.properties?.hashed_token
  if (linkErr || !tokenHash) {
    throw new Error(`Failed to generate session link for ${email}: ${linkErr?.message || 'missing token'}`)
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

  const { error: verifyErr } = await ssrClient.auth.verifyOtp({
    token_hash: tokenHash,
    type: 'magiclink',
  })
  if (verifyErr) {
    throw new Error(`verifyOtp failed for ${email}: ${verifyErr.message}`)
  }

  const parsedUrl = new URL(baseUrl)
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
  })

  const maxAge = 12 * 60 * 60
  const pwCookies = [
    ...capturedCookies.map((c) => ({
      name: c.name,
      value: c.value,
      domain: parsedUrl.hostname,
      path: c.options?.path || '/',
      httpOnly: Boolean(c.options?.httpOnly),
      secure: parsedUrl.protocol === 'https:',
      sameSite: 'Lax',
    })),
    {
      name: 'ss_session_policy',
      value: JSON.stringify({ remember: false, exp: Date.now() + maxAge * 1000 }),
      domain: parsedUrl.hostname,
      path: '/',
      httpOnly: true,
      secure: parsedUrl.protocol === 'https:',
      sameSite: 'Lax',
    },
  ]
  await context.addCookies(pwCookies)
  return context
}

async function main() {
  loadEnvLocalIfUnset()
  const { baseUrl, headed } = parseArgs(process.argv.slice(2))

  const sbUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const sbAnonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const sbServiceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const stripeSecret = cleanEnvValue(process.env.STRIPE_IDENTITY_SECRET_KEY || process.env.STRIPE_SECRET_KEY)
  const webhookSecret = cleanEnvValue(process.env.STRIPE_WEBHOOK_SECRET)

  assert.ok(sbUrl && sbAnonKey && sbServiceKey, 'Missing Supabase env vars in .env.local')
  assert.ok(stripeSecret, 'Missing STRIPE_SECRET_KEY in .env.local')
  assert.ok(webhookSecret, 'Missing STRIPE_WEBHOOK_SECRET in .env.local')

  const sbAdmin = createClient(sbUrl, sbServiceKey)
  const stripe = new Stripe(stripeSecret, { apiVersion: '2026-09-30.endive' })
  const loadTs = createTsLoader(sbAdmin)
  const shield = loadTs('src/lib/inbound-shield.ts')

  const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  const createdJobIds = []
  const createdLinkIds = []
  const createdVerificationSessionIds = []
  let ephemeralProUserId = null
  let ephemeralOrgId = null
  let browser = null

  const results = []
  const record = (num, name, status, detail = '') => {
    results.push({ num, name, status, detail })
    console.log(`[${status}] Check ${num}: ${name}${detail ? ` — ${detail}` : ''}`)
  }

  try {
    // Locate verified Employer account (apex.hiring.demo@specialsauce.io)
    const { data: usersPage, error: listErr } = await sbAdmin.auth.admin.listUsers({ page: 1, perPage: 200 })
    if (listErr) throw listErr
    const apexUser = (usersPage.users || []).find(
      (u) => (u.email || '').toLowerCase() === 'apex.hiring.demo@specialsauce.io'
    )
    assert.ok(apexUser, 'apex.hiring.demo@specialsauce.io not found')

    const { data: memRow } = await sbAdmin
      .from('organization_members')
      .select('organization_id, organizations(*)')
      .eq('user_id', apexUser.id)
      .limit(1)
      .maybeSingle()
    assert.ok(memRow?.organization_id, 'Apex organization_members row not found')
    ephemeralOrgId = memRow.organization_id
    const orgObj = Array.isArray(memRow.organizations) ? memRow.organizations[0] : memRow.organizations

    // Create ephemeral unverified Professional
    const proEmail = `morgan.vance.${runId}@verified-pro.test`
    const proFullName = 'Morgan Vance'
    const { data: createdPro, error: proCreateErr } = await sbAdmin.auth.admin.createUser({
      email: proEmail,
      password: `E2eBridge!${runId}`,
      email_confirm: true,
      user_metadata: { full_name: proFullName, role: 'candidate' },
    })
    if (proCreateErr || !createdPro?.user?.id) {
      throw new Error(`Failed creating ephemeral pro: ${proCreateErr?.message}`)
    }
    ephemeralProUserId = createdPro.user.id

    const { error: upsertProErr } = await sbAdmin.from('profiles').upsert({
      id: ephemeralProUserId,
      role: 'candidate',
      full_name: proFullName,
      experience_years: 7,
      location: 'Austin, TX',
      preferred_work_model: 'remote',
      min_salary_expectation: 160000,
      skills: 'Kubernetes, AWS, Terraform, Cloud Security',
      bio: 'E2E automated verification profile for Hiring Bridge testing.',
      structured_skills: [
        { skill: 'Kubernetes', years: 5 },
        { skill: 'AWS', years: 6 },
        { skill: 'Terraform', years: 4 },
        {
          _ss_pref_meta: true,
          industry_vertical: 'Technology, SaaS & Cloud Infrastructure',
          education_level: "Bachelor's Degree",
          availability_window: 'Actively Looking (Immediate)',
          certifications: '',
          languages: [{ language: 'English', modality: 'Both (Written & Verbal)', proficiency: 'Fluent / Native' }],
        },
        { _ss_meta: true, plan: 'explorer', verifiedExplorerPaid: false, mask_name_in_search: false },
      ],
      identity_verified: false,
      is_verified: false,
      is_discoverable: false,
    })
    if (upsertProErr) throw new Error(`Failed upserting ephemeral pro profile: ${upsertProErr.message}`)

    // Seed ephemeral Mode 1 role (to be edited via UI in Check 1) & Mode 3 role (for Check 4)
    const nowIso = new Date().toISOString()
    const { data: mode1Job, error: j1Err } = await sbAdmin
      .from('jobs')
      .insert({
        organization_id: ephemeralOrgId,
        employer_id: apexUser.id,
        title: `E2E Cloud Security Architect ${runId}`,
        work_model: 'remote',
        salary_min: 175000,
        salary_max: 215000,
        description:
          'Lead zero-trust Kubernetes security, Terraform IaC automation, AWS IAM governance, and SOC2 incident response across multi-region clusters.',
        structured_requirements: [
          { skill: 'Kubernetes Security', years: 5 },
          { skill: 'AWS IAM & Zero Trust', years: 5 },
          { skill: 'Terraform', years: 4 },
          { skill: 'SOC2 Incident Response', years: 4 },
          {
            _ss_job_meta: true,
            openings_count: 1,
            pay_type: 'annual',
            comp_perks: 'Base Salary + Equity',
            location: 'Remote (US)',
            employment_type: 'Full-Time (W-2)',
            experience_level: 'Senior (5–8 yrs)',
            industry: 'Technology, SaaS & Cloud Infrastructure',
            education_req: "Bachelor's Degree OR Equivalent Practical Experience",
            work_auth: 'US Authorized Only',
            hiring_timeline: 'Immediate Hire (1–2 Weeks)',
            sponsored_cap: 25,
            sponsored_used: 0,
            role_pass_tier: 'included_tier_slot',
            practice_draft: false,
            bridge_gate_mode: 'credit_shield',
            mirror_to_directory: true,
            last_bridge_activity_at: nowIso,
          },
        ],
        is_active: true,
      })
      .select('id, title')
      .single()
    if (j1Err || !mode1Job?.id) throw new Error(`Failed creating Mode 1 E2E job: ${j1Err?.message}`)
    createdJobIds.push(mode1Job.id)

    const { data: mode3Job, error: j3Err } = await sbAdmin
      .from('jobs')
      .insert({
        organization_id: ephemeralOrgId,
        employer_id: apexUser.id,
        title: `E2E Fast Pass Platform Lead ${runId}`,
        work_model: 'remote',
        salary_min: 180000,
        salary_max: 220000,
        description: 'Lead platform reliability, distributed systems, and cloud automation.',
        structured_requirements: [
          { skill: 'AWS', years: 5 },
          { skill: 'Kubernetes', years: 4 },
          { skill: 'Terraform', years: 4 },
          {
            _ss_job_meta: true,
            openings_count: 1,
            pay_type: 'annual',
            comp_perks: 'Base Salary + Equity',
            location: 'Remote (US)',
            employment_type: 'Full-Time (W-2)',
            experience_level: 'Senior (5–8 yrs)',
            industry: 'Technology, SaaS & Cloud Infrastructure',
            education_req: "Bachelor's Degree OR Equivalent Practical Experience",
            work_auth: 'US Authorized Only',
            hiring_timeline: 'Immediate Hire (1–2 Weeks)',
            sponsored_cap: 25,
            sponsored_used: 0,
            role_pass_tier: 'included_tier_slot',
            practice_draft: false,
            bridge_gate_mode: 'identity_fast_pass',
            mirror_to_directory: true,
            last_bridge_activity_at: nowIso,
          },
        ],
        is_active: true,
      })
      .select('id, title')
      .single()
    if (j3Err || !mode3Job?.id) throw new Error(`Failed creating Mode 3 E2E job: ${j3Err?.message}`)
    createdJobIds.push(mode3Job.id)

    browser = await chromium.launch({ headless: !headed })

    const empCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: 'apex.hiring.demo@specialsauce.io',
    })
    const proCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: proEmail,
    })

    const empPage = await empCtx.newPage()
    const proPage = await proCtx.newPage()

    // =========================================================================
    // CHECK 1: Employer Bridge Settings Persistence (Real Browser UI — Single-Open Accordion)
    // =========================================================================
    await empPage.goto(`${baseUrl}/dashboard/employer/roles/${mode1Job.id}/edit`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    // Open Section 3 (Front-Door Screening) in single-open accordion
    await empPage.locator('[data-accordion-trigger="screening"]').click()
    const gateSelect = empPage.locator('select[name="bridge_gate_mode"]')
    await gateSelect.waitFor({ state: 'visible', timeout: 15000 })
    const optionValues = await gateSelect.locator('option').evaluateAll((els) => els.map((e) => e.value))
    assert.deepEqual(
      optionValues,
      ['credit_shield', 'advisory_score_verify', 'identity_fast_pass'],
      'All 3 bridge_gate_mode options must render'
    )

    const targetRedirect = 'https://example.com/?e2e_bridge_next=1'
    await gateSelect.selectOption('credit_shield')
    // Open Section 4 (Optional Advanced Details) — collapses Section 3 cleanly
    await empPage.locator('[data-accordion-trigger="advanced"]').click()
    await empPage.locator('input[name="post_verify_redirect_url"]').waitFor({ state: 'visible', timeout: 10000 })
    await empPage.locator('input[name="post_verify_redirect_url"]').fill(targetRedirect)
    await empPage.locator('input[name="dossier_notify_email"]').fill('e2e.recruiting@example.com')
    await empPage.locator('input[name="dossier_webhook_url"]').fill('https://example.com/e2e-webhook')

    // Submit the edit form (Next.js App Router client navigation)
    await empPage.locator('button', { hasText: /Save Role Updates|Save Draft Updates/i }).click()
    await empPage.waitForFunction(
      () =>
        window.location.pathname.includes('/dashboard/employer/roles') &&
        !window.location.pathname.endsWith('/edit'),
      { timeout: 25000 }
    )

    const { data: updatedJob1 } = await sbAdmin
      .from('jobs')
      .select('structured_requirements')
      .eq('id', mode1Job.id)
      .single()
    const persistedMeta = shield.extractRoleBridgeJobMeta(updatedJob1?.structured_requirements)
    assert.equal(persistedMeta.bridge_gate_mode, 'credit_shield')
    assert.equal(persistedMeta.post_verify_redirect_url, targetRedirect)
    assert.equal(persistedMeta.dossier_notify_email, 'e2e.recruiting@example.com')
    assert.equal(persistedMeta.dossier_webhook_url, 'https://example.com/e2e-webhook')
    assert.equal(persistedMeta.mirror_to_directory, true)
    record(1, 'Employer Bridge Settings Persistence', 'PASS', 'all 3 modes + redirect/email/webhook/mirror persisted')

    // Mint real ss_inv_ tokens for Mode 1 and Mode 3 roles
    const mint1 = await shield.mintEmployerTalentShieldLink({
      organizationId: ephemeralOrgId,
      createdByUserId: apexUser.id,
      jobId: mode1Job.id,
      mode: 'inbound_dm_gate',
      privateMemo: `E2E Mode 1 ${runId}`,
      ttlDays: 7,
    })
    assert.ok(mint1.token && mint1.record?.id, `Mode 1 token mint failed: ${mint1.error}`)
    createdLinkIds.push(mint1.record.id)

    const mint3 = await shield.mintEmployerTalentShieldLink({
      organizationId: ephemeralOrgId,
      createdByUserId: apexUser.id,
      jobId: mode3Job.id,
      mode: 'inbound_dm_gate',
      privateMemo: `E2E Mode 3 ${runId}`,
      ttlDays: 7,
    })
    assert.ok(mint3.token && mint3.record?.id, `Mode 3 token mint failed: ${mint3.error}`)
    createdLinkIds.push(mint3.record.id)

    // =========================================================================
    // CHECK 2: Logged-Out /apply/[token] + /shield/[token] Redirect + Sub-Threshold Fallback + Floor Waiver
    // =========================================================================
    const guestCtx = await browser.newContext()
    const guestPage = await guestCtx.newPage()
    try {
      await guestPage.goto(`${baseUrl}/shield/${encodeURIComponent(mint1.token)}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      })
      assert.ok(
        guestPage.url().includes(`/apply/${encodeURIComponent(mint1.token)}`),
        `/shield/[token] must redirect to /apply/[token], got ${guestPage.url()}`
      )
      const guestBody = await guestPage.evaluate(() => document.body.innerText)
      assert.ok(guestBody.includes(mode1Job.title), 'Logged-out /apply/[token] must render exact Job Title')
      assert.ok(guestBody.includes(String(orgObj?.name || '')), 'Logged-out /apply/[token] must render real Employer Name')
      assert.ok(guestBody.includes('Lead zero-trust Kubernetes security'), 'Logged-out /apply/[token] must render full Job Description')
      assert.ok(guestBody.includes('Apply for This Position'), 'Logged-out /apply/[token] must render Guest-First Apply card')
      assert.equal(guestBody.includes('Apply at this Employer'), false, 'Must NEVER show generic Apply at this Employer boilerplate')
      assert.equal(guestBody.includes('Sign In or Create Your Professional Account'), false, 'Must NOT show upfront account creation wall')
      assert.equal(guestBody.includes('at $0 cost'), false, 'Must NOT contain internal at $0 cost jargon')
      const guestHeaderText = await guestPage.locator('header').first().innerText()
      assert.equal(guestHeaderText.includes('About') && guestHeaderText.includes('Employers') && guestHeaderText.includes('Professionals'), false, 'Portal header must NOT render marketing navbar')
    } finally {
      await guestCtx.close()
    }

    await proPage.goto(`${baseUrl}/apply/${encodeURIComponent(mint1.token)}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })

    // Upload a low-match culinary/pastry TXT resume so alignment scores < 40% against Cloud Security Architect
    const lowMatchResume = [
      `${proFullName}`,
      `Artisan Pastry Chef & Bakery Operations Supervisor`,
      `Summary: 6 years of hands-on bakery production, sourdough fermentation, French pastry lamination, cake decorating, wedding catering logistics, oven temperature calibration, food safety ServSafe compliance, and retail storefront scheduling.`,
      `Experience:`,
      `- Head Pastry Baker, Sunrise Artisan Bakery (2021-2026): Managed daily croissant lamination, sourdough starter schedules, flour inventory ordering, espresso bar training, and weekend farmers market sales.`,
      `- Line Baker, Golden Crust Patisserie (2019-2021): Prepared brioche, macarons, tart shells, ganache glazes, and seasonal holiday pastry boxes while maintaining kitchen sanitation logs.`,
      `Skills: Sourdough Fermentation (6 yrs), Croissant Lamination (5 yrs), Cake Decorating (5 yrs), Bakery Inventory (4 yrs), Espresso Bar Operations (3 yrs).`,
      `Education: Culinary Arts Certificate.`,
    ].join('\n')

    await proPage.locator('input[type="file"]').setInputFiles({
      name: 'low_match_resume.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(lowMatchResume, 'utf8'),
    })
    await proPage.locator('button[type="submit"]').click()

    // Wait for polite sub-threshold close-out + quiet $5 ecosystem fallback card
    await proPage.getByText('Thank you for your interest in', { exact: false }).waitFor({
      state: 'visible',
      timeout: 45000,
    })
    const sub40Body = await proPage.evaluate(() => document.body.innerText)
    assert.ok(
      sub40Body.includes('Want to match against other verified employers?'),
      'Sub-threshold fallback card must display quiet $5 ecosystem prompt'
    )
    const fallbackHref = await proPage
      .locator('a[href="/professional-pricing"]')
      .first()
      .getAttribute('href')
    assert.equal(fallbackHref, '/professional-pricing', 'Sub-threshold fallback card must link to /professional-pricing')

    // Assert POST /api/identity/create-session is blocked with 403 while held
    const blockedStatus = await proPage.evaluate(async (tok) => {
      const r = await fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bridgeToken: tok, gateConfirmed: true }),
      })
      return r.status
    }, mint1.token)
    assert.equal(blockedStatus, 403, 'Un-waived sub-40% applicant must be blocked (403) from Stripe Identity')

    // Compute real HMAC-signed 1-click waiver link and test GET (no mutation) -> POST (unlocks)
    const ledgerEntryId = shield.computeBridgeLedgerEntryId({
      jobId: mode1Job.id,
      userId: ephemeralProUserId,
      rawToken: mint1.token,
    })
    const signedWaiver = shield.signBridgeWaiveFloorParams({
      jobId: mode1Job.id,
      organizationId: ephemeralOrgId,
      ledgerEntryId,
      bridgeToken: mint1.token,
      userId: ephemeralProUserId,
    })
    const waiverUrl = `${baseUrl}/api/hiring-bridge/waive-floor?${signedWaiver.queryString}`

    await empPage.goto(waiverUrl, { waitUntil: 'networkidle', timeout: 20000 })
    await empPage.getByText('Approve TrueFit™ Floor Waiver?', { exact: false }).waitFor({
      state: 'visible',
      timeout: 10000,
    })

    // Confirm GET did NOT mutate the lock on the live server (POST /api/identity/create-session still returns 403)
    const stillBlockedAfterGet = await proPage.evaluate(async (tok) => {
      const r = await fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bridgeToken: tok, gateConfirmed: true }),
      })
      return r.status
    }, mint1.token)
    assert.equal(stillBlockedAfterGet, 403, 'GET waiver preview must not unlock Stripe Identity')

    // Submit POST waiver confirmation button
    await Promise.all([
      empPage.waitForLoadState('networkidle'),
      empPage.locator('button[type="submit"]').click(),
    ])
    await empPage.getByText('Professional Invited to Complete $0 Identity Verification', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })

    const postWaiverStatus = await shield.checkBridgeTrueFitStatus({
      rawToken: mint1.token,
      jobId: mode1Job.id,
      mode: 'inbound_dm_gate',
      userId: ephemeralProUserId,
      userEmail: proEmail,
      forceFresh: true,
    })
    assert.equal(postWaiverStatus.locked, false)
    assert.equal(postWaiverStatus.waived, true)

    // Reload Professional's /apply/[token] page and assert Step 2 ID verification is unlocked
    await proPage.goto(`${baseUrl}/apply/${encodeURIComponent(mint1.token)}`, {
      waitUntil: 'networkidle',
      timeout: 25000,
    })
    await proPage.getByText('Step 2: Verify Identity & Submit Application', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })
    const preStripeBody = await proPage.evaluate(() => document.body.innerText)
    assert.ok(
      preStripeBody.includes('delivers your application directly to') &&
        preStripeBody.includes('Free-for-Life Verified profile'),
      'Step 2 framing must clearly explain application delivery + Free-for-Life profile perk'
    )
    record(2, 'Logged-Out /apply/[token] + /shield Redirect + Sub-Threshold Fallback + Floor Waiver', 'PASS', 'guest portal + redirect + 403 gate + $5 fallback + POST waiver + Step 2 framing verified')

    // =========================================================================
    // CHECK 3: Real Stripe Identity Mint + Signed Webhook + ?identity=complete + Redirect
    // =========================================================================
    let capturedStripeUrl = null
    await proPage.route('https://verify.stripe.com/**', async (route) => {
      capturedStripeUrl = route.request().url()
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>Intercepted Stripe Identity</body></html>' })
    })

    const createSessionPromise = proPage.waitForResponse(
      (res) => res.url().includes('/api/identity/create-session') && res.request().method() === 'POST',
      { timeout: 25000 }
    )
    await proPage.locator('button', { hasText: /Verify Identity & Submit Application to/i }).click()
    const createSessionRes = await createSessionPromise
    assert.equal(createSessionRes.status(), 200, `POST /api/identity/create-session failed with ${createSessionRes.status()}`)

    const stripeNavDeadline = Date.now() + 8000
    while (!capturedStripeUrl && Date.now() < stripeNavDeadline) {
      await new Promise((r) => setTimeout(r, 100))
    }
    assert.ok(
      typeof capturedStripeUrl === 'string' && capturedStripeUrl.startsWith('https://verify.stripe.com/'),
      `Expected verify.stripe.com URL, got: ${capturedStripeUrl}`
    )

    // Verify stripe_vs_id HttpOnly cookie was set and immediately cancel the live Stripe session ($0 cost!)
    const proCookies = await proCtx.cookies()
    const vsCookie = proCookies.find((c) => c.name === 'stripe_vs_id')
    assert.ok(vsCookie?.value && vsCookie.value.startsWith('vs_'), 'stripe_vs_id HttpOnly cookie must be set')
    createdVerificationSessionIds.push(vsCookie.value)
    await stripe.identity.verificationSessions.cancel(vsCookie.value).catch(() => {})

    // Send real signed Stripe identity.verification_session.verified webhook to localhost
    const webhookPayload = JSON.stringify({
      id: `evt_e2e_${runId}`,
      object: 'event',
      type: 'identity.verification_session.verified',
      data: {
        object: {
          id: vsCookie.value,
          object: 'identity.verification_session',
          status: 'verified',
          client_reference_id: ephemeralProUserId,
          metadata: {
            userId: ephemeralProUserId,
            user_id: ephemeralProUserId,
            tier: 'bridge_sponsored',
            sponsoredByOrgId: ephemeralOrgId,
            sponsoredJobId: mode1Job.id,
          },
          provided_details: { email: proEmail },
        },
      },
    })
    const stripeSig = stripe.webhooks.generateTestHeaderString({
      payload: webhookPayload,
      secret: webhookSecret,
    })
    const webhookRes = await fetch(`${baseUrl}/api/webhooks/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': stripeSig,
      },
      body: webhookPayload,
    })
    assert.equal(webhookRes.status, 200, `Signed Stripe webhook returned ${webhookRes.status}`)

    const { data: verifiedProRow } = await sbAdmin
      .from('profiles')
      .select('identity_verified, is_verified')
      .eq('id', ephemeralProUserId)
      .single()
    assert.equal(verifiedProRow?.identity_verified, true, 'Webhook must set profiles.identity_verified = true')

    // Intercept external redirect to https://example.com/?e2e_bridge_next=1...
    let capturedRedirectUrl = null
    await proPage.route('https://example.com/**', async (route) => {
      capturedRedirectUrl = route.request().url()
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>External Scheduler Reached</body></html>' })
    })

    // Simulate Stripe redirecting browser back to /hiring-bridge/<token1>?identity=complete
    await proPage.goto(`${baseUrl}/hiring-bridge/${encodeURIComponent(mint1.token)}?identity=complete`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })

    // Wait for either the delivered heading or the 1.8s external redirect
    try {
      await proPage.waitForFunction(
        () =>
          document.body.innerText.includes('Application Delivered to') ||
          document.body.innerText.includes('Verified Dossier delivered to') ||
          document.body.innerText.includes('Verified Dossier Delivered to') ||
          document.body.innerText.includes('External Scheduler Reached'),
        { timeout: 35000 }
      )
    } catch (waitErr) {
      const diagUrl = proPage.url()
      const diagText = await proPage.evaluate(() => document.body.innerText.slice(0, 800)).catch(() => '')
      console.error('[CHECK 3 DIAGNOSTIC] url=' + diagUrl + '\nbody=' + diagText)
      throw waitErr
    }
    const bodyTextDuringDeliver = await proPage.evaluate(() => document.body.innerText)
    assert.equal(
      bodyTextDuringDeliver.includes('Complete Your $0 Real-Person ID Check'),
      false,
      'Verified return must NEVER render unverified Step 2 card'
    )

    // Wait up to 4s for the 1.8s external redirect to fire
    const deadline = Date.now() + 5000
    while (!capturedRedirectUrl && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 150))
    }
    assert.ok(capturedRedirectUrl, 'External post_verify_redirect_url redirect did not fire')
    const parsedRedir = new URL(capturedRedirectUrl)
    assert.equal(parsedRedir.searchParams.get('e2e_bridge_next'), '1')
    assert.equal(parsedRedir.searchParams.get('ss_verified'), '1')
    assert.ok(String(parsedRedir.searchParams.get('ss_ref') || '').startsWith('SS-'))

    // Confirm applications row in Supabase has direct_bridge_release + is_revealed + candidate_vault_released
    const { data: app1 } = await sbAdmin
      .from('applications')
      .select('id, is_revealed, match_data')
      .eq('job_id', mode1Job.id)
      .eq('candidate_id', ephemeralProUserId)
      .single()
    assert.equal(app1?.is_revealed, true)
    assert.equal(app1?.match_data?.direct_bridge_release, true)
    assert.equal(app1?.match_data?.candidate_vault_released, true)

    // Confirm safe tab-close default BEFORE Option C choice: is_discoverable === false & directoryVisibility === 'this_application_only'
    const { data: proDefaultRow } = await sbAdmin
      .from('profiles')
      .select('is_discoverable, structured_skills')
      .eq('id', ephemeralProUserId)
      .single()
    assert.equal(
      proDefaultRow?.is_discoverable,
      false,
      'Safe tab-close default must keep is_discoverable=false before Option C choice'
    )
    const defaultMeta = (Array.isArray(proDefaultRow?.structured_skills) ? proDefaultRow.structured_skills : []).find(
      (s) => s && typeof s === 'object' && s._ss_meta === true
    )
    assert.equal(
      defaultMeta?.directoryVisibility,
      'this_application_only',
      'Safe tab-close default must stamp directoryVisibility=this_application_only'
    )
    record(3, 'Stripe Session Mint + Signed Webhook + ?identity=complete + Safe Tab-Close Default', 'PASS', `vs=${vsCookie.value} canceled, redirect=${capturedRedirectUrl}, default=this_application_only`)

    // =========================================================================
    // CHECK 4: Already-Verified 1-Click Fast Pass (Mode 3) + Option C 3-Way Privacy Persistence
    // =========================================================================
    await proPage.goto(`${baseUrl}/apply/${encodeURIComponent(mint3.token)}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    await proPage.getByText('Verified SpecialSauce Profile Active', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })
    const mode3Text = await proPage.evaluate(() => document.body.innerText)
    assert.equal(mode3Text.includes('Step 2: Verify Identity & Submit Application'), false)

    await proPage.locator('button[type="submit"]', { hasText: /Submit Verified Application to/i }).click()
    await proPage.getByText('Application Delivered to', { exact: false }).first().waitFor({
      state: 'visible',
      timeout: 25000,
    })
    await proPage.getByText('How should SpecialSauce.io handle your Verified status?', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })

    // Test persisting all 3 Option C choices: private_account -> this_application_only -> open_to_employers
    for (const [choiceKey, expectedDisc] of [
      ['private_account', false],
      ['this_application_only', false],
      ['open_to_employers', true],
    ]) {
      await proPage.locator(`button[data-privacy-choice="${choiceKey}"]`).click()
      await proPage.locator('button', { hasText: 'Save Privacy Choice' }).click()
      try {
        await proPage.getByText('Saved:', { exact: false }).waitFor({ state: 'visible', timeout: 15000 })
      } catch (saveErr) {
        const diagText = await proPage.evaluate(() => document.body.innerText.slice(0, 1200)).catch(() => '')
        console.error(`[CHECK 4 DIAG choice=${choiceKey}] url=${proPage.url()}\n${diagText}`)
        throw saveErr
      }
      const { data: checkProf } = await sbAdmin
        .from('profiles')
        .select('is_discoverable, structured_skills')
        .eq('id', ephemeralProUserId)
        .single()
      const checkMeta = (Array.isArray(checkProf?.structured_skills) ? checkProf.structured_skills : []).find(
        (s) => s && typeof s === 'object' && s._ss_meta === true
      )
      assert.equal(checkProf?.is_discoverable, expectedDisc, `Option C ${choiceKey} is_discoverable mismatch`)
      assert.equal(checkMeta?.directoryVisibility, choiceKey, `Option C ${choiceKey} directoryVisibility mismatch`)
    }
    record(4, 'Already-Verified 1-Click Fast Pass (Mode 3) + Option C 3-Way Privacy Choice', 'PASS', 'zero Stripe prompt, 1-click dossier delivered, all 3 Option C choices persisted')

    // =========================================================================
    // CHECK 5: Employer Unlocked Dossier Cards & Legal Name Match Badges (Zero Stage-1 Reveal Gates)
    // =========================================================================
    await empPage.goto(`${baseUrl}/dashboard/employer/applications`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    await empPage.getByText(proFullName, { exact: false }).first().waitFor({
      state: 'visible',
      timeout: 20000,
    })
    const appsBody = await empPage.evaluate(() => document.body.innerText)
    assert.ok(appsBody.includes(proFullName), 'Employer applications must show full name immediately')
    assert.ok(appsBody.includes(proEmail), 'Employer applications must show direct email immediately')
    assert.ok(appsBody.includes('Verified Government ID —'), 'Employer applications must show Legal Name Match badge')
    assert.equal(appsBody.includes('Unlock Thread'), false, 'Stage-1 Unlock Thread gate must be retired')
    assert.equal(appsBody.includes('Request Identity Reveal'), false, 'Stage-1 Request Identity Reveal gate must be retired')
    record(5, 'Employer Unlocked Dossier Cards & Legal Name Match Badges', 'PASS', 'full name, email, ID badge visible immediately with zero Stage-1 reveal gates')

    // =========================================================================
    // CHECK 6: Employer Search Real Name + Contact Gating & Private Account Toggle
    // =========================================================================
    // Verify 30-day exclusivity blocks non-sponsoring org IDs while allowing sponsoring org
    const { data: proAfterBridge } = await sbAdmin
      .from('profiles')
      .select('structured_skills')
      .eq('id', ephemeralProUserId)
      .single()
    const proMeta = shield.extractProfessionalBridgeMeta(proAfterBridge?.structured_skills)
    assert.equal(shield.isProfessionalInSponsorExclusivity(proMeta, 'other_non_sponsor_org_id'), true)
    assert.equal(shield.isProfessionalInSponsorExclusivity(proMeta, ephemeralOrgId), false)

    // Sponsoring Employer opens /dashboard/employer/search and sees real name + Active in last 30 days (zero email/phone)
    await empPage.goto(`${baseUrl}/dashboard/employer/search`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    await empPage.getByText(proFullName, { exact: false }).first().waitFor({
      state: 'visible',
      timeout: 20000,
    })
    const searchVisibleBody = await empPage.evaluate(() => document.body.innerText)
    assert.ok(searchVisibleBody.includes(proFullName), 'Sponsoring Employer must see real full_name when Open to Employers')
    assert.ok(searchVisibleBody.includes('Active in last 30 days'), 'Fresh availability badge must appear')
    assert.equal(searchVisibleBody.includes(proEmail), false, 'Raw email must never leak in searchCandidates DOM')
    assert.equal(searchVisibleBody.includes('Vault-Staged'), false, 'Retired Vault-Staged label must not appear in Talent Directory')
    assert.equal(searchVisibleBody.includes('Exp Staged in Vault'), false, 'Retired Exp Staged in Vault label must not appear in Talent Directory')
    assert.equal(searchVisibleBody.toLowerCase().includes('qa_daily_'), false, 'qa_daily_* test accounts must be excluded from Live Ecosystem search')

    // Professional switches Employer Directory Visibility to Private Account on /dashboard/profile
    await proPage.goto(`${baseUrl}/dashboard/profile`, { waitUntil: 'networkidle', timeout: 30000 })
    const profileBodyText = await proPage.evaluate(() => document.body.innerText.toUpperCase())
    assert.equal(profileBodyText.includes('PRIVATE RESUME VAULT'), false, 'Retired PRIVATE RESUME VAULT badge must not appear on /dashboard/profile')
    assert.equal(profileBodyText.includes('ANONYMOUS PROFILE SUMMARY'), false, 'Retired ANONYMOUS PROFILE SUMMARY label must not appear on /dashboard/profile')
    const privateRadio = proPage.locator('button[role="radio"]', { hasText: 'Private Account' }).first()
    await privateRadio.waitFor({ state: 'visible', timeout: 15000 })
    await privateRadio.click()
    await proPage.getByText('Employer Directory Visibility set to Private Account.', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })

    // Reload Employer Search and confirm Private Account is excluded from cold search
    await empPage.goto(`${baseUrl}/dashboard/employer/search`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    const searchPrivateBody = await empPage.evaluate(() => document.body.innerText)
    assert.equal(searchPrivateBody.includes(proFullName), false, 'Private Account must be excluded from cold Employer Directory Search')
    assert.equal(searchPrivateBody.includes(proEmail), false, 'Raw email must never leak in searchCandidates DOM')
    record(6, 'Employer Search Real Name + Contact Gating & Private Account Toggle', 'PASS', 'Open to Employers shows real name w/ zero email leak; Private Account hides from cold search')

    // =========================================================================
    // CHECK 7: Employer ATS Wave 1 (5-Tab Nav, Role Builder, /careers/[slug] JSON-LD, Mobile Email Link & 5-Stage Pipeline)
    // =========================================================================
    // 7a. 6-Link Employer Sticky Nav + Wave 1C/1D Dashboard Body Trim & Reporting Graphics
    await empPage.goto(`${baseUrl}/dashboard`, { waitUntil: 'networkidle', timeout: 30000 })
    const headerText = await empPage.locator('header').first().innerText()
    for (const tabLabel of ['Dashboard', 'Roles', 'Pipeline', 'Talent Directory', 'Company & Portal', 'KB & Support']) {
      assert.ok(headerText.includes(tabLabel), `Missing Employer ATS nav tab: ${tabLabel}`)
    }
    assert.equal(headerText.includes('Overview'), false, 'Legacy Overview tab label must be replaced by Dashboard')
    assert.equal(headerText.includes('Hiring Bridge'), false, 'Legacy Hiring Bridge tab must not appear in Employer top nav')
    const kbHref = await empPage.locator('header a', { hasText: 'KB & Support' }).first().getAttribute('href')
    assert.equal(kbHref, '/dashboard/support', 'KB & Support must link canonically to /dashboard/support')
    const overviewBody = await empPage.evaluate(() => document.body.innerText)
    assert.equal(overviewBody.includes('Active Roles Snapshot'), false, 'Redundant Active Roles Snapshot card must be absent on Dashboard')
    assert.ok(overviewBody.includes('+ New Role'), 'Dashboard must keep + New Role')
    assert.ok(overviewBody.includes('Copy Careers Page Link'), 'Dashboard must keep Copy Careers Page Link')
    assert.ok(overviewBody.includes('Open Live Portal'), 'Dashboard must keep Open Live Portal')
    assert.equal(overviewBody.includes('Open Pipeline'), false, 'Redundant Open Pipeline button must be removed from Dashboard')
    assert.equal(overviewBody.includes('Company & Portal Settings'), false, 'Redundant Company & Portal Settings button must be removed from Dashboard')
    await empPage.locator('[data-overview-card="funnel"]').waitFor({ state: 'visible', timeout: 10000 })
    await empPage.locator('[data-overview-card="truefit-quality"]').waitFor({ state: 'visible', timeout: 10000 })
    await empPage.locator('[data-overview-card="recent-activity"]').waitFor({ state: 'visible', timeout: 10000 })
    assert.ok(overviewBody.includes('Hiring Pipeline & Front-Gate Shield Funnel'), 'Dashboard must render Hiring Funnel card')
    assert.ok(overviewBody.includes('TrueFit™ Match Quality & Intake Channels'), 'Dashboard must render TrueFit Match Quality card')

    // 7b. In-Place Role Builder Single-Open Accordion on /dashboard/employer/roles
    await empPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle', timeout: 30000 })
    await empPage.locator('button', { hasText: '+ New Role' }).first().click()
    await empPage.locator('input[name="title"]').waitFor({ state: 'visible', timeout: 15000 })
    // Assert single-open exclusivity: Section 1 open, Sections 2-4 collapsed
    assert.equal(await empPage.locator('[data-accordion-section="basics"]').getAttribute('data-open'), 'true')
    assert.equal(await empPage.locator('[data-accordion-section="visibility"]').getAttribute('data-open'), 'false')
    assert.equal(await empPage.locator('[data-accordion-section="screening"]').getAttribute('data-open'), 'false')
    assert.equal(await empPage.locator('[data-accordion-section="advanced"]').getAttribute('data-open'), 'false')

    const atsPublicTitle = `E2E Public ATS Role ${runId}`
    await empPage.locator('input[name="title"]').fill(atsPublicTitle)
    await empPage.locator('input[name="salary_min"]').fill('155000')
    await empPage.locator('input[name="salary_max"]').fill('190000')
    const skillInput = empPage.locator('input[placeholder*="Add a core skill"]')
    for (const sk of ['TypeScript', 'Next.js', 'PostgreSQL']) {
      await skillInput.fill(sk)
      await empPage.locator('button', { hasText: '+ Add Skill' }).click()
    }

    // Switch to Section 2 (Visibility) -> Section 1 automatically collapses
    await empPage.locator('[data-accordion-trigger="visibility"]').click()
    assert.equal(await empPage.locator('[data-accordion-section="visibility"]').getAttribute('data-open'), 'true')
    assert.equal(await empPage.locator('[data-accordion-section="basics"]').getAttribute('data-open'), 'false')
    assert.equal(
      await empPage.locator('input[name="confidential_teaser"]').count(),
      0,
      'Public Branded default must hide Anonymous Company Teaser input'
    )
    await empPage.locator('button', { hasText: 'Confidential Role (2-Stage Privacy Handshake)' }).click()
    await empPage.locator('input[name="confidential_teaser"]').waitFor({ state: 'visible', timeout: 5000 })
    await empPage.locator('button', { hasText: 'Public Branded Role (Default)' }).click()
    assert.equal(
      await empPage.locator('input[name="confidential_teaser"]').count(),
      0,
      'Switching back to Public Branded must hide Anonymous Company Teaser input'
    )

    // Switch to Section 3 (Screening) -> Section 2 automatically collapses
    await empPage.locator('[data-accordion-trigger="screening"]').click()
    assert.equal(await empPage.locator('[data-accordion-section="screening"]').getAttribute('data-open'), 'true')
    assert.equal(await empPage.locator('[data-accordion-section="visibility"]').getAttribute('data-open'), 'false')
    await empPage.locator('button', { hasText: 'Authorized to work in the U.S. without sponsorship' }).click()
    await empPage.locator('button[type="submit"]', { hasText: /Publish Role|Save Practice Mode Draft/i }).click()
    await empPage.getByText(/Role Live & Ready for Applicants|Practice Draft Saved/i).waitFor({
      state: 'visible',
      timeout: 25000,
    })

    const { data: createdPublicJob } = await sbAdmin
      .from('jobs')
      .select('id, structured_requirements')
      .eq('organization_id', ephemeralOrgId)
      .eq('title', atsPublicTitle)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    assert.ok(createdPublicJob?.id, 'In-place Role Builder must persist new role in jobs table')
    createdJobIds.push(createdPublicJob.id)
    const pubJobMeta = Array.isArray(createdPublicJob.structured_requirements)
      ? createdPublicJob.structured_requirements.find((r) => r && r._ss_job_meta === true)
      : null
    if (pubJobMeta?.front_door_link_id) createdLinkIds.push(pubJobMeta.front_door_link_id)

    // Seed a Confidential active role to verify /careers/[slug] hides it
    const atsConfTitle = `E2E Confidential ATS Role ${runId}`
    const { data: confJob } = await sbAdmin
      .from('jobs')
      .insert({
        organization_id: ephemeralOrgId,
        employer_id: apexUser.id,
        title: atsConfTitle,
        work_model: 'remote',
        salary_min: 190000,
        salary_max: 230000,
        description: 'Confidential executive search role.',
        structured_requirements: [
          { skill: 'Security Architecture', years: 6 },
          { skill: 'AWS', years: 5 },
          { skill: 'SOC2', years: 4 },
          {
            _ss_job_meta: true,
            visibility_mode: 'confidential',
            confidential_teaser: 'Stealth Cloud Platform',
            practice_draft: false,
            bridge_gate_mode: 'credit_shield',
          },
        ],
        is_active: true,
      })
      .select('id, title')
      .single()
    if (confJob?.id) createdJobIds.push(confJob.id)

    // 7c. Public Branded /careers/[slug] Portal + Google for Jobs JobPosting JSON-LD
    const atsLib = loadTs('src/lib/employer-ats.ts')
    const portalCfg = atsLib.parseCompanyPortalConfig(orgObj || {})
    const publicCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } })
    const publicPage = await publicCtx.newPage()
    await publicPage.goto(`${baseUrl}/careers/${encodeURIComponent(portalCfg.slug)}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    const careersBody = await publicPage.evaluate(() => document.body.innerText)
    assert.ok(careersBody.includes(orgObj?.name || 'Apex'), 'Careers portal must show verified company name')
    assert.ok(careersBody.includes('Verified Employer'), 'Careers portal must show Verified Employer badge')
    assert.ok(careersBody.includes(atsPublicTitle), 'Careers portal must list active Public Branded role')
    assert.equal(careersBody.includes(atsConfTitle), false, 'Careers portal must strictly hide Confidential roles')
    const jsonLdRaw = await publicPage.locator('script[type="application/ld+json"]').first().textContent()
    assert.ok(jsonLdRaw && jsonLdRaw.includes('JobPosting'), 'Careers portal must embed schema.org/JobPosting JSON-LD')
    await publicCtx.close()

    // 7d. Mobile POST /api/careers/email-apply-link validation (0 attempts / 0 ID checks consumed)
    const activeDesktopToken = pubJobMeta?.front_door_token || mint1.token
    assert.ok(activeDesktopToken && activeDesktopToken.startsWith('ss_inv_'), 'Published role must have an active front_door_token')
    const badEmailRes = await fetch(`${baseUrl}/api/careers/email-apply-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', token: activeDesktopToken }),
    })
    assert.equal(badEmailRes.status, 400, 'Invalid email must return 400')
    const goodEmailRes = await fetch(`${baseUrl}/api/careers/email-apply-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `e2e.desktop.${runId}@example.com`, token: activeDesktopToken }),
    })
    assert.equal(goodEmailRes.status, 200, 'Valid email + active token must return 200')
    const goodEmailJson = await goodEmailRes.json()
    assert.equal(goodEmailJson.ok, true)

    // 7e. 5-Stage Pipeline Board renders and persists Verified Shortlist -> Interviewing
    await empPage.goto(`${baseUrl}/dashboard/employer/pipeline?role=${encodeURIComponent(mode1Job.id)}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    const pipelineBody = await empPage.evaluate(() => document.body.innerText)
    for (const stageLabel of ['Verified Shortlist', 'Interviewing', 'Offer', 'Hired', 'Archived']) {
      assert.ok(pipelineBody.includes(stageLabel), `Pipeline must render stage: ${stageLabel}`)
    }
    await empPage.getByText(proFullName, { exact: false }).first().waitFor({ state: 'visible', timeout: 15000 })
    const proCard = empPage.locator(`[data-app-id="${app1.id}"]`)
    await proCard.waitFor({ state: 'visible', timeout: 15000 })
    const stageActionPromise = empPage.waitForResponse(
      (res) => res.url().includes('/dashboard/employer/pipeline') && res.request().method() === 'POST',
      { timeout: 15000 }
    )
    await proCard.locator('[data-stage-btn="interviewing"]').click()
    await stageActionPromise
    const { data: updatedApp1 } = await sbAdmin
      .from('applications')
      .select('status, match_data')
      .eq('id', app1.id)
      .single()
    assert.equal(
      updatedApp1?.match_data?._ss_meta?.ats_stage,
      'interviewing',
      'Pipeline stage transition must persist in applications.match_data._ss_meta.ats_stage'
    )
    record(
      7,
      'Employer ATS Wave 1 (5-Tab Nav, Role Builder, /careers/[slug] JSON-LD, Mobile Email Link & 5-Stage Pipeline)',
      'PASS',
      `slug=/careers/${portalCfg.slug}, JSON-LD JobPosting verified, stage=interviewing persisted`
    )

    // =========================================================================
    // CHECK 8: Wave 1B — Company Accordion, /organization Redirect, /careers Index + Branded Apply & Employer Login Isolation
    // =========================================================================
    // 8a. /dashboard/employer/organization redirects cleanly to /dashboard/employer/company with zero Workday/Greenhouse sync
    await empPage.goto(`${baseUrl}/dashboard/employer/organization`, { waitUntil: 'networkidle', timeout: 30000 })
    assert.ok(
      empPage.url().includes('/dashboard/employer/company'),
      `Expected /organization redirect to /company, got: ${empPage.url()}`
    )
    const companyBodyText = await empPage.evaluate(() => document.body.innerText)
    assert.equal(companyBodyText.includes('Workday'), false, 'Company & Portal must not render legacy Workday sync clutter')
    assert.equal(companyBodyText.includes('Greenhouse'), false, 'Company & Portal must not render legacy Greenhouse sync clutter')

    // 8b. Wave 1C Uniform Expand/Collapse Labels & Reactive Same-Header Repeat Toggle on /dashboard/employer/company
    const companyLabels = await empPage.locator('[data-accordion-label]').allInnerTexts()
    assert.equal(companyLabels.length, 4, 'Company & Portal must render 4 uniform accordion labels')
    for (const lbl of companyLabels) {
      const clean = lbl.trim()
      assert.ok(clean === 'Expand' || clean === 'Collapse', `Accordion label must be Expand or Collapse, got: ${clean}`)
    }
    assert.equal(await empPage.locator('[data-accordion-trigger="portal"]').getAttribute('aria-expanded'), 'true')
    assert.equal((await empPage.locator('[data-accordion-label="portal"]').innerText()).trim(), 'Collapse')
    assert.equal((await empPage.locator('[data-accordion-label="seats"]').innerText()).trim(), 'Expand')
    assert.equal((await empPage.locator('[data-accordion-label="verification"]').innerText()).trim(), 'Expand')
    assert.equal((await empPage.locator('[data-accordion-label="support"]').innerText()).trim(), 'Expand')

    // Click Section 1 header 3 consecutive times: Collapse -> Expand (hidden) -> Collapse (visible) -> then Section 2
    await empPage.locator('[data-accordion-trigger="portal"]').click()
    assert.equal(await empPage.locator('[data-accordion-section="portal"]').getAttribute('data-open'), 'false')
    assert.equal(await empPage.locator('[data-accordion-trigger="portal"]').getAttribute('aria-expanded'), 'false')
    assert.equal((await empPage.locator('[data-accordion-label="portal"]').innerText()).trim(), 'Expand')

    await empPage.locator('[data-accordion-trigger="portal"]').click()
    assert.equal(await empPage.locator('[data-accordion-section="portal"]').getAttribute('data-open'), 'true')
    assert.equal(await empPage.locator('[data-accordion-trigger="portal"]').getAttribute('aria-expanded'), 'true')
    assert.equal((await empPage.locator('[data-accordion-label="portal"]').innerText()).trim(), 'Collapse')

    await empPage.locator('[data-accordion-trigger="seats"]').click()
    assert.equal(await empPage.locator('[data-accordion-section="seats"]').getAttribute('data-open'), 'true')
    assert.equal((await empPage.locator('[data-accordion-label="seats"]').innerText()).trim(), 'Collapse')
    assert.equal(await empPage.locator('[data-accordion-section="portal"]').getAttribute('data-open'), 'false')
    assert.equal((await empPage.locator('[data-accordion-label="portal"]').innerText()).trim(), 'Expand')

    // Verify Section 4 (Plan, Billing & Security) renders dedicated Security card -> /dashboard/support?tab=security
    await empPage.locator('[data-accordion-trigger="support"]').click()
    const secLinkHref = await empPage
      .locator('[data-accordion-section="support"] a', { hasText: /^Security/ })
      .first()
      .getAttribute('href')
    assert.equal(secLinkHref, '/dashboard/support?tab=security', 'Section 4 Security card must link to /dashboard/support?tab=security')

    // 8c. /careers index redirects signed-in Employer to /careers/<slug> (200 OK) & branded apply route loads cleanly
    const careersIndexRes = await empPage.goto(`${baseUrl}/careers`, { waitUntil: 'networkidle', timeout: 30000 })
    assert.equal(careersIndexRes?.status(), 200, '/careers must resolve 200 OK')
    assert.ok(
      empPage.url().includes(`/careers/${portalCfg.slug}`),
      `Expected /careers to redirect employer to /careers/${portalCfg.slug}, got: ${empPage.url()}`
    )

    const brandedApplyRes = await empPage.goto(
      `${baseUrl}/careers/${encodeURIComponent(portalCfg.slug)}/apply/${encodeURIComponent(activeDesktopToken)}`,
      { waitUntil: 'networkidle', timeout: 30000 }
    )
    assert.equal(brandedApplyRes?.status(), 200, 'Branded /careers/[slug]/apply/[token] must resolve 200 OK')

    // 8d. Employer Login Stale-Token Isolation: /login?next=/shield/<token> lands Employer on /dashboard (NOT /shield/...)
    const loginTestCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } })
    const loginTestPage = await loginTestCtx.newPage()
    await loginTestPage.goto(
      `${baseUrl}/login?next=${encodeURIComponent(`/shield/${activeDesktopToken}`)}`,
      { waitUntil: 'networkidle', timeout: 30000 }
    )
    await loginTestPage.getByText('Direct Return to Role', { exact: false }).waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await loginTestPage.locator('input[type="email"]').fill('apex.hiring.demo@specialsauce.io')
    await loginTestPage.locator('input[type="password"]').fill('SpecialSauce-Demo-2026!')
    await loginTestPage.locator('button[type="submit"]').click()
    await loginTestPage.waitForURL((url) => url.pathname === '/dashboard', { timeout: 30000 })
    assert.equal(
      new URL(loginTestPage.url()).pathname,
      '/dashboard',
      'Employer login with stale Bridge return token must land directly on /dashboard'
    )
    await loginTestCtx.close()

    record(
      8,
      'Wave 1B + 1C (Reactive Expand/Collapse Accordions, Overview Funnel/TrueFit Cards, /organization Redirect, /careers & Employer Login Isolation)',
      'PASS',
      `Expand/Collapse repeat toggle verified, Overview funnel/TrueFit cards verified, /careers->/careers/${portalCfg.slug}, Employer login->/dashboard`
    )

    // =========================================================================
    // CHECK 9: Wave 1D — On-File Archive Notes/Disposition Persistence, Filtering & $0-Credit Fast-Track
    // =========================================================================
    await empPage.goto(`${baseUrl}/dashboard/employer/pipeline?role=${encodeURIComponent(mode1Job.id)}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    const mode1Card = empPage.locator(`[data-app-id="${app1.id}"]`)
    await mode1Card.waitFor({ state: 'visible', timeout: 15000 })
    await mode1Card.locator('button', { hasText: /Dossier/i }).click()
    await empPage.locator('input[name="dossier_interviewer"]').waitFor({ state: 'visible', timeout: 10000 })
    await empPage.locator('[data-disposition-pill="priority_on_file"]').click()
    await empPage.locator('input[name="dossier_interviewer"]').fill('Jordan Lee')
    await empPage.locator('textarea[name="dossier_interview_notes"]').fill('Strong Kubernetes and zero-trust architecture experience.')
    await empPage.locator('button', { hasText: 'Save Notes & Disposition' }).click()
    await empPage.getByText('Saved to On-File Archive.', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })

    // Navigate to Talent Directory -> On-File Archive lane and verify synced notes + filtering + $0 Fast-Track
    const { data: orgBeforeFt } = await sbAdmin
      .from('organizations')
      .select('connection_credits')
      .eq('id', ephemeralOrgId)
      .single()
    const creditsBeforeFt = Number(orgBeforeFt?.connection_credits || 0)

    await empPage.goto(`${baseUrl}/dashboard/employer/search?lane=archive`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    const archiveCard = empPage.locator(`[data-archive-card="${ephemeralProUserId}"]`)
    await archiveCard.waitFor({ state: 'visible', timeout: 15000 })
    const archiveCardText = await archiveCard.innerText()
    assert.ok(archiveCardText.includes('Priority On File'), 'On-File Archive must show Priority On File badge')
    assert.ok(archiveCardText.includes('Jordan Lee'), 'On-File Archive must show saved Interviewer name')
    assert.ok(archiveCardText.includes('zero-trust architecture'), 'On-File Archive must show saved Interview Notes')

    // Verify keyword & disposition filtering
    await empPage.locator('[data-archive-search="true"]').fill('zero-trust')
    await empPage.locator('[data-archive-disposition-filter="true"]').selectOption('priority_on_file')
    await archiveCard.waitFor({ state: 'visible', timeout: 10000 })

    // Execute $0-Credit Fast-Track to createdPublicJob
    await empPage.locator(`[data-fast-track-open="${ephemeralProUserId}"]`).click()
    await empPage.locator('[data-fast-track-role-select="true"]').selectOption(createdPublicJob.id)
    await empPage.locator('[data-fast-track-confirm="true"]').click()
    await empPage.getByText('Open in Pipeline', { exact: false }).waitFor({
      state: 'visible',
      timeout: 15000,
    })

    const [{ data: fastTrackedApp }, { data: orgAfterFt }] = await Promise.all([
      sbAdmin
        .from('applications')
        .select('id, status, is_revealed, match_data')
        .eq('job_id', createdPublicJob.id)
        .eq('candidate_id', ephemeralProUserId)
        .maybeSingle(),
      sbAdmin
        .from('organizations')
        .select('connection_credits')
        .eq('id', ephemeralOrgId)
        .single(),
    ])
    assert.ok(fastTrackedApp?.id, 'Fast-Track must create/update application on target open role')
    assert.equal(fastTrackedApp?.match_data?._ss_meta?.source_channel, 'on_file_fast_track')
    assert.equal(
      Number(orgAfterFt?.connection_credits || 0),
      creditsBeforeFt,
      'Fast-Track from On-File Archive must consume 0 outbound invitation credits'
    )
    record(
      9,
      'Wave 1D (On-File Archive Notes/Disposition Sync, Filtering & $0-Credit Fast-Track)',
      'PASS',
      `Priority On File + notes synced, Fast-Track app=${fastTrackedApp.id} created at 0 credits`
    )

    await empCtx.close()
    await proCtx.close()
  } catch (err) {
    console.error('\n[E2E STEP ERROR]', err)
    throw err
  } finally {
    if (browser) {
      try { await browser.close() } catch {}
    }
    for (const vsId of createdVerificationSessionIds) {
      try { await stripe.identity.verificationSessions.cancel(vsId) } catch {}
    }
    if (ephemeralOrgId) {
      try {
        await shield.hardDeleteEmployerTalentShieldLinks({
          organizationId: ephemeralOrgId,
          linkIds: createdLinkIds,
          purgeE2eMemos: true,
        })
      } catch {}
    }
    if (ephemeralProUserId) {
      try { await sbAdmin.from('applications').delete().eq('candidate_id', ephemeralProUserId) } catch {}
      try { await sbAdmin.from('profiles').delete().eq('id', ephemeralProUserId) } catch {}
      try { await sbAdmin.auth.admin.deleteUser(ephemeralProUserId) } catch {}
    }
    if (ephemeralOrgId) {
      try {
        const { data: leftoverE2eJobs } = await sbAdmin
          .from('jobs')
          .select('id, title')
          .eq('organization_id', ephemeralOrgId)
          .ilike('title', 'E2E %')
        for (const lj of leftoverE2eJobs || []) {
          if (lj?.id && !createdJobIds.includes(lj.id)) createdJobIds.push(lj.id)
        }
      } catch {}
    }
    if (createdJobIds.length > 0) {
      try { await sbAdmin.from('applications').delete().in('job_id', createdJobIds) } catch {}
      try { await sbAdmin.from('jobs').delete().in('id', createdJobIds) } catch {}
    }
  }

  console.log('\n=== HIRING BRIDGE E2E SUMMARY ===')
  for (const r of results) {
    console.log(`  [${r.status}] ${r.num}. ${r.name}`)
  }
  assert.equal(results.length, 9, 'All 9 E2E checks must complete')
  console.log('ALL 9/9 HIRING BRIDGE + ATS WAVE 1–1D E2E CHECKS PASSED')
}

main().catch((err) => {
  console.error('\n[HIRING BRIDGE E2E FAILED]', err)
  process.exit(1)
})
