'use server'

import crypto from 'node:crypto'
import { unstable_noStore as noStore } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import {
  mutateEmployerWorkspaceTemplatesVault,
  readEmployerWorkspaceTemplatesVault,
  type PreIdLogisticsTemplateRecord,
  type ScorecardCriterionDef,
  type ScorecardTemplateRecord,
} from '@/lib/employer-workspace-templates-vault'
import type { PreIdLogisticsGate } from '@/lib/employer-ats'
import {
  resolveEmployerSeatAccess,
  type EmployerSeatCapabilities,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'

async function getAuthenticatedEmployerTemplateContext(): Promise<
  | { error: string }
  | {
      organizationId: string
      capabilities: EmployerSeatCapabilities
      actorLabel: string
    }
> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle()
  if (profile?.role !== 'employer') {
    return { error: 'Employer access required.' }
  }

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role, organizations:organization_id (id, description)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()

  if (!member?.organization_id) {
    return { error: 'Organization profile required.' }
  }

  const org: any = Array.isArray((member as any).organizations)
    ? (member as any).organizations[0]
    : (member as any).organizations

  const organizationId = String(member.organization_id)
  const policyVault = await readEmployerRbacPolicyVault(organizationId)
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (member as any).role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: org?.description,
    policyVault,
  })

  const actorLabel = String(profile?.full_name || user.email || 'Hiring Team')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 80)

  return {
    organizationId,
    capabilities: seatAccess.capabilities,
    actorLabel,
  }
}

export async function getEmployerWorkspaceTemplatesAction(): Promise<{
  ok: boolean
  scorecardTemplates: ScorecardTemplateRecord[]
  logisticsTemplates: PreIdLogisticsTemplateRecord[]
  canManageRoleTemplates: boolean
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) {
    return {
      ok: false,
      scorecardTemplates: [],
      logisticsTemplates: [],
      canManageRoleTemplates: false,
      error: ctx.error,
    }
  }

  const vault = await readEmployerWorkspaceTemplatesVault(ctx.organizationId)
  return {
    ok: true,
    scorecardTemplates: vault.scorecardTemplates,
    logisticsTemplates: vault.logisticsTemplates,
    canManageRoleTemplates: ctx.capabilities.canManageRolesAndTemplates,
  }
}

export async function saveScorecardTemplateAction(params: {
  id?: string | null
  name: string
  criteria: ScorecardCriterionDef[]
  setAsDefault?: boolean
}): Promise<{
  ok: boolean
  template?: ScorecardTemplateRecord
  templates?: ScorecardTemplateRecord[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.capabilities.canManageRolesAndTemplates) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to save org-shared workspace templates.',
    }
  }

  const cleanName = String(params.name || '').replace(/[<>]/g, '').trim().slice(0, 80)
  if (!cleanName) return { ok: false, error: 'Please enter a template name.' }

  const cleanCriteria: ScorecardCriterionDef[] = (Array.isArray(params.criteria) ? params.criteria : [])
    .slice(0, 12)
    .map((c, idx) => ({
      id: String(c?.id || `crit_${idx + 1}`).trim().slice(0, 50) || `crit_${idx + 1}`,
      label: String(c?.label || '').replace(/[<>]/g, '').trim().slice(0, 60),
    }))
    .filter((c) => c.label.length > 0)

  if (cleanCriteria.length === 0) {
    return { ok: false, error: 'Add at least 1 criterion before saving a template.' }
  }

  const nowIso = new Date().toISOString()
  const targetId = String(params.id || '').trim() || `sct_${crypto.randomBytes(5).toString('hex')}`
  let savedRecord: ScorecardTemplateRecord | undefined

  const updated = await mutateEmployerWorkspaceTemplatesVault(
    ctx.organizationId,
    'scorecard',
    (vault) => {
      const existing = vault.scorecardTemplates.find((t) => t.id === targetId)
      const shouldBeDefault =
        params.setAsDefault === true
          ? true
          : params.setAsDefault === false
          ? false
          : Boolean(existing?.isDefault)

      const record: ScorecardTemplateRecord = {
        id: targetId,
        name: cleanName,
        criteria: cleanCriteria,
        isDefault: shouldBeDefault,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: ctx.actorLabel,
      }
      savedRecord = record

      const others = vault.scorecardTemplates
        .filter((t) => t.id !== targetId)
        .map((t) => (shouldBeDefault ? { ...t, isDefault: false } : t))

      return {
        ...vault,
        scorecardTemplates: [record, ...others],
      }
    }
  )

  return {
    ok: true,
    template: savedRecord,
    templates: updated.scorecardTemplates,
  }
}

export async function setDefaultScorecardTemplateAction(params: {
  templateId: string | null
}): Promise<{
  ok: boolean
  templates?: ScorecardTemplateRecord[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.capabilities.canManageRolesAndTemplates) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to update workspace defaults.',
    }
  }

  const targetId = params.templateId ? String(params.templateId).trim() : null
  const updated = await mutateEmployerWorkspaceTemplatesVault(
    ctx.organizationId,
    'scorecard',
    (vault) => ({
      ...vault,
      scorecardTemplates: vault.scorecardTemplates.map((t) => ({
        ...t,
        isDefault: Boolean(targetId && t.id === targetId),
      })),
    })
  )

  return { ok: true, templates: updated.scorecardTemplates }
}

