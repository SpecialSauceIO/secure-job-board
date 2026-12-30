#!/usr/bin/env node
/**
 * SpecialSauce.io — Fresh Core Integrity E2E Verification Suite (Playwright)
 * Covers:
 *   Suite 1: Public Surface, Pricing Math & HiringCostComparator
 *   Suite 2: Portal Glossary Tooltips (Unclipped) & Public /glossary
 *   Suite 3: 3-Layer KB Separation, /faq Layer 1 Gate & Bottom CTA Card Alignment
 *   Suite 4: Security Headers, Auth Boundaries & API Endpoint Hardening
 *   Suite 5: Canonical Redirects & Public Route Health (Zero 500s / Zero Page Errors)
 *
 * Usage:
 *   BASE_URL=https://www.specialsauce.io node scripts/verify_core_integrity_e2e.mjs
 *   BASE_URL=http://localhost:3000 node scripts/verify_core_integrity_e2e.mjs
 */

import { chromium } from 'playwright'

const BASE_URL = (process.env.BASE_URL || 'https://www.specialsauce.io').replace(/\/+$/, '')

let passed = 0
let failed = 0
const failures = []

function assert(cond, label, detail = '') {
  if (cond) {
    passed++
    console.log(`  [PASS] ${label}`)
  } else {
    failed++
    const msg = detail ? `${label} — ${detail}` : label
    failures.push(msg)
    console.error(`  [FAIL] ${msg}`)
  }
}

