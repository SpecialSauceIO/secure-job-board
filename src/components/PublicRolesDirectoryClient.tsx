'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import type { PublicDirectoryRoleItem } from '@/lib/public-roles-showcase'

const WORK_MODEL_FILTERS = ['All', 'Remote', 'Hybrid', 'On-Site'] as const
const EMPLOYMENT_TYPE_FILTERS = ['All', 'Direct W-2', '1099 / C2C', 'Contract-to-Hire'] as const

export function PublicRolesDirectoryClient({
  roles,
  isDevShowcase = false,
}: {
  roles: PublicDirectoryRoleItem[]
  isDevShowcase?: boolean
}) {
  const [keyword, setKeyword] = useState('')
  const [workModel, setWorkModel] = useState<(typeof WORK_MODEL_FILTERS)[number]>('All')
  const [employmentType, setEmploymentType] =
    useState<(typeof EMPLOYMENT_TYPE_FILTERS)[number]>('All')

  const filteredRoles = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return roles.filter((role) => {
      if (workModel !== 'All' && role.workModel !== workModel) return false
      if (employmentType !== 'All' && role.employmentType !== employmentType) return false
      if (!q) return true
      const haystack = [
        role.title,
        role.companyName,
        role.industry,
        role.location,
        role.workModel,
        role.employmentType,
        role.skills.join(' '),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [roles, keyword, workModel, employmentType])

  const hasFilters = keyword.trim().length > 0 || workModel !== 'All' || employmentType !== 'All'

  return (
    <div className="space-y-6">
      {isDevShowcase && (
        <div
          data-roles-showcase-banner="true"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong className="font-bold text-amber-100">Local Walkthrough Showcase Preview:</strong>{' '}
            Displaying multi-industry sample openings across verified Texas &amp; U.S. employers.
          </span>
          <span className="font-mono text-[11px] text-amber-300">DEV ONLY</span>
        </div>
      )}

      {/* Search & Filter Strip */}
      <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="public-roles-search" className="sr-only">
              Search verified open roles
            </label>
            <input
              id="public-roles-search"
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search by role title, company, city, or skill (e.g. HVAC, Dental, CPA, Austin, AWS)..."
              className="w-full rounded-xl border border-slate-700 bg-[#020617] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setKeyword('')
                setWorkModel('All')
                setEmploymentType('All')
              }}
              className="shrink-0 rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Arrangement:
            </span>
            {WORK_MODEL_FILTERS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setWorkModel(opt)}
                aria-pressed={workModel === opt}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  workModel === opt
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-slate-800 bg-[#0f172a] text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Type:
            </span>
            {EMPLOYMENT_TYPE_FILTERS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setEmploymentType(opt)}
                aria-pressed={employmentType === opt}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  employmentType === opt
                    ? 'border-emerald-400 bg-emerald-500/20 text-white'
                    : 'border-slate-800 bg-[#0f172a] text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
        <p>
          Showing{' '}
          <strong className="text-white font-bold">{filteredRoles.length}</strong> of{' '}
          <strong className="text-slate-200 font-bold">{roles.length}</strong> active verified{' '}
          {roles.length === 1 ? 'opening' : 'openings'}
        </p>
        <p className="text-slate-400">
          Browsing and reviewing role details uses <strong className="text-emerald-300">0 ID checks</strong>.
        </p>
      </div>

      {/* Unified Option A Dark-Slate Ledger List */}
      {filteredRoles.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-10 text-center space-y-2">
          <p className="text-base font-bold text-white">No matching verified openings right now.</p>
          <p className="text-sm text-slate-400">
            Try clearing a filter or broadening your search keyword.
          </p>
        </div>
      ) : (
        <div
          data-roles-ledger="true"
          className="rounded-2xl border border-slate-800 bg-[#0f172a] divide-y divide-slate-800 overflow-hidden"
        >
          {filteredRoles.map((role) => (
            <article
              key={role.id}
              data-role-row={role.id}
              className="p-5 sm:p-6 hover:bg-[#0b1220]/70 transition flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {role.companyName}
                  </span>
                  <span className="text-xs font-medium text-slate-400">{role.industry}</span>
                  <span className="text-slate-700">·</span>
                  <span className="text-xs font-mono text-slate-400">
                    {role.daysRemaining}d left in 30d window
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  <Link
                    href={role.applyHref}
                    className="hover:text-sky-300 transition-colors"
                  >
                    {role.title}
                  </Link>
                </h2>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs sm:text-sm text-slate-300">
                  <span className="rounded-md border border-slate-700 bg-[#020617] px-2.5 py-0.5 text-xs font-bold text-sky-300">
                    {role.workModel}
                  </span>
                  <span>{role.location}</span>
                  <span className="text-slate-600">·</span>
                  <span className="font-bold text-emerald-300">{role.payLabel}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300">{role.employmentType}</span>
                </div>

                {role.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {role.skills.slice(0, 5).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border border-slate-800 bg-[#020617] px-2.5 py-0.5 text-[11px] font-medium text-slate-300"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-2 shrink-0">
                <Link
                  href={role.applyHref}
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm transition whitespace-nowrap"
                >
                  Apply Directly →
                </Link>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  40%+ automatic match (TrueFit™)
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