export async function deleteScorecardTemplateAction(params: {
  templateId: string
}): Promise<{
  ok: boolean
  templates?: ScorecardTemplateRecord[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.capabilities.canManageRolesAndTemplates) {
    return {
      ok: false,
      error: 'Forbidden: Your seat does not have permission to delete workspace templates.',
    }
  }

  const targetId = String(params.templateId || '').trim()
  if (!targetId) return { ok: false, error: 'Missing template ID.' }

  const updated = await mutateEmployerWorkspaceTemplatesVault(
    ctx.organizationId,
    'scorecard',
    (vault) => ({
      ...vault,
      scorecardTemplates: vault.scorecardTemplates.filter((t) => t.id !== targetId),
    })
  )

  return { ok: true, templates: updated.scorecardTemplates }
}

export async function saveLogisticsTemplateAction(params: {
  id?: string | null
  name: string
  checks: PreIdLogisticsGate[]
  setAsDefault?: boolean
}): Promise<{
  ok: boolean
  template?: PreIdLogisticsTemplateRecord
  templates?: PreIdLogisticsTemplateRecord[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.capabilities.canManageRolesAndTemplates) {
    return { ok: false, error: 'Forbidden: Only seats with Role & Template permissions can save logistics templates.' }
  }

  const cleanName = String(params.name || '').replace(/[<>]/g, '').trim().slice(0, 80)
  if (!cleanName) return { ok: false, error: 'Please enter a template name.' }

  const cleanChecks: PreIdLogisticsGate[] = (Array.isArray(params.checks) ? params.checks : [])
    .slice(0, 4)
    .map((g, idx) => ({
      id: String(g?.id || `gate_${idx + 1}`).trim().slice(0, 40) || `gate_${idx + 1}`,
      label: String(g?.label || '').replace(/[<>]/g, '').trim().slice(0, 140),
      mode: (g?.mode === 'advisory' ? 'advisory' : 'hard_stop') as 'hard_stop' | 'advisory',
    }))
    .filter((g) => g.label.length > 0)

  const nowIso = new Date().toISOString()
  const targetId = String(params.id || '').trim() || `lgt_${crypto.randomBytes(5).toString('hex')}`
  let savedRecord: PreIdLogisticsTemplateRecord | undefined

  const updated = await mutateEmployerWorkspaceTemplatesVault(
    ctx.organizationId,
    'logistics',
    (vault) => {
      const existing = vault.logisticsTemplates.find((t) => t.id === targetId)
      const shouldBeDefault =
        params.setAsDefault === true
          ? true
          : params.setAsDefault === false
          ? false
          : Boolean(existing?.isDefault)

      const record: PreIdLogisticsTemplateRecord = {
        id: targetId,
        name: cleanName,
        checks: cleanChecks,
        isDefault: shouldBeDefault,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: ctx.actorLabel,
      }
      savedRecord = record

      const others = vault.logisticsTemplates
        .filter((t) => t.id !== targetId)
        .map((t) => (shouldBeDefault ? { ...t, isDefault: false } : t))

      return {
        ...vault,
        logisticsTemplates: [record, ...others],
      }
    }
  )

  return {
    ok: true,
    template: savedRecord,
    templates: updated.logisticsTemplates,
  }
}

export async function setDefaultLogisticsTemplateAction(params: {
  templateId: string | null
}): Promise<{
  ok: boolean
  templates?: PreIdLogisticsTemplateRecord[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.capabilities.canManageRolesAndTemplates) {
    return { ok: false, error: 'Forbidden: Only seats with Role & Template permissions can update workspace defaults.' }
  }

  const targetId = params.templateId ? String(params.templateId).trim() : null
  const updated = await mutateEmployerWorkspaceTemplatesVault(
    ctx.organizationId,
    'logistics',
    (vault) => ({
      ...vault,
      logisticsTemplates: vault.logisticsTemplates.map((t) => ({
        ...t,
        isDefault: Boolean(targetId && t.id === targetId),
      })),
    })
  )

  return { ok: true, templates: updated.logisticsTemplates }
}

export async function deleteLogisticsTemplateAction(params: {
  templateId: string
}): Promise<{
  ok: boolean
  templates?: PreIdLogisticsTemplateRecord[]
  error?: string
}> {
  noStore()
  const ctx = await getAuthenticatedEmployerTemplateContext()
  if ('error' in ctx) return { ok: false, error: ctx.error }
  if (!ctx.capabilities.canManageRolesAndTemplates) {
    return { ok: false, error: 'Forbidden: Only seats with Role & Template permissions can delete logistics templates.' }
  }

  const targetId = String(params.templateId || '').trim()
  if (!targetId) return { ok: false, error: 'Missing template ID.' }

  const updated = await mutateEmployerWorkspaceTemplatesVault(
    ctx.organizationId,
    'logistics',
    (vault) => ({
      ...vault,
      logisticsTemplates: vault.logisticsTemplates.filter((t) => t.id !== targetId),
    })
  )

  return { ok: true, templates: updated.logisticsTemplates }
}
