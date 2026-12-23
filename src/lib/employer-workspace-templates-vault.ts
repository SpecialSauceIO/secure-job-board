/**
 * Organization-Scoped Workspace Templates Vault (Scorecard & Pre-ID Logistics Templates).
 *
 * Security & Storage Pattern:
 * - Stored in private Supabase Storage (`resumes/_isolated_employer_templates/<orgId>/workspace_templates_v1.json`)
 * - Encrypted at rest with AES-256-GCM derived from SUPABASE_SERVICE_ROLE_KEY.
 * - Accessed ONLY from Server Actions after verifying `organization_members` membership.
 * - Shared across all seats in the Employer's organization.
 */

import crypto from 'crypto'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'
import type { PreIdLogisticsGate } from '@/lib/employer-ats'

const TEMPLATES_BUCKET = 'resumes'
const TEMPLATES_ROOT_DIR = '_isolated_employer_templates'
const MAX_TEMPLATES_PER_KIND = 30

export interface ScorecardCriterionDef {
  id: string
  label: string
}

export const DEFAULT_SCORECARD_CRITERIA: ScorecardCriterionDef[] = [
  { id: 'role_skill_match', label: 'Role Skill Match' },
  { id: 'problem_solving', label: 'Problem Solving' },
  { id: 'communication', label: 'Communication' },
  { id: 'team_pace_fit', label: 'Team & Pace Fit' },
]

export interface ScorecardTemplateRecord {
  id: string
  name: string
  criteria: ScorecardCriterionDef[]
  isDefault: boolean
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface PreIdLogisticsTemplateRecord {
  id: string
  name: string
  checks: PreIdLogisticsGate[]
  isDefault: boolean
  createdAt: string
  updatedAt: string
  updatedBy?: string
}

export interface EmployerWorkspaceTemplatesVault {
  version: 1
  organization_id: string
  updated_at: string
  scorecardTemplates: ScorecardTemplateRecord[]
  logisticsTemplates: PreIdLogisticsTemplateRecord[]
}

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
    .update(`specialsauce-employer-templates-v1:${secret}`)
    .digest()
}

