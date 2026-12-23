/**
 * Strictly Employer-Isolated Internal Hiring Team Chat Vault.
 *
 * Security Firewall:
 * - Stored in private Supabase Storage (`resumes/_isolated_employer_team_chat/<orgId>/team_chat_v1.json`)
 * - Encrypted at rest with AES-256-GCM derived from SUPABASE_SERVICE_ROLE_KEY.
 * - NEVER touches `public.applications.match_data` or `public.organizations.description`.
 * - Accessed ONLY from Server Actions using the service-role client after verifying
 *   `organization_members` membership for the authenticated Employer seat.
 * - Professionals have ZERO read or write path to this vault.
 */

import crypto from 'crypto'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'

const TEAM_CHAT_BUCKET = 'resumes'
const TEAM_CHAT_ROOT_DIR = '_isolated_employer_team_chat'
const MAX_MESSAGES_PER_THREAD = 200

export type InternalTeamThreadKind = 'general' | 'huddle' | 'dm'

export interface InternalTeamMessage {
  id: string
  sender_user_id: string
  sender_name: string
  sender_role_label: string
  text: string
  created_at: string
}

export interface InternalTeamThreadRecord {
  thread_key: string
  kind: InternalTeamThreadKind
  title: string
  subtitle?: string | null
  application_id?: string | null
  applicant_name?: string | null
  role_title?: string | null
  participant_user_ids?: string[]
  messages: InternalTeamMessage[]
  last_message_at: string
  last_read_at: Record<string, string>
  last_email_notified_at: Record<string, string>
}

export interface EmployerTeamChatVault {
  version: 1
  organization_id: string
  updated_at: string
  threads: Record<string, InternalTeamThreadRecord>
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
    .update(`specialsauce-employer-team-chat-v1:${secret}`)
    .digest()
}

function getVaultPath(organizationId: string): string {
  const safeOrg = String(organizationId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
  return `${TEAM_CHAT_ROOT_DIR}/${safeOrg}/team_chat_v1.json`
}

function createEmptyVault(organizationId: string): EmployerTeamChatVault {
  const nowIso = new Date().toISOString()
  return {
    version: 1,
    organization_id: organizationId,
    updated_at: nowIso,
    threads: {
      general: {
        thread_key: 'general',
        kind: 'general',
        title: '#general',
        subtitle: 'Workspace-wide hiring team room',
        messages: [],
        last_message_at: nowIso,
        last_read_at: {},
        last_email_notified_at: {},
      },
    },
  }
}

function parseVaultBuffer(rawText: string, organizationId: string): EmployerTeamChatVault {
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

    if (!data || typeof data !== 'object' || typeof data.threads !== 'object') {
      return createEmptyVault(organizationId)
    }

    const base = createEmptyVault(organizationId)
    return {
      version: 1,
      organization_id: organizationId,
      updated_at: String(data.updated_at || base.updated_at),
      threads: {
        general: base.threads.general,
        ...data.threads,
      },
    }
  } catch {
    return createEmptyVault(organizationId)
  }
}

function serializeVaultBuffer(vault: EmployerTeamChatVault): Buffer {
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

function mergeIsoMap(
  a?: Record<string, string>,
  b?: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = { ...(a || {}) }
  for (const [uid, iso] of Object.entries(b || {})) {
    if (!iso) continue
    const prev = out[uid]
    if (!prev || new Date(iso).getTime() > new Date(prev).getTime()) {
      out[uid] = iso
    }
  }
  return out
}

function unionMergeMessages(
  existing: InternalTeamMessage[],
  incoming: InternalTeamMessage[]
): InternalTeamMessage[] {
  const byId = new Map<string, InternalTeamMessage>()
  for (const m of existing || []) {
    if (m?.id) byId.set(m.id, m)
  }
  for (const m of incoming || []) {
    if (m?.id) byId.set(m.id, m)
  }
  const merged = Array.from(byId.values()).sort(
    (a, b) =>
      new Date(a.created_at || 0).getTime() -
      new Date(b.created_at || 0).getTime()
  )
  return merged.length > MAX_MESSAGES_PER_THREAD
    ? merged.slice(merged.length - MAX_MESSAGES_PER_THREAD)
    : merged
}

export async function readEmployerTeamChatVault(
  organizationId: string
): Promise<EmployerTeamChatVault> {
  const admin = getAdminClient()
  if (!admin || !organizationId) return createEmptyVault(organizationId)
  try {
    const { data, error } = await admin.storage
      .from(TEAM_CHAT_BUCKET)
      .download(getVaultPath(organizationId))
    if (error || !data) return createEmptyVault(organizationId)
    const rawText = await data.text()
    return parseVaultBuffer(rawText, organizationId)
  } catch {
    return createEmptyVault(organizationId)
  }
}

export async function mutateEmployerTeamChatVault(
  organizationId: string,
  mutator: (vault: EmployerTeamChatVault) => EmployerTeamChatVault
): Promise<EmployerTeamChatVault> {
  const admin = getAdminClient()
  const current = await readEmployerTeamChatVault(organizationId)
  const mutated = mutator(current)

  // Re-read & union-merge before upload to prevent concurrent teammate clobbering
  const latest = await readEmployerTeamChatVault(organizationId)
  const mergedThreads: Record<string, InternalTeamThreadRecord> = {
    ...latest.threads,
  }

  for (const [key, nextThread] of Object.entries(mutated.threads || {})) {
    const prevThread = latest.threads[key]
    if (!prevThread) {
      mergedThreads[key] = {
        ...nextThread,
        messages: unionMergeMessages([], nextThread.messages),
      }
    } else {
      const mergedMsgs = unionMergeMessages(
        prevThread.messages,
        nextThread.messages
      )
      const newestMsgIso =
        mergedMsgs.length > 0
          ? mergedMsgs[mergedMsgs.length - 1].created_at
          : null
      const latestActivity = [
        prevThread.last_message_at,
        nextThread.last_message_at,
        newestMsgIso,
      ]
        .filter(Boolean)
        .sort(
          (a, b) =>
            new Date(String(b)).getTime() - new Date(String(a)).getTime()
        )[0]

      mergedThreads[key] = {
        ...prevThread,
        ...nextThread,
        messages: mergedMsgs,
        last_message_at: String(latestActivity || new Date().toISOString()),
        last_read_at: mergeIsoMap(
          prevThread.last_read_at,
          nextThread.last_read_at
        ),
        last_email_notified_at: mergeIsoMap(
          prevThread.last_email_notified_at,
          nextThread.last_email_notified_at
        ),
      }
    }
  }

  const finalVault: EmployerTeamChatVault = {
    version: 1,
    organization_id: organizationId,
    updated_at: new Date().toISOString(),
    threads: mergedThreads,
  }

  if (admin) {
    const buf = serializeVaultBuffer(finalVault)
    await admin.storage
      .from(TEAM_CHAT_BUCKET)
      .upload(getVaultPath(organizationId), buf, {
        contentType: 'application/json',
        upsert: true,
      })
  }

  return finalVault
}

export function buildDmThreadKey(userIdA: string, userIdB: string): string {
  const sorted = [String(userIdA).trim(), String(userIdB).trim()].sort()
  return `dm:${sorted[0]}_${sorted[1]}`
}

export function parseDmParticipantIds(threadKey: string): string[] | null {
  if (!threadKey.startsWith('dm:')) return null
  const parts = threadKey.slice(3).split('_').filter(Boolean)
  return parts.length === 2 ? parts : null
}
