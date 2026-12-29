#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'public', 'media', 'kb')
const BASE_URL = 'http://localhost:3000'

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local')
  if (!fs.existsSync(envPath)) return
  const raw = fs.readFileSync(envPath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const k = trimmed.slice(0, eq).trim()
    let v = trimmed.slice(eq + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1)
    }
    if (!process.env[k]) process.env[k] = v
  }
}

async function createAuthenticatedContext(browser, { sbAdmin, sbUrl, sbAnonKey, email }) {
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

  const parsedUrl = new URL(BASE_URL)
  const context = await browser.newContext({
    viewport: { width: 1400, height: 880 },
    deviceScaleFactor: 2,
  })

  const maxAge = 12 * 60 * 60
  await context.addCookies([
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
  ])
  return context
}

/**
 * Inject crisp high-contrast highlight boxes, numbered pills, and SVG arrows
 * pointing directly at live DOM elements before taking a screenshot.
 * Each annotation: { step: '1', label: 'Click New Role', selector?: string, text?: string, offset?: { dx, dy }, color?: '#10b981' | '#38bdf8' | '#f59e0b' | '#f43f5e' }
 */
async function annotateAndCapture(page, filename, annotations = [], options = {}) {
  const outPath = path.join(OUT_DIR, filename)

  // Clear any prior overlay
  await page.evaluate(() => {
    const old = document.getElementById('__ss_kb_annotation_overlay__')
    if (old) old.remove()
  })

  if (options.scrollToY !== undefined) {
    await page.evaluate((y) => window.scrollTo(0, y), options.scrollToY)
    await page.waitForTimeout(250)
  }

  // Resolve bounding boxes of each target in viewport coordinates
  const resolved = []
  for (const ann of annotations) {
    let box = null
    try {
      let loc = null
      if (ann.selector) {
        loc = page.locator(ann.selector).first()
      } else if (ann.text) {
        loc = page.getByText(ann.text, { exact: Boolean(ann.exact) }).first()
      }
      if (loc && (await loc.count()) > 0) {
        if (ann.scrollIntoView) {
          await loc.scrollIntoViewIfNeeded().catch(() => {})
          await page.waitForTimeout(150)
        }
        box = await loc.boundingBox()
      }
    } catch {}
    if (box && box.width > 0 && box.height > 0) {
      resolved.push({
        step: ann.step,
        label: ann.label,
        color: ann.color || '#10b981',
        dx: ann.dx ?? 0,
        dy: ann.dy ?? -54,
        box,
      })
    }
  }

  await page.evaluate((items) => {
    // Hide Next.js dev badge during clean screenshot capture
    const styleHide = document.createElement('style')
    styleHide.id = '__ss_kb_hide_dev__'
    styleHide.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'
    document.head.appendChild(styleHide)

    const overlay = document.createElement('div')
    overlay.id = '__ss_kb_annotation_overlay__'
    overlay.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;'
    document.body.appendChild(overlay)

    const svgNS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(svgNS, 'svg')
    svg.setAttribute('width', String(window.innerWidth))
    svg.setAttribute('height', String(window.innerHeight))
    svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;'

    const defs = document.createElementNS(svgNS, 'defs')
    const colors = ['#10b981', '#38bdf8', '#f59e0b', '#f43f5e']
    for (const c of colors) {
      const marker = document.createElementNS(svgNS, 'marker')
      marker.setAttribute('id', `arrow-${c.replace('#', '')}`)
      marker.setAttribute('viewBox', '0 0 10 10')
      marker.setAttribute('refX', '8')
      marker.setAttribute('refY', '5')
      marker.setAttribute('markerWidth', '7')
      marker.setAttribute('markerHeight', '7')
      marker.setAttribute('orient', 'auto-start-reverse')
      const pathEl = document.createElementNS(svgNS, 'path')
      pathEl.setAttribute('d', 'M 0 1 L 10 5 L 0 9 z')
      pathEl.setAttribute('fill', c)
      marker.appendChild(pathEl)
      defs.appendChild(marker)
    }
    svg.appendChild(defs)
    overlay.appendChild(svg)

    const vw = window.innerWidth
    const vh = window.innerHeight

    for (const item of items) {
      const { box, step, label, color, dx, dy } = item
      const pad = 5

      // 1. Highlight ring around the actual UI element
      const ring = document.createElement('div')
      ring.style.cssText = `
        position:fixed;
        left:${Math.max(2, box.x - pad)}px;
        top:${Math.max(2, box.y - pad)}px;
        width:${box.width + pad * 2}px;
        height:${box.height + pad * 2}px;
        border:3px solid ${color};
        border-radius:10px;
        box-shadow:0 0 0 3px rgba(2,6,23,0.75), 0 0 18px ${color}88;
        background:${color}14;
      `
      overlay.appendChild(ring)

      // 2. Compute label pill position
      const cx = box.x + box.width / 2
      const cy = box.y + box.height / 2
      const estW = Math.min(300, Math.max(150, label.length * 7.8 + 46))
      const estH = 34
      let lx = cx + dx - estW / 2
      let ly = dy < 0 ? box.y + dy - estH / 2 : box.y + box.height + dy - estH / 2
      lx = Math.max(12, Math.min(vw - estW - 12, lx))
      ly = Math.max(12, Math.min(vh - estH - 12, ly))

      const pill = document.createElement('div')
      pill.style.cssText = `
        position:fixed;
        left:${lx}px;
        top:${ly}px;
        display:inline-flex;
        align-items:center;
        gap:8px;
        padding:6px 12px 6px 8px;
        border-radius:9999px;
        background:#020617;
        border:2px solid ${color};
        color:#ffffff;
        font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
        font-size:13px;
        font-weight:800;
        letter-spacing:0.01em;
        box-shadow:0 10px 28px rgba(0,0,0,0.75);
        white-space:nowrap;
      `
      const badge = document.createElement('span')
      badge.textContent = step
      badge.style.cssText = `
        display:inline-flex;
        align-items:center;
        justify-content:center;
        width:22px;
        height:22px;
        border-radius:9999px;
        background:${color};
        color:#020617;
        font-size:12px;
        font-weight:900;
      `
      const txt = document.createElement('span')
      txt.textContent = label
      pill.appendChild(badge)
      pill.appendChild(txt)
      overlay.appendChild(pill)

      // 3. Curved SVG arrow from pill edge to target ring edge
      const pillRect = pill.getBoundingClientRect()
      const startX = pillRect.left + pillRect.width / 2
      const startY = pillRect.top + pillRect.height / 2 < cy ? pillRect.bottom + 2 : pillRect.top - 2
      const endX = cx
      const endY = startY < cy ? box.y - pad - 3 : box.y + box.height + pad + 3
      const midX = (startX + endX) / 2
      const midY = (startY + endY) / 2 - (startX === endX ? 0 : 12)

      // Dark halo behind arrow for crisp contrast on dark/light backgrounds
      const halo = document.createElementNS(svgNS, 'path')
      halo.setAttribute('d', `M ${startX} ${startY} Q ${midX} ${midY} ${endX} ${endY}`)
      halo.setAttribute('fill', 'none')
      halo.setAttribute('stroke', '#020617')
      halo.setAttribute('stroke-width', '6')
      halo.setAttribute('stroke-linecap', 'round')
      svg.appendChild(halo)

      const arrow = document.createElementNS(svgNS, 'path')
      arrow.setAttribute('d', `M ${startX} ${startY} Q ${midX} ${midY} ${endX} ${endY}`)
      arrow.setAttribute('fill', 'none')
      arrow.setAttribute('stroke', color)
      arrow.setAttribute('stroke-width', '3')
      arrow.setAttribute('stroke-linecap', 'round')
      arrow.setAttribute('marker-end', `url(#arrow-${color.replace('#', '')})`)
      svg.appendChild(arrow)
    }
  }, resolved)

  await page.waitForTimeout(150)
  await page.screenshot({ path: outPath, fullPage: false })

  // Clean up overlay
  await page.evaluate(() => {
    const old = document.getElementById('__ss_kb_annotation_overlay__')
    if (old) old.remove()
    const st = document.getElementById('__ss_kb_hide_dev__')
    if (st) st.remove()
  })

  console.log(`[CAPTURED] ${filename} (${resolved.length}/${annotations.length} arrows placed)`)
}

