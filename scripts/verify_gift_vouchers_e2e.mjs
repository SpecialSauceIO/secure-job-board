#!/usr/bin/env node
/**
 * SpecialSauce.io — Channel 3 Partner Decommission & $5 Career Gift Vouchers E2E Verifier
 *
 * Validates:
 *   1) /partners, /partners/compliance, and /dashboard/partner return 404 and zero Partner nav links remain on /, /pricing, or /gift
 *   2) /gift renders Option A dark-slate UI with 1 / 5 / 10 / 25 $5 presets and zero banned terms
 *   3) Gift checkout validation rejects invalid emails/quantities and accepts valid guest requests (immediately expiring the Stripe session)
 *   4) Idempotent voucher minting + single-use redemption waives $5 checkout for an unverified Professional,
 *      blocks double-redemption or employer/already-verified misuse, and NEVER sets is_verified prior to Stripe Identity
 *   5) /api/ops-health returns 12/12 passing sensors including WF5 (workflow_gift_voucher_ledger_integrity)
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '..')
const BASE_URL = (process.env.VERIFY_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '')

const OPS_BUCKET = 'resumes'
const OPS_VAULT_DIR = '_isolated_ops_control_plane'
const OPS_VAULT_PREFIX = 'ops_vault_v2_'
const OPS_VAULT_PATH = '_isolated_ops_control_plane/ops_vault_v2.json'

function cleanEnv(val) {
  if (!val) return ''
  return String(val).trim().replace(/^["']+|["']+$/g, '').trim()
}

function loadEnvLocal() {
  const envPath = path.join(REPO_ROOT, '.env.local')
  if (!fs.existsSync(envPath)) return
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const k = line.slice(0, idx).trim()
    const v = cleanEnv(line.slice(idx + 1))
    if (k && !process.env[k]) process.env[k] = v
  }
}

loadEnvLocal()

let passed = 0
let failed = 0
function assert(cond, label, detail = '') {
  if (cond) {
    passed++
    console.log(`  [PASS] ${label}`)
  } else {
    failed++
    console.error(`  [FAIL] ${label}${detail ? ' -> ' + detail : ''}`)
  }
}

function getOpsVaultKey() {
  const secret = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  return crypto.createHash('sha256').update(`specialsauce-ops-vault-v1:${secret}`).digest()
}

function parseVault(rawText) {
  const parsed = JSON.parse(rawText)
  if (parsed && parsed.__enc === 'aes-256-gcm-v1') {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getOpsVaultKey(),
      Buffer.from(String(parsed.iv || ''), 'base64')
    )
    decipher.setAuthTag(Buffer.from(String(parsed.tag || ''), 'base64'))
    const plain = Buffer.concat([
      decipher.update(Buffer.from(String(parsed.ciphertext || ''), 'base64')),
      decipher.final(),
    ]).toString('utf8')
    return JSON.parse(plain)
  }
  return parsed
}

function serializeVault(vault) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getOpsVaultKey(), iv)
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(vault, null, 2), 'utf8'),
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

async function listVaultSnapshots(supabase) {
  const { data } = await supabase.storage.from(OPS_BUCKET).list(OPS_VAULT_DIR, {
    limit: 50,
    sortBy: { column: 'name', order: 'desc' },
  })
  return new Set(
    (data || [])
      .filter((f) => f.name.startsWith(OPS_VAULT_PREFIX) && f.name.endsWith('.json'))
      .map((f) => `${OPS_VAULT_DIR}/${f.name}`)
  )
}

async function readVault(supabase) {
  const { data, error } = await supabase.storage.from(OPS_BUCKET).download(OPS_VAULT_PATH)
  if (error || !data) throw new Error(`Failed reading Ops Vault: ${error?.message || 'empty'}`)
  return parseVault(await data.text())
}

async function writeVault(supabase, vault, alsoVersioned = true) {
  const buf = serializeVault(vault)
  const uploads = [
    supabase.storage.from(OPS_BUCKET).upload(OPS_VAULT_PATH, buf, {
      upsert: true,
      cacheControl: '0',
      contentType: 'application/json',
    }),
  ]
  if (alsoVersioned) {
    const versionPath = `${OPS_VAULT_DIR}/${OPS_VAULT_PREFIX}${Date.now()}.json`
    uploads.push(
      supabase.storage.from(OPS_BUCKET).upload(versionPath, buf, {
        upsert: true,
        cacheControl: '0',
        contentType: 'application/json',
      })
    )
  }
  const results = await Promise.all(uploads)
  for (const r of results) {
    if (r.error) throw new Error(`Failed writing Ops Vault: ${r.error.message}`)
  }
}

async function buildAuthCookieHeader(supabaseUrl, anonKey, email, password) {
  const jar = new Map()
  const ssr = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return Array.from(jar.entries()).map(([name, value]) => ({ name, value }))
      },
      setAll(cookiesToSet) {
        for (const c of cookiesToSet) {
          if (!c.value) jar.delete(c.name)
          else jar.set(c.name, c.value)
        }
      },
    },
  })
  const { error } = await ssr.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`)
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ')
}

async function expireStripeSession(stripeKey, sessionId) {
  if (!stripeKey || !sessionId) return
  await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }
  ).catch(() => {})
}

async function main() {
  console.log(`\n=== $5 CAREER GIFT VOUCHERS & PARTNER DECOMMISSION E2E (${BASE_URL}) ===`)

  const supabaseUrl = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const supabaseAnonKey = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  const serviceRoleKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  const stripeSecretKey = cleanEnv(process.env.STRIPE_SECRET_KEY)
  const opsSecret =
    cleanEnv(process.env.OPS_WEBHOOK_SECRET) ||
    cleanEnv(process.env.CRON_SECRET) ||
    cleanEnv(process.env.OPS_SYNC_SECRET) ||
    serviceRoleKey

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    throw new Error('Missing Supabase env vars in .env.local')
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // 1) Retired Partner, Combined /pricing & Standalone /hiring-bridge Routes Return 404 & Public Nav Hygiene
  console.log('\n1. Retired Routes (404) & Public Nav Hygiene (Home · About · Employers · Professionals)')
  for (const p of ['/pricing', '/hiring-bridge', '/partners', '/partners/compliance', '/dashboard/partner', '/signup/partner']) {
    const r = await fetch(`${BASE_URL}${p}`, { redirect: 'manual' })
    assert(r.status === 404, `${p} returns HTTP 404`, `got ${r.status}`)
  }

  for (const pub of ['/', '/employer-pricing', '/professional-pricing', '/gift']) {
    const r = await fetch(`${BASE_URL}${pub}`)
    const html = await r.text()
    assert(r.status === 200, `${pub} returns HTTP 200`, `got ${r.status}`)
    const hasPartnerHref = /href=["']\/partners(?:[/"'#?]|$)/i.test(html)
    assert(!hasPartnerHref, `${pub} has zero /partners nav links`)
  }

  // 2) Split /employer-pricing, /professional-pricing, /gift & Restored Top Nav
  console.log('\n2. Split Pricing Routes, Top Nav & Standalone Gift Showcase')
  const empPricingRes = await fetch(`${BASE_URL}/employer-pricing`)
  const empPricingHtml = await empPricingRes.text()
  const empNavHtml = (empPricingHtml.match(/<nav[\s\S]*?<\/nav>/i) || [''])[0]
  const empFooterHtml = (empPricingHtml.match(/<footer[\s\S]*?<\/footer>/i) || [''])[0]
  assert(
    empNavHtml.includes('Home') &&
      empNavHtml.includes('About') &&
      empNavHtml.includes('Employers') &&
      empNavHtml.includes('Professionals') &&
      !empNavHtml.includes('Solutions') &&
      !empNavHtml.includes('Partners') &&
      !empNavHtml.includes('Verified Hiring Bridge') &&
      !empNavHtml.includes('/hiring-bridge') &&
      !empFooterHtml.includes('Verified Hiring Bridge') &&
      !empFooterHtml.includes('/hiring-bridge'),
    'PublicHeader & PublicFooter render Home · About · Employers · Professionals with zero Solutions, Partners, or Verified Hiring Bridge links'
  )
  assert(
    empPricingHtml.includes('$99') &&
      empPricingHtml.includes('Interactive Practice Mode') &&
      empPricingHtml.includes('Employer Workspace') &&
      empPricingHtml.includes('Active Open Role') &&
      empPricingHtml.includes('Employer Pricing FAQ') &&
      empPricingHtml.includes('Applicant ID Check Packs') &&
      empPricingHtml.includes('$50') &&
      empPricingHtml.includes('$95') &&
      empPricingHtml.includes('$270') &&
      !empPricingHtml.includes('Give the $5 Career Gift That Lasts a Lifetime'),
    '/employer-pricing renders Employer $99/mo + $99/role, Employer Pricing FAQ, Applicant ID Check Packs ($50/$95/$270), and zero Professional/Gift cards'
  )

  const proPricingRes = await fetch(`${BASE_URL}/professional-pricing`)
  const proPricingHtml = await proPricingRes.text()
  assert(
    proPricingHtml.includes('Professional Pricing FAQ') &&
      proPricingHtml.includes('Give the $5 Career Gift That Lasts a Lifetime') &&
      proPricingHtml.includes('/gift?qty=1') &&
      proPricingHtml.includes('/gift?qty=5') &&
      proPricingHtml.includes('/gift?qty=10') &&
      proPricingHtml.includes('/gift?qty=25'),
    '/professional-pricing renders Professional Pricing FAQ and standalone "Give the $5 Career Gift That Lasts a Lifetime" section with ?qty=1/5/10/25 links'
  )
  assert(
    !proPricingHtml.includes('Employer-Sponsored Verification') &&
      !proPricingHtml.includes('Join at $0') &&
      !proPricingHtml.includes('/careers/[slug]') &&
      !proPricingHtml.includes('$99/mo'),
    '/professional-pricing excludes Employer $99/mo cards, "Employer-Sponsored Verification", and "Join at $0"'
  )

  const giftPageRes = await fetch(`${BASE_URL}/gift?qty=5`)
  const giftHtml = await giftPageRes.text()
  assert(
    giftHtml.includes('Give the $5 Career Gift That Lasts a Lifetime'),
    '/gift renders exact headline "Give the $5 Career Gift That Lasts a Lifetime"'
  )
  assert(
    giftHtml.includes('#020617') &&
      giftHtml.includes('#0b1220') &&
      giftHtml.includes('#0f172a') &&
      !giftHtml.includes('indigo-') &&
      !giftHtml.includes('purple-'),
    '/gift uses Option A dark-slate palette with zero purple/indigo'
  )
  assert(
    giftHtml.includes('1 Gift') &&
      giftHtml.includes('5 Gifts') &&
      giftHtml.includes('10 Gifts') &&
      giftHtml.includes('25 Gifts') &&
      giftHtml.includes('$25') &&
      giftHtml.includes('$50') &&
      giftHtml.includes('$125'),
    '/gift renders 1 ($5) / 5 ($25) / 10 ($50) / 25 ($125) presets'
  )
  assert(
    !giftHtml.includes('Zero ID Bypass') &&
      !giftHtml.includes('unique SS-GIFT codes') &&
      !giftHtml.includes('cold-email'),
    '/gift removes internal jargon ("Zero ID Bypass", "unique SS-GIFT codes", "cold-email")'
  )
  // Strip script/style tags before checking visible copy for banned terms
  const visibleText = giftHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  const bannedFound = ['candidate', 'double-blind', 'blind role', 'sandbox', 'cohort', 'trial', 'ascen', 'eor'].filter((term) =>
    new RegExp(`\\b${term}s?\\b`, 'i').test(visibleText)
  )
  assert(bannedFound.length === 0, '/gift contains zero banned terms', bannedFound.join(', '))

  // 2b) Multi-Route Residual Legacy Verbiage Crawler (non-homepage public routes)
  console.log('\n2b. Public Route Legacy Verbiage Crawler (10 Non-Homepage Routes)')
  const crawlRoutes = [
    '/employer-pricing',
    '/professional-pricing',
    '/gift',
    '/signup',
    '/signup/professional',
    '/signup/employer',
    '/login',
    '/how-it-works',
    '/about',
    '/security',
  ]
  const forbiddenLegacyPatterns = [
    'Join at $0',
    '$0 through an Employer',
    'Employer-Sponsored Verification',
    'credited toward',
    'Month 1',
    'Start Explorer',
    'Explorer forever',
    '$12/mo',
    '$19/mo',
    '$299',
    '$599',
    '$999',
    '$25 one-time',
  ]
  for (const routePath of crawlRoutes) {
    const r = await fetch(`${BASE_URL}${routePath}`)
    const rawHtml = await r.text()
    const cleanText = rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
    const hits = forbiddenLegacyPatterns.filter((pat) =>
      cleanText.toLowerCase().includes(pat.toLowerCase())
    )
    assert(
      r.status === 200 && hits.length === 0,
      `${routePath} returns HTTP 200 with zero legacy verbiage hits`,
      `status=${r.status} hits=${hits.join(', ')}`
    )
  }

  // 3) Gift Checkout API Validation & Live Guest Session
  console.log('\n3. Guest Gift Checkout Validation')
  const badEmailRes = await fetch(`${BASE_URL}/api/gift/create-checkout-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quantity: 1, buyerEmail: 'not-an-email' }),
  })
  assert(badEmailRes.status === 400, 'Rejects invalid buyer email with HTTP 400', `got ${badEmailRes.status}`)

  const badQtyRes = await fetch(`${BASE_URL}/api/gift/create-checkout-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quantity: 3, buyerEmail: 'gift-test@example.com' }),
  })
  assert(badQtyRes.status === 400, 'Rejects disallowed quantity (3) with HTTP 400', `got ${badQtyRes.status}`)

  const goodCheckoutRes = await fetch(`${BASE_URL}/api/gift/create-checkout-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quantity: 5,
      buyerEmail: 'qa-gift-buyer@example.com',
      buyerName: 'QA Gift Buyer',
    }),
  })
  const goodCheckoutJson = await goodCheckoutRes.json().catch(() => ({}))
  assert(
    goodCheckoutRes.status === 200 &&
      String(goodCheckoutJson?.url || '').includes('checkout.stripe.com') &&
      goodCheckoutJson?.totalCents === 2500,
    'Accepts valid guest checkout (5 × $5 = $25) and returns Stripe Checkout URL',
    `status=${goodCheckoutRes.status} body=${JSON.stringify(goodCheckoutJson)}`
  )
  if (goodCheckoutJson?.sessionId) {
    await expireStripeSession(stripeSecretKey, goodCheckoutJson.sessionId)
  }

  // 4) Single-Use Voucher Redemption, Role/Verified Guards & Zero ID Bypass
  console.log('\n4. Voucher Minting, Validation, Redemption & Guardrails')
  const runId = crypto.randomBytes(3).toString('hex').toUpperCase()
  const testCode = `SS-GIFT-QA${runId.slice(0, 2)}-${runId.slice(2, 6)}`
  const testPassword = `GiftQA!${runId}99`
  const proEmail = `qa-gift-pro-${runId.toLowerCase()}@example.com`
  const verifiedProEmail = `qa-gift-ver-${runId.toLowerCase()}@example.com`
  const empEmail = `qa-gift-emp-${runId.toLowerCase()}@example.com`

  const createdUserIds = []
  const snapshotsBefore = await listVaultSnapshots(supabase)

  try {
    // Seed synthetic voucher in Ops Vault
    const vaultBefore = await readVault(supabase)
    const seededVoucher = {
      code: testCode,
      amount_cents: 500,
      status: 'available',
      buyer_email: 'qa-gift-buyer@example.com',
      buyer_name: 'QA Gift Buyer',
      stripe_checkout_session_id: `cs_test_qa_gift_${runId}`,
      stripe_payment_intent_id: `pi_test_qa_gift_${runId}`,
      purchased_at: new Date().toISOString(),
      expires_at: null,
      redeemed_by_user_id: null,
      redeemed_at: null,
    }
    vaultBefore.gift_vouchers = [
      seededVoucher,
      ...(Array.isArray(vaultBefore.gift_vouchers) ? vaultBefore.gift_vouchers : []).filter(
        (v) => v?.code !== testCode
      ),
    ]
    vaultBefore.monitor_meta = {
      ...(vaultBefore.monitor_meta || {}),
      gift_vouchers: vaultBefore.gift_vouchers,
    }
    await writeVault(supabase, vaultBefore)

    // Read-only validation check
    const valRes = await fetch(`${BASE_URL}/api/gift/validate?code=${encodeURIComponent(testCode)}`)
    const valJson = await valRes.json().catch(() => ({}))
    assert(
      valRes.status === 200 && valJson?.valid === true && valJson?.status === 'available',
      'GET /api/gift/validate confirms available voucher without burning it',
      JSON.stringify(valJson)
    )

    // Create 3 temp users: unverified Pro, already-verified Pro, Employer
    const createUser = async (email, role, verified) => {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: testPassword,
        email_confirm: true,
      })
      if (error || !data?.user?.id) throw new Error(`Create user failed (${email}): ${error?.message}`)
      createdUserIds.push(data.user.id)
      await supabase
        .from('profiles')
        .upsert({
          id: data.user.id,
          role,
          is_verified: verified,
          identity_verified: verified,
          structured_skills: [],
        })
      return data.user.id
    }

    const proId = await createUser(proEmail, 'candidate', false)
    await createUser(verifiedProEmail, 'candidate', true)
    await createUser(empEmail, 'employer', false)

    // 4a. Employer blocked (403)
    const empCookie = await buildAuthCookieHeader(supabaseUrl, supabaseAnonKey, empEmail, testPassword)
    const empRedeem = await fetch(`${BASE_URL}/api/gift/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ code: testCode }),
    })
    assert(empRedeem.status === 403, 'Employer account blocked from redeeming $5 gift voucher (HTTP 403)', `got ${empRedeem.status}`)

    // 4b. Already-verified Professional blocked (409)
    const verCookie = await buildAuthCookieHeader(supabaseUrl, supabaseAnonKey, verifiedProEmail, testPassword)
    const verRedeem = await fetch(`${BASE_URL}/api/gift/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: verCookie },
      body: JSON.stringify({ code: testCode }),
    })
    assert(verRedeem.status === 409, 'Already-verified Professional blocked from redeeming $5 gift voucher (HTTP 409)', `got ${verRedeem.status}`)

    // 4c. Unverified Professional redeems cleanly (200)
    const proCookie = await buildAuthCookieHeader(supabaseUrl, supabaseAnonKey, proEmail, testPassword)
    const proRedeem = await fetch(`${BASE_URL}/api/gift/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: proCookie },
      body: JSON.stringify({ code: testCode }),
    })
    const proRedeemJson = await proRedeem.json().catch(() => ({}))
    assert(
      proRedeem.status === 200 && proRedeemJson?.ok === true,
      'Unverified Professional redeems $5 gift voucher cleanly (HTTP 200)',
      JSON.stringify(proRedeemJson)
    )

    // Verify profile got $5 fee credit WITHOUT setting is_verified or identity_verified
    const { data: proProf } = await supabase
      .from('profiles')
      .select('is_verified, identity_verified, structured_skills')
      .eq('id', proId)
      .single()
    const skills = Array.isArray(proProf?.structured_skills) ? proProf.structured_skills : []
    const meta = skills.find((s) => s && s._ss_meta === true)
    assert(
      proProf?.is_verified === false &&
        proProf?.identity_verified === false &&
        meta?.verifiedExplorerPaid === true &&
        meta?.gift_voucher_code === testCode,
      'Redemption waives $5 checkout (verifiedExplorerPaid=true) and NEVER sets is_verified prior to Stripe Identity',
      JSON.stringify({ is_verified: proProf?.is_verified, identity_verified: proProf?.identity_verified, meta })
    )

    // 4d. Double-redemption blocked (409) & read-only validate reports redeemed
    const dupRedeem = await fetch(`${BASE_URL}/api/gift/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: proCookie },
      body: JSON.stringify({ code: testCode }),
    })
    assert(dupRedeem.status === 409, 'Double-redemption blocked (HTTP 409)', `got ${dupRedeem.status}`)

    const valAfter = await fetch(`${BASE_URL}/api/gift/validate?code=${encodeURIComponent(testCode)}`)
    const valAfterJson = await valAfter.json().catch(() => ({}))
    assert(
      valAfterJson?.valid === false && valAfterJson?.status === 'redeemed',
      'GET /api/gift/validate reports redeemed after claim',
      JSON.stringify(valAfterJson)
    )

    // 4e. Single-Employer $0 Bridge Scope -> Instant $5 / SS-GIFT Ecosystem Unlock (Zero Second ID Scan)
    const scopedCode = `SS-GIFT-SC${runId.slice(0, 2)}-${runId.slice(2, 6)}`
    const scopedEmail = `qa-gift-scoped-${runId.toLowerCase()}@example.com`
    const vScoped = await readVault(supabase)
    vScoped.gift_vouchers = [
      {
        code: scopedCode,
        amount_cents: 500,
        status: 'available',
        buyer_email: 'qa-gift-buyer@example.com',
        buyer_name: 'QA Scope Test',
        stripe_checkout_session_id: `cs_test_qa_scoped_${runId}`,
        stripe_payment_intent_id: `pi_test_qa_scoped_${runId}`,
        purchased_at: new Date().toISOString(),
        expires_at: null,
        redeemed_by_user_id: null,
        redeemed_at: null,
      },
      ...(Array.isArray(vScoped.gift_vouchers) ? vScoped.gift_vouchers : []).filter(
        (v) => v?.code !== scopedCode
      ),
    ]
    vScoped.monitor_meta = {
      ...(vScoped.monitor_meta || {}),
      gift_vouchers: vScoped.gift_vouchers,
    }
    await writeVault(supabase, vScoped)

    const { data: scopedAuth, error: scopedAuthErr } = await supabase.auth.admin.createUser({
      email: scopedEmail,
      password: testPassword,
      email_confirm: true,
    })
    if (scopedAuthErr || !scopedAuth?.user?.id) {
      throw new Error(`Failed creating scoped user: ${scopedAuthErr?.message}`)
    }
    const scopedUid = scopedAuth.user.id
    createdUserIds.push(scopedUid)
    await supabase.from('profiles').upsert({
      id: scopedUid,
      role: 'candidate',
      full_name: 'Jordan Verified',
      is_verified: true,
      identity_verified: true,
      is_discoverable: false,
      structured_skills: [
        {
          _ss_meta: true,
          plan: 'explorer',
          verifiedExplorerPaid: false,
          ecosystemScope: 'employer_scoped',
          ecosystemActivated: false,
          sponsoredByOrgId: 'org-sponsor-only-123',
          sponsoredOrgIds: ['org-sponsor-only-123'],
        },
      ],
    })

    const scopedCookie = await buildAuthCookieHeader(supabaseUrl, supabaseAnonKey, scopedEmail, testPassword)
    const scopedRedeem = await fetch(`${BASE_URL}/api/gift/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: scopedCookie },
      body: JSON.stringify({ code: scopedCode }),
    })
    const scopedRedeemJson = await scopedRedeem.json().catch(() => ({}))
    assert(
      scopedRedeem.status === 200 &&
        scopedRedeemJson?.ok === true &&
        scopedRedeemJson?.instantEcosystemUnlock === true,
      'Employer-Scoped ID-verified Professional unlocks Full Ecosystem instantly via SS-GIFT (zero second ID scan)',
      JSON.stringify(scopedRedeemJson)
    )

    const { data: scopedAfter } = await supabase
      .from('profiles')
      .select('is_verified, identity_verified, is_discoverable, full_name, structured_skills')
      .eq('id', scopedUid)
      .single()
    const scopedMetaAfter = (Array.isArray(scopedAfter?.structured_skills) ? scopedAfter.structured_skills : []).find(
      (s) => s && s._ss_meta === true
    )
    assert(
      scopedAfter?.is_verified === true &&
        scopedAfter?.identity_verified === true &&
        scopedAfter?.is_discoverable === true &&
        scopedAfter?.full_name === 'Jordan Verified' &&
        scopedMetaAfter?.ecosystemScope === 'full' &&
        scopedMetaAfter?.ecosystemActivated === true,
      'Instant unlock preserves is_verified=true & legal name while enabling is_discoverable=true and ecosystemScope=full',
      JSON.stringify({ is_verified: scopedAfter?.is_verified, is_discoverable: scopedAfter?.is_discoverable, scopedMetaAfter })
    )

    // Clean up scoped synthetic voucher in finally
    const vCleanScoped = await readVault(supabase)
    vCleanScoped.gift_vouchers = (Array.isArray(vCleanScoped.gift_vouchers) ? vCleanScoped.gift_vouchers : []).filter(
      (v) => v?.code !== scopedCode && v?.code !== testCode
    )
    if (vCleanScoped.monitor_meta) vCleanScoped.monitor_meta.gift_vouchers = vCleanScoped.gift_vouchers
    await writeVault(supabase, vCleanScoped, false)
  } finally {
    // Zero-residue teardown: remove synthetic voucher + new versioned snapshots + temp users
    try {
      const vNow = await readVault(supabase)
      vNow.gift_vouchers = (Array.isArray(vNow.gift_vouchers) ? vNow.gift_vouchers : []).filter(
        (v) => v?.code !== testCode
      )
      if (vNow.monitor_meta) {
        vNow.monitor_meta.gift_vouchers = vNow.gift_vouchers
      }
      await writeVault(supabase, vNow, false)
      const snapshotsAfter = await listVaultSnapshots(supabase)
      const toRemove = Array.from(snapshotsAfter).filter((p) => !snapshotsBefore.has(p))
      if (toRemove.length > 0) {
        await supabase.storage.from(OPS_BUCKET).remove(toRemove)
      }
    } catch (e) {
      console.warn('Vault teardown warning:', e?.message || e)
    }
    for (const uid of createdUserIds) {
      try {
        await supabase.from('profiles').delete().eq('id', uid)
      } catch {}
      try {
        await supabase.auth.admin.deleteUser(uid)
      } catch {}
    }
  }

  // 5) /api/ops-health 12/12 Sensors Including WF5
  console.log('\n5. /api/ops-health 12/12 Telemetry Matrix (WF5)')
  const healthRes = await fetch(`${BASE_URL}/api/ops-health`, {
    headers: { 'x-ops-secret': opsSecret },
  })
  const healthJson = await healthRes.json().catch(() => ({}))
  const checks = Array.isArray(healthJson?.checks) ? healthJson.checks : []
  const wf5 = checks.find((c) => c.id === 'workflow_gift_voucher_ledger_integrity')
  const healthyChecks = checks.filter((c) => c.status === 'healthy').length
  assert(
    healthRes.status === 200 && checks.length === 12 && healthyChecks === 12 && healthJson?.overallStatus === 'healthy',
    `/api/ops-health reports 12/12 healthy sensors (overallStatus=${healthJson?.overallStatus})`,
    `status=${healthRes.status} healthy=${healthyChecks}/${checks.length}`
  )
  assert(
    Boolean(wf5 && wf5.status === 'healthy'),
    'WF5 sensor workflow_gift_voucher_ledger_integrity is healthy',
    wf5 ? `${wf5.status}: ${wf5.detail}` : 'missing'
  )

  console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===\n`)
  process.exit(failed > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error('Fatal E2E error:', err)
  process.exit(1)
})
