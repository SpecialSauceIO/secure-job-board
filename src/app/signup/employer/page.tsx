'use client'
import { requestAccountSignupOtp, verifyAccountSignupOtp } from '@/app/signup/actions'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
export default function EmployerSignupPage({ searchParams }: { searchParams: Promise<{ message?: string; plan?: string; step?: string; next?: string; code?: string }> }) {
  const resolvedParams = use(searchParams)
  const rawCode = (resolvedParams.code || '').trim().toUpperCase()
  const partnerCode = rawCode.startsWith('SS-EMP-') || rawCode.startsWith('SS-PRO-') ? rawCode : ''
  const rawNextStr = typeof resolvedParams.next === 'string' ? resolvedParams.next.trim() : ''
  const partnerEnrollNext = rawNextStr.startsWith('/partners/enroll') || rawNextStr.startsWith('/dashboard/partner') ? rawNextStr : ''
  const selectedPlan =
    resolvedParams.plan === 'founding_launch' ||
    resolvedParams.plan === 'employer_verify' ||
    resolvedParams.plan === 'starter' ||
    resolvedParams.plan === 'growth' ||
    resolvedParams.plan === 'enterprise'
      ? resolvedParams.plan
      : ''
  const nextPath = typeof resolvedParams.next === 'string' && (resolvedParams.next.startsWith('/hiring-bridge/') || resolvedParams.next.startsWith('/shield/')) ? resolvedParams.next : ''
  const router = useRouter()
  const [foundingOffer, setFoundingOffer] = useState<{
    isAvailable: boolean
    remainingSlots: number
    sponsoredBridgeChecksPerRole: number
  } | null>(null)
  const [step, setStep] = useState<'credentials' | 'otp'>(resolvedParams.step === 'otp' ? 'otp' : 'credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [routedToFallback, setRoutedToFallback] = useState(false)
  const [existingAccountSignIn, setExistingAccountSignIn] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(resolvedParams.message || '')
  const [infoMsg, setInfoMsg] = useState('')
  useEffect(() => {
    let active = true
    fetch('/api/founding-offer', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (active && data && typeof data === 'object') {
          setFoundingOffer(data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const isFoundingOfferDisplay = Boolean(
    foundingOffer?.isAvailable &&
      !['starter', 'growth', 'enterprise', 'employer_verify'].includes(selectedPlan)
  )
  const effectiveSignupPlan =
    selectedPlan || (isFoundingOfferDisplay ? 'founding_launch' : '')

  useEffect(() => {
    if (partnerCode && typeof window !== 'undefined') {
      try { window.sessionStorage.setItem('ss_institutional_code', partnerCode) } catch {}
    }
    if (nextPath && typeof window !== 'undefined') {
      try { window.sessionStorage.setItem('ss_shield_return_to', nextPath) } catch {}
    }
    if (step === 'otp' || isSubmitting) return
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || !data?.user) return
      const { data: prof } = await supabase.from('profiles').select('id').eq('id', data.user.id).maybeSingle()
      if (!prof?.id) { await supabase.auth.signOut(); return }
      router.replace(partnerEnrollNext || (partnerCode ? `/onboarding?code=${encodeURIComponent(partnerCode)}` : '/onboarding'))
    })
  }, [router, selectedPlan, step, isSubmitting])
  const validateEmail = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; setEmail(val); const lower = val.toLowerCase()
    const free = ['gmail.com','yahoo.com','hotmail.com','outlook.com','aol.com','icloud.com','live.com','msn.com','protonmail.com','proton.me']
    if (lower.includes('@') && free.includes(lower.split('@')[1])) setEmailError('Please use your corporate work email. Free providers are not allowed.')
    else setEmailError('')
  }
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault(); if (emailError) return; setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try {
      const res = await requestAccountSignupOtp(email, password, 'employer', effectiveSignupPlan, partnerEnrollNext || nextPath)
      if (!res.success) { setErrorMsg(res.error || 'Unable to send verification code.'); setIsSubmitting(false); return }
      if ((res as any).bypassedOtp) {
        const dest = partnerEnrollNext || (partnerCode ? `/onboarding?code=${encodeURIComponent(partnerCode)}` : ((res as any).redirectTo || '/onboarding'))
        window.location.assign(dest)
        return
      }
      setMaskedEmail(res.maskedEmail || email); setRoutedToFallback(Boolean(res.routedToFallback)); setExistingAccountSignIn(Boolean(res.existingAccountSignIn)); setOtpCode(''); setStep('otp')
    } catch { setErrorMsg('Network error while requesting verification code.') } finally { setIsSubmitting(false) }
  }
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try {
      const res = await verifyAccountSignupOtp(otpCode)
      if (!res.success) { setErrorMsg(res.error || 'Invalid 6-digit verification code.'); setIsSubmitting(false); return }
      const destination = partnerEnrollNext || (partnerCode ? `/onboarding?code=${encodeURIComponent(partnerCode)}` : (res.redirectTo || '/onboarding'))
      router.replace(destination)
    } catch { setErrorMsg('Network error verifying code.'); setIsSubmitting(false) }
  }
  const handleResendOtp = async () => {
    if (!email || !password) return; setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try { const res = await requestAccountSignupOtp(email, password, 'employer', effectiveSignupPlan, partnerEnrollNext || nextPath); if (res.success) setInfoMsg('A fresh 6-digit verification code has been sent to your work email.'); else setErrorMsg(res.error || 'Could not resend verification code.') } finally { setIsSubmitting(false) }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-white overflow-x-clip">
      <PublicHeader />
      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-8 sm:pt-32 sm:pb-20">
        <div className="my-auto w-full max-w-md rounded-2xl bg-[#0b1220] p-5 sm:p-9 shadow-2xl border border-slate-800 border-t-2 border-t-emerald-500">
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider mb-3">Verified Employers &amp; Hiring Teams</span>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">{step === 'otp' ? 'Verify Your Work Email (6-Digit Code)' : 'Employer Sign Up'}</h1>
            <p className="mt-1.5 text-sm text-slate-400 font-medium">
              {step === 'otp'
                ? `Enter the 6-digit verification code sent to ${maskedEmail || email || 'your work email'}.`
                : selectedPlan === 'enterprise'
                ? 'Create your work account to verify your company and start Enterprise ($999/mo).'
                : selectedPlan === 'growth'
                ? 'Create your work account to verify your company and start Growth ($599/mo).'
                : selectedPlan === 'starter'
                ? 'Create your work account to verify your company and start Starter ($299/mo).'
                : isFoundingOfferDisplay
                ? `Limited Founding Employer Launch Offer: Verify your company for $25 (100% credited to Month 1) · Post your first open role free + ${foundingOffer?.sponsoredBridgeChecksPerRole || 10} free applicant ID checks.`
                : 'Verify once for $25 ($0/mo Practice Mode — 100% credited toward Month 1).'}
            </p>
          </div>
          {step === 'credentials' && (
            isFoundingOfferDisplay ? (
              <div className="mb-6 p-4 rounded-xl bg-[#0f172a]/90 border border-amber-500/35 space-y-2.5 text-xs text-slate-300">
                <div className="flex items-start gap-2"><span className="text-amber-400 font-black mt-0.5">✓</span><span><strong className="text-white">$25 company verification (100% credited toward Month 1):</strong> Complete our one-time business and admin ID check—your full $25 applies to Month 1 when upgrading to any monthly plan.</span></div>
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">★</span><span><strong className="text-white">Post your first open role free:</strong> Publish 1 live Protected Role—every resume is scored automatically for at least a 40% match before anyone reaches you (one-time launch role slot).</span></div>
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">✓</span><span><strong className="text-white">{foundingOffer?.sponsoredBridgeChecksPerRole || 10} free applicant ID checks included:</strong> Share your role&apos;s custom apply link on LinkedIn or your careers page—we cover the government ID check for up to {foundingOffer?.sponsoredBridgeChecksPerRole || 10} qualified external applicants at $0.</span></div>
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">✓</span><span><strong className="text-white">Unlimited verified SpecialSauce Professionals ($0):</strong> Already-verified Ecosystem Professionals apply with no cap—connect and hire directly through your own team.</span></div>
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">✓</span><span><strong className="text-white">Practice Mode included:</strong> Save up to 5 role drafts and preview live match counts anytime before choosing a monthly plan.</span></div>
              </div>
            ) : (
              <div className="mb-6 p-4 rounded-xl bg-[#0f172a]/80 border border-slate-800 space-y-2.5 text-xs text-slate-300">
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">✓</span><span><strong className="text-white">Stop Bot Floods &amp; Spam:</strong> Drop your Verified Hiring Bridge link on LinkedIn or your careers page so only ID-verified humans can apply.</span></div>
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">✓</span><span><strong className="text-white">No More Broken ATS Filters:</strong> Every applicant is matched on real skills, pay, and work model—no great people lost to bad keyword settings.</span></div>
                <div className="flex items-start gap-2"><span className="text-emerald-400 font-black mt-0.5">✓</span><span><strong className="text-white">2, 5, or 15 Active Roles Included:</strong> Base Memberships include concurrent Active Protected Roles (+$199 Extra Role Slots anytime), unlimited verified Ecosystem applicants ($0), and direct off-platform hiring through your own HR workflow.</span></div>
              </div>
            )
          )}
          {errorMsg && <div className="mb-6 p-4 bg-rose-950/50 border border-rose-500/40 text-rose-200 text-sm font-bold rounded-xl text-center">{errorMsg}</div>}
          {infoMsg && <div className="mb-6 p-4 bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs font-bold rounded-xl text-center">{infoMsg}</div>}
          {step === 'credentials' ? (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              <input type="hidden" name="plan" value={effectiveSignupPlan} />
              <div className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-bold text-slate-200 mb-1.5">Work Email Address</label>
                  <input id="email" name="email" type="email" required value={email} onChange={validateEmail} className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm" placeholder="you@company.com" />
                  {emailError && <p className="mt-2 text-xs text-rose-400 font-bold">{emailError}</p>}
                </div>
                <div>
                  <label htmlFor="password" className="block text-sm font-bold text-slate-200 mb-1.5">Password</label>
                  <div className="relative">
                    <input id="password" name="password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 pr-16 py-2.5 text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm" placeholder="••••••••" minLength={6} />
                    <button type="button" onClick={() => setShowPassword((prev: boolean) => !prev)} className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs font-extrabold text-slate-400 hover:text-emerald-400 cursor-pointer">{showPassword ? 'Hide' : 'Show'}</button>
                  </div>
                </div>
              </div>
              <div className="pt-2">
                <button type="submit" disabled={Boolean(emailError) || isSubmitting} className={`w-full flex justify-center items-center rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all ${emailError || isSubmitting ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-500 cursor-pointer'}`}>
                  {isSubmitting
                    ? 'Sending 6-Digit Verification Code...'
                    : selectedPlan === 'enterprise'
                    ? 'Create Account & Select Enterprise ($999/mo) →'
                    : selectedPlan === 'growth'
                    ? 'Create Account & Select Growth ($599/mo) →'
                    : selectedPlan === 'starter'
                    ? 'Create Account & Select Starter ($299/mo) →'
                    : isFoundingOfferDisplay
                    ? 'Claim Founding Employer Pass ($25) — Post Your First Role Free →'
                    : 'Create Employer Account ($25 Once) →'}
                </button>
              </div>
              <p className="text-[11px] text-center text-slate-400 leading-relaxed">By signing up, you agree to our <Link href="/terms" className="underline hover:text-slate-200">Terms of Service</Link> and <Link href="/privacy" className="underline hover:text-slate-200">Privacy Policy</Link>.</p>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              {existingAccountSignIn && <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs font-bold text-emerald-200">We recognized your existing account and sent a 6-digit verification code to sign you right in.</div>}
              {routedToFallback && <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs font-bold text-amber-200">Test address detected: Your 6-digit verification code was routed to the designated test inbox.</div>}
              <div>
                <label htmlFor="otp" className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-1.5 text-center">6-Digit Email Verification Code</label>
                <input id="otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="block w-full rounded-xl border-2 border-slate-700 bg-[#0f172a] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-white focus:border-emerald-500 focus:outline-none" />
              </div>
              <button type="submit" disabled={isSubmitting || otpCode.length !== 6} className="w-full flex justify-center items-center rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-500 transition-all cursor-pointer disabled:opacity-50">{isSubmitting ? 'Verifying Code...' : 'Verify 6-Digit Code & Continue →'}</button>
              <div className="flex items-center justify-between pt-2 text-xs font-bold">
                <button type="button" onClick={handleResendOtp} disabled={isSubmitting} className="text-emerald-400 hover:text-emerald-300 cursor-pointer">Resend 6-digit code</button>
                <button type="button" onClick={() => { setStep('credentials'); setErrorMsg(''); setInfoMsg('') }} className="text-slate-400 hover:text-white cursor-pointer">← Change email</button>
              </div>
            </form>
          )}
        </div>
        <div className="mt-6 text-center space-y-2">
          <p className="text-xs text-slate-400">Already have an account? <Link href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : selectedPlan ? `/login?plan=${selectedPlan}` : '/login'} className="font-bold text-emerald-400 hover:text-emerald-300">Sign in</Link></p>
          <p className="text-xs text-slate-400">Joining as a Professional? <Link href="/signup/professional" className="font-semibold text-sky-400 hover:text-sky-300 underline">Create a Professional Vault ($5)</Link></p>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
