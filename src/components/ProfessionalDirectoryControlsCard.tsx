'use client'

import { useState } from 'react'
import { updateProfessionalDirectorySettingsAction } from '@/app/dashboard/actions'
import type { ProfessionalDirectoryVisibility } from '@/lib/ecosystem-scope'

export default function ProfessionalDirectoryControlsCard({
  initialDiscoverable,
  initialDirectoryVisibility,
  initialMaskNameInSearch: _unusedMaskNameInSearch,
  initialAvailabilityFresh,
  initialAvailabilityConfirmedAt,
}: {
  initialDiscoverable: boolean
  initialDirectoryVisibility?: ProfessionalDirectoryVisibility
  initialMaskNameInSearch?: boolean
  initialAvailabilityFresh: boolean
  initialAvailabilityConfirmedAt?: string | null
}) {
  void _unusedMaskNameInSearch
  const [directoryVisibility, setDirectoryVisibility] =
    useState<ProfessionalDirectoryVisibility>(
      initialDirectoryVisibility ||
        (initialDiscoverable ? 'open_to_employers' : 'private_account')
    )
  const [isFresh, setIsFresh] = useState(initialAvailabilityFresh)
  const [confirmedAt, setConfirmedAt] = useState<string | null>(
    initialAvailabilityConfirmedAt || null
  )
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const handleUpdate = async (patch: {
    directoryVisibility?: ProfessionalDirectoryVisibility
    confirmAvailability?: boolean
  }) => {
    setSaving(true)
    setNotice(null)
    const res = await updateProfessionalDirectorySettingsAction({
      directoryVisibility: patch.directoryVisibility,
      isDiscoverable:
        patch.directoryVisibility !== undefined
          ? patch.directoryVisibility === 'open_to_employers'
          : undefined,
      confirmAvailability: patch.confirmAvailability,
    })
    setSaving(false)
    if (res?.error) {
      setNotice({ type: 'error', text: res.error })
      return
    }
    if (patch.directoryVisibility !== undefined) {
      setDirectoryVisibility(patch.directoryVisibility)
    }
    if (patch.confirmAvailability) {
      setIsFresh(true)
      setConfirmedAt(res?.availabilityConfirmedAt || new Date().toISOString())
      setNotice({
        type: 'success',
        text: 'Active availability confirmed for the next 30 days.',
      })
    } else if (patch.directoryVisibility) {
      const label =
        patch.directoryVisibility === 'open_to_employers'
          ? 'Open to Employers'
          : patch.directoryVisibility === 'this_application_only'
          ? 'This Application Only'
          : 'Private Account'
      setNotice({
        type: 'success',
        text: `Employer Directory Visibility set to ${label}.`,
      })
    }
  }

  return (
    <section className="rounded-xl border border-slate-800 ss-rail-sky bg-[#0f172a] p-5 sm:p-6 text-white space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="ss-pill-emerald">
              Verified Directory Passport
            </span>
            {isFresh ? (
              <span className="ss-pill-sky">
                ● Active in last 30 days
              </span>
            ) : (
              <span className="ss-pill-amber">
                Availability Check Recommended
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-white">
            Employer Directory Visibility &amp; Availability
          </h2>
          <p className="text-[14px] text-slate-300 leading-relaxed">
            Choose whether verified Employers can discover you by real name and work summary in Employer Directory Search. Your personal email and phone always stay hidden in cold search until you apply or accept an invite.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => handleUpdate({ confirmAvailability: true })}
          className="shrink-0 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors cursor-pointer"
        >
          {saving ? 'Saving...' : '✓ Confirm Active Availability'}
        </button>
      </div>

      {!isFresh && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.12] px-4 py-3 text-[13px] text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            Confirm your availability once every 30 days to stay prioritized at the top of verified Employer searches.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1" role="radiogroup" aria-label="Employer Directory Visibility">
        <button
          type="button"
          role="radio"
          aria-checked={directoryVisibility === 'open_to_employers'}
          disabled={saving}
          onClick={() => handleUpdate({ directoryVisibility: 'open_to_employers' })}
          className={`text-left flex items-start gap-3 rounded-xl border p-4 transition-colors cursor-pointer disabled:opacity-60 ${
            directoryVisibility === 'open_to_employers'
              ? 'border-sky-500/60 bg-sky-500/[0.12] ss-rail-sky'
              : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              directoryVisibility === 'open_to_employers'
                ? 'border-sky-400 bg-sky-500'
                : 'border-slate-600 bg-[#020617]'
            }`}
          >
            {directoryVisibility === 'open_to_employers' && (
              <span className="h-1.5 w-1.5 rounded-full bg-slate-100" />
            )}
          </span>
          <span className="space-y-1">
            <span className="block text-[14px] font-semibold text-white">
              Open to Employers
            </span>
            <span className="block text-[13px] text-slate-300 leading-relaxed">
              Discoverable by real name and work summary in Employer Directory Search. Personal email and phone stay private until you apply or accept an invite.
            </span>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={directoryVisibility === 'private_account'}
          disabled={saving}
          onClick={() => handleUpdate({ directoryVisibility: 'private_account' })}
          className={`text-left flex items-start gap-3 rounded-xl border p-4 transition-colors cursor-pointer disabled:opacity-60 ${
            directoryVisibility === 'private_account'
              ? 'border-emerald-500/60 bg-emerald-500/[0.12] ss-rail-emerald'
              : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              directoryVisibility === 'private_account'
                ? 'border-emerald-400 bg-emerald-500'
                : 'border-slate-600 bg-[#020617]'
            }`}
          >
            {directoryVisibility === 'private_account' && (
              <span className="h-1.5 w-1.5 rounded-full bg-slate-100" />
            )}
          </span>
          <span className="space-y-1">
            <span className="block text-[14px] font-semibold text-white">
              Private Account
            </span>
            <span className="block text-[13px] text-slate-300 leading-relaxed">
              Hidden from cold Employer Directory Search while keeping your Verified Shield active to apply to roles directly anytime.
            </span>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={directoryVisibility === 'this_application_only'}
          disabled={saving}
          onClick={() => handleUpdate({ directoryVisibility: 'this_application_only' })}
          className={`text-left flex items-start gap-3 rounded-xl border p-4 transition-colors cursor-pointer disabled:opacity-60 ${
            directoryVisibility === 'this_application_only'
              ? 'border-amber-500/60 bg-amber-500/[0.12] ss-rail-amber'
              : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
          }`}
        >
          <span
            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              directoryVisibility === 'this_application_only'
                ? 'border-amber-400 bg-amber-500'
                : 'border-slate-600 bg-[#020617]'
            }`}
          >
            {directoryVisibility === 'this_application_only' && (
              <span className="h-1.5 w-1.5 rounded-full bg-slate-100" />
            )}
          </span>
          <span className="space-y-1">
            <span className="block text-[14px] font-semibold text-white">
              This Application Only
            </span>
            <span className="block text-[13px] text-slate-300 leading-relaxed">
              Restrict your profile strictly to the specific Employer(s) you have already applied to, hidden from all other directory searches.
            </span>
          </span>
        </button>
      </div>

      <p className="text-[13px] text-slate-400">
        Your active applications, Dossiers, and messages remain strictly private between you and each specific Employer you apply to.
      </p>

      {notice && (
        <p
          className={`text-[13px] font-semibold ${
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
