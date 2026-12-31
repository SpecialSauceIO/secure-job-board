'use server'
import crypto from 'crypto'
import { cookies, headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import { checkSignupAbuseAndVelocity, recordHandshakeTelemetry } from '@/lib/security-telemetry'
import { resolveQaBypassForEmail } from '@/lib/ops-bridge'
import { validateEmployerWorkEmailServer } from '@/lib/server/employer-domain-gate'
import { claimInvitedOrganizationSeatIfAny } from '@/app/dashboard/actions'
import { BRIDGE_RETURN_COOKIE, sanitizeBridgeReturnPath, sanitizePartnerReturnPath } from '@/lib/trusted-origin'
import { enforceShiftGateLease } from '@/lib/shiftgate'
import { sendEmployerWelcomeEmail, sendProfessionalWelcomeEmail } from '@/lib/lifecycle-emails'
const SIGNUP_OTP_COOKIE = 'ss_signup_otp_challenge'
function cleanEnvKey(k?: string | null): string { return k ? k.trim().replace(/^["\x27]+|["\x27]+$/g, '').trim() : '' }
function getEncKey(): Buffer { const s = cleanEnvKey(process.env.SUPABASE_SERVICE_ROLE_KEY) || cleanEnvKey(process.env.STRIPE_SECRET_KEY) || cleanEnvKey(process.env.RESEND_API_KEY); if (!s) throw new Error('Missing server signup encryption secret.'); return crypto.createHash('sha256').update(s).digest() }
function encJson(obj: object): string { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', getEncKey(), iv); const e = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]).toString('base64url') }
function decJson<T>(tok?: string | null): T | null { if (!tok) return null; try { const b = Buffer.from(tok, 'base64url'); const d = crypto.createDecipheriv('aes-256-gcm', getEncKey(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); const p = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); return p?.exp && Date.now() > p.exp ? null : (p as T) } catch { return null } }
function maskEmail(e: string): string { const [l, d] = e.split('@'); if (!l || !d) return e; return (l.length <= 2 ? l[0] + '***' : l[0] + '***' + l[l.length - 1]) + '@' + d }

export async function persistBridgeReturnCookie(rawPath: string): Promise<{ saved: boolean; path: string | null }> {
  const safePath = sanitizeBridgeReturnPath(rawPath)
  if (!safePath) return { saved: false, path: null }
  const cs = await cookies()
  cs.set(BRIDGE_RETURN_COOKIE, safePath, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24,
    sameSite: 'lax',
  })
  return { saved: true, path: safePath }
}

export async function getPendingBridgeReturnPath(): Promise<string | null> {
  const cs = await cookies()
  return sanitizeBridgeReturnPath(cs.get(BRIDGE_RETURN_COOKIE)?.value)
}

export async function clearBridgeReturnCookie(): Promise<void> {
  const cs = await cookies()
  cs.delete(BRIDGE_RETURN_COOKIE)
}

export async function requestAccountSignupOtp(emailInput: string, passwordInput: string, roleInput: string, selectedPlanInput?: string, nextPathInput?: string, shiftgateToken?: string) {
  const email = (emailInput || '').trim().toLowerCase(); const password = passwordInput || ''; const role = roleInput === 'employer' ? 'employer' : 'candidate'; const selectedPlan = (selectedPlanInput || '').trim().toLowerCase()
  const sg = await enforceShiftGateLease(
    await headers(),
    role === 'employer' ? '/signup/employer' : '/signup/professional',
    shiftgateToken
  )
  if (!sg.allowed) {
    return {
      success: true,
      maskedEmail: maskEmail(email),
      routedToFallback: false,
      existingAccountSignIn: false,
    }
  }
  const cs = await cookies()
  const bridgeNextPath = sanitizeBridgeReturnPath(nextPathInput) || sanitizeBridgeReturnPath(cs.get(BRIDGE_RETURN_COOKIE)?.value) || ''
  const partnerNextPath = sanitizePartnerReturnPath(nextPathInput) || ''
  const persistedNextPath = partnerNextPath || bridgeNextPath
  if (bridgeNextPath) {
    cs.set(BRIDGE_RETURN_COOKIE, bridgeNextPath, { httpOnly: true, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24, sameSite: 'lax' })
  }
  if (!email || !password) return { success: false, error: 'Please enter both your email address and password.' }
  if (password.length < 6) return { success: false, error: 'Password must be at least 6 characters.' }
  if (role === 'employer') {
    const domainCheck = await validateEmployerWorkEmailServer(email)
    if (!domainCheck.allowed) {
      return {
        success: false,
        error:
          domainCheck.error ||
          'Please use your company work email address (you@yourcompany.com). Personal webmail, residential ISP, and disposable email domains are not accepted.',
      }
    }
  }
  const hdrs = await headers()
  const rawFwd = hdrs.get('x-forwarded-for') || ''
  const ipAddress = (rawFwd.split(',')[0] || hdrs.get('cf-connecting-ip') || hdrs.get('x-real-ip') || '').trim()
  const guard = await checkSignupAbuseAndVelocity({ email, role, ipAddress }); if (!guard.allowed) return { success: false, error: guard.error || 'Signup restricted.' }
  const sbUrl = cleanEnvKey(process.env.NEXT_PUBLIC_SUPABASE_URL); const sbAnon = cleanEnvKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY); const srvKey = cleanEnvKey(process.env.SUPABASE_SERVICE_ROLE_KEY)
  let existingAccountSignIn = false
  if (sbUrl && sbAnon) {
    const sl = createSupabaseAdminClient(sbUrl, sbAnon, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: ex } = await sl.auth.signInWithPassword({ email, password })
    if (ex?.user) { existingAccountSignIn = true } else if (srvKey) {
      const adm = createSupabaseAdminClient(sbUrl, srvKey, { auth: { persistSession: false, autoRefreshToken: false } })
      const { data: ul } = await adm.auth.admin.listUsers({ page: 1, perPage: 200 })
      if (ul?.users?.some((u) => (u.email || '').trim().toLowerCase() === email)) return { success: false, error: 'An account with this email already exists with a different password. Please click Sign in below or reset your password on the Sign In page.' }
    }
  }
  if (existingAccountSignIn) {
    const qaBypass = await resolveQaBypassForEmail(email)
    if (qaBypass.matched && qaBypass.skipLoginOtp) {
      const maxAge = 12 * 60 * 60
      cs.set(
        'ss_session_policy',
        JSON.stringify({ remember: false, exp: Date.now() + maxAge * 1000 }),
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          maxAge,
          sameSite: 'lax',
        }
      )
      const supabase = await createClient()
      const { error: sessErr } = await supabase.auth.signInWithPassword({ email, password })
      if (sessErr) {
        return { success: false, error: sessErr.message || 'Could not establish session.' }
      }
      await recordHandshakeTelemetry({
        handshakeId: 'auth_and_profiles_rls',
        label: 'QA Bypass Post-Password Signup/Sign-In',
        platformArea: 'Onboarding & Authentication',
        ok: true,
      })
      revalidatePath('/', 'layout')
      const allowedPlans =
        role === 'employer'
          ? ['employer_base', 'employer_base_plus_role', 'practice_mode']
          : ['explorer', 'professional', 'prestige']
      const safePlan = allowedPlans.includes(selectedPlan) ? selectedPlan : ''
      const redirectTo =
        partnerNextPath ||
        bridgeNextPath ||
        (role === 'employer'
          ? safePlan === 'employer_base' || safePlan === 'employer_base_plus_role'
            ? '/dashboard/employer/membership'
            : '/dashboard'
          : safePlan
          ? `/onboarding?plan=${encodeURIComponent(safePlan)}`
          : '/onboarding')
      return {
        success: true,
        bypassedOtp: true,
        redirectTo,
        maskedEmail: maskEmail(email),
        routedToFallback: false,
        existingAccountSignIn: true,
      }
    }
  }
  const otpCode = String(crypto.randomInt(100000, 999999)); const otpHash = crypto.createHmac('sha256', getEncKey()).update(email + ':' + otpCode).digest('hex')
  const token = encJson({ email, password, role, selectedPlan, nextPath: persistedNextPath, existingAccountSignIn, otpHash, attempts: 0, exp: Date.now() + 300000 })
  const resendKey = cleanEnvKey(process.env.RESEND_API_KEY); const fb = cleanEnvKey(process.env.RESEND_TEST_TO_EMAIL); const fromAddr = cleanEnvKey(process.env.RESEND_AUTH_FROM_EMAIL) || 'Special Sauce Security <no-reply@specialsauce.io>'
  if (!resendKey) return { success: false, error: 'RESEND_API_KEY is missing in environment variables.' }
  const isTest = email.endsWith('@test.com') || email.endsWith('@example.com') || email.endsWith('.demo@specialsauce.io')
  const recip = isTest && fb ? fb : email; let routedToFallback = recip !== email
  const html = (note?: string) => '<div style="font-family:sans-serif;max-width:540px;margin:0 auto;padding:28px;border:1px solid #e2e8f0;border-radius:16px;">' + (note ? '<div style="margin-bottom:14px;padding:8px 12px;background:#fef3c7;color:#92400e;border-radius:8px;font-size:11px;font-weight:700;">' + note + '</div>' : '') + '<h2 style="color:#0f172a;font-size:20px;font-weight:800;">Your 6-Digit Verification Code</h2><p style="color:#475569;font-size:14px;">Enter this 6-digit code to verify <strong>' + email + '</strong> (expires in 5 minutes):</p><div style="background:#f8fafc;border:2px solid #cbd5e1;border-radius:12px;padding:18px;text-align:center;font-family:monospace;font-size:32px;font-weight:900;letter-spacing:0.28em;color:#0f172a;margin-bottom:18px;">' + otpCode + '</div><p style="color:#94a3b8;font-size:12px;line-height:1.5;margin:0;padding-top:14px;border-top:1px solid #f1f5f9;">🔒 Special Sauce™ Security • This is an automated security email—please do not reply directly. If you need assistance, contact <a href="mailto:support@specialsauce.io" style="color:#0077D4;text-decoration:none;">support@specialsauce.io</a>.</p></div>'
  const send = (to: string, note?: string) => fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: fromAddr, to: [to], subject: '[' + otpCode + '] Your Special Sauce™ verification code', headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' }, html: html(note) }) })
  try { const r = await send(recip, routedToFallback ? 'Test Inbox Routing: OTP for ' + email : undefined); if (!r.ok && fb && fb !== recip) { const r2 = await send(fb, 'Test Inbox Fallback: OTP for ' + email); if (!r2.ok) return { success: false, error: 'Could not send verification email.' }; routedToFallback = true } else if (!r.ok) { return { success: false, error: 'Could not send verification email.' } } } catch { return { success: false, error: 'Network error sending verification code.' } }
  cs.set(SIGNUP_OTP_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 300, sameSite: 'lax' })
  return { success: true, maskedEmail: maskEmail(email), routedToFallback, existingAccountSignIn }
}

