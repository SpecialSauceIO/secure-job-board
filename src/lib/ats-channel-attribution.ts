export type CanonicalChannelTag =
  | 'linkedin'
  | 'indeed'
  | 'company_website'
  | 'storefront_qr'
  | 'referral'
  | 'on_file_archive'
  | 'ecosystem_search'
  | 'direct'

export type AtsIntakeMode =
  | 'sponsored_id_check'
  | 'verified_fast_pass'
  | 'on_file_fast_track'
  | 'ecosystem_search_invite'

export type ChannelAttributionOutcome =
  | 'intake_click'
  | 'gate_blocked_logistics'
  | 'gate_blocked_truefit'
  | 'verified_shortlist'

export interface ChannelAttributionEvent {
  id: string
  ts: string
  roleId: string
  channelSource: string
  outcome: ChannelAttributionOutcome
  intakeMode: AtsIntakeMode
}

export const SHARE_KIT_CHANNEL_PILLS: Array<{
  id: CanonicalChannelTag
  label: string
  hint: string
}> = [
  { id: 'company_website', label: 'Company Website', hint: 'Default careers & site links' },
  { id: 'linkedin', label: 'LinkedIn', hint: 'External apply & posts' },
  { id: 'indeed', label: 'Indeed', hint: 'External apply redirect' },
  { id: 'storefront_qr', label: 'Storefront QR', hint: 'Printed flyers & posters' },
  { id: 'referral', label: 'Referral', hint: 'Employee & network shares' },
]

export const CANONICAL_CHANNEL_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  company_website: 'Company Website',
  storefront_qr: 'Storefront QR',
  referral: 'Referral',
  on_file_archive: 'On-File Archive',
  ecosystem_search: 'Ecosystem Search',
  direct: 'Direct / Untagged',
}

export const INTAKE_MODE_LABELS: Record<AtsIntakeMode, string> = {
  sponsored_id_check: 'Sponsored ID Check',
  verified_fast_pass: 'Verified Fast Pass ($0)',
  on_file_fast_track: 'On-File Archive Fast-Track ($0)',
  ecosystem_search_invite: 'Ecosystem Search Outreach ($0)',
}

export function normalizeChannelTag(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 32)
  if (!cleaned) return 'direct'
  if (cleaned === 'on_file_fast_track') return 'on_file_archive'
  if (cleaned === 'outbound_accepted' || cleaned === 'outbound_ecosystem') return 'ecosystem_search'
  if (cleaned === 'inbound_bridge' || cleaned === 'inbound_portal') return 'direct'
  return cleaned
}

function firstQueryParamValue(raw?: string | string[] | null): string {
  if (Array.isArray(raw)) return String(raw[0] || '').trim()
  return String(raw || '').trim()
}

/**
 * Resolves channel attribution with strict precedence:
 * 1. Explicit `?src=` (primary)
 * 2. Automatic `?utm_source=` fallback when `?src=` is absent or empty
 * 3. `'referral'` when a valid `?ref=` seat referral code is present
 * 4. Optional fallback (defaults to `'direct'`)
 */
export function resolveChannelSourceFromParams(params: {
  src?: string | string[] | null
  utm_source?: string | string[] | null
  ref?: string | string[] | null
  fallback?: string
}): string {
  const rawSrc = firstQueryParamValue(params.src)
  if (rawSrc) {
    const normSrc = normalizeChannelTag(rawSrc)
    if (normSrc !== 'direct') return normSrc
  }
  const rawUtm = firstQueryParamValue(params.utm_source)
  if (rawUtm) {
    const normUtm = normalizeChannelTag(rawUtm)
    if (normUtm !== 'direct') return normUtm
  }
  const cleanRef = sanitizeReferralSeatCode(firstQueryParamValue(params.ref))
  if (cleanRef) return 'referral'
  return params.fallback ? normalizeChannelTag(params.fallback) : 'direct'
}

/**
 * Deterministic, URL-safe, non-PII per-seat referral code derivation (`r_<10-char>`).
 * Uses dual 32-bit FNV-1a mixing so it works identically in both Server and Client Components
 * without exposing raw email addresses in URLs.
 */
export function deriveSeatReferralCode(params: {
  organizationId: string
  email?: string | null
  userId?: string | null
}): string {
  const orgPart = String(params.organizationId || '').trim().toLowerCase()
  const identityPart =
    String(params.email || '').trim().toLowerCase() ||
    String(params.userId || '').trim().toLowerCase()
  if (!orgPart || !identityPart) return ''

  const seed = `ss-seat-ref-v1|${orgPart}|${identityPart}`
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i)
    h1 ^= ch
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= ch + ((i * 31) & 0xff)
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  const part1 = (h1 >>> 0).toString(36).padStart(7, '0').slice(-5)
  const part2 = (h2 >>> 0).toString(36).padStart(7, '0').slice(-5)
  return `r_${part1}${part2}`.toLowerCase()
}

