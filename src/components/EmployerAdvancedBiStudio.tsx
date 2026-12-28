'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ATS_PIPELINE_STAGES, formatRoleReqCode } from '@/lib/employer-ats'
import {
  BiChartVisualizationType,
  SavedBiBoardWidget,
  formatChannelTagLabel,
  formatIntakeModeLabel,
  normalizeChannelTag,
} from '@/lib/ats-channel-attribution'
import {
  buildBiChartSvgString,
  downloadSvgAsPng,
  openExecutivePdfReport,
} from '@/lib/bi-chart-svg'
import type {
  ReportingInterviewEventRecord,
  ReportingPipelineRecord,
  ReportingRoleEconomicsRecord,
} from '@/components/EmployerReportingStudioClient'

type BiDatasetKey = 'applications' | 'roles' | 'interviews'
type BiViewMode = 'chart' | 'pivot' | 'raw'
type BiOperator = 'is' | 'is_not' | 'gte' | 'lte' | 'contains'

interface BiFilterRule {
  id: string
  field: string
  operator: BiOperator
  value: string
}

interface BiFieldMeta {
  key: string
  label: string
  type: 'select' | 'number' | 'text' | 'boolean' | 'window'
  options?: Array<{ value: string; label: string }>
}

const WINDOW_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
]

