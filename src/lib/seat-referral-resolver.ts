import {
  deriveSeatReferralCode,
  sanitizeReferralSeatCode,
} from '@/lib/ats-channel-attribution'
import { parseCompanyPortalConfig } from '@/lib/employer-ats'
import {
  parseStoredSeatsFromOrgDescription,
  sanitizeSeatDisplayName,
} from '@/lib/employer-rbac'

export interface ResolvedSeatReferrer {
  seatCode: string
  userId: string | null
  displayName: string
}

/**
 * Resolves a `?ref=r_...` referral code strictly against the target organization's
 * team seats roster (`organization_members`, `[SEATS:...]`, and `[PORTAL_CFG:...]`).
 * Returns null if the code is invalid or does not belong to `organizationId`.
 */
export async function resolveOrgSeatReferralCode(params: {
  adminDb: any
  organizationId: string
  orgDescription?: string | null
  rawRefCode?: string | null
}): Promise<ResolvedSeatReferrer | null> {
  const cleanCode = sanitizeReferralSeatCode(params.rawRefCode)
  const orgId = String(params.organizationId || '').trim()
  if (!cleanCode || !orgId) return null

  const portalCfg = parseCompanyPortalConfig({
    id: orgId,
    description: params.orgDescription || '',
  })
  const storedSeats = parseStoredSeatsFromOrgDescription(params.orgDescription)

  // Map normalized email -> candidate seat metadata
  const candidatesByEmail = new Map<
    string,
    { userId: string | null; displayName: string | null }
  >()

  for (const s of storedSeats) {
    const email = String(s.email || '').trim().toLowerCase()
    if (!email) continue
    const explicitName =
      sanitizeSeatDisplayName(portalCfg.seatSettings?.[email]?.name) ||
      sanitizeSeatDisplayName(s.name) ||
      null
    candidatesByEmail.set(email, {
      userId: s.id && !String(s.id).startsWith('seat_') ? String(s.id) : null,
      displayName: explicitName,
    })
  }

  for (const [rawEmail, cfg] of Object.entries(portalCfg.seatSettings || {})) {
    const email = String(rawEmail || '').trim().toLowerCase()
    if (!email) continue
    const prev = candidatesByEmail.get(email)
    const explicitName = sanitizeSeatDisplayName(cfg?.name) || prev?.displayName || null
    candidatesByEmail.set(email, {
      userId: prev?.userId || null,
      displayName: explicitName,
    })
  }

  // Hydrate active organization_members from DB
  const memberUserIds: string[] = []
  try {
    const { data: memRows } = await params.adminDb
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', orgId)
    for (const row of memRows || []) {
      const uid = String(row?.user_id || '').trim()
      if (uid && !memberUserIds.includes(uid)) memberUserIds.push(uid)
    }

    if (memberUserIds.length > 0) {
      const { data: profRows } = await params.adminDb
        .from('profiles')
        .select('id, full_name')
        .in('id', memberUserIds)
      const profNameByUid = new Map<string, string>()
      for (const p of profRows || []) {
        const cleanName = sanitizeSeatDisplayName(p?.full_name)
        if (cleanName) profNameByUid.set(String(p.id), cleanName)
      }

      if (params.adminDb?.auth?.admin?.getUserById) {
        await Promise.all(
          memberUserIds.slice(0, 60).map(async (uid) => {
            try {
              const { data } = await params.adminDb.auth.admin.getUserById(uid)
              const email = String(data?.user?.email || '').trim().toLowerCase()
              const fallbackName =
                profNameByUid.get(uid) ||
                sanitizeSeatDisplayName(data?.user?.user_metadata?.full_name) ||
                null
              if (email) {
                const prev = candidatesByEmail.get(email)
                candidatesByEmail.set(email, {
                  userId: uid,
                  displayName: prev?.displayName || fallbackName,
                })
              } else {
                // Match by userId fallback if no email present
                const uidCode = deriveSeatReferralCode({ organizationId: orgId, userId: uid })
                if (uidCode === cleanCode) {
                  candidatesByEmail.set(`__uid__:${uid}`, {
                    userId: uid,
                    displayName: fallbackName || 'Team Member',
                  })
                }
              }
            } catch {}
          })
        )
      }
    }
  } catch {}

  for (const [emailKey, info] of candidatesByEmail.entries()) {
    const isUidPlaceholder = emailKey.startsWith('__uid__:')
    const derived = isUidPlaceholder
      ? deriveSeatReferralCode({ organizationId: orgId, userId: info.userId })
      : deriveSeatReferralCode({ organizationId: orgId, email: emailKey, userId: info.userId })
    if (derived === cleanCode) {
      const displayName =
        info.displayName ||
        (!isUidPlaceholder ? emailKey.split('@')[0] : null) ||
        'Team Member'
      return {
        seatCode: cleanCode,
        userId: info.userId,
        displayName,
      }
    }
  }

  return null
}
