export type WorkAuthStatus =
  | 'us_citizen'
  | 'permanent_resident'
  | 'ead_unrestricted'
  | 'f1_cpt_opt'
  | 'stem_opt_extension'
  | 'requires_sponsorship'

export const WORK_AUTH_OPTIONS: ReadonlyArray<{
  value: WorkAuthStatus
  label: string
}> = [
  { value: 'us_citizen', label: 'U.S. Citizen' },
  { value: 'permanent_resident', label: 'U.S. Permanent Resident (Green Card)' },
  { value: 'ead_unrestricted', label: 'Unrestricted U.S. Work Authorization (EAD / Asylee / Refugee)' },
  { value: 'f1_cpt_opt', label: 'F-1 CPT / Initial OPT' },
  { value: 'stem_opt_extension', label: 'F-1 STEM OPT Extension' },
  { value: 'requires_sponsorship', label: 'Requires Employer Visa Sponsorship (H-1B, TN, L-1, O-1, E-3)' },
]

const VALID_WORK_AUTH = new Set<string>(WORK_AUTH_OPTIONS.map((o) => o.value))

export function normalizeWorkAuthStatus(raw?: unknown): WorkAuthStatus {
  const val = String(raw || '').trim()
  return VALID_WORK_AUTH.has(val) ? (val as WorkAuthStatus) : 'us_citizen'
}
