import crypto from 'crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type EorPlacementStatus =
  | 'pending_sync'
  | 'onboarding_invited'
  | 'i9_pending'
  | 'w4_pending'
  | 'active_w2'
  | 'converted_direct'
  | 'ended'
  | 'sync_failed'

export type AscenAssignmentStatus =
  | 'pending'
  | 'awaiting_approval'
  | 'live'
  | 'complete'
  | 'denied'

export type AscenClientAgreementStatus = 'pending' | 'sent' | 'signed'

export type AscenJobClassification =
  | 'w-2'
  | 'independent_contractor'
  | 'international_ic'
  | 'international_eor'
  | 'canada_t4'

export type AscenJobCategory =
  | 'IT - Software Development'
  | 'IT - Other'
  | 'Healthcare - Clinical'
  | 'Healthcare - Dental'
  | 'Healthcare - Non-Clinical'
  | 'Clerical/Admin'
  | 'Hospitality/Events'
  | 'Financial/Accountant'
  | 'Life Sciences'
  | 'Marketing/Creative'
  | 'Light Industrial'
  | 'Janitorial'
  | 'Construction'
  | 'Delivery'
  | 'Retail'
  | 'Transportation'
  | 'Skilled Trades'
  | 'Other'
  | 'Engineering'

export type AscenAssignmentEndReason =
  | 'Lack of work / Project completed'
  | 'Laid off'
  | 'Quit'
  | 'Hired permanently by client'
  | 'Terminated'
  | 'Inactivity'
  | 'Inactive Contractor'
  | 'Inactive Partner'
  | 'Inactive Client'
  | 'End Date Reached'
  | 'Never started'
  | 'Leave'
  | 'Other (please specify)'
  | 'Terminated From CRM'
  | 'Moved To New Assignment'

// Live-verified against the Ascen v2 Test API (2026-12-03): POST /v2/webhook_configs accepts
// exactly these 39 event types. 'assignment.ended' is rejected (400 "Invalid operation");
// assignment endings arrive as 'assignment.updated' with status 'complete' (see mapAscenEventToEorStatus).
export const ASCEN_WEBHOOK_EVENT_TYPES = [
  'assignment.created',
  'assignment.updated',
  'assignment.deleted',
  'contractor.created',
  'contractor.updated',
  'contractor.deleted',
  'contractor.onboard_updated',
  'client.created',
  'client.updated',
  'client.deleted',
  'paycheck.created',
  'paycheck.updated',
  'paycheck.deleted',
  'payroll_run.created',
  'payroll_run.updated',
  'payroll_run.deleted',
  'time_sheet.created',
  'time_sheet.updated',
  'time_sheet.deleted',
  'expense.created',
  'expense.updated',
  'expense.deleted',
  'invoice.created',
  'invoice.updated',
  'invoice.deleted',
  'payment.created',
  'payment.updated',
  'payment.deleted',
  'form_i9.created',
  'form_i9.updated',
  'form_i9.deleted',
  'background_check.created',
  'background_check.updated',
  'background_check.deleted',
  'background_check.report_updated',
  'job.created',
  'job.updated',
  'job.deleted',
  'file.created',
] as const

export type WebhookConfigEventType = (typeof ASCEN_WEBHOOK_EVENT_TYPES)[number]

export const ASCEN_DEFAULT_WEBHOOK_URL = 'https://www.specialsauce.io/api/webhooks/ascen'

// Ascen confirmed (Dec 3 2026) that live production uses Checkr "Basic Criminal" at exactly $6.75
// as the required pre-start background check. The $12.39 "State Basic Check" only appears in the
// Ascen test environment, so customer disclosures quote $6.75 plus at-cost optional add-ons.
export const ASCEN_BACKGROUND_CHECK_PASS_THROUGH_PRICE = '$6.75'

export const ASCEN_PASS_THROUGH_BILLING_NOTE =
  `The required pre-start ${ASCEN_BACKGROUND_CHECK_PASS_THROUGH_PRICE} Basic Criminal background check is billed at cost; any optional role-specific screening add-ons and statutory municipal surcharges also pass through strictly at cost on the Employer payroll invoice ($0 SpecialSauce markup, $0 permanent conversion fee).`

// Ascen v2 /submit returns 400 "Client has pending required reviews" while the Employer's
// Ascen client account is still under review. Placements held for this reason stay in
// pending_sync and are auto-submitted when a later client.updated webhook arrives.
export const ASCEN_CLIENT_PENDING_REVIEW_HOLD = 'client_pending_required_reviews' as const

export function isAscenClientPendingReviewDetail(detail?: string | null): boolean {
  return /pending required review/i.test(String(detail || ''))
}

export const ASCEN_SPEC_STUBS = {
  signatureHeaderCandidates: [
    'x-ascen-signature',
    'x-ascen-signature-256',
    'x-webhook-signature',
    'x-signature',
  ],
  eventIdFields: ['id', 'event_id', 'eventId', 'webhook_event_id'],
  eventTypeFields: ['event_type', 'type', 'eventType', 'event'],
  placementIdFields: ['assignment_id', 'assignmentId', 'placement_id', 'placementId'],
  contractorIdFields: ['contractor_id', 'contractorId', 'worker_id', 'workerId', 'employee_id'],
  clientIdFields: ['client_id', 'clientId', 'company_id', 'companyId'],
  jobIdFields: ['job_id', 'jobId'],
  packetIdFields: ['packet_id', 'external_id', 'externalId', 'reference_id', 'specialsauce_packet_id'],
} as const

export interface AscenAddressPayload {
  street_address_line_1: string
  street_address_line_2?: string | null
  city: string
  state: string
  zipcode: string
  country?: string
}

export interface AscenOnboardingProgress {
  required_items: string[]
  completed_items: string[]
  end_reason?: string | null
  ended_at?: string | null
  duplicate_contractor_conflict?: boolean
  duplicate_contractor_detail?: string | null
  has_signed_client_agreement?: boolean | null
  is_ready_to_work?: string | null
  pass_through_billing_note?: string | null
  pending_hold_reason?: string | null
  pending_hold_detail?: string | null
  hold_resolved_at?: string | null
  last_resubmit_attempt_at?: string | null
  last_resubmit_detail?: string | null
}

export interface AscenClientDetails {
  id: string
  active: boolean
  entity_name?: string | null
  has_default_work_from_home_location?: boolean | null
  [key: string]: unknown
}

export interface AscenJobDetails {
  id: string
  status?: string | null
  title?: string | null
  classification?: AscenJobClassification | string | null
  category?: AscenJobCategory | string | null
  workers_comp_code?: string | null
  partner_knows_wc_code?: boolean | null
  wc_code_approved?: boolean | null
  [key: string]: unknown
}

export interface AscenWorkLocationDetails {
  id: string
  name: string
  is_default?: boolean | null
  [key: string]: unknown
}

export interface AscenContractorOnboardItems {
  required?: string[] | null
  completed?: string[] | null
  requires_w2_onboard?: boolean | null
  requires_1099_onboard?: boolean | null
  requires_international_eor_onboard?: boolean | null
  requires_canada_t4_onboard?: boolean | null
  requires_international_ic_onboard?: boolean | null
}

export interface AscenContractorDetails {
  id: string
  active: boolean
  can_enter_time?: boolean | null
  onboard_items?: AscenContractorOnboardItems | null
  has_completed_screenings?: boolean | null
  effective_has_completed_i9?: boolean | null
  has_completed_i9_invite?: boolean | null
  has_completed_id_verification?: boolean | null
  has_completed_payroll?: boolean | null
  has_acknowledged_onboard?: boolean | null
  has_acknowledged_final?: boolean | null
  [key: string]: unknown
}

export interface AscenAssignmentDetails {
  id: string
  status: AscenAssignmentStatus | string
  job_classification?: string | null
  pay_rate?: number | null
  bill_rate?: number | null
  work_from_home?: boolean | null
  has_been_preapproved?: boolean | null
  has_signed_client_agreement?: boolean | null
  is_ready_to_work?: string | null
  end_date?: string | null
  end_reason?: string | null
  end_sub_reason?: string | null
  redirect_url?: string | null
  onboarding_url?: string | null
  contractor?: { id?: string | null; can_enter_time?: boolean | null; [key: string]: unknown } | string | null
  [key: string]: unknown
}

export interface AscenWebhookConfigSecret {
  id: string
  url: string
  event_types?: string[] | null
  secret: string
}

export interface CreateAscenClientInput {
  entity_name: string
  contact_first_name: string
  contact_last_name: string
  contact_email: string
  contact_phone_number: string
  contact_title: string
  website: string
  nature_of_business: string
  currency?: 'usd' | 'cad' | 'gbp' | 'eur'
  default_workers_comp_code?: string | null
  address?: AscenAddressPayload | string | null
  billing_contact_email?: string | null
  billing_contact_first_name?: string | null
  billing_contact_last_name?: string | null
  billing_contact_phone_number?: string | null
  billing_contact_title?: string | null
  timesheet_contact_emails?: string | null
  invoice_frequency?: 'weekly' | 'biweekly' | 'monthly' | 'monthly_strict' | 'semimonthly' | 'semimonthly_strict'
  payment_terms_net_days?: number
}

export interface CreateAscenJobInput {
  client_id: string
  title: string
  description: string
  classification?: AscenJobClassification
  category: AscenJobCategory
  workers_comp_code?: string | null
  partner_knows_wc_code?: boolean | null
  pay_rate?: number | null
  bill_rate?: number | null
  pay_currency?: 'usd' | 'cad' | 'gbp' | 'eur'
  metadata?: Record<string, unknown> | null
}

export interface CreateAscenWorkLocationInput {
  client_id: string
  name: string
  address: AscenAddressPayload
  timesheet_user_emails?: string[] | null
  billing_user_email?: string | null
  billing_cc_emails?: string[] | null
  metadata?: Record<string, unknown> | null
}

export interface CreateAscenContractorInput {
  first_name: string
  last_name: string
  email: string
  phone_number?: string | null
  address?: AscenAddressPayload | null
  recruited_by?: 'partner' | 'client' | 'unknown'
  entity_type?: 'company' | 'individual' | 'corp_to_corp'
  requires_visa_sponsorship?: boolean | null
  metadata?: Record<string, unknown> | null
}

export type CreateAscenContractorResult =
  | { ok: true; contractor: AscenContractorDetails }
  | { ok: false; reason: 'duplicate_contractor_email' | 'api_error'; status: number; detail: string }

export interface CreateAscenAssignmentInput {
  job: string
  contractor?: string | null
  work_location?: string | null
  work_from_home?: boolean
  start_date: string
  pay_rate?: number | null
  bill_rate?: number | null
  pay_currency?: 'usd' | 'cad' | 'gbp' | 'eur'
  default_hours_per_week?: number
  purchase_order?: string | null
  billing_contact_email?: string | null
  time_sheet_emails?: string[] | null
  metadata?: Record<string, unknown> | null
}

export interface ProvisionAscenW2PlacementParams {
  packetId: string
  referenceId: string
  roleTitle: string
  roleDescription?: string | null
  roleCategory?: string | null
  targetStartDate: string
  hourlyPayRate: number
  employerBillRate: number
  weeklyHours: number
  wcCode?: string | null
  poNumber?: string | null
  workFromHome: boolean
  worksiteAddress?: AscenAddressPayload | null
  scopeNote?: string | null
  employer: {
    existingAscenClientId?: string | null
    entityName: string
    contactFirstName: string
    contactLastName: string
    contactEmail: string
    contactPhoneNumber?: string | null
    contactTitle?: string | null
    website?: string | null
    natureOfBusiness?: string | null
    billingEmail?: string | null
    timecardApproverEmail?: string | null
    address?: AscenAddressPayload | null
  }
  professional: {
    existingAscenContractorId?: string | null
    firstName: string
    lastName: string
    email: string
    phoneNumber?: string | null
    address?: AscenAddressPayload | null
  }
}