function sanitizeCsv(val: string | number | null | undefined): string {
  const str = String(val ?? '')
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return `"${safe.replace(/"/g, '""')}"`
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const lines = [
    headers.map(sanitizeCsv).join(','),
    ...rows.map((r) => r.map(sanitizeCsv).join(',')),
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function formatMonthBucket(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Unknown'
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

function formatShortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function withinDays(iso: string, daysStr: string): boolean {
  if (!daysStr || daysStr === 'all') return true
  const days = Number(daysStr)
  if (!Number.isFinite(days) || days <= 0) return true
  const ms = new Date(iso).getTime()
  if (Number.isNaN(ms)) return false
  return ms >= Date.now() - days * 86400000
}

const CHART_TYPE_OPTIONS: Array<{ id: BiChartVisualizationType; label: string }> = [
  { id: 'bar', label: 'Horizontal Bar' },
  { id: 'column', label: 'Vertical Column' },
  { id: 'donut', label: 'Donut Share' },
  { id: 'line', label: 'Trend Line' },
  { id: 'kpi', label: 'KPI Tiles' },
]

export default function EmployerAdvancedBiStudio({
  companyName = 'Your Company',
  applications,
  roleEconomics,
  interviewEvents,
  interviewerOptions,
  savedBiBoard = [],
  savingBoard = false,
  onPinBiWidget,
  onRemoveBiWidget,
  onDrillDownRecords,
}: {
  companyName?: string
  applications: ReportingPipelineRecord[]
  roleEconomics: ReportingRoleEconomicsRecord[]
  interviewEvents: ReportingInterviewEventRecord[]
  interviewerOptions: string[]
  savedBiBoard?: SavedBiBoardWidget[]
  savingBoard?: boolean
  onPinBiWidget?: (widget: SavedBiBoardWidget) => Promise<void>
  onRemoveBiWidget?: (widgetId: string) => Promise<void>
  onDrillDownRecords: (title: string, subtitle: string, records: ReportingPipelineRecord[]) => void
}) {
  const [dataset, setDataset] = useState<BiDatasetKey>('applications')
  const [filters, setFilters] = useState<BiFilterRule[]>([])
  const [groupBy, setGroupBy] = useState<string>('role')
  const [metric, setMetric] = useState<string>('count')
  const [chartType, setChartType] = useState<BiChartVisualizationType>('bar')
  const [viewMode, setViewMode] = useState<BiViewMode>('chart')
  const [activePresetLabel, setActivePresetLabel] = useState<string | null>(null)
  const [pinTitleDraft, setPinTitleDraft] = useState('')
  const [copiedShareLink, setCopiedShareLink] = useState(false)

  // Hydrate shared BI query link (?bi=...) on mount
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const params = new URLSearchParams(window.location.search)
      const encoded = params.get('bi')
      if (!encoded) return
      const decoded = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')))
      if (decoded?.dataset === 'applications' || decoded?.dataset === 'roles' || decoded?.dataset === 'interviews') {
        setDataset(decoded.dataset)
      }
      if (typeof decoded?.groupBy === 'string') setGroupBy(decoded.groupBy)
      if (typeof decoded?.metric === 'string') setMetric(decoded.metric)
      if (['bar', 'column', 'donut', 'line', 'kpi'].includes(decoded?.chartType)) {
        setChartType(decoded.chartType)
      }
      if (Array.isArray(decoded?.filters)) setFilters(decoded.filters)
      setActivePresetLabel('Shared Team Link')
    } catch {
      // Ignore malformed query state
    }
  }, [])

  // Dynamic field schemas per dataset
  const datasetFields = useMemo<Record<BiDatasetKey, BiFieldMeta[]>>(() => {
    const channelOpts = Array.from(
      new Set(applications.map((a) => normalizeChannelTag(a.channelSource)))
    ).map((ch) => ({ value: ch, label: formatChannelTagLabel(ch) }))
    const roleOpts = roleEconomics.map((r) => ({
      value: r.jobId,
      label: `${r.reqCode} · ${r.title}`,
    }))
    const ivOpts = interviewerOptions.map((n) => ({ value: n, label: n }))

    return {
      applications: [
        { key: 'window', label: 'Applied Within', type: 'window', options: WINDOW_OPTIONS },
        {
          key: 'stage',
          label: 'Pipeline Stage',
          type: 'select',
          options: ATS_PIPELINE_STAGES.map((s) => ({ value: s.id, label: s.label })),
        },
        { key: 'matchScore', label: 'TrueFit™ Score (%)', type: 'number' },
        { key: 'role', label: 'Role (REQ-ID)', type: 'select', options: roleOpts },
        {
          key: 'roleStatus',
          label: 'Role Status',
          type: 'select',
          options: [
            { value: 'active', label: 'Active' },
            { value: 'closed', label: 'Closed' },
          ],
        },
        { key: 'channel', label: 'Channel Source', type: 'select', options: channelOpts },
        {
          key: 'intakeMode',
          label: 'Intake Mode',
          type: 'select',
          options: [
            { value: 'sponsored_id_check', label: 'Sponsored ID Check' },
            { value: 'verified_fast_pass', label: 'Verified Fast Pass' },
            { value: 'on_file_fast_track', label: 'On-File Fast-Track' },
            { value: 'ecosystem_search_invite', label: 'Ecosystem Search Invite' },
          ],
        },
        { key: 'interviewer', label: 'Interviewer', type: 'select', options: ivOpts },
        { key: 'search', label: 'Professional / Role / REQ-ID', type: 'text' },
      ],
      roles: [
        { key: 'window', label: 'Role Created Within', type: 'window', options: WINDOW_OPTIONS },
        {
          key: 'requiredTopUp',
          label: 'Required ID-Check Top-Up (>25)',
          type: 'boolean',
          options: [
            { value: 'yes', label: 'Yes (Top-Up Required)' },
            { value: 'no', label: 'No (Within Base 25)' },
          ],
        },
        {
          key: 'hiredWithinBase25',
          label: 'Hired Within Base 25 Checks',
          type: 'boolean',
          options: [
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ],
        },
        {
          key: 'isActive',
          label: 'Role Status',
          type: 'select',
          options: [
            { value: 'active', label: 'Active' },
            { value: 'closed', label: 'Closed' },
          ],
        },
        { key: 'checksUsed', label: 'ID Checks Used', type: 'number' },
        { key: 'hiresCount', label: 'Hires Made', type: 'number' },
        { key: 'search', label: 'REQ-ID or Role Title', type: 'text' },
      ],
      interviews: [
        { key: 'window', label: 'Event Within', type: 'window', options: WINDOW_OPTIONS },
        { key: 'interviewer', label: 'Interviewer', type: 'select', options: ivOpts },
        {
          key: 'eventType',
          label: 'Event Type',
          type: 'select',
          options: [
            { value: 'scorecard_completed', label: 'Scorecard Completed' },
            { value: 'interview_scheduled', label: 'Interview Scheduled' },
          ],
        },
        {
          key: 'recommendation',
          label: 'Outcome / Recommendation',
          type: 'select',
          options: [
            { value: 'advance', label: 'Advance' },
            { value: 'pass', label: 'Pass' },
            { value: 'scheduled', label: 'Scheduled' },
          ],
        },
        { key: 'scoreAvg', label: 'Scorecard Rating (1–5)', type: 'number' },
        { key: 'role', label: 'Role (REQ-ID)', type: 'select', options: roleOpts },
      ],
    }
  }, [applications, roleEconomics, interviewerOptions])

  const groupByOptions: Record<BiDatasetKey, Array<{ value: string; label: string }>> = {
    applications: [
      { value: 'role', label: 'Role (REQ-ID)' },
      { value: 'channel', label: 'Channel Source' },
      { value: 'stage', label: 'Pipeline Stage' },
      { value: 'intakeMode', label: 'Intake Mode' },
      { value: 'interviewer', label: 'Interviewer' },
      { value: 'month', label: 'Applied Month' },
      { value: 'roleStatus', label: 'Role Status (Active / Closed)' },
    ],
    roles: [
      { value: 'topUpBucket', label: 'ID-Check Tier (Base 25 vs Top-Up)' },
      { value: 'status', label: 'Role Status (Active / Closed)' },
      { value: 'role', label: 'Individual Role (REQ-ID)' },
      { value: 'month', label: 'Role Created Month' },
    ],
    interviews: [
      { value: 'interviewer', label: 'Interviewer' },
      { value: 'role', label: 'Role (REQ-ID)' },
      { value: 'eventType', label: 'Event Type' },
      { value: 'recommendation', label: 'Recommendation' },
      { value: 'month', label: 'Month' },
    ],
  }

  const metricOptions: Record<BiDatasetKey, Array<{ value: string; label: string; suffix?: string }>> = {
    applications: [
      { value: 'count', label: 'Verified Applications' },
      { value: 'avgTrueFit', label: 'Avg TrueFit™ Score', suffix: '%' },
      { value: 'hires', label: 'Hires' },
      { value: 'interviews', label: 'Reached Interviewing' },
      { value: 'avgScorecard', label: 'Avg Scorecard Rating', suffix: '/5' },
    ],
    roles: [
      { value: 'count', label: 'Number of Roles' },
      { value: 'checksUsed', label: 'Total ID Checks Used' },
      { value: 'topUpChecks', label: 'Top-Up Pack Checks Assigned' },
      { value: 'applications', label: 'Verified Applications' },
      { value: 'hires', label: 'Total Hires' },
      { value: 'blockedNoise', label: 'Front-Gate Blocked Noise' },
    ],
    interviews: [
      { value: 'count', label: 'Total Interview Events' },
      { value: 'scorecards', label: 'Scorecards Completed' },
      { value: 'avgScore', label: 'Avg Scorecard Rating', suffix: '/5' },
      { value: 'advances', label: 'Advance Recommendations' },
    ],
  }

  const switchDataset = (next: BiDatasetKey) => {
    setDataset(next)
    setFilters([])
    setActivePresetLabel(null)
    if (next === 'applications') {
      setGroupBy('role')
      setMetric('count')
    } else if (next === 'roles') {
      setGroupBy('topUpBucket')
      setMetric('count')
    } else {
      setGroupBy('interviewer')
      setMetric('count')
    }
  }

  // 1-Click Enterprise Presets directly matching real executive workflows
  const applyPreset = (presetId: 'interviews_90d' | 'topup_vs_base25' | 'high_fit_channels' | 'raw_explorer') => {
    if (presetId === 'interviews_90d') {
      setDataset('interviews')
      setFilters([{ id: 'p1', field: 'window', operator: 'is', value: '90' }])
      setGroupBy('interviewer')
      setMetric('count')
      setViewMode('pivot')
      setActivePresetLabel('90-Day Interviews by Interviewer')
    } else if (presetId === 'topup_vs_base25') {
      setDataset('roles')
      setFilters([{ id: 'p2', field: 'window', operator: 'is', value: '365' }])
      setGroupBy('topUpBucket')
      setMetric('count')
      setChartType('donut')
      setViewMode('chart')
      setActivePresetLabel('12-Month Roles: Base 25 vs. Top-Up Required')
    } else if (presetId === 'high_fit_channels') {
      setDataset('applications')
      setFilters([{ id: 'p3', field: 'matchScore', operator: 'gte', value: '80' }])
      setGroupBy('channel')
      setMetric('count')
      setChartType('column')
      setViewMode('chart')
      setActivePresetLabel('80%+ High-Alignment Pipeline by Channel')
    } else {
      setDataset('applications')
      setFilters([])
      setGroupBy('role')
      setMetric('count')
      setViewMode('raw')
      setActivePresetLabel('All Verified Records (Raw Explorer)')
    }
  }

  const addFilterRule = () => {
    const firstField = datasetFields[dataset][0]
    const defaultOp: BiOperator =
      firstField.type === 'number' ? 'gte' : firstField.type === 'text' ? 'contains' : 'is'
    const defaultVal =
      firstField.options && firstField.options.length > 0
        ? firstField.options[0].value
        : firstField.type === 'number'
        ? '80'
        : ''
    setFilters((prev) => [
      ...prev,
      {
        id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        field: firstField.key,
        operator: defaultOp,
        value: defaultVal,
      },
    ])
    setActivePresetLabel(null)
  }

  const updateFilterRule = (id: string, patch: Partial<BiFilterRule>) => {
    setFilters((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f
        const next = { ...f, ...patch }
        if (patch.field && patch.field !== f.field) {
          const meta = datasetFields[dataset].find((m) => m.key === patch.field)
          next.operator =
            meta?.type === 'number' ? 'gte' : meta?.type === 'text' ? 'contains' : 'is'
          next.value =
            meta?.options && meta.options.length > 0
              ? meta.options[0].value
              : meta?.type === 'number'
              ? '80'
              : ''
        }
        return next
      })
    )
    setActivePresetLabel(null)
  }

  const removeFilterRule = (id: string) => {
    setFilters((prev) => prev.filter((f) => f.id !== id))
    setActivePresetLabel(null)
  }

  // Evaluate filters for active dataset
  const filteredApps = useMemo(() => {
    if (dataset !== 'applications') return []
    return applications.filter((r) => {
      for (const f of filters) {
        if (!f.value) continue
        if (f.field === 'window' && !withinDays(r.createdAtIso, f.value)) return false
        if (f.field === 'stage') {
          const match = r.stage === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'matchScore') {
          const num = Number(f.value)
          if (Number.isFinite(num)) {
            if (f.operator === 'gte' && r.matchScore < num) return false
            if (f.operator === 'lte' && r.matchScore > num) return false
            if (f.operator === 'is' && r.matchScore !== num) return false
          }
        }
        if (f.field === 'role') {
          const match = r.jobId === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'roleStatus') {
          const st = r.jobIsActive === false ? 'closed' : 'active'
          const match = st === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'channel') {
          const match = normalizeChannelTag(r.channelSource) === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'intakeMode') {
          const match = r.intakeMode === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'interviewer') {
          const match = r.interviewerNames.some((n) => n.toLowerCase() === f.value.toLowerCase())
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'search') {
          const hay = `${r.professionalName || ''} ${r.referenceId || ''} ${r.roleReqCode || formatRoleReqCode(r.jobId)} ${r.jobTitle}`.toLowerCase()
          if (!hay.includes(f.value.toLowerCase())) return false
        }
      }
      return true
    })
  }, [dataset, applications, filters])

  const filteredRoles = useMemo(() => {
    if (dataset !== 'roles') return []
    return roleEconomics.filter((r) => {
      for (const f of filters) {
        if (!f.value) continue
        if (f.field === 'window' && !withinDays(r.createdAtIso, f.value)) return false
        if (f.field === 'requiredTopUp') {
          const want = f.value === 'yes'
          if (r.requiredTopUp !== want) return false
        }
        if (f.field === 'hiredWithinBase25') {
          const want = f.value === 'yes'
          if (r.hiredWithinBase25 !== want) return false
        }
        if (f.field === 'isActive') {
          const st = r.isActive ? 'active' : 'closed'
          if (f.operator === 'is' ? st !== f.value : st === f.value) return false
        }
        if (f.field === 'checksUsed') {
          const num = Number(f.value)
          if (Number.isFinite(num)) {
            if (f.operator === 'gte' && r.checksUsed < num) return false
            if (f.operator === 'lte' && r.checksUsed > num) return false
            if (f.operator === 'is' && r.checksUsed !== num) return false
          }
        }
        if (f.field === 'hiresCount') {
          const num = Number(f.value)
          if (Number.isFinite(num)) {
            if (f.operator === 'gte' && r.hiresCount < num) return false
            if (f.operator === 'lte' && r.hiresCount > num) return false
            if (f.operator === 'is' && r.hiresCount !== num) return false
          }
        }
        if (f.field === 'search') {
          const hay = `${r.reqCode} ${r.title}`.toLowerCase()
          if (!hay.includes(f.value.toLowerCase())) return false
        }
      }
      return true
    })
  }, [dataset, roleEconomics, filters])

  const filteredInterviews = useMemo(() => {
    if (dataset !== 'interviews') return []
    return interviewEvents.filter((ev) => {
      for (const f of filters) {
        if (!f.value) continue
        if (f.field === 'window' && !withinDays(ev.eventAtIso, f.value)) return false
        if (f.field === 'interviewer') {
          const match = ev.interviewerName.toLowerCase() === f.value.toLowerCase()
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'eventType') {
          const match = ev.eventType === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'recommendation') {
          const match = ev.recommendation === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
        if (f.field === 'scoreAvg') {
          const num = Number(f.value)
          if (Number.isFinite(num)) {
            if (ev.scoreAvg == null) return false
            if (f.operator === 'gte' && ev.scoreAvg < num) return false
            if (f.operator === 'lte' && ev.scoreAvg > num) return false
            if (f.operator === 'is' && ev.scoreAvg !== num) return false
          }
        }
        if (f.field === 'role') {
          const match = ev.jobId === f.value
          if (f.operator === 'is' ? !match : match) return false
        }
      }
      return true
    })
  }, [dataset, interviewEvents, filters])

  // Aggregate Pivot Rows for Chart & Pivot Table
  const pivotRows = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string
        label: string
        count: number
        value: number
        sumA: number
        cntA: number
        secondaryA: number
        secondaryB: number
        drillRecords: ReportingPipelineRecord[]
      }
    >()

    const touch = (key: string, label: string) => {
      const existing = map.get(key)
      if (existing) return existing
      const created = {
        key,
        label,
        count: 0,
        value: 0,
        sumA: 0,
        cntA: 0,
        secondaryA: 0,
        secondaryB: 0,
        drillRecords: [],
      }
      map.set(key, created)
      return created
    }

    if (dataset === 'applications') {
      for (const r of filteredApps) {
        const groups: Array<{ k: string; l: string }> =
          groupBy === 'role'
            ? [{ k: r.jobId, l: `${r.roleReqCode || formatRoleReqCode(r.jobId)} · ${r.jobTitle}` }]
            : groupBy === 'channel'
            ? [{ k: normalizeChannelTag(r.channelSource), l: formatChannelTagLabel(r.channelSource) }]
            : groupBy === 'stage'
            ? [{ k: r.stage, l: ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)?.label || r.stage }]
            : groupBy === 'intakeMode'
            ? [{ k: r.intakeMode, l: formatIntakeModeLabel(r.intakeMode) }]
            : groupBy === 'interviewer'
            ? r.interviewerNames.length > 0
              ? r.interviewerNames.map((n) => ({ k: n.toLowerCase(), l: n }))
              : [{ k: 'unassigned', l: 'Unassigned' }]
            : groupBy === 'month'
            ? [{ k: formatMonthBucket(r.createdAtIso), l: formatMonthBucket(r.createdAtIso) }]
            : [{ k: r.jobIsActive === false ? 'closed' : 'active', l: r.jobIsActive === false ? 'Closed Roles' : 'Active Roles' }]

        for (const g of groups) {
          const b = touch(g.k, g.l)
          b.count += 1
          b.drillRecords.push(r)
          if (r.stage === 'hired') b.secondaryA += 1
          if (r.stage === 'interviewing' || r.stage === 'offer' || r.stage === 'hired' || r.interviewingAtIso) {
            b.secondaryB += 1
          }
          if (metric === 'avgTrueFit') {
            b.sumA += r.matchScore
            b.cntA += 1
          } else if (metric === 'avgScorecard' && r.scorecardAvg != null) {
            b.sumA += r.scorecardAvg
            b.cntA += 1
          }
        }
      }
      for (const b of map.values()) {
        if (metric === 'count') b.value = b.count
        else if (metric === 'hires') b.value = b.secondaryA
        else if (metric === 'interviews') b.value = b.secondaryB
        else if (metric === 'avgTrueFit') b.value = b.cntA > 0 ? Math.round(b.sumA / b.cntA) : 0
        else if (metric === 'avgScorecard') b.value = b.cntA > 0 ? Math.round((b.sumA / b.cntA) * 10) / 10 : 0
      }
    } else if (dataset === 'roles') {
      for (const r of filteredRoles) {
        const g =
          groupBy === 'topUpBucket'
            ? r.requiredTopUp
              ? { k: 'top_up', l: 'Required ID-Check Top-Up (>25 / Pack)' }
              : { k: 'base_25', l: 'Within Base 25 Checks (No Top-Up)' }
            : groupBy === 'status'
            ? r.isActive
              ? { k: 'active', l: 'Active Roles' }
              : { k: 'closed', l: 'Closed Roles' }
            : groupBy === 'month'
            ? { k: formatMonthBucket(r.createdAtIso), l: formatMonthBucket(r.createdAtIso) }
            : { k: r.jobId, l: `${r.reqCode} · ${r.title}` }

        const b = touch(g.k, g.l)
        b.count += 1
        b.secondaryA += r.checksUsed
        b.secondaryB += r.hiresCount
        const matchingApps = applications.filter((a) => a.jobId === r.jobId)
        b.drillRecords.push(...matchingApps)
        if (metric === 'count') b.value += 1
        else if (metric === 'checksUsed') b.value += r.checksUsed
        else if (metric === 'topUpChecks') b.value += r.assignedPackChecks
        else if (metric === 'applications') b.value += r.applicationsCount
        else if (metric === 'hires') b.value += r.hiresCount
        else if (metric === 'blockedNoise') b.value += r.blockedNoiseCount
      }
    } else {
      for (const ev of filteredInterviews) {
        const g =
          groupBy === 'interviewer'
            ? { k: ev.interviewerName.toLowerCase(), l: ev.interviewerName }
            : groupBy === 'role'
            ? { k: ev.jobId, l: `${ev.roleReqCode} · ${ev.jobTitle}` }
            : groupBy === 'eventType'
            ? {
                k: ev.eventType,
                l: ev.eventType === 'scorecard_completed' ? 'Scorecard Completed' : 'Interview Scheduled',
              }
            : groupBy === 'recommendation'
            ? {
                k: ev.recommendation,
                l:
                  ev.recommendation === 'advance'
                    ? 'Advance'
                    : ev.recommendation === 'pass'
                    ? 'Pass'
                    : 'Scheduled',
              }
            : { k: formatMonthBucket(ev.eventAtIso), l: formatMonthBucket(ev.eventAtIso) }

        const b = touch(g.k, g.l)
        b.count += 1
        if (ev.eventType === 'scorecard_completed') b.secondaryA += 1
        if (ev.recommendation === 'advance') b.secondaryB += 1
        if (ev.scoreAvg != null) {
          b.sumA += ev.scoreAvg
          b.cntA += 1
        }
        const matchedApp = applications.find((a) => a.id === ev.applicationId)
        if (matchedApp && !b.drillRecords.some((x) => x.id === matchedApp.id)) {
          b.drillRecords.push(matchedApp)
        }
      }
      for (const b of map.values()) {
        if (metric === 'count') b.value = b.count
        else if (metric === 'scorecards') b.value = b.secondaryA
        else if (metric === 'advances') b.value = b.secondaryB
        else if (metric === 'avgScore') b.value = b.cntA > 0 ? Math.round((b.sumA / b.cntA) * 10) / 10 : 0
      }
    }

    return Array.from(map.values()).sort((a, b) => b.value - a.value || b.count - a.count)
  }, [dataset, filteredApps, filteredRoles, filteredInterviews, groupBy, metric, applications])

  const activeMetricDef = metricOptions[dataset].find((m) => m.value === metric) || metricOptions[dataset][0]
  const activeGroupDef = groupByOptions[dataset].find((g) => g.value === groupBy) || groupByOptions[dataset][0]
  const totalMatchingRows =
    dataset === 'applications'
      ? filteredApps.length
      : dataset === 'roles'
      ? filteredRoles.length
      : filteredInterviews.length
  const maxPivotVal = Math.max(1, ...pivotRows.map((r) => r.value))

  // Compute live chart data for any pinned Shared Team Board widget
  const computeWidgetData = (w: SavedBiBoardWidget) => {
    const mDef = metricOptions[w.dataset].find((m) => m.value === w.metric) || metricOptions[w.dataset][0]
    const gDef = groupByOptions[w.dataset].find((g) => g.value === w.groupBy) || groupByOptions[w.dataset][0]
    const buckets = new Map<string, { label: string; value: number; count: number; sumA: number; cntA: number }>()
    const touch = (k: string, l: string) => {
      const ex = buckets.get(k)
      if (ex) return ex
      const n = { label: l, value: 0, count: 0, sumA: 0, cntA: 0 }
      buckets.set(k, n)
      return n
    }

    if (w.dataset === 'roles') {
      const fRoles = roleEconomics.filter((r) => {
        for (const f of w.filters || []) {
          if (!f.value) continue
          if (f.field === 'window' && !withinDays(r.createdAtIso, f.value)) return false
          if (f.field === 'requiredTopUp' && r.requiredTopUp !== (f.value === 'yes')) return false
          if (f.field === 'hiredWithinBase25' && r.hiredWithinBase25 !== (f.value === 'yes')) return false
          if (f.field === 'isActive' && (r.isActive ? 'active' : 'closed') !== f.value) return false
        }
        return true
      })
      for (const r of fRoles) {
        const g =
          w.groupBy === 'topUpBucket'
            ? r.requiredTopUp
              ? { k: 'top_up', l: 'Top-Up Required' }
              : { k: 'base_25', l: 'Within Base 25' }
            : w.groupBy === 'status'
            ? r.isActive
              ? { k: 'active', l: 'Active Roles' }
              : { k: 'closed', l: 'Closed Roles' }
            : w.groupBy === 'month'
            ? { k: formatMonthBucket(r.createdAtIso), l: formatMonthBucket(r.createdAtIso) }
            : { k: r.jobId, l: `${r.reqCode} · ${r.title}` }
        const b = touch(g.k, g.l)
        b.count += 1
        if (w.metric === 'count') b.value += 1
        else if (w.metric === 'checksUsed') b.value += r.checksUsed
        else if (w.metric === 'topUpChecks') b.value += r.assignedPackChecks
        else if (w.metric === 'applications') b.value += r.applicationsCount
        else if (w.metric === 'hires') b.value += r.hiresCount
        else if (w.metric === 'blockedNoise') b.value += r.blockedNoiseCount
      }
    } else if (w.dataset === 'interviews') {
      const fEvs = interviewEvents.filter((ev) => {
        for (const f of w.filters || []) {
          if (!f.value) continue
          if (f.field === 'window' && !withinDays(ev.eventAtIso, f.value)) return false
          if (f.field === 'interviewer' && ev.interviewerName.toLowerCase() !== f.value.toLowerCase()) return false
        }
        return true
      })
      for (const ev of fEvs) {
        const g =
          w.groupBy === 'interviewer'
            ? { k: ev.interviewerName.toLowerCase(), l: ev.interviewerName }
            : w.groupBy === 'role'
            ? { k: ev.jobId, l: `${ev.roleReqCode} · ${ev.jobTitle}` }
            : { k: formatMonthBucket(ev.eventAtIso), l: formatMonthBucket(ev.eventAtIso) }
        const b = touch(g.k, g.l)
        b.count += 1
        if (w.metric === 'count') b.value += 1
        else if (w.metric === 'scorecards' && ev.eventType === 'scorecard_completed') b.value += 1
        else if (w.metric === 'advances' && ev.recommendation === 'advance') b.value += 1
        else if (w.metric === 'avgScore' && ev.scoreAvg != null) {
          b.sumA += ev.scoreAvg
          b.cntA += 1
        }
      }
      if (w.metric === 'avgScore') {
        for (const b of buckets.values()) b.value = b.cntA > 0 ? Math.round((b.sumA / b.cntA) * 10) / 10 : 0
      }
    } else {
      const fApps = applications.filter((r) => {
        for (const f of w.filters || []) {
          if (!f.value) continue
          if (f.field === 'window' && !withinDays(r.createdAtIso, f.value)) return false
          if (f.field === 'stage' && r.stage !== f.value) return false
          if (f.field === 'matchScore' && Number.isFinite(Number(f.value))) {
            if (f.operator === 'gte' && r.matchScore < Number(f.value)) return false
            if (f.operator === 'lte' && r.matchScore > Number(f.value)) return false
          }
        }
        return true
      })
      for (const r of fApps) {
        const g =
          w.groupBy === 'channel'
            ? { k: normalizeChannelTag(r.channelSource), l: formatChannelTagLabel(r.channelSource) }
            : w.groupBy === 'stage'
            ? { k: r.stage, l: ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)?.label || r.stage }
            : w.groupBy === 'month'
            ? { k: formatMonthBucket(r.createdAtIso), l: formatMonthBucket(r.createdAtIso) }
            : { k: r.jobId, l: `${r.roleReqCode || formatRoleReqCode(r.jobId)} · ${r.jobTitle}` }
        const b = touch(g.k, g.l)
        b.count += 1
        if (w.metric === 'count') b.value += 1
        else if (w.metric === 'hires' && r.stage === 'hired') b.value += 1
        else if (w.metric === 'avgTrueFit') {
          b.sumA += r.matchScore
          b.cntA += 1
        }
      }
      if (w.metric === 'avgTrueFit') {
        for (const b of buckets.values()) b.value = b.cntA > 0 ? Math.round(b.sumA / b.cntA) : 0
      }
    }

    const data = Array.from(buckets.values())
      .map((b) => ({ label: b.label, value: b.value, count: b.count }))
      .sort((a, b) => b.value - a.value)
    return { data, metricLabel: mDef.label, groupLabel: gDef.label, suffix: mDef.suffix || '' }
  }

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return
    try {
      const payload = { dataset, groupBy, metric, chartType, filters }
      const encoded = btoa(JSON.stringify(payload))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
      const url = `${window.location.origin}/dashboard/employer/reporting?tab=advanced&bi=${encoded}`
      await navigator.clipboard.writeText(url)
      setCopiedShareLink(true)
      setTimeout(() => setCopiedShareLink(false), 2500)
    } catch {}
  }

  const handlePinCurrentChart = async () => {
    if (!onPinBiWidget) return
    const title = pinTitleDraft.trim() || `${activeMetricDef.label} by ${activeGroupDef.label}`
    await onPinBiWidget({
      id: `bi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.slice(0, 80),
      dataset,
      groupBy,
      metric,
      chartType,
      filters,
      createdAtIso: new Date().toISOString(),
    })
    setPinTitleDraft('')
  }

  const handleExportActivePdf = () => {
    openExecutivePdfReport({
      companyName,
      reportTitle: pinTitleDraft.trim() || `${activeMetricDef.label} by ${activeGroupDef.label}`,
      subtitle: `${dataset === 'roles' ? 'Roles & ID-Check Economics' : dataset === 'interviews' ? 'Interviews & Scorecards' : 'Applications & Pipeline'} · ${totalMatchingRows} matching records`,
      sections: [
        {
          title: `${activeMetricDef.label} by ${activeGroupDef.label}`,
          subtitle: filters.length > 0 ? `${filters.length} active filter rule(s) applied` : 'All matching records',
          chartType,
          metricLabel: activeMetricDef.label,
          groupLabel: activeGroupDef.label,
          suffix: activeMetricDef.suffix || '',
          data: pivotRows.map((r) => ({ label: r.label, value: r.value, count: r.count })),
        },
      ],
    })
  }

  const handleExportFullBoardPdf = () => {
    if (savedBiBoard.length === 0) return
    openExecutivePdfReport({
      companyName,
      reportTitle: 'Executive Hiring & ATS Analytics Board',
      subtitle: `${savedBiBoard.length} shared team visualizations`,
      sections: savedBiBoard.map((w) => {
        const res = computeWidgetData(w)
        return {
          title: w.title,
          subtitle: `${res.metricLabel} by ${res.groupLabel}`,
          chartType: w.chartType,
          metricLabel: res.metricLabel,
          groupLabel: res.groupLabel,
          suffix: res.suffix,
          data: res.data,
        }
      }),
    })
  }

  const handleDownloadActivePng = () => {
    const svg = buildBiChartSvgString({
      chartType: chartType === 'kpi' ? 'bar' : chartType,
      data: pivotRows.map((r) => ({ label: r.label, value: r.value, count: r.count })),
      suffix: activeMetricDef.suffix || '',
      theme: 'dark',
      width: 720,
      height: 300,
    })
    downloadSvgAsPng(svg, `specialsauce-chart-${dataset}-${chartType}.png`, 720, 300)
  }

  const handleExportPivotCsv = () => {
    downloadCsv(
      `specialsauce-bi-pivot-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`,
      [activeGroupDef.label, activeMetricDef.label, 'Matching Rows'],
      pivotRows.map((r) => [r.label, `${r.value}${activeMetricDef.suffix || ''}`, r.count])
    )
  }

  const handleExportRawCsv = () => {
    if (dataset === 'roles') {
      downloadCsv(
        `specialsauce-role-economics-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          'Role ID',
          'Title',
          'Status',
          'Created',
          'Base Checks',
          'Top-Up Assigned',
          'Checks Used',
          'Checks Remaining',
          'Top-Up Required',
          'Hired Within Base 25',
          'Applications',
          'Interviews',
          'Offers',
          'Hires',
          'Blocked Noise',
        ],
        filteredRoles.map((r) => [
          r.reqCode,
          r.title,
          r.isActive ? 'Active' : 'Closed',
          r.createdAtIso.slice(0, 10),
          r.baseAllowance,
          r.assignedPackChecks,
          r.checksUsed,
          r.checksRemaining,
          r.requiredTopUp ? 'Yes' : 'No',
          r.hiredWithinBase25 ? 'Yes' : 'No',
          r.applicationsCount,
          r.interviewsCount,
          r.offersCount,
          r.hiresCount,
          r.blockedNoiseCount,
        ])
      )
    } else if (dataset === 'interviews') {
      downloadCsv(
        `specialsauce-interviews-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Date', 'Interviewer', 'Event Type', 'Recommendation', 'Scorecard Avg', 'Professional', 'Role ID', 'Role'],
        filteredInterviews.map((ev) => [
          ev.eventAtIso.slice(0, 10),
          ev.interviewerName,
          ev.eventType === 'scorecard_completed' ? 'Scorecard Completed' : 'Interview Scheduled',
          ev.recommendation,
          ev.scoreAvg != null ? ev.scoreAvg.toFixed(1) : '',
          ev.professionalName,
          ev.roleReqCode,
          ev.jobTitle,
        ])
      )
    } else {
      downloadCsv(
        `specialsauce-applications-bi-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Ref ID', 'Professional', 'Role ID', 'Role', 'Stage', 'TrueFit %', 'Channel', 'Intake Mode', 'Scorecard', 'Applied'],
        filteredApps.map((r) => [
          r.referenceId || r.id.slice(0, 8),
          r.professionalName || 'Verified Professional',
          r.roleReqCode || formatRoleReqCode(r.jobId),
          r.jobTitle,
          ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)?.label || r.stage,
          r.matchScore,
          formatChannelTagLabel(r.channelSource),
          formatIntakeModeLabel(r.intakeMode),
          r.scorecardAvg != null ? r.scorecardAvg.toFixed(1) : '',
          r.createdAtIso.slice(0, 10),
        ])
      )
    }
  }

  return (
    <div data-advanced-bi-studio="true" className="space-y-5">
      {/* 1-Click Executive Query Presets */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-emerald-400">
              Advanced Query &amp; Pivot Studio
            </p>
            <p className="text-[13px] text-slate-400 mt-0.5">
              Slice across Applications, Role ID-Check Economics (Base 25 vs. Top-Ups), or Interviewer Events with stackable rules.
            </p>
          </div>
          {activePresetLabel && (
            <span className="ss-pill-sky">Preset: {activePresetLabel}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold text-slate-400">Quick Queries:</span>
          <button
            type="button"
            onClick={() => applyPreset('topup_vs_base25')}
            className="rounded-lg border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3 py-1.5 text-[12.5px] font-semibold text-slate-200 hover:text-emerald-300 transition cursor-pointer"
          >
            12-Mo Roles: Base 25 vs. Top-Up
          </button>
          <button
            type="button"
            onClick={() => applyPreset('interviews_90d')}
            className="rounded-lg border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3 py-1.5 text-[12.5px] font-semibold text-slate-200 hover:text-emerald-300 transition cursor-pointer"
          >
            90-Day Interviews by Interviewer
          </button>
          <button
            type="button"
            onClick={() => applyPreset('high_fit_channels')}
            className="rounded-lg border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3 py-1.5 text-[12.5px] font-semibold text-slate-200 hover:text-emerald-300 transition cursor-pointer"
          >
            80%+ TrueFit™ by Channel
          </button>
          <button
            type="button"
            onClick={() => applyPreset('raw_explorer')}
            className="rounded-lg border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-3 py-1.5 text-[12.5px] font-semibold text-slate-200 hover:text-emerald-300 transition cursor-pointer"
          >
            Raw Record Explorer
          </button>
        </div>
      </div>

      {/* Query Builder Control Deck */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4">
        {/* Dataset + Group By + Metric + Chart Type + View Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-slate-400">
              1. Dataset (Entity)
            </label>
            <select
              aria-label="BI Dataset"
              data-bi-dataset="true"
              value={dataset}
              onChange={(e) => switchDataset(e.target.value as BiDatasetKey)}
              className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-semibold text-white focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="applications">Applications ({applications.length})</option>
              <option value="roles">Role Economics ({roleEconomics.length})</option>
              <option value="interviews">Interviews ({interviewEvents.length})</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-slate-400">
              2. Group By
            </label>
            <select
              aria-label="BI Group By"
              data-bi-groupby="true"
              value={groupBy}
              onChange={(e) => {
                setGroupBy(e.target.value)
                setActivePresetLabel(null)
              }}
              className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              {groupByOptions[dataset].map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-slate-400">
              3. Measure
            </label>
            <select
              aria-label="BI Metric"
              data-bi-metric="true"
              value={metric}
              onChange={(e) => {
                setMetric(e.target.value)
                setActivePresetLabel(null)
              }}
              className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              {metricOptions[dataset].map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-slate-400">
              4. Chart Type
            </label>
            <select
              aria-label="Chart Visualization Type"
              data-bi-chart-type="true"
              value={chartType}
              onChange={(e) => {
                setChartType(e.target.value as BiChartVisualizationType)
                setViewMode('chart')
              }}
              className="w-full rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-emerald-300 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              {CHART_TYPE_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11.5px] font-semibold uppercase tracking-wider text-slate-400">
              5. View Mode
            </label>
            <div
              data-ss-segmented="true"
              className="rounded-xl border border-slate-800 bg-[#0b1220] p-1 flex items-center gap-1"
            >
              {(
                [
                  { id: 'chart', label: 'Chart' },
                  { id: 'pivot', label: 'Pivot' },
                  { id: 'raw', label: 'Raw' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1 text-[12px] font-semibold transition cursor-pointer ${
                    viewMode === v.id
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Stackable Filter Rules */}
        <div className="pt-3 border-t border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-semibold text-slate-300">
                Filter Conditions (AND)
              </span>
              <span className="ss-pill-emerald font-mono">
                {totalMatchingRows} matching {totalMatchingRows === 1 ? 'row' : 'rows'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-bi-add-filter="true"
                onClick={addFilterRule}
                className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 text-[12.5px] font-semibold text-emerald-300 transition cursor-pointer"
              >
                + Add Filter Rule
              </button>
              {filters.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilters([])
                    setActivePresetLabel(null)
                  }}
                  className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-[12.5px] font-semibold text-slate-400 hover:text-white transition cursor-pointer"
                >
                  Clear Rules
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPivotCsv}
                className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-[12.5px] font-semibold text-sky-300 hover:text-white transition cursor-pointer"
              >
                Export Pivot CSV ↓
              </button>
              <button
                type="button"
                onClick={handleExportRawCsv}
                className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-[12.5px] font-semibold text-slate-200 hover:text-white transition cursor-pointer"
              >
                Export Raw CSV ↓
              </button>
            </div>
          </div>

          {filters.length > 0 && (
            <div className="space-y-2">
              {filters.map((rule) => {
                const fieldMeta =
                  datasetFields[dataset].find((m) => m.key === rule.field) ||
                  datasetFields[dataset][0]
                return (
                  <div
                    key={rule.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-[#0b1220] p-2.5"
                  >
                    <select
                      aria-label="Filter Field"
                      value={rule.field}
                      onChange={(e) => updateFilterRule(rule.id, { field: e.target.value })}
                      className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[12.5px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none"
                    >
                      {datasetFields[dataset].map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    {fieldMeta.type === 'number' ? (
                      <select
                        aria-label="Numeric Operator"
                        value={rule.operator}
                        onChange={(e) =>
                          updateFilterRule(rule.id, { operator: e.target.value as BiOperator })
                        }
                        className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[12.5px] font-medium text-slate-300"
                      >
                        <option value="gte">≥ at least</option>
                        <option value="lte">≤ at most</option>
                        <option value="is">= equals</option>
                      </select>
                    ) : fieldMeta.type === 'select' ? (
                      <select
                        aria-label="Match Operator"
                        value={rule.operator}
                        onChange={(e) =>
                          updateFilterRule(rule.id, { operator: e.target.value as BiOperator })
                        }
                        className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[12.5px] font-medium text-slate-300"
                      >
                        <option value="is">is</option>
                        <option value="is_not">is not</option>
                      </select>
                    ) : (
                      <span className="text-[12px] font-semibold text-slate-400 px-1.5">
                        {fieldMeta.type === 'text' ? 'contains' : 'is'}
                      </span>
                    )}

                    {fieldMeta.options ? (
                      <select
                        aria-label="Filter Value"
                        value={rule.value}
                        onChange={(e) => updateFilterRule(rule.id, { value: e.target.value })}
                        className="flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[12.5px] font-medium text-white focus:border-emerald-500 focus:outline-none"
                      >
                        {fieldMeta.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={fieldMeta.type === 'number' ? 'number' : 'text'}
                        value={rule.value}
                        onChange={(e) => updateFilterRule(rule.id, { value: e.target.value })}
                        placeholder={fieldMeta.type === 'number' ? 'Enter number...' : 'Type value...'}
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[12.5px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    )}

                    <button
                      type="button"
                      aria-label="Remove filter rule"
                      onClick={() => removeFilterRule(rule.id)}
                      className="rounded-lg border border-slate-800 bg-[#0f172a] hover:border-rose-500/50 hover:text-rose-300 px-2.5 py-1 text-[12px] font-semibold text-slate-400 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        {/* Team Sharing & Executive Export Bar */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <input
              type="text"
              value={pinTitleDraft}
              onChange={(e) => setPinTitleDraft(e.target.value)}
              maxLength={80}
              placeholder="Optional chart title for Shared Team Board / PDF..."
              className="flex-1 min-w-[200px] max-w-sm rounded-lg border border-slate-800 bg-[#020617] px-3 py-1.5 text-[12.5px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            {onPinBiWidget && (
              <button
                type="button"
                data-bi-pin-board="true"
                disabled={savingBoard}
                onClick={handlePinCurrentChart}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition cursor-pointer whitespace-nowrap"
              >
                {savingBoard ? 'Saving...' : '+ Pin to Shared Team Board'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-bi-share-link="true"
              onClick={handleCopyShareLink}
              className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-[12.5px] font-semibold text-sky-300 hover:text-white transition cursor-pointer whitespace-nowrap"
            >
              {copiedShareLink ? '✓ Share Link Copied' : 'Copy Share Link'}
            </button>
            <button
              type="button"
              data-bi-export-png="true"
              onClick={handleDownloadActivePng}
              className="rounded-lg border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3 py-1.5 text-[12.5px] font-semibold text-slate-200 hover:text-white transition cursor-pointer whitespace-nowrap"
            >
              Download PNG ↓
            </button>
            <button
              type="button"
              data-bi-export-pdf="true"
              onClick={handleExportActivePdf}
              className="rounded-lg bg-sky-600/20 border border-sky-500/40 hover:bg-sky-600/30 px-3.5 py-1.5 text-[12.5px] font-semibold text-sky-200 transition cursor-pointer whitespace-nowrap"
            >
              Export Executive PDF ↓
            </button>
          </div>
        </div>
      </div>

      {/* Results Output Canvas */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-white">
              {viewMode === 'raw'
                ? `${dataset === 'roles' ? 'Roles & ID-Check Economics' : dataset === 'interviews' ? 'Interviews & Scorecards' : 'Applications & Pipeline'} — Granular Records`
                : `${activeMetricDef.label} by ${activeGroupDef.label}`}
            </h3>
            <p className="text-[13px] text-slate-400 mt-0.5">
              {viewMode === 'raw'
                ? 'Complete record-level table matching your active query rules.'
                : 'Click any bar or pivot row to drill down into the underlying verified Professionals.'}
            </p>
          </div>
          <span className="ss-pill-slate font-mono">
            {totalMatchingRows} {totalMatchingRows === 1 ? 'record' : 'records'}
          </span>
        </div>

        {/* CHART VIEW */}
        {viewMode === 'chart' && (
          pivotRows.length === 0 ? (
            <p className="text-[13px] text-slate-500 py-8 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b1220]">
              No matching records for this query. Try broadening your filter rules or switching datasets.
            </p>
          ) : chartType === 'kpi' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pivotRows.slice(0, 9).map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() =>
                    onDrillDownRecords(
                      `${row.label} — Query Drill-Down`,
                      `${activeMetricDef.label}: ${row.value}${activeMetricDef.suffix || ''}`,
                      row.drillRecords
                    )
                  }
                  className="text-left rounded-xl border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 ss-rail-emerald p-4 transition cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-slate-400 truncate">{row.label}</p>
                  <p className="text-3xl font-bold font-mono tabular-nums text-white mt-2">
                    {row.value}
                    {activeMetricDef.suffix || ''}
                  </p>
                  <p className="text-[12px] text-sky-400 mt-2">{row.count} rows · Inspect →</p>
                </button>
              ))}
            </div>
          ) : chartType === 'column' || chartType === 'donut' || chartType === 'line' ? (
            <div className="space-y-3">
              <div
                data-bi-svg-chart={chartType}
                className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 overflow-hidden"
                dangerouslySetInnerHTML={{
                  __html: buildBiChartSvgString({
                    chartType,
                    data: pivotRows.map((r) => ({ label: r.label, value: r.value, count: r.count })),
                    suffix: activeMetricDef.suffix || '',
                    theme: 'dark',
                    width: 720,
                    height: 270,
                  }),
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-slate-400">Drill into slice:</span>
                {pivotRows.slice(0, 6).map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() =>
                      onDrillDownRecords(
                        `${row.label} — Query Drill-Down`,
                        `${activeMetricDef.label}: ${row.value}${activeMetricDef.suffix || ''}`,
                        row.drillRecords
                      )
                    }
                    className="rounded-lg border border-slate-800 bg-[#0b1220] hover:border-emerald-500/50 px-2.5 py-1 text-[12px] font-medium text-slate-200 hover:text-emerald-300 transition cursor-pointer"
                  >
                    {row.label} ({row.value}
                    {activeMetricDef.suffix || ''}) →
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#0b1220] divide-y divide-slate-800 overflow-hidden">
              {pivotRows.map((row) => {
                const widthPct = row.value > 0 ? Math.max(4, Math.round((row.value / maxPivotVal) * 100)) : 0
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() =>
                      onDrillDownRecords(
                        `${row.label} — Query Drill-Down`,
                        `${activeMetricDef.label}: ${row.value}${activeMetricDef.suffix || ''} · ${row.count} matching records`,
                        row.drillRecords
                      )
                    }
                    className="w-full text-left px-4 py-3.5 space-y-2 hover:bg-[#0f172a]/80 transition cursor-pointer group"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-slate-100 group-hover:text-emerald-300 transition">
                        {row.label}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[13px] font-mono text-slate-400">
                          {row.count} {row.count === 1 ? 'row' : 'rows'}
                        </span>
                        <span className="ss-pill-emerald font-mono tabular-nums">
                          {row.value}
                          {activeMetricDef.suffix || ''}
                        </span>
                        <span className="text-[12px] font-semibold text-sky-400 opacity-80 group-hover:opacity-100">
                          Inspect →
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#020617] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          )
        )}

        {/* PIVOT TABLE VIEW */}
        {viewMode === 'pivot' && (
          pivotRows.length === 0 ? (
            <p className="text-[13px] text-slate-500 py-8 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b1220]">
              No matching records for this pivot.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0b1220]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[12.5px] font-semibold text-slate-400">
                    <th className="px-4 py-3">{activeGroupDef.label}</th>
                    <th className="px-4 py-3 text-right">{activeMetricDef.label}</th>
                    <th className="px-4 py-3 text-right">Matching Rows</th>
                    <th className="px-4 py-3 text-right">Share</th>
                    <th className="px-4 py-3 text-right">Drill-Down</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-[13.5px]">
                  {pivotRows.map((row) => {
                    const share =
                      totalMatchingRows > 0 ? Math.round((row.count / totalMatchingRows) * 100) : 0
                    return (
                      <tr key={row.key} className="hover:bg-[#0f172a]/70 transition">
                        <td className="px-4 py-3 font-semibold text-slate-100">{row.label}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-300 tabular-nums">
                          {row.value}
                          {activeMetricDef.suffix || ''}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                          {row.count}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-400 tabular-nums">
                          {share}%
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              onDrillDownRecords(
                                `${row.label} — Pivot Drill-Down`,
                                `${activeMetricDef.label}: ${row.value}${activeMetricDef.suffix || ''}`,
                                row.drillRecords
                              )
                            }
                            className="text-[12.5px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                          >
                            Inspect →
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* RAW RECORDS VIEW */}
        {viewMode === 'raw' && (
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0b1220]">
            {dataset === 'roles' ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[12px] font-semibold text-slate-400">
                    <th className="px-3 py-3">Role ID &amp; Title</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 text-right">Checks Used / Alloc</th>
                    <th className="px-3 py-3">ID-Check Tier</th>
                    <th className="px-3 py-3 text-right">Apps</th>
                    <th className="px-3 py-3 text-right">Hires</th>
                    <th className="px-3 py-3 text-right">Blocked</th>
                    <th className="px-3 py-3 text-right">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-[13px]">
                  {filteredRoles.map((r) => (
                    <tr key={r.jobId} className="hover:bg-[#0f172a]/70 transition">
                      <td className="px-3 py-3 max-w-[260px]">
                        <span className="font-mono text-[11.5px] text-sky-300 mr-2">{r.reqCode}</span>
                        <span className="font-semibold text-slate-100">{r.title}</span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={r.isActive ? 'ss-pill-emerald' : 'ss-pill-slate'}>
                          {r.isActive ? 'Active' : 'Closed'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-200 whitespace-nowrap">
                        {r.checksUsed} / {r.totalAllocated}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={r.requiredTopUp ? 'ss-pill-amber' : 'ss-pill-emerald'}>
                          {r.requiredTopUp ? `Top-Up (+${r.assignedPackChecks})` : 'Base 25'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-200">{r.applicationsCount}</td>
                      <td className="px-3 py-3 text-right font-mono text-emerald-300">{r.hiresCount}</td>
                      <td className="px-3 py-3 text-right font-mono text-rose-300">{r.blockedNoiseCount}</td>
                      <td className="px-3 py-3 text-right font-mono text-[12px] text-slate-400 whitespace-nowrap">
                        {formatShortDate(r.createdAtIso)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : dataset === 'interviews' ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[12px] font-semibold text-slate-400">
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Interviewer</th>
                    <th className="px-3 py-3">Event</th>
                    <th className="px-3 py-3">Professional</th>
                    <th className="px-3 py-3">Role (REQ-ID)</th>
                    <th className="px-3 py-3 text-right">Score</th>
                    <th className="px-3 py-3 text-right">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-[13px]">
                  {filteredInterviews.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No interview or scorecard events match your current query.
                      </td>
                    </tr>
                  ) : (
                    filteredInterviews.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#0f172a]/70 transition">
                        <td className="px-3 py-3 font-mono text-[12px] text-slate-300 whitespace-nowrap">
                          {formatShortDate(ev.eventAtIso)}
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-100">{ev.interviewerName}</td>
                        <td className="px-3 py-3 text-slate-300 whitespace-nowrap">
                          {ev.eventType === 'scorecard_completed' ? 'Scorecard Completed' : 'Interview Scheduled'}
                        </td>
                        <td className="px-3 py-3 text-slate-200">{ev.professionalName}</td>
                        <td className="px-3 py-3 max-w-[220px] truncate">
                          <span className="font-mono text-[11.5px] text-sky-300 mr-1.5">{ev.roleReqCode}</span>
                          <span className="text-slate-300">{ev.jobTitle}</span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-emerald-300">
                          {ev.scoreAvg != null ? `${ev.scoreAvg.toFixed(1)}/5` : '—'}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <span
                            className={
                              ev.recommendation === 'advance'
                                ? 'ss-pill-emerald'
                                : ev.recommendation === 'pass'
                                ? 'ss-pill-rose'
                                : 'ss-pill-sky'
                            }
                          >
                            {ev.recommendation === 'advance'
                              ? 'Advance'
                              : ev.recommendation === 'pass'
                              ? 'Pass'
                              : 'Scheduled'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[12px] font-semibold text-slate-400">
                    <th className="px-3 py-3">Professional</th>
                    <th className="px-3 py-3">Role (REQ-ID)</th>
                    <th className="px-3 py-3">Stage</th>
                    <th className="px-3 py-3 text-right">TrueFit™</th>
                    <th className="px-3 py-3">Channel</th>
                    <th className="px-3 py-3 text-right">Scorecard</th>
                    <th className="px-3 py-3 text-right">Applied</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-[13px]">
                  {filteredApps.map((r) => (
                    <tr key={r.id} className="hover:bg-[#0f172a]/70 transition">
                      <td className="px-3 py-3 max-w-[180px]">
                        <p className="font-semibold text-slate-100 truncate">
                          {r.professionalName || 'Verified Professional'}
                        </p>
                        {r.referenceId && (
                          <p className="text-[11px] font-mono text-slate-500">{r.referenceId}</p>
                        )}
                      </td>
                      <td className="px-3 py-3 max-w-[210px]">
                        <p className="text-slate-200 truncate">
                          <span className="font-mono text-[11px] text-sky-300 mr-1.5">
                            {r.roleReqCode || formatRoleReqCode(r.jobId)}
                          </span>
                          {r.jobTitle}
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="ss-pill-emerald">
                          {ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)?.label || r.stage}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-sky-300">
                        {r.matchScore}%
                      </td>
                      <td className="px-3 py-3 text-slate-300 whitespace-nowrap">
                        {formatChannelTagLabel(r.channelSource)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-200">
                        {r.scorecardAvg != null ? `${r.scorecardAvg.toFixed(1)}/5` : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[12px] text-slate-400 whitespace-nowrap">
                        {formatShortDate(r.createdAtIso)}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/dashboard/employer/pipeline?role=${encodeURIComponent(r.jobId)}&stage=${encodeURIComponent(r.stage)}`}
                          className="text-[12.5px] font-semibold text-emerald-400 hover:text-emerald-300"
                        >
                          Pipeline →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Shared Executive Team Board (Org-Wide Saved Charts + Full-Board PDF Export) */}
      <div
        data-shared-team-board="true"
        className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-sky-400">
              Shared Executive Team Board · Visible to All Permitted Seats
            </p>
            <h3 className="text-[15px] font-bold text-white mt-0.5">
              Assembled Management Dashboard ({savedBiBoard.length})
            </h3>
            <p className="text-[13px] text-slate-400 mt-0.5">
              Pin multiple visualizations above to assemble a live workspace dashboard for leadership, then export the entire board as a single PDF report.
            </p>
          </div>
          {savedBiBoard.length > 0 && (
            <button
              type="button"
              data-bi-export-board-pdf="true"
              onClick={handleExportFullBoardPdf}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition cursor-pointer shrink-0"
            >
              Export Full Board as PDF ({savedBiBoard.length}) ↓
            </button>
          )}
        </div>

        {savedBiBoard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-[#0b1220] p-6 text-center space-y-1">
            <p className="text-[14px] font-medium text-slate-300">
              No shared team charts pinned yet.
            </p>
            <p className="text-[13px] text-slate-500">
              Choose any chart type above and click <strong className="text-emerald-300">+ Pin to Shared Team Board</strong> to assemble a leadership dashboard.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {savedBiBoard.map((w) => {
              const res = computeWidgetData(w)
              const svg = buildBiChartSvgString({
                chartType: w.chartType === 'kpi' ? 'bar' : w.chartType,
                data: res.data,
                suffix: res.suffix,
                theme: 'dark',
                width: 560,
                height: 220,
              })
              return (
                <div
                  key={w.id}
                  data-shared-bi-widget={w.id}
                  className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-white truncate">{w.title}</p>
                      <p className="text-[12px] text-slate-400">
                        {res.metricLabel} by {res.groupLabel} · {w.chartType.toUpperCase()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setDataset(w.dataset)
                          setGroupBy(w.groupBy)
                          setMetric(w.metric)
                          setChartType(w.chartType)
                          setFilters(w.filters || [])
                          setViewMode('chart')
                          setActivePresetLabel(w.title)
                        }}
                        className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1 text-[11.5px] font-semibold text-sky-300 cursor-pointer"
                      >
                        Load
                      </button>
                      {onRemoveBiWidget && (
                        <button
                          type="button"
                          onClick={() => onRemoveBiWidget(w.id)}
                          className="rounded-lg border border-slate-800 bg-[#0f172a] hover:border-rose-500/50 hover:text-rose-300 px-2.5 py-1 text-[11.5px] font-semibold text-slate-400 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className="overflow-hidden rounded-lg"
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