export function sanitizeReferralSeatCode(raw?: string | string[] | null): string | null {
  const val = firstQueryParamValue(raw).toLowerCase()
  if (!val) return null
  if (!/^r_[a-z0-9]{6,16}$/.test(val)) return null
  return val
}

export function appendAttributionParamsToUrl(
  baseUrl: string,
  params: { src?: string | null; ref?: string | null }
): string {
  const tag = normalizeChannelTag(params.src)
  const cleanRef = sanitizeReferralSeatCode(params.ref)
  if (!baseUrl) return ''
  try {
    const u = new URL(baseUrl)
    if (tag && tag !== 'direct') {
      u.searchParams.set('src', tag)
    } else if (cleanRef) {
      u.searchParams.set('src', 'referral')
    } else {
      u.searchParams.delete('src')
    }
    if (cleanRef) {
      u.searchParams.set('ref', cleanRef)
    } else {
      u.searchParams.delete('ref')
    }
    return u.toString()
  } catch {
    const cleanBase = baseUrl.split('?')[0]
    const qs = new URLSearchParams()
    if (tag && tag !== 'direct') qs.set('src', tag)
    else if (cleanRef) qs.set('src', 'referral')
    if (cleanRef) qs.set('ref', cleanRef)
    const str = qs.toString()
    return str ? `${cleanBase}?${str}` : cleanBase
  }
}

export function formatChannelTagLabel(raw?: string | null): string {
  const norm = normalizeChannelTag(raw)
  if (CANONICAL_CHANNEL_LABELS[norm]) return CANONICAL_CHANNEL_LABELS[norm]
  return norm
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(' ')
}

export function formatIntakeModeLabel(mode?: string | null): string {
  const m = String(mode || '').trim().toLowerCase() as AtsIntakeMode
  return INTAKE_MODE_LABELS[m] || INTAKE_MODE_LABELS.sponsored_id_check
}

export function appendSrcTagToUrl(baseUrl: string, rawTag?: string | null): string {
  const tag = normalizeChannelTag(rawTag)
  if (!baseUrl) return ''
  try {
    const u = new URL(baseUrl)
    if (tag && tag !== 'direct') {
      u.searchParams.set('src', tag)
    } else {
      u.searchParams.delete('src')
    }
    return u.toString()
  } catch {
    const cleanBase = baseUrl.split('?')[0]
    return tag && tag !== 'direct' ? `${cleanBase}?src=${encodeURIComponent(tag)}` : cleanBase
  }
}

export function extractJobChannelEvents(structuredRequirements: unknown): ChannelAttributionEvent[] {
  const list = Array.isArray(structuredRequirements) ? structuredRequirements : []
  const meta = list.find((item: any) => item && typeof item === 'object' && item._ss_job_meta === true)
  const raw = Array.isArray(meta?.channel_events) ? meta.channel_events : []
  return raw
    .filter((e: any) => e && typeof e === 'object' && e.ts && e.outcome)
    .map((e: any) => ({
      id: String(e.id || ''),
      ts: String(e.ts),
      roleId: String(e.roleId || ''),
      channelSource: normalizeChannelTag(e.channelSource),
      outcome: e.outcome as ChannelAttributionOutcome,
      intakeMode: (e.intakeMode || 'sponsored_id_check') as AtsIntakeMode,
    }))
}

// ============================================================================
// CUSTOM REPORTING STUDIO CONFIGURATION (Persisted in organizations.description)
// ============================================================================

export type DefaultInsightCardId =
  | 'channel_signal_noise'
  | 'hours_saved'
  | 'stage_conversion'
  | 'time_to_offer'
  | 'archive_cost_avoidance'

export const DEFAULT_INSIGHT_CARDS: Array<{
  id: DefaultInsightCardId
  label: string
  shortLabel: string
}> = [
  {
    id: 'channel_signal_noise',
    label: 'Source Traffic, Application Rate & Signal Quality',
    shortLabel: 'Source Traffic & App Rate',
  },
  {
    id: 'hours_saved',
    label: 'Front-Gate Review Hours Saved',
    shortLabel: 'Hours Saved',
  },
  {
    id: 'stage_conversion',
    label: 'Pipeline Stage Conversion',
    shortLabel: 'Stage Conversion',
  },
  {
    id: 'time_to_offer',
    label: 'Time-to-Offer Velocity',
    shortLabel: 'Time-to-Offer',
  },
  {
    id: 'archive_cost_avoidance',
    label: 'On-File Archive Reuse & Cost Avoidance',
    shortLabel: 'Archive Reuse',
  },
]

