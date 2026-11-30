import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { cookies } from 'next/headers'
import {
  BRIDGE_RETURN_COOKIE,
  resolveTrustedAppOrigin,
  sanitizeBridgeReturnPath,
  sanitizeInternalReturnPath,
} from '@/lib/trusted-origin'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const origin = resolveTrustedAppOrigin(request)
  const code = searchParams.get('code')
  const cookieStore = await cookies()
  const bridgeNext =
    sanitizeBridgeReturnPath(searchParams.get('next')) ||
    sanitizeBridgeReturnPath(cookieStore.get(BRIDGE_RETURN_COOKIE)?.value)
  const next = bridgeNext ?? sanitizeInternalReturnPath(searchParams.get('next')) ?? '/dashboard'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      await supabase.auth.getUser()

      if (cookieStore.get('pending_role')) {
        cookieStore.delete('pending_role')
      }

      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth-code-error`)
}