export interface ProvisionAscenW2PlacementResult {
  status: 'provisioned' | 'duplicate_contractor_email' | 'failed'
  ascenClientId: string | null
  ascenJobId: string | null
  ascenWorkLocationId: string | null
  ascenContractorId: string | null
  ascenAssignmentId: string | null
  assignmentStatus: AscenAssignmentStatus
  canEnterTime: boolean
  hasCompletedScreenings: boolean
  effectiveHasCompletedI9: boolean
  hasSignedClientAgreement: boolean | null
  onboardingUrl: string | null
  onboardingProgress: AscenOnboardingProgress
  reusedClient: boolean
  reusedContractor: boolean
  errorDetail: string | null
}

export interface AscenBackgroundCheckSnapshot {
  id: string | null
  name: string | null
  slug: string | null
  vendor: string | null
  price: number | null
  review_status: string | null
  report_status: string | null
  invitation_status: string | null
  completed_date: string | null
  event_type: string
}

export interface NormalizedAscenWebhookEvent {
  externalEventId: string
  eventType: string
  ascenPlacementId: string | null
  ascenAssignmentId: string | null
  ascenWorkerId: string | null
  ascenContractorId: string | null
  ascenClientId: string | null
  ascenJobId: string | null
  packetId: string | null
  onboardingUrl: string | null
  assignmentStatus: AscenAssignmentStatus | null
  canEnterTime: boolean | null
  hasCompletedScreenings: boolean | null
  effectiveHasCompletedI9: boolean | null
  hasSignedClientAgreement: boolean | null
  onboardRequiredItems: string[] | null
  onboardCompletedItems: string[] | null
  backgroundCheck: AscenBackgroundCheckSnapshot | null
  endReason: string | null
  endedAt: string | null
  mappedStatus: EorPlacementStatus | null
  requiresOpsEscalation: boolean
  opsEscalationSummary: string | null
  rawPayload: Record<string, unknown>
}

const RETRY_DELAYS_MS = [600, 1500, 3200] as const
const REQUEST_TIMEOUT_MS = 15_000
// Ascen create calls (POST) can take well over 15s in the Ascen test environment and still succeed
// server-side. POSTs get a longer timeout and are never blindly retried after a timeout or 5xx,
// because a retry would create a duplicate assignment (live-verified 2026-12-03).
const POST_REQUEST_TIMEOUT_MS = 30_000
const VALID_ASSIGNMENT_STATUSES = new Set<AscenAssignmentStatus>([
  'pending',
  'awaiting_approval',
  'live',
  'complete',
  'denied',
])

function cleanEnv(val?: string | null): string {
  if (!val) return ''
  return val.trim().replace(/^["']+|["']+$/g, '').trim()
}

export function getAscenApiBaseUrl(): string {
  const configured = cleanEnv(process.env.ASCEN_API_BASE_URL)
  return (configured || 'https://api.ascen-sandbox.com').replace(/\/+$/, '')
}

export function isAscenLiveConfigured(): boolean {
  return Boolean(cleanEnv(process.env.ASCEN_API_KEY) && cleanEnv(process.env.ASCEN_CLIENT_ID))
}

export function getAscenServiceClient(): SupabaseClient | null {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL)
  const key = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY)
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  const code = String(err.code || '').toUpperCase()
  const msg = String(err.message || '').toLowerCase()
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the') ||
    msg.includes('schema cache')
  )
}

function sanitizeErrorDetail(raw: string): string {
  const apiKey = cleanEnv(process.env.ASCEN_API_KEY)
  const clientId = cleanEnv(process.env.ASCEN_CLIENT_ID)
  let safe = raw
  if (apiKey) safe = safe.split(apiKey).join('[REDACTED]')
  if (clientId) safe = safe.split(clientId).join('[REDACTED]')
  return safe.slice(0, 500)
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null
  const trimmed = headerValue.trim()
  if (!trimmed) return null
  const asSeconds = Number(trimmed)
  if (Number.isFinite(asSeconds) && asSeconds >= 0) {
    return Math.min(10_000, Math.round(asSeconds * 1000))
  }
  const asDate = Date.parse(trimmed)
  if (!Number.isNaN(asDate)) {
    const delta = asDate - Date.now()
    if (delta > 0) return Math.min(10_000, delta)
  }
  return null
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

function extractErrorDetailFromBody(parsed: unknown, fallbackText: string): string {
  if (parsed && typeof parsed === 'object') {
    const rec = parsed as Record<string, unknown>
    if (typeof rec.detail === 'string' && rec.detail.trim()) {
      return rec.detail.trim()
    }
    if (Array.isArray(rec.detail)) {
      const parts = rec.detail
        .map((item) => {
          if (item && typeof item === 'object') {
            const d = item as Record<string, unknown>
            const loc = Array.isArray(d.loc) ? d.loc.join('.') : ''
            const msg = typeof d.msg === 'string' ? d.msg : JSON.stringify(d)
            return loc ? `${loc}: ${msg}` : msg
          }
          return String(item)
        })
        .filter(Boolean)
      if (parts.length > 0) return parts.join('; ')
    }
    if (typeof rec.message === 'string' && rec.message.trim()) {
      return rec.message.trim()
    }
    if (typeof rec.error === 'string' && rec.error.trim()) {
      return rec.error.trim()
    }
  }
  return fallbackText || 'Unexpected Ascen API response'
}

interface AscenHttpResponse<T> {
  ok: boolean
  status: number
  data: T | null
  detail: string
}

async function ascenRequest<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options?: {
    jsonBody?: Record<string, unknown>
    formBody?: URLSearchParams
  }
): Promise<AscenHttpResponse<T>> {
  const apiKey = cleanEnv(process.env.ASCEN_API_KEY)
  const clientId = cleanEnv(process.env.ASCEN_CLIENT_ID)
  if (!apiKey || !clientId) {
    return {
      ok: false,
      status: 503,
      data: null,
      detail: 'Ascen API credentials are not configured in environment.',
    }
  }

  const url = `${getAscenApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    'Api-Key': apiKey,
    'Client-Id': clientId,
    Accept: 'application/json',
  }

  let body: string | undefined
  if (options?.formBody) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    body = options.formBody.toString()
  } else if (options?.jsonBody) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.jsonBody)
  }

  // Only idempotent methods are safe to replay after a timeout or 5xx; a 429 means Ascen rejected
  // the request outright, so it is safe to retry for every method.
  const retrySafeOnServerError = method !== 'POST'
  const timeoutMs = method === 'POST' ? POST_REQUEST_TIMEOUT_MS : REQUEST_TIMEOUT_MS

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      const res = await fetch(url, {
        method,
        headers,
        body,
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      })

      const rawText = await res.text()
      let parsed: unknown = null
      if (rawText) {
        try {
          parsed = JSON.parse(rawText)
        } catch {
          parsed = null
        }
      }

      if (res.ok) {
        return {
          ok: true,
          status: res.status,
          data: (parsed as T) ?? null,
          detail: '',
        }
      }

      const shouldRetry =
        (res.status === 429 ||
          (retrySafeOnServerError && res.status >= 500 && res.status <= 504)) &&
        attempt < RETRY_DELAYS_MS.length
      if (shouldRetry) {
        const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'))
        const jitter = Math.floor(Math.random() * 250)
        const waitMs = retryAfterMs !== null ? retryAfterMs + jitter : RETRY_DELAYS_MS[attempt] + jitter
        await sleepMs(waitMs)
        continue
      }

      return {
        ok: false,
        status: res.status,
        data: null,
        detail: sanitizeErrorDetail(extractErrorDetailFromBody(parsed, rawText)),
      }
    } catch (err) {
      if (retrySafeOnServerError && attempt < RETRY_DELAYS_MS.length) {
        const jitter = Math.floor(Math.random() * 250)
        await sleepMs(RETRY_DELAYS_MS[attempt] + jitter)
        continue
      }
      const msg = err instanceof Error ? err.message : 'Network error contacting Ascen API'
      return {
        ok: false,
        status: 504,
        data: null,
        detail: sanitizeErrorDetail(msg),
      }
    }
  }

  return {
    ok: false,
    status: 503,
    data: null,
    detail: 'Ascen API request exhausted retry attempts.',
  }
}

export function mapRoleCategoryToAscenJobCategory(
  category?: string | null,
  title?: string | null
): AscenJobCategory {
  const cat = String(category || '').trim().toLowerCase()
  const ttl = String(title || '').trim().toLowerCase()

  if (cat === 'information_technology') {
    if (/(software|engineer|developer|frontend|backend|fullstack|devops|sre|architect)/i.test(ttl)) {
      return 'IT - Software Development'
    }
    return 'IT - Other'
  }
  if (cat === 'clerical_corporate') return 'Clerical/Admin'
  if (cat === 'finance_engineering') {
    if (/(account|financ|audit|tax|controller|cpa|bookkeep|treasury|analyst)/i.test(ttl)) {
      return 'Financial/Accountant'
    }
    return 'Engineering'
  }
  if (cat === 'outdoor_sales_marketing') return 'Marketing/Creative'
  if (cat === 'retail_hospitality') {
    if (/(hotel|event|cater|banquet|hospitality|restaurant|barista|chef|cook|guest)/i.test(ttl)) {
      return 'Hospitality/Events'
    }
    return 'Retail'
  }
  if (cat === 'light_industrial_packaging' || cat === 'non_heavy_warehouse') {
    return 'Light Industrial'
  }
  if (cat === 'eligible_healthcare') {
    if (/(dental|hygienist|orthodont)/i.test(ttl)) return 'Healthcare - Dental'
    if (/(billing|coordinator|admin|scheduler|reception|records|coder)/i.test(ttl)) {
      return 'Healthcare - Non-Clinical'
    }
    return 'Healthcare - Clinical'
  }

  if (/(software|developer|engineer|devops|cloud|cyber|data|it |tech)/i.test(ttl)) {
    return 'IT - Software Development'
  }
  if (/(finance|accountant|cpa|controller|bookkeeper)/i.test(ttl)) {
    return 'Financial/Accountant'
  }
  if (/(marketing|creative|design|brand|sales|account executive)/i.test(ttl)) {
    return 'Marketing/Creative'
  }
  if (/(nurse|rn |lpn|cna|clinical|medical|therapist|phlebotom)/i.test(ttl)) {
    return 'Healthcare - Clinical'
  }
  return 'Clerical/Admin'
}

export function ensureAscenJobDescriptionMinLength(
  title: string,
  rawDescription?: string | null,
  scopeNote?: string | null
): string {
  const baseParts = [
    String(rawDescription || '').trim(),
    String(scopeNote || '').trim(),
  ].filter(Boolean)
  let combined = baseParts.join(' — ').trim()
  if (combined.length >= 200) return combined

  const standardTail =
    `Role: ${title.trim() || 'W-2 Professional Engagement'}. ` +
    'This U.S. W-2 engagement is managed through SpecialSauce Built-In W-2 Payroll with full statutory tax withholding, Workers Compensation coverage, direct deposit, electronic Form I-9 verification, and weekly timecard approval. ' +
    'The Professional performs assigned operational, technical, or professional duties in alignment with Employer standards and project milestones, with a $0 fee path to direct permanent full-time employment.'
  combined = combined ? `${combined} ${standardTail}` : standardTail
  return combined.length >= 200 ? combined : `${combined} ${' '.repeat(0)}Additional scope confirmed in signed placement terms.`
}

function normalizeWebsiteUrl(website?: string | null, domain?: string | null): string {
  const raw = String(website || domain || '').trim()
  if (!raw) return 'https://www.specialsauce.io'
  if (/^https?:\/\//i.test(raw)) return raw
  return `https://${raw.replace(/^\/+/, '')}`
}

