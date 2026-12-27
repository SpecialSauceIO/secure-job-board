import crypto from "crypto"
import { createClient } from "@supabase/supabase-js"

const OPS_BUCKET = "resumes"
const OPS_VAULT_DIR = "_isolated_ops_control_plane"
const OPS_VAULT_PREFIX = "ops_vault_v2_"
const OPS_VAULT_PATH = "_isolated_ops_control_plane/ops_vault_v2.json"

function cleanEnv(val?: string | null): string {
  if (!val) return ""
  return val.trim().replace(/^["']+|["']+$/g, "").trim()
}

function getOpsVaultEncryptionKey(): Buffer | null {
  const secret = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!secret) return null
  return crypto.createHash("sha256").update(`specialsauce-ops-vault-v1:${secret}`).digest()
}

function parseOpsVaultJson(rawText: string): any {
  const parsed = JSON.parse(rawText)
  if (parsed && typeof parsed === "object" && parsed.__enc === "aes-256-gcm-v1") {
    const key = getOpsVaultEncryptionKey()
    if (!key) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY for Ops Vault decryption")
    const ivBuf = Buffer.from(String(parsed.iv || ""), "base64")
    const tagBuf = Buffer.from(String(parsed.tag || ""), "base64")
    if (ivBuf.length !== 12 || tagBuf.length !== 16) {
      throw new Error("Invalid AES-256-GCM IV or auth tag length for Ops Vault")
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, ivBuf, { authTagLength: 16 })
    decipher.setAuthTag(tagBuf)
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(String(parsed.ciphertext || ""), "base64")),
      decipher.final(),
    ]).toString("utf-8")
    return JSON.parse(decrypted)
  }
  return parsed
}

function serializeOpsVaultBuffer(vault: unknown): Buffer {
  const plaintext = JSON.stringify(vault, null, 2)
  const key = getOpsVaultEncryptionKey()
  if (!key) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY for Ops Vault encryption")
  }
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 })
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf-8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.from(
    JSON.stringify({
      __enc: "aes-256-gcm-v1",
      iv: iv.toString("base64"),
      tag: tag.toString("base64"),
      ciphertext: ciphertext.toString("base64"),
    }),
    "utf-8"
  )
}

export function getOpsServiceClient() {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const key = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
        }),
    },
  })
}

export interface FoundingEmployerRedemption {
  org_id: string
  domain: string
  ein_hash: string
  admin_user_id: string
  redeemed_at: string
  launch_role_id: string | null
  launch_role_consumed_at: string | null
}

export interface FoundingEmployerOfferConfig {
  enabled: boolean
  max_orgs: number
  sponsored_bridge_checks_per_role: number
  updated_at: string
  redemptions: FoundingEmployerRedemption[]
}

export interface PublicFoundingEmployerOfferSummary {
  enabled: boolean
  maxOrgs: number
  claimedCount: number
  remainingSlots: number
  isAvailable: boolean
  sponsoredBridgeChecksPerRole: number
}

export const DEFAULT_FOUNDING_EMPLOYER_OFFER: FoundingEmployerOfferConfig = {
  enabled: true,
  max_orgs: 100,
  sponsored_bridge_checks_per_role: 10,
  updated_at: "2026-01-01T00:00:00.000Z",
  redemptions: [],
}

export type InstitutionalOrgCategory =
  | "higher_education"
  | "workforce_board"
  | "nonprofit_veteran"

export type InstitutionalPackageKey =
  | "campus_pilot"
  | "regional_pack"
  | "workforce_board_pack"

export type InstitutionalBlockStatus =
  | "pending_payment"
  | "pending_review"
  | "active"
  | "paused"
  | "rejected_refunded"

export interface InstitutionalProRedemption {
  redemption_id: string
  user_id: string
  email: string
  display_name?: string
  redeemed_at: string
  expires_at: string
  sponsored_until: string
  status: "active" | "revoked" | "expired"
  id_verified: boolean
  identity_verified: boolean
  id_check_consumed: boolean
  revoked_at: string | null
  revoked_reason: string | null
  updated_at: string
}

export interface InstitutionalEmployerRedemption {
  redemption_id: string
  user_id: string
  redeemed_by_user_id: string
  org_id: string | null
  org_name: string
  official_domain: string
  contact_email: string
  redeemed_at: string
  status: "active" | "revoked"
  role_published: boolean
  id_checks_consumed: number
  revoked_at: string | null
  revoked_reason: string | null
  updated_at: string
}

export type InstitutionalEntityIdType = "ein" | "ipeds" | "gov_agency_id"

export interface InstitutionalCollaborator {
  collaborator_id: string
  email: string
  name: string
  role: "coordinator"
  status: "active" | "removed"
  added_by_email: string
  added_at: string
  updated_at: string
}

export function getCollaboratorCapForPackage(packageKey: InstitutionalPackageKey): number {
  if (packageKey === "workforce_board_pack") return 15
  if (packageKey === "regional_pack") return 10
  return 5
}

export interface InstitutionalBlock {
  block_id: string
  org_name: string
  org_category: InstitutionalOrgCategory
  official_domain: string
  website_url: string
  contact_name: string
  contact_title: string
  contact_email: string
  user_id: string
  no_fee_attestation: boolean
  entity_identifier: string
  entity_identifier_type: InstitutionalEntityIdType
  department_or_program: string
  street_address: string
  address_line2: string
  city: string
  state: string
  zip_code: string
  city_state: string
  contact_phone: string
  verification_url: string
  program_use_summary: string
  email_domain: string
  domain_matches_website: boolean
  is_public_institutional_tld: boolean
  dns_mx_valid: boolean
  verification_notes: string
  package_key: InstitutionalPackageKey
  amount_cents: 225000 | 445000 | 945000
  pro_seats_total: number
  emp_passes_total: number
  pro_code: string
  emp_code: string
  pro_code_paused: boolean
  emp_code_paused: boolean
  pro_code_rotated_at: string | null
  emp_code_rotated_at: string | null
  revoked_codes: string[]
  allowed_email_domains: string[]
  allowed_employer_domains: string[]
  collaborators: InstitutionalCollaborator[]
  status: InstitutionalBlockStatus
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  paid_at: string | null
  approved_at: string | null
  approved_by: string | null
  refunded_at: string | null
  rejection_reason: string | null
  ops_ticket_id?: string | null
  archived?: boolean
  created_at: string
  updated_at: string
  pro_redemptions: InstitutionalProRedemption[]
  employer_redemptions: InstitutionalEmployerRedemption[]
}

export const INSTITUTIONAL_PACKAGE_CATALOG: Record<
  InstitutionalPackageKey,
  {
    key: InstitutionalPackageKey
    name: string
    amount_cents: 225000 | 445000 | 945000
    price_formatted: string
    pro_seats_total: number
    emp_passes_total: number
    summary: string
  }
> = {
  campus_pilot: {
    key: "campus_pilot",
    name: "Campus & Chapter Pilot",
    amount_cents: 225000,
    price_formatted: "$2,250",
    pro_seats_total: 50,
    emp_passes_total: 10,
    summary: "50 Sponsored Professional Seats (90 days) + 10 Founding Employer Passes",
  },
  regional_pack: {
    key: "regional_pack",
    name: "Regional Program Pack",
    amount_cents: 445000,
    price_formatted: "$4,450",
    pro_seats_total: 100,
    emp_passes_total: 15,
    summary: "100 Sponsored Professional Seats (90 days) + 15 Founding Employer Passes",
  },
  workforce_board_pack: {
    key: "workforce_board_pack",
    name: "Workforce Board Pack",
    amount_cents: 945000,
    price_formatted: "$9,450",
    pro_seats_total: 225,
    emp_passes_total: 30,
    summary: "225 Sponsored Professional Seats (90 days) + 30 Founding Employer Passes",
  },
}

