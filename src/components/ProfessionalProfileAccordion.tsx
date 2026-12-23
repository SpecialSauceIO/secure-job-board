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
      return 'ss-pill-emerald'
    case 'sky':
      return 'ss-pill-sky'
    case 'amber':
      return 'ss-pill-amber'
    default:
      return 'ss-pill-slate'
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
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0b1220] overflow-hidden ${
          isOpen ? 'ss-rail-sky' : ''
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef(key)}
          data-profile-trigger={key}
          aria-expanded={isOpen}
          onClick={() => togglePanel(key)}
          className="w-full px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-[#0f172a]/70 transition-colors cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span
              className={`h-7 w-7 rounded-lg font-mono tabular-nums text-[13px] font-semibold flex items-center justify-center shrink-0 ${
                isOpen
                  ? 'bg-sky-500/[0.12] text-sky-300'
                  : 'border border-slate-700 bg-[#0f172a] text-slate-300'
              }`}
            >
              {meta.number}
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-white">
                {meta.title}
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 sm:pl-0">
            {meta.pills.map((pill, idx) => (
              <span
                key={`${key}-pill-${idx}`}
                className={pillClasses(pill.tone)}
              >
                {pill.label}
              </span>
            ))}
            <span
              data-profile-label={key}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[13px] font-semibold shrink-0 transition-colors ${
                isOpen
                  ? 'border-sky-500/40 bg-sky-500/[0.12] text-sky-300'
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
        <p className="text-[13px] text-slate-400">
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
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[14px] text-slate-300">
            Changes across Identity, Match Preferences, Credentials, and Skills save together in one click.
          </p>
          <SubmitButton
            pendingText="Saving Profile & Preferences..."
            className="w-full sm:w-auto rounded-lg bg-[#0077D4] px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-sky-500 transition-colors cursor-pointer shrink-0"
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
