export type InterviewMeetingFormat = 'video' | 'phone' | 'onsite'

export interface InterviewScheduleSlot {
  id: string
  dateYmd: string
  startTimeHm: string
  startIsoUtc: string
  endIsoUtc: string
  displayLabel: string
}

export interface DirectInterviewRecord {
  id: string
  mode: 'direct_ics' | 'proposed_slots'
  status: 'confirmed' | 'proposed'
  timezone: string
  durationMinutes: number
  meetingFormat: InterviewMeetingFormat
  meetingLocation: string
  prepNote?: string | null
  interviewerName: string
  employerOrgName: string
  roleTitle: string
  sentByUserId: string
  sentByEmail?: string | null
  createdAtIso: string
  updatedAtIso: string
  proposedSlots?: InterviewScheduleSlot[]
  confirmedSlot?: InterviewScheduleSlot | null
  confirmedAtIso?: string | null
  confirmedByUserId?: string | null
  icsUid?: string | null
}

export const INTERVIEW_DURATION_OPTIONS = [15, 30, 45, 60, 90] as const

export const INTERVIEW_TIMEZONE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'America/Chicago', label: 'Central Time (America/Chicago)' },
  { id: 'America/New_York', label: 'Eastern Time (America/New_York)' },
  { id: 'America/Denver', label: 'Mountain Time (America/Denver)' },
  { id: 'America/Los_Angeles', label: 'Pacific Time (America/Los_Angeles)' },
  { id: 'America/Phoenix', label: 'Arizona (America/Phoenix)' },
  { id: 'America/Anchorage', label: 'Alaska (America/Anchorage)' },
  { id: 'Pacific/Honolulu', label: 'Hawaii (Pacific/Honolulu)' },
  { id: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { id: 'Europe/London', label: 'London (Europe/London)' },
  { id: 'Europe/Berlin', label: 'Central Europe (Europe/Berlin)' },
  { id: 'Asia/Tokyo', label: 'Tokyo (Asia/Tokyo)' },
  { id: 'Australia/Sydney', label: 'Sydney (Australia/Sydney)' },
]

const VALID_TIMEZONE_SET = new Set(INTERVIEW_TIMEZONE_OPTIONS.map((t) => t.id))

export function sanitizeInterviewTimezone(raw?: string | null): string {
  const clean = String(raw || '').trim()
  if (VALID_TIMEZONE_SET.has(clean)) return clean
  try {
    // Allow valid IANA timezones supported by Node Intl runtime
    if (clean && /^[A-Za-z0-9_/+.-]{2,64}$/.test(clean)) {
      new Intl.DateTimeFormat('en-US', { timeZone: clean }).format(new Date())
      return clean
    }
  } catch {}
  return 'America/Chicago'
}

export function sanitizeInterviewDuration(raw?: number | string | null): number {
  const num = Number(raw)
  if ((INTERVIEW_DURATION_OPTIONS as readonly number[]).includes(num)) {
    return num
  }
  return 30
}

export function getMeetingFormatLabel(format: InterviewMeetingFormat): string {
  if (format === 'phone') return 'Phone Call'
  if (format === 'onsite') return 'On-Site Interview'
  return 'Video Call'
}

export function isValidTimeHm(value?: string | null): boolean {
  const s = String(value || '').trim()
  if (!/^\d{2}:\d{2}$/.test(s)) return false
  const [hh, mm] = s.split(':').map(Number)
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59
}

export function isValidDateYmdStrict(value?: string | null): boolean {
  const s = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  if (m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function getZonedWallParts(date: Date, timeZone: string): {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0')
  const rawHour = get('hour')
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: get('minute'),
    second: get('second'),
  }
}

/**
 * Converts a local wall-clock date (YYYY-MM-DD) + time (HH:MM) in an IANA timezone
 * into an exact UTC Date using a 2-pass DST-safe offset resolution.
 */
export function zonedWallTimeToUtcDate(
  dateYmd: string,
  timeHm: string,
  timeZone: string
): Date | null {
  if (!isValidDateYmdStrict(dateYmd) || !isValidTimeHm(timeHm)) return null
  const tz = sanitizeInterviewTimezone(timeZone)
  const [year, month, day] = dateYmd.split('-').map(Number)
  const [hour, minute] = timeHm.split(':').map(Number)

  const targetWallMs = Date.UTC(year, month - 1, day, hour, minute, 0)
  let utcMs = targetWallMs

  for (let pass = 0; pass < 2; pass++) {
    const wall = getZonedWallParts(new Date(utcMs), tz)
    const wallAsUtcMs = Date.UTC(
      wall.year,
      wall.month - 1,
      wall.day,
      wall.hour,
      wall.minute,
      wall.second
    )
    const diffMs = wallAsUtcMs - targetWallMs
    if (diffMs === 0) break
    utcMs -= diffMs
  }

  const resolved = new Date(utcMs)
  return Number.isNaN(resolved.getTime()) ? null : resolved
}

export function formatSlotDisplayLabel(
  startIsoUtc: string,
  timeZone: string,
  durationMinutes: number
): string {
  const tz = sanitizeInterviewTimezone(timeZone)
  const start = new Date(startIsoUtc)
  if (Number.isNaN(start.getTime())) return startIsoUtc
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(start)
    return `${formatted} (${durationMinutes} min)`
  } catch {
    return `${start.toISOString()} (${durationMinutes} min)`
  }
}

