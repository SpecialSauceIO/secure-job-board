import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import {
  getOpsServiceClient,
  loadMergedOpsVault,
  mergeInstitutionalBlocks,
  saveMergedOpsVault,
} from '@/lib/ops-bridge'
import { isServerBlockedEmployerDomain } from '@/lib/server/employer-domain-gate'
import {
  normalizeCorporateDomain,
} from '@/lib/founding-offer-fulfillment'
import { sendInstitutionalCodeRedeemedEmail } from '@/lib/lifecycle-emails'

const REDEEM_RATE_WINDOW_MS = 10 * 60 * 1000
const REDEEM_MAX_ATTEMPTS = 12
const redeemAttempts = new Map<string, number[]>()

function checkRedeemRateLimit(key: string): boolean {
  const now = Date.now()
  const recent = (redeemAttempts.get(key) || []).filter((ts) => now - ts < REDEEM_RATE_WINDOW_MS)
  if (recent.length >= REDEEM_MAX_ATTEMPTS) {
    redeemAttempts.set(key, recent)
    return false
  }
  recent.push(now)
  redeemAttempts.set(key, recent)
  return true
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in before redeeming a partner code.' },
        { status: 401 }
      )
    }

    if (!checkRedeemRateLimit(user.id)) {
      return NextResponse.json(
        { error: 'Too many code redemption attempts. Please wait a few minutes and try again.' },
        { status: 429 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const rawCode = String(body?.code || '').trim().toUpperCase()
    if (!rawCode.startsWith('SS-PRO-') && !rawCode.startsWith('SS-EMP-')) {
      return NextResponse.json(
        {
          error:
            'Invalid code format. Partner codes start with SS-PRO- (Professionals) or SS-EMP- (Employers).',
        },
        { status: 400 }
      )
    }

    const opsClient = getOpsServiceClient()
    if (!opsClient) {
      return NextResponse.json(
        { error: 'Partner verification ledger is temporarily unavailable.' },
        { status: 503 }
      )
    }

    const sbUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
    const srvKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
    const sbAdmin =
      sbUrl && srvKey
        ? createSupabaseAdmin(sbUrl, srvKey, { auth: { persistSession: false } })
        : supabase

    const vault = await loadMergedOpsVault(opsClient)
    const blocks = mergeInstitutionalBlocks(
      vault.institutional_blocks,
      vault.monitor_meta?.institutional_blocks
    )

    const isProCode = rawCode.startsWith('SS-PRO-')

    // Check if this code was rotated out by its sponsoring institution
    const rotatedOwner = blocks.find((b) =>
      Array.isArray(b.revoked_codes) && b.revoked_codes.includes(rawCode)
    )
    if (rotatedOwner) {
      return NextResponse.json(
        {
          error:
            'This code was rotated by the sponsoring institution. Contact your program administrator for the current code.',
        },
        { status: 400 }
      )
    }

    const blockIdx = blocks.findIndex((b) =>
      isProCode ? b.pro_code.toUpperCase() === rawCode : b.emp_code.toUpperCase() === rawCode
    )

    if (blockIdx === -1) {
      return NextResponse.json(
        { error: 'Partner code not recognized. Please double-check the code with your program coordinator.' },
        { status: 404 }
      )
    }

    const block = { ...blocks[blockIdx] }
    if (block.status !== 'active') {
      return NextResponse.json(
        {
          error:
            block.status === 'pending_review'
              ? 'This partner seat block is currently awaiting institutional verification and is not active yet.'
              : block.status === 'paused'
              ? 'New redemptions for this partner block are currently paused.'
              : 'This partner code is no longer active.',
        },
        { status: 403 }
      )
    }

    if (isProCode && block.pro_code_paused) {
      return NextResponse.json(
        { error: 'New Professional seat redemptions are currently paused by the sponsoring institution.' },
        { status: 403 }
      )
    }
    if (!isProCode && block.emp_code_paused) {
      return NextResponse.json(
        { error: 'New Employer Pass redemptions are currently paused by the sponsoring institution.' },
        { status: 403 }
      )
    }

    const { data: profile } = await sbAdmin
      .from('profiles')
      .select('id, role, full_name, identity_verified, is_verified, structured_skills')
      .eq('id', user.id)
      .maybeSingle()

    const resolvedProfileRole = String(profile?.role || user.user_metadata?.role || '').toLowerCase()

    const nowIso = new Date().toISOString()

    // =========================================================================
    // 1. SS-PRO-... REDEMPTION (PROFESSIONALS — 90-DAY SPONSORED PRO, $0 CARD)
    // =========================================================================
    if (isProCode) {
      if (resolvedProfileRole === 'employer') {
        return NextResponse.json(
          {
            error:
              'SS-PRO codes are for Professional participant accounts. Employers should redeem an SS-EMP Partner Employer Pass code.',
          },
          { status: 400 }
        )
      }

      const userEmail = String(user.email || '').trim().toLowerCase()
      const userEmailDomain = userEmail.includes('@') ? userEmail.split('@')[1] : ''
      if (block.allowed_email_domains.length > 0) {
        const domainAllowed = Boolean(
          userEmailDomain &&
            block.allowed_email_domains.some(
              (allowed) =>
                userEmailDomain === allowed || userEmailDomain.endsWith(`.${allowed}`)
            )
        )
        if (!domainAllowed) {
          return NextResponse.json(
            {
              error: `This campus/program code requires an email ending in: ${block.allowed_email_domains.join(', ')}.`,
            },
            { status: 403 }
          )
        }
      }

      const existingProRow = block.pro_redemptions.find((r) => r.user_id === user.id)
      if (existingProRow && existingProRow.status !== 'revoked') {
        return NextResponse.json(
          {
            error: `You have already redeemed a sponsored seat from ${block.org_name}.`,
          },
          { status: 409 }
        )
      }
      if (existingProRow && existingProRow.status === 'revoked') {
        const rotatedAfterRevoke = Boolean(
          block.pro_code_rotated_at &&
            existingProRow.revoked_at &&
            new Date(block.pro_code_rotated_at).getTime() >
              new Date(existingProRow.revoked_at).getTime()
        )
        if (!rotatedAfterRevoke) {
          return NextResponse.json(
            {
              error:
                'Your previous seat redemption on this block was revoked by the sponsoring institution. Contact your program administrator if you need a new seat.',
            },
            { status: 403 }
          )
        }
      }

      const activeProClaimedCount = block.pro_redemptions.filter(
        (r) => r.status !== 'revoked'
      ).length
      if (activeProClaimedCount >= block.pro_seats_total) {
        return NextResponse.json(
          {
            error: `All ${block.pro_seats_total} sponsored Professional seats in this program block have been claimed.`,
          },
          { status: 409 }
        )
      }

      const plus90DaysIso = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
      const isIdentityVerified = Boolean(profile?.identity_verified || profile?.is_verified)
      const displayName = String(
        profile?.full_name || user.user_metadata?.full_name || ''
      ).trim()

      const newProEntry = {
        redemption_id: `pro_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        user_id: user.id,
        email: userEmail,
        ...(displayName ? { display_name: displayName } : {}),
        redeemed_at: nowIso,
        expires_at: plus90DaysIso,
        sponsored_until: plus90DaysIso,
        status: 'active' as const,
        id_verified: isIdentityVerified,
        identity_verified: isIdentityVerified,
        id_check_consumed: false,
        revoked_at: null,
        revoked_reason: null,
        updated_at: nowIso,
      }

      block.pro_redemptions = [newProEntry, ...block.pro_redemptions]
      block.updated_at = nowIso

      blocks[blockIdx] = block
      vault.institutional_blocks = blocks
      vault.monitor_meta = {
        ...(vault.monitor_meta || {}),
        institutional_blocks: blocks,
      }
      await saveMergedOpsVault(opsClient, vault)

      const { count: currentApps } = await sbAdmin
        .from('applications')
        .select('*', { count: 'exact', head: true })
        .eq('candidate_id', user.id)
        .neq('initiated_by', 'employer')

      const rawSkills = Array.isArray(profile?.structured_skills) ? profile.structured_skills : []
      const existingMeta =
        rawSkills.find((item: any) => item && typeof item === 'object' && item._ss_meta) || {}
      const filtered = rawSkills.filter(
        (item: any) => !(item && typeof item === 'object' && item._ss_meta)
      )

      const newMeta = {
        ...existingMeta,
        _ss_meta: true,
        plan: 'professional',
        verifiedExplorerPaid: true,
        sponsored_until: plus90DaysIso,
        sponsored_block_id: block.block_id,
        sponsored_org_name: block.org_name,
        trialStart: nowIso,
        trialBaselineApps: currentApps || 0,
      }

      const { error: profErr } = await sbAdmin
        .from('profiles')
        .update({ structured_skills: [...filtered, newMeta] })
        .eq('id', user.id)

      if (profErr) {
        console.error('[institutional/redeem] profile update error:', profErr)
        return NextResponse.json(
          { error: 'Unable to activate sponsored Professional seat on your profile.' },
          { status: 500 }
        )
      }

      if (user.email) {
        await sendInstitutionalCodeRedeemedEmail({
          email: user.email,
          userId: user.id,
          blockId: block.block_id,
          sponsorOrgName: block.org_name,
          kind: 'pro',
          alreadyVerified: isIdentityVerified,
        })
      }

      return NextResponse.json({
        ok: true,
        kind: 'pro',
        org_name: block.org_name,
        sponsored_until: plus90DaysIso,
        identity_verified: isIdentityVerified,
        sponsor_banner: `Sponsored by ${block.org_name} — 90-Day Direct-Hire Workforce Program ($0 personal card required; transitions automatically to $0/mo Explorer after 90 days).`,
      })
    }

    // =========================================================================
    // 2. SS-EMP-... REDEMPTION (EMPLOYERS — $0 VERIFY FEE, 1 ROLE + 10 BRIDGE, $0 CREDIT)
    // =========================================================================
    if (resolvedProfileRole !== 'employer') {
      return NextResponse.json(
        {
          error:
            'SS-EMP codes are for Employer accounts. Professionals should redeem an SS-PRO participant code.',
        },
        { status: 400 }
      )
    }

    const activeEmpClaimedCount = block.employer_redemptions.filter(
      (r) => r.status !== 'revoked'
    ).length
    if (activeEmpClaimedCount >= block.emp_passes_total) {
      return NextResponse.json(
        {
          error: `All ${block.emp_passes_total} Partner Employer Passes in this block have been claimed.`,
        },
        { status: 409 }
      )
    }

    // Ensure Employer organization exists
    let orgId = ''
    const { data: memberRow } = await sbAdmin
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (memberRow?.organization_id) {
      orgId = memberRow.organization_id
    } else {
      const emailDomain = normalizeCorporateDomain(user.email)
      if (!emailDomain || isServerBlockedEmployerDomain(emailDomain)) {
        return NextResponse.json(
          {
            error:
              'Direct employers must sign up with a corporate work email domain (free webmail domains are not eligible).',
          },
          { status: 400 }
        )
      }
      const rootName = emailDomain.split('.')[0]
      const fallbackName =
        user.user_metadata?.company_name ||
        user.user_metadata?.organization_name ||
        (rootName ? rootName.charAt(0).toUpperCase() + rootName.slice(1) : 'Employer Organization')

      const { data: newOrg, error: createOrgErr } = await sbAdmin
        .from('organizations')
        .insert({
          name: fallbackName,
          domain: emailDomain,
          subscription_tier: 'free',
        })
        .select('id')
        .single()

      if (createOrgErr || !newOrg?.id) {
        return NextResponse.json(
          { error: 'Unable to locate or initialize your Employer organization.' },
          { status: 500 }
        )
      }
      orgId = newOrg.id
      await sbAdmin.from('organization_members').insert({
        organization_id: orgId,
        user_id: user.id,
        role: 'owner',
      })
    }

    const { data: orgObj } = await sbAdmin
      .from('organizations')
      .select('id, name, domain, description, verification_status, subscription_status, subscription_tier')
      .eq('id', orgId)
      .maybeSingle()

    if (!orgObj) {
      return NextResponse.json({ error: 'Employer organization not found.' }, { status: 404 })
    }

    const orgDomain = normalizeCorporateDomain(orgObj.domain) || normalizeCorporateDomain(user.email)
    const empUserEmailDomain = normalizeCorporateDomain(user.email)
    if (!orgDomain || isServerBlockedEmployerDomain(orgDomain)) {
      return NextResponse.json(
        {
          error:
            'Partner Employer Passes require a verified direct-employer corporate domain (free webmail domains are not permitted).',
        },
        { status: 400 }
      )
    }

    if (Array.isArray(block.allowed_employer_domains) && block.allowed_employer_domains.length > 0) {
      const empDomainAllowed = block.allowed_employer_domains.some(
        (allowed) =>
          orgDomain === allowed ||
          orgDomain.endsWith(`.${allowed}`) ||
          (empUserEmailDomain &&
            (empUserEmailDomain === allowed || empUserEmailDomain.endsWith(`.${allowed}`)))
      )
      if (!empDomainAllowed) {
        return NextResponse.json(
          {
            error: `This Employer Pass code is restricted to invited partner employer domains: ${block.allowed_employer_domains.join(', ')}.`,
          },
          { status: 403 }
        )
      }
    }

    const subStatusLower = String(orgObj.subscription_status || '').toLowerCase()
    const subTierLower = String(orgObj.subscription_tier || '').toLowerCase()
    const rawDesc = String(orgObj.description || '')

    const hasActivePaidSub =
      subStatusLower === 'active' && ['starter', 'growth', 'enterprise'].includes(subTierLower)
    if (hasActivePaidSub) {
      return NextResponse.json(
        { error: 'Your organization already holds an active paid Employer Membership.' },
        { status: 409 }
      )
    }

    const alreadyHasFounding =
      subStatusLower === 'founding_launch' ||
      /\[FOUNDING_LAUNCH\]/i.test(rawDesc) ||
      block.employer_redemptions.some((r) => r.org_id === orgId && r.status !== 'revoked')
    if (alreadyHasFounding) {
      return NextResponse.json(
        { error: 'Your organization has already claimed a Founding Employer Pass.' },
        { status: 409 }
      )
    }

    block.employer_redemptions = [
      {
        redemption_id: `emp_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        user_id: user.id,
        redeemed_by_user_id: user.id,
        org_id: orgId,
        org_name: String(orgObj.name || user.user_metadata?.company_name || orgDomain).trim(),
        official_domain: orgDomain,
        contact_email: String(user.email || '').trim().toLowerCase(),
        redeemed_at: nowIso,
        status: 'active' as const,
        role_published: false,
        id_checks_consumed: 0,
        revoked_at: null,
        revoked_reason: null,
        updated_at: nowIso,
      },
      ...block.employer_redemptions,
    ]
    block.updated_at = nowIso

    blocks[blockIdx] = block
    vault.institutional_blocks = blocks
    vault.monitor_meta = {
      ...(vault.monitor_meta || {}),
      institutional_blocks: blocks,
    }
    await saveMergedOpsVault(opsClient, vault)

    // Explicitly EXCLUDE [VERIFY_PAID] so ss_employer_verify_credit_2500 ($25 Month-1 retail credit)
    // NEVER applies to institution-sponsored employer passes.
    const cleanDesc = rawDesc
      .replace(/\s*\[TIER:[a-z]+\]/gi, '')
      .replace(/\s*\[VERIFY_PAID\]/gi, '')
      .replace(/\s*\[FOUNDING_LAUNCH\]/gi, '')
      .replace(/\s*\[INST_EMP_PASS:[^\]]+\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim()

    const taggedDesc = `${cleanDesc} [TIER:explorer] [FOUNDING_LAUNCH] [INST_EMP_PASS:${block.block_id}]`
      .replace(/\s+/g, ' ')
      .trim()

    const { error: orgErr } = await sbAdmin
      .from('organizations')
      .update({
        subscription_status: 'founding_launch',
        subscription_tier: 'explorer',
        description: taggedDesc,
        ...(orgDomain && !orgObj.domain ? { domain: orgDomain } : {}),
      })
      .eq('id', orgId)

    if (orgErr) {
      console.error('[institutional/redeem] org update error:', orgErr)
      return NextResponse.json(
        { error: 'Unable to activate Partner Employer Pass on your organization.' },
        { status: 500 }
      )
    }

    if (user.email) {
      await sendInstitutionalCodeRedeemedEmail({
        email: user.email,
        userId: user.id,
        blockId: block.block_id,
        sponsorOrgName: block.org_name,
        kind: 'emp',
        alreadyVerified: Boolean(profile?.identity_verified || profile?.is_verified),
      })
    }

    return NextResponse.json({
      ok: true,
      kind: 'emp',
      org_name: block.org_name,
      identity_verified: Boolean(profile?.identity_verified || profile?.is_verified),
      message: `Partner Employer Pass from ${block.org_name} applied! Complete your corporate domain, Federal EIN, and admin Stripe ID verification to publish 1 Active Protected Role with up to 10 sponsored Verified Hiring Bridge checks.`,
    })
  } catch (err: any) {
    console.error('[institutional/redeem] error:', err)
    return NextResponse.json(
      { error: err?.message || 'Unable to redeem partner code.' },
      { status: 500 }
    )
  }
}
