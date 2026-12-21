import type Stripe from 'stripe'

export type LegalNameMatchStatus =
  | 'exact_match'
  | 'variant_or_last_name_match'
  | 'different_name_review'
  | 'unavailable'

export interface LegalNameMatchResult {
  status: LegalNameMatchStatus
  employerBadgeLabel: string
}

export const LEGAL_NAME_MATCH_BADGE_LABELS: Record<LegalNameMatchStatus, string> = {
  exact_match: 'Verified Government ID — Exact Legal Name Match',
  variant_or_last_name_match:
    'Verified Government ID — Last Name Matches (First-name variant/diminutive)',
  different_name_review:
    'Verified Government ID — Different Legal Name Detected (Employer review recommended)',
  unavailable: 'Verified Government ID — Identity Confirmed',
}

export function getLegalNameMatchBadgeLabel(
  status?: LegalNameMatchStatus | string | null
): string {
  if (
    status === 'exact_match' ||
    status === 'variant_or_last_name_match' ||
    status === 'different_name_review' ||
    status === 'unavailable'
  ) {
    return LEGAL_NAME_MATCH_BADGE_LABELS[status]
  }
  return LEGAL_NAME_MATCH_BADGE_LABELS.unavailable
}

const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v'])

const GIVEN_NAME_EQUIVALENCE_GROUPS: readonly (readonly string[])[] = [
  ['steve', 'stephen', 'steven'],
  ['bob', 'rob', 'bobby', 'robert'],
  ['bill', 'will', 'billy', 'william'],
  ['mike', 'mikey', 'michael'],
  ['dave', 'david'],
  ['jim', 'jimmy', 'james'],
  ['tom', 'tommy', 'thomas'],
  ['dan', 'danny', 'daniel'],
  ['matt', 'matthew'],
  ['chris', 'christopher', 'christina', 'christine'],
  ['alex', 'alexander', 'alexandra'],
  ['nick', 'nicholas'],
  ['tony', 'anthony'],
  ['joe', 'joey', 'joseph'],
  ['ben', 'benjamin'],
  ['sam', 'samuel', 'samantha'],
  ['tim', 'timothy'],
  ['pat', 'patrick', 'patricia'],
  ['rick', 'rich', 'richard'],
  ['ed', 'eddie', 'edward'],
  ['andy', 'drew', 'andrew'],
  ['greg', 'gregory'],
  ['jeff', 'jeffrey'],
  ['jon', 'john', 'jonathan'],
  ['josh', 'joshua'],
  ['ken', 'kenneth'],
  ['larry', 'lawrence'],
  ['liz', 'beth', 'elizabeth'],
  ['kate', 'katie', 'kathy', 'katherine', 'catherine'],
  ['jen', 'jenny', 'jennifer'],
  ['meg', 'megan', 'margaret'],
  ['sue', 'susan'],
  ['vicky', 'victoria'],
  ['becky', 'rebecca'],
  ['debbie', 'deb', 'deborah'],
  ['mandi', 'mandy', 'amanda'],
  ['steph', 'stephanie'],
]

const GIVEN_NAME_EQUIVALENCE_MAP: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>()
  for (const group of GIVEN_NAME_EQUIVALENCE_GROUPS) {
    for (const member of group) {
      let bucket = map.get(member)
      if (!bucket) {
        bucket = new Set<string>()
        map.set(member, bucket)
      }
      for (const peer of group) {
        bucket.add(peer)
      }
    }
  }
  return map
})()

function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function tokenizeNamePreserveHyphens(input: string | null | undefined): string[] {
  if (!input) return []
  const cleaned = stripAccents(String(input))
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return []

  const rawTokens = cleaned
    .split(' ')
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter(Boolean)

  // Strip trailing generational suffixes (e.g., Jr, Sr, II, III, IV)
  while (rawTokens.length > 1 && NAME_SUFFIXES.has(rawTokens[rawTokens.length - 1])) {
    rawTokens.pop()
  }

  return rawTokens
}

function expandCompoundTokens(tokens: string[]): string[] {
  const expanded: string[] = []
  for (const token of tokens) {
    if (!token) continue
    expanded.push(token)
    if (token.includes('-')) {
      for (const part of token.split('-').filter(Boolean)) {
        expanded.push(part)
      }
    }
  }
  return Array.from(new Set(expanded))
}

function areGivenNamesEquivalent(a: string, b: string): boolean {
  if (!a || !b) return false
  if (a === b) return true
  const peers = GIVEN_NAME_EQUIVALENCE_MAP.get(a)
  if (peers && peers.has(b)) return true
  // Initial match (e.g., "S." / "Stephen")
  if (a.length === 1 && b.startsWith(a)) return true
  if (b.length === 1 && a.startsWith(b)) return true
  return false
}

/**
 * EEOC-safe, deterministic, pure in-memory 3-tier legal name comparison.
 * Never returns or persists any raw name strings or government ID attributes.
 */