function getVaultPath(organizationId: string): string {
  const safeOrg = String(organizationId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
  return `${TEMPLATES_ROOT_DIR}/${safeOrg}/workspace_templates_v1.json`
}

function createEmptyVault(organizationId: string): EmployerWorkspaceTemplatesVault {
  return {
    version: 1,
    organization_id: organizationId,
    updated_at: new Date().toISOString(),
    scorecardTemplates: [],
    logisticsTemplates: [],
  }
}

function sanitizeScorecardTemplates(raw: unknown): ScorecardTemplateRecord[] {
  if (!Array.isArray(raw)) return []
  const cleaned: ScorecardTemplateRecord[] = []
  let foundDefault = false
  for (const item of raw.slice(0, MAX_TEMPLATES_PER_KIND)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as any
    const id = String(rec.id || '').trim().slice(0, 64)
    const name = String(rec.name || '').replace(/[<>]/g, '').trim().slice(0, 80)
    const rawCriteria = Array.isArray(rec.criteria) ? rec.criteria : []
    const criteria: ScorecardCriterionDef[] = rawCriteria
      .slice(0, 12)
      .map((c: any, idx: number) => ({
        id: String(c?.id || `crit_${idx + 1}`).trim().slice(0, 50),
        label: String(c?.label || '').replace(/[<>]/g, '').trim().slice(0, 60),
      }))
      .filter((c: ScorecardCriterionDef) => c.label.length > 0)
    if (!id || !name || criteria.length === 0) continue
    const isDefault = Boolean(rec.isDefault) && !foundDefault
    if (isDefault) foundDefault = true
    cleaned.push({
      id,
      name,
      criteria,
      isDefault,
      createdAt: String(rec.createdAt || new Date().toISOString()),
      updatedAt: String(rec.updatedAt || new Date().toISOString()),
      updatedBy: rec.updatedBy ? String(rec.updatedBy).replace(/[<>]/g, '').trim().slice(0, 80) : undefined,
    })
  }
  return cleaned
}

function sanitizeLogisticsTemplates(raw: unknown): PreIdLogisticsTemplateRecord[] {
  if (!Array.isArray(raw)) return []
  const cleaned: PreIdLogisticsTemplateRecord[] = []
  let foundDefault = false
  for (const item of raw.slice(0, MAX_TEMPLATES_PER_KIND)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as any
    const id = String(rec.id || '').trim().slice(0, 64)
    const name = String(rec.name || '').replace(/[<>]/g, '').trim().slice(0, 80)
    const rawChecks = Array.isArray(rec.checks) ? rec.checks : []
    const checks: PreIdLogisticsGate[] = rawChecks
      .slice(0, 4)
      .map((g: any, idx: number) => ({
        id: String(g?.id || `gate_${idx + 1}`).trim().slice(0, 40),
        label: String(g?.label || '').replace(/[<>]/g, '').trim().slice(0, 140),
        mode: (g?.mode === 'advisory' ? 'advisory' : 'hard_stop') as 'hard_stop' | 'advisory',
      }))
      .filter((g: PreIdLogisticsGate) => g.label.length > 0)
    if (!id || !name) continue
    const isDefault = Boolean(rec.isDefault) && !foundDefault
    if (isDefault) foundDefault = true
    cleaned.push({
      id,
      name,
      checks,
      isDefault,
      createdAt: String(rec.createdAt || new Date().toISOString()),
      updatedAt: String(rec.updatedAt || new Date().toISOString()),
      updatedBy: rec.updatedBy ? String(rec.updatedBy).replace(/[<>]/g, '').trim().slice(0, 80) : undefined,
    })
  }
  return cleaned
}

function parseVaultBuffer(
  rawText: string,
  organizationId: string
): EmployerWorkspaceTemplatesVault {
  try {
    const parsed = JSON.parse(rawText)
    let data = parsed
    if (parsed && typeof parsed === 'object' && parsed.__enc === 'aes-256-gcm-v1') {
      const key = getVaultEncryptionKey()
      if (!key) return createEmptyVault(organizationId)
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
      return createEmptyVault(organizationId)
    }
    return {
      version: 1,
      organization_id: organizationId,
      updated_at: String(data.updated_at || new Date().toISOString()),
      scorecardTemplates: sanitizeScorecardTemplates(data.scorecardTemplates),
      logisticsTemplates: sanitizeLogisticsTemplates(data.logisticsTemplates),
    }
  } catch {
    return createEmptyVault(organizationId)
  }
}

function serializeVaultBuffer(vault: EmployerWorkspaceTemplatesVault): Buffer {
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

export async function readEmployerWorkspaceTemplatesVault(
  organizationId: string
): Promise<EmployerWorkspaceTemplatesVault> {
  const admin = getAdminClient()
  if (!admin || !organizationId) return createEmptyVault(organizationId)
  try {
    const { data, error } = await admin.storage
      .from(TEMPLATES_BUCKET)
      .download(getVaultPath(organizationId))
    if (error || !data) return createEmptyVault(organizationId)
    const rawText = await data.text()
    return parseVaultBuffer(rawText, organizationId)
  } catch {
    return createEmptyVault(organizationId)
  }
}

export async function mutateEmployerWorkspaceTemplatesVault(
  organizationId: string,
  section: 'scorecard' | 'logistics',
  mutator: (vault: EmployerWorkspaceTemplatesVault) => EmployerWorkspaceTemplatesVault
): Promise<EmployerWorkspaceTemplatesVault> {
  const admin = getAdminClient()
  const latest = await readEmployerWorkspaceTemplatesVault(organizationId)
  const mutated = mutator(latest)

  // Re-read before upload so concurrent edits to the other template section are never clobbered
  const fresh = await readEmployerWorkspaceTemplatesVault(organizationId)
  const finalVault: EmployerWorkspaceTemplatesVault = {
    version: 1,
    organization_id: organizationId,
    updated_at: new Date().toISOString(),
    scorecardTemplates:
      section === 'scorecard'
        ? sanitizeScorecardTemplates(mutated.scorecardTemplates)
        : fresh.scorecardTemplates,
    logisticsTemplates:
      section === 'logistics'
        ? sanitizeLogisticsTemplates(mutated.logisticsTemplates)
        : fresh.logisticsTemplates,
  }

  if (admin) {
    const buf = serializeVaultBuffer(finalVault)
    await admin.storage
      .from(TEMPLATES_BUCKET)
      .upload(getVaultPath(organizationId), buf, {
        contentType: 'application/json',
        upsert: true,
      })
  }

  return finalVault
}
