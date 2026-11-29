import Link from "next/link"
import { PublicHeader } from "@/components/PublicHeader"
import { PublicFooter } from "@/components/PublicFooter"
import W2HiringGuideView from "@/components/W2HiringGuideView"

export const metadata = {
  alternates: { canonical: "/w2-hiring" },
  title: "Built-In W-2 Employer of Record (EOR) & 4 Hiring Paths | Special Sauce",
  description:
    "Visual guide to Full-Time Direct Hire, W-2 Contract-to-Hire ($0 conversion fee), Limited W-2 Contract, and Indefinite W-2 Contract with built-in U.S. Employer of Record services.",
}

export default function W2HiringPublicPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans selection:bg-emerald-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader />
      <main className="flex-1 py-8 sm:py-12 px-4 sm:px-6 md:px-12">
        <div className="max-w-6xl mx-auto space-y-12 sm:space-y-14">
          <W2HiringGuideView isDashboard={false} />

          <section className="rounded-3xl bg-[#0b1220] border border-slate-800 p-6 sm:p-10 text-center space-y-5 shadow-xl">
            <div className="space-y-2 max-w-2xl mx-auto">
              <span className="inline-block px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                $0 Placement Commissions • $0 Conversion Fee Forever
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Hire Direct or Launch Turnkey W-2 From One Workspace
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Start in $0/mo Practice Mode for $25 (100% credited toward Month 1), draft your roles, and choose Direct Hire or Built-In W-2 for every Professional you hire.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/signup/employer"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm transition-colors shadow-md"
              >
                Verify Organization ($25) →
              </Link>
              <Link
                href="/pricing#employers"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white border border-slate-700 hover:border-emerald-400 text-sm font-extrabold transition-colors"
              >
                Compare Employer Plans →
              </Link>
              <Link
                href="/signup/professional"
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white font-extrabold text-sm transition-colors shadow-md"
              >
                Start Explorer ($5) →
              </Link>
            </div>
          </section>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
