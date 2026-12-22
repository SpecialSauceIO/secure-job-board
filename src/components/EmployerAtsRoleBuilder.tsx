'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import {
  createStructuredJob,
  updateStructuredJob,
  parseJobAutoFill,
} from '@/app/dashboard/actions'
import { ensureActiveApplyLinkForRoleAction } from '@/app/dashboard/employer-ats-actions'
import {
  PRESET_PRE_ID_LOGISTICS,
  PreIdLogisticsGate,
  PreIdLogisticsMode,
  RoleVisibilityMode,
} from '@/lib/employer-ats'
import { STANDARD_INDUSTRY_VERTICALS } from '@/constants/industries'
import { JOB_EDUCATION_REQUIREMENTS } from '@/constants/education'

export interface RoleBuilderInitialData {
  id?: string
  title?: string
  work_model?: string
  location?: string
  employment_type?: string
  experience_level?: string
  openings_count?: string
  education_req?: string
  required_certifications?: string
  pay_type?: 'annual' | 'hourly'
  salary_min?: string
  salary_max?: string
  comp_perks?: string
  industry?: string
  company_size?: string
  work_auth?: string
  hiring_timeline?: string
  bridge_gate_mode?: 'credit_shield' | 'advisory_score_verify' | 'identity_fast_pass'
  post_verify_redirect_url?: string
  dossier_notify_email?: string
  dossier_webhook_url?: string
  mirror_to_directory?: boolean
  visibility_mode?: RoleVisibilityMode
  confidential_teaser?: string
  pre_id_logistics?: PreIdLogisticsGate[]
  human_intent_prompt?: string
  description?: string
  structured_requirements?: Array<{ skill: string; years: number }>
  isPracticeDraft?: boolean
}

type BuilderSectionKey = 'basics' | 'visibility' | 'screening' | 'advanced'

const KNOWN_SKILLS_DICTIONARY = [
  'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Python', 'Go', 'Java', 'SQL',
  'PostgreSQL', 'AWS', 'Azure', 'GCP', 'Kubernetes', 'Docker', 'Terraform', 'GraphQL',
  'REST APIs', 'CI/CD', 'SOC2', 'Cybersecurity', 'Data Engineering', 'Machine Learning',
  'Product Management', 'Salesforce', 'HubSpot', 'Financial Modeling', 'GAAP Accounting',
  'Project Management', 'Agile', 'Scrum', 'Customer Success', 'Enterprise Sales',
  'Supply Chain', 'Clinical Operations', 'HIPAA Compliance', 'Linux', 'Git',
]

