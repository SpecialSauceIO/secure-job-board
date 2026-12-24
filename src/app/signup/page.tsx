import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'

export default async function SignupSelectionPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; gift?: string }>
}) {
  const resolvedParams = await searchParams
  const rawPlan = (resolvedParams?.plan || '').trim().toLowerCase()
  const rawGift = (resolvedParams?.gift || '').trim().toUpperCase()
  const isGiftCode = rawGift.startsWith('SS-GIFT-')
  const isCandidatePlan =
    rawPlan === 'explorer' || rawPlan === 'professional' || rawPlan === 'prestige'
  const isEmployerPlan =
    rawPlan === 'employer_base' ||
    rawPlan === 'employer_base_plus_role' ||
    rawPlan === 'practice_mode' ||
    rawPlan === 'starter' ||
    rawPlan === 'growth' ||
    rawPlan === 'enterprise'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    if (isGiftCode) {
      redirect('/onboarding?gift=' + encodeURIComponent(rawGift))
    }
    if (isCandidatePlan) {
      redirect('/dashboard/membership?select=' + encodeURIComponent(rawPlan))
    }
    if (isEmployerPlan) {
      redirect('/dashboard/employer/membership?select=' + encodeURIComponent(rawPlan))
    }
    redirect('/dashboard')
  }

  if (isGiftCode) {
    redirect(`/signup/professional?gift=${encodeURIComponent(rawGift)}`)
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
          <div className="px-5 py-7 sm:px-10 sm:py-8 text-center bg-[#0f172a]/80 border-b border-slate-800">
            <h1 className="text-2xl sm:text-3xl font-extrabold mb-2 tracking-tight text-white">
              Join Special Sauce
            </h1>
            <p className="text-slate-400 text-sm max-w-xl mx-auto">
              Choose your account type to enter the Secured Workforce Ecosystem™.
            </p>
          </div>

          <div className="p-4 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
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
                    $0 • Free Workspace Test-Drive
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mb-2">
                  I&apos;m an Employer
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Explore pre-filled sample hiring data at $0 with your company email—then go live at $99/mo + $149 per active role.
                </p>
              </div>
              <div className="mt-6 flex items-center text-emerald-400 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Try the Workspace Free ($0 • No Card)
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
                    $5 Once • Free for Life
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mb-2">
                  I&apos;m a Professional
                </h2>
                <p className="text-slate-300 leading-relaxed text-sm">
                  Verify once for $5 (or redeem a $5 Career Gift code) for $0/mo lifetime access to unlimited applications to verified open roles with automatic resume matching (TrueFit™).
                </p>
              </div>
              <div className="mt-6 flex items-center text-sky-400 font-bold text-sm group-hover:translate-x-1 transition-transform">
                Verify &amp; Join Free for Life ($5)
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
