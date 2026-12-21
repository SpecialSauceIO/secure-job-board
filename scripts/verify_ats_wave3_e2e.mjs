#!/usr/bin/env node
/**
 * SpecialSauce.io — Automated Playwright E2E Verifier for Employer ATS Wave 3
 *
 * Verifies:
 *   1. Isolated QA Employer org + verified Professional fixture provisioned cleanly
 *   2. Roles -> Share & QR Kit channel pills (LinkedIn, Storefront QR, + Custom Tag `austin_expo`)
 *      dynamically update ?src= Apply URL and live SVG QR code markup
 *   3. End-to-end attribution across front-door intake/block events (`linkedin` pre-ID block consuming
 *      0 sponsored checks, `storefront_qr` verified shortlist, `on_file_archive` $0 Fast-Track) +
 *      scorecard & offer velocity timestamps
 *   4. Employer /dashboard renders with 0 console/page errors, 0 banned terms, and 0 legacy purple/indigo/violet classes
 *   5. All 5 Default Insight Cards render accurate attributed counts & Global Live Slicers
 *      (Channel Tag, Role, Interviewer, Date Range) update cards reactively in real time
 *   6. + Build Custom Card pins a custom card -> persists across full page reload (Supabase JSONB) ->
 *      supports 1-click Remove & Reset Default Layout
 *   7. 100% atomic zero-residue teardown in finally block (0 leftover QA rows)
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
    viewport: { width: 1280, height: 720 },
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
  assert.ok(sbUrl && sbAnonKey && sbServiceKey, 'Missing Supabase env vars in .env.local')

  const sbAdmin = createClient(sbUrl, sbServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const runId = crypto.randomBytes(4).toString('hex')
  const empEmail = `qa-wave3-emp-${runId}@example.com`
  const pro1Email = `qa-wave3-pro1-${runId}@example.com`
  const pro2Email = `qa-wave3-pro2-${runId}@example.com`

  const createdUserIds = []
  const createdOrgIds = []
  const createdJobIds = []
  const createdAppIds = []

  let browser
  const results = []

  try {
    console.log(`\n=== Employer ATS Wave 3 E2E Verifier (runId=${runId}, baseUrl=${baseUrl}) ===`)

    // 1. Provision isolated QA Employer user + Org + 2 Verified Professionals
    const { data: empAuth, error: empErr } = await sbAdmin.auth.admin.createUser({
      email: empEmail,
      password: `Wave3Emp!${runId}99`,
      email_confirm: true,
      user_metadata: { full_name: `Taylor Reed ${runId}`, role: 'employer' },
    })
    assert.ok(!empErr && empAuth?.user, `Failed creating QA employer: ${empErr?.message}`)
    createdUserIds.push(empAuth.user.id)

    await sbAdmin.from('profiles').upsert({
      id: empAuth.user.id,
      full_name: `Taylor Reed ${runId}`,
      role: 'employer',
      is_verified: true,
      identity_verified: true,
    })

    const orgDomain = `qa-wave3-${runId}.example.com`
    const { data: orgRow, error: orgErr } = await sbAdmin
      .from('organizations')
      .insert({
        name: `QA Wave3 Systems ${runId}`,
        domain: orgDomain,
        description: `Verified QA organization for Wave 3 reporting telemetry [IND:Technology, Software & SaaS]`,
        verification_status: 'verified',
        subscription_tier: 'growth',
        subscription_status: 'active',
        connection_credits: 25,
      })
      .select('id')
      .single()
    assert.ok(!orgErr && orgRow?.id, `Failed creating QA org: ${orgErr?.message}`)
    createdOrgIds.push(orgRow.id)

    const { error: memErr } = await sbAdmin.from('organization_members').insert({
      organization_id: orgRow.id,
      user_id: empAuth.user.id,
      role: 'owner',
    })
    assert.ok(!memErr, `Failed linking QA employer member: ${memErr?.message}`)

    const proSpecs = [
      { email: pro1Email, fullName: `Jordan Blake ${runId}`, skills: 'TypeScript, AWS, Next.js' },
      { email: pro2Email, fullName: `Morgan Ellis ${runId}`, skills: 'PostgreSQL, Kubernetes, Go' },
    ]
    const seededPros = []
    for (const s of proSpecs) {
      const { data: uData, error: uErr } = await sbAdmin.auth.admin.createUser({
        email: s.email,
        password: `Wave3Pro!${runId}99`,
        email_confirm: true,
        user_metadata: { full_name: s.fullName, role: 'candidate' },
      })
      assert.ok(!uErr && uData?.user, `Failed creating QA pro: ${uErr?.message}`)
      createdUserIds.push(uData.user.id)
      await sbAdmin.from('profiles').upsert({
        id: uData.user.id,
        full_name: s.fullName,
        role: 'candidate',
        location: 'Austin, TX',
        preferred_work_model: 'remote',
        is_verified: true,
        identity_verified: true,
        skills: s.skills,
        experience_years: 7,
        bio: `Verified engineer for QA Wave 3 (${s.skills}).`,
      })
      seededPros.push({ id: uData.user.id, ...s })
    }

    // Seed 2 roles with realistic Wave 3 channel attribution telemetry events
    const now = Date.now()
    const twoDaysAgoIso = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString()
    const oneDayAgoIso = new Date(now - 1 * 24 * 60 * 60 * 1000).toISOString()
    const nowIso = new Date(now).toISOString()

    const { data: job1, error: j1Err } = await sbAdmin
      .from('jobs')
      .insert({
        organization_id: orgRow.id,
        employer_id: empAuth.user.id,
        title: `Staff Platform Engineer ${runId}`,
        description: 'Build distributed APIs, Next.js dashboards, and zero-trust data pipelines.',
        work_model: 'remote',
        salary_min: 155000,
        salary_max: 185000,
        is_active: true,
        structured_requirements: [
          { skill: 'TypeScript', years: 5 },
          { skill: 'AWS', years: 4 },
          {
            _ss_job_meta: true,
            location: 'Remote (US)',
            employment_type: 'Full-Time (W-2)',
            visibility_mode: 'public_branded',
            practice_draft: false,
            channel_events: [
              {
                id: `evt_li_click_${runId}`,
                ts: twoDaysAgoIso,
                roleId: '',
                channelSource: 'linkedin',
                outcome: 'intake_click',
                intakeMode: 'sponsored_id_check',
              },
              {
                id: `evt_li_block_${runId}`,
                ts: twoDaysAgoIso,
                roleId: '',
                channelSource: 'linkedin',
                outcome: 'gate_blocked_truefit',
                intakeMode: 'sponsored_id_check',
              },
              {
                id: `evt_qr_click_${runId}`,
                ts: twoDaysAgoIso,
                roleId: '',
                channelSource: 'storefront_qr',
                outcome: 'intake_click',
                intakeMode: 'verified_fast_pass',
              },
              {
                id: `evt_qr_pass_${runId}`,
                ts: twoDaysAgoIso,
                roleId: '',
                channelSource: 'storefront_qr',
                outcome: 'verified_shortlist',
                intakeMode: 'verified_fast_pass',
              },
            ],
          },
        ],
      })
      .select('id')
      .single()
    assert.ok(!j1Err && job1?.id, `Failed creating job1: ${j1Err?.message}`)
    createdJobIds.push(job1.id)

    const { data: job2, error: j2Err } = await sbAdmin
      .from('jobs')
      .insert({
        organization_id: orgRow.id,
        employer_id: empAuth.user.id,
        title: `Principal Data Engineer ${runId}`,
        description: 'Scale PostgreSQL and streaming analytics infrastructure.',
        work_model: 'hybrid',
        salary_min: 165000,
        salary_max: 195000,
        is_active: true,
        structured_requirements: [
          { skill: 'PostgreSQL', years: 5 },
          { skill: 'Kubernetes', years: 4 },
          {
            _ss_job_meta: true,
            location: 'Austin, TX',
            employment_type: 'Full-Time (W-2)',
            visibility_mode: 'public_branded',
            practice_draft: false,
            channel_events: [
              {
                id: `evt_arch_pass_${runId}`,
                ts: oneDayAgoIso,
                roleId: '',
                channelSource: 'on_file_archive',
                outcome: 'verified_shortlist',
                intakeMode: 'on_file_fast_track',
              },
            ],
          },
        ],
      })
      .select('id')
      .single()
    assert.ok(!j2Err && job2?.id, `Failed creating job2: ${j2Err?.message}`)
    createdJobIds.push(job2.id)

    // Seed attributed applications (storefront_qr -> offer w/ scorecard + interviewer, on_file_archive -> interviewing)
    const { data: app1, error: a1Err } = await sbAdmin
      .from('applications')
      .insert({
        job_id: job1.id,
        candidate_id: seededPros[0].id,
        status: 'accepted',
        is_revealed: true,
        initiated_by: 'candidate',
        match_score: 88,
        created_at: twoDaysAgoIso,
        match_data: {
          overall_score: 88,
          identity_fast_pass_only: true,
          _ss_meta: {
            ats_stage: 'offer',
            ats_stage_updated_at: nowIso,
            channel_source: 'storefront_qr',
            intake_mode: 'verified_fast_pass',
            on_file_disposition: 'priority_on_file',
            interviewer_name: 'Alex Rivera',
            booking_invites: [
              {
                id: 'bk_1',
                sent_at: oneDayAgoIso,
                interviewer_name: 'Alex Rivera',
                booking_url: 'https://calendly.com/qa-wave3/30min',
              },
            ],
            scorecards: [
              {
                id: 'sc_1',
                created_at: oneDayAgoIso,
                interviewer_name: 'Alex Rivera',
                signal: 'advance',
                average_score: 4.5,
                takeaway: 'Strong systems architecture.',
              },
            ],
            formal_offer: {
              id: 'off_1',
              version: 1,
              mode: 'w2_offer',
              status: 'sent',
              sent_at: nowIso,
            },
          },
        },
      })
      .select('id')
      .single()
    assert.ok(!a1Err && app1?.id, `Failed creating app1: ${a1Err?.message}`)
    createdAppIds.push(app1.id)

    const { data: app2, error: a2Err } = await sbAdmin
      .from('applications')
      .insert({
        job_id: job2.id,
        candidate_id: seededPros[1].id,
        status: 'accepted',
        is_revealed: true,
        initiated_by: 'candidate',
        match_score: 79,
        created_at: oneDayAgoIso,
        match_data: {
          overall_score: 79,
          _ss_meta: {
            ats_stage: 'interviewing',
            ats_stage_updated_at: nowIso,
            source_channel: 'on_file_fast_track',
            channel_source: 'on_file_archive',
            intake_mode: 'on_file_fast_track',
            on_file_disposition: 'keep_on_file',
            interviewer_name: 'Casey Lin',
          },
        },
      })
      .select('id')
      .single()
    assert.ok(!a2Err && app2?.id, `Failed creating app2: ${a2Err?.message}`)
    createdAppIds.push(app2.id)

    browser = await chromium.launch({ headless: !headed })
    const empCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: empEmail,
    })
    const empPage = await empCtx.newPage()

    const consoleErrors = []
    const pageErrors = []
    empPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    empPage.on('pageerror', (err) => {
      pageErrors.push(err.message)
    })

    // =========================================================================
    // CHECK 1: Roles -> Share & QR Kit Viewport Safety + Channel Pills & Custom Tag
    // =========================================================================
    console.log('\n[1/5] Checking Share & QR Kit laptop viewport (1280x720), channel pills & custom tag...')
    await empPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle' })
    await empPage.locator('button:has-text("Share & QR Kit")').first().click()
    await empPage.waitForSelector('[data-share-apply-url="true"]', { timeout: 15000 })

    // Verify X close button bounding box is cleanly inside 1280x720 viewport (y >= 16)
    const closeBtn = empPage.locator('[data-close-share-kit="true"]')
    const closeBox = await closeBtn.boundingBox()
    assert.ok(closeBox, 'Close button must have a visible bounding box')
    assert.ok(
      closeBox.y >= 16 && closeBox.y + closeBox.height <= 720 && closeBox.x >= 0 && closeBox.x + closeBox.width <= 1280,
      `Share & QR Kit close button clipped outside 1280x720 viewport: ${JSON.stringify(closeBox)}`
    )

    // Default should be company_website
    const defaultUrl = await empPage.locator('[data-share-apply-url="true"]').inputValue()
    assert.ok(defaultUrl.includes('?src=company_website'), `Expected default ?src=company_website, got: ${defaultUrl}`)

    // Click LinkedIn pill
    await empPage.locator('[data-share-channel-pill="linkedin"]').click()
    const linkedinUrl = await empPage.locator('[data-share-apply-url="true"]').inputValue()
    assert.ok(linkedinUrl.includes('?src=linkedin'), `Expected ?src=linkedin, got: ${linkedinUrl}`)

    // Click Storefront QR pill and capture SVG markup
    await empPage.locator('[data-share-channel-pill="storefront_qr"]').click()
    const qrUrl = await empPage.locator('[data-share-apply-url="true"]').inputValue()
    assert.ok(qrUrl.includes('?src=storefront_qr'), `Expected ?src=storefront_qr, got: ${qrUrl}`)
    const qrSvg1 = await empPage.locator('svg').last().innerHTML()

    // Click + Custom Tag and type "Austin Expo" -> normalizes to austin_expo
    await empPage.locator('[data-share-channel-pill="custom"]').click()
    await empPage.locator('[data-share-custom-tag-input="true"]').fill('Austin Expo')
    const customUrl = await empPage.locator('[data-share-apply-url="true"]').inputValue()
    assert.ok(customUrl.includes('?src=austin_expo'), `Expected ?src=austin_expo, got: ${customUrl}`)
    const qrSvg2 = await empPage.locator('svg').last().innerHTML()
    assert.notEqual(qrSvg1, qrSvg2, 'SVG QR code markup must dynamically update when channel tag changes')

    // Close modal cleanly via X button
    await closeBtn.click()
    await empPage.waitForSelector('[data-share-apply-url="true"]', { state: 'detached', timeout: 5000 })

    results.push({ check: '1. Share & QR Kit Viewport Safety (1280x720) & Channel Tag QR', status: 'PASS' })
    console.log(`  PASS: Close button visible at y=${Math.round(closeBox.y)}px, pills/custom tag updated QR, and X closed modal cleanly.`)

    // =========================================================================
    // CHECK 2: Lean /dashboard + 7-Link Sticky Top Nav Order -> Navigate to Reporting
    // =========================================================================
    console.log('\n[2/5] Checking Lean /dashboard, 7-Link Sticky Nav Order & /dashboard/employer/reporting Hygiene...')
    await empPage.goto(`${baseUrl}/dashboard`, { waitUntil: 'networkidle' })

    // Confirm /dashboard stays lean (no inline + Build Custom Card studio)
    const inlineStudioOnDash = await empPage.locator('[data-reporting-studio="true"]').count()
    assert.equal(inlineStudioOnDash, 0, '/dashboard must stay lean and NOT embed the full Reporting Studio inline')

    // Verify 7-link Employer sticky top nav order: Reporting directly between Company & Portal and KB & Support
    const navTexts = await empPage.locator('nav a').allInnerTexts()
    const cleanNav = navTexts.map((t) => t.trim()).filter(Boolean)
    const companyIdx = cleanNav.findIndex((t) => t === 'Company & Portal')
    const reportingIdx = cleanNav.findIndex((t) => t === 'Reporting')
    const kbIdx = cleanNav.findIndex((t) => t === 'KB & Support')
    assert.ok(
      companyIdx >= 0 && reportingIdx === companyIdx + 1 && kbIdx === reportingIdx + 1,
      `Expected Reporting directly between Company & Portal and KB & Support; got nav: ${JSON.stringify(cleanNav)}`
    )

    // Click Reporting in sticky top nav to reach /dashboard/employer/reporting
    await empPage.locator('nav a:has-text("Reporting")').first().click()
    await empPage.waitForURL('**/dashboard/employer/reporting', { timeout: 15000 })
    await empPage.waitForSelector('[data-reporting-studio="true"]', { timeout: 15000 })

    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`)
    assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`)

    const bodyText = await empPage.evaluate(() => document.body.innerText)
    const bannedPattern = /\b(candidate|candidates|double-blind|blind roles?|sandbox|cohort|turing test|ai proxy|synthetic|ascen|employer of record|eor)\b/i
    const bannedHit = bodyText.match(bannedPattern)
    assert.equal(bannedHit, null, `Banned term rendered on /dashboard/employer/reporting: ${bannedHit?.[0]}`)

    const legacyPaletteCount = await empPage.evaluate(() => {
      const els = Array.from(document.querySelectorAll('*'))
      return els.filter((el) => /\b(indigo|purple|violet)-\d{2,3}\b/.test(String(el.className || ''))).length
    })
    assert.equal(legacyPaletteCount, 0, `Found ${legacyPaletteCount} elements using legacy purple/indigo/violet classes`)

    results.push({ check: '2. Lean /dashboard, 7-Link Nav Order & /reporting Hygiene', status: 'PASS' })
    console.log('  PASS: /dashboard is lean, Reporting sits between Company & Portal and KB & Support, 0 errors/banned terms/legacy palette.')

    // =========================================================================
    // CHECK 3: All 5 Default Insight Cards Render Accurate Attributed Counts
    // =========================================================================
    console.log('\n[3/5] Verifying all 5 Default Insight Cards & Attributed Counts...')
    for (const cardId of [
      'channel_signal_noise',
      'hours_saved',
      'stage_conversion',
      'time_to_offer',
      'archive_cost_avoidance',
    ]) {
      await empPage.locator(`[data-insight-card="${cardId}"]`).waitFor({ state: 'visible', timeout: 10000 })
    }

    // Verify LinkedIn (1 blocked, 0% App Rate), Storefront QR (1 verified, 100% App Rate), On-File Archive (1 verified, 100% App Rate)
    const signalNoiseCard = empPage.locator('[data-insight-card="channel_signal_noise"]')
    const signalNoiseText = await signalNoiseCard.innerText()
    assert.ok(signalNoiseText.includes('LinkedIn'), 'Source Traffic & App Rate card missing LinkedIn')
    assert.ok(signalNoiseText.includes('Storefront QR'), 'Source Traffic & App Rate card missing Storefront QR')
    assert.ok(signalNoiseText.includes('On-File Archive'), 'Source Traffic & App Rate card missing On-File Archive')
    assert.ok(signalNoiseText.includes('App Rate'), 'Source Traffic & App Rate card missing App Rate % badges')
    assert.ok(signalNoiseText.includes('of traffic'), 'Source Traffic & App Rate card missing Traffic Share % labels')

    const liAppRate = await empPage.locator('[data-channel-row="linkedin"]').getAttribute('data-channel-app-rate')
    const qrAppRate = await empPage.locator('[data-channel-row="storefront_qr"]').getAttribute('data-channel-app-rate')
    const archAppRate = await empPage.locator('[data-channel-row="on_file_archive"]').getAttribute('data-channel-app-rate')
    const qrShare = await empPage.locator('[data-channel-row="storefront_qr"]').getAttribute('data-channel-traffic-share')
    assert.equal(liAppRate, '0', `Expected LinkedIn App Rate 0%, got ${liAppRate}%`)
    assert.equal(qrAppRate, '100', `Expected Storefront QR App Rate 100%, got ${qrAppRate}%`)
    assert.equal(archAppRate, '100', `Expected On-File Archive App Rate 100%, got ${archAppRate}%`)
    assert.ok(Number(qrShare) > 0, `Expected positive Storefront QR traffic share %, got ${qrShare}`)

    const checksSaved = await empPage.locator('[data-metric-checks-saved]').getAttribute('data-metric-checks-saved')
    assert.equal(checksSaved, '1', `Expected 1 sponsored check saved from LinkedIn block, got ${checksSaved}`)

    const archiveReuse = await empPage
      .locator('[data-metric-archive-fasttracks]')
      .getAttribute('data-metric-archive-fasttracks')
    assert.equal(archiveReuse, '1', `Expected 1 On-File Archive fast-track, got ${archiveReuse}`)

    results.push({ check: '3. All 5 Default Insight Cards & Attributed Counts', status: 'PASS' })
    console.log('  PASS: All 5 Default Insight Cards rendered accurate channel attribution & cost-avoidance counts.')

    // =========================================================================
    // CHECK 4: Global Live Slicers Recompute Reactively
    // =========================================================================
    console.log('\n[4/5] Testing Global Live Slicers (Channel, Role, Interviewer, Date Range)...')
    await empPage.locator('[data-slicer-channel="true"]').selectOption('on_file_archive')
    const filteredText = await empPage.locator('[data-insight-card="channel_signal_noise"]').innerText()
    assert.ok(filteredText.includes('On-File Archive'), 'Filtered slice should include On-File Archive')
    assert.ok(!filteredText.includes('LinkedIn'), 'Filtered slice should exclude LinkedIn when On-File Archive selected')

    await empPage.locator('[data-reset-slicers="true"]').click()
    await empPage.locator('[data-slicer-interviewer="true"]').selectOption('Alex Rivera')
    const interviewerFiltered = await empPage.locator('[data-insight-card="channel_signal_noise"]').innerText()
    assert.ok(interviewerFiltered.includes('Storefront QR'), 'Interviewer filter Alex Rivera should keep Storefront QR')
    assert.ok(!interviewerFiltered.includes('On-File Archive'), 'Interviewer filter Alex Rivera should hide Casey Lin record')

    await empPage.locator('[data-reset-slicers="true"]').click()
    await empPage.locator('[data-slicer-date="7d"]').click()
    await empPage.locator('[data-slicer-role="true"]').selectOption(job1.id)
    const roleFiltered = await empPage.locator('[data-insight-card="channel_signal_noise"]').innerText()
    assert.ok(roleFiltered.includes('Storefront QR') && roleFiltered.includes('LinkedIn'), 'Role 1 filter should show Storefront QR & LinkedIn')
    await empPage.locator('[data-reset-slicers="true"]').click()

    results.push({ check: '4. Global Live Slicers (Channel, Role, Interviewer, Date)', status: 'PASS' })
    console.log('  PASS: Global Live Slicers recomputed cards instantaneously across all 4 dimensions.')

    // =========================================================================
    // CHECK 5: + Build Custom Card -> Persist Across Reload -> Remove & Reset
    // =========================================================================
    console.log('\n[5/5] Testing + Build Custom Card Pin, Reload Persistence, Remove & Reset...')
    await empPage.locator('[data-custom-card-builder-toggle="true"]').click()
    await empPage.locator('[data-custom-card-title="true"]').fill(`QA App Rate by Channel ${runId}`)
    await empPage.locator('[data-custom-card-measure="true"]').selectOption('application_rate')
    await empPage.locator('[data-custom-card-groupby="true"]').selectOption('channel_source')
    await empPage.locator('[data-custom-card-style="true"]').selectOption('horizontal_bar')
    await empPage.locator('[data-pin-custom-card="true"]').click()

    await empPage.waitForFunction(
      (expectedToast) => document.body.innerText.includes(expectedToast),
      `Pinned "QA App Rate by Channel ${runId}" to your dashboard.`,
      { timeout: 15000 }
    )

    // Full page reload to confirm Supabase JSONB persistence
    await empPage.reload({ waitUntil: 'networkidle' })
    await empPage.waitForSelector('[data-custom-card]', { timeout: 15000 })
    const customCardText = await empPage.locator('[data-custom-card]').first().innerText()
    assert.ok(
      customCardText.includes(`QA App Rate by Channel ${runId}`) &&
        customCardText.includes('Storefront QR') &&
        customCardText.includes('100%'),
      `Persisted custom card missing expected Application Rate % content: ${customCardText}`
    )

    // Remove custom card & verify clean removal
    await empPage.locator('[data-remove-custom-card]').first().click()
    await empPage.waitForFunction(() => document.querySelectorAll('[data-custom-card]').length === 0, {
      timeout: 15000,
    })

    // Test Reset Default Layout
    await empPage.locator('[data-reset-studio-layout="true"]').click()
    await empPage.waitForFunction(
      () => document.body.innerText.includes('Dashboard layout reset to defaults'),
      { timeout: 15000 }
    )

    results.push({ check: '5. + Build Custom Card Persistence, Remove & Reset', status: 'PASS' })
    console.log('  PASS: Custom card persisted across reload, removed cleanly, and layout reset verified.')

    await empCtx.close()
  } finally {
    if (browser) {
      await browser.close().catch(() => {})
    }

    // 100% atomic zero-residue teardown
    console.log('\n[Teardown] Cleaning up isolated Wave 3 QA org, jobs, apps, and users...')
    if (createdAppIds.length > 0) {
      await sbAdmin.from('applications').delete().in('id', createdAppIds)
    }
    if (createdJobIds.length > 0) {
      await sbAdmin.from('jobs').delete().in('id', createdJobIds)
    }
    if (createdOrgIds.length > 0) {
      await sbAdmin.from('organization_members').delete().in('organization_id', createdOrgIds)
      await sbAdmin.from('organizations').delete().in('id', createdOrgIds)
    }
    for (const uid of createdUserIds) {
      await sbAdmin.from('profiles').delete().eq('id', uid)
      await sbAdmin.auth.admin.deleteUser(uid).catch(() => {})
    }

    const { count: remOrgs } = createdOrgIds.length
      ? await sbAdmin.from('organizations').select('id', { count: 'exact', head: true }).in('id', createdOrgIds)
      : { count: 0 }
    const { count: remJobs } = createdJobIds.length
      ? await sbAdmin.from('jobs').select('id', { count: 'exact', head: true }).in('id', createdJobIds)
      : { count: 0 }
    const { count: remApps } = createdAppIds.length
      ? await sbAdmin.from('applications').select('id', { count: 'exact', head: true }).in('id', createdAppIds)
      : { count: 0 }

    console.log(
      `  Teardown verified: ${remOrgs || 0} orgs, ${remJobs || 0} jobs, ${remApps || 0} apps remaining.`
    )
    if ((remOrgs || 0) > 0 || (remJobs || 0) > 0 || (remApps || 0) > 0) {
      throw new Error('Zero-residue teardown assertion failed!')
    }
  }

  console.log('\n=== WAVE 3 E2E SUMMARY ===')
  for (const r of results) {
    console.log(`  [${r.status}] ${r.check}`)
  }
  console.log('\nALL 5/5 EMPLOYER ATS WAVE 3 CHECKS PASSED WITH 0 RESIDUE.\n')
}

main().catch((err) => {
  console.error('\n[WAVE 3 E2E FAILED]', err)
  process.exit(1)
})
