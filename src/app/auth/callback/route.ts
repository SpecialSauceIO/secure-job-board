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
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (cookieStore.get('pending_role')) {
        cookieStore.delete('pending_role')
      }

      if (user?.id && bridgeNext) {
        const [{ data: profile }, { data: member }] = await Promise.all([
          supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
          supabase
            .from('organization_members')
            .select('organization_id')
            .eq('user_id', user.id)
            .limit(1)
            .maybeSingle(),
        ])
        if (profile?.role === 'employer' || Boolean(member?.organization_id)) {
          cookieStore.delete(BRIDGE_RETURN_COOKIE)
          return NextResponse.redirect(`${origin}/dashboard`)
        }
      }

      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth-code-error`)
}