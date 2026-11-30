import Link from "next/link"
import { PublicHeader } from "@/components/PublicHeader"
import { PublicFooter } from "@/components/PublicFooter"
import TalentShieldGuideView from "@/components/TalentShieldGuideView"
import { getPublicFoundingEmployerOfferSummary } from "@/lib/ops-bridge"

export const dynamic = "force-dynamic"

export const metadata = {
  alternates: { canonical: "/hiring-bridge" },
  title: "Verified Hiring Bridge | Special Sauce",
  description:
    "Stop applicant spam on LinkedIn and your careers page. Verified Hiring Bridge brings only ID-verified humans ($0 to applicants) who clear your 40%+ TrueFit Score™ into your pipeline.",
}

export default async function HiringBridgePublicPage() {
  const foundingOffer = await getPublicFoundingEmployerOfferSummary()
  const isFoundingLive = foundingOffer.isAvailable
  const foundingChecks = foundingOffer.sponsoredBridgeChecksPerRole || 10

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] font-sans selection:bg-emerald-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader />
      <main className="flex-1 py-8 sm:py-12 px-4 sm:px-6 md:px-12">
        <div className="max-w-6xl mx-auto space-y-12 sm:space-y-14">
          <TalentShieldGuideView isDashboard={false} foundingOffer={foundingOffer} />

          <section className="rounded-3xl bg-[#0b1220] border border-slate-800 p-6 sm:p-10 text-center space-y-5 shadow-xl">
            <div className="space-y-2 max-w-2xl mx-auto">
              <span className={`inline-block px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${isFoundingLive ? 'bg-amber-500/15 border border-amber-400/35 text-amber-300' : 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-300'}`}>
                {isFoundingLive
                  ? `Founding Employer Launch Offer · ${foundingOffer.remainingSlots} Spots Remaining`
                  : 'Included With Every Active Protected Role'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Replace Public Link Spam With Verified Hiring Bridge
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {isFoundingLive
                  ? `Verify your company for $0 (No card) · Post your first open role free + ${foundingChecks} free applicant ID checks to test on LinkedIn or your careers page.`
                  : 'Verify your organization once for $25 ($0/mo Practice Mode, 100% credited toward Month 1) and generate clean ss_inv_ links whenever you publish a role.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href={isFoundingLive ? "/signup/employer?plan=founding_launch" : "/signup/employer"}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm transition-colors shadow-md"
              >
                {isFoundingLive ? 'Verify Company for $0 (No Card) — Post Your First Role Free →' : 'Verify Organization ($25) →'}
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
