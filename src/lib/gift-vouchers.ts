import crypto from 'node:crypto'
import {
  GiftVoucherRecord,
  getOpsServiceClient,
  loadMergedOpsVault,
  mergeGiftVouchers,
  saveMergedOpsVault,
} from '@/lib/ops-bridge'
import { extractEcosystemScope } from '@/lib/ecosystem-scope'

export const GIFT_VOUCHER_AMOUNT_CENTS = 500 as const
export const ALLOWED_GIFT_QUANTITIES = [1, 5, 10, 25] as const
export type AllowedGiftQuantity = (typeof ALLOWED_GIFT_QUANTITIES)[number]

const GIFT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const GIFT_CODE_REGEX = /^SS-GIFT-[A-Z0-9]{4}-[A-Z0-9]{4}$/

export function normalizeGiftVoucherCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
}

export function isValidGiftVoucherCodeFormat(raw?: string | null): boolean {
  return GIFT_CODE_REGEX.test(normalizeGiftVoucherCode(raw))
}

export function isAllowedGiftQuantity(qty: unknown): qty is AllowedGiftQuantity {
  const n = Number(qty)
  return Number.isInteger(n) && (ALLOWED_GIFT_QUANTITIES as readonly number[]).includes(n)
}

export function generateGiftVoucherCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const bytes = crypto.randomBytes(8)
    let chars = ''
    for (let i = 0; i < 8; i++) {
      chars += GIFT_CODE_ALPHABET[bytes[i] % GIFT_CODE_ALPHABET.length]
    }
    const candidate = `SS-GIFT-${chars.slice(0, 4)}-${chars.slice(4, 8)}`
    if (!existingCodes.has(candidate)) {
      existingCodes.add(candidate)
      return candidate
    }
  }
  throw new Error('Could not generate unique gift voucher code.')
}

export function buildGiftSignupUrl(code: string): string {
  return `https://www.specialsauce.io/signup/professional?gift=${encodeURIComponent(
    normalizeGiftVoucherCode(code)
  )}`
}

export function buildGiftShareMessage(code: string, buyerName?: string | null): string {
  const cleanCode = normalizeGiftVoucherCode(code)
  const url = buildGiftSignupUrl(cleanCode)
  const fromNote = buyerName ? ` from ${buyerName.trim()}` : ''
  return `Here is a $5 SpecialSauce.io Career Gift${fromNote} that lasts a lifetime! It covers your one-time Verified Professional ID check so you get $0/mo lifetime access to verified Employers and verified open roles—and it never expires.\n\nGift Code: ${cleanCode}\nRedeem here: ${url}`
}

export async function mintGiftVouchersIdempotent(params: {
  stripeCheckoutSessionId: string
  stripePaymentIntentId?: string | null
  quantity: number
  buyerEmail: string
  buyerName?: string | null
}): Promise<{
  ok: boolean
  alreadyMinted: boolean
  vouchers: GiftVoucherRecord[]
  error?: string
}> {
  const sessionId = String(params.stripeCheckoutSessionId || '').trim()
  const buyerEmail = String(params.buyerEmail || '').trim().toLowerCase()
  const buyerName = params.buyerName ? String(params.buyerName).trim().slice(0, 80) : null
  const qty = Number(params.quantity)

  if (!sessionId || !buyerEmail || !isAllowedGiftQuantity(qty)) {
    return {
      ok: false,
      alreadyMinted: false,
      vouchers: [],
      error: 'Invalid gift voucher fulfillment parameters.',
    }
  }

  const client = getOpsServiceClient()
  if (!client) {
    return {
      ok: false,
      alreadyMinted: false,
      vouchers: [],
      error: 'Ops Vault storage client unavailable.',
    }
  }

  const vault = await loadMergedOpsVault(client)
  const allVouchers = mergeGiftVouchers(
    vault.gift_vouchers,
    vault.monitor_meta?.gift_vouchers
  )

  const existingForSession = allVouchers.filter(
    (v) => v.stripe_checkout_session_id === sessionId
  )
  if (existingForSession.length >= qty) {
    return {
      ok: true,
      alreadyMinted: true,
      vouchers: existingForSession.slice(0, qty),
    }
  }

  const existingCodeSet = new Set<string>(allVouchers.map((v) => v.code))
  const nowIso = new Date().toISOString()
  const needed = qty - existingForSession.length
  const newlyMinted: GiftVoucherRecord[] = []

  for (let i = 0; i < needed; i++) {
    const code = generateGiftVoucherCode(existingCodeSet)
    newlyMinted.push({
      code,
      amount_cents: GIFT_VOUCHER_AMOUNT_CENTS,
      status: 'available',
      buyer_email: buyerEmail,
      buyer_name: buyerName,
      stripe_checkout_session_id: sessionId,
      stripe_payment_intent_id: params.stripePaymentIntentId
        ? String(params.stripePaymentIntentId).trim()
        : null,
      purchased_at: nowIso,
      expires_at: null,
      redeemed_by_user_id: null,
      redeemed_at: null,
    })
  }

  const updatedLedger = mergeGiftVouchers(allVouchers, newlyMinted)
  vault.gift_vouchers = updatedLedger
  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    gift_vouchers: updatedLedger,
  }
  await saveMergedOpsVault(client, vault)

  const finalForSession = updatedLedger.filter(
    (v) => v.stripe_checkout_session_id === sessionId
  )
  return {
    ok: true,
    alreadyMinted: existingForSession.length > 0,
    vouchers: finalForSession,
  }
}

