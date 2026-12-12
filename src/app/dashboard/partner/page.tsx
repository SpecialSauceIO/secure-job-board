import { redirect } from 'next/navigation'
import Stripe from 'stripe'
import { createClient } from '@/utils/supabase/server'
import {
  getInstitutionalBlocksForUser,
  getViewerRoleForInstitutionalBlock,
  markInstitutionalBlockPaidForReview,
} from '@/lib/institutional-blocks'
import {
  getCollaboratorCapForPackage,
  resolveQaBypassForEmail,
} from '@/lib/ops-bridge'
import PartnerDashboardClient from '@/components/PartnerDashboardClient'

export const dynamic = 'force-dynamic'

export default async function DashboardPartnerPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/dashboard/partner')
  }

  const resolvedParams = await searchParams
  const sessionId = String(resolvedParams?.session_id || '').trim()

  // Verify-on-return fallback in case the partner lands before the Stripe webhook completes
  if (sessionId && sessionId.startsWith('cs_')) {
    const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim()
    if (stripeKey) {
      try {
        const stripe = new Stripe(stripeKey, {
          apiVersion: '2026-09-30.endive' as any,
        })
        const session = await stripe.checkout.sessions.retrieve(sessionId)
        if (
          session &&
          session.metadata?.checkout_kind === 'institutional_block' &&
          (session.payment_status === 'paid' || session.payment_status === 'no_payment_required')
        ) {
          const blockId = String(
            session.metadata?.block_id || session.client_reference_id || ''
          ).trim()
          const paymentIntentId =
            typeof session.payment_intent === 'string'
              ? session.payment_intent
              : (session.payment_intent as any)?.id || null
          if (blockId) {
            await markInstitutionalBlockPaidForReview({
              blockId,
              stripeCheckoutSessionId: session.id,
              stripePaymentIntentId: paymentIntentId,
              customerEmail: session.customer_details?.email || session.customer_email || user.email,
            })
          }
        }
      } catch (err) {
        console.error('[dashboard/partner] verify-on-return check error:', err)
      }
    }
  }

  const blocks = await getInstitutionalBlocksForUser({
    userId: user.id,
    userEmail: user.email,
  })
  const qaBypass = await resolveQaBypassForEmail(user.email)
  const isQaBypassViewer = Boolean(qaBypass.matched)

  // Sanitize blocks: NEVER expose pro_code or emp_code unless status === 'active' or 'paused'
  const safeBlocks = blocks.map((b) => {
    const canManage = b.status === 'active' || b.status === 'paused'
    const viewerRole =
      getViewerRoleForInstitutionalBlock(b, user.id, user.email) || 'coordinator'
    const activePro = b.pro_redemptions.filter((r) => r.status !== 'revoked')
    const activeEmp = b.employer_redemptions.filter((r) => r.status !== 'revoked')
    const verifiedCount = activePro.filter((r) => r.id_verified || r.identity_verified).length
    const isQaTest = Boolean(
      b.stripe_payment_intent_id?.startsWith('qa_bypass_') ||
        b.stripe_checkout_session_id?.startsWith('qa_bypass_')
    )
    return {
      block_id: b.block_id,
      viewer_role: viewerRole,
      is_qa_test: isQaTest,
      org_name: b.org_name,
      org_category: b.org_category,
      official_domain: b.official_domain,
      website_url: b.website_url,
      department_or_program: b.department_or_program,
      street_address: b.street_address,
      address_line2: b.address_line2,
      city: b.city,
      state: b.state,
      zip_code: b.zip_code,
      city_state: b.city_state,
      contact_name: b.contact_name,
      contact_title: b.contact_title,
      contact_email: b.contact_email,
      contact_phone: b.contact_phone,
      verification_url: b.verification_url,
      entity_identifier: b.entity_identifier,
      entity_identifier_type: b.entity_identifier_type,
      package_key: b.package_key,
      amount_cents: b.amount_cents,
      pro_seats_total: b.pro_seats_total,
      emp_passes_total: b.emp_passes_total,
      pro_code: canManage ? b.pro_code : null,
      emp_code: canManage ? b.emp_code : null,
      pro_code_paused: Boolean(b.pro_code_paused),
      emp_code_paused: Boolean(b.emp_code_paused),
      pro_code_rotated_at: b.pro_code_rotated_at || null,
      emp_code_rotated_at: b.emp_code_rotated_at || null,
      revoked_codes: canManage && Array.isArray(b.revoked_codes) ? b.revoked_codes : [],
      revoked_codes_count: Array.isArray(b.revoked_codes) ? b.revoked_codes.length : 0,
      allowed_email_domains: b.allowed_email_domains || [],
      allowed_employer_domains: b.allowed_employer_domains || [],
      collaborators: (b.collaborators || []).filter((c) => c.status === 'active'),
      collaborator_cap: getCollaboratorCapForPackage(b.package_key),
      status: b.status,
      paid_at: b.paid_at,
      approved_at: b.approved_at,
      refunded_at: b.refunded_at,
      rejection_reason: b.rejection_reason,
      created_at: b.created_at,
      pro_seats_claimed: activePro.length,
      pro_identity_verified_count: verifiedCount,
      emp_passes_claimed: activeEmp.length,
      pro_redemptions: b.pro_redemptions.map((r) => ({
        redemption_id: r.redemption_id,
        email: r.email || `user-${r.user_id.slice(0, 8)}`,
        display_name: r.display_name || '',
        redeemed_at: r.redeemed_at,
        expires_at: r.expires_at || r.sponsored_until,
        status: r.status,
        id_verified: Boolean(r.id_verified || r.identity_verified),
        revoked_at: r.revoked_at,
        revoked_reason: r.revoked_reason,
      })),
      employer_redemptions: b.employer_redemptions.map((r) => ({
        redemption_id: r.redemption_id,
        org_name: r.org_name || r.official_domain || 'Regional Employer',
        official_domain: r.official_domain || '',
        contact_email: r.contact_email || '',
        redeemed_at: r.redeemed_at,
        status: r.status,
        revoked_at: r.revoked_at,
        revoked_reason: r.revoked_reason,
      })),
    }
  })

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle()
  const isPartnerOnly =
    blocks.length > 0 && profile?.role !== 'employer' && profile?.role !== 'candidate'

  return (
    <div className="min-h-screen bg-[#020617] text-white px-4 py-10 sm:px-6">
      <PartnerDashboardClient
        blocks={safeBlocks}
        userEmail={user.email || ''}
        isPartnerOnly={isPartnerOnly}
        isQaBypassViewer={isQaBypassViewer}
      />
    </div>
  )
}