function normalizeStartDateIso(rawDate?: string | null): string {
  const cleaned = String(rawDate || '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned
  const parsed = Date.parse(cleaned)
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10)
  }
  const fallback = new Date(Date.now() + 7 * 86_400_000)
  return fallback.toISOString().slice(0, 10)
}

function normalizeAssignmentStatus(raw?: unknown): AscenAssignmentStatus | null {
  if (typeof raw !== 'string') return null
  const norm = raw.trim().toLowerCase() as AscenAssignmentStatus
  return VALID_ASSIGNMENT_STATUSES.has(norm) ? norm : null
}

function isDuplicateContractorEmailError(status: number, detail: string): boolean {
  if (status !== 400 && status !== 422) return false
  const lower = detail.toLowerCase()
  return (
    (lower.includes('email') &&
      (lower.includes('exist') ||
        lower.includes('duplicate') ||
        lower.includes('already') ||
        lower.includes('taken') ||
        lower.includes('unique') ||
        lower.includes('in use') ||
        lower.includes('registered'))) ||
    lower.includes('contractor already exists') ||
    lower.includes('user already exists')
  )
}

export async function createAscenClient(
  input: CreateAscenClientInput
): Promise<AscenClientDetails> {
  const form = new URLSearchParams()
  form.set('entity_name', input.entity_name.trim() || 'Verified Employer')
  form.set('contact_first_name', input.contact_first_name.trim() || 'Hiring')
  form.set('contact_last_name', input.contact_last_name.trim() || 'Lead')
  form.set('contact_email', input.contact_email.trim())
  form.set('contact_phone_number', input.contact_phone_number.trim() || '512-555-0100')
  form.set('contact_title', input.contact_title.trim() || 'Hiring Manager')
  form.set('website', normalizeWebsiteUrl(input.website))
  form.set('nature_of_business', input.nature_of_business.trim() || 'Professional & Technology Services')
  form.set('currency', input.currency || 'usd')

  if (input.default_workers_comp_code) {
    form.set('default_workers_comp_code', input.default_workers_comp_code.trim())
  }
  // Live-verified (Ascen v2 Test API, 2026-12-03): the full billing contact block is enforced at
  // runtime (400 "Missing required field" without it) even though the published schema marks it
  // optional. Default each part to the primary contact when no dedicated billing contact is set.
  form.set(
    'billing_contact_first_name',
    input.billing_contact_first_name?.trim() || form.get('contact_first_name') || 'Hiring'
  )
  form.set(
    'billing_contact_last_name',
    input.billing_contact_last_name?.trim() || form.get('contact_last_name') || 'Lead'
  )
  form.set(
    'billing_contact_email',
    input.billing_contact_email?.trim() || input.contact_email.trim()
  )
  form.set(
    'billing_contact_phone_number',
    input.billing_contact_phone_number?.trim() || form.get('contact_phone_number') || '512-555-0100'
  )
  form.set(
    'billing_contact_title',
    input.billing_contact_title?.trim() || form.get('contact_title') || 'Hiring Manager'
  )
  if (input.timesheet_contact_emails) {
    form.set('timesheet_contact_emails', input.timesheet_contact_emails.trim())
  }
  if (input.invoice_frequency) {
    form.set('invoice_frequency', input.invoice_frequency)
  }
  if (typeof input.payment_terms_net_days === 'number') {
    form.set('payment_terms_net_days', String(Math.max(0, Math.min(365, Math.round(input.payment_terms_net_days)))))
  }
  if (input.address) {
    if (typeof input.address === 'string') {
      form.set('address', input.address)
    } else {
      form.set(
        'address',
        JSON.stringify({
          street_address_line_1: input.address.street_address_line_1,
          street_address_line_2: input.address.street_address_line_2 || null,
          city: input.address.city,
          state: input.address.state,
          zipcode: input.address.zipcode,
          country: input.address.country || 'US',
        })
      )
    }
  }

  const res = await ascenRequest<AscenClientDetails>('POST', '/v2/clients', { formBody: form })
  if (!res.ok || !res.data?.id) {
    throw new Error(`Ascen POST /v2/clients failed (${res.status}): ${res.detail}`)
  }
  return res.data
}

export async function createAscenJob(input: CreateAscenJobInput): Promise<AscenJobDetails> {
  const wcClean = input.workers_comp_code?.trim() || null
  const body: Record<string, unknown> = {
    client_id: input.client_id,
    title: input.title.trim() || 'W-2 Professional Role',
    description: ensureAscenJobDescriptionMinLength(input.title, input.description),
    classification: input.classification || 'w-2',
    category: input.category,
    pay_currency: input.pay_currency || 'usd',
    partner_knows_wc_code:
      typeof input.partner_knows_wc_code === 'boolean'
        ? input.partner_knows_wc_code
        : Boolean(wcClean),
  }
  if (wcClean) body.workers_comp_code = wcClean
  if (typeof input.pay_rate === 'number' && input.pay_rate >= 0) body.pay_rate = input.pay_rate
  if (typeof input.bill_rate === 'number' && input.bill_rate >= 0) body.bill_rate = input.bill_rate
  if (input.metadata) body.metadata = input.metadata

  const res = await ascenRequest<AscenJobDetails>('POST', '/v2/jobs', { jsonBody: body })
  if (!res.ok || !res.data?.id) {
    throw new Error(`Ascen POST /v2/jobs failed (${res.status}): ${res.detail}`)
  }
  return res.data
}

export async function createAscenWorkLocation(
  input: CreateAscenWorkLocationInput
): Promise<AscenWorkLocationDetails> {
  const body: Record<string, unknown> = {
    client_id: input.client_id,
    name: input.name.trim() || 'Primary Employer Worksite',
    address: {
      street_address_line_1: input.address.street_address_line_1,
      street_address_line_2: input.address.street_address_line_2 || null,
      city: input.address.city,
      state: input.address.state,
      zipcode: input.address.zipcode,
      country: input.address.country || 'US',
    },
  }
  if (input.timesheet_user_emails?.length) {
    body.timesheet_user_emails = input.timesheet_user_emails
  }
  if (input.billing_user_email) {
    body.billing_user_email = input.billing_user_email
  }
  if (input.billing_cc_emails?.length) {
    body.billing_cc_emails = input.billing_cc_emails
  }
  if (input.metadata) {
    body.metadata = input.metadata
  }

  const res = await ascenRequest<AscenWorkLocationDetails>('POST', '/v2/work_locations', {
    jsonBody: body,
  })
  if (!res.ok || !res.data?.id) {
    throw new Error(`Ascen POST /v2/work_locations failed (${res.status}): ${res.detail}`)
  }
  return res.data
}

export async function createAscenContractor(
  input: CreateAscenContractorInput
): Promise<CreateAscenContractorResult> {
  const body: Record<string, unknown> = {
    first_name: input.first_name.trim() || 'Verified',
    last_name: input.last_name.trim() || 'Professional',
    email: input.email.trim().toLowerCase(),
    recruited_by: input.recruited_by || 'partner',
    entity_type: input.entity_type || 'individual',
  }
  if (input.phone_number?.trim()) {
    body.phone_number = input.phone_number.trim()
  }
  if (input.address) {
    body.address = {
      street_address_line_1: input.address.street_address_line_1,
      street_address_line_2: input.address.street_address_line_2 || null,
      city: input.address.city,
      state: input.address.state,
      zipcode: input.address.zipcode,
      country: input.address.country || 'US',
    }
  }
  if (typeof input.requires_visa_sponsorship === 'boolean') {
    body.requires_visa_sponsorship = input.requires_visa_sponsorship
  }
  if (input.metadata) {
    body.metadata = input.metadata
  }

  const res = await ascenRequest<AscenContractorDetails>('POST', '/v2/contractors', {
    jsonBody: body,
  })
  if (res.ok && res.data?.id) {
    return { ok: true, contractor: res.data }
  }
  if (isDuplicateContractorEmailError(res.status, res.detail)) {
    return {
      ok: false,
      reason: 'duplicate_contractor_email',
      status: res.status,
      detail: res.detail,
    }
  }
  return {
    ok: false,
    reason: 'api_error',
    status: res.status,
    detail: res.detail,
  }
}

export async function createAscenAssignment(
  input: CreateAscenAssignmentInput
): Promise<AscenAssignmentDetails> {
  const body: Record<string, unknown> = {
    job: input.job,
    start_date: normalizeStartDateIso(input.start_date),
    pay_currency: input.pay_currency || 'usd',
    default_hours_per_week:
      typeof input.default_hours_per_week === 'number' && input.default_hours_per_week > 0
        ? input.default_hours_per_week
        : 40,
  }
  if (input.contractor) body.contractor = input.contractor
  if (input.work_from_home) {
    body.work_from_home = true
  } else {
    body.work_from_home = false
    if (input.work_location) body.work_location = input.work_location
  }
  if (typeof input.pay_rate === 'number' && input.pay_rate >= 0) body.pay_rate = input.pay_rate
  if (typeof input.bill_rate === 'number' && input.bill_rate >= 0) body.bill_rate = input.bill_rate
  if (input.purchase_order) body.purchase_order = input.purchase_order
  if (input.billing_contact_email) body.billing_contact_email = input.billing_contact_email
  if (input.time_sheet_emails?.length) body.time_sheet_emails = input.time_sheet_emails
  if (input.metadata) body.metadata = input.metadata

  const res = await ascenRequest<AscenAssignmentDetails>('POST', '/v2/assignments', {
    jsonBody: body,
  })
  if (!res.ok || !res.data?.id) {
    throw new Error(`Ascen POST /v2/assignments failed (${res.status}): ${res.detail}`)
  }
  return res.data
}

// Ascen production catalog (Current Active Background Checks, Dec 3 2026): Checkr "Basic Criminal"
// ($6.75: Global Watchlist + National Criminal + Sex Offender + SSN Trace) is the primary minimum
// package; Checkr "State Basic Check" (688a7341da07c1445177058a, $12.39) is the usual fallback.
export const ASCEN_PREFERRED_MIN_BACKGROUND_PACKAGE_ID = '68cac71d374572df5cffdb95'

interface AscenScreeningPackage {
  id?: string | null
  slug?: string | null
  name?: string | null
  type?: string | null
  price?: number | null
  active?: boolean | null
  is_international?: boolean | null
  has_minimum_background_checks?: boolean | null
}

/**
 * Live-verified (Ascen v2 Test API, 2026-12-03): /submit returns 400 "Background check with
 * required SSN trace and National Criminal Search is required for this assignment" until a
 * minimum background check is ordered. Picks ASCEN_MIN_BACKGROUND_PACKAGE_ID when set; otherwise
 * the $6.75 Checkr Basic Criminal package (ASCEN_PREFERRED_MIN_BACKGROUND_PACKAGE_ID) when offered,
 * falling back to the lowest-priced active domestic package flagged has_minimum_background_checks,
 * and orders it
 * via POST /v2/background_checks charged to the client (pass-through on the Employer invoice).
 */
