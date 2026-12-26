import { NextRequest, NextResponse } from 'next/server'
import { getShiftGateEdgeHandlers } from '@/lib/shiftgate'

const MAX_SG_EDGE_BODY_BYTES = 64 * 1024

export async function GET(request: NextRequest) {
  return getShiftGateEdgeHandlers().handleHandshakeGET(request)
}

export async function POST(request: NextRequest) {
  const declaredLen = Number(request.headers.get('content-length') || 0)
  if (Number.isFinite(declaredLen) && declaredLen > MAX_SG_EDGE_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'Payload too large' }, { status: 413 })
  }
  let rawBody = ''
  try {
    rawBody = await request.text()
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request body' }, { status: 400 })
  }
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_SG_EDGE_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'Payload too large' }, { status: 413 })
  }
  const forwarded = new NextRequest(request.url, {
    method: 'POST',
    headers: request.headers,
    body: rawBody,
  })
  return getShiftGateEdgeHandlers().handleHandshakePOST(forwarded)
}
