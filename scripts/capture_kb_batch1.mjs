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
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq === -1) continue
    const k = t.slice(0, eq).trim()
    let v = t.slice(eq + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[k]) process.env[k] = v
  }
}

async function authContext(browser, sbAdmin, sbUrl, sbAnonKey, email) {
  const { data: linkData } = await sbAdmin.auth.admin.generateLink({ type: 'magiclink', email })
  const cookies = []
  const ssr = createServerClient(sbUrl, sbAnonKey, {
    cookies: { getAll: () => [], setAll: (c) => cookies.push(...c) },
  })
  await ssr.auth.verifyOtp({ token_hash: linkData.properties.hashed_token, type: 'magiclink' })
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2 })
  await ctx.addCookies([
    ...cookies.map((c) => ({
      name: c.name, value: c.value, domain: 'localhost', path: c.options?.path || '/',
      httpOnly: Boolean(c.options?.httpOnly), secure: false, sameSite: 'Lax',
    })),
    {
      name: 'ss_session_policy',
      value: JSON.stringify({ remember: false, exp: Date.now() + 43200000 }),
      domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax',
    },
  ])
  return ctx
}

/**
 * Clean, minimal, laser-accurate annotation:
 * Draws a crisp highlight ring around the exact DOM element + a bold arrow pointing straight at it.
 * Optional short label/step ONLY when helpful (never redundant text repeating what's already on the button).
 * side: 'top' | 'bottom' | 'left' | 'right'
 */