async function run() {
  console.log(`\n=== SPECIALSAUCE.IO CORE INTEGRITY E2E SUITE ===`)
  console.log(`Target: ${BASE_URL}\n`)

  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  })
  const page = await context.newPage()

  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(String(err?.message || err)))

  try {
    // =========================================================================
    // SUITE 1: Public Surface, Pricing Math & HiringCostComparator
    // =========================================================================
    console.log('--- Suite 1: Public Surface, Pricing Math & HiringCostComparator ---')
    const homeRes = await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle', timeout: 30000 })
    assert(homeRes && homeRes.status() === 200, 'Homepage HTTP 200', `status=${homeRes?.status()}`)

    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1
    )
    assert(homeOverflow, 'Homepage has zero horizontal overflow at 1440px')

    // HiringCostComparator live math check (0 -> $99, 1 -> $248, 3 -> $546, 5 -> $844)
    const ssPriceLoc = page.locator('[data-comparator-price="special-sauce"]')
    await ssPriceLoc.scrollIntoViewIfNeeded()
    assert(
      (await ssPriceLoc.innerText()).includes('$99'),
      'Comparator 0 open roles = $99/month',
      await ssPriceLoc.innerText()
    )

    for (const [label, expected] of [
      ['1', '$248'],
      ['3', '$546'],
      ['5', '$844'],
    ]) {
      await page.getByRole('button', { name: label, exact: true }).click()
      const txt = await ssPriceLoc.innerText()
      assert(txt.includes(expected), `Comparator ${label} open role(s) = ${expected}/month`, txt)
    }

    // /employer-pricing checks
    const empRes = await page.goto(`${BASE_URL}/employer-pricing`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    assert(empRes && empRes.status() === 200, '/employer-pricing HTTP 200')
    const empBody = await page.locator('body').innerText()
    assert(
      empBody.includes('$99') && empBody.includes('+$149') && empBody.includes('$50') && empBody.includes('$95') && empBody.includes('$270'),
      '/employer-pricing displays locked Wave 4C pricing ($99, +$149, $50/$95/$270)'
    )
    assert(
      !/grace cushion/i.test(empBody),
      '/employer-pricing has ZERO public grace cushion leaks'
    )
    assert(
      !/job board|job marketplace/i.test(empBody),
      '/employer-pricing has ZERO banned job board / job marketplace copy'
    )
    assert(
      /job-site tracking/i.test(empBody) && /instant support assistant/i.test(empBody),
      '/employer-pricing uses universal SMB labels (Job-Site Tracking, Instant Support Assistant)'
    )

    // /professional-pricing checks
    const proRes = await page.goto(`${BASE_URL}/professional-pricing`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    assert(proRes && proRes.status() === 200, '/professional-pricing HTTP 200')
    const proBody = await page.locator('body').innerText()
    assert(
      proBody.includes('$5') && proBody.includes('$0/mo') && proBody.includes('$125'),
      '/professional-pricing displays $5 one-time, $0/mo Free for Life, and Gift Packs up to $125'
    )
    assert(
      !/\$12\/mo|\$19\/mo|Prestige/i.test(proBody),
      '/professional-pricing has ZERO retired $12/mo or $19/mo Prestige copy'
    )

    // /security checks (toggle Technical Architecture view if present to verify Pillar 3 text)
    const secRes = await page.goto(`${BASE_URL}/security`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    assert(secRes && secRes.status() === 200, '/security HTTP 200')
    const techBtn = page.getByRole('button', { name: /Technical/i }).first()
    if (await techBtn.isVisible().catch(() => false)) {
      await techBtn.click()
    }
    const secBody = await page.locator('body').innerText()
    assert(
      !/job board/i.test(secBody),
      '/security has ZERO "job board" phrasing'
    )

    // /gift checks
    const giftRes = await page.goto(`${BASE_URL}/gift`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    assert(giftRes && giftRes.status() === 200, '/gift HTTP 200')

    // =========================================================================
    // SUITE 2: Portal Glossary Tooltips (Unclipped) & Public /glossary
    // =========================================================================
    console.log('\n--- Suite 2: Portal Glossary Tooltips & Public /glossary ---')
    await page.goto(`${BASE_URL}/employer-pricing`, { waitUntil: 'networkidle', timeout: 30000 })
    const pipelineTerm = page.getByRole('button', { name: 'hiring pipeline', exact: true }).first()
    await pipelineTerm.scrollIntoViewIfNeeded()
    await pipelineTerm.hover()
    const tooltip = page.locator('[role="tooltip"]').first()
    await tooltip.waitFor({ state: 'visible', timeout: 5000 })
    const tooltipBox = await tooltip.boundingBox()
    assert(
      Boolean(tooltipBox && tooltipBox.x >= 0 && tooltipBox.x + tooltipBox.width <= 1440),
      'Portal Glossary tooltip floats unclipped inside viewport',
      JSON.stringify(tooltipBox)
    )
    const tooltipText = await tooltip.innerText()
    assert(
      tooltipText.includes('View in Glossary'),
      'Public Glossary tooltip includes "View in Glossary →"'
    )
    assert(
      !tooltipText.includes('View Related Articles'),
      'Public Glossary tooltip hides paywalled "View Related Articles ↗" link'
    )

    // /glossary checks
    const glossRes = await page.goto(`${BASE_URL}/glossary#ats`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    })
    assert(glossRes && glossRes.status() === 200, '/glossary#ats HTTP 200')
    const articleCount = await page.locator('article').count()
    assert(articleCount === 32, '/glossary renders all 32 core platform terms', `count=${articleCount}`)
    const glossBody = await page.locator('body').innerText()
    assert(
      !/Chapter 1:|Chapter 5:|Related Knowledge Base Guides/i.test(glossBody),
      'Public /glossary leaks ZERO paywalled KB articles or Paid ATS chapters'
    )
    // Test live search filtering
    await page.getByRole('searchbox', { name: 'Search glossary terms' }).fill('TrueFit')
    const filteredCount = await page.locator('article').count()
    assert(filteredCount >= 1 && filteredCount < 12, '/glossary live search filters terms accurately', `filtered=${filteredCount}`)

    // =========================================================================
    // SUITE 3: 3-Layer KB Separation & /faq Bottom CTA Card Alignment
    // =========================================================================
    console.log('\n--- Suite 3: 3-Layer KB Separation & /faq CTA Alignment ---')
    const faqRes = await page.goto(`${BASE_URL}/faq`, { waitUntil: 'networkidle', timeout: 30000 })
    assert(faqRes && faqRes.status() === 200, '/faq HTTP 200')
    const faqBody = await page.locator('body').innerText()
    assert(
      !/Chapter 1:|Chapter 6:|How do I change or reset my password|How do I update my PDF resume/i.test(faqBody),
      'Public /faq enforces Layer 1 ONLY (zero Layer 2 member how-tos, zero Layer 3 Paid ATS chapters)'
    )

    // Verify bottom CTA card alignment (all 4 buttons fit inside card bounds)
    const ctaCheck = await page.evaluate(() => {
      const headings = Array.from(document.querySelectorAll('h3'))
      const h3 = headings.find((el) => el.textContent?.includes('Ready to Get Verified?'))
      const card = h3?.closest('div.rounded-3xl')
      if (!card) return { ok: false, reason: 'card not found' }
      const cr = card.getBoundingClientRect()
      const links = Array.from(card.querySelectorAll('a'))
      const overflowed = links.some((a) => {
        const r = a.getBoundingClientRect()
        return r.left < cr.left - 1 || r.right > cr.right + 1
      })
      return { ok: links.length === 4 && !overflowed, linkCount: links.length, overflowed }
    })
    assert(ctaCheck.ok, '/faq bottom "Ready to Get Verified?" CTA card keeps all 4 buttons cleanly inside bounds', JSON.stringify(ctaCheck))

    // Unauthenticated dashboard KB & Glossary routes must redirect to /login
    await page.goto(`${BASE_URL}/dashboard/support`, { waitUntil: 'networkidle', timeout: 30000 })
    assert(page.url().includes('/login'), 'Unauthenticated /dashboard/support redirects to /login', page.url())

    await page.goto(`${BASE_URL}/dashboard/glossary`, { waitUntil: 'networkidle', timeout: 30000 })
    assert(page.url().includes('/login'), 'Unauthenticated /dashboard/glossary redirects to /login', page.url())

    // =========================================================================
    // SUITE 4: Security Headers, Auth Boundaries & API Hardening
    // =========================================================================
    console.log('\n--- Suite 4: Security Headers & API Auth Hardening ---')
    const hdrs = homeRes.headers()
    assert(Boolean(hdrs['content-security-policy']), 'CSP header present on /')
    assert((hdrs['x-frame-options'] || '').toUpperCase() === 'DENY', 'X-Frame-Options: DENY present')
    assert((hdrs['x-content-type-options'] || '').toLowerCase() === 'nosniff', 'X-Content-Type-Options: nosniff present')
    assert(!hdrs['x-powered-by'], 'X-Powered-By header stripped')

    const apiChecks = [
      { method: 'POST', path: '/api/billing/create-checkout-session', body: { tierId: 'prestige' }, expected: [401] },
      { method: 'GET', path: '/api/employer/payroll-packet/00000000-0000-0000-0000-000000000000', expected: [401] },
      { method: 'GET', path: '/api/offers/signed-pdf/00000000-0000-0000-0000-000000000000', expected: [401] },
      { method: 'GET', path: '/api/cron/daily-digest', expected: [401] },
      { method: 'GET', path: '/api/cron/calibrate-matching', expected: [401] },
      { method: 'POST', path: '/api/apply/guest-intake', body: { token: 'invalid', fullName: 'Test', email: 'test@example.com' }, expected: [200, 400, 403, 444] },
    ]
    for (const check of apiChecks) {
      const r = await context.request.fetch(`${BASE_URL}${check.path}`, {
        method: check.method,
        ...(check.body ? { data: check.body } : {}),
      })
      assert(
        check.expected.includes(r.status()),
        `${check.method} ${check.path} enforced (${r.status()})`,
        `expected=${check.expected.join('/')}, got=${r.status()}`
      )
    }

    // =========================================================================
    // SUITE 5: Canonical Redirects & Public Routes Health
    // =========================================================================
    console.log('\n--- Suite 5: Canonical Redirects & Public Route Health ---')
    for (const [fromPath, expectedFragment] of [
      ['/signup/candidate', '/signup/professional'],
      ['/workflows', '/how-it-works'],
      ['/hiring-bridge', '/employer-pricing'],
    ]) {
      await page.goto(`${BASE_URL}${fromPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      assert(
        page.url().includes(expectedFragment),
        `Canonical redirect ${fromPath} -> ${expectedFragment}`,
        `landed=${page.url()}`
      )
    }

    for (const route of ['/how-it-works', '/about', '/terms', '/privacy', '/login', '/signup/employer', '/signup/professional']) {
      const r = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
      assert(r && r.status() === 200, `Public route ${route} HTTP 200`, `status=${r?.status()}`)
    }

    assert(pageErrors.length === 0, 'Zero uncaught runtime page errors across all suites', pageErrors.join(' | '))
  } finally {
    await browser.close()
  }

  console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===`)
  if (failed > 0) {
    console.error('Failures:\n - ' + failures.join('\n - '))
    process.exit(1)
  }
}

run().catch((err) => {
  console.error('Fatal E2E runner error:', err)
  process.exit(1)
})
