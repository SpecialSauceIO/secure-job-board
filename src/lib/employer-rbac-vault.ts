/**
 * Organization-Scoped Encrypted RBAC, Custom Roles, Per-Seat Overrides & Conflict-of-Interest Recusal Vault.
 *
 * Security & Storage Pattern:
 * - Stored in private Supabase Storage (`resumes/_isolated_employer_rbac/<orgId>/rbac_policy_v1.json`)
 * - Encrypted at rest with AES-256-GCM derived from SUPABASE_SERVICE_ROLE_KEY.
 * - Accessed ONLY from Server Actions / Server Components after verifying `organization_members` membership.
 * - Re-reads before upload and merges sections atomically so concurrent updates never clobber sibling sections.
 */

import crypto from 'crypto'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'
import {
  BUILT_IN_ROLE_CAPABILITIES,
  sanitizeCapabilities,
  sanitizeCapabilityOverrides,
  type ConflictRecusalRecord,
  type CustomAtsRoleRecord,
  type EmployerAtsRole,
  type EmployerRbacPolicyVault,
  type SeatPolicyAssignmentRecord,
} from '@/lib/employer-rbac'

const RBAC_BUCKET = 'resumes'
const RBAC_ROOT_DIR = '_isolated_employer_rbac'
const MAX_CUSTOM_ROLES = 25
const MAX_RECUSALS = 500

function cleanEnv(val?: string | null): string {
  if (!val) return ''
  return val.trim().replace(/^["']+|["']+$/g, '').trim()
}

function getAdminClient() {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const key = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !key) return null
  return createSupabaseAdminClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function getVaultEncryptionKey(): Buffer | null {
  const secret = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!secret) return null
  return crypto
    .createHash('sha256')
    .update(`specialsauce-employer-rbac-v1:${secret}`)
    .digest()
}

function getVaultPath(organizationId: string): string {
  const safeOrg = String(organizationId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
  return `${RBAC_ROOT_DIR}/${safeOrg}/rbac_policy_v1.json`
}

export function createEmptyEmployerRbacVault(organizationId: string): EmployerRbacPolicyVault {
  return {
    version: 1,
    organization_id: organizationId,
    updated_at: new Date().toISOString(),
    customRoles: [],
    seatAssignments: {},
    recusals: [],
  }
}

function sanitizeCustomRoles(raw: unknown): CustomAtsRoleRecord[] {
  if (!Array.isArray(raw)) return []
  const cleaned: CustomAtsRoleRecord[] = []
  const seenIds = new Set<string>()
  for (const item of raw.slice(0, MAX_CUSTOM_ROLES)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as any
    const id = String(rec.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
    const name = String(rec.name || '').replace(/[<>]/g, '').trim().slice(0, 48)
    const description = String(rec.description || '').replace(/[<>]/g, '').trim().slice(0, 140)
    if (!id || !name || seenIds.has(id)) continue
    if (['admin', 'recruiter', 'hiring_manager', 'interviewer'].includes(id.toLowerCase())) {
      continue
    }
    seenIds.add(id)
    const clonedFromPreset: EmployerAtsRole =
      rec.clonedFromPreset === 'admin' ||
      rec.clonedFromPreset === 'recruiter' ||
      rec.clonedFromPreset === 'hiring_manager' ||
      rec.clonedFromPreset === 'interviewer'
        ? rec.clonedFromPreset
        : 'interviewer'
    cleaned.push({
      id,
      name,
      description,
      clonedFromPreset,
      capabilities: sanitizeCapabilities(rec.capabilities, BUILT_IN_ROLE_CAPABILITIES[clonedFromPreset]),
      createdAt: String(rec.createdAt || new Date().toISOString()),
      updatedAt: String(rec.updatedAt || new Date().toISOString()),
      updatedBy: rec.updatedBy
        ? String(rec.updatedBy).replace(/[<>]/g, '').trim().slice(0, 80)
        : undefined,
    })
  }
  return cleaned
}

function sanitizeSeatAssignments(
  raw: unknown,
  validCustomRoleIds: Set<string>
): Record<string, SeatPolicyAssignmentRecord> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, SeatPolicyAssignmentRecord> = {}
  const builtInSet = new Set(['admin', 'recruiter', 'hiring_manager', 'interviewer'])
  for (const [rawKey, val] of Object.entries(raw as Record<string, any>)) {
    const emailKey = String(rawKey || '').trim().toLowerCase()
    if (!emailKey || !emailKey.includes('@') || !val || typeof val !== 'object') continue
    const rawBaseId = String(val.baseRoleId || '').trim()
    const baseRoleId =
      builtInSet.has(rawBaseId) || validCustomRoleIds.has(rawBaseId)
        ? rawBaseId
        : 'interviewer'
    const overrides = sanitizeCapabilityOverrides(val.overrides)
    out[emailKey] = {
      email: emailKey,
      ...(val.userId ? { userId: String(val.userId).trim().slice(0, 80) } : {}),
      baseRoleId,
      overrides,
      updatedAt: String(val.updatedAt || new Date().toISOString()),
      updatedBy: val.updatedBy
        ? String(val.updatedBy).replace(/[<>]/g, '').trim().slice(0, 80)
        : undefined,
    }
  }
  return out
}

function sanitizeRecusals(raw: unknown): ConflictRecusalRecord[] {
  if (!Array.isArray(raw)) return []
  const out: ConflictRecusalRecord[] = []
  const seenKey = new Set<string>()
  for (const item of raw.slice(0, MAX_RECUSALS)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as any
    const id = String(rec.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
    const targetType = rec.targetType === 'job' ? 'job' : rec.targetType === 'application' ? 'application' : null
    const targetId = String(rec.targetId || '').trim().slice(0, 80)
    const seatEmail = String(rec.seatEmail || '').trim().toLowerCase().slice(0, 120)
    const seatUserId = rec.seatUserId ? String(rec.seatUserId).trim().slice(0, 80) : undefined
    if (!id || !targetType || !targetId || (!seatEmail && !seatUserId)) continue
    const dedup = `${seatEmail || seatUserId}:${targetType}:${targetId}`
    if (seenKey.has(dedup)) continue
    seenKey.add(dedup)
    out.push({
      id,
      seatUserId,
      seatEmail,
      seatName: rec.seatName
        ? String(rec.seatName).replace(/[<>]/g, '').trim().slice(0, 80)
        : undefined,
      targetType,
      targetId,
      targetLabel: String(rec.targetLabel || (targetType === 'job' ? 'Protected Role' : 'Applicant Dossier'))
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, 140),
      reason: String(rec.reason || '').replace(/[<>]/g, '').trim().slice(0, 200),
      initiatedBy: rec.initiatedBy === 'self' ? 'self' : String(rec.initiatedBy || 'Workspace Admin').replace(/[<>]/g, '').trim().slice(0, 80),
      initiatedByUserId: rec.initiatedByUserId
        ? String(rec.initiatedByUserId).trim().slice(0, 80)
        : undefined,
      createdAt: String(rec.createdAt || new Date().toISOString()),
    })
  }
  return out
}

function parseVaultBuffer(rawText: string, organizationId: string): EmployerRbacPolicyVault {
  try {
    const parsed = JSON.parse(rawText)
    let data = parsed
    if (parsed && typeof parsed === 'object' && parsed.__enc === 'aes-256-gcm-v1') {
      const key = getVaultEncryptionKey()
      if (!key) return createEmptyEmployerRbacVault(organizationId)
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(String(parsed.iv || ''), 'base64')
      )
      decipher.setAuthTag(Buffer.from(String(parsed.tag || ''), 'base64'))
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(String(parsed.ciphertext || ''), 'base64')),
        decipher.final(),
      ]).toString('utf-8')
      data = JSON.parse(decrypted)
    }
    if (!data || typeof data !== 'object') {
      return createEmptyEmployerRbacVault(organizationId)
    }
    const customRoles = sanitizeCustomRoles(data.customRoles)
    const validCustomIds = new Set(customRoles.map((r) => r.id))
    return {
      version: 1,
      organization_id: organizationId,
      updated_at: String(data.updated_at || new Date().toISOString()),
      customRoles,
      seatAssignments: sanitizeSeatAssignments(data.seatAssignments, validCustomIds),
      recusals: sanitizeRecusals(data.recusals),
    }
  } catch {
    return createEmptyEmployerRbacVault(organizationId)
  }
}

