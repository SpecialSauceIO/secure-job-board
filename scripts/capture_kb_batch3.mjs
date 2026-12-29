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

async function pointAndCapture(page, filename, targets) {
  const outPath = path.join(OUT_DIR, filename)
  await page.evaluate(() => {
    document.getElementById('__ss_kb_overlay__')?.remove()
    document.getElementById('__ss_kb_hide_dev__')?.remove()
  })

  const resolved = []
  for (const t of targets) {
    const loc = t.selector ? page.locator(t.selector).first() : page.getByText(t.text, { exact: Boolean(t.exact) }).first()
    if ((await loc.count()) === 0) {
      console.warn(`  [WARN] Target not found for ${filename}:`, t.selector || t.text)
      continue
    }
    if (t.scroll !== false) {
      await loc.scrollIntoViewIfNeeded().catch(() => {})
      await page.waitForTimeout(200)
    }
    const box = await loc.boundingBox()
    if (!box || box.width === 0 || box.height === 0) continue
    resolved.push({ box, color: t.color || '#10b981', side: t.side || 'top', arrowLen: t.arrowLen || 54, step: t.step || '' })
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
      const { box, color, side, arrowLen, step } = item
      const ring = document.createElement('div')
      ring.style.cssText = `
        position:fixed;left:${box.x - pad}px;top:${box.y - pad}px;
        width:${box.width + pad * 2}px;height:${box.height + pad * 2}px;
        border:3px solid ${color};border-radius:10px;
        box-shadow:0 0 0 3px rgba(2,6,23,0.8), 0 0 20px ${color}88;
        background:${color}12;
      `
      overlay.appendChild(ring)

      const cx = box.x + box.width / 2, cy = box.y + box.height / 2
      let sx = cx, sy = cy, ex = cx, ey = cy
      if (side === 'left') { ex = box.x - pad - 4; ey = cy; sx = ex - arrowLen; sy = cy }
      else if (side === 'right') { ex = box.x + box.width + pad + 4; ey = cy; sx = ex + arrowLen; sy = cy }
      else if (side === 'top') { ex = cx; ey = box.y - pad - 4; sx = cx; sy = ey - arrowLen }
      else { ex = cx; ey = box.y + box.height + pad + 4; sx = cx; sy = ey + arrowLen }

      for (const [stroke, width, marker] of [['#020617', '8', ''], [color, '4', `url(#arr-${color.slice(1)})`]]) {
        const line = document.createElementNS(svgNS, 'line')
        line.setAttribute('x1', String(sx)); line.setAttribute('y1', String(sy))
        line.setAttribute('x2', String(ex)); line.setAttribute('y2', String(ey))
        line.setAttribute('stroke', stroke); line.setAttribute('stroke-width', width)
        line.setAttribute('stroke-linecap', 'round')
        if (marker) line.setAttribute('marker-end', marker)
        svg.appendChild(line)
      }

      if (step) {
        const b = document.createElement('div')
        b.textContent = step
        b.style.cssText = `
          position:fixed;display:inline-flex;align-items:center;justify-content:center;
          width:26px;height:26px;border-radius:9999px;background:${color};
          border:2px solid #020617;color:#020617;font-family:-apple-system,sans-serif;
          font-size:13px;font-weight:900;box-shadow:0 6px 18px rgba(0,0,0,0.8);
        `
        overlay.appendChild(b)
        const tr = b.getBoundingClientRect()
        let tx = sx - tr.width / 2, ty = sy - tr.height / 2
        if (side === 'left') tx = sx - tr.width - 4
        if (side === 'right') tx = sx + 4
        if (side === 'top') ty = sy - tr.height - 4
        if (side === 'bottom') ty = sy + 4
        b.style.left = `${Math.max(8, Math.min(window.innerWidth - tr.width - 8, tx))}px`
        b.style.top = `${Math.max(8, Math.min(window.innerHeight - tr.height - 8, ty))}px`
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
  const sbAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const browser = await chromium.launch({ headless: true })

  try {
    const ctx = await authContext(
      browser, sbAdmin, process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'apex.hiring.demo@specialsauce.io'
    )
    const page = await ctx.newPage()

    // ── ATS-08: Secure Chat Dock ──
    await page.goto(`${BASE_URL}/dashboard/employer`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(600)
    await page.locator('button:has-text("Secure Chat")').first().click()
    await page.waitForTimeout(500)
    await pointAndCapture(page, 'ats8-secure-chat-dock.png', [
      { selector: 'button:has-text("Hiring Team")', color: '#10b981', side: 'top', arrowLen: 42, step: '1', scroll: false },
      { selector: 'button:has-text("Applicants")', color: '#38bdf8', side: 'top', arrowLen: 42, step: '2', scroll: false },
    ])
    await page.locator('button:has-text("Secure Chat")').first().click().catch(() => {})

    // ── ATS-10 & ATS-11: Reporting Studio & Advanced BI Studio ──
    await page.goto(`${BASE_URL}/dashboard/employer/reporting`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(700)
    await pointAndCapture(page, 'ats10-reporting-general.png', [
      { selector: '[data-export-filtered-csv="true"]', color: '#10b981', side: 'top', arrowLen: 44, scroll: false },
    ])

    await page.locator('[role="tab"]:has-text("Advanced Studio")').first().click()
    await page.waitForTimeout(600)
    await page.evaluate(() => window.scrollTo(0, 310))
    await page.waitForTimeout(250)
    await pointAndCapture(page, 'ats11-advanced-bi.png', [
      { text: '1. DATASET', color: '#10b981', side: 'top', arrowLen: 40, step: '1', scroll: false },
      { text: '4. CHART TYPE', color: '#38bdf8', side: 'top', arrowLen: 40, step: '2', scroll: false },
      { text: '5. VIEW MODE', color: '#f59e0b', side: 'top', arrowLen: 40, step: '3', scroll: false },
    ])

    // ── ATS-12: Pipeline Dossier -> Offer tab ──
    await page.goto(`${BASE_URL}/dashboard/employer/pipeline`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(700)
    await page.locator('button:has-text("Profile →")').first().click()
    await page.waitForTimeout(600)
    await page.locator('[role="tab"]:has-text("Offer")').first().click()
    await page.waitForTimeout(500)
    await pointAndCapture(page, 'ats12-offer-payroll.png', [
      { selector: '[role="tab"]:has-text("Offer")', color: '#10b981', side: 'top', arrowLen: 40, step: '1', scroll: false },
      { selector: 'button:has-text("Contract-to-Hire")', color: '#38bdf8', side: 'bottom', arrowLen: 40, step: '2', scroll: false },
    ])

    // ── ATS-13: Billing & Run-Rate ──
    await page.goto(`${BASE_URL}/dashboard/employer/billing`, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(700)
    await pointAndCapture(page, 'ats13-billing-runrate.png', [
      { text: 'Monthly Run-Rate', color: '#10b981', side: 'top', arrowLen: 42, step: '1', scroll: false },
      { selector: 'button:has-text("Invoices"), a:has-text("Invoices")', color: '#38bdf8', side: 'left', arrowLen: 54, step: '2', scroll: false },
    ])

    await ctx.close()
  } finally {
    await browser.close()
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