async function pointAndCapture(page, filename, targets) {
  const outPath = path.join(OUT_DIR, filename)

  await page.evaluate(() => {
    document.getElementById('__ss_kb_overlay__')?.remove()
    document.getElementById('__ss_kb_hide_dev__')?.remove()
  })

  const resolved = []
  for (const t of targets) {
    const loc = t.selector ? page.locator(t.selector).first() : page.getByText(t.text, { exact: Boolean(t.exact) }).first()
    const count = await loc.count()
    if (count === 0) {
      console.warn(`  [WARN] Target not found for ${filename}:`, t.selector || t.text)
      continue
    }
    if (t.scroll !== false) {
      await loc.scrollIntoViewIfNeeded().catch(() => {})
      await page.waitForTimeout(200)
    }
    const box = await loc.boundingBox()
    if (!box || box.width === 0 || box.height === 0) {
      console.warn(`  [WARN] Zero boundingBox for ${filename}:`, t.selector || t.text)
      continue
    }
    resolved.push({
      box,
      color: t.color || '#10b981',
      side: t.side || 'left',
      arrowLen: t.arrowLen || 64,
      step: t.step || '',
      label: t.label || '',
    })
  }

  await page.evaluate((items) => {
    const st = document.createElement('style')
    st.id = '__ss_kb_hide_dev__'
    st.textContent = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }'
    document.head.appendChild(st)

    const overlay = document.createElement('div')
    overlay.id = '__ss_kb_overlay__'
    overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;'
    document.body.appendChild(overlay)

    const svgNS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(svgNS, 'svg')
    svg.setAttribute('width', String(window.innerWidth))
    svg.setAttribute('height', String(window.innerHeight))
    svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;'

    const defs = document.createElementNS(svgNS, 'defs')
    for (const c of ['#10b981', '#38bdf8', '#f59e0b', '#f43f5e']) {
      const m = document.createElementNS(svgNS, 'marker')
      m.setAttribute('id', `arr-${c.slice(1)}`)
      m.setAttribute('viewBox', '0 0 10 10')
      m.setAttribute('refX', '8.5')
      m.setAttribute('refY', '5')
      m.setAttribute('markerWidth', '6.5')
      m.setAttribute('markerHeight', '6.5')
      m.setAttribute('orient', 'auto')
      const p = document.createElementNS(svgNS, 'path')
      p.setAttribute('d', 'M 0 1 L 10 5 L 0 9 z')
      p.setAttribute('fill', c)
      m.appendChild(p)
      defs.appendChild(m)
    }
    svg.appendChild(defs)
    overlay.appendChild(svg)

    const pad = 6
    for (const item of items) {
      const { box, color, side, arrowLen, step, label } = item

      // Crisp highlight box around exact element
      const ring = document.createElement('div')
      ring.style.cssText = `
        position:fixed;
        left:${box.x - pad}px;
        top:${box.y - pad}px;
        width:${box.width + pad * 2}px;
        height:${box.height + pad * 2}px;
        border:3px solid ${color};
        border-radius:10px;
        box-shadow:0 0 0 3px rgba(2,6,23,0.8), 0 0 20px ${color}88;
        background:${color}12;
      `
      overlay.appendChild(ring)

      const cx = box.x + box.width / 2
      const cy = box.y + box.height / 2

      let sx = cx, sy = cy, ex = cx, ey = cy
      if (side === 'left') {
        ex = box.x - pad - 4
        ey = cy
        sx = ex - arrowLen
        sy = cy
      } else if (side === 'right') {
        ex = box.x + box.width + pad + 4
        ey = cy
        sx = ex + arrowLen
        sy = cy
      } else if (side === 'top') {
        ex = cx
        ey = box.y - pad - 4
        sx = cx
        sy = ey - arrowLen
      } else {
        ex = cx
        ey = box.y + box.height + pad + 4
        sx = cx
        sy = ey + arrowLen
      }

      // Dark halo + bright arrow
      for (const [stroke, width, marker] of [
        ['#020617', '8', ''],
        [color, '4', `url(#arr-${color.slice(1)})`],
      ]) {
        const line = document.createElementNS(svgNS, 'line')
        line.setAttribute('x1', String(sx))
        line.setAttribute('y1', String(sy))
        line.setAttribute('x2', String(ex))
        line.setAttribute('y2', String(ey))
        line.setAttribute('stroke', stroke)
        line.setAttribute('stroke-width', width)
        line.setAttribute('stroke-linecap', 'round')
        if (marker) line.setAttribute('marker-end', marker)
        svg.appendChild(line)
      }

      // Optional compact badge/label at tail of arrow ONLY if specified
      if (step || label) {
        const tag = document.createElement('div')
        tag.style.cssText = `
          position:fixed;
          display:inline-flex;
          align-items:center;
          gap:6px;
          padding:${label ? '5px 11px 5px 7px' : '4px'};
          border-radius:9999px;
          background:#020617;
          border:2px solid ${color};
          color:#fff;
          font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
          font-size:12px;
          font-weight:800;
          box-shadow:0 8px 24px rgba(0,0,0,0.8);
          white-space:nowrap;
        `
        if (step) {
          const b = document.createElement('span')
          b.textContent = step
          b.style.cssText = `
            display:inline-flex;align-items:center;justify-content:center;
            width:22px;height:22px;border-radius:9999px;background:${color};
            color:#020617;font-size:12px;font-weight:900;
          `
          tag.appendChild(b)
        }
        if (label) {
          const t = document.createElement('span')
          t.textContent = label
          tag.appendChild(t)
        }
        overlay.appendChild(tag)
        const tr = tag.getBoundingClientRect()
        let tx = sx - tr.width / 2
        let ty = sy - tr.height / 2
        if (side === 'left') tx = sx - tr.width - 4
        if (side === 'right') tx = sx + 4
        if (side === 'top') ty = sy - tr.height - 4
        if (side === 'bottom') ty = sy + 4
        tag.style.left = `${Math.max(10, Math.min(window.innerWidth - tr.width - 10, tx))}px`
        tag.style.top = `${Math.max(10, Math.min(window.innerHeight - tr.height - 10, ty))}px`
      }
    }
  }, resolved)

  await page.waitForTimeout(150)
  await page.screenshot({ path: outPath, fullPage: false })

  await page.evaluate(() => {
    document.getElementById('__ss_kb_overlay__')?.remove()
    document.getElementById('__ss_kb_hide_dev__')?.remove()
  })
  console.log(`[CAPTURED] ${filename} (${resolved.length}/${targets.length})`)
}

