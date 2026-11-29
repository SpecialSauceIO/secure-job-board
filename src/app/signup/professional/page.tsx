'use client'
import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { requestAccountSignupOtp, verifyAccountSignupOtp } from '@/app/signup/actions'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
export default function ProfessionalSignupPage({ searchParams }: { searchParams: Promise<{ message?: string; plan?: string; step?: string; next?: string }> }) {
  const resolvedParams = use(searchParams)
  const selectedPlan = resolvedParams.plan === 'professional' || resolvedParams.plan === 'prestige' ? resolvedParams.plan : 'explorer'
  const nextPath = typeof resolvedParams.next === 'string' && (resolvedParams.next.startsWith('/hiring-bridge/') || resolvedParams.next.startsWith('/shield/')) ? resolvedParams.next : ''
  const router = useRouter()
  const [step, setStep] = useState<'credentials' | 'otp'>(resolvedParams.step === 'otp' ? 'otp' : 'credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [routedToFallback, setRoutedToFallback] = useState(false)
  const [existingAccountSignIn, setExistingAccountSignIn] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(resolvedParams.message || '')
  const [infoMsg, setInfoMsg] = useState('')
  useEffect(() => {
    if (nextPath && typeof window !== 'undefined') {
      try { window.sessionStorage.setItem('ss_shield_return_to', nextPath) } catch {}
    }
    if (step === 'otp' || isSubmitting) return
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || !data?.user) return
      const { data: prof } = await supabase.from('profiles').select('id').eq('id', data.user.id).maybeSingle()
      if (!prof?.id) { await supabase.auth.signOut(); return }
      router.replace('/onboarding')
    })
  }, [router, selectedPlan, step, isSubmitting, nextPath])
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try {
      const res = await requestAccountSignupOtp(email, password, 'professional', selectedPlan)
      if (!res.success) { setErrorMsg(res.error || 'Unable to send verification code.'); setIsSubmitting(false); return }
      setMaskedEmail(res.maskedEmail || email); setRoutedToFallback(Boolean(res.routedToFallback)); setExistingAccountSignIn(Boolean(res.existingAccountSignIn)); setOtpCode(''); setStep('otp')
    } catch { setErrorMsg('Network error while requesting verification code.') } finally { setIsSubmitting(false) }
  }
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try {
      const res = await verifyAccountSignupOtp(otpCode)
      if (!res.success) { setErrorMsg(res.error || 'Invalid 6-digit verification code.'); setIsSubmitting(false); return }
      router.replace(res.redirectTo || '/onboarding')
    } catch { setErrorMsg('Network error verifying code.'); setIsSubmitting(false) }
  }
  const handleResendOtp = async () => {
    if (!email || !password) return; setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try { const res = await requestAccountSignupOtp(email, password, 'professional', selectedPlan); if (res.success) setInfoMsg('A fresh 6-digit verification code has been sent to your email.'); else setErrorMsg(res.error || 'Could not resend verification code.') } finally { setIsSubmitting(false) }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-white overflow-x-clip">
      <PublicHeader />
      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-8 sm:pt-32 sm:pb-20">
        <div className="my-auto w-full max-w-md rounded-2xl bg-[#0b1220] p-5 sm:p-9 shadow-2xl border border-slate-800 border-t-2 border-t-sky-500">
          <div className="text-center mb-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wider mb-3">Private Profile &amp; Resume Vault</span>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">{step === 'otp' ? 'Verify Your Email (6-Digit Code)' : 'Professional Sign Up'}</h1>
            <p className="mt-1.5 text-sm text-slate-400 font-medium">{step === 'otp' ? `Enter the 6-digit verification code sent to ${maskedEmail || email || 'your email'}.` : selectedPlan === 'prestige' ? 'Create your account to verify your ID and start Prestige ($19/mo).' : selectedPlan === 'professional' ? 'Create your account to verify your ID and start Professional ($12/mo).' : 'Verify once for $5 ($0/mo Explorer forever — 100% credited toward Month 1).'}</p>
          </div>
          {step === 'credentials' && (
            <div className="mb-6 p-4 rounded-xl bg-[#0f172a]/80 border border-slate-800 space-y-2.5 text-xs text-slate-300">
              <div className="flex items-start gap-2"><span className="text-sky-400 font-black mt-0.5">✓</span><span><strong className="text-white">2-Stage Privacy Vault:</strong> Chat first using only your first name and last initial. Share your resume when ready.</span></div>
              <div className="flex items-start gap-2"><span className="text-sky-400 font-black mt-0.5">✓</span><span><strong className="text-white">Automatic Dealbreakers:</strong> Filter out roles that miss your minimum pay or preferred work model.</span></div>
              <div className="flex items-start gap-2"><span className="text-sky-400 font-black mt-0.5">✓</span><span><strong className="text-white">Active Protected Roles Only:</strong> Every role shows upfront pay and renews every 30 days—zero ghost listings.</span></div>
            </div>
          )}
          {errorMsg && <div className="mb-6 p-4 bg-rose-950/50 border border-rose-500/40 text-rose-200 text-sm font-bold rounded-xl text-center">{errorMsg}</div>}
          {infoMsg && <div className="mb-6 p-4 bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs font-bold rounded-xl text-center">{infoMsg}</div>}
          {step === 'credentials' ? (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              <input type="hidden" name="plan" value={selectedPlan} />
              <div className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-bold text-slate-200 mb-1.5">Email Address</label>
                  <input id="email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm" placeholder="name@email.com" />
                </div>
                <div>
                  <label htmlFor="password" className="block text-sm font-bold text-slate-200 mb-1.5">Password</label>
                  <div className="relative">
                    <input id="password" name="password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 pr-16 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm" placeholder="••••••••" minLength={6} />
                    <button type="button" onClick={() => setShowPassword((prev: boolean) => !prev)} className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs font-extrabold text-slate-400 hover:text-sky-400 cursor-pointer">{showPassword ? 'Hide' : 'Show'}</button>
                  </div>
                </div>
              </div>
              <div className="pt-2">
                <button type="submit" disabled={isSubmitting} className="w-full flex justify-center items-center rounded-xl bg-[#0077D4] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-500 transition-all cursor-pointer disabled:opacity-60">
                  {isSubmitting ? 'Sending 6-Digit Verification Code...' : selectedPlan === 'prestige' ? 'Create Account & Select Prestige ($19/mo) →' : selectedPlan === 'professional' ? 'Create Account & Select Professional ($12/mo) →' : 'Create Account & Start Explorer ($5 Once) →'}
                </button>
              </div>
              <p className="text-[11px] text-center text-slate-400 leading-relaxed">By signing up, you agree to our <Link href="/terms" className="underline hover:text-slate-200">Terms of Service</Link> and <Link href="/privacy" className="underline hover:text-slate-200">Privacy Policy</Link>.</p>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              {existingAccountSignIn && <div className="p-3.5 rounded-xl bg-sky-950/40 border border-sky-500/40 text-xs font-bold text-sky-200">We recognized your existing account and sent a 6-digit verification code to sign you right in.</div>}
              {routedToFallback && <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs font-bold text-amber-200">Test address detected: Your 6-digit verification code was routed to the designated test inbox.</div>}
              <div>
                <label htmlFor="otp" className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-1.5 text-center">6-Digit Email Verification Code</label>
                <input id="otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="block w-full rounded-xl border-2 border-slate-700 bg-[#0f172a] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-white focus:border-sky-500 focus:outline-none" />
              </div>
              <button type="submit" disabled={isSubmitting || otpCode.length !== 6} className="w-full flex justify-center items-center rounded-xl bg-[#0077D4] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-500 transition-all cursor-pointer disabled:opacity-50">{isSubmitting ? 'Verifying Code...' : 'Verify 6-Digit Code & Continue →'}</button>
              <div className="flex items-center justify-between pt-2 text-xs font-bold">
                <button type="button" onClick={handleResendOtp} disabled={isSubmitting} className="text-sky-400 hover:text-sky-300 cursor-pointer">Resend 6-digit code</button>
                <button type="button" onClick={() => { setStep('credentials'); setErrorMsg(''); setInfoMsg('') }} className="text-slate-400 hover:text-white cursor-pointer">← Change email</button>
              </div>
            </form>
          )}
        </div>
        <div className="mt-6 text-center space-y-2">
          <p className="text-xs text-slate-400">Already have an account? <Link href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : `/login?plan=${selectedPlan}`} className="font-bold text-sky-400 hover:text-sky-300">Sign in</Link></p>
          <p className="text-xs text-slate-400">Hiring for your company? <Link href="/signup/employer" className="font-semibold text-emerald-400 hover:text-emerald-300 underline">Create an Employer Account ($25)</Link></p>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
