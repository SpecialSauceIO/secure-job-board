'use server'

import crypto from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { resolveActiveEmployerTalentShieldTarget } from '@/lib/inbound-shield'
import {
  AtsIntakeMode,
  ChannelAttributionEvent,
  ChannelAttributionOutcome,
  CustomReportingStudioConfig,
  getDefaultReportingStudioConfig,
  normalizeChannelTag,
  sanitizeReportingStudioConfig,
  upsertReportingStudioConfigInOrgDescription,
} from '@/lib/ats-channel-attribution'

const MAX_JOB_CHANNEL_EVENTS = 150

/**
 * Appends a bounded channel attribution telemetry event into jobs.structured_requirements[_ss_job_meta].channel_events.
 * Uses only existing verified JSONB columns so production requires zero unmigrated SQL tables.
 */
export async function appendJobChannelAttributionEvent(params: {
  jobId: string
  channelSource?: string | null
  outcome: ChannelAttributionOutcome
  intakeMode?: AtsIntakeMode
}): Promise<{ ok: boolean }> {
  const jobId = String(params.jobId || '').trim()
  if (!jobId) return { ok: false }

  const adminDb = getOpsServiceClient()
  if (!adminDb) return { ok: false }

  try {
    const { data: job } = await adminDb
      .from('jobs')
      .select('id, structured_requirements')
      .eq('id', jobId)
      .maybeSingle()

    if (!job?.id) return { ok: false }

    const reqs = Array.isArray(job.structured_requirements) ? job.structured_requirements : []
    const existingMeta =
      reqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
    const filtered = reqs.filter(
      (r: any) => !(r && typeof r === 'object' && r._ss_job_meta === true)
    )

    const existingEvents = Array.isArray(existingMeta.channel_events)
      ? existingMeta.channel_events
      : []

    const event: ChannelAttributionEvent = {
      id: `evt_${crypto.randomBytes(6).toString('hex')}`,
      ts: new Date().toISOString(),
      roleId: jobId,
      channelSource: normalizeChannelTag(params.channelSource),
      outcome: params.outcome,
      intakeMode: params.intakeMode || 'sponsored_id_check',
    }

    const nextEvents = [...existingEvents, event].slice(-MAX_JOB_CHANNEL_EVENTS)

    await adminDb
      .from('jobs')
      .update({
        structured_requirements: [
          ...filtered,
          {
            ...existingMeta,
            _ss_job_meta: true,
            channel_events: nextEvents,
          },
        ],
      })
      .eq('id', jobId)

    return { ok: true }
  } catch {
    return { ok: false }
  }
}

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
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'No employer organization found for your account.' as const }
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
