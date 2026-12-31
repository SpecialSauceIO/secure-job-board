/**
 * SpecialSauce.io — Branded Onboarding, Identity & Billing Confirmation Emails
 *
 * Uses Option A Dark-Slate branding, plain-English Wave 4C Live Model copy,
 * support-gating routing (self-service FAQ for $0/mo accounts vs. direct U.S.
 * human support reply-to for active paid Employer Workspaces & Partners), and
 * Resend native `Idempotency-Key` headers so webhook + return-page fallbacks
 * never send duplicate emails.
 */

export interface LifecycleEmailResult {
  sent: boolean
  deduplicated?: boolean
  id?: string
  reason?: string
}

type AccentTone = 'sky' | 'emerald' | 'amber'
type SupportTier = 'self_service' | 'paid_human'

interface DetailRow {
  label: string
  value: string
}

function cleanEnv(val?: string | null): string {
  return val ? val.trim().replace(/^["']+|["']+$/g, '').trim() : ''
}

function escapeHtml(val?: string | null): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function resolveCanonicalOrigin(): string {
  const configured = cleanEnv(process.env.NEXT_PUBLIC_SITE_URL).replace(/\/+$/, '')
  if (configured && /^https:\/\/(?!localhost\b|127\.0\.0\.1\b)/i.test(configured)) {
    return configured.replace(/^https:\/\/specialsauce\.io$/i, 'https://www.specialsauce.io')
  }
  return 'https://www.specialsauce.io'
}

export function deterministicRefId(prefix: string, seed?: string | null): string {
  const clean = String(seed || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-6)
    .toUpperCase()
  const suffix = clean || Date.now().toString().slice(-6)
  return `SS-${prefix}-${suffix}`
}

function normalizeIdempotencyKey(raw?: string | null): string | undefined {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return undefined
  return trimmed.replace(/[^a-zA-Z0-9/_:-]/g, '_').slice(0, 240)
}

function resolveAccentStyles(tone: AccentTone): {
  badgeBg: string
  badgeBorder: string
  badgeText: string
  ctaBg: string
  ctaText: string
} {
  if (tone === 'emerald') {
    return {
      badgeBg: '#10b98120',
      badgeBorder: '#10b98155',
      badgeText: '#34d399',
      ctaBg: '#10b981',
      ctaText: '#020617',
    }
  }
  if (tone === 'amber') {
    return {
      badgeBg: '#f59e0b20',
      badgeBorder: '#f59e0b55',
      badgeText: '#fbbf24',
      ctaBg: '#0077D4',
      ctaText: '#ffffff',
    }
  }
  return {
    badgeBg: '#0077d425',
    badgeBorder: '#38bdf855',
    badgeText: '#38bdf8',
    ctaBg: '#0077D4',
    ctaText: '#ffffff',
  }
}

async function dispatchBrandedLifecycleEmail(params: {
  to?: string | null
  subject: string
  badge: string
  heading: string
  introLines: string[]
  details: DetailRow[]
  nextSteps?: string[]
  ctaPath: string
  ctaLabel: string
  accent: AccentTone
  supportTier: SupportTier
  idempotencyKey?: string
}): Promise<LifecycleEmailResult> {
  const apiKey = cleanEnv(process.env.RESEND_API_KEY)
  const rawRecipient = String(params.to || '').trim().toLowerCase()

  if (!apiKey) {
    return { sent: false, reason: 'missing_resend_api_key' }
  }
  if (!rawRecipient || !rawRecipient.includes('@')) {
    return { sent: false, reason: 'invalid_recipient' }
  }

  // Skip synthetic/automated QA addresses so Resend never bounces or spams
  if (
    rawRecipient.endsWith('@example.com') ||
    rawRecipient.endsWith('.demo@specialsauce.io') ||
    rawRecipient.endsWith('@specialsauce.test')
  ) {
    return { sent: false, reason: 'skipped_synthetic_address' }
  }

  const fallbackInbox = cleanEnv(process.env.RESEND_TEST_TO_EMAIL)
  let actualRecipient = rawRecipient
  let routingNote: string | undefined

  if (rawRecipient.endsWith('@test.com')) {
    if (!fallbackInbox) {
      return { sent: false, reason: 'skipped_test_domain_without_fallback' }
    }
    actualRecipient = fallbackInbox
    routingNote = `Test Inbox Routing: Originally addressed to ${rawRecipient}`
  }

  const configuredFrom = cleanEnv(process.env.RESEND_FROM_EMAIL)
  const paidFromAddress = actualRecipient.endsWith('@specialsauce.io')
    ? 'SpecialSauce.io <ops-alerts@specialsauce.io>'
    : configuredFrom && !configuredFrom.includes('onboarding@resend.dev')
    ? configuredFrom
    : 'SpecialSauce.io <support@specialsauce.io>'

  const fromAddress =
    params.supportTier === 'paid_human'
      ? paidFromAddress
      : actualRecipient.endsWith('@specialsauce.io')
      ? 'SpecialSauce.io <ops-alerts@specialsauce.io>'
      : 'SpecialSauce.io <no-reply@specialsauce.io>'

  const origin = resolveCanonicalOrigin()
  const logoUrl = `${origin}/logo.png`
  const safePath = params.ctaPath.startsWith('/') ? params.ctaPath : `/${params.ctaPath}`
  const ctaUrl = `${origin}${safePath}`
  const supportUrl = `${origin}/dashboard/support`
  const accent = resolveAccentStyles(params.accent)

  const introHtml = params.introLines
    .filter(Boolean)
    .map(
      (line) =>
        `<p style="margin:0 0 14px 0;font-size:14px;color:#cbd5e1;line-height:1.65;">${escapeHtml(line)}</p>`
    )
    .join('')

  const detailRowsHtml = params.details
    .filter((row) => row.value)
    .map(
      (row) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #1e293b;color:#94a3b8;font-size:12px;font-weight:700;width:185px;vertical-align:top;">${escapeHtml(row.label)}</td>
          <td style="padding:10px 14px;border-bottom:1px solid #1e293b;color:#f8fafc;font-size:13px;line-height:1.5;">${escapeHtml(row.value)}</td>
        </tr>`
    )
    .join('')

  const nextStepsHtml =
    params.nextSteps && params.nextSteps.length > 0
      ? `
        <div style="background-color:#0b1220;border:1px solid #1e293b;border-radius:12px;padding:16px 18px;margin:0 0 22px 0;">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:#38bdf8;margin:0 0 10px 0;">What Happens Next</div>
          <ul style="margin:0;padding-left:18px;color:#cbd5e1;font-size:13px;line-height:1.65;">
            ${params.nextSteps
              .map((step) => `<li style="margin-bottom:6px;">${escapeHtml(step)}</li>`)
              .join('')}
          </ul>
        </div>`
      : ''

  const footerHtml =
    params.supportTier === 'paid_human'
      ? `SpecialSauce.io &bull; The World&apos;s First Secured Workforce Ecosystem&trade;<br />
         Your active paid account includes 2-way 1-on-1 U.S. human support. Reply directly to this email or visit your <a href="${escapeHtml(supportUrl)}" style="color:#38bdf8;text-decoration:none;">Support Center</a> anytime.`
      : `SpecialSauce.io &bull; The World&apos;s First Secured Workforce Ecosystem&trade;<br />
         This is an automated confirmation email &mdash; please do not reply directly. Visit your in-app <a href="${escapeHtml(supportUrl)}" style="color:#38bdf8;text-decoration:none;">Help Center &amp; FAQ</a> for self-service guides and feedback.`

  const html = `
    <div style="background-color:#020617;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
      <div style="background-color:#0b1220;color:#f8fafc;padding:30px 28px;border-radius:16px;max-width:600px;margin:0 auto;border:1px solid #1e293b;">
        ${
          routingNote
            ? `<div style="margin-bottom:16px;padding:8px 12px;background-color:#f59e0b20;border:1px solid #f59e0b55;color:#fbbf24;border-radius:8px;font-size:11px;font-weight:700;">${escapeHtml(routingNote)}</div>`
            : ''
        }
        <div style="margin-bottom:20px;padding-bottom:18px;border-bottom:1px solid #1e293b;">
          <img src="${escapeHtml(logoUrl)}" alt="SpecialSauce.io" style="height:40px;width:auto;display:block;margin-bottom:14px;" />
          <span style="display:inline-block;background-color:${accent.badgeBg};border:1px solid ${accent.badgeBorder};color:${accent.badgeText};font-size:11px;font-weight:800;letter-spacing:0.08em;padding:4px 10px;border-radius:999px;text-transform:uppercase;">
            ${escapeHtml(params.badge)}
          </span>
        </div>
        <h1 style="margin:0 0 14px 0;font-size:21px;line-height:1.3;font-weight:800;color:#ffffff;">
          ${escapeHtml(params.heading)}
        </h1>
        ${introHtml}
        ${
          detailRowsHtml
            ? `<table style="width:100%;border-collapse:collapse;background-color:#0f172a;border-radius:12px;overflow:hidden;border:1px solid #1e293b;margin:18px 0 22px 0;">
                 <tbody>${detailRowsHtml}</tbody>
               </table>`
            : ''
        }
        ${nextStepsHtml}
        <div style="margin:24px 0 22px 0;">
          <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background-color:${accent.ctaBg};color:${accent.ctaText};text-decoration:none;font-size:14px;font-weight:800;padding:13px 22px;border-radius:10px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>
        <p style="margin:0;padding-top:16px;border-top:1px solid #1e293b;font-size:12px;color:#64748b;line-height:1.6;">
          ${footerHtml}
        </p>
      </div>
    </div>
  `

  const payload: Record<string, any> = {
    from: fromAddress,
    to: [actualRecipient],
    subject: params.subject,
    headers: {
      'Auto-Submitted': 'auto-generated',
      'X-Auto-Response-Suppress': 'All',
    },
    html,
  }
  if (params.supportTier === 'paid_human') {
    payload.reply_to = 'support@specialsauce.io'
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }
  const idempKey = normalizeIdempotencyKey(params.idempotencyKey)
  if (idempKey) {
    headers['Idempotency-Key'] = idempKey
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })

    if (res.status === 409) {
      // Resend idempotency guard confirmed this confirmation email was already dispatched
      return { sent: false, deduplicated: true, reason: 'idempotent_already_sent' }
    }

    if (res.ok) {
      const data = await res.json().catch(() => null)
      return { sent: true, id: data?.id }
    }

    const errText = await res.text().catch(() => '')
    console.warn(`[lifecycle-emails] Resend HTTP ${res.status} for "${params.subject}":`, errText.slice(0, 200))
    return { sent: false, reason: `resend_http_${res.status}` }
  } catch (err: any) {
    console.warn(`[lifecycle-emails] Network error for "${params.subject}":`, err?.message || err)
    return { sent: false, reason: err?.message || 'network_error' }
  }
}

// ============================================================================
// 1. ACCOUNT SIGNUP WELCOME EMAILS (PROFESSIONALS & EMPLOYERS)
// ============================================================================

export async function sendProfessionalWelcomeEmail(params: {
  email: string
  userId: string
  nextPath?: string | null
}): Promise<LifecycleEmailResult> {
  const hasRoleLink = Boolean(params.nextPath && params.nextPath.startsWith('/apply/'))
  const ctaPath = hasRoleLink && params.nextPath ? params.nextPath : '/onboarding'

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: 'Welcome to SpecialSauce.io — Your Professional Account Is Ready',
    badge: 'Account Confirmed · Professional',
    heading: 'Welcome to SpecialSauce.io',
    introLines: [
      'Your email is verified and your SpecialSauce.io Professional account is ready.',
      'SpecialSauce.io is the World\u2019s First Secured Workforce Ecosystem\u2122 \u2014 built so verified professionals connect directly with verified employers without spam, fake listings, or recurring monthly fees.',
    ],
    details: [
      { label: 'Account Email', value: params.email },
      {
        label: 'Account Plan',
        value: 'Verified Professional ($5 one-time Stripe photo ID check \u2022 $0/mo Free for Life)',
      },
      {
        label: 'What You Unlock',
        value: 'Unlimited 40%+ TrueFit\u2122 Protected Applications, equal merit-based placement in Employer Search, unlimited direct Employer Invitations, and full Directory Privacy Controls',
      },
    ],
    nextSteps: hasRoleLink
      ? [
          'Return to the employer\u2019s Role Application Link to complete your employer-sponsored photo ID check and submit your verified dossier.',
          'You can also unlock full ecosystem access anytime with a one-time $5 Stripe photo ID check or a $5 Career Gift Voucher ($0/mo forever).',
        ]
      : [
          'Complete your one-time $5 Stripe photo ID and live selfie check (or redeem a $5 Career Gift Voucher) to activate your permanent Verified badge.',
          'Build your profile once and control whether your profile is Open to Employers, Private Account, or scoped to specific applications.',
        ],
    ctaPath,
    ctaLabel: hasRoleLink ? 'Continue Your Application \u2192' : 'Complete Your Setup \u2192',
    accent: 'sky',
    supportTier: 'self_service',
    idempotencyKey: `welcome-pro/${params.userId}`,
  })
}

export async function sendEmployerWelcomeEmail(params: {
  email: string
  userId: string
  companyName: string
  workDomain?: string | null
  invitedTeamSeat?: boolean
  selectedPlan?: string | null
}): Promise<LifecycleEmailResult> {
  if (params.invitedTeamSeat) {
    return dispatchBrandedLifecycleEmail({
      to: params.email,
      subject: `Welcome to SpecialSauce.io — Your Team Seat at ${params.companyName} Is Active`,
      badge: 'Team Seat Activated',
      heading: `You\u2019re Connected to ${params.companyName}`,
      introLines: [
        `Your work email (${params.email}) is verified and your Employer team seat inside ${params.companyName} is now active.`,
        'You can sign in anytime to collaborate on verified applicant dossiers, hiring workflows, and direct employer messaging.',
      ],
      details: [
        { label: 'Work Email', value: params.email },
        { label: 'Organization', value: params.companyName },
        { label: 'Seat Status', value: 'Active Team Member ($0/user unlimited team seats)' },
      ],
      nextSteps: [
        'Open your Employer Dashboard to view active roles, review verified dossiers, and collaborate with your hiring team.',
      ],
      ctaPath: '/dashboard',
      ctaLabel: 'Open Team Workspace \u2192',
      accent: 'emerald',
      supportTier: 'paid_human',
      idempotencyKey: `welcome-emp/${params.userId}`,
    })
  }

  const wantsPaidCheckout =
    params.selectedPlan === 'employer_base' || params.selectedPlan === 'employer_base_plus_role'

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: 'Welcome to SpecialSauce.io — Your Employer Workspace Is Ready',
    badge: 'Employer Account Confirmed',
    heading: `Welcome to SpecialSauce.io, ${params.companyName}`,
    introLines: [
      'Your work email is verified and your Free Workspace Test-Drive ($0/mo, no credit card required) is ready.',
      'Explore the full hiring workspace in Practice Mode, draft up to 5 roles, and upgrade to a live Employer Workspace ($99/mo with unlimited team seats and verification included) whenever you are ready to hire.',
    ],
    details: [
      { label: 'Work Email', value: params.email },
      { label: 'Company', value: params.companyName },
      ...(params.workDomain ? [{ label: 'Work Domain', value: params.workDomain }] : []),
      {
        label: 'Starting Tier',
        value: 'Free Workspace Test-Drive ($0/mo \u2022 up to 5 role drafts + interactive Practice Mode)',
      },
      {
        label: 'Live Hiring Upgrade',
        value: '$99/mo Employer Workspace (Unlimited Team Seats, 3-step verification included) + $149 per 30-day Active Open Role (25 included Stripe photo ID checks)',
      },
    ],
    nextSteps: wantsPaidCheckout
      ? [
          'Complete your $99/mo Employer Workspace activation on the Membership page to unlock live hiring, verification, and 2-way U.S. human support.',
          'Invite your hiring managers and coordinators at $0/user — unlimited team seats are included.',
        ]
      : [
          'Take a guided walkthrough in Practice Mode using sample verified dossiers, scorecards, and direct-hire workflows.',
          'Draft up to 5 open roles and customize your company profile before going live.',
          'Upgrade to your $99/mo Employer Workspace anytime to verify your company and publish active roles.',
        ],
    ctaPath: wantsPaidCheckout ? '/dashboard/employer/membership' : '/dashboard',
    ctaLabel: wantsPaidCheckout
      ? 'Complete Employer Workspace Setup \u2192'
      : 'Open Your Free Workspace \u2192',
    accent: 'emerald',
    supportTier: 'self_service',
    idempotencyKey: `welcome-emp/${params.userId}`,
  })
}

// ============================================================================
// 2. PROFESSIONAL $5 PASS & $5 LEGAL-NAME RECHECK CONFIRMATIONS
// ============================================================================

export async function sendProfessionalPassActivatedEmail(params: {
  email: string
  stripeSessionId?: string | null
  alreadyIdVerified?: boolean
  amountFormatted?: string | null
}): Promise<LifecycleEmailResult> {
  const refId = deterministicRefId('PRO', params.stripeSessionId)
  const amountText = params.amountFormatted || '$5.00 USD'

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: 'Verified Professional Pass Confirmed ($5 One-Time \u00b7 $0/mo Free for Life)',
    badge: 'Payment Confirmed · $0/mo Forever',
    heading: params.alreadyIdVerified
      ? 'Full Ecosystem Access Is Live'
      : 'Your $5 Verified Professional Pass Is Active',
    introLines: params.alreadyIdVerified
      ? [
          'Thank you! Your one-time $5 payment is confirmed and your existing Verified ID badge is now unlocked across every Employer and Active Role on SpecialSauce.io — no second ID scan required.',
          'You will never be billed a recurring monthly membership fee.',
        ]
      : [
          'Thank you! Your one-time $5 Stripe photo ID pass is confirmed. You will never be billed a recurring monthly membership fee.',
          'Complete your quick government photo ID + live selfie check to activate your Verified Professional badge and unlock $0/mo free-for-life ecosystem access.',
        ],
    details: [
      { label: 'Account Email', value: params.email },
      {
        label: 'Plan Activated',
        value: 'Verified Professional ($5 One-Time \u2022 $0/mo Free for Life)',
      },
      { label: 'Amount Paid', value: amountText },
      {
        label: 'Included Access',
        value: 'Unlimited 40%+ TrueFit\u2122 applications, equal merit-based Employer Search visibility, and unlimited direct Employer Invitations',
      },
      { label: 'Confirmation Ref', value: refId },
    ],
    nextSteps: params.alreadyIdVerified
      ? [
          'Visit your Professional Dashboard to browse open roles, manage your Directory Privacy Controls, and respond to employer invitations.',
        ]
      : [
          'Finish your 60-second Stripe photo ID + live selfie verification from your onboarding page.',
          'Once verified, your badge goes live immediately and you can apply directly to matching roles.',
        ],
    ctaPath: params.alreadyIdVerified ? '/dashboard' : '/onboarding',
    ctaLabel: params.alreadyIdVerified
      ? 'Open Your Professional Dashboard \u2192'
      : 'Complete Photo ID Check \u2192',
    accent: 'sky',
    supportTier: 'self_service',
    idempotencyKey: params.stripeSessionId
      ? `checkout-pro-pass/${params.stripeSessionId}`
      : undefined,
  })
}

export async function sendLegalNameRecheckPaidEmail(params: {
  email: string
  stripeSessionId: string
  amountFormatted?: string | null
}): Promise<LifecycleEmailResult> {
  const refId = deterministicRefId('NAME', params.stripeSessionId)

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: 'Legal-Name Recheck Confirmed ($5 One-Time) — Ready for Photo ID Check',
    badge: 'Legal-Name Recheck Ready',
    heading: 'Your $5 Legal-Name Recheck Is Confirmed',
    introLines: [
      'Your one-time $5 payment for a Legal-Name Government ID Recheck has been received.',
      'Open your Profile page to launch a fresh Stripe photo ID + live selfie verification and update your locked Verified Legal Name.',
    ],
    details: [
      { label: 'Account Email', value: params.email },
      { label: 'Service', value: 'Legal-Name Change Government ID Recheck ($5 One-Time)' },
      { label: 'Amount Paid', value: params.amountFormatted || '$5.00 USD' },
      { label: 'Confirmation Ref', value: refId },
    ],
    nextSteps: [
      'Go to your Verified Profile and click the Legal-Name ID Recheck button.',
      'Complete the quick government ID + live selfie scan with your updated legal document.',
    ],
    ctaPath: '/dashboard/profile',
    ctaLabel: 'Start Legal-Name ID Recheck \u2192',
    accent: 'sky',
    supportTier: 'self_service',
    idempotencyKey: `checkout-name-recheck/${params.stripeSessionId}`,
  })
}

// ============================================================================
// 3. STRIPE IDENTITY VERIFICATION COMPLETED EMAILS
// ============================================================================

export async function sendIdentityVerifiedEmail(params: {
  email: string
  verificationSessionId: string
  variant:
    | 'professional_full'
    | 'professional_employer_scoped'
    | 'professional_legal_name_recheck'
    | 'employer_admin'
  fullName?: string | null
  organizationName?: string | null
}): Promise<LifecycleEmailResult> {
  const refId = deterministicRefId('IDV', params.verificationSessionId)

  if (params.variant === 'employer_admin') {
    const orgDisplay = params.organizationName || 'Your Organization'
    return dispatchBrandedLifecycleEmail({
      to: params.email,
      subject: `Employer Admin Identity Verified — ${orgDisplay} on SpecialSauce.io`,
      badge: 'Identity Verified · Employer',
      heading: 'Your Employer Admin Identity Is Verified',
      introLines: [
        `Your government photo ID + live selfie check is complete for ${orgDisplay}.`,
        'Your Verified Employer Admin badge is now active on SpecialSauce.io.',
      ],
      details: [
        { label: 'Work Email', value: params.email },
        { label: 'Organization', value: orgDisplay },
        { label: 'Verification Status', value: 'Verified via Stripe Photo ID + Live Selfie' },
        { label: 'Verification Ref', value: refId },
      ],
      nextSteps: [
        'Return to your Employer Dashboard to publish Active Open Roles, invite team members ($0/user), and review verified professional dossiers.',
      ],
      ctaPath: '/dashboard',
      ctaLabel: 'Open Employer Dashboard \u2192',
      accent: 'emerald',
      supportTier: 'paid_human',
      idempotencyKey: `id-verified/${params.verificationSessionId}`,
    })
  }

  if (params.variant === 'professional_legal_name_recheck') {
    return dispatchBrandedLifecycleEmail({
      to: params.email,
      subject: 'Verified Legal Name Updated on SpecialSauce.io',
      badge: 'Legal Name Updated',
      heading: 'Your Verified Legal Name Has Been Updated',
      introLines: [
        'Your Legal-Name Government ID Recheck succeeded and your verified profile has been updated automatically.',
      ],
      details: [
        { label: 'Account Email', value: params.email },
        ...(params.fullName ? [{ label: 'Updated Legal Name', value: params.fullName }] : []),
        { label: 'Match Status', value: 'Verified Exact Match Confirmed' },
        { label: 'Verification Ref', value: refId },
      ],
      ctaPath: '/dashboard/profile',
      ctaLabel: 'View Your Verified Profile \u2192',
      accent: 'emerald',
      supportTier: 'self_service',
      idempotencyKey: `id-verified/${params.verificationSessionId}`,
    })
  }

  if (params.variant === 'professional_employer_scoped') {
    return dispatchBrandedLifecycleEmail({
      to: params.email,
      subject: 'Identity Verified for Your Role Application on SpecialSauce.io',
      badge: 'Employer-Sponsored ID Verified',
      heading: 'Your Photo ID Check Is Complete',
      introLines: [
        'Your employer-sponsored Stripe photo ID + live selfie verification succeeded at $0 personal cost.',
        'Your account privacy is set to This Application Only so your information is shared strictly with the hiring team for this opening.',
      ],
      details: [
        { label: 'Account Email', value: params.email },
        { label: 'Verification Status', value: 'Verified via Stripe Photo ID + Live Selfie' },
        { label: 'Privacy Scope', value: 'This Application Only (Employer-Sponsored)' },
        { label: 'Verification Ref', value: refId },
      ],
      nextSteps: [
        'Track your application status and messages directly from your SpecialSauce.io dashboard.',
        'Want to apply across all employers later? Unlock full ecosystem access anytime for a one-time $5 ($0/mo forever) — your verified ID carries over automatically with no second scan.',
      ],
      ctaPath: '/dashboard',
      ctaLabel: 'View Your Application Dashboard \u2192',
      accent: 'emerald',
      supportTier: 'self_service',
      idempotencyKey: `id-verified/${params.verificationSessionId}`,
    })
  }

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: 'You\u2019re Verified! Your SpecialSauce.io Identity Badge Is Live',
    badge: 'Identity Verified · $0/mo Forever',
    heading: 'Your Verified Professional Badge Is Live',
    introLines: [
      'Congratulations \u2014 your Stripe photo ID + live selfie check succeeded and your Verified Professional account is now live at $0/mo free for life.',
      'Verified employers can now connect with you directly, and you have unlimited access to 40%+ TrueFit\u2122 Protected Applications.',
    ],
    details: [
      { label: 'Account Email', value: params.email },
      { label: 'Verification Status', value: 'Verified via Stripe Photo ID + Live Selfie' },
      { label: 'Ecosystem Access', value: 'Full Ecosystem \u2022 $0/mo Free for Life' },
      { label: 'Privacy Control', value: 'Adjustable anytime in Directory Privacy Controls' },
      { label: 'Verification Ref', value: refId },
    ],
    nextSteps: [
      'Review your profile and resume highlights so TrueFit\u2122 accurately matches you to relevant direct-hire openings.',
      'Adjust your Directory Privacy Controls anytime (Open to Employers or Private Account).',
    ],
    ctaPath: '/dashboard',
    ctaLabel: 'Open Your Professional Dashboard \u2192',
    accent: 'emerald',
    supportTier: 'self_service',
    idempotencyKey: `id-verified/${params.verificationSessionId}`,
  })
}

// ============================================================================
// 4. EMPLOYER WORKSPACE, ACTIVE OPEN ROLE & EXTRA ID CHECK PACK CONFIRMATIONS
// ============================================================================

export async function sendEmployerWorkspaceActivatedEmail(params: {
  email: string
  organizationName: string
  includeActiveRole?: boolean
  stripeSessionId?: string | null
  amountFormatted?: string | null
}): Promise<LifecycleEmailResult> {
  const refId = deterministicRefId('EMP', params.stripeSessionId)
  const planTitle = params.includeActiveRole
    ? 'Employer Workspace ($99/mo) + First Active Open Role (+$149 / 30-day cycle)'
    : 'Employer Workspace ($99/mo \u2022 Unlimited Team Seats)'

  const subject = params.includeActiveRole
    ? 'Employer Workspace ($99/mo) + First Active Open Role (+$149) Activated'
    : 'Employer Workspace ($99/mo \u00b7 Unlimited Team Seats) Activated'

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject,
    badge: 'Employer Workspace Active',
    heading: `${params.organizationName} Is Live on SpecialSauce.io`,
    introLines: [
      `Thank you! Your ${planTitle} subscription is active for ${params.organizationName}.`,
      'Your workspace includes 3-step company, EIN, and Admin ID verification, Unlimited Team Seats at $0/user, branded Careers Portal, Reporting Studio, On-File Archive, and direct 1-on-1 U.S. human support.',
    ],
    details: [
      { label: 'Organization', value: params.organizationName },
      { label: 'Account Email', value: params.email },
      { label: 'Active Plan', value: planTitle },
      ...(params.amountFormatted ? [{ label: 'Initial Payment', value: params.amountFormatted }] : []),
      {
        label: 'Team Seats',
        value: 'Unlimited Team Seats included ($0/user)',
      },
      {
        label: 'Open Role Pricing',
        value: params.includeActiveRole
          ? '1 Active Open Role included (25 Sponsored Stripe photo ID checks); add more anytime for +$149 / 30-day cycle'
          : 'Open active roles anytime for +$149 per 30-day cycle (25 Sponsored Stripe photo ID checks included)',
      },
      { label: 'Confirmation Ref', value: refId },
    ],
    nextSteps: [
      'Complete your Company Profile, Federal EIN, and Admin Stripe photo ID check if not already finished.',
      'Invite hiring managers and team reviewers from your Organization page at $0/user.',
      params.includeActiveRole
        ? 'Publish your Active Open Role to start receiving verified dossiers with 25 included Sponsored ID Checks.'
        : 'Activate your first Open Role (+$149 / 30-day cycle) whenever you are ready to publish a live opening.',
    ],
    ctaPath: '/dashboard/employer/membership',
    ctaLabel: 'Open Employer Workspace \u2192',
    accent: 'emerald',
    supportTier: 'paid_human',
    idempotencyKey: params.stripeSessionId
      ? `checkout-emp-workspace/${params.stripeSessionId}`
      : undefined,
  })
}

export async function sendActiveOpenRoleActivatedEmail(params: {
  email: string
  organizationName: string
  roleTitle?: string | null
  stripeSessionId: string
  amountFormatted?: string | null
}): Promise<LifecycleEmailResult> {
  const refId = deterministicRefId('ROLE', params.stripeSessionId)
  const roleLabel = params.roleTitle
    ? `"${params.roleTitle}" (Live Now)`
    : '1 Active Open Role Credit Ready to Publish'

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: params.roleTitle
      ? `Active Open Role Confirmed: ${params.roleTitle} (+$149 / 30-Day Cycle)`
      : 'Active Open Role Confirmed (+$149 / 30-Day Cycle \u00b7 25 Sponsored ID Checks)',
    badge: 'Active Open Role · 25 ID Checks Included',
    heading: 'Your Active Open Role Is Ready',
    introLines: [
      `Your Active Open Role (+$149 / 30-day active hiring cycle) is confirmed for ${params.organizationName}.`,
      'This role includes 25 Sponsored Stripe photo ID checks for applicants. Auto-renewal stops immediately the moment you close the role — without canceling your $99/mo Employer Workspace.',
    ],
    details: [
      { label: 'Organization', value: params.organizationName },
      { label: 'Role Status', value: roleLabel },
      { label: 'Billing Cycle', value: `${params.amountFormatted || '$149.00 USD'} / 30-day active cycle (auto-stops when role closes)` },
      { label: 'Included ID Checks', value: '25 Sponsored Stripe Photo ID Checks' },
      { label: 'Confirmation Ref', value: refId },
    ],
    nextSteps: [
      'Share your verified Role Application Link or Careers Portal URL with applicants.',
      'Need more than 25 sponsored applicant ID checks? Add a rollover Extra ID Check Pack anytime from your Membership page.',
    ],
    ctaPath: '/dashboard/employer/roles',
    ctaLabel: 'Manage Active Open Roles \u2192',
    accent: 'emerald',
    supportTier: 'paid_human',
    idempotencyKey: `checkout-emp-role/${params.stripeSessionId}`,
  })
}

export async function sendExtraIdCheckPackConfirmedEmail(params: {
  email: string
  organizationName: string
  packLabel: string
  checksAdded: number
  priceFormatted: string
  assignedRoleTitle?: string | null
  stripeSessionId?: string | null
}): Promise<LifecycleEmailResult> {
  const refId = deterministicRefId('CHK', params.stripeSessionId)
  const targetDisplay = params.assignedRoleTitle
    ? `Assigned directly to "${params.assignedRoleTitle}"`
    : 'Added to your Company Rollover Balance (allocate to any active role anytime)'

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: `Extra ID Check Pack Confirmed: +${params.checksAdded} Rollover Checks (${params.priceFormatted})`,
    badge: 'Rollover ID Checks Added',
    heading: `+${params.checksAdded} Extra ID Checks Added to ${params.organizationName}`,
    introLines: [
      `Your purchase of ${params.packLabel} (+${params.checksAdded} Sponsored Stripe photo ID checks for ${params.priceFormatted}) is confirmed.`,
      'Paid rollover checks never expire while your Employer Workspace is active, and any unused paid checks assigned to a role automatically return to your company balance when that role closes.',
    ],
    details: [
      { label: 'Organization', value: params.organizationName },
      { label: 'Pack Purchased', value: `${params.packLabel} (${params.priceFormatted})` },
      { label: 'Delivery Target', value: targetDisplay },
      { label: 'Confirmation Ref', value: refId },
    ],
    ctaPath: '/dashboard/employer/membership',
    ctaLabel: 'View Rollover Balance & Roles \u2192',
    accent: 'emerald',
    supportTier: 'paid_human',
    idempotencyKey: params.stripeSessionId
      ? `checkout-emp-pack/${params.stripeSessionId}`
      : undefined,
  })
}

// ============================================================================
// 5. GIFT VOUCHER & INSTITUTIONAL PARTNER CONFIRMATIONS
// ============================================================================

export async function sendGiftVoucherRedeemedEmail(params: {
  email: string
  userId: string
  voucherCode: string
  instantEcosystemUnlock?: boolean
}): Promise<LifecycleEmailResult> {
  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: '$5 Career Gift Voucher Redeemed — Your Free-for-Life Pass Is Ready',
    badge: '$5 Career Gift Redeemed',
    heading: params.instantEcosystemUnlock
      ? 'Full Ecosystem Access Unlocked via Gift Voucher'
      : 'Your $5 Career Gift Voucher Is Redeemed',
    introLines: params.instantEcosystemUnlock
      ? [
          `Voucher ${params.voucherCode} has been redeemed on your account. Because you already completed Stripe photo ID verification, your Verified Professional badge is now unlocked across the full SpecialSauce.io ecosystem at $0/mo free for life.`,
        ]
      : [
          `Voucher ${params.voucherCode} has been redeemed on your account, covering your one-time $5 Stripe photo ID verification fee.`,
          'Complete your quick government photo ID + live selfie check to activate $0/mo free-for-life ecosystem access.',
        ],
    details: [
      { label: 'Account Email', value: params.email },
      { label: 'Voucher Code', value: params.voucherCode },
      { label: 'Plan Unlocked', value: 'Verified Professional ($0/mo Free for Life)' },
    ],
    ctaPath: params.instantEcosystemUnlock ? '/dashboard' : '/onboarding',
    ctaLabel: params.instantEcosystemUnlock
      ? 'Open Your Professional Dashboard \u2192'
      : 'Complete Photo ID Check \u2192',
    accent: 'sky',
    supportTier: 'self_service',
    idempotencyKey: `gift-redeem/${params.voucherCode}/${params.userId}`,
  })
}

export async function sendInstitutionalBlockReceivedEmail(params: {
  email: string
  organizationName: string
  packageName: string
  amountFormatted: string
  blockId: string
  stripeSessionId: string
}): Promise<LifecycleEmailResult> {
  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: `Partner Seat Block Payment Received — ${params.organizationName}`,
    badge: 'Institutional Partner · Under Review',
    heading: 'Payment Received — Institutional Verification Underway',
    introLines: [
      `Thank you! We received your payment for the ${params.packageName} Partner Seat Block for ${params.organizationName}.`,
      'Our team is completing standard institutional eligibility verification. Once approved, your seat codes and Partner Portal will activate immediately (if ineligible, a 100% automatic refund is issued).',
    ],
    details: [
      { label: 'Organization', value: params.organizationName },
      { label: 'Contact Email', value: params.email },
      { label: 'Package Selected', value: params.packageName },
      { label: 'Amount Paid', value: params.amountFormatted },
      { label: 'Partner Block ID', value: params.blockId },
      { label: 'Status', value: 'Pending Institutional Eligibility Review' },
    ],
    ctaPath: '/dashboard/partner',
    ctaLabel: 'Open Partner Portal \u2192',
    accent: 'amber',
    supportTier: 'paid_human',
    idempotencyKey: `checkout-inst-block/${params.stripeSessionId}`,
  })
}

export async function sendInstitutionalCodeRedeemedEmail(params: {
  email: string
  userId: string
  blockId: string
  sponsorOrgName: string
  kind: 'pro' | 'emp'
  alreadyVerified?: boolean
}): Promise<LifecycleEmailResult> {
  if (params.kind === 'emp') {
    return dispatchBrandedLifecycleEmail({
      to: params.email,
      subject: `Partner Employer Pass Activated via ${params.sponsorOrgName}`,
      badge: 'Partner Employer Pass',
      heading: `Sponsored Employer Pass Applied (${params.sponsorOrgName})`,
      introLines: [
        `Your Partner Employer Pass sponsored by ${params.sponsorOrgName} has been applied to your organization on SpecialSauce.io.`,
        'Complete your corporate domain, Federal EIN, and Admin Stripe photo ID check to publish your launch role with sponsored applicant ID checks.',
      ],
      details: [
        { label: 'Work Email', value: params.email },
        { label: 'Sponsoring Partner', value: params.sponsorOrgName },
        { label: 'Partner Block ID', value: params.blockId },
      ],
      ctaPath: '/dashboard',
      ctaLabel: 'Open Employer Dashboard \u2192',
      accent: 'emerald',
      supportTier: 'paid_human',
      idempotencyKey: `inst-redeem-emp/${params.blockId}/${params.userId}`,
    })
  }

  return dispatchBrandedLifecycleEmail({
    to: params.email,
    subject: `Sponsored Professional Access Confirmed via ${params.sponsorOrgName}`,
    badge: 'Partner Sponsored Access',
    heading: `Sponsored Access Applied (${params.sponsorOrgName})`,
    introLines: [
      `Your sponsored Professional seat from ${params.sponsorOrgName} is active on your SpecialSauce.io account with $0 personal card required.`,
      params.alreadyVerified
        ? 'Your Verified Professional badge is already active — head to your dashboard to start applying directly to verified employers.'
        : 'Complete your quick Stripe photo ID + live selfie check to activate your Verified Professional badge.',
    ],
    details: [
      { label: 'Account Email', value: params.email },
      { label: 'Sponsoring Partner', value: params.sponsorOrgName },
      { label: 'Partner Block ID', value: params.blockId },
    ],
    ctaPath: params.alreadyVerified ? '/dashboard' : '/onboarding',
    ctaLabel: params.alreadyVerified
      ? 'Open Your Professional Dashboard \u2192'
      : 'Complete Photo ID Check \u2192',
    accent: 'sky',
    supportTier: 'self_service',
    idempotencyKey: `inst-redeem-pro/${params.blockId}/${params.userId}`,
  })
}
