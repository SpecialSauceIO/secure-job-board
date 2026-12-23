'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { SubmitButton } from '@/components/SubmitButton'
import UsLocationSelector from '@/components/UsLocationSelector'
import { CANDIDATE_AVAILABILITY_STATUSES } from '@/constants/availability'
import {
  WORK_AUTH_OPTIONS,
  WorkAuthStatus,
  normalizeWorkAuthStatus,
} from '@/constants/work-auth'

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
  const [workAuthStatus, setWorkAuthStatus] = useState<WorkAuthStatus>(
    normalizeWorkAuthStatus(initialWorkAuthStatus)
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
    setWorkAuthStatus(normalizeWorkAuthStatus(initialWorkAuthStatus))
  }, [initialWorkAuthStatus])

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
          <label className="block text-[14px] font-semibold text-slate-200">
            Minimum Salary Expectation (Annual USD)
          </label>
          <div className="relative mt-2">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
              <span className="text-slate-400 font-mono font-semibold">$</span>
            </div>
            <input
              type="number"
              min={0}
              step={1000}
              name="min_salary_expectation"
              value={minSalary}
              onChange={(e) => setMinSalary(e.target.value)}
              placeholder="95000"
              className="block w-full rounded-lg border border-slate-700 bg-[#0b1220] pl-8 pr-20 py-2.5 text-white font-mono tabular-nums focus:border-sky-500 focus:outline-none text-[15px] font-semibold"
            />
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5">
              <span className="text-[13px] font-mono font-semibold text-slate-400">
                USD /yr
              </span>
            </div>
          </div>
          <p className="text-[13px] text-slate-400 mt-1.5 leading-relaxed">
            Employers whose role maximum budget (annual or annualized hourly rate) falls below this floor are blocked from sending you inbound invitations.
          </p>
        </div>

        {/* 2. ACCEPTED EMPLOYMENT TYPES (DEALBREAKER) */}
        <div className="pt-4 border-t border-slate-800">
          <label className="block text-[14px] font-semibold text-slate-200">
            Accepted Employment Types (Dealbreaker)
          </label>
          <p className="text-[13px] text-slate-400 mt-1 mb-3 leading-relaxed">
            Select all employment arrangements you accept. At least one option stays active so roles outside your selection are blocked automatically.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {employmentTypeOptions.map((opt) => {
              const isChecked = selectedEmpTypes.includes(opt.value)
              return (
                <label
                  key={opt.value}
                  className={`relative flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    isChecked
                      ? 'border-sky-500/50 bg-sky-500/[0.12] ss-rail-sky'
                      : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    name="employment_types"
                    value={opt.value}
                    checked={isChecked}
                    onChange={() => toggleEmploymentType(opt.value)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 text-[#0077D4] focus:ring-sky-500"
                  />
                  <div className="text-[13px]">
                    <span className="font-semibold text-white block">
                      {opt.label}
                    </span>
                    <span className="text-slate-400 leading-snug block mt-0.5">
                      {opt.desc}
                    </span>
                  </div>
                </label>
              )
            })}
          </div>
        </div>

        {/* 3. PREFERRED WORK MODEL & SEARCH AVAILABILITY */}
        <div className="pt-4 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-[14px] font-semibold text-slate-200">
              Preferred Work Model (Dealbreaker)
            </label>
            <p className="text-[13px] text-slate-400 mt-1 mb-2 leading-relaxed">
              Controls which work arrangements verified employers are permitted to send you.
            </p>
            <select
              name="preferred_work_model"
              value={workModel}
              onChange={(e) => setWorkModel(e.target.value)}
              className="block w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white focus:border-sky-500 focus:outline-none py-2.5 px-3.5 text-[15px] cursor-pointer"
            >
              <option value="remote">Remote Only</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
              <option value="any">Open to Any Model</option>
            </select>
          </div>

          <div>
            <label className="block text-[14px] font-semibold text-slate-200">
              Search Status &amp; Start Availability
            </label>
            <p className="text-[13px] text-slate-400 mt-1 mb-2 leading-relaxed">
              Signals your notice period to verified employers or pauses inbound invitations.
            </p>
            <select
              name="availability_window"
              value={availabilityWindow}
              onChange={(e) => setAvailabilityWindow(e.target.value)}
              className="block w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white focus:border-sky-500 focus:outline-none py-2.5 px-3.5 text-[15px] cursor-pointer"
            >
              {CANDIDATE_AVAILABILITY_STATUSES.map((statusOpt) => (
                <option key={statusOpt} value={statusOpt}>
                  {statusOpt}
                </option>
              ))}
            </select>
            {isPausedStatus && (
              <p className="text-[13px] font-semibold text-amber-300 bg-amber-500/[0.12] border border-amber-500/30 rounded-lg px-3 py-2 mt-2">
                Inbound employer invitations are paused while this status is active.
              </p>
            )}
          </div>
        </div>

        {/* 4. U.S. WORK AUTHORIZATION */}
        <div className="pt-4 border-t border-slate-800 space-y-2.5">
          <div>
            <label className="block text-[14px] font-semibold text-slate-200">
              U.S. Work Authorization Status
            </label>
            <p className="text-[13px] text-slate-400 mt-1 leading-relaxed">
              Helps verified employers match you with Direct W-2 Hire and Direct Contractor roles aligned with your work authorization.
            </p>
          </div>
          <select
            name="work_auth_status"
            value={workAuthStatus}
            onChange={(e) =>
              setWorkAuthStatus(normalizeWorkAuthStatus(e.target.value))
            }
            className="block w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white focus:border-sky-500 focus:outline-none py-2.5 px-3.5 text-[15px] cursor-pointer"
          >
            {WORK_AUTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* 5. US CASCADING LOCATION SELECTOR */}
        <div className="pt-4 border-t border-slate-800">
          <label className="block text-[14px] font-semibold text-slate-200 mb-1">
            Target Work Location
          </label>
          <p className="text-[13px] text-slate-400 mb-3 leading-relaxed">
            Select your preferred US state and metro area for hybrid or on-site roles, or choose US Remote alignment when set to Remote Only.
          </p>
          <UsLocationSelector
            name="location"
            value={location}
            onChange={(val) => setLocation(val)}
            workModel={workModel}
            allowRemoteOption={workModel === 'remote' || workModel === 'any'}
          />
        </div>

      {!embedded && (
        <div className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[14px] font-semibold text-white">
              Looking for Industry Vertical, Education, Certifications, Languages, or Core Skills?
            </p>
            <p className="text-[13px] text-slate-400 mt-0.5">
              Your professional capabilities and credentials live exclusively on your Profile so you never have to maintain duplicate fields.
            </p>
          </div>
          <Link
            href="/dashboard/profile"
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 text-sky-300 text-[13px] font-semibold transition-colors"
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
      className="bg-[#0f172a] p-5 sm:p-6 md:p-8 rounded-xl border border-slate-800 space-y-6"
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
          className="w-full sm:w-auto rounded-lg bg-[#0077D4] px-8 py-2.5 text-[14px] font-semibold text-white hover:bg-sky-500 transition-colors cursor-pointer"
        >
          Save Match Preferences
        </SubmitButton>
      </div>
    </form>
  )
}