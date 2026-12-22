import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function LegacyShieldTokenRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { token } = await params
  const sp = await searchParams
  const qs = new URLSearchParams()
  for (const [key, val] of Object.entries(sp || {})) {
    if (typeof val === 'string' && val) {
      qs.set(key, val)
    } else if (Array.isArray(val) && val[0]) {
      qs.set(key, val[0])
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  redirect(`/apply/${encodeURIComponent(token)}${suffix}`)
}