export async function orderAscenMinimumBackgroundCheck(
  assignmentId: string
): Promise<{ ok: boolean; packageId: string | null; packageSlug: string | null; detail: string }> {
  const assignmentRes = await ascenRequest<Record<string, unknown>>(
    'GET',
    `/v2/assignments/${encodeURIComponent(assignmentId)}`
  )
  if (!assignmentRes.ok || !assignmentRes.data) {
    return { ok: false, packageId: null, packageSlug: null, detail: assignmentRes.detail || 'Assignment lookup failed' }
  }
  const available = Array.isArray(assignmentRes.data.available_screening_packages)
    ? (assignmentRes.data.available_screening_packages as AscenScreeningPackage[])
    : []
  const pinnedId = cleanEnv(process.env.ASCEN_MIN_BACKGROUND_PACKAGE_ID)
  const domesticChecks = available.filter(
    (p) =>
      typeof p.id === 'string' &&
      p.active !== false &&
      p.is_international !== true &&
      (p.type || 'background_check') === 'background_check'
  )
  const byPrice = (a: AscenScreeningPackage, b: AscenScreeningPackage) =>
    (Number(a.price ?? Infinity) || Infinity) - (Number(b.price ?? Infinity) || Infinity)
  let eligiblePackages: AscenScreeningPackage[]
  if (pinnedId) {
    eligiblePackages = domesticChecks.filter((p) => p.id === pinnedId)
  } else {
    // Prefer the Ascen-confirmed $6.75 Checkr Basic Criminal package; otherwise fall back to the
    // lowest-priced package flagged as meeting the minimum (e.g. $12.39 State Basic Check).
    const preferred = domesticChecks.find(
      (p) => p.id === ASCEN_PREFERRED_MIN_BACKGROUND_PACKAGE_ID && p.has_minimum_background_checks !== false
    )
    const fallbacks = domesticChecks
      .filter((p) => p.has_minimum_background_checks === true && p.id !== preferred?.id)
      .sort(byPrice)
    eligiblePackages = preferred ? [preferred, ...fallbacks] : fallbacks
  }
  const chosen = eligiblePackages[0]
  if (!chosen?.id) {
    return {
      ok: false,
      packageId: null,
      packageSlug: null,
      detail: pinnedId
        ? `Pinned screening package ${pinnedId} is not available for this assignment.`
        : 'No active minimum background check package is available for this assignment.',
    }
  }

  // Never double-order (and double-bill the Employer): if a qualifying minimum background check
  // is already attached to this assignment, reuse it instead of placing a second order.
  const qualifyingIds = new Set(eligiblePackages.map((p) => String(p.id)))
  const existingChecks = Array.isArray(assignmentRes.data.background_checks)
    ? (assignmentRes.data.background_checks as Array<Record<string, unknown>>)
    : []
  const existing = existingChecks.find(
    (bc) => typeof bc?.screening_package_id === 'string' && qualifyingIds.has(bc.screening_package_id)
  )
  if (existing) {
    return {
      ok: true,
      packageId: String(existing.screening_package_id),
      packageSlug: null,
      detail: 'already_present',
    }
  }

  const orderRes = await ascenRequest<Record<string, unknown>>('POST', '/v2/background_checks', {
    jsonBody: {
      assignment_id: assignmentId,
      screening_packages: [{ id: chosen.id, charge_to_client: true }],
    },
  })
  return {
    ok: orderRes.ok,
    packageId: chosen.id,
    packageSlug: chosen.slug || null,
    detail: orderRes.ok ? '' : orderRes.detail,
  }
}

export type AscenSubmitAttempt =
  | {
      outcome: 'submitted'
      assignment: AscenAssignmentDetails
      orderedBackgroundPackageId: string | null
    }
  | {
      outcome: 'client_review_pending' | 'failed'
      status: number
      detail: string
      orderedBackgroundPackageId: string | null
    }

/**
 * Non-throwing POST /v2/assignments/{id}/submit. Orders the minimum background check once when
 * Ascen requires it, then classifies the result so webhook callers can stay idempotent:
 * 'client_review_pending' means Ascen still reports "Client has pending required reviews".
 */
export async function attemptAscenAssignmentSubmit(assignmentId: string): Promise<AscenSubmitAttempt> {
  const path = `/v2/assignments/${encodeURIComponent(assignmentId)}/submit`
  let orderedBackgroundPackageId: string | null = null
  let res = await ascenRequest<AscenAssignmentDetails>('POST', path)
  if (
    !res.ok &&
    res.status === 400 &&
    /background check/i.test(res.detail) &&
    !isAscenClientPendingReviewDetail(res.detail)
  ) {
    const order = await orderAscenMinimumBackgroundCheck(assignmentId)
    if (!order.ok) {
      return {
        outcome: 'failed',
        status: 400,
        detail: `Ascen minimum background check order failed for assignment ${assignmentId}: ${order.detail}`,
        orderedBackgroundPackageId: null,
      }
    }
    orderedBackgroundPackageId = order.packageId
    res = await ascenRequest<AscenAssignmentDetails>('POST', path)
  }

  if (res.ok) {
    const assignment = res.data?.id ? res.data : await getAscenAssignment(assignmentId)
    if (assignment?.id) {
      return { outcome: 'submitted', assignment, orderedBackgroundPackageId }
    }
    return {
      outcome: 'failed',
      status: res.status,
      detail: 'Ascen accepted /submit but returned no assignment record.',
      orderedBackgroundPackageId,
    }
  }

  // Ascen can apply the submission and then reject the follow-on approval step with a 400 (e.g.
  // "Partner agreement review must be approved before approving assignments") while the
  // assignment is already awaiting_approval. Trust the assignment record over the error.
  const current = await getAscenAssignment(assignmentId)
  const currentStatus = normalizeAssignmentStatus(current?.status)
  if (current?.id && (currentStatus === 'awaiting_approval' || currentStatus === 'live')) {
    return { outcome: 'submitted', assignment: current, orderedBackgroundPackageId }
  }

  return {
    outcome: isAscenClientPendingReviewDetail(res.detail) ? 'client_review_pending' : 'failed',
    status: res.status,
    detail: res.detail,
    orderedBackgroundPackageId,
  }
}

export async function submitAscenAssignment(
  assignmentId: string
): Promise<AscenAssignmentDetails> {
  const attempt = await attemptAscenAssignmentSubmit(assignmentId)
  if (attempt.outcome === 'submitted') return attempt.assignment
  if (/background check order failed/i.test(attempt.detail)) {
    throw new Error(attempt.detail)
  }
  throw new Error(
    `Ascen POST /v2/assignments/${assignmentId}/submit failed (${attempt.status}): ${attempt.detail}`
  )
}

export async function getAscenAssignment(
  assignmentId: string
): Promise<AscenAssignmentDetails | null> {
  const res = await ascenRequest<AscenAssignmentDetails>(
    'GET',
    `/v2/assignments/${encodeURIComponent(assignmentId)}`
  )
  if (!res.ok) return null
  return res.data
}

export async function getAscenContractor(
  contractorId: string
): Promise<AscenContractorDetails | null> {
  const res = await ascenRequest<AscenContractorDetails>(
    'GET',
    `/v2/contractors/${encodeURIComponent(contractorId)}`
  )
  if (!res.ok) return null
  return res.data
}

export async function endAscenAssignment(
  assignmentId: string,
  mode: 'convert_direct' | 'wrap_up_assignment',
  effectiveEndDate?: string
): Promise<{
  ok: boolean
  reason: AscenAssignmentEndReason
  assignment: AscenAssignmentDetails | null
  detail: string
}> {
  const reason: AscenAssignmentEndReason =
    mode === 'convert_direct'
      ? 'Hired permanently by client'
      : 'Lack of work / Project completed'
  // Ascen rejects future end dates ("End date cannot be in the future"); default to today's US
  // Central date so evening requests never roll forward into tomorrow's UTC date.
  const todayCentral = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
  const dateStr = effectiveEndDate ? normalizeStartDateIso(effectiveEndDate) : todayCentral
  const body: Record<string, unknown> = {
    reason,
    end_date: dateStr,
    last_day_of_work: dateStr,
    additional:
      mode === 'convert_direct'
        ? 'Converted to direct full-time Employer W-2 hire ($0 SpecialSauce conversion fee).'
        : 'Standard W-2 assignment wrap-up requested by Employer.',
  }

  const res = await ascenRequest<AscenAssignmentDetails>(
    'POST',
    `/v2/assignments/${encodeURIComponent(assignmentId)}/end`,
    { jsonBody: body }
  )
  return {
    ok: res.ok,
    reason,
    assignment: res.data,
    detail: res.detail,
  }
}

export async function registerAscenWebhookConfig(
  targetUrl = ASCEN_DEFAULT_WEBHOOK_URL,
  events: readonly WebhookConfigEventType[] = ASCEN_WEBHOOK_EVENT_TYPES
): Promise<AscenWebhookConfigSecret> {
  const res = await ascenRequest<AscenWebhookConfigSecret>('POST', '/v2/webhook_configs', {
    jsonBody: {
      url: targetUrl,
      event_types: Array.from(events),
    },
  })
  if (!res.ok || !res.data?.id) {
    throw new Error(`Ascen POST /v2/webhook_configs failed (${res.status}): ${res.detail}`)
  }
  return res.data
}

