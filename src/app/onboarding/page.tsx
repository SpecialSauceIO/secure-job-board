'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import Link from 'next/link'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import OnboardingPlanStep from '@/components/OnboardingPlanStep'
import GiftVoucherRedeemCard from '@/components/GiftVoucherRedeemCard'
import {
  activateSandboxCandidateTier,
  activateSandboxEmployerTier,
  getTalentShieldProfessionalContextAction,
} from '@/app/dashboard/actions'
import {
  clearBridgeReturnCookie,
  getPendingBridgeReturnPath,
} from '@/app/signup/actions'
import { BRIDGE_RETURN_STORAGE_KEY, sanitizeBridgeReturnPath } from '@/lib/trusted-origin'

export default function OnboardingPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [statusText, setStatusText] = useState('Loading your onboarding step...')
  const [role, setRole] = useState<'candidate' | 'employer'>('candidate')
  const [email, setEmail] = useState<string>('')
  const [selectedPlan, setSelectedPlan] = useState<string>('')
  const [alreadyPaid, setAlreadyPaid] = useState(false)
  const [giftCode, setGiftCode] = useState<string>('')
  const [pendingBridgePath, setPendingBridgePath] = useState<string | null>(null)
  const [showLocalQaUnlock, setShowLocalQaUnlock] = useState(
    process.env.NODE_ENV === 'development'
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    ) {
      setShowLocalQaUnlock(true)
    }
  }, [])

  const consumeShieldReturnPath = (fallbackPath: string): string => {
    if (typeof window === 'undefined') return fallbackPath
    try {
      const saved = sanitizeBridgeReturnPath(window.sessionStorage.getItem(BRIDGE_RETURN_STORAGE_KEY))
      if (saved) {
        window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY)
        return saved
      }
    } catch {}
    return fallbackPath
  }

  const handleLocalQaRestore = async () => {
    setLoading(true)
    setStatusText('Restoring verified QA access...')
    if (role === 'employer') {
      await activateSandboxEmployerTier('free')
      window.location.href = consumeShieldReturnPath('/dashboard/employer/membership')
    } else {
      await activateSandboxCandidateTier('explorer')
      window.location.href = consumeShieldReturnPath('/dashboard/membership')
    }
  }

  const launchStripeIdentityOrEnterDashboard = async () => {
    try {
      setLoading(true)
      setStatusText('Launching Stripe Identity Verification (Government ID & Selfie)...')
      const idRes = await fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo: '/onboarding?identity=complete' }),
      })
      const idData = await idRes.json().catch(() => ({}))
      if (idRes.ok && idData?.url) {
        window.location.href = idData.url
        return
      }
      console.error('Stripe Identity session error:', idData?.error)
      setLoading(false)
    } catch (err) {
      console.error('Identity session launch error:', err)
            fetch('/api/ops-health', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                error_type: 'CLIENT_IDENTITY_LAUNCH_ERROR',
                message: (err as any)?.message || 'Identity session launch error',
                url: typeof window !== 'undefined' ? window.location.pathname : '/onboarding',
              }),
            }).catch(() => {})
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    async function init() {
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser()
      if (authErr || !user) {
        await supabase.auth.signOut()
        router.replace('/login')
        return
      }
      if (active) setEmail(user.email || '')

      const { data: prof } = await supabase
        .from('profiles')
        .select('id, role, identity_verified, is_verified, structured_skills')
        .eq('id', user.id)
        .maybeSingle()

      if (!prof?.id) {
        await supabase.auth.signOut()
        router.replace('/signup/professional')
        return
      }

      const resolvedRole = (prof?.role || user.user_metadata?.role || 'candidate') as 'candidate' | 'employer'
      if (active) setRole(resolvedRole)

      const params = new URLSearchParams(window.location.search)
      const urlGift = (params.get('gift') || '').trim().toUpperCase()
      let resolvedGiftCode = urlGift.startsWith('SS-GIFT-') ? urlGift : ''
      if (!resolvedGiftCode && typeof window !== 'undefined') {
        try {
          const savedGift = (window.sessionStorage.getItem('ss_gift_voucher_code') || '').trim().toUpperCase()
          if (savedGift.startsWith('SS-GIFT-')) {
            resolvedGiftCode = savedGift
          }
        } catch {}
      }
      if (resolvedGiftCode && active) setGiftCode(resolvedGiftCode)
      const billingStatus = params.get('billing')
      const planParam = (params.get('plan') || '').trim().toLowerCase()
      if (active && !billingStatus && planParam) setSelectedPlan(planParam)
      const sessionId = params.get('session_id') || undefined
      const identityStatus = params.get('identity')

        if (identityStatus === "complete") {
          if (active) setStatusText("Confirming your government ID verification...")
          try {
            const putRes = await fetch("/api/identity/create-session", { method: "PUT" })
            const putData = await putRes.json().catch(() => ({}))
            if (putData?.verified) {
              window.location.href = consumeShieldReturnPath("/dashboard")
              return
            }
          } catch (_) {}
          if (active) {
            setAlreadyPaid(true)
            setLoading(false)
          }
          return
        }

      if (billingStatus === 'success' || billingStatus === 'verify_success') {
        if (active) setStatusText('Recording your plan and preparing ID verification...')
        if (resolvedRole === 'candidate' && planParam) {
          await activateSandboxCandidateTier(planParam as any, sessionId)
          await launchStripeIdentityOrEnterDashboard()
          return
        } else if (resolvedRole === 'employer') {
          const tierParam = (params.get('tier') || '').trim().toLowerCase()
          const resolvedEmpTier = tierParam || planParam
          const empTarget =
            resolvedEmpTier &&
            ['employer_base', 'starter', 'growth', 'enterprise'].includes(resolvedEmpTier)
              ? (resolvedEmpTier as 'employer_base' | 'starter' | 'growth' | 'enterprise')
              : 'free'
          await activateSandboxEmployerTier(empTarget, sessionId)
          await launchStripeIdentityOrEnterDashboard()
          return
        }
      }

      if (resolvedRole === 'candidate') {
        if (Boolean(prof?.identity_verified || prof?.is_verified)) {
          router.replace(consumeShieldReturnPath('/dashboard'))
          return
        }
        const skillsArr = Array.isArray((prof as any)?.structured_skills) ? (prof as any).structured_skills : []
        const hasPaidMeta = skillsArr.some((s: any) => s && typeof s === 'object' && ((s._type === 'ss_candidate_plan' && (s.verifiedExplorerPaid || ['explorer', 'professional', 'prestige'].includes(String(s.tier || '').toLowerCase()))) || (s._ss_meta === true && ['explorer', 'professional', 'prestige', 'pro'].includes(String(s.plan || '').toLowerCase()))))
        if (hasPaidMeta && active) {
          setAlreadyPaid(true)
        }
        // Check if this unverified Professional holds an active, unlocked Verified Hiring Bridge link
        try {
          let candidateBridgePath = ''
          if (typeof window !== 'undefined') {
            candidateBridgePath =
              sanitizeBridgeReturnPath(window.sessionStorage.getItem(BRIDGE_RETURN_STORAGE_KEY)) || ''
          }
          if (!candidateBridgePath) {
            candidateBridgePath = (await getPendingBridgeReturnPath().catch(() => null)) || ''
          }
          if (candidateBridgePath) {
            const tokenMatch = candidateBridgePath.match(/\/(?:hiring-bridge|shield)\/(ss_inv_[A-Za-z0-9_-]+)/)
            if (tokenMatch?.[1]) {
              const bridgeCtx: any = await getTalentShieldProfessionalContextAction(tokenMatch[1]).catch(() => null)
              if (bridgeCtx?.active && !bridgeCtx?.lockedBelowThreshold) {
                if (active) setPendingBridgePath(candidateBridgePath)
              } else {
                if (typeof window !== 'undefined') {
                  try { window.sessionStorage.removeItem(BRIDGE_RETURN_STORAGE_KEY) } catch {}
                }
                clearBridgeReturnCookie().catch(() => {})
              }
            }
          }
        } catch {}
      } else if (resolvedRole === 'employer') {
        const { data: mem } = await supabase
          .from('organization_members')
          .select('organization_id')
          .eq('user_id', user.id)
          .limit(1)
          .maybeSingle()
        if (mem?.organization_id) {
          const { data: org } = await supabase
            .from('organizations')
            .select('verification_status, subscription_tier, subscription_status, description')
            .eq('id', mem.organization_id)
            .single()
          const isFoundingOrg =
            String(org?.subscription_status || '').toLowerCase() === 'founding_launch' ||
            /\[FOUNDING_LAUNCH\]/i.test(String(org?.description || ''))
          const orgPaid = Boolean(
            org?.verification_status === 'verified' ||
              org?.subscription_status === 'active' ||
              isFoundingOrg ||
              (org?.subscription_tier && org.subscription_tier !== 'free')
          )
          if (orgPaid && Boolean(prof?.identity_verified || prof?.is_verified)) {
            router.replace(consumeShieldReturnPath('/dashboard'))
            return
          }
          if (orgPaid && active) {
            setAlreadyPaid(true)
          }
        }
      }

      if (active) setLoading(false)
    }
    init()
    return () => {
      active = false
    }
  }, [router, supabase])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.replace('/login')
  }

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />
      <main className="flex-1 flex flex-col px-4 pt-28 pb-14 sm:pt-32 sm:pb-20">
        {loading ? (
          <div className="my-auto max-w-md mx-auto text-center py-20 px-4">
            <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-300 font-medium">{statusText}</p>
          </div>
        ) : (
          <div className="my-auto w-full space-y-6">
            {role === 'candidate' && pendingBridgePath && (
              <div className="max-w-5xl mx-auto">
                <div className="rounded-2xl border border-emerald-500/50 bg-emerald-950/45 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
                  <div className="space-y-1">
                    <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                      Direct ATS Application · Employer-Covered ID Check
                    </span>
                    <p className="text-sm sm:text-base font-bold text-white">
                      Applying via an Employer&apos;s Direct ATS Role Link?
                    </p>
                    <p className="text-xs sm:text-sm text-slate-300">
                      You do not need to select a paid plan here. Return directly to your role to check 40%+ TrueFit™ alignment and unlock your $0 Employer-Sponsored Real-Person ID check.
                    </p>
                  </div>
                  <Link
                    href={pendingBridgePath}
                    className="shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm transition"
                  >
                    Return to Your $0 Employer-Sponsored Role Check →
                  </Link>
                </div>
              </div>
            )}
            {showLocalQaUnlock && (
              <div className="max-w-3xl mx-auto px-4">
                <div className="rounded-2xl border border-emerald-500/50 bg-emerald-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 block">
                      QA Controls (Local Only)
                    </span>
                    <p className="text-xs text-slate-200 mt-0.5">
                      Account was reset to Unsubscribed during QA. Restore verified access to return to your dashboard.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLocalQaRestore}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition-colors shrink-0 cursor-pointer"
                  >
                    Restore Verified Access &amp; Enter Dashboard →
                  </button>
                </div>
              </div>
            )}
            {role === 'candidate' && !alreadyPaid && (
              <div className="max-w-5xl mx-auto">
                <GiftVoucherRedeemCard
                  initialCode={giftCode}
                  onRedeemed={() => {
                    if (typeof window !== 'undefined') {
                      try { window.sessionStorage.removeItem('ss_gift_voucher_code') } catch {}
                    }
                    setAlreadyPaid(true)
                  }}
                />
              </div>
            )}
            <OnboardingPlanStep
              role={role}
              userEmail={email}
              selectedPlan={selectedPlan}
              onSignOut={handleSignOut}
              alreadyPaid={alreadyPaid}
              onVerifyIdentity={launchStripeIdentityOrEnterDashboard}
            />
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  )
}
