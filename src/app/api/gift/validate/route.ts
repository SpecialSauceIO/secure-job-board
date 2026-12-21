import { NextRequest, NextResponse } from 'next/server'
import { validateGiftVoucherReadOnly } from '@/lib/gift-vouchers'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code') || ''
  const result = await validateGiftVoucherReadOnly(code)
  return NextResponse.json(result, {
    status: result.valid ? 200 : result.status === 'invalid_format' ? 400 : 404,
  })
}
