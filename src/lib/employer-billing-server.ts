import Stripe from 'stripe'
import {
  buildClosedRoleRequirements,
  computeRoleCloseReserveRollback,
  extractRoleCycleBillingMeta,
  getOrgUnallocatedBridgeReserve,
  upsertBridgeReserveTag,
} from '@/lib/employer-billing'

export async function haltActiveRoleAutoRenewal(params: {
  adminDb: any
  organizationId: string
  jobId: string
}): Promise<{
  ok: boolean
  stripeCancelRequested: boolean
  stripeSubscriptionId: string | null
  closedAt: string
  returnedToReserveChecks: number
  newReserveBalance: number | null
}> {
  const nowIso = new Date().toISOString()
  const { data: jobRow } = await params.adminDb
    .from('jobs')
    .select('id, structured_requirements')
    .eq('id', params.jobId)
    .eq('organization_id', params.organizationId)
    .maybeSingle()

  if (!jobRow) {
    return {
      ok: false,
      stripeCancelRequested: false,
      stripeSubscriptionId: null,
      closedAt: nowIso,
      returnedToReserveChecks: 0,
      newReserveBalance: null,
    }
  }

  const cycleMeta = extractRoleCycleBillingMeta(jobRow.structured_requirements)
  let stripeCancelRequested = false

  if (
    cycleMeta.active_role_stripe_subscription_id &&
    cycleMeta.active_role_stripe_subscription_id.startsWith('sub_')
  ) {
    const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim()
    if (stripeKey && stripeKey !== 'sk_test_build_placeholder') {
      try {
        const stripe = new Stripe(stripeKey, {
          apiVersion: '2026-09-30.endive' as any,
          timeout: 12000,
        })
        const { data: orgSubRow } = await params.adminDb
          .from('organizations')
          .select('stripe_subscription_id')
          .eq('id', params.organizationId)
          .maybeSingle()

        const orgBaseSubId = String(orgSubRow?.stripe_subscription_id || '').trim()
        const isSharedWithOrgWorkspace =
          Boolean(orgBaseSubId) &&
          orgBaseSubId === cycleMeta.active_role_stripe_subscription_id

        const sub = await stripe.subscriptions.retrieve(
          cycleMeta.active_role_stripe_subscription_id,
          { expand: ['items.data.price.product'] }
        )
        const items = Array.isArray(sub?.items?.data) ? sub.items.data : []

        if (isSharedWithOrgWorkspace || items.length > 1) {
          // Combined Workspace ($99/mo) + First Active Role (+$149) subscription:
          // Remove ONLY the $149 Active Open Role item so the $99/mo Employer Workspace stays active.
          const activeRoleEnvPriceId = (process.env.STRIPE_PRICE_ACTIVE_ROLE_149 || '').trim()
          const roleItem = items.find((item: any) => {
            const priceId = String(item?.price?.id || '').trim()
            const unitAmount = Number(item?.price?.unit_amount || 0)
            const prodName =
              typeof item?.price?.product === 'object' && item?.price?.product
                ? String((item.price.product as any).name || '').toLowerCase()
                : ''
            return (
              (activeRoleEnvPriceId && priceId === activeRoleEnvPriceId) ||
              unitAmount === 14900 ||
              prodName.includes('active open role')
            )
          })
          if (roleItem?.id) {
            await stripe.subscriptionItems.del(roleItem.id, {
              proration_behavior: 'none',
            })
            stripeCancelRequested = true
          }
        } else {
          // Standalone Active Open Role subscription: safe to halt renewal at period end.
          await stripe.subscriptions.update(
            cycleMeta.active_role_stripe_subscription_id,
            { cancel_at_period_end: true }
          )
          stripeCancelRequested = true
        }
      } catch (err) {
        console.error(
          '[haltActiveRoleAutoRenewal] Stripe role-halt warning:',
          err
        )
      }
    }
  }

  // Idempotent automatic rollback of unused paid Bridge Pack checks assigned to this role
  const rollback = computeRoleCloseReserveRollback(jobRow)
  let newReserveBalance: number | null = null

  if (!rollback.alreadyReconciled && rollback.unusedPaidToReturn > 0) {
    const { data: orgRow } = await params.adminDb
      .from('organizations')
      .select('id, description, sponsored_verifications_rollover_balance')
      .eq('id', params.organizationId)
      .maybeSingle()

    if (orgRow) {
      const prevReserve = getOrgUnallocatedBridgeReserve(orgRow)
      const nextReserve = prevReserve + rollback.unusedPaidToReturn
      const nextDesc = upsertBridgeReserveTag(orgRow.description, nextReserve)
      await params.adminDb
        .from('organizations')
        .update({
          description: nextDesc,
          sponsored_verifications_rollover_balance: nextReserve,
        })
        .eq('id', params.organizationId)
      newReserveBalance = nextReserve
    }
  }

  const nextReqs = buildClosedRoleRequirements(
    jobRow.structured_requirements,
    nowIso,
    {
      nextAssignedPackChecks: rollback.nextAssignedPackChecks,
      returnedToReserveChecks: rollback.unusedPaidToReturn,
    }
  )

  await params.adminDb
    .from('jobs')
    .update({
      is_active: false,
      structured_requirements: nextReqs,
    })
    .eq('id', params.jobId)
    .eq('organization_id', params.organizationId)

  return {
    ok: true,
    stripeCancelRequested,
    stripeSubscriptionId: cycleMeta.active_role_stripe_subscription_id,
    closedAt: nowIso,
    returnedToReserveChecks: rollback.unusedPaidToReturn,
    newReserveBalance,
  }
}