function deterministicExtractFromText(rawText: string) {
  const clean = String(rawText || '').trim()
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const firstLine = lines[0] || ''
  const guessedTitle =
    firstLine.length >= 4 && firstLine.length <= 80 && !firstLine.endsWith('.')
      ? firstLine.replace(/^(job title|role|position)\s*[:\-]\s*/i, '').trim()
      : ''

  const lower = clean.toLowerCase()
  let work_model: 'remote' | 'hybrid' | 'onsite' = 'hybrid'
  if (/\b(100%\s*remote|fully\s*remote|remote\s*\(us\)|remote\b)/i.test(lower)) {
    work_model = 'remote'
  } else if (/\b(on-?site|in-?office|in-?person)\b/i.test(lower)) {
    work_model = 'onsite'
  }

  let salary_min = ''
  let salary_max = ''
  let pay_type: 'annual' | 'hourly' = 'annual'
  const annualRange = clean.match(/\$\s*(\d{2,3})\s*[kK]\s*(?:[-–—to]+)\s*\$?\s*(\d{2,3})\s*[kK]/)
  const annualFull = clean.match(/\$\s*(\d{2,3}),(\d{3})\s*(?:[-–—to]+)\s*\$?\s*(\d{2,3}),(\d{3})/)
  const hourlyRange = clean.match(/\$\s*(\d{2,3})\s*(?:\/hr|per hour)?\s*(?:[-–—to]+)\s*\$?\s*(\d{2,3})\s*(?:\/hr|per hour)/i)
  if (annualRange) {
    salary_min = String(Number(annualRange[1]) * 1000)
    salary_max = String(Number(annualRange[2]) * 1000)
  } else if (annualFull) {
    salary_min = String(Number(annualFull[1]) * 1000 + Number(annualFull[2]))
    salary_max = String(Number(annualFull[3]) * 1000 + Number(annualFull[4]))
  } else if (hourlyRange) {
    pay_type = 'hourly'
    salary_min = hourlyRange[1]
    salary_max = hourlyRange[2]
  }

  const matchedSkills: Array<{ skill: string; years: number }> = []
  for (const kw of KNOWN_SKILLS_DICTIONARY) {
    const rx = new RegExp(`(^|[^a-z0-9])${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i')
    if (rx.test(clean)) {
      matchedSkills.push({ skill: kw, years: 3 })
    }
    if (matchedSkills.length >= 6) break
  }

  return {
    title: guessedTitle,
    work_model,
    pay_type,
    salary_min,
    salary_max,
    description: clean.slice(0, 4000),
    structured_requirements: matchedSkills,
  }
}

export default function EmployerAtsRoleBuilder({
  mode,
  initialData,
  isPracticeMode = false,
  onCancel,
  onPublished,
}: {
  mode: 'create' | 'edit'
  initialData?: RoleBuilderInitialData
  isPracticeMode?: boolean
  onCancel?: () => void
  onPublished?: (result: { jobId: string | null; applyUrl: string | null; title: string }) => void
}) {
  const router = useRouter()
  // Unified exclusive single-open sticky-safe accordion
  const {
    openKey: openSection,
    setOpenKey: setOpenSection,
    toggleKey: toggleSection,
    registerPanelRef,
    registerHeaderRef,
  } = useExclusiveStickyAccordion<BuilderSectionKey>({
    initialOpenKey: 'basics',
    extraOffsetPx: 20,
  })
  const [showImportBox, setShowImportBox] = useState(false)
  const [importNotes, setImportNotes] = useState('')
  const [isExtracting, setIsExtracting] = useState(false)
  const [extractStatus, setExtractStatus] = useState<string | null>(null)

  const [title, setTitle] = useState(initialData?.title || '')
  const [workModel, setWorkModel] = useState(initialData?.work_model || 'remote')
  const [location, setLocation] = useState(initialData?.location || 'Remote (US)')
  const [experienceLevel, setExperienceLevel] = useState(
    initialData?.experience_level || 'Senior (5–8 yrs)'
  )
  const [employmentType, setEmploymentType] = useState(
    initialData?.employment_type || 'Full-Time (W-2)'
  )
  const [payType, setPayType] = useState<'annual' | 'hourly'>(initialData?.pay_type || 'annual')
  const [salaryMin, setSalaryMin] = useState(initialData?.salary_min || '')
  const [salaryMax, setSalaryMax] = useState(initialData?.salary_max || '')
  const [description, setDescription] = useState(initialData?.description || '')

  const [skills, setSkills] = useState<Array<{ skill: string; years: number }>>(
    Array.isArray(initialData?.structured_requirements) &&
      initialData!.structured_requirements!.length > 0
      ? initialData!.structured_requirements!.map((s) => ({
          skill: String(s.skill || '').trim(),
          years: Math.max(1, Number(s.years) || 3),
        }))
      : []
  )
  const [newSkillText, setNewSkillText] = useState('')
  const [newSkillYears, setNewSkillYears] = useState('3')

  // Section 2: Brand Visibility
  const [visibilityMode, setVisibilityMode] = useState<RoleVisibilityMode>(
    initialData?.visibility_mode === 'confidential' ? 'confidential' : 'public_branded'
  )
  const [confidentialTeaser, setConfidentialTeaser] = useState(
    initialData?.confidential_teaser || ''
  )

  // Section 3: Front-Door Screening & Pre-ID Guardrails
  const [bridgeGateMode, setBridgeGateMode] = useState<
    'credit_shield' | 'advisory_score_verify' | 'identity_fast_pass'
  >(initialData?.bridge_gate_mode || 'credit_shield')
  const [preIdLogistics, setPreIdLogistics] = useState<PreIdLogisticsGate[]>(
    Array.isArray(initialData?.pre_id_logistics) ? initialData!.pre_id_logistics!.slice(0, 4) : []
  )
  const [customLogisticsText, setCustomLogisticsText] = useState('')
  const [humanIntentPrompt, setHumanIntentPrompt] = useState(
    initialData?.human_intent_prompt || ''
  )

  // Section 4: Optional Advanced Details
  const [postVerifyRedirectUrl, setPostVerifyRedirectUrl] = useState(
    initialData?.post_verify_redirect_url || ''
  )
  const [dossierNotifyEmail, setDossierNotifyEmail] = useState(
    initialData?.dossier_notify_email || ''
  )
  const [dossierWebhookUrl, setDossierWebhookUrl] = useState(
    initialData?.dossier_webhook_url || ''
  )
  const [openingsCount, setOpeningsCount] = useState(initialData?.openings_count || '1')
  const [industry, setIndustry] = useState(
    initialData?.industry || 'Technology, Software & SaaS'
  )
  const [educationReq, setEducationReq] = useState(
    initialData?.education_req || "Bachelor's Degree OR Equivalent Practical Experience"
  )
  const [requiredCertifications, setRequiredCertifications] = useState(
    initialData?.required_certifications || ''
  )
  const [compPerks, setCompPerks] = useState(initialData?.comp_perks || 'Base Salary Only')
  const [workAuth, setWorkAuth] = useState(
    initialData?.work_auth || 'US Authorized Only (No Sponsorship)'
  )
  const [hiringTimeline, setHiringTimeline] = useState(
    initialData?.hiring_timeline || 'Active Hiring (2–4 Weeks)'
  )
  const [mirrorToDirectory, setMirrorToDirectory] = useState(
    initialData?.mirror_to_directory !== false
  )

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [publishedInfo, setPublishedInfo] = useState<{
    jobId: string | null
    applyUrl: string | null
    title: string
  } | null>(null)
  const [copiedNewLink, setCopiedNewLink] = useState(false)

  // Concise 1-line summary builders for collapsed headers
  const formatPaySummary = () => {
    const minN = Number(salaryMin)
    const maxN = Number(salaryMax)
    const fmt = (n: number) =>
      payType === 'hourly' ? `$${n}/hr` : n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`
    if (minN > 0 && maxN > 0) return `${fmt(minN)}–${fmt(maxN)}`
    if (minN > 0) return `${fmt(minN)}+`
    if (maxN > 0) return `Up to ${fmt(maxN)}`
    return 'Pay open'
  }
  const workModelLabel = workModel.charAt(0).toUpperCase() + workModel.slice(1)
  const basicsSummary = title.trim()
    ? `${title.trim()} · ${workModelLabel} · ${formatPaySummary()} · ${skills.length} ${skills.length === 1 ? 'Skill' : 'Skills'}`
    : `Enter role title, pay band & at least 3 core skills (${skills.length}/3)`

  const visibilitySummary =
    visibilityMode === 'confidential'
      ? `Confidential Handshake${confidentialTeaser.trim() ? ` · "${confidentialTeaser.trim()}"` : ' · Teaser required'}`
      : 'Public Branded · Listed on Company Careers Portal'

  const gateModeLabel =
    bridgeGateMode === 'identity_fast_pass'
      ? 'Verified ID Fast-Pass'
      : bridgeGateMode === 'advisory_score_verify'
      ? 'Advisory Match + Verified ID'
      : '40%+ TrueFit™ + Verified ID'
  const screeningSummary = `${gateModeLabel} · ${preIdLogistics.length} Pre-ID ${preIdLogistics.length === 1 ? 'check' : 'checks'}${humanIntentPrompt.trim() ? ' · Human-Intent active' : ''}`

  const advancedCount =
    (postVerifyRedirectUrl.trim() ? 1 : 0) +
    (dossierNotifyEmail.trim() ? 1 : 0) +
    (dossierWebhookUrl.trim() ? 1 : 0)
  const advancedSummary = `${experienceLevel} · ${employmentType}${advancedCount > 0 ? ` · ${advancedCount} routing hook${advancedCount === 1 ? '' : 's'}` : ''}`

  const addSkill = () => {
    const clean = newSkillText.trim()
    if (!clean) return
    if (skills.some((s) => s.skill.toLowerCase() === clean.toLowerCase())) {
      setNewSkillText('')
      return
    }
    const yrs = Math.max(1, Math.min(25, Number(newSkillYears) || 3))
    setSkills((prev) => [...prev, { skill: clean, years: yrs }])
    setNewSkillText('')
  }

  const removeSkill = (idx: number) => {
    setSkills((prev) => prev.filter((_, i) => i !== idx))
  }

  const togglePresetLogistics = (preset: {
    id: string
    label: string
    defaultMode: PreIdLogisticsMode
  }) => {
    const exists = preIdLogistics.find((g) => g.id === preset.id)
    if (exists) {
      setPreIdLogistics((prev) => prev.filter((g) => g.id !== preset.id))
    } else if (preIdLogistics.length < 4) {
      setPreIdLogistics((prev) => [
        ...prev,
        { id: preset.id, label: preset.label, mode: preset.defaultMode },
      ])
    }
  }

  const addCustomLogistics = () => {
    const clean = customLogisticsText.trim().slice(0, 140)
    if (!clean || preIdLogistics.length >= 4) return
    setPreIdLogistics((prev) => [
      ...prev,
      { id: `custom_${Date.now()}`, label: clean, mode: 'hard_stop' },
    ])
    setCustomLogisticsText('')
  }

  const toggleLogisticsMode = (id: string) => {
    setPreIdLogistics((prev) =>
      prev.map((g) =>
        g.id === id ? { ...g, mode: g.mode === 'hard_stop' ? 'advisory' : 'hard_stop' } : g
      )
    )
  }

  const applyExtractedData = (data: any, sourceLabel: string) => {
    if (data?.title) setTitle(String(data.title))
    if (data?.work_model) setWorkModel(String(data.work_model).toLowerCase())
    if (data?.location) setLocation(String(data.location))
    if (data?.pay_type === 'hourly' || data?.pay_type === 'annual') setPayType(data.pay_type)
    if (data?.salary_min) setSalaryMin(String(data.salary_min))
    if (data?.salary_max) setSalaryMax(String(data.salary_max))
    if (data?.description) setDescription(String(data.description))
    if (Array.isArray(data?.structured_requirements) && data.structured_requirements.length > 0) {
      const normalized = data.structured_requirements
        .map((r: any) => ({
          skill: String(r?.skill || r?.name || r || '').trim(),
          years: Math.max(1, Number(r?.years) || 3),
        }))
        .filter((r: any) => r.skill.length > 0)
      if (normalized.length > 0) setSkills(normalized.slice(0, 10))
    }
    setExtractStatus(`Extracted role fields from ${sourceLabel}. Review below.`)
    setShowImportBox(false)
  }

  const handleExtractFromNotes = () => {
    if (!importNotes.trim()) return
    applyExtractedData(deterministicExtractFromText(importNotes), 'pasted notes')
  }

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsExtracting(true)
    setExtractStatus(null)
    setErrorMsg(null)
    try {
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const fd = new FormData()
        fd.append('job_description', file)
        const res = await parseJobAutoFill(fd)
        if (res?.data) {
          applyExtractedData(res.data, file.name)
        } else {
          setErrorMsg(res?.error || 'Could not parse PDF. Try pasting the job notes instead.')
        }
      } else {
        const text = await file.text()
        applyExtractedData(deterministicExtractFromText(text), file.name)
      }
    } catch {
      setErrorMsg('Could not read file. Try pasting plain text notes instead.')
    } finally {
      setIsExtracting(false)
      e.target.value = ''
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!title.trim()) {
      setOpenSection('basics')
      setErrorMsg('Please enter a Job Title in Section 1.')
      return
    }
    if (skills.length < 3) {
      setOpenSection('basics')
      setErrorMsg('Add at least 3 Core Skills in Section 1 so TrueFit™ can score applicants.')
      return
    }
    if (visibilityMode === 'confidential' && !confidentialTeaser.trim()) {
      setOpenSection('visibility')
      setErrorMsg('Please add a short Anonymous Company Teaser in Section 2 for Confidential roles.')
      return
    }

    setSubmitting(true)
    try {
      const fd = new FormData()
      if (mode === 'edit' && initialData?.id) {
        fd.append('job_id', initialData.id)
      }
      fd.append('title', title.trim())
      fd.append('work_model', workModel)
      fd.append('location', location.trim())
      fd.append('employment_type', employmentType)
      fd.append('experience_level', experienceLevel)
      fd.append('openings_count', openingsCount)
      fd.append('education_req', educationReq)
      fd.append('required_certifications', requiredCertifications)
      fd.append('pay_type', payType)
      if (salaryMin.trim()) fd.append('salary_min', salaryMin.trim())
      if (salaryMax.trim()) fd.append('salary_max', salaryMax.trim())
      fd.append('comp_perks', compPerks)
      fd.append('industry', industry)
      fd.append('work_auth', workAuth)
      fd.append('hiring_timeline', hiringTimeline)
      fd.append('bridge_gate_mode', bridgeGateMode)
      fd.append('post_verify_redirect_url', postVerifyRedirectUrl.trim())
      fd.append('dossier_notify_email', dossierNotifyEmail.trim())
      fd.append('dossier_webhook_url', dossierWebhookUrl.trim())
      fd.append('mirror_to_directory', mirrorToDirectory ? 'true' : 'false')
      fd.append('visibility_mode', visibilityMode)
      fd.append(
        'confidential_teaser',
        visibilityMode === 'confidential' ? confidentialTeaser.trim() : ''
      )
      fd.append('pre_id_logistics', JSON.stringify(preIdLogistics))
      fd.append('human_intent_prompt', humanIntentPrompt.trim())
      fd.append(
        'description',
        description.trim() ||
          `${title.trim()} (${workModel}) — Core skills: ${skills.map((s) => s.skill).join(', ')}.`
      )
      fd.append('structured_requirements', JSON.stringify(skills))

      if (mode === 'edit') {
        const res = await updateStructuredJob(fd)
        if (res?.error) {
          setErrorMsg(res.error)
          setSubmitting(false)
          return
        }
        router.push('/dashboard/employer/roles')
        router.refresh()
        return
      }

      const res = (await createStructuredJob(fd)) as {
        error?: string
        success?: boolean
        jobId?: string | null
      }
      if (res?.error) {
        setErrorMsg(res.error)
        setSubmitting(false)
        return
      }

      let applyUrl: string | null = null
      if (res?.jobId && !isPracticeMode) {
        const linkRes = await ensureActiveApplyLinkForRoleAction(res.jobId)
        if (linkRes.ok && linkRes.applyPath) {
          const origin =
            typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
          applyUrl = `${origin}${linkRes.applyPath}`
        }
      }

      const donePayload = { jobId: res?.jobId || null, applyUrl, title: title.trim() }
      setPublishedInfo(donePayload)
      router.refresh()
      if (onPublished) onPublished(donePayload)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save role right now.')
    } finally {
      setSubmitting(false)
    }
  }

  if (publishedInfo) {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-[#0b1220] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              {isPracticeMode ? '✓ Practice Draft Saved' : '✓ Role Live & Ready for Applicants'}
            </span>
            <h2 className="text-lg font-extrabold text-white mt-2">{publishedInfo.title}</h2>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Done — Back to Roles
            </button>
          )}
        </div>

        {publishedInfo.applyUrl && (
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Direct Front-Door Apply Link
              </p>
              <p className="font-mono text-xs text-sky-300 truncate mt-1">
                {publishedInfo.applyUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(publishedInfo.applyUrl!).catch(() => {})
                setCopiedNewLink(true)
                setTimeout(() => setCopiedNewLink(false), 2500)
              }}
              className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              {copiedNewLink ? '✓ Copied Apply Link' : 'Copy Apply Link'}
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-[#0b1220] p-5 space-y-3"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            {mode === 'edit' ? 'Edit Role' : 'New Role'}
          </h2>
          <p className="text-xs text-slate-400">
            Complete one section at a time — click any header to switch steps.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs font-semibold text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: Import or Role Basics                                      */}
      {/* ===================================================================== */}
      <div
        ref={registerPanelRef('basics')}
        data-accordion-section="basics"
        data-open={openSection === 'basics' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('basics')}
          data-accordion-trigger="basics"
          aria-expanded={openSection === 'basics'}
          onClick={() => toggleSection('basics')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-6 w-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white">
                Import or Role Basics
              </p>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{basicsSummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="basics"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'basics'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0b1220] text-slate-300'
            }`}
          >
            <span>{openSection === 'basics' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'basics' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'basics' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
            {/* Compact Quick Import Toggle */}
            {mode === 'create' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowImportBox((prev) => !prev)}
                  className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {showImportBox
                    ? '▾ Hide Quick Import (Paste Notes or Upload PDF/DOCX/TXT)'
                    : '▸ Have existing job notes or a PDF/DOCX? Quick Import'}
                </button>
                {showImportBox && (
                  <div className="rounded-xl border border-slate-700 bg-[#020617] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-300">
                        Paste job notes or drop a file to auto-fill fields
                      </span>
                      <label className="inline-flex items-center rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-300 cursor-pointer">
                        {isExtracting ? 'Extracting...' : 'Upload PDF / DOCX / TXT'}
                        <input
                          type="file"
                          accept=".pdf,.txt,.doc,.docx,text/plain,application/pdf"
                          className="hidden"
                          disabled={isExtracting}
                          onChange={handleFileImport}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={3}
                      value={importNotes}
                      onChange={(e) => setImportNotes(e.target.value)}
                      placeholder="Paste job notes here (e.g., Senior Cloud Engineer, Remote, $160k-$195k, Kubernetes, AWS, Terraform)..."
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleExtractFromNotes}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      Auto-Fill Role Basics
                    </button>
                  </div>
                )}
                {extractStatus && (
                  <p className="text-[11px] font-semibold text-emerald-300">{extractStatus}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Job Title *
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Senior Platform Engineer"
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Work Model
                </label>
                <select
                  name="work_model"
                  value={workModel}
                  onChange={(e) => setWorkModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-Site</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  name="location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Remote (US) or Austin, TX"
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Pay Type
                </label>
                <select
                  name="pay_type"
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as 'annual' | 'hourly')}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="annual">Annual ($/yr)</option>
                  <option value="hourly">Hourly ($/hr)</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Min Compensation
                </label>
                <input
                  type="number"
                  name="salary_min"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  placeholder={payType === 'hourly' ? '65' : '145000'}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Max Compensation
                </label>
                <input
                  type="number"
                  name="salary_max"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  placeholder={payType === 'hourly' ? '85' : '185000'}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Core Skills Chips */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-300">
                Core Skills for TrueFit™ Scoring ({skills.length} added · min 3) *
              </label>
              {skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((item, idx) => (
                    <span
                      key={`${item.skill}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-200"
                    >
                      <span>{item.skill}</span>
                      <span className="text-[10px] text-sky-400">({item.years}y)</span>
                      <button
                        type="button"
                        onClick={() => removeSkill(idx)}
                        className="text-slate-400 hover:text-rose-300 ml-0.5 cursor-pointer"
                        aria-label={`Remove ${item.skill}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newSkillText}
                  onChange={(e) => setNewSkillText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addSkill()
                    }
                  }}
                  placeholder="Add a core skill (e.g., Kubernetes, AWS, Terraform)..."
                  className="flex-1 rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={newSkillYears}
                  onChange={(e) => setNewSkillYears(e.target.value)}
                  className="w-20 rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                  title="Years of experience"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  + Add Skill
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Role Summary
              </label>
              <textarea
                name="description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief overview of key responsibilities and team impact..."
                className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpenSection('visibility')}
                className="rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-4 py-1.5 text-xs font-bold text-sky-300 cursor-pointer"
              >
                Continue to Visibility →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 2: Brand Visibility & Careers Page Placement                  */}
      {/* ===================================================================== */}
      <div
        ref={registerPanelRef('visibility')}
        data-accordion-section="visibility"
        data-open={openSection === 'visibility' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('visibility')}
          data-accordion-trigger="visibility"
          aria-expanded={openSection === 'visibility'}
          onClick={() => toggleSection('visibility')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-6 w-6 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              2
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white">
                Brand Visibility &amp; Careers Page Placement
              </p>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{visibilitySummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="visibility"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'visibility'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0b1220] text-slate-300'
            }`}
          >
            <span>{openSection === 'visibility' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'visibility' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'visibility' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVisibilityMode('public_branded')}
                className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  visibilityMode === 'public_branded'
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    Public Branded Role (Default)
                  </span>
                  {visibilityMode === 'public_branded' && (
                    <span className="text-[10px] font-bold text-emerald-300 uppercase">Selected</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Published under your real company name on your public Careers Portal.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setVisibilityMode('confidential')}
                className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                  visibilityMode === 'confidential'
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    Confidential Role (2-Stage Privacy Handshake)
                  </span>
                  {visibilityMode === 'confidential' && (
                    <span className="text-[10px] font-bold text-amber-300 uppercase">Selected</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Hidden from your public Careers Portal; reveals company name only after handshake.
                </p>
              </button>
            </div>

            {visibilityMode === 'confidential' && (
              <div>
                <label className="block text-xs font-bold text-amber-200 mb-1">
                  Anonymous Company Teaser *
                </label>
                <input
                  type="text"
                  name="confidential_teaser"
                  value={confidentialTeaser}
                  onChange={(e) => setConfidentialTeaser(e.target.value)}
                  maxLength={140}
                  placeholder="e.g., Series B Cloud Infrastructure Company (Austin, TX)"
                  className="w-full rounded-xl border border-amber-500/40 bg-[#020617] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpenSection('screening')}
                className="rounded-xl border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-4 py-1.5 text-xs font-bold text-sky-300 cursor-pointer"
              >
                Continue to Screening Guardrails →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 3: Front-Door Screening & Pre-ID Guardrails                   */}
      {/* ===================================================================== */}
      <div
        ref={registerPanelRef('screening')}
        data-accordion-section="screening"
        data-open={openSection === 'screening' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('screening')}
          data-accordion-trigger="screening"
          aria-expanded={openSection === 'screening'}
          onClick={() => toggleSection('screening')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-6 w-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              3
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white">
                Front-Door Screening &amp; Pre-ID Guardrails
              </p>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{screeningSummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="screening"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'screening'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0b1220] text-slate-300'
            }`}
          >
            <span>{openSection === 'screening' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'screening' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'screening' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Gate Mode
                </label>
                <select
                  name="bridge_gate_mode"
                  value={bridgeGateMode}
                  onChange={(e) => setBridgeGateMode(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs font-semibold text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="credit_shield">40%+ TrueFit™ + Verified ID (Default)</option>
                  <option value="advisory_score_verify">Advisory Match + Verified ID</option>
                  <option value="identity_fast_pass">Verified ID Fast-Pass</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Optional Human-Intent Question (1 prompt)
                </label>
                <input
                  type="text"
                  name="human_intent_prompt"
                  value={humanIntentPrompt}
                  onChange={(e) => setHumanIntentPrompt(e.target.value)}
                  maxLength={240}
                  placeholder="e.g., What drew you to this role and our team?"
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-300">
                Pre-ID Logistics Checks ({preIdLogistics.length}/4 active)
              </span>
              <div className="flex flex-wrap gap-2">
                {PRESET_PRE_ID_LOGISTICS.map((preset) => {
                  const active = preIdLogistics.some((g) => g.id === preset.id)
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => togglePresetLogistics(preset)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-700 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              {preIdLogistics.length < 4 && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customLogisticsText}
                    onChange={(e) => setCustomLogisticsText(e.target.value)}
                    maxLength={140}
                    placeholder="Add custom requirement (max 140 chars)..."
                    className="flex-1 rounded-xl border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomLogistics}
                    className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              )}

              {preIdLogistics.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {preIdLogistics.map((gate) => (
                    <div
                      key={gate.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b1220] px-3 py-2"
                    >
                      <span className="text-xs text-slate-200">{gate.label}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleLogisticsMode(gate.id)}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            gate.mode === 'hard_stop'
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          {gate.mode === 'hard_stop' ? 'Hard Stop Before ID Check' : 'Advisory Flag'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPreIdLogistics((prev) => prev.filter((item) => item.id !== gate.id))
                          }
                          className="text-xs text-slate-500 hover:text-rose-300 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpenSection('advanced')}
                className="rounded-xl border border-slate-700 bg-[#0b1220] hover:bg-slate-800 px-4 py-1.5 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Optional Advanced Details →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 4: Optional Advanced Details                                  */}
      {/* ===================================================================== */}
      <div
        ref={registerPanelRef('advanced')}
        data-accordion-section="advanced"
        data-open={openSection === 'advanced' ? 'true' : 'false'}
        className="scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden"
      >
        <button
          type="button"
          ref={registerHeaderRef('advanced')}
          data-accordion-trigger="advanced"
          aria-expanded={openSection === 'advanced'}
          onClick={() => toggleSection('advanced')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-6 w-6 rounded-lg border border-slate-700 bg-[#0b1220] text-slate-300 text-xs font-extrabold flex items-center justify-center shrink-0">
              4
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white">
                Optional Advanced Details
              </p>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{advancedSummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="advanced"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shrink-0 transition ${
              openSection === 'advanced'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-[#0b1220] text-slate-300'
            }`}
          >
            <span>{openSection === 'advanced' ? 'Collapse' : 'Expand'}</span>
            <svg
              className={`h-3.5 w-3.5 transition-transform ${openSection === 'advanced' ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {openSection === 'advanced' && (
          <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Experience Level
                </label>
                <select
                  name="experience_level"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                >
                  <option value="Entry / Junior (0–2 yrs)">Entry / Junior (0–2 yrs)</option>
                  <option value="Mid-Level (3–5 yrs)">Mid-Level (3–5 yrs)</option>
                  <option value="Senior (5–8 yrs)">Senior (5–8 yrs)</option>
                  <option value="Lead / Staff (8+ yrs)">Lead / Staff (8+ yrs)</option>
                  <option value="Director / Executive (10+ yrs)">Director / Executive (10+ yrs)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Employment Type
                </label>
                <select
                  name="employment_type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                >
                  <option value="Full-Time (W-2)">Full-Time (W-2)</option>
                  <option value="Contract-to-Hire">Contract-to-Hire</option>
                  <option value="Contract (1099 / Corp-to-Corp)">Contract (1099 / Corp-to-Corp)</option>
                  <option value="Part-Time">Part-Time</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Industry
                </label>
                <select
                  name="industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                >
                  {STANDARD_INDUSTRY_VERTICALS.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Education
                </label>
                <select
                  name="education_req"
                  value={educationReq}
                  onChange={(e) => setEducationReq(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                >
                  {JOB_EDUCATION_REQUIREMENTS.map((ed) => (
                    <option key={ed} value={ed}>
                      {ed}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Openings Count
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={openingsCount}
                  onChange={(e) => setOpeningsCount(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Hiring Timeline
                </label>
                <input
                  type="text"
                  value={hiringTimeline}
                  onChange={(e) => setHiringTimeline(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Certifications (Optional)
                </label>
                <input
                  type="text"
                  value={requiredCertifications}
                  onChange={(e) => setRequiredCertifications(e.target.value)}
                  placeholder="e.g., AWS Solutions Architect, CPA"
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Comp Perks
                </label>
                <input
                  type="text"
                  value={compPerks}
                  onChange={(e) => setCompPerks(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Work Authorization
                </label>
                <input
                  type="text"
                  value={workAuth}
                  onChange={(e) => setWorkAuth(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Post-Verify Redirect URL (HTTPS)
                </label>
                <input
                  type="url"
                  name="post_verify_redirect_url"
                  value={postVerifyRedirectUrl}
                  onChange={(e) => setPostVerifyRedirectUrl(e.target.value)}
                  placeholder="https://calendly.com/..."
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Dossier Notification Email
                </label>
                <input
                  type="email"
                  name="dossier_notify_email"
                  value={dossierNotifyEmail}
                  onChange={(e) => setDossierNotifyEmail(e.target.value)}
                  placeholder="hiring@company.com"
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  Dossier Webhook URL (HTTPS)
                </label>
                <input
                  type="url"
                  name="dossier_webhook_url"
                  value={dossierWebhookUrl}
                  onChange={(e) => setDossierWebhookUrl(e.target.value)}
                  placeholder="https://hooks.company.com/..."
                  className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mirrorToDirectory}
                onChange={(e) => setMirrorToDirectory(e.target.checked)}
                className="rounded border-slate-600 bg-[#020617] text-emerald-500"
              />
              Mirror to Verified Ecosystem Directory
            </label>
          </div>
        )}
      </div>

      {/* Bottom Action Footer (Always Visible) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
        <span className="text-[11px] text-slate-400">
          {skills.length >= 3 && title.trim()
            ? '✓ Ready to publish'
            : 'Complete Role Title & 3+ skills in Section 1'}
        </span>
        <div className="flex items-center gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-slate-700 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2 text-xs font-extrabold text-white shadow-sm transition cursor-pointer"
          >
            {submitting
              ? 'Saving...'
              : mode === 'edit'
              ? initialData?.isPracticeDraft
                ? 'Save Draft Updates'
                : 'Save Role Updates'
              : isPracticeMode
              ? 'Save Practice Mode Draft'
              : 'Publish Role & Generate Apply Link'}
          </button>
        </div>
      </div>
    </form>
  )
}
