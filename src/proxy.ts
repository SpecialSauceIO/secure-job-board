import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { after, NextResponse, type NextRequest } from 'next/server'
import {
  getShiftGateProxy,
  isShiftGateHoneyTripwire,
  reportShiftGateHoneyTripwire,
} from '@/lib/shiftgate'

const STATIC_BYPASS_EXACT = new Set([
  '/favicon.ico',
  '/favicon.png',
  '/logo.png',
  '/robots.txt',
  '/sitemap.xml',
])

const STATIC_EXT_RE =
  /\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|vtt|woff|woff2|css|js)$/i

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Fast-path bypass for Next.js internals (HMR, static, image), dev overlay, static media & SEO files
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/__nextjs_') ||
    pathname.startsWith('/media/') ||
    STATIC_BYPASS_EXACT.has(pathname) ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return NextResponse.next()
  }

  // Run ShiftGate thin connector BEFORE touching Supabase (0ms on normal public GETs & allowlisted webhooks)
  const sgRes = await getShiftGateProxy().handleProxy(request)

  // Immediately short-circuit decoys and silent drops without touching Supabase
  if (
    sgRes.status === 444 ||
    sgRes.headers.get('x-robots-tag')?.includes('noindex')
  ) {
    if (isShiftGateHoneyTripwire(pathname)) {
      after(() =>
        reportShiftGateHoneyTripwire(pathname, request.headers).catch(() => {})
      )
    }
    return sgRes
  }

  // Preserve any /_s/<token> rewrite target returned by ShiftGate while refreshing Supabase session cookies
  const rewriteTarget = sgRes.headers.get('x-middleware-rewrite')
  const makeResponse = () =>
    rewriteTarget
      ? NextResponse.rewrite(new URL(rewriteTarget, request.url), {
          request: {
            headers: request.headers,
          },
        })
      : NextResponse.next({
          request: {
            headers: request.headers,
          },
        })

  let response = makeResponse()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value,
            ...options,
          })
          response = makeResponse()
          response.cookies.set({
            name,
            value,
            ...options,
          })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value: '',
            ...options,
          })
          response = makeResponse()
          response.cookies.set({
            name,
            value: '',
            ...options,
          })
        },
      },
    }
  )

  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    '/((?!_next/|__nextjs_|favicon\\.ico|favicon\\.png|logo\\.png|media/|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|vtt|woff|woff2|css|js)$).*)',
  ],
}
