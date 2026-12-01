'use client'

import {
  W2_SUPPORTED_CATEGORY_OPTIONS,
  W2_BLOCKED_CATEGORY_OPTIONS,
  W2_HEALTHCARE_EXCLUSION_OPTIONS,
  W2_WORKPLACE_HAZARD_OPTIONS,
  W2_CORE_DISCLOSURES,
  W2RoleCategory,
  W2HealthcareSubExclusion,
  W2WorkplaceHazard,
  W2RoleEligibilityResult,
} from '@/lib/w2-eligibility'

interface W2RoleEligibilityGuardProps {
  evaluation: W2RoleEligibilityResult
  industry: string
  workModel: string
  w2RoleCategory: W2RoleCategory
  healthcareExclusions: W2HealthcareSubExclusion[]
  workplaceHazards: W2WorkplaceHazard[]
  customReviewRequested: boolean
  onCategoryChange: (cat: W2RoleCategory) => void
  onToggleHealthcareExclusion: (val: W2HealthcareSubExclusion) => void
  onToggleWorkplaceHazard: (val: W2WorkplaceHazard) => void
  onToggleCustomReview: (checked: boolean) => void
  onSwitchToDirectHire: () => void
}

export default function W2RoleEligibilityGuard({
  evaluation,
  industry,
  workModel,
  w2RoleCategory,
  healthcareExclusions,
  workplaceHazards,
  customReviewRequested,
  onCategoryChange,
  onToggleHealthcareExclusion,
  onToggleWorkplaceHazard,
  onToggleCustomReview,
  onSwitchToDirectHire,
}: W2RoleEligibilityGuardProps) {
  if (!evaluation.isW2Track) {
    return (
      <>
        <input type="hidden" name="w2_role_category" value="" />
        <input type="hidden" name="w2_healthcare_exclusions" value="" />
        <input type="hidden" name="w2_workplace_hazards" value="" />
        <input type="hidden" name="w2_custom_review_requested" value="false" />
      </>
    )
  }

  const showHealthcareSection =
    w2RoleCategory === 'eligible_healthcare' ||
    industry.toLowerCase().includes('healthcare') ||
    evaluation.detectedKeywords.detectedHealthcareExclusions.length > 0

  return (
    <div className="space-y-4 pt-3 border-t border-sky-200/80">
      <input type="hidden" name="w2_role_category" value={w2RoleCategory} />
      <input
        type="hidden"
        name="w2_healthcare_exclusions"
        value={healthcareExclusions.join(',')}
      />
      <input
        type="hidden"
        name="w2_workplace_hazards"
        value={workplaceHazards.join(',')}
      />
      <input
        type="hidden"
        name="w2_custom_review_requested"
        value={customReviewRequested ? 'true' : 'false'}
      />

      {/* W-2 Work Classification Selector */}
      <div className="rounded-xl border border-slate-300 bg-white p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-800">
              W-2 Role Work Classification (Applies Only to W-2 Contract Tracks)
            </label>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Select the day-to-day duties for this role. Corporate office roles inside any industry remain eligible for W-2 payroll; excluded trades and clinical settings stay 100% open for Direct Hire.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 border border-sky-200">
            W-2 Payroll &amp; Compliance Check
          </span>
        </div>

        <select
          value={w2RoleCategory}
          onChange={(e) => onCategoryChange(e.target.value as W2RoleCategory)}
          className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-xs focus:border-sky-600 focus:ring-sky-600 py-2 px-3 text-sm font-semibold cursor-pointer"
        >
          <optgroup label="Supported W-2 Payroll & Compliance Categories">
            {W2_SUPPORTED_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                ✓ {opt.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Direct Hire Only (Not Covered Under W-2 Contract Payroll)">
            {W2_BLOCKED_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Direct Hire Only — {opt.label}
              </option>
            ))}
          </optgroup>
        </select>

        {/* Healthcare Clinical Setting Sub-Exclusions */}
        {showHealthcareSection && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div>
              <p className="text-xs font-extrabold text-slate-900">
                Healthcare Clinical Setting Check
              </p>
              <p className="text-[11px] text-slate-600">
                Hospital &amp; Long-Term Care nursing and allied roles (RN, LPN, CNA, Med Tech, Medical Assistant) are eligible for W-2 payroll. Check any setting below that applies to this role (Direct Hire only):
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {W2_HEALTHCARE_EXCLUSION_OPTIONS.map((opt) => {
                const checked =
                  healthcareExclusions.includes(opt.value) ||
                  evaluation.detectedKeywords.detectedHealthcareExclusions.includes(
                    opt.value
                  )
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      checked
                        ? 'border-rose-300 bg-rose-50 text-rose-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleHealthcareExclusion(opt.value)}
                      className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span>{opt.label}</span>
                  </label>
                )
              })}
            </div>
          </div>
        )}

        {/* Workplace Hazard Disqualifiers */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div>
            <p className="text-xs font-extrabold text-slate-900">
              Workplace Safety &amp; Hazard Confirmation (W-2 Underwriting)
            </p>
            <p className="text-[11px] text-slate-600">
              Check any physical duty below that is part of this role. Leave all unchecked if none apply.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {W2_WORKPLACE_HAZARD_OPTIONS.map((hz) => {
              const checked =
                workplaceHazards.includes(hz.value) ||
                evaluation.detectedKeywords.detectedHazards.includes(hz.value)
              return (
                <label
                  key={hz.value}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleWorkplaceHazard(hz.value)}
                    className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span>
                    <strong className="font-bold block">{hz.label}</strong>
                    <span className="text-[11px] text-slate-600">{hz.detail}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </div>
      </div>

      {/* Live Eligibility Verdict Banner */}
      {evaluation.status === 'blocked_direct_only' && (
        <div className="rounded-xl border-2 border-rose-300 bg-rose-50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-rose-800">
                W-2 Coverage Unavailable — Direct Hire Fully Available
              </p>
              {evaluation.reasons.map((reason) => (
                <p key={reason} className="text-xs text-rose-950 leading-relaxed font-medium">
                  {reason}
                </p>
              ))}
              <p className="text-xs text-slate-700 leading-relaxed">
                SpecialSauce.io supports <strong>Direct Hire</strong> across every legal industry, trade, and clinical setting—switch to Direct Hire in one click to publish this role with zero restrictions.
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToDirectHire}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-[#0077D4] hover:bg-sky-700 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              Switch to Direct Hire →
            </button>
          </div>
        </div>
      )}

      {evaluation.status === 'custom_review_required' && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                Borderline Light-Industrial / Warehouse W-2 Review
              </p>
              {evaluation.warnings.map((w) => (
                <p key={w} className="text-xs text-amber-950 leading-relaxed font-medium">
                  {w}
                </p>
              ))}
            </div>
            <button
              type="button"
              onClick={onSwitchToDirectHire}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              Switch to Direct Hire
            </button>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-white p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={customReviewRequested}
              onChange={(e) => onToggleCustomReview(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            <span className="text-xs font-bold text-slate-900 leading-snug">
              Request 24-Hour Custom W-2 Coverage Review — publish this role with a pending coverage confirmation from our W-2 Payroll &amp; Compliance Partner before W-2 onboarding dispatch.
            </span>
          </label>
        </div>
      )}

      {evaluation.status === 'eligible' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-emerald-900">
          <span className="text-emerald-600 font-black">✓</span>
          <span>
            Eligible for Built-In W-2 Payroll &amp; Compliance Coverage ({evaluation.effectiveCategoryLabel}).
          </span>
        </div>
      )}

      {/* Work Authorization Notice (When Visa Sponsorship is Selected on a W-2 Track) */}
      {evaluation.workAuthNotice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-amber-950">
              Visa Sponsorship &amp; W-2 Work Authorization Guidance
            </p>
            <p className="text-xs text-amber-900 leading-relaxed">
              {evaluation.workAuthNotice}
            </p>
          </div>
          <button
            type="button"
            onClick={onSwitchToDirectHire}
            className="shrink-0 px-3 py-2 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 text-xs font-extrabold cursor-pointer"
          >
            Use Direct Hire Instead
          </button>
        </div>
      )}

      {/* Plain-English W-2 Pre-Day-1, Visa & Municipal Terms Summary */}
      <div className="rounded-xl border border-slate-200 bg-white/95 p-3.5 space-y-2 text-[11px] text-slate-700 leading-relaxed">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
          W-2 Payroll &amp; Compliance Partner Terms
        </p>
        <ul className="space-y-1.5">
          <li className="flex items-start gap-2">
            <span className="text-emerald-600 font-bold shrink-0">•</span>
            <span>
              <strong className="text-slate-900">Pre-Day-1 Clearance:</strong>{' '}
              {W2_CORE_DISCLOSURES.preDayOne}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-sky-600 font-bold shrink-0">•</span>
            <span>
              <strong className="text-slate-900">Work Authorization:</strong>{' '}
              Standard F-1 CPT and initial 12-month OPT are supported on W-2 placements; STEM OPT extensions (Form I-983) and employer-sponsored visas (H-1B, TN, L-1, O-1, E-3) require Direct Hire. CPT and initial OPT hires on W-2 Contract-to-Hire convert to your permanent payroll for $0 anytime.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-sky-600 font-bold shrink-0">•</span>
            <span>
              <strong className="text-slate-900">
                {workModel === 'remote'
                  ? 'Remote Statutory Location & Local Ordinances:'
                  : 'Local Statutory Ordinances:'}
              </strong>{' '}
              {evaluation.municipalNotice}
            </span>
          </li>
        </ul>
      </div>
    </div>
  )
}
