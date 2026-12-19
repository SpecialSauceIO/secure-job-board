'use client'
import StructuredCertificationSelector from '@/components/StructuredCertificationSelector'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { SubmitButton } from '@/components/SubmitButton'
import { StructuredRequirementEditor } from '@/components/StructuredRequirementEditor'
import { StructuredLanguageEditor } from '@/components/StructuredLanguageEditor'
import AiJobScanner from '@/components/AiJobScanner'
import UsLocationSelector from '@/components/UsLocationSelector'
import { updateStructuredJob } from '@/app/dashboard/actions'
import {
  STANDARD_INDUSTRY_VERTICALS,
  normalizeIndustryVertical,
} from '@/constants/industries'
import {
  JOB_EDUCATION_REQUIREMENTS,
  normalizeJobEducationReq,
} from '@/constants/education'
import {
  DEFAULT_LANGUAGE_ENTRY,
  LanguageEntry,
  normalizeLanguageList,
} from '@/constants/languages'

export default function EditJobPage() {
  const router = useRouter()
  const params = useParams()
  const jobId = params?.id as string

  const [isLoading, setIsLoading] = useState(true)
  const [isPracticeMode, setIsPracticeMode] = useState(false)
  const [isPracticeDraft, setIsPracticeDraft] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [jobData, setJobData] = useState({
    title: '',
    work_model: 'hybrid',
    location: '',
    employment_type: 'Full-Time (W-2)',
    experience_level: 'Senior (5–8 yrs)',
    openings_count: '1',
    education_req: "Bachelor's Degree OR Equivalent Practical Experience",
    required_certifications: '',
    required_languages: [{ ...DEFAULT_LANGUAGE_ENTRY }] as LanguageEntry[],
    pay_type: 'annual' as 'annual' | 'hourly',
    salary_min: '',
    salary_max: '',
    comp_perks: 'Base Salary Only',
    industry: 'Technology, Software & SaaS',
    company_size: 'Growth (50–250 Employees)',
    work_auth: 'US Authorized Only (No Sponsorship)',
    hiring_timeline: 'Active Hiring (2–4 Weeks)',
    bridge_min_years: '',
    bridge_min_years_field: '',
    bridge_gate_mode: 'credit_shield' as 'credit_shield' | 'advisory_score_verify' | 'identity_fast_pass',
    post_verify_redirect_url: '',
    dossier_notify_email: '',
    dossier_webhook_url: '',
    mirror_to_directory: true,
    description: '',
    structured_requirements: [] as any[],
  })
  const [liveSkills, setLiveSkills] = useState<string[]>([])

  useEffect(() => {
    const fetchJob = async () => {
      if (!jobId) return
      const supabase = createClient()

      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      const { data: job, error } = await supabase
        .from('jobs')
        .select('*, organizations:organization_id (description, subscription_status, subscription_tier)')
        .eq('id', jobId)
        .single()

      if (error || !job) {
        setErrorMsg('Role not found or you do not have permission to edit it.')
        setIsLoading(false)
        return
      }

      const orgObj: any = Array.isArray(job.organizations)
        ? job.organizations[0]
        : job.organizations
      const orgDesc = orgObj?.description || ''
      const orgIndMatch = orgDesc.match(/\[IND:([^\]]+)\]/i)
      const orgSizeMatch = orgDesc.match(/\[SIZE:([^\]]+)\]/i)

      const isObjReqs =
        job.structured_requirements &&
        typeof job.structured_requirements === 'object' &&
        !Array.isArray(job.structured_requirements)
      const objReqs: any = isObjReqs ? job.structured_requirements : {}
      const rawReqs = Array.isArray(job.structured_requirements)
        ? job.structured_requirements
        : Array.isArray(objReqs.required_skills)
        ? objReqs.required_skills.map((s: any) =>
            typeof s === 'string'
              ? {
                  skill: s,
                  years: Number(objReqs.min_experience_years) || 3,
                  level: 'Advanced',
                }
              : s
          )
        : []
      const metaItem =
        (Array.isArray(job.structured_requirements)
          ? job.structured_requirements.find((r: any) => r && r._ss_job_meta === true)
          : null) || {
          pay_type: objReqs.compensation_type || objReqs.pay_type,
          location: objReqs.metro_area || objReqs.location || job.location,
          required_certifications: Array.isArray(objReqs.certifications)
            ? objReqs.certifications.join(', ')
            : objReqs.certifications,
          required_languages: objReqs.languages,
        }
      const tierNorm = String(orgObj?.subscription_tier || '').toLowerCase()
      const statusNorm = String(orgObj?.subscription_status || '').toLowerCase()
      const hasPaidActivePlan = statusNorm === 'active' && ['starter', 'growth', 'enterprise'].includes(tierNorm)
      setIsPracticeMode(!hasPaidActivePlan)
      setIsPracticeDraft(Boolean(metaItem?.practice_draft === true))

      const visibleReqs = rawReqs.filter(
        (r: any) => r && !r._ss_job_meta && (r.skill || r.name)
      )

      const inferredPayType: 'annual' | 'hourly' =
        metaItem.pay_type === 'hourly' ||
        (job.salary_max && job.salary_max > 0 && job.salary_max <= 500)
          ? 'hourly'
          : 'annual'

      const rawEmpType = metaItem.employment_type || 'Full-Time (W-2)'
      const normalizedEmpType =
        rawEmpType === 'Contract / 1099'
          ? 'Contract (1099 / Corp-to-Corp)'
          : rawEmpType

      const rawIndustry =
        metaItem.industry || (orgIndMatch?.[1] ? orgIndMatch[1].trim() : '')
      const normalizedIndustry = rawIndustry
        ? normalizeIndustryVertical(rawIndustry)
        : 'Technology, Software & SaaS'

      const resolvedCompanySize =
        metaItem.company_size ||
        (orgSizeMatch?.[1] ? orgSizeMatch[1].trim() : '') ||
        'Growth (50–250 Employees)'

      const normalizedEducationReq = metaItem.education_req
        ? normalizeJobEducationReq(metaItem.education_req)
        : "Bachelor's Degree OR Equivalent Practical Experience"

      const normalizedLanguages = normalizeLanguageList(
        metaItem.required_languages,
        true
      )

      setJobData({
        title: job.title || '',
        work_model: String(job.work_model || 'hybrid').toLowerCase(),
        location: metaItem.location || job.location || '',
        employment_type: normalizedEmpType,
        experience_level: metaItem.experience_level || 'Senior (5–8 yrs)',
        openings_count: String(Math.min(25, Math.max(1, Math.floor(Number(metaItem.openings_count) || 1)))),
        education_req: normalizedEducationReq,
        required_certifications: metaItem.required_certifications || '',
        required_languages: normalizedLanguages,
        pay_type: inferredPayType,
        salary_min: job.salary_min ? String(job.salary_min) : '',
        salary_max: job.salary_max ? String(job.salary_max) : '',
        comp_perks: metaItem.comp_perks || 'Base Salary Only',
        industry: normalizedIndustry,
        company_size: resolvedCompanySize,
        work_auth: metaItem.work_auth || 'US Authorized Only (No Sponsorship)',
        hiring_timeline: metaItem.hiring_timeline || 'Active Hiring (2–4 Weeks)',
        bridge_min_years: metaItem.bridge_min_years ? String(metaItem.bridge_min_years) : '',
        bridge_min_years_field: metaItem.bridge_min_years_field || '',
        bridge_gate_mode:
          metaItem.bridge_gate_mode === 'advisory_score_verify' ||
          metaItem.bridge_gate_mode === 'identity_fast_pass'
            ? metaItem.bridge_gate_mode
            : 'credit_shield',
        post_verify_redirect_url: metaItem.post_verify_redirect_url || '',
        dossier_notify_email: metaItem.dossier_notify_email || '',
        dossier_webhook_url: metaItem.dossier_webhook_url || '',
        mirror_to_directory: metaItem.mirror_to_directory !== false,
        description: job.description || '',
        structured_requirements: visibleReqs,
      })
      setIsLoading(false)
    }

    fetchJob()
  }, [jobId, router])

  const handleAiData = (data: any) => {
    const matchOpt = (val: any, opts: string[], fb: string) => {
      if (typeof val === 'string' && val.trim().length > 0) {
        const norm = (s: string) => s.trim().toLowerCase().replace(/[\u2010-\u2015-]/g, '-')
        const t = norm(val)
        if (opts.length === 0) return val.trim()
        return opts.find((o) => norm(o) === t) || opts.find((o) => norm(o).includes(t) || t.includes(norm(o))) || fb
      }
      return fb
    }
    setJobData((prev) => ({
      ...prev,
      title: data.title || prev.title,
      work_model: matchOpt(data.work_model, ['remote', 'hybrid', 'onsite'], prev.work_model),
      location: data.location || prev.location,
      pay_type: data.pay_type === 'hourly' ? 'hourly' : data.pay_type === 'annual' ? 'annual' : prev.pay_type,
      salary_min: data.salary_min ? String(data.salary_min) : prev.salary_min,
      salary_max: data.salary_max ? String(data.salary_max) : prev.salary_max,
      employment_type: matchOpt(data.employment_type, ['Full-Time (W-2)', 'Contract (1099 / Corp-to-Corp)', 'Part-Time', 'Seasonal / Temporary'], prev.employment_type),
      experience_level: matchOpt(data.experience_level, ['Entry / Junior (0–2 yrs)', 'Mid-Level (3–5 yrs)', 'Senior (5–8 yrs)', 'Lead / Staff / Principal (8+ yrs)', 'Executive / Director'], prev.experience_level),
      education_req: data.education_req
        ? normalizeJobEducationReq(data.education_req)
        : prev.education_req,
      required_certifications:
        Array.isArray(data.required_certifications)
          ? data.required_certifications.filter(Boolean).join(', ')
          : typeof data.required_certifications === 'string' && data.required_certifications.trim()
            ? data.required_certifications
            : prev.required_certifications,
      required_languages: data.required_languages
        ? normalizeLanguageList(data.required_languages, true)
        : prev.required_languages,
      industry: data.industry
        ? normalizeIndustryVertical(data.industry)
        : prev.industry,
      description: data.description || prev.description,
      structured_requirements:
        data.structured_requirements || prev.structured_requirements,
      bridge_min_years: (() => {
        const yrs = Array.isArray(data.structured_requirements)
          ? data.structured_requirements
              .map((r: any) => Number(r?.years ?? r?.min_years ?? 0))
              .filter((n: number) => Number.isFinite(n) && n > 0)
          : []
        if (yrs.length > 0) return String(Math.min(40, Math.max(...yrs)))
        const exp = String(data.experience_level || '').toLowerCase()
        if (exp.includes('executive') || exp.includes('director')) return '10'
        if (exp.includes('lead') || exp.includes('staff') || exp.includes('principal')) return '8'
        if (exp.includes('senior')) return '5'
        if (exp.includes('mid')) return '3'
        if (exp.includes('entry') || exp.includes('junior')) return '1'
        return prev.bridge_min_years
      })(),
      bridge_min_years_field: data.title ? String(data.title).slice(0, 80) : prev.bridge_min_years_field,
      comp_perks: matchOpt(data.comp_perks, ['Base Salary Only', '+ Annual Bonus', '+ Equity / Stock Options', '+ Bonus & Equity', '+ Commission / OTE'], prev.comp_perks),
      hiring_timeline: matchOpt(data.hiring_timeline, ['Immediate / Urgent (1–2 Weeks)', 'Active Hiring (2–4 Weeks)', 'Standard Pipeline (30+ Days)', 'Flexible Start for Right Fit'], prev.hiring_timeline),
      company_size: matchOpt(data.company_size, ['Seed / Startup (1–50 Employees)', 'Growth (50–250 Employees)', 'Mid-Market (250–1,000 Employees)', 'Enterprise (1,000+ Employees)'], prev.company_size),
      work_auth: matchOpt(data.work_auth, ['US Authorized Only (No Sponsorship)', 'Visa Sponsorship Available', 'Security Clearance Required'], prev.work_auth),
    }))
  }

  const handleSubmit = async (formData: FormData) => {
    setErrorMsg(null)
    formData.append('job_id', jobId)

    const result = await updateStructuredJob(formData)
    if (result?.error) {
      setErrorMsg(result.error)
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
      return
    }

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    router.push('/dashboard/employer/roles')
    router.refresh()
  }

  if (isLoading) {
    return (
      <div className="py-2">
        <div className="mx-auto max-w-6xl rounded-2xl bg-white p-12 text-center shadow-sm border-2 border-slate-300 mt-8 border-slate-300">
          <div className="inline-block w-8 h-8 border-4 border-slate-300 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
          <p className="text-slate-500 font-medium">Loading role details...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl rounded-2xl bg-white p-4 sm:p-8 shadow-sm border-2 border-slate-300 mt-4 mb-12">
      <div className="mb-8">
        <div className="flex flex-wrap items-center gap-4 mb-3">
          <Link
            href="/dashboard"
            className="text-indigo-600 font-bold text-sm inline-flex items-center gap-1 hover:text-indigo-700"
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
            Back to Employer Dashboard
          </Link>
          <span className="text-slate-300">•</span>
          <Link
            href="/dashboard/employer/roles"
            className="text-slate-500 font-bold text-sm hover:text-slate-800"
          >
            Back to Manage Roles
          </Link>
        </div>

        <h2 className="text-2xl font-bold text-slate-900">
          {isPracticeDraft || isPracticeMode ? 'Edit Protected Role Draft (Practice Mode)' : 'Edit Protected Role Listing'}
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Update the compensation band (/yr or /hr), US metro location, education, certifications, required languages, standardized industry vertical, and core skill requirements.
        </p>
        {(isPracticeDraft || isPracticeMode) && (
          <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-semibold text-amber-950">
              <strong>{isPracticeMode ? 'Practice Mode Active ($0/mo):' : 'Saved Practice Draft:'}</strong>{' '}
              {isPracticeMode
                ? 'Changes save directly to your inactive Practice Mode draft. When you are ready to publish roles live to Verified Professionals, activate Starter ($299/mo · 2 Active Roles), Growth ($599/mo · 5 Active Roles), or Enterprise ($999/mo · 15 Active Roles).'
                : 'This role is currently an inactive Practice Mode draft. Save any updates here, then publish it live from Manage Roles using an open plan slot or Extra Protected Role Slot.'}
            </p>
            {isPracticeMode && (
              <Link
                href="/dashboard/employer/membership"
                className="shrink-0 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-indigo-600 transition-colors text-center"
              >
                View Employer Plans →
              </Link>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-700 text-sm font-bold">
          {errorMsg}
        </div>
      )}

      <div className="mb-8">
        <AiJobScanner onDataExtracted={handleAiData} />
      </div>

      <form action={handleSubmit} className="space-y-8">
        <input type="hidden" name="job_id" value={jobId} />

        {/* SECTION 1: ROLE FUNDAMENTALS, EDUCATION, LANGUAGES & US LOCATION */}
        <div className="space-y-5 rounded-xl bg-slate-50 p-4 sm:p-6 border-2 border-slate-300">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-300 pb-2">
            1. Role Fundamentals, Education, Languages &amp; US Location
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-700">
                Job Title
              </label>
              <input
                type="text"
                name="title"
                required
                value={jobData.title}
                onChange={(e) =>
                  setJobData({ ...jobData, title: e.target.value })
                }
                placeholder="e.g. Senior Full Stack Developer"
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Work Model
              </label>
              <select
                name="work_model"
                required
                value={jobData.work_model}
                onChange={(e) =>
                  setJobData({ ...jobData, work_model: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </div>
          </div>

          {/* CASCADING US STATE -> MAJOR METRO DROPDOWN */}
          <UsLocationSelector
            name="location"
            value={jobData.location}
            workModel={jobData.work_model}
            onChange={(loc) => setJobData((prev) => ({ ...prev, location: loc }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700">
                Seniority / Experience Level
              </label>
              <select
                name="experience_level"
                value={jobData.experience_level}
                onChange={(e) =>
                  setJobData({ ...jobData, experience_level: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                <option value="Entry / Junior (0–2 yrs)">
                  Entry / Junior (0–2 yrs)
                </option>
                <option value="Mid-Level (3–5 yrs)">Mid-Level (3–5 yrs)</option>
                <option value="Senior (5–8 yrs)">Senior (5–8 yrs)</option>
                <option value="Lead / Staff / Principal (8+ yrs)">
                  Lead / Staff / Principal (8+ yrs)
                </option>
                <option value="Executive / Director">
                  Executive / Director
                </option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Total Role Openings (Seats)
              </label>
              <input
                type="number"
                name="openings_count"
                min={1}
                max={25}
                required
                value={jobData.openings_count}
                onChange={(e) =>
                  setJobData({ ...jobData, openings_count: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium"
              />
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Each unfilled seat counts toward your active role limit (up to 25 seats per listing) and steps down automatically as placements are recorded.
              </p>
            </div>
          </div>

          {/* Education Requirement + Active Industry Certifications */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-slate-300">
            <div>
              <label className="block text-sm font-bold text-slate-700">
                Education Requirement
              </label>
              <p className="text-xs text-slate-500 mt-0.5 mb-2">
                Choose whether practical experience is accepted in lieu of a degree.
              </p>
              <select
                name="education_req"
                value={jobData.education_req}
                onChange={(e) =>
                  setJobData({ ...jobData, education_req: e.target.value })
                }
                className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                {JOB_EDUCATION_REQUIREMENTS.map((reqOpt) => (
                  <option key={reqOpt} value={reqOpt}>
                    {reqOpt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Required / Preferred Certifications (Optional)
              </label>
              <p className="text-xs text-slate-500 mt-0.5 mb-2">
                Select standardized industry credentials or licenses evaluated directly by the TrueFit Score™.
              </p>
              <StructuredCertificationSelector
                name="required_certifications"
                value={jobData.required_certifications}
                industryVertical={jobData.industry}
                onChange={(updatedCerts: string) =>
                  setJobData((prev) => ({
                    ...prev,
                    required_certifications: updatedCerts,
                  }))
                }
              />
            </div>
          </div>

          {/* Required / Preferred Languages Matrix */}
          <StructuredLanguageEditor
            name="required_languages"
            initialLanguages={jobData.required_languages}
            title="🌐 Required / Preferred Languages"
            subtitle="Specify required languages and minimum fluency level for this role."
            onChange={(updatedLangs) =>
              setJobData((prev) => ({
                ...prev,
                required_languages: updatedLangs,
              }))
            }
          />
        </div>

        {/* SECTION 2: COMPENSATION & PAY TYPE (/YR VS /HR) */}
        <div className="space-y-5 rounded-xl bg-slate-50 p-4 sm:p-6 border-2 border-slate-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-300 pb-2">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
              2. Compensation Band (
              {jobData.pay_type === 'hourly' ? 'Hourly /hr' : 'Annual Salary /yr'}
              )
            </h3>
            <span className="text-xs font-bold text-emerald-700">
              Displayed publicly on protected listing
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700">
                Pay Structure
              </label>
              <select
                name="pay_type"
                value={jobData.pay_type}
                onChange={(e) =>
                  setJobData({
                    ...jobData,
                    pay_type: e.target.value as 'annual' | 'hourly',
                  })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-bold cursor-pointer"
              >
                <option value="annual">Annual Salary (/yr)</option>
                <option value="hourly">Hourly Rate (/hr)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Additional Compensation / Perks
              </label>
              <select
                name="comp_perks"
                value={jobData.comp_perks}
                onChange={(e) =>
                  setJobData({ ...jobData, comp_perks: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                <option value="Base Salary Only">Base Pay Only</option>
                <option value="+ Annual Bonus">
                  + Annual Performance Bonus
                </option>
                <option value="+ Equity / Stock Options">
                  + Equity / Stock Options
                </option>
                <option value="+ Bonus & Equity">
                  + Bonus &amp; Equity Package
                </option>
                <option value="+ Commission / OTE">
                  + Uncapped Commission / OTE
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700">
                Minimum{' '}
                {jobData.pay_type === 'hourly'
                  ? 'Hourly Rate ($/hr)'
                  : 'Annual Salary ($/yr)'}
              </label>
              <div className="relative mt-2">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <span className="text-slate-500 font-bold">$</span>
                </div>
                <input
                  type="number"
                  name="salary_min"
                  required
                  value={jobData.salary_min}
                  onChange={(e) =>
                    setJobData({ ...jobData, salary_min: e.target.value })
                  }
                  placeholder={jobData.pay_type === 'hourly' ? '55' : '95000'}
                  className="block w-full rounded-lg border border-slate-300 bg-white pl-8 pr-14 py-2.5 text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm font-bold"
                />
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5">
                  <span className="text-xs font-extrabold text-slate-400">
                    {jobData.pay_type === 'hourly' ? 'USD /hr' : 'USD /yr'}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Maximum{' '}
                {jobData.pay_type === 'hourly'
                  ? 'Hourly Rate ($/hr)'
                  : 'Annual Salary ($/yr)'}
              </label>
              <div className="relative mt-2">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <span className="text-slate-500 font-bold">$</span>
                </div>
                <input
                  type="number"
                  name="salary_max"
                  required
                  value={jobData.salary_max}
                  onChange={(e) =>
                    setJobData({ ...jobData, salary_max: e.target.value })
                  }
                  placeholder={jobData.pay_type === 'hourly' ? '85' : '135000'}
                  className="block w-full rounded-lg border border-slate-300 bg-white pl-8 pr-14 py-2.5 text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm font-bold"
                />
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5">
                  <span className="text-xs font-extrabold text-slate-400">
                    {jobData.pay_type === 'hourly' ? 'USD /hr' : 'USD /yr'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 3: ANONYMOUS COMPANY TEASER & WORK AUTHORIZATION */}
        <div className="space-y-5 rounded-xl bg-slate-50 p-4 sm:p-6 border-2 border-slate-300">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-300 pb-2">
            3. Anonymous Company Teaser &amp; Work Authorization
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-bold text-slate-700">
                Industry Vertical
              </label>
              <select
                name="industry"
                required
                value={jobData.industry}
                onChange={(e) =>
                  setJobData({ ...jobData, industry: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                {STANDARD_INDUSTRY_VERTICALS.map((vertical) => (
                  <option key={vertical} value={vertical}>
                    {vertical}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Company Stage / Size
              </label>
              <select
                name="company_size"
                value={jobData.company_size}
                onChange={(e) =>
                  setJobData({ ...jobData, company_size: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                <option value="Seed / Startup (1–50 Employees)">
                  Seed / Startup (1–50)
                </option>
                <option value="Growth (50–250 Employees)">
                  Growth Stage (50–250)
                </option>
                <option value="Mid-Market (250–1,000 Employees)">
                  Mid-Market (250–1,000)
                </option>
                <option value="Enterprise (1,000+ Employees)">
                  Enterprise (1,000+)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700">
                Work Authorization
              </label>
              <select
                name="work_auth"
                value={jobData.work_auth}
                onChange={(e) =>
                  setJobData({ ...jobData, work_auth: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                <option value="US Authorized Only (No Sponsorship)">
                  US Authorized Only (No Sponsorship)
                </option>
                <option value="Visa Sponsorship Available">
                  Visa Sponsorship Available
                </option>
                <option value="Security Clearance Required">
                  Security Clearance Required
                </option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-700">
                ⏱️ Target Start Window (Hiring Urgency)
              </label>
              <select
                name="hiring_timeline"
                value={jobData.hiring_timeline}
                onChange={(e) =>
                  setJobData({ ...jobData, hiring_timeline: e.target.value })
                }
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm font-medium cursor-pointer"
              >
                <option value="Immediate / Urgent (1–2 Weeks)">
                  Immediate / Urgent Start (Within 1–2 Weeks)
                </option>
                <option value="Active Hiring (2–4 Weeks)">
                  Active Hiring (Target Start in 2–4 Weeks)
                </option>
                <option value="Standard Pipeline (30+ Days)">
                  Standard Pipeline (Target Start in 30+ Days)
                </option>
                <option value="Flexible Start for Right Fit">
                  Flexible / Open Start Date for Right Fit
                </option>
              </select>
            </div>
          </div>

          {/* ROLE-LEVEL W-2 CONTRACT & EQUIPMENT DEFAULTS */}
          <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Employment Type &amp; Direct Hiring Path
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Hire W-2 employees directly onto your company payroll or engage 1099 / Corp-to-Corp contractors directly once both sides complete the 2-Stage Privacy Handshake.
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                Direct Off-Platform Hiring · Your Own HR Workflow
              </span>
            </div>

            <div className="max-w-md">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Employment Type
              </label>
              <select
                name="employment_type"
                value={
                  [
                    'Full-Time (W-2)',
                    'Contract (1099 / Corp-to-Corp)',
                    'Part-Time',
                    'Seasonal / Temporary',
                  ].includes(jobData.employment_type)
                    ? jobData.employment_type
                    : 'Full-Time (W-2)'
                }
                onChange={(e) =>
                  setJobData({ ...jobData, employment_type: e.target.value })
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-sky-500 focus:ring-sky-500 py-2 px-3 text-sm font-medium cursor-pointer"
              >
                <option value="Full-Time (W-2)">Direct Hire — Full-Time (W-2)</option>
                <option value="Contract (1099 / Corp-to-Corp)">Direct Contractor (1099 / Corp-to-Corp)</option>
                <option value="Part-Time">Direct Hire — Part-Time</option>
                <option value="Seasonal / Temporary">Direct Hire — Seasonal / Temporary</option>
              </select>
            </div>
          </div>
        </div>

        {/* SECTION 4: CORE SKILL MATRIX & OVERVIEW */}
        <div className="space-y-5 rounded-xl bg-slate-50 p-4 sm:p-6 border-2 border-slate-300">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 border-b border-slate-300 pb-2">
            4. Core Skill Matrix &amp; Role Overview
          </h3>

          <StructuredRequirementEditor
            initialRequirements={jobData.structured_requirements}
            onSkillsChange={setLiveSkills}
          />

          <div className="rounded-xl border border-slate-300 bg-white p-4 space-y-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                Verified Hiring Bridge Deal-Breaker Gate (Optional)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Unverified applicants arriving via a Verified Hiring Bridge link must confirm your Work Model, Pay Range, and this optional minimum experience before using a $0 Employer-Sponsored ID check.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Minimum Years (Optional)
                </label>
                <input
                  type="number"
                  name="bridge_min_years"
                  min={0}
                  max={40}
                  value={jobData.bridge_min_years}
                  onChange={(e) => setJobData({ ...jobData, bridge_min_years: e.target.value })}
                  placeholder="e.g., 5"
                  className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 py-2 px-3 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Experience Area / Role Label (Optional — Defaults to Role Title)
                </label>
                <input
                  type="text"
                  name="bridge_min_years_field"
                  maxLength={80}
                  value={jobData.bridge_min_years_field}
                  onChange={(e) => setJobData({ ...jobData, bridge_min_years_field: e.target.value })}
                  placeholder={jobData.title ? `Default: ${jobData.title}` : 'Leave blank to use Role Title automatically'}
                  className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 py-2 px-3 text-sm focus:border-indigo-500 focus:ring-indigo-500"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Your top core skills from the matrix above are automatically displayed on the applicant gate.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4 text-white">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                Verified Hiring Bridge Workflow Settings
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Configure how external applicants arriving via your Verified Hiring Bridge link are verified and delivered to your team.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-200">
                Bridge Gate Mode
              </label>
              <select
                name="bridge_gate_mode"
                value={jobData.bridge_gate_mode}
                onChange={(e) =>
                  setJobData({
                    ...jobData,
                    bridge_gate_mode: e.target.value as
                      | 'credit_shield'
                      | 'advisory_score_verify'
                      | 'identity_fast_pass',
                  })
                }
                className="block w-full rounded-lg border border-slate-700 bg-[#020617] text-white py-2.5 px-3 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="credit_shield">
                  Credit-Shield Floor (40%+ TrueFit check before $0 ID verification; sub-40% held for 1-click review)
                </option>
                <option value="advisory_score_verify">
                  Advisory Score &amp; Verify (Scores resume for context without holding back ID verification)
                </option>
                <option value="identity_fast_pass">
                  Identity-Only Fast Pass (For Professionals already screened in your ATS)
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Post-Verification Redirect URL (Optional)
                </label>
                <input
                  type="url"
                  name="post_verify_redirect_url"
                  value={jobData.post_verify_redirect_url}
                  onChange={(e) =>
                    setJobData({ ...jobData, post_verify_redirect_url: e.target.value })
                  }
                  placeholder="https://calendly.com/your-team/intro"
                  className="block w-full rounded-lg border border-slate-700 bg-[#020617] text-white placeholder:text-slate-500 py-2 px-3 text-sm focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  HTTPS scheduling or next-step link opened after Verified Dossier delivery.
                </p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Dossier Delivery Email Override (Optional)
                </label>
                <input
                  type="email"
                  name="dossier_notify_email"
                  value={jobData.dossier_notify_email}
                  onChange={(e) =>
                    setJobData({ ...jobData, dossier_notify_email: e.target.value })
                  }
                  placeholder="recruiting@yourcompany.com"
                  className="block w-full rounded-lg border border-slate-700 bg-[#020617] text-white placeholder:text-slate-500 py-2 px-3 text-sm focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Defaults to role creator / organization hiring email when blank.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1">
                Outbound Dossier Webhook URL (Optional)
              </label>
              <input
                type="url"
                name="dossier_webhook_url"
                value={jobData.dossier_webhook_url}
                onChange={(e) =>
                  setJobData({ ...jobData, dossier_webhook_url: e.target.value })
                }
                placeholder="https://hooks.yourcompany.com/specialsauce-dossier"
                className="block w-full rounded-lg border border-slate-700 bg-[#020617] text-white placeholder:text-slate-500 py-2 px-3 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Receives a non-blocking HTTPS JSON push when a Verified Dossier is delivered.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-800">
              <input
                type="hidden"
                name="mirror_to_directory"
                value={jobData.mirror_to_directory ? 'true' : 'false'}
              />
              <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-slate-200">
                <input
                  type="checkbox"
                  checked={jobData.mirror_to_directory}
                  onChange={(e) =>
                    setJobData({ ...jobData, mirror_to_directory: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#020617] text-emerald-500 focus:ring-emerald-500/40"
                />
                <span>
                  Include this role on our Verified Employer profile in the Secured Workforce Ecosystem directory (uncheck for confidential searches)
                </span>
              </label>
            </div>
          </div>

          <div className="pt-4">
            <label className="block text-sm font-bold text-slate-700">
              Job Description Overview
            </label>
            <p className="text-xs text-slate-500 mb-2 mt-1">
              Describe the core responsibilities and team culture. Technical skills are already handled above.
            </p>
            <textarea
              name="description"
              required
              rows={6}
              value={jobData.description}
              onChange={(e) =>
                setJobData({ ...jobData, description: e.target.value })
              }
              placeholder="We are looking for..."
              className="block w-full rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 py-2.5 px-3.5 text-sm"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          <Link
            href="/dashboard/employer/roles"
            className="px-6 py-3 rounded-xl border-2 border-slate-300 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50 transition-colors border-slate-300"
          >
            Cancel
          </Link>
          <SubmitButton
            pendingText={isPracticeDraft || isPracticeMode ? 'Saving Draft...' : 'Saving Changes...'}
            className="w-full sm:w-auto rounded-xl bg-[#0077D4] px-8 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-sky-700 transition-colors cursor-pointer"
          >
            {isPracticeDraft || isPracticeMode ? 'Save Draft Updates' : 'Save Role Updates'}
          </SubmitButton>
        </div>
      </form>
    </div>
  )
}