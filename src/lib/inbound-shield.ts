import crypto from "crypto"
import { getOpsServiceClient } from "@/lib/ops-bridge"
import type { LegalNameMatchStatus } from "@/lib/legal-name-match"

const SHIELD_BUCKET = "resumes"
const SHIELD_VAULT_DIR = "_isolated_inbound_shield"
const SHIELD_VAULT_PREFIX = "airlock_links_v1_"
const SHIELD_VAULT_PATH = "_isolated_inbound_shield/airlock_links_v1.json"
const MAX_ACTIVE_LINKS_PER_USER = 25

export type ShieldLinkStatus = "active" | "redeemed" | "revoked" | "expired"

export interface StoredShieldRecord {
  id: string
  token_sha256: string
  owner_hash: string
  encrypted_payload: string
  created_at: string
  expires_at: string
  status: "active" | "redeemed" | "revoked"
  redeemed_at?: string | null
  revoked_at?: string | null
  application_id?: string | null
  last_below_threshold_score?: number | null
  below_threshold_attempts?: number
  last_checked_at?: string | null
  locked_below_threshold?: boolean
}

interface DecryptedShieldPayload {
  candidate_id: string
  private_memo: string
}

interface ShieldVaultFile {
  version: 1
  updated_at: string
  records: StoredShieldRecord[]
}

export interface ProfessionalShieldLinkView {
  id: string
  private_memo: string
  created_at: string
  expires_at: string
  status: ShieldLinkStatus
  redeemed_at?: string | null
  revoked_at?: string | null
  application_id?: string | null
}

function cleanSecret(val?: string | null): string {
  if (!val) return ""
  return val.trim().replace(/^["']+|["']+$/g, "").trim()
}

function getShieldKey(): Buffer {
  const raw =
    cleanSecret(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanSecret(process.env.STRIPE_SECRET_KEY)
  if (!raw) {
    throw new Error("Missing Inbound Shield encryption secret in environment.")
  }
  return crypto.createHash("sha256").update("ss_inbound_shield_v1:" + raw).digest()
}

function hashToken(rawToken: string): string {
  return crypto
    .createHash("sha256")
    .update("ss_airlock_token_v1:" + rawToken.trim())
    .digest("hex")
}

function hashOwnerId(candidateId: string): string {
  return crypto
    .createHmac("sha256", getShieldKey())
    .update("ss_airlock_owner_v1:" + candidateId.trim())
    .digest("hex")
}

function encryptPayload(payload: DecryptedShieldPayload): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", getShieldKey(), iv)
  const enc = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc]).toString("base64url")
}

function decryptPayload(blob: string): DecryptedShieldPayload | null {
  try {
    const buf = Buffer.from(blob, "base64url")
    if (buf.length < 29) return null
    const iv = buf.subarray(0, 12)
    const tag = buf.subarray(12, 28)
    const data = buf.subarray(28)
    const decipher = crypto.createDecipheriv("aes-256-gcm", getShieldKey(), iv)
    decipher.setAuthTag(tag)
    const dec = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
    const parsed = JSON.parse(dec)
    if (!parsed || typeof parsed.candidate_id !== "string") return null
    return {
      candidate_id: parsed.candidate_id,
      private_memo: typeof parsed.private_memo === "string" ? parsed.private_memo : "",
    }
  } catch {
    return null
  }
}

function shieldStatusRank(s: StoredShieldRecord["status"]): number {
  if (s === "redeemed") return 3
  if (s === "revoked") return 2
  return 1
}

function mergeShieldRecordLists(lists: StoredShieldRecord[][]): StoredShieldRecord[] {
  const byId = new Map<string, StoredShieldRecord>()
  for (const list of lists) {
    for (const item of list) {
      if (!item || !item.id) continue
      const existing = byId.get(item.id)
      if (!existing) {
        byId.set(item.id, item)
      } else {
        const existingAttempts = Number(existing.below_threshold_attempts || 0)
        const itemAttempts = Number(item.below_threshold_attempts || 0)
        const mergedAttempts = Math.max(existingAttempts, itemAttempts)
        const itemCheckedStr = item.last_checked_at || ""
        const existingCheckedStr = existing.last_checked_at || ""
        const itemCheckedNewer =
          Boolean(itemCheckedStr) &&
          (!existingCheckedStr ||
            new Date(itemCheckedStr).getTime() >= new Date(existingCheckedStr).getTime())
        const mergedScore = itemCheckedNewer
          ? (item.last_below_threshold_score ?? existing.last_below_threshold_score ?? null)
          : (existing.last_below_threshold_score ?? item.last_below_threshold_score ?? null)
        const mergedCheckedAt = itemCheckedNewer
          ? (itemCheckedStr || existingCheckedStr || null)
          : (existingCheckedStr || itemCheckedStr || null)
        const mergedLockedBelow = Boolean(
          existing.locked_below_threshold || item.locked_below_threshold
        )
        if (shieldStatusRank(item.status) >= shieldStatusRank(existing.status)) {
          byId.set(item.id, {
            ...existing,
            ...item,
            redeemed_at: item.redeemed_at || existing.redeemed_at || null,
            revoked_at: item.revoked_at || existing.revoked_at || null,
            application_id: item.application_id || existing.application_id || null,
            below_threshold_attempts: mergedAttempts,
            last_below_threshold_score: mergedScore,
            last_checked_at: mergedCheckedAt,
            locked_below_threshold: mergedLockedBelow,
          })
        } else {
          byId.set(item.id, {
            ...existing,
            below_threshold_attempts: mergedAttempts,
            last_below_threshold_score: mergedScore,
            last_checked_at: mergedCheckedAt,
            locked_below_threshold: mergedLockedBelow,
          })
        }
      }
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  )
}

const SHIELD_VAULT_CACHE_TTL_MS = 12_000
let shieldVaultCache: { data: ShieldVaultFile; expiresAt: number } | null = null
let shieldVaultInFlight: Promise<ShieldVaultFile> | null = null
let employerShieldVaultCache: { data: ShieldVaultFile; expiresAt: number } | null = null
let employerShieldVaultInFlight: Promise<ShieldVaultFile> | null = null

async function loadShieldVault(forceFresh = false): Promise<ShieldVaultFile> {
  if (!forceFresh && shieldVaultCache && Date.now() < shieldVaultCache.expiresAt) {
    return shieldVaultCache.data
  }
  if (!forceFresh && shieldVaultInFlight) {
    return shieldVaultInFlight
  }
  const run = loadShieldVaultUncached()
  shieldVaultInFlight = run
  try {
    const data = await run
    shieldVaultCache = { data, expiresAt: Date.now() + SHIELD_VAULT_CACHE_TTL_MS }
    return data
  } finally {
    if (shieldVaultInFlight === run) shieldVaultInFlight = null
  }
}

async function loadShieldVaultUncached(): Promise<ShieldVaultFile> {
  const client = getOpsServiceClient()
  const empty: ShieldVaultFile = {
    version: 1,
    updated_at: new Date().toISOString(),
    records: [],
  }
  if (!client) return empty
  try {
    const { data: fileList } = await client.storage
      .from(SHIELD_BUCKET)
      .list(SHIELD_VAULT_DIR, {
        limit: 25,
        sortBy: { column: "name", order: "desc" },
      })

    const versionedPaths = (fileList || [])
      .filter((f) => f.name.startsWith(SHIELD_VAULT_PREFIX) && f.name.endsWith(".json"))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(0, 4)
      .map((f) => `${SHIELD_VAULT_DIR}/${f.name}`)

    const pathsToRead = versionedPaths.length > 0
      ? [...versionedPaths.reverse()]
      : [SHIELD_VAULT_PATH]

    const downloads = await Promise.all(
      pathsToRead.map((p) => client.storage.from(SHIELD_BUCKET).download(p))
    )

    const recordBatches: StoredShieldRecord[][] = []
    let latestUpdatedAt = empty.updated_at
    for (const res of downloads) {
      if (res?.data && !res.error) {
        try {
          const parsed = JSON.parse(await res.data.text())
          if (Array.isArray(parsed?.records)) {
            recordBatches.push(parsed.records)
          }
          if (typeof parsed?.updated_at === "string" && parsed.updated_at > latestUpdatedAt) {
            latestUpdatedAt = parsed.updated_at
          }
        } catch {}
      }
    }

    return {
      version: 1,
      updated_at: latestUpdatedAt,
      records: mergeShieldRecordLists(recordBatches),
    }
  } catch {
    return empty
  }
}

async function saveShieldVault(vault: ShieldVaultFile): Promise<boolean> {
  const client = getOpsServiceClient()
  if (!client) return false
  const latest = await loadShieldVault(true)
  const mergedRecords = mergeShieldRecordLists([latest.records, vault.records])
  const nowIso = new Date().toISOString()
  const payload: ShieldVaultFile = {
    version: 1,
    updated_at: nowIso,
    records: mergedRecords,
  }
  const body = Buffer.from(JSON.stringify(payload, null, 2), "utf8")
  const snapshotPath = `${SHIELD_VAULT_DIR}/${SHIELD_VAULT_PREFIX}${Date.now()}_${crypto.randomBytes(3).toString("hex")}.json`

  const [snapRes, baseRes] = await Promise.all([
    client.storage.from(SHIELD_BUCKET).upload(snapshotPath, body, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    }),
    client.storage.from(SHIELD_BUCKET).upload(SHIELD_VAULT_PATH, body, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    }),
  ])
  if (!snapRes.error || !baseRes.error) {
    shieldVaultCache = { data: payload, expiresAt: Date.now() + SHIELD_VAULT_CACHE_TTL_MS }
  }

  try {
    const { data: list } = await client.storage
      .from(SHIELD_BUCKET)
      .list(SHIELD_VAULT_DIR, { limit: 100, sortBy: { column: "name", order: "desc" } })
    const stalePaths = (list || [])
      .filter((f) => f.name.startsWith(SHIELD_VAULT_PREFIX) && f.name.endsWith(".json"))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(15)
      .map((f) => `${SHIELD_VAULT_DIR}/${f.name}`)
    if (stalePaths.length > 0) {
      await client.storage.from(SHIELD_BUCKET).remove(stalePaths)
    }
  } catch {}

  return !snapRes.error || !baseRes.error
}