export async function getGiftVouchersByCheckoutSession(
  stripeCheckoutSessionId: string
): Promise<GiftVoucherRecord[]> {
  const sessionId = String(stripeCheckoutSessionId || '').trim()
  if (!sessionId) return []
  const client = getOpsServiceClient()
  if (!client) return []
  const vault = await loadMergedOpsVault(client)
  const allVouchers = mergeGiftVouchers(
    vault.gift_vouchers,
    vault.monitor_meta?.gift_vouchers
  )
  return allVouchers.filter((v) => v.stripe_checkout_session_id === sessionId)
}

export async function sendGiftVoucherBuyerEmail(params: {
  buyerEmail: string
  buyerName?: string | null
  vouchers: GiftVoucherRecord[]
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim()
  const buyerEmail = String(params.buyerEmail || '').trim().toLowerCase()
  if (!apiKey || !buyerEmail || !params.vouchers.length) {
    return { sent: false, reason: 'missing_config_or_vouchers' }
  }

  const escapeHtml = (val?: string | null) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const totalDollars = (params.vouchers.length * 5).toFixed(2)
  const greetingName = params.buyerName ? ` ${escapeHtml(params.buyerName)}` : ''

  const codeRowsHtml = params.vouchers
    .map((v, idx) => {
      const link = buildGiftSignupUrl(v.code)
      return `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;color:#94a3b8;font-size:12px;">#${idx + 1}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;color:#38bdf8;font-size:14px;font-weight:800;font-family:monospace;">${escapeHtml(v.code)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #1e293b;font-size:12px;">
            <a href="${escapeHtml(link)}" style="color:#10b981;text-decoration:underline;">Direct Redeem Link</a>
          </td>
        </tr>`
    })
    .join('')

  const sampleMsg = buildGiftShareMessage(params.vouchers[0].code, params.buyerName)

  const html = `
    <div style="background-color:#020617;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:28px;border-radius:16px;max-width:620px;margin:0 auto;border:1px solid #1e293b;">
      <div style="display:inline-block;background-color:#10b98120;border:1px solid #10b98155;color:#34d399;font-size:11px;font-weight:800;letter-spacing:0.08em;padding:4px 10px;border-radius:999px;text-transform:uppercase;margin-bottom:14px;">
        $5 Career Gift Vouchers • Never Expire
      </div>
      <h2 style="margin:0 0 10px 0;font-size:20px;color:#ffffff;">Thank you${greetingName}! Your SpecialSauce.io Gift Voucher${params.vouchers.length > 1 ? 's are' : ' is'} ready.</h2>
      <p style="margin:0 0 18px 0;font-size:14px;color:#cbd5e1;line-height:1.6;">
        Total Paid: <strong style="color:#ffffff;">$${totalDollars} USD</strong> (${params.vouchers.length} × $5.00 Verified Professional ID-check voucher${params.vouchers.length > 1 ? 's' : ''}). Each code covers a recipient&apos;s one-time $5 verification fee for $0/mo free-for-life access and never expires. Recipients still complete live Government ID + selfie verification under their own legal name.
      </p>
      <table style="width:100%;border-collapse:collapse;background-color:#0f172a;border-radius:10px;overflow:hidden;border:1px solid #1e293b;margin-bottom:18px;">
        <thead>
          <tr style="background-color:#0b1220;">
            <th style="text-align:left;padding:8px 12px;color:#94a3b8;font-size:11px;text-transform:uppercase;">#</th>
            <th style="text-align:left;padding:8px 12px;color:#94a3b8;font-size:11px;text-transform:uppercase;">Voucher Code</th>
            <th style="text-align:left;padding:8px 12px;color:#94a3b8;font-size:11px;text-transform:uppercase;">Shareable Signup Link</th>
          </tr>
        </thead>
        <tbody>
          ${codeRowsHtml}
        </tbody>
      </table>
      <div style="background-color:#0b1220;border:1px solid #1e293b;border-radius:10px;padding:14px;margin-bottom:16px;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#fbbf24;margin-bottom:6px;">Ready-to-Copy Personal Gift Message</div>
        <pre style="margin:0;white-space:pre-wrap;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px;color:#e2e8f0;line-height:1.5;">${escapeHtml(sampleMsg)}</pre>
      </div>
      <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
        For security, vouchers are delivered exclusively to the purchaser&apos;s email so you can share them personally. Need help? Reply to this email or contact <a href="mailto:support@specialsauce.io" style="color:#38bdf8;text-decoration:none;">support@specialsauce.io</a>.
      </p>
    </div>
  `

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'SpecialSauce.io <support@specialsauce.io>',
        to: [buyerEmail],
        reply_to: 'support@specialsauce.io',
        subject: `Your SpecialSauce.io $5 Career Gift Voucher${params.vouchers.length > 1 ? 's' : ''} (${params.vouchers.length} Code${params.vouchers.length > 1 ? 's' : ''})`,
        html,
      }),
    })
    if (!res.ok) {
      return { sent: false, reason: `resend_http_${res.status}` }
    }
    return { sent: true }
  } catch (err: any) {
    return { sent: false, reason: err?.message || 'network_error' }
  }
}

