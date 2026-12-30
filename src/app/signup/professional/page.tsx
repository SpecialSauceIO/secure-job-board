'use client'
import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import { useShiftGateSession } from '@shiftgate/connect/react'
import { ShiftGateTrapLayer } from '@/components/ShiftGateTrapLayer'
import { createClient } from '@/utils/supabase/client'
import {
  getPendingBridgeReturnPath,
  persistBridgeReturnCookie,
  requestAccountSignupOtp,
  verifyAccountSignupOtp,
} from '@/app/signup/actions'
import { BRIDGE_RETURN_STORAGE_KEY, sanitizeBridgeReturnPath } from '@/lib/trusted-origin'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { trackAdConversion } from '@/components/MarketingPixels'
export default function ProfessionalSignupPage({ searchParams }: { searchParams: Promise<{ message?: string; plan?: string; step?: string; next?: string; gift?: string }> }) {
  const resolvedParams = use(searchParams)
  const selectedPlan = 'explorer'
  const rawGift = (resolvedParams.gift || '').trim().toUpperCase()
  const initialGiftCode = rawGift.startsWith('SS-GIFT-') ? rawGift : ''
  const urlNextPath = sanitizeBridgeReturnPath(resolvedParams.next) || ''
  const [bridgeNextPath, setBridgeNextPath] = useState<string>(urlNextPath)
  const effectiveBridgeNext = urlNextPath || bridgeNextPath
  const isBridgeMode = Boolean(effectiveBridgeNext)
  const router = useRouter()
  const { handshake: sgHandshake, acquireToken: acquireShiftGateToken } =
    useShiftGateSession()
  const [step, setStep] = useState<'credentials' | 'otp'>(resolvedParams.step === 'otp' ? 'otp' : 'credentials')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showGiftInput, setShowGiftInput] = useState(Boolean(initialGiftCode))
  const [giftCode, setGiftCode] = useState(initialGiftCode)
  const [otpCode, setOtpCode] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [routedToFallback, setRoutedToFallback] = useState(false)
  const [existingAccountSignIn, setExistingAccountSignIn] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(resolvedParams.message || '')
  const [infoMsg, setInfoMsg] = useState('')
  useEffect(() => {
    let active = true
    async function syncBridgeAndSession() {
      let resolvedBridge = urlNextPath
      if (resolvedBridge) {
        if (typeof window !== 'undefined') {
          try { window.sessionStorage.setItem(BRIDGE_RETURN_STORAGE_KEY, resolvedBridge) } catch {}
        }
        persistBridgeReturnCookie(resolvedBridge).catch(() => {})
      } else {
        if (typeof window !== 'undefined') {
          try {
            const stored = sanitizeBridgeReturnPath(window.sessionStorage.getItem(BRIDGE_RETURN_STORAGE_KEY))
            if (stored) resolvedBridge = stored
          } catch {}
        }
        if (!resolvedBridge) {
          const fromCookie = await getPendingBridgeReturnPath().catch(() => null)
          if (fromCookie) resolvedBridge = fromCookie
        }
        if (resolvedBridge && active) {
          setBridgeNextPath(resolvedBridge)
        }
      }

      if (initialGiftCode && typeof window !== 'undefined') {
        try { window.sessionStorage.setItem('ss_gift_voucher_code', initialGiftCode) } catch {}
      }
      if (step === 'otp' || isSubmitting) return
      const supabase = createClient()
      const { data, error } = await supabase.auth.getUser()
      if (error || !data?.user || !active) return
      const { data: prof } = await supabase.from('profiles').select('id').eq('id', data.user.id).maybeSingle()
      if (!prof?.id) { await supabase.auth.signOut(); return }
      const defaultDest = initialGiftCode ? `/onboarding?gift=${encodeURIComponent(initialGiftCode)}` : '/onboarding'
      router.replace(resolvedBridge || defaultDest)
    }
    syncBridgeAndSession()
    return () => { active = false }
  }, [router, selectedPlan, step, isSubmitting, urlNextPath, initialGiftCode])
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try {
      const cleanGift = giftCode.trim().toUpperCase()
      if (cleanGift) {
        const valRes = await fetch(`/api/gift/validate?code=${encodeURIComponent(cleanGift)}`)
        const valData = await valRes.json().catch(() => ({}))
        if (!valRes.ok || !valData?.valid) {
          setErrorMsg(valData?.error || 'That $5 Career Gift Voucher code is invalid or already redeemed.')
          setIsSubmitting(false)
          return
        }
        if (typeof window !== 'undefined') {
          try { window.sessionStorage.setItem('ss_gift_voucher_code', cleanGift) } catch {}
        }
      }
      const sgToken = await acquireShiftGateToken()
      const res = await requestAccountSignupOtp(email, password, 'professional', selectedPlan, effectiveBridgeNext, sgToken || undefined)
      if (!res.success) { setErrorMsg(res.error || 'Unable to send verification code.'); setIsSubmitting(false); return }
      if ((res as any).bypassedOtp) {
        if (!res.existingAccountSignIn) {
          trackAdConversion('CompleteRegistration', {
            role: 'professional',
            plan: selectedPlan,
          })
        }
        if (cleanGift) {
          await fetch('/api/gift/redeem', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: cleanGift }),
          }).catch(() => {})
          if (typeof window !== 'undefined') {
            try { window.sessionStorage.removeItem('ss_gift_voucher_code') } catch {}
          }
        }
        const dest = (res as any).redirectTo || effectiveBridgeNext || '/onboarding'
        window.location.assign(dest)
        return
      }
      if (!res.existingAccountSignIn) {
        trackAdConversion('Lead', {
          role: 'professional',
          plan: selectedPlan,
        })
      }
      setMaskedEmail(res.maskedEmail || email); setRoutedToFallback(Boolean(res.routedToFallback)); setExistingAccountSignIn(Boolean(res.existingAccountSignIn)); setOtpCode(''); setStep('otp')
    } catch { setErrorMsg('Network error while requesting verification code.') } finally { setIsSubmitting(false) }
  }
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try {
      const res = await verifyAccountSignupOtp(otpCode, effectiveBridgeNext)
      if (!res.success) { setErrorMsg(res.error || 'Invalid 6-digit verification code.'); setIsSubmitting(false); return }
      const cleanGift = giftCode.trim().toUpperCase()
      if (cleanGift) {
        const redeemRes = await fetch('/api/gift/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: cleanGift }),
        }).catch(() => null)
        if (redeemRes?.ok && typeof window !== 'undefined') {
          try { window.sessionStorage.removeItem('ss_gift_voucher_code') } catch {}
        }
      }
      if (!existingAccountSignIn) {
        trackAdConversion('CompleteRegistration', {
          role: 'professional',
          plan: selectedPlan,
        })
      }
      const destination = res.redirectTo || effectiveBridgeNext || '/onboarding'
      router.replace(destination)
      router.refresh()
    } catch { setErrorMsg('Network error verifying code.'); setIsSubmitting(false) }
  }
  const handleResendOtp = async () => {
    if (!email || !password) return; setErrorMsg(''); setInfoMsg(''); setIsSubmitting(true)
    try { const sgToken = await acquireShiftGateToken(); const res = await requestAccountSignupOtp(email, password, 'professional', selectedPlan, effectiveBridgeNext, sgToken || undefined); if (res.success) setInfoMsg('A fresh 6-digit verification code has been sent to your email.'); else setErrorMsg(res.error || 'Could not resend verification code.') } finally { setIsSubmitting(false) }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-white overflow-x-clip">
      <ShiftGateTrapLayer handshake={sgHandshake} />
      <PublicHeader />
      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-8 sm:pt-32 sm:pb-20">
        <div className={`my-auto w-full max-w-md rounded-2xl bg-[#0b1220] p-5 sm:p-9 shadow-2xl border border-slate-800 border-t-2 ${isBridgeMode ? 'border-t-emerald-500' : 'border-t-sky-500'}`}>
          <div className="text-center mb-6">
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              {step === 'otp'
                ? 'Verify Your Email'
                : isBridgeMode
                  ? 'Create Your Free Account'
                  : 'Professional Sign Up'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              {step === 'otp'
                ? `Enter the 6-digit code sent to ${maskedEmail || email || 'your email'}.`
                : isBridgeMode
                  ? 'Check your 40%+ match via automatic resume matching (TrueFit™)—if you qualify, the employer covers your ID check at $0.'
                  : 'Verify once for $5 ($0/mo free for life) to unlock unlimited applications to verified open roles with automatic resume matching (TrueFit™) and unlimited employer invitations.'}
            </p>
          </div>
          {errorMsg && <div className="mb-6 p-4 bg-rose-950/50 border border-rose-500/40 text-rose-200 text-sm font-bold rounded-xl text-center">{errorMsg}</div>}
          {infoMsg && <div className="mb-6 p-4 bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs font-bold rounded-xl text-center">{infoMsg}</div>}
          {step === 'credentials' ? (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              <input type="hidden" name="plan" value={selectedPlan} />
              {effectiveBridgeNext && <input type="hidden" name="next" value={effectiveBridgeNext} />}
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
                {!isBridgeMode && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowGiftInput((prev) => !prev)}
                      className="text-xs font-extrabold text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      {showGiftInput ? 'Hide $5 Gift Code' : 'Have a $5 Gift Code?'}
                    </button>
                    {showGiftInput && (
                      <div className="mt-2 space-y-1.5">
                        <input
                          id="gift-code"
                          name="giftCode"
                          type="text"
                          value={giftCode}
                          onChange={(e) => setGiftCode(e.target.value.toUpperCase())}
                          placeholder="SS-GIFT-XXXX-XXXX"
                          className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                        />
                        <p className="text-[11px] text-slate-400">
                          Waives the $5 fee upon account creation—live Government ID + selfie verification is still required.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="pt-2">
                <button type="submit" disabled={isSubmitting} className={`w-full flex justify-center items-center rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all cursor-pointer disabled:opacity-60 ${isBridgeMode ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-[#0077D4] hover:bg-sky-500'}`}>
                  {isSubmitting
                    ? 'Sending 6-Digit Verification Code...'
                    : isBridgeMode
                      ? 'Create Free Account & Continue to Role →'
                      : giftCode.trim()
                        ? 'Create Account & Apply $5 Gift Code →'
                        : 'Create Account & Verify Once ($5) →'}
                </button>
              </div>
              <p className="text-[11px] text-center text-slate-400 leading-relaxed">
                One-time $5 identity verification unlocks free-for-life application access under your verified legal name. Updating your legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.
              </p>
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
              <button type="submit" disabled={isSubmitting || otpCode.length !== 6} className={`w-full flex justify-center items-center rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50 ${isBridgeMode ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-[#0077D4] hover:bg-sky-500'}`}>
                {isSubmitting
                  ? 'Verifying Code...'
                  : isBridgeMode
                    ? 'Verify 6-Digit Code & Return to Role →'
                    : 'Verify 6-Digit Code & Continue →'}
              </button>
              <div className="flex items-center justify-between pt-2 text-xs font-bold">
                <button type="button" onClick={handleResendOtp} disabled={isSubmitting} className="text-sky-400 hover:text-sky-300 cursor-pointer">Resend 6-digit code</button>
                <button type="button" onClick={() => { setStep('credentials'); setErrorMsg(''); setInfoMsg('') }} className="text-slate-400 hover:text-white cursor-pointer">← Change email</button>
              </div>
            </form>
          )}
        </div>
        <div className="mt-6 text-center space-y-2">
          <p className="text-xs text-slate-400">Already have an account? <Link href={effectiveBridgeNext ? `/login?next=${encodeURIComponent(effectiveBridgeNext)}` : `/login?plan=${selectedPlan}`} className="font-bold text-sky-400 hover:text-sky-300">Sign in</Link></p>
          {!isBridgeMode && (
            <>
              <p className="text-xs text-slate-400">Hiring for your company? <Link href="/signup/employer" className="font-semibold text-emerald-400 hover:text-emerald-300 underline">Try the Employer Workspace Free ($0)</Link></p>
              <p className="text-xs text-slate-400">Want to cover someone else&apos;s $5 ID check? <Link href="/gift" className="font-semibold text-amber-300 hover:text-amber-200 underline">Send a $5 Career Gift Voucher</Link></p>
            </>
          )}
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
