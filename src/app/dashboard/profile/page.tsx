import StructuredCertificationSelector from '@/components/StructuredCertificationSelector'
import CandidatePreferencesForm from '@/components/CandidatePreferencesForm'
import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
import AiResumeScanner from '@/components/AiResumeScanner'
import { SubmitButton } from '@/components/SubmitButton'
import { StructuredSkillEditor } from '@/components/StructuredSkillEditor'
import { StructuredLanguageEditor } from '@/components/StructuredLanguageEditor'
import UsLocationSelector from '@/components/UsLocationSelector'
import { updateProfile } from '@/app/dashboard/actions'
import {
  STANDARD_INDUSTRY_VERTICALS,
  normalizeIndustryVertical,
} from '@/constants/industries'
import {
  CANDIDATE_EDUCATION_LEVELS,
  normalizeCandidateEducation,
} from '@/constants/education'
import { normalizeLanguageList } from '@/constants/languages'
import {
  CANDIDATE_AVAILABILITY_STATUSES,
  normalizeCandidateAvailability,
} from '@/constants/availability'
import { normalizeWorkAuthStatus } from '@/constants/work-auth'
import {
  MAX_PREFERRED_NAME_LENGTH,
  extractPreferredNameFromStructuredSkills,
  sanitizePreferredName,
} from '@/lib/preferred-name'
import LegalNameRecheckModal from '@/components/LegalNameRecheckModal'

export const dynamic = 'force-dynamic'

const CANDIDATE_EMPLOYMENT_TYPE_OPTIONS = [
  {
    value: 'Full-Time (W-2)',
    label: 'Full-Time (W-2)',
    desc: 'Standard salaried or hourly W-2 employment with benefits',
  },
  {
    value: 'Contract (1099 / Corp-to-Corp)',
    label: 'Contract (1099 / C2C)',
    desc: 'Independent contractor or Corp-to-Corp project engagements',
  },
  {
    value: 'Contract-to-Hire',
    label: 'Contract-to-Hire',
    desc: 'Initial contract period with intent to convert to Full-Time',
  },
  {
    value: 'Part-Time',
    label: 'Part-Time',
    desc: 'Reduced weekly hours or flexible fractional roles',
  },
  {
    value: 'Seasonal / Temporary',
    label: 'Seasonal / Temporary',
    desc: 'Fixed-term, holiday, peak-season, or temporary staffing roles',
  },
]