export async function validateGiftVoucherReadOnly(rawCode: string): Promise<{
  valid: boolean
  code: string
  status: 'available' | 'redeemed' | 'revoked' | 'not_found' | 'invalid_format'
  error?: string
}> {
  const code = normalizeGiftVoucherCode(rawCode)
  if (!isValidGiftVoucherCodeFormat(code)) {
    return {
      valid: false,
      code,
      status: 'invalid_format',
      error: 'Enter a valid $5 Gift Voucher code in the format SS-GIFT-XXXX-XXXX.',
    }
  }

  const client = getOpsServiceClient()
  if (!client) {
    return {
      valid: false,
      code,
      status: 'not_found',
      error: 'Gift voucher service is temporarily unavailable. Please try again.',
    }
  }

  const vault = await loadMergedOpsVault(client)
  const allVouchers = mergeGiftVouchers(
    vault.gift_vouchers,
    vault.monitor_meta?.gift_vouchers
  )
  const found = allVouchers.find((v) => v.code === code)
  if (!found) {
    return {
      valid: false,
      code,
      status: 'not_found',
      error: 'That gift voucher code was not found. Double-check the characters and try again.',
    }
  }
  if (found.status === 'redeemed') {
    return {
      valid: false,
      code,
      status: 'redeemed',
      error: 'This $5 Career Gift Voucher has already been redeemed.',
    }
  }
  if (found.status === 'revoked') {
    return {
      valid: false,
      code,
      status: 'revoked',
      error: 'This gift voucher is no longer active.',
    }
  }

  return {
    valid: true,
    code: found.code,
    status: 'available',
  }
}

