import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function EmployerOrganizationRedirectPage({
  searchParams,
}: {
  searchParams?: Promise<{ section?: string; verification?: string; session_id?: string }>
}) {
  const params = searchParams ? await searchParams : {}
  const qs = new URLSearchParams()
  if (params?.section) qs.set('section', params.section)
  if (params?.verification) qs.set('verification', params.verification)
  if (params?.session_id) qs.set('session_id', params.session_id)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  redirect(`/dashboard/employer/company${suffix}`)
}
