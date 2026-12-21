/**
 * Preferred Name vs. Verified Legal Name Boundary Helpers.
 *
 * Storage: profiles.structured_skills -> {_ss_pref_meta: true, preferred_name: "..."}
 * Zero-migration backward-compatible storage against live production Supabase.
 *
 * STRICT DISPLAY BOUNDARY:
 * - Preferred Name is ONLY used on My Profile and in authenticated Secure Chat.
 * - All ATS cards, Pipeline Dossiers, AI Fit Briefs, scorecards, calendar invites,
 *   W-2 Offer Letters, 1099 Engagement Summaries, and Ready-for-Payroll Packets
 *   strictly use ONLY the verified Legal Name (profiles.full_name).
 */

export const MAX_PREFERRED_NAME_LENGTH = 60

export function sanitizePreferredName(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return ''
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PREFERRED_NAME_LENGTH)
}

export function extractPreferredNameFromStructuredSkills(
  structuredSkills: unknown
): string {
  if (!Array.isArray(structuredSkills)) return ''
  const prefObj = structuredSkills.find(
    (item: any) => item && typeof item === 'object' && item._ss_pref_meta === true
  )
  return sanitizePreferredName(prefObj?.preferred_name)
}

export function maskLegalNameForStage1(fullName?: string | null): string {
  if (!fullName || !fullName.trim()) return 'Verified Professional'
  const parts = fullName.trim().split(/\s+/)
  if (parts.length === 1) return parts[0]
  const firstName = parts[0]
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || ''
  return `${firstName} ${lastInitial}.`
}

export function formatChatCandidateDisplayName(params: {
  legalName?: string | null
  preferredName?: string | null
  vaultReleased: boolean
}): string {
  const cleanPreferred = sanitizePreferredName(params.preferredName)
  if (cleanPreferred) return cleanPreferred
  if (params.vaultReleased && params.legalName?.trim()) {
    return params.legalName.trim()
  }
  return maskLegalNameForStage1(params.legalName)
}