function computeEffectiveStatus(rec: StoredShieldRecord, nowMs: number): ShieldLinkStatus {
  if (rec.status === "redeemed") return "redeemed"
  if (rec.status === "revoked") return "revoked"
  const expMs = new Date(rec.expires_at).getTime()
  if (Number.isNaN(expMs) || expMs <= nowMs) return "expired"
  return "active"
}

export function isWellFormedShieldToken(rawToken: string): boolean {
  const clean = String(rawToken || "").trim()
  return /^ss_air_[A-Za-z0-9_-]{24,64}$/.test(clean)
}

export async function listShieldLinksForProfessional(
  candidateId: string
): Promise<ProfessionalShieldLinkView[]> {
  const vault = await loadShieldVault()
  const ownerHash = hashOwnerId(candidateId)
  const nowMs = Date.now()
  const out: ProfessionalShieldLinkView[] = []

  for (const rec of vault.records) {
    if (rec.owner_hash !== ownerHash) continue
    const dec = decryptPayload(rec.encrypted_payload)
    if (!dec || dec.candidate_id !== candidateId) continue
    out.push({
      id: rec.id,
      private_memo: dec.private_memo,
      created_at: rec.created_at,
      expires_at: rec.expires_at,
      status: computeEffectiveStatus(rec, nowMs),
      redeemed_at: rec.redeemed_at || null,
      revoked_at: rec.revoked_at || null,
      application_id: rec.application_id || null,
    })
  }

  return out.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )
}

export async function mintShieldLinkForProfessional(params: {
  candidateId: string
  privateMemo?: string
  ttlDays?: number
}): Promise<{ token?: string; record?: ProfessionalShieldLinkView; error?: string }> {
  const candidateId = String(params.candidateId || "").trim()
  if (!candidateId) return { error: "Authentication required." }

  const cleanMemo = String(params.privateMemo || "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 100)

  const ttlDaysRaw = Number(params.ttlDays || 14)
  const ttlDays = ttlDaysRaw === 7 || ttlDaysRaw === 14 || ttlDaysRaw === 30 ? ttlDaysRaw : 14

  const vault = await loadShieldVault()
  const ownerHash = hashOwnerId(candidateId)
  const nowMs = Date.now()

  const activeCount = vault.records.filter(
    (r) => r.owner_hash === ownerHash && computeEffectiveStatus(r, nowMs) === "active"
  ).length

  if (activeCount >= MAX_ACTIVE_LINKS_PER_USER) {
    return {
      error: `You already have ${MAX_ACTIVE_LINKS_PER_USER} active one-time links. Revoke an unused link before creating another.`,
    }
  }

  const rawToken = "ss_air_" + crypto.randomBytes(24).toString("base64url")
  const tokenSha = hashToken(rawToken)
  const createdIso = new Date(nowMs).toISOString()
  const expiresIso = new Date(nowMs + ttlDays * 24 * 60 * 60 * 1000).toISOString()
  const id = "shd_" + crypto.randomBytes(8).toString("hex")

  const newRecord: StoredShieldRecord = {
    id,
    token_sha256: tokenSha,
    owner_hash: ownerHash,
    encrypted_payload: encryptPayload({
      candidate_id: candidateId,
      private_memo: cleanMemo,
    }),
    created_at: createdIso,
    expires_at: expiresIso,
    status: "active",
    redeemed_at: null,
    revoked_at: null,
    application_id: null,
  }

  vault.records.unshift(newRecord)
  const ok = await saveShieldVault(vault)
  if (!ok) {
    return { error: "Unable to save one-time verification link right now. Please try again." }
  }

  return {
    token: rawToken,
    record: {
      id,
      private_memo: cleanMemo,
      created_at: createdIso,
      expires_at: expiresIso,
      status: "active",
      redeemed_at: null,
      revoked_at: null,
      application_id: null,
    },
  }
}

export async function revokeShieldLinkForProfessional(params: {
  candidateId: string
  linkId: string
}): Promise<{ ok: boolean; error?: string }> {
  const vault = await loadShieldVault()
  const ownerHash = hashOwnerId(params.candidateId)
  const idx = vault.records.findIndex(
    (r) => r.id === params.linkId && r.owner_hash === ownerHash
  )
  if (idx === -1) return { ok: false, error: "Link not found." }

  const rec = vault.records[idx]
  const dec = decryptPayload(rec.encrypted_payload)
  if (!dec || dec.candidate_id !== params.candidateId) {
    return { ok: false, error: "Link not found." }
  }
  if (rec.status === "redeemed") {
    return { ok: false, error: "This link was already used for a verified invitation." }
  }

  vault.records[idx] = {
    ...rec,
    status: "revoked",
    revoked_at: new Date().toISOString(),
  }
  const saved = await saveShieldVault(vault)
  if (!saved) return { ok: false, error: "Could not revoke link. Please retry." }
  return { ok: true }
}

export async function inspectPublicAirlockToken(rawToken: string): Promise<{
  active: boolean
}> {
  if (!isWellFormedShieldToken(rawToken)) return { active: false }
  const vault = await loadShieldVault()
  const tokenSha = hashToken(rawToken)
  const nowMs = Date.now()
  const rec = vault.records.find((r) => r.token_sha256 === tokenSha)
  if (!rec) return { active: false }
  return { active: computeEffectiveStatus(rec, nowMs) === "active" }
}

export async function resolveActiveAirlockTarget(rawToken: string): Promise<{
  active: boolean
  linkId?: string
  candidateId?: string
  privateMemo?: string
}> {
  if (!isWellFormedShieldToken(rawToken)) return { active: false }
  const vault = await loadShieldVault()
  const tokenSha = hashToken(rawToken)
  const nowMs = Date.now()
  const rec = vault.records.find((r) => r.token_sha256 === tokenSha)
  if (!rec || computeEffectiveStatus(rec, nowMs) !== "active") {
    return { active: false }
  }
  const dec = decryptPayload(rec.encrypted_payload)
  if (!dec || !dec.candidate_id) return { active: false }
  return {
    active: true,
    linkId: rec.id,
    candidateId: dec.candidate_id,
    privateMemo: dec.private_memo,
  }
}

export async function markAirlockTokenRedeemed(params: {
  rawToken: string
  applicationId: string
}): Promise<boolean> {
  if (!isWellFormedShieldToken(params.rawToken)) return false
  const vault = await loadShieldVault()
  const tokenSha = hashToken(params.rawToken)
  const nowMs = Date.now()
  const idx = vault.records.findIndex((r) => r.token_sha256 === tokenSha)
  if (idx === -1) return false
  if (computeEffectiveStatus(vault.records[idx], nowMs) !== "active") return false

  vault.records[idx] = {
    ...vault.records[idx],
    status: "redeemed",
    redeemed_at: new Date(nowMs).toISOString(),
    application_id: params.applicationId,
  }
  return await saveShieldVault(vault)
}

const EMPLOYER_SHIELD_VAULT_DIR = "_isolated_employer_talent_shield"
const EMPLOYER_SHIELD_VAULT_PREFIX = "talent_shield_links_v1_"
const EMPLOYER_SHIELD_VAULT_PATH = "_isolated_employer_talent_shield/talent_shield_links_v1.json"
const MAX_ACTIVE_EMPLOYER_LINKS_PER_ORG = 50

export type EmployerTalentShieldMode = "outbound_sourcing" | "inbound_dm_gate"

interface DecryptedEmployerShieldPayload {
  organization_id: string
  created_by_user_id: string
  job_id: string
  mode: EmployerTalentShieldMode
  employer_pitch: string
  private_memo: string
  min_years_experience?: number | null
  min_years_field?: string
}

export interface EmployerTalentShieldLinkView {
  id: string
  job_id: string
  mode: EmployerTalentShieldMode
  employer_pitch: string
  private_memo: string
  min_years_experience?: number | null
  min_years_field?: string
  created_by_user_id: string
  created_at: string
  expires_at: string
  status: ShieldLinkStatus
  redeemed_at?: string | null
  revoked_at?: string | null
  application_id?: string | null
  last_below_threshold_score?: number | null
  below_threshold_attempts?: number
  last_checked_at?: string | null
  locked_below_threshold?: boolean
}

function hashEmployerOrgId(organizationId: string): string {
  return crypto
    .createHmac("sha256", getShieldKey())
    .update("ss_talent_shield_org_v1:" + organizationId.trim())
    .digest("hex")
}

function hashEmployerToken(rawToken: string): string {
  return crypto
    .createHash("sha256")
    .update("ss_talent_shield_token_v1:" + rawToken.trim())
    .digest("hex")
}

function encryptEmployerPayload(payload: DecryptedEmployerShieldPayload): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", getShieldKey(), iv)
  const enc = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc]).toString("base64url")
}

