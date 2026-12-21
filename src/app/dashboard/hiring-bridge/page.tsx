import Link from "next/link"
import { redirect } from "next/navigation"
import { createClient } from "@/utils/supabase/server"
import TalentShieldGuideView from "@/components/TalentShieldGuideView"

export const metadata = {
  title: "Direct ATS Role Links Guide | SpecialSauce.io",
  description:
    "How to share direct ATS role links and vet external applicants with automatic 40%+ TrueFit™ screening.",
}

export default async function DashboardHiringBridgeGuidePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  return (
    <div className="py-2">
      <div className="max-w-5xl mx-auto py-3 space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/dashboard/employer/membership"
            className="text-[#0077D4] dark:text-sky-400 font-bold text-sm inline-flex items-center gap-1 hover:text-sky-700 dark:hover:text-sky-300"
          >
            ← Back to Membership &amp; Plan Settings
          </Link>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <Link
            href="/dashboard/employer/hiring-bridge"
            className="text-emerald-600 dark:text-emerald-400 font-bold text-sm inline-flex items-center gap-1 hover:text-emerald-700 dark:hover:text-emerald-300"
          >
            Open ATS Role Links →
          </Link>
        </div>
        <TalentShieldGuideView isDashboard={true} />
      </div>
    </div>
  )
}