export function evaluateLegalNameMatch(
  submittedFullName: string | null | undefined,
  stripeFirstName: string | null | undefined,
  stripeLastName: string | null | undefined
): LegalNameMatchResult {
  const makeResult = (status: LegalNameMatchStatus): LegalNameMatchResult => ({
    status,
    employerBadgeLabel: LEGAL_NAME_MATCH_BADGE_LABELS[status],
  })

  const submittedTokens = tokenizeNamePreserveHyphens(submittedFullName)
  const stripeFirstTokens = tokenizeNamePreserveHyphens(stripeFirstName)
  const stripeLastTokens = tokenizeNamePreserveHyphens(stripeLastName)

  if (
    submittedTokens.length === 0 ||
    (stripeFirstTokens.length === 0 && stripeLastTokens.length === 0)
  ) {
    return makeResult('unavailable')
  }

  if (stripeFirstTokens.length === 0 || stripeLastTokens.length === 0) {
    return makeResult('unavailable')
  }

  const submittedFirst = submittedTokens[0]
  const stripePrimaryFirst = stripeFirstTokens[0]
  const stripeLastJoined = stripeLastTokens.join(' ')

  // Exact surname check: compare trailing tokens of submitted name against Stripe surname
  let exactSurnameMatch = false
  let submittedSurnameTokens: string[] = []

  if (submittedTokens.length >= stripeLastTokens.length + 1) {
    const trailing = submittedTokens.slice(submittedTokens.length - stripeLastTokens.length)
    submittedSurnameTokens = trailing
    if (trailing.join(' ') === stripeLastJoined) {
      exactSurnameMatch = true
    }
  } else if (submittedTokens.length >= 2) {
    submittedSurnameTokens = [submittedTokens[submittedTokens.length - 1]]
  } else {
    submittedSurnameTokens = []
  }

  // Compound/hyphenated surname check
  const expandedSubmittedSurnames = expandCompoundTokens(submittedSurnameTokens)
  const expandedStripeSurnames = expandCompoundTokens(stripeLastTokens)
  const compoundSurnameMatch =
    exactSurnameMatch ||
    expandedSubmittedSurnames.some((t) => expandedStripeSurnames.includes(t))

  if (exactSurnameMatch && submittedFirst === stripePrimaryFirst) {
    return makeResult('exact_match')
  }

  if (compoundSurnameMatch) {
    const expandedStripeGiven = expandCompoundTokens(stripeFirstTokens)
    const expandedSubmittedGiven = expandCompoundTokens(
      submittedTokens.slice(0, Math.max(1, submittedTokens.length - stripeLastTokens.length))
    )

    const givenVariantMatch =
      expandedSubmittedGiven.some((subGiven) =>
        expandedStripeGiven.some((strGiven) => areGivenNamesEquivalent(subGiven, strGiven))
      )

    if (givenVariantMatch) {
      return makeResult('variant_or_last_name_match')
    }
  }

  return makeResult('different_name_review')
}

/**
 * Retrieves ONLY `verified_outputs.first_name` and `verified_outputs.last_name`
 * in transient server memory to compute the non-PII `LegalNameMatchStatus`.
 *
 * CRITICAL EEOC FIREWALL:
 * - Never expands `verified_outputs.dob`, `verified_outputs.id_number`, or `last_verification_report`.
 * - Never returns, logs, or persists raw verified name strings or any other ID field.
 */
export async function evaluateStripeSessionLegalNameMatch(
  stripeClient: Stripe,
  sessionId: string | null | undefined,
  submittedFullName: string | null | undefined
): Promise<LegalNameMatchResult> {
  if (!sessionId || !submittedFullName?.trim()) {
    return {
      status: 'unavailable',
      employerBadgeLabel: LEGAL_NAME_MATCH_BADGE_LABELS.unavailable,
    }
  }

  try {
    const expanded = await stripeClient.identity.verificationSessions.retrieve(sessionId, {
      expand: ['verified_outputs'],
    })
    const outputs = (expanded as unknown as {
      verified_outputs?: { first_name?: string | null; last_name?: string | null } | null
    })?.verified_outputs

    const firstName = typeof outputs?.first_name === 'string' ? outputs.first_name : null
    const lastName = typeof outputs?.last_name === 'string' ? outputs.last_name : null

    return evaluateLegalNameMatch(submittedFullName, firstName, lastName)
  } catch {
    return {
      status: 'unavailable',
      employerBadgeLabel: LEGAL_NAME_MATCH_BADGE_LABELS.unavailable,
    }
  }
}

/**
 * Extracts ONLY `verified_outputs.first_name` and `verified_outputs.last_name`
 * from a verified Stripe Identity session for an authorized $5 Legal Name Change Recheck.
 * Never expands `dob`, `id_number`, or `last_verification_report`.
 */
export async function extractVerifiedLegalNameFromStripeSession(
  stripeClient: Stripe,
  sessionId: string | null | undefined
): Promise<string | null> {
  if (!sessionId) return null
  try {
    const expanded = await stripeClient.identity.verificationSessions.retrieve(sessionId, {
      expand: ['verified_outputs'],
    })
    if (expanded?.status !== 'verified') return null
    const outputs = (expanded as unknown as {
      verified_outputs?: { first_name?: string | null; last_name?: string | null } | null
    })?.verified_outputs
    const firstName = typeof outputs?.first_name === 'string' ? outputs.first_name.trim() : ''
    const lastName = typeof outputs?.last_name === 'string' ? outputs.last_name.trim() : ''
    const combined = `${firstName} ${lastName}`.replace(/\s+/g, ' ').trim()
    return combined || null
  } catch {
    return null
  }
}

/**
 * Safely merges `legal_name_match_status` and `legal_name_match_checked_at`
 * into `profiles.structured_skills._ss_meta` without clobbering existing keys.
 */
export function mergeLegalNameMatchIntoStructuredSkills(
  existingStructuredSkills: unknown,
  status: LegalNameMatchStatus,
  checkedAtIso: string = new Date().toISOString()
): any[] {
  const rawSkills = Array.isArray(existingStructuredSkills) ? existingStructuredSkills : []
  const existingMeta =
    rawSkills.find((item: any) => item && typeof item === 'object' && item._ss_meta) || {}
  const filtered = rawSkills.filter(
    (item: any) => !(item && typeof item === 'object' && item._ss_meta)
  )

  return [
    ...filtered,
    {
      ...existingMeta,
      _ss_meta: true,
      legal_name_match_status: status,
      legal_name_match_checked_at: checkedAtIso,
    },
  ]
}