export async function provisionAscenW2Placement(
  params: ProvisionAscenW2PlacementParams
): Promise<ProvisionAscenW2PlacementResult> {
  let ascenClientId: string | null = params.employer.existingAscenClientId?.trim() || null
  let ascenJobId: string | null = null
  let ascenWorkLocationId: string | null = null
  let ascenContractorId: string | null = params.professional.existingAscenContractorId?.trim() || null
  let ascenAssignmentId: string | null = null
  const reusedClient = Boolean(ascenClientId)
  const reusedContractor = Boolean(ascenContractorId)

  const baseProgress: AscenOnboardingProgress = {
    required_items: [],
    completed_items: [],
    pass_through_billing_note: ASCEN_PASS_THROUGH_BILLING_NOTE,
  }

  try {
    // Step 1: Reuse or Create Client (application/x-www-form-urlencoded)
    if (!ascenClientId) {
      const client = await createAscenClient({
        entity_name: params.employer.entityName,
        contact_first_name: params.employer.contactFirstName,
        contact_last_name: params.employer.contactLastName,
        contact_email: params.employer.contactEmail,
        contact_phone_number: params.employer.contactPhoneNumber || '512-555-0100',
        contact_title: params.employer.contactTitle || 'Hiring Manager',
        website: normalizeWebsiteUrl(params.employer.website),
        nature_of_business: params.employer.natureOfBusiness || 'Professional & Technology Services',
        currency: 'usd',
        default_workers_comp_code: params.wcCode || '8810',
        address: params.employer.address || null,
        billing_contact_email: params.employer.billingEmail || params.employer.contactEmail,
        timesheet_contact_emails: params.employer.timecardApproverEmail || params.employer.contactEmail,
      })
      ascenClientId = client.id
    }

    // Step 2: Create Job (W-2, description >= 200 chars)
    const job = await createAscenJob({
      client_id: ascenClientId,
      title: params.roleTitle,
      description: ensureAscenJobDescriptionMinLength(
        params.roleTitle,
        params.roleDescription,
        params.scopeNote
      ),
      classification: 'w-2',
      category: mapRoleCategoryToAscenJobCategory(params.roleCategory, params.roleTitle),
      workers_comp_code: params.wcCode || '8810',
      partner_knows_wc_code: Boolean(params.wcCode?.trim()),
      pay_rate: params.hourlyPayRate,
      bill_rate: params.employerBillRate,
      pay_currency: 'usd',
      metadata: {
        packet_id: params.packetId,
        reference_id: params.referenceId,
      },
    })
    ascenJobId = job.id

    // Step 3: Create Work Location ONLY when onsite/hybrid (work_from_home === false)
    if (!params.workFromHome && params.worksiteAddress) {
      const wl = await createAscenWorkLocation({
        client_id: ascenClientId,
        name: `${params.employer.entityName} — ${params.worksiteAddress.city}, ${params.worksiteAddress.state}`,
        address: params.worksiteAddress,
        timesheet_user_emails: params.employer.timecardApproverEmail
          ? [params.employer.timecardApproverEmail]
          : null,
        billing_user_email: params.employer.billingEmail || null,
        metadata: {
          packet_id: params.packetId,
          reference_id: params.referenceId,
        },
      })
      ascenWorkLocationId = wl.id
    }

    // Step 4: Reuse or Create Contractor (with duplicate-email conflict capture)
    let contractorDetails: AscenContractorDetails | null = null
    if (!ascenContractorId) {
      const contractorRes = await createAscenContractor({
        first_name: params.professional.firstName,
        last_name: params.professional.lastName,
        email: params.professional.email,
        phone_number: params.professional.phoneNumber || null,
        address: params.professional.address || null,
        recruited_by: 'partner',
        entity_type: 'individual',
        metadata: {
          packet_id: params.packetId,
          reference_id: params.referenceId,
        },
      })
      if (!contractorRes.ok) {
        if (contractorRes.reason === 'duplicate_contractor_email') {
          return {
            status: 'duplicate_contractor_email',
            ascenClientId,
            ascenJobId,
            ascenWorkLocationId,
            ascenContractorId: null,
            ascenAssignmentId: null,
            assignmentStatus: 'pending',
            canEnterTime: false,
            hasCompletedScreenings: false,
            effectiveHasCompletedI9: false,
            hasSignedClientAgreement: null,
            onboardingUrl: null,
            onboardingProgress: {
              ...baseProgress,
              duplicate_contractor_conflict: true,
              duplicate_contractor_detail: contractorRes.detail,
            },
            reusedClient,
            reusedContractor: false,
            errorDetail: contractorRes.detail,
          }
        }
        throw new Error(`Ascen POST /v2/contractors failed (${contractorRes.status}): ${contractorRes.detail}`)
      }
      contractorDetails = contractorRes.contractor
      ascenContractorId = contractorDetails.id
    } else {
      contractorDetails = await getAscenContractor(ascenContractorId)
    }

    // Step 5: Create Assignment + Immediately Submit Assignment
    const createdAssignment = await createAscenAssignment({
      job: ascenJobId,
      contractor: ascenContractorId,
      work_location: params.workFromHome ? null : ascenWorkLocationId,
      work_from_home: params.workFromHome,
      start_date: params.targetStartDate,
      pay_rate: params.hourlyPayRate,
      bill_rate: params.employerBillRate,
      pay_currency: 'usd',
      default_hours_per_week: params.weeklyHours,
      purchase_order: params.poNumber || null,
      billing_contact_email: params.employer.billingEmail || null,
      time_sheet_emails: params.employer.timecardApproverEmail
        ? [params.employer.timecardApproverEmail]
        : null,
      metadata: {
        packet_id: params.packetId,
        reference_id: params.referenceId,
        pass_through_billing: `${ASCEN_BACKGROUND_CHECK_PASS_THROUGH_PRICE} Basic Criminal background check at cost + optional add-ons and statutory municipal surcharges at cost, $0 markup`,
      },
    })
    ascenAssignmentId = createdAssignment.id

    const submittedAssignment = await submitAscenAssignment(ascenAssignmentId)
    const assignmentStatus =
      normalizeAssignmentStatus(submittedAssignment.status) ||
      normalizeAssignmentStatus(createdAssignment.status) ||
      'awaiting_approval'

    const requiredItems = Array.isArray(contractorDetails?.onboard_items?.required)
      ? contractorDetails.onboard_items.required.map(String)
      : []
    const completedItems = Array.isArray(contractorDetails?.onboard_items?.completed)
      ? contractorDetails.onboard_items.completed.map(String)
      : []

    const canEnterTime = Boolean(contractorDetails?.can_enter_time === true)
    const hasCompletedScreenings = Boolean(contractorDetails?.has_completed_screenings === true)
    const effectiveHasCompletedI9 = Boolean(contractorDetails?.effective_has_completed_i9 === true)
    const hasSignedClientAgreement =
      typeof submittedAssignment.has_signed_client_agreement === 'boolean'
        ? submittedAssignment.has_signed_client_agreement
        : null
    const onboardingUrl =
      (typeof submittedAssignment.onboarding_url === 'string' && submittedAssignment.onboarding_url) ||
      (typeof submittedAssignment.redirect_url === 'string' && submittedAssignment.redirect_url) ||
      null

    return {
      status: 'provisioned',
      ascenClientId,
      ascenJobId,
      ascenWorkLocationId,
      ascenContractorId,
      ascenAssignmentId,
      assignmentStatus,
      canEnterTime,
      hasCompletedScreenings,
      effectiveHasCompletedI9,
      hasSignedClientAgreement,
      onboardingUrl,
      onboardingProgress: {
        ...baseProgress,
        required_items: requiredItems,
        completed_items: completedItems,
        has_signed_client_agreement: hasSignedClientAgreement,
        is_ready_to_work:
          typeof submittedAssignment.is_ready_to_work === 'string'
            ? submittedAssignment.is_ready_to_work
            : null,
      },
      reusedClient,
      reusedContractor,
      errorDetail: null,
    }
  } catch (err) {
    const detail = sanitizeErrorDetail(
      err instanceof Error ? err.message : 'Ascen provisioning failed'
    )
    // Tag the specific hold so a later client.updated webhook can safely auto-submit it.
    const heldForClientReview = Boolean(ascenAssignmentId) && isAscenClientPendingReviewDetail(detail)
    return {
      status: 'failed',
      ascenClientId,
      ascenJobId,
      ascenWorkLocationId,
      ascenContractorId,
      ascenAssignmentId,
      assignmentStatus: 'pending',
      canEnterTime: false,
      hasCompletedScreenings: false,
      effectiveHasCompletedI9: false,
      hasSignedClientAgreement: null,
      onboardingUrl: null,
      onboardingProgress: heldForClientReview
        ? {
            ...baseProgress,
            pending_hold_reason: ASCEN_CLIENT_PENDING_REVIEW_HOLD,
            pending_hold_detail: detail,
          }
        : baseProgress,
      reusedClient,
      reusedContractor,
      errorDetail: detail,
    }
  }
}

export function verifyAscenWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  const secret = cleanEnv(webhookSecret)
  const sig = cleanEnv(signatureHeader)
  if (!secret || !sig) return false

  const normalizedSig = sig.replace(/^sha256=/i, '').trim()
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex')

  const sigBuf = Buffer.from(normalizedSig, 'utf8')
  const expBuf = Buffer.from(expectedHex, 'utf8')
  if (sigBuf.length !== expBuf.length) return false
  return crypto.timingSafeEqual(sigBuf, expBuf)
}

const ASCEN_SVIX_TOLERANCE_SECONDS = 5 * 60

/**
 * Ascen v2 delivers webhooks via Svix-style signing (endpoint ids `ep_...`, secrets `whsec_...`).
 * Headers: `svix-id` (or `webhook-id`), `svix-timestamp`, `svix-signature` ("v1,BASE64 v1,BASE64 ...").
 * Signed content: `${id}.${timestamp}.${rawBody}`, HMAC-SHA256 keyed by base64-decoded secret.
 */
export function verifyAscenSvixSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  const secret = cleanEnv(webhookSecret)
  const msgId = cleanEnv(headers.id)
  const ts = cleanEnv(headers.timestamp)
  const sigHeader = cleanEnv(headers.signature)
  if (!secret || !msgId || !ts || !sigHeader) return false

  const tsNum = Number(ts)
  if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > ASCEN_SVIX_TOLERANCE_SECONDS) {
    return false
  }

  const keyB64 = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret
  let key: Buffer
  try {
    key = Buffer.from(keyB64, 'base64')
  } catch {
    return false
  }
  if (key.length === 0) return false

  const expected = crypto
    .createHmac('sha256', key)
    .update(`${msgId}.${ts}.${rawBody}`, 'utf8')
    .digest('base64')
  const expBuf = Buffer.from(expected, 'utf8')

  for (const part of sigHeader.split(' ')) {
    const [version, sig] = part.split(',', 2)
    if (version !== 'v1' || !sig) continue
    const sigBuf = Buffer.from(sig.trim(), 'utf8')
    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
      return true
    }
  }
  return false
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>
  }
  return null
}

function pickFirstString(
  obj: Record<string, unknown> | null | undefined,
  keys: readonly string[]
): string | null {
  if (!obj) return null
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim()
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val)
    }
  }
  return null
}

function pickBoolean(
  obj: Record<string, unknown> | null | undefined,
  keys: readonly string[]
): boolean | null {
  if (!obj) return null
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === 'boolean') return val
  }
  return null
}

function pickStringArray(
  obj: Record<string, unknown> | null | undefined,
  key: string
): string[] | null {
  if (!obj) return null
  const val = obj[key]
  if (!Array.isArray(val)) return null
  return val.map((v) => String(v || '').trim()).filter(Boolean)
}

export function mapAscenEventToEorStatus(
  eventType: string,
  assignmentStatus?: AscenAssignmentStatus | null,
  canEnterTime?: boolean | null,
  endReason?: string | null,
  effectiveHasCompletedI9?: boolean | null
): EorPlacementStatus | null {
  const norm = eventType.trim().toLowerCase()
  const reasonNorm = String(endReason || '').trim().toLowerCase()

  if (assignmentStatus === 'denied' || norm === 'assignment.denied') {
    return 'sync_failed'
  }
  if (assignmentStatus === 'complete' || norm === 'assignment.ended') {
    if (reasonNorm.includes('hired permanently')) return 'converted_direct'
    return 'ended'
  }
  if (assignmentStatus === 'awaiting_approval') {
    // Active compliance, 3-party client agreement, or Workers' Comp review hold — NOT an error.
    return 'onboarding_invited'
  }
  if (assignmentStatus === 'live') {
    if (canEnterTime === true) return 'active_w2'
    if (effectiveHasCompletedI9 === false) return 'i9_pending'
    return 'onboarding_invited'
  }
  if (assignmentStatus === 'pending') {
    return 'onboarding_invited'
  }

  if (norm === 'contractor.onboard_updated' || norm === 'contractor.updated' || norm === 'contractor.created') {
    if (canEnterTime === true) return 'active_w2'
    if (effectiveHasCompletedI9 === false) return 'i9_pending'
    return 'onboarding_invited'
  }
  if (norm.startsWith('form_i9.')) {
    if (effectiveHasCompletedI9 === true && canEnterTime === true) return 'active_w2'
    return 'i9_pending'
  }
  if (norm.startsWith('background_check.')) {
    return canEnterTime === true ? 'active_w2' : 'onboarding_invited'
  }
  if (norm.startsWith('assignment.')) {
    return 'onboarding_invited'
  }
  if (norm.includes('onboarding') && norm.includes('invited')) return 'onboarding_invited'
  if (norm.includes('i9')) return 'i9_pending'
  if (norm.includes('w4')) return 'w4_pending'
  if (norm.includes('active') || norm.includes('onboarding.completed')) return 'active_w2'
  if (norm.includes('converted')) return 'converted_direct'
  if (norm.includes('terminated') || norm.includes('ended')) return 'ended'
  if (norm.includes('failed') || norm.includes('rejected') || norm.includes('denied')) return 'sync_failed'
  return null
}

