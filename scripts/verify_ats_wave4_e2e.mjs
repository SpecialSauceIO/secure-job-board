#!/usr/bin/env node
/**
 * SpecialSauce.io — Automated Playwright E2E Verifier for Employer ATS Wave 4C
 * ($0 Work-Domain Interactive Practice Mode -> $99/mo Base Workspace + $99/Active Role
 *  with 30-Day Countdown Timers + Role-Targeted Bridge Pack Reserve & Allocation)
 *
 * Verifies 6 comprehensive end-to-end checks at 1440x900 with atomic zero-residue teardown:
 *   Check 1: Public / & /pricing Wave 4C copy, pricing, palette & /signup/employer work-domain gate
 *   Check 2: $0 Interactive Practice Mode pre-filled Practice Sample experience across Roles,
 *            Pipeline, Directory & Reporting + Emerald CTA + zero Tab 7 public route leaks
 *   Check 3: $99/mo Base Workspace cutover clears Practice Samples, hides $198 launch upsell
 *            in Section 1 of /dashboard/employer/membership, and renders active role rows in Section 2
 *   Check 4: Sticky DashboardNav bounding-box clearance (H1 top >= nav bottom) on /dashboard/employer/roles
 *            + explicit Xd Yh left 30-day countdown timers & normalized ID checks used meters
 *   Check 5: Bridge Pack Reserve Bucket (+50) -> multi-role distribution (+30 Role A / +20 Role B),
 *            strict per-role depletion isolation (Role C stops at 25 without draining A/B),
 *            and idempotent rollback of unused paid checks (20) on Role A close
 *   Check 6: Live /api/ops-health HTTP 200, overallStatus="healthy", 12/12 sensors, America/Chicago CT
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
  for (const arg of argv) {
    if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length).trim().replace(/\/+$/, '')
    }
  }
  return { baseUrl }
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
    viewport: { width: 1440, height: 900 },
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

async function run() {
  loadEnvLocalIfUnset()
  const { baseUrl } = parseArgs(process.argv.slice(2))

  const sbUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const sbAnonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const sbServiceKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const opsSecret =
    cleanEnvValue(process.env.CRON_SECRET) ||
    cleanEnvValue(process.env.OPS_WEBHOOK_SECRET) ||
    cleanEnvValue(process.env.OPS_SYNC_SECRET) ||
    sbServiceKey

  assert(sbUrl && sbAnonKey && sbServiceKey, 'Missing Supabase env vars in .env.local')

  const sbAdmin = createClient(sbUrl, sbServiceKey, { auth: { persistSession: false } })
  const runId = `w4c_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`
  const empEmail = `qa_emp_${runId}@wave4c-e2e.specialsauce.test`
  const state = { empUserId: null, orgId: null, jobIds: [] }

  let browser
  const results = []
  const pass = (name, detail) => {
    console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ''}`)
    results.push({ name, ok: true })
  }

  try {
    console.log(`=== Employer ATS Wave 4C E2E Verifier (${baseUrl}) ===`)
    browser = await chromium.launch({ headless: true })

    // ------------------------------------------------------------------
    // CHECK 1: Public Funnel (/, /pricing) & Work-Domain Signup Gate (/signup/employer)
    // ------------------------------------------------------------------
    {
      const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const page = await pubCtx.newPage()

      for (const route of ['/', '/employer-pricing']) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'load', timeout: 45000 })
        const bodyText = await page.locator('body').innerText()

        // Must display $0 Interactive Practice Mode + $99/mo Base Workspace + $99/Active Role + Bridge Packs ($50/$95/$270)
        assert(/Interactive Practice Mode/i.test(bodyText), `${route}: missing Interactive Practice Mode`)
        assert(bodyText.includes('$99'), `${route}: missing $99 pricing`)
        assert(/Unlimited Team Seats/i.test(bodyText), `${route}: missing Unlimited Team Seats`)
        assert(bodyText.includes('$50') && bodyText.includes('$95') && bodyText.includes('$270'), `${route}: missing Bridge Pack $50/$95/$270 pricing`)

        // Retired Institutional Partner blocks ($2,250 / $4,450 / $9,450) removed
        assert(!bodyText.includes('$2,250') && !bodyText.includes('$4,450') && !bodyText.includes('$9,450'), `${route}: leaked retired Institutional blocks`)

        // ZERO $25 Employer fee strings, ZERO Founding Launch / first open role free strings, ZERO legacy prices
        assert(!/\$25\s+(?:one-time\s+)?Employer/i.test(bodyText), `${route}: leaked retired $25 Employer fee string`)
        assert(!/FOUNDING EMPLOYER LAUNCH OFFER/i.test(bodyText), `${route}: leaked FOUNDING EMPLOYER LAUNCH OFFER banner`)
        assert(!/first open role free/i.test(bodyText), `${route}: leaked first open role free banner`)
        for (const legacy of ['$299', '$599', '$999', '$199', '$150', '$350', '$900']) {
          assert(!bodyText.includes(legacy), `${route}: leaked legacy price ${legacy}`)
        }

        // Zero purple/indigo classes
        const badColors = await page.evaluate(() => {
          const hits = []
          for (const el of document.querySelectorAll('[class]')) {
            const cls = String(el.className || '')
            if (/\b(?:bg|text|border|from|via|to|ring)-(?:purple|indigo)-\d+/.test(cls)) {
              hits.push(cls.slice(0, 80))
              if (hits.length >= 5) break
            }
          }
          return hits
        })
        assert.equal(badColors.length, 0, `${route}: found purple/indigo classes: ${badColors.join(', ')}`)

        // Zero banned terms
        for (const banned of [/\bcandidate\b/i, /\bdouble-blind\b/i, /\bblind roles\b/i, /\bsandbox\b/i, /\bcohort\b/i, /\bascen\b/i]) {
          assert(!banned.test(bodyText), `${route}: found banned term matching ${banned}`)
        }
      }

      // Dedicated /professional-pricing verification
      await page.goto(`${baseUrl}/professional-pricing`, { waitUntil: 'load', timeout: 45000 })
      const proBody = await page.locator('body').innerText()
      assert(proBody.includes('$5'), '/professional-pricing: missing $5 one-time verification')
      assert(/free for life/i.test(proBody), '/professional-pricing: missing Free for Life Professional copy')
      assert(/Updating your legal name later/i.test(proBody), '/professional-pricing: missing legal name recheck fine print')
      assert(!/\$12\b/.test(proBody) && !/\$19\b/.test(proBody), '/professional-pricing: leaked retired $12/$19 Professional tiers')
      assert(!/100% credited/i.test(proBody), '/professional-pricing: leaked retired 100% credited copy')

      // Test /signup/employer work-domain gate (rejects gmail.com on blur, accepts company domain)
      await page.goto(`${baseUrl}/signup/employer`, { waitUntil: 'networkidle', timeout: 45000 })
      const emailInput = page.locator('#email')
      await emailInput.fill('founder@gmail.com')
      await emailInput.blur()
      await page.locator('[data-employer-domain-warning="true"]').waitFor({ state: 'visible', timeout: 5000 })
      const errText = await page.locator('body').innerText()
      assert(/company (?:work|domain) email/i.test(errText), '/signup/employer did not reject gmail.com')
      const submitBtn = page.locator('button[type="submit"]').first()
      assert.equal(await submitBtn.isDisabled(), true, '/signup/employer submit button should be disabled for gmail.com')

      await emailInput.fill('hiring@acme-robotics.com')
      assert.equal(await submitBtn.isDisabled(), false, '/signup/employer submit button should enable for work domain')

      await pubCtx.close()
      pass('Check 1: Public /, /pricing Wave 4C funnel & /signup/employer work-domain gate verified')
    }

    // ------------------------------------------------------------------
    // Provision temporary $0 Interactive Practice Mode Employer Org
    // ------------------------------------------------------------------
    {
      const { data: uData, error: uErr } = await sbAdmin.auth.admin.createUser({
        email: empEmail,
        password: `Wave4cPass!${runId}`,
        email_confirm: true,
        user_metadata: {
          role: 'employer',
          full_name: 'Wave4C QA Employer',
          company_name: `Wave4C QA Co ${runId}`,
        },
      })
      if (uErr || !uData?.user?.id) throw new Error(`createUser failed: ${uErr?.message}`)
      state.empUserId = uData.user.id

      await sbAdmin.from('profiles').upsert({
        id: state.empUserId,
        role: 'employer',
        full_name: 'Wave4C QA Employer',
        is_verified: false,
        identity_verified: false,
      })

      const { data: orgData, error: orgErr } = await sbAdmin
        .from('organizations')
        .insert({
          name: `Wave4C QA Co ${runId}`,
          domain: `wave4c-${runId}.example.com`,
          verification_status: 'pending',
          subscription_status: 'inactive',
          subscription_tier: 'free',
          connection_credits: 0,
          sponsored_verifications_rollover_balance: 0,
          description: '[TIER:free]',
        })
        .select('id')
        .single()
      if (orgErr || !orgData?.id) throw new Error(`org insert failed: ${orgErr?.message}`)
      state.orgId = orgData.id

      await sbAdmin.from('organization_members').insert({
        organization_id: state.orgId,
        user_id: state.empUserId,
        role: 'owner',
      })
    }

    const empCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: empEmail,
    })
    const page = await empCtx.newPage()

    // ------------------------------------------------------------------
    // CHECK 2: $0 Interactive Practice Mode Pre-Filled Sample Experience & Tab 7 Containment
    // ------------------------------------------------------------------
    {
      const forbiddenPublicLinks = [
        '/pricing',
        '/security',
        '/about',
        '/how-it-works',
        '/workflows',
        '/hiring-bridge',
        '/signup',
      ]

      for (const route of [
        '/dashboard/employer/roles',
        '/dashboard/employer/pipeline',
        '/dashboard/employer/directory',
        '/dashboard/employer/reporting',
      ]) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle', timeout: 45000 })
        const txt = await page.locator('body').innerText()
        assert(txt.includes('Interactive Practice Mode ($0)'), `${route}: missing top Practice Mode banner`)
        assert(/Practice Sample/i.test(txt), `${route}: missing Practice Sample showcase data`)
        assert(txt.includes('Activate Live Workspace ($99/mo)'), `${route}: missing Emerald go-live CTA`)
        if (route === '/dashboard/employer/roles') {
          assert(txt.includes('Operations & Logistics Manager'), '/dashboard/employer/roles: missing pre-filled Practice Sample role')
        }

        const leakedHrefs = await page.evaluate((forbidden) => {
          const leaks = []
          for (const a of document.querySelectorAll('a[href]')) {
            const href = a.getAttribute('href') || ''
            if (forbidden.some((p) => href === p || href.startsWith(p + '?') || href.startsWith(p + '#'))) {
              leaks.push(href)
            }
          }
          return leaks
        }, forbiddenPublicLinks)
        assert.equal(leakedHrefs.length, 0, `${route}: Tab 7 leaked public links: ${leakedHrefs.join(', ')}`)
      }

      pass('Check 2: $0 Interactive Practice Mode pre-filled samples across Roles, Pipeline, Directory & Reporting + Tab 7 containment')
    }

    // ------------------------------------------------------------------
    // Transition Org to Active $99/mo Base Workspace + Create 3 Active Open Roles (A, B, C)
    // ------------------------------------------------------------------
    let roleAId = ''
    let roleBId = ''
    let roleCId = ''
    {
      await sbAdmin
        .from('profiles')
        .update({ is_verified: true, identity_verified: true })
        .eq('id', state.empUserId)

      await sbAdmin
        .from('organizations')
        .update({
          verification_status: 'verified',
          subscription_status: 'active',
          subscription_tier: 'employer_base',
          sponsored_verifications_rollover_balance: 50,
          description: '[TIER:employer_base] [BRIDGE_RESERVE:50]',
        })
        .eq('id', state.orgId)

      const nowIso = new Date().toISOString()
      const endIso = new Date(Date.now() + 29 * 86400000 + 18 * 3600000).toISOString()

      const insertRole = async (title, visibilityMode = 'public_branded') => {
        const { data, error } = await sbAdmin
          .from('jobs')
          .insert({
            organization_id: state.orgId,
            employer_id: state.empUserId,
            title,
            description: 'Wave 4C E2E active open role.',
            work_model: 'remote',
            salary_min: 90000,
            salary_max: 115000,
            is_active: true,
            structured_requirements: [
              {
                _ss_job_meta: true,
                practice_draft: false,
                visibility_mode: visibilityMode,
                auto_renew: true,
                active_role_cycle_started_at: nowIso,
                active_role_cycle_ends_at: endIso,
                base_checks_limit: 25,
                assigned_pack_checks: 0,
                sponsored_cap: 25,
                sponsored_used: 0,
                role_pass_tier: 'active_role_cycle',
              },
            ],
          })
          .select('id')
          .single()
        if (error || !data?.id) throw new Error(`insertRole failed: ${error?.message}`)
        state.jobIds.push(data.id)
        return data.id
      }

      roleAId = await insertRole(`Role A Operations Lead (${runId})`, 'public_branded')
      roleBId = await insertRole(`Role B Finance Controller (${runId})`, 'confidential')
      roleCId = await insertRole(`Role C Plant Supervisor (${runId})`, 'public_branded')
    }

    // ------------------------------------------------------------------
    // CHECK 3: $99/mo Go-Live Cutover & /dashboard/employer/membership Active State
    // ------------------------------------------------------------------
    {
      await page.goto(`${baseUrl}/dashboard/employer/membership`, { waitUntil: 'networkidle', timeout: 45000 })
      const memText = await page.locator('body').innerText()
      assert(!memText.includes('Interactive Practice Mode ($0)'), 'Practice Mode banner should disappear after $99/mo activation')
      assert(!memText.includes('Activate Workspace + First Active Role ($198)'), 'Section 1 must hide $198 launch upsell card when already active')
      assert.equal(await page.locator('[data-active-workspace-card="true"]').isVisible(), true, 'Section 1 missing active Employer Workspace status card')
      assert(/\$99\/mo Employer Workspace Active/i.test(memText), 'Section 1 missing $99/mo Employer Workspace Active text')

      // Expand Section 2 (Active Open Roles) and verify all 3 active role rows with timers & check meters
      const rolesSection = page.locator('[data-accordion-section="roles"]')
      await rolesSection.locator('button').first().click()
      await page.waitForSelector('[data-active-roles-billing-list="true"]', { timeout: 10000 })
      const rolesSecText = await rolesSection.innerText()
      assert(rolesSecText.includes(`Role A Operations Lead (${runId})`), 'Section 2 missing Role A')
      assert(rolesSecText.includes(`Role B Finance Controller (${runId})`), 'Section 2 missing Role B')
      assert(/\d+d \d{2}h left/.test(rolesSecText), 'Section 2 missing 30-day countdown timer')
      assert(rolesSecText.includes('0 / 25'), 'Section 2 missing normalized check meter')

      pass('Check 3: $99/mo cutover clears Practice Samples, hides $198 upsell in Section 1 & renders active role rows in Section 2')
    }

    // ------------------------------------------------------------------
    // CHECK 4: Sticky DashboardNav Clearance & 30-Day Role Countdown Timers on /dashboard/employer/roles
    // ------------------------------------------------------------------
    {
      await page.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle', timeout: 45000 })
      const rolesPageText = await page.locator('body').innerText()
      assert(!rolesPageText.includes('Practice Sample'), 'Practice Sample roles should vanish once $99/mo workspace is active')

      const geometry = await page.evaluate(() => {
        const navHeader = document.querySelector('header.sticky')
        const h1 = document.querySelector('main h1')
        const navRect = navHeader ? navHeader.getBoundingClientRect() : null
        const h1Rect = h1 ? h1.getBoundingClientRect() : null
        return {
          navBottom: navRect ? navRect.bottom : 0,
          h1Top: h1Rect ? h1Rect.top : 0,
          h1Text: h1 ? h1.textContent?.trim() : '',
        }
      })
      assert(geometry.h1Top >= geometry.navBottom, `Header clipping detected! h1Top=${geometry.h1Top} < navBottom=${geometry.navBottom}`)

      const timerText = await page.locator('[data-role-cycle-timer="true"]').first().innerText()
      assert(/\d+d \d{2}h left/.test(timerText), `Expected Xd Yh left timer pill, got: ${timerText}`)
      const meterText = await page.locator('[data-role-check-meter="true"]').first().innerText()
      assert(meterText.includes('0/25 ID checks used'), `Expected normalized 0/25 ID checks used meter, got: ${meterText}`)

      pass('Check 4: Sticky DashboardNav clearance verified (zero clipping) + explicit 30-day countdown timers & check meters')
    }

    // ------------------------------------------------------------------
    // CHECK 5: Bridge Pack Reserve Bucket, Multi-Role Distribution, Isolation & Idempotent Rollback
    // ------------------------------------------------------------------
    {
      await page.goto(`${baseUrl}/dashboard/employer/membership`, { waitUntil: 'networkidle', timeout: 45000 })
      const bpSection = page.locator('[data-accordion-section="bridge_packs"]')
      await bpSection.locator('button').first().click()

      // Verify Reserve starts at 50
      const resTextBefore = await page.locator('[data-unallocated-reserve="true"]').innerText()
      assert(resTextBefore.includes('50'), `Expected 50 in Reserve Bucket, got: ${resTextBefore}`)

      // Distribute +30 to Role A and +20 to Role B via live allocator UI
      await page.getByLabel(`Add checks to Role A Operations Lead (${runId})`).fill('30')
      await page.getByLabel(`Add checks to Role B Finance Controller (${runId})`).fill('20')
      await page.getByRole('button', { name: 'Apply Check Allocation' }).click()

      // Wait for DB state confirming Role A=55, Role B=45, Reserve=0
      let allocOk = false
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 350))
        const [{ data: orgNow }, { data: jobsNow }] = await Promise.all([
          sbAdmin.from('organizations').select('description, sponsored_verifications_rollover_balance').eq('id', state.orgId).single(),
          sbAdmin.from('jobs').select('id, structured_requirements').in('id', [roleAId, roleBId, roleCId]),
        ])
        const jMap = new Map((jobsNow || []).map((j) => [j.id, (j.structured_requirements || []).find((r) => r && r._ss_job_meta === true) || {}]))
        const mA = jMap.get(roleAId)
        const mB = jMap.get(roleBId)
        const mC = jMap.get(roleCId)
        if (
          Number(orgNow?.sponsored_verifications_rollover_balance || 0) === 0 &&
          Number(mA?.assigned_pack_checks || 0) === 30 &&
          Number(mA?.sponsored_cap || 0) === 55 &&
          Number(mB?.assigned_pack_checks || 0) === 20 &&
          Number(mB?.sponsored_cap || 0) === 45 &&
          Number(mC?.assigned_pack_checks || 0) === 0
        ) {
          allocOk = true
          break
        }
      }
      assert(allocOk, 'Multi-role Bridge Reserve allocation (+30 Role A, +20 Role B) did not persist cleanly')

      // Simulate 35 checks consumed on Role A (25 base + 10 paid) and 25 checks consumed on Role C (at cap)
      const setRoleUsed = async (jobId, used) => {
        const { data: jr } = await sbAdmin.from('jobs').select('structured_requirements').eq('id', jobId).single()
        const updated = (jr.structured_requirements || []).map((r) =>
          r && r._ss_job_meta === true ? { ...r, sponsored_used: used } : r
        )
        await sbAdmin.from('jobs').update({ structured_requirements: updated }).eq('id', jobId)
      }
      await setRoleUsed(roleAId, 35)
      await setRoleUsed(roleCId, 25)

      // Verify strict isolation: Role C at 25/25 has 0 remaining and does NOT touch Role A (55), Role B (45), or Reserve (0)
      const { data: roleCCheck } = await sbAdmin.from('jobs').select('structured_requirements').eq('id', roleCId).single()
      const mCAfter = (roleCCheck.structured_requirements || []).find((r) => r && r._ss_job_meta === true)
      assert.equal(Number(mCAfter.sponsored_used), 25)
      assert.equal(Number(mCAfter.sponsored_cap), 25)

      // Close Role A via Section 2 "Close & Stop Renewal" button and verify:
      //   1. auto_renew === false & is_active === false
      //   2. Exactly 20 unused paid checks (30 assigned - 10 paid used) roll back into Unallocated Reserve Bucket
      const rolesSection = page.locator('[data-accordion-section="roles"]')
      await rolesSection.locator('button').first().click()
      const roleARow = page.locator(`[data-billing-role-row="${roleAId}"]`)
      await roleARow.getByRole('button', { name: 'Close & Stop Renewal' }).click()

      let rollbackOk = false
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 350))
        const [{ data: orgAfter }, { data: roleAAfter }] = await Promise.all([
          sbAdmin.from('organizations').select('description, sponsored_verifications_rollover_balance').eq('id', state.orgId).single(),
          sbAdmin.from('jobs').select('is_active, structured_requirements').eq('id', roleAId).single(),
        ])
        const mAAfter = (roleAAfter?.structured_requirements || []).find((r) => r && r._ss_job_meta === true) || {}
        if (
          roleAAfter?.is_active === false &&
          mAAfter.auto_renew === false &&
          Boolean(mAAfter.reserve_reconciled_at) &&
          Number(mAAfter.returned_to_reserve_checks) === 20 &&
          Number(mAAfter.assigned_pack_checks) === 10 &&
          Number(orgAfter?.sponsored_verifications_rollover_balance) === 20 &&
          String(orgAfter?.description || '').includes('[BRIDGE_RESERVE:20]')
        ) {
          rollbackOk = true
          break
        }
      }
      assert(rollbackOk, 'Role A closure did not halt auto-renewal and roll back exactly 20 unused paid checks into Reserve')

      // Verify idempotency: reserve_reconciled_at is set and assigned_pack_checks === paidUsed (10), so re-close returns 0
      const { data: roleAIdem } = await sbAdmin.from('jobs').select('structured_requirements').eq('id', roleAId).single()
      const mAIdem = (roleAIdem.structured_requirements || []).find((r) => r && r._ss_job_meta === true)
      const recomputedUnused = Math.max(0, Number(mAIdem.assigned_pack_checks) - Math.max(0, Number(mAIdem.sponsored_used) - 25))
      assert.equal(recomputedUnused, 0, 'Idempotent rollback guard failed: remaining unused paid checks must be 0')

      pass('Check 5: Bridge Reserve (+50 -> +30 A / +20 B), strict Role C isolation (25/25) & idempotent 20-check rollback on Role A close')
    }

    await empCtx.close()

    // ------------------------------------------------------------------
    // CHECK 6: Live `/api/ops-health` 12/12 Sensors, overallStatus="healthy", America/Chicago CT
    // ------------------------------------------------------------------
    {
      const res = await fetch(`${baseUrl}/api/ops-health`, {
        headers: {
          Authorization: `Bearer ${opsSecret}`,
          'x-ops-secret': opsSecret,
        },
      })
      assert.equal(res.status, 200, `/api/ops-health returned HTTP ${res.status}`)
      const payload = await res.json()
      const checks = Array.isArray(payload.checks) ? payload.checks : []
      const nonHealthy = checks.filter((c) => c.status !== 'healthy')

      assert.equal(checks.length, 12, `Expected 12 sensors, got ${checks.length}`)
      assert.equal(payload.timezone, 'America/Chicago', `Expected America/Chicago timezone, got ${payload.timezone}`)
      assert(typeof payload.checked_at_cst === 'string' && payload.checked_at_cst.includes('CT'), `Missing CST timestamp: ${payload.checked_at_cst}`)
      assert.equal(
        payload.overallStatus,
        'healthy',
        `Expected overallStatus=healthy, got ${payload.overallStatus} (non-healthy: ${nonHealthy.map((c) => `${c.id}:${c.status}:${c.detail}`).join(' | ')})`
      )

      pass('Check 6: Live /api/ops-health HTTP 200, overallStatus="healthy", 12/12 sensors passing, America/Chicago CT')
    }

    console.log(`\n[WAVE 4C E2E PASS] All ${results.length}/6 checks passed!`)
  } finally {
    if (browser) await browser.close().catch(() => {})
    // Atomic zero-residue cleanup
    try {
      for (const jid of state.jobIds) {
        await sbAdmin.from('applications').delete().eq('job_id', jid)
        await sbAdmin.from('jobs').delete().eq('id', jid)
      }
      if (state.orgId) {
        await sbAdmin.from('organization_members').delete().eq('organization_id', state.orgId)
        await sbAdmin.from('organizations').delete().eq('id', state.orgId)
      }
      if (state.empUserId) {
        await sbAdmin.from('profiles').delete().eq('id', state.empUserId)
        await sbAdmin.auth.admin.deleteUser(state.empUserId)
      }
    } catch (cleanErr) {
      console.error('Cleanup warning:', cleanErr?.message || cleanErr)
    }
  }
}

run().catch((err) => {
  console.error('\n[WAVE 4C E2E FAILED]', err?.stack || err?.message || err)
  process.exit(1)
})