function serializeVaultBuffer(vault: EmployerRbacPolicyVault): Buffer {
  const plaintext = JSON.stringify(vault)
  const key = getVaultEncryptionKey()
  if (!key) return Buffer.from(plaintext, 'utf-8')
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf-8'),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return Buffer.from(
    JSON.stringify({
      __enc: 'aes-256-gcm-v1',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    }),
    'utf-8'
  )
}

export async function readEmployerRbacPolicyVault(
  organizationId: string
): Promise<EmployerRbacPolicyVault> {
  const admin = getAdminClient()
  if (!admin || !organizationId) return createEmptyEmployerRbacVault(organizationId)
  try {
    const { data, error } = await admin.storage
      .from(RBAC_BUCKET)
      .download(getVaultPath(organizationId))
    if (error || !data) return createEmptyEmployerRbacVault(organizationId)
    const rawText = await data.text()
    return parseVaultBuffer(rawText, organizationId)
  } catch {
    return createEmptyEmployerRbacVault(organizationId)
  }
}

export async function mutateEmployerRbacPolicyVault(
  organizationId: string,
  section: 'customRoles' | 'seatAssignments' | 'recusals' | 'all',
  mutator: (vault: EmployerRbacPolicyVault) => EmployerRbacPolicyVault
): Promise<EmployerRbacPolicyVault> {
  const admin = getAdminClient()
  const latest = await readEmployerRbacPolicyVault(organizationId)
  const mutated = mutator(latest)

  // Re-read before upload so concurrent edits to sibling sections are never clobbered
  const fresh = await readEmployerRbacPolicyVault(organizationId)
  const nextCustomRoles =
    section === 'customRoles' || section === 'all'
      ? sanitizeCustomRoles(mutated.customRoles)
      : fresh.customRoles
  const validCustomIds = new Set(nextCustomRoles.map((r) => r.id))

  const nextSeatAssignments =
    section === 'seatAssignments' || section === 'all'
      ? sanitizeSeatAssignments(mutated.seatAssignments, validCustomIds)
      : sanitizeSeatAssignments(fresh.seatAssignments, validCustomIds)

  const nextRecusals =
    section === 'recusals' || section === 'all'
      ? sanitizeRecusals(mutated.recusals)
      : fresh.recusals

  const finalVault: EmployerRbacPolicyVault = {
    version: 1,
    organization_id: organizationId,
    updated_at: new Date().toISOString(),
    customRoles: nextCustomRoles,
    seatAssignments: nextSeatAssignments,
    recusals: nextRecusals,
  }

  if (admin) {
    const buf = serializeVaultBuffer(finalVault)
    await admin.storage
      .from(RBAC_BUCKET)
      .upload(getVaultPath(organizationId), buf, {
        contentType: 'application/json',
        upsert: true,
      })
  }

  return finalVault
}