function decryptEmployerPayload(blob: string): DecryptedEmployerShieldPayload | null {
  try {
    const buf = Buffer.from(blob, "base64url")
    if (buf.length < 29) return null
    const iv = buf.subarray(0, 12)
    const tag = buf.subarray(12, 28)
    const data = buf.subarray(28)
    const decipher = crypto.createDecipheriv("aes-256-gcm", getShieldKey(), iv)
    decipher.setAuthTag(tag)
    const dec = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
    const parsed = JSON.parse(dec)
    if (!parsed || typeof parsed.organization_id !== "string" || typeof parsed.job_id !== "string") {
      return null
    }
    const mode: EmployerTalentShieldMode =
      parsed.mode === "inbound_dm_gate" ? "inbound_dm_gate" : "outbound_sourcing"
    return {
      organization_id: parsed.organization_id,
      created_by_user_id: typeof parsed.created_by_user_id === "string" ? parsed.created_by_user_id : "",
      job_id: parsed.job_id,
      mode,
      employer_pitch: typeof parsed.employer_pitch === "string" ? parsed.employer_pitch : "",
      private_memo: typeof parsed.private_memo === "string" ? parsed.private_memo : "",
      min_years_experience:
        typeof parsed.min_years_experience === "number" && parsed.min_years_experience > 0
          ? Math.min(40, Math.round(parsed.min_years_experience))
          : null,
      min_years_field: typeof parsed.min_years_field === "string" ? parsed.min_years_field : "",
    }
  } catch {
    return null
  }
}

async function loadEmployerShieldVault(forceFresh = false): Promise<ShieldVaultFile> {
  if (!forceFresh && employerShieldVaultCache && Date.now() < employerShieldVaultCache.expiresAt) {
    return employerShieldVaultCache.data
  }
  if (!forceFresh && employerShieldVaultInFlight) {
    return employerShieldVaultInFlight
  }
  const run = loadEmployerShieldVaultUncached()
  employerShieldVaultInFlight = run
  try {
    const data = await run
    employerShieldVaultCache = { data, expiresAt: Date.now() + SHIELD_VAULT_CACHE_TTL_MS }
    return data
  } finally {
    if (employerShieldVaultInFlight === run) employerShieldVaultInFlight = null
  }
}

async function loadEmployerShieldVaultUncached(): Promise<ShieldVaultFile> {
  const client = getOpsServiceClient()
  const empty: ShieldVaultFile = {
    version: 1,
    updated_at: new Date().toISOString(),
    records: [],
  }
  if (!client) return empty
  try {
    const { data: fileList } = await client.storage
      .from(SHIELD_BUCKET)
      .list(EMPLOYER_SHIELD_VAULT_DIR, {
        limit: 25,
        search: EMPLOYER_SHIELD_VAULT_PREFIX,
        sortBy: { column: "name", order: "desc" },
      })

    const versionedPaths = (fileList || [])
      .filter((f) => f.name.startsWith(EMPLOYER_SHIELD_VAULT_PREFIX) && f.name.endsWith(".json"))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(0, 4)
      .map((f) => `${EMPLOYER_SHIELD_VAULT_DIR}/${f.name}`)

    const pathsToRead =
      versionedPaths.length > 0 ? [...versionedPaths.reverse()] : [EMPLOYER_SHIELD_VAULT_PATH]

    const downloads = await Promise.all(
      pathsToRead.map((p) => client.storage.from(SHIELD_BUCKET).download(p))
    )

    const recordBatches: StoredShieldRecord[][] = []
    let latestUpdatedAt = empty.updated_at
    for (const res of downloads) {
      if (res?.data && !res.error) {
        try {
          const parsed = JSON.parse(await res.data.text())
          if (Array.isArray(parsed?.records)) {
            recordBatches.push(parsed.records)
          }
          if (typeof parsed?.updated_at === "string" && parsed.updated_at > latestUpdatedAt) {
            latestUpdatedAt = parsed.updated_at
          }
        } catch {}
      }
    }

    return {
      version: 1,
      updated_at: latestUpdatedAt,
      records: mergeShieldRecordLists(recordBatches),
    }
  } catch {
    return empty
  }
}

async function saveEmployerShieldVault(vault: ShieldVaultFile): Promise<boolean> {
  const client = getOpsServiceClient()
  if (!client) return false
  const latest = await loadEmployerShieldVault(true)
  const mergedRecords = mergeShieldRecordLists([latest.records, vault.records])
  const nowIso = new Date().toISOString()
  const payload: ShieldVaultFile = {
    version: 1,
    updated_at: nowIso,
    records: mergedRecords,
  }
  const body = Buffer.from(JSON.stringify(payload, null, 2), "utf8")
  const snapshotPath = `${EMPLOYER_SHIELD_VAULT_DIR}/${EMPLOYER_SHIELD_VAULT_PREFIX}${Date.now()}_${crypto.randomBytes(3).toString("hex")}.json`

  const [snapRes, baseRes] = await Promise.all([
    client.storage.from(SHIELD_BUCKET).upload(snapshotPath, body, {
      contentType: "application/json",
      upsert: true,
    }),
    client.storage.from(SHIELD_BUCKET).upload(EMPLOYER_SHIELD_VAULT_PATH, body, {
      contentType: "application/json",
      upsert: true,
    }),
  ])

  if (!snapRes.error || !baseRes.error) {
    employerShieldVaultCache = { data: payload, expiresAt: Date.now() + SHIELD_VAULT_CACHE_TTL_MS }
  }
  return Boolean(!snapRes.error || !baseRes.error)
}

export function isWellFormedEmployerTalentShieldToken(rawToken: string): boolean {
  const clean = String(rawToken || "").trim()
  return /^ss_inv_[A-Za-z0-9_-]{24,64}$/.test(clean)
}

export async function listEmployerTalentShieldLinks(
  organizationId: string
): Promise<EmployerTalentShieldLinkView[]> {
  const cleanOrgId = String(organizationId || "").trim()
  if (!cleanOrgId) return []
  const vault = await loadEmployerShieldVault()
  const ownerHash = hashEmployerOrgId(cleanOrgId)
  const nowMs = Date.now()
  const out: EmployerTalentShieldLinkView[] = []

  for (const rec of vault.records) {
    if (rec.owner_hash !== ownerHash) continue
    const dec = decryptEmployerPayload(rec.encrypted_payload)
    if (!dec || dec.organization_id !== cleanOrgId) continue
    out.push({
      id: rec.id,
      job_id: dec.job_id,
      mode: dec.mode,
      employer_pitch: dec.employer_pitch,
      private_memo: dec.private_memo,
      min_years_experience: dec.min_years_experience ?? null,
      min_years_field: dec.min_years_field || "",
      created_by_user_id: dec.created_by_user_id,
      created_at: rec.created_at,
      expires_at: rec.expires_at,
      status: computeEffectiveStatus(rec, nowMs),
      redeemed_at: rec.redeemed_at || null,
      revoked_at: rec.revoked_at || null,
      application_id: rec.application_id || null,
      last_below_threshold_score:
        typeof rec.last_below_threshold_score === "number"
          ? rec.last_below_threshold_score
          : null,
      below_threshold_attempts: Number(rec.below_threshold_attempts || 0),
      last_checked_at: rec.last_checked_at || null,
    })
  }

  return out.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )
}