export function normalizeInstitutionalBlock(raw: any): InstitutionalBlock | null {
  if (!raw || typeof raw !== "object" || !String(raw.block_id || "").trim()) {
    return null
  }
  const pkgKey: InstitutionalPackageKey =
    raw.package_key === "regional_pack" || raw.package_key === "workforce_board_pack"
      ? raw.package_key
      : "campus_pilot"
  const pkgDef = INSTITUTIONAL_PACKAGE_CATALOG[pkgKey]
  const cat: InstitutionalOrgCategory =
    raw.org_category === "workforce_board" || raw.org_category === "nonprofit_veteran"
      ? raw.org_category
      : "higher_education"
  const validStatuses: InstitutionalBlockStatus[] = [
    "pending_payment",
    "pending_review",
    "active",
    "paused",
    "rejected_refunded",
  ]
  const status: InstitutionalBlockStatus = validStatuses.includes(raw.status)
    ? raw.status
    : "pending_payment"

  const allowedDomains: string[] = Array.isArray(raw.allowed_email_domains)
    ? Array.from(
        new Set<string>(
          raw.allowed_email_domains
            .map((d: any) =>
              String(d || "")
                .trim()
                .toLowerCase()
                .replace(/^@+/, "")
                .replace(/^https?:\/\//, "")
                .replace(/^www\./, "")
                .split("/")[0]
            )
            .filter((d: string) => Boolean(d && d.includes(".")))
        )
      )
    : []

  const allowedEmployerDomains: string[] = Array.isArray(raw.allowed_employer_domains)
    ? Array.from(
        new Set<string>(
          raw.allowed_employer_domains
            .map((d: any) =>
              String(d || "")
                .trim()
                .toLowerCase()
                .replace(/^@+/, "")
                .replace(/^https?:\/\//, "")
                .replace(/^www\./, "")
                .split("/")[0]
            )
            .filter((d: string) => Boolean(d && d.includes(".")))
        )
      )
    : []

  const collaborators: InstitutionalCollaborator[] = Array.isArray(raw.collaborators)
    ? raw.collaborators
        .filter((c: any) => c && String(c.email || "").trim().includes("@"))
        .map((c: any) => {
          const email = String(c.email || "").trim().toLowerCase()
          const addedAt = String(c.added_at || new Date(0).toISOString())
          return {
            collaborator_id: String(c.collaborator_id || `collab_${email.replace(/[^a-z0-9]/g, "").slice(0, 12)}`).trim(),
            email,
            name: String(c.name || email.split("@")[0] || "Coordinator").trim(),
            role: "coordinator" as const,
            status: c.status === "removed" ? "removed" : "active",
            added_by_email: String(c.added_by_email || "").trim().toLowerCase(),
            added_at: addedAt,
            updated_at: String(c.updated_at || addedAt),
          }
        })
    : []

  const proRedemptions: InstitutionalProRedemption[] = Array.isArray(raw.pro_redemptions)
    ? raw.pro_redemptions
        .filter((r: any) => r && (String(r.user_id || "").trim() || String(r.redemption_id || "").trim()))
        .map((r: any) => {
          const uid = String(r.user_id || "").trim()
          const redeemedAt = String(r.redeemed_at || new Date(0).toISOString())
          const expiresAt = String(r.expires_at || r.sponsored_until || new Date(0).toISOString())
          const verified = Boolean(r.id_verified ?? r.identity_verified)
          const statusVal: "active" | "revoked" | "expired" =
            r.status === "revoked" || r.status === "expired" ? r.status : "active"
          return {
            redemption_id: String(r.redemption_id || `pro_${uid}`).trim(),
            user_id: uid,
            email: String(r.email || "").trim().toLowerCase(),
            display_name: r.display_name ? String(r.display_name).trim() : undefined,
            redeemed_at: redeemedAt,
            expires_at: expiresAt,
            sponsored_until: expiresAt,
            status: statusVal,
            id_verified: verified,
            identity_verified: verified,
            id_check_consumed: Boolean(r.id_check_consumed ?? verified),
            revoked_at: r.revoked_at ? String(r.revoked_at) : null,
            revoked_reason: r.revoked_reason ? String(r.revoked_reason).trim() : null,
            updated_at: String(r.updated_at || r.revoked_at || redeemedAt),
          }
        })
    : []

  const empRedemptions: InstitutionalEmployerRedemption[] = Array.isArray(raw.employer_redemptions)
    ? raw.employer_redemptions
        .filter((r: any) => r && (String(r.org_id || "").trim() || String(r.user_id || r.redeemed_by_user_id || "").trim() || String(r.redemption_id || "").trim()))
        .map((r: any) => {
          const orgId = r.org_id ? String(r.org_id).trim() : null
          const uid = String(r.user_id || r.redeemed_by_user_id || "").trim()
          const redeemedAt = String(r.redeemed_at || new Date(0).toISOString())
          const statusVal: "active" | "revoked" = r.status === "revoked" ? "revoked" : "active"
          return {
            redemption_id: String(r.redemption_id || `emp_${orgId || uid}`).trim(),
            user_id: uid,
            redeemed_by_user_id: uid,
            org_id: orgId,
            org_name: String(r.org_name || "").trim(),
            official_domain: String(r.official_domain || "").trim().toLowerCase(),
            contact_email: String(r.contact_email || "").trim().toLowerCase(),
            redeemed_at: redeemedAt,
            status: statusVal,
            role_published: Boolean(r.role_published),
            id_checks_consumed: Math.max(0, Math.floor(Number(r.id_checks_consumed) || 0)),
            revoked_at: r.revoked_at ? String(r.revoked_at) : null,
            revoked_reason: r.revoked_reason ? String(r.revoked_reason).trim() : null,
            updated_at: String(r.updated_at || r.revoked_at || redeemedAt),
          }
        })
    : []

  const revokedCodes: string[] = Array.isArray(raw.revoked_codes)
    ? Array.from(
        new Set<string>(
          raw.revoked_codes
            .map((c: any) => String(c || "").trim().toUpperCase())
            .filter(Boolean)
        )
      )
    : []

  const createdAt = String(raw.created_at || new Date(0).toISOString())
  const updatedAt = String(raw.updated_at || createdAt)
  const entityIdType: InstitutionalEntityIdType =
    raw.entity_identifier_type === "ipeds" || raw.entity_identifier_type === "gov_agency_id"
      ? raw.entity_identifier_type
      : "ein"
  const normContactEmail = String(raw.contact_email || "").trim().toLowerCase()
  const normOfficialDomain = String(raw.official_domain || "").trim().toLowerCase()
  const fallbackEmailDomain = normContactEmail.includes("@")
    ? normContactEmail.split("@")[1]?.trim() || ""
    : ""

  return {
    block_id: String(raw.block_id).trim(),
    org_name: String(raw.org_name || "").trim(),
    org_category: cat,
    official_domain: normOfficialDomain,
    website_url: String(raw.website_url || "").trim(),
    contact_name: String(raw.contact_name || "").trim(),
    contact_title: String(raw.contact_title || "").trim(),
    contact_email: normContactEmail,
    user_id: String(raw.user_id || "").trim(),
    no_fee_attestation: Boolean(raw.no_fee_attestation),
    entity_identifier: String(raw.entity_identifier || "").trim(),
    entity_identifier_type: entityIdType,
    department_or_program: String(raw.department_or_program || "").trim(),
    street_address: String(raw.street_address || "").trim(),
    address_line2: String(raw.address_line2 || "").trim(),
    city: String(raw.city || "").trim(),
    state: String(raw.state || "").trim().toUpperCase().slice(0, 2),
    zip_code: String(raw.zip_code || "").replace(/\D/g, "").slice(0, 5),
    city_state: String(
      raw.city_state ||
        (raw.city && raw.state
          ? `${String(raw.city).trim()}, ${String(raw.state).trim().toUpperCase()}${raw.zip_code ? ` ${String(raw.zip_code).replace(/\D/g, "").slice(0, 5)}` : ""}`
          : "")
    ).trim(),
    contact_phone: String(raw.contact_phone || "").trim(),
    verification_url: String(raw.verification_url || "").trim(),
    program_use_summary: String(raw.program_use_summary || "").trim(),
    email_domain: String(raw.email_domain || fallbackEmailDomain).trim().toLowerCase(),
    domain_matches_website: Boolean(raw.domain_matches_website),
    is_public_institutional_tld: Boolean(raw.is_public_institutional_tld),
    dns_mx_valid: Boolean(raw.dns_mx_valid),
    verification_notes: String(raw.verification_notes || "").trim(),
    package_key: pkgKey,
    amount_cents: pkgDef.amount_cents,
    pro_seats_total:
      Number.isFinite(Number(raw.pro_seats_total)) && Number(raw.pro_seats_total) > 0
        ? Math.floor(Number(raw.pro_seats_total))
        : pkgDef.pro_seats_total,
    emp_passes_total:
      Number.isFinite(Number(raw.emp_passes_total)) && Number(raw.emp_passes_total) > 0
        ? Math.floor(Number(raw.emp_passes_total))
        : pkgDef.emp_passes_total,
    pro_code: String(raw.pro_code || "").trim().toUpperCase(),
    emp_code: String(raw.emp_code || "").trim().toUpperCase(),
    pro_code_paused: Boolean(raw.pro_code_paused),
    emp_code_paused: Boolean(raw.emp_code_paused),
    pro_code_rotated_at: raw.pro_code_rotated_at ? String(raw.pro_code_rotated_at) : null,
    emp_code_rotated_at: raw.emp_code_rotated_at ? String(raw.emp_code_rotated_at) : null,
    revoked_codes: revokedCodes,
    allowed_email_domains: allowedDomains,
    allowed_employer_domains: allowedEmployerDomains,
    collaborators,
    status,
    stripe_checkout_session_id: raw.stripe_checkout_session_id
      ? String(raw.stripe_checkout_session_id).trim()
      : null,
    stripe_payment_intent_id: raw.stripe_payment_intent_id
      ? String(raw.stripe_payment_intent_id).trim()
      : null,
    paid_at: raw.paid_at ? String(raw.paid_at) : null,
    approved_at: raw.approved_at ? String(raw.approved_at) : null,
    approved_by: raw.approved_by ? String(raw.approved_by).trim() : null,
    refunded_at: raw.refunded_at ? String(raw.refunded_at) : null,
    rejection_reason: raw.rejection_reason ? String(raw.rejection_reason).trim() : null,
    ops_ticket_id: raw.ops_ticket_id ? String(raw.ops_ticket_id).trim() : null,
    archived: Boolean(raw.archived),
    created_at: createdAt,
    updated_at: updatedAt,
    pro_redemptions: proRedemptions,
    employer_redemptions: empRedemptions,
  }
}

export function mergeInstitutionalBlocks(
  listA?: any[] | null,
  listB?: any[] | null
): InstitutionalBlock[] {
  const byId = new Map<string, InstitutionalBlock>()

  const upsert = (raw: any) => {
    const next = normalizeInstitutionalBlock(raw)
    if (!next) return
    const prev = byId.get(next.block_id)
    if (!prev) {
      byId.set(next.block_id, next)
      return
    }

    const prevTs = new Date(prev.updated_at || prev.created_at || 0).getTime()
    const nextTs = new Date(next.updated_at || next.created_at || 0).getTime()
    const newer = nextTs >= prevTs ? next : prev
    const older = nextTs >= prevTs ? prev : next

    // Union-merge pro_redemptions by redemption_id/user_id (newer updated_at wins so revoked never reverts)
    const proMap = new Map<string, InstitutionalProRedemption>()
    for (const r of [...prev.pro_redemptions, ...next.pro_redemptions]) {
      const key = r.redemption_id || r.user_id
      const existing = proMap.get(key)
      if (!existing) {
        proMap.set(key, { ...r })
      } else {
        const exUpd = new Date(existing.updated_at || existing.redeemed_at || 0).getTime()
        const curUpd = new Date(r.updated_at || r.redeemed_at || 0).getTime()
        const win = curUpd >= exUpd ? r : existing
        const lose = curUpd >= exUpd ? existing : r
        const verified = Boolean(existing.id_verified || r.id_verified || existing.identity_verified || r.identity_verified)
        const consumed = Boolean(existing.id_check_consumed || r.id_check_consumed)
        const maxExpires =
          new Date(win.expires_at || 0).getTime() >= new Date(lose.expires_at || 0).getTime()
            ? win.expires_at
            : lose.expires_at
        proMap.set(key, {
          ...lose,
          ...win,
          email: win.email || lose.email,
          display_name: win.display_name || lose.display_name,
          expires_at: maxExpires,
          sponsored_until: maxExpires,
          id_verified: verified,
          identity_verified: verified,
          id_check_consumed: consumed,
        })
      }
    }

    // Union-merge employer_redemptions by redemption_id/org_id (newer updated_at wins so revoked never reverts)
    const empMap = new Map<string, InstitutionalEmployerRedemption>()
    for (const r of [...prev.employer_redemptions, ...next.employer_redemptions]) {
      const key = r.redemption_id || r.org_id || r.user_id
      const existing = empMap.get(key)
      if (!existing) {
        empMap.set(key, { ...r })
      } else {
        const exUpd = new Date(existing.updated_at || existing.redeemed_at || 0).getTime()
        const curUpd = new Date(r.updated_at || r.redeemed_at || 0).getTime()
        const win = curUpd >= exUpd ? r : existing
        const lose = curUpd >= exUpd ? existing : r
        empMap.set(key, {
          ...lose,
          ...win,
          org_id: win.org_id || lose.org_id,
          org_name: win.org_name || lose.org_name,
          official_domain: win.official_domain || lose.official_domain,
          contact_email: win.contact_email || lose.contact_email,
          role_published: Boolean(existing.role_published || r.role_published),
          id_checks_consumed: Math.max(existing.id_checks_consumed || 0, r.id_checks_consumed || 0),
        })
      }
    }

    const mergedRevokedCodes = Array.from(
      new Set<string>([...older.revoked_codes, ...newer.revoked_codes])
    )

    // Union-merge collaborators by lowercase email (newer updated_at wins so removed never reverts)
    const collabMap = new Map<string, InstitutionalCollaborator>()
    for (const c of [...prev.collaborators, ...next.collaborators]) {
      const key = c.email.toLowerCase().trim()
      const existing = collabMap.get(key)
      if (!existing) {
        collabMap.set(key, { ...c })
      } else {
        const exUpd = new Date(existing.updated_at || existing.added_at || 0).getTime()
        const curUpd = new Date(c.updated_at || c.added_at || 0).getTime()
        collabMap.set(key, curUpd >= exUpd ? { ...existing, ...c } : { ...c, ...existing })
      }
    }

    byId.set(next.block_id, {
      ...older,
      ...newer,
      stripe_checkout_session_id:
        newer.stripe_checkout_session_id || older.stripe_checkout_session_id || null,
      stripe_payment_intent_id:
        newer.stripe_payment_intent_id || older.stripe_payment_intent_id || null,
      paid_at: newer.paid_at || older.paid_at || null,
      ops_ticket_id: newer.ops_ticket_id || older.ops_ticket_id || null,
      pro_code: newer.pro_code || older.pro_code,
      emp_code: newer.emp_code || older.emp_code,
      revoked_codes: mergedRevokedCodes,
      collaborators: Array.from(collabMap.values()).sort(
        (a, b) => new Date(b.added_at || 0).getTime() - new Date(a.added_at || 0).getTime()
      ),
      pro_redemptions: Array.from(proMap.values()).sort(
        (a, b) => new Date(b.redeemed_at || 0).getTime() - new Date(a.redeemed_at || 0).getTime()
      ),
      employer_redemptions: Array.from(empMap.values()).sort(
        (a, b) => new Date(b.redeemed_at || 0).getTime() - new Date(a.redeemed_at || 0).getTime()
      ),
    })
  }

  for (const b of listA || []) upsert(b)
  for (const b of listB || []) upsert(b)

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  )
}

export interface QaBypassAccount {
  email: string
  active: boolean
  skip_login_otp: boolean
  skip_institutional_payment: boolean
  updated_at: string
}

export type KbTelemetryOutcome =
  | "deflected"
  | "escalated"
  | "helpful_yes"
  | "helpful_no"
  | "zero_match"

export type KbTelemetrySurface =
  | "paid_concierge"
  | "free_account_desk"
  | "guest_apply_drawer"
  | "kb_article_vote"

export type KbTelemetryAudienceTier =
  | "paid_employer_workspace"
  | "free_professional"
  | "practice_employer"
  | "guest"

export interface KbTelemetryEvent {
  id: string
  created_at: string
  outcome: KbTelemetryOutcome
  surface: KbTelemetrySurface
  audience_tier: KbTelemetryAudienceTier
  article_ids: string[]
  platform_area: string
  topic_hint?: string
}

const VALID_KB_OUTCOMES = new Set<KbTelemetryOutcome>([
  "deflected",
  "escalated",
  "helpful_yes",
  "helpful_no",
  "zero_match",
])

const VALID_KB_SURFACES = new Set<KbTelemetrySurface>([
  "paid_concierge",
  "free_account_desk",
  "guest_apply_drawer",
  "kb_article_vote",
])

const VALID_KB_AUDIENCES = new Set<KbTelemetryAudienceTier>([
  "paid_employer_workspace",
  "free_professional",
  "practice_employer",
  "guest",
])

export function scrubKbTopicHint(raw?: string | null): string {
  const cleaned = String(raw || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/\b(?:ss_inv_|ss-gift-|ss-|tkt-|fb-|inc-|sec-|kbe_)[a-z0-9_-]+/gi, "[ref]")
    .replace(/\d+/g, "")
    .replace(/[^\w\s/&'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90)
  return cleaned
}

export function normalizeKbTelemetryEvent(raw: any): KbTelemetryEvent | null {
  if (!raw || typeof raw !== "object") return null
  const id = String(raw.id || "").trim()
  if (!id) return null
  const outcome = VALID_KB_OUTCOMES.has(raw.outcome)
    ? (raw.outcome as KbTelemetryOutcome)
    : null
  const surface = VALID_KB_SURFACES.has(raw.surface)
    ? (raw.surface as KbTelemetrySurface)
    : null
  const audienceTier = VALID_KB_AUDIENCES.has(raw.audience_tier)
    ? (raw.audience_tier as KbTelemetryAudienceTier)
    : "guest"
  if (!outcome || !surface) return null
  const articleIds: string[] = Array.isArray(raw.article_ids)
    ? Array.from(
        new Set<string>(
          raw.article_ids
            .map((a: any) => String(a || "").trim().slice(0, 48))
            .filter(Boolean)
        )
      ).slice(0, 12)
    : []
  const topicHint =
    outcome === "escalated" || outcome === "zero_match"
      ? scrubKbTopicHint(raw.topic_hint)
      : ""
  return {
    id,
    created_at: String(raw.created_at || new Date(0).toISOString()),
    outcome,
    surface,
    audience_tier: audienceTier,
    article_ids: articleIds,
    platform_area: String(raw.platform_area || "Other / General Platform")
      .trim()
      .slice(0, 80),
    ...(topicHint ? { topic_hint: topicHint } : {}),
  }
}

export function mergeKbTelemetryEvents(
  listA?: any[] | null,
  listB?: any[] | null
): KbTelemetryEvent[] {
  const byId = new Map<string, KbTelemetryEvent>()
  const upsert = (raw: any) => {
    const norm = normalizeKbTelemetryEvent(raw)
    if (!norm) return
    if (!byId.has(norm.id)) {
      byId.set(norm.id, norm)
    }
  }
  for (const item of listA || []) upsert(item)
  for (const item of listB || []) upsert(item)
  return Array.from(byId.values())
    .sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    )
    .slice(0, 1500)
}

export interface GiftVoucherRecord {
  code: string
  amount_cents: 500
  status: "available" | "redeemed" | "revoked"
  buyer_email: string
  buyer_name: string | null
  stripe_checkout_session_id: string
  stripe_payment_intent_id: string | null
  purchased_at: string
  expires_at: null
  redeemed_by_user_id: string | null
  redeemed_at: string | null
}

const GIFT_VOUCHER_STATUS_RANK: Record<GiftVoucherRecord["status"], number> = {
  available: 0,
  redeemed: 1,
  revoked: 2,
}

export function normalizeGiftVoucherRecord(raw: any): GiftVoucherRecord | null {
  if (!raw || typeof raw !== "object") return null
  const code = String(raw.code || "").trim().toUpperCase()
  if (!code) return null
  const status: GiftVoucherRecord["status"] =
    raw.status === "revoked"
      ? "revoked"
      : raw.status === "redeemed"
        ? "redeemed"
        : "available"
  return {
    code,
    amount_cents: 500,
    status,
    buyer_email: String(raw.buyer_email || "").trim().toLowerCase(),
    buyer_name: raw.buyer_name ? String(raw.buyer_name).trim() : null,
    stripe_checkout_session_id: String(raw.stripe_checkout_session_id || "").trim(),
    stripe_payment_intent_id: raw.stripe_payment_intent_id
      ? String(raw.stripe_payment_intent_id).trim()
      : null,
    purchased_at: String(raw.purchased_at || new Date(0).toISOString()),
    expires_at: null,
    redeemed_by_user_id: raw.redeemed_by_user_id
      ? String(raw.redeemed_by_user_id).trim()
      : null,
    redeemed_at: raw.redeemed_at ? String(raw.redeemed_at) : null,
  }
}

export function mergeGiftVouchers(
  listA?: any[] | null,
  listB?: any[] | null
): GiftVoucherRecord[] {
  const byCode = new Map<string, GiftVoucherRecord>()
  const upsert = (raw: any) => {
    const next = normalizeGiftVoucherRecord(raw)
    if (!next) return
    const prev = byCode.get(next.code)
    if (!prev) {
      byCode.set(next.code, next)
      return
    }
    const prevRank = GIFT_VOUCHER_STATUS_RANK[prev.status] ?? 0
    const nextRank = GIFT_VOUCHER_STATUS_RANK[next.status] ?? 0
    const win =
      nextRank > prevRank
        ? next
        : prevRank > nextRank
          ? prev
          : new Date(next.redeemed_at || next.purchased_at || 0).getTime() >=
              new Date(prev.redeemed_at || prev.purchased_at || 0).getTime()
            ? next
            : prev
    const lose = win === next ? prev : next
    byCode.set(next.code, {
      ...lose,
      ...win,
      amount_cents: 500,
      expires_at: null,
      buyer_email: win.buyer_email || lose.buyer_email,
      buyer_name: win.buyer_name || lose.buyer_name || null,
      stripe_checkout_session_id:
        win.stripe_checkout_session_id || lose.stripe_checkout_session_id,
      stripe_payment_intent_id:
        win.stripe_payment_intent_id || lose.stripe_payment_intent_id || null,
      redeemed_by_user_id: win.redeemed_by_user_id || lose.redeemed_by_user_id || null,
      redeemed_at: win.redeemed_at || lose.redeemed_at || null,
    })
  }
  for (const item of listA || []) upsert(item)
  for (const item of listB || []) upsert(item)
  return Array.from(byCode.values()).sort(
    (a, b) => new Date(b.purchased_at || 0).getTime() - new Date(a.purchased_at || 0).getTime()
  )
}

export function normalizeQaBypassAccount(raw: any): QaBypassAccount | null {
  const email = String(raw?.email || "").trim().toLowerCase()
  if (!email || !email.includes("@")) return null
  return {
    email,
    active: typeof raw?.active === "boolean" ? raw.active : true,
    skip_login_otp:
      typeof raw?.skip_login_otp === "boolean" ? raw.skip_login_otp : true,
    skip_institutional_payment:
      typeof raw?.skip_institutional_payment === "boolean"
        ? raw.skip_institutional_payment
        : true,
    updated_at: String(raw?.updated_at || new Date(0).toISOString()),
  }
}

export function mergeQaBypassAccounts(
  listA?: any[] | null,
  listB?: any[] | null
): QaBypassAccount[] {
  const byEmail = new Map<string, QaBypassAccount>()
  const upsert = (raw: any) => {
    const next = normalizeQaBypassAccount(raw)
    if (!next) return
    const prev = byEmail.get(next.email)
    if (!prev) {
      byEmail.set(next.email, next)
      return
    }
    const prevTs = new Date(prev.updated_at || 0).getTime()
    const nextTs = new Date(next.updated_at || 0).getTime()
    byEmail.set(next.email, nextTs >= prevTs ? next : prev)
  }
  for (const item of listA || []) upsert(item)
  for (const item of listB || []) upsert(item)
  return Array.from(byEmail.values()).sort(
    (a, b) => new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()
  )
}

function canonicalizeEmailForPlusAlias(email: string): string {
  const clean = String(email || "").trim().toLowerCase()
  const atIdx = clean.indexOf("@")
  if (atIdx <= 0) return clean
  const local = clean.slice(0, atIdx)
  const domain = clean.slice(atIdx + 1)
  const plusIdx = local.indexOf("+")
  const baseLocal = plusIdx >= 0 ? local.slice(0, plusIdx) : local
  return `${baseLocal}@${domain}`
}

export async function resolveQaBypassForEmail(rawEmail?: string | null): Promise<{
  matched: boolean
  skipLoginOtp: boolean
  skipInstitutionalPayment: boolean
  source: "env" | "vault" | null
}> {
  const clean = String(rawEmail || "").trim().toLowerCase()
  if (!clean || !clean.includes("@")) {
    return { matched: false, skipLoginOtp: false, skipInstitutionalPayment: false, source: null }
  }
  const canonicalTarget = canonicalizeEmailForPlusAlias(clean)

  // 1. Optional server env fallback SS_QA_BYPASS_EMAILS (comma-separated)
  const envList = cleanEnv(process.env.SS_QA_BYPASS_EMAILS)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
  for (const envEmail of envList) {
    if (envEmail === clean || canonicalizeEmailForPlusAlias(envEmail) === canonicalTarget) {
      return {
        matched: true,
        skipLoginOtp: true,
        skipInstitutionalPayment: true,
        source: "env",
      }
    }
  }

  // 2. Ops Vault allowlist (qa_bypass_accounts)
  const client = getOpsServiceClient()
  if (!client) {
    return { matched: false, skipLoginOtp: false, skipInstitutionalPayment: false, source: null }
  }
  try {
    const vault = await loadMergedOpsVault(client)
    const accounts = mergeQaBypassAccounts(
      vault.qa_bypass_accounts,
      vault.monitor_meta?.qa_bypass_accounts
    )
    const hit = accounts.find(
      (a) =>
        a.active &&
        (a.email === clean || canonicalizeEmailForPlusAlias(a.email) === canonicalTarget)
    )
    if (hit) {
      return {
        matched: true,
        skipLoginOtp: Boolean(hit.skip_login_otp),
        skipInstitutionalPayment: Boolean(hit.skip_institutional_payment),
        source: "vault",
      }
    }
  } catch {}

  return { matched: false, skipLoginOtp: false, skipInstitutionalPayment: false, source: null }
}

export function normalizeFoundingEmployerOffer(
  raw?: Partial<FoundingEmployerOfferConfig> | null
): FoundingEmployerOfferConfig {
  const src = raw && typeof raw === "object" ? raw : {}
  const maxOrgsNum = Number(src.max_orgs)
  const checksNum = Number(src.sponsored_bridge_checks_per_role)
  const rawRedemptions = Array.isArray(src.redemptions) ? src.redemptions : []
  const cleanedRedemptions: FoundingEmployerRedemption[] = rawRedemptions
    .filter((r: any) => r && (r.org_id || r.domain))
    .map((r: any) => ({
      org_id: String(r.org_id || "").trim(),
      domain: String(r.domain || "").toLowerCase().trim(),
      ein_hash: String(r.ein_hash || "").trim(),
      admin_user_id: String(r.admin_user_id || "").trim(),
      redeemed_at: String(r.redeemed_at || new Date(0).toISOString()),
      launch_role_id: r.launch_role_id ? String(r.launch_role_id).trim() : null,
      launch_role_consumed_at: r.launch_role_consumed_at
        ? String(r.launch_role_consumed_at)
        : null,
    }))

  return {
    enabled:
      typeof src.enabled === "boolean"
        ? src.enabled
        : DEFAULT_FOUNDING_EMPLOYER_OFFER.enabled,
    max_orgs:
      Number.isFinite(maxOrgsNum) && maxOrgsNum >= 0
        ? Math.min(100000, Math.floor(maxOrgsNum))
        : DEFAULT_FOUNDING_EMPLOYER_OFFER.max_orgs,
    sponsored_bridge_checks_per_role:
      Number.isFinite(checksNum) && checksNum > 0
        ? Math.min(100, Math.floor(checksNum))
        : DEFAULT_FOUNDING_EMPLOYER_OFFER.sponsored_bridge_checks_per_role,
    updated_at: String(src.updated_at || DEFAULT_FOUNDING_EMPLOYER_OFFER.updated_at),
    redemptions: cleanedRedemptions,
  }
}

export function mergeFoundingEmployerOffer(
  a?: Partial<FoundingEmployerOfferConfig> | null,
  b?: Partial<FoundingEmployerOfferConfig> | null
): FoundingEmployerOfferConfig {
  if (!a && !b) return { ...DEFAULT_FOUNDING_EMPLOYER_OFFER, redemptions: [] }
  if (!a) return normalizeFoundingEmployerOffer(b)
  if (!b) return normalizeFoundingEmployerOffer(a)

  const normA = normalizeFoundingEmployerOffer(a)
  const normB = normalizeFoundingEmployerOffer(b)
  const tsA = new Date(normA.updated_at || 0).getTime()
  const tsB = new Date(normB.updated_at || 0).getTime()
  const newer = tsB >= tsA ? normB : normA

  const byKey = new Map<string, FoundingEmployerRedemption>()
  const domainToKey = new Map<string, string>()

  const upsertRedemption = (r: FoundingEmployerRedemption) => {
    const orgKey = r.org_id ? `org:${r.org_id}` : ""
    const domKey = r.domain ? `dom:${r.domain}` : ""
    const existingKey =
      (orgKey && byKey.has(orgKey) ? orgKey : "") ||
      (r.domain && domainToKey.get(r.domain)) ||
      (domKey && byKey.has(domKey) ? domKey : "")
    const canonicalKey = existingKey || orgKey || domKey
    if (!canonicalKey) return

    const prev = byKey.get(canonicalKey)
    if (!prev) {
      byKey.set(canonicalKey, { ...r })
      if (r.domain) domainToKey.set(r.domain, canonicalKey)
      return
    }

    const prevRedeemedTs = new Date(prev.redeemed_at || 0).getTime()
    const nextRedeemedTs = new Date(r.redeemed_at || 0).getTime()
    const earliestRedeemedAt =
      prevRedeemedTs > 0 && (nextRedeemedTs <= 0 || prevRedeemedTs <= nextRedeemedTs)
        ? prev.redeemed_at
        : r.redeemed_at

    const merged: FoundingEmployerRedemption = {
      org_id: prev.org_id || r.org_id,
      domain: prev.domain || r.domain,
      ein_hash: prev.ein_hash || r.ein_hash,
      admin_user_id: prev.admin_user_id || r.admin_user_id,
      redeemed_at: earliestRedeemedAt,
      launch_role_id: prev.launch_role_id || r.launch_role_id || null,
      launch_role_consumed_at:
        prev.launch_role_consumed_at || r.launch_role_consumed_at || null,
    }
    byKey.set(canonicalKey, merged)
    if (merged.domain) domainToKey.set(merged.domain, canonicalKey)
  }

  for (const r of normA.redemptions) upsertRedemption(r)
  for (const r of normB.redemptions) upsertRedemption(r)

  const mergedRedemptions = Array.from(byKey.values()).sort(
    (x, y) => new Date(y.redeemed_at || 0).getTime() - new Date(x.redeemed_at || 0).getTime()
  )

  return {
    enabled: newer.enabled,
    max_orgs: newer.max_orgs,
    sponsored_bridge_checks_per_role: newer.sponsored_bridge_checks_per_role,
    updated_at: newer.updated_at,
    redemptions: mergedRedemptions,
  }
}

export interface UserVisibleTicketMessage {
  id: string
  author: string
  direction: "outbound_reply" | "inbound_customer"
  text: string
  created_at: string
}

export interface UserVisibleTicket {
  id: string
  work_item_type: string
  state: "open" | "closed"
  status: string
  priority: string
  owned_by: string
  reporter_name: string
  reporter_email: string
  subject: string
  category: string
  platform_area: string
  related_ref_id?: string
  description: string
  parent_ticket_id?: string | null
  created_at: string
  updated_at: string
  closed_at?: string | null
  csat_score?: number | null
  csat_comment?: string | null
  csat_submitted_at?: string | null
  thread: UserVisibleTicketMessage[]
}

export async function loadMergedOpsVault(
  client: NonNullable<ReturnType<typeof getOpsServiceClient>>
) {
  const vault: {
    work_items: any[]
    behavioral_flags: any[]
    institutional_blocks: InstitutionalBlock[]
    gift_vouchers: GiftVoucherRecord[]
    qa_bypass_accounts: QaBypassAccount[]
    monitor_meta: Record<string, any>
  } = {
    work_items: [],
    behavioral_flags: [],
    institutional_blocks: [],
    gift_vouchers: [],
    qa_bypass_accounts: [],
    monitor_meta: {},
  }

  try {
    const { data: fileList } = await client.storage
      .from(OPS_BUCKET)
      .list(OPS_VAULT_DIR, {
        limit: 25,
        sortBy: { column: "name", order: "desc" },
      })

    const versionedFiles = (fileList || [])
      .filter((f) => f.name.startsWith(OPS_VAULT_PREFIX) && f.name.endsWith(".json"))
      .sort((a, b) => b.name.localeCompare(a.name))

    const topVersionPaths = versionedFiles
      .slice(0, 3)
      .map((f) => `${OPS_VAULT_DIR}/${f.name}`)

    const pathsToDownload = Array.from(
      new Set([OPS_VAULT_PATH, ...topVersionPaths.reverse()])
    )

    const downloadResults = await Promise.all(
      pathsToDownload.map((p) => client.storage.from(OPS_BUCKET).download(p))
    )

    const parsedPayloads: any[] = []
    let mergedMeta: Record<string, any> = {}
    let maxResetEpoch = 0

    for (const res of downloadResults) {
      if (res?.data && !res.error) {
        try {
          const parsed = parseOpsVaultJson(await res.data.text())
          parsedPayloads.push(parsed)
          if (parsed?.monitor_meta && typeof parsed.monitor_meta === "object") {
            const epoch = Number(parsed.monitor_meta.vault_reset_epoch || 0)
            if (epoch > maxResetEpoch) maxResetEpoch = epoch
            const prevHb = String(mergedMeta.last_gmail_heartbeat_at || "")
          const nextHb = String(parsed.monitor_meta.last_gmail_heartbeat_at || "")
          const bestHb = prevHb > nextHb ? prevHb : nextHb
          const prevHm = String(mergedMeta.last_health_matrix_at || "")
          const nextHm = String(parsed.monitor_meta.last_health_matrix_at || "")
          const bestHm = prevHm > nextHm ? prevHm : nextHm
          const mergedOffer = mergeFoundingEmployerOffer(
            mergedMeta.founding_employer_offer,
            parsed.monitor_meta.founding_employer_offer
          )
          const mergedInstitutionalBlocks = mergeInstitutionalBlocks(
            mergedMeta.institutional_blocks,
            mergeInstitutionalBlocks(
              parsed.institutional_blocks,
              parsed.monitor_meta.institutional_blocks
            )
          )
          const mergedQaBypass = mergeQaBypassAccounts(
            mergedMeta.qa_bypass_accounts,
            mergeQaBypassAccounts(
              parsed.qa_bypass_accounts,
              parsed.monitor_meta.qa_bypass_accounts
            )
          )
          const mergedGiftVouchers = mergeGiftVouchers(
            mergedMeta.gift_vouchers,
            mergeGiftVouchers(
              parsed.gift_vouchers,
              parsed.monitor_meta.gift_vouchers
            )
          )
          const mergedKbTelemetry = mergeKbTelemetryEvents(
            mergedMeta.kb_telemetry_events,
            parsed.monitor_meta.kb_telemetry_events
          )
          mergedMeta = {
            ...mergedMeta,
            ...parsed.monitor_meta,
            ...(bestHb ? { last_gmail_heartbeat_at: bestHb } : {}),
            ...(bestHm ? { last_health_matrix_at: bestHm } : {}),
            founding_employer_offer: mergedOffer,
            institutional_blocks: mergedInstitutionalBlocks,
            gift_vouchers: mergedGiftVouchers,
            qa_bypass_accounts: mergedQaBypass,
            kb_telemetry_events: mergedKbTelemetry,
          }
          } else {
            if (Array.isArray(parsed?.institutional_blocks)) {
              mergedMeta = {
                ...mergedMeta,
                institutional_blocks: mergeInstitutionalBlocks(
                  mergedMeta.institutional_blocks,
                  parsed.institutional_blocks
                ),
              }
            }
            if (Array.isArray(parsed?.gift_vouchers)) {
              mergedMeta = {
                ...mergedMeta,
                gift_vouchers: mergeGiftVouchers(
                  mergedMeta.gift_vouchers,
                  parsed.gift_vouchers
                ),
              }
            }
            if (Array.isArray(parsed?.qa_bypass_accounts)) {
              mergedMeta = {
                ...mergedMeta,
                qa_bypass_accounts: mergeQaBypassAccounts(
                  mergedMeta.qa_bypass_accounts,
                  parsed.qa_bypass_accounts
                ),
              }
            }
          }
        } catch {}
      }
    }

    delete mergedMeta.vault_reset_epoch;

    const itemMap = new Map<string, any>()
    const flagMap = new Map<string, any>()

    for (const parsed of parsedPayloads) {
      if (Array.isArray(parsed.work_items)) {
        for (const item of parsed.work_items) {
          if (!item?.id) continue
          const createdTs = new Date(item.created_at || item.updated_at || 0).getTime()
          // vault_reset_epoch filter disabled to prevent ticket loss
          const existing = itemMap.get(item.id)
          const itemTs = new Date(item.updated_at || item.created_at || 0).getTime()
          const existTs = existing
            ? new Date(existing.updated_at || existing.created_at || 0).getTime()
            : -1
          if (!existing) {
              itemMap.set(item.id, item)
            } else {
              const tMap = new Map<string, any>()
              for (const msg of [...(existing.thread || []), ...(item.thread || [])]) {
                if (msg && msg.id) tMap.set(String(msg.id), msg)
              }
              const mergedThread = Array.from(tMap.values()).sort(
                (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
              )
              const winner = itemTs >= existTs ? { ...item } : { ...existing }
              winner.thread = mergedThread
              itemMap.set(item.id, winner)
            }
        }
      }
      if (Array.isArray(parsed.behavioral_flags)) {
        for (const flag of parsed.behavioral_flags) {
          if (!flag?.id) continue
          const flagTs = new Date(flag.created_at || flag.updated_at || 0).getTime()
          // vault_reset_epoch filter disabled
          flagMap.set(flag.id, flag)
        }
      }
    }

    vault.work_items = Array.from(itemMap.values()).sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    )
    vault.behavioral_flags = Array.from(flagMap.values()).map((flag: any) => { const suffix = String(flag.id || "").replace(/^FLG-/, ""); const pairedSec = itemMap.get("SEC-" + suffix); if (!pairedSec || pairedSec.state === "closed" || pairedSec.status === "resolved") { return { ...flag, status: flag.status === "enforced" ? "enforced" : "dismissed" }; } return flag; }).sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    )
    const normalizedInstitutionalBlocks = mergeInstitutionalBlocks(
      mergedMeta?.institutional_blocks,
      null
    )
    const normalizedGiftVouchers = mergeGiftVouchers(
      mergedMeta?.gift_vouchers,
      null
    )
    const normalizedQaBypass = mergeQaBypassAccounts(
      mergedMeta?.qa_bypass_accounts,
      null
    )
    const normalizedKbTelemetry = mergeKbTelemetryEvents(
      mergedMeta?.kb_telemetry_events,
      null
    )
    vault.institutional_blocks = normalizedInstitutionalBlocks
    vault.gift_vouchers = normalizedGiftVouchers
    vault.qa_bypass_accounts = normalizedQaBypass
    vault.monitor_meta = {
      ...mergedMeta,
      founding_employer_offer: mergeFoundingEmployerOffer(
        mergedMeta?.founding_employer_offer,
        null
      ),
      institutional_blocks: normalizedInstitutionalBlocks,
      gift_vouchers: normalizedGiftVouchers,
      qa_bypass_accounts: normalizedQaBypass,
      kb_telemetry_events: normalizedKbTelemetry,
    }
  } catch {}

  return vault
}

export async function saveMergedOpsVault(
  client: NonNullable<ReturnType<typeof getOpsServiceClient>>,
  vault: {
    work_items: any[]
    behavioral_flags: any[]
    institutional_blocks?: InstitutionalBlock[]
    gift_vouchers?: GiftVoucherRecord[]
    qa_bypass_accounts?: QaBypassAccount[]
    monitor_meta?: Record<string, any>
  }
) {
  try {
    const { data: currentData } = await client.storage.from(OPS_BUCKET).download(OPS_VAULT_PATH)
    if (currentData) {
      const currentParsed = parseOpsVaultJson(await currentData.text())
      if (Array.isArray(currentParsed?.work_items) && currentParsed.work_items.length > 0) {
        const mergedMap = new Map<string, any>()
        for (const item of currentParsed.work_items) {
            if (item?.id) mergedMap.set(item.id, item)
          }
          for (const item of vault.work_items || []) {
            if (!item?.id) continue
            const prev = mergedMap.get(item.id)
            if (!prev) {
              mergedMap.set(item.id, item)
            } else {
              const tMap = new Map<string, any>()
              for (const msg of [...(prev.thread || []), ...(item.thread || [])]) {
                if (msg && msg.id) tMap.set(String(msg.id), msg)
              }
              const mergedThread = Array.from(tMap.values()).sort(
                (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
              )
              const itemTs = new Date(item.updated_at || item.created_at || 0).getTime()
              const prevTs = new Date(prev.updated_at || prev.created_at || 0).getTime()
              const winner = itemTs >= prevTs ? { ...item } : { ...prev }
              winner.thread = mergedThread
              mergedMap.set(item.id, winner)
            }
          }
        vault.work_items = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        )
      }
      if (currentParsed?.monitor_meta && typeof currentParsed.monitor_meta === "object") {
        const remoteMeta = currentParsed.monitor_meta
        const localMeta = vault.monitor_meta || {}
        const prevHb = String(remoteMeta.last_gmail_heartbeat_at || "")
        const nextHb = String(localMeta.last_gmail_heartbeat_at || "")
        const bestHb = prevHb > nextHb ? prevHb : nextHb
        const prevHm = String(remoteMeta.last_health_matrix_at || "")
        const nextHm = String(localMeta.last_health_matrix_at || "")
        const bestHm = prevHm > nextHm ? prevHm : nextHm
        const mergedBlocks = mergeInstitutionalBlocks(
          mergeInstitutionalBlocks(
            currentParsed.institutional_blocks,
            remoteMeta.institutional_blocks
          ),
          mergeInstitutionalBlocks(
            vault.institutional_blocks,
            localMeta.institutional_blocks
          )
        )
        const mergedQaBypass = mergeQaBypassAccounts(
          mergeQaBypassAccounts(
            currentParsed.qa_bypass_accounts,
            remoteMeta.qa_bypass_accounts
          ),
          mergeQaBypassAccounts(
            vault.qa_bypass_accounts,
            localMeta.qa_bypass_accounts
          )
        )
        const mergedGiftVouchers = mergeGiftVouchers(
          mergeGiftVouchers(
            currentParsed.gift_vouchers,
            remoteMeta.gift_vouchers
          ),
          mergeGiftVouchers(
            vault.gift_vouchers,
            localMeta.gift_vouchers
          )
        )
        const mergedKbTelemetry = mergeKbTelemetryEvents(
          remoteMeta.kb_telemetry_events,
          localMeta.kb_telemetry_events
        )
        vault.institutional_blocks = mergedBlocks
        vault.gift_vouchers = mergedGiftVouchers
        vault.qa_bypass_accounts = mergedQaBypass
        vault.monitor_meta = {
          ...remoteMeta,
          ...localMeta,
          ...(bestHb ? { last_gmail_heartbeat_at: bestHb } : {}),
          ...(bestHm ? { last_health_matrix_at: bestHm } : {}),
          founding_employer_offer: mergeFoundingEmployerOffer(
            remoteMeta.founding_employer_offer,
            localMeta.founding_employer_offer
          ),
          institutional_blocks: mergedBlocks,
          gift_vouchers: mergedGiftVouchers,
          qa_bypass_accounts: mergedQaBypass,
          kb_telemetry_events: mergedKbTelemetry,
        }
      }
    }
  } catch {}
  {
    const syncedBlocks = mergeInstitutionalBlocks(
      vault.institutional_blocks,
      vault.monitor_meta?.institutional_blocks
    )
    const syncedGiftVouchers = mergeGiftVouchers(
      vault.gift_vouchers,
      vault.monitor_meta?.gift_vouchers
    )
    const syncedQaBypass = mergeQaBypassAccounts(
      vault.qa_bypass_accounts,
      vault.monitor_meta?.qa_bypass_accounts
    )
    vault.institutional_blocks = syncedBlocks
    vault.gift_vouchers = syncedGiftVouchers
    vault.qa_bypass_accounts = syncedQaBypass
    vault.monitor_meta = {
      ...(vault.monitor_meta || {}),
      institutional_blocks: syncedBlocks,
      gift_vouchers: syncedGiftVouchers,
      qa_bypass_accounts: syncedQaBypass,
    }
  }
  if (vault.monitor_meta) {
    delete vault.monitor_meta.vault_reset_epoch
  }
  bannerVaultCache = null
  bannerVaultInFlight = null
  foundingOfferCache = null
  const nowTs = Date.now()
  const newVersionPath = `${OPS_VAULT_DIR}/${OPS_VAULT_PREFIX}${nowTs}.json`
  const payloadBuffer = serializeOpsVaultBuffer(vault)

  await Promise.all([
    client.storage.from(OPS_BUCKET).upload(newVersionPath, payloadBuffer, {
      upsert: true,
      cacheControl: "0",
      contentType: "application/json",
    }),
    client.storage.from(OPS_BUCKET).upload(OPS_VAULT_PATH, payloadBuffer, {
      upsert: true,
      cacheControl: "0",
      contentType: "application/json",
    }),
  ])

  // Auto-prune old version snapshots beyond the newest 3 so storage stays clean
  try {
    const { data: list } = await client.storage
      .from(OPS_BUCKET)
      .list(OPS_VAULT_DIR, { limit: 100, sortBy: { column: "name", order: "desc" } })
    const oldSnapshots = (list || [])
      .filter((f) => f.name.startsWith(OPS_VAULT_PREFIX) && f.name.endsWith(".json"))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(25)
      .map((f) => `${OPS_VAULT_DIR}/${f.name}`)
    if (oldSnapshots.length > 0) {
      await client.storage.from(OPS_BUCKET).remove(oldSnapshots)
    }
  } catch {}
}

export async function getUserOpsTickets(
  userId: string,
  userEmail?: string | null
): Promise<UserVisibleTicket[]> {
  const client = getOpsServiceClient()
  if (!client) return []

  const vault = await loadMergedOpsVault(client)
  const cleanEmail = String(userEmail || "").toLowerCase().trim()

  return vault.work_items
    .filter((item: any) => {
      if (item.work_item_type === "System_Outage" || item.work_item_type === "Security_Alert") {
        return false
      }
      const itemIdUpper = String(item.id || "").toUpperCase().trim()
      if (itemIdUpper.startsWith("FB-")) {
        return false
      }
      const tierStr = String(item.account_tier || "").toUpperCase()
      if (tierStr.includes("EXPLORER") || tierStr.includes("FREE") || tierStr.includes("UNVERIFIED") || tierStr.includes("SANDBOX")) {
        return false
      }
      const matchId = userId && String(item.reporter_user_id || "") === userId
      const matchEmail =
        cleanEmail &&
        String(item.reporter_email || "").toLowerCase().trim() === cleanEmail
      return Boolean(matchId || matchEmail)
    })
    .map((item: any) => ({
      id: String(item.id),
      work_item_type: String(item.work_item_type || "Support_Ticket"),
      state: item.state === "closed" ? "closed" : "open",
      status: String(item.status || "new"),
      priority: String(item.priority || "P2_Normal"),
      owned_by: String(item.owned_by || "Special Sauce Support"),
      reporter_name: String(item.reporter_name || "You"),
      reporter_email: String(item.reporter_email || userEmail || ""),
      subject: String(item.subject || "Support Request"),
      category: String(item.category || "General Support"),
      platform_area: String(item.platform_area || "General Platform"),
      related_ref_id: item.related_ref_id ? String(item.related_ref_id) : "",
      description: String(item.description || ""),
      parent_ticket_id: item.parent_ticket_id || null,
      created_at: String(item.created_at || new Date().toISOString()),
      updated_at: String(item.updated_at || item.created_at || new Date().toISOString()),
      closed_at: item.closed_at ? String(item.closed_at) : null,
      csat_score: typeof item.csat_score === "number" ? item.csat_score : null,
      csat_comment: item.csat_comment ? String(item.csat_comment) : null,
      csat_submitted_at: item.csat_submitted_at ? String(item.csat_submitted_at) : null,
      thread: (Array.isArray(item.thread) ? item.thread : [])
        .filter((m: any) => {
          if (!m || (m.direction !== "outbound_reply" && m.direction !== "inbound_customer")) {
            return false
          }
          const txt = String(m.text || "").trim()
          if (txt.startsWith("We received your update on ticket ") || txt.startsWith("Support Ticket Received:")) { return false }
          return true
        })
        .map((m: any) => ({
          id: String(m.id || `msg-${Date.now()}`),
          author:
            m.direction === "outbound_reply"
              ? "Special Sauce Support"
              : String(m.author || "You"),
          direction: m.direction as "outbound_reply" | "inbound_customer",
          text: String(m.text || ""),
          created_at: String(m.created_at || new Date().toISOString()),
        })),
    }))
}

export async function appendUserTicketReply(params: {
  ticketId: string
  userId: string
  userEmail: string
  replyText: string
}): Promise<{ ok: boolean; error?: string; ticket?: UserVisibleTicket }> {
  const client = getOpsServiceClient()
  if (!client) {
    return { ok: false, error: "Support storage service unavailable." }
  }

  const trimmed = String(params.replyText || "").trim()
  if (!trimmed) {
    return { ok: false, error: "Please enter a reply message." }
  }

  const vault = await loadMergedOpsVault(client)
  const cleanId = String(params.ticketId || "").toUpperCase().trim()
  const cleanEmail = String(params.userEmail || "").toLowerCase().trim()

  const idx = vault.work_items.findIndex((w: any) => {
    const idMatches = String(w.id || "").toUpperCase().trim() === cleanId
    if (!idMatches) return false
    const ownerMatches =
      (params.userId && String(w.reporter_user_id || "") === params.userId) ||
      (cleanEmail &&
        String(w.reporter_email || "").toLowerCase().trim() === cleanEmail)
    return ownerMatches
  })

  if (idx === -1) {
    return { ok: false, error: "Ticket not found or access denied." }
  }

  const nowIso = new Date().toISOString()
  const item = vault.work_items[idx]
  const itemTierUpper = String(item.account_tier || "").toUpperCase()
  if (cleanId.startsWith("FB-") || itemTierUpper.includes("EXPLORER") || itemTierUpper.includes("FREE") || itemTierUpper.includes("UNVERIFIED") || itemTierUpper.includes("SANDBOX")) {
    return { ok: false, error: "2-way ticket replies require an active monthly subscription." }
  }
  item.state = "open"
  item.closed_at = null
  item.status = "pending_support"
  item.updated_at = nowIso
  item.thread = Array.isArray(item.thread) ? item.thread : []

  const msgId = `in-${Date.now()}`
  const replyAuthor = params.userEmail || item.reporter_email || "Customer"
  item.thread.push({
    id: msgId,
    author: replyAuthor,
    direction: "inbound_customer",
    text: trimmed,
    created_at: nowIso,
  })

  vault.work_items[idx] = item
  await saveMergedOpsVault(client, vault)

  const ingestUrl =
    cleanEnv(process.env.OPS_INGEST_URL) ||
    "https://ops.specialsauce.io/api/ingest"
  const ingestSecret =
    cleanEnv(process.env.OPS_INGEST_SECRET) ||
    cleanEnv(process.env.OPS_WEBHOOK_SECRET) ||
    cleanEnv(process.env.CRON_SECRET)
  if (ingestSecret) try {
    await fetch(ingestUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-ops-secret": ingestSecret,
      },
      body: JSON.stringify({
        event_type: "customer_ticket_reply",
        ticket_id: item.id,
        message_id: msgId,
        author: replyAuthor,
        text: trimmed,
        created_at: nowIso,
      }),
    })
  } catch {}

  const updatedTickets = await getUserOpsTickets(params.userId, params.userEmail)
  const updatedTicket = updatedTickets.find((t) => t.id.toUpperCase() === cleanId)

  return { ok: true, ticket: updatedTicket }
}

