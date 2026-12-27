'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import ContextualAlert from '@/components/ContextualAlert'
import {
  createStructuredJob,
  updateStructuredJob,
  parseJobAutoFill,
} from '@/app/dashboard/actions'
import { ensureActiveApplyLinkForRoleAction } from '@/app/dashboard/employer-ats-actions'
import {
  deleteLogisticsTemplateAction,
  getEmployerWorkspaceTemplatesAction,
  saveLogisticsTemplateAction,
  setDefaultLogisticsTemplateAction,
} from '@/app/dashboard/employer-workspace-templates-actions'
import type { PreIdLogisticsTemplateRecord } from '@/lib/employer-workspace-templates-vault'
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
  const [gateInfoHover, setGateInfoHover] = useState(false)
  const [gateInfoPinned, setGateInfoPinned] = useState(false)
  const gateInfoContainerRef = useRef<HTMLDivElement | null>(null)
  const [preIdLogistics, setPreIdLogistics] = useState<PreIdLogisticsGate[]>(
    Array.isArray(initialData?.pre_id_logistics) ? initialData!.pre_id_logistics!.slice(0, 4) : []
  )
  const [customLogisticsText, setCustomLogisticsText] = useState('')
  const [humanIntentPrompt, setHumanIntentPrompt] = useState(
    initialData?.human_intent_prompt || ''
  )

  // Shared Org-Level Pre-ID Logistics Templates
  const [logisticsTemplates, setLogisticsTemplates] = useState<PreIdLogisticsTemplateRecord[]>([])
  const [selectedLogisticsTplId, setSelectedLogisticsTplId] = useState<string>('')
  const [canManageRoleTemplates, setCanManageRoleTemplates] = useState(true)
  const [showSaveLogisticsTpl, setShowSaveLogisticsTpl] = useState(false)
  const [logisticsTplName, setLogisticsTplName] = useState('')
  const [logisticsTplSetDefault, setLogisticsTplSetDefault] = useState(false)
  const [savingLogisticsTpl, setSavingLogisticsTpl] = useState(false)
  const [logisticsTplFeedback, setLogisticsTplFeedback] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  useEffect(() => {
    let active = true
    getEmployerWorkspaceTemplatesAction()
      .then((res) => {
        if (!active || !res.ok) return
        setLogisticsTemplates(res.logisticsTemplates)
        setCanManageRoleTemplates(res.canManageRoleTemplates)
        // Auto-load starred Workspace Default logistics template ONLY for new roles
        const hasInitialChecks =
          Array.isArray(initialData?.pre_id_logistics) &&
          initialData!.pre_id_logistics!.length > 0
        if (mode === 'create' && !hasInitialChecks) {
          const defTpl = res.logisticsTemplates.find((t) => t.isDefault)
          if (defTpl) {
            setSelectedLogisticsTplId(defTpl.id)
            setPreIdLogistics(defTpl.checks.slice(0, 4))
          }
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [mode, initialData?.pre_id_logistics])

  useEffect(() => {
    if (!gateInfoPinned) return
    const handleOutside = (e: MouseEvent) => {
      if (
        gateInfoContainerRef.current &&
        !gateInfoContainerRef.current.contains(e.target as Node)
      ) {
        setGateInfoPinned(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGateInfoPinned(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [gateInfoPinned])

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

  const handleLoadLogisticsTemplate = (templateId: string) => {
    setSelectedLogisticsTplId(templateId)
    setLogisticsTplFeedback(null)
    if (!templateId) return
    const found = logisticsTemplates.find((t) => t.id === templateId)
    if (found) {
      setPreIdLogistics(found.checks.slice(0, 4))
    }
  }

  const handleSaveLogisticsTemplate = async () => {
    const cleanName = logisticsTplName.trim()
    if (!cleanName) {
      setLogisticsTplFeedback({ type: 'err', text: 'Please enter a template name.' })
      return
    }
    setSavingLogisticsTpl(true)
    setLogisticsTplFeedback(null)
    try {
      const existingMatch = logisticsTemplates.find(
        (t) =>
          t.id === selectedLogisticsTplId &&
          t.name.toLowerCase() === cleanName.toLowerCase()
      )
      const res = await saveLogisticsTemplateAction({
        id: existingMatch?.id || null,
        name: cleanName,
        checks: preIdLogistics,
        setAsDefault: logisticsTplSetDefault,
      })
      if (!res.ok || !res.templates || !res.template) {
        setLogisticsTplFeedback({ type: 'err', text: res.error || 'Could not save template.' })
      } else {
        setLogisticsTemplates(res.templates)
        setSelectedLogisticsTplId(res.template.id)
        setShowSaveLogisticsTpl(false)
        setLogisticsTplName('')
        setLogisticsTplSetDefault(false)
        setLogisticsTplFeedback({
          type: 'ok',
          text: `Saved shared template "${res.template.name}"${res.template.isDefault ? ' as Workspace Default' : ''}.`,
        })
      }
    } catch {
      setLogisticsTplFeedback({ type: 'err', text: 'Network error saving template.' })
    } finally {
      setSavingLogisticsTpl(false)
    }
  }

  const handleToggleDefaultLogisticsTemplate = async (templateId: string) => {
    const target = logisticsTemplates.find((t) => t.id === templateId)
    if (!target) return
    setSavingLogisticsTpl(true)
    setLogisticsTplFeedback(null)
    try {
      const nextId = target.isDefault ? null : target.id
      const res = await setDefaultLogisticsTemplateAction({ templateId: nextId })
      if (!res.ok || !res.templates) {
        setLogisticsTplFeedback({
          type: 'err',
          text: res.error || 'Could not update workspace default.',
        })
      } else {
        setLogisticsTemplates(res.templates)
        setLogisticsTplFeedback({
          type: 'ok',
          text: nextId
            ? `"${target.name}" will auto-load on every new role.`
            : 'Cleared Workspace Default logistics template.',
        })
      }
    } catch {
      setLogisticsTplFeedback({ type: 'err', text: 'Network error updating default template.' })
    } finally {
      setSavingLogisticsTpl(false)
    }
  }

  const handleDeleteLogisticsTemplate = async (templateId: string) => {
    setSavingLogisticsTpl(true)
    setLogisticsTplFeedback(null)
    try {
      const res = await deleteLogisticsTemplateAction({ templateId })
      if (!res.ok || !res.templates) {
        setLogisticsTplFeedback({ type: 'err', text: res.error || 'Could not delete template.' })
      } else {
        setLogisticsTemplates(res.templates)
        if (selectedLogisticsTplId === templateId) {
          setSelectedLogisticsTplId('')
        }
        setLogisticsTplFeedback({ type: 'ok', text: 'Deleted saved logistics template.' })
      }
    } catch {
      setLogisticsTplFeedback({ type: 'err', text: 'Network error deleting template.' })
    } finally {
      setSavingLogisticsTpl(false)
    }
  }

  const selectedGateModeDescription =
    bridgeGateMode === 'identity_fast_pass'
      ? 'Skips upfront resume match gating so every applicant verifies their photo ID and enters your pipeline immediately.'
      : bridgeGateMode === 'advisory_score_verify'
      ? 'Shows the TrueFit™ score in the Applicant Profile for review without blocking sub-40% applicants from verifying their ID.'
      : 'Pre-screens resumes for a 40%+ skills match before unlocking a sponsored photo ID check — protects your balance from spam.'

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
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="ss-pill-emerald">
              {isPracticeMode ? '✓ Practice Draft Saved' : '✓ Role Live & Ready for Applicants'}
            </span>
            <h2 className="text-lg font-bold text-white mt-2">{publishedInfo.title}</h2>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 transition cursor-pointer"
            >
              Done — Back to Roles
            </button>
          )}
        </div>

        {publishedInfo.applyUrl && (
          <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                Direct Front-Door Apply Link
              </p>
              <p className="font-mono text-sm text-sky-300 truncate mt-1">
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
              className="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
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
      className="rounded-xl border border-slate-800 bg-[#0b1220] p-5 sm:p-6 space-y-4"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white">
            {mode === 'edit' ? 'Edit Role' : 'New Role'}
          </h2>
          <p className="text-[15px] text-slate-400 mt-0.5">
            Complete one section at a time — click any header to switch steps.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-300 transition cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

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
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg bg-emerald-500/[0.12] text-emerald-300 font-mono tabular-nums text-[13px] font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Import or Role Basics
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">{basicsSummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="basics"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'basics'
                ? 'bg-emerald-500/[0.12] text-emerald-300'
                : 'border border-slate-800 bg-[#0b1220] text-slate-300'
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
          <div className="px-4 pb-5 pt-4 border-t border-slate-800 space-y-4">
            {/* Compact Quick Import Toggle */}
            {mode === 'create' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowImportBox((prev) => !prev)}
                  className="text-sm font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  {showImportBox
                    ? '▾ Hide Quick Import (Paste Notes or Upload PDF/DOCX/TXT)'
                    : '▸ Have existing job notes or a PDF/DOCX? Quick Import'}
                </button>
                {showImportBox && (
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-slate-300">
                        Paste job notes or drop a file to auto-fill fields
                      </span>
                      <label className="inline-flex items-center rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-3 py-1.5 text-[13px] font-semibold text-sky-300 transition cursor-pointer">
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
                      className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleExtractFromNotes}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
                    >
                      Auto-Fill Role Basics
                    </button>
                  </div>
                )}
                {extractStatus && (
                  <p className="text-[13px] font-medium text-emerald-300">{extractStatus}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-6">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Job Title *
                </label>
                <input
                  type="text"
                  name="title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Senior Platform Engineer"
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Work Model
                </label>
                <select
                  name="work_model"
                  value={workModel}
                  onChange={(e) => setWorkModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-Site</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Location
                </label>
                <input
                  type="text"
                  name="location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Remote (US) or Austin, TX"
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Pay Type
                </label>
                <select
                  name="pay_type"
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as 'annual' | 'hourly')}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="annual">Annual ($/yr)</option>
                  <option value="hourly">Hourly ($/hr)</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Min Compensation
                </label>
                <input
                  type="number"
                  name="salary_min"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  placeholder={payType === 'hourly' ? '65' : '145000'}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Max Compensation
                </label>
                <input
                  type="number"
                  name="salary_max"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  placeholder={payType === 'hourly' ? '85' : '185000'}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Core Skills Chips */}
            <div className="space-y-2.5">
              <label className="block text-[13px] font-semibold text-slate-300">
                Core Skills for TrueFit™ Scoring (
                <span className="font-mono tabular-nums">{skills.length}</span> added · min{' '}
                <span className="font-mono tabular-nums">3</span>) *
              </label>
              {skills.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {skills.map((item, idx) => (
                    <span
                      key={`${item.skill}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/[0.12] px-3 py-1 text-[13px] font-medium text-sky-300"
                    >
                      <span>{item.skill}</span>
                      <span className="font-mono tabular-nums text-sky-400">({item.years}y)</span>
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
              <div className="flex flex-col sm:flex-row gap-2.5">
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
                  className="flex-1 rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={newSkillYears}
                  onChange={(e) => setNewSkillYears(e.target.value)}
                  className="w-24 rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white focus:border-emerald-500 focus:outline-none"
                  title="Years of experience"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
                >
                  + Add Skill
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                Role Summary
              </label>
              <textarea
                name="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief overview of key responsibilities and team impact..."
                className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none leading-relaxed"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpenSection('visibility')}
                className="rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-4 py-2 text-sm font-semibold text-sky-300 transition cursor-pointer"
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
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg bg-sky-500/[0.12] text-sky-300 font-mono tabular-nums text-[13px] font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Brand Visibility &amp; Careers Page Placement
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">{visibilitySummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="visibility"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'visibility'
                ? 'bg-emerald-500/[0.12] text-emerald-300'
                : 'border border-slate-800 bg-[#0b1220] text-slate-300'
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
          <div className="px-4 pb-5 pt-4 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setVisibilityMode('public_branded')}
                className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                  visibilityMode === 'public_branded'
                    ? 'border-emerald-500/50 bg-emerald-500/[0.12] ss-rail-emerald'
                    : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-bold text-white">
                    Public Branded Role (Default)
                  </span>
                  {visibilityMode === 'public_branded' && (
                    <span className="ss-pill-emerald">Selected</span>
                  )}
                </div>
                <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                  Published under your real company name on your public Careers Portal.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setVisibilityMode('confidential')}
                className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                  visibilityMode === 'confidential'
                    ? 'border-amber-500/50 bg-amber-500/[0.12] ss-rail-amber'
                    : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-bold text-white">
                    Confidential Role (2-Stage Privacy Handshake)
                  </span>
                  {visibilityMode === 'confidential' && (
                    <span className="ss-pill-amber">Selected</span>
                  )}
                </div>
                <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                  Hidden from your public Careers Portal; reveals company name only after handshake.
                </p>
              </button>
            </div>

            {visibilityMode === 'confidential' && (
              <div>
                <label className="block text-[13px] font-semibold text-amber-300 mb-1.5">
                  Anonymous Company Teaser *
                </label>
                <input
                  type="text"
                  name="confidential_teaser"
                  value={confidentialTeaser}
                  onChange={(e) => setConfidentialTeaser(e.target.value)}
                  maxLength={140}
                  placeholder="e.g., Series B Cloud Infrastructure Company (Austin, TX)"
                  className="w-full rounded-lg border border-amber-500/40 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOpenSection('screening')}
                className="rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-4 py-2 text-sm font-semibold text-sky-300 transition cursor-pointer"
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
        className={`scroll-mt-36 rounded-xl border border-slate-800 bg-[#0f172a] ${
          openSection === 'screening' ? 'overflow-visible' : 'overflow-hidden'
        }`}
      >
        <button
          type="button"
          ref={registerHeaderRef('screening')}
          data-accordion-trigger="screening"
          aria-expanded={openSection === 'screening'}
          onClick={() => toggleSection('screening')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg bg-emerald-500/[0.12] text-emerald-300 font-mono tabular-nums text-[13px] font-bold flex items-center justify-center shrink-0">
              3
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Front-Door Screening &amp; Pre-ID Guardrails
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">{screeningSummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="screening"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'screening'
                ? 'bg-emerald-500/[0.12] text-emerald-300'
                : 'border border-slate-800 bg-[#0b1220] text-slate-300'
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
          <div className="px-4 pb-5 pt-4 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <label className="block text-[13px] font-semibold text-slate-300">
                    Gate Mode
                  </label>
                  <div
                    ref={gateInfoContainerRef}
                    className="relative inline-flex"
                    onMouseEnter={() => setGateInfoHover(true)}
                    onMouseLeave={() => setGateInfoHover(false)}
                  >
                    <button
                      type="button"
                      aria-label="Compare Gate Modes"
                      aria-expanded={gateInfoHover || gateInfoPinned}
                      data-gate-mode-info-trigger="true"
                      onClick={() => setGateInfoPinned((prev) => !prev)}
                      onFocus={() => setGateInfoHover(true)}
                      onBlur={() => setGateInfoHover(false)}
                      className="h-5 w-5 rounded-full border border-slate-700 bg-[#0b1220] hover:border-sky-500/60 hover:text-sky-300 text-slate-300 text-[13px] font-mono font-bold inline-flex items-center justify-center leading-none transition cursor-pointer focus:border-sky-500 focus:outline-none"
                    >
                      i
                    </button>
                    {(gateInfoHover || gateInfoPinned) && (
                      <div
                        role="tooltip"
                        data-gate-mode-info-popover="true"
                        className="absolute left-0 top-7 z-30 w-[min(90vw,420px)] rounded-xl border border-slate-800 bg-[#0b1220] p-4 shadow-lg space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                          <span className="text-[13px] font-bold text-white">
                            Compare Front-Door Gate Modes
                          </span>
                          <span className="ss-pill-emerald">Pre-ID Guardrail</span>
                        </div>
                        <div className="space-y-2.5 text-[13px] leading-relaxed">
                          <div>
                            <p className="font-semibold text-emerald-300">
                              1. 40%+ TrueFit™ + Verified ID (Default)
                            </p>
                            <p className="text-slate-400">
                              Pre-screens resumes for at least a 40% skills/role match before unlocking a sponsored Stripe photo ID check — protects your ID-check balance against off-target spam.
                            </p>
                          </div>
                          <div>
                            <p className="font-semibold text-sky-300">
                              2. Advisory Match + Verified ID
                            </p>
                            <p className="text-slate-400">
                              Calculates and displays the TrueFit™ score in the Dossier for your team&apos;s review without blocking sub-40% applicants from verifying their ID and applying.
                            </p>
                          </div>
                          <div>
                            <p className="font-semibold text-amber-300">
                              3. Verified ID Fast-Pass
                            </p>
                            <p className="text-slate-400">
                              Skips upfront resume match gating so every invited or direct applicant proceeds straight to photo ID verification and lands in your pipeline immediately.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <select
                  name="bridge_gate_mode"
                  value={bridgeGateMode}
                  onChange={(e) => setBridgeGateMode(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-medium text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="credit_shield">40%+ TrueFit™ + Verified ID (Default)</option>
                  <option value="advisory_score_verify">Advisory Match + Verified ID</option>
                  <option value="identity_fast_pass">Verified ID Fast-Pass</option>
                </select>
                <p
                  data-gate-mode-summary="true"
                  className="text-[13px] text-slate-400 mt-1.5 leading-snug"
                >
                  {selectedGateModeDescription}
                </p>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Optional Human-Intent Question (1 prompt)
                </label>
                <input
                  type="text"
                  name="human_intent_prompt"
                  value={humanIntentPrompt}
                  onChange={(e) => setHumanIntentPrompt(e.target.value)}
                  maxLength={240}
                  placeholder="e.g., What drew you to this role and our team?"
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-[13px] font-semibold text-slate-300">
                  Pre-ID Logistics Checks (
                  <span className="font-mono tabular-nums">{preIdLogistics.length}/4</span> active)
                </span>
              </div>

              {/* Shared Org-Level Reusable Logistics Template Toolbar */}
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <label className="text-[13px] font-semibold text-slate-400 shrink-0">
                      Load Template
                    </label>
                    <select
                      data-logistics-template-select="true"
                      value={selectedLogisticsTplId}
                      onChange={(e) => handleLoadLogisticsTemplate(e.target.value)}
                      className="rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none min-w-[200px]"
                    >
                      <option value="">
                        {logisticsTemplates.length > 0
                          ? 'Select a shared workspace template...'
                          : 'No saved templates yet'}
                      </option>
                      {logisticsTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.isDefault ? '★ ' : ''}
                          {tpl.name} ({tpl.checks.length} checks)
                          {tpl.isDefault ? ' · Workspace Default' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {canManageRoleTemplates && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedLogisticsTplId &&
                        (() => {
                          const activeTpl = logisticsTemplates.find(
                            (t) => t.id === selectedLogisticsTplId
                          )
                          if (!activeTpl) return null
                          return (
                            <>
                              <button
                                type="button"
                                disabled={savingLogisticsTpl}
                                onClick={() => handleToggleDefaultLogisticsTemplate(activeTpl.id)}
                                className={`rounded-lg px-2.5 py-1 text-[13px] font-semibold transition cursor-pointer ${
                                  activeTpl.isDefault
                                    ? 'bg-amber-500/[0.12] text-amber-300'
                                    : 'border border-slate-800 bg-[#0f172a] hover:bg-slate-800 text-slate-300'
                                }`}
                              >
                                {activeTpl.isDefault ? '★ Workspace Default' : '☆ Set Default'}
                              </button>
                              <button
                                type="button"
                                disabled={savingLogisticsTpl}
                                onClick={() => handleDeleteLogisticsTemplate(activeTpl.id)}
                                className="rounded-lg border border-slate-800 bg-[#0f172a] hover:border-rose-500/40 hover:text-rose-300 px-2.5 py-1 text-[13px] font-semibold text-slate-400 transition cursor-pointer"
                              >
                                Delete
                              </button>
                            </>
                          )
                        })()}
                      <button
                        type="button"
                        data-logistics-save-template-toggle="true"
                        onClick={() => {
                          const activeTpl = logisticsTemplates.find(
                            (t) => t.id === selectedLogisticsTplId
                          )
                          if (!showSaveLogisticsTpl && activeTpl) {
                            setLogisticsTplName(activeTpl.name)
                            setLogisticsTplSetDefault(activeTpl.isDefault)
                          }
                          setShowSaveLogisticsTpl((prev) => !prev)
                        }}
                        className="rounded-lg bg-sky-500/[0.12] hover:bg-sky-500/20 px-3 py-1 text-[13px] font-semibold text-sky-300 transition cursor-pointer"
                      >
                        {showSaveLogisticsTpl ? 'Close' : 'Save Template'}
                      </button>
                    </div>
                  )}
                </div>

                {showSaveLogisticsTpl && canManageRoleTemplates && (
                  <div className="pt-2.5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="text"
                      value={logisticsTplName}
                      onChange={(e) => setLogisticsTplName(e.target.value)}
                      maxLength={80}
                      placeholder="Template name (e.g., Standard US Remote Checks)..."
                      className="flex-1 rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-1.5 text-[15px] text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                    <label className="inline-flex items-center gap-2 text-[13px] text-slate-300 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={logisticsTplSetDefault}
                        onChange={(e) => setLogisticsTplSetDefault(e.target.checked)}
                      />
                      Workspace Default
                    </label>
                    <button
                      type="button"
                      disabled={savingLogisticsTpl}
                      onClick={handleSaveLogisticsTemplate}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 py-1.5 text-[13px] font-semibold text-white transition cursor-pointer shrink-0"
                    >
                      {savingLogisticsTpl ? 'Saving...' : 'Save Shared Template'}
                    </button>
                  </div>
                )}

                {logisticsTplFeedback && (
                  <p
                    className={`text-[13px] font-medium ${
                      logisticsTplFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {logisticsTplFeedback.text}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {PRESET_PRE_ID_LOGISTICS.map((preset) => {
                  const active = preIdLogistics.some((g) => g.id === preset.id)
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => togglePresetLogistics(preset)}
                      className={`rounded-lg border px-3 py-1.5 text-[13px] font-medium transition cursor-pointer ${
                        active
                          ? 'border-emerald-500/40 bg-emerald-500/[0.12] text-emerald-300'
                          : 'border-slate-800 bg-[#0b1220] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {preset.label}
                    </button>
                  )
                })}
              </div>

              {preIdLogistics.length < 4 && (
                <div className="flex gap-2.5">
                  <input
                    type="text"
                    value={customLogisticsText}
                    onChange={(e) => setCustomLogisticsText(e.target.value)}
                    maxLength={140}
                    placeholder="Add custom requirement (max 140 chars)..."
                    className="flex-1 rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomLogistics}
                    className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              )}

              {preIdLogistics.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#0b1220] divide-y divide-slate-800/80 overflow-hidden mt-2">
                  {preIdLogistics.map((gate) => (
                    <div
                      key={gate.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <span className="text-[15px] text-slate-200">{gate.label}</span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleLogisticsMode(gate.id)}
                          className={`rounded-full px-3 py-1 text-[13px] font-medium cursor-pointer ${
                            gate.mode === 'hard_stop'
                              ? 'bg-rose-500/[0.12] text-rose-300'
                              : 'bg-amber-500/[0.12] text-amber-300'
                          }`}
                        >
                          {gate.mode === 'hard_stop' ? 'Hard Stop Before ID Check' : 'Advisory Flag'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPreIdLogistics((prev) => prev.filter((item) => item.id !== gate.id))
                          }
                          className="text-[13px] font-semibold text-slate-400 hover:text-rose-300 cursor-pointer"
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
                className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-300 transition cursor-pointer"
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
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#0b1220]/70 transition cursor-pointer"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span className="h-7 w-7 rounded-lg bg-slate-800/80 text-slate-300 font-mono tabular-nums text-[13px] font-bold flex items-center justify-center shrink-0">
              4
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white">
                Optional Advanced Details
              </p>
              <p className="text-[13px] text-slate-400 truncate mt-0.5">{advancedSummary}</p>
            </div>
          </div>
          <span
            data-accordion-label="advanced"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold shrink-0 transition ${
              openSection === 'advanced'
                ? 'bg-emerald-500/[0.12] text-emerald-300'
                : 'border border-slate-800 bg-[#0b1220] text-slate-300'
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
          <div className="px-4 pb-5 pt-4 border-t border-slate-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Experience Level
                </label>
                <select
                  name="experience_level"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="Entry / Junior (0–2 yrs)">Entry / Junior (0–2 yrs)</option>
                  <option value="Mid-Level (3–5 yrs)">Mid-Level (3–5 yrs)</option>
                  <option value="Senior (5–8 yrs)">Senior (5–8 yrs)</option>
                  <option value="Lead / Staff (8+ yrs)">Lead / Staff (8+ yrs)</option>
                  <option value="Director / Executive (10+ yrs)">Director / Executive (10+ yrs)</option>
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Employment Type
                </label>
                <select
                  name="employment_type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="Full-Time (W-2)">Full-Time (W-2)</option>
                  <option value="Contract-to-Hire">Contract-to-Hire</option>
                  <option value="Contract (1099 / Corp-to-Corp)">Contract (1099 / Corp-to-Corp)</option>
                  <option value="Part-Time">Part-Time</option>
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Industry
                </label>
                <select
                  name="industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                >
                  {STANDARD_INDUSTRY_VERTICALS.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Education
                </label>
                <select
                  name="education_req"
                  value={educationReq}
                  onChange={(e) => setEducationReq(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                >
                  {JOB_EDUCATION_REQUIREMENTS.map((ed) => (
                    <option key={ed} value={ed}>
                      {ed}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Openings Count
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={openingsCount}
                  onChange={(e) => setOpeningsCount(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] font-mono tabular-nums text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Hiring Timeline
                </label>
                <input
                  type="text"
                  value={hiringTimeline}
                  onChange={(e) => setHiringTimeline(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Certifications (Optional)
                </label>
                <input
                  type="text"
                  value={requiredCertifications}
                  onChange={(e) => setRequiredCertifications(e.target.value)}
                  placeholder="e.g., AWS Solutions Architect, CPA"
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Comp Perks
                </label>
                <input
                  type="text"
                  value={compPerks}
                  onChange={(e) => setCompPerks(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Work Authorization
                </label>
                <input
                  type="text"
                  value={workAuth}
                  onChange={(e) => setWorkAuth(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-3 border-t border-slate-800">
              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Post-Verify Redirect URL (HTTPS)
                </label>
                <input
                  type="url"
                  name="post_verify_redirect_url"
                  value={postVerifyRedirectUrl}
                  onChange={(e) => setPostVerifyRedirectUrl(e.target.value)}
                  placeholder="https://calendly.com/..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Dossier Notification Email
                </label>
                <input
                  type="email"
                  name="dossier_notify_email"
                  value={dossierNotifyEmail}
                  onChange={(e) => setDossierNotifyEmail(e.target.value)}
                  placeholder="hiring@company.com"
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-400 mb-1.5">
                  Dossier Webhook URL (HTTPS)
                </label>
                <input
                  type="url"
                  name="dossier_webhook_url"
                  value={dossierWebhookUrl}
                  onChange={(e) => setDossierWebhookUrl(e.target.value)}
                  placeholder="https://hooks.company.com/..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mirrorToDirectory}
                onChange={(e) => setMirrorToDirectory(e.target.checked)}
                className="rounded border-slate-600 bg-[#0b1220] text-emerald-500"
              />
              Mirror to Verified Ecosystem Directory
            </label>
          </div>
        )}
      </div>

      {errorMsg && (
        <ContextualAlert
          type="error"
          text={errorMsg}
          variant="tinted"
          data-alert-scope="role-builder-submit"
        />
      )}

      {/* Sticky Bottom Action Footer (Cleared for bottom-right Secure Chat launcher) */}
      <div className="sticky bottom-0 z-20 -mx-5 sm:-mx-6 px-5 sm:px-6 lg:pr-44 py-3.5 bg-[#0b1220]/95 backdrop-blur border-t border-slate-800 rounded-b-xl flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-slate-400">
          {skills.length >= 3 && title.trim()
            ? '✓ Ready to publish'
            : 'Complete Role Title & 3+ skills in Section 1'}
        </span>
        <div className="flex items-center gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-5 py-2 text-sm font-semibold text-white transition cursor-pointer"
          >
            {submitting
              ? 'Saving...'
              : mode === 'edit'
              ? initialData?.isPracticeDraft
                ? 'Save Draft Updates'
                : 'Save Role Updates'
              : isPracticeMode
              ? 'Save Role Draft'
              : 'Publish Role & Generate Apply Link'}
          </button>
        </div>
      </div>
    </form>
  )
}
