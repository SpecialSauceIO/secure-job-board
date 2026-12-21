'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LegalNameRecheckModal({
  currentLegalName,
  returnPath,
  variant = 'inline',
  lastRecheckedAt,
}: {
  currentLegalName?: string | null
  returnPath: '/dashboard/profile' | '/dashboard/membership'
  variant?: 'inline' | 'card'
  lastRecheckedAt?: string | null
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'info'
    text: string
  } | null>(null)

  // Handle return from $5 Legal Name Change Stripe Checkout OR Stripe Identity Recheck
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const recheckBilling = params.get('recheck_billing')
    const sessionId = params.get('session_id') || ''
    const recheckIdentity = params.get('recheck_identity')

    if (recheckBilling === 'success' && sessionId) {
      window.history.replaceState({}, '', returnPath)
      setBusy(true)
      setStatusBanner({
        type: 'info',
        text: 'Payment confirmed ($5). Launching your new Stripe Identity government ID check...',
      })
      fetch('/api/identity/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'legal_name_recheck',
          checkoutSessionId: sessionId,
          returnTo: `${returnPath}?recheck_identity=complete`,
        }),
      })
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then(({ ok, d }) => {
          if (ok && d?.url) {
            window.location.href = d.url
            return
          }
          setStatusBanner({
            type: 'error',
            text:
              d?.error ||
              'Your $5 recheck payment succeeded, but we could not launch Stripe Identity yet. Click the button again to retry.',
          })
          setBusy(false)
        })
        .catch(() => {
          setStatusBanner({
            type: 'error',
            text: 'Network error launching Stripe Identity recheck. Please try again.',
          })
          setBusy(false)
        })
    } else if (recheckBilling === 'cancelled') {
      window.history.replaceState({}, '', returnPath)
      setStatusBanner({
        type: 'info',
        text: 'Legal name ID recheck checkout was cancelled. Your existing Verified Legal Name remains active and unchanged.',
      })
    } else if (recheckIdentity === 'complete') {
      window.history.replaceState({}, '', returnPath)
      setBusy(true)
      setStatusBanner({
        type: 'info',
        text: 'Confirming your updated government ID verification...',
      })
      fetch('/api/identity/create-session', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'legal_name_recheck' }),
      })
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then(({ ok, d }) => {
          if (ok && d?.recheckApplied) {
            setStatusBanner({
              type: 'success',
              text: d?.updatedLegalName
                ? `Verified Legal Name updated to "${d.updatedLegalName}" from your new government ID.`
                : 'Your updated government ID check succeeded and your Verified Legal Name has been updated.',
            })
            router.refresh()
          } else if (d?.status === 'processing') {
            setStatusBanner({
              type: 'info',
              text: 'Stripe Identity is still processing your updated ID. Your existing verified access remains active—refresh in a moment to see your updated legal name.',
            })
          } else {
            setStatusBanner({
              type: 'info',
              text: 'Your existing verified access remains active. Once Stripe Identity finishes verifying your new ID, your Verified Legal Name updates automatically.',
            })
          }
          setBusy(false)
        })
        .catch(() => {
          setBusy(false)
        })
    }
  }, [returnPath, router])

  const handleStartRecheckCheckout = async () => {
    setBusy(true)
    setStatusBanner(null)
    try {
      const res = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierId: 'legal_name_recheck',
          purpose: 'legal_name_recheck',
          returnPath,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.url) {
        window.location.href = data.url
        return
      }
      setStatusBanner({
        type: 'error',
        text: data?.error || 'Could not start the $5 Legal Name ID Recheck checkout.',
      })
      setOpen(false)
    } catch {
      setStatusBanner({
        type: 'error',
        text: 'Network error starting $5 Legal Name ID Recheck checkout.',
      })
      setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {statusBanner && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            statusBanner.type === 'error'
              ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
              : statusBanner.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
              : 'border-sky-500/40 bg-sky-950/40 text-sky-200'
          }`}
        >
          {statusBanner.text}
        </div>
      )}

      {variant === 'card' ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                🛡️ Verified Legal Name Recheck
              </span>
              {lastRecheckedAt && (
                <span className="text-[11px] font-semibold text-slate-400">
                  Last rechecked {new Date(lastRecheckedAt).toLocaleDateString()}
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              Changed your legal name? Run a $5 ID Recheck
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Your Verified Legal Name{currentLegalName ? ` (${currentLegalName})` : ''} is locked to your government ID for ATS records, offers, and payroll handoffs. After marriage, divorce, or a court-ordered legal name change, run a one-time $5 Stripe ID recheck with your updated ID.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen(true)}
            data-testid="legal-name-recheck-trigger"
            className="shrink-0 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-[#0077D4] border border-slate-700 hover:border-sky-500 text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
          >
            Changed your legal name? Run a $5 ID Recheck
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen(true)}
            data-testid="legal-name-recheck-trigger"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-[#0f172a] hover:bg-[#0077D4] text-sky-300 hover:text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50"
          >
            Changed your legal name? Run a $5 ID Recheck
          </button>
          {lastRecheckedAt && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Last updated {new Date(lastRecheckedAt).toLocaleDateString()}
            </span>
          )}
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-name-recheck-title"
          data-testid="legal-name-recheck-modal"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0b1220] text-white shadow-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-800 bg-[#0f172a] flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                  🛡️ Government ID Recheck · $5 One-Time
                </span>
                <h2
                  id="legal-name-recheck-title"
                  className="text-lg font-black text-white mt-2"
                >
                  Update Your Verified Legal Name
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !busy && setOpen(false)}
                className="text-slate-400 hover:text-white text-sm font-bold px-2 py-1 rounded-lg hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {currentLegalName && (
                <div className="rounded-xl border border-slate-800 bg-[#020617] px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-400">
                    Current Verified Legal Name
                  </span>
                  <span className="text-sm font-extrabold text-white">
                    {currentLegalName}
                  </span>
                </div>
              )}

              <ul className="space-y-2.5 text-xs sm:text-sm">
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-bold shrink-0">1.</span>
                  <span>
                    <strong className="text-white">When to use this:</strong> After marriage, divorce, or a court-ordered legal name change once you have your updated government-issued photo ID in hand.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-sky-400 font-bold shrink-0">2.</span>
                  <span>
                    <strong className="text-white">One-time $5 Stripe ID check:</strong> Charges a one-time $5 verification fee and launches a fresh Stripe Identity document + live selfie check.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-400 font-bold shrink-0">3.</span>
                  <span>
                    <strong className="text-white">Zero interruption to your account:</strong> Your existing verified access stays active until the new government ID check succeeds, at which point your locked Verified Legal Name updates automatically from the newly verified ID.
                  </span>
                </li>
              </ul>

              <p className="text-[11px] text-slate-400 border-t border-slate-800 pt-3">
                Want to go by a nickname or shortened name in Secure Chat instead? You can set an optional <strong className="text-slate-200">Preferred Name</strong> for free on My Profile without changing your legal name.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-[#0f172a] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleStartRecheckCheckout}
                className="px-5 py-2.5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs font-extrabold transition-colors shadow-sm cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? 'Opening Stripe Checkout...'
                  : 'Continue to $5 Government ID Recheck →'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