export async function submitSupportTicketCsat(params: {
  ticketId: string
  userId: string
  userEmail: string
  rating: number
  comment?: string
}): Promise<{ ok: boolean; error?: string; ticket?: UserVisibleTicket }> {
  const client = getOpsServiceClient()
  if (!client) {
    return { ok: false, error: "Support storage service unavailable." }
  }

  const score = Math.round(Number(params.rating))
  if (!score || score < 1 || score > 5) {
    return { ok: false, error: "Please select a star rating between 1 and 5." }
  }

  const vault = await loadMergedOpsVault(client)
  const cleanId = String(params.ticketId || "").toUpperCase().trim()
  const cleanEmail = String(params.userEmail || "").toLowerCase().trim()

  const idx = vault.work_items.findIndex((w: any) => {
    const idMatches = String(w.id || "").toUpperCase().trim() === cleanId
    if (!idMatches) return false
    const ownerMatches =
      (params.userId && String(w.reporter_user_id || "") === params.userId) ||
      (cleanEmail &&
        String(w.reporter_email || "").toLowerCase().trim() === cleanEmail)
    return ownerMatches
  })

  if (idx === -1) {
    return { ok: false, error: "Ticket not found or access denied." }
  }

  const nowIso = new Date().toISOString()
  const cleanComment = String(params.comment || "").trim()
  const item = vault.work_items[idx]
  item.csat_score = score
  item.csat_comment = cleanComment || null
  item.csat_submitted_at = nowIso
  item.updated_at = nowIso
  item.thread = Array.isArray(item.thread) ? item.thread : []

  const starsVisual = "★".repeat(score) + "☆".repeat(5 - score)
  item.thread.push({
    id: "csat-" + Date.now(),
    author: params.userEmail || item.reporter_email || "Customer",
    direction: "internal_note",
    text:
      "[Customer CSAT Rating: " +
      score +
      "/5 " +
      starsVisual +
      "]" +
      (cleanComment ? " — " + cleanComment : ""),
    created_at: nowIso,
  })

  vault.work_items[idx] = item
  await saveMergedOpsVault(client, vault)

  const updatedTickets = await getUserOpsTickets(params.userId, params.userEmail)
  const updatedTicket = updatedTickets.find((t) => t.id.toUpperCase() === cleanId)

  return { ok: true, ticket: updatedTicket }
}

