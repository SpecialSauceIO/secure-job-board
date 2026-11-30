import { NextResponse } from 'next/server'
import { getPublicFoundingEmployerOfferSummary } from '@/lib/ops-bridge'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const summary = await getPublicFoundingEmployerOfferSummary()
    return NextResponse.json(summary, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  } catch {
    return NextResponse.json(
      {
        enabled: false,
        maxOrgs: 0,
        claimedCount: 0,
        remainingSlots: 0,
        isAvailable: false,
        sponsoredBridgeChecksPerRole: 10,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    )
  }
}
