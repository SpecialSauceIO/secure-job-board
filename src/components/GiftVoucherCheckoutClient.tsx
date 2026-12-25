'use client'

import { useState } from 'react'
import { useShiftGateSession } from '@shiftgate/connect/react'
import { ShiftGateTrapLayer } from '@/components/ShiftGateTrapLayer'

const PRESET_PACKS = [
  { qty: 1 as const, label: '1 Gift', price: '$5', sub: 'For a friend, graduate, or loved one' },
  { qty: 5 as const, label: '5 Gifts', price: '$25', sub: 'Help five people in your circle' },
  { qty: 10 as const, label: '10 Gifts', price: '$50', sub: 'Great for mentors, families, or teams' },
  { qty: 25 as const, label: '25 Gifts', price: '$125', sub: 'Sponsor a classroom or community group' },
]

export default function GiftVoucherCheckoutClient({
  cancelled = false,
  initialQuantity = 1,
}: {
  cancelled?: boolean
  initialQuantity?: 1 | 5 | 10 | 25
}) {
  const [quantity, setQuantity] = useState<1 | 5 | 10 | 25>(initialQuantity)
  const [buyerEmail, setBuyerEmail] = useState('')
  const [buyerName, setBuyerName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { handshake: sgHandshake, acquireToken: acquireShiftGateToken } =
    useShiftGateSession()
  const [errorMsg, setErrorMsg] = useState(
    cancelled ? 'Checkout was cancelled. No charge was made.' : ''
  )

  const totalDollars = quantity * 5

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    const trimmedEmail = buyerEmail.trim().toLowerCase()
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address for your receipt and gift codes.')
      return
    }
    setIsSubmitting(true)
    try {
      const sgToken = await acquireShiftGateToken()
      const res = await fetch('/api/gift/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sgToken ? { 'x-shiftgate-token': sgToken } : {}),
        },
        body: JSON.stringify({
          quantity,
          buyerEmail: trimmedEmail,
          buyerName: buyerName.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) {
        setErrorMsg(data.error || 'Could not start Stripe Checkout. Please try again.')
        setIsSubmitting(false)
        return
      }
      window.location.href = data.url
    } catch {
      setErrorMsg('Network error starting checkout. Please try again.')
      setIsSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleCheckout}
      className="rounded-3xl border border-slate-800 bg-[#0b1220] p-6 sm:p-8 shadow-2xl space-y-6"
    >
      <ShiftGateTrapLayer handshake={sgHandshake} />
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Choose How Many Gifts to Send
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Flat $5 each · No account required · Gift codes never expire
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-300">
          Guest Checkout
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-4 text-sm font-bold text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {/* Quantity Preset Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5" role="radiogroup" aria-label="Gift voucher quantity">
        {PRESET_PACKS.map((pack) => {
          const active = quantity === pack.qty
          return (
            <button
              key={pack.qty}
              type="button"
              role="radio"
              aria-checked={active}
              data-gift-qty={pack.qty}
              onClick={() => setQuantity(pack.qty)}
              className={`rounded-2xl border p-4 sm:p-5 text-left transition-all cursor-pointer flex flex-col justify-between ${
                active
                  ? 'border-sky-400 bg-sky-500/15 shadow-md ring-1 ring-sky-400/50'
                  : 'border-slate-800 bg-[#0f172a] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-100">
                  {pack.label}
                </span>
                {active && (
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400 shrink-0" />
                )}
              </div>
              <div className="mt-2.5 text-3xl font-black text-white">
                {pack.price}
              </div>
              <div className="mt-1.5 text-sm text-slate-300 leading-snug">
                {pack.sub}
              </div>
            </button>
          )
        })}
      </div>

      {/* Buyer Details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
        <div>
          <label
            htmlFor="gift-buyer-email"
            className="block text-sm font-bold text-slate-200 mb-1.5"
          >
            Your Email Address <span className="text-rose-400">*</span>
          </label>
          <input
            id="gift-buyer-email"
            name="buyerEmail"
            type="email"
            required
            value={buyerEmail}
            onChange={(e) => setBuyerEmail(e.target.value)}
            placeholder="you@email.com"
            className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
          <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
            We send your receipt and gift codes straight to your inbox so you can share them personally.
          </p>
        </div>

        <div>
          <label
            htmlFor="gift-buyer-name"
            className="block text-sm font-bold text-slate-200 mb-1.5"
          >
            Your Name <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <input
            id="gift-buyer-name"
            name="buyerName"
            type="text"
            maxLength={80}
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder="e.g. Jordan Rivera"
            className="block w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
          <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
            Adds your name to the ready-to-share note after checkout.
          </p>
        </div>
      </div>

      {/* Order Summary & Submit */}
      <div className="border-t border-slate-800/80 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-slate-300">
            {quantity} × $5.00 Career Gift{quantity > 1 ? 's' : ''}
          </div>
          <div className="text-3xl font-black text-white">
            ${totalDollars}.00 <span className="text-sm font-semibold text-slate-400">one-time</span>
          </div>
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-7 py-3.5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-sm sm:text-base font-black shadow-md transition-colors cursor-pointer disabled:opacity-50"
        >
          {isSubmitting
            ? 'Opening Secure Stripe Checkout...'
            : `Continue to Stripe Checkout ($${totalDollars}) →`}
        </button>
      </div>
    </form>
  )
}