export async function mintEmployerTalentShieldLink(params: {
  organizationId: string
  createdByUserId: string
  jobId: string
  mode: EmployerTalentShieldMode
  employerPitch?: string
  privateMemo?: string
  minYearsExperience?: number | null
  minYearsField?: string
  ttlDays?: number
}): Promise<{ token?: string; record?: EmployerTalentShieldLinkView; error?: string }> {
  const organizationId = String(params.organizationId || "").trim()
  const createdByUserId = String(params.createdByUserId || "").trim()
  const jobId = String(params.jobId || "").trim()
  if (!organizationId || !createdByUserId || !jobId) {
    return { error: "Organization and active Protected Role are required." }
  }

  const mode: EmployerTalentShieldMode =
    params.mode === "inbound_dm_gate" ? "inbound_dm_gate" : "outbound_sourcing"

  const cleanPitch = String(params.employerPitch || "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 600)

  const cleanMemo = String(params.privateMemo || "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 140)

  const rawYears = Number(params.minYearsExperience || 0)
  const cleanMinYears = Number.isFinite(rawYears) && rawYears > 0 ? Math.min(40, Math.round(rawYears)) : null
  const cleanMinYearsField = String(params.minYearsField || "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 80)

  const ttlDaysRaw = Number(params.ttlDays || 14)
  const ttlDays = ttlDaysRaw === 7 || ttlDaysRaw === 14 || ttlDaysRaw === 30 ? ttlDaysRaw : 14

  const vault = await loadEmployerShieldVault()
  const ownerHash = hashEmployerOrgId(organizationId)
  const nowMs = Date.now()

  const activeCount = vault.records.filter(
    (r) => r.owner_hash === ownerHash && computeEffectiveStatus(r, nowMs) === "active"
  ).length

  if (activeCount >= MAX_ACTIVE_EMPLOYER_LINKS_PER_ORG) {
    return {
      error: `Your organization already has ${MAX_ACTIVE_EMPLOYER_LINKS_PER_ORG} active Role Application Links. Retire an unused link before creating another.`,
    }
  }

  const rawToken = "ss_inv_" + crypto.randomBytes(24).toString("base64url")
  const tokenSha = hashEmployerToken(rawToken)
  const createdIso = new Date(nowMs).toISOString()
  const expiresIso = new Date(nowMs + ttlDays * 24 * 60 * 60 * 1000).toISOString()
  const id = "tsh_" + crypto.randomBytes(8).toString("hex")

  const newRecord: StoredShieldRecord = {
    id,
    token_sha256: tokenSha,
    owner_hash: ownerHash,
    encrypted_payload: encryptEmployerPayload({
      organization_id: organizationId,
      created_by_user_id: createdByUserId,
      job_id: jobId,
      mode,
      employer_pitch: cleanPitch,
      private_memo: cleanMemo,
      min_years_experience: cleanMinYears,
      min_years_field: cleanMinYearsField,
    }),
    created_at: createdIso,
    expires_at: expiresIso,
    status: "active",
    redeemed_at: null,
    revoked_at: null,
    application_id: null,
  }

  vault.records.unshift(newRecord)
  const ok = await saveEmployerShieldVault(vault)
  if (!ok) {
    return { error: "Unable to save one-time Role Application Link right now. Please try again." }
  }

  return {
    token: rawToken,
    record: {
      id,
      job_id: jobId,
      mode,
      employer_pitch: cleanPitch,
      private_memo: cleanMemo,
      min_years_experience: cleanMinYears,
      min_years_field: cleanMinYearsField,
      created_by_user_id: createdByUserId,
      created_at: createdIso,
      expires_at: expiresIso,
      status: "active",
      redeemed_at: null,
      revoked_at: null,
      application_id: null,
    },
  }
}

export async function revokeEmployerTalentShieldLink(params: {
  organizationId: string
  linkId: string
}): Promise<{ ok: boolean; error?: string }> {
  const cleanOrgId = String(params.organizationId || "").trim()
  const cleanLinkId = String(params.linkId || "").trim()
  if (!cleanOrgId || !cleanLinkId) return { ok: false, error: "Link not found." }

  const vault = await loadEmployerShieldVault()
  const ownerHash = hashEmployerOrgId(cleanOrgId)
  const idx = vault.records.findIndex(
    (r) => r.id === cleanLinkId && r.owner_hash === ownerHash
  )
  if (idx === -1) return { ok: false, error: "Link not found." }

  const rec = vault.records[idx]
  const dec = decryptEmployerPayload(rec.encrypted_payload)
  if (!dec || dec.organization_id !== cleanOrgId) {
    return { ok: false, error: "Link not found." }
  }
  if (rec.status === "redeemed") {
    return { ok: false, error: "This link was already redeemed by a verified Professional." }
  }

  vault.records[idx] = {
    ...rec,
    status: "revoked",
    revoked_at: new Date().toISOString(),
  }
  const saved = await saveEmployerShieldVault(vault)
  if (!saved) return { ok: false, error: "Could not retire link. Please retry." }
  return { ok: true }
}

export async function hardDeleteEmployerTalentShieldLinks(params: {
  organizationId: string
  linkIds?: string[]
  purgeE2eMemos?: boolean
}): Promise<{ ok: boolean; deletedCount: number }> {
  const client = getOpsServiceClient()
  const cleanOrgId = String(params.organizationId || "").trim()
  if (!client || !cleanOrgId) return { ok: false, deletedCount: 0 }

  const idSet = new Set((params.linkIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  const purgeE2e = Boolean(params.purgeE2eMemos)
  if (idSet.size === 0 && !purgeE2e) return { ok: true, deletedCount: 0 }

  const vault = await loadEmployerShieldVault(true)
  const ownerHash = hashEmployerOrgId(cleanOrgId)
  const kept: StoredShieldRecord[] = []
  let deletedCount = 0

  for (const rec of vault.records) {
    if (rec.owner_hash === ownerHash) {
      if (idSet.has(rec.id)) {
        deletedCount++
        continue
      }
      if (purgeE2e) {
        const dec = decryptEmployerPayload(rec.encrypted_payload)
        const memo = String(dec?.private_memo || "").trim()
        if (dec && dec.organization_id === cleanOrgId && /^E2E[\s_-]/i.test(memo)) {
          deletedCount++
          continue
        }
      }
    }
    kept.push(rec)
  }

  if (deletedCount === 0) return { ok: true, deletedCount: 0 }

  const nowIso = new Date().toISOString()
  const payload: ShieldVaultFile = {
    version: 1,
    updated_at: nowIso,
    records: kept,
  }
  const body = Buffer.from(JSON.stringify(payload, null, 2), "utf8")
  const snapshotPath = `${EMPLOYER_SHIELD_VAULT_DIR}/${EMPLOYER_SHIELD_VAULT_PREFIX}${Date.now()}_${crypto.randomBytes(3).toString("hex")}.json`

  try {
    const { data: existingList } = await client.storage
      .from(SHIELD_BUCKET)
      .list(EMPLOYER_SHIELD_VAULT_DIR, { limit: 100, search: EMPLOYER_SHIELD_VAULT_PREFIX })
    const oldPaths = (existingList || [])
      .filter((f) => f.name.startsWith(EMPLOYER_SHIELD_VAULT_PREFIX) && f.name.endsWith(".json"))
      .map((f) => `${EMPLOYER_SHIELD_VAULT_DIR}/${f.name}`)
    if (oldPaths.length > 0) {
      await client.storage.from(SHIELD_BUCKET).remove(oldPaths)
    }
  } catch {}

  const [snapRes, baseRes] = await Promise.all([
    client.storage.from(SHIELD_BUCKET).upload(snapshotPath, body, {
      contentType: "application/json",
      upsert: true,
    }),
    client.storage.from(SHIELD_BUCKET).upload(EMPLOYER_SHIELD_VAULT_PATH, body, {
      contentType: "application/json",
      upsert: true,
    }),
  ])

  if (!snapRes.error || !baseRes.error) {
    employerShieldVaultCache = { data: payload, expiresAt: Date.now() + SHIELD_VAULT_CACHE_TTL_MS }
    return { ok: true, deletedCount }
  }
  return { ok: false, deletedCount: 0 }
}

export async function inspectPublicEmployerTalentShieldToken(rawToken: string): Promise<{
  active: boolean
  mode?: EmployerTalentShieldMode
  lockedBelowThreshold?: boolean
}> {
  if (!isWellFormedEmployerTalentShieldToken(rawToken)) return { active: false }
  const vault = await loadEmployerShieldVault()
  const tokenSha = hashEmployerToken(rawToken)
  const nowMs = Date.now()
  const rec = vault.records.find((r) => r.token_sha256 === tokenSha)
  if (!rec || computeEffectiveStatus(rec, nowMs) !== "active") {
    return { active: false }
  }
  const dec = decryptEmployerPayload(rec.encrypted_payload)
  if (!dec) return { active: false }
  return {
    active: true,
    mode: dec.mode,
    lockedBelowThreshold: dec.mode === "outbound_sourcing" && Boolean(rec.locked_below_threshold),
  }
}

export async function resolveActiveEmployerTalentShieldTarget(rawToken: string): Promise<{
  active: boolean
  linkId?: string
  organizationId?: string
  createdByUserId?: string
  jobId?: string
  mode?: EmployerTalentShieldMode
  employerPitch?: string
  privateMemo?: string
  minYearsExperience?: number | null
  minYearsField?: string
  lockedBelowThreshold?: boolean
}> {
  if (!isWellFormedEmployerTalentShieldToken(rawToken)) return { active: false }
  const vault = await loadEmployerShieldVault()
  const tokenSha = hashEmployerToken(rawToken)
  const nowMs = Date.now()
  const rec = vault.records.find((r) => r.token_sha256 === tokenSha)
  if (!rec || computeEffectiveStatus(rec, nowMs) !== "active") {
    return { active: false }
  }
  const dec = decryptEmployerPayload(rec.encrypted_payload)
  if (!dec || !dec.organization_id || !dec.job_id) return { active: false }
  return {
    active: true,
    linkId: rec.id,
    organizationId: dec.organization_id,
    createdByUserId: dec.created_by_user_id,
    jobId: dec.job_id,
    mode: dec.mode,
    employerPitch: dec.employer_pitch,
    privateMemo: dec.private_memo,
    minYearsExperience: dec.min_years_experience ?? null,
    minYearsField: dec.min_years_field || "",
    lockedBelowThreshold: dec.mode === "outbound_sourcing" && Boolean(rec.locked_below_threshold),
  }
}

export async function markEmployerTalentShieldTokenRedeemed(params: {
  rawToken: string
  applicationId: string
}): Promise<boolean> {
  if (!isWellFormedEmployerTalentShieldToken(params.rawToken)) return false
  const vault = await loadEmployerShieldVault()
  const tokenSha = hashEmployerToken(params.rawToken)
  const nowMs = Date.now()
  const idx = vault.records.findIndex((r) => r.token_sha256 === tokenSha)
  if (idx === -1) return false
  if (computeEffectiveStatus(vault.records[idx], nowMs) !== "active") return false

  vault.records[idx] = {
    ...vault.records[idx],
    status: "redeemed",
    redeemed_at: new Date(nowMs).toISOString(),
    application_id: params.applicationId,
  }
  return await saveEmployerShieldVault(vault)
}

export async function recordEmployerTalentShieldBelowThresholdCheck(params: {
  rawToken: string
  matchScore: number
  lockSingleRecipientToken?: boolean
}): Promise<boolean> {
  if (!isWellFormedEmployerTalentShieldToken(params.rawToken)) return false
  const vault = await loadEmployerShieldVault(true)
  const tokenSha = hashEmployerToken(params.rawToken)
  const nowMs = Date.now()
  const idx = vault.records.findIndex((r) => r.token_sha256 === tokenSha)
  if (idx === -1) return false
  if (computeEffectiveStatus(vault.records[idx], nowMs) !== "active") return false

  const dec = decryptEmployerPayload(vault.records[idx].encrypted_payload)
  const shouldLockToken =
    params.lockSingleRecipientToken !== false && dec?.mode === "outbound_sourcing"

  const prevAttempts = Number(vault.records[idx].below_threshold_attempts || 0)
  const cleanScore = Math.max(0, Math.min(100, Math.round(Number(params.matchScore || 0))))
  vault.records[idx] = {
    ...vault.records[idx],
    last_below_threshold_score: cleanScore,
    below_threshold_attempts: prevAttempts + 1,
    last_checked_at: new Date(nowMs).toISOString(),
    ...(shouldLockToken ? { locked_below_threshold: true } : {}),
  }
  return await saveEmployerShieldVault(vault)
}

// ============================================================================
// VERIFIED HIRING BRIDGE: PRE-STRIPE TRUEFIT™ PASS & 1-ATTEMPT ROLE LOCK LEDGER
// ============================================================================

const BRIDGE_TRUEFIT_LEDGER_PREFIX = "bridge_truefit_ledger_v1_"
const BRIDGE_TRUEFIT_LEDGER_PATH =
  "_isolated_employer_talent_shield/bridge_truefit_ledger_v1.json"

export interface BridgeTrueFitLedgerEntry {
  id: string
  job_id: string
  organization_id: string
  user_id_hash: string
  email_hash: string
  token_sha256: string
  mode: EmployerTalentShieldMode
  outcome: "passed" | "locked_below_threshold"
  match_score: number
  created_at: string
  updated_at: string
  advisory_pass?: boolean
  held_review_notified_at?: string | null
  employer_waived_floor?: boolean
  waived_at?: string | null
  waived_by_user_id?: string | null
}

interface BridgeTrueFitLedgerFile {
  version: 1
  updated_at: string
  entries: BridgeTrueFitLedgerEntry[]
}

const BRIDGE_LEDGER_CACHE_TTL_MS = 10_000
let bridgeLedgerCache: { data: BridgeTrueFitLedgerFile; expiresAt: number } | null = null
let bridgeLedgerInFlight: Promise<BridgeTrueFitLedgerFile> | null = null

function hashBridgeActorId(userId: string): string {
  const clean = String(userId || "").trim()
  if (!clean) return ""
  return crypto
    .createHmac("sha256", getShieldKey())
    .update("ss_bridge_uid_v1:" + clean)
    .digest("hex")
}

function hashBridgeEmail(email?: string | null): string {
  const clean = String(email || "").trim().toLowerCase()
  if (!clean || !clean.includes("@")) return ""
  return crypto
    .createHmac("sha256", getShieldKey())
    .update("ss_bridge_email_v1:" + clean)
    .digest("hex")
}

export function mergeBridgeLedgerLists(
  lists: BridgeTrueFitLedgerEntry[][]
): BridgeTrueFitLedgerEntry[] {
  const byId = new Map<string, BridgeTrueFitLedgerEntry>()
  for (const list of lists) {
    for (const item of list) {
      if (!item || !item.id || !item.job_id) continue
      const existing = byId.get(item.id)
      if (!existing) {
        byId.set(item.id, item)
      } else {
        const mergedWaived = Boolean(
          existing.employer_waived_floor || item.employer_waived_floor
        )
        const waiverFields = mergedWaived
          ? {
              employer_waived_floor: true as const,
              waived_at: item.waived_at || existing.waived_at || null,
              waived_by_user_id:
                item.waived_by_user_id || existing.waived_by_user_id || null,
            }
          : {}
        const mergedHeldNotifiedAt =
          existing.held_review_notified_at || item.held_review_notified_at || null
        const heldFields = mergedHeldNotifiedAt
          ? { held_review_notified_at: mergedHeldNotifiedAt }
          : {}
        const itemTs = new Date(item.updated_at || item.created_at || 0).getTime()
        const existTs = new Date(existing.updated_at || existing.created_at || 0).getTime()
        const latestUpdatedAt =
          itemTs >= existTs
            ? item.updated_at || existing.updated_at
            : existing.updated_at || item.updated_at

        // Hard-lock precedence: un-waived locked_below_threshold is strictly irreversible;
        // explicit employer_waived_floor preserves the unlock across snapshot merges.
        if (existing.outcome === "locked_below_threshold") {
          byId.set(item.id, {
            ...item,
            ...existing,
            outcome: "locked_below_threshold",
            updated_at: latestUpdatedAt,
            ...heldFields,
            ...waiverFields,
          })
        } else if (item.outcome === "locked_below_threshold") {
          byId.set(item.id, {
            ...existing,
            ...item,
            outcome: "locked_below_threshold",
            updated_at: latestUpdatedAt,
            ...heldFields,
            ...waiverFields,
          })
        } else {
          const winner = itemTs >= existTs ? item : existing
          byId.set(item.id, {
            ...winner,
            ...heldFields,
            ...waiverFields,
          })
        }
      }
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  )
}

async function loadBridgeTrueFitLedgerUncached(): Promise<BridgeTrueFitLedgerFile> {
  const client = getOpsServiceClient()
  const empty: BridgeTrueFitLedgerFile = {
    version: 1,
    updated_at: new Date().toISOString(),
    entries: [],
  }
  if (!client) return empty
  try {
    const { data: fileList } = await client.storage
      .from(SHIELD_BUCKET)
      .list(EMPLOYER_SHIELD_VAULT_DIR, {
        limit: 25,
        search: BRIDGE_TRUEFIT_LEDGER_PREFIX,
        sortBy: { column: "name", order: "desc" },
      })

    const versionedPaths = (fileList || [])
      .filter(
        (f) => f.name.startsWith(BRIDGE_TRUEFIT_LEDGER_PREFIX) && f.name.endsWith(".json")
      )
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(0, 4)
      .map((f) => `${EMPLOYER_SHIELD_VAULT_DIR}/${f.name}`)

    const pathsToRead =
      versionedPaths.length > 0
        ? Array.from(new Set([BRIDGE_TRUEFIT_LEDGER_PATH, ...versionedPaths.reverse()]))
        : [BRIDGE_TRUEFIT_LEDGER_PATH]

    const downloads = await Promise.all(
      pathsToRead.map((p) => client.storage.from(SHIELD_BUCKET).download(p))
    )

    const batches: BridgeTrueFitLedgerEntry[][] = []
    let latestUpdatedAt = empty.updated_at
    for (const res of downloads) {
      if (res?.data && !res.error) {
        try {
          const parsed = JSON.parse(await res.data.text())
          if (Array.isArray(parsed?.entries)) {
            batches.push(parsed.entries)
          }
          if (typeof parsed?.updated_at === "string" && parsed.updated_at > latestUpdatedAt) {
            latestUpdatedAt = parsed.updated_at
          }
        } catch {}
      }
    }

    return {
      version: 1,
      updated_at: latestUpdatedAt,
      entries: mergeBridgeLedgerLists(batches),
    }
  } catch {
    return empty
  }
}

async function loadBridgeTrueFitLedger(forceFresh = false): Promise<BridgeTrueFitLedgerFile> {
  if (!forceFresh && bridgeLedgerCache && Date.now() < bridgeLedgerCache.expiresAt) {
    return bridgeLedgerCache.data
  }
  if (!forceFresh && bridgeLedgerInFlight) {
    return bridgeLedgerInFlight
  }
  const run = loadBridgeTrueFitLedgerUncached()
  bridgeLedgerInFlight = run
  try {
    const data = await run
    bridgeLedgerCache = { data, expiresAt: Date.now() + BRIDGE_LEDGER_CACHE_TTL_MS }
    return data
  } finally {
    if (bridgeLedgerInFlight === run) bridgeLedgerInFlight = null
  }
}

async function saveBridgeTrueFitLedger(
  newEntries: BridgeTrueFitLedgerEntry[]
): Promise<boolean> {
  const client = getOpsServiceClient()
  if (!client) return false
  const latest = await loadBridgeTrueFitLedger(true)
  const mergedEntries = mergeBridgeLedgerLists([latest.entries, newEntries]).slice(0, 5000)
  const nowIso = new Date().toISOString()
  const payload: BridgeTrueFitLedgerFile = {
    version: 1,
    updated_at: nowIso,
    entries: mergedEntries,
  }
  const body = Buffer.from(JSON.stringify(payload, null, 2), "utf8")
  const snapshotPath = `${EMPLOYER_SHIELD_VAULT_DIR}/${BRIDGE_TRUEFIT_LEDGER_PREFIX}${Date.now()}_${crypto.randomBytes(3).toString("hex")}.json`

  const [snapRes, baseRes] = await Promise.all([
    client.storage.from(SHIELD_BUCKET).upload(snapshotPath, body, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    }),
    client.storage.from(SHIELD_BUCKET).upload(BRIDGE_TRUEFIT_LEDGER_PATH, body, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    }),
  ])

  if (!snapRes.error || !baseRes.error) {
    bridgeLedgerCache = { data: payload, expiresAt: Date.now() + BRIDGE_LEDGER_CACHE_TTL_MS }
  }

  try {
    const { data: list } = await client.storage
      .from(SHIELD_BUCKET)
      .list(EMPLOYER_SHIELD_VAULT_DIR, {
        limit: 100,
        search: BRIDGE_TRUEFIT_LEDGER_PREFIX,
        sortBy: { column: "name", order: "desc" },
      })
    const stalePaths = (list || [])
      .filter(
        (f) => f.name.startsWith(BRIDGE_TRUEFIT_LEDGER_PREFIX) && f.name.endsWith(".json")
      )
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(15)
      .map((f) => `${EMPLOYER_SHIELD_VAULT_DIR}/${f.name}`)
    if (stalePaths.length > 0) {
      await client.storage.from(SHIELD_BUCKET).remove(stalePaths)
    }
  } catch {}

  return Boolean(!snapRes.error || !baseRes.error)
}

export async function checkBridgeTrueFitStatus(params: {
  rawToken: string
  jobId: string
  mode: EmployerTalentShieldMode
  userId?: string | null
  userEmail?: string | null
  forceFresh?: boolean
}): Promise<{
  locked: boolean
  passed: boolean
  waived?: boolean
  passedMatchScore: number | null
}> {
  const cleanJobId = String(params.jobId || "").trim()
  if (!cleanJobId) {
    return { locked: false, passed: false, waived: false, passedMatchScore: null }
  }

  const tokenSha = isWellFormedEmployerTalentShieldToken(params.rawToken)
    ? hashEmployerToken(params.rawToken)
    : ""
  const uidHash = params.userId ? hashBridgeActorId(params.userId) : ""
  const emailHash = params.userEmail ? hashBridgeEmail(params.userEmail) : ""

  const ledger = await loadBridgeTrueFitLedger(Boolean(params.forceFresh))

  // 1. Evaluate locked_below_threshold entries (explicit employer_waived_floor overrides the lock)
  let waivedEntry: BridgeTrueFitLedgerEntry | null = null
  let unwaivedLocked = false

  for (const entry of ledger.entries) {
    if (entry.outcome !== "locked_below_threshold") continue
    const sameJob = entry.job_id === cleanJobId
    const matchesUser = sameJob && Boolean(uidHash) && entry.user_id_hash === uidHash
    const matchesEmail = sameJob && Boolean(emailHash) && entry.email_hash === emailHash
    const matchesSingleRecipientToken =
      params.mode === "outbound_sourcing" &&
      Boolean(tokenSha) &&
      entry.token_sha256 === tokenSha
    if (matchesUser || matchesEmail || matchesSingleRecipientToken) {
      if (entry.employer_waived_floor === true) {
        waivedEntry = entry
      } else {
        unwaivedLocked = true
      }
    }
  }

  if (waivedEntry) {
    return {
      locked: false,
      passed: true,
      waived: true,
      passedMatchScore: Math.round(Number(waivedEntry.match_score || 0)),
    }
  }

  if (unwaivedLocked) {
    return { locked: true, passed: false, waived: false, passedMatchScore: null }
  }

  // Also honor token-level lock flag on single-recipient outbound_sourcing records
  if (params.mode === "outbound_sourcing" && tokenSha) {
    const empVault = await loadEmployerShieldVault(Boolean(params.forceFresh))
    const rec = empVault.records.find((r) => r.token_sha256 === tokenSha)
    if (rec?.locked_below_threshold) {
      return { locked: true, passed: false, waived: false, passedMatchScore: null }
    }
  }

  // 2. Check for a verified >= 40% (or Mode 2 advisory) pre-Stripe pass bound to (user_id, job_id, token)
  if (uidHash && tokenSha) {
    const passEntry = ledger.entries.find(
      (entry) =>
        entry.outcome === "passed" &&
        entry.job_id === cleanJobId &&
        entry.user_id_hash === uidHash &&
        entry.token_sha256 === tokenSha &&
        (Number(entry.match_score || 0) >= 40 || entry.advisory_pass === true)
    )
    if (passEntry) {
      return {
        locked: false,
        passed: true,
        waived: false,
        passedMatchScore: Math.round(Number(passEntry.match_score)),
      }
    }
  }

  return { locked: false, passed: false, waived: false, passedMatchScore: null }
}

export async function waiveBridgeTrueFitFloorForApplicant(params: {
  jobId: string
  organizationId: string
  waivedByUserId: string
  userId?: string | null
  userEmail?: string | null
  rawToken?: string | null
  entryId?: string | null
}): Promise<{ ok: boolean; waivedCount: number; error?: string }> {
  const cleanJobId = String(params.jobId || "").trim()
  const cleanOrgId = String(params.organizationId || "").trim()
  const cleanWaivedBy = String(params.waivedByUserId || "").trim()
  if (!cleanJobId || !cleanOrgId || !cleanWaivedBy) {
    return { ok: false, waivedCount: 0, error: "Missing required waiver parameters." }
  }

  const uidHash = params.userId ? hashBridgeActorId(params.userId) : ""
  const emailHash = params.userEmail ? hashBridgeEmail(params.userEmail) : ""
  const tokenSha =
    params.rawToken && isWellFormedEmployerTalentShieldToken(params.rawToken)
      ? hashEmployerToken(params.rawToken)
      : ""
  const cleanEntryId = String(params.entryId || "").trim()

  if (!uidHash && !emailHash && !tokenSha && !cleanEntryId) {
    return { ok: false, waivedCount: 0, error: "Provide an applicant or entry identifier to waive." }
  }

  const ledger = await loadBridgeTrueFitLedger(true)
  const nowIso = new Date().toISOString()
  const updatedEntries: BridgeTrueFitLedgerEntry[] = []

  for (const entry of ledger.entries) {
    if (entry.job_id !== cleanJobId || entry.organization_id !== cleanOrgId) continue
    if (entry.outcome !== "locked_below_threshold") continue
    const matches =
      (Boolean(cleanEntryId) && entry.id === cleanEntryId) ||
      (Boolean(uidHash) && entry.user_id_hash === uidHash) ||
      (Boolean(emailHash) && entry.email_hash === emailHash) ||
      (Boolean(tokenSha) && entry.token_sha256 === tokenSha)

    if (matches) {
      updatedEntries.push({
        ...entry,
        employer_waived_floor: true,
        waived_at: nowIso,
        waived_by_user_id: cleanWaivedBy,
        updated_at: nowIso,
      })
    }
  }

  if (updatedEntries.length === 0) {
    return { ok: false, waivedCount: 0, error: "No matching locked entry found for this role." }
  }

  const saved = await saveBridgeTrueFitLedger(updatedEntries)
  if (!saved) {
    return { ok: false, waivedCount: 0, error: "Unable to persist waiver right now." }
  }

  return { ok: true, waivedCount: updatedEntries.length }
}

export function computeBridgeLedgerEntryId(params: {
  jobId: string
  userId: string
  rawToken: string
}): string {
  const cleanJobId = String(params.jobId || "").trim()
  const uidHash = hashBridgeActorId(params.userId)
  const tokenSha = hashEmployerToken(params.rawToken)
  return (
    "btf_" +
    crypto
      .createHash("sha256")
      .update(`${cleanJobId}:${uidHash}:${tokenSha}`)
      .digest("hex")
      .slice(0, 20)
  )
}

export async function claimBridgeHeldReviewNotification(
  entryId: string
): Promise<boolean> {
  const cleanId = String(entryId || "").trim()
  if (!cleanId) return false
  const ledger = await loadBridgeTrueFitLedger(true)
  const entry = ledger.entries.find((e) => e.id === cleanId)
  if (!entry) return false
  if (entry.held_review_notified_at) return false
  const nowIso = new Date().toISOString()
  await saveBridgeTrueFitLedger([
    {
      ...entry,
      held_review_notified_at: nowIso,
      updated_at: nowIso,
    },
  ])
  return true
}

export async function recordBridgeTrueFitOutcome(params: {
  rawToken: string
  jobId: string
  organizationId: string
  mode: EmployerTalentShieldMode
  userId: string
  userEmail?: string | null
  outcome: "passed" | "locked_below_threshold"
  matchScore: number
  advisoryPass?: boolean
}): Promise<boolean> {
  if (!isWellFormedEmployerTalentShieldToken(params.rawToken)) return false
  const cleanJobId = String(params.jobId || "").trim()
  const cleanOrgId = String(params.organizationId || "").trim()
  const uidHash = hashBridgeActorId(params.userId)
  if (!cleanJobId || !cleanOrgId || !uidHash) return false

  const tokenSha = hashEmployerToken(params.rawToken)
  const emailHash = hashBridgeEmail(params.userEmail)
  const nowIso = new Date().toISOString()
  const cleanScore = Math.max(0, Math.min(100, Math.round(Number(params.matchScore || 0))))

  // Deterministic entry ID per (job, user, token) so concurrent saves collapse cleanly
  const entryId = computeBridgeLedgerEntryId({
    jobId: cleanJobId,
    userId: params.userId,
    rawToken: params.rawToken,
  })

  const entry: BridgeTrueFitLedgerEntry = {
    id: entryId,
    job_id: cleanJobId,
    organization_id: cleanOrgId,
    user_id_hash: uidHash,
    email_hash: emailHash,
    token_sha256: tokenSha,
    mode: params.mode,
    outcome: params.outcome,
    match_score: cleanScore,
    created_at: nowIso,
    updated_at: nowIso,
    ...(params.advisoryPass ? { advisory_pass: true } : {}),
  }

  const saved = await saveBridgeTrueFitLedger([entry])

  if (params.outcome === "locked_below_threshold") {
    await recordEmployerTalentShieldBelowThresholdCheck({
      rawToken: params.rawToken,
      matchScore: cleanScore,
      lockSingleRecipientToken: params.mode === "outbound_sourcing",
    })
  }

  return saved
}

// ============================================================================
// UNIFIED 30-DAY CYCLE, ROLE BRIDGE METADATA & PROFESSIONAL DIRECTORY HELPERS
// ============================================================================

export const BRIDGE_PIPELINE_EXCLUSIVITY_DAYS = 30
export const BRIDGE_ROLE_FRESHNESS_DAYS = 30
export const PRO_AVAILABILITY_HEARTBEAT_DAYS = 30

const MS_PER_DAY = 24 * 60 * 60 * 1000

export type BridgeGateMode =
  | "credit_shield"
  | "advisory_score_verify"
  | "identity_fast_pass"

export interface RoleBridgeJobMeta {
  bridge_gate_mode: BridgeGateMode
  post_verify_redirect_url: string | null
  dossier_notify_email: string | null
  dossier_webhook_url: string | null
  mirror_to_directory: boolean
  last_bridge_activity_at: string | null
}

export interface ProfessionalBridgeMeta {
  exclusivity_org_id: string | null
  discoverable_after: string | null
  mask_name_in_search: boolean
  availability_confirmed_at: string | null
  legal_name_match_status: LegalNameMatchStatus | null
  legal_name_match_checked_at: string | null
}

export function normalizeBridgeGateMode(input: unknown): BridgeGateMode {
  if (input === "advisory_score_verify" || input === "identity_fast_pass") {
    return input
  }
  return "credit_shield"
}

function isPrivateOrLocalIpv4(host: string): boolean {
  // Reject integer/hex/octal single-token IPv4 forms (e.g., 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return true

  const parts = host.split(".")
  if (parts.length !== 4) return false
  const octets: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false
    // Reject leading-zero octal ambiguity (e.g. 0177.0.0.1)
    if (part.length > 1 && part.startsWith("0")) return true
    const num = Number(part)
    if (!Number.isInteger(num) || num < 0 || num > 255) return false
    octets.push(num)
  }

  const [a, b] = octets
  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8 (RFC1918)
  if (a === 127) return true // 127.0.0.0/8 (Loopback)
  if (a === 169 && b === 254) return true // 169.254.0.0/16 (Link-local / AWS/GCP metadata)
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true // 192.168.0.0/16 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true // 100.64.0.0/10 (CGNAT)
  if (a === 198 && (b === 18 || b === 19)) return true // 198.18.0.0/15 (Benchmarking)
  if (a >= 224) return true // Multicast & reserved
  return false
}

function isPrivateOrLocalIpv6(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, "").toLowerCase()
  if (!bare.includes(":")) return false
  if (bare === "::" || bare === "::1") return true
  if (bare.startsWith("fe80:") || bare.startsWith("fe80")) return true // Link-local
  if (bare.startsWith("fc") || bare.startsWith("fd")) return true // Unique local (ULA)
  if (bare.startsWith("::ffff:")) {
    const mapped = bare.slice("::ffff:".length)
    if (isPrivateOrLocalIpv4(mapped)) return true
  }
  return false
}

/**
 * Validates and normalizes an external HTTPS URL with strict SSRF & XSS protections.
 * Allows ONLY valid `https://` URLs (max 2048 chars), rejecting `javascript:`, `data:`,
 * `http://`, localhost, RFC1918 private IPs, link-local/cloud metadata IPs, and `.local`/internal hosts.
 */
export function sanitizeExternalHttpsUrl(input: unknown): string | null {
  if (typeof input !== "string") return null
  const trimmed = input.trim()
  if (!trimmed || trimmed.length > 2048) return null
  if (/[\r\n\t\0]/.test(trimmed)) return null

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }

  if (parsed.protocol !== "https:") return null
  if (parsed.username || parsed.password) return null

  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, "")
  if (!rawHost) return null

  if (
    rawHost === "localhost" ||
    rawHost.endsWith(".localhost") ||
    rawHost.endsWith(".local") ||
    rawHost.endsWith(".internal") ||
    rawHost.endsWith(".lan") ||
    rawHost.endsWith(".home.arpa") ||
    rawHost === "metadata" ||
    rawHost === "metadata.google.internal"
  ) {
    return null
  }

  if (isPrivateOrLocalIpv6(rawHost)) return null
  if (isPrivateOrLocalIpv4(rawHost)) return null

  // Require a public multi-label hostname (reject single-label intranet hosts like https://intranet)
  if (!rawHost.includes(".") && !rawHost.includes(":")) return null

  const normalized = parsed.toString()
  if (normalized.length > 2048) return null
  return normalized
}

