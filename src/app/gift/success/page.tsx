import Link from 'next/link'
import Stripe from 'stripe'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import GiftVoucherSuccessClient from '@/components/GiftVoucherSuccessClient'
import {
  buildGiftShareMessage,
  buildGiftSignupUrl,
  getGiftVouchersByCheckoutSession,
  mintGiftVouchersIdempotent,
  sendGiftVoucherBuyerEmail,
} from '@/lib/gift-vouchers'

export const dynamic = 'force-dynamic'

export default async function GiftVoucherSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>
}) {
  const resolved = await searchParams
  const sessionId = String(resolved?.session_id || '').trim()

  let buyerEmail = ''
  let buyerName: string | null = null
  let vouchers = sessionId ? await getGiftVouchersByCheckoutSession(sessionId) : []
  let errorMessage = ''

  if (!sessionId || !/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId)) {
    errorMessage =
      'Missing or invalid checkout session reference. Check your email receipt for your voucher codes.'
  } else if (vouchers.length === 0) {
    // Idempotent server-side fulfillment check if user lands a split second before webhook completes
    const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim()
    if (stripeSecretKey) {
      try {
        const stripe = new Stripe(stripeSecretKey, {
          apiVersion: '2026-09-30.endive' as any,
        })
        const session = await stripe.checkout.sessions.retrieve(sessionId)
        if (
          session.metadata?.checkout_type === 'gift_voucher' &&
          session.payment_status === 'paid'
        ) {
          buyerEmail = String(
            session.metadata?.buyer_email ||
              session.customer_details?.email ||
              session.customer_email ||
              ''
          )
            .trim()
            .toLowerCase()
          buyerName = String(session.metadata?.buyer_name || '').trim() || null
          const qty = Math.max(1, Number(session.metadata?.quantity || 1))
          const paymentIntentId =
            typeof session.payment_intent === 'string'
              ? session.payment_intent
              : (session.payment_intent as any)?.id || null

          const mintRes = await mintGiftVouchersIdempotent({
            stripeCheckoutSessionId: session.id,
            stripePaymentIntentId: paymentIntentId,
            quantity: qty,
            buyerEmail,
            buyerName,
          })
          if (mintRes.ok && mintRes.vouchers.length > 0) {
            vouchers = mintRes.vouchers
            if (!mintRes.alreadyMinted) {
              await sendGiftVoucherBuyerEmail({
                buyerEmail,
                buyerName,
                vouchers,
              })
            }
          } else {
            errorMessage = mintRes.error || 'Could not retrieve your vouchers yet.'
          }
        } else {
          errorMessage =
            'This checkout session is not a completed $5 Career Gift Voucher purchase.'
        }
      } catch {
        errorMessage =
          'We are still finalizing your checkout session. Refresh in a moment or check your email receipt.'
      }
    } else {
      errorMessage = 'Checkout verification is temporarily unavailable.'
    }
  } else {
    buyerEmail = vouchers[0].buyer_email
    buyerName = vouchers[0].buyer_name
  }

  const displayVouchers = vouchers.map((v) => ({
    code: v.code,
    status: v.status,
    signupUrl: buildGiftSignupUrl(v.code),
    shareMessage: buildGiftShareMessage(v.code, buyerName),
  }))

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />

      <main className="flex-1 pt-28 pb-16 sm:pt-32 sm:pb-24 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto">
          {errorMessage || displayVouchers.length === 0 ? (
            <div className="rounded-3xl border border-slate-800 bg-[#0b1220] p-8 text-center space-y-4">
              <h1 className="text-2xl font-black text-white">
                Checking Your Gift Voucher Order
              </h1>
              <p className="text-sm text-slate-300 max-w-lg mx-auto">
                {errorMessage || 'No vouchers were found for this checkout session.'}
              </p>
              <div className="pt-2">
                <Link
                  href="/gift"
                  className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-sm font-extrabold transition-colors"
                >
                  Back to $5 Career Gift Vouchers →
                </Link>
              </div>
            </div>
          ) : (
            <GiftVoucherSuccessClient
              buyerEmail={buyerEmail}
              buyerName={buyerName}
              vouchers={displayVouchers}
            />
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  )
}
