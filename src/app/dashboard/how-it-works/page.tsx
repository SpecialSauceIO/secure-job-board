import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import PlatformWorkflowsView from '@/components/PlatformWorkflowsView'

export const metadata = {
  title: 'How It Works | SpecialSauce.io',
  description:
    'Side-by-side visual guide to Professional and Employer onboarding, verification, and Secured Workforce Ecosystem workflows.',
}

export default async function DashboardHowItWorksPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  return (
    <div className="max-w-6xl mx-auto py-3 space-y-6">
      <header className="pb-5 border-b border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard"
            className="text-sky-400 hover:text-sky-300 font-semibold text-[14px] inline-flex items-center gap-1 transition-colors"
          >
            ← Back to Dashboard
          </Link>
          <span className="text-slate-700">·</span>
          <Link
            href="/dashboard/support"
            className="text-emerald-400 hover:text-emerald-300 font-semibold text-[14px] inline-flex items-center gap-1 transition-colors"
          >
            Back to Support Center →
          </Link>
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
            How It Works &amp; Verification Roadmap
          </h1>
          <p className="text-[15px] text-slate-400 mt-1 leading-relaxed">
            Step-by-step visual guide showing how Professionals and Employers enroll, verify, and hire across The World&apos;s First Secured Workforce Ecosystem™.
          </p>
        </div>
      </header>

      <PlatformWorkflowsView isDashboard={true} />
    </div>
  )
}
