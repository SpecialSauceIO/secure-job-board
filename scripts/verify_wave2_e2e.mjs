#!/usr/bin/env node
/**
 * SpecialSauce.io — Wave 2 Automated Playwright & API E2E Verification
 *
 * Verifies:
 *   A. Tune-Up #3: Applicant ID-Check 25 -> 0 Display Ledger + Hidden +10 Grace Cushion
 *      - 22/25 used -> 3 remaining + Amber low-balance warning (zero mention of +10)
 *      - 28/25 used -> 0 remaining + Top-Up Needed banner (zero mention of +10) + /apply/[token] still active
 *      - +25 pack added at 28 used -> natural reconciliation to 22 of 50 remaining
 *      - 35/25 used (hard cap = allocated + 10) -> /apply/[token] & /api/apply/guest-intake pause unverified intake (403)
 *        while already-verified SpecialSauce Professionals still get uninterrupted 1-Click Apply
 *   B. Tune-Up #4: 4-Role ATS Hierarchy (Admin, Recruiter / HR, Hiring Manager, Interviewer)
 *      - Nav visibility, direct-URL route guards, billing mutation 403 for non-Admins
 *      - Role-assignment scoping for Hiring Manager & Interviewer
 *      - Stage-move lock for Interviewer, own scorecard submission, and Interviewer compensation/offer masking
 *
 * Guaranteed `finally` cleanup deletes all ephemeral test rows and users.
 *
 * Usage:
 *   node scripts/verify_wave2_e2e.mjs --base-url=http://localhost:3015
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

function parseBaseUrl(argv) {
  for (const arg of argv) {
    if (arg.startsWith('--base-url=')) {
      return arg.slice('--base-url='.length).trim().replace(/\/+$/, '')
    }
  }
  return 'http://localhost:3015'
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

function buildSeatTags(seats, portalSeatSettings) {
  const seatsB64 = Buffer.from(JSON.stringify(seats), 'utf8').toString('base64')
  const portalObj = {
    slug: `e2e-wave2-${Date.now().toString(36)}`,
    overview: 'E2E Wave 2 Test Org',
    websiteUrl: 'https://e2ewave2.example.com',
    location: 'Austin, TX',
    industry: 'Technology, Software & SaaS',
    seatSettings: portalSeatSettings,
  }
  const portalB64 = Buffer.from(JSON.stringify(portalObj), 'utf8').toString('base64url')
  return `[TIER:employer_base] [SEATS:${seatsB64}] [PORTAL_CFG:${portalB64}]`
}

async function main() {
  loadEnvLocalIfUnset()
  const baseUrl = parseBaseUrl(process.argv.slice(2))
  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const sbAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const sbServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  assert.ok(sbUrl && sbAnonKey && sbServiceKey, 'Missing Supabase env vars in .env.local')
  const sbAdmin = createClient(sbUrl, sbServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const runId = crypto.randomBytes(4).toString('hex')
  const createdUserIds = []
  let createdOrgId = null
  const createdJobIds = []
  const createdAppIds = []
  let createdBridgeToken = null
  let browser = null

  const results = []
  const recordPass = (label) => {
    console.log(`  [PASS] ${label}`)
    results.push({ label, pass: true })
  }

  try {
    console.log(`=== WAVE 2 PLAYWRIGHT E2E SUITE (${baseUrl}) ===`)

    // 1. Provision 4 employer users + 1 already-verified Professional + 1 unverified guest email
    const adminEmail = `e2e.w2.admin.${runId}@e2ewave2.com`
    const recruiterEmail = `e2e.w2.recruiter.${runId}@e2ewave2.com`
    const hmEmail = `e2e.w2.hm.${runId}@e2ewave2.com`
    const interviewerEmail = `e2e.w2.interviewer.${runId}@e2ewave2.com`
    const proEmail = `e2e.w2.pro.${runId}@example.com`
    const proFreshEmail = `e2e.w2.pro2.${runId}@example.com`
    const guestEmail = `e2e.w2.guest.${runId}@example.com`

    async function makeUser(email, fullName, role, verified = false) {
      const { data, error } = await sbAdmin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { full_name: fullName, role },
      })
      if (error || !data?.user?.id) {
        throw new Error(`Failed creating user ${email}: ${error?.message}`)
      }
      createdUserIds.push(data.user.id)
      await sbAdmin.from('profiles').upsert(
        {
          id: data.user.id,
          role,
          full_name: fullName,
          identity_verified: verified,
          is_verified: verified,
          is_discoverable: verified && role === 'candidate',
          location: 'Austin, TX',
          experience_years: 7,
          bio: 'Senior Systems Engineer specializing in TypeScript and distributed APIs.',
          structured_skills: [
            { _ss_meta: true, plan: 'explorer', ecosystemScope: 'full', ecosystemActivated: true },
            { skill: 'TypeScript', years: 6 },
          ],
        },
        { onConflict: 'id' }
      )
      return data.user.id
    }

    const adminId = await makeUser(adminEmail, 'Wave2 Admin', 'employer', true)
    const recruiterId = await makeUser(recruiterEmail, 'Wave2 Recruiter', 'employer', true)
    const hmId = await makeUser(hmEmail, 'Wave2 HiringManager', 'employer', true)
    const interviewerId = await makeUser(interviewerEmail, 'Wave2 Interviewer', 'employer', true)
    const proId = await makeUser(proEmail, 'Wave2 VerifiedPro', 'candidate', true)
    await makeUser(proFreshEmail, 'Wave2 FreshVerifiedPro', 'candidate', true)

    // 2. Provision Paid Employer Organization with 4-role seats
    const seatsTagList = [
      { id: `seat-rec-${runId}`, email: recruiterEmail, role: 'recruiter', atsRole: 'recruiter', status: 'active', addedAt: new Date().toISOString() },
      { id: `seat-hm-${runId}`, email: hmEmail, role: 'hiring_manager', atsRole: 'hiring_manager', status: 'active', addedAt: new Date().toISOString() },
      { id: `seat-int-${runId}`, email: interviewerEmail, role: 'interviewer', atsRole: 'interviewer', status: 'active', addedAt: new Date().toISOString() },
    ]
    const portalSeatSettings = {
      [adminEmail]: { rolePreset: 'owner_full', atsRole: 'admin', bookingUrl: 'https://calendly.com/e2e-admin' },
      [recruiterEmail]: { rolePreset: 'hr_admin', atsRole: 'recruiter', bookingUrl: 'https://calendly.com/e2e-recruiter' },
      [hmEmail]: { rolePreset: 'hr_admin', atsRole: 'hiring_manager', bookingUrl: 'https://calendly.com/e2e-hm' },
      [interviewerEmail]: { rolePreset: 'interviewer', atsRole: 'interviewer', bookingUrl: 'https://calendly.com/e2e-int' },
    }
    const orgDesc = `E2E Wave 2 Org ${buildSeatTags(seatsTagList, portalSeatSettings)}`

    const { data: orgRow, error: orgErr } = await sbAdmin
      .from('organizations')
      .insert({
        name: `Wave2 Test Corp ${runId}`,
        domain: `e2ewave2-${runId}.com`,
        description: orgDesc,
        verification_status: 'verified',
        subscription_status: 'active',
        subscription_tier: 'employer_base',
      })
      .select('id')
      .single()
    if (orgErr || !orgRow?.id) throw new Error(`Org insert failed: ${orgErr?.message}`)
    createdOrgId = orgRow.id

    async function addOrgMember(userId, preferredRole) {
      const { error } = await sbAdmin
        .from('organization_members')
        .insert({ organization_id: createdOrgId, user_id: userId, role: preferredRole })
      if (error) {
        const { error: fbErr } = await sbAdmin
          .from('organization_members')
          .insert({ organization_id: createdOrgId, user_id: userId, role: 'member' })
        if (fbErr) throw new Error(`org_member insert failed: ${fbErr.message}`)
      }
    }

    await addOrgMember(adminId, 'owner')
    await addOrgMember(recruiterId, 'recruiter')
    await addOrgMember(hmId, 'hiring_manager')
    await addOrgMember(interviewerId, 'interviewer')

    // 3. Create 2 Active Roles:
    //    - Assigned Role (assigned to HM + Interviewer, with live /apply/[token] bridge link)
    //    - Unassigned Role (not assigned to HM or Interviewer)
    createdBridgeToken = `ss_inv_w2_${runId}_${crypto.randomBytes(6).toString('hex')}`

    const makeRoleReqs = (sponsoredUsed, assignedPackChecks, assignedHms, assignedInts, token) => [
      { skill: 'TypeScript', years: 4 },
      {
        _ss_job_meta: true,
        location: 'Austin, TX',
        employment_type: 'Full-Time (W-2)',
        visibility_mode: 'public_branded',
        bridge_gate_mode: 'credit_shield',
        base_checks_limit: 25,
        assigned_pack_checks: assignedPackChecks,
        sponsored_cap: 25 + assignedPackChecks,
        sponsored_used: sponsoredUsed,
        assigned_hiring_manager_emails: assignedHms,
        assigned_interviewer_emails: assignedInts,
        ...(token ? { front_door_token: token } : {}),
      },
    ]

    const { data: assignedJob, error: job1Err } = await sbAdmin
      .from('jobs')
      .insert({
        employer_id: adminId,
        organization_id: createdOrgId,
        title: `Wave2 Assigned Principal Engineer ${runId}`,
        description: 'Build verified workforce systems in TypeScript and Next.js.',
        work_model: 'remote',
        salary_min: 165000,
        salary_max: 195000,
        is_active: true,
        structured_requirements: makeRoleReqs(22, 0, [hmEmail], [interviewerEmail], null),
      })
      .select('id')
      .single()
    if (job1Err || !assignedJob?.id) throw new Error(`Job1 insert failed: ${job1Err?.message}`)
    createdJobIds.push(assignedJob.id)

    const { data: unassignedJob, error: job2Err } = await sbAdmin
      .from('jobs')
      .insert({
        employer_id: adminId,
        organization_id: createdOrgId,
        title: `Wave2 Unassigned Finance Director ${runId}`,
        description: 'Confidential finance leadership role.',
        work_model: 'hybrid',
        salary_min: 180000,
        salary_max: 210000,
        is_active: true,
        structured_requirements: makeRoleReqs(5, 0, [], [], null),
      })
      .select('id')
      .single()
    if (job2Err || !unassignedJob?.id) throw new Error(`Job2 insert failed: ${job2Err?.message}`)
    createdJobIds.push(unassignedJob.id)

    // Mint employer_talent_shield_links record via storage/ops-bridge table or direct DB?
    // Let's check how inbound-shield stores tokens! Let's insert via Supabase storage or table.
    // Wait: let's mint via the live app OR check inbound-shield storage — actually let's call ensureActiveApplyLinkForRoleAction or use Admin browser UI to click "Copy Apply Link"!
    // Even better: let's insert an application for Assigned Role with a formal offer ($185,000) to test Interviewer masking!
    const { data: appRow, error: appErr } = await sbAdmin
      .from('applications')
      .insert({
        job_id: assignedJob.id,
        candidate_id: proId,
        status: 'accepted',
        is_revealed: true,
        initiated_by: 'candidate',
        match_score: 88,
        match_data: {
          overall_score: 88,
          matched_skills: ['TypeScript'],
          missing_skills: [],
          reference_id: `SS-W2${runId.toUpperCase().slice(0, 4)}`,
          _ss_meta: {
            ats_stage: 'interviewing',
            assigned_interviewer_emails: [interviewerEmail],
            pre_id_logistics_answers: [
              { id: 'us_work_auth', label: 'Authorized to work in the U.S.', answer: 'yes', mode: 'hard_stop' },
              { id: 'comp_alignment', label: 'Aligned with published compensation band ($165k-$195k)', answer: 'yes', mode: 'advisory' },
            ],
            formal_offer: {
              id: `off_w2_${runId}`,
              version: 1,
              mode: 'w2_offer',
              status: 'pending_signature',
              role_title: `Wave2 Assigned Principal Engineer ${runId}`,
              compensation: '$185,000 / year salaried',
              target_start_date: '2027-02-01',
              work_arrangement: '100% Remote (US)',
              reporting_manager: 'Wave2 HiringManager',
              expiration_date: '2027-01-20',
              letter_body: 'Offer letter body for $185,000 / year salaried.',
              include_contingency: false,
              content_sha256: 'e2e_hash',
              sent_at: new Date().toISOString(),
              sent_by: 'Wave2 Admin',
              employer_org_name: `Wave2 Test Corp ${runId}`,
            },
          },
        },
      })
      .select('id')
      .single()
    if (appErr || !appRow?.id) throw new Error(`App insert failed: ${appErr?.message}`)
    createdAppIds.push(appRow.id)

    browser = await chromium.launch({ headless: true })

    // =========================================================================
    // PART A — TUNE-UP #3: ID-CHECK LEDGER (25 -> 0) + HIDDEN +10 GRACE CUSHION
    // =========================================================================
    const adminCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: adminEmail,
    })
    const adminPage = await adminCtx.newPage()

    // Mint a real live front-door token for assignedJob via the UI "Share & QR Kit" button
    await adminPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle' })
    const assignedCard = adminPage.locator(`[data-role-card-id="${assignedJob.id}"]`)
    await assignedCard.waitFor({ state: 'visible', timeout: 15000 })

    // A1: At 22/25 used -> displays 3 of 25 remaining + Amber low-balance warning + zero "+10" mention
    const meterText22 = await assignedCard.locator('[data-role-check-meter="true"]').innerText()
    assert.ok(
      meterText22.includes('3 of 25 Applicant ID Checks remaining'),
      `Expected "3 of 25 Applicant ID Checks remaining", got: ${meterText22}`
    )
    assert.equal(await assignedCard.locator('[data-id-check-warning="low"]').count(), 1)
    assert.equal(await assignedCard.locator('[data-id-check-warning="depleted"]').count(), 0)
    const rolesBody22 = await adminPage.locator('body').innerText()
    assert.ok(!/\+10\b|grace cushion|grace buffer/i.test(rolesBody22), 'UI must NEVER reveal +10 grace cushion')
    recordPass('A1: Role at 22/25 used displays 3 remaining + Amber low-balance warning (zero +10 leak)')

    // Open Share & QR Kit to mint & read real ss_inv_ token
    await assignedCard.getByRole('button', { name: /Share & QR Kit/i }).click()
    const applyUrlInput = adminPage.locator('[data-share-apply-url="true"]')
    await applyUrlInput.waitFor({ state: 'visible', timeout: 15000 })
    const mintedFullUrl = await applyUrlInput.inputValue()
    const tokenMatch = mintedFullUrl.match(/\/apply\/(ss_inv_[A-Za-z0-9_-]+)/)
    assert.ok(tokenMatch?.[1], `Could not extract ss_inv_ token from ${mintedFullUrl}`)
    const liveApplyToken = tokenMatch[1]
    await adminPage.locator('[data-close-share-kit="true"]').click()

    // A2: Bump role to 28/25 used (inside hidden +10 grace window)
    await sbAdmin
      .from('jobs')
      .update({
        structured_requirements: makeRoleReqs(28, 0, [hmEmail], [interviewerEmail], liveApplyToken),
      })
      .eq('id', assignedJob.id)

    await adminPage.reload({ waitUntil: 'networkidle' })
    const meterText28 = await assignedCard.locator('[data-role-check-meter="true"]').innerText()
    assert.ok(
      meterText28.includes('0 of 25 Applicant ID Checks remaining'),
      `Expected "0 of 25 Applicant ID Checks remaining" at 28 used, got: ${meterText28}`
    )
    assert.equal(await assignedCard.locator('[data-id-check-warning="depleted"]').count(), 1)
    const rolesBody28 = await adminPage.locator('body').innerText()
    assert.ok(!/-\d+\s+of|grace|\+10/i.test(rolesBody28), 'UI must never show negative remaining or +10')

    // Logged-out visitor on /apply/[token] during grace window (28/25, hardCapRemaining=7) sees normal intake form
    const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const guestPage = await guestCtx.newPage()
    await guestPage.goto(`${baseUrl}/apply/${encodeURIComponent(liveApplyToken)}`, { waitUntil: 'networkidle' })
    assert.equal(
      await guestPage.locator('[data-capacity-paused-banner="true"]').count(),
      0,
      'Public /apply/[token] should NOT show paused banner during hidden grace window (28/25)'
    )
    assert.equal(await guestPage.locator('#apply-email').count(), 1, 'Guest intake form should remain active during grace window')
    recordPass('A2: Role at 28/25 used shows 0 remaining + Top-Up Needed banner while /apply/[token] remains seamless')

    // A3: Natural Top-Up Reconciliation (+25 pack added while 28 used -> 50 - 28 = 22 remaining)
    await sbAdmin
      .from('jobs')
      .update({
        structured_requirements: makeRoleReqs(28, 25, [hmEmail], [interviewerEmail], liveApplyToken),
      })
      .eq('id', assignedJob.id)

    await adminPage.reload({ waitUntil: 'networkidle' })
    const meterTextReconciled = await assignedCard.locator('[data-role-check-meter="true"]').innerText()
    assert.ok(
      meterTextReconciled.includes('22 of 50 Applicant ID Checks remaining'),
      `Expected "22 of 50 Applicant ID Checks remaining" after +25 pack at 28 used, got: ${meterTextReconciled}`
    )
    assert.equal(await assignedCard.locator('[data-id-check-warning="depleted"]').count(), 0)
    assert.equal(await assignedCard.locator('[data-id-check-warning="low"]').count(), 0)
    recordPass('A3: Natural top-up reconciliation (+25 pack at 28 used -> 22 of 50 remaining)')

    // A4: True Hard Cap (35/25 used, assignedPackChecks=0, hardCapRemaining=0)
    await sbAdmin
      .from('jobs')
      .update({
        structured_requirements: makeRoleReqs(35, 0, [hmEmail], [interviewerEmail], liveApplyToken),
      })
      .eq('id', assignedJob.id)

    await guestPage.reload({ waitUntil: 'networkidle' })
    assert.equal(
      await guestPage.locator('[data-capacity-paused-banner="true"]').count(),
      1,
      'Public /apply/[token] MUST show polite capacity-paused banner at hard cap (35/25)'
    )
    const guestIntakeRes = await guestPage.evaluate(
      async ({ tok, em }) => {
        const r = await fetch('/api/apply/guest-intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tok, fullName: 'Blocked Guest', email: em }),
        })
        return { status: r.status, body: await r.json().catch(() => ({})) }
      },
      { tok: liveApplyToken, em: guestEmail }
    )
    assert.equal(guestIntakeRes.status, 403, `Expected 403 from /api/apply/guest-intake at hard cap, got ${guestIntakeRes.status}`)
    assert.equal(guestIntakeRes.body?.capacityPaused, true)

    // Already-verified Professional STILL gets 1-Click Apply uninterrupted at hard cap (0 checks consumed)
    const proCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: proFreshEmail,
    })
    const proPage = await proCtx.newPage()
    await proPage.goto(`${baseUrl}/apply/${encodeURIComponent(liveApplyToken)}`, { waitUntil: 'networkidle' })
    assert.equal(
      await proPage.locator('[data-capacity-paused-banner="true"]').count(),
      0,
      'Already-verified Professional must NOT be blocked at hard cap'
    )
    const proBody = await proPage.locator('body').innerText()
    assert.ok(
      /1-Click Apply|Submit Verified Application/i.test(proBody),
      'Verified Professional should see 1-Click Apply button uninterrupted'
    )
    await proCtx.close()
    await guestCtx.close()
    recordPass('A4: Hard cap (35/25) blocks unverified intake (UI + API 403) while already-verified Professional applies uninterrupted')

    // =========================================================================
    // PART B — TUNE-UP #4: 4-ROLE ATS HIERARCHY & TEAM HANDOFFS
    // =========================================================================
    // C1: Roles Stretched ID-Check Strip Geometry + Plain-English Capsules (Zero HM/Int/Healthy Capacity/Pre-gated jargon)
    const stripGeo = await adminPage.evaluate(({ assignedId, unassignedId }) => {
      const card = document.querySelector(`[data-role-card-id="${assignedId}"]`)
      const unassignedCard = document.querySelector(`[data-role-card-id="${unassignedId}"]`)
      const actions = card?.querySelector('[data-role-actions-row="true"]')
      const strip = card?.querySelector('[data-role-id-check-strip="true"]')
      if (!actions || !strip) return null
      const aRect = actions.getBoundingClientRect()
      const sRect = strip.getBoundingClientRect()
      return {
        actionsBottom: aRect.bottom,
        stripTop: sRect.top,
        hasRemaining: Boolean(strip.querySelector('[data-id-check-segment="remaining"]')),
        hasAllocated: Boolean(strip.querySelector('[data-id-check-segment="allocated"]')),
        hasUsed: Boolean(strip.querySelector('[data-id-check-segment="used"]')),
        hasTeam: Boolean(strip.querySelector('[data-id-check-segment="team"]')),
        assignedStripText: strip.innerText || '',
        unassignedTeamText:
          unassignedCard?.querySelector('[data-id-check-segment="team"]')?.innerText || '',
        fullPageText: document.body.innerText || '',
      }
    }, { assignedId: assignedJob.id, unassignedId: unassignedJob.id })
    assert.ok(stripGeo, 'Stretched ID-check strip and actions row must both exist')
    assert.ok(
      stripGeo.stripTop >= stripGeo.actionsBottom - 2,
      `ID-check strip (top=${stripGeo.stripTop}) must render underneath action buttons row (bottom=${stripGeo.actionsBottom})`
    )
    assert.ok(
      stripGeo.hasRemaining && stripGeo.hasAllocated && stripGeo.hasUsed && stripGeo.hasTeam,
      'ID-check strip must contain separated Remaining, Allocated, Checks Used, and Assigned Hiring Team segments'
    )
    assert.ok(
      /Checks Used/i.test(stripGeo.assignedStripText) &&
        /Verified applicants/i.test(stripGeo.assignedStripText) &&
        /Assigned Hiring Team/i.test(stripGeo.assignedStripText) &&
        /1 Hiring Manager/i.test(stripGeo.assignedStripText) &&
        /1 Interviewer/i.test(stripGeo.assignedStripText),
      `Expected plain-English Checks Used & Assigned Hiring Team labels, got: ${stripGeo.assignedStripText}`
    )
    assert.ok(
      /Admins & Recruiters/i.test(stripGeo.unassignedTeamText) &&
        /Workspace-wide access/i.test(stripGeo.unassignedTeamText),
      `Expected Admins & Recruiters on unassigned role, got: ${stripGeo.unassignedTeamText}`
    )
    assert.ok(
      !/\b0 HM\b|\b0 Int\b|Healthy Capacity|Pre-gated verified checks/i.test(stripGeo.fullPageText),
      'Roles page must NOT contain 0 HM, 0 Int, Healthy Capacity, or Pre-gated verified checks'
    )
    recordPass('C1: Roles stretched strip renders Checks Used & Assigned Hiring Team cleanly underneath action buttons with zero jargon')

    // B1 + C2: Admin sees both roles + Unified Team Seats & Role Assignment Matrix (Invite with Name -> Edit Name -> Assign -> Verify propagation -> Remove)
    assert.equal(await adminPage.locator(`[data-role-card-id="${unassignedJob.id}"]`).count(), 1)
    assert.equal(await adminPage.locator(`[data-assign-team-btn="${assignedJob.id}"]`).count(), 1)
    await adminPage.goto(`${baseUrl}/dashboard/employer/company?section=seats`, { waitUntil: 'networkidle' })
    assert.equal(await adminPage.locator('[data-company-readonly-banner="true"]').count(), 0)
    assert.equal(await adminPage.locator('[data-invite-seat-role="true"]').count(), 1)

    // Edit existing Hiring Manager seat Teammate Name to "Maya Patel"
    await adminPage.locator(`[data-seat-name-input="${hmEmail}"]`).fill('Maya Patel')

    // Invite a new seat with Teammate Name "Jordan Lee"
    const matrixEmail = `e2e.w2.matrix.${runId}@e2ewave2.com`
    await adminPage.locator('[data-invite-seat-name="true"]').fill('Jordan Lee')
    await adminPage.locator('input[placeholder="teammate@company.com"]').fill(matrixEmail)
    await adminPage.locator('[data-invite-seat-role="true"]').selectOption('hiring_manager')
    await adminPage.getByRole('button', { name: /\+ Invite Seat/i }).click()
    await adminPage.locator(`[data-seat-row-email="${matrixEmail}"]`).waitFor({ state: 'visible', timeout: 15000 })

    // Toggle active role assignment in the matrix and save (persists both Jordan Lee & Maya Patel)
    const roleChip = adminPage.locator(`[data-matrix-role-chip="${matrixEmail}:${assignedJob.id}"]`)
    await roleChip.click()
    assert.equal(await roleChip.getAttribute('data-assigned'), 'true')
    await adminPage.locator('[data-save-seats-matrix="true"]').click()
    await adminPage.getByText(/Team seat roles, booking links, and per-role assignments saved/i).waitFor({ state: 'visible', timeout: 15000 })

    // Modify seat role from Hiring Manager -> Interviewer and save again
    await adminPage.locator(`[data-seat-role-select="${matrixEmail}"]`).selectOption('interviewer')
    await adminPage.locator('[data-save-seats-matrix="true"]').click()
    await adminPage.getByText(/Team seat roles, booking links, and per-role assignments saved/i).waitFor({ state: 'visible', timeout: 15000 })

    // Verify /dashboard/employer/roles reflects both matrix assignment AND Teammate Names ("Jordan Lee" & "Maya Patel") in Box 4 + Assign Team modal
    await adminPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle' })
    const box4TextAfterSync = await adminPage
      .locator(`[data-role-card-id="${assignedJob.id}"] [data-id-check-segment="team"]`)
      .innerText()
    assert.ok(
      box4TextAfterSync.includes('Maya Patel') || box4TextAfterSync.includes('Jordan Lee'),
      `Roles Box 4 must display Teammate Names, got: ${box4TextAfterSync}`
    )
    await adminPage.locator(`[data-assign-team-btn="${assignedJob.id}"]`).click()
    const teamModalText = await adminPage.locator('[role="dialog"]').innerText()
    assert.ok(
      teamModalText.includes('Jordan Lee') && teamModalText.includes('Maya Patel') && teamModalText.includes(matrixEmail),
      'Roles Assign Team modal must display Teammate Names alongside emails'
    )
    await adminPage.getByRole('button', { name: /^Cancel$/i }).click()

    // Return to Team Seats and Remove Seat cleanly
    await adminPage.goto(`${baseUrl}/dashboard/employer/company?section=seats`, { waitUntil: 'networkidle' })
    await adminPage.locator(`[data-remove-seat-btn="${matrixEmail}"]`).click()
    await adminPage.locator(`[data-seat-row-email="${matrixEmail}"]`).waitFor({ state: 'detached', timeout: 15000 })
    recordPass('C2: Team Seats Matrix Teammate Name invite/edit, role assignment, Roles sync, and Remove Seat verified')

    // C4a: Single-open sticky-safe accordion on /dashboard/employer/company
    for (const sec of ['portal', 'verification', 'support']) {
      await adminPage.locator(`[data-accordion-trigger="${sec}"]`).click()
      await adminPage.waitForTimeout(300)
      const openCount = await adminPage.locator('[data-accordion-section][data-open="true"]').count()
      assert.equal(openCount, 1, `Company accordion must keep strictly 1 panel open (got ${openCount})`)
      const triggerTop = await adminPage
        .locator(`[data-accordion-trigger="${sec}"]`)
        .evaluate((el) => el.getBoundingClientRect().top)
      assert.ok(triggerTop >= 70, `Company accordion header "${sec}" clipped under sticky nav (top=${triggerTop})`)
    }

    // C4b: Single-open sticky-safe accordion on /dashboard/employer/membership
    await adminPage.goto(`${baseUrl}/dashboard/employer/membership`, { waitUntil: 'networkidle' })
    for (const sec of ['roles', 'bridge_packs', 'workspace']) {
      await adminPage.locator(`[data-accordion-trigger="${sec}"]`).click()
      await adminPage.waitForTimeout(300)
      const openCount = await adminPage.locator('[data-accordion-section][data-open="true"]').count()
      assert.equal(openCount, 1, `Employer Membership accordion must keep strictly 1 panel open (got ${openCount})`)
      const triggerTop = await adminPage
        .locator(`[data-accordion-trigger="${sec}"]`)
        .evaluate((el) => el.getBoundingClientRect().top)
      assert.ok(triggerTop >= 70, `Membership accordion header "${sec}" clipped under sticky nav (top=${triggerTop})`)
    }

    // C3: Dossier Sticky Applicant Header + Handoff Edit & Cancel + Container Accordion
    await adminPage.goto(`${baseUrl}/dashboard/employer/pipeline`, { waitUntil: 'networkidle' })
    const adminAppCard = adminPage.locator(`[data-app-id="${appRow.id}"]`)
    await adminAppCard.waitFor({ state: 'visible', timeout: 15000 })
    await adminAppCard.getByRole('button', { name: /Dossier/i }).click()
    await adminPage.locator('[data-dossier-sticky-header="true"]').waitFor({ state: 'visible', timeout: 15000 })

    // Assign a handoff to Hiring Manager ("Maya Patel"), verify Teammate Name displays, Edit its focus/note, then Cancel Handoff
    const hmChip = adminPage.locator(`[data-assign-interviewer-chip="${hmEmail}"]`)
    assert.ok(
      (await hmChip.innerText()).includes('Maya Patel'),
      'Pipeline quick-assign chip must display Teammate Name "Maya Patel"'
    )
    await hmChip.click()
    await adminPage.waitForTimeout(400)
    const hmHandoffRow = adminPage.locator('[data-handoff-row]').filter({ hasText: 'Maya Patel' }).first()
    await hmHandoffRow.waitFor({ state: 'visible', timeout: 15000 })
    await hmHandoffRow.locator('[data-edit-handoff-btn]').click()
    await adminPage.locator('[data-edit-handoff-focus="true"]').fill('Architecture Deep Dive')
    await adminPage.locator('[data-edit-handoff-note="true"]').fill('Focus on distributed Postgres scaling')
    await adminPage.locator('[data-save-handoff-edit="true"]').click()
    await adminPage.getByText('Architecture Deep Dive').waitFor({ state: 'visible', timeout: 15000 })
    await hmHandoffRow.locator('[data-cancel-handoff-btn]').click()
    await hmHandoffRow.waitFor({ state: 'detached', timeout: 15000 })

    // Expand Dossier accordion sections sequentially and scroll body to bottom -> assert pinned header stays visible!
    for (const sec of ['booking', 'scorecard', 'offer']) {
      await adminPage.locator(`[data-wave2-trigger="${sec}"]`).click()
      await adminPage.waitForTimeout(250)
      const openWave2 = await adminPage.locator('[data-wave2-section][data-open="true"]').count()
      assert.equal(openWave2, 1, `Dossier accordion must keep strictly 1 panel open (got ${openWave2})`)
    }
    const stickyGeo = await adminPage.evaluate(() => {
      const body = document.querySelector('[data-dossier-scroll-body="true"]')
      const header = document.querySelector('[data-dossier-sticky-header="true"]')
      const closeBtn = document.querySelector('[data-dossier-close-btn="true"]')
      if (!body || !header || !closeBtn) return null
      body.scrollTop = body.scrollHeight
      const hRect = header.getBoundingClientRect()
      const cRect = closeBtn.getBoundingClientRect()
      return {
        headerTop: hRect.top,
        headerBottom: hRect.bottom,
        closeTop: cRect.top,
        closeBottom: cRect.bottom,
        scrolledTop: body.scrollTop,
      }
    })
    assert.ok(stickyGeo, 'Dossier sticky header, close button, and scroll body must exist')
    assert.ok(
      stickyGeo.headerTop >= 0 && stickyGeo.headerBottom <= 220,
      `Dossier applicant header must stay pinned at top when scrolled (top=${stickyGeo.headerTop}, bottom=${stickyGeo.headerBottom})`
    )
    assert.ok(
      stickyGeo.closeTop >= 0 && stickyGeo.closeBottom <= 220,
      `Dossier Close X button must stay pinned at top when scrolled (top=${stickyGeo.closeTop}, bottom=${stickyGeo.closeBottom})`
    )
    await adminPage.locator('[data-dossier-close-btn="true"]').click()
    await adminCtx.close()
    recordPass('B1 + C3: Admin access, Dossier sticky applicant header, handoff Edit/Cancel, and Dossier single-open accordion verified')

    // C4c: Single-open sticky-safe accordion on /dashboard/profile (Professional)
    const proProfileCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: proFreshEmail,
    })
    const proProfilePage = await proProfileCtx.newPage()
    await proProfilePage.goto(`${baseUrl}/dashboard/profile`, { waitUntil: 'networkidle' })
    for (const pKey of ['preferences', 'skills', 'resume']) {
      await proProfilePage.locator(`[data-profile-trigger="${pKey}"]`).click()
      await proProfilePage.waitForTimeout(300)
      const openProfCount = await proProfilePage.locator('[data-profile-panel][data-open="true"]').count()
      assert.equal(openProfCount, 1, `Profile accordion must keep strictly 1 panel open (got ${openProfCount})`)
      const pTop = await proProfilePage
        .locator(`[data-profile-trigger="${pKey}"]`)
        .evaluate((el) => el.getBoundingClientRect().top)
      assert.ok(pTop >= 70, `Profile accordion header "${pKey}" clipped under sticky nav (top=${pTop})`)
    }
    await proProfileCtx.close()
    recordPass('C4: Sitewide single-open sticky-safe accordions verified across Company, Membership, Dossier, and Profile')

    // B2: Recruiter / HR sees all roles + read-only Billing & Company + 403 on checkout mutation
    const recCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: recruiterEmail,
    })
    const recPage = await recCtx.newPage()
    await recPage.goto(`${baseUrl}/dashboard/employer/membership`, { waitUntil: 'networkidle' })
    await recPage.locator('[data-billing-readonly-banner="true"]').waitFor({ state: 'visible', timeout: 15000 })
    const recCheckoutRes = await recPage.evaluate(async () => {
      const r = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: 'bridge_pack_25' }),
      })
      return { status: r.status, body: await r.json().catch(() => ({})) }
    })
    assert.equal(recCheckoutRes.status, 403, `Recruiter checkout mutation must return 403, got ${recCheckoutRes.status}`)
    await recPage.goto(`${baseUrl}/dashboard/employer/company?section=seats`, { waitUntil: 'networkidle' })
    await recPage.locator('[data-company-readonly-banner="true"]').waitFor({ state: 'visible', timeout: 15000 })
    await recCtx.close()
    recordPass('B2: Recruiter / HR has view-only Billing & Company access and 403 on billing mutations')

    // B3: Hiring Manager sees ONLY Assigned Role, blocked from Billing & Company, can move stages on Assigned Role
    const hmCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: hmEmail,
    })
    const hmPage = await hmCtx.newPage()
    await hmPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle' })
    assert.equal(await hmPage.locator(`[data-role-card-id="${assignedJob.id}"]`).count(), 1, 'HM must see Assigned Role')
    assert.equal(await hmPage.locator(`[data-role-card-id="${unassignedJob.id}"]`).count(), 0, 'HM must NOT see Unassigned Role')
    assert.equal(await hmPage.getByRole('button', { name: /\+ New Role/i }).count(), 0, 'HM must NOT see + New Role')
    assert.equal(await hmPage.locator('a[href="/dashboard/employer/company"]').count(), 0, 'HM nav must hide Company & Portal')

    await hmPage.goto(`${baseUrl}/dashboard/employer/membership`, { waitUntil: 'networkidle' })
    await hmPage.locator('[data-billing-access-restricted="true"]').waitFor({ state: 'visible', timeout: 15000 })

    await hmPage.goto(`${baseUrl}/dashboard/employer/company`, { waitUntil: 'networkidle' })
    assert.ok(!hmPage.url().includes('/dashboard/employer/company'), `HM must be redirected away from /company, stayed on ${hmPage.url()}`)

    await hmPage.goto(`${baseUrl}/dashboard/employer/pipeline`, { waitUntil: 'networkidle' })
    const hmCard = hmPage.locator(`[data-app-id="${appRow.id}"]`)
    await hmCard.waitFor({ state: 'visible', timeout: 15000 })
    assert.ok((await hmCard.locator('[data-stage-btn]').count()) > 0, 'HM must have stage-move buttons on assigned role')
    await hmCtx.close()
    recordPass('B3: Hiring Manager scoped to Assigned Role, blocked from Billing/Company, retains pipeline stage control')

    // B4: Interviewer nav hides Roles/Search/Company/Reporting/Billing, redirected from /roles, no stage buttons,
    //     submits own scorecard, and compensation/offer ($185,000) completely masked!
    const intCtx = await createAuthenticatedContext(browser, {
      baseUrl,
      sbAdmin,
      sbUrl,
      sbAnonKey,
      email: interviewerEmail,
    })
    const intPage = await intCtx.newPage()
    await intPage.goto(`${baseUrl}/dashboard/employer/roles`, { waitUntil: 'networkidle' })
    assert.ok(intPage.url().includes('/dashboard/employer/pipeline'), `Interviewer must be redirected from /roles to /pipeline, got ${intPage.url()}`)

    assert.equal(await intPage.locator('a[href="/dashboard/employer/roles"]').count(), 0, 'Interviewer nav must hide Roles')
    assert.equal(await intPage.locator('a[href="/dashboard/employer/search"]').count(), 0, 'Interviewer nav must hide Talent Directory')
    assert.equal(await intPage.locator('a[href="/dashboard/employer/company"]').count(), 0, 'Interviewer nav must hide Company & Portal')
    assert.equal(await intPage.locator('a[href="/dashboard/employer/reporting"]').count(), 0, 'Interviewer nav must hide Reporting')

    const intCard = intPage.locator(`[data-app-id="${appRow.id}"]`)
    await intCard.waitFor({ state: 'visible', timeout: 15000 })
    assert.equal(await intCard.locator('[data-stage-btn]').count(), 0, 'Interviewer must NOT see stage-move buttons')

    // Open Dossier -> verify offer section & $185,000 compensation are completely absent, and submit own scorecard
    await intCard.getByRole('button', { name: /Wave2 VerifiedPro/i }).click()
    await intPage.locator('[data-wave2-section="scorecard"]').waitFor({ state: 'visible', timeout: 15000 })
    assert.equal(await intPage.locator('[data-wave2-section="offer"]').count(), 0, 'Interviewer must NOT see Formal Offer section')
    assert.equal(await intPage.locator('[data-wave2-section="booking"]').count(), 0, 'Interviewer must NOT see Booking Invite section')
    const dossierText = await intPage.locator('body').innerText()
    assert.ok(!dossierText.includes('$185,000') && !dossierText.includes('$165k'), 'Interviewer dossier must mask all compensation figures')

    // Expand Scorecard section & save own scorecard
    await intPage.locator('[data-wave2-section="scorecard"] button').first().click()
    await intPage.locator('input[name="scorecard_takeaway"]').fill('Strong TypeScript architecture and clear communication.')
    await intPage.locator('[data-save-scorecard="true"]').click()
    await intPage.getByText(/Strong TypeScript architecture and clear communication/i).waitFor({ state: 'visible', timeout: 15000 })
    await intCtx.close()
    recordPass('B4: Interviewer nav/routes locked, stage-moves hidden, compensation/offer masked, own scorecard saved')

    console.log(`\n[WAVE 2 E2E PASS] ${results.length}/${results.length} assertions passed.`)
  } finally {
    if (browser) {
      try { await browser.close() } catch {}
    }
    for (const appId of createdAppIds) {
      try { await sbAdmin.from('applications').delete().eq('id', appId) } catch {}
    }
    for (const jobId of createdJobIds) {
      try { await sbAdmin.from('jobs').delete().eq('id', jobId) } catch {}
    }
    if (createdOrgId) {
      try { await sbAdmin.from('organization_members').delete().eq('organization_id', createdOrgId) } catch {}
      try { await sbAdmin.from('organizations').delete().eq('id', createdOrgId) } catch {}
    }
    for (const uid of createdUserIds) {
      try { await sbAdmin.from('profiles').delete().eq('id', uid) } catch {}
      try { await sbAdmin.auth.admin.deleteUser(uid) } catch {}
    }
  }
}

main().catch((err) => {
  console.error('\n[WAVE 2 E2E FAILED]', err)
  process.exit(1)
})