async function saveCandidateProfilePreservingMeta(formData: FormData) {
  'use server'
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Fetch current profile so we never lose hidden _ss_pref_meta or _ss_meta objects
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('structured_skills, min_salary_expectation, preferred_work_model, location')
    .eq('id', user.id)
    .single()

  const existingRaw = Array.isArray(existingProfile?.structured_skills)
    ? existingProfile.structured_skills
    : []

  const existingMetaObj = existingRaw.find(
    (s: any) => s && typeof s === 'object' && s._ss_meta === true
  )
  const existingPrefObj =
    existingRaw.find(
      (s: any) => s && typeof s === 'object' && s._ss_pref_meta === true
    ) || { _ss_pref_meta: true }

  const rawSubmittedIndustry = String(
    formData.get('industry_vertical') || ''
  ).trim()
  const normalizedIndustry = rawSubmittedIndustry
    ? normalizeIndustryVertical(rawSubmittedIndustry)
    : existingPrefObj.industry_vertical || 'Technology, Software & SaaS'

  const rawSubmittedEducation = String(
    formData.get('education_level') || ''
  ).trim()
  const normalizedEducation = rawSubmittedEducation
    ? normalizeCandidateEducation(rawSubmittedEducation)
    : existingPrefObj.education_level ||
      'Practical Experience & Industry Certifications'

  const submittedCertifications = String(
    formData.get('certifications') || ''
  ).trim()

  const rawSubmittedAvailability = String(
    formData.get('availability_window') || ''
  ).trim()
  const submittedAvailability = rawSubmittedAvailability
    ? normalizeCandidateAvailability(rawSubmittedAvailability)
    : normalizeCandidateAvailability(existingPrefObj.availability_window)

  const rawSubmittedLanguages = String(formData.get('languages') || '').trim()
  const normalizedLanguages = rawSubmittedLanguages
    ? normalizeLanguageList(rawSubmittedLanguages, true)
    : normalizeLanguageList(existingPrefObj.languages, true)

  const selectedEmpTypes = formData
    .getAll('employment_types')
    .map(String)
    .filter(Boolean)
  const finalEmploymentTypes =
    selectedEmpTypes.length > 0
      ? selectedEmpTypes
      : Array.isArray(existingPrefObj.employment_types) &&
        existingPrefObj.employment_types.length > 0
      ? existingPrefObj.employment_types
      : CANDIDATE_EMPLOYMENT_TYPE_OPTIONS.map((o) => o.value)

  const rawSubmittedWorkAuth = String(
    formData.get('work_auth_status') || ''
  ).trim()
  const finalWorkAuthStatus = rawSubmittedWorkAuth
    ? normalizeWorkAuthStatus(rawSubmittedWorkAuth)
    : normalizeWorkAuthStatus(existingPrefObj.work_auth_status)

  const hasPreferredNameField = formData.has('preferred_name')
  const sanitizedPreferredName = hasPreferredNameField
    ? sanitizePreferredName(String(formData.get('preferred_name') || ''))
    : sanitizePreferredName(existingPrefObj.preferred_name)

  const updatedPrefObj = {
    ...existingPrefObj,
    _ss_pref_meta: true,
    preferred_name: sanitizedPreferredName || null,
    employment_types: finalEmploymentTypes,
    industry_vertical: normalizedIndustry,
    education_level: normalizedEducation,
    certifications: submittedCertifications,
    availability_window: submittedAvailability,
    languages: normalizedLanguages,
    work_auth_status: finalWorkAuthStatus,
  }

  let submittedSkills: any[] = []
  try {
    submittedSkills = JSON.parse(
      String(formData.get('structured_skills') || '[]')
    )
  } catch {
    submittedSkills = []
  }

  const visibleSubmitted = (
    Array.isArray(submittedSkills) ? submittedSkills : []
  ).filter(
    (s: any) => s && typeof s === 'object' && !s._ss_meta && !s._ss_pref_meta
  )

  const mergedSkills = [
    ...visibleSubmitted,
    ...(existingMetaObj ? [existingMetaObj] : []),
    updatedPrefObj,
  ]
  formData.set('structured_skills', JSON.stringify(mergedSkills))
  formData.set('industry_vertical', normalizedIndustry)
  formData.set('education_level', normalizedEducation)
  formData.set('certifications', submittedCertifications)
  formData.set('availability_window', submittedAvailability)
  formData.set('languages', JSON.stringify(normalizedLanguages))

  // Preserve salary & work model if not present on the Profile form
  if (
    !formData.get('min_salary_expectation') &&
    existingProfile?.min_salary_expectation
  ) {
    formData.set(
      'min_salary_expectation',
      String(existingProfile.min_salary_expectation)
    )
  }
  if (
    !formData.get('preferred_work_model') &&
    existingProfile?.preferred_work_model
  ) {
    formData.set(
      'preferred_work_model',
      String(existingProfile.preferred_work_model)
    )
  }
  if (!formData.get('location') && existingProfile?.location) {
    formData.set('location', String(existingProfile.location))
  }

  await updateProfile(formData)

  await supabase
    .from('profiles')
    .update({ structured_skills: mergedSkills })
    .eq('id', user.id)

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/profile')
  revalidatePath('/dashboard/preferences')
  revalidatePath('/dashboard/employer/search')
}

