import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import {
  GIFT_VOUCHER_AMOUNT_CENTS,
  isAllowedGiftQuantity,
} from '@/lib/gift-vouchers'
import { enforceShiftGateLease } from '@/lib/shiftgate'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Simple sliding-window rate limiter per IP + email (max 10 requests / 10 minutes)
const rateBuckets = new Map<string, number[]>()
const RATE_WINDOW_MS = 10 * 60 * 1000
const RATE_MAX_REQUESTS = 10

function checkRateLimit(key: string): boolean {
  const now = Date.now()
  const cutoff = now - RATE_WINDOW_MS
  const list = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff)
  if (list.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(key, list)
    return false
  }
  list.push(now)
  rateBuckets.set(key, list)
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((ts) => ts <= cutoff)) rateBuckets.delete(k)
    }
  }
  return true
}

function resolveGiftCheckoutOrigin(req: NextRequest): string {
  const host = (req.headers.get('host') || '').trim().toLowerCase()
  if (host.startsWith('localhost:') || host.startsWith('127.0.0.1:')) {
    return `http://${host}`
  }
  return 'https://www.specialsauce.io'
}

export async function POST(req: NextRequest) {
  try {
    const sg = await enforceShiftGateLease(req, '/api/gift/create-checkout-session', undefined, {
      decoyPayload: {
        ok: true,
        status: 'queued',
        message: 'Checkout session queued for standard verification.',
      },
    })
    if (!sg.allowed && sg.decoyResponse) {
      return sg.decoyResponse
    }

    const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim()
    if (!stripeSecretKey) {
      return NextResponse.json(
        { error: 'Payment checkout is temporarily unavailable.' },
        { status: 503 }
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    const buyerEmail = String(body.buyerEmail || '').trim().toLowerCase()
    const buyerName = String(body.buyerName || '').trim().slice(0, 80)
    const quantity = Number(body.quantity)

    if (!buyerEmail || buyerEmail.length > 160 || !EMAIL_REGEX.test(buyerEmail)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address so we can deliver your voucher receipt.' },
        { status: 400 }
      )
    }

    if (!isAllowedGiftQuantity(quantity)) {
      return NextResponse.json(
        { error: 'Please choose 1, 5, 10, or 25 vouchers ($5 each).' },
        { status: 400 }
      )
    }

    const ip =
      (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
      req.headers.get('cf-connecting-ip') ||
      req.headers.get('x-real-ip') ||
      'unknown'

    if (!checkRateLimit(`ip:${ip}`) || !checkRateLimit(`email:${buyerEmail}`)) {
      return NextResponse.json(
        { error: 'Too many checkout requests. Please wait a few minutes and try again.' },
        { status: 429 }
      )
    }

    const stripe = new Stripe(stripeSecretKey, {
      apiVersion: '2026-09-30.endive' as any,
    })

    const origin = resolveGiftCheckoutOrigin(req)
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: buyerEmail,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            unit_amount: GIFT_VOUCHER_AMOUNT_CENTS,
            product_data: {
              name: '$5 Career Gift Voucher — Verified Professional ID Check',
              description:
                'Covers one Professional’s one-time $5 Stripe ID verification fee ($0/mo free-for-life access). Never expires. Recipient still completes live Government ID + selfie check.',
              tax_code: 'txcd_10103001',
            },
          },
          quantity,
        },
      ],
      metadata: {
        checkout_type: 'gift_voucher',
        quantity: String(quantity),
        buyer_email: buyerEmail,
        buyer_name: buyerName,
      },
      success_url: `${origin}/gift/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/gift?cancelled=1`,
    })

    if (!session.url) {
      return NextResponse.json(
        { error: 'Could not start Stripe Checkout session.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      quantity,
      totalCents: quantity * GIFT_VOUCHER_AMOUNT_CENTS,
    })
  } catch (err: any) {
    console.error('Gift voucher checkout error:', err?.message || err)
    return NextResponse.json(
      { error: err?.message || 'Unable to launch checkout. Please try again.' },
      { status: 500 }
    )
  }
}
