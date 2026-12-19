'use client'

import { useState } from 'react'
import { updateProfessionalDirectorySettingsAction } from '@/app/dashboard/actions'

export default function ProfessionalDirectoryControlsCard({
  initialDiscoverable,
  initialMaskNameInSearch,
  initialAvailabilityFresh,
  initialAvailabilityConfirmedAt,
}: {
  initialDiscoverable: boolean
  initialMaskNameInSearch: boolean
  initialAvailabilityFresh: boolean
  initialAvailabilityConfirmedAt?: string | null
}) {
  const [isDiscoverable, setIsDiscoverable] = useState(initialDiscoverable)
  const [maskNameInSearch, setMaskNameInSearch] = useState(initialMaskNameInSearch)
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
    maskNameInSearch?: boolean
    confirmAvailability?: boolean
  }) => {
    setSaving(true)
    setNotice(null)
    const res = await updateProfessionalDirectorySettingsAction(patch)
    setSaving(false)
    if (res?.error) {
      setNotice({ type: 'error', text: res.error })
      return
    }
    if (patch.isDiscoverable !== undefined) setIsDiscoverable(patch.isDiscoverable)
    if (patch.maskNameInSearch !== undefined) setMaskNameInSearch(patch.maskNameInSearch)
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
        text: 'Directory visibility preferences updated.',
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
            Directory Visibility &amp; Availability
          </h2>
          <p className="text-xs text-slate-300">
            Control how verified Employers discover your profile in the Secured Workforce Ecosystem directory. Your direct email, phone, and resume stay protected until you apply or accept outreach.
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <label className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 cursor-pointer hover:border-slate-700 transition">
          <input
            type="checkbox"
            disabled={saving}
            checked={isDiscoverable}
            onChange={(e) => handleUpdate({ isDiscoverable: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#020617] text-emerald-500 focus:ring-emerald-500/40"
          />
          <span className="space-y-0.5">
            <span className="block text-xs sm:text-sm font-bold text-white">
              {isDiscoverable ? 'Directory Listing Active' : 'Directory Listing Paused'}
            </span>
            <span className="block text-[11px] text-slate-400">
              Allow verified Employers to discover your profile and send direct outreach invitations.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 cursor-pointer hover:border-slate-700 transition">
          <input
            type="checkbox"
            disabled={saving}
            checked={maskNameInSearch}
            onChange={(e) => handleUpdate({ maskNameInSearch: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#020617] text-sky-500 focus:ring-sky-500/40"
          />
          <span className="space-y-0.5">
            <span className="block text-xs sm:text-sm font-bold text-white">
              Mask My Name in Passive Directory Search
            </span>
            <span className="block text-[11px] text-slate-400">
              Unchecked shows your real name to verified Employers by default. Check to mask your name in passive directory search until you accept an Employer outreach.
            </span>
          </span>
        </label>
      </div>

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