export async function pushToOpsControlPlane(payload: Record<string, any>): Promise<void> {
  const nowIso = new Date().toISOString()

  try {
    const client = getOpsServiceClient()
    if (client) {
      const vault = await loadMergedOpsVault(client)
      let shouldSave = false

      const extractExistingTicketId = (txt?: string | null) => {
        if (!txt) return null
        const m = String(txt).match(/\b(TKT-\d{4,10}|FB-\d{4,10}|INC-\d{4,10}|SEC-\d{4,10})\b/i)
        return m ? m[1].toUpperCase() : null
      }

      if (payload.event_type === "work_item") {
        const refTicketId =
          extractExistingTicketId(payload.related_ref_id) ||
          extractExistingTicketId(payload.subject)
        const refIdx = refTicketId
          ? vault.work_items.findIndex((w: any) => String(w.id).toUpperCase() === refTicketId)
          : -1

        if (refIdx >= 0 && payload.id !== refTicketId) {
          const item = vault.work_items[refIdx]
          item.state = "open"
          item.status = "pending_support"
          item.updated_at = nowIso
          item.thread = Array.isArray(item.thread) ? item.thread : []
          item.thread.push({
            id: `in-${Date.now()}`,
            author: payload.reporter_email || item.reporter_email || "Customer",
            direction: "inbound_customer",
            text: String(payload.description || "").trim(),
            created_at: nowIso,
          })
          if (Array.isArray(payload.attachments) && payload.attachments.length > 0) {
            item.attachments = [...(item.attachments || []), ...payload.attachments]
          }
          vault.work_items[refIdx] = item
          shouldSave = true
        } else {
          const itemType = payload.work_item_type || "Support_Ticket"
          const defaultPrefix =
            itemType === "System_Outage"
              ? "INC"
              : itemType === "Security_Alert"
              ? "SEC"
              : "TKT"
          const newId = payload.id || `${defaultPrefix}-${Date.now().toString().slice(-6)}`
          const area = payload.platform_area || "Other / General Platform"

          let parentId: string | null = payload.parent_ticket_id || null

          if (
            !parentId &&
            itemType !== "System_Outage" &&
            itemType !== "Security_Alert"
          ) {
            const activeOutageIdx = vault.work_items.findIndex(
              (w: any) =>
                w.state === "open" &&
                w.work_item_type === "System_Outage" &&
                w.platform_area === area
            )

            if (activeOutageIdx >= 0) {
              const parentOutage = vault.work_items[activeOutageIdx]
              parentId = parentOutage.id
              const children = new Set<string>(
                Array.isArray(parentOutage.child_ticket_ids)
                  ? parentOutage.child_ticket_ids
                  : []
              )
              children.add(newId)
              parentOutage.child_ticket_ids = Array.from(children)
              parentOutage.updated_at = nowIso
              parentOutage.thread = Array.isArray(parentOutage.thread)
                ? parentOutage.thread
                : []
              parentOutage.thread.push({
                id: `link-${Date.now()}`,
                author: "Incident Auto-Linker",
                direction: "internal_note",
                text: `🔗 Auto-linked incoming ${itemType} [${newId}] from ${
                  payload.reporter_email || "Customer"
                } ("${payload.subject}") to this Master Outage.`,
                created_at: nowIso,
              })
              vault.work_items[activeOutageIdx] = parentOutage
            } else if (itemType === "Bug_Defect") {
              const thirtyMinAgo = Date.now() - 30 * 60 * 1000
              const recentAreaBugs = vault.work_items.filter(
                (w: any) =>
                  w.state === "open" &&
                  w.work_item_type !== "System_Outage" &&
                  w.work_item_type !== "Security_Alert" &&
                  w.platform_area === area &&
                  new Date(w.created_at || 0).getTime() >= thirtyMinAgo
              )

              if (recentAreaBugs.length >= 2) {
                const incId = `INC-${Date.now().toString().slice(-6)}`
                const childIds = [
                  ...recentAreaBugs.map((b: any) => String(b.id)),
                  newId,
                ]
                parentId = incId

                for (const bug of recentAreaBugs) {
                  bug.parent_ticket_id = incId
                }

                const autoOutageItem = {
                  id: incId,
                  work_item_type: "System_Outage",
                  state: "open",
                  status: "new",
                  priority: "P0_Critical",
                  owned_by: "Special Sauce Support",
                  subject: `[AUTO-DETECTED OUTAGE] Multiple Bug Reports in ${area}`,
                  category: "Technical Issue / Bug Report",
                  platform_area: area,
                  root_cause: "Confirmed Bug / Technical Defect",
                  related_ref_id: "",
                  account_tier: "SYSTEM MONITOR",
                  description: `Automated Burst Detector created this Master Outage Ticket (${incId}) because ${childIds.length} tickets were reported in "${area}" within 30 minutes.\n\nLinked Child Tickets: ${childIds.join(", ")}`,
                  reporter_user_id: "system-watchdog",
                  reporter_name: "Special Sauce Watchdog",
                  reporter_email: "support@specialsauce.io",
                  reporter_role: "SYSTEM",
                  organization_context: "Platform-Wide Incident Tracking",
                  page_url: "/dashboard",
                  user_agent: "Automated Anomaly Engine",
                  attachments: [],
                  parent_ticket_id: null,
                  child_ticket_ids: childIds,
                  created_at: nowIso,
                  updated_at: nowIso,
                  closed_at: null,
                  thread: [
                    {
                      id: `note-${Date.now()}`,
                      author: "System Watchdog",
                      direction: "internal_note",
                      text: `🚨 Auto-created Master Outage ${incId} and linked ${childIds.length} child tickets: ${childIds.join(", ")}`,
                      created_at: nowIso,
                    },
                  ],
                }
                vault.work_items.unshift(autoOutageItem)
              }
            }
          }

          const newItem = {
            id: newId,
            work_item_type: itemType,
            state: payload.state || "open",
            status: payload.status || "new",
            priority: payload.priority || "P2_Normal",
            owned_by: payload.owned_by || "Unassigned",
            subject: payload.subject || "Incoming Support Request",
            category: payload.category || "General Support",
            platform_area: area,
            root_cause: payload.root_cause || "Unclassified",
            related_ref_id: payload.related_ref_id || "",
            account_tier: payload.account_tier || "",
            description: payload.description || "",
            reporter_user_id: payload.reporter_user_id || "unknown",
            reporter_name: payload.reporter_name || "Platform User",
            reporter_email: payload.reporter_email || "unknown@user",
            reporter_role: payload.reporter_role || "USER",
            organization_context: payload.organization_context || "",
            ...(payload.organization_id ? { organization_id: payload.organization_id } : {}),
            ...(payload.organization_name ? { organization_name: payload.organization_name } : {}),
            ...(payload.seat_role ? { seat_role: payload.seat_role } : {}),
            page_url: payload.page_url || "/dashboard",
            user_agent: payload.user_agent || "",
            attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
            parent_ticket_id: parentId,
            child_ticket_ids: Array.isArray(payload.child_ticket_ids)
              ? payload.child_ticket_ids
              : [],
            created_at: nowIso,
            updated_at: nowIso,
            closed_at: null,
            thread: Array.isArray(payload.thread) ? payload.thread : [],
          }
          vault.work_items = [
            newItem,
            ...vault.work_items.filter((i) => i.id !== newItem.id),
          ].slice(0, 800)
          shouldSave = true
        }
      } else if (payload.event_type === "behavioral_flag") {
        const newFlag = {
          id: payload.id || `FLG-${Date.now().toString().slice(-6)}`,
          severity: payload.severity || "medium",
          status: "open",
          flag_type: payload.flag_type || "Manual_Trust_Audit",
          user_id: payload.user_id || null,
          organization_id: payload.organization_id || null,
          actor_email: payload.actor_email || "unknown@user",
          actor_role: payload.actor_role || "unknown",
          summary: payload.summary || "Behavioral guardrail triggered",
          evidence_snippet: payload.evidence_snippet || "",
          enforcement_taken: null,
          created_at: nowIso,
        }
        vault.behavioral_flags = [
          newFlag,
          ...vault.behavioral_flags.filter((f) => f.id !== newFlag.id),
        ].slice(0, 600)
        shouldSave = true
      }

      if (shouldSave) {
        await saveMergedOpsVault(client, vault)
      }
    }
  } catch (err) {
    console.warn("Ops vault sync warning:", err)
  }

  const ingestUrl =
    cleanEnv(process.env.OPS_INGEST_URL) ||
    "https://ops.specialsauce.io/api/ingest"
  const ingestSecret =
    cleanEnv(process.env.OPS_INGEST_SECRET) ||
    cleanEnv(process.env.OPS_WEBHOOK_SECRET) ||
    cleanEnv(process.env.CRON_SECRET)

  if (ingestUrl && ingestSecret) {
    try {
      await fetch(ingestUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ops-secret": ingestSecret,
        },
        body: JSON.stringify(payload),
      })
    } catch (err) {
      console.warn("Ops webhook warning:", err)
    }
  }
}

