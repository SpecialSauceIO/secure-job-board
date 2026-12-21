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
        await stripe.subscriptions.update(
          cycleMeta.active_role_stripe_subscription_id,
          { cancel_at_period_end: true }
        )
        stripeCancelRequested = true
      } catch (err) {
        console.error(
          '[haltActiveRoleAutoRenewal] Stripe cancel_at_period_end warning:',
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
