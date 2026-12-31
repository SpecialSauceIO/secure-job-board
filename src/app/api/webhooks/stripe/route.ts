import { NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { recordHandshakeTelemetry, raiseSecurityAlertAndFlag } from '@/lib/security-telemetry'
import { fulfillPaidEmployerVerificationPass } from '@/lib/founding-offer-fulfillment'
import {
  markInstitutionalBlockPaidForReview,
  markInstitutionalProIdentityVerified,
} from '@/lib/institutional-blocks'
import {
  mintGiftVouchersIdempotent,
  sendGiftVoucherBuyerEmail,
} from '@/lib/gift-vouchers'
import {
  sendActiveOpenRoleActivatedEmail,
  sendEmployerWorkspaceActivatedEmail,
  sendExtraIdCheckPackConfirmedEmail,
  sendIdentityVerifiedEmail,
  sendInstitutionalBlockReceivedEmail,
  sendLegalNameRecheckPaidEmail,
  sendProfessionalPassActivatedEmail,
} from '@/lib/lifecycle-emails'
import {
  evaluateStripeSessionLegalNameMatch,
  extractVerifiedLegalNameFromStripeSession,
  mergeLegalNameMatchIntoStructuredSkills,
} from '@/lib/legal-name-match'
import {
  ACTIVE_ROLE_CYCLE,
  EMPLOYER_BRIDGE_TOPUP_PACKS,
  BridgeTopUpPackId,
  getOrgUnallocatedBridgeReserve,
  getRoleCheckBudget,
  parsePaidRoleCycleCreditsTag,
  upsertBridgeReserveTag,
  upsertPaidRoleCycleCreditsTag,
} from '@/lib/employer-billing'
import { haltActiveRoleAutoRenewal } from '@/lib/employer-billing-server'

import {
  PROTECTED_ROLE_PASSES,
  ProtectedRolePassId,
  consumeEmployerSponsoredVerification,
  consumeJobSponsoredVerification,
  formatRolePassInventoryTags,
  parseRolePassInventory,
  stripRolePassInventoryTags,
} from '@/lib/sponsored-verification'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_build_placeholder', {
  apiVersion: '2026-09-30.endive' as any,
})

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
  process.env.SUPABASE_SERVICE_ROLE_KEY || 'build_placeholder'
)

function parseRolloverCreditsTag(desc?: string | null): number {
  const m = (desc || '').match(/\[TOPUP:(\d+)\]/i)
  return m ? Math.max(0, parseInt(m[1], 10) || 0) : 0
}

