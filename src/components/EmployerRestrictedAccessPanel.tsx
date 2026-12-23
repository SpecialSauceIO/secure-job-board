import Link from 'next/link'

export default function EmployerRestrictedAccessPanel({
  title,
  description,
  roleLabel,
  backHref = '/dashboard/employer/pipeline',
  backLabel = 'Return to Hiring Pipeline',
}: {
  title: string
  description: string
  roleLabel?: string
  backHref?: string
  backLabel?: string
}) {
  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="ss-pill-amber">Restricted Workspace Area</span>
          {roleLabel ? <span className="ss-pill-slate">Seat Role: {roleLabel}</span> : null}
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-white">{title}</h1>
          <p className="text-[15px] text-slate-300 leading-relaxed">{description}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 text-[13px] text-slate-400 leading-relaxed">
          Your Workspace Owner or Admin controls role presets and per-seat permission overrides under{' '}
          <strong className="text-slate-200">Company &amp; Portal → Team Seats</strong>. Contact an Admin if you need access to this area.
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href={backHref}
            className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[14px] font-semibold text-white transition"
          >
            {backLabel} →
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-900 px-4 py-2.5 text-[14px] font-semibold text-slate-200 transition"
          >
            Employer Dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}
