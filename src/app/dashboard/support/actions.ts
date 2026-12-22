'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import {
  getOpsServiceClient,
  getUserOpsTickets,
  appendUserTicketReply,
  pushToOpsControlPlane,
  submitSupportTicketCsat,
  type UserVisibleTicket,
} from '@/lib/ops-bridge'
import {
  isActivePaidEmployerOrg,
  isPaidEmployerWorkspaceTier,
} from '@/lib/employer-billing'
import {
  getEmployerRoleMeta,
  resolveEffectiveEmployerRole,
} from '@/lib/employer-rbac'
import {
  resolveCandidateTierInfo,
  resolveEmployerTierInfo,
} from '@/app/dashboard/actions'

export async function fetchMySupportTicketsAction(): Promise<{
  tickets: UserVisibleTicket[]
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { tickets: [], error: 'Not authenticated' }
  }

  const tickets = await getUserOpsTickets(user.id, user.email)
  return { tickets }
}

export async function replyToSupportTicketAction(
  ticketId: string,
  replyText: string
): Promise<{
  ok: boolean
  error?: string
  tickets?: UserVisibleTicket[]
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to reply to a ticket.' }
  }

  const cleanText = (replyText || '').trim()
  if (!cleanText) {
    return { ok: false, error: 'Please enter a reply message.' }
  }

  // Tab 5 Guard: Enforce active paid subscription before allowing 2-way replies / reopens
  const dbReader = getOpsServiceClient() || supabase
  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    dbReader
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
  ])

  let hasActivePaidSupport = false
  if (profile?.role === 'employer' || member?.organization_id) {
    if (member?.organization_id) {
      const { data: org } = await dbReader
        .from('organizations')
        .select('*')
        .eq('id', member.organization_id)
        .maybeSingle()
      if (org) {
        const tInfo = await resolveEmployerTierInfo(org)
        hasActivePaidSupport =
          isPaidEmployerWorkspaceTier(tInfo.tier) ||
          isActivePaidEmployerOrg(org) ||
          tInfo.paidRoleCycleCredits > 0
      }
    }
  } else {
    const cInfo = await resolveCandidateTierInfo(user.id)
    hasActivePaidSupport =
      cInfo.tier === 'professional' ||
      cInfo.tier === 'prestige' ||
      cInfo.tier === 'pro'
  }

  if (!hasActivePaidSupport) {
    return {
      ok: false,
      error:
        '2-way support ticket replies require an active paid monthly plan. Please use the Verification or Billing Blocker form if you are blocked on account access or checkout.',
    }
  }

  const res = await appendUserTicketReply({
    ticketId,
    userId: user.id,
    userEmail: user.email || '',
    replyText: cleanText,
  })

  if (!res.ok) {
    return { ok: false, error: res.error || 'Could not post reply.' }
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  if (resendKey && user.email) {
    const mainAppUrl = (
      process.env.NEXT_PUBLIC_SITE_URL || 'https://specialsauce.io'
    ).replace(/\/+$/, '')
    const publicLogoUrl = `${mainAppUrl}/logo.png`
    const escapeHtml = (val: string) =>
      val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
    const safeTicketId = String(ticketId || '').replace(/[\r\n]+/g, '').trim()
    const escapedTicketId = escapeHtml(safeTicketId)
    const encodedTicketId = encodeURIComponent(safeTicketId)
    const escapedCleanText = escapeHtml(cleanText)

    const customerHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; padding: 32px 28px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
        <div style="margin-bottom: 24px; padding-bottom: 20px; border-bottom: 1px solid #f1f5f9;">
          <img src="${publicLogoUrl}" alt="Special Sauce" style="height: 52px; width: auto; display: block; margin-bottom: 14px;" />
          <div>
            <span style="display: inline-block; padding: 4px 10px; background-color: #0f172a; color: #f8fafc; border-radius: 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; margin-right: 8px;">
              SPECIAL SAUCE™ SUPPORT CENTER
            </span>
            <span style="display: inline-block; padding: 4px 10px; background-color: #eef2ff; color: #4338ca; border-radius: 6px; font-size: 12px; font-weight: 700; font-family: monospace;">
              Ref: ${escapedTicketId}
            </span>
          </div>
        </div>
        <h2 style="color: #0f172a; font-size: 19px; font-weight: 800; margin: 0 0 10px 0;">
          We received your update on ticket ${escapedTicketId}
        </h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 14px 0;">
          Your note has been added to your support ticket thread and our team has been notified. Here is a copy of what you submitted:
        </p>
        <div style="padding: 16px; background-color: #f8fafc; border-left: 4px solid #4f46e5; border-radius: 8px; color: #1e293b; font-size: 14px; line-height: 1.6; margin: 16px 0; white-space: pre-wrap;">${escapedCleanText}</div>
        <p style="color: #64748b; font-size: 13px; line-height: 1.6; margin: 16px 0 0 0;">
          You can view the live status of your ticket anytime in your dashboard Support Center, or reply directly to this email (keeping <strong>[${escapedTicketId}]</strong> in the subject line).
        </p>
        <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #f1f5f9;">
          <a href="${mainAppUrl}/dashboard/support?tab=ticket&ticket=${encodedTicketId}" style="display: inline-block; padding: 12px 20px; background-color: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; border-radius: 10px;">
            View Ticket in Support Center →
          </a>
        </div>
      </div>
    `

    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: user.email.toLowerCase().endsWith('@specialsauce.io') ? 'Special Sauce System <ops-alerts@specialsauce.io>' : 'Special Sauce Support <support@specialsauce.io>',
          to: [user.email],
          reply_to: 'support@specialsauce.io',
          subject: `[${safeTicketId}] Update Confirmation: Your reply has been posted`,
          html: customerHtml,
          text: `We received your update on ticket ${safeTicketId}:\n\n${cleanText}`,
        }),
      })
    } catch {}
  }

  revalidatePath('/dashboard/support')
  const tickets = await getUserOpsTickets(user.id, user.email)
  return { ok: true, tickets }
}

export async function submitTicketCsatAction(
  ticketId: string,
  rating: number,
  comment: string
): Promise<{
  ok: boolean
  error?: string
  tickets?: UserVisibleTicket[]
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to rate a ticket.' }
  }

  const res = await submitSupportTicketCsat({
    ticketId,
    userId: user.id,
    userEmail: user.email || '',
    rating,
    comment,
  })

  if (!res.ok) {
    return { ok: false, error: res.error || 'Could not save feedback rating.' }
  }

  revalidatePath('/dashboard/support')
  const tickets = await getUserOpsTickets(user.id, user.email)
  return { ok: true, tickets }
}

const ACCOUNT_BLOCKER_TYPE_MAP: Record<
  string,
  { label: string; platformArea: string }
> = {
  government_id_check: {
    label: 'Government ID Check (Stripe Identity)',
    platformArea: 'Stripe Identity Verification (Professional)',
  },
  business_domain_ein: {
    label: 'Business Domain or EIN Verification',
    platformArea: 'Corporate Domain / DNS Verification (Employer)',
  },
  plan_upgrade_checkout: {
    label: 'Plan Upgrade or Checkout Issue',
    platformArea: 'Billing, Subscriptions & Credits',
  },
  resume_upload_application: {
    label: 'Resume Upload or Application Blocker',
    platformArea: '2-Stage Resume & Contact Vault',
  },
}

export async function submitAccountBlockerReportAction(input: {
  blockerType: string
  summary: string
  errorDetail?: string
  deflectionAcknowledged: boolean
}): Promise<{
  ok: boolean
  ticketId?: string
  error?: string
}> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: 'You must be signed in to report an account or checkout blocker.' }
  }

  const blockerKey = String(input.blockerType || '').trim()
  const blockerMeta = ACCOUNT_BLOCKER_TYPE_MAP[blockerKey]
  if (!blockerMeta) {
    return { ok: false, error: 'Please select the blocker category that matches your issue.' }
  }

  if (!input.deflectionAcknowledged) {
    return {
      ok: false,
      error: 'Please review the troubleshooting steps above and confirm you are still blocked before submitting.',
    }
  }

  const summary = String(input.summary || '').trim().slice(0, 140)
  const errorDetail = String(input.errorDetail || '').trim().slice(0, 1200)
  if (summary.length < 6) {
    return {
      ok: false,
      error: 'Please enter a short summary of what is blocking you (at least 6 characters).',
    }
  }

  const dbReader = getOpsServiceClient() || supabase
  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    dbReader
      .from('organization_members')
      .select('organization_id, role')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
  ])

  let accountTierLabel = 'Professional • EXPLORER ($0/mo)'
  let orgContext = ''
  let orgIdForOps = ''
  let orgNameForOps = ''
  let seatRoleLabel = ''

  if (profile?.role === 'employer' || member?.organization_id) {
    if (member?.organization_id) {
      const { data: org } = await dbReader
        .from('organizations')
        .select('*')
        .eq('id', member.organization_id)
        .maybeSingle()
      if (org) {
        const tInfo = await resolveEmployerTierInfo(org)
        const atsRole = resolveEffectiveEmployerRole({
          memberRole: (member as any)?.role,
          userEmail: user.email,
          orgDescription: org.description,
        })
        seatRoleLabel = getEmployerRoleMeta(atsRole).label
        orgIdForOps = String(org.id)
        orgNameForOps = String(org.name || org.domain || 'Employer Workspace').trim()
        const isPaidOrg =
          isPaidEmployerWorkspaceTier(tInfo.tier) || isActivePaidEmployerOrg(org)
        accountTierLabel = isPaidOrg
          ? `Employer • ${tInfo.tier.toUpperCase()} (${seatRoleLabel})`
          : `Employer • PRACTICE MODE ($0/mo · ${seatRoleLabel})`
        orgContext = `${orgNameForOps} (Org ID: ${orgIdForOps}${org.domain ? ` | ${org.domain}` : ''}) | Seat Role: ${seatRoleLabel}`
      }
    } else {
      accountTierLabel = 'Employer • PRACTICE MODE ($0/mo)'
    }
  } else {
    const cInfo = await resolveCandidateTierInfo(user.id)
    accountTierLabel = `Professional • ${String(cInfo.tier || 'explorer').toUpperCase()} ($0/mo)`
  }

  const ticketId = `TKT-${Date.now().toString().slice(-6)}`
  const reporterName = String(profile?.full_name || profile?.name || user.email?.split('@')[0] || 'Account Member').trim()
  const reporterEmail = String(profile?.contact_email || profile?.email || user.email || '').trim().toLowerCase()
  const subjectTag = `[Account Blocker — ${blockerMeta.label}] ${summary}`

  const descriptionLines = [
    `Blocker Type: ${blockerMeta.label}`,
    `Account Tier: ${accountTierLabel}`,
    `Account ID: ${user.id}`,
    orgContext ? `Workspace Context: ${orgContext}` : '',
    `Self-Help Deflection Confirmed: Yes`,
    '',
    '--- SUMMARY ---',
    summary,
    errorDetail ? '' : '',
    errorDetail ? '--- ERROR MESSAGE / STEP ---' : '',
    errorDetail || '',
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))

  await pushToOpsControlPlane({
    event_type: 'work_item',
    id: ticketId,
    work_item_type: 'Support_Ticket',
    state: 'open',
    status: 'new',
    priority: 'P1_High',
    owned_by: 'Unassigned',
    subject: subjectTag,
    category: 'Account / Checkout Blocker',
    platform_area: blockerMeta.platformArea,
    root_cause: 'Account / Access Assistance',
    related_ref_id: '',
    account_tier: accountTierLabel,
    description: descriptionLines.join('\n'),
    reporter_user_id: user.id,
    reporter_name: reporterName,
    reporter_email: reporterEmail || 'unknown@user',
    reporter_role: seatRoleLabel
      ? `EMPLOYER (${seatRoleLabel.toUpperCase()})`
      : String(profile?.role || 'professional').toUpperCase(),
    organization_context: orgContext,
    organization_id: orgIdForOps || undefined,
    organization_name: orgNameForOps || undefined,
    seat_role: seatRoleLabel || undefined,
    page_url: '/dashboard/support',
    attachments: [],
  })

  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  if (resendKey) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Special Sauce System <ops-alerts@specialsauce.io>',
          to: ['support@specialsauce.io'],
          reply_to: 'support@specialsauce.io',
          subject: `[${ticketId}] ${subjectTag}`,
          text: [
            `Ticket ID: ${ticketId}`,
            `Reporter: ${reporterName} (${reporterEmail || 'unknown'})`,
            `Account ID: ${user.id}`,
            `Account Tier: ${accountTierLabel}`,
            orgContext ? `Workspace: ${orgContext}` : '',
            `Blocker Type: ${blockerMeta.label}`,
            '',
            summary,
            errorDetail ? `\nError / Step Detail:\n${errorDetail}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        }),
      })
    } catch {}
  }

  revalidatePath('/dashboard/support')
  return { ok: true, ticketId }
}