function stripTags(desc?: string | null): string {
  return (desc || '')
    .replace(/\[TIER:(free|explorer|employer_base|starter|growth|enterprise)\]/gi, '')
    .replace(/\[TOPUP:\d+\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function resolveUserSummary(userId?: string | null, fallbackEmail?: string | null) {
  let email = fallbackEmail || ''
  let fullName = ''
  let role = ''
  if (userId) {
    try {
      const { data: prof } = await supabaseAdmin
        .from('profiles')
        .select('full_name, email, role')
        .eq('id', userId)
        .maybeSingle()
      if (prof) {
        fullName = prof.full_name || ''
        email = email || prof.email || ''
        role = prof.role || ''
      }
      if (!email) {
        const { data: authData } = await supabaseAdmin.auth.admin.getUserById(userId)
        if (authData?.user?.email) {
          email = authData.user.email
        }
      }
    } catch (e) {
      console.error('resolveUserSummary lookup error:', e)
    }
  }
  return {
    email: email || 'unknown-email@specialsauce.io',
    fullName: fullName || 'Verified Member',
    role: role === 'employer' ? 'Employer' : role === 'candidate' ? 'Professional' : 'Member',
  }
}

async function sendRealtimeOpsAlert(params: {
  subject: string
  badge: string
  headline: string
  details: Array<{ label: string; value: string }>
}) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.warn('RESEND_API_KEY not set — skipping real-time ops email alert:', params.subject)
    return
  }

  const timestampCst = new Date().toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }) + ' CST'

  const escapeHtml = (val?: string | null) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const rowsHtml = [
    ...params.details,
    { label: 'Timestamp', value: timestampCst },
  ]
    .map(
      (r) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #1e293b;color:#94a3b8;font-size:13px;font-weight:600;width:160px;">${escapeHtml(r.label)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #1e293b;color:#f8fafc;font-size:13px;font-family:monospace;">${escapeHtml(r.value)}</td>
      </tr>`
    )
    .join('')

  const founderActivityEmail =
    (process.env.FOUNDER_ACTIVITY_EMAIL || 'steve@specialsauce.io').trim() || 'steve@specialsauce.io'

  const html = `
    <div style="background-color:#090d16;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;border-radius:12px;max-width:600px;margin:0 auto;border:1px solid #1e293b;">
      <div style="display:inline-block;background-color:#10b98120;border:1px solid #10b98160;color:#34d399;font-size:11px;font-weight:700;letter-spacing:0.08em;padding:4px 10px;border-radius:999px;text-transform:uppercase;margin-bottom:12px;">
        ${escapeHtml(params.badge)}
      </div>
      <h2 style="margin:0 0 16px 0;font-size:18px;color:#ffffff;">${escapeHtml(params.headline)}</h2>
      <table style="width:100%;border-collapse:collapse;background-color:#0f172a;border-radius:8px;overflow:hidden;border:1px solid #1e293b;">
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <p style="margin:16px 0 0 0;font-size:12px;color:#64748b;">
        SpecialSauce.io Real-Time Onboarding & Billing Telemetry • Routed to ${escapeHtml(founderActivityEmail)}
      </p>
    </div>
  `

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'SpecialSauce.io Activity <ops-alerts@specialsauce.io>',
        to: [founderActivityEmail],
        subject: params.subject,
        headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' },
        html,
      }),
    })
  } catch (err) {
    console.error('Failed to send real-time ops alert email:', err)
  }
}

const PROCESSED_STRIPE_EVENT_IDS = new Set<string>()
const TOPUP_PACK_CREDITS: Record<string, number> = { boost: 10, surge: 25, scale: 75 }

export async function POST(req: Request) {
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim()
  const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim()
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!webhookSecret || !stripeSecretKey || stripeSecretKey === 'sk_test_build_placeholder' || !serviceRoleKey || serviceRoleKey === 'build_placeholder') {
    return NextResponse.json({ error: 'Webhook configuration unavailable.' }, { status: 503 })
  }

  const body = await req.text()
  const sig = req.headers.get('stripe-signature')
  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature header.' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret)
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message)
    await raiseSecurityAlertAndFlag({
      flagType: 'Manual_Trust_Audit',
      severity: 'high',
      actorEmail: 'stripe-webhook@external',
      actorRole: 'unknown',
      platformArea: 'Billing, Subscriptions & Credits',
      summary: 'Invalid Stripe Webhook Signature Detected',
      evidenceSnippet: err.message || 'Signature verification failed',
      createSecTicket: true,
    })
    return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 })
  }

  if (PROCESSED_STRIPE_EVENT_IDS.has(event.id)) {
    return NextResponse.json({ received: true, duplicate: true })
  }
  if (PROCESSED_STRIPE_EVENT_IDS.size >= 500) {
    const oldest = PROCESSED_STRIPE_EVENT_IDS.values().next().value
    if (oldest) PROCESSED_STRIPE_EVENT_IDS.delete(oldest)
  }
  PROCESSED_STRIPE_EVENT_IDS.add(event.id)

  // ============================================================================
  // 1. CHECKOUT COMPLETED (Professional Plans, Employer Verification, Employer Plans, Top-Up Packs)
  // ============================================================================
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session
    if (
      session.mode === 'payment' &&
      session.payment_status !== 'paid' &&
      session.payment_status !== 'no_payment_required'
    ) {
      return NextResponse.json({ received: true, ignored: 'unpaid_session' })
    }
    const checkoutType = String(session.metadata?.checkout_type || '').trim()
    if (checkoutType === 'gift_voucher') {
      if (session.payment_status !== 'paid') {
        return NextResponse.json({ received: true, ignored: 'unpaid_gift_voucher' })
      }
      const qty = Math.max(1, Number(session.metadata?.quantity || 1))
      const buyerEmail = String(
        session.metadata?.buyer_email ||
          session.customer_details?.email ||
          session.customer_email ||
          ''
      )
        .trim()
        .toLowerCase()
      const buyerName = String(session.metadata?.buyer_name || '').trim() || null
      const paymentIntentId =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : (session.payment_intent as any)?.id || null

      const mintRes = await mintGiftVouchersIdempotent({
        stripeCheckoutSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
        quantity: qty,
        buyerEmail,
        buyerName,
      })

      if (mintRes.ok && !mintRes.alreadyMinted && mintRes.vouchers.length > 0) {
        await sendGiftVoucherBuyerEmail({
          buyerEmail,
          buyerName,
          vouchers: mintRes.vouchers,
        })
        await sendRealtimeOpsAlert({
          subject: `🎁 [$5 CAREER GIFT VOUCHERS MINTED] ${mintRes.vouchers.length} × $5 ($${(mintRes.vouchers.length * 5).toFixed(2)}) — ${buyerEmail}`,
          badge: '$5 Career Gift Vouchers',
          headline: 'New $5 Career Gift Voucher Purchase Fulfilled',
          details: [
            { label: 'Buyer Email', value: buyerEmail },
            { label: 'Buyer Name', value: buyerName || 'Not provided' },
            { label: 'Quantity', value: `${mintRes.vouchers.length} voucher(s) ($${(mintRes.vouchers.length * 5).toFixed(2)})` },
            { label: 'Codes Minted', value: mintRes.vouchers.map((v) => v.code).join(', ') },
            { label: 'Stripe Session', value: session.id },
          ],
        })
      }

      await recordHandshakeTelemetry({
        handshakeId: 'stripe_webhook_receiver',
        label: `Stripe Webhook (${event.type} · gift_voucher)`,
        platformArea: 'Billing, Subscriptions & Credits',
        ok: mintRes.ok,
      })
      return NextResponse.json({
        received: true,
        checkout_type: 'gift_voucher',
        minted: mintRes.vouchers.length,
        alreadyMinted: mintRes.alreadyMinted,
      })
    }

    const checkoutKind = String(session.metadata?.checkout_kind || '').trim()
    if (checkoutKind === 'institutional_block') {
      const blockId = String(session.metadata?.block_id || session.client_reference_id || '').trim()
      const paymentIntentId =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : (session.payment_intent as any)?.id || null
      const customerEmail = session.customer_details?.email || session.customer_email || ''
      if (blockId) {
        const instRes = await markInstitutionalBlockPaidForReview({
          blockId,
          stripeCheckoutSessionId: session.id,
          stripePaymentIntentId: paymentIntentId,
          customerEmail,
        })
        const amountFormatted = `$${((session.amount_total || 0) / 100).toFixed(2)} ${(session.currency || 'usd').toUpperCase()}`
        const partnerContactEmail = instRes.block?.contact_email || customerEmail || ''
        const partnerOrgName = instRes.block?.org_name || session.metadata?.org_name || 'Your Organization'
        const partnerPkgName = String(session.metadata?.package_key || instRes.block?.package_key || 'Partner Seat Block')
        if (partnerContactEmail) {
          await sendInstitutionalBlockReceivedEmail({
            email: partnerContactEmail,
            organizationName: partnerOrgName,
            packageName: partnerPkgName,
            amountFormatted,
            blockId,
            stripeSessionId: session.id,
          })
        }
        await sendRealtimeOpsAlert({
          subject: `🏛️ [INSTITUTIONAL BLOCK PAID — REVIEW REQUIRED] ${instRes.block?.org_name || blockId} (${amountFormatted})`,
          badge: 'Institutional Partner Gate',
          headline: 'Paid Institutional Partner Block Ready for Ops Verification',
          details: [
            { label: 'Block ID', value: blockId },
            { label: 'Organization', value: instRes.block?.org_name || session.metadata?.org_name || 'N/A' },
            { label: 'Package Tier', value: String(session.metadata?.package_key || instRes.block?.package_key || 'N/A') },
            { label: 'Amount Paid', value: amountFormatted },
            { label: 'Contact Email', value: instRes.block?.contact_email || customerEmail || 'N/A' },
            { label: 'Stripe PaymentIntent', value: paymentIntentId || 'N/A' },
            { label: 'Ops Review Ticket', value: instRes.createdTicketId || instRes.block?.ops_ticket_id || 'Queued' },
          ],
        })
      }
      await recordHandshakeTelemetry({
        handshakeId: 'stripe_webhook_receiver',
        label: `Stripe Webhook (${event.type} · institutional_block)`,
        platformArea: 'Billing, Subscriptions & Credits',
        ok: true,
      })
      return NextResponse.json({ received: true, checkout_kind: 'institutional_block' })
    }

    const audience = session.metadata?.audience || ''
    const tierId = (session.metadata?.tierId || '').toLowerCase()
    const packId = (session.metadata?.packId || '').toLowerCase()
    const userId = session.metadata?.userId || session.client_reference_id || ''
    const organizationId = session.metadata?.organizationId || session.client_reference_id || ''
    let employerVerifyGrantedFounding = false
    let customerConfirmKind:
      | 'legal_name_recheck'
      | 'professional_pass'
      | 'employer_bridge_pack'
      | 'employer_active_role'
      | 'employer_workspace'
      | null = null
    let candidateAlreadyIdVerified = false
    let confirmOrgName = ''
    let confirmRoleTitle: string | null = null
    let confirmPackLabel = ''
    let confirmChecksAdded = 0
    let confirmIncludeActiveRole = false

    // A0) Professional $5 Legal Name Change Government ID Recheck
    if (
      audience === 'candidate_name_recheck' ||
      String(session.metadata?.purpose || '').toLowerCase() === 'legal_name_recheck'
    ) {
      customerConfirmKind = 'legal_name_recheck'
      if (userId) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('structured_skills')
          .eq('id', userId)
          .maybeSingle()
        const rawSkills = Array.isArray(profile?.structured_skills) ? profile.structured_skills : []
        const existingMeta =
          rawSkills.find((item: any) => item && typeof item === 'object' && item._ss_meta) || {}
        const filtered = rawSkills.filter(
          (item: any) => !(item && typeof item === 'object' && item._ss_meta)
        )
        const completedIds: string[] = Array.isArray(
          existingMeta.legal_name_recheck_completed_checkout_ids
        )
          ? existingMeta.legal_name_recheck_completed_checkout_ids.map(String)
          : []
        if (!completedIds.includes(session.id)) {
          await supabaseAdmin
            .from('profiles')
            .update({
              structured_skills: [
                ...filtered,
                {
                  ...existingMeta,
                  _ss_meta: true,
                  legal_name_recheck_paid_session_id: session.id,
                  legal_name_recheck_paid_at: new Date().toISOString(),
                  legal_name_recheck_attempts_used:
                    existingMeta.legal_name_recheck_paid_session_id === session.id
                      ? Number(existingMeta.legal_name_recheck_attempts_used || 0)
                      : 0,
                  legal_name_recheck_status: 'paid_ready',
                },
              ],
            })
            .eq('id', userId)
        }
      }
    }
    // A) Professional Plans (explorer $5 one-time -> $0/mo forever, legacy professional/prestige compat)
    else if (
      audience === 'candidate' ||
      tierId === 'explorer' ||
      tierId === 'professional' ||
      tierId === 'prestige' ||
      tierId === 'pro'
    ) {
      const normalizedPlan =
        tierId === 'pro' || tierId === 'prestige'
          ? 'prestige'
          : tierId === 'explorer'
          ? 'explorer'
          : 'professional'
      if (userId) {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('structured_skills, identity_verified, is_verified')
          .eq('id', userId)
          .maybeSingle()

        const { count: currentApps } = await supabaseAdmin
          .from('applications')
          .select('*', { count: 'exact', head: true })
          .eq('candidate_id', userId)
          .neq('initiated_by', 'employer')

        const rawSkills = Array.isArray(profile?.structured_skills) ? profile.structured_skills : []
        const existingMeta = rawSkills.find((item: any) => item && typeof item === 'object' && item._ss_meta) || {}
        const filtered = rawSkills.filter((item: any) => !(item && typeof item === 'object' && item._ss_meta))
        const alreadyIdVerified = Boolean(profile?.identity_verified === true || profile?.is_verified === true)
        candidateAlreadyIdVerified = alreadyIdVerified
        customerConfirmKind = 'professional_pass'
        const nowIso = new Date().toISOString()
        const newMeta = {
          ...existingMeta,
          _ss_meta: true,
          plan: normalizedPlan,
          verifiedExplorerPaid: true,
          ecosystemScope: 'full',
          ecosystemActivated: true,
          ecosystemActivatedAt: nowIso,
          firstMonthCreditUsed: Boolean(
            existingMeta.firstMonthCreditUsed ||
              normalizedPlan === 'professional' ||
              normalizedPlan === 'prestige' ||
              session.metadata?.firstMonthCreditUsed === 'true'
          ),
          trialStart: nowIso,
          trialBaselineApps: normalizedPlan === 'professional' ? currentApps || 0 : 0,
          stripeCustomerId: typeof session.customer === 'string' ? session.customer : existingMeta.stripeCustomerId,
          stripeSubscriptionId: typeof session.subscription === 'string' ? session.subscription : existingMeta.stripeSubscriptionId,
        }

        const { error } = await supabaseAdmin
          .from('profiles')
          .update({
            structured_skills: [...filtered, newMeta],
            ...(alreadyIdVerified ? { is_discoverable: true } : {}),
          })
          .eq('id', userId)

        if (error) console.error('Database Update Error (Professional Plan):', error)
      }
    }
    // A2) Employer One-Time Verification Pass ($25 One-Time -> Founding Launch Offer if active + eligible, else Practice Mode)
    else if (audience === 'employer_verify' || tierId === 'employer_verify') {
      if (organizationId) {
        const verifyFulfillment = await fulfillPaidEmployerVerificationPass({
          sbAdmin: supabaseAdmin,
          organizationId,
          userId,
          customerEmail: session.customer_details?.email || session.customer_email || '',
          stripeCustomerId: typeof session.customer === 'string' ? session.customer : null,
          amountPaidCents: Number(session.amount_total ?? 0),
          paymentStatus: session.payment_status,
          metadata: (session.metadata || {}) as Record<string, string | undefined>,
        })
        employerVerifyGrantedFounding = Boolean(verifyFulfillment.grantedFoundingLaunch)
      }
    }
    // A3) Employer Rollover Bridge Check Pack (bridge_pack_25 $50 / bridge_pack_50 $95 / bridge_pack_150 $270)
    else if (
      audience === 'employer_bridge_pack' ||
      Boolean(EMPLOYER_BRIDGE_TOPUP_PACKS[packId as BridgeTopUpPackId])
    ) {
      const bPack = EMPLOYER_BRIDGE_TOPUP_PACKS[packId as BridgeTopUpPackId]
      const checksToAdd =
        bPack?.checks ||
        Math.max(0, parseInt(session.metadata?.checksToAdd || '0', 10) || 0)
      customerConfirmKind = 'employer_bridge_pack'
      confirmPackLabel = bPack?.shortLabel || bPack?.name || `+${checksToAdd} Extra ID Checks`
      confirmChecksAdded = checksToAdd
      const rawTargetJobId = String(session.metadata?.targetJobId || '').trim()
      const requestedJobId = rawTargetJobId && rawTargetJobId !== 'reserve' ? rawTargetJobId : ''
      let alreadyFulfilled = Boolean(session.metadata?.webhook_bridge_pack_fulfilled_at)
      if (!alreadyFulfilled && session.id) {
        try {
          const freshSession = await stripe.checkout.sessions.retrieve(session.id)
          if (freshSession?.metadata?.webhook_bridge_pack_fulfilled_at) alreadyFulfilled = true
        } catch {}
      }
      if (organizationId && checksToAdd > 0 && !alreadyFulfilled) {
        const { data: orgObj } = await supabaseAdmin
          .from('organizations')
          .select('*')
          .eq('id', organizationId)
          .maybeSingle()
        if (orgObj?.name) confirmOrgName = orgObj.name
        const csMarker = session.id ? `[BP_CS:${session.id.slice(-12)}]` : ''
        if (orgObj && (!csMarker || !String(orgObj.description || '').includes(csMarker))) {
          let deliveredToRole = false
          if (requestedJobId) {
            const { data: targetJob } = await supabaseAdmin
              .from('jobs')
              .select('id, title, is_active, structured_requirements')
              .eq('id', requestedJobId)
              .eq('organization_id', organizationId)
              .maybeSingle()
            if (targetJob && targetJob.is_active === true) {
              confirmRoleTitle = targetJob.title || null
              const rawReqs = Array.isArray(targetJob.structured_requirements) ? targetJob.structured_requirements : []
              const existingMeta = rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
              const otherReqs = rawReqs.filter((r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true))
              const budget = getRoleCheckBudget(targetJob)
              const nextAssigned = budget.assignedPackChecks + checksToAdd
              await supabaseAdmin
                .from('jobs')
                .update({
                  structured_requirements: [
                    ...otherReqs,
                    {
                      ...existingMeta,
                      _ss_job_meta: true,
                      base_checks_limit: 25,
                      assigned_pack_checks: nextAssigned,
                      sponsored_cap: 25 + nextAssigned,
                    },
                  ],
                })
                .eq('id', targetJob.id)
                .eq('organization_id', organizationId)
              const nextOrgDesc = `${String(orgObj.description || '')} ${csMarker}`.replace(/\s+/g, ' ').trim()
              await supabaseAdmin
                .from('organizations')
                .update({
                  description: nextOrgDesc,
                  ...(typeof session.customer === 'string' ? { stripe_customer_id: session.customer } : {}),
                })
                .eq('id', organizationId)
              deliveredToRole = true
            }
          }
          if (!deliveredToRole) {
            const prevBal = getOrgUnallocatedBridgeReserve(orgObj)
            const nextBal = prevBal + checksToAdd
            const nextDescBase = upsertBridgeReserveTag(orgObj.description, nextBal)
            const nextDesc = `${nextDescBase} ${csMarker}`.replace(/\s+/g, ' ').trim()
            await supabaseAdmin
              .from('organizations')
              .update({
                description: nextDesc,
                sponsored_verifications_rollover_balance: nextBal,
                ...(typeof session.customer === 'string' ? { stripe_customer_id: session.customer } : {}),
              })
              .eq('id', organizationId)
          }
          if (session.id) {
            try {
              await stripe.checkout.sessions.update(session.id, {
                metadata: {
                  ...(session.metadata || {}),
                  webhook_bridge_pack_fulfilled_at: new Date().toISOString(),
                },
              })
            } catch {}
          }
        }
      }
    }
    // A4) Employer Active Open Role (+$149 / 30-Day Active Hiring Cycle)
    else if (
      audience === 'employer_active_role' ||
      tierId === 'active_role_cycle'
    ) {
      customerConfirmKind = 'employer_active_role'
      if (organizationId) {
        const { data: activeRoleOrg } = await supabaseAdmin
          .from('organizations')
          .select('name')
          .eq('id', organizationId)
          .maybeSingle()
        if (activeRoleOrg?.name) confirmOrgName = activeRoleOrg.name
        const targetJobId = String(session.metadata?.jobId || '').trim()
        const roleSubId = typeof session.subscription === 'string' ? session.subscription : null
        const nowIso = new Date().toISOString()
        const cycleEndIso = new Date(Date.now() + ACTIVE_ROLE_CYCLE.cycleDays * 86400000).toISOString()
        if (targetJobId) {
          const { data: jobRow } = await supabaseAdmin
            .from('jobs')
            .select('id, title, structured_requirements')
            .eq('id', targetJobId)
            .eq('organization_id', organizationId)
            .maybeSingle()
          if (jobRow) {
            confirmRoleTitle = jobRow.title || null
            const rawReqs = Array.isArray(jobRow.structured_requirements) ? jobRow.structured_requirements : []
            const existingMeta = rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
            const otherReqs = rawReqs.filter((r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true))
            const nextReqs = [
              ...otherReqs,
              {
                ...existingMeta,
                _ss_job_meta: true,
                practice_draft: false,
                active_role_stripe_subscription_id: roleSubId,
                active_role_cycle_started_at: nowIso,
                active_role_cycle_ends_at: cycleEndIso,
                auto_renew: true,
                closed_at: null,
                renewed_at: nowIso,
                sponsored_cap: ACTIVE_ROLE_CYCLE.sponsoredChecksIncluded,
                sponsored_used: Number(existingMeta.sponsored_used || 0),
                role_pass_tier: 'active_role_cycle',
              },
            ]
            await supabaseAdmin
              .from('jobs')
              .update({ is_active: true, structured_requirements: nextReqs })
              .eq('id', targetJobId)
              .eq('organization_id', organizationId)
          }
        } else {
          const { data: orgObj } = await supabaseAdmin
            .from('organizations')
            .select('id, description')
            .eq('id', organizationId)
            .maybeSingle()
          const csMarker = session.id ? `[ARC_CS:${session.id.slice(-12)}]` : ''
          if (orgObj && (!csMarker || !String(orgObj.description || '').includes(csMarker))) {
            const prevCredits = parsePaidRoleCycleCreditsTag(orgObj.description)
            const nextDesc = `${upsertPaidRoleCycleCreditsTag(orgObj.description, prevCredits + 1)} ${csMarker}`
              .replace(/\s+/g, ' ')
              .trim()
            await supabaseAdmin
              .from('organizations')
              .update({
                description: nextDesc,
                ...(typeof session.customer === 'string' ? { stripe_customer_id: session.customer } : {}),
              })
              .eq('id', organizationId)
          }
        }
      }
    }
    // B0) Employer Extra Protected Role Slot (Legacy Compatibility)
    else if (
      audience === 'employer_extra_role_slot' ||
      audience === 'employer_role_pass' ||
      packId === 'extra_role_slot' ||
      session.metadata?.rolePassId === 'extra_role_slot' ||
      Boolean(PROTECTED_ROLE_PASSES[(session.metadata?.rolePassId || packId) as ProtectedRolePassId])
    ) {
      const rawSlotKey = String(session.metadata?.rolePassId || packId || 'extra_role_slot')
      const isExtraSlot =
        audience === 'employer_extra_role_slot' ||
        rawSlotKey === 'extra_role_slot' ||
        !PROTECTED_ROLE_PASSES[rawSlotKey as ProtectedRolePassId]
      const passDef = PROTECTED_ROLE_PASSES[rawSlotKey as ProtectedRolePassId]
      let alreadyFulfilled = Boolean(session.metadata?.webhook_role_pass_fulfilled_at)
      if (!alreadyFulfilled && session.id) {
        try {
          const freshSession = await stripe.checkout.sessions.retrieve(session.id)
          if (freshSession?.metadata?.webhook_role_pass_fulfilled_at) alreadyFulfilled = true
        } catch {}
      }
      if (organizationId && (isExtraSlot || passDef) && !alreadyFulfilled) {
        const { data: orgObj } = await supabaseAdmin
          .from('organizations')
          .select('*')
          .eq('id', organizationId)
          .maybeSingle()
        const csMarker = session.id ? `[RP_CS:${session.id.slice(-12)}]` : ''
        if (orgObj && (!csMarker || !String(orgObj.description || '').includes(csMarker))) {
          const inv = parseRolePassInventory(orgObj.description)
          const nextInv = {
            extraRoleSlots: inv.extraRoleSlots + (isExtraSlot ? 1 : 0),
            role_25: inv.role_25 + (!isExtraSlot && passDef?.id === 'role_25' ? 1 : 0),
            role_50: inv.role_50 + (!isExtraSlot && passDef?.id === 'role_50' ? 1 : 0),
            role_100: inv.role_100 + (!isExtraSlot && passDef?.id === 'role_100' ? 1 : 0),
            firstRoleGranted: inv.firstRoleGranted,
          }
          const preservedRpMarkers = (String(orgObj.description || '').match(/\[RP_CS:[^\]]+\]/gi) || []).slice(-8).join(' ')
          const baseDesc = stripRolePassInventoryTags(orgObj.description)
          const passTags = formatRolePassInventoryTags(nextInv)
          const nextDesc = `${baseDesc} ${passTags} ${preservedRpMarkers} ${csMarker}`.replace(/\s+/g, ' ').trim()
          await supabaseAdmin
            .from('organizations')
            .update({
              description: nextDesc,
              ...(typeof session.customer === 'string' ? { stripe_customer_id: session.customer } : {}),
            })
            .eq('id', organizationId)
          if (session.id) {
            try {
              await stripe.checkout.sessions.update(session.id, {
                metadata: {
                  ...(session.metadata || {}),
                  webhook_role_pass_fulfilled_at: new Date().toISOString(),
                },
              })
            } catch {}
          }
        }
      }
    }
    // B) Employer Top-Up Credit Pack (boost +10 / surge +25 / scale +75)
    else if (audience === 'employer_topup' || packId) {
      const rawMetaCredits = Math.max(0, parseInt(session.metadata?.creditsToAdd || '0', 10) || 0)
      const creditsToAdd = TOPUP_PACK_CREDITS[packId] ?? ([10, 25, 75].includes(rawMetaCredits) ? rawMetaCredits : 0)
      let alreadyFulfilled = Boolean(session.metadata?.webhook_topup_fulfilled_at)
      if (!alreadyFulfilled && session.id) {
        try {
          const freshSession = await stripe.checkout.sessions.retrieve(session.id)
          if (freshSession?.metadata?.webhook_topup_fulfilled_at) alreadyFulfilled = true
        } catch {}
      }
      if (organizationId && creditsToAdd > 0 && !alreadyFulfilled) {
        const { data: orgObj } = await supabaseAdmin
          .from('organizations')
          .select('*')
          .eq('id', organizationId)
          .maybeSingle()

        const tuMarker = session.id ? `[TU_CS:${session.id.slice(-12)}]` : ''
        if (orgObj && (!tuMarker || !String(orgObj.description || '').includes(tuMarker))) {
          const currentTotal = Math.max(0, orgObj.connection_credits || 0)
          const currentRollover = Math.min(currentTotal, parseRolloverCreditsTag(orgObj.description))
          const currentPlanCredits = Math.max(0, currentTotal - currentRollover)
          const newRollover = currentRollover + creditsToAdd
          const newTotal = currentPlanCredits + newRollover

          const tierMatch = (orgObj.description || '').match(/\[TIER:(free|explorer|starter|growth|enterprise)\]/i)
          const activeTierTag = tierMatch ? tierMatch[1].toLowerCase() : (orgObj.subscription_tier || 'starter')
          const cleanDesc = stripTags(orgObj.description)
          const taggedDesc = `${cleanDesc} [TIER:${activeTierTag}] [TOPUP:${newRollover}] ${tuMarker}`.replace(/\s+/g, ' ').trim()

          await supabaseAdmin
            .from('organizations')
            .update({
              connection_credits: newTotal,
              description: taggedDesc,
              ...(typeof session.customer === 'string'
                ? { stripe_customer_id: session.customer }
                : {}),
            })
            .eq('id', organizationId)
          if (session.id) {
            try {
              await stripe.checkout.sessions.update(session.id, {
                metadata: {
                  ...(session.metadata || {}),
                  webhook_topup_fulfilled_at: new Date().toISOString(),
                },
              })
            } catch {}
          }
        }
      }
    }
    // C) Employer Recurring Base Workspace Subscription (employer_base $99/mo + legacy starter/growth/enterprise compat)
    else if (organizationId) {
      const targetTier = ['employer_base', 'starter', 'growth', 'enterprise'].includes(tierId)
        ? tierId
        : 'employer_base'
      const planCreditsMap: Record<string, number> = {
        employer_base: 0,
        starter: 10,
        growth: 35,
        enterprise: 120,
      }
      const planCredits = planCreditsMap[targetTier] ?? 0
      const includeActiveRole = session.metadata?.includeActiveRole === 'true'
      const targetJobId = String(session.metadata?.jobId || '').trim()

      const { data: orgObj } = await supabaseAdmin
        .from('organizations')
        .select('*')
        .eq('id', organizationId)
        .maybeSingle()
      customerConfirmKind = 'employer_workspace'
      confirmOrgName = orgObj?.name || 'Your Organization'
      confirmIncludeActiveRole = includeActiveRole

      const currentTotal = Math.max(0, orgObj?.connection_credits || 0)
      const preservedRollover = Math.min(currentTotal, parseRolloverCreditsTag(orgObj?.description))
      const newTotalCredits = planCredits + preservedRollover
      const inv = parseRolePassInventory(orgObj?.description)
      const nextRoleInv = {
        extraRoleSlots: inv.extraRoleSlots,
        role_25: inv.role_25,
        role_50: inv.role_50,
        role_100: inv.role_100,
        firstRoleGranted: true,
      }
      const preservedRpMarkers = (String(orgObj?.description || '').match(/\[RP_CS:[^\]]+\]/gi) || []).slice(-8).join(' ')
      let cleanDesc = stripRolePassInventoryTags(stripTags(orgObj?.description)).replace(/\[(VERIFY_PAID|CREDIT25_USED)\]/gi, '').trim()
      if (includeActiveRole && !targetJobId) {
        const prevRoleCredits = parsePaidRoleCycleCreditsTag(cleanDesc)
        cleanDesc = upsertPaidRoleCycleCreditsTag(cleanDesc, prevRoleCredits + 1)
      }
      const topupTag = preservedRollover > 0 ? `[TOPUP:${preservedRollover}]` : ''
      const passTags = formatRolePassInventoryTags(nextRoleInv)
      const taggedDesc = `${cleanDesc} [TIER:${targetTier}] [VERIFY_PAID] [CREDIT25_USED] ${topupTag} ${passTags} ${preservedRpMarkers}`.replace(/\s+/g, ' ').trim()

      const { error } = await supabaseAdmin
        .from('organizations')
        .update({
          ...(orgObj?.verification_status === 'verified' ? { verification_status: 'verified' } : {}),
          subscription_status: 'active',
          subscription_tier: targetTier,
          connection_credits: newTotalCredits,
          description: taggedDesc,
          stripe_customer_id: session.customer as string,
          stripe_subscription_id: session.subscription as string,
        })
        .eq('id', organizationId)

      if (error) console.error('Database Update Error (Organization Subscription):', error)

      if (includeActiveRole && targetJobId) {
        const nowIso = new Date().toISOString()
        const cycleEndIso = new Date(Date.now() + ACTIVE_ROLE_CYCLE.cycleDays * 86400000).toISOString()
        const { data: jobRow } = await supabaseAdmin
          .from('jobs')
          .select('id, structured_requirements')
          .eq('id', targetJobId)
          .eq('organization_id', organizationId)
          .maybeSingle()
        if (jobRow) {
          const rawReqs = Array.isArray(jobRow.structured_requirements) ? jobRow.structured_requirements : []
          const existingMeta = rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
          const otherReqs = rawReqs.filter((r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true))
          await supabaseAdmin
            .from('jobs')
            .update({
              is_active: true,
              structured_requirements: [
                ...otherReqs,
                {
                  ...existingMeta,
                  _ss_job_meta: true,
                  practice_draft: false,
                  active_role_stripe_subscription_id: typeof session.subscription === 'string' ? session.subscription : null,
                  active_role_cycle_started_at: nowIso,
                  active_role_cycle_ends_at: cycleEndIso,
                  auto_renew: true,
                  closed_at: null,
                  renewed_at: nowIso,
                  sponsored_cap: ACTIVE_ROLE_CYCLE.sponsoredChecksIncluded,
                  sponsored_used: Number(existingMeta.sponsored_used || 0),
                  role_pass_tier: 'active_role_cycle',
                },
              ],
            })
            .eq('id', targetJobId)
            .eq('organization_id', organizationId)
        }
      }
    }

    // Send branded SpecialSauce.io confirmation email to the end user (idempotent via Resend Idempotency-Key)
    const customerEmail = session.customer_details?.email || session.customer_email || ''
    const userSummary = await resolveUserSummary(userId, customerEmail)
    const amountFormatted = `$${((session.amount_total || 0) / 100).toFixed(2)} ${(session.currency || 'usd').toUpperCase()}`
    const endUserEmail =
      customerEmail ||
      (userSummary.email !== 'unknown-email@specialsauce.io' ? userSummary.email : '')
    if (endUserEmail && customerConfirmKind) {
      if (customerConfirmKind === 'legal_name_recheck') {
        await sendLegalNameRecheckPaidEmail({
          email: endUserEmail,
          stripeSessionId: session.id,
          amountFormatted,
        })
      } else if (customerConfirmKind === 'professional_pass') {
        await sendProfessionalPassActivatedEmail({
          email: endUserEmail,
          stripeSessionId: session.id,
          alreadyIdVerified: candidateAlreadyIdVerified,
          amountFormatted,
        })
      } else if (customerConfirmKind === 'employer_bridge_pack' && confirmChecksAdded > 0) {
        if (!confirmOrgName && organizationId) {
          const { data: fallbackOrg } = await supabaseAdmin
            .from('organizations')
            .select('name')
            .eq('id', organizationId)
            .maybeSingle()
          if (fallbackOrg?.name) confirmOrgName = fallbackOrg.name
        }
        await sendExtraIdCheckPackConfirmedEmail({
          email: endUserEmail,
          organizationName: confirmOrgName || 'Your Organization',
          packLabel: confirmPackLabel || `+${confirmChecksAdded} Extra ID Checks`,
          checksAdded: confirmChecksAdded,
          priceFormatted: amountFormatted,
          assignedRoleTitle: confirmRoleTitle,
          stripeSessionId: session.id,
        })
      } else if (customerConfirmKind === 'employer_active_role') {
        await sendActiveOpenRoleActivatedEmail({
          email: endUserEmail,
          organizationName: confirmOrgName || 'Your Organization',
          roleTitle: confirmRoleTitle,
          stripeSessionId: session.id,
          amountFormatted,
        })
      } else if (customerConfirmKind === 'employer_workspace') {
        await sendEmployerWorkspaceActivatedEmail({
          email: endUserEmail,
          organizationName: confirmOrgName || 'Your Organization',
          includeActiveRole: confirmIncludeActiveRole,
          stripeSessionId: session.id,
          amountFormatted,
        })
      }
    }

    // Send real-time onboarding / subscription notification to support@specialsauce.io
    const checkoutLabel = audience === 'employer_bridge_pack' || Boolean(EMPLOYER_BRIDGE_TOPUP_PACKS[packId as BridgeTopUpPackId])
      ? `Sponsored Bridge Pack (${packId.toUpperCase()})`
      : audience === 'employer_active_role' || tierId === 'active_role_cycle'
      ? 'Active Open Role (+$149 / 30-Day Cycle)'
      : audience === 'employer_extra_role_slot' || packId === 'extra_role_slot'
      ? 'Extra Protected Role Slot (Legacy)'
      : audience === 'employer_role_pass'
      ? `Protected Role Pass (${(session.metadata?.rolePassId || packId || 'role_25').toUpperCase()})`
      : packId
      ? `Employer Top-Up Pack (${packId.toUpperCase()})`
      : audience === 'employer_verify' || tierId === 'employer_verify'
      ? employerVerifyGrantedFounding
        ? 'Founding Employer Verification Pass ($25 One-Time · 1 Launch Role)'
        : 'Employer Verification Pass ($25 One-Time)'
      : tierId === 'employer_base'
      ? 'Employer Workspace ($99/mo)'
      : tierId
      ? `Plan Tier: ${tierId.toUpperCase()}`
      : `Checkout (${session.mode || 'payment'})`

    await sendRealtimeOpsAlert({
      subject: `💳 [NEW CHECKOUT] ${checkoutLabel} (${amountFormatted}) — ${userSummary.email}`,
      badge: session.mode === 'subscription' ? 'New Subscription' : 'One-Time Purchase / Gate',
      headline: `${checkoutLabel} Completed`,
      details: [
        { label: 'Customer Email', value: userSummary.email },
        { label: 'Member Name', value: userSummary.fullName },
        { label: 'Audience / Role', value: audience || userSummary.role },
        { label: 'Tier / Pack', value: tierId || packId || 'standard' },
        { label: 'Amount Paid', value: amountFormatted },
        { label: 'User / Org ID', value: userId || organizationId || 'N/A' },
        { label: 'Stripe Session ID', value: session.id },
      ],
    })
  }

  // ============================================================================
  // 1B. RECURRING MONTHLY RENEWAL (invoice.payment_succeeded)
  //     - Replenishes Employer monthly Pitch Credits (10 / 35 / 120) while
  //       preserving unused [TOPUP:X] rollover credits.
  //     - Resets Professional ($12/mo) monthly 15-application counter.
  // ============================================================================
  if (event.type === 'invoice.payment_succeeded') {
    const invoice = event.data.object as Stripe.Invoice
    const billingReason = (invoice as any).billing_reason || ''
    const subId =
      typeof (invoice as any).subscription === 'string'
        ? (invoice as any).subscription
        : (invoice as any).subscription?.id || ''
    const custId =
      typeof invoice.customer === 'string'
        ? invoice.customer
        : (invoice.customer as any)?.id || ''

    if (billingReason === 'subscription_cycle' && (subId || custId)) {
      // 1) Check if this subscription belongs to an Employer Organization
      let orgQuery = supabaseAdmin.from('organizations').select('*')
      orgQuery = subId
        ? orgQuery.eq('stripe_subscription_id', subId)
        : orgQuery.eq('stripe_customer_id', custId)
      const { data: orgObj } = await orgQuery.maybeSingle()

      if (orgObj) {
        const tierMatch = (orgObj.description || '').match(/\[TIER:(starter|growth|enterprise)\]/i)
        const activeTier = (
          tierMatch ? tierMatch[1] : orgObj.subscription_tier || 'starter'
        ).toLowerCase()
        const planCreditsMap: Record<string, number> = {
          starter: 10,
          growth: 35,
          enterprise: 120,
        }
        const monthlyAllowance = planCreditsMap[activeTier] || 10
        const currentTotal = Math.max(0, orgObj.connection_credits || 0)
        const preservedRollover = Math.min(
          currentTotal,
          parseRolloverCreditsTag(orgObj.description)
        )
        const renewedTotal = monthlyAllowance + preservedRollover
        const cleanDesc = stripTags(orgObj.description)
        const topupTag = preservedRollover > 0 ? `[TOPUP:${preservedRollover}]` : ''
        const taggedDesc = `${cleanDesc} [TIER:${activeTier}] ${topupTag}`
          .replace(/\s+/g, ' ')
          .trim()

        await supabaseAdmin
          .from('organizations')
          .update({
            verification_status: 'verified',
            subscription_status: 'active',
            connection_credits: renewedTotal,
            description: taggedDesc,
          })
          .eq('id', orgObj.id)
      } else {
        // 2) Otherwise check if a Professional Profile holds this subscription
        const { data: candidates } = await supabaseAdmin
          .from('profiles')
          .select('id, structured_skills')
          .eq('role', 'candidate')

        for (const cand of candidates || []) {
          const skills = Array.isArray(cand.structured_skills) ? cand.structured_skills : []
          const meta = skills.find((item: any) => item && typeof item === 'object' && item._ss_meta)
          if (
            meta &&
            ((subId && meta.stripeSubscriptionId === subId) ||
              (custId && meta.stripeCustomerId === custId))
          ) {
            const { count: currentApps } = await supabaseAdmin
              .from('applications')
              .select('*', { count: 'exact', head: true })
              .eq('candidate_id', cand.id)
              .neq('initiated_by', 'employer')

            const filtered = skills.filter(
              (item: any) => !(item && typeof item === 'object' && item._ss_meta)
            )
            const updatedMeta = {
              ...meta,
              trialStart: new Date().toISOString(),
              trialBaselineApps: meta.plan === 'professional' ? currentApps || 0 : 0,
            }
            await supabaseAdmin
              .from('profiles')
              .update({ structured_skills: [...filtered, updatedMeta] })
              .eq('id', cand.id)
            break
          }
        }
      }
    }
  }

  // ============================================================================
  // 1C. SUBSCRIPTION CANCELED / EXPIRED (customer.subscription.deleted)
  //     - Steps Employer back to Verified Explorer Sandbox ('explorer') while preserving [TOPUP:X]
  //     - Downgrades Professional back to 'explorer' ($0/mo forever passive vault)
  // ============================================================================
  if (event.type === 'customer.subscription.deleted') {
    const subscription = event.data.object as Stripe.Subscription
    const subId = subscription.id
    const custId =
      typeof subscription.customer === 'string'
        ? subscription.customer
        : (subscription.customer as any)?.id || ''

    // 0) Check if this canceled subscription belongs to an Active Open Role (+$149 / 30d)
    const subAudience = String((subscription.metadata || {}).audience || '').toLowerCase()
    const subJobId = String((subscription.metadata || {}).jobId || '').trim()
    const subOrgId = String((subscription.metadata || {}).organizationId || '').trim()
    if (subAudience === 'employer_active_role' || subJobId) {
      if (subJobId) {
        const { data: roleRow } = await supabaseAdmin
          .from('jobs')
          .select('id, organization_id')
          .eq('id', subJobId)
          .maybeSingle()
        if (roleRow) {
          await haltActiveRoleAutoRenewal({
            adminDb: supabaseAdmin,
            organizationId: String(roleRow.organization_id || subOrgId),
            jobId: String(roleRow.id),
          })
        }
      }
    } else {
    // 1) Check Employer Organization
    let orgQuery = supabaseAdmin.from('organizations').select('*')
    orgQuery = subId
      ? orgQuery.eq('stripe_subscription_id', subId)
      : orgQuery.eq('stripe_customer_id', custId)
    const { data: orgObj } = await orgQuery.maybeSingle()

    if (orgObj) {
      const currentTotal = Math.max(0, orgObj.connection_credits || 0)
      const preservedRollover = Math.min(
        currentTotal,
        parseRolloverCreditsTag(orgObj.description)
      )
      const cleanDesc = stripTags(orgObj.description)
      const topupTag = preservedRollover > 0 ? `[TOPUP:${preservedRollover}]` : ''
      const taggedDesc = `${cleanDesc} [TIER:explorer] ${topupTag}`
        .replace(/\s+/g, ' ')
        .trim()

      await supabaseAdmin
        .from('organizations')
        .update({
          subscription_status: 'verified_sandbox',
          subscription_tier: 'explorer',
          connection_credits: preservedRollover,
          sponsored_verifications_monthly_allowance: 0,
          sponsored_verifications_monthly_remaining: 0,
          description: taggedDesc,
        })
        .eq('id', orgObj.id)
    } else {
      // 2) Check Professional Profile — Downgrade to 'explorer' ($0/mo forever passive vault)
      const { data: candidates } = await supabaseAdmin
        .from('profiles')
        .select('id, structured_skills')
        .eq('role', 'candidate')

      for (const cand of candidates || []) {
        const skills = Array.isArray(cand.structured_skills) ? cand.structured_skills : []
        const meta = skills.find((item: any) => item && typeof item === 'object' && item._ss_meta)
        if (
          meta &&
          ((subId && meta.stripeSubscriptionId === subId) ||
            (custId && meta.stripeCustomerId === custId))
        ) {
          const filtered = skills.filter(
            (item: any) => !(item && typeof item === 'object' && item._ss_meta)
          )
          const downgradedMeta = {
            ...meta,
            plan: 'explorer',
            verifiedExplorerPaid: true,
          }
          await supabaseAdmin
            .from('profiles')
            .update({ structured_skills: [...filtered, downgradedMeta] })
            .eq('id', cand.id)
          break
        }
      }
    }
    }
  }

  // ============================================================================
  // 2. PROFESSIONAL IDENTITY: Handle successful verification
  // ============================================================================
  if (event.type === 'identity.verification_session.verified') {
    const session = event.data.object as Stripe.Identity.VerificationSession
    const userId =
      session.metadata?.userId ||
      session.metadata?.user_id ||
      session.client_reference_id

    if (userId) {
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('role, full_name, structured_skills')
        .eq('id', userId)
        .maybeSingle()
      const isEmployerRole = existingProfile?.role === 'employer'
      const sponsoredByOrgId = String(session.metadata?.sponsoredByOrgId || '').trim()
      const sponsoredJobId = String(session.metadata?.sponsoredJobId || '').trim()
      let nextStructuredSkills: any[] | null = null

      let isEmployerScopedBridge = false
      if (!isEmployerRole && sponsoredByOrgId) {
        if (sponsoredJobId) {
          await consumeJobSponsoredVerification(supabaseAdmin, sponsoredJobId)
        } else {
          await consumeEmployerSponsoredVerification(supabaseAdmin, sponsoredByOrgId)
        }
        const rawSkills = Array.isArray((existingProfile as any)?.structured_skills) ? (existingProfile as any).structured_skills : []
        const existingMeta = rawSkills.find((item: any) => item && typeof item === 'object' && item._ss_meta) || {}
        const filtered = rawSkills.filter((item: any) => !(item && typeof item === 'object' && item._ss_meta))
        const alreadyFullEcosystem = Boolean(
          existingMeta.ecosystemActivated === true ||
            existingMeta.ecosystemScope === 'full' ||
            existingMeta.gift_voucher_code ||
            existingMeta.stripeSubscriptionId ||
            ['professional', 'prestige', 'pro'].includes(String(existingMeta.plan || '').toLowerCase())
        )
        const prevOrgIds = Array.isArray(existingMeta.sponsoredOrgIds)
          ? existingMeta.sponsoredOrgIds.map(String)
          : []
        const mergedOrgIds = Array.from(new Set([...prevOrgIds, sponsoredByOrgId]))
        isEmployerScopedBridge = !alreadyFullEcosystem
        const sponsoredMeta = {
          ...existingMeta,
          _ss_meta: true,
          plan: existingMeta.plan || 'explorer',
          verifiedExplorerPaid: alreadyFullEcosystem,
          ecosystemScope: alreadyFullEcosystem ? 'full' : 'employer_scoped',
          ecosystemActivated: alreadyFullEcosystem,
          directoryVisibility: alreadyFullEcosystem
            ? existingMeta.directoryVisibility || 'open_to_employers'
            : 'this_application_only',
          sponsoredByOrgId,
          sponsoredOrgIds: mergedOrgIds,
        }
        nextStructuredSkills = [...filtered, sponsoredMeta]
      }

      const isLegalNameRecheck =
        !isEmployerRole &&
        String(session.metadata?.purpose || '').toLowerCase() === 'legal_name_recheck'
      let recheckVerifiedLegalName: string | null = null

      if (isLegalNameRecheck) {
        recheckVerifiedLegalName = await extractVerifiedLegalNameFromStripeSession(
          stripe,
          session.id
        )
        const rawSkills = Array.isArray((existingProfile as any)?.structured_skills)
          ? (existingProfile as any).structured_skills
          : []
        const existingMeta =
          rawSkills.find((item: any) => item && typeof item === 'object' && item._ss_meta) || {}
        const filtered = rawSkills.filter(
          (item: any) => !(item && typeof item === 'object' && item._ss_meta)
        )
        const prevCompletedIds: string[] = Array.isArray(
          existingMeta.legal_name_recheck_completed_checkout_ids
        )
          ? existingMeta.legal_name_recheck_completed_checkout_ids.map(String)
          : []
        const completedCheckoutId = String(
          session.metadata?.recheckCheckoutSessionId ||
            existingMeta.legal_name_recheck_paid_session_id ||
            ''
        ).trim()
        const nextCompletedIds =
          completedCheckoutId && !prevCompletedIds.includes(completedCheckoutId)
            ? [...prevCompletedIds, completedCheckoutId].slice(-10)
            : prevCompletedIds
        const nowIso = new Date().toISOString()

        nextStructuredSkills = [
          ...filtered,
          {
            ...existingMeta,
            _ss_meta: true,
            legal_name_match_status: 'exact_match',
            legal_name_match_checked_at: nowIso,
            legal_name_recheck_status: 'completed',
            legal_name_recheck_completed_at: nowIso,
            legal_name_recheck_last_session_id: session.id,
            legal_name_recheck_paid_session_id: null,
            legal_name_recheck_attempts_used: 0,
            legal_name_recheck_completed_checkout_ids: nextCompletedIds,
          },
        ]
      } else if (!isEmployerRole) {
        let submittedFullName: string | null = existingProfile?.full_name || null
        if (!submittedFullName) {
          try {
            const { data: authData } = await supabaseAdmin.auth.admin.getUserById(userId)
            submittedFullName =
              (authData?.user?.user_metadata?.full_name as string | undefined) ||
              (authData?.user?.user_metadata?.name as string | undefined) ||
              null
          } catch {}
        }
        const nameMatch = await evaluateStripeSessionLegalNameMatch(
          stripe,
          session.id,
          submittedFullName
        )
        nextStructuredSkills = mergeLegalNameMatchIntoStructuredSkills(
          nextStructuredSkills ?? (existingProfile as any)?.structured_skills,
          nameMatch.status
        )
      }

      let verifiedEmployerOrgName: string | null = null
      if (isEmployerRole) {
        const { data: memRow } = await supabaseAdmin.from('organization_members').select('organization_id').eq('user_id', userId).limit(1).maybeSingle()
        if (memRow?.organization_id) {
          const { data: verifiedOrgRow } = await supabaseAdmin
            .from('organizations')
            .update({ verification_status: 'verified' })
            .eq('id', memRow.organization_id)
            .select('name')
            .maybeSingle()
          if (verifiedOrgRow?.name) verifiedEmployerOrgName = verifiedOrgRow.name
        }
      }
      const { error } = await supabaseAdmin
        .from('profiles')
        .update({
          identity_verified: true,
          is_verified: true,
          ...(isEmployerRole ? {} : { is_discoverable: !isEmployerScopedBridge }),
          ...(recheckVerifiedLegalName ? { full_name: recheckVerifiedLegalName } : {}),
          ...(nextStructuredSkills ? { structured_skills: nextStructuredSkills } : {}),
        })
        .eq('id', userId)

      if (!error && recheckVerifiedLegalName) {
        try {
          const { data: authData } = await supabaseAdmin.auth.admin.getUserById(userId)
          await supabaseAdmin.auth.admin.updateUserById(userId, {
            user_metadata: {
              ...(authData?.user?.user_metadata || {}),
              full_name: recheckVerifiedLegalName,
            },
          })
        } catch {}
      }

      if (error) {
        console.error('Database Update Error (Profile Identity):', error)
      } else {
        if (!isEmployerRole) {
          await markInstitutionalProIdentityVerified(userId)
        }
        console.log(`Professional ${userId} successfully verified!`)
        const verifiedUser = await resolveUserSummary(userId, (session as any)?.provided_details?.email)
        const roleLabel = isEmployerRole ? 'Employer' : 'Professional'
        const verifiedEndUserEmail =
          verifiedUser.email !== 'unknown-email@specialsauce.io' ? verifiedUser.email : ''
        if (verifiedEndUserEmail) {
          await sendIdentityVerifiedEmail({
            email: verifiedEndUserEmail,
            verificationSessionId: session.id,
            variant: isEmployerRole
              ? 'employer_admin'
              : isLegalNameRecheck
              ? 'professional_legal_name_recheck'
              : isEmployerScopedBridge
              ? 'professional_employer_scoped'
              : 'professional_full',
            fullName: recheckVerifiedLegalName || verifiedUser.fullName,
            organizationName: verifiedEmployerOrgName,
          })
        }
        await sendRealtimeOpsAlert({
          subject: `🟢 [ID VERIFIED] ${roleLabel} Identity Verified — ${verifiedUser.email}`,
          badge: 'Stripe Identity Verified',
          headline: `New ${roleLabel} Completed ID Verification`,
          details: [
            { label: 'Account Role', value: roleLabel },
            { label: 'Member Email', value: verifiedUser.email },
            { label: 'Member Name', value: verifiedUser.fullName },
            { label: 'User ID', value: userId },
            { label: 'Discoverable', value: isEmployerRole ? 'N/A (Employer)' : 'true (Live in Vault)' },
            { label: 'Verification ID', value: session.id },
          ],
        })
      }
    }
  }

  if (event.type === 'payment_intent.payment_failed' || event.type === 'charge.dispute.created') {
    const obj: any = event.data.object
    await raiseSecurityAlertAndFlag({
      flagType: 'Manual_Trust_Audit',
      severity: 'high',
      actorEmail: obj?.receipt_email || obj?.billing_details?.email || 'stripe-customer',
      actorRole: 'unknown',
      platformArea: 'Billing, Subscriptions & Credits',
      summary: `Suspicious Stripe Transactional Event: ${event.type}`,
      evidenceSnippet: `Event ${event.id} (${event.type}): ${obj?.last_payment_error?.message || 'Dispute or failed card attempt'}`,
      createSecTicket: true,
    })
  }
  await recordHandshakeTelemetry({
    handshakeId: 'stripe_webhook_receiver',
    label: `Stripe Webhook (${event.type})`,
    platformArea: 'Billing, Subscriptions & Credits',
    ok: true,
  })
  return NextResponse.json({ received: true })
}
