'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { resolveActiveEmployerTalentShieldTarget } from '@/lib/inbound-shield'
import { appendJobChannelAttributionEvent } from '@/lib/server/internal-ats-helpers'
import {
  CustomReportingStudioConfig,
  getDefaultReportingStudioConfig,
  sanitizeReportingStudioConfig,
  upsertReportingStudioConfigInOrgDescription,
} from '@/lib/ats-channel-attribution'
import { resolveEmployerSeatAccess } from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'

/**
 * Public front-door action invoked when a Professional opens a front-door apply link
 * or hits a Pre-ID Logistics gate block (consumes 0 sponsored Stripe ID checks).
 */
export async function recordFrontDoorChannelEventAction(params: {
  token: string
  channelSource?: string | null
  outcome: 'intake_click' | 'gate_blocked_logistics'
}): Promise<{ ok: boolean }> {
  const token = String(params.token || '').trim()
  if (!token || !token.startsWith('ss_inv_')) return { ok: false }

  const resolved = await resolveActiveEmployerTalentShieldTarget(token).catch(() => null)
  if (!resolved?.active || !resolved.jobId) return { ok: false }

  return appendJobChannelAttributionEvent({
    jobId: resolved.jobId,
    channelSource: params.channelSource,
    outcome: params.outcome,
    intakeMode: 'sponsored_id_check',
  })
}

async function getAuthenticatedEmployerOrgForReporting() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in first.' as const }

  const adminDb = getOpsServiceClient()
  if (!adminDb) return { error: 'Service client unavailable.' as const }

  const { data: member } = await adminDb
    .from('organization_members')
    .select('organization_id, role, organizations:organization_id (description)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'No employer organization found for your account.' as const }
  }

  const orgObj: any = Array.isArray((member as any).organizations)
    ? (member as any).organizations[0]
    : (member as any).organizations
  const policyVault = await readEmployerRbacPolicyVault(String(member.organization_id))
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any).role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: orgObj?.description,
    policyVault,
  })
  if (!seatAccess.capabilities.canViewReportingStudio) {
    return {
      error: 'Forbidden: Your seat does not have permission to modify Reporting Studio settings.' as const,
    }
  }

  return { adminDb, user, organizationId: String(member.organization_id) }
}

/**
 * Persists Custom Reporting Studio card visibility & pinned custom cards per organization
 * inside verified organizations.description ([REPORT_STUDIO_CFG:...]).
 */
export async function saveReportingStudioConfigAction(
  config: CustomReportingStudioConfig
): Promise<{ ok: boolean; config?: CustomReportingStudioConfig; error?: string }> {
  const ctx = await getAuthenticatedEmployerOrgForReporting()
  if ('error' in ctx) return { ok: false, error: ctx.error }

  const { adminDb, organizationId } = ctx
  const clean = sanitizeReportingStudioConfig(config)

  const { data: org, error: readErr } = await adminDb
    .from('organizations')
    .select('id, description')
    .eq('id', organizationId)
    .single()

  if (readErr || !org) {
    return { ok: false, error: 'Organization record not found.' }
  }

  const nextDesc = upsertReportingStudioConfigInOrgDescription(org.description, clean)
  const { error: updErr } = await adminDb
    .from('organizations')
    .update({ description: nextDesc })
    .eq('id', organizationId)

  if (updErr) {
    return { ok: false, error: updErr.message || 'Could not save dashboard layout.' }
  }

  revalidatePath('/dashboard/employer/reporting')
  revalidatePath('/dashboard')
  return { ok: true, config: clean }
}

export async function resetReportingStudioConfigAction(): Promise<{
  ok: boolean
  config?: CustomReportingStudioConfig
  error?: string
}> {
  return saveReportingStudioConfigAction(getDefaultReportingStudioConfig())
}
