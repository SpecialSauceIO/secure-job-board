'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import PlatformWorkflowsView, { type WorkflowRoleTab } from '@/components/PlatformWorkflowsView'

function WorkflowsTabQuerySync({
  onSelectTab,
}: {
  onSelectTab: (tab: 'employer' | 'professional') => void
}) {
  const searchParams = useSearchParams()

  useEffect(() => {
    const tabParam = searchParams.get('tab')?.toLowerCase()
    if (tabParam === 'professional' || tabParam === 'professionals') {
      onSelectTab('professional')
    } else if (tabParam === 'employer' || tabParam === 'employers') {
      onSelectTab('employer')
    }
  }, [searchParams, onSelectTab])

  return null
}

export default function WorkflowsPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<WorkflowRoleTab>("employer")

  const handleSelectTab = (nextTab: WorkflowRoleTab) => {
    setActiveTab(nextTab)
    router.replace(`/how-it-works?tab=${nextTab}`, { scroll: false })
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans selection:bg-emerald-500/30 selection:text-white flex flex-col justify-between">
      <Suspense fallback={null}>
        <WorkflowsTabQuerySync onSelectTab={setActiveTab} />
      </Suspense>
      <PublicHeader />
      <div className="flex-1">
        {/* Distinct Flat-2D Ecosystem Schematic Hero (Zero 3D Tilted Screenshots) */}
        <section className="relative overflow-hidden bg-[#0b1220] border-b border-slate-800 py-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "radial-gradient(#38bdf8 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />

          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 md:px-12 text-center space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs sm:text-sm font-extrabold uppercase tracking-wide">
              <span>Repeatable 5-Step Lifecycle • Built for Real People</span>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight">
              How Special Sauce Works{" "}
              <span className={activeTab === "professional" ? "text-sky-400" : "text-emerald-400"}>
                {activeTab === "professional" ? "for Professionals" : "for Employers"}
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              An all-in-one Applicant Tracking System (ATS) built for real people. Post a role with upfront pay, automatically screen and ID-verify applicants, chat and schedule interviews, and send signed offers—all in one place.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/security"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 hover:border-sky-400 text-xs sm:text-sm font-extrabold transition-colors"
              >
                🛡️ Security &amp; Privacy →
              </Link>
              <Link
                href={activeTab === "employer" ? "/employer-pricing" : "/professional-pricing"}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 text-xs sm:text-sm font-extrabold transition-colors"
              >
                View Plans &amp; Pricing
              </Link>
            </div>
          </div>
        </section>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 md:px-12 py-12 lg:py-14">
          <PlatformWorkflowsView
            isDashboard={false}
            activeTabProp={activeTab}
            onSelectTabProp={handleSelectTab}
          />

          <section className="mt-10 sm:mt-14 rounded-3xl bg-[#0b1220] border border-slate-800 p-6 sm:p-8 text-center space-y-4 shadow-xl">
            <div className="space-y-1.5 max-w-2xl mx-auto">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                Start Without Risk
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Ready to Try Special Sauce?
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Test-drive the employer workspace free with your work email (no credit card). Professionals verify once for $5 ($0/mo free for life).
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/signup/employer"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm transition-colors shadow-md"
              >
                Try Employer Workspace Free ($0) →
              </Link>
              <Link
                href="/signup/professional"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white font-extrabold text-sm transition-colors shadow-md"
              >
                Verify Once ($5) →
              </Link>
              <Link
                href={activeTab === "employer" ? "/employer-pricing" : "/professional-pricing"}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 text-sm font-extrabold transition-colors"
              >
                Compare Plans &amp; Pricing →
              </Link>
            </div>
          </section>
        </main>
      </div>

      <PublicFooter />
    </div>
  )
}