export interface SystemStatusBanner {
  active: boolean
  severity: "info" | "degraded" | "outage"
  title: string
  message: string
  platform_area?: string
  target_role?: "all" | "candidate" | "employer"
  incident_ref?: string
  updated_at: string
  source?: "manual" | "watchdog"
}

const BANNER_VAULT_TTL_MS = 20_000
let bannerVaultCache: { expiresAt: number; vault: Awaited<ReturnType<typeof loadMergedOpsVault>> } | null = null
let bannerVaultInFlight: Promise<Awaited<ReturnType<typeof loadMergedOpsVault>>> | null = null

async function loadBannerOpsVaultCached(
  client: NonNullable<ReturnType<typeof getOpsServiceClient>>
) {
  const now = Date.now()
  if (bannerVaultCache && bannerVaultCache.expiresAt > now) {
    return bannerVaultCache.vault
  }
  if (!bannerVaultInFlight) {
    bannerVaultInFlight = loadMergedOpsVault(client)
      .then((v) => {
        bannerVaultCache = { expiresAt: Date.now() + BANNER_VAULT_TTL_MS, vault: v }
        return v
      })
      .finally(() => {
        bannerVaultInFlight = null
      })
  }
  return bannerVaultInFlight
}

export async function getActiveSystemStatusBanner(
  viewerRole?: "candidate" | "employer" | null
): Promise<SystemStatusBanner | null> {
  const client = getOpsServiceClient()
  if (!client) return null

  try {
    const vault = await loadBannerOpsVaultCached(client)
    const manualBanner = vault.monitor_meta?.system_status_banner as
      | SystemStatusBanner
      | undefined

    if (manualBanner && manualBanner.active && manualBanner.title) {
      const target = manualBanner.target_role || "all"
      if (
        target === "all" ||
        !viewerRole ||
        target === viewerRole
      ) {
        return {
          ...manualBanner,
          source: "manual",
        }
      }
      return null
    }

    // If manual override is explicitly set to inactive with suppress_watchdog, respect it
    if (vault.monitor_meta?.suppress_watchdog_banner === true) {
      return null
    }

    // Fallback: Check if there is an open System_Outage work item in the Ops Vault
    const openOutage = (vault.work_items || []).find(
      (w: any) => w.state === "open" && w.work_item_type === "System_Outage"
    )
    if (openOutage) {
      const cleanSubject = String(openOutage.subject || "Service Disruption")
        .replace(/^🚨\s*\[SYSTEM OUTAGE\]\s*/i, "")
        .trim()
      const area = String(openOutage.platform_area || "General Platform")
      return {
        active: true,
        severity: "degraded",
        title: `Service Advisory (${area})`,
        message: `Our engineering team is actively resolving an issue affecting ${area} (${cleanSubject}). Your data is safe—no need to submit a support ticket unless you are experiencing an unrelated issue.`,
        platform_area: area,
        target_role: "all",
        incident_ref: String(openOutage.id || "INC-ACTIVE"),
        updated_at: String(openOutage.updated_at || openOutage.created_at || new Date().toISOString()),
        source: "watchdog",
      }
    }
  } catch {}

  return null
}

