import { isPaidEmployerWorkspaceTier } from '@/lib/employer-billing'
import {
  findFoundingOfferRedemption,
  getFoundingEmployerOfferStatus,
  hashEmployerEin,
  recordFoundingOfferRedemption,
} from '@/lib/ops-bridge'

export const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'ymail.com',
  'mail.com',
  'gmx.com',
  'test.com',
  'example.com',
])

export function normalizeCorporateDomain(raw?: string | null): string {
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

export function isEligibleCorporateDomain(domain?: string | null): boolean {
  const normalized = normalizeCorporateDomain(domain)
  return Boolean(
    normalized &&
      normalized.includes('.') &&
      !FREE_EMAIL_DOMAINS.has(normalized)
  )
}

export function extractEinTagValue(description?: string | null): string {
  const m = String(description || '').match(/\[EIN:([^\]]+)\]/i)
  return m?.[1]?.trim() || ''
}

function stripVerificationManagedTags(description?: string | null): string {
  return String(description || '')
    .replace(/\s*\[TIER:[a-z]+\]/gi, '')
    .replace(/\s*\[TOPUP:\d+\]/gi, '')
    .replace(/\s*\[VERIFY_PAID\]/gi, '')
    .replace(/\s*\[FOUNDING_LAUNCH\]/gi, '')
    .replace(/\s*\[FOUNDING_ROLE_USED\]/gi, '')
    .replace(/\s*\[FOUNDING_ROLE_ID:[^\]]*\]/gi, '')
    .replace(/\s*\[CREDIT25_USED\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseRolloverTag(description?: string | null): number {
  const match = String(description || '').match(/\[TOPUP:(\d+)\]/i)
  return match ? Math.max(0, parseInt(match[1], 10) || 0) : 0
}

export async function checkEmployerFoundingEligibility(params: {
  sbAdmin: any
  organizationId: string
  userId: string
  userEmail?: string | null
  orgObj?: any
  explicitEin?: string | null
}): Promise<{
  eligible: boolean
  reason?: string
  domain: string
  einFormatted: string
  einHash: string
  remainingSlots: number
  sponsoredBridgeChecksPerRole: number
}> {
  const offerStatus = await getFoundingEmployerOfferStatus(true)
  let orgObj = params.orgObj
  if (!orgObj && params.organizationId) {
    const { data } = await params.sbAdmin
      .from('organizations')
      .select('id, domain, description, verification_status, subscription_status, subscription_tier')
      .eq('id', params.organizationId)
      .maybeSingle()
    orgObj = data
  }

  const orgDesc = String(orgObj?.description || '')
  const domain =
    normalizeCorporateDomain(orgObj?.domain) ||
    normalizeCorporateDomain(params.userEmail)
  const einFormatted = String(params.explicitEin || extractEinTagValue(orgDesc)).trim()
  const einHash = einFormatted ? hashEmployerEin(einFormatted) : ''

  if (!isEligibleCorporateDomain(domain)) {
    return {
      eligible: false,
      reason: 'corporate_domain_required',
      domain,
      einFormatted,
      einHash,
      remainingSlots: offerStatus.remainingSlots,
      sponsoredBridgeChecksPerRole: offerStatus.sponsoredBridgeChecksPerRole,
    }
  }

  const ledgerDup = findFoundingOfferRedemption(offerStatus.offer.redemptions, {
    orgId: params.organizationId,
    domain,
    einHash,
    adminUserId: params.userId,
  })
  const isSameOrgResuming = Boolean(
    ledgerDup &&
      ledgerDup.record.org_id === params.organizationId &&
      (!ledgerDup.record.admin_user_id || ledgerDup.record.admin_user_id === params.userId)
  )

  if (ledgerDup && !isSameOrgResuming) {
    return {
      eligible: false,
      reason: `duplicate_${ledgerDup.matchedBy}`,
      domain,
      einFormatted,
      einHash,
      remainingSlots: offerStatus.remainingSlots,
      sponsoredBridgeChecksPerRole: offerStatus.sponsoredBridgeChecksPerRole,
    }
  }

  if (!isSameOrgResuming && (!offerStatus.enabled || offerStatus.remainingSlots <= 0)) {
    return {
      eligible: false,
      reason: 'offer_unavailable',
      domain,
      einFormatted,
      einHash,
      remainingSlots: offerStatus.remainingSlots,
      sponsoredBridgeChecksPerRole: offerStatus.sponsoredBridgeChecksPerRole,
    }
  }

  // Cross-check Supabase organizations for another verified or founding org on the same domain
  const { data: domainMatches } = await params.sbAdmin
    .from('organizations')
    .select('id, domain, verification_status, subscription_status, description')
    .ilike('domain', domain)
    .limit(10)

  const otherDomainClaim = (domainMatches || []).find(
    (o: any) =>
      o.id !== params.organizationId &&
      (String(o.subscription_status || '').toLowerCase() === 'founding_launch' ||
        /\[FOUNDING_LAUNCH\]/i.test(String(o.description || '')) ||
        String(o.verification_status || '').toLowerCase() === 'verified')
  )
  if (otherDomainClaim) {
    return {
      eligible: false,
      reason: 'duplicate_domain_org',
      domain,
      einFormatted,
      einHash,
      remainingSlots: offerStatus.remainingSlots,
      sponsoredBridgeChecksPerRole: offerStatus.sponsoredBridgeChecksPerRole,
    }
  }

  if (einFormatted) {
    const { data: einMatches } = await params.sbAdmin
      .from('organizations')
      .select('id, description')
      .ilike('description', `%[EIN:${einFormatted}]%`)
      .limit(5)

    const otherEinClaim = (einMatches || []).find(
      (o: any) => o.id !== params.organizationId
    )
    if (otherEinClaim) {
      return {
        eligible: false,
        reason: 'duplicate_ein_org',
        domain,
        einFormatted,
        einHash,
        remainingSlots: offerStatus.remainingSlots,
        sponsoredBridgeChecksPerRole: offerStatus.sponsoredBridgeChecksPerRole,
      }
    }
  }

  return {
    eligible: true,
    domain,
    einFormatted,
    einHash,
    remainingSlots: offerStatus.remainingSlots,
    sponsoredBridgeChecksPerRole: offerStatus.sponsoredBridgeChecksPerRole,
  }
}

export async function fulfillPaidEmployerVerificationPass(params: {
  sbAdmin: any
  organizationId: string
  userId?: string | null
  customerEmail?: string | null
  stripeCustomerId?: string | null
  amountPaidCents: number
  paymentStatus?: string | null
  metadata?: Record<string, string | undefined> | null
}): Promise<{
  success: boolean
  grantedFoundingLaunch: boolean
  paidDeposit: boolean
  subscriptionStatus: string
  subscriptionTier: string
  fallbackReason?: string
}> {
  const { data: orgObj } = await params.sbAdmin
    .from('organizations')
    .select('*')
    .eq('id', params.organizationId)
    .maybeSingle()

  if (!orgObj) {
    return {
      success: false,
      grantedFoundingLaunch: false,
      paidDeposit: false,
      subscriptionStatus: 'inactive',
      subscriptionTier: 'free',
      fallbackReason: 'org_not_found',
    }
  }

  const rawDesc = String(orgObj.description || '')
  const amountPaidCents = Math.max(0, Number(params.amountPaidCents || 0))
  const paidDeposit =
    (String(params.paymentStatus || '').toLowerCase() === 'paid' &&
      amountPaidCents >= 2500) ||
    /\[VERIFY_PAID\]/i.test(rawDesc)

  const currentTotal = Math.max(0, Number(orgObj.connection_credits || 0))
  const preservedRollover = Math.min(currentTotal, parseRolloverTag(rawDesc))
  const topupTag = preservedRollover > 0 ? `[TOPUP:${preservedRollover}]` : ''
  const verifyPaidTag = paidDeposit ? '[VERIFY_PAID]' : ''
  const creditUsedTag = /\[CREDIT25_USED\]/i.test(rawDesc) ? '[CREDIT25_USED]' : ''
  const foundingUsedTag = /\[FOUNDING_ROLE_USED\]/i.test(rawDesc)
    ? '[FOUNDING_ROLE_USED]'
    : ''
  const foundingRoleIdTag =
    (rawDesc.match(/\[FOUNDING_ROLE_ID:[^\]]+\]/i) || [])[0] || ''

  const alreadyPaidPlan =
    String(orgObj.subscription_status || '').toLowerCase() === 'active' &&
    isPaidEmployerWorkspaceTier(orgObj.subscription_tier)

  if (alreadyPaidPlan) {
    const cleanDesc = stripVerificationManagedTags(rawDesc)
    const existingFoundingTag = /\[FOUNDING_LAUNCH\]/i.test(rawDesc)
      ? '[FOUNDING_LAUNCH]'
      : ''
    const taggedDesc = `${cleanDesc} [TIER:${orgObj.subscription_tier}] ${verifyPaidTag} ${creditUsedTag} ${existingFoundingTag} ${foundingUsedTag} ${foundingRoleIdTag} ${topupTag}`
      .replace(/\s+/g, ' ')
      .trim()

    await params.sbAdmin
      .from('organizations')
      .update({
        description: taggedDesc,
        ...(params.stripeCustomerId
          ? { stripe_customer_id: params.stripeCustomerId }
          : {}),
      })
      .eq('id', params.organizationId)

    return {
      success: true,
      grantedFoundingLaunch: Boolean(existingFoundingTag),
      paidDeposit,
      subscriptionStatus: orgObj.subscription_status,
      subscriptionTier: orgObj.subscription_tier,
    }
  }

  let grantedFoundingLaunch = false
  let fallbackReason: string | undefined

  const alreadyFoundingOrg =
    String(orgObj.subscription_status || '').toLowerCase() === 'founding_launch' ||
    /\[FOUNDING_LAUNCH\]/i.test(rawDesc)

  const shouldAttemptFounding =
    paidDeposit &&
    (alreadyFoundingOrg ||
      params.metadata?.foundingOfferEligible !== 'false')

  if (shouldAttemptFounding) {
    const eligibility = await checkEmployerFoundingEligibility({
      sbAdmin: params.sbAdmin,
      organizationId: params.organizationId,
      userId: String(params.userId || ''),
      userEmail: params.customerEmail || params.metadata?.foundingDomain || '',
      orgObj,
    })

    if (eligibility.eligible) {
      const ledgerRes = await recordFoundingOfferRedemption({
        orgId: params.organizationId,
        domain:
          eligibility.domain ||
          normalizeCorporateDomain(params.metadata?.foundingDomain) ||
          normalizeCorporateDomain(params.customerEmail),
        einHash:
          eligibility.einHash ||
          String(params.metadata?.foundingEinHash || '').trim(),
        adminUserId: String(params.userId || '').trim(),
      })

      if (ledgerRes.success) {
        grantedFoundingLaunch = true
      } else {
        fallbackReason = ledgerRes.duplicateReason || 'slot_claim_rejected'
      }
    } else {
      fallbackReason = eligibility.reason || 'ineligible'
    }
  } else {
    fallbackReason = paidDeposit ? 'offer_not_requested' : 'zero_payment'
  }

  const nextSubStatus = grantedFoundingLaunch
    ? 'founding_launch'
    : 'verified_sandbox'
  const nextSubTier = 'explorer'
  const foundingLaunchTag = grantedFoundingLaunch ? '[FOUNDING_LAUNCH]' : ''
  const cleanDesc = stripVerificationManagedTags(rawDesc)
  const taggedDesc = `${cleanDesc} [TIER:explorer] ${verifyPaidTag} ${creditUsedTag} ${foundingLaunchTag} ${foundingUsedTag} ${foundingRoleIdTag} ${topupTag}`
    .replace(/\s+/g, ' ')
    .trim()

  const normalizedDomain =
    normalizeCorporateDomain(orgObj.domain) ||
    normalizeCorporateDomain(params.metadata?.foundingDomain) ||
    normalizeCorporateDomain(params.customerEmail)

  await params.sbAdmin
    .from('organizations')
    .update({
      verification_status: 'verified',
      subscription_status: nextSubStatus,
      subscription_tier: nextSubTier,
      description: taggedDesc,
      ...(normalizedDomain && !orgObj.domain ? { domain: normalizedDomain } : {}),
      ...(params.stripeCustomerId
        ? { stripe_customer_id: params.stripeCustomerId }
        : {}),
    })
    .eq('id', params.organizationId)

  return {
    success: true,
    grantedFoundingLaunch,
    paidDeposit,
    subscriptionStatus: nextSubStatus,
    subscriptionTier: nextSubTier,
    fallbackReason,
  }
}