export type CustomCardMeasure =
  | 'intake_clicks'
  | 'front_gate_blocks'
  | 'verified_shortlist'
  | 'application_rate'
  | 'traffic_share'
  | 'avg_truefit'
  | 'avg_scorecard'
  | 'offers_sent'
  | 'hires'

export type CustomCardGroupBy =
  | 'channel_source'
  | 'role'
  | 'pipeline_stage'
  | 'disposition'
  | 'interviewer'
  | 'intake_mode'
  | 'referrer'

export type CustomCardChartStyle =
  | 'horizontal_bar'
  | 'stacked_signal_noise'
  | 'kpi_tile'
  | 'breakdown_grid'

export const CUSTOM_CARD_MEASURES: Array<{ id: CustomCardMeasure; label: string }> = [
  { id: 'intake_clicks', label: 'Total Intake Clicks' },
  { id: 'front_gate_blocks', label: 'Front-Gate Blocks' },
  { id: 'verified_shortlist', label: 'Verified Shortlist Count' },
  { id: 'application_rate', label: 'Application Rate (%)' },
  { id: 'traffic_share', label: 'Traffic Share (%)' },
  { id: 'avg_truefit', label: 'Avg TrueFit™ Score' },
  { id: 'avg_scorecard', label: 'Avg Scorecard Rating' },
  { id: 'offers_sent', label: 'Offers Sent' },
  { id: 'hires', label: 'Hires' },
]

export const CUSTOM_CARD_GROUP_BY: Array<{ id: CustomCardGroupBy; label: string }> = [
  { id: 'channel_source', label: 'Channel Source Tag' },
  { id: 'role', label: 'Role' },
  { id: 'pipeline_stage', label: 'Pipeline Stage' },
  { id: 'disposition', label: 'Disposition Tag' },
  { id: 'interviewer', label: 'Interviewer' },
  { id: 'intake_mode', label: 'Intake Mode' },
  { id: 'referrer', label: 'Referrer' },
]

export const CUSTOM_CARD_CHART_STYLES: Array<{ id: CustomCardChartStyle; label: string }> = [
  { id: 'horizontal_bar', label: 'Horizontal Bar' },
  { id: 'stacked_signal_noise', label: 'Stacked Signal / Noise Bar' },
  { id: 'kpi_tile', label: 'Metric KPI Tile' },
  { id: 'breakdown_grid', label: 'Compact Breakdown Grid' },
]

export interface CustomReportCardConfig {
  id: string
  title: string
  measure: CustomCardMeasure
  groupBy: CustomCardGroupBy
  chartStyle: CustomCardChartStyle
  createdAtIso: string
}

export type BiChartVisualizationType = 'bar' | 'column' | 'donut' | 'line' | 'kpi'

export interface SavedBiBoardWidget {
  id: string
  title: string
  dataset: 'applications' | 'roles' | 'interviews'
  groupBy: string
  metric: string
  chartType: BiChartVisualizationType
  filters: Array<{
    id: string
    field: string
    operator: 'is' | 'is_not' | 'gte' | 'lte' | 'contains'
    value: string
  }>
  pinnedBy?: string
  createdAtIso: string
}

export interface CustomReportingStudioConfig {
  visibleDefaultCards: Record<DefaultInsightCardId, boolean>
  customCards: CustomReportCardConfig[]
  savedBiBoard?: SavedBiBoardWidget[]
}

export function getDefaultReportingStudioConfig(): CustomReportingStudioConfig {
  return {
    visibleDefaultCards: {
      channel_signal_noise: true,
      hours_saved: true,
      stage_conversion: true,
      time_to_offer: true,
      archive_cost_avoidance: true,
    },
    customCards: [],
    savedBiBoard: [],
  }
}