export async function setManualSystemStatusBanner(params: {
  active: boolean
  severity?: "info" | "degraded" | "outage"
  title?: string
  message?: string
  platform_area?: string
  target_role?: "all" | "candidate" | "employer"
  suppress_watchdog?: boolean
}): Promise<{ ok: boolean; banner: SystemStatusBanner | null; error?: string }> {
  const client = getOpsServiceClient()
  if (!client) {
    return { ok: false, banner: null, error: "Ops storage client unavailable." }
  }

  try {
    const vault = await loadMergedOpsVault(client)
    const nowIso = new Date().toISOString()

    if (!params.active) {
      vault.monitor_meta = {
        ...(vault.monitor_meta || {}),
        system_status_banner: {
          active: false,
          severity: "info",
          title: "",
          message: "",
          updated_at: nowIso,
        },
        suppress_watchdog_banner: Boolean(params.suppress_watchdog),
      }
      await saveMergedOpsVault(client, vault)
      return { ok: true, banner: null }
    }

    const allowedSeverities = new Set(["info", "degraded", "outage"])
    const safeSeverity = allowedSeverities.has(String(params.severity || "")) ? (params.severity as "info" | "degraded" | "outage") : "degraded"
    const rawRole = String(params.target_role || "all").trim()
    const safeRole: SystemStatusBanner["target_role"] = rawRole === "employer" || rawRole === "all" ? rawRole : params.target_role || "all"
    const bannerObj: SystemStatusBanner = {
      active: true,
      severity: safeSeverity,
      title: String(params.title || "Platform Service Advisory").trim().slice(0, 140),
      message: String(
        params.message ||
          "We are currently investigating degraded performance in this area and working to restore normal operation."
      ).trim().slice(0, 600),
      platform_area: String(params.platform_area || "General Platform").trim().slice(0, 80),
      target_role: safeRole,
      incident_ref: `ADV-${Date.now().toString().slice(-5)}`,
      updated_at: nowIso,
      source: "manual",
    }

    vault.monitor_meta = {
      ...(vault.monitor_meta || {}),
      system_status_banner: bannerObj,
      suppress_watchdog_banner: false,
    }

    await saveMergedOpsVault(client, vault)
    return { ok: true, banner: bannerObj }
  } catch (err: any) {
    return {
      ok: false,
      banner: null,
      error: err?.message || "Failed to save system status banner.",
    }
  }
}