export function sanitizeBasicEmail(input: unknown): string | null {
  if (typeof input !== "string") return null
  const trimmed = input.trim().toLowerCase()
  if (!trimmed || trimmed.length > 254) return null
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(trimmed)) return null
  return trimmed
}

export function computeExclusivityUntilIso(fromDate: Date = new Date()): string {
  const baseMs = Number.isNaN(fromDate.getTime()) ? Date.now() : fromDate.getTime()
  return new Date(baseMs + BRIDGE_PIPELINE_EXCLUSIVITY_DAYS * MS_PER_DAY).toISOString()
}

export function isProfessionalInSponsorExclusivity(
  ssMeta: Partial<ProfessionalBridgeMeta> | Record<string, any> | null | undefined,
  viewerOrgId?: string | null,
  now: Date = new Date()
): boolean {
  if (!ssMeta || typeof ssMeta !== "object") return false
  const discoverableAfter =
    typeof ssMeta.discoverable_after === "string" ? ssMeta.discoverable_after.trim() : ""
  if (!discoverableAfter) return false

  const discoverableMs = new Date(discoverableAfter).getTime()
  const nowMs = Number.isNaN(now.getTime()) ? Date.now() : now.getTime()
  if (Number.isNaN(discoverableMs) || discoverableMs <= nowMs) {
    return false
  }

  const exclusivityOrgId =
    typeof ssMeta.exclusivity_org_id === "string" ? ssMeta.exclusivity_org_id.trim() : ""
  const cleanViewerOrgId = typeof viewerOrgId === "string" ? viewerOrgId.trim() : ""
  if (exclusivityOrgId && cleanViewerOrgId && exclusivityOrgId === cleanViewerOrgId) {
    return false
  }

  return true
}