function detectAdverseBackgroundCheck(
  eventType: string,
  dataObj: Record<string, unknown>
): string | null {
  const normEvent = eventType.trim().toLowerCase()
  if (!normEvent.startsWith('background_check.')) return null
  const fields = [
    dataObj.review_status,
    dataObj.adjudication,
    dataObj.report_status,
    dataObj.status,
  ]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean)

  for (const val of fields) {
    if (
      val === 'not_eligible' ||
      val === 'failed' ||
      val === 'rejected' ||
      val.includes('adverse') ||
      val.includes('consider') ||
      val.includes('disqualif')
    ) {
      return `Background check flagged status "${val}" on event ${eventType}.`
    }
  }
  return null
}

export function parseAscenWebhookPayload(
  payload: Record<string, unknown>,
  options?: { deliveryId?: string | null }
): NormalizedAscenWebhookEvent {
  const dataObj = asRecord(payload.data) || asRecord(payload.object) || payload
  const nestedAssignment = asRecord(dataObj.assignment)
  const nestedContractor = asRecord(dataObj.contractor)
  const nestedClient = asRecord(dataObj.client)
  const nestedJob = asRecord(dataObj.job)
  const metaObj =
    asRecord(dataObj.metadata) ||
    asRecord(nestedAssignment?.metadata) ||
    asRecord(nestedContractor?.metadata) ||
    asRecord(payload.metadata)

  const eventType =
    pickFirstString(payload, ASCEN_SPEC_STUBS.eventTypeFields) ||
    pickFirstString(dataObj, ASCEN_SPEC_STUBS.eventTypeFields) ||
    'unknown'
  const normEvent = eventType.trim().toLowerCase()

  const fallbackHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 32)
  // Ascen v2 bodies are { event, data } with no top-level id; the Svix delivery id (svix-id)
  // is the stable per-delivery identifier, so retries of the same delivery stay deduplicated.
  const deliveryId = cleanEnv(options?.deliveryId)
  const externalEventId =
    pickFirstString(payload, ASCEN_SPEC_STUBS.eventIdFields) ||
    (deliveryId ? `ascen_svix_${deliveryId}` : null) ||
    `ascen_sha_${fallbackHash}`

  const isAssignmentEvent = normEvent.startsWith('assignment.')
  const isContractorEvent = normEvent.startsWith('contractor.')
  const isClientEvent = normEvent.startsWith('client.')
  const isJobEvent = normEvent.startsWith('job.')

  const ascenAssignmentId =
    pickFirstString(dataObj, ASCEN_SPEC_STUBS.placementIdFields) ||
    pickFirstString(nestedAssignment, ['id']) ||
    pickFirstString(dataObj, ['assignment']) ||
    (isAssignmentEvent ? pickFirstString(dataObj, ['id']) : null) ||
    pickFirstString(payload, ASCEN_SPEC_STUBS.placementIdFields)

  const ascenContractorId =
    pickFirstString(dataObj, ASCEN_SPEC_STUBS.contractorIdFields) ||
    pickFirstString(nestedContractor, ['id']) ||
    pickFirstString(dataObj, ['contractor']) ||
    (isContractorEvent ? pickFirstString(dataObj, ['id']) : null) ||
    pickFirstString(payload, ASCEN_SPEC_STUBS.contractorIdFields)

  const ascenClientId =
    pickFirstString(dataObj, ASCEN_SPEC_STUBS.clientIdFields) ||
    pickFirstString(nestedClient, ['id']) ||
    pickFirstString(dataObj, ['client']) ||
    (isClientEvent ? pickFirstString(dataObj, ['id']) : null) ||
    pickFirstString(payload, ASCEN_SPEC_STUBS.clientIdFields)

  const ascenJobId =
    pickFirstString(dataObj, ASCEN_SPEC_STUBS.jobIdFields) ||
    pickFirstString(nestedJob, ['id']) ||
    pickFirstString(dataObj, ['job']) ||
    (isJobEvent ? pickFirstString(dataObj, ['id']) : null)

  const packetId =
    pickFirstString(metaObj, ASCEN_SPEC_STUBS.packetIdFields) ||
    pickFirstString(dataObj, ASCEN_SPEC_STUBS.packetIdFields) ||
    pickFirstString(payload, ASCEN_SPEC_STUBS.packetIdFields)

  const onboardingUrl =
    pickFirstString(dataObj, ['onboarding_url', 'onboardingUrl', 'link']) ||
    pickFirstString(nestedContractor, ['onboarding_url', 'onboardingUrl']) ||
    null

  const rawStatus =
    (isAssignmentEvent ? dataObj.status : null) ??
    dataObj.assignment_status ??
    nestedAssignment?.status ??
    (normEvent === 'assignment.denied' ? 'denied' : null)
  const assignmentStatus = normalizeAssignmentStatus(rawStatus)

  const contractorSource = isContractorEvent ? dataObj : nestedContractor || dataObj
  const onboardItemsObj = asRecord(contractorSource.onboard_items)
  const onboardRequiredItems = pickStringArray(onboardItemsObj, 'required')
  const onboardCompletedItems = pickStringArray(onboardItemsObj, 'completed')

  const canEnterTime = pickBoolean(contractorSource, ['can_enter_time'])
  let hasCompletedScreenings = pickBoolean(contractorSource, ['has_completed_screenings'])
  let effectiveHasCompletedI9 = pickBoolean(contractorSource, ['effective_has_completed_i9'])

  if (normEvent.startsWith('form_i9.')) {
    const i9Status = String(dataObj.status || '').trim().toLowerCase()
    const i9Review = String(dataObj.review_status || '').trim().toLowerCase()
    if (i9Status === 'complete' || i9Review === 'approved' || dataObj.is_section_2_completed === true) {
      effectiveHasCompletedI9 = true
    } else if (i9Status && i9Status !== 'complete') {
      effectiveHasCompletedI9 = false
    }
  }

  let backgroundCheck: AscenBackgroundCheckSnapshot | null = null
  if (normEvent.startsWith('background_check.')) {
    const rawPrice = dataObj.price
    const parsedPrice =
      typeof rawPrice === 'number' && Number.isFinite(rawPrice)
        ? rawPrice
        : typeof rawPrice === 'string' && rawPrice.trim() && Number.isFinite(Number(rawPrice))
        ? Number(rawPrice)
        : null
    const reviewStatus = pickFirstString(dataObj, ['review_status', 'adjudication'])
    const reportStatus = pickFirstString(dataObj, ['report_status', 'status'])
    const invitationStatus = pickFirstString(dataObj, ['invitation_status'])
    const completedDate = pickFirstString(dataObj, ['completed_date'])

    backgroundCheck = {
      id: pickFirstString(dataObj, ['id']),
      name: pickFirstString(dataObj, ['name']),
      slug: pickFirstString(dataObj, ['slug']),
      vendor: pickFirstString(dataObj, ['vendor']),
      price: parsedPrice,
      review_status: reviewStatus,
      report_status: reportStatus,
      invitation_status: invitationStatus,
      completed_date: completedDate,
      event_type: eventType,
    }

    if (hasCompletedScreenings === null) {
      const reviewNorm = String(reviewStatus || '').trim().toLowerCase()
      const reportNorm = String(reportStatus || '').trim().toLowerCase()
      const inviteNorm = String(invitationStatus || '').trim().toLowerCase()
      if (
        reviewNorm === 'eligible' ||
        reviewNorm === 'clear' ||
        reviewNorm === 'approved' ||
        reviewNorm === 'passed'
      ) {
        if (completedDate || inviteNorm === 'completed' || reportNorm === 'clear' || reportNorm === 'complete') {
          hasCompletedScreenings = true
        }
      }
    }
  }

  const hasSignedClientAgreement =
    pickBoolean(dataObj, ['has_signed_client_agreement']) ??
    pickBoolean(nestedAssignment, ['has_signed_client_agreement'])

  const endReason =
    pickFirstString(dataObj, ['end_reason', 'reason']) ||
    pickFirstString(nestedAssignment, ['end_reason']) ||
    null
  const endedAt =
    pickFirstString(dataObj, ['end_date', 'ended_at']) ||
    pickFirstString(nestedAssignment, ['end_date']) ||
    null

  const mappedStatus = mapAscenEventToEorStatus(
    eventType,
    assignmentStatus,
    canEnterTime,
    endReason,
    effectiveHasCompletedI9
  )

  const bgAdverseMsg = detectAdverseBackgroundCheck(eventType, dataObj)
  let requiresOpsEscalation = false
  let opsEscalationSummary: string | null = null

  if (assignmentStatus === 'denied' || normEvent === 'assignment.denied') {
    requiresOpsEscalation = true
    opsEscalationSummary = `Ascen flagged W-2 assignment ${ascenAssignmentId || packetId || externalEventId} as DENIED (${eventType}). Review Employer underwriting, job classification, or Workers Comp approval in Ops.`
  } else if (bgAdverseMsg) {
    requiresOpsEscalation = true
    opsEscalationSummary = `${bgAdverseMsg} Review Professional screening compliance for placement ${packetId || ascenAssignmentId || ascenContractorId || externalEventId}.`
    if (hasCompletedScreenings === null) {
      hasCompletedScreenings = false
    }
  }

  return {
    externalEventId,
    eventType,
    ascenPlacementId: ascenAssignmentId,
    ascenAssignmentId,
    ascenWorkerId: ascenContractorId,
    ascenContractorId,
    ascenClientId,
    ascenJobId,
    packetId,
    onboardingUrl,
    assignmentStatus,
    canEnterTime,
    hasCompletedScreenings,
    effectiveHasCompletedI9,
    hasSignedClientAgreement,
    onboardRequiredItems,
    onboardCompletedItems,
    backgroundCheck,
    endReason,
    endedAt,
    mappedStatus,
    requiresOpsEscalation,
    opsEscalationSummary,
    rawPayload: payload,
  }
}

function buildPartnerStatusDisplay(params: {
  assignmentStatus: AscenAssignmentStatus | null
  canEnterTime: boolean
  eorStatus: EorPlacementStatus
  endReason?: string | null
}): string {
  if (params.eorStatus === 'converted_direct' || String(params.endReason || '').toLowerCase().includes('hired permanently')) {
    return 'Converted to Direct Hire ($0 Fee)'
  }
  if (params.assignmentStatus === 'complete' || params.eorStatus === 'ended') {
    return 'Assignment Completed'
  }
  if (params.assignmentStatus === 'denied' || params.eorStatus === 'sync_failed') {
    return 'Compliance Review Attention Needed'
  }
  if (params.assignmentStatus === 'awaiting_approval') {
    return 'Awaiting Employer & Compliance Approval'
  }
  if (params.assignmentStatus === 'live' && params.canEnterTime) {
    return 'Cleared to Start & Log Hours'
  }
  return 'Onboarding & I-9 Clearance Pending'
}

