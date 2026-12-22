'use client'

import { type ReactNode } from 'react'
import { SubmitButton } from '@/components/SubmitButton'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'

export type ProfilePanelKey =
  | 'identity'
  | 'preferences'
  | 'credentials'
  | 'skills'
  | 'resume'

export interface ProfileSummaryPill {
  label: string
  tone?: 'emerald' | 'sky' | 'amber' | 'slate'
}

export interface ProfilePanelMeta {
  key: ProfilePanelKey
  number: number
  title: string
  subtitle: string
  pills: ProfileSummaryPill[]
}

function pillClasses(tone: ProfileSummaryPill['tone'] = 'slate'): string {
  switch (tone) {
    case 'emerald':
      return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
    case 'sky':
      return 'border-sky-500/35 bg-sky-500/15 text-sky-300'
    case 'amber':
      return 'border-amber-500/35 bg-amber-500/15 text-amber-300'
    default:
      return 'border-slate-700 bg-[#0f172a] text-slate-300'
  }
}

export default function ProfessionalProfileAccordion({
  formSyncKey,
  formAction,
  panelMetas,
  panel1Content,
  panel2Content,
  panel3Content,
  panel4Content,
  panel5Content,
}: {
  formSyncKey: string
  formAction: (formData: FormData) => void | Promise<void>
  panelMetas: Record<ProfilePanelKey, ProfilePanelMeta>
  panel1Content: ReactNode
  panel2Content: ReactNode
  panel3Content: ReactNode
  panel4Content: ReactNode
  panel5Content: ReactNode
}) {
  // Unified exclusive single-open sticky-safe accordion state (Panel 1 open by default)
  const {
    openKey: openPanel,
    toggleKey: togglePanel,
    registerPanelRef,
    registerHeaderRef,
  } = useExclusiveStickyAccordion<ProfilePanelKey>({
    initialOpenKey: 'identity',
    extraOffsetPx: 20,
  })

  const renderDrawer = (key: ProfilePanelKey, content: ReactNode) => {
    const meta = panelMetas[key]
    const isOpen = openPanel === key
    return (
      <section
        key={key}
        ref={registerPanelRef(key)}
        data-profile-panel={key}
        data-open={isOpen ? 'true' : 'false'}
        className="scroll-mt-36 rounded-2xl border border-slate-800 bg-[#0b1220] overflow-hidden shadow-sm"
      >
        <button
          type="button"
          ref={registerHeaderRef(key)}
          data-profile-trigger={key}
          aria-expanded={isOpen}
          onClick={() => togglePanel(key)}
          className="w-full px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span
              className={`h-7 w-7 rounded-lg border text-xs font-extrabold flex items-center justify-center shrink-0 ${
                isOpen
                  ? 'border-sky-400/50 bg-[#0077D4]/20 text-sky-300'
                  : 'border-slate-700 bg-[#0f172a] text-slate-300'
              }`}
            >
              {meta.number}
            </span>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold text-white">
                {meta.title}
              </p>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 sm:pl-0">
            {meta.pills.map((pill, idx) => (
              <span
                key={`${key}-pill-${idx}`}
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pillClasses(
                  pill.tone
                )}`}
              >
                {pill.label}
              </span>
            ))}
            <span
              data-profile-label={key}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
                isOpen
                  ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                  : 'border-slate-700 bg-[#0f172a] text-slate-300'
              }`}
            >
              <span>{isOpen ? 'Collapse' : 'Expand'}</span>
              <svg
                className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </span>
          </div>
        </button>

        {/* Keep all form fields mounted in the DOM via CSS hidden so collapsed panels always submit their values */}
        <div
          className={
            isOpen
              ? 'block px-5 pb-6 pt-4 border-t border-slate-800 space-y-5'
              : 'hidden'
          }
        >
          {content}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          Select any section below to edit. Opening a section automatically collapses the previous one while keeping all saved preferences intact.
        </p>
      </div>

      {/* Main Profile & Preferences Form wrapping Panels 1–4 + Always-Accessible Save Bar */}
      <form
        key={formSyncKey}
        id="profile-preferences-form"
        action={formAction}
        className="space-y-4"
      >
        {renderDrawer('identity', panel1Content)}
        {renderDrawer('preferences', panel2Content)}
        {renderDrawer('credentials', panel3Content)}
        {renderDrawer('skills', panel4Content)}

        {/* Always-Accessible Save Bar */}
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <p className="text-xs text-slate-300">
            Changes across Identity, Match Preferences, Credentials, and Skills save together in one click.
          </p>
          <SubmitButton
            pendingText="Saving Profile & Preferences..."
            className="w-full sm:w-auto rounded-xl bg-[#0077D4] px-7 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-sky-500 transition-colors cursor-pointer shrink-0"
          >
            Save Profile &amp; Preferences
          </SubmitButton>
        </div>
      </form>

      {/* Panel 5 sits outside the main <form> so AiResumeScanner's own <form> is never nested */}
      {renderDrawer('resume', panel5Content)}
    </div>
  )
}