async function main() {
  loadEnvLocal()
  fs.mkdirSync(OUT_DIR, { recursive: true })

  const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const sbAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const sbServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!sbUrl || !sbAnonKey || !sbServiceKey) {
    throw new Error('Missing Supabase env vars in .env.local')
  }

  const sbAdmin = createClient(sbUrl, sbServiceKey)
  const { data: usersList } = await sbAdmin.auth.admin.listUsers({ perPage: 200 })
  const users = usersList?.users || []

  // Find demo employer and a verified professional
  const empUser =
    users.find((u) => (u.email || '').toLowerCase() === 'apex.hiring.demo@specialsauce.io') ||
    users.find((u) => (u.user_metadata?.role || '').toLowerCase() === 'employer')
  const proUser =
    users.find((u) => (u.email || '').toLowerCase().includes('alex') && (u.user_metadata?.role || 'candidate') !== 'employer') ||
    users.find((u) => (u.user_metadata?.role || 'candidate') === 'candidate')

  console.log('Using Employer:', empUser?.email, '| Professional:', proUser?.email)

  const browser = await chromium.launch({ headless: true })

  try {
    // ── 1. PUBLIC PAGES (No auth needed) ──────────────────────────────────
    const pubCtx = await browser.newContext({ viewport: { width: 1400, height: 880 }, deviceScaleFactor: 2 })
    const pubPage = await pubCtx.newPage()

    // Public: /gift
    await pubPage.goto(`${BASE_URL}/gift`, { waitUntil: 'networkidle', timeout: 30000 })
    await pubPage.waitForTimeout(500)
    await annotateAndCapture(pubPage, 'public-gift-vouchers.png', [
      { step: '1', label: 'Pick a voucher pack (1, 5, 10, or 25)', text: '5 Vouchers', color: '#38bdf8', dy: -58 },
      { step: '2', label: 'Complete Guest Stripe Checkout (no account)', selector: 'button[type="submit"], button:has-text("Checkout"), button:has-text("Buy")', color: '#10b981', dy: 58 },
    ])

    // Public: /login
    await pubPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 30000 })
    await pubPage.waitForTimeout(500)
    await annotateAndCapture(pubPage, 'public-login-recovery.png', [
      { step: '1', label: 'Reset password via single-use email link', text: 'Forgot password?', color: '#f59e0b', dy: -54, dx: 90 },
      { step: '2', label: 'Sign in with 2-Step 6-digit email OTP', selector: 'button[type="submit"]', color: '#10b981', dy: 56 },
      { step: '3', label: 'Find your masked email hint', text: 'Forgot which email', color: '#38bdf8', dy: 56, dx: 120 },
    ])
    await pubCtx.close()

    // ── 2. EMPLOYER ATS SCREENSHOTS ───────────────────────────────────────
    if (empUser?.email) {
      const empCtx = await createAuthenticatedContext(browser, {
        sbAdmin,
        sbUrl,
        sbAnonKey,
        email: empUser.email,
      })
      const empPage = await empCtx.newPage()

      // ATS-01 & ATS-04: /dashboard/employer/company (Careers Portal + Team Seats)
      await empPage.goto(`${BASE_URL}/dashboard/employer/company`, { waitUntil: 'networkidle', timeout: 30000 })
      await empPage.waitForTimeout(700)

      // Careers Portal tab (default)
      await annotateAndCapture(empPage, 'ats4-careers-portal.png', [
        { step: '1', label: 'Switch between Careers Portal & Team Seats', text: 'Company Profile', color: '#38bdf8', dy: -52, dx: 80 },
        { step: '2', label: 'Set your public /careers/[slug] URL', selector: 'input[placeholder*="apex"], input[name*="slug"]', color: '#10b981', dy: 56 },
      ])

      // Click Team Seats tab
      const teamTab = empPage.locator('[role="tab"]:has-text("Team Seats"), button:has-text("Team Seats")').first()
      if ((await teamTab.count()) > 0) {
        await teamTab.click()
        await empPage.waitForTimeout(700)
        await annotateAndCapture(empPage, 'ats1-team-seats.png', [
          { step: '1', label: 'Invite teammates ($0/user unlimited)', text: 'Invite', color: '#10b981', dy: -52 },
          { step: '2', label: 'Switch to Custom Roles or Recusals', selector: '[data-rbac-tab="roles"]', color: '#38bdf8', dy: -52 },
          { step: '3', label: 'Copy personal Ref: r_... link', text: 'Copy Referral', color: '#f59e0b', dy: 54 },
        ])

        // Click Custom Roles sub-tab
        const rolesSubTab = empPage.locator('[data-rbac-tab="roles"]').first()
        if ((await rolesSubTab.count()) > 0) {
          await rolesSubTab.click()
          await empPage.waitForTimeout(500)
          await annotateAndCapture(empPage, 'ats2-custom-roles-recusals.png', [
            { step: '1', label: 'Build Named Custom Roles here', selector: '[data-rbac-tab="roles"]', color: '#10b981', dy: -52 },
            { step: '2', label: 'Add Conflict-of-Interest Recusals here', selector: '[data-rbac-tab="recusals"]', color: '#f59e0b', dy: -52, dx: 60 },
          ])
        }
      }

      // ATS-03: /dashboard/employer/roles (Roles + 4-Tab Role Builder)
      await empPage.goto(`${BASE_URL}/dashboard/employer/roles`, { waitUntil: 'networkidle', timeout: 30000 })
      await empPage.waitForTimeout(700)

      // Capture Roles workspace + Share & QR Kit if button exists
      const shareBtn = empPage.locator('button:has-text("Share"), button:has-text("QR")').first()
      if ((await shareBtn.count()) > 0) {
        await shareBtn.click()
        await empPage.waitForTimeout(500)
        await annotateAndCapture(empPage, 'ats4-share-qr-kit.png', [
          { step: '1', label: 'Copy direct /apply/[token] link', text: 'Copy', color: '#10b981', dy: -50 },
          { step: '2', label: 'Copy your personal Referral link', text: 'Referral', color: '#f59e0b', dy: 52 },
        ])
        await empPage.keyboard.press('Escape').catch(() => {})
        await empPage.waitForTimeout(300)
      }

      // Open New Role builder if button exists
      const newRoleBtn = empPage.locator('button:has-text("New Role"), button:has-text("Create Role"), a:has-text("New Role")').first()
      if ((await newRoleBtn.count()) > 0) {
        await newRoleBtn.click()
        await empPage.waitForTimeout(700)
      }
      await annotateAndCapture(empPage, 'ats3-role-builder.png', [
        { step: '1', label: 'Complete all 4 Role Builder folder tabs', selector: '[role="tablist"]', color: '#10b981', dy: -52 },
        { step: '2', label: 'Use AI Job Auto-Fill or enter basics', text: 'Auto-Fill', color: '#38bdf8', dy: 56 },
      ])

      // ATS-05 & ATS-09: /dashboard/employer/directory
      await empPage.goto(`${BASE_URL}/dashboard/employer/directory`, { waitUntil: 'networkidle', timeout: 30000 })
      await empPage.waitForTimeout(700)
      await annotateAndCapture(empPage, 'ats5-talent-directory.png', [
        { step: '1', label: 'Switch between Ecosystem Talent & On-File Archive', text: 'On-File', color: '#38bdf8', dy: -52, dx: 60 },
        { step: '2', label: 'Filter verified skills & TrueFit™ match', selector: 'input[type="search"], input[type="text"]', color: '#10b981', dy: 56 },
      ])

      // ATS-06, ATS-07, ATS-12: /dashboard/employer/pipeline
      await empPage.goto(`${BASE_URL}/dashboard/employer/pipeline`, { waitUntil: 'networkidle', timeout: 30000 })
      await empPage.waitForTimeout(800)

      // Click first applicant card ("Profile →") to open Triple-Pane Dossier
      const firstCard = empPage.locator('button:has-text("Profile →"), button:has-text("Open Dossier"), button:has-text("View Dossier")').first()
      if ((await firstCard.count()) > 0) {
        await firstCard.click()
        await empPage.waitForTimeout(800)
      }
      await annotateAndCapture(empPage, 'ats6-pipeline-triple-pane.png', [
        { step: '1', label: 'Switch across 6 Dossier folder tabs', selector: '[role="tablist"]', color: '#10b981', dy: -50 },
        { step: '2', label: 'Open Side-by-Side PDF Resume drawer', selector: '[data-toggle-resume-preview="true"]', color: '#f59e0b', dy: 54 },
      ])

      // Booking tab inside Dossier (use [role="tab"] only so it doesn't click background pipeline stage buttons)
      const bookingTab = empPage.locator('[role="tab"]:has-text("Booking"), [role="tab"]:has-text("Schedule")').first()
      if ((await bookingTab.count()) > 0) {
        await bookingTab.click({ timeout: 5000 }).catch(() => {})
        await empPage.waitForTimeout(600)
        await annotateAndCapture(empPage, 'ats7-interview-scheduling.png', [
          { step: '1', label: 'Open Booking tab inside Dossier', selector: '[role="tab"]:has-text("Booking"), [role="tab"]:has-text("Schedule")', color: '#38bdf8', dy: -50 },
          { step: '2', label: 'Pick Direct .ics Invite, Propose 1–3 Slots, or Link', text: 'Direct Invite', color: '#10b981', dy: 54 },
        ])
      }

      // Offer tab inside Dossier
      const offerTab = empPage.locator('[role="tab"]:has-text("Offer")').first()
      if ((await offerTab.count()) > 0) {
        await offerTab.click({ timeout: 5000 }).catch(() => {})
        await empPage.waitForTimeout(600)
        await annotateAndCapture(empPage, 'ats12-offer-payroll.png', [
          { step: '1', label: 'Open Offer tab (masked from Interviewers)', selector: '[role="tab"]:has-text("Offer")', color: '#10b981', dy: -50 },
          { step: '2', label: 'Choose W-2, Contract-to-Hire, or 1099/C2C', text: 'Contract-to-Hire', color: '#38bdf8', dy: 54 },
        ])
      }

      // Close Dossier before opening Secure Chat
      await empPage.keyboard.press('Escape').catch(() => {})
      await empPage.waitForTimeout(400)

      // ATS-08: Open Secure Chat Dock
      const chatToggle = empPage.locator('button:has-text("Secure Chat"), [data-secure-chat-toggle]').first()
      if ((await chatToggle.count()) > 0) {
        await chatToggle.click()
        await empPage.waitForTimeout(600)
        await annotateAndCapture(empPage, 'ats8-secure-chat-dock.png', [
          { step: '1', label: 'Internal Hiring Team rooms (never visible to applicants)', text: 'Hiring Team', color: '#10b981', dy: -50 },
          { step: '2', label: 'Direct verified Applicant threads', text: 'Applicants', color: '#38bdf8', dy: -50, dx: 40 },
        ])
        await chatToggle.click().catch(() => {})
        await empPage.waitForTimeout(300)
      }

      // ATS-10 & ATS-11: /dashboard/employer/reporting (General + Advanced BI Studio)
      await empPage.goto(`${BASE_URL}/dashboard/employer/reporting`, { waitUntil: 'networkidle', timeout: 30000 })
      await empPage.waitForTimeout(800)
      await annotateAndCapture(empPage, 'ats10-reporting-general.png', [
        { step: '1', label: 'Switch tabs: General, Team & Referrals, or BI Studio', selector: '[role="tablist"]', color: '#38bdf8', dy: -50 },
        { step: '2', label: 'Export filtered CSV anytime', selector: '[data-export-filtered-csv="true"]', color: '#10b981', dy: 54 },
      ])

      const biTab = empPage.locator('[role="tab"]:has-text("Advanced Studio"), button:has-text("Advanced Studio")').first()
      if ((await biTab.count()) > 0) {
        await biTab.click()
        await empPage.waitForTimeout(700)
        await annotateAndCapture(empPage, 'ats11-advanced-bi.png', [
          { step: '1', label: 'Choose Dataset (Applications, Role Economics, Interviews)', text: '1. DATASET', color: '#10b981', dy: -50 },
          { step: '2', label: 'Pick Group By, Measure & 5 Chart Types', text: '4. CHART TYPE', color: '#38bdf8', dy: -50 },
          { step: '3', label: 'Switch Chart / Pivot / Raw View Mode', text: '5. VIEW MODE', color: '#f59e0b', dy: -50 },
        ], { scrollToY: 320 })
      }

      // ATS-13: /dashboard/employer/billing
      await empPage.goto(`${BASE_URL}/dashboard/employer/billing`, { waitUntil: 'networkidle', timeout: 30000 })
      await empPage.waitForTimeout(700)
      await annotateAndCapture(empPage, 'ats13-billing-runrate.png', [
        { step: '1', label: 'Live Monthly Run-Rate ($99 Workspace + $149/Role)', text: 'Run-Rate', color: '#10b981', dy: -50 },
        { step: '2', label: 'Add non-expiring Reserve ID-Check Packs', text: '+25', color: '#f59e0b', dy: 54 },
        { step: '3', label: 'Manage cards & download PDF invoices', text: 'Invoices', color: '#38bdf8', dy: 54 },
      ])

      await empCtx.close()
    }

    // ── 3. PROFESSIONAL SCREENSHOTS ───────────────────────────────────────
    if (proUser?.email) {
      const proCtx = await createAuthenticatedContext(browser, {
        sbAdmin,
        sbUrl,
        sbAnonKey,
        email: proUser.email,
      })
      const proPage = await proCtx.newPage()

      // Pro Profile & AI Auto-Fill
      await proPage.goto(`${BASE_URL}/dashboard/profile`, { waitUntil: 'networkidle', timeout: 30000 })
      await proPage.waitForTimeout(700)
      await annotateAndCapture(proPage, 'pro-profile-autofill.png', [
        { step: '1', label: 'Upload unlocked PDF resume for AI Auto-Fill', text: 'Resume', color: '#38bdf8', dy: -50 },
        { step: '2', label: 'Add Preferred Name & structured skills for TrueFit™', text: 'Preferred Name', color: '#10b981', dy: 54 },
      ])

      // Pro Match Preferences & 3-Way Privacy
      await proPage.goto(`${BASE_URL}/dashboard/preferences`, { waitUntil: 'networkidle', timeout: 30000 })
      await proPage.waitForTimeout(700)
      await annotateAndCapture(proPage, 'pro-privacy-dealbreakers.png', [
        { step: '1', label: 'Choose 3-Way Directory Visibility', text: 'Open to Employers', color: '#38bdf8', dy: -50 },
        { step: '2', label: 'Set Minimum Pay & Work Model Dealbreakers', text: 'Minimum', color: '#10b981', dy: 54 },
      ])

      await proCtx.close()
    }
  } finally {
    await browser.close()
  }

  console.log('Done! Saved annotated KB screenshots to', OUT_DIR)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
