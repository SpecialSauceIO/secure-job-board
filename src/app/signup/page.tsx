import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export default async function SignupSelectionPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>
}) {
  const resolvedParams = await searchParams
  const rawPlan = (resolvedParams?.plan || '').trim().toLowerCase()
  const isCandidatePlan =
    rawPlan === 'explorer' || rawPlan === 'professional' || rawPlan === 'prestige'
  const isEmployerPlan =
    rawPlan === 'founding_launch' || rawPlan === 'employer_verify' || rawPlan === 'starter' || rawPlan === 'growth' || rawPlan === 'enterprise'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    if (isCandidatePlan) {
      redirect('/dashboard/membership?select=' + encodeURIComponent(rawPlan))
    }
    if (isEmployerPlan) {
      redirect('/dashboard/employer/membership?select=' + encodeURIComponent(rawPlan))
    }
    redirect('/dashboard')
  }

  const candidateHref = isCandidatePlan
    ? `/signup/professional?plan=${encodeURIComponent(rawPlan)}`
    : '/signup/professional'
  const employerHref = isEmployerPlan
    ? `/signup/employer?plan=${encodeURIComponent(rawPlan)}`
    : '/signup/employer'
  const loginHref =
    isCandidatePlan || isEmployerPlan
      ? `/login?plan=${encodeURIComponent(rawPlan)}`
      : '/login'

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />

      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-6 sm:pt-32 sm:pb-20">
        <div className="my-auto max-w-4xl w-full rounded-3xl bg-[#0b1220] shadow-2xl border border-slate-800 overflow-hidden">
          <div className="px-5 py-7 sm:px-10 sm:py-9 text-center bg-[#0f172a]/80 border-b border-slate-800">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 mb-3">
              The World&apos;s First Secured Workforce Ecosystem™
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold mb-2 sm:mb-3 tracking-tight text-white">
              Join Special Sauce
            </h1>
            <p className="text-slate-400 text-sm sm:text-base max-w-xl mx-auto">
              Choose how you want to verify once and enter the ecosystem.
            </p>
          </div>

          <div className="p-4 sm:p-8 md:p-10 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <Link
              href={employerHref}
              className="group relative p-5 sm:p-8 border border-slate-800 bg-[#0f172a]/70 rounded-2xl hover:border-emerald-500/60 hover:bg-[#0f172a] transition-all text-left flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                    <svg className="w-6 h-6 sm:w-7 sm:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                    </svg>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                    $25 Verify Once • $0/Mo Practice Mode
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">
                  I&apos;m an Employer
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Verify your company once for $25 (100% credited toward Month 1) to unlock $0/mo Practice Mode, draft Protected Roles, and preview verified matches—or activate Starter ($299/mo), Growth ($599/mo), or Enterprise ($999/mo) anytime.
                </p>
              </div>
              <div className="mt-6 flex items-center text-emerald-400 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Verify Company ($25) &amp; Continue
                <svg className="w-4 h-4 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                </svg>
              </div>
            </Link>

            <Link
              href={candidateHref}
              className="group relative p-5 sm:p-8 border border-slate-800 bg-[#0f172a]/70 rounded-2xl hover:border-sky-500/60 hover:bg-[#0f172a] transition-all text-left flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 bg-sky-500/10 border border-sky-500/30 text-sky-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                    <svg className="w-6 h-6 sm:w-7 sm:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                    </svg>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                    $5 Verify Once • $0/Mo Explorer
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">
                  I&apos;m a Professional
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Verify your identity once for $5 (100% credited toward Month 1) to unlock your $0/mo Explorer Vault forever—live TrueFit Score™ checks, inbound Employer Invitations, and our Weekly 1-Year Prestige Drawing. Upgrade to Professional ($12/mo) or Prestige ($19/mo) anytime.
                </p>
              </div>
              <div className="mt-6 flex items-center text-sky-400 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Create Professional Vault ($5)
                <svg className="w-4 h-4 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                </svg>
              </div>
            </Link>
          </div>
        </div>

        <div className="mt-8 text-center">
          <Link
            href={loginHref}
            className="text-slate-400 hover:text-white font-bold text-sm transition-colors"
          >
            Already have an account? Sign In →
          </Link>
        </div>
      </main>

      <PublicFooter />
    </div>
  )
}
