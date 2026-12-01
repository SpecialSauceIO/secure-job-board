'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { SubmitButton } from '@/components/SubmitButton'
import UsLocationSelector from '@/components/UsLocationSelector'
import { CANDIDATE_AVAILABILITY_STATUSES } from '@/constants/availability'
import {
  W2_WORK_AUTH_OPTIONS,
  W2WorkAuthStatus,
  evaluateW2WorkAuthorization,
  normalizeW2WorkAuthStatus,
} from '@/lib/w2-eligibility'

interface EmploymentTypeOption {
  value: string
  label: string
  desc: string
}

interface CandidatePreferencesFormProps {
  action?: (formData: FormData) => void | Promise<void>
  embedded?: boolean
  isVerified: boolean
  initialMinSalary: string
  initialEmploymentTypes: string[]
  employmentTypeOptions: EmploymentTypeOption[]
  initialWorkModel: string
  initialAvailabilityWindow: string
  initialLocation: string
  initialWorkAuthStatus?: string
  hiddenExperienceYears?: string
  hiddenBio?: string
  hiddenStructuredSkillsJson?: string
}

export default function CandidatePreferencesForm({
  action,
  embedded = false,
  isVerified,
  initialMinSalary,
  initialEmploymentTypes,
  employmentTypeOptions,
  initialWorkModel,
  initialAvailabilityWindow,
  initialLocation,
  initialWorkAuthStatus = 'us_citizen',
  hiddenExperienceYears = '',
  hiddenBio = '',
  hiddenStructuredSkillsJson = '[]',
}: CandidatePreferencesFormProps) {
  const [minSalary, setMinSalary] = useState(initialMinSalary)
  const [selectedEmpTypes, setSelectedEmpTypes] = useState<string[]>(
    initialEmploymentTypes
  )
  const [workModel, setWorkModel] = useState(initialWorkModel || 'remote')
  const [availabilityWindow, setAvailabilityWindow] = useState(
    initialAvailabilityWindow
  )
  const [location, setLocation] = useState(initialLocation || '')
  const [workAuthStatus, setWorkAuthStatus] = useState<W2WorkAuthStatus>(
    normalizeW2WorkAuthStatus(initialWorkAuthStatus)
  )

  useEffect(() => {
    setMinSalary(initialMinSalary)
  }, [initialMinSalary])

  useEffect(() => {
    setSelectedEmpTypes(initialEmploymentTypes)
  }, [initialEmploymentTypes])

  useEffect(() => {
    setWorkModel(initialWorkModel || 'remote')
  }, [initialWorkModel])

  useEffect(() => {
    setAvailabilityWindow(initialAvailabilityWindow)
  }, [initialAvailabilityWindow])

  useEffect(() => {
    setLocation(initialLocation || '')
  }, [initialLocation])

  useEffect(() => {
    setWorkAuthStatus(normalizeW2WorkAuthStatus(initialWorkAuthStatus))
  }, [initialWorkAuthStatus])

  const optedIntoW2Contract = selectedEmpTypes.some(
    (t) =>
      t === 'Contract-to-Hire' ||
      t === 'Seasonal / Temporary' ||
      t === 'Contract (W-2 Fixed-Term)' ||
      t === 'Contract (W-2 Open-Ended)'
  )
  const workAuthEval = evaluateW2WorkAuthorization(workAuthStatus)

  const toggleEmploymentType = (val: string) => {
    setSelectedEmpTypes((prev) => {
      if (prev.includes(val)) {
        if (prev.length <= 1) return prev
        return prev.filter((item) => item !== val)
      }
      return [...prev, val]
    })
  }

  const isPausedStatus = availabilityWindow.startsWith('Paused')

  const fieldsBody = (
    <div
      className={
        !isVerified
          ? 'opacity-45 pointer-events-none select-none grayscale space-y-6'
          : 'space-y-6'
      }
    >
        {/* 1. MINIMUM SALARY EXPECTATION */}
        <div>
          <label className="block text-sm font-bold text-slate-700">
            Minimum Salary Expectation (Annual USD)
          </label>
          <div className="relative mt-2">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
              <span className="text-slate-500 font-bold">$</span>
            </div>
            <input
              type="number"
              min={0}
              step={1000}
              name="min_salary_expectation"
              value={minSalary}
              onChange={(e) => setMinSalary(e.target.value)}
              placeholder="95000"
              className="block w-full rounded-lg border border-slate-300 bg-white pl-8 pr-16 py-2.5 text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm font-bold"
            />
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5">
              <span className="text-xs font-extrabold text-slate-400">
                USD /yr
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Employers whose role maximum budget (annual or annualized hourly rate) falls below this floor are blocked from sending you inbound invitations.
          </p>
        </div>

        {/* 2. ACCEPTED EMPLOYMENT TYPES (DEALBREAKER) */}
        <div className="pt-2 border-t border-slate-300">
          <label className="block text-sm font-bold text-slate-700">
            Accepted Employment Types (Dealbreaker)
          </label>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">
            Select all employment arrangements you accept. At least one option stays active so roles outside your selection are blocked automatically.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {employmentTypeOptions.map((opt) => {
              const isChecked = selectedEmpTypes.includes(opt.value)
              return (
                <label
                  key={opt.value}
                  className={`relative flex items-start gap-3 p-3.5 rounded-xl border-2 transition-colors cursor-pointer ${
                    isChecked
                      ? 'border-indigo-300 bg-indigo-50/40'
                      : 'border-slate-300 bg-slate-50/60 hover:bg-indigo-50/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    name="employment_types"
                    value={opt.value}
                    checked={isChecked}
                    onChange={() => toggleEmploymentType(opt.value)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="text-xs">
                    <span className="font-extrabold text-slate-900 block">
                      {opt.label}
                    </span>
                    <span className="text-slate-500 leading-snug block mt-0.5">
                      {opt.desc}
                    </span>
                  </div>
                </label>
              )
            })}
          </div>
        </div>

        {/* 3. PREFERRED WORK MODEL & SEARCH AVAILABILITY */}
        <div className="pt-2 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-bold text-slate-700">
              Preferred Work Model (Dealbreaker)
            </label>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">
              Controls which work arrangements verified employers are permitted to send you.
            </p>
            <select
              name="preferred_work_model"
              value={workModel}
              onChange={(e) => setWorkModel(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
            >
              <option value="remote">Remote Only</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
              <option value="any">Open to Any Model</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700">
              ⚡ Search Status &amp; Start Availability
            </label>
            <p className="text-xs text-slate-500 mt-0.5 mb-2">
              Signals your notice period to verified employers or pauses inbound invitations.
            </p>
            <select
              name="availability_window"
              value={availabilityWindow}
              onChange={(e) => setAvailabilityWindow(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
            >
              {CANDIDATE_AVAILABILITY_STATUSES.map((statusOpt) => (
                <option key={statusOpt} value={statusOpt}>
                  {statusOpt}
                </option>
              ))}
            </select>
            {isPausedStatus && (
              <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
                Inbound employer invitations are paused while this status is active.
              </p>
            )}
          </div>
        </div>

        {/* 4. U.S. WORK AUTHORIZATION (W-2 PLACEMENT ELIGIBILITY) */}
        <div className="pt-2 border-t border-slate-300 space-y-2.5">
          <div>
            <label className="block text-sm font-bold text-slate-700">
              U.S. Work Authorization Status
            </label>
            <p className="text-xs text-slate-500 mt-0.5">
              Direct Hire roles remain open across all employer-sponsored visa paths. Selecting your status below helps clarify eligibility when you opt into W-2 Contract or W-2 Contract-to-Hire roles.
            </p>
          </div>
          <select
            name="work_auth_status"
            value={workAuthStatus}
            onChange={(e) =>
              setWorkAuthStatus(normalizeW2WorkAuthStatus(e.target.value))
            }
            className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
          >
            {W2_WORK_AUTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {optedIntoW2Contract && !workAuthEval.w2Eligible && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 leading-relaxed space-y-1">
              <p className="font-extrabold">
                Direct Hire Only for {workAuthEval.label}
              </p>
              <p>
                Direct Full-Time Hire onto company payroll remains 100% open to you when an Employer sponsors directly. Built-in W-2 Contract and W-2 Contract-to-Hire placements administered by our Employer of Record partner do not sponsor STEM OPT extensions (Form I-983) or employer-sponsored visas (H-1B, TN, L-1, O-1, E-3).
              </p>
            </div>
          )}

          {optedIntoW2Contract && workAuthEval.conversionNote && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3 text-xs text-emerald-950 leading-relaxed space-y-1">
              <p className="font-extrabold">
                ✓ Eligible for W-2 Contract &amp; Contract-to-Hire ($0 Conversion Path)
              </p>
              <p>{workAuthEval.conversionNote}</p>
            </div>
          )}
        </div>

        {/* 5. US CASCADING LOCATION SELECTOR */}
        <div className="pt-2 border-t border-slate-300">
          <label className="block text-sm font-bold text-slate-700 mb-1">
            Target Work Location
          </label>
          <p className="text-xs text-slate-500 mb-3">
            Select your preferred US state and metro area for hybrid or on-site roles, or choose US Remote alignment when set to Remote Only.
          </p>
          <UsLocationSelector
            name="location"
            value={location}
            onChange={(val) => setLocation(val)}
            workModel={workModel}
            allowRemoteOption={workModel === 'remote' || workModel === 'any'}
          />
          {optedIntoW2Contract && (workModel === 'remote' || workModel === 'any') && (
            <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px] font-medium text-sky-950 leading-relaxed">
              <strong>Remote W-2 Statutory Location:</strong> For remote W-2 Contract or W-2 Contract-to-Hire placements, your verified home city and state are registered as your statutory work location for tax withholding and local statutory ordinances (such as San Francisco HCSO or Chicago Paid Leave). Form I-9 (Sections 1 &amp; 2) and a standard $15 background check must clear prior to Day 1.
            </p>
          )}
        </div>

      {!embedded && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold text-slate-900">
              Looking for Industry Vertical, Education, Certifications, Languages, or Core Skills?
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Your professional capabilities and credentials live exclusively on your Anonymous Profile so you never have to maintain duplicate fields.
            </p>
          </div>
          <Link
            href="/dashboard/profile"
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold border border-indigo-200 transition-colors"
          >
            Edit My Profile &rarr;
          </Link>
        </div>
      )}
    </div>
  )

  if (embedded) {
    return fieldsBody
  }

  return (
    <form
      action={action}
      className="bg-white p-4 sm:p-6 md:p-8 rounded-2xl border-2 border-slate-300 shadow-sm space-y-6"
    >
      <input type="hidden" name="experience_years" value={hiddenExperienceYears} />
      <input type="hidden" name="bio" value={hiddenBio} />
      <input
        type="hidden"
        name="structured_skills"
        value={hiddenStructuredSkillsJson}
      />
      {fieldsBody}
      <div className="pt-4 flex justify-end">
        <SubmitButton
          disabled={!isVerified}
          pendingText="Saving Preferences..."
          className="w-full sm:w-auto rounded-xl bg-indigo-600 px-8 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
        >
          Save Match Preferences
        </SubmitButton>
      </div>
    </form>
  )
}