export function isMirroredRoleFresh(
  ssJobMeta: Partial<RoleBridgeJobMeta> | Record<string, any> | null | undefined,
  jobCreatedAt?: string | null,
  now: Date = new Date()
): boolean {
  if (ssJobMeta && ssJobMeta.mirror_to_directory === false) {
    return false
  }
  const timestamp =
    (typeof ssJobMeta?.last_bridge_activity_at === "string" &&
      ssJobMeta.last_bridge_activity_at.trim()) ||
    (typeof jobCreatedAt === "string" && jobCreatedAt.trim()) ||
    ""
  if (!timestamp) return false

  const tsMs = new Date(timestamp).getTime()
  const nowMs = Number.isNaN(now.getTime()) ? Date.now() : now.getTime()
  if (Number.isNaN(tsMs)) return false

  return nowMs - tsMs <= BRIDGE_ROLE_FRESHNESS_DAYS * MS_PER_DAY
}

export function isProfessionalAvailabilityFresh(
  ssMeta: Partial<ProfessionalBridgeMeta> | Record<string, any> | null | undefined,
  profileUpdatedAt?: string | null,
  now: Date = new Date()
): boolean {
  const timestamp =
    (typeof ssMeta?.availability_confirmed_at === "string" &&
      ssMeta.availability_confirmed_at.trim()) ||
    (typeof profileUpdatedAt === "string" && profileUpdatedAt.trim()) ||
    ""
  if (!timestamp) return false

  const tsMs = new Date(timestamp).getTime()
  const nowMs = Number.isNaN(now.getTime()) ? Date.now() : now.getTime()
  if (Number.isNaN(tsMs)) return false

  return nowMs - tsMs <= PRO_AVAILABILITY_HEARTBEAT_DAYS * MS_PER_DAY
}

