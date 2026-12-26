import crypto from 'node:crypto'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  extractProfessionalBridgeMeta,
  mergeProfessionalBridgeMeta,
} from '@/lib/inbound-shield'
import {
  type AtsIntakeMode,
  type ChannelAttributionEvent,
  type ChannelAttributionOutcome,
  normalizeChannelTag,
} from '@/lib/ats-channel-attribution'

const MAX_JOB_CHANNEL_EVENTS = 150

/**
 * Internal server-only helper (NOT a Next.js Server Action).
 * Appends a bounded channel attribution telemetry event into
 * jobs.structured_requirements[_ss_job_meta].channel_events.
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
 * Internal server-only helper (NOT a Next.js Server Action).
 * Releases active employer-sponsored exclusivity windows when an employer
 * closes a role or passes on sponsored applicants.
 */
export async function releaseSponsorExclusivityForCandidates(params: {
  organizationId: string
  candidateIds: string[]
}): Promise<{ releasedCount: number }> {
  const cleanOrgId = String(params.organizationId || '').trim()
  const uniqueIds = Array.from(
    new Set((params.candidateIds || []).map((id) => String(id || '').trim()).filter(Boolean))
  )
  if (!cleanOrgId || uniqueIds.length === 0) return { releasedCount: 0 }

  const db = getOpsServiceClient()
  if (!db) return { releasedCount: 0 }

  let releasedCount = 0
  try {
    const { data: rows } = await db
      .from('profiles')
      .select('id, structured_skills')
      .in('id', uniqueIds)

    for (const row of rows || []) {
      const proMeta = extractProfessionalBridgeMeta(row.structured_skills)
      if (proMeta.exclusivity_org_id !== cleanOrgId) continue
      const discMs = proMeta.discoverable_after
        ? new Date(proMeta.discoverable_after).getTime()
        : 0
      if (!Number.isFinite(discMs) || discMs <= Date.now()) continue

      const nextSkills = mergeProfessionalBridgeMeta(row.structured_skills, {
        exclusivity_org_id: null,
        discoverable_after: null,
      })
      const { error } = await db
        .from('profiles')
        .update({ structured_skills: nextSkills })
        .eq('id', row.id)
      if (!error) releasedCount++
    }
  } catch (err) {
    console.warn('Early exclusivity release warning:', err)
  }

  return { releasedCount }
}
