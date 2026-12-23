/**
 * Per-User Secure Chat Email Notification Preferences.
 *
 * Storage: profiles.structured_skills -> {_ss_pref_meta: true, ..., chat_email_pref: "..."}
 * Zero-migration backward-compatible storage for both Professionals and Employer workspace seats.
 */

export type ChatEmailNotificationPref =
  | 'direct_and_huddles'
  | 'all_unread'
  | 'off'

export const DEFAULT_CHAT_EMAIL_PREF: ChatEmailNotificationPref =
  'direct_and_huddles'

export interface ChatEmailPrefOption {
  value: ChatEmailNotificationPref
  label: string
  shortLabel: string
  description: string
}

export const CHAT_EMAIL_PREF_OPTIONS: ChatEmailPrefOption[] = [
  {
    value: 'direct_and_huddles',
    label: 'Direct, Huddles & Applicant Replies',
    shortLabel: 'Direct & Huddles',
    description:
      'Email on first unread applicant reply, 1-on-1 teammate DM, or Dossier Team Huddle (skips #general).',
  },
  {
    value: 'all_unread',
    label: 'All Unread Chats (Including #general)',
    shortLabel: 'All Unread',
    description:
      'Email on first unread message in any chat, including workspace #general announcements.',
  },
  {
    value: 'off',
    label: 'Off (In-App Unread Badge Only)',
    shortLabel: 'Off',
    description:
      'Never send chat alert emails. Rely on the silent in-app unread counter inside Secure Chat.',
  },
]

export function normalizeChatEmailPref(
  raw?: unknown
): ChatEmailNotificationPref {
  const val = String(raw || '')
    .trim()
    .toLowerCase()
  if (val === 'all_unread') return 'all_unread'
  if (val === 'off') return 'off'
  return 'direct_and_huddles'
}

export function extractChatEmailPrefFromStructuredSkills(
  structuredSkills: unknown
): ChatEmailNotificationPref {
  if (!Array.isArray(structuredSkills)) return DEFAULT_CHAT_EMAIL_PREF
  const prefObj = structuredSkills.find(
    (item: any) => item && typeof item === 'object' && item._ss_pref_meta === true
  )
  return normalizeChatEmailPref(prefObj?.chat_email_pref)
}