export function parseRoleBridgeJobMeta(
  rawMeta?: Record<string, any> | null
): RoleBridgeJobMeta {
  const meta = rawMeta && typeof rawMeta === "object" ? rawMeta : {}
  return {
    bridge_gate_mode: normalizeBridgeGateMode(meta.bridge_gate_mode),
    post_verify_redirect_url: sanitizeExternalHttpsUrl(meta.post_verify_redirect_url),
    dossier_notify_email: sanitizeBasicEmail(meta.dossier_notify_email),
    dossier_webhook_url: sanitizeExternalHttpsUrl(meta.dossier_webhook_url),
    mirror_to_directory: meta.mirror_to_directory !== false,
    last_bridge_activity_at:
      typeof meta.last_bridge_activity_at === "string" && meta.last_bridge_activity_at.trim()
        ? meta.last_bridge_activity_at.trim()
        : null,
  }
}

export function extractRoleBridgeJobMeta(structuredRequirements: unknown): RoleBridgeJobMeta {
  const list = Array.isArray(structuredRequirements) ? structuredRequirements : []
  const rawMeta =
    list.find((item: any) => item && typeof item === "object" && item._ss_job_meta) || null
  return parseRoleBridgeJobMeta(rawMeta)
}

export function mergeRoleBridgeJobMeta(
  existingStructuredRequirements: unknown,
  patch: Partial<RoleBridgeJobMeta>
): any[] {
  const list = Array.isArray(existingStructuredRequirements)
    ? existingStructuredRequirements
    : []
  const existingMeta =
    list.find((item: any) => item && typeof item === "object" && item._ss_job_meta) || {}
  const filtered = list.filter(
    (item: any) => !(item && typeof item === "object" && item._ss_job_meta)
  )

  const sanitizedPatch: Partial<RoleBridgeJobMeta> = {}
  if (patch.bridge_gate_mode !== undefined) {
    sanitizedPatch.bridge_gate_mode = normalizeBridgeGateMode(patch.bridge_gate_mode)
  }
  if (patch.post_verify_redirect_url !== undefined) {
    sanitizedPatch.post_verify_redirect_url = sanitizeExternalHttpsUrl(
      patch.post_verify_redirect_url
    )
  }
  if (patch.dossier_notify_email !== undefined) {
    sanitizedPatch.dossier_notify_email = sanitizeBasicEmail(patch.dossier_notify_email)
  }
  if (patch.dossier_webhook_url !== undefined) {
    sanitizedPatch.dossier_webhook_url = sanitizeExternalHttpsUrl(patch.dossier_webhook_url)
  }
  if (patch.mirror_to_directory !== undefined) {
    sanitizedPatch.mirror_to_directory = patch.mirror_to_directory !== false
  }
  if (patch.last_bridge_activity_at !== undefined) {
    sanitizedPatch.last_bridge_activity_at =
      typeof patch.last_bridge_activity_at === "string" && patch.last_bridge_activity_at.trim()
        ? patch.last_bridge_activity_at.trim()
        : null
  }

  return [
    ...filtered,
    {
      ...existingMeta,
      _ss_job_meta: true,
      ...sanitizedPatch,
    },
  ]
}

