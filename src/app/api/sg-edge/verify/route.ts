import type { NextRequest } from 'next/server'
import { getShiftGateEdgeHandlers } from '@/lib/shiftgate'

export async function POST(request: NextRequest) {
  return getShiftGateEdgeHandlers().handleVerifyPOST(request)
}
