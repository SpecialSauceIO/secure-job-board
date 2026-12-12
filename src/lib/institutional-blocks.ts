import crypto from 'crypto'
import {
  getOpsServiceClient,
  INSTITUTIONAL_PACKAGE_CATALOG,
  type InstitutionalBlock,
  type InstitutionalEntityIdType,
  type InstitutionalOrgCategory,
  type InstitutionalPackageKey,
  loadMergedOpsVault,
  mergeInstitutionalBlocks,
  saveMergedOpsVault,
} from '@/lib/ops-bridge'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateSegment(len = 4): string {
  const bytes = crypto.randomBytes(len)
  let out = ''
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  return out
}

export function generateInstitutionalCode(prefix: 'SS-PRO' | 'SS-EMP'): string {
  return `${prefix}-${generateSegment(4)}-${generateSegment(4)}`
}

export function normalizeDomainFromInput(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .trim()
  if (cleaned.includes('@')) {
    return cleaned.split('@')[1]?.trim() || ''
  }
  return cleaned
}

export function parseAllowedEmailDomains(raw?: string | string[] | null): string[] {
  const parts = Array.isArray(raw)
    ? raw
    : String(raw || '')
        .split(/[\s,;]+/)
        .filter(Boolean)
  const set = new Set<string>()
  for (const part of parts) {
    const norm = normalizeDomainFromInput(part).replace(/^@+/, '')
    if (norm && norm.includes('.') && !norm.includes(' ')) {
      set.add(norm)
    }
  }
  return Array.from(set)
}

