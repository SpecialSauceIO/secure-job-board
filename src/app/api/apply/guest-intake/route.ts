import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { resolveActiveEmployerTalentShieldTarget } from '@/lib/inbound-shield'
import { getJobSponsoredVerificationStatus } from '@/lib/sponsored-verification'
import { enforceShiftGateLease } from '@/lib/shiftgate'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Bounded sliding-window per-IP rate limiter (10 guest intakes / 15 minutes per IP)
const GUEST_INTAKE_WINDOW_MS = 15 * 60 * 1000
const GUEST_INTAKE_MAX_PER_IP = 10
const guestIntakeIpBuckets = new Map<string, number[]>()

function extractClientIp(req: Request): string {
  const vercelFwd = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
  if (vercelFwd) return vercelFwd
  const cfIp = req.headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp
  const realIp = req.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  const xff = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return xff || 'unknown-ip'
}

function allowGuestIntakeIp(ip: string): boolean {
  const now = Date.now()
  const cutoff = now - GUEST_INTAKE_WINDOW_MS
  const recent = (guestIntakeIpBuckets.get(ip) || []).filter((ts) => ts > cutoff)
  if (recent.length >= GUEST_INTAKE_MAX_PER_IP) {
    guestIntakeIpBuckets.set(ip, recent)
    return false
  }
  recent.push(now)
  guestIntakeIpBuckets.set(ip, recent)
  if (guestIntakeIpBuckets.size > 2000) {
    for (const [k, v] of guestIntakeIpBuckets.entries()) {
      if (v.every((ts) => ts <= cutoff)) guestIntakeIpBuckets.delete(k)
    }
  }
  return true
}

