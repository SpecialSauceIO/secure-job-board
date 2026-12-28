'use client'

import { useState, type ReactNode } from 'react'
import { SubmitButton } from '@/components/SubmitButton'
import SectionTabBar, { type SectionTabItem } from '@/components/SectionTabBar'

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

const ORDERED_KEYS: ProfilePanelKey[] = [
  'identity',
  'preferences',
  'credentials',
  'skills',
  'resume',
]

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
  const [activeTab, setActiveTab] = useState<ProfilePanelKey>('identity')

  const tabs: SectionTabItem<ProfilePanelKey>[] = ORDERED_KEYS.map((key) => {
    const meta = panelMetas[key]
    return {
      key,
      step: meta.number,
      label: meta.title,
      title: meta.subtitle,
      badge: meta.pills[0]?.label,
      badgeTone: meta.pills[0]?.tone ?? 'slate',
    }
  })

  const renderTabPanel = (key: ProfilePanelKey, content: ReactNode) => {
    const meta = panelMetas[key]
    const isActive = activeTab === key
    return (
      <section
        key={key}
        role="tabpanel"
        data-profile-panel={key}
        data-open={isActive ? 'true' : 'false'}
        className={
          isActive
            ? 'block rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-sky overflow-hidden'
            : 'hidden'
        }
      >
        <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg bg-sky-500/[0.12] text-sky-300 font-mono tabular-nums text-[13px] font-semibold flex items-center justify-center shrink-0">
              {meta.number}
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-white">
                {meta.title}
              </p>
              <p className="text-[13px] text-slate-400 mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>

          {meta.pills.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 sm:pl-0">
              {meta.pills.map((pill, idx) => (
                <span
                  key={`${key}-pill-${idx}`}
                  className={pillClasses(pill.tone)}
                >
                  {pill.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Keep all form fields mounted in the DOM via CSS hidden so inactive panels always submit their values */}
        <div className="px-5 pb-6 pt-5 space-y-5">
          {content}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-4">
      <SectionTabBar
        tabs={tabs}
        activeKey={activeTab}
        onSelect={setActiveTab}
        accent="sky"
        ariaLabel="Profile and preferences sections"
      />

      {/* Main Profile & Preferences Form wrapping Panels 1–4 + Always-Accessible Save Bar */}
      <form
        key={formSyncKey}
        id="profile-preferences-form"
        action={formAction}
        className="space-y-4"
      >
        {renderTabPanel('identity', panel1Content)}
        {renderTabPanel('preferences', panel2Content)}
        {renderTabPanel('credentials', panel3Content)}
        {renderTabPanel('skills', panel4Content)}

        {/* Always-Accessible Save Bar (shown on form tabs 1–4) */}
        <div
          className={
            activeTab === 'resume'
              ? 'hidden'
              : 'rounded-xl border border-slate-800 bg-[#0f172a] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3'
          }
        >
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
      {renderTabPanel('resume', panel5Content)}
    </div>
  )
}
