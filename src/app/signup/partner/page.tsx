'use client'

import { useState, useEffect, use } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { requestAccountSignupOtp, verifyAccountSignupOtp } from '@/app/signup/actions'
import { sanitizePartnerReturnPath } from '@/lib/trusted-origin'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export default function PartnerSignupPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; tier?: string; step?: string; next?: string }>
}) {
  const resolvedParams = use(searchParams)
  const rawTier = (resolvedParams.tier || '').trim().toLowerCase()
  const validTier =
    rawTier === 'campus_pilot' || rawTier === 'regional_pack' || rawTier === 'workforce_board_pack'
      ? rawTier
      : ''
  const defaultEnrollPath = validTier
    ? `/partners/enroll?tier=${encodeURIComponent(validTier)}`
    : '/partners/enroll'
  const partnerDestination =
    sanitizePartnerReturnPath(resolvedParams.next) || defaultEnrollPath

  const router = useRouter()
  const [step, setStep] = useState<'credentials' | 'otp'>(
    resolvedParams.step === 'otp' ? 'otp' : 'credentials'
  )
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
    if (step === 'otp' || isSubmitting) return
    const supabase = createClient()
    supabase.auth.getUser().then(({ data, error }) => {
      if (error || !data?.user) return
      router.replace(partnerDestination)
    })
  }, [router, partnerDestination, step, isSubmitting])

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setInfoMsg('')
    setIsSubmitting(true)
    try {
      const res = await requestAccountSignupOtp(
        email,
        password,
        'partner',
        '',
        partnerDestination
      )
      if (!res.success) {
        setErrorMsg(res.error || 'Unable to send verification code.')
        setIsSubmitting(false)
        return
      }
      if ((res as any).bypassedOtp) {
        const dest = (res as any).redirectTo || partnerDestination
        window.location.assign(dest)
        return
      }
      setMaskedEmail(res.maskedEmail || email)
      setRoutedToFallback(Boolean(res.routedToFallback))
      setExistingAccountSignIn(Boolean(res.existingAccountSignIn))
      setOtpCode('')
      setStep('otp')
    } catch {
      setErrorMsg('Network error while requesting verification code.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setInfoMsg('')
    setIsSubmitting(true)
    try {
      const res = await verifyAccountSignupOtp(otpCode, partnerDestination)
      if (!res.success) {
        setErrorMsg(res.error || 'Invalid 6-digit verification code.')
        setIsSubmitting(false)
        return
      }
      router.replace(res.redirectTo || partnerDestination)
      router.refresh()
    } catch {
      setErrorMsg('Network error verifying code.')
      setIsSubmitting(false)
    }
  }

  const handleResendOtp = async () => {
    if (!email || !password) return
    setErrorMsg('')
    setInfoMsg('')
    setIsSubmitting(true)
    try {
      const res = await requestAccountSignupOtp(
        email,
        password,
        'partner',
        '',
        partnerDestination
      )
      if (res.success) {
        setInfoMsg('A fresh 6-digit verification code has been sent to your email.')
      } else {
        setErrorMsg(res.error || 'Could not resend verification code.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const loginHref = `/login?next=${encodeURIComponent(partnerDestination)}`

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />

      <main className="flex-1 flex flex-col items-center justify-center px-4 pt-28 pb-16 sm:px-6 sm:pt-32">
        <div className="w-full max-w-lg rounded-3xl bg-[#0b1220] border border-slate-800 shadow-2xl overflow-hidden">
          <div className="px-6 py-7 sm:px-8 bg-[#0f172a]/90 border-b border-slate-800 text-center space-y-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              Workforce &amp; Education Partners
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {step === 'otp' ? 'Confirm Your Email' : 'Create Your Partner Account'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              For accredited colleges, universities, technical institutes, public workforce boards, and veteran transition programs. After confirming your email, you&apos;ll continue directly to Institutional Enrollment.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200 font-medium">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl border border-sky-500/40 bg-sky-950/40 px-4 py-3 text-xs text-sky-200 font-medium">
                {infoMsg}
              </div>
            )}

            {step === 'credentials' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-300">
                    Official Organization Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="director@college.edu or coordinator@workforce.gov"
                    className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-300">
                    Password (minimum 6 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a secure password"
                      className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-3 pr-16 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-5 py-3.5 text-sm font-black text-slate-950 transition-colors cursor-pointer"
                >
                  {isSubmitting
                    ? 'Sending 6-Digit Verification Code...'
                    : 'Send Verification Code & Continue →'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 text-xs text-slate-300 space-y-1">
                  <p>
                    We sent a 6-digit verification code to{' '}
                    <strong className="text-white">{maskedEmail || email}</strong>.
                  </p>
                  {existingAccountSignIn && (
                    <p className="text-sky-300">
                      Existing account detected—confirming this code will sign you in and continue straight to Institutional Enrollment.
                    </p>
                  )}
                  {routedToFallback && (
                    <p className="text-amber-300">
                      Test domain detected: check the configured test inbox for your 6-digit code.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-300">
                    6-Digit Verification Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.35em] text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || otpCode.length !== 6}
                  className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-5 py-3.5 text-sm font-black text-slate-950 transition-colors cursor-pointer"
                >
                  {isSubmitting
                    ? 'Verifying & Continuing to Enrollment...'
                    : 'Verify & Continue to Institutional Enrollment →'}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('credentials')
                      setErrorMsg('')
                    }}
                    className="text-slate-400 hover:text-white font-semibold cursor-pointer"
                  >
                    ← Change Email
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleResendOtp}
                    className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                  >
                    Resend 6-Digit Code
                  </button>
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-slate-800 text-center space-y-2 text-xs">
              <div>
                <Link
                  href={loginHref}
                  className="text-sky-400 hover:text-sky-300 font-bold transition-colors"
                >
                  Already have a Partner account? Sign in →
                </Link>
              </div>
              <div>
                <Link
                  href="/partners"
                  className="text-slate-400 hover:text-white font-medium transition-colors"
                >
                  ← Back to Workforce &amp; Education Partners Overview
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  )
}