async function main() {
  loadEnvLocal()
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const sbAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const browser = await chromium.launch({ headless: true })

  try {
    // ── 1. /login: Forgot Password & Forgot Email (2 separate clean captures!) ──
    const pubCtx = await browser.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2 })
    const pubPage = await pubCtx.newPage()
    await pubPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 30000 })
    await pubPage.waitForTimeout(400)

    await pointAndCapture(pubPage, 'login-forgot-password.png', [
      { text: 'Forgot password?', color: '#f59e0b', side: 'right', arrowLen: 72 },
    ])

    await pointAndCapture(pubPage, 'login-forgot-email.png', [
      { text: 'Forgot email?', exact: true, color: '#38bdf8', side: 'right', arrowLen: 72 },
    ])
    await pubCtx.close()

    // ── 2. Authenticated Professional flows (alex.mercer.demo@specialsauce.io) ──
    const proCtx = await authContext(
      browser, sbAdmin, process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'alex.mercer.demo@specialsauce.io'
    )
    const page = await proCtx.newPage()

    // 2a. Dark Slate / Light Slate theme toggle in top-right account menu
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(500)
    const acctMenuBtn = page.locator('button:has-text("alex.mercer.demo")').first()
    await acctMenuBtn.click()
    await page.waitForTimeout(400)
    await pointAndCapture(page, 'theme-light-dark-toggle.png', [
      { selector: 'button:has-text("Light Slate"), button:has-text("Dark Slate")', color: '#38bdf8', side: 'left', arrowLen: 80, scroll: false },
    ])
    await acctMenuBtn.click().catch(() => {})

    // 2b. /dashboard/profile — Tab 1: Directory Visibility, Preferred Name, $5 Legal Name Recheck
    await page.goto(`${BASE_URL}/dashboard/profile`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(600)

    // Preferred Name input
    await pointAndCapture(page, 'profile-preferred-name.png', [
      { selector: 'input[name="preferred_name"]', color: '#10b981', side: 'right', arrowLen: 68 },
    ])

    // $5 Legal Name Recheck button
    await pointAndCapture(page, 'profile-legal-name-recheck.png', [
      { selector: 'button:has-text("Changed your legal name")', color: '#f59e0b', side: 'right', arrowLen: 68 },
    ])

    // 3-Way Directory Visibility (point directly at the 3-way cards)
    await page.evaluate(() => window.scrollTo(0, 120))
    await page.waitForTimeout(250)
    await pointAndCapture(page, 'profile-directory-visibility.png', [
      { text: 'Discoverable by real name', color: '#38bdf8', side: 'top', arrowLen: 48, scroll: false },
    ])

    // 2c. Tab 2: Match Preferences & Dealbreakers
    const tab2 = page.locator('[role="tab"]:has-text("Match Preferences & Dealbreakers")').first()
    await tab2.click()
    await page.waitForTimeout(500)
    await page.evaluate(() => window.scrollTo(0, 180))
    await page.waitForTimeout(250)
    await pointAndCapture(page, 'profile-dealbreakers.png', [
      { selector: 'input[name="min_salary_expectation"]', color: '#10b981', side: 'right', arrowLen: 64, step: '1', scroll: false },
      { selector: 'label:has-text("Accepted Employment Types")', color: '#38bdf8', side: 'right', arrowLen: 64, step: '2', scroll: false },
    ])

    // 2d. Tab 5: Update via Resume (Auto-Populate)
    const tab5 = page.locator('[role="tab"]:has-text("Update via Resume")').first()
    await tab5.click()
    await page.waitForTimeout(500)
    const dropzone = page.locator('text=Select PDF Resume or Drag & Drop').first()
    await dropzone.scrollIntoViewIfNeeded().catch(() => {})
    await page.waitForTimeout(250)
    await pointAndCapture(page, 'profile-resume-autofill.png', [
      { selector: 'label:has-text("Select PDF Resume or Drag & Drop")', color: '#38bdf8', side: 'right', arrowLen: 64, step: '1', scroll: false },
      { selector: 'button:has-text("Build & Populate Profile")', color: '#10b981', side: 'right', arrowLen: 64, step: '2', scroll: false },
    ])

    await proCtx.close()
  } finally {
    await browser.close()
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