export default async function ProfilePage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (profile?.role === 'employer') redirect('/dashboard')

  const rawSkillsArray = Array.isArray(profile?.structured_skills)
    ? profile.structured_skills
    : []

  const visibleStructuredSkills = rawSkillsArray.filter(
    (s: any) =>
      s &&
      typeof s === 'object' &&
      !s._ss_meta &&
      !s._ss_pref_meta &&
      s.skill
  )

  const prefMetaObj = rawSkillsArray.find(
    (s: any) => s && typeof s === 'object' && s._ss_pref_meta === true
  )
  const currentIndustryVertical = prefMetaObj?.industry_vertical
    ? normalizeIndustryVertical(prefMetaObj.industry_vertical)
    : 'Technology, Software & SaaS'

  const currentEducationLevel = prefMetaObj?.education_level
    ? normalizeCandidateEducation(prefMetaObj.education_level)
    : 'Practical Experience & Industry Certifications'

  const currentCertifications = prefMetaObj?.certifications || ''
  const currentEmploymentTypes: string[] =
    Array.isArray(prefMetaObj?.employment_types) &&
    prefMetaObj.employment_types.length > 0
      ? prefMetaObj.employment_types
      : CANDIDATE_EMPLOYMENT_TYPE_OPTIONS.map((o) => o.value)
  const currentAvailability = normalizeCandidateAvailability(prefMetaObj?.availability_window)
  const currentLanguages = normalizeLanguageList(prefMetaObj?.languages, true)
  const currentWorkAuthStatus = normalizeWorkAuthStatus(prefMetaObj?.work_auth_status)
  const currentPreferredName = extractPreferredNameFromStructuredSkills(rawSkillsArray)
  const ssMetaObj = rawSkillsArray.find(
    (s: any) => s && typeof s === 'object' && s._ss_meta === true
  )
  const lastLegalNameRecheckAt: string | null =
    typeof ssMetaObj?.legal_name_recheck_completed_at === 'string'
      ? ssMetaObj.legal_name_recheck_completed_at
      : null

  const hasProfileData = Boolean(profile?.bio && String(profile.bio).trim().length > 0 && visibleStructuredSkills.length > 0)
  const normalizedProfileYears = profile?.experience_years != null && String(profile.experience_years).trim() !== '' && Number.isFinite(Number(profile.experience_years))
    ? Math.max(0, Math.round(Number(profile.experience_years)))
    : ''
  const activeCertNorms = String(prefMetaObj?.certifications || '')
    .split(/[,;|\n]+/)
    .map((c: string) => c.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9+\s]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((c: string) => c.length >= 3)
  const certTitleRegex = /^(certified\s+|comptia\s+|career\s+essentials\s+in\s+|microsoft\s+certified\b|microsoft\s+accessibility\s+in\s+action\b|aws\s+certified\b|cisco\s+certified\b|google\s+cloud\s+certified\b|pmp\b|itil\b|cissp\b|scrum\s+master\b|six\s+sigma\b)/i
  const formSyncKey = JSON.stringify({
    b: profile?.bio || '',
    e: normalizedProfileYears, sk: JSON.stringify(profile?.structured_skills || []),
    c: currentCertifications || '',
    s: visibleStructuredSkills.length,
    u: profile?.resume_url || '',
  })

  const isProfileVerified = Boolean(
    profile?.identity_verified === true ||
      String(profile?.identity_verified) === 'true' ||
      profile?.is_verified === true ||
      String(profile?.is_verified) === 'true' ||
      rawSkillsArray.some(
        (s: any) =>
          s &&
          typeof s === 'object' &&
          (s.verifiedExplorerPaid === true ||
            ['explorer', 'professional', 'prestige', 'pro'].includes(
              String(s.plan || '').toLowerCase()
            ) ||
            s._ss_meta?.verifiedExplorerPaid === true ||
            ['explorer', 'professional', 'prestige', 'pro'].includes(
              String(s._ss_meta?.plan || '').toLowerCase()
            ))
      ) ||
      ['explorer', 'professional', 'prestige', 'pro'].includes(
        String((profile as any)?.subscription_tier || '').toLowerCase()
      )
  )

  const AiSection = (
    <div className="relative bg-white dark:bg-slate-900 p-4 sm:p-6 md:p-8 rounded-2xl border border-sky-200 dark:border-sky-500/30 shadow-sm overflow-hidden">
      {!isProfileVerified && (
        <div className="mb-5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
              🔒 Locked Until One-Time ID Verification Is Complete
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-200/90 mt-0.5">
              Resume parsing and profile saving are disabled until your $5 one-time Stripe ID check is completed.
            </p>
          </div>
          <Link
            href="/dashboard/membership?select=explorer"
            className="shrink-0 inline-flex items-center justify-center rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow-sm transition"
          >
            Unlock Profile ($5 One-Time) →
          </Link>
        </div>
      )}
      <div className={!isProfileVerified ? 'opacity-45 pointer-events-none select-none grayscale' : ''}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {hasProfileData
            ? 'Update via Resume (Optional)'
            : 'Step 1: One-Click Profile Builder™'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {hasProfileData
            ? 'Upload a new resume to overwrite your current profile with fresh extracted skills, education, certifications, and languages.'
            : 'Upload your PDF resume to instantly build your anonymous skill matrix with our One-Click Profile Builder™.'}
        </p>
      </div>
      <AiResumeScanner profile={profile} />
      </div>
    </div>
  )

  const FormSection = (
    <form
      key={formSyncKey}
      action={saveCandidateProfilePreservingMeta}
      className="bg-white dark:bg-slate-900 p-4 sm:p-6 md:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6"
    >
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          {hasProfileData ? 'Profile Details' : 'Step 2: Manual Review'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Review and manually adjust your public anonymous profile, primary industry vertical, education, active certifications, language proficiencies, and vaulted contact details.
        </p>
      </div>

      {/* Private Identity Box (Protected by 2-Stage Privacy Vault) */}
      <div className="p-5 rounded-xl bg-sky-50/60 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-500/30 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#0077D4] text-white flex items-center justify-center shrink-0 mt-0.5">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <div className="flex-1 space-y-4">
            {/* Verified Legal Name (Read-Only Once ID-Verified) */}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="block text-sm font-bold text-sky-950 dark:text-white">
                  Verified Legal Name
                </label>
                {isProfileVerified ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                    🔒 Locked to Verified Government ID (ATS, Offers &amp; Payroll)
                  </span>
                ) : (
                  <span className="text-xs font-extrabold text-[#0077D4] dark:text-sky-400 uppercase tracking-wider">
                    (Protected by 2-Stage Privacy Vault)
                  </span>
                )}
              </div>
              <p className="text-xs text-sky-900/80 dark:text-sky-200/85 mt-1 mb-2.5">
                {isProfileVerified
                  ? 'Locked to your verified government ID. All official ATS records, offer letters, 1099 summaries, and Ready-for-Payroll packets strictly use your verified legal name.'
                  : 'Employers cannot see your name while browsing the talent pool or reviewing Protected Applications. Your full legal name and PDF resume are only shared when you explicitly approve releasing them.'}
              </p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  type="text"
                  name="full_name"
                  defaultValue={profile?.full_name || profile?.name || ''}
                  readOnly={isProfileVerified}
                  aria-readonly={isProfileVerified}
                  placeholder="e.g. Jordan Taylor"
                  className={`block w-full sm:w-2/3 rounded-lg border py-2.5 px-3.5 text-sm font-semibold shadow-sm ${
                    isProfileVerified
                      ? 'border-emerald-500/40 bg-slate-100 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 cursor-not-allowed'
                      : 'border-sky-300 dark:border-sky-500/40 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:border-sky-500 focus:ring-sky-500'
                  }`}
                />
              </div>
              {isProfileVerified && (
                <div className="mt-3">
                  <LegalNameRecheckModal
                    currentLegalName={profile?.full_name || profile?.name || null}
                    returnPath="/dashboard/profile"
                    variant="inline"
                    lastRecheckedAt={lastLegalNameRecheckAt}
                  />
                </div>
              )}
            </div>

            {/* Optional Preferred Name (Profile + Secure Chat Only) */}
            <div className="pt-4 border-t border-sky-200/80 dark:border-sky-500/25">
              <label
                htmlFor="preferred_name"
                className="block text-sm font-bold text-sky-950 dark:text-white"
              >
                Preferred Name{' '}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  (Optional · Profile &amp; Secure Chat Only)
                </span>
              </label>
              <p className="text-xs text-sky-900/80 dark:text-sky-200/85 mt-1 mb-2.5">
                Used on your profile and in Secure Chat messages with employers. All official ATS records, offer letters, and payroll packets strictly use your verified legal name.
              </p>
              <input
                id="preferred_name"
                type="text"
                name="preferred_name"
                maxLength={MAX_PREFERRED_NAME_LENGTH}
                defaultValue={currentPreferredName}
                placeholder="e.g. Alex (optional)"
                className="block w-full sm:w-2/3 rounded-lg border border-sky-300 dark:border-sky-500/40 bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2.5 px-3.5 text-sm font-medium"
              />
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-sky-200/60 dark:border-sky-500/20">
              One-time $5 identity verification unlocks free-for-life application access under your verified legal name. Updating your legal name later (such as after marriage or a legal name change) requires a new $5 government ID check with your updated ID.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-6 bg-slate-50 dark:bg-[#0b1220] p-4 sm:p-6 border border-slate-200 dark:border-slate-800 rounded-xl">
        {/* Match Preferences & Dealbreakers Section */}
        <div id="preferences" className="p-4 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-500/30 space-y-5 shadow-2xs scroll-mt-24">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Match Preferences &amp; Dealbreakers
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Set your compensation floor, accepted employment arrangements, work model, availability status, and target US location. Roles below your dealbreakers are blocked automatically.
            </p>
          </div>
          <CandidatePreferencesForm
            embedded
            isVerified={isProfileVerified}
            initialMinSalary={
              profile?.min_salary_expectation
                ? String(profile.min_salary_expectation)
                : ''
            }
            initialEmploymentTypes={currentEmploymentTypes}
            employmentTypeOptions={CANDIDATE_EMPLOYMENT_TYPE_OPTIONS}
            initialWorkModel={profile?.preferred_work_model || 'remote'}
            initialAvailabilityWindow={currentAvailability}
            initialLocation={profile?.location || ''}
            initialWorkAuthStatus={currentWorkAuthStatus}
          />
        </div>

        {/* Row 1: Experience Years + Primary Industry Vertical */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              Overall Years of Experience
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Total years of professional experience across your career.
            </p>
            <input
              type="number"
              name="experience_years"
              defaultValue={normalizedProfileYears}
              placeholder="e.g. 5"
              className="block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2.5 px-3.5 text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              Primary Industry Vertical
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Helps employers filter passive talent and boosts domain expertise scoring.
            </p>
            <select
              name="industry_vertical"
              defaultValue={currentIndustryVertical}
              className="block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
            >
              {STANDARD_INDUSTRY_VERTICALS.map((vertical) => (
                <option key={vertical} value={vertical}>
                  {vertical}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Education & Academic Background + Active Certifications & Licenses */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              🎓 Education &amp; Academic Background
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Practical experience is weighted equally for roles accepting equivalent experience.
            </p>
            <select
              name="education_level"
              defaultValue={currentEducationLevel}
              className="block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
            >
              {CANDIDATE_EDUCATION_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              🏅 Active Certifications &amp; Licenses (Optional)
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Select standardized credentials by industry vertical or search by keyword for exact TrueFit Score™ matching.
            </p>
            <StructuredCertificationSelector
              name="certifications"
              initialValue={currentCertifications}
              industryVertical={currentIndustryVertical}
            />
          </div>

        </div>

        {/* Row 3: The Structured Language Proficiency Matrix */}
        <StructuredLanguageEditor
          name="languages"
          initialLanguages={currentLanguages}
        />

        {/* The Dynamic Skills Editor */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <StructuredSkillEditor key={formSyncKey} initialSkills={(visibleStructuredSkills).filter((item: any) => { const raw = String(item?.skill || '').trim(); if (!raw || certTitleRegex.test(raw)) return false; const b = raw.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9+\s]/g, ' ').replace(/\s+/g, ' ').trim(); return !activeCertNorms.some((c: string) => b === c || (c.length >= 6 && b.length >= 6 && (b.includes(c) || c.includes(b)))); })} />
        </div>

        <div>
          <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 mb-2">
            Professional Bio
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            A short, third-person summary of your achievements. Keep it anonymous (no names or current company names).
          </p>
          <textarea
            name="bio"
            rows={6}
            defaultValue={typeof profile?.bio === "string" ? profile.bio.replace(/(\d+)\.\d+(\+?\s+years)/gi, (_: string, d: string, r: string) => String(Math.round(Number(profile?.experience_years) || Number(d))) + r).replace(/^Accomplished professional bringing\s+/i, "Seasoned professional bringing ") : ""}
            placeholder="An experienced professional with a track record of..."
            className="block w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2.5 px-3"
          />
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <SubmitButton
          pendingText="Saving Profile & Preferences..."
          className="w-full sm:w-auto rounded-xl bg-[#0077D4] px-8 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-600 transition-colors cursor-pointer"
        >
          Save Profile &amp; Preferences
        </SubmitButton>
      </div>
    </form>
  )

  return (
    <div className="py-2">
      <div className="max-w-6xl mx-auto py-3 space-y-6">
        <header className="mb-8 pb-5 border-b border-slate-200 dark:border-slate-800">
          <Link
            href="/dashboard"
            className="text-[#0077D4] dark:text-sky-400 font-bold text-sm inline-flex items-center gap-1 mb-3 hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to Professional Dashboard
          </Link>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            My Profile &amp; Match Preferences
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mt-2 text-sm">
            Manage your anonymous credentials, extracted skills, compensation floor, work model, availability dealbreakers, and vaulted contact identity in one place.
          </p>
        </header>

        {!(profile?.identity_verified === true || String(profile?.identity_verified) === 'true' || profile?.is_verified === true || String(profile?.is_verified) === 'true') && (
          <div className="p-6 sm:p-8 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/60 text-amber-950 dark:text-amber-200 text-[11px] font-extrabold uppercase tracking-wider">
                Step 1 Required • $5 One-Time ID Check Pending
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Verify Your Identity to Build &amp; Publish Your Profile
              </h2>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-amber-200/90 leading-relaxed max-w-2xl">
                Every professional completes a one-time $5 Stripe ID check before running the One-Click Profile Builder™, saving skills, or entering employer search.
              </p>
            </div>
            <Link
              href="/dashboard/membership?select=explorer"
              className="shrink-0 inline-flex items-center justify-center px-5 py-3 rounded-xl bg-[#0077D4] hover:bg-sky-600 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
            >
              Complete $5 ID Check →
            </Link>
          </div>
        )}

        <div className="space-y-8">
          {hasProfileData ? (
            <>
              {FormSection}
              {AiSection}
            </>
          ) : (
            <>
              {AiSection}
              {FormSection}
            </>
          )}
        </div>
      </div>
    </div>
  )
}