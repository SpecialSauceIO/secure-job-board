import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { claimGiftVoucherForProfessional } from '@/lib/gift-vouchers'
import { sendGiftVoucherRedeemedEmail } from '@/lib/lifecycle-emails'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()

    if (authErr || !user) {
      return NextResponse.json(
        { ok: false, error: 'Please sign in to redeem a $5 Career Gift Voucher.' },
        { status: 401 }
      )
    }

    const body = await req.json().catch(() => null)
    const rawCode = typeof body?.code === 'string' ? body.code : ''

    const res = await claimGiftVoucherForProfessional({
      rawCode,
      userId: user.id,
    })

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: res.error || 'Could not redeem gift voucher.' },
        { status: res.status || 400 }
      )
    }

    const instantUnlock = Boolean((res as any).instantEcosystemUnlock)
    if (user.email && res.code) {
      await sendGiftVoucherRedeemedEmail({
        email: user.email,
        userId: user.id,
        voucherCode: res.code,
        instantEcosystemUnlock: instantUnlock,
      })
    }
    return NextResponse.json({
      ok: true,
      code: res.code,
      instantEcosystemUnlock: instantUnlock,
      message: instantUnlock
        ? 'Full ecosystem access unlocked! Your existing Verified ID Shield is now active across every Employer and Protected Role—no second ID scan required.'
        : 'Your $5 Career Gift is redeemed! Complete your 60-second Stripe Government ID + selfie check to activate your Verified Professional Shield ($0/mo lifetime access).',
    })
  } catch (err: any) {
    console.error('Gift voucher redeem error:', err?.message || err)
    return NextResponse.json(
      { ok: false, error: 'Unable to redeem gift voucher right now.' },
      { status: 500 }
    )
  }
}