export function sanitizeReportingStudioConfig(raw: any): CustomReportingStudioConfig {
  const defaults = getDefaultReportingStudioConfig()
  const vis: Record<DefaultInsightCardId, boolean> = { ...defaults.visibleDefaultCards }
  if (raw?.visibleDefaultCards && typeof raw.visibleDefaultCards === 'object') {
    for (const card of DEFAULT_INSIGHT_CARDS) {
      if (typeof raw.visibleDefaultCards[card.id] === 'boolean') {
        vis[card.id] = raw.visibleDefaultCards[card.id]
      }
    }
  }

  const validMeasures = new Set(CUSTOM_CARD_MEASURES.map((m) => m.id))
  const validGroups = new Set(CUSTOM_CARD_GROUP_BY.map((g) => g.id))
  const validStyles = new Set(CUSTOM_CARD_CHART_STYLES.map((s) => s.id))

  const customCards: CustomReportCardConfig[] = Array.isArray(raw?.customCards)
    ? raw.customCards
        .filter(
          (c: any) =>
            c &&
            typeof c === 'object' &&
            validMeasures.has(c.measure) &&
            validGroups.has(c.groupBy) &&
            validStyles.has(c.chartStyle)
        )
        .slice(0, 12)
        .map((c: any) => ({
          id: String(c.id || `card_${Math.random().toString(36).slice(2, 8)}`).slice(0, 40),
          title: String(c.title || 'Custom Insight').replace(/[<>]/g, '').trim().slice(0, 80) || 'Custom Insight',
          measure: c.measure as CustomCardMeasure,
          groupBy: c.groupBy as CustomCardGroupBy,
          chartStyle: c.chartStyle as CustomCardChartStyle,
          createdAtIso: String(c.createdAtIso || new Date().toISOString()),
        }))
    : []

  const validDatasets = new Set(['applications', 'roles', 'interviews'])
  const validBiCharts = new Set(['bar', 'column', 'donut', 'line', 'kpi'])
  const validOps = new Set(['is', 'is_not', 'gte', 'lte', 'contains'])

  const savedBiBoard: SavedBiBoardWidget[] = Array.isArray(raw?.savedBiBoard)
    ? raw.savedBiBoard
        .filter(
          (w: any) =>
            w &&
            typeof w === 'object' &&
            validDatasets.has(w.dataset) &&
            validBiCharts.has(w.chartType)
        )
        .slice(0, 8)
        .map((w: any) => ({
          id: String(w.id || `bi_${Math.random().toString(36).slice(2, 8)}`).slice(0, 40),
          title:
            String(w.title || 'Shared Team Chart').replace(/[<>]/g, '').trim().slice(0, 80) ||
            'Shared Team Chart',
          dataset: w.dataset as SavedBiBoardWidget['dataset'],
          groupBy: String(w.groupBy || 'role').slice(0, 40),
          metric: String(w.metric || 'count').slice(0, 40),
          chartType: w.chartType as BiChartVisualizationType,
          filters: Array.isArray(w.filters)
            ? w.filters
                .filter((f: any) => f && typeof f === 'object' && validOps.has(f.operator))
                .slice(0, 8)
                .map((f: any, idx: number) => ({
                  id: String(f.id || `f_${idx}`).slice(0, 32),
                  field: String(f.field || '').slice(0, 40),
                  operator: f.operator,
                  value: String(f.value ?? '').replace(/[<>]/g, '').slice(0, 120),
                }))
            : [],
          pinnedBy: w.pinnedBy
            ? String(w.pinnedBy).replace(/[<>]/g, '').trim().slice(0, 60)
            : undefined,
          createdAtIso: String(w.createdAtIso || new Date().toISOString()),
        }))
    : []

  return { visibleDefaultCards: vis, customCards, savedBiBoard }
}

export function parseReportingStudioConfig(
  description?: string | null
): CustomReportingStudioConfig {
  const rawDesc = String(description || '')
  const match = rawDesc.match(/\[REPORT_STUDIO_CFG:([A-Za-z0-9_-]+)\]/i)
  if (!match?.[1]) return getDefaultReportingStudioConfig()
  try {
    const json = Buffer.from(match[1], 'base64url').toString('utf8')
    return sanitizeReportingStudioConfig(JSON.parse(json))
  } catch {
    return getDefaultReportingStudioConfig()
  }
}

export function upsertReportingStudioConfigInOrgDescription(
  existingDescription: string | null | undefined,
  config: CustomReportingStudioConfig
): string {
  const base = String(existingDescription || '')
    .replace(/\s*\[REPORT_STUDIO_CFG:[A-Za-z0-9_-]+\]/gi, '')
    .trim()
  const clean = sanitizeReportingStudioConfig(config)
  const encoded = Buffer.from(JSON.stringify(clean), 'utf8').toString('base64url')
  return `${base} [REPORT_STUDIO_CFG:${encoded}]`.replace(/\s+/g, ' ').trim()
}