export async function recordKbTelemetryEvent(input: {
  id?: string
  outcome: KbTelemetryOutcome
  surface: KbTelemetrySurface
  audience_tier: KbTelemetryAudienceTier
  article_ids?: string[]
  platform_area?: string
  topic_hint?: string
}): Promise<{ ok: boolean; eventId?: string }> {
  const client = getOpsServiceClient()
  if (!client) return { ok: false }
  try {
    const nowIso = new Date().toISOString()
    const eventId =
      input.id && input.id.trim()
        ? input.id.trim()
        : `kbe_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`
    const normalized = normalizeKbTelemetryEvent({
      id: eventId,
      created_at: nowIso,
      outcome: input.outcome,
      surface: input.surface,
      audience_tier: input.audience_tier,
      article_ids: input.article_ids || [],
      platform_area: input.platform_area || "Other / General Platform",
      topic_hint: input.topic_hint,
    })
    if (!normalized) return { ok: false }
    const vault = await loadMergedOpsVault(client)
    const nextEvents = mergeKbTelemetryEvents(
      [normalized],
      vault.monitor_meta?.kb_telemetry_events
    )
    vault.monitor_meta = {
      ...(vault.monitor_meta || {}),
      kb_telemetry_events: nextEvents,
    }
    await saveMergedOpsVault(client, vault)
    return { ok: true, eventId: normalized.id }
  } catch {
    return { ok: false }
  }
}

export async function getMergedPublicSupportFaqs<
  T extends {
    id: string
    target: 'candidate' | 'employer' | 'all'
    category: string
    question: string
    answer: string
    audience_gate?: 'public' | 'member' | 'paid_employer_ats'
  }
