import type { NextRequest } from 'next/server'
import { getShiftGateEdgeHandlers } from '@/lib/shiftgate'

export async function GET(request: NextRequest) {
  return getShiftGateEdgeHandlers().handleHandshakeGET(request)
}

export async function POST(request: NextRequest) {
  return getShiftGateEdgeHandlers().handleHandshakePOST(request)
}
