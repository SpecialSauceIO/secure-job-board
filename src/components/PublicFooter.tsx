import Link from 'next/link'
import { LEGAL_CONFIG } from '@/constants/legal'

export function PublicFooter() {
  return (
    <footer className="bg-[#050a18] border-t border-slate-800/90 text-slate-300 pt-14 pb-12 sm:pt-16 sm:pb-14 px-5 sm:px-6 md:px-10 w-full overflow-hidden">
      <div className="max-w-7xl mx-auto">
        {/* Upper Architectural Grid: Brand & Corporate HQ + 4 Side-by-Side Link Columns (2x2 on mobile/tablet, 5-col single row on desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr_1fr_1fr_1fr] gap-10 lg:gap-8">
          {/* Column 1: Brand & Headquarters (logo offset matches 14-15px transparent left PNG padding) */}
          <div className="space-y-3.5">
            <Link
              href="/"
              className="inline-flex items-center -ml-[14px] sm:-ml-[15px] hover:opacity-90 transition-opacity focus:outline-none"
            >
              <img
                src="/logo.png?v=20261024"
                alt="specialsauce.io Logo"
                width={320}
                height={80}
                className="h-11 sm:h-12 w-auto object-contain"
              />
            </Link>
            <div className="text-sm text-slate-400 leading-relaxed space-y-1">
              <p className="whitespace-nowrap">5900 Balcones Dr #34619</p>
              <p className="whitespace-nowrap">Austin, TX 78731</p>
              <p className="whitespace-nowrap">
                <a
                  href={`mailto:${LEGAL_CONFIG.supportEmail}`}
                  className="text-slate-300 hover:text-white transition-colors underline-offset-4 hover:underline"
                >
                  {LEGAL_CONFIG.supportEmail}
                </a>
              </p>
            </div>
          </div>

          {/* Columns 2–5: 2x2 grid on mobile/tablet, flattened into columns 2–5 on lg+ via lg:contents */}
          <div className="grid grid-cols-2 gap-8 sm:gap-10 lg:contents">
            {/* Column 2: Employers */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                Employers
              </h3>
              <ul className="space-y-3 text-sm font-medium text-slate-400">
                <li>
                  <Link href="/how-it-works?tab=employer" className="hover:text-white transition-colors whitespace-nowrap">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link href="/pricing#employers" className="hover:text-white transition-colors whitespace-nowrap">
                    Plans &amp; Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/hiring-bridge" className="hover:text-white transition-colors whitespace-nowrap">
                    Verified Hiring Bridge
                  </Link>
                </li>
                <li>
                  <Link href="/signup/employer" className="text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap">
                    Practice Mode ($0)
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 3: Professionals */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                Professionals
              </h3>
              <ul className="space-y-3 text-sm font-medium text-slate-400">
                <li>
                  <Link href="/how-it-works?tab=professional" className="hover:text-white transition-colors whitespace-nowrap">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link href="/pricing#professionals" className="hover:text-white transition-colors whitespace-nowrap">
                    Plans &amp; Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/security" className="hover:text-white transition-colors whitespace-nowrap">
                    2-Stage Privacy Vault
                  </Link>
                </li>
                <li>
                  <Link href="/signup/professional" className="text-sky-400 hover:text-sky-300 transition-colors whitespace-nowrap">
                    Start Explorer ($5)
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 4: Partners */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                Partners
              </h3>
              <ul className="space-y-3 text-sm font-medium text-slate-400">
                <li>
                  <Link href="/partners#how-it-works" className="hover:text-white transition-colors whitespace-nowrap">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link href="/partners#packages" className="hover:text-white transition-colors whitespace-nowrap">
                    Plans &amp; Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/partners/compliance" className="hover:text-white transition-colors whitespace-nowrap">
                    FERPA &amp; Procurement
                  </Link>
                </li>
                <li>
                  <Link href="/partners/enroll" className="text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap">
                    Enroll Institution
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 5: Ecosystem & Trust */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white mb-4">
                Ecosystem &amp; Trust
              </h3>
              <ul className="space-y-3 text-sm font-medium text-slate-400">
                <li>
                  <Link href="/about" className="hover:text-white transition-colors whitespace-nowrap">
                    About SpecialSauce
                  </Link>
                </li>
                <li>
                  <Link href="/security" className="hover:text-white transition-colors whitespace-nowrap">
                    Security &amp; Trust
                  </Link>
                </li>
                <li>
                  <Link href="/faq" className="hover:text-white transition-colors whitespace-nowrap">
                    Help &amp; FAQ
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="hover:text-white transition-colors whitespace-nowrap">
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Themed Social Badges Bar */}
        <div className="mt-12 pt-8 border-t border-slate-800/90 flex flex-col lg:flex-row items-center justify-between gap-5">
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs font-medium text-slate-400">
            <p className="whitespace-nowrap">
              © {new Date().getFullYear()} {LEGAL_CONFIG.legalEntityName}. All rights reserved.
            </p>
            <Link href="/terms" className="hover:text-white transition-colors whitespace-nowrap">
              Terms of Service
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors whitespace-nowrap">
              Privacy Policy
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5">
            <a
              href="https://www.linkedin.com/company/specialsauceio/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SpecialSauce.io on LinkedIn"
              className="group inline-flex items-center gap-2 rounded-full border border-slate-700/90 bg-[#0b1220] px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:bg-sky-950/60 hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current text-sky-400">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
              </svg>
              <span>LinkedIn</span>
            </a>
            <a
              href="https://x.com/specialsauceio"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SpecialSauce.io on X (Twitter)"
              className="group inline-flex items-center gap-2 rounded-full border border-slate-700/90 bg-[#0b1220] px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current text-slate-100">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
              <span>X (Twitter)</span>
            </a>
            <a
              href="https://www.youtube.com/channel/UCIAZM_kRqw0t1aPn1UFvneQ"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SpecialSauce.io on YouTube"
              className="group inline-flex items-center gap-2 rounded-full border border-slate-700/90 bg-[#0b1220] px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-rose-400 hover:bg-rose-950/60 hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current text-rose-400">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
              <span>YouTube</span>
            </a>
            <a
              href="https://www.instagram.com/specialsauce.io/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SpecialSauce.io on Instagram"
              className="group inline-flex items-center gap-2 rounded-full border border-slate-700/90 bg-[#0b1220] px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-fuchsia-400 hover:bg-fuchsia-950/60 hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current text-fuchsia-400">
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
              </svg>
              <span>Instagram</span>
            </a>
            <a
              href="https://www.facebook.com/profile.php?id=61595271106490"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SpecialSauce.io on Facebook"
              className="group inline-flex items-center gap-2 rounded-full border border-slate-700/90 bg-[#0b1220] px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-blue-400 hover:bg-blue-950/60 hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current text-blue-400">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              <span>Facebook</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
