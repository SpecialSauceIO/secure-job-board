import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import { sanitizePartnerReturnPath } from '@/lib/trusted-origin'

export default async function SignupSelectionPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; code?: string; next?: string }>
}) {
  const resolvedParams = await searchParams
  const rawPlan = (resolvedParams?.plan || '').trim().toLowerCase()
  const rawCode = (resolvedParams?.code || '').trim().toUpperCase()
  const rawNext = (resolvedParams?.next || '').trim()
  const safePartnerNext = sanitizePartnerReturnPath(rawNext) || ''
  const isProCode = rawCode.startsWith('SS-PRO-')
  const isEmpCode = rawCode.startsWith('SS-EMP-')
  const isCandidatePlan =
    rawPlan === 'explorer' || rawPlan === 'professional' || rawPlan === 'prestige'
  const isEmployerPlan =
    rawPlan === 'founding_launch' ||
    rawPlan === 'employer_verify' ||
    rawPlan === 'starter' ||
    rawPlan === 'growth' ||
    rawPlan === 'enterprise'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    if (safePartnerNext) {
      redirect(safePartnerNext)
    }
    if (isProCode || isEmpCode) {
      redirect('/onboarding?code=' + encodeURIComponent(rawCode))
    }
    if (isCandidatePlan) {
      redirect('/dashboard/membership?select=' + encodeURIComponent(rawPlan))
    }
    if (isEmployerPlan) {
      redirect('/dashboard/employer/membership?select=' + encodeURIComponent(rawPlan))
    }
    redirect('/dashboard')
  }

  // Seamless institutional buyer handoff if /signup?next=/partners/enroll... is hit directly
  if (safePartnerNext) {
    redirect(`/signup/partner?next=${encodeURIComponent(safePartnerNext)}`)
  }
  if (isProCode) {
    redirect(`/signup/professional?code=${encodeURIComponent(rawCode)}`)
  }
  if (isEmpCode) {
    redirect(`/signup/employer?code=${encodeURIComponent(rawCode)}`)
  }

  const candidateHref = isCandidatePlan
    ? `/signup/professional?plan=${encodeURIComponent(rawPlan)}`
    : '/signup/professional'
  const employerHref = isEmployerPlan
    ? `/signup/employer?plan=${encodeURIComponent(rawPlan)}`
    : '/signup/employer'
  const partnerHref = '/signup/partner?next=%2Fpartners%2Fenroll'
  const loginHref =
    isCandidatePlan || isEmployerPlan
      ? `/login?plan=${encodeURIComponent(rawPlan)}`
      : '/login'

  return (
    <div className="min-h-screen bg-[#020617] text-white flex flex-col overflow-x-clip">
      <PublicHeader />

      <main className="flex-1 flex flex-col items-center px-4 pt-28 pb-14 sm:px-6 sm:pt-32 sm:pb-20">
        <div className="my-auto max-w-6xl w-full rounded-3xl bg-[#0b1220] shadow-2xl border border-slate-800 overflow-hidden">
          <div className="px-5 py-7 sm:px-10 sm:py-9 text-center bg-[#0f172a]/80 border-b border-slate-800">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 mb-3">
              The World&apos;s First Secured Workforce Ecosystem™
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold mb-2 sm:mb-3 tracking-tight text-white">
              Join Special Sauce
            </h1>
            <p className="text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
              Choose your role to verify once and enter the 3-sided Secured Workforce Ecosystem™.
            </p>
          </div>

          <div className="p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            {/* Card 1: Employer */}
            <Link
              href={employerHref}
              className="group relative p-5 sm:p-7 border border-slate-800 bg-[#0f172a]/70 rounded-2xl hover:border-emerald-500/60 hover:bg-[#0f172a] transition-all text-left flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                    </svg>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                    $25 Verify • Practice Mode
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mb-2">
                  I&apos;m an Employer
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Direct-hire organizations and hiring teams. Verify your company once for $25 (100% credited toward Month 1) to enter $0/mo Practice Mode—or redeem an SS-EMP Partner Employer Pass.
                </p>
              </div>
              <div className="mt-6 flex items-center text-emerald-400 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Verify Company ($25) &amp; Continue
                <svg className="w-4 h-4 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                </svg>
              </div>
            </Link>

            {/* Card 2: Professional */}
            <Link
              href={candidateHref}
              className="group relative p-5 sm:p-7 border border-slate-800 bg-[#0f172a]/70 rounded-2xl hover:border-sky-500/60 hover:bg-[#0f172a] transition-all text-left flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div className="w-12 h-12 bg-sky-500/10 border border-sky-500/30 text-sky-400 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
                    </svg>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                    $5 Verify • $0/Mo Explorer
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mb-2">
                  I&apos;m a Professional
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Verified talent and job seekers. Verify once for $5 (100% credited toward Month 1) to unlock your $0/mo Explorer Vault forever—or redeem an SS-PRO campus or workforce seat code at $0.
                </p>
              </div>
              <div className="mt-6 flex items-center text-sky-400 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Create Professional Vault ($5)
                <svg className="w-4 h-4 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                </svg>
              </div>
            </Link>

            {/* Card 3: Workforce or Education Partner */}
            <Link
              href={partnerHref}
              className="group relative p-5 sm:p-7 border border-slate-800 bg-[#0f172a]/70 rounded-2xl hover:border-amber-400/60 hover:bg-[#0f172a] transition-all text-left flex flex-col justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                  <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z"></path>
                    </svg>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap">
                    Seat Blocks • Under $10k
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mb-2">
                  I&apos;m a Workforce or Education Partner
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Colleges, universities, veteran transition programs, and public workforce boards sponsoring 90-day Professional seats and Founding Employer Passes with FERPA &amp; WIOA aggregate-only reporting.
                </p>
              </div>
              <div className="mt-6 flex items-center text-amber-300 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Enroll Institution &amp; Continue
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