>(
  staticFaqs: T[],
  options?: {
    includePaidEmployerAts?: boolean
    includeMemberGuides?: boolean
    viewerRole?: 'candidate' | 'employer' | null
  }
): Promise<T[]> {
  const includePaidEmployerAts = options?.includePaidEmployerAts === true
  const includeMemberGuides = options?.includeMemberGuides === true
  const viewerRole = options?.viewerRole ?? null

  const filterByAudienceGate = (items: T[]): T[] =>
    items.filter((item) => {
      if (item.audience_gate === 'paid_employer_ats') {
        if (!includePaidEmployerAts || viewerRole === 'candidate') return false
      }
      if (item.audience_gate === 'member' && !includeMemberGuides) {
        return false
      }
      if (viewerRole === 'employer' && item.target === 'candidate') {
        return false
      }
      if (viewerRole === 'candidate' && item.target === 'employer') {
        return false
      }
      return true
    })

  const client = getOpsServiceClient()
  if (!client) return filterByAudienceGate(staticFaqs)

  try {
    const vault = await loadMergedOpsVault(client)
    const rawKb = vault.monitor_meta?.kb_articles
    if (!Array.isArray(rawKb) || rawKb.length === 0) {
      return filterByAudienceGate(staticFaqs)
    }

    const customerFaqsFromOps = rawKb.filter(
      (a: any) =>
        a &&
        a.visibility === 'customer_faq' &&
        String(a.title || '').trim().length > 0 &&
        String(a.customer_reply_macro || '').trim().length > 0
    )

    if (customerFaqsFromOps.length === 0) {
      return filterByAudienceGate(staticFaqs)
    }

    const merged = [...staticFaqs]

    const sanitizeLegacyVaultCopy = (val: string) =>
      val
        .replace(/Intro\/Convo\s+(?:Identity\s+|Resume\s*&\s*Contact\s+)?Vault/gi, '2-Stage Privacy Vault')
        .replace(/Intro\/Convo/gi, '2-Stage Privacy')

    for (const opsFaq of customerFaqsFromOps) {
      const cleanAnswer = sanitizeLegacyVaultCopy(
        String(opsFaq.customer_reply_macro || '')
          .replace(/^Hi\s+\{\{name\}\},?\s*/i, '')
          .trim()
      )
      const cleanTitle = sanitizeLegacyVaultCopy(String(opsFaq.title || '').trim())
      const rawId = String(opsFaq.id || '').toLowerCase().replace(/^faq-/, '')

      const existingIdx = merged.findIndex(
        (f) =>
          f.id.toLowerCase() === rawId ||
          f.id.toLowerCase() === String(opsFaq.id || '').toLowerCase() ||
          f.question.toLowerCase().trim() === cleanTitle.toLowerCase()
      )

      const resolvedGate: 'public' | 'member' | 'paid_employer_ats' =
        opsFaq.audience_gate === 'paid_employer_ats' ||
        (existingIdx >= 0 && merged[existingIdx].audience_gate === 'paid_employer_ats')
          ? 'paid_employer_ats'
          : opsFaq.audience_gate === 'member' ||
            (existingIdx >= 0 && merged[existingIdx].audience_gate === 'member')
          ? 'member'
          : 'public'

      const formattedFaq = {
        id: existingIdx >= 0 ? merged[existingIdx].id : String(opsFaq.id || `faq-${Date.now()}`),
        target:
          opsFaq.target_role === 'candidate' || opsFaq.target_role === 'employer'
            ? opsFaq.target_role
            : 'all',
        category: sanitizeLegacyVaultCopy(String(opsFaq.category || opsFaq.platform_area || 'General Support')),
        question: cleanTitle,
        answer: cleanAnswer,
        audience_gate: resolvedGate,
      } as T

      if (existingIdx >= 0) {
        if (opsFaq.override_static) {
          merged[existingIdx] = formattedFaq
        }
      } else {
        merged.push(formattedFaq)
      }
    }

    return filterByAudienceGate(merged)
  } catch {
    return filterByAudienceGate(staticFaqs)
  }
}

// ============================================================================
// FOUNDING EMPLOYER LAUNCH OFFER ($25 SELF-FUNDED VERIFICATION PASS + 1 LAUNCH ROLE)
// ============================================================================

let foundingOfferCache: { ts: number; offer: FoundingEmployerOfferConfig } | null = null
const FOUNDING_OFFER_CACHE_TTL_MS = 10_000

export function hashEmployerEin(rawEin: string): string {
  const digits = String(rawEin || "").replace(/\D/g, "").slice(0, 9)
  if (digits.length !== 9) return ""
  const secret =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || "specialsauce-ein-salt-v1"
  return crypto
    .createHmac("sha256", secret)
    .update(`ein:${digits}`)
    .digest("hex")
}

export async function getFoundingEmployerOfferStatus(forceFresh = false): Promise<{
  offer: FoundingEmployerOfferConfig
  enabled: boolean
  maxOrgs: number
  claimedCount: number
  remainingSlots: number
  isAvailable: boolean
  sponsoredBridgeChecksPerRole: number
}> {
  let offer: FoundingEmployerOfferConfig = {
    ...DEFAULT_FOUNDING_EMPLOYER_OFFER,
    redemptions: [],
  }

  if (
    !forceFresh &&
    foundingOfferCache &&
    Date.now() - foundingOfferCache.ts < FOUNDING_OFFER_CACHE_TTL_MS
  ) {
    offer = foundingOfferCache.offer
  } else {
    const client = getOpsServiceClient()
    if (client) {
      let vaultTimer: ReturnType<typeof setTimeout> | null = null
      try {
        const vault = await Promise.race([
          loadMergedOpsVault(client),
          new Promise<null>((resolve) => {
            vaultTimer = setTimeout(() => resolve(null), 4500)
          }),
        ])
        if (vault) {
          offer = mergeFoundingEmployerOffer(vault.monitor_meta?.founding_employer_offer, null)
          foundingOfferCache = { ts: Date.now(), offer }
        } else if (foundingOfferCache) {
          offer = foundingOfferCache.offer
        }
      } catch {
        if (foundingOfferCache) {
          offer = foundingOfferCache.offer
        }
      } finally {
        if (vaultTimer) clearTimeout(vaultTimer)
      }
    }
  }

  const claimedCount = offer.redemptions.length
  const remainingSlots = Math.max(0, offer.max_orgs - claimedCount)
  const isAvailable = Boolean(offer.enabled && remainingSlots > 0)

  return {
    offer,
    enabled: offer.enabled,
    maxOrgs: offer.max_orgs,
    claimedCount,
    remainingSlots,
    isAvailable,
    sponsoredBridgeChecksPerRole: offer.sponsored_bridge_checks_per_role || 10,
  }
}

export async function getPublicFoundingEmployerOfferSummary(
  forceFresh = false
): Promise<PublicFoundingEmployerOfferSummary> {
  const status = await getFoundingEmployerOfferStatus(forceFresh)
  return {
    enabled: status.enabled,
    maxOrgs: status.maxOrgs,
    claimedCount: status.claimedCount,
    remainingSlots: status.remainingSlots,
    isAvailable: status.isAvailable,
    sponsoredBridgeChecksPerRole: status.sponsoredBridgeChecksPerRole,
  }
}

export function findFoundingOfferRedemption(
  redemptions: FoundingEmployerRedemption[],
  criteria: {
    orgId?: string | null
    domain?: string | null
    einHash?: string | null
    adminUserId?: string | null
  }
): { matchedBy: "org_id" | "domain" | "ein_hash" | "admin_user_id"; record: FoundingEmployerRedemption } | null {
  const cleanOrgId = String(criteria.orgId || "").trim()
  const cleanDomain = String(criteria.domain || "").toLowerCase().trim()
  const cleanEinHash = String(criteria.einHash || "").trim()
  const cleanAdminId = String(criteria.adminUserId || "").trim()

  for (const r of redemptions || []) {
    if (cleanOrgId && r.org_id && r.org_id === cleanOrgId) {
      return { matchedBy: "org_id", record: r }
    }
    if (cleanDomain && r.domain && r.domain.toLowerCase().trim() === cleanDomain) {
      return { matchedBy: "domain", record: r }
    }
    if (cleanEinHash && r.ein_hash && r.ein_hash === cleanEinHash) {
      return { matchedBy: "ein_hash", record: r }
    }
    if (cleanAdminId && r.admin_user_id && r.admin_user_id === cleanAdminId) {
      return { matchedBy: "admin_user_id", record: r }
    }
  }
  return null
}

export async function recordFoundingOfferRedemption(input: {
  orgId: string
  domain: string
  einHash: string
  adminUserId: string
}): Promise<{
  success: boolean
  error?: string
  duplicateReason?: "org_id" | "domain" | "ein_hash" | "admin_user_id"
  offer?: FoundingEmployerOfferConfig
}> {
  const client = getOpsServiceClient()
  if (!client) {
    return { success: false, error: "Platform verification ledger is temporarily unavailable." }
  }

  const vault = await loadMergedOpsVault(client)
  const offer = mergeFoundingEmployerOffer(vault.monitor_meta?.founding_employer_offer, null)

  const existing = findFoundingOfferRedemption(offer.redemptions, {
    orgId: input.orgId,
    domain: input.domain,
    einHash: input.einHash,
    adminUserId: input.adminUserId,
  })
  if (existing) {
    // Allow idempotent re-entry if the exact same org + admin is resuming ID verification before publishing
    if (
      existing.record.org_id === input.orgId &&
      existing.record.admin_user_id === input.adminUserId
    ) {
      return { success: true, offer }
    }
    return {
      success: false,
      duplicateReason: existing.matchedBy,
      error:
        "This company domain, federal EIN, or administrator account has already claimed the one-time Founding Employer Launch Offer. You can continue in your $0/mo free workspace test-drive or activate the $99/mo Employer Workspace.",
    }
  }

  if (!offer.enabled || offer.redemptions.length >= offer.max_orgs) {
    return {
      success: false,
      error:
        "All Founding Employer Launch Offer spots have been claimed. Continue in your $0/mo free workspace test-drive or activate the $99/mo Employer Workspace (verification included).",
    }
  }

  const nowIso = new Date().toISOString()
  const newRedemption: FoundingEmployerRedemption = {
    org_id: String(input.orgId).trim(),
    domain: String(input.domain).toLowerCase().trim(),
    ein_hash: String(input.einHash).trim(),
    admin_user_id: String(input.adminUserId).trim(),
    redeemed_at: nowIso,
    launch_role_id: null,
    launch_role_consumed_at: null,
  }

  const updatedOffer: FoundingEmployerOfferConfig = {
    ...offer,
    redemptions: [newRedemption, ...offer.redemptions],
  }

  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    founding_employer_offer: updatedOffer,
  }

  await saveMergedOpsVault(client, vault)
  foundingOfferCache = { ts: Date.now(), offer: updatedOffer }
  return { success: true, offer: updatedOffer }
}

export async function markFoundingLaunchRoleConsumed(input: {
  orgId: string
  jobId: string
  domain?: string | null
  adminUserId?: string | null
}): Promise<{ success: boolean; alreadyConsumedRoleId?: string | null }> {
  const client = getOpsServiceClient()
  if (!client) return { success: false }

  const vault = await loadMergedOpsVault(client)
  const offer = mergeFoundingEmployerOffer(vault.monitor_meta?.founding_employer_offer, null)
  const cleanOrgId = String(input.orgId || "").trim()
  const cleanDomain = String(input.domain || "").toLowerCase().trim()

  const idx = offer.redemptions.findIndex(
    (r) =>
      (cleanOrgId && r.org_id === cleanOrgId) ||
      (cleanDomain && r.domain === cleanDomain)
  )

  const nowIso = new Date().toISOString()
  if (idx >= 0) {
    const existing = offer.redemptions[idx]
    if (existing.launch_role_id && existing.launch_role_id !== input.jobId) {
      return { success: false, alreadyConsumedRoleId: existing.launch_role_id }
    }
    offer.redemptions[idx] = {
      ...existing,
      launch_role_id: existing.launch_role_id || input.jobId,
      launch_role_consumed_at: existing.launch_role_consumed_at || nowIso,
    }
  } else if (cleanOrgId) {
    offer.redemptions.unshift({
      org_id: cleanOrgId,
      domain: cleanDomain,
      ein_hash: "",
      admin_user_id: String(input.adminUserId || "").trim(),
      redeemed_at: nowIso,
      launch_role_id: input.jobId,
      launch_role_consumed_at: nowIso,
    })
  }

  vault.monitor_meta = {
    ...(vault.monitor_meta || {}),
    founding_employer_offer: offer,
  }
  await saveMergedOpsVault(client, vault)
  foundingOfferCache = { ts: Date.now(), offer }
  return { success: true }
}
