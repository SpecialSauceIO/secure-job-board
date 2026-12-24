export interface PublicJobPostingJsonLdInput {
  isActive: boolean
  isPracticeDraft?: boolean
  isConfidential: boolean
  isExpired?: boolean
  roleId?: string | null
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

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function sanitizeJsonLdText(raw?: string | null, maxLen = 5000): string {
  return String(raw || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

function formatSanitizedHtmlDescription(raw: string | null | undefined, fallback: string): string {
  const plain = String(raw || '')
    .replace(/<[^>]*>/g, '\n')
    .replace(/\r\n/g, '\n')
    .trim()
  if (!plain) return `<p>${escapeHtml(fallback)}</p>`

  const blocks = plain.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean)
  const htmlParts: string[] = []

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean)
    const bulletLines = lines.filter((l) => /^[-•*]\s+/.test(l))
    if (bulletLines.length >= 2 && bulletLines.length === lines.length) {
      const items = bulletLines
        .map((l) => `<li>${escapeHtml(l.replace(/^[-•*]\s+/, '').trim())}</li>`)
        .join('')
      htmlParts.push(`<ul>${items}</ul>`)
    } else {
      htmlParts.push(`<p>${escapeHtml(lines.join(' '))}</p>`)
    }
  }

  const combined = htmlParts.join('')
  return combined.slice(0, 6000) || `<p>${escapeHtml(fallback)}</p>`
}

function buildPostalAddress(cleanLocation: string): Record<string, string> {
  const match = cleanLocation.match(/^([^,]+),\s*([A-Za-z]{2})(?:\s+\d{5})?$/)
  if (match) {
    return {
      '@type': 'PostalAddress',
      addressLocality: match[1].trim(),
      addressRegion: match[2].toUpperCase(),
      addressCountry: 'US',
    }
  }
  return {
    '@type': 'PostalAddress',
    addressLocality: cleanLocation,
    addressCountry: 'US',
  }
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

  const fallbackDescription = `${cleanTitle} at ${cleanCompany}. Apply directly through our verified employer portal.`
  const cleanDescription = formatSanitizedHtmlDescription(input.description, fallbackDescription)

  const datePosted = input.datePostedIso || new Date().toISOString()
  const workModelLower = String(input.workModel || '').trim().toLowerCase()
  const isRemote =
    workModelLower.includes('remote') &&
    !workModelLower.includes('hybrid') &&
    !workModelLower.includes('on-site') &&
    !workModelLower.includes('onsite')
  const cleanLocation = sanitizeJsonLdText(input.location, 160) || 'United States'
  const cleanRoleId = sanitizeJsonLdText(input.roleId, 120)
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
    ...(cleanRoleId
      ? {
          identifier: {
            '@type': 'PropertyValue',
            name: cleanCompany,
            value: cleanRoleId,
          },
        }
      : {}),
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
            address: buildPostalAddress(cleanLocation),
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
