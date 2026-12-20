'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  login,
  requestAccountLoginOtp,
  verifyAccountLoginOtp,
  lookupAccountEmailHint,
  requestBrandedPasswordReset,
  type AccountHintItem,
} from './actions'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { createClient } from '@/utils/supabase/client'
import {
  clearBridgeReturnCookie,
  getPendingBridgeReturnPath,
  persistBridgeReturnCookie,
} from '@/app/signup/actions'
import { BRIDGE_RETURN_STORAGE_KEY, sanitizeBridgeReturnPath } from '@/lib/trusted-origin'

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const urlError = searchParams.get('error')
  const tokenHash = searchParams.get('token_hash')
  const recoveryType = searchParams.get('type')
  const authCode = searchParams.get('code')
  const planParam = (searchParams.get('plan') || '').trim().toLowerCase()
  const nextParam = (searchParams.get('next') || '').trim()
  const urlBridgeNext = sanitizeBridgeReturnPath(nextParam) || ''
  const safeInternalNext =
    nextParam.startsWith('/partners/enroll') || nextParam.startsWith('/dashboard/partner')
      ? nextParam
      : ''
  const [storedBridgeNext, setStoredBridgeNext] = useState<string>(urlBridgeNext)
  const [dismissedBridge, setDismissedBridge] = useState(false)
  const effectiveBridgeNext = dismissedBridge ? '' : urlBridgeNext || storedBridgeNext
  const isBridgeMode = Boolean(effectiveBridgeNext)

  const handleDismissBridgeReturn = () => {
    setDismissedBridge(true)
    setStoredBridgeNext('')
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
        window.localStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
        const cleaned = new URL(window.location.href)
        cleaned.searchParams.delete('next')
        window.history.replaceState({}, '', `${cleaned.pathname}${cleaned.search}`)
      } catch {}
    }
    clearBridgeReturnCookie().catch(() => {})
  }
  const postLoginDestination = effectiveBridgeNext
    ? effectiveBridgeNext
    : safeInternalNext
      ? safeInternalNext
      : planParam === 'explorer' || planParam === 'professional' || planParam === 'prestige'
        ? `/dashboard/membership?select=${encodeURIComponent(planParam)}`
        : planParam === 'employer_verify' || planParam === 'starter' || planParam === 'growth' || planParam === 'enterprise'
          ? `/dashboard/employer/membership?select=${encodeURIComponent(planParam)}`
          : '/dashboard'

  const emailInputRef = useRef<HTMLInputElement>(null)

  const [mode, setMode] = useState<"login" | "otp" | "reset" | "lookup" | "new_password">("login")
  const [loginEmail, setLoginEmail] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [otpCode, setOtpCode] = useState("")
  const [otpMaskedEmail, setOtpMaskedEmail] = useState("")
  const [selectedHintBadge, setSelectedHintBadge] = useState<string | null>(null)
  const [resetEmail, setResetEmail] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [ newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [lookupRole, setLookupRole] = useState<'candidate' | 'employer'>('employer')
  const [lookupQuery, setLookupQuery] = useState('')
  const [lookupHintItems, setLookupHintItems] = useState<AccountHintItem[]>([])
  const [sendingToken, setSendingToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isVerifyingToken, setIsVerifyingToken] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  useEffect(() => {
    const supabase = createClient()

    const verifyIncomingRecoveryToken = async () => {
      if (tokenHash && recoveryType === 'recovery') {
        setIsVerifyingToken(true)
        setMode('new_password')
        setFeedback(null)

        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery',
        })

        setIsVerifyingToken(false)
        if (error) {
          setFeedback({
            type: 'error',
            text:
              'This password recovery link has expired or was already used. Please request a fresh link below.',
          })
          setMode('reset')
        } else {
          setFeedback({
            type: 'success',
            text: '✓ Identity verified! Enter your new password below.',
          })
        }
        return
      }

      if (authCode) {
        setIsVerifyingToken(true)
        setMode('new_password')
        const { error } = await supabase.auth.exchangeCodeForSession(authCode)
        setIsVerifyingToken(false)
        if (!error) {
          setFeedback({
            type: 'success',
            text: '✓ Recovery session verified! Choose your new password below.',
          })
        }
      }
    }

    verifyIncomingRecoveryToken()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('new_password')
        setFeedback({
          type: 'success',
          text: '✓ Recovery session active! Enter your new password below.',
        })
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [tokenHash, recoveryType, authCode])

  useEffect(() => {
    let active = true
    async function syncPendingBridge() {
      if (urlBridgeNext) {
        if (typeof window !== 'undefined') {
          try { window.sessionStorage.setItem(BRIDGE_RETURN_STORAGE_KEY, urlBridgeNext) } catch {}
        }
        persistBridgeReturnCookie(urlBridgeNext).catch(() => {})
        return
      }
      let recovered = ''
      if (typeof window !== 'undefined') {
        try {
          recovered = sanitizeBridgeReturnPath(window.sessionStorage.getItem(BRIDGE_RETURN_STORAGE_KEY)) || ''
        } catch {}
      }
      if (!recovered) {
        recovered = (await getPendingBridgeReturnPath().catch(() => null)) || ''
      }
      if (recovered && active) {
        setStoredBridgeNext(recovered)
      }
    }
    syncPendingBridge()
    return () => { active = false }
  }, [urlBridgeNext])

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetEmail || !resetEmail.includes('@')) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' })
      return
    }

    setIsLoading(true)
    setFeedback(null)

    const res = await requestBrandedPasswordReset(
      resetEmail.trim(),
      window.location.origin,
      false
    )

    if (res?.error) {
      setFeedback({ type: 'error', text: res.error })
    } else {
      setFeedback({
        type: 'success',
        text:
          res?.message ||
          'Branded Special Sauce password reset link sent! Check your inbox.',
      })
      setResetEmail('')
    }
    setIsLoading(false)
  }

  const handleSendResetToMatchedHint = async (item: AccountHintItem) => {
    setSendingToken(item.encryptedToken)
    const res = await requestBrandedPasswordReset(
      item.encryptedToken,
      window.location.origin,
      true
    )
    setSendingToken(null)

    if (res?.error) {
      setFeedback({ type: 'error', text: res.error })
    } else {
      setFeedback({
        type: 'success',
        text:
          res?.message ||
          `✓ Sent branded recovery link to ${item.maskedEmail}!`,
      })
    }
  }

  const handleSelectHintForLogin = (item: AccountHintItem) => {
    setSelectedHintBadge(item.maskedEmail)
    setFeedback(null)
    setMode('login')
    setTimeout(() => {
      emailInputRef.current?.focus()
    }, 80)
  }

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      setFeedback({
        type: 'error',
        text: 'Password must be at least 6 characters long.',
      })
      return
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        text: 'Passwords do not match. Please double-check both fields.',
      })
      return
    }

    setIsLoading(true)
    setFeedback(null)

    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })

    if (error) {
      setFeedback({ type: 'error', text: error.message })
      setIsLoading(false)
    } else {
      setFeedback({
        type: 'success',
        text: '✓ Password updated! Redirecting you to your workspace...',
      })
      setTimeout(() => {
        router.replace(postLoginDestination)
        router.refresh()
      }, 900)
    }
  }

  const handleInitiateLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setFeedback(null)

    const res = await requestAccountLoginOtp(loginEmail, loginPassword, rememberMe, effectiveBridgeNext || safeInternalNext)
    setIsLoading(false)

    if (!res.success) {
      setFeedback({
        type: "error",
        text: res.error || "Invalid email or password.",
      })
      return
    }

    if ((res as any).bypassedOtp) {
      const shouldClearBridge = Boolean((res as any).clearBridgeReturn)
      if (shouldClearBridge && typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
          window.localStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
        } catch {}
      }
      setFeedback({
        type: "success",
        text: !shouldClearBridge && isBridgeMode
          ? "✓ Session verified! Returning directly to your Protected Role..."
          : safeInternalNext
          ? "✓ Session verified! Continuing to Institutional Enrollment..."
          : "✓ Session verified! Redirecting to your workspace...",
      })
      const dest = shouldClearBridge
        ? res.redirectTo || '/dashboard'
        : safeInternalNext || res.redirectTo || postLoginDestination
      window.location.assign(dest)
      return
    }

    setOtpMaskedEmail(res.maskedEmail || loginEmail)
    setOtpCode("")
    setMode("otp")
    setFeedback({
      type: "success",
      text: res.routedToFallback
        ? "✓ 6-digit verification code generated for " + (res.maskedEmail || loginEmail) + " (routed to your test inbox)."
        : "✓ We sent a 6-digit verification code to " + (res.maskedEmail || loginEmail) + ".",
    })
  }

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setFeedback(null)

    const res = await verifyAccountLoginOtp(otpCode, rememberMe, effectiveBridgeNext)
    if (!res.success) {
      setIsLoading(false)
      setFeedback({
        type: "error",
        text: res.error || "Invalid 6-digit verification code.",
      })
      return
    }

    const shouldClearBridge = Boolean((res as any).clearBridgeReturn)
    if (shouldClearBridge && typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
        window.localStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
      } catch {}
    }
    setFeedback({
      type: "success",
      text: !shouldClearBridge && isBridgeMode
        ? "✓ 2-Step Verification complete! Returning directly to your Protected Role..."
        : "✓ 2-Step Verification complete! Redirecting to your workspace...",
    })
    router.replace(
      shouldClearBridge
        ? res.redirectTo || '/dashboard'
        : safeInternalNext || res.redirectTo || postLoginDestination
    )
    router.refresh()
  }

  const handleUsernameLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setFeedback(null)
    setLookupHintItems([])

    const res = await lookupAccountEmailHint(lookupRole, lookupQuery)
    if (!res.found) {
      setFeedback({ type: 'error', text: res.message })
    } else {
      setFeedback({ type: 'success', text: res.message })
      setLookupHintItems(res.hintItems || [])
    }
    setIsLoading(false)
  }

  return (
    <div className={`w-full max-w-md rounded-2xl bg-[#0b1220] p-5 sm:p-9 shadow-2xl border border-slate-800 border-t-2 ${isBridgeMode ? 'border-t-emerald-500' : 'border-t-sky-500'}`}>
      <div className="text-center mb-7">
        {isBridgeMode ? (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider mb-3">
            <span>Verified Hiring Bridge · Direct Return to Role</span>
            <button
              type="button"
              onClick={handleDismissBridgeReturn}
              title="Dismiss direct role return"
              className="rounded-full bg-emerald-950/70 hover:bg-emerald-900 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200 hover:text-white transition cursor-pointer"
            >
              ✕
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-[11px] font-extrabold uppercase tracking-wider mb-3">
            2-Step Secured Sign-In
          </span>
        )}
        <h1 className="text-2xl font-extrabold text-white tracking-tight">
          {mode === 'new_password'
            ? 'Choose a New Password'
            : mode === 'reset'
            ? 'Reset Your Password'
            : mode === "lookup"
            ? "Find Your Account Email"
            : mode === "otp"
            ? "Enter 6-Digit Security Code"
            : isBridgeMode
            ? "Sign In to Continue to Role"
            : "Welcome Back"}
        </h1>
        <p className="mt-2 text-sm text-slate-400 font-medium">
          {mode === 'new_password'
            ? 'Enter and confirm your new Special Sauce password below.'
            : mode === 'reset'
            ? 'We will send a branded Special Sauce recovery link to your email.'
            : mode === "lookup"
            ? "Look up a privacy-masked hint of the email linked to your account."
            : mode === "otp"
            ? "Enter the 6-digit code sent to " + (otpMaskedEmail || "your email") + "."
            : isBridgeMode
            ? "Sign in with your Professional account and you’ll be returned directly to this Protected Role."
            : "Sign in to your Employer or Professional workspace."}
        </p>
      </div>

      {/* URL Error Banner */}
      {mode === 'login' && urlError && !feedback && (
        <div className="mb-6 p-4 rounded-xl bg-rose-950/50 text-rose-200 border border-rose-500/40 text-xs font-extrabold space-y-2">
          <p>{urlError}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setMode('reset')
                setFeedback(null)
              }}
              className="text-sky-400 hover:underline cursor-pointer"
            >
              Reset your password →
            </button>
            <span className="text-slate-600">•</span>
            <button
              type="button"
              onClick={() => {
                setMode('lookup')
                setFeedback(null)
              }}
              className="text-sky-400 hover:underline cursor-pointer"
            >
              Forgot which email you used? →
            </button>
          </div>
        </div>
      )}

      {/* Selected Hint Reminder Banner on Sign-In Screen */}
      {mode === 'login' && selectedHintBadge && (
        <div className="mb-6 p-3.5 rounded-xl bg-sky-950/40 text-sky-200 border border-sky-500/40 text-xs font-bold flex items-center justify-between gap-2">
          <span>
            Account Hint:{' '}
            <strong className="font-mono text-sky-300">
              {selectedHintBadge}
            </strong>{' '}
            (type full email below)
          </span>
          <button
            type="button"
            onClick={() => setSelectedHintBadge(null)}
            className="text-slate-400 hover:text-white font-black cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Interactive Feedback Banner & Actionable Matched Account Cards */}
      {feedback && (
        <div
          className={`mb-6 p-4 rounded-xl text-xs font-extrabold border space-y-3 ${
            feedback.type === 'error'
              ? 'bg-rose-950/50 text-rose-200 border-rose-500/40'
              : 'bg-emerald-950/40 text-emerald-200 border-emerald-500/40'
          }`}
        >
          <p className="leading-relaxed">{feedback.text}</p>

          {mode === 'lookup' && lookupHintItems.length > 0 && (
            <div className="pt-1 space-y-2">
              {lookupHintItems.map((item) => (
                <div
                  key={item.encryptedToken}
                  className="p-3 rounded-xl bg-[#0f172a] border border-emerald-500/40 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-black text-white">
                      {item.maskedEmail}
                    </span>
                    <span className="text-[10px] font-sans font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                      {item.roleLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={sendingToken === item.encryptedToken}
                      onClick={() => handleSendResetToMatchedHint(item)}
                      className="py-1.5 px-2.5 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[11px] font-extrabold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {sendingToken === item.encryptedToken
                        ? 'Sending Link...'
                        : '✉ Send Reset Link'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectHintForLogin(item)}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-extrabold transition-colors cursor-pointer"
                    >
                      Sign In with This →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'new_password' ? (
        isVerifyingToken ? (
          <div className="py-8 text-center space-y-3">
            <div className="inline-block w-6 h-6 border-2 border-slate-700 border-t-sky-500 rounded-full animate-spin" />
            <p className="text-xs font-bold text-slate-400">
              Verifying your Special Sauce security token...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSaveNewPassword} className="space-y-5">
            <div>
              <label
                htmlFor="new-password"
                className="block text-sm font-bold text-slate-200 mb-1.5"
              >
                New Password
              </label>
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm transition-all"
                placeholder="At least 6 characters"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-sm font-bold text-slate-200 mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm transition-all"
                placeholder="Re-enter your new password"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center rounded-xl bg-[#0077D4] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-500 transition-all disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? 'Updating Password...' : 'Save New Password & Sign In →'}
            </button>
          </form>
        )
      ) : mode === 'reset' ? (
        <form onSubmit={handlePasswordReset} className="space-y-6">
          <div>
            <label
              htmlFor="reset-email"
              className="block text-sm font-bold text-slate-200 mb-1.5"
            >
              Account Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg
                  className="h-5 w-5 text-slate-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"
                  />
                </svg>
              </div>
              <input
                id="reset-email"
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] pl-10 pr-4 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm transition-all"
                placeholder="name@company.com"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center rounded-xl bg-[#0077D4] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-500 transition-all disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? 'Sending Reset Link...' : 'Send Password Reset Link →'}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setFeedback(null)
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ← Back to Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('lookup')
                  setFeedback(null)
                }}
                className="text-sky-400 hover:underline cursor-pointer"
              >
                Forgot which email you used?
              </button>
            </div>
          </div>
        </form>
      ) : mode === 'lookup' ? (
        <form onSubmit={handleUsernameLookup} className="space-y-5">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0f172a] border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setLookupRole('employer')
                setFeedback(null)
                setLookupHintItems([])
              }}
              className={`py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                lookupRole === 'employer'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Employer Account
            </button>
            <button
              type="button"
              onClick={() => {
                setLookupRole('candidate')
                setFeedback(null)
                setLookupHintItems([])
              }}
              className={`py-2 px-3 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                lookupRole === 'candidate'
                  ? 'bg-[#0077D4] text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Professional Account
            </button>
          </div>

          <div>
            <label
              htmlFor="lookup-query"
              className="block text-sm font-bold text-slate-200 mb-1.5"
            >
              {lookupRole === 'employer'
                ? 'Company Domain or Organization Name'
                : 'Your Full Name (as listed on your resume)'}
            </label>
            <input
              id="lookup-query"
              type="text"
              required
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm transition-all"
              placeholder={
                lookupRole === 'employer'
                  ? 'e.g. acmecorp.com or Acme Corp'
                  : 'e.g. Alex Rivera'
              }
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              🔒 For your security, only a masked email hint (e.g.,{' '}
              <code className="font-mono">a***a@gmail.com</code>) is displayed.
            </p>
          </div>

          <div className="flex flex-col gap-3 pt-1">
            <button
              type="submit"
              disabled={isLoading}
              className={`w-full flex justify-center items-center rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer ${lookupRole === 'employer' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-[#0077D4] hover:bg-sky-500'}`}
            >
              {isLoading ? 'Searching...' : 'Look Up Account Email Hint →'}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setFeedback(null)
                  setLookupHintItems([])
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ← Back to Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset')
                  setFeedback(null)
                }}
                className="text-sky-400 hover:underline cursor-pointer"
              >
                Reset password instead →
              </button>
            </div>
          </div>
        </form>
      ) : mode === "otp" ? (
        <form onSubmit={handleVerifyLoginOtp} className="space-y-5">
          <div>
            <label
              htmlFor="otp-code"
              className="block text-xs font-extrabold uppercase tracking-wider text-slate-300 mb-2 text-center"
            >
              6-Digit Email Verification Code
            </label>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              autoFocus
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="block w-full rounded-xl border-2 border-slate-700 bg-[#0f172a] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || otpCode.length !== 6}
            className={`w-full flex justify-center items-center rounded-xl px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer ${isBridgeMode ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-[#0077D4] hover:bg-sky-500'}`}
          >
            {isLoading
              ? "Verifying 6-Digit Code..."
              : isBridgeMode
                ? "Verify 6-Digit Code & Return to Role →"
                : "Verify 6-Digit Code & Sign In →"}
          </button>

          <div className="flex items-center justify-between pt-2 text-xs font-bold">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setMode("login")
                setFeedback(null)
                setOtpCode("")
              }}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              ← Back to Email / Password
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleInitiateLoginOtp}
              className="text-sky-400 hover:underline cursor-pointer"
            >
              Resend 6-Digit Code
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleInitiateLoginOtp} className="space-y-6">
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="email"
                  className="block text-sm font-bold text-slate-200"
                >
                  Email Address
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("lookup")
                    setFeedback(null)
                  }}
                  className="text-xs font-bold text-slate-400 hover:text-sky-400 hover:underline cursor-pointer"
                >
                  Forgot email?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg
                    className="h-5 w-5 text-slate-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"
                    />
                  </svg>
                </div>
                <input
                  ref={emailInputRef}
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] pl-10 pr-4 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm transition-all"
                  placeholder={
                    selectedHintBadge
                      ? "Enter full email for " + selectedHintBadge
                      : "name@company.com"
                  }
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-sm font-bold text-slate-200"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("reset")
                    setFeedback(null)
                  }}
                  className="text-xs font-bold text-sky-400 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg
                    className="h-5 w-5 text-slate-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] pl-10 pr-16 py-2.5 text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:text-sm transition-all"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs font-extrabold text-slate-400 hover:text-sky-400 cursor-pointer"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

                  <div className="flex items-center justify-between pt-1">
                    <label
                      htmlFor="remember-me"
                      className="flex items-center gap-2.5 cursor-pointer select-none group"
                    >
                      <input
                        id="remember-me"
                        name="rememberMe"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-600 bg-[#0f172a] text-sky-500 focus:ring-sky-500 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-slate-300 group-hover:text-white">
                        Keep me signed in
                      </span>
                    </label>
                    <span className="text-[11px] font-medium text-slate-400">
                      {rememberMe ? "Stays signed in for 30 days" : "12-hour security timeout"}
                    </span>
                  </div>
          </div>

          <div className="flex flex-col gap-4 pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center items-center rounded-xl bg-[#0077D4] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-500 transition-all disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? "Verifying & Sending 6-Digit Code..." : "Sign In Securely (2-Step OTP) →"}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-800"></div>
              <span className="shrink-0 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider">
                Or
              </span>
              <div className="flex-grow border-t border-slate-800"></div>
            </div>

            <Link
              href={
                effectiveBridgeNext
                  ? `/signup/professional?next=${encodeURIComponent(effectiveBridgeNext)}`
                  : planParam
                    ? `/signup?plan=${encodeURIComponent(planParam)}`
                    : "/signup"
              }
              className="w-full flex justify-center items-center rounded-xl bg-[#0f172a] px-4 py-3 text-sm font-bold text-slate-200 border border-slate-700 hover:border-slate-500 hover:text-white transition-all"
            >
              {isBridgeMode ? "Create a Free Account for This Role" : "Create a New Account"}
            </Link>
          </div>
        </form>
      )}
    </div>
  )
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-white overflow-x-clip">
      <PublicHeader />
      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-8 sm:pt-32 sm:pb-20">
        <div className="my-auto w-full flex flex-col items-center">
          <Suspense
            fallback={
              <div className="w-full max-w-md rounded-2xl bg-[#0b1220] p-5 sm:p-9 shadow-2xl border border-slate-800 text-center text-xs font-bold text-slate-400">
                Loading secure sign-in...
              </div>
            }
          >
            <LoginContent />
          </Suspense>

          <p className="mt-8 text-center text-xs text-slate-400 font-medium px-4">
            By continuing, you agree to Special Sauce&apos;s{' '}
            <Link href="/terms" className="text-sky-400 hover:underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-sky-400 hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