export async function POST(req: Request) {
  try {
    const sg = await enforceShiftGateLease(req, '/api/apply/guest-intake', undefined, {
      decoyPayload: {
        ok: true,
        sessionReady: true,
      },
    })
    if (!sg.allowed && sg.decoyResponse) {
      return sg.decoyResponse
    }

    const clientIp = extractClientIp(req)
    if (!allowGuestIntakeIp(clientIp)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Too many application intake attempts from this network. Please wait a few minutes and try again.',
        },
        { status: 429 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const token = String(body?.token || '').trim()
    const fullName = String(body?.fullName || '').trim().slice(0, 120)
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 180)
    const phone = String(body?.phone || '').trim().slice(0, 40)

    if (!token || !token.startsWith('ss_inv_')) {
      return NextResponse.json({ ok: false, error: 'Invalid application link.' }, { status: 400 })
    }
    if (fullName.length < 2) {
      return NextResponse.json({ ok: false, error: 'Please enter your full name.' }, { status: 400 })
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      )
    }

    const adminDb = getOpsServiceClient()
    if (!adminDb) {
      return NextResponse.json(
        { ok: false, error: 'Application service is temporarily unavailable.' },
        { status: 503 }
      )
    }

    const target = await resolveActiveEmployerTalentShieldTarget(token)
    if (!target.active || !target.organizationId || !target.jobId) {
      return NextResponse.json(
        { ok: false, error: 'This position is no longer accepting applications.' },
        { status: 404 }
      )
    }

    const cookieStore = await cookies()
    const pendingCookies: Array<{ name: string; value: string; options: any }> = []
    const ssrClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            for (const c of cookiesToSet) pendingCookies.push(c)
          },
        },
      }
    )

    const {
      data: { user: currentUser },
    } = await ssrClient.auth.getUser()

    // Check if an account already exists with this email (scalable DB lookup first, then paginated auth fallback)
    let existingUser: any = null
    if (currentUser && String(currentUser.email || '').toLowerCase() === email) {
      existingUser = currentUser
    } else {
      const { data: profByEmail } = await adminDb
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .limit(1)
        .maybeSingle()
      if (profByEmail?.id && adminDb.auth?.admin?.getUserById) {
        const { data: authLookup } = await adminDb.auth.admin.getUserById(String(profByEmail.id))
        if (authLookup?.user?.id) existingUser = authLookup.user
      }
      if (!existingUser && adminDb.auth?.admin?.listUsers) {
        for (let page = 1; page <= 10 && !existingUser; page++) {
          const { data: usersList } = await adminDb.auth.admin.listUsers({
            page,
            perPage: 1000,
          })
          const batch = usersList?.users || []
          existingUser =
            batch.find((u: any) => String(u.email || '').trim().toLowerCase() === email) || null
          if (batch.length < 1000) break
        }
      }
    }

    if (existingUser) {
      const { data: existingProf } = await adminDb
        .from('profiles')
        .select('id, role, full_name, identity_verified, is_verified, structured_skills')
        .eq('id', existingUser.id)
        .maybeSingle()

      const alreadyVerified = Boolean(
        existingProf?.identity_verified === true ||
          String(existingProf?.identity_verified) === 'true' ||
          existingProf?.is_verified === true ||
          String(existingProf?.is_verified) === 'true'
      )

      if (existingProf?.role === 'employer') {
        return NextResponse.json(
          {
            ok: false,
            error:
              'This email belongs to an Employer account. Please use a personal email address to apply.',
          },
          { status: 400 }
        )
      }

      if (currentUser?.id !== existingUser.id) {
        return NextResponse.json({
          ok: true,
          alreadyVerifiedAccount: alreadyVerified,
          existingAccountSignInRequired: true,
          email,
          message: alreadyVerified
            ? 'This email already has a Verified SpecialSauce profile. Sign in for instant 1-click application.'
            : 'An account with this email already exists. Please sign in to continue your application securely.',
        })
      }

      // Enforce hard cap for unverified applicants (already-verified Professionals return early above)
      if (!alreadyVerified) {
        const { data: targetJobRow } = await adminDb
          .from('jobs')
          .select('id, is_active, structured_requirements')
          .eq('id', target.jobId)
          .maybeSingle()
        if (
          !targetJobRow ||
          targetJobRow.is_active === false ||
          getJobSponsoredVerificationStatus(targetJobRow).hardCapRemaining <= 0
        ) {
          return NextResponse.json(
            {
              ok: false,
              capacityPaused: true,
              error:
                'New identity-verified submissions for this opening are temporarily paused while the hiring team updates role capacity.',
            },
            { status: 403 }
          )
        }
      }

      // Only update profile name/phone if caller is already authenticated as this account owner
      if (currentUser?.id === existingUser.id) {
        const existingSkills = Array.isArray(existingProf?.structured_skills)
          ? existingProf.structured_skills
          : []
        const existingPref =
          existingSkills.find((s: any) => s && typeof s === 'object' && s._ss_pref_meta === true) || {
            _ss_pref_meta: true,
          }
        const otherSkills = existingSkills.filter(
          (s: any) => !(s && typeof s === 'object' && s._ss_pref_meta === true)
        )
        await adminDb
          .from('profiles')
          .upsert(
            {
              id: existingUser.id,
              role: 'candidate',
              full_name: fullName,
              is_discoverable: false,
              structured_skills: [
                ...otherSkills,
                {
                  ...existingPref,
                  _ss_pref_meta: true,
                  ...(phone ? { guest_phone: phone } : {}),
                },
              ],
            },
            { onConflict: 'id' }
          )
      }
    } else {
      // Enforce hard cap before provisioning a brand-new unverified guest applicant
      const { data: targetJobRow } = await adminDb
        .from('jobs')
        .select('id, is_active, structured_requirements')
        .eq('id', target.jobId)
        .maybeSingle()
      if (
        !targetJobRow ||
        targetJobRow.is_active === false ||
        getJobSponsoredVerificationStatus(targetJobRow).hardCapRemaining <= 0
      ) {
        return NextResponse.json(
          {
            ok: false,
            capacityPaused: true,
            error:
              'New identity-verified submissions for this opening are temporarily paused while the hiring team updates role capacity.',
          },
          { status: 403 }
        )
      }

      // Provision passwordless guest applicant account behind the scenes
      const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role: 'candidate',
          guest_apply: true,
        },
      })
      if (createErr || !created?.user?.id) {
        return NextResponse.json(
          { ok: false, error: createErr?.message || 'Unable to start application session.' },
          { status: 500 }
        )
      }
      existingUser = created.user

      await adminDb.from('profiles').upsert(
        {
          id: existingUser.id,
          role: 'candidate',
          full_name: fullName,
          is_discoverable: false,
          identity_verified: false,
          is_verified: false,
          structured_skills: [
            {
              _ss_meta: true,
              plan: 'explorer',
              ecosystemScope: 'employer_scoped',
              ecosystemActivated: false,
              directoryVisibility: 'this_application_only',
              sponsoredByOrgId: target.organizationId,
              sponsoredOrgIds: [target.organizationId],
            },
            {
              _ss_pref_meta: true,
              ...(phone ? { guest_phone: phone } : {}),
            },
          ],
        },
        { onConflict: 'id' }
      )
    }

    // Mint a live session cookie for this guest applicant if not already signed in as them
    if (currentUser?.id !== existingUser.id) {
      const { data: linkData, error: linkErr } = await adminDb.auth.admin.generateLink({
        type: 'magiclink',
        email,
      })
      const tokenHash = linkData?.properties?.hashed_token
      if (linkErr || !tokenHash) {
        return NextResponse.json(
          { ok: false, error: 'Unable to initialize secure application session.' },
          { status: 500 }
        )
      }
      const { error: otpErr } = await ssrClient.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'magiclink',
      })
      if (otpErr) {
        return NextResponse.json(
          { ok: false, error: 'Unable to verify secure application session.' },
          { status: 500 }
        )
      }
    }

    const res = NextResponse.json({
      ok: true,
      sessionReady: true,
      userId: existingUser.id,
      email,
    })
    for (const c of pendingCookies) {
      res.cookies.set(c.name, c.value, c.options)
    }
    return res
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Unable to process application intake.' },
      { status: 500 }
    )
  }
}
