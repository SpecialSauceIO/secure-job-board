import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { createClient } from '@/utils/supabase/server'
import {
  getCollaboratorCapForPackage,
  getOpsServiceClient,
  loadMergedOpsVault,
  mergeInstitutionalBlocks,
  resolveQaBypassForEmail,
  saveMergedOpsVault,
} from '@/lib/ops-bridge'
import { isServerBlockedEmployerDomain } from '@/lib/server/employer-domain-gate'
import {
  generateInstitutionalCode,
  getViewerRoleForInstitutionalBlock,
  normalizeDomainFromInput,
  parseAllowedEmailDomains,
} from '@/lib/institutional-blocks'

const VALID_US_STATES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL',
  'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH',
  'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI',
  'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI',
  'WY', 'PR', 'GU', 'VI', 'AS', 'MP',
])

function getRootDomain(domain: string): string {
  const parts = domain.toLowerCase().split('.').filter(Boolean)
  if (parts.length <= 2) return domain.toLowerCase()
  return parts.slice(-2).join('.')
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const blockId = String(body?.block_id || '').trim()
    const action = String(body?.action || '').trim()

    if (!blockId || !action) {
      return NextResponse.json({ error: 'Missing block_id or action.' }, { status: 400 })
    }

    const opsClient = getOpsServiceClient()
    if (!opsClient) {
      return NextResponse.json(
        { error: 'Partner vault storage is temporarily unavailable.' },
        { status: 503 }
      )
    }

    const vault = await loadMergedOpsVault(opsClient)
    const blocks = mergeInstitutionalBlocks(
      vault.institutional_blocks,
      vault.monitor_meta?.institutional_blocks
    )

    const idx = blocks.findIndex((b) => b.block_id === blockId)
    if (idx === -1) {
      return NextResponse.json({ error: 'Institutional block not found.' }, { status: 404 })
    }

    const block = { ...blocks[idx] }
    const normalizedUserEmail = String(user.email || '').trim().toLowerCase()
    const viewerRole = getViewerRoleForInstitutionalBlock(block, user.id, normalizedUserEmail)

    if (!viewerRole) {
      return NextResponse.json(
        { error: 'Forbidden: Only authorized Partner administrators or coordinators can manage this block.' },
        { status: 403 }
      )
    }

    const OWNER_ONLY_ACTIONS = new Set([
      'update_allowed_domains',
      'update_block_profile',
      'add_collaborator',
      'remove_collaborator',
      'qa_simulate_claim',
    ])
    if (OWNER_ONLY_ACTIONS.has(action) && viewerRole !== 'owner') {
      return NextResponse.json(
        { error: 'Forbidden: Only the Primary Block Owner can perform this action.' },
        { status: 403 }
      )
    }

    if (block.status !== 'active' && block.status !== 'paused') {
      return NextResponse.json(
        { error: 'Only active or paused institutional blocks can be managed.' },
        { status: 403 }
      )
    }

    const nowIso = new Date().toISOString()
    const sbUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
    const srvKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
    const sbAdmin =
      sbUrl && srvKey
        ? createSupabaseAdmin(sbUrl, srvKey, { auth: { persistSession: false } })
        : null

    const persistBlock = async () => {
      block.updated_at = nowIso
      blocks[idx] = block
      vault.institutional_blocks = blocks
      vault.monitor_meta = {
        ...(vault.monitor_meta || {}),
        institutional_blocks: blocks,
      }
      await saveMergedOpsVault(opsClient, vault)
      revalidatePath('/dashboard/partner')
    }

    // 1. ROTATE CODE
    if (action === 'rotate_code') {
      const target = body?.target === 'emp' ? 'emp' : 'pro'
      const usedCodes = new Set<string>()
      for (const b of blocks) {
        if (b.pro_code) usedCodes.add(b.pro_code.toUpperCase())
        if (b.emp_code) usedCodes.add(b.emp_code.toUpperCase())
        for (const rc of b.revoked_codes || []) usedCodes.add(rc.toUpperCase())
      }
      const prefix = target === 'emp' ? 'SS-EMP' : 'SS-PRO'
      let nextCode = generateInstitutionalCode(prefix)
      while (usedCodes.has(nextCode)) nextCode = generateInstitutionalCode(prefix)

      const oldCode = target === 'emp' ? block.emp_code : block.pro_code
      if (oldCode) {
        block.revoked_codes = Array.from(new Set([...(block.revoked_codes || []), oldCode]))
      }
      if (target === 'emp') {
        block.emp_code = nextCode
        block.emp_code_rotated_at = nowIso
      } else {
        block.pro_code = nextCode
        block.pro_code_rotated_at = nowIso
      }
      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        target,
        new_code: nextCode,
        message: `Rotated ${target === 'emp' ? 'Employer Pass' : 'Professional Seat'} code to ${nextCode}. Previous code permanently disabled for new claims.`,
      })
    }

    // 2. TOGGLE CODE PAUSE
    if (action === 'toggle_code_pause') {
      const target = body?.target === 'emp' ? 'emp' : 'pro'
      const paused = Boolean(body?.paused)
      if (target === 'emp') {
        block.emp_code_paused = paused
      } else {
        block.pro_code_paused = paused
      }
      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        target,
        paused,
        message: `${target === 'emp' ? 'Employer Pass' : 'Professional Seat'} redemptions ${paused ? 'paused' : 'resumed'}.`,
      })
    }

    // 3. UPDATE ALLOWED EMAIL DOMAINS (PRO OR EMP — OWNER ONLY)
    if (action === 'update_allowed_domains') {
      const target = body?.target === 'emp' ? 'emp' : 'pro'
      const rawDomains = body?.domains
      const tokens = Array.isArray(rawDomains)
        ? rawDomains.map((d: any) => String(d || '').trim()).filter(Boolean)
        : String(rawDomains || '')
            .split(/[\s,;]+/)
            .map((t) => t.trim())
            .filter(Boolean)

      const cleaned = parseAllowedEmailDomains(tokens)
      if (tokens.length > 0 && cleaned.length !== tokens.length) {
        return NextResponse.json(
          {
            error:
              'One or more email domains appear invalid. Use valid domains such as uta.edu or regionalemployer.com (or leave blank for unrestricted).',
          },
          { status: 400 }
        )
      }
      if (target === 'emp') {
        block.allowed_employer_domains = cleaned
      } else {
        block.allowed_email_domains = cleaned
      }
      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        target,
        allowed_email_domains: block.allowed_email_domains,
        allowed_employer_domains: block.allowed_employer_domains,
        message:
          cleaned.length > 0
            ? `Updated allowed ${target === 'emp' ? 'employer' : 'participant'} domains to: ${cleaned.join(', ')}.`
            : `Cleared ${target === 'emp' ? 'employer' : 'participant'} domain filter (${target === 'emp' ? 'any verified corporate domain' : 'any valid email'} may now redeem).`,
      })
    }

    // 3B. UPDATE BLOCK PROFILE & CONTACT SETTINGS (OWNER ONLY)
    if (action === 'update_block_profile') {
      const departmentOrProgram = String(body?.department_or_program || '').trim()
      const streetAddress = String(body?.street_address || '').trim()
      const addressLine2 = String(body?.address_line2 || '').trim()
      const city = String(body?.city || '').trim()
      const state = String(body?.state || '').trim().toUpperCase()
      const zipCode = String(body?.zip_code || '').replace(/\D/g, '').slice(0, 5)
      const contactName = String(body?.contact_name || '').trim()
      const contactTitle = String(body?.contact_title || '').trim()
      const contactPhoneRaw = String(body?.contact_phone || '').trim()
      const phoneDigits = contactPhoneRaw.replace(/\D/g, '')
      const verificationUrlRaw = String(body?.verification_url || '').trim()

      if (departmentOrProgram.length < 2) {
        return NextResponse.json({ error: 'Department or Program Name is required.' }, { status: 400 })
      }
      if (streetAddress.length < 4 || city.length < 2 || !VALID_US_STATES.has(state) || !/^\d{5}$/.test(zipCode)) {
        return NextResponse.json(
          { error: 'Please provide a complete US physical address (street, city, 2-letter state, and 5-digit ZIP).' },
          { status: 400 }
        )
      }
      if (contactName.length < 2 || contactTitle.length < 2) {
        return NextResponse.json({ error: 'Contact Name and Title are required.' }, { status: 400 })
      }
      if (phoneDigits.length !== 10) {
        return NextResponse.json({ error: 'Please enter a valid 10-digit US phone number.' }, { status: 400 })
      }
      if (!verificationUrlRaw || !verificationUrlRaw.includes('.')) {
        return NextResponse.json({ error: 'Please enter a valid public staff directory or program URL.' }, { status: 400 })
      }

      block.department_or_program = departmentOrProgram
      block.street_address = streetAddress
      block.address_line2 = addressLine2
      block.city = city
      block.state = state
      block.zip_code = zipCode
      block.city_state = `${city}, ${state} ${zipCode}`
      block.contact_name = contactName
      block.contact_title = contactTitle
      block.contact_phone = `(${phoneDigits.slice(0, 3)}) ${phoneDigits.slice(3, 6)}-${phoneDigits.slice(6)}`
      block.verification_url = /^https?:\/\//i.test(verificationUrlRaw)
        ? verificationUrlRaw
        : `https://${verificationUrlRaw}`

      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        message: 'Saved updated organization contact and physical address details.',
      })
    }

    // 3C. ADD TEAM COLLABORATOR (OWNER ONLY)
    if (action === 'add_collaborator') {
      const colEmail = String(body?.email || '').trim().toLowerCase()
      const colName = String(body?.name || '').trim()
      if (!colName || colName.length < 2) {
        return NextResponse.json({ error: 'Please enter the collaborator full name.' }, { status: 400 })
      }
      if (!colEmail || !colEmail.includes('@') || !colEmail.includes('.')) {
        return NextResponse.json({ error: 'Please enter a valid institutional email address.' }, { status: 400 })
      }
      if (colEmail === block.contact_email.toLowerCase()) {
        return NextResponse.json(
          { error: 'The Primary Block Owner already has full access to this block.' },
          { status: 400 }
        )
      }

      const qaBypass = await resolveQaBypassForEmail(normalizedUserEmail)
      const colDomain = normalizeDomainFromInput(colEmail)
      if (!qaBypass.matched && (!colDomain || isServerBlockedEmployerDomain(colDomain))) {
        return NextResponse.json(
          { error: 'Team collaborators must use an official institutional email address (free consumer webmail is not permitted).' },
          { status: 400 }
        )
      }
      const instDomain = normalizeDomainFromInput(block.official_domain || block.contact_email)
      const sameInstitution = Boolean(
        colDomain &&
          instDomain &&
          (colDomain === instDomain || getRootDomain(colDomain) === getRootDomain(instDomain))
      )
      if (!qaBypass.matched && !sameInstitution) {
        return NextResponse.json(
          {
            error: `Collaborators must share your institution domain (${instDomain}).`,
          },
          { status: 400 }
        )
      }

      const collabs = Array.isArray(block.collaborators) ? [...block.collaborators] : []
      const activeCollabs = collabs.filter((c) => c.status === 'active')
      const cap = getCollaboratorCapForPackage(block.package_key)
      const existingIdx = collabs.findIndex((c) => c.email.toLowerCase() === colEmail)
      if (existingIdx >= 0 && collabs[existingIdx].status === 'active') {
        return NextResponse.json(
          { error: `${colEmail} is already an active coordinator on this block.` },
          { status: 409 }
        )
      }
      if (activeCollabs.length >= cap) {
        return NextResponse.json(
          { error: `This package allows up to ${cap} active team coordinators. Remove an existing coordinator to invite another.` },
          { status: 409 }
        )
      }

      if (existingIdx >= 0) {
        collabs[existingIdx] = {
          ...collabs[existingIdx],
          name: colName,
          role: 'coordinator',
          status: 'active',
          added_by_email: normalizedUserEmail,
          updated_at: nowIso,
        }
      } else {
        collabs.push({
          collaborator_id: `col_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
          email: colEmail,
          name: colName,
          role: 'coordinator',
          status: 'active',
          added_by_email: normalizedUserEmail,
          added_at: nowIso,
          updated_at: nowIso,
        })
      }

      block.collaborators = collabs
      await persistBlock()

      // Send branded Resend invitation email if configured
      const resendKey = (process.env.RESEND_API_KEY || '').trim()
      if (resendKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: 'Special Sauce Partner Desk <support@specialsauce.io>',
              to: [colEmail],
              reply_to: 'support@specialsauce.io',
              subject: `You've been added as a Partner Coordinator — ${block.org_name}`,
              html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0b1220;color:#f8fafc;border-radius:14px;border:1px solid #1e293b;">
                <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:#38bdf8;margin-bottom:8px;">Special Sauce™ Institutional Partner Portal</div>
                <h2 style="margin:0 0 12px 0;font-size:20px;color:#ffffff;">Team Coordinator Access Granted</h2>
                <p style="font-size:14px;color:#cbd5e1;line-height:1.6;">Hi ${escapeHtml(colName)},</p>
                <p style="font-size:14px;color:#cbd5e1;line-height:1.6;"><strong>${escapeHtml(block.contact_name || normalizedUserEmail)}</strong> added you as a Partner Coordinator for <strong>${escapeHtml(block.org_name)}</strong> on SpecialSauce.io.</p>
                <p style="font-size:14px;color:#cbd5e1;line-height:1.6;">Sign in or create your Partner account with <strong>${escapeHtml(colEmail)}</strong> to copy invite kits, audit seat &amp; Employer Pass rosters, pause/rotate codes, and export aggregate CSV reports:</p>
                <p style="margin:20px 0;"><a href="https://www.specialsauce.io/login?next=%2Fdashboard%2Fpartner" style="display:inline-block;background:#10b981;color:#020617;font-weight:800;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:13px;">Open Partner Dashboard →</a></p>
              </div>`,
            }),
          })
        } catch (err) {
          console.error('[institutional/manage] add_collaborator email error:', err)
        }
      }

      return NextResponse.json({
        ok: true,
        action,
        message: `Added ${colName} (${colEmail}) as an active Partner Coordinator.`,
      })
    }

    // 3D. REMOVE TEAM COLLABORATOR (OWNER ONLY)
    if (action === 'remove_collaborator') {
      const colId = String(body?.collaborator_id || '').trim()
      const colEmail = String(body?.email || '').trim().toLowerCase()
      const collabs = Array.isArray(block.collaborators) ? [...block.collaborators] : []
      const cIdx = collabs.findIndex(
        (c) =>
          c.status === 'active' &&
          ((colId && c.collaborator_id === colId) ||
            (colEmail && c.email.toLowerCase() === colEmail))
      )
      if (cIdx === -1) {
        return NextResponse.json({ error: 'Active collaborator not found.' }, { status: 404 })
      }
      const removed = collabs[cIdx]
      collabs[cIdx] = {
        ...removed,
        status: 'removed',
        updated_at: nowIso,
      }
      block.collaborators = collabs
      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        message: `Removed coordinator access for ${removed.email}.`,
      })
    }

    // 3E. QA SIMULATE CLAIM (STRICTLY GATED TO QA BYPASS BLOCKS + QA BYPASS OWNERS)
    if (action === 'qa_simulate_claim') {
      const isQaBlock = Boolean(
        block.stripe_payment_intent_id?.startsWith('qa_bypass_') ||
          block.stripe_checkout_session_id?.startsWith('qa_bypass_')
      )
      const qaBypass = await resolveQaBypassForEmail(normalizedUserEmail)
      if (!isQaBlock || !qaBypass.matched) {
        return NextResponse.json(
          { error: 'Forbidden: QA claim simulation is only available on QA test blocks for authorized QA accounts.' },
          { status: 403 }
        )
      }

      const target = body?.target === 'emp' ? 'emp' : 'pro'
      const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6)
      if (target === 'pro') {
        const activeProCount = block.pro_redemptions.filter((r) => r.status !== 'revoked').length
        if (activeProCount >= block.pro_seats_total) {
          return NextResponse.json({ error: 'All Professional seats in this QA block are claimed.' }, { status: 409 })
        }
        const simDomain = block.allowed_email_domains[0] || block.official_domain || 'example.edu'
        const plus90Iso = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
        block.pro_redemptions = [
          {
            redemption_id: `qa_sim_pro_${suffix}`,
            user_id: '',
            email: `qa.participant.${suffix}@${simDomain}`,
            display_name: `QA Participant ${suffix.toUpperCase()}`,
            redeemed_at: nowIso,
            expires_at: plus90Iso,
            sponsored_until: plus90Iso,
            status: 'active',
            id_verified: false,
            identity_verified: false,
            id_check_consumed: false,
            revoked_at: null,
            revoked_reason: null,
            updated_at: nowIso,
          },
          ...block.pro_redemptions,
        ]
        await persistBlock()
        return NextResponse.json({
          ok: true,
          action,
          target,
          message: `Simulated Professional seat claim (qa.participant.${suffix}@${simDomain}). Test Revoke & Restore anytime.`,
        })
      } else {
        const activeEmpCount = block.employer_redemptions.filter((r) => r.status !== 'revoked').length
        if (activeEmpCount >= block.emp_passes_total) {
          return NextResponse.json({ error: 'All Employer Passes in this QA block are claimed.' }, { status: 409 })
        }
        const simDomain = block.allowed_employer_domains[0] || `regional-${suffix}.com`
        block.employer_redemptions = [
          {
            redemption_id: `qa_sim_emp_${suffix}`,
            user_id: '',
            redeemed_by_user_id: '',
            org_id: null,
            org_name: `QA Regional Employer ${suffix.toUpperCase()}`,
            official_domain: simDomain,
            contact_email: `hiring.${suffix}@${simDomain}`,
            redeemed_at: nowIso,
            status: 'active',
            role_published: false,
            id_checks_consumed: 0,
            revoked_at: null,
            revoked_reason: null,
            updated_at: nowIso,
          },
          ...block.employer_redemptions,
        ]
        await persistBlock()
        return NextResponse.json({
          ok: true,
          action,
          target,
          message: `Simulated Employer Pass claim (QA Regional Employer ${suffix.toUpperCase()}). Test Revoke & Restore anytime.`,
        })
      }
    }

    // 4. REVOKE PRO SEAT & RESTORE +1 SEAT
    if (action === 'revoke_pro_seat') {
      const redemptionId = String(body?.redemption_id || '').trim()
      const reason = String(body?.reason || '').trim() || 'Revoked by sponsoring institution'
      const rIdx = block.pro_redemptions.findIndex((r) => r.redemption_id === redemptionId)
      if (rIdx === -1) {
        return NextResponse.json({ error: 'Professional seat redemption not found.' }, { status: 404 })
      }
      const targetRow = { ...block.pro_redemptions[rIdx] }
      if (targetRow.status === 'revoked') {
        return NextResponse.json({ error: 'This seat has already been revoked.' }, { status: 409 })
      }

      targetRow.status = 'revoked'
      targetRow.revoked_at = nowIso
      targetRow.revoked_reason = reason
      targetRow.updated_at = nowIso
      block.pro_redemptions[rIdx] = targetRow

      // Immediately step down Supabase profile if backed purely by THIS block (no paid Stripe sub)
      if (sbAdmin && targetRow.user_id) {
        try {
          const { data: prof } = await sbAdmin
            .from('profiles')
            .select('structured_skills')
            .eq('id', targetRow.user_id)
            .maybeSingle()
          const rawSkills = Array.isArray(prof?.structured_skills) ? prof.structured_skills : []
          const meta = rawSkills.find((s: any) => s && typeof s === 'object' && s._ss_meta === true)
          if (meta && meta.sponsored_block_id === block.block_id && !meta.stripeSubscriptionId) {
            const filtered = rawSkills.filter(
              (s: any) => !(s && typeof s === 'object' && s._ss_meta === true)
            )
            const nextMeta = { ...meta, _ss_meta: true, plan: 'explorer' }
            delete nextMeta.sponsored_until
            delete nextMeta.sponsored_block_id
            delete nextMeta.sponsored_org_name
            await sbAdmin
              .from('profiles')
              .update({ structured_skills: [...filtered, nextMeta] })
              .eq('id', targetRow.user_id)
          }
        } catch (err) {
          console.error('[institutional/manage] revoke_pro_seat profile step-down error:', err)
        }
      }

      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        redemption_id: redemptionId,
        message: `Revoked seat for ${targetRow.email || targetRow.user_id} and restored +1 Professional seat to your block.`,
      })
    }

    // 5. REVOKE EMP PASS & RESTORE +1 PASS
    if (action === 'revoke_emp_pass') {
      const redemptionId = String(body?.redemption_id || '').trim()
      const reason = String(body?.reason || '').trim() || 'Revoked by sponsoring institution'
      const rIdx = block.employer_redemptions.findIndex((r) => r.redemption_id === redemptionId)
      if (rIdx === -1) {
        return NextResponse.json({ error: 'Employer Pass redemption not found.' }, { status: 404 })
      }
      const targetRow = { ...block.employer_redemptions[rIdx] }
      if (targetRow.status === 'revoked') {
        return NextResponse.json({ error: 'This Employer Pass has already been revoked.' }, { status: 409 })
      }

      targetRow.status = 'revoked'
      targetRow.revoked_at = nowIso
      targetRow.revoked_reason = reason
      targetRow.updated_at = nowIso
      block.employer_redemptions[rIdx] = targetRow

      // Revoke org entitlement & pause active free role if still purely on THIS sponsored pass
      if (sbAdmin && targetRow.org_id) {
        try {
          const { data: orgObj } = await sbAdmin
            .from('organizations')
            .select('id, subscription_status, subscription_tier, description')
            .eq('id', targetRow.org_id)
            .maybeSingle()

          const subStatusLower = String(orgObj?.subscription_status || '').toLowerCase()
          const subTierLower = String(orgObj?.subscription_tier || '').toLowerCase()
          const rawDesc = String(orgObj?.description || '')
          const hasUpgradedPaidPlan =
            subStatusLower === 'active' &&
            ['starter', 'growth', 'enterprise'].includes(subTierLower)
          const matchesThisBlock = rawDesc.includes(`[INST_EMP_PASS:${block.block_id}]`)

          if (orgObj && !hasUpgradedPaidPlan && matchesThisBlock) {
            const cleanedDesc = rawDesc
              .replace(/\s*\[FOUNDING_LAUNCH\]/gi, '')
              .replace(/\s*\[INST_EMP_PASS:[^\]]+\]/gi, '')
              .replace(/\s*\[TIER:explorer\]/gi, '')
              .replace(/\s+/g, ' ')
              .trim()

            await sbAdmin
              .from('organizations')
              .update({
                subscription_status: 'inactive',
                subscription_tier: 'free',
                description: cleanedDesc,
              })
              .eq('id', targetRow.org_id)

            // Pause any active free Protected Roles tied exclusively to this revoked pass
            await sbAdmin
              .from('jobs')
              .update({ is_active: false })
              .eq('organization_id', targetRow.org_id)
              .eq('is_active', true)
          }
        } catch (err) {
          console.error('[institutional/manage] revoke_emp_pass org cleanup error:', err)
        }
      }

      await persistBlock()
      return NextResponse.json({
        ok: true,
        action,
        redemption_id: redemptionId,
        message: `Revoked Employer Pass for ${targetRow.org_name || targetRow.official_domain || targetRow.org_id} and restored +1 Employer Pass to your block.`,
      })
    }

    return NextResponse.json({ error: 'Unknown management action.' }, { status: 400 })
  } catch (err: any) {
    console.error('[institutional/manage] error:', err)
    return NextResponse.json(
      { error: err?.message || 'Unable to process institutional block management action.' },
      { status: 500 }
    )
  }
}
