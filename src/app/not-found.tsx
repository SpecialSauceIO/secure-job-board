import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex flex-col">
      <PublicHeader fixed />
      <main className="flex-1 pt-28 sm:pt-32 pb-16 px-6 flex items-center justify-center">
        <div className="max-w-xl w-full rounded-2xl bg-[#0b1220] border border-slate-800 p-8 sm:p-10 text-center space-y-5 shadow-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-[#0f172a] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sky-400">
            404 • Page Not Found
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            We could not find that page on SpecialSauce.io
          </h1>
          <p className="text-slate-400 max-w-md mx-auto text-sm sm:text-base leading-relaxed">
            That link may have moved or been retired. Return home or explore how the Secured Workforce Ecosystem works for Employers and Professionals.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link href="/" className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold transition-colors">
              Back to Home
            </Link>
            <Link href="/how-it-works" className="px-5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 hover:border-sky-500/50 text-slate-100 text-sm font-bold transition-colors">
              How It Works
            </Link>
            <Link href="/employer-pricing" className="px-5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-800 hover:border-slate-600 text-slate-300 hover:text-white text-sm font-semibold transition-colors">
              View Pricing
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