export function extractProfessionalBridgeMeta(
  structuredSkills: unknown
): ProfessionalBridgeMeta {
  const list = Array.isArray(structuredSkills) ? structuredSkills : []
  const rawMeta =
    list.find((item: any) => item && typeof item === "object" && item._ss_meta) || {}

  const rawLegalStatus = rawMeta.legal_name_match_status
  const legalStatus: LegalNameMatchStatus | null =
    rawLegalStatus === "exact_match" ||
    rawLegalStatus === "variant_or_last_name_match" ||
    rawLegalStatus === "different_name_review" ||
    rawLegalStatus === "unavailable"
      ? rawLegalStatus
      : null

  return {
    exclusivity_org_id:
      typeof rawMeta.exclusivity_org_id === "string" && rawMeta.exclusivity_org_id.trim()
        ? rawMeta.exclusivity_org_id.trim()
        : null,
    discoverable_after:
      typeof rawMeta.discoverable_after === "string" && rawMeta.discoverable_after.trim()
        ? rawMeta.discoverable_after.trim()
        : null,
    mask_name_in_search: Boolean(rawMeta.mask_name_in_search === true),
    availability_confirmed_at:
      typeof rawMeta.availability_confirmed_at === "string" &&
      rawMeta.availability_confirmed_at.trim()
        ? rawMeta.availability_confirmed_at.trim()
        : null,
    legal_name_match_status: legalStatus,
    legal_name_match_checked_at:
      typeof rawMeta.legal_name_match_checked_at === "string" &&
      rawMeta.legal_name_match_checked_at.trim()
        ? rawMeta.legal_name_match_checked_at.trim()
        : null,
  }
}

export function mergeProfessionalBridgeMeta(
  existingStructuredSkills: unknown,
  patch: Partial<ProfessionalBridgeMeta>
): any[] {
  const list = Array.isArray(existingStructuredSkills) ? existingStructuredSkills : []
  const existingMeta =
    list.find((item: any) => item && typeof item === "object" && item._ss_meta) || {}
  const filtered = list.filter(
    (item: any) => !(item && typeof item === "object" && item._ss_meta)
  )

  const nextMeta: Record<string, any> = {
    ...existingMeta,
    _ss_meta: true,
  }

  if (patch.exclusivity_org_id !== undefined) {
    nextMeta.exclusivity_org_id =
      typeof patch.exclusivity_org_id === "string" && patch.exclusivity_org_id.trim()
        ? patch.exclusivity_org_id.trim()
        : null
  }
  if (patch.discoverable_after !== undefined) {
    nextMeta.discoverable_after =
      typeof patch.discoverable_after === "string" && patch.discoverable_after.trim()
        ? patch.discoverable_after.trim()
        : null
  }
  if (patch.mask_name_in_search !== undefined) {
    nextMeta.mask_name_in_search = Boolean(patch.mask_name_in_search)
  }
  if (patch.availability_confirmed_at !== undefined) {
    nextMeta.availability_confirmed_at =
      typeof patch.availability_confirmed_at === "string" &&
      patch.availability_confirmed_at.trim()
        ? patch.availability_confirmed_at.trim()
        : null
  }
  if (patch.legal_name_match_status !== undefined) {
    nextMeta.legal_name_match_status = patch.legal_name_match_status ?? null
  }
  if (patch.legal_name_match_checked_at !== undefined) {
    nextMeta.legal_name_match_checked_at =
      typeof patch.legal_name_match_checked_at === "string" &&
      patch.legal_name_match_checked_at.trim()
        ? patch.legal_name_match_checked_at.trim()
        : null
  }

  return [...filtered, nextMeta]
}

// ============================================================================
// SIGNED 1-CLICK FLOOR WAIVER & EXTERNAL REDIRECT URL HELPERS
// ============================================================================

export const WAIVE_FLOOR_LINK_TTL_DAYS = 30

function getWaiveFloorHmacSecret(): Buffer {
  const raw =
    cleanSecret(process.env.SHIELD_HMAC_SECRET) ||
    cleanSecret(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanSecret(process.env.STRIPE_SECRET_KEY)
  if (!raw) {
    throw new Error("Missing HMAC secret for Verified Hiring Bridge waiver links.")
  }
  return crypto
    .createHash("sha256")
    .update("ss_bridge_waive_floor_v1:" + raw)
    .digest()
}

function buildWaiveFloorCanonicalPayload(fields: {
  jobId: string
  organizationId: string
  ledgerEntryId: string
  bridgeToken: string
  userId: string
  exp: number
}): string {
  return [
    "v1",
    fields.jobId,
    fields.organizationId,
    fields.ledgerEntryId,
    fields.bridgeToken,
    fields.userId,
    String(fields.exp),
  ].join("|")
}

export function signBridgeWaiveFloorParams(params: {
  jobId: string
  organizationId: string
  ledgerEntryId: string
  bridgeToken: string
  userId: string
  exp?: number
}): {
  jobId: string
  orgId: string
  entryId: string
  token: string
  uid: string
  exp: string
  sig: string
  queryString: string
} {
  const jobId = String(params.jobId || "").trim()
  const organizationId = String(params.organizationId || "").trim()
  const ledgerEntryId = String(params.ledgerEntryId || "").trim()
  const bridgeToken = String(params.bridgeToken || "").trim()
  const userId = String(params.userId || "").trim()
  const exp =
    typeof params.exp === "number" && Number.isFinite(params.exp)
      ? Math.floor(params.exp)
      : Math.floor(Date.now() / 1000) + WAIVE_FLOOR_LINK_TTL_DAYS * 24 * 60 * 60

  const canonical = buildWaiveFloorCanonicalPayload({
    jobId,
    organizationId,
    ledgerEntryId,
    bridgeToken,
    userId,
    exp,
  })
  const sig = crypto
    .createHmac("sha256", getWaiveFloorHmacSecret())
    .update(canonical)
    .digest("base64url")

  const qs = new URLSearchParams({
    jobId,
    orgId: organizationId,
    entryId: ledgerEntryId,
    token: bridgeToken,
    uid: userId,
    exp: String(exp),
    sig,
  })

  return {
    jobId,
    orgId: organizationId,
    entryId: ledgerEntryId,
    token: bridgeToken,
    uid: userId,
    exp: String(exp),
    sig,
    queryString: qs.toString(),
  }
}

export function verifyBridgeWaiveFloorParams(
  params: {
    jobId?: string | null
    orgId?: string | null
    entryId?: string | null
    token?: string | null
    uid?: string | null
    exp?: string | number | null
    sig?: string | null
  },
  nowMs: number = Date.now()
): {
  valid: boolean
  reason?: string
  data?: {
    jobId: string
    organizationId: string
    ledgerEntryId: string
    bridgeToken: string
    userId: string
    exp: number
  }
} {
  const jobId = String(params.jobId || "").trim()
  const organizationId = String(params.orgId || "").trim()
  const ledgerEntryId = String(params.entryId || "").trim()
  const bridgeToken = String(params.token || "").trim()
  const userId = String(params.uid || "").trim()
  const expNum = Number(params.exp)
  const sig = String(params.sig || "").trim()

  if (!jobId || !organizationId || !ledgerEntryId || !bridgeToken || !userId || !sig) {
    return { valid: false, reason: "Missing required waiver link parameters." }
  }
  if (!Number.isFinite(expNum) || expNum <= 0) {
    return { valid: false, reason: "Invalid expiration timestamp." }
  }
  if (expNum * 1000 <= nowMs) {
    return { valid: false, reason: "This waiver link has expired." }
  }

  let expectedSig: string
  try {
    const canonical = buildWaiveFloorCanonicalPayload({
      jobId,
      organizationId,
      ledgerEntryId,
      bridgeToken,
      userId,
      exp: Math.floor(expNum),
    })
    expectedSig = crypto
      .createHmac("sha256", getWaiveFloorHmacSecret())
      .update(canonical)
      .digest("base64url")
  } catch {
    return { valid: false, reason: "Unable to verify signature." }
  }

  const providedBuf = Buffer.from(sig, "utf8")
  const expectedBuf = Buffer.from(expectedSig, "utf8")
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return { valid: false, reason: "Invalid or tampered waiver signature." }
  }

  return {
    valid: true,
    data: {
      jobId,
      organizationId,
      ledgerEntryId,
      bridgeToken,
      userId,
      exp: Math.floor(expNum),
    },
  }
}

/**
 * Safely appends `ss_verified=1` and `ss_ref=<referenceId>` to a validated external HTTPS URL
 * while preserving any existing query parameters (e.g. `?month=2026-12`).
 */
export function appendBridgeRedirectParams(
  rawUrl: string | null | undefined,
  referenceId: string
): string | null {
  const safe = sanitizeExternalHttpsUrl(rawUrl)
  if (!safe) return null
  try {
    const parsed = new URL(safe)
    parsed.searchParams.set("ss_verified", "1")
    if (referenceId && referenceId.trim()) {
      parsed.searchParams.set("ss_ref", referenceId.trim())
    }
    const finalUrl = parsed.toString()
    return finalUrl.length <= 2048 ? finalUrl : null
  } catch {
    return null
  }
}
