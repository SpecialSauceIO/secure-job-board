'use client'

import { useState } from 'react'
import { updateProfessionalDirectorySettingsAction } from '@/app/dashboard/actions'

export default function ProfessionalDirectoryControlsCard({
  initialDiscoverable,
  initialMaskNameInSearch: _unusedMaskNameInSearch,
  initialAvailabilityFresh,
  initialAvailabilityConfirmedAt,
}: {
  initialDiscoverable: boolean
  initialMaskNameInSearch?: boolean
  initialAvailabilityFresh: boolean
  initialAvailabilityConfirmedAt?: string | null
}) {
  void _unusedMaskNameInSearch
  const [isDiscoverable, setIsDiscoverable] = useState(initialDiscoverable)
  const [isFresh, setIsFresh] = useState(initialAvailabilityFresh)
  const [confirmedAt, setConfirmedAt] = useState<string | null>(
    initialAvailabilityConfirmedAt || null
  )
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const handleUpdate = async (patch: {
    isDiscoverable?: boolean
    confirmAvailability?: boolean
  }) => {
    setSaving(true)
    setNotice(null)
    const res = await updateProfessionalDirectorySettingsAction({
      ...patch,
      directoryVisibility:
        patch.isDiscoverable !== undefined
          ? patch.isDiscoverable
            ? 'open_to_employers'
            : 'private_account'
          : undefined,
    })
    setSaving(false)
    if (res?.error) {
      setNotice({ type: 'error', text: res.error })
      return
    }
    if (patch.isDiscoverable !== undefined) setIsDiscoverable(patch.isDiscoverable)
    if (patch.confirmAvailability) {
      setIsFresh(true)
      setConfirmedAt(res?.availabilityConfirmedAt || new Date().toISOString())
      setNotice({
        type: 'success',
        text: 'Active availability confirmed for the next 30 days.',
      })
    } else {
      setNotice({
        type: 'success',
        text:
          patch.isDiscoverable === false
            ? 'Employer Directory Visibility set to Private Account.'
            : 'Employer Directory Visibility set to Open to Employers.',
      })
    }
  }

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 text-white shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              Verified Directory Passport
            </span>
            {isFresh ? (
              <span className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-400/35 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                ● Active in last 30 days
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-amber-500/15 border border-amber-400/35 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                Availability Check Recommended
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            Employer Directory Visibility &amp; Availability
          </h2>
          <p className="text-xs text-slate-300">
            Choose whether verified Employers can discover you by real name and work summary in Employer Directory Search. Your personal email and phone always stay hidden in cold search until you apply or accept an invite.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => handleUpdate({ confirmAvailability: true })}
          className="shrink-0 inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition cursor-pointer"
        >
          {saving ? 'Saving...' : '✓ Confirm Active Availability'}
        </button>
      </div>

      {!isFresh && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-3 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            Confirm your availability once every 30 days to stay prioritized at the top of verified Employer searches.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1" role="radiogroup" aria-label="Employer Directory Visibility">
        <button
          type="button"
          role="radio"
          aria-checked={isDiscoverable}
          disabled={saving}
          onClick={() => handleUpdate({ isDiscoverable: true })}
          className={`text-left flex items-start gap-3 rounded-xl border p-3.5 transition cursor-pointer disabled:opacity-60 ${
            isDiscoverable
              ? 'border-sky-500/60 bg-sky-950/35 ring-1 ring-sky-500/30'
              : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              isDiscoverable ? 'border-sky-400 bg-sky-500' : 'border-slate-600 bg-[#020617]'
            }`}
          >
            {isDiscoverable && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
          </span>
          <span className="space-y-0.5">
            <span className="block text-xs sm:text-sm font-bold text-white">
              Open to Employers
            </span>
            <span className="block text-[11px] text-slate-300 leading-relaxed">
              Discoverable by real name and work summary in Employer Directory Search. Personal email and phone stay private until you apply or accept an invite.
            </span>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={!isDiscoverable}
          disabled={saving}
          onClick={() => handleUpdate({ isDiscoverable: false })}
          className={`text-left flex items-start gap-3 rounded-xl border p-3.5 transition cursor-pointer disabled:opacity-60 ${
            !isDiscoverable
              ? 'border-emerald-500/60 bg-emerald-950/30 ring-1 ring-emerald-500/30'
              : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              !isDiscoverable ? 'border-emerald-400 bg-emerald-500' : 'border-slate-600 bg-[#020617]'
            }`}
          >
            {!isDiscoverable && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
          </span>
          <span className="space-y-0.5">
            <span className="block text-xs sm:text-sm font-bold text-white">
              Private Account
            </span>
            <span className="block text-[11px] text-slate-300 leading-relaxed">
              Hidden from cold Employer Directory Search while keeping your Verified Shield active to apply to roles directly anytime.
            </span>
          </span>
        </button>
      </div>

      <p className="text-[11px] text-slate-400">
        Your active applications, Dossiers, and messages remain strictly private between you and each specific Employer you apply to.
      </p>

      {notice && (
        <p
          className={`text-xs font-semibold ${
            notice.type === 'error' ? 'text-rose-300' : 'text-emerald-300'
          }`}
        >
          {notice.text}
          {notice.type === 'success' && confirmedAt
            ? ` (Last confirmed ${new Date(confirmedAt).toLocaleDateString()})`
            : ''}
        </p>
      )}
    </section>
  )
}