export async function applyAscenWebhookStatusUpdate(
  supabase: SupabaseClient,
  evt: NormalizedAscenWebhookEvent
): Promise<{ updated: boolean; reason?: string }> {
  const hasAnySignal = Boolean(
    evt.mappedStatus ||
      evt.assignmentStatus ||
      evt.canEnterTime !== null ||
      evt.hasCompletedScreenings !== null ||
      evt.effectiveHasCompletedI9 !== null ||
      evt.hasSignedClientAgreement !== null ||
      evt.onboardRequiredItems !== null ||
      evt.onboardCompletedItems !== null ||
      evt.backgroundCheck !== null
  )
  if (!hasAnySignal) {
    return { updated: false, reason: 'unmapped_event_type' }
  }
  if (!evt.packetId && !evt.ascenAssignmentId && !evt.ascenContractorId) {
    return { updated: false, reason: 'missing_placement_identifier' }
  }

  // Locate existing eor_placements row cleanly (resilient to unapplied v2 columns)
  let existingRow: Record<string, unknown> | null = null
  const lookupAttempts: Array<{ column: string; value: string }> = []
  if (evt.packetId) lookupAttempts.push({ column: 'packet_id', value: evt.packetId })
  if (evt.ascenAssignmentId) {
    lookupAttempts.push({ column: 'ascen_assignment_id', value: evt.ascenAssignmentId })
    lookupAttempts.push({ column: 'ascen_placement_id', value: evt.ascenAssignmentId })
  }
  if (evt.ascenContractorId) {
    lookupAttempts.push({ column: 'ascen_contractor_id', value: evt.ascenContractorId })
    lookupAttempts.push({ column: 'ascen_worker_id', value: evt.ascenContractorId })
  }

  for (const attempt of lookupAttempts) {
    const { data, error } = await supabase
      .from('eor_placements')
      .select('*')
      .eq(attempt.column, attempt.value)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) {
      if (isMissingColumnError(error)) continue
      throw new Error(`eor_placements lookup failed: ${error.message}`)
    }
    if (data) {
      existingRow = data as Record<string, unknown>
      break
    }
  }

  if (!existingRow) {
    return { updated: false, reason: 'placement_not_found' }
  }

  const nowIso = new Date().toISOString()
  const existingMeta = asRecord(existingRow.metadata) || {}
  const existingV2Meta = asRecord(existingMeta.ascen_v2) || {}
  const existingProgress =
    asRecord(existingRow.onboarding_progress) ||
    asRecord(existingV2Meta.onboarding_progress) ||
    {}

  const priorAssignmentStatus =
    normalizeAssignmentStatus(existingRow.assignment_status) ||
    normalizeAssignmentStatus(existingV2Meta.assignment_status)
  // Svix does not guarantee delivery order: Ascen's earlier 'pending' snapshots can arrive after
  // 'awaiting_approval' (live-verified 2026-12-03). Never let a stale 'pending' regress a
  // submitted or live assignment.
  const isStalePendingEvent =
    evt.assignmentStatus === 'pending' &&
    (priorAssignmentStatus === 'awaiting_approval' || priorAssignmentStatus === 'live')
  const nextAssignmentStatus: AscenAssignmentStatus =
    (isStalePendingEvent ? priorAssignmentStatus : evt.assignmentStatus) ||
    priorAssignmentStatus ||
    'pending'

  const nextCanEnterTime =
    evt.canEnterTime !== null
      ? evt.canEnterTime
      : Boolean(existingRow.can_enter_time ?? existingV2Meta.can_enter_time ?? false)

  const nextHasCompletedScreenings =
    evt.hasCompletedScreenings !== null
      ? evt.hasCompletedScreenings
      : Boolean(existingRow.has_completed_screenings ?? existingV2Meta.has_completed_screenings ?? false)

  const nextEffectiveI9 =
    evt.effectiveHasCompletedI9 !== null
      ? evt.effectiveHasCompletedI9
      : Boolean(existingRow.effective_has_completed_i9 ?? existingV2Meta.effective_has_completed_i9 ?? false)

  const nextHasSignedAgreement =
    evt.hasSignedClientAgreement !== null
      ? evt.hasSignedClientAgreement
      : typeof existingProgress.has_signed_client_agreement === 'boolean'
      ? existingProgress.has_signed_client_agreement
      : null

  const nextOnboardingProgress: AscenOnboardingProgress = {
    required_items:
      evt.onboardRequiredItems ??
      (Array.isArray(existingProgress.required_items) ? existingProgress.required_items.map(String) : []),
    completed_items:
      evt.onboardCompletedItems ??
      (Array.isArray(existingProgress.completed_items) ? existingProgress.completed_items.map(String) : []),
    end_reason: evt.endReason ?? (typeof existingProgress.end_reason === 'string' ? existingProgress.end_reason : null),
    ended_at: evt.endedAt ?? (typeof existingProgress.ended_at === 'string' ? existingProgress.ended_at : null),
    duplicate_contractor_conflict: Boolean(existingProgress.duplicate_contractor_conflict),
    duplicate_contractor_detail:
      typeof existingProgress.duplicate_contractor_detail === 'string'
        ? existingProgress.duplicate_contractor_detail
        : null,
    has_signed_client_agreement: nextHasSignedAgreement,
    is_ready_to_work:
      typeof existingProgress.is_ready_to_work === 'string' ? existingProgress.is_ready_to_work : null,
    pass_through_billing_note:
      typeof existingProgress.pass_through_billing_note === 'string'
        ? existingProgress.pass_through_billing_note
        : ASCEN_PASS_THROUGH_BILLING_NOTE,
    pending_hold_reason:
      typeof existingProgress.pending_hold_reason === 'string' ? existingProgress.pending_hold_reason : null,
    pending_hold_detail:
      typeof existingProgress.pending_hold_detail === 'string' ? existingProgress.pending_hold_detail : null,
    hold_resolved_at:
      typeof existingProgress.hold_resolved_at === 'string' ? existingProgress.hold_resolved_at : null,
  }

  // Enforce master clearance rule: only active_w2 when can_enter_time === true AND assignment_status === 'live'.
  // background_check.* events update screening metadata without regressing placement status.
  const isBackgroundCheckEvent = evt.eventType.trim().toLowerCase().startsWith('background_check.')
  const existingEorStatus: EorPlacementStatus =
    typeof existingRow.eor_status === 'string'
      ? (existingRow.eor_status as EorPlacementStatus)
      : 'onboarding_invited'

  let resolvedEorStatus: EorPlacementStatus = isBackgroundCheckEvent
    ? existingEorStatus
    : evt.mappedStatus || existingEorStatus

  if (isBackgroundCheckEvent) {
    if (
      nextAssignmentStatus === 'live' &&
      nextCanEnterTime &&
      existingEorStatus !== 'ended' &&
      existingEorStatus !== 'converted_direct' &&
      existingEorStatus !== 'sync_failed'
    ) {
      resolvedEorStatus = 'active_w2'
    }
  } else if (nextAssignmentStatus === 'denied') {
    resolvedEorStatus = 'sync_failed'
  } else if (nextAssignmentStatus === 'complete') {
    resolvedEorStatus = String(nextOnboardingProgress.end_reason || '')
      .toLowerCase()
      .includes('hired permanently')
      ? 'converted_direct'
      : 'ended'
  } else if (nextAssignmentStatus === 'live' && nextCanEnterTime) {
    resolvedEorStatus = 'active_w2'
  } else if (nextAssignmentStatus === 'awaiting_approval') {
    resolvedEorStatus = 'onboarding_invited'
  } else if (!nextCanEnterTime && resolvedEorStatus === 'active_w2') {
    resolvedEorStatus = nextEffectiveI9 ? 'onboarding_invited' : 'i9_pending'
  }

  const mergedMetadata = {
    ...existingMeta,
    ascen_v2: {
      ...existingV2Meta,
      ascen_client_id: evt.ascenClientId || existingRow.ascen_client_id || existingRow.ascen_company_id || null,
      ascen_contractor_id:
        evt.ascenContractorId || existingRow.ascen_contractor_id || existingRow.ascen_worker_id || null,
      ascen_assignment_id:
        evt.ascenAssignmentId || existingRow.ascen_assignment_id || existingRow.ascen_placement_id || null,
      ascen_job_id: evt.ascenJobId || existingRow.ascen_job_id || existingV2Meta.ascen_job_id || null,
      assignment_status: nextAssignmentStatus,
      can_enter_time: nextCanEnterTime,
      has_completed_screenings: nextHasCompletedScreenings,
      effective_has_completed_i9: nextEffectiveI9,
      onboarding_progress: nextOnboardingProgress,
      ...(evt.backgroundCheck
        ? {
            background_check: {
              ...evt.backgroundCheck,
              synced_at: nowIso,
            },
          }
        : {}),
      last_event_type: evt.eventType,
      last_synced_at: nowIso,
    },
  }

  const basePatch: Record<string, unknown> = {
    eor_status: resolvedEorStatus,
    last_webhook_event_id: evt.externalEventId,
    last_synced_at: nowIso,
    metadata: mergedMetadata,
    updated_at: nowIso,
  }
  if (evt.ascenAssignmentId) basePatch.ascen_placement_id = evt.ascenAssignmentId
  if (evt.ascenContractorId) basePatch.ascen_worker_id = evt.ascenContractorId
  if (evt.ascenClientId) basePatch.ascen_company_id = evt.ascenClientId
  if (evt.onboardingUrl) basePatch.ascen_onboarding_url = evt.onboardingUrl

  const fullPatch: Record<string, unknown> = {
    ...basePatch,
    assignment_status: nextAssignmentStatus,
    can_enter_time: nextCanEnterTime,
    has_completed_screenings: nextHasCompletedScreenings,
    effective_has_completed_i9: nextEffectiveI9,
    onboarding_progress: nextOnboardingProgress,
  }
  if (evt.ascenAssignmentId) fullPatch.ascen_assignment_id = evt.ascenAssignmentId
  if (evt.ascenContractorId) fullPatch.ascen_contractor_id = evt.ascenContractorId
  if (evt.ascenClientId) fullPatch.ascen_client_id = evt.ascenClientId
  if (evt.ascenJobId) fullPatch.ascen_job_id = evt.ascenJobId

  const rowId = String(existingRow.id)
  let updateRes = await supabase
    .from('eor_placements')
    .update(fullPatch)
    .eq('id', rowId)
    .select('id')

  if (updateRes.error && isMissingColumnError(updateRes.error)) {
    updateRes = await supabase
      .from('eor_placements')
      .update(basePatch)
      .eq('id', rowId)
      .select('id')
  }

  if (updateRes.error) {
    throw new Error(`eor_placements update failed: ${updateRes.error.message}`)
  }

  // Update organization 3-party client agreement gate if signed
  const orgId = typeof existingRow.organization_id === 'string' ? existingRow.organization_id : null
  if (orgId && nextHasSignedAgreement === true) {
    const orgUpdate = await supabase
      .from('organizations')
      .update({
        ascen_client_agreement_status: 'signed',
        ascen_client_agreement_signed_at: nowIso,
      })
      .eq('id', orgId)
    if (orgUpdate.error && !isMissingColumnError(orgUpdate.error)) {
      console.warn('organizations client agreement status update skipped:', orgUpdate.error.message)
    }
  }

  // Mirror latest status into applications.match_data.trial_to_hire when packet_id is bound
  const packetId = typeof existingRow.packet_id === 'string' ? existingRow.packet_id : null
  if (packetId) {
    try {
      const { data: appMatch } = await supabase
        .from('applications')
        .select('id, match_data')
        .filter('match_data->trial_to_hire->>eor_packet_id', 'eq', packetId)
        .limit(1)
        .maybeSingle()

      if (appMatch && appMatch.match_data && typeof appMatch.match_data === 'object') {
        const md = appMatch.match_data as Record<string, unknown>
        const th = asRecord(md.trial_to_hire)
        if (th) {
          const nextThStatus =
            resolvedEorStatus === 'converted_direct'
              ? 'converted_direct'
              : resolvedEorStatus === 'ended'
              ? 'ended'
              : th.status
          const statusDisplay = buildPartnerStatusDisplay({
            assignmentStatus: nextAssignmentStatus,
            canEnterTime: nextCanEnterTime,
            eorStatus: resolvedEorStatus,
            endReason: nextOnboardingProgress.end_reason,
          })
          await supabase
            .from('applications')
            .update({
              match_data: {
                ...md,
                trial_to_hire: {
                  ...th,
                  status: nextThStatus,
                  eor_associate_onboarded: nextCanEnterTime && nextAssignmentStatus === 'live',
                  eor_placement_status_display: statusDisplay,
                  eor_assignment_status: nextAssignmentStatus,
                  eor_can_enter_time: nextCanEnterTime,
                  eor_has_completed_screenings: nextHasCompletedScreenings,
                  eor_effective_has_completed_i9: nextEffectiveI9,
                  eor_onboarding_url:
                    evt.onboardingUrl ||
                    (typeof existingRow.ascen_onboarding_url === 'string'
                      ? existingRow.ascen_onboarding_url
                      : null),
                  eor_onboarding_progress: nextOnboardingProgress,
                  eor_last_synced_at: nowIso,
                },
              },
            })
            .eq('id', appMatch.id)
        }
      }
    } catch (syncErr) {
      console.warn('applications.match_data sync skipped after Ascen webhook:', syncErr)
    }
  }

  return { updated: Array.isArray(updateRes.data) && updateRes.data.length > 0 }
}

