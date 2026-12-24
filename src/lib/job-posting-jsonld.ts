export interface PublicJobPostingJsonLdInput {
  isActive: boolean
  isPracticeDraft?: boolean
  isConfidential: boolean
  isExpired?: boolean
  title: string
  description?: string | null
  datePostedIso?: string | null
  validThroughIso?: string | null
  employmentType?: string | null
  workModel?: string | null
  location?: string | null
  companyName: string
  companyWebsiteUrl?: string | null
  companyLogoUrl?: string | null
  salaryMin?: number | null
  salaryMax?: number | null
  payType?: string | null
  canonicalApplyUrl?: string | null
}

function sanitizeJsonLdText(raw?: string | null, maxLen = 5000): string {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

export function mapEmploymentTypeToSchemaOrg(
  raw?: string | null
): string | string[] {
  const lower = String(raw || '').trim().toLowerCase()
  if (lower.includes('contract-to-hire') || lower.includes('contract to hire')) {
    return ['CONTRACTOR', 'FULL_TIME']
  }
  if (
    lower.includes('1099') ||
    lower.includes('c2c') ||
    lower.includes('corp-to-corp') ||
    lower.includes('contract')
  ) {
    return 'CONTRACTOR'
  }
  if (lower.includes('part-time') || lower.includes('part time')) {
    return 'PART_TIME'
  }
  if (lower.includes('seasonal') || lower.includes('temporary')) {
    return 'TEMPORARY'
  }
  if (lower.includes('intern')) {
    return 'INTERN'
  }
  return 'FULL_TIME'
}

/**
 * Builds a Google for Jobs schema.org/JobPosting JSON-LD object ONLY for
 * active, open, public, non-confidential, non-draft roles.
 * Returns null for confidential, closed, draft, or expired roles so hidden
 * organization identity or closed listings are never leaked.
 */
export function buildPublicJobPostingJsonLd(
  input: PublicJobPostingJsonLdInput
): Record<string, any> | null {
  if (
    !input.isActive ||
    input.isPracticeDraft === true ||
    input.isConfidential === true ||
    input.isExpired === true
  ) {
    return null
  }

  const cleanTitle = sanitizeJsonLdText(input.title, 200)
  const cleanCompany = sanitizeJsonLdText(input.companyName, 160)
  if (!cleanTitle || !cleanCompany) return null

  const cleanDescription =
    sanitizeJsonLdText(input.description, 5000) ||
    `${cleanTitle} at ${cleanCompany}. Apply directly through our verified employer portal.`

  const datePosted = input.datePostedIso || new Date().toISOString()
  const isRemote = String(input.workModel || '').trim().toLowerCase().includes('remote')
  const cleanLocation = sanitizeJsonLdText(input.location, 160) || 'United States'
  const minVal =
    typeof input.salaryMin === 'number' && Number.isFinite(input.salaryMin) && input.salaryMin > 0
      ? input.salaryMin
      : null
  const maxVal =
    typeof input.salaryMax === 'number' && Number.isFinite(input.salaryMax) && input.salaryMax > 0
      ? input.salaryMax
      : null
  const isHourly =
    String(input.payType || '').toLowerCase() === 'hourly' ||
    (maxVal !== null && maxVal > 0 && maxVal <= 500)

  const hiringOrganization: Record<string, any> = {
    '@type': 'Organization',
    name: cleanCompany,
  }
  if (input.companyWebsiteUrl) hiringOrganization.sameAs = input.companyWebsiteUrl
  if (input.companyLogoUrl) hiringOrganization.logo = input.companyLogoUrl

  const payload: Record<string, any> = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: cleanTitle,
    description: cleanDescription,
    datePosted,
    ...(input.validThroughIso ? { validThrough: input.validThroughIso } : {}),
    employmentType: mapEmploymentTypeToSchemaOrg(input.employmentType),
    hiringOrganization,
    ...(isRemote
      ? {
          jobLocationType: 'TELECOMMUTE',
          applicantLocationRequirements: {
            '@type': 'Country',
            name: 'USA',
          },
        }
      : {
          jobLocation: {
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              addressLocality: cleanLocation,
              addressCountry: 'US',
            },
          },
        }),
    ...(minVal !== null || maxVal !== null
      ? {
          baseSalary: {
            '@type': 'MonetaryAmount',
            currency: 'USD',
            value: {
              '@type': 'QuantitativeValue',
              ...(minVal !== null ? { minValue: minVal } : {}),
              ...(maxVal !== null ? { maxValue: maxVal } : {}),
              unitText: isHourly ? 'HOUR' : 'YEAR',
            },
          },
        }
      : {}),
    directApply: true,
    ...(input.canonicalApplyUrl ? { url: input.canonicalApplyUrl } : {}),
  }

  return payload
}

/**
 * Serializes JSON-LD safely for embedding inside `<script type="application/ld+json">`,
 * escaping `<` as `\u003c` to prevent script-tag breakout.
 */
export function serializeJsonLdSafe(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
