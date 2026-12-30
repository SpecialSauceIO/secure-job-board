'use client'
import { requestAccountSignupOtp, verifyAccountSignupOtp } from '@/app/signup/actions'
import { useShiftGateSession } from '@shiftgate/connect/react'
import { ShiftGateTrapLayer } from '@/components/ShiftGateTrapLayer'
import {
  EMPLOYER_WORK_EMAIL_ERROR,
  isBasicEmailSyntaxValid,
  isInstantBlockedEmployerDomain,
} from '@/lib/employer-domain-client'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { trackAdConversion } from '@/components/MarketingPixels'
import { useState, useEffect, useRef, use } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'

export default function EmployerSignupPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; plan?: string; step?: string; next?: string; code?: string }>
}) {
  const resolvedParams = use(searchParams)
  const partnerCode = ''
  const partnerEnrollNext = ''
  const selectedPlan =
    resolvedParams.plan === 'employer_base' ||
    resolvedParams.plan === 'employer_base_plus_role' ||
    resolvedParams.plan === 'practice_mode' ||
    resolvedParams.plan === 'starter' ||
    resolvedParams.plan === 'growth' ||
    resolvedParams.plan === 'enterprise'
      ? resolvedParams.plan
      : ''
  const nextPath =
    typeof resolvedParams.next === 'string' &&
    (resolvedParams.next.startsWith('/apply/') ||
      resolvedParams.next.startsWith('/hiring-bridge/') ||
      resolvedParams.next.startsWith('/shield/'))
      ? resolvedParams.next
      : ''
  const router = useRouter()
  const { handshake: sgHandshake, acquireToken: acquireShiftGateToken } =
    useShiftGateSession()

  const [step, setStep] = useState<'credentials' | 'otp'>(
    resolvedParams.step === 'otp' ? 'otp' : 'credentials'
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [emailTouched, setEmailTouched] = useState(false)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [checkingDomain, setCheckingDomain] = useState(false)
  const checkSeqRef = useRef(0)
  const [otpCode, setOtpCode] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [routedToFallback, setRoutedToFallback] = useState(false)
  const [existingAccountSignIn, setExistingAccountSignIn] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(resolvedParams.message || '')
  const [infoMsg, setInfoMsg] = useState('')

  const effectiveSignupPlan = selectedPlan || 'practice_mode'

  useEffect(() => {
    if (partnerCode && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem('ss_institutional_code', partnerCode)
      } catch {}
    }
    if (nextPath && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem('ss_shield_return_to', nextPath)
      } catch {}
    }
    if (step === 'otp' || isSubmitting) return
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || !data?.user) return
      const { data: prof } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle()
      if (!prof?.id) {
        await supabase.auth.signOut()
        return
      }
      router.replace(
        partnerEnrollNext ||
          (partnerCode ? `/onboarding?code=${encodeURIComponent(partnerCode)}` : '/dashboard')
      )
    })
  }, [router, selectedPlan, step, isSubmitting, partnerCode, partnerEnrollNext, nextPath])

  const runServerDomainCheck = async (value: string) => {
    const seq = ++checkSeqRef.current
    setCheckingDomain(true)
    try {
      const sgToken = await acquireShiftGateToken()
      const res = await fetch('/api/auth/check-employer-domain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sgToken ? { 'x-shiftgate-token': sgToken } : {}),
        },
        body: JSON.stringify({ email: value }),
      })
      const data = await res.json().catch(() => ({ allowed: true }))
      if (seq !== checkSeqRef.current) return
      if (data && data.allowed === false) {
        setEmailError(data.message || EMPLOYER_WORK_EMAIL_ERROR)
      } else {
        setEmailError('')
      }
    } catch {
      if (seq === checkSeqRef.current) setEmailError('')
    } finally {
      if (seq === checkSeqRef.current) setCheckingDomain(false)
    }
  }

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setEmail(val)
    checkSeqRef.current += 1
    setCheckingDomain(false)

    // Never evaluate or show Rose domain warnings while typing before first blur or submit
    if (!emailTouched && !submitAttempted) {
      return
    }

    const trimmed = val.trim().toLowerCase()
    if (!trimmed) {
      setEmailError('')
      return
    }
    if (isBasicEmailSyntaxValid(trimmed) && !isInstantBlockedEmployerDomain(trimmed)) {
      setEmailError('')
    }
  }

  const handleEmailBlur = () => {
    setEmailTouched(true)
    const trimmed = email.trim().toLowerCase()
    if (!trimmed) {
      setEmailError('')
      return
    }
    if (!isBasicEmailSyntaxValid(trimmed)) {
      setEmailError('Please enter a valid company email address (you@yourcompany.com).')
      return
    }
    if (isInstantBlockedEmployerDomain(trimmed)) {
      setEmailError(EMPLOYER_WORK_EMAIL_ERROR)
      return
    }
    setEmailError('')
    void runServerDomainCheck(trimmed)
  }

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitAttempted(true)
    const trimmed = email.trim().toLowerCase()
    if (!isBasicEmailSyntaxValid(trimmed)) {
      setEmailError('Please enter a valid company email address (you@yourcompany.com).')
      return
    }
    if (isInstantBlockedEmployerDomain(trimmed)) {
      setEmailError(EMPLOYER_WORK_EMAIL_ERROR)
      return
    }
    if (emailError) return

    setErrorMsg('')
    setInfoMsg('')
    setIsSubmitting(true)
    try {
      const sgToken = await acquireShiftGateToken()
      const res = await requestAccountSignupOtp(
        trimmed,
        password,
        'employer',
        effectiveSignupPlan,
        partnerEnrollNext || nextPath,
        sgToken || undefined
      )
      if (!res.success) {
        setErrorMsg(res.error || 'Unable to send verification code.')
        setIsSubmitting(false)
        return
      }
      if ((res as any).bypassedOtp) {
        if (!res.existingAccountSignIn) {
          trackAdConversion('CompleteRegistration', {
            role: 'employer',
            plan: effectiveSignupPlan,
          })
        }
        const dest =
          partnerEnrollNext ||
          (partnerCode
            ? `/onboarding?code=${encodeURIComponent(partnerCode)}`
            : (res as any).redirectTo || '/dashboard')
        window.location.assign(dest)
        return
      }
      if (!res.existingAccountSignIn) {
        trackAdConversion('Lead', {
          role: 'employer',
          plan: effectiveSignupPlan,
        })
      }
      setMaskedEmail(res.maskedEmail || trimmed)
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
      const res = await verifyAccountSignupOtp(otpCode)
      if (!res.success) {
        setErrorMsg(res.error || 'Invalid 6-digit verification code.')
        setIsSubmitting(false)
        return
      }
      if (!existingAccountSignIn) {
        trackAdConversion('CompleteRegistration', {
          role: 'employer',
          plan: effectiveSignupPlan,
        })
      }
      const destination =
        partnerEnrollNext ||
        (partnerCode
          ? `/onboarding?code=${encodeURIComponent(partnerCode)}`
          : res.redirectTo || '/dashboard')
      router.replace(destination)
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
      const sgToken = await acquireShiftGateToken()
      const res = await requestAccountSignupOtp(
        email,
        password,
        'employer',
        effectiveSignupPlan,
        partnerEnrollNext || nextPath,
        sgToken || undefined
      )
      if (res.success)
        setInfoMsg('A fresh 6-digit verification code has been sent to your work email.')
      else setErrorMsg(res.error || 'Could not resend verification code.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const showEmailWarning = Boolean((emailTouched || submitAttempted) && emailError)

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-white overflow-x-clip">
      <ShiftGateTrapLayer handshake={sgHandshake} />
      <PublicHeader />
      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-8 sm:pt-32 sm:pb-20">
        <div className="my-auto w-full max-w-md rounded-2xl bg-[#0b1220] p-6 sm:p-9 shadow-2xl border border-slate-800 border-t-2 border-t-emerald-500">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              {step === 'otp' ? 'Verify Your Work Email' : 'Employer Sign Up'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400">
              {step === 'otp'
                ? `Enter the 6-digit code sent to ${maskedEmail || email || 'your work email'}.`
                : 'Start with a free $0 workspace test-drive using your company email—no credit card required.'}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 p-3.5 bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs font-bold rounded-xl text-center">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mb-5 p-3.5 bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 text-xs font-bold rounded-xl text-center">
              {infoMsg}
            </div>
          )}

          {step === 'credentials' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <input type="hidden" name="plan" value={effectiveSignupPlan} />
              <div>
                <label htmlFor="email" className="block text-sm font-bold text-slate-200 mb-1.5">
                  Work Email Address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={handleEmailChange}
                  onBlur={handleEmailBlur}
                  className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                  placeholder="you@yourcompany.com"
                />
                {showEmailWarning && (
                  <p
                    role="alert"
                    data-employer-domain-warning="true"
                    className="mt-2 text-xs text-rose-400 font-semibold leading-relaxed"
                  >
                    {emailError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-bold text-slate-200 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 pr-16 py-2.5 text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 sm:text-sm"
                    placeholder="At least 6 characters"
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev: boolean) => !prev)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs font-extrabold text-slate-400 hover:text-emerald-400 cursor-pointer"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={showEmailWarning || checkingDomain || isSubmitting}
                  className={`w-full flex justify-center items-center rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all ${
                    showEmailWarning || checkingDomain || isSubmitting
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 cursor-pointer'
                  }`}
                >
                  {isSubmitting
                    ? 'Sending 6-Digit Code...'
                    : checkingDomain
                      ? 'Checking Work Domain...'
                      : 'Try the Workspace Free ($0 • No Card) →'}
                </button>
              </div>

              <p className="text-[11px] text-center text-slate-400 leading-relaxed">
                $99/mo Employer Workspace + $149 per active 30-day role when you go live. By signing up, you agree to our{' '}
                <Link href="/terms" className="underline hover:text-slate-200">
                  Terms
                </Link>{' '}
                and{' '}
                <Link href="/privacy" className="underline hover:text-slate-200">
                  Privacy Policy
                </Link>
                .
              </p>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              {existingAccountSignIn && (
                <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs font-bold text-emerald-200">
                  Existing account recognized. Enter the 6-digit code sent to your email to sign in.
                </div>
              )}
              {routedToFallback && (
                <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs font-bold text-amber-200">
                  Test address detected: 6-digit code routed to the designated test inbox.
                </div>
              )}
              <div>
                <label
                  htmlFor="otp"
                  className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-1.5 text-center"
                >
                  6-Digit Email Verification Code
                </label>
                <input
                  id="otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="block w-full rounded-xl border-2 border-slate-700 bg-[#0f172a] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || otpCode.length !== 6}
                className="w-full flex justify-center items-center rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-500 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Verifying Code...' : 'Verify Code & Continue →'}
              </button>
              <div className="flex items-center justify-between pt-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isSubmitting}
                  className="text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  Resend 6-digit code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials')
                    setErrorMsg('')
                    setInfoMsg('')
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  ← Change email
                </button>
              </div>
            </form>
          )}
        </div>
        <div className="mt-6 text-center space-y-2">
          <p className="text-xs text-slate-400">
            Already have an account?{' '}
            <Link
              href={
                nextPath
                  ? `/login?next=${encodeURIComponent(nextPath)}`
                  : selectedPlan
                    ? `/login?plan=${selectedPlan}`
                    : '/login'
              }
              className="font-bold text-emerald-400 hover:text-emerald-300"
            >
              Sign in
            </Link>
          </p>
          <p className="text-xs text-slate-400">
            Joining as a Professional?{' '}
            <Link
              href="/signup/professional"
              className="font-semibold text-sky-400 hover:text-sky-300 underline"
            >
              Join as a Professional ($5 once)
            </Link>
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