export async function verifyAccountSignupOtp(otpInput: string, nextPathInput?: string): Promise<{ success: boolean; redirectTo?: string; error?: string }> {
  const startMs = Date.now(); const code = (otpInput || '').replace(/\D/g, '').trim()
  if (code.length !== 6) return { success: false, error: 'Please enter the 6-digit verification code sent to your email.' }
  const cs = await cookies(); const raw = cs.get(SIGNUP_OTP_COOKIE)?.value
  const ch = decJson<{ email: string; password: string; role: 'candidate' | 'employer'; selectedPlan: string; nextPath?: string; existingAccountSignIn?: boolean; otpHash: string; attempts: number; exp: number }>(raw)
  if (!ch) return { success: false, error: 'Your 6-digit verification code has expired. Please request a new code.' }
  if (ch.attempts >= 5) { cs.delete(SIGNUP_OTP_COOKIE); return { success: false, error: 'Too many invalid verification attempts. Please request a new code.' } }
  const candHash = crypto.createHmac('sha256', getEncKey()).update(ch.email + ':' + code).digest('hex')
  const isMatch = candHash.length === ch.otpHash.length && crypto.timingSafeEqual(Buffer.from(candHash, 'utf8'), Buffer.from(ch.otpHash, 'utf8'))
  if (!isMatch) {
    const next = (ch.attempts || 0) + 1; cs.set(SIGNUP_OTP_COOKIE, encJson({ ...ch, attempts: next }), { httpOnly: true, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 300, sameSite: 'lax' })
    return { success: false, error: 'Invalid 6-digit verification code (' + (5 - next) + ' attempt(s) remaining).' }
  }
  cs.delete(SIGNUP_OTP_COOKIE); const supabase = await createClient(); const sbUrl = cleanEnvKey(process.env.NEXT_PUBLIC_SUPABASE_URL); const srvKey = cleanEnvKey(process.env.SUPABASE_SERVICE_ROLE_KEY)
  let uid: string | null = null
  if (!ch.existingAccountSignIn && sbUrl && srvKey) {
    const adm = createSupabaseAdminClient(sbUrl, srvKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: ac } = await adm.auth.admin.createUser({ email: ch.email, password: ch.password, email_confirm: true })
    if (ac?.user?.id) uid = ac.user.id
  }
  if (!uid && !ch.existingAccountSignIn) {
    const { data: sd, error: se } = await supabase.auth.signUp({ email: ch.email, password: ch.password })
    if (se && !se.message.toLowerCase().includes('already registered')) return { success: false, error: se.message }
    if (sd?.user?.id) uid = sd.user.id
  }
  const { data: si, error: sie } = await supabase.auth.signInWithPassword({ email: ch.email, password: ch.password })
  if (sie || !si?.user) return { success: false, error: sie?.message || 'Could not establish session after verification.' }
  await supabase.from('profiles').update({ role: ch.role }).eq('id', si.user.id)
  // Claim any pending [SEATS:...] invitation for this confirmed business email FIRST;
  // only auto-provision a new $0/mo organization when the user has zero existing memberships and no claimed seat invite.
  let employerAlertMeta: {
    companyName: string
    emailDomain: string
    organizationId: string
    signupType: string
    invitedTeamSeat: boolean
  } | null = null
  if (ch.role === 'employer' && sbUrl && srvKey) {
    try {
      const emailDomain = (ch.email.split('@')[1] || '').toLowerCase()
      const domainRoot = emailDomain ? emailDomain.split('.')[0] : ''
      const fallbackCompanyName = domainRoot
        ? domainRoot.charAt(0).toUpperCase() + domainRoot.slice(1)
        : 'My Company'
      const seatClaim = await claimInvitedOrganizationSeatIfAny(
        si.user.id,
        si.user.email,
        { bypassNegativeCache: true }
      )
      if (seatClaim.claimed) {
        let claimedOrgName = fallbackCompanyName
        if (seatClaim.organizationId) {
          const adm = createSupabaseAdminClient(sbUrl, srvKey, { auth: { persistSession: false, autoRefreshToken: false } })
          const { data: claimedOrg } = await adm
            .from('organizations')
            .select('name')
            .eq('id', seatClaim.organizationId)
            .maybeSingle()
          if (claimedOrg?.name) claimedOrgName = claimedOrg.name
        }
        employerAlertMeta = {
          companyName: claimedOrgName,
          emailDomain,
          organizationId: String((seatClaim as any).organizationId || 'Claimed Seat'),
          signupType: 'Invited Team Seat',
          invitedTeamSeat: true,
        }
      } else {
        const adm = createSupabaseAdminClient(sbUrl, srvKey, { auth: { persistSession: false, autoRefreshToken: false } })
        const { data: existingMem } = await adm
          .from('organization_members')
          .select('organization_id')
          .eq('user_id', si.user.id)
          .limit(1)
          .maybeSingle()
        if (!existingMem?.organization_id) {
          const companyName = fallbackCompanyName
          const { data: createdOrg } = await adm
            .from('organizations')
            .insert({
              name: companyName,
              domain: emailDomain || null,
              subscription_tier: 'free',
              subscription_status: 'inactive',
              description: '[TIER:free]',
            })
            .select('id')
            .single()
          if (createdOrg?.id) {
            await adm.from('organization_members').insert({
              organization_id: createdOrg.id,
              user_id: si.user.id,
              role: 'owner',
            })
            employerAlertMeta = {
              companyName,
              emailDomain,
              organizationId: createdOrg.id,
              signupType: 'Free Workspace Test-Drive ($0/mo)',
              invitedTeamSeat: false,
            }
          }
        }
      }
    } catch {}
  }
  const partnerReturn =
    sanitizePartnerReturnPath(nextPathInput) ||
    sanitizePartnerReturnPath(ch.nextPath)
  const bridgeReturn =
    sanitizeBridgeReturnPath(nextPathInput) ||
    sanitizeBridgeReturnPath(ch.nextPath) ||
    sanitizeBridgeReturnPath(cs.get(BRIDGE_RETURN_COOKIE)?.value)

  // Send branded SpecialSauce.io Account Confirmation / Welcome email to brand-new users
  if (!ch.existingAccountSignIn) {
    try {
      if (ch.role === 'employer') {
        const emailDomain = employerAlertMeta?.emailDomain || (ch.email.split('@')[1] || '').toLowerCase()
        const domainRoot = emailDomain ? emailDomain.split('.')[0] : ''
        const companyName =
          employerAlertMeta?.companyName ||
          (domainRoot ? domainRoot.charAt(0).toUpperCase() + domainRoot.slice(1) : 'Your Company')
        await sendEmployerWelcomeEmail({
          email: ch.email,
          userId: si.user.id,
          companyName,
          workDomain: emailDomain || null,
          invitedTeamSeat: Boolean(employerAlertMeta?.invitedTeamSeat),
          selectedPlan: ch.selectedPlan || null,
        })
      } else {
        await sendProfessionalWelcomeEmail({
          email: ch.email,
          userId: si.user.id,
          nextPath: partnerReturn || bridgeReturn || null,
        })
      }
    } catch {}
  }
  if (ch.role === 'employer' && !ch.existingAccountSignIn && !ch.email.toLowerCase().includes('.demo@specialsauce.io')) {
    try {
      const resendKey = cleanEnvKey(process.env.RESEND_API_KEY)
      const founderEmail = cleanEnvKey(process.env.FOUNDER_ACTIVITY_EMAIL) || 'steve@specialsauce.io'
      if (resendKey) {
        const emailDomain = employerAlertMeta?.emailDomain || (ch.email.split('@')[1] || '').toLowerCase()
        const companyName = employerAlertMeta?.companyName || (emailDomain ? emailDomain.split('.')[0] : 'New Employer')
        const signupType = employerAlertMeta?.signupType || 'Free Workspace Test-Drive ($0/mo)'
        const orgId = employerAlertMeta?.organizationId || 'Pending'
        const selectedPlanLabel =
          ch.selectedPlan === 'employer_base_plus_role'
            ? 'Employer Workspace ($99/mo) + Active Open Role ($149) — Pre-Checkout'
            : ch.selectedPlan === 'employer_base'
            ? 'Employer Workspace ($99/mo) — Pre-Checkout'
            : 'Free Workspace Test-Drive ($0/mo)'
        const timestampCst =
          new Date().toLocaleString('en-US', {
            timeZone: 'America/Chicago',
            dateStyle: 'medium',
            timeStyle: 'medium',
          }) + ' CST'
        const esc = (v?: string | null) =>
          String(v ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
        const rows = [
          { label: 'Employer Email', value: ch.email },
          { label: 'Company Name', value: companyName },
          { label: 'Work Domain', value: emailDomain || 'N/A' },
          { label: 'Account Type', value: signupType },
          { label: 'Selected Plan', value: selectedPlanLabel },
          { label: 'Organization ID', value: orgId },
          { label: 'User ID', value: si.user.id },
          { label: 'Timestamp', value: timestampCst },
        ]
          .map(
            (r) =>
              `<tr><td style="padding:8px 12px;border-bottom:1px solid #1e293b;color:#94a3b8;font-size:13px;font-weight:600;width:160px;">${esc(r.label)}</td><td style="padding:8px 12px;border-bottom:1px solid #1e293b;color:#f8fafc;font-size:13px;font-family:monospace;">${esc(r.value)}</td></tr>`
          )
          .join('')
        const alertHtml = `
          <div style="background-color:#090d16;color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;border-radius:12px;max-width:600px;margin:0 auto;border:1px solid #1e293b;">
            <div style="display:inline-block;background-color:#10b98120;border:1px solid #10b98160;color:#34d399;font-size:11px;font-weight:700;letter-spacing:0.08em;padding:4px 10px;border-radius:999px;text-transform:uppercase;margin-bottom:12px;">
              ${esc(signupType)}
            </div>
            <h2 style="margin:0 0 16px 0;font-size:18px;color:#ffffff;">New Employer Account Signed Up</h2>
            <table style="width:100%;border-collapse:collapse;background-color:#0f172a;border-radius:8px;overflow:hidden;border:1px solid #1e293b;">
              <tbody>${rows}</tbody>
            </table>
            <p style="margin:16px 0 0 0;font-size:12px;color:#64748b;">
              SpecialSauce.io Real-Time Employer Signup Alert • Routed to ${esc(founderEmail)}
            </p>
          </div>
        `
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + resendKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'SpecialSauce.io Activity <ops-alerts@specialsauce.io>',
            to: [founderEmail],
            subject: `🏢 [NEW EMPLOYER SIGNUP] ${companyName} — ${ch.email}`,
            headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' },
            html: alertHtml,
          }),
        })
      }
    } catch {}
  }
  await recordHandshakeTelemetry({ handshakeId: ch.role === 'employer' ? 'employer_auth_signup' : 'candidate_auth_signup', label: ch.role === 'employer' ? 'Employer Auth & Registration' : 'Professional Auth & Registration', platformArea: 'Onboarding & Authentication', ok: true, latencyMs: Date.now() - startMs })
  revalidatePath('/', 'layout')
  if (partnerReturn) {
    return { success: true, redirectTo: partnerReturn }
  }
  if (bridgeReturn) {
    return { success: true, redirectTo: bridgeReturn }
  }
  if (ch.role === 'employer') {
    return {
      success: true,
      redirectTo:
        ch.selectedPlan === 'employer_base' || ch.selectedPlan === 'employer_base_plus_role'
          ? '/dashboard/employer/membership'
          : '/dashboard',
    }
  }
  const allowedPlans = ['explorer', 'professional', 'prestige']
  const safePlan = allowedPlans.includes(ch.selectedPlan) ? ch.selectedPlan : ''
  return { success: true, redirectTo: safePlan ? `/onboarding?plan=${encodeURIComponent(safePlan)}` : '/onboarding' }
}
export async function signupCandidate(formData: FormData) {
  const email = ((formData.get('email') as string) || '').trim(); const password = formData.get('password') as string; const plan = ((formData.get('plan') as string) || '').trim().toLowerCase(); const nextPath = sanitizeBridgeReturnPath(formData.get('next')) || ''; const sgToken = ((formData.get('_sg_token') as string) || '').trim()
  const res = await requestAccountSignupOtp(email, password, 'professional', plan, nextPath, sgToken || undefined)
  const nextQs = nextPath ? '&next=' + encodeURIComponent(nextPath) : ''
  if (!res.success) return redirect('/signup/professional?message=' + encodeURIComponent(res.error || 'Signup failed') + nextQs)
  return redirect('/signup/professional?step=otp&plan=' + encodeURIComponent(plan || 'explorer') + nextQs)
}
export async function signupEmployer(formData: FormData) {
  const email = ((formData.get('email') as string) || '').trim(); const password = formData.get('password') as string; const plan = ((formData.get('plan') as string) || '').trim().toLowerCase(); const nextPath = sanitizeBridgeReturnPath(formData.get('next')) || ''; const sgToken = ((formData.get('_sg_token') as string) || '').trim()
  const res = await requestAccountSignupOtp(email, password, 'employer', plan, nextPath, sgToken || undefined)
  const nextQs = nextPath ? '&next=' + encodeURIComponent(nextPath) : ''
  if (!res.success) return redirect('/signup/employer?message=' + encodeURIComponent(res.error || 'Signup failed') + nextQs)
  return redirect('/signup/employer?step=otp' + (plan ? '&plan=' + encodeURIComponent(plan) : '') + nextQs)
}