export function buildInterviewSlot(params: {
  id: string
  dateYmd: string
  startTimeHm: string
  timeZone: string
  durationMinutes: number
}): InterviewScheduleSlot | null {
  const start = zonedWallTimeToUtcDate(params.dateYmd, params.startTimeHm, params.timeZone)
  if (!start) return null
  const duration = sanitizeInterviewDuration(params.durationMinutes)
  const end = new Date(start.getTime() + duration * 60 * 1000)
  const startIsoUtc = start.toISOString()
  const endIsoUtc = end.toISOString()
  return {
    id: params.id,
    dateYmd: params.dateYmd,
    startTimeHm: params.startTimeHm,
    startIsoUtc,
    endIsoUtc,
    displayLabel: formatSlotDisplayLabel(startIsoUtc, params.timeZone, duration),
  }
}

export function formatUtcDateForIcs(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(d.getTime())) {
    throw new Error('Invalid UTC date for ICS formatting')
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  )
}

export function escapeIcsText(raw: string): string {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n')
}

function scrubUnrevealedEmails(raw: string): string {
  return String(raw || '').replace(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
    '[Protected Contact]'
  )
}

/**
 * Generates an RFC 5545 compliant `text/calendar; charset=utf-8; method=REQUEST` payload
 * with strict CRLF (`\r\n`) endings, UTC timestamps, and 2-Stage Privacy Handshake protection.
 *
 * When `isStage2Revealed` is false, never leaks unrevealed legal names or raw personal email
 * addresses across parties inside SUMMARY, DESCRIPTION, ORGANIZER, or ATTENDEE lines.
 */
export function buildInterviewIcsPayload(params: {
  interviewId: string
  roleTitle: string
  employerOrgName: string
  interviewerName: string
  professionalDisplayName: string
  referenceId: string
  isStage2Revealed: boolean
  isConfidentialRole?: boolean
  recipientSide: 'professional' | 'employer'
  startIsoUtc: string
  endIsoUtc: string
  timezone: string
  durationMinutes: number
  meetingFormat: InterviewMeetingFormat
  meetingLocation: string
  prepNote?: string | null
  sequence?: number
  dtStampIsoUtc?: string
}): string {
  const safeId = String(params.interviewId || 'interview')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 64)
  const uid = `ss-interview-${safeId}@specialsauce.io`
  const dtStamp = formatUtcDateForIcs(params.dtStampIsoUtc || new Date().toISOString())
  const dtStart = formatUtcDateForIcs(params.startIsoUtc)
  const dtEnd = formatUtcDateForIcs(params.endIsoUtc)
  const sequence = Math.max(0, Math.floor(Number(params.sequence || 0)))

  const cleanRole = String(params.roleTitle || 'Open Role').replace(/[<>]/g, '').trim()
  const safeRef = String(params.referenceId || 'SS-PRO').replace(/[<>]/g, '').trim()

  const stageSafeCompany =
    params.isConfidentialRole && !params.isStage2Revealed
      ? 'Verified Employer'
      : String(params.employerOrgName || 'Verified Employer').replace(/[<>]/g, '').trim()

  const stageSafeProfessional = params.isStage2Revealed
    ? String(params.professionalDisplayName || `Verified Professional ${safeRef}`)
        .replace(/[<>]/g, '')
        .trim()
    : `Verified Professional ${safeRef}`

  const stageSafeInterviewer = params.isStage2Revealed
    ? String(params.interviewerName || 'Hiring Team').replace(/[<>]/g, '').trim()
    : 'Hiring Team'

  const summaryRaw =
    params.recipientSide === 'employer'
      ? `Interview: ${cleanRole} with ${stageSafeProfessional}`
      : `Interview: ${cleanRole} — ${stageSafeCompany}`

  const rawLocation = String(params.meetingLocation || '').replace(/[<>]/g, '').trim()
  const safeLocation = params.isStage2Revealed
    ? rawLocation
    : scrubUnrevealedEmails(rawLocation)

  const formatLabel = getMeetingFormatLabel(params.meetingFormat)
  const slotDisplay = formatSlotDisplayLabel(
    params.startIsoUtc,
    params.timezone,
    params.durationMinutes
  )

  const prepClean = String(params.prepNote || '').replace(/[<>]/g, '').trim()
  const safePrep = params.isStage2Revealed ? prepClean : scrubUnrevealedEmails(prepClean)

  const descLines = [
    `Role: ${cleanRole}`,
    `Organization: ${stageSafeCompany}`,
    params.recipientSide === 'employer'
      ? `Professional: ${stageSafeProfessional}`
      : `Interviewer: ${stageSafeInterviewer}`,
    `Scheduled Time: ${slotDisplay}`,
    `Format: ${formatLabel}`,
    safeLocation ? `Location / Details: ${safeLocation}` : null,
    safePrep ? `Prep Note: ${safePrep}` : null,
    'Scheduled via SpecialSauce.io Secured Workforce Ecosystem.',
  ].filter(Boolean) as string[]

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SpecialSauce.io//Direct-Hire ATS//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summaryRaw)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    `LOCATION:${escapeIcsText(safeLocation || formatLabel)}`,
    'STATUS:CONFIRMED',
    `SEQUENCE:${sequence}`,
    'ORGANIZER;CN="SpecialSauce.io Scheduling":mailto:no-reply@specialsauce.io',
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return `${lines.join('\r\n')}\r\n`
}