export async function createPendingInstitutionalBlock(input: {
  org_name: string
  org_category: InstitutionalOrgCategory
  official_domain: string
  website_url: string
  contact_name: string
  contact_title: string
  contact_email: string
  user_id: string
  no_fee_attestation: boolean
  entity_identifier: string
  entity_identifier_type: InstitutionalEntityIdType
  department_or_program: string
  street_address: string
  address_line2?: string
  city: string
  state: string
  zip_code: string
  city_state?: string
  contact_phone: string
  verification_url: string
  program_use_summary?: string
  email_domain: string
  domain_matches_website: boolean
  is_public_institutional_tld: boolean
  dns_mx_valid: boolean
  package_key: InstitutionalPackageKey
  allowed_email_domains: string[]
  allowed_employer_domains?: string[]
}): Promise<{ ok: boolean; block?: InstitutionalBlock; error?: string }> {
  const client = getOpsServiceClient()
  if (!client) {
    return { ok: false, error: 'Operations vault storage is temporarily unavailable.' }
  }

  const pkg = INSTITUTIONAL_PACKAGE_CATALOG[input.package_key]
  if (!pkg) {
    return { ok: false, error: 'Invalid institutional package tier.' }
  }

  const vault = await loadMergedOpsVault(client)
  const existingBlocks = mergeInstitutionalBlocks(
    vault.institutional_blocks,
    vault.monitor_meta?.institutional_blocks
  )

  const usedCodes = new Set<string>()
  for (const b of existingBlocks) {
    if (b.pro_code) usedCodes.add(b.pro_code.toUpperCase())
    if (b.emp_code) usedCodes.add(b.emp_code.toUpperCase())
  }

  let proCode = generateInstitutionalCode('SS-PRO')
  while (usedCodes.has(proCode)) proCode = generateInstitutionalCode('SS-PRO')
  usedCodes.add(proCode)

  let empCode = generateInstitutionalCode('SS-EMP')
  while (usedCodes.has(empCode)) empCode = generateInstitutionalCode('SS-EMP')

  const nowIso = new Date().toISOString()
  const blockId = `inst_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
  const cleanStreet = input.street_address.trim()
  const cleanLine2 = String(input.address_line2 || '').trim()
  const cleanCity = input.city.trim()
  const cleanState = input.state.trim().toUpperCase()
  const cleanZip = input.zip_code.trim()
  const derivedCityState =
    cleanCity && cleanState
      ? `${cleanCity}, ${cleanState}${cleanZip ? ` ${cleanZip}` : ''}`
      : String(input.city_state || '').trim()

  const newBlock: InstitutionalBlock = {
    block_id: blockId,
    org_name: input.org_name.trim(),
    org_category: input.org_category,
    official_domain: normalizeDomainFromInput(input.official_domain),
    website_url: input.website_url.trim(),
    contact_name: input.contact_name.trim(),
    contact_title: input.contact_title.trim(),
    contact_email: input.contact_email.trim().toLowerCase(),
    user_id: input.user_id.trim(),
    no_fee_attestation: Boolean(input.no_fee_attestation),
    entity_identifier: input.entity_identifier.trim(),
    entity_identifier_type: input.entity_identifier_type,
    department_or_program: input.department_or_program.trim(),
    street_address: cleanStreet,
    address_line2: cleanLine2,
    city: cleanCity,
    state: cleanState,
    zip_code: cleanZip,
    city_state: derivedCityState,
    contact_phone: input.contact_phone.trim(),
    verification_url: input.verification_url.trim(),
    program_use_summary: String(input.program_use_summary || '').trim(),
    email_domain: input.email_domain.trim().toLowerCase(),
    domain_matches_website: Boolean(input.domain_matches_website),
    is_public_institutional_tld: Boolean(input.is_public_institutional_tld),
    dns_mx_valid: Boolean(input.dns_mx_valid),
    verification_notes: '',
    package_key: pkg.key,
    amount_cents: pkg.amount_cents,
    pro_seats_total: pkg.pro_seats_total,
    emp_passes_total: pkg.emp_passes_total,
    pro_code: proCode,
    emp_code: empCode,
    pro_code_paused: false,
    emp_code_paused: false,
    pro_code_rotated_at: null,
    emp_code_rotated_at: null,
    revoked_codes: [],
    allowed_email_domains: input.allowed_email_domains,
    allowed_employer_domains: input.allowed_employer_domains || [],
    collaborators: [],
    status: 'pending_payment',
    stripe_checkout_session_id: null,
    stripe_payment_intent_id: null,
    paid_at: null,
    approved_at: null,
    approved_by: null,
    refunded_at: null,
    rejection_reason: null,
    ops_ticket_id: null,
    created_at: nowIso,
    updated_at: nowIso,
    pro_redemptions: [],
    employer_redemptions: [],
  }

  const nextBlocks = mergeInstitutionalBlocks(existingBlocks, [newBlock])
  vault.institutional_blocks = nextBlocks
  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    institutional_blocks: nextBlocks,
  }
  await saveMergedOpsVault(client, vault)
  return { ok: true, block: newBlock }
}

export async function attachStripeSessionToInstitutionalBlock(
  blockId: string,
  stripeCheckoutSessionId: string
): Promise<void> {
  const client = getOpsServiceClient()
  if (!client || !blockId || !stripeCheckoutSessionId) return
  const vault = await loadMergedOpsVault(client)
  const blocks = mergeInstitutionalBlocks(
    vault.institutional_blocks,
    vault.monitor_meta?.institutional_blocks
  )
  const idx = blocks.findIndex((b) => b.block_id === blockId)
  if (idx === -1) return
  const nowIso = new Date().toISOString()
  blocks[idx] = {
    ...blocks[idx],
    stripe_checkout_session_id: stripeCheckoutSessionId,
    updated_at: nowIso,
  }
  vault.institutional_blocks = blocks
  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    institutional_blocks: blocks,
  }
  await saveMergedOpsVault(client, vault)
}

export async function markInstitutionalBlockPaidForReview(params: {
  blockId: string
  stripeCheckoutSessionId: string
  stripePaymentIntentId?: string | null
  customerEmail?: string | null
  isQaPaymentBypass?: boolean
}): Promise<{ ok: boolean; block?: InstitutionalBlock; createdTicketId?: string | null }> {
  const client = getOpsServiceClient()
  if (!client || !params.blockId) return { ok: false }

  const vault = await loadMergedOpsVault(client)
  const blocks = mergeInstitutionalBlocks(
    vault.institutional_blocks,
    vault.monitor_meta?.institutional_blocks
  )
  const idx = blocks.findIndex((b) => b.block_id === params.blockId)
  if (idx === -1) return { ok: false }

  const existing = blocks[idx]
  const nowIso = new Date().toISOString()

  // Never downgrade an already active/paused/rejected block back to pending_review
  const nextStatus =
    existing.status === 'pending_payment' ? 'pending_review' : existing.status

  let ticketId = existing.ops_ticket_id || null
  const existingTicket = ticketId
    ? (vault.work_items || []).find((w: any) => String(w.id) === ticketId)
    : (vault.work_items || []).find(
        (w: any) => String(w.related_ref_id || '') === existing.block_id
      )

  if (!existingTicket) {
    ticketId = `TKT-${Date.now().toString().slice(-6)}`
    const pkg = INSTITUTIONAL_PACKAGE_CATALOG[existing.package_key]
    const categoryLabel =
      existing.org_category === 'higher_education'
        ? 'Accredited College / University / Technical Institute'
        : existing.org_category === 'workforce_board'
        ? 'Public Workforce Board / Government Agency'
        : 'Tax-Exempt Workforce / Veteran Transition Program'

    const idTypeLabel =
      existing.entity_identifier_type === 'ipeds'
        ? 'NCES IPEDS ID'
        : existing.entity_identifier_type === 'gov_agency_id'
        ? 'Government Agency / WIOA Board ID'
        : 'IRS Tax-Exempt EIN'

    vault.work_items.unshift({
      id: ticketId,
      work_item_type: 'Support_Ticket',
      state: 'open',
      status: 'new',
      priority: 'P1_High',
      owned_by: 'Billing & Trust Specialist',
      subject: params.isQaPaymentBypass
        ? `[INSTITUTIONAL PARTNER REVIEW · QA PAYMENT BYPASS] ${existing.org_name} — ${pkg.name} ($0 QA Test)`
        : `[INSTITUTIONAL PARTNER REVIEW] ${existing.org_name} — ${pkg.name} (${pkg.price_formatted} Paid)`,
      category: 'Institutional Partner Verification',
      platform_area: 'Billing, Subscriptions & Credits',
      root_cause: 'Verification / DNS Config Hold',
      related_ref_id: existing.block_id,
      account_tier: `Institutional Partner • ${pkg.name}`,
      description: [
        params.isQaPaymentBypass
          ? `[QA PAYMENT BYPASS] Institutional Partner Block routed directly to Ops verification ($0 QA Test — no Stripe charge created).`
          : `A paid Institutional Partner Block is ready for verification and activation in Ops.`,
        `Organization: ${existing.org_name}`,
        `Department / Program: ${existing.department_or_program || 'N/A'}`,
        `Physical Address: ${
          existing.street_address
            ? [
                existing.street_address,
                existing.address_line2,
                existing.city && existing.state
                  ? `${existing.city}, ${existing.state} ${existing.zip_code}`.trim()
                  : existing.city_state,
              ]
                .filter(Boolean)
                .join(', ')
            : existing.city_state || 'N/A'
        }`,
        `Category: ${categoryLabel}`,
        `${idTypeLabel}: ${existing.entity_identifier || 'N/A'}`,
        `Website: ${existing.website_url}`,
        `Staff Directory / Program URL: ${existing.verification_url || 'N/A'}`,
        `Official Domain: ${existing.official_domain}`,
        `Primary Contact: ${existing.contact_name} (${existing.contact_title}) — ${existing.contact_email} · ${existing.contact_phone || 'N/A'}`,
        `Automated Signals: TLD=${existing.is_public_institutional_tld ? 'PUBLIC .EDU/.GOV' : 'NON-.EDU/.GOV'} | EmailDomainMatch=${existing.domain_matches_website ? 'MATCH' : 'MISMATCH (' + existing.email_domain + ' vs ' + existing.official_domain + ')'} | DNS_MX=${existing.dns_mx_valid ? 'LIVE' : 'MISSING'}`,
        ...(existing.program_use_summary
          ? [`Intended Program Use: ${existing.program_use_summary}`]
          : []),
        `Allowed Participant Domains: ${existing.allowed_email_domains.length > 0 ? existing.allowed_email_domains.join(', ') : 'Unrestricted'}`,
        `Allowed Employer Domains: ${existing.allowed_employer_domains.length > 0 ? existing.allowed_employer_domains.join(', ') : 'Unrestricted'}`,
        `Package: ${pkg.name} (${pkg.price_formatted} — ${pkg.pro_seats_total} Professional Seats + ${pkg.emp_passes_total} Founding Employer Passes)`,
        `No-Fee Direct-Program Attestation: ${existing.no_fee_attestation ? 'Confirmed' : 'Missing'}`,
        `Stripe Session ID: ${params.stripeCheckoutSessionId}`,
        `Stripe PaymentIntent ID: ${params.stripePaymentIntentId || 'Pending'}`,
      ].join('\n'),
      reporter_user_id: existing.user_id || 'institutional-partner',
      reporter_name: existing.contact_name || existing.org_name,
      reporter_email: existing.contact_email || params.customerEmail || 'partner@specialsauce.io',
      reporter_role: 'PARTNER',
      organization_context: `${existing.org_name} (${existing.official_domain})`,
      page_url: '/dashboard/partner',
      attachments: [],
      created_at: nowIso,
      updated_at: nowIso,
      thread: [
        {
          id: `sys-${Date.now()}`,
          author: 'Institutional Checkout Gate',
          direction: 'internal_note',
          text: `Payment confirmed via Stripe (${pkg.price_formatted}). Codes remain locked until Operations approves or rejects & refunds this block in the Institutional Partner Blocks panel.`,
          created_at: nowIso,
        },
      ],
    })
  } else if (!ticketId) {
    ticketId = String(existingTicket.id)
  }

  const updatedBlock: InstitutionalBlock = {
    ...existing,
    status: nextStatus,
    stripe_checkout_session_id:
      params.stripeCheckoutSessionId || existing.stripe_checkout_session_id,
    stripe_payment_intent_id:
      params.stripePaymentIntentId || existing.stripe_payment_intent_id,
    paid_at: existing.paid_at || nowIso,
    ops_ticket_id: ticketId,
    updated_at: nowIso,
  }

  blocks[idx] = updatedBlock
  vault.institutional_blocks = blocks
  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    institutional_blocks: blocks,
  }
  await saveMergedOpsVault(client, vault)
  return { ok: true, block: updatedBlock, createdTicketId: ticketId }
}

export function getViewerRoleForInstitutionalBlock(
  block: InstitutionalBlock,
  userId?: string | null,
  userEmail?: string | null
): 'owner' | 'coordinator' | null {
  const cleanId = String(userId || '').trim()
  const cleanEmail = String(userEmail || '').trim().toLowerCase()
  if (
    (cleanId && block.user_id === cleanId) ||
    (cleanEmail && block.contact_email.toLowerCase() === cleanEmail)
  ) {
    return 'owner'
  }
  if (
    cleanEmail &&
    (block.status === 'active' || block.status === 'paused') &&
    Array.isArray(block.collaborators) &&
    block.collaborators.some(
      (c) => c.status === 'active' && c.email.toLowerCase() === cleanEmail
    )
  ) {
    return 'coordinator'
  }
  return null
}

export async function getInstitutionalBlocksForUser(params: {
  userId: string
  userEmail?: string | null
}): Promise<InstitutionalBlock[]> {
  const client = getOpsServiceClient()
  if (!client) return []
  const vault = await loadMergedOpsVault(client)
  const blocks = mergeInstitutionalBlocks(
    vault.institutional_blocks,
    vault.monitor_meta?.institutional_blocks
  )
  return blocks.filter(
    (b) =>
      !b.archived &&
      getViewerRoleForInstitutionalBlock(b, params.userId, params.userEmail) !== null
  )
}

export async function markInstitutionalProIdentityVerified(userId: string): Promise<void> {
  if (!userId) return
  const client = getOpsServiceClient()
  if (!client) return
  try {
    const vault = await loadMergedOpsVault(client)
    const blocks = mergeInstitutionalBlocks(
      vault.institutional_blocks,
      vault.monitor_meta?.institutional_blocks
    )
    let changed = false
    const nowIso = new Date().toISOString()
    for (const block of blocks) {
      for (const r of block.pro_redemptions) {
        if (r.user_id === userId && r.status !== 'revoked' && (!r.id_verified || !r.id_check_consumed)) {
          r.id_verified = true
          r.identity_verified = true
          r.id_check_consumed = true
          r.updated_at = nowIso
          block.updated_at = nowIso
          changed = true
        }
      }
    }
    if (changed) {
      vault.institutional_blocks = blocks
      vault.monitor_meta = {
        ...(vault.monitor_meta || {}),
        institutional_blocks: blocks,
      }
      await saveMergedOpsVault(client, vault)
    }
  } catch (err) {
    console.error('[markInstitutionalProIdentityVerified] error:', err)
  }
}

export async function getActiveInstitutionalSponsorshipForUser(userId: string): Promise<{
  block_id: string
  org_name: string
  redeemed_at: string
  sponsored_until: string
  isExpired: boolean
  daysRemaining: number
} | null> {
  if (!userId) return null
  const client = getOpsServiceClient()
  if (!client) return null
  try {
    const vault = await loadMergedOpsVault(client)
    const blocks = mergeInstitutionalBlocks(
      vault.institutional_blocks,
      vault.monitor_meta?.institutional_blocks
    )
    let best: {
      block_id: string
      org_name: string
      redeemed_at: string
      sponsored_until: string
      untilTs: number
    } | null = null
    for (const b of blocks) {
      const match = b.pro_redemptions.find((r) => r.user_id === userId && r.status !== 'revoked')
      if (!match) continue
      const untilTs = Date.parse(match.sponsored_until || '') || 0
      if (!best || untilTs > best.untilTs) {
        best = {
          block_id: b.block_id,
          org_name: b.org_name,
          redeemed_at: match.redeemed_at,
          sponsored_until: match.sponsored_until,
          untilTs,
        }
      }
    }
    if (!best) return null
    const now = Date.now()
    const isExpired = best.untilTs > 0 && now > best.untilTs
    const daysRemaining = isExpired
      ? 0
      : Math.max(0, Math.ceil((best.untilTs - now) / (1000 * 60 * 60 * 24)))
    return {
      block_id: best.block_id,
      org_name: best.org_name,
      redeemed_at: best.redeemed_at,
      sponsored_until: best.sponsored_until,
      isExpired,
      daysRemaining,
    }
  } catch {
    return null
  }
}