export async function claimGiftVoucherForProfessional(params: {
  rawCode: string
  userId: string
}): Promise<{
  ok: boolean
  code?: string
  error?: string
  status?: number
}> {
  const code = normalizeGiftVoucherCode(params.rawCode)
  const userId = String(params.userId || '').trim()

  if (!userId) {
    return { ok: false, error: 'Please sign in to redeem a $5 Career Gift Voucher.', status: 401 }
  }
  if (!isValidGiftVoucherCodeFormat(code)) {
    return {
      ok: false,
      error: 'Enter a valid $5 Gift Voucher code in the format SS-GIFT-XXXX-XXXX.',
      status: 400,
    }
  }

  const client = getOpsServiceClient()
  if (!client) {
    return {
      ok: false,
      error: 'Gift voucher service is temporarily unavailable.',
      status: 503,
    }
  }

  // 1. Verify profile eligibility: must be an unverified Professional without an existing unused $5 ID credit
  const { data: profile, error: profErr } = await client
    .from('profiles')
    .select('id, role, is_verified, identity_verified, structured_skills')
    .eq('id', userId)
    .maybeSingle()

  if (profErr || !profile) {
    return { ok: false, error: 'Account profile not found.', status: 404 }
  }
  if (profile.role === 'employer') {
    return {
      ok: false,
      error: '$5 Career Gift Vouchers are for Professionals only and cannot be redeemed on Employer accounts.',
      status: 403,
    }
  }
  const isAlreadyIdVerified = Boolean(
    profile.is_verified === true || profile.identity_verified === true
  )
  const ecosystemScope = extractEcosystemScope(profile.structured_skills)
  const isEmployerScopedUpgrade = isAlreadyIdVerified && ecosystemScope.isEmployerScoped

  if (isAlreadyIdVerified && !isEmployerScopedUpgrade) {
    return {
      ok: false,
      error: 'Your Professional account already has full verified ecosystem access. You can share this $5 Career Gift with someone else!',
      status: 409,
    }
  }

  const rawSkills = Array.isArray(profile.structured_skills) ? profile.structured_skills : []
  const existingMeta =
    rawSkills.find((s: any) => s && typeof s === 'object' && s._ss_meta === true) || {}
  const existingPlanEntry =
    rawSkills.find((s: any) => s && typeof s === 'object' && s._type === 'ss_candidate_plan') || {}
  const existingMetaPlan = String(existingMeta.plan || '').trim().toLowerCase()
  const existingEntryTier = String(existingPlanEntry.tier || '').trim().toLowerCase()

  const alreadyHasVerificationCredit = Boolean(
    !isEmployerScopedUpgrade &&
      (existingMeta.verifiedExplorerPaid === true ||
        existingMeta.gift_voucher_code ||
        ['explorer', 'professional', 'prestige', 'pro'].includes(existingMetaPlan) ||
        existingPlanEntry.verifiedExplorerPaid === true ||
        existingPlanEntry.giftVoucherCode ||
        ['explorer', 'professional', 'prestige'].includes(existingEntryTier))
  )

  if (alreadyHasVerificationCredit) {
    return {
      ok: false,
      error: 'Your account already has an active $5 ID verification pass waiting for your photo ID check. You can save this voucher for someone else!',
      status: 409,
    }
  }

  // 2. Load Ops Vault & verify voucher is strictly 'available'
  const vault = await loadMergedOpsVault(client)
  const allVouchers = mergeGiftVouchers(
    vault.gift_vouchers,
    vault.monitor_meta?.gift_vouchers
  )
  const idx = allVouchers.findIndex((v) => v.code === code)
  if (idx === -1) {
    return {
      ok: false,
      error: 'That gift voucher code was not found. Double-check the characters and try again.',
      status: 404,
    }
  }

  const target = allVouchers[idx]
  if (target.status === 'redeemed') {
    return {
      ok: false,
      error: 'This $5 Career Gift Voucher has already been redeemed.',
      status: 409,
    }
  }
  if (target.status === 'revoked') {
    return {
      ok: false,
      error: 'This gift voucher is no longer active.',
      status: 410,
    }
  }

  // 3. Atomically mark voucher redeemed in Ops Vault
  const nowIso = new Date().toISOString()
  allVouchers[idx] = {
    ...target,
    status: 'redeemed',
    redeemed_by_user_id: userId,
    redeemed_at: nowIso,
  }
  vault.gift_vouchers = allVouchers
  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    gift_vouchers: allVouchers,
  }
  await saveMergedOpsVault(client, vault)

  // 4. Grant $5 Explorer verification / Full Ecosystem Access WITHOUT bypassing Stripe Identity for unverified users
  const cleanedSkills = rawSkills.filter(
    (s: any) =>
      !(
        s &&
        typeof s === 'object' &&
        (s._ss_meta === true || s._type === 'ss_candidate_plan')
      )
  )
  const updatedSkills = [
    ...cleanedSkills,
    {
      ...existingMeta,
      _ss_meta: true,
      plan: 'explorer',
      verifiedExplorerPaid: true,
      ecosystemScope: 'full',
      ecosystemActivated: true,
      ecosystemActivatedAt: nowIso,
      gift_voucher_code: code,
      gift_voucher_redeemed_at: nowIso,
    },
    {
      ...existingPlanEntry,
      _type: 'ss_candidate_plan',
      tier: 'explorer',
      verifiedExplorerPaid: true,
      giftVoucherCode: code,
      updatedAt: nowIso,
    },
  ]

  const { error: updErr } = await client
    .from('profiles')
    .update({
      structured_skills: updatedSkills,
      ...(isEmployerScopedUpgrade ? { is_discoverable: true } : {}),
    })
    .eq('id', userId)

  if (updErr) {
    return {
      ok: false,
      error: 'Voucher recorded, but profile credit sync failed. Please contact support@specialsauce.io.',
      status: 500,
    }
  }

  return { ok: true, code, instantEcosystemUnlock: isEmployerScopedUpgrade } as any
}
