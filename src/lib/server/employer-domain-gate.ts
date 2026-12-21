import dns from 'dns'
import blockedDomainsList from '@/lib/server/employer-blocked-domains.json'
import {
  EMPLOYER_INVALID_MX_ERROR,
  EMPLOYER_WORK_EMAIL_ERROR,
  extractEmployerEmailDomain,
  isBasicEmailSyntaxValid,
  isInternalSpecialSauceDomain,
  matchesBlockedDomainSet,
} from '@/lib/employer-domain-client'
import { resolveQaBypassForEmail } from '@/lib/ops-bridge'

export const SERVER_BLOCKED_EMPLOYER_DOMAIN_SET: ReadonlySet<string> = new Set<string>(
  blockedDomainsList as string[]
)

export const SERVER_BLOCKED_EMPLOYER_DOMAIN_COUNT = SERVER_BLOCKED_EMPLOYER_DOMAIN_SET.size

export interface EmployerWorkEmailValidationResult {
  allowed: boolean
  domain: string
  reason:
    | 'valid_work_domain'
    | 'qa_bypass'
    | 'internal_domain'
    | 'invalid_syntax'
    | 'blocked_domain'
    | 'null_mx'
    | 'nxdomain'
    | 'no_mx_or_a'
    | 'dns_timeout_fail_open'
  error?: string
}

export function isServerBlockedEmployerDomain(emailOrDomain?: string | null): boolean {
  const domain = extractEmployerEmailDomain(emailOrDomain)
  if (!domain) return true
  if (isInternalSpecialSauceDomain(domain)) return false
  return matchesBlockedDomainSet(domain, SERVER_BLOCKED_EMPLOYER_DOMAIN_SET)
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('DNS_TIMEOUT') as NodeJS.ErrnoException
      err.code = 'ETIMEOUT'
      reject(err)
    }, timeoutMs)
    promise
      .then((val) => {
        clearTimeout(timer)
        resolve(val)
      })
      .catch((err) => {
        clearTimeout(timer)
        reject(err)
      })
  })
}

export async function verifyDomainMailCapability(
  domain: string,
  timeoutMs = 2500
): Promise<{
  hasMail: boolean
  reason: 'valid_work_domain' | 'null_mx' | 'nxdomain' | 'no_mx_or_a' | 'dns_timeout_fail_open'
}> {
  const norm = String(domain || '').trim().toLowerCase()
  if (!norm || !norm.includes('.')) {
    return { hasMail: false, reason: 'nxdomain' }
  }
  if (isInternalSpecialSauceDomain(norm)) {
    return { hasMail: true, reason: 'valid_work_domain' }
  }

  try {
    const mxRecords = await withTimeout(dns.promises.resolveMx(norm), timeoutMs)
    if (Array.isArray(mxRecords) && mxRecords.length > 0) {
      const validExchanges = mxRecords.filter(
        (rec) => rec && typeof rec.exchange === 'string' && rec.exchange.trim() !== '' && rec.exchange.trim() !== '.'
      )
      if (validExchanges.length === 0) {
        return { hasMail: false, reason: 'null_mx' }
      }
      return { hasMail: true, reason: 'valid_work_domain' }
    }
    return { hasMail: false, reason: 'no_mx_or_a' }
  } catch (err: any) {
    const code = String(err?.code || '').toUpperCase()
    if (code === 'ENOTFOUND') {
      return { hasMail: false, reason: 'nxdomain' }
    }
    if (code === 'ENODATA' || code === 'NODATA') {
      // RFC 5321 implicit MX fallback: check A / AAAA records
      try {
        const [v4, v6] = await Promise.allSettled([
          withTimeout(dns.promises.resolve4(norm), timeoutMs),
          withTimeout(dns.promises.resolve6(norm), timeoutMs),
        ])
        const hasA = v4.status === 'fulfilled' && Array.isArray(v4.value) && v4.value.length > 0
        const hasAAAA = v6.status === 'fulfilled' && Array.isArray(v6.value) && v6.value.length > 0
        if (hasA || hasAAAA) {
          return { hasMail: true, reason: 'valid_work_domain' }
        }
        return { hasMail: false, reason: 'no_mx_or_a' }
      } catch {
        return { hasMail: true, reason: 'dns_timeout_fail_open' }
      }
    }
    if (code === 'ETIMEOUT' || code === 'EAI_AGAIN' || code === 'ESERVFAIL' || code === 'EREFUSED') {
      return { hasMail: true, reason: 'dns_timeout_fail_open' }
    }
    return { hasMail: true, reason: 'dns_timeout_fail_open' }
  }
}

export async function validateEmployerWorkEmailServer(
  emailInput?: string | null,
  options?: { skipMx?: boolean; skipQaBypass?: boolean }
): Promise<EmployerWorkEmailValidationResult> {
  const email = String(emailInput || '').trim().toLowerCase()
  if (!isBasicEmailSyntaxValid(email)) {
    return {
      allowed: false,
      domain: '',
      reason: 'invalid_syntax',
      error: 'Please enter a valid company email address (you@yourcompany.com).',
    }
  }

  const domain = extractEmployerEmailDomain(email)
  if (!domain) {
    return {
      allowed: false,
      domain: '',
      reason: 'invalid_syntax',
      error: 'Please enter a valid company email address (you@yourcompany.com).',
    }
  }

  if (isInternalSpecialSauceDomain(domain)) {
    return { allowed: true, domain, reason: 'internal_domain' }
  }

  if (!options?.skipQaBypass) {
    const qaBypass = await resolveQaBypassForEmail(email).catch(() => ({ matched: false }))
    if (qaBypass.matched) {
      return { allowed: true, domain, reason: 'qa_bypass' }
    }
  }

  if (isServerBlockedEmployerDomain(domain)) {
    return {
      allowed: false,
      domain,
      reason: 'blocked_domain',
      error: EMPLOYER_WORK_EMAIL_ERROR,
    }
  }

  if (!options?.skipMx) {
    const mx = await verifyDomainMailCapability(domain)
    if (!mx.hasMail) {
      return {
        allowed: false,
        domain,
        reason: mx.reason,
        error: EMPLOYER_INVALID_MX_ERROR,
      }
    }
    return { allowed: true, domain, reason: mx.reason }
  }

  return { allowed: true, domain, reason: 'valid_work_domain' }
}