export interface PendingSyncResumeResult {
  placementId: string
  packetId: string | null
  ascenAssignmentId: string | null
  outcome: 'submitted' | 'client_review_pending' | 'failed' | 'skipped'
  eorStatus: EorPlacementStatus
  assignmentStatus: AscenAssignmentStatus | null
  detail: string | null
  orderedBackgroundPackageId: string | null
}

export interface PendingSyncResumeSummary {
  ascenClientId: string
  matched: number
  submitted: number
  stillPendingReview: number
  failed: number
  skipped: number
  results: PendingSyncResumeResult[]
}

function str(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

/**
 * Handles a verified Ascen `client.updated` webhook: finds eor_placements rows for this Ascen
 * client that are parked in pending_sync with an existing assignment (held because Ascen said
 * "Client has pending required reviews"), and retries POST /v2/assignments/{id}/submit
 * (ordering the minimum background check first if Ascen requires it).
 *
 * Never throws for per-placement Ascen outcomes so webhook delivery stays an idempotent HTTP 200:
 * - submitted: row leaves pending_sync for its live onboarding status (guarded on
 *   eor_status = 'pending_sync' so concurrent deliveries cannot double-transition it).
 * - client_review_pending / failed: row stays in pending_sync with a resubmit timestamp.
 */
export async function resumeAscenPendingSyncPlacementsForClient(
  supabase: SupabaseClient,
  ascenClientId: string,
  options: { webhookEventId: string }
): Promise<PendingSyncResumeSummary> {
  const summary: PendingSyncResumeSummary = {
    ascenClientId,
    matched: 0,
    submitted: 0,
    stillPendingReview: 0,
    failed: 0,
    skipped: 0,
    results: [],
  }
  if (!ascenClientId || !isAscenLiveConfigured()) return summary

  const rowsById = new Map<string, Record<string, unknown>>()
  for (const column of ['ascen_client_id', 'ascen_company_id']) {
    const { data, error } = await supabase
      .from('eor_placements')
      .select('*')
      .eq(column, ascenClientId)
      .eq('eor_status', 'pending_sync')
      .order('updated_at', { ascending: true })
      .limit(25)
    if (error) {
      if (isMissingColumnError(error)) continue
      throw new Error(`eor_placements pending_sync lookup failed: ${error.message}`)
    }
    for (const row of (data || []) as Array<Record<string, unknown>>) {
      if (row?.id) rowsById.set(String(row.id), row)
    }
  }

  for (const row of Array.from(rowsById.values())) {
    const rowId = String(row.id)
    const packetId = str(row.packet_id)
    const existingMeta = asRecord(row.metadata) || {}
    const existingV2Meta = asRecord(existingMeta.ascen_v2) || {}
    const existingProgress =
      asRecord(row.onboarding_progress) || asRecord(existingV2Meta.onboarding_progress) || {}
    const assignmentId =
      str(row.ascen_assignment_id) || str(row.ascen_placement_id) || str(existingV2Meta.ascen_assignment_id)
    const holdReason = str(existingProgress.pending_hold_reason)

    const skip = (detail: string) => {
      summary.skipped += 1
      summary.results.push({
        placementId: rowId,
        packetId,
        ascenAssignmentId: assignmentId,
        outcome: 'skipped',
        eorStatus: 'pending_sync',
        assignmentStatus: null,
        detail,
        orderedBackgroundPackageId: null,
      })
    }

    // Only rows that already have an Ascen assignment and are held for client review (or legacy
    // rows that predate hold tagging) are eligible; duplicate-contractor holds need Ops linking.
    if (!assignmentId) {
      skip('no_ascen_assignment_id')
      continue
    }
    if (existingProgress.duplicate_contractor_conflict === true) {
      skip('duplicate_contractor_conflict')
      continue
    }
    if (holdReason && holdReason !== ASCEN_CLIENT_PENDING_REVIEW_HOLD) {
      skip(`held_for_${holdReason}`)
      continue
    }

    summary.matched += 1
    const nowIso = new Date().toISOString()
    let attempt = await attemptAscenAssignmentSubmit(assignmentId)

    // Idempotency: if another delivery already submitted it, Ascen rejects a second /submit.
    // Treat an assignment that is already past 'pending' as submitted.
    if (attempt.outcome === 'failed') {
      const current = await getAscenAssignment(assignmentId)
      const currentStatus = normalizeAssignmentStatus(current?.status)
      if (current?.id && currentStatus && currentStatus !== 'pending') {
        attempt = {
          outcome: 'submitted',
          assignment: current,
          orderedBackgroundPackageId: attempt.orderedBackgroundPackageId,
        }
      }
    }

    if (attempt.outcome === 'submitted') {
      const assignment = attempt.assignment
      const assignmentStatus = normalizeAssignmentStatus(assignment.status) || 'awaiting_approval'
      const contractorObj = asRecord(assignment.contractor)
      const canEnterTime = contractorObj?.can_enter_time === true
      const eorStatus: EorPlacementStatus =
        mapAscenEventToEorStatus('assignment.updated', assignmentStatus, canEnterTime, null, null) ||
        'onboarding_invited'
      const onboardingUrl =
        str(assignment.onboarding_url) || str(assignment.redirect_url) || str(row.ascen_onboarding_url)
      const nextProgress: AscenOnboardingProgress = {
        required_items: Array.isArray(existingProgress.required_items)
          ? existingProgress.required_items.map(String)
          : [],
        completed_items: Array.isArray(existingProgress.completed_items)
          ? existingProgress.completed_items.map(String)
          : [],
        has_signed_client_agreement:
          typeof assignment.has_signed_client_agreement === 'boolean'
            ? assignment.has_signed_client_agreement
            : typeof existingProgress.has_signed_client_agreement === 'boolean'
            ? existingProgress.has_signed_client_agreement
            : null,
        is_ready_to_work: str(assignment.is_ready_to_work),
        pass_through_billing_note: ASCEN_PASS_THROUGH_BILLING_NOTE,
        pending_hold_reason: null,
        pending_hold_detail: null,
        hold_resolved_at: nowIso,
        last_resubmit_attempt_at: nowIso,
        last_resubmit_detail: null,
      }
      const mergedMetadata = {
        ...existingMeta,
        passThroughBillingNote: ASCEN_PASS_THROUGH_BILLING_NOTE,
        ascen_v2: {
          ...existingV2Meta,
          ascen_client_id: ascenClientId,
          ascen_assignment_id: assignmentId,
          assignment_status: assignmentStatus,
          can_enter_time: canEnterTime,
          onboarding_progress: nextProgress,
          last_event_type: 'client.updated',
          last_synced_at: nowIso,
          auto_submitted_at: nowIso,
          auto_submit_event_id: options.webhookEventId,
          ordered_background_package_id:
            attempt.orderedBackgroundPackageId || existingV2Meta.ordered_background_package_id || null,
        },
      }
      const basePatch: Record<string, unknown> = {
        eor_status: eorStatus,
        last_webhook_event_id: options.webhookEventId,
        last_synced_at: nowIso,
        metadata: mergedMetadata,
        updated_at: nowIso,
      }
      if (onboardingUrl) basePatch.ascen_onboarding_url = onboardingUrl
      const fullPatch: Record<string, unknown> = {
        ...basePatch,
        assignment_status: assignmentStatus,
        can_enter_time: canEnterTime,
        onboarding_progress: nextProgress,
      }

      let updateRes = await supabase
        .from('eor_placements')
        .update(fullPatch)
        .eq('id', rowId)
        .eq('eor_status', 'pending_sync')
        .select('id')
      if (updateRes.error && isMissingColumnError(updateRes.error)) {
        updateRes = await supabase
          .from('eor_placements')
          .update(basePatch)
          .eq('id', rowId)
          .eq('eor_status', 'pending_sync')
          .select('id')
      }
      if (updateRes.error) {
        summary.failed += 1
        summary.results.push({
          placementId: rowId,
          packetId,
          ascenAssignmentId: assignmentId,
          outcome: 'failed',
          eorStatus: 'pending_sync',
          assignmentStatus,
          detail: `Submitted in Ascen but eor_placements update failed: ${updateRes.error.message}`,
          orderedBackgroundPackageId: attempt.orderedBackgroundPackageId,
        })
        continue
      }
      const transitioned = Array.isArray(updateRes.data) && updateRes.data.length > 0
      if (transitioned) {
        summary.submitted += 1
      } else {
        summary.skipped += 1
      }
      summary.results.push({
        placementId: rowId,
        packetId,
        ascenAssignmentId: assignmentId,
        outcome: transitioned ? 'submitted' : 'skipped',
        eorStatus: transitioned ? eorStatus : 'pending_sync',
        assignmentStatus,
        detail: transitioned ? null : 'already_transitioned_by_concurrent_delivery',
        orderedBackgroundPackageId: attempt.orderedBackgroundPackageId,
      })
      continue
    }

    // Still blocked (client review pending or another Ascen error): stay in pending_sync.
    const stillPending = attempt.outcome === 'client_review_pending'
    const heldProgress: Record<string, unknown> = {
      ...existingProgress,
      pending_hold_reason: stillPending
        ? ASCEN_CLIENT_PENDING_REVIEW_HOLD
        : str(existingProgress.pending_hold_reason),
      pending_hold_detail: stillPending ? attempt.detail : str(existingProgress.pending_hold_detail),
      last_resubmit_attempt_at: nowIso,
      last_resubmit_detail: sanitizeErrorDetail(attempt.detail),
    }
    const heldMeta = {
      ...existingMeta,
      ascen_v2: {
        ...existingV2Meta,
        onboarding_progress: heldProgress,
        last_event_type: 'client.updated',
        last_resubmit_attempt_at: nowIso,
      },
    }
    let holdRes = await supabase
      .from('eor_placements')
      .update({ metadata: heldMeta, onboarding_progress: heldProgress, last_synced_at: nowIso })
      .eq('id', rowId)
      .eq('eor_status', 'pending_sync')
    if (holdRes.error && isMissingColumnError(holdRes.error)) {
      holdRes = await supabase
        .from('eor_placements')
        .update({ metadata: heldMeta, last_synced_at: nowIso })
        .eq('id', rowId)
        .eq('eor_status', 'pending_sync')
    }
    if (holdRes.error) {
      console.warn('eor_placements pending_sync hold stamp skipped:', holdRes.error.message)
    }

    if (stillPending) summary.stillPendingReview += 1
    else summary.failed += 1
    summary.results.push({
      placementId: rowId,
      packetId,
      ascenAssignmentId: assignmentId,
      outcome: attempt.outcome,
      eorStatus: 'pending_sync',
      assignmentStatus: 'pending',
      detail: sanitizeErrorDetail(attempt.detail),
      orderedBackgroundPackageId: attempt.orderedBackgroundPackageId,
    })
  }

  return summary
}
