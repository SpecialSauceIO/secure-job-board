'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import SectionTabBar from '@/components/SectionTabBar'
import EmployerAdvancedBiStudio from '@/components/EmployerAdvancedBiStudio'
import {
  ATS_PIPELINE_STAGES,
  AtsPipelineStage,
  OnFileDisposition,
  formatRoleReqCode,
} from '@/lib/employer-ats'
import {
  AtsIntakeMode,
  CUSTOM_CARD_CHART_STYLES,
  CUSTOM_CARD_GROUP_BY,
  CUSTOM_CARD_MEASURES,
  ChannelAttributionEvent,
  CustomCardChartStyle,
  CustomCardGroupBy,
  CustomCardMeasure,
  CustomReportCardConfig,
  CustomReportingStudioConfig,
  DEFAULT_INSIGHT_CARDS,
  DefaultInsightCardId,
  SavedBiBoardWidget,
  formatChannelTagLabel,
  formatIntakeModeLabel,
  normalizeChannelTag,
} from '@/lib/ats-channel-attribution'
import {
  resetReportingStudioConfigAction,
  saveReportingStudioConfigAction,
} from '@/app/dashboard/employer-ats-wave3-actions'

export interface ReportingPipelineRecord {
  id: string
  jobId: string
  roleReqCode?: string
  jobTitle: string
  jobIsActive?: boolean
  professionalName?: string
  referenceId?: string
  isRevealed?: boolean
  createdAtIso: string
  stageUpdatedAtIso: string
  stage: AtsPipelineStage
  channelSource: string
  intakeMode: AtsIntakeMode
  matchScore: number
  disposition: OnFileDisposition
  interviewerNames: string[]
  referrerDisplayName?: string | null
  scorecardAvg: number | null
  scorecardCount?: number
  offerSentAtIso: string | null
  hiredAtIso: string | null
  interviewingAtIso: string | null
}

export interface ReportingRoleEconomicsRecord {
  jobId: string
  reqCode: string
  title: string
  isActive: boolean
  createdAtIso: string
  latestActivityAtIso: string
  baseAllowance: number
  assignedPackChecks: number
  totalAllocated: number
  checksUsed: number
  checksRemaining: number
  requiredTopUp: boolean
  hiredWithinBase25: boolean
  applicationsCount: number
  interviewsCount: number
  offersCount: number
  hiresCount: number
  blockedNoiseCount: number
  avgTrueFit: number | null
}

export interface ReportingInterviewEventRecord {
  id: string
  applicationId: string
  jobId: string
  roleReqCode: string
  jobTitle: string
  professionalName: string
  referenceId: string
  interviewerName: string
  eventType: 'scorecard_completed' | 'interview_scheduled'
  eventAtIso: string
  scoreAvg: number | null
  recommendation: 'advance' | 'pass' | 'scheduled'
  stage: AtsPipelineStage
}

export interface ReportingRoleOption {
  id: string
  reqCode?: string
  title: string
  isActive?: boolean
  createdAtIso?: string
  latestActivityAtIso?: string
}

type DateRangeKey = '7d' | '30d' | '90d' | 'all' | 'custom'
type ReportingTabKey = 'overview' | 'team' | 'advanced'
type TrueFitBandKey = 'all' | 'high' | 'strong' | 'floor'
type RoleStatusKey = 'all' | 'active' | 'closed'
type ExplorerSortKey = 'created' | 'score' | 'stage' | 'name' | 'scorecard'

const DATE_RANGE_OPTIONS: Array<{ id: DateRangeKey; label: string; days: number | null }> = [
  { id: '7d', label: '7d', days: 7 },
  { id: '30d', label: '30d', days: 30 },
  { id: '90d', label: '90d', days: 90 },
  { id: 'all', label: 'All Time', days: null },
  { id: 'custom', label: 'Custom', days: null },
]

function sanitizeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? '')
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return `"${safe.replace(/"/g, '""')}"`
}

function formatShortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function daysSince(iso: string): number {
  const ms = new Date(iso).getTime()
  if (Number.isNaN(ms)) return 0
  return Math.max(0, Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24)))
}

const DISPOSITION_LABELS: Record<OnFileDisposition, string> = {
  priority_on_file: 'Priority On File',
  keep_on_file: 'Keep on File',
  not_a_fit: 'Not a Fit',
}

function diffDays(startIso: string | null, endIso: string | null): number | null {
  if (!startIso || !endIso) return null
  const s = new Date(startIso).getTime()
  const e = new Date(endIso).getTime()
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return null
  return Math.round(((e - s) / (1000 * 60 * 60 * 24)) * 10) / 10
}

export default function EmployerReportingStudioClient({
  companyName = 'Employer Workspace',
  records,
  channelEvents,
  roles,
  roleEconomics = [],
  interviewEvents = [],
  teamInterviewers,
  legacyNoiseCount,
  initialConfig,
}: {
  companyName?: string
  records: ReportingPipelineRecord[]
  channelEvents: ChannelAttributionEvent[]
  roles: ReportingRoleOption[]
  roleEconomics?: ReportingRoleEconomicsRecord[]
  interviewEvents?: ReportingInterviewEventRecord[]
  teamInterviewers: string[]
  legacyNoiseCount: number
  initialConfig: CustomReportingStudioConfig
}) {
  const [activeTab, setActiveTab] = useState<ReportingTabKey>('overview')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const tab = params.get('tab')
    if (tab === 'advanced' || params.get('bi')) setActiveTab('advanced')
    else if (tab === 'team') setActiveTab('team')
  }, [])
  const [dateRange, setDateRange] = useState<DateRangeKey>('all')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([])
  const [rolePickerOpen, setRolePickerOpen] = useState(false)
  const [rolePickerQuery, setRolePickerQuery] = useState('')
  const [includeOlderRolesInPicker, setIncludeOlderRolesInPicker] = useState(false)
  const [selectedChannel, setSelectedChannel] = useState<string>('all')
  const [selectedInterviewer, setSelectedInterviewer] = useState<string>('all')
  const [selectedStage, setSelectedStage] = useState<'all' | AtsPipelineStage>('all')
  const [selectedScoreBand, setSelectedScoreBand] = useState<TrueFitBandKey>('all')
  const [selectedRoleStatus, setSelectedRoleStatus] = useState<RoleStatusKey>('all')
  const [selectedIntakeMode, setSelectedIntakeMode] = useState<'all' | AtsIntakeMode>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [explorerSortKey, setExplorerSortKey] = useState<ExplorerSortKey>('created')
  const [explorerSortDir, setExplorerSortDir] = useState<'asc' | 'desc'>('desc')
  const [drillDown, setDrillDown] = useState<{
    title: string
    subtitle: string
    records: ReportingPipelineRecord[]
  } | null>(null)

  const selectedRoleId = selectedRoleIds.length === 1 ? selectedRoleIds[0] : 'all'

  const [studioConfig, setStudioConfig] = useState<CustomReportingStudioConfig>(initialConfig)
  const [savingLayout, setSavingLayout] = useState(false)
  const [layoutNotice, setLayoutNotice] = useState<string | null>(null)

  // Single-open Expand / Collapse "+ Build Custom Card" creator
  const [builderOpen, setBuilderOpen] = useState(false)
  const [customTitle, setCustomTitle] = useState('')
  const [customMeasure, setCustomMeasure] = useState<CustomCardMeasure>('verified_shortlist')
  const [customGroupBy, setCustomGroupBy] = useState<CustomCardGroupBy>('channel_source')
  const [customChartStyle, setCustomChartStyle] = useState<CustomCardChartStyle>('horizontal_bar')

  const persistStudioConfig = async (next: CustomReportingStudioConfig, toast?: string) => {
    setStudioConfig(next)
    setSavingLayout(true)
    setLayoutNotice(null)
    try {
      const res = await saveReportingStudioConfigAction(next)
      if (!res.ok) {
        setLayoutNotice(res.error || 'Could not save studio layout.')
      } else if (toast) {
        setLayoutNotice(toast)
        setTimeout(() => setLayoutNotice(null), 3000)
      }
    } finally {
      setSavingLayout(false)
    }
  }

  const handleToggleDefaultCard = async (cardId: DefaultInsightCardId) => {
    const next: CustomReportingStudioConfig = {
      ...studioConfig,
      visibleDefaultCards: {
        ...studioConfig.visibleDefaultCards,
        [cardId]: !studioConfig.visibleDefaultCards[cardId],
      },
    }
    await persistStudioConfig(next)
  }

  const handlePinCustomCard = async () => {
    const measureLabel =
      CUSTOM_CARD_MEASURES.find((m) => m.id === customMeasure)?.label || 'Metric'
    const groupLabel =
      CUSTOM_CARD_GROUP_BY.find((g) => g.id === customGroupBy)?.label || 'Group'
    const resolvedTitle = customTitle.trim() || `${measureLabel} by ${groupLabel}`

    const newCard: CustomReportCardConfig = {
      id: `card_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: resolvedTitle.slice(0, 80),
      measure: customMeasure,
      groupBy: customGroupBy,
      chartStyle: customChartStyle,
      createdAtIso: new Date().toISOString(),
    }

    const next: CustomReportingStudioConfig = {
      ...studioConfig,
      customCards: [...studioConfig.customCards, newCard].slice(-12),
    }
    setCustomTitle('')
    setBuilderOpen(false)
    await persistStudioConfig(next, `Pinned "${newCard.title}" to your dashboard.`)
  }

  const handlePinBiWidget = async (widget: SavedBiBoardWidget) => {
    const next: CustomReportingStudioConfig = {
      ...studioConfig,
      savedBiBoard: [...(studioConfig.savedBiBoard || []), widget].slice(-8),
    }
    await persistStudioConfig(next, `Pinned "${widget.title}" to the Shared Team Board.`)
  }

  const handleRemoveBiWidget = async (widgetId: string) => {
    const next: CustomReportingStudioConfig = {
      ...studioConfig,
      savedBiBoard: (studioConfig.savedBiBoard || []).filter((w) => w.id !== widgetId),
    }
    await persistStudioConfig(next, 'Removed chart from Shared Team Board.')
  }

  const handleRemoveCustomCard = async (cardId: string) => {
    const next: CustomReportingStudioConfig = {
      ...studioConfig,
      customCards: studioConfig.customCards.filter((c) => c.id !== cardId),
    }
    await persistStudioConfig(next, 'Removed custom card.')
  }

  const handleResetDefaultLayout = async () => {
    setSavingLayout(true)
    try {
      const res = await resetReportingStudioConfigAction()
      if (res.ok && res.config) {
        setStudioConfig(res.config)
        setLayoutNotice('Dashboard layout reset to defaults.')
        setTimeout(() => setLayoutNotice(null), 3000)
      }
    } finally {
      setSavingLayout(false)
    }
  }

  // Dynamic slicer options
  const channelOptions = useMemo(() => {
    const set = new Set<string>()
    for (const r of records) set.add(normalizeChannelTag(r.channelSource))
    for (const e of channelEvents) set.add(normalizeChannelTag(e.channelSource))
    return Array.from(set).sort((a, b) => formatChannelTagLabel(a).localeCompare(formatChannelTagLabel(b)))
  }, [records, channelEvents])

  const interviewerOptions = useMemo(() => {
    const set = new Set<string>()
    for (const name of teamInterviewers) {
      if (name.trim()) set.add(name.trim())
    }
    for (const r of records) {
      for (const n of r.interviewerNames) {
        if (n.trim()) set.add(n.trim())
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [records, teamInterviewers])

  const activeFilterCount =
    (dateRange !== 'all' ? 1 : 0) +
    (selectedRoleIds.length > 0 ? 1 : 0) +
    (selectedChannel !== 'all' ? 1 : 0) +
    (selectedInterviewer !== 'all' ? 1 : 0) +
    (selectedStage !== 'all' ? 1 : 0) +
    (selectedScoreBand !== 'all' ? 1 : 0) +
    (selectedRoleStatus !== 'all' ? 1 : 0) +
    (selectedIntakeMode !== 'all' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0)

  const resetSlicers = () => {
    setDateRange('all')
    setCustomStartDate('')
    setCustomEndDate('')
    setSelectedRoleIds([])
    setRolePickerQuery('')
    setIncludeOlderRolesInPicker(false)
    setSelectedChannel('all')
    setSelectedInterviewer('all')
    setSelectedStage('all')
    setSelectedScoreBand('all')
    setSelectedRoleStatus('all')
    setSelectedIntakeMode('all')
    setSearchQuery('')
  }

  // Dynamically cascade Role Picker options to the selected Date Window
  const windowScopedRoles = useMemo(() => {
    const rangeDef = DATE_RANGE_OPTIONS.find((d) => d.id === dateRange)
    const cutoffMs =
      dateRange !== 'custom' && rangeDef?.days != null
        ? Date.now() - rangeDef.days * 24 * 60 * 60 * 1000
        : null
    const customStartMs =
      dateRange === 'custom' && customStartDate
        ? new Date(`${customStartDate}T00:00:00`).getTime()
        : null
    const customEndMs =
      dateRange === 'custom' && customEndDate
        ? new Date(`${customEndDate}T23:59:59.999`).getTime()
        : null

    const enriched = roles.map((r) => {
      const reqCode = r.reqCode || formatRoleReqCode(r.id)
      const createdMs = r.createdAtIso ? new Date(r.createdAtIso).getTime() : null
      const latestMs = r.latestActivityAtIso ? new Date(r.latestActivityAtIso).getTime() : createdMs
      let inWindow = true
      if (cutoffMs != null) {
        inWindow =
          r.isActive === true ||
          (createdMs != null && createdMs >= cutoffMs) ||
          (latestMs != null && latestMs >= cutoffMs)
      } else if (customStartMs != null || customEndMs != null) {
        const refMs = latestMs ?? createdMs
        if (refMs != null) {
          if (customStartMs != null && !Number.isNaN(customStartMs) && refMs < customStartMs) inWindow = false
          if (customEndMs != null && !Number.isNaN(customEndMs) && (createdMs ?? refMs) > customEndMs) inWindow = false
        }
      }
      return { ...r, reqCode, inWindow }
    })

    return enriched
  }, [roles, dateRange, customStartDate, customEndDate])

  const visiblePickerRoles = useMemo(() => {
    const q = rolePickerQuery.trim().toLowerCase()
    return windowScopedRoles.filter((r) => {
      if (!includeOlderRolesInPicker && !r.inWindow && !selectedRoleIds.includes(r.id)) return false
      if (q) {
        const hay = `${r.reqCode} ${r.title}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [windowScopedRoles, includeOlderRolesInPicker, rolePickerQuery, selectedRoleIds])

  const toggleRoleSelection = (roleId: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    )
  }

  const roleActiveMap = useMemo(() => {
    const map = new Map<string, boolean>()
    for (const r of roles) {
      if (typeof r.isActive === 'boolean') map.set(r.id, r.isActive)
    }
    return map
  }, [roles])

  // Filtered datasets recomputed live via useMemo
  const { filteredRecords, filteredEvents } = useMemo(() => {
    const rangeDef = DATE_RANGE_OPTIONS.find((d) => d.id === dateRange)
    const cutoffMs =
      dateRange !== 'custom' && rangeDef?.days != null
        ? Date.now() - rangeDef.days * 24 * 60 * 60 * 1000
        : null
    const customStartMs =
      dateRange === 'custom' && customStartDate
        ? new Date(`${customStartDate}T00:00:00`).getTime()
        : null
    const customEndMs =
      dateRange === 'custom' && customEndDate
        ? new Date(`${customEndDate}T23:59:59.999`).getTime()
        : null
    const q = searchQuery.trim().toLowerCase()

    const fRecs = records.filter((r) => {
      const createdMs = new Date(r.createdAtIso).getTime()
      if (cutoffMs != null && createdMs < cutoffMs) return false
      if (customStartMs != null && !Number.isNaN(customStartMs) && createdMs < customStartMs) return false
      if (customEndMs != null && !Number.isNaN(customEndMs) && createdMs > customEndMs) return false
      if (selectedRoleIds.length > 0 && !selectedRoleIds.includes(r.jobId)) return false
      if (selectedChannel !== 'all' && normalizeChannelTag(r.channelSource) !== selectedChannel) {
        return false
      }
      if (
        selectedInterviewer !== 'all' &&
        !r.interviewerNames.some((n) => n.toLowerCase() === selectedInterviewer.toLowerCase())
      ) {
        return false
      }
      if (selectedStage !== 'all' && r.stage !== selectedStage) return false
      if (selectedScoreBand === 'high' && r.matchScore < 80) return false
      if (selectedScoreBand === 'strong' && (r.matchScore < 60 || r.matchScore >= 80)) return false
      if (selectedScoreBand === 'floor' && r.matchScore >= 60) return false
      if (selectedRoleStatus !== 'all') {
        const isRoleActive =
          typeof r.jobIsActive === 'boolean' ? r.jobIsActive : roleActiveMap.get(r.jobId) ?? true
        if (selectedRoleStatus === 'active' && !isRoleActive) return false
        if (selectedRoleStatus === 'closed' && isRoleActive) return false
      }
      if (selectedIntakeMode !== 'all' && r.intakeMode !== selectedIntakeMode) return false
      if (q) {
        const hay = `${r.professionalName || ''} ${r.referenceId || ''} ${r.jobTitle} ${formatChannelTagLabel(
          r.channelSource
        )} ${r.interviewerNames.join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    const allowedJobsForSubFilters =
      selectedInterviewer !== 'all' ||
      selectedRoleStatus !== 'all' ||
      selectedStage !== 'all' ||
      selectedScoreBand !== 'all' ||
      selectedIntakeMode !== 'all' ||
      Boolean(q)
        ? new Set(fRecs.map((r) => r.jobId))
        : null

    const fEvts = channelEvents.filter((e) => {
      const tsMs = new Date(e.ts).getTime()
      if (cutoffMs != null && tsMs < cutoffMs) return false
      if (customStartMs != null && !Number.isNaN(customStartMs) && tsMs < customStartMs) return false
      if (customEndMs != null && !Number.isNaN(customEndMs) && tsMs > customEndMs) return false
      if (selectedRoleIds.length > 0 && !selectedRoleIds.includes(e.roleId)) return false
      if (selectedChannel !== 'all' && normalizeChannelTag(e.channelSource) !== selectedChannel) {
        return false
      }
      if (allowedJobsForSubFilters && !allowedJobsForSubFilters.has(e.roleId)) {
        return false
      }
      return true
    })

    return { filteredRecords: fRecs, filteredEvents: fEvts }
  }, [
    records,
    channelEvents,
    dateRange,
    customStartDate,
    customEndDate,
    selectedRoleIds,
    selectedChannel,
    selectedInterviewer,
    selectedStage,
    selectedScoreBand,
    selectedRoleStatus,
    selectedIntakeMode,
    searchQuery,
    roleActiveMap,
  ])

  // Interviewer Performance Breakdown
  const interviewerPerformanceRows = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string
        reviewed: number
        scorecards: number
        scoreSum: number
        scoreCount: number
        interviews: number
        offers: number
        hires: number
        records: ReportingPipelineRecord[]
      }
    >()
    for (const name of interviewerOptions) {
      map.set(name.toLowerCase(), {
        name,
        reviewed: 0,
        scorecards: 0,
        scoreSum: 0,
        scoreCount: 0,
        interviews: 0,
        offers: 0,
        hires: 0,
        records: [],
      })
    }
    for (const r of filteredRecords) {
      const names = r.interviewerNames.length > 0 ? r.interviewerNames : ['Unassigned']
      for (const rawName of names) {
        const key = rawName.toLowerCase()
        const cur = map.get(key) || {
          name: rawName,
          reviewed: 0,
          scorecards: 0,
          scoreSum: 0,
          scoreCount: 0,
          interviews: 0,
          offers: 0,
          hires: 0,
          records: [],
        }
        cur.reviewed += 1
        cur.records.push(r)
        if (typeof r.scorecardCount === 'number' && r.scorecardCount > 0) {
          cur.scorecards += r.scorecardCount
        } else if (r.scorecardAvg != null) {
          cur.scorecards += 1
        }
        if (r.scorecardAvg != null) {
          cur.scoreSum += r.scorecardAvg
          cur.scoreCount += 1
        }
        if (r.interviewingAtIso || r.stage === 'interviewing' || r.stage === 'offer' || r.stage === 'hired') {
          cur.interviews += 1
        }
        if (r.offerSentAtIso || r.stage === 'offer' || r.stage === 'hired') {
          cur.offers += 1
        }
        if (r.stage === 'hired') {
          cur.hires += 1
        }
        map.set(key, cur)
      }
    }
    return Array.from(map.values())
      .filter((row) => row.reviewed > 0 || row.name !== 'Unassigned')
      .sort((a, b) => {
        if (a.name === 'Unassigned' && b.name !== 'Unassigned') return 1
        if (b.name === 'Unassigned' && a.name !== 'Unassigned') return -1
        if (b.reviewed !== a.reviewed) return b.reviewed - a.reviewed
        return a.name.localeCompare(b.name)
      })
  }, [filteredRecords, interviewerOptions])

  const sortedExplorerRecords = useMemo(() => {
    const stageRank: Record<AtsPipelineStage, number> = {
      verified_shortlist: 1,
      interviewing: 2,
      offer: 3,
      hired: 4,
      archived: 5,
    }
    const copy = [...filteredRecords]
    copy.sort((a, b) => {
      let cmp = 0
      if (explorerSortKey === 'created') {
        cmp = new Date(a.createdAtIso).getTime() - new Date(b.createdAtIso).getTime()
      } else if (explorerSortKey === 'score') {
        cmp = a.matchScore - b.matchScore
      } else if (explorerSortKey === 'stage') {
        cmp = (stageRank[a.stage] || 99) - (stageRank[b.stage] || 99)
      } else if (explorerSortKey === 'scorecard') {
        cmp = (a.scorecardAvg ?? -1) - (b.scorecardAvg ?? -1)
      } else {
        cmp = (a.professionalName || a.id).localeCompare(b.professionalName || b.id)
      }
      return explorerSortDir === 'asc' ? cmp : -cmp
    })
    return copy
  }, [filteredRecords, explorerSortKey, explorerSortDir])

  const toggleExplorerSort = (key: ExplorerSortKey) => {
    if (explorerSortKey === key) {
      setExplorerSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setExplorerSortKey(key)
      setExplorerSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const handleExportRecordsCsv = (
    rowsToExport: ReportingPipelineRecord[],
    filenamePrefix = 'specialsauce-reporting-slice'
  ) => {
    const header = [
      'Reference ID',
      'Professional',
      'Role',
      'Role Status',
      'Pipeline Stage',
      'TrueFit Score (%)',
      'Channel Source',
      'Intake Mode',
      'Disposition',
      'Interviewers',
      'Scorecard Avg',
      'Referrer',
      'Applied Date',
      'Days Since Applied',
    ]
    const lines = [
      header.join(','),
      ...rowsToExport.map((r) => {
        const stageLabel = ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)?.label || r.stage
        const isRoleActive =
          typeof r.jobIsActive === 'boolean' ? r.jobIsActive : roleActiveMap.get(r.jobId) ?? true
        return [
          sanitizeCsvCell(r.referenceId || r.id.slice(0, 8)),
          sanitizeCsvCell(r.professionalName || 'Verified Professional'),
          sanitizeCsvCell(r.jobTitle),
          sanitizeCsvCell(isRoleActive ? 'Active' : 'Closed'),
          sanitizeCsvCell(stageLabel),
          r.matchScore,
          sanitizeCsvCell(formatChannelTagLabel(r.channelSource)),
          sanitizeCsvCell(formatIntakeModeLabel(r.intakeMode)),
          sanitizeCsvCell(DISPOSITION_LABELS[r.disposition] || r.disposition),
          sanitizeCsvCell(r.interviewerNames.join('; ') || 'Unassigned'),
          r.scorecardAvg != null ? r.scorecardAvg.toFixed(1) : '',
          sanitizeCsvCell(r.referrerDisplayName || 'Direct / Non-Referral'),
          sanitizeCsvCell(r.createdAtIso.slice(0, 10)),
          daysSince(r.createdAtIso),
        ].join(',')
      }),
    ]
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Computed metrics for the 5 Default Insight Cards
  const studioMetrics = useMemo(() => {
    const blockedEvents = filteredEvents.filter(
      (e) => e.outcome === 'gate_blocked_logistics' || e.outcome === 'gate_blocked_truefit'
    )
    const eventBlocksCount = blockedEvents.length
    const effectiveBlockedCount =
      activeFilterCount === 0 ? Math.max(eventBlocksCount, legacyNoiseCount) : eventBlocksCount

    // 1. Source Traffic, Application Rate (%) & Signal Quality
    const CORE_EXTERNAL_CHANNELS = [
      'company_website',
      'linkedin',
      'indeed',
      'storefront_qr',
      'referral',
    ]
    const channelMap = new Map<
      string,
      { channel: string; intakeClicks: number; signal: number; noise: number }
    >()
    if (selectedChannel === 'all' && selectedRoleId === 'all' && selectedInterviewer === 'all') {
      for (const ch of CORE_EXTERNAL_CHANNELS) {
        channelMap.set(ch, { channel: ch, intakeClicks: 0, signal: 0, noise: 0 })
      }
    }
    for (const r of filteredRecords) {
      const ch = normalizeChannelTag(r.channelSource)
      const cur = channelMap.get(ch) || { channel: ch, intakeClicks: 0, signal: 0, noise: 0 }
      cur.signal += 1
      channelMap.set(ch, cur)
    }
    for (const e of filteredEvents) {
      const ch = normalizeChannelTag(e.channelSource)
      const cur = channelMap.get(ch) || { channel: ch, intakeClicks: 0, signal: 0, noise: 0 }
      if (e.outcome === 'intake_click') {
        cur.intakeClicks += 1
      } else if (e.outcome === 'gate_blocked_logistics' || e.outcome === 'gate_blocked_truefit') {
        cur.noise += 1
      }
      channelMap.set(ch, cur)
    }

    const rawChannelRows = Array.from(channelMap.values()).map((row) => {
      const clicks = Math.max(row.intakeClicks, row.signal + row.noise)
      const appRatePct = clicks > 0 ? Math.min(100, Math.round((row.signal / clicks) * 100)) : 0
      return { ...row, clicks, appRatePct }
    })

    const totalTrafficClicks = rawChannelRows.reduce((sum, row) => sum + row.clicks, 0)
    const totalVerifiedCount = rawChannelRows.reduce((sum, row) => sum + row.signal, 0)
    const overallAppRatePct =
      totalTrafficClicks > 0
        ? Math.min(100, Math.round((totalVerifiedCount / totalTrafficClicks) * 100))
        : 0

    const channelSignalRows = rawChannelRows
      .map((row) => ({
        ...row,
        trafficSharePct:
          totalTrafficClicks > 0 ? Math.round((row.clicks / totalTrafficClicks) * 100) : 0,
      }))
      .sort((a, b) => {
        if (b.clicks !== a.clicks) return b.clicks - a.clicks
        if (b.signal !== a.signal) return b.signal - a.signal
        return formatChannelTagLabel(a.channel).localeCompare(formatChannelTagLabel(b.channel))
      })

    const topTrafficRow = channelSignalRows.find((r) => r.clicks > 0) || null
    const highestConvertingRow =
      [...channelSignalRows]
        .filter((r) => r.signal > 0 && r.clicks > 0)
        .sort((a, b) => {
          if (b.appRatePct !== a.appRatePct) return b.appRatePct - a.appRatePct
          return b.signal - a.signal
        })[0] || null

    // 2. Front-Gate Review Hours Saved (12 min per pre-gated block or pre-scored intake)
    const totalPreScreened = effectiveBlockedCount + filteredRecords.length
    const hoursSaved = Math.round(((totalPreScreened * 12) / 60) * 10) / 10

    // 3. Pipeline Stage Conversion
    const stageCounts: Record<AtsPipelineStage, number> = {
      verified_shortlist: 0,
      interviewing: 0,
      offer: 0,
      hired: 0,
      archived: 0,
    }
    for (const r of filteredRecords) {
      stageCounts[r.stage] = (stageCounts[r.stage] || 0) + 1
    }
    // Cumulative funnel reach (anyone in interviewing/offer/hired reached shortlist, etc.)
    const reachedShortlist = filteredRecords.length
    const reachedInterviewing =
      stageCounts.interviewing + stageCounts.offer + stageCounts.hired
    const reachedOffer = stageCounts.offer + stageCounts.hired
    const reachedHired = stageCounts.hired

    // 4. Time-to-Offer Velocity
    const toInterviewDays: number[] = []
    const toOfferDays: number[] = []
    const toHireDays: number[] = []
    for (const r of filteredRecords) {
      const di = diffDays(r.createdAtIso, r.interviewingAtIso)
      if (di != null) toInterviewDays.push(di)
      const dof = diffDays(r.createdAtIso, r.offerSentAtIso)
      if (dof != null) toOfferDays.push(dof)
      const dh = diffDays(r.createdAtIso, r.hiredAtIso)
      if (dh != null) toHireDays.push(dh)
    }
    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10 : null

    // 5. On-File Archive Reuse & Cost Avoidance
    const archiveFastTrackCount = filteredRecords.filter(
      (r) => r.intakeMode === 'on_file_fast_track' || normalizeChannelTag(r.channelSource) === 'on_file_archive'
    ).length
    const verifiedFastPassCount = filteredRecords.filter(
      (r) => r.intakeMode === 'verified_fast_pass'
    ).length
    const ecosystemSearchCount = filteredRecords.filter(
      (r) => r.intakeMode === 'ecosystem_search_invite' || normalizeChannelTag(r.channelSource) === 'ecosystem_search'
    ).length
    const sponsoredChecksAvoided =
      effectiveBlockedCount + archiveFastTrackCount + verifiedFastPassCount + ecosystemSearchCount

    // 6. Referrer Funnel Aggregation (Team Seat ?ref= attribution)
    const referrerMap = new Map<
      string,
      {
        referrer: string
        applications: number
        interviews: number
        offers: number
        hires: number
      }
    >()
    for (const r of filteredRecords) {
      const refName =
        typeof r.referrerDisplayName === 'string' && r.referrerDisplayName.trim()
          ? r.referrerDisplayName.trim()
          : 'Direct / Non-Referral'
      const key = refName.toLowerCase()
      const cur = referrerMap.get(key) || {
        referrer: refName,
        applications: 0,
        interviews: 0,
        offers: 0,
        hires: 0,
      }
      cur.applications += 1
      if (
        r.interviewingAtIso ||
        r.stage === 'interviewing' ||
        r.stage === 'offer' ||
        r.stage === 'hired'
      ) {
        cur.interviews += 1
      }
      if (r.offerSentAtIso || r.stage === 'offer' || r.stage === 'hired') {
        cur.offers += 1
      }
      if (r.stage === 'hired') {
        cur.hires += 1
      }
      referrerMap.set(key, cur)
    }
    const referrerFunnelRows = Array.from(referrerMap.values()).sort((a, b) => {
      if (a.referrer === 'Direct / Non-Referral' && b.referrer !== 'Direct / Non-Referral') return 1
      if (b.referrer === 'Direct / Non-Referral' && a.referrer !== 'Direct / Non-Referral') return -1
      if (b.hires !== a.hires) return b.hires - a.hires
      if (b.applications !== a.applications) return b.applications - a.applications
      return a.referrer.localeCompare(b.referrer)
    })

    return {
      channelSignalRows,
      totalTrafficClicks,
      overallAppRatePct,
      topTrafficRow,
      highestConvertingRow,
      effectiveBlockedCount,
      hoursSaved,
      stageCounts,
      reachedShortlist,
      reachedInterviewing,
      reachedOffer,
      reachedHired,
      avgDaysToInterview: avg(toInterviewDays),
      avgDaysToOffer: avg(toOfferDays),
      avgDaysToHire: avg(toHireDays),
      archiveFastTrackCount,
      verifiedFastPassCount,
      ecosystemSearchCount,
      sponsoredChecksAvoided,
      referrerFunnelRows,
    }
  }, [filteredRecords, filteredEvents, activeFilterCount, legacyNoiseCount])

  // Compute series for any pinned Custom Report Card
  const computeCustomCardData = (card: CustomReportCardConfig) => {
    const roleTitleMap = new Map(roles.map((r) => [r.id, r.title]))
    const buckets = new Map<
      string,
      {
        label: string
        value: number
        signal: number
        noise: number
        sum: number
        count: number
      }
    >()

    const touch = (key: string, label: string) => {
      const existing = buckets.get(key)
      if (existing) return existing
      const created = { label, value: 0, signal: 0, noise: 0, sum: 0, count: 0 }
      buckets.set(key, created)
      return created
    }

    const resolveGroupForRecord = (r: ReportingPipelineRecord): Array<{ key: string; label: string }> => {
      switch (card.groupBy) {
        case 'channel_source': {
          const ch = normalizeChannelTag(r.channelSource)
          return [{ key: ch, label: formatChannelTagLabel(ch) }]
        }
        case 'role':
          return [{ key: r.jobId, label: r.jobTitle || roleTitleMap.get(r.jobId) || 'Role' }]
        case 'pipeline_stage': {
          const st = ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)
          return [{ key: r.stage, label: st?.label || r.stage }]
        }
        case 'disposition':
          return [{ key: r.disposition, label: DISPOSITION_LABELS[r.disposition] || 'Keep on File' }]
        case 'interviewer': {
          if (r.interviewerNames.length === 0) {
            return [{ key: 'unassigned', label: 'Unassigned' }]
          }
          return r.interviewerNames.map((n) => ({ key: n.toLowerCase(), label: n }))
        }
        case 'intake_mode':
          return [{ key: r.intakeMode, label: formatIntakeModeLabel(r.intakeMode) }]
        case 'referrer': {
          const refName =
            typeof r.referrerDisplayName === 'string' && r.referrerDisplayName.trim()
              ? r.referrerDisplayName.trim()
              : ''
          return refName
            ? [{ key: refName.toLowerCase(), label: refName }]
            : [{ key: '__direct_non_referral__', label: 'Direct / Non-Referral' }]
        }
      }
    }

    const resolveGroupForEvent = (e: ChannelAttributionEvent): { key: string; label: string } => {
      switch (card.groupBy) {
        case 'channel_source': {
          const ch = normalizeChannelTag(e.channelSource)
          return { key: ch, label: formatChannelTagLabel(ch) }
        }
        case 'role':
          return { key: e.roleId, label: roleTitleMap.get(e.roleId) || 'Role' }
        case 'intake_mode':
          return { key: e.intakeMode, label: formatIntakeModeLabel(e.intakeMode) }
        default: {
          const ch = normalizeChannelTag(e.channelSource)
          return { key: ch, label: formatChannelTagLabel(ch) }
        }
      }
    }

    if (card.measure === 'intake_clicks' || card.measure === 'front_gate_blocks') {
      for (const e of filteredEvents) {
        const isBlock =
          e.outcome === 'gate_blocked_logistics' || e.outcome === 'gate_blocked_truefit'
        const isClick = e.outcome === 'intake_click' || isBlock || e.outcome === 'verified_shortlist'
        const g = resolveGroupForEvent(e)
        const b = touch(g.key, g.label)
        if (card.measure === 'intake_clicks' && isClick) b.value += 1
        if (card.measure === 'front_gate_blocks' && isBlock) b.value += 1
        if (isBlock) b.noise += 1
        if (e.outcome === 'verified_shortlist') b.signal += 1
      }
    } else {
      for (const r of filteredRecords) {
        const groups = resolveGroupForRecord(r)
        for (const g of groups) {
          const b = touch(g.key, g.label)
          b.signal += 1
          if (card.measure === 'verified_shortlist') {
            b.value += 1
          } else if (card.measure === 'avg_truefit') {
            b.sum += r.matchScore
            b.count += 1
          } else if (card.measure === 'avg_scorecard' && r.scorecardAvg != null) {
            b.sum += r.scorecardAvg
            b.count += 1
          } else if (card.measure === 'offers_sent' && (r.offerSentAtIso || r.stage === 'offer' || r.stage === 'hired')) {
            b.value += 1
          } else if (card.measure === 'hires' && r.stage === 'hired') {
            b.value += 1
          }
        }
      }
      // Also attach clicks & noise counts for application_rate, traffic_share, and stacked_signal_noise
      if (
        card.measure === 'application_rate' ||
        card.measure === 'traffic_share' ||
        card.chartStyle === 'stacked_signal_noise'
      ) {
        for (const e of filteredEvents) {
          const g = resolveGroupForEvent(e)
          const b = touch(g.key, g.label)
          if (e.outcome === 'intake_click') {
            b.count += 1
          } else if (
            e.outcome === 'gate_blocked_logistics' ||
            e.outcome === 'gate_blocked_truefit'
          ) {
            b.noise += 1
          }
        }
      }
    }

    const totalGroupClicks = Array.from(buckets.values()).reduce(
      (sum, b) => sum + Math.max(b.count, b.signal + b.noise),
      0
    )

    const rows = Array.from(buckets.values())
      .map((b) => {
        let computed = b.value
        if (card.measure === 'avg_truefit') {
          computed = b.count > 0 ? Math.round(b.sum / b.count) : 0
        } else if (card.measure === 'avg_scorecard') {
          computed = b.count > 0 ? Math.round((b.sum / b.count) * 10) / 10 : 0
        } else if (card.measure === 'application_rate') {
          const clicks = Math.max(b.count, b.signal + b.noise)
          computed = clicks > 0 ? Math.min(100, Math.round((b.signal / clicks) * 100)) : 0
        } else if (card.measure === 'traffic_share') {
          const clicks = Math.max(b.count, b.signal + b.noise)
          computed = totalGroupClicks > 0 ? Math.round((clicks / totalGroupClicks) * 100) : 0
        }
        return { ...b, value: computed }
      })
      .filter((b) => b.value > 0 || b.signal > 0 || b.noise > 0)
      .sort((a, b) => b.value - a.value)

    const headlineTotal =
      card.measure === 'avg_truefit' ||
      card.measure === 'application_rate' ||
      card.measure === 'traffic_share'
        ? rows.length > 0
          ? `${Math.round(rows.reduce((s, r) => s + r.value, 0) / rows.length)}%`
          : '0%'
        : card.measure === 'avg_scorecard'
        ? rows.length > 0
          ? `${(Math.round((rows.reduce((s, r) => s + r.value, 0) / rows.length) * 10) / 10).toFixed(1)} / 5`
          : '0.0 / 5'
        : String(rows.reduce((s, r) => s + r.value, 0))

    const suffix =
      card.measure === 'avg_truefit' ||
      card.measure === 'application_rate' ||
      card.measure === 'traffic_share'
        ? '%'
        : card.measure === 'avg_scorecard'
        ? '/5'
        : ''

    return { rows, headlineTotal, suffix }
  }

  const handleExportReferrerCsv = () => {
    const csvCell = (val: string | number) => {
      const raw = String(val ?? '')
      const s = typeof val === 'number' ? raw : /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
      return s
    }
    const header = ['Referrer', 'Applications', 'Interviews', 'Offers', 'Hires', 'Hire Rate (%)']
    const lines = [
      header.join(','),
      ...studioMetrics.referrerFunnelRows.map((row) => {
        const hireRate =
          row.applications > 0 ? Math.round((row.hires / row.applications) * 100) : 0
        return [
          csvCell(row.referrer),
          row.applications,
          row.interviews,
          row.offers,
          row.hires,
          `${hireRate}%`,
        ].join(',')
      }),
    ]
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `specialsauce-referrer-funnel-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section
      data-reporting-studio="true"
      className="space-y-5"
    >
      {/* Global Live Slicers Bar */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[13px] font-semibold uppercase tracking-wider text-emerald-400">
              Custom Reporting Studio
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-[13px] text-slate-400">
              Real-Time Channel Attribution &amp; Hiring Velocity
            </span>
            {activeFilterCount > 0 && (
              <span
                data-active-filter-count={activeFilterCount}
                className="ss-pill-sky"
              >
                {activeFilterCount} Active {activeFilterCount === 1 ? 'Filter' : 'Filters'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                data-reset-slicers="true"
                onClick={resetSlicers}
                className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer transition"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              data-export-filtered-csv="true"
              onClick={() => handleExportRecordsCsv(filteredRecords)}
              className="rounded-xl border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3.5 py-2 text-[13px] font-semibold text-sky-300 hover:text-white transition cursor-pointer"
            >
              Export Filtered CSV ({filteredRecords.length}) ↓
            </button>
            <button
              type="button"
              data-custom-card-builder-toggle="true"
              aria-expanded={builderOpen}
              onClick={() => {
                setBuilderOpen((prev) => !prev)
                if (!builderOpen) setActiveTab('overview')
              }}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-[13px] font-semibold text-white transition cursor-pointer"
            >
              {builderOpen ? 'Collapse Builder' : '+ Build Custom Card'}
            </button>
            <button
              type="button"
              data-reset-studio-layout="true"
              disabled={savingLayout}
              onClick={handleResetDefaultLayout}
              className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-3.5 py-2 text-[13px] font-semibold text-slate-300 hover:text-white transition cursor-pointer"
            >
              Reset Default Layout
            </button>
          </div>
        </div>

        {/* Slicer Controls Row 1 — Primary Dimensions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Date Range Pills */}
          <div
            data-ss-segmented="true"
            className="rounded-xl border border-slate-800 bg-[#0b1220] p-1 flex items-center justify-between gap-1"
          >
            {DATE_RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-slicer-date={opt.id}
                onClick={() => setDateRange(opt.id)}
                className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[12.5px] font-semibold transition cursor-pointer ${
                  dateRange === opt.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Cascading Time-Scoped Multi-Select Role Picker */}
          <div className="relative">
            <button
              type="button"
              aria-label="Filter by Roles"
              aria-expanded={rolePickerOpen}
              data-slicer-role="true"
              onClick={() => setRolePickerOpen((prev) => !prev)}
              className={`w-full rounded-xl border px-3.5 py-2 text-[13px] font-medium flex items-center justify-between gap-2 transition cursor-pointer ${
                selectedRoleIds.length > 0
                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                  : 'border-slate-800 bg-[#0f172a] text-slate-200 hover:border-slate-700'
              }`}
            >
              <span className="truncate">
                {selectedRoleIds.length === 0
                  ? `All Roles in Window (${windowScopedRoles.filter((r) => r.inWindow).length})`
                  : selectedRoleIds.length === 1
                  ? (() => {
                      const one = windowScopedRoles.find((r) => r.id === selectedRoleIds[0])
                      return one ? `${one.reqCode} · ${one.title}` : '1 Role Selected'
                    })()
                  : `${selectedRoleIds.length} Roles Selected`}
              </span>
              <span className="text-slate-400 shrink-0 text-[11px]">{rolePickerOpen ? '▴' : '▾'}</span>
            </button>

            {rolePickerOpen && (
              <div
                data-role-multi-picker="true"
                className="absolute left-0 right-0 sm:w-[360px] top-full mt-2 z-50 rounded-xl border border-slate-700 bg-[#0f172a] shadow-2xl p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-slate-200">
                    Select Roles ({dateRange === 'all' ? 'All Time' : dateRange === 'custom' ? 'Custom Window' : `Last ${dateRange}`})
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedRoleIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedRoleIds([])}
                        className="text-[11.5px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRolePickerOpen(false)}
                      className="text-[12px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={rolePickerQuery}
                  onChange={(e) => setRolePickerQuery(e.target.value)}
                  placeholder="Search REQ-ID or role title..."
                  className="w-full rounded-lg border border-slate-800 bg-[#020617] px-2.5 py-1.5 text-[12.5px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0b1220]">
                  {visiblePickerRoles.length === 0 ? (
                    <p className="p-3 text-[12.5px] text-slate-500 text-center">
                      No roles match this window or search.
                    </p>
                  ) : (
                    visiblePickerRoles.map((r) => {
                      const checked = selectedRoleIds.includes(r.id)
                      return (
                        <label
                          key={r.id}
                          className="flex items-start gap-2.5 px-3 py-2 hover:bg-[#0f172a] cursor-pointer transition"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRoleSelection(r.id)}
                            className="mt-0.5 rounded border-slate-600 bg-[#020617] text-emerald-500"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-sky-300 shrink-0">
                                {r.reqCode}
                              </span>
                              <span
                                className={`text-[10.5px] font-semibold px-1.5 py-0.2 rounded ${
                                  r.isActive === false
                                    ? 'bg-slate-800 text-slate-400'
                                    : 'bg-emerald-500/15 text-emerald-300'
                                }`}
                              >
                                {r.isActive === false ? 'Closed' : 'Active'}
                              </span>
                            </div>
                            <p className="text-[12.5px] font-medium text-slate-100 truncate mt-0.5">
                              {r.title}
                            </p>
                          </div>
                        </label>
                      )
                    })
                  )}
                </div>

                {dateRange !== 'all' && (
                  <label className="flex items-center gap-2 text-[12px] text-slate-400 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={includeOlderRolesInPicker}
                      onChange={(e) => setIncludeOlderRolesInPicker(e.target.checked)}
                      className="rounded border-slate-600 bg-[#020617] text-emerald-500"
                    />
                    <span>Include older roles outside selected date window</span>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Source / Channel Tag Selector */}
          <select
            aria-label="Filter by Channel Source"
            data-slicer-channel="true"
            value={selectedChannel}
            onChange={(e) => setSelectedChannel(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">All Channels ({channelOptions.length})</option>
            {channelOptions.map((ch) => (
              <option key={ch} value={ch}>
                {formatChannelTagLabel(ch)}
              </option>
            ))}
          </select>

          {/* Interviewer Selector */}
          <select
            aria-label="Filter by Interviewer"
            data-slicer-interviewer="true"
            value={selectedInterviewer}
            onChange={(e) => setSelectedInterviewer(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">All Team Members</option>
            {interviewerOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {/* Custom Date Range Pickers */}
        {dateRange === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-2.5">
            <span className="text-[12.5px] font-semibold text-slate-400">Custom Date Window:</span>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-300">
              <span>From</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1 text-[12.5px] text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-300">
              <span>To</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1 text-[12.5px] text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
          </div>
        )}

        {/* Slicer Controls Row 2 — Granular Enterprise Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Filter by Pipeline Stage"
            data-slicer-stage="true"
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value as 'all' | AtsPipelineStage)}
            className="rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">All Stages</option>
            {ATS_PIPELINE_STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                Stage: {st.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by TrueFit Score Band"
            data-slicer-score-band="true"
            value={selectedScoreBand}
            onChange={(e) => setSelectedScoreBand(e.target.value as TrueFitBandKey)}
            className="rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">All TrueFit™ Bands</option>
            <option value="high">80%+ High Alignment</option>
            <option value="strong">60–79% Strong Fit</option>
            <option value="floor">40–59% Qualified Floor</option>
          </select>

          <select
            aria-label="Filter by Role Status"
            data-slicer-role-status="true"
            value={selectedRoleStatus}
            onChange={(e) => setSelectedRoleStatus(e.target.value as RoleStatusKey)}
            className="rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">Active &amp; Closed Roles</option>
            <option value="active">Active Roles Only</option>
            <option value="closed">Closed Roles Only</option>
          </select>

          <select
            aria-label="Filter by Intake Mode"
            data-slicer-intake-mode="true"
            value={selectedIntakeMode}
            onChange={(e) => setSelectedIntakeMode(e.target.value as 'all' | AtsIntakeMode)}
            className="rounded-xl border border-slate-800 bg-[#0b1220] px-3 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">All Intake Modes</option>
            <option value="sponsored_id_check">Sponsored ID Check</option>
            <option value="verified_fast_pass">Verified Fast Pass</option>
            <option value="on_file_fast_track">On-File Fast-Track</option>
            <option value="ecosystem_search_invite">Ecosystem Search Invite</option>
          </select>

          <input
            type="text"
            aria-label="Search reporting records"
            data-slicer-search="true"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Professional, role, ref ID..."
            className="rounded-xl border border-slate-800 bg-[#020617] px-3 py-2 text-[13px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Default Insight Card Show/Hide Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800">
          <span className="text-[13px] font-semibold text-slate-400 mr-1">
            Insight Cards:
          </span>
          {DEFAULT_INSIGHT_CARDS.map((card) => {
            const visible = studioConfig.visibleDefaultCards[card.id] !== false
            return (
              <button
                key={card.id}
                type="button"
                data-toggle-default-card={card.id}
                onClick={() => handleToggleDefaultCard(card.id)}
                className={`rounded-full px-3 py-1 text-[13px] font-medium transition cursor-pointer ${
                  visible
                    ? 'bg-emerald-500/12 text-emerald-300'
                    : 'bg-[#0b1220] text-slate-400 hover:text-slate-200'
                }`}
              >
                {visible ? '✓ ' : '+ '}
                {card.shortLabel}
              </button>
            )
          })}
          {layoutNotice && (
            <span className="ml-auto text-[13px] font-medium text-emerald-300">
              {layoutNotice}
            </span>
          )}
        </div>

        {/* 3-Dropdown "+ Build Custom Card" Creator */}
        {builderOpen && (
          <div
            data-custom-card-builder="true"
            className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-bold text-white">
                Pin a Custom Reporting Card
              </p>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="text-[13px] font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Collapse
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                data-custom-card-title="true"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                maxLength={80}
                placeholder="Optional card title..."
                className="rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <select
                aria-label="Measure"
                data-custom-card-measure="true"
                value={customMeasure}
                onChange={(e) => setCustomMeasure(e.target.value as CustomCardMeasure)}
                className="rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
              >
                {CUSTOM_CARD_MEASURES.map((m) => (
                  <option key={m.id} value={m.id}>
                    Measure: {m.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Group By"
                data-custom-card-groupby="true"
                value={customGroupBy}
                onChange={(e) => setCustomGroupBy(e.target.value as CustomCardGroupBy)}
                className="rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
              >
                {CUSTOM_CARD_GROUP_BY.map((g) => (
                  <option key={g.id} value={g.id}>
                    Group By: {g.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Chart Style"
                data-custom-card-style="true"
                value={customChartStyle}
                onChange={(e) => setCustomChartStyle(e.target.value as CustomCardChartStyle)}
                className="rounded-xl border border-slate-800 bg-[#020617] px-3.5 py-2 text-[13px] font-medium text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
              >
                {CUSTOM_CARD_CHART_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    Style: {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                data-pin-custom-card="true"
                disabled={savingLayout}
                onClick={handlePinCustomCard}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
              >
                {savingLayout ? 'Saving...' : 'Pin Card to Dashboard'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Flush Enterprise Folder Tabs for Reporting Studio Views */}
      <div>
        <SectionTabBar<ReportingTabKey>
          ariaLabel="Reporting studio views"
          accent="emerald"
          activeSurfaceClass="bg-[#0b1220]"
          activeKey={activeTab}
          onSelect={setActiveTab}
          tabs={[
            {
              key: 'overview',
              label: 'General Reporting',
              badge: studioConfig.customCards.length > 0 ? `+${studioConfig.customCards.length}` : undefined,
              badgeTone: 'sky',
            },
            {
              key: 'team',
              label: 'Team & Referrals',
              badge: interviewerPerformanceRows.length,
              badgeTone: 'slate',
            },
            {
              key: 'advanced',
              label: 'Advanced Studio (BI)',
              badge: `${roleEconomics.length || roles.length} Roles`,
              badgeTone: 'emerald',
            },
          ]}
        />

        <div className="rounded-b-xl rounded-tr-xl rounded-tl-none border border-t-0 border-slate-700/80 bg-[#0b1220] p-5 space-y-5">
      {activeTab === 'overview' && (
      <>
      {/* 5 Toggleable Default Insight Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1 (Lead Full-Width): Source Traffic, Application Rate & Signal Quality */}
        {studioConfig.visibleDefaultCards.channel_signal_noise !== false && (
          <div
            data-insight-card="channel_signal_noise"
            className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 lg:col-span-2 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-bold text-white">
                  Source Traffic, Application Rate &amp; Signal Quality
                </h2>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  See exactly where front-door traffic originates, each channel&apos;s verified Application Rate (%), and Pre-ID blocked noise.
                </p>
              </div>
              <span className="ss-pill-slate font-mono shrink-0">
                {studioMetrics.totalTrafficClicks} Total Clicks · {studioMetrics.channelSignalRows.length} Sources
              </span>
            </div>

            {/* Top Summary Strip — Individual B2 Accent-Rail KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-sky p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Top Traffic Source</p>
                  <span className="ss-pill-sky shrink-0">Traffic</span>
                </div>
                <p
                  data-summary-top-source="true"
                  className="text-[15px] font-bold text-white mt-2.5 truncate"
                >
                  {studioMetrics.topTrafficRow
                    ? `${formatChannelTagLabel(studioMetrics.topTrafficRow.channel)} (${studioMetrics.topTrafficRow.trafficSharePct}%)`
                    : 'No traffic yet'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Highest-Converting Source</p>
                  <span className="ss-pill-emerald shrink-0">Top Conv.</span>
                </div>
                <p
                  data-summary-best-converter="true"
                  className="text-[15px] font-bold text-white mt-2.5 truncate"
                >
                  {studioMetrics.highestConvertingRow
                    ? `${formatChannelTagLabel(studioMetrics.highestConvertingRow.channel)} (${studioMetrics.highestConvertingRow.appRatePct}% App Rate)`
                    : 'No verified apps yet'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Verified Application Rate</p>
                  <span className="ss-pill-emerald font-mono shrink-0">
                    {filteredRecords.length}/{studioMetrics.totalTrafficClicks}
                  </span>
                </div>
                <p
                  data-summary-overall-app-rate={studioMetrics.overallAppRatePct}
                  className="text-3xl font-bold font-mono text-white mt-2 tabular-nums"
                >
                  {studioMetrics.overallAppRatePct}%
                </p>
              </div>
            </div>

            {studioMetrics.channelSignalRows.length === 0 ? (
              <p className="text-[13px] text-slate-500 py-5 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b1220]">
                No channel activity in the current filter slice yet.
              </p>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] divide-y divide-slate-800 overflow-hidden">
                {studioMetrics.channelSignalRows.slice(0, 8).map((row) => {
                  const trafficBarWidth = row.clicks > 0 ? Math.max(4, row.trafficSharePct) : 0
                  const verifiedSplitPct =
                    row.clicks > 0 ? Math.min(100, Math.round((row.signal / row.clicks) * 100)) : 0
                  const blockedSplitPct =
                    row.clicks > 0
                      ? Math.min(100 - verifiedSplitPct, Math.round((row.noise / row.clicks) * 100))
                      : 0
                  const remainingClickPct = Math.max(0, 100 - verifiedSplitPct - blockedSplitPct)

                  const channelRecords = filteredRecords.filter(
                    (r) => normalizeChannelTag(r.channelSource) === row.channel
                  )
                  return (
                    <button
                      type="button"
                      key={row.channel}
                      data-channel-row={row.channel}
                      data-channel-traffic-share={row.trafficSharePct}
                      data-channel-app-rate={row.appRatePct}
                      onClick={() =>
                        setDrillDown({
                          title: `${formatChannelTagLabel(row.channel)} — Channel Drill-Down`,
                          subtitle: `${row.clicks} clicks · ${row.signal} verified · ${row.noise} blocked (${row.appRatePct}% App Rate)`,
                          records: channelRecords,
                        })
                      }
                      className="w-full text-left px-4 py-3.5 space-y-2.5 hover:bg-[#0f172a]/80 transition cursor-pointer group"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <span className="text-[15px] font-semibold text-slate-100 group-hover:text-emerald-300 transition">
                            {formatChannelTagLabel(row.channel)}
                          </span>
                          <span className="text-[13px] text-slate-400 font-mono tabular-nums">
                            <strong className="text-sky-300">{row.clicks}</strong>{' '}
                            {row.clicks === 1 ? 'click' : 'clicks'} ·{' '}
                            <strong className="text-slate-200">{row.trafficSharePct}%</strong> of traffic
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="ss-pill-emerald font-mono tabular-nums">
                            {row.appRatePct}% App Rate
                          </span>
                          <span className="ss-pill-slate font-mono tabular-nums">
                            {row.signal} verified
                          </span>
                          <span className="ss-pill-rose font-mono tabular-nums">
                            {row.noise} blocked
                          </span>
                          <span className="text-[12px] font-semibold text-sky-400 opacity-80 group-hover:opacity-100">
                            Inspect →
                          </span>
                        </div>
                      </div>

                      {/* Traffic Share Bar (width = % of total traffic; internal segments = Verified / Blocked / Unfinished) */}
                      <div className="h-2.5 w-full rounded-full bg-[#020617] overflow-hidden">
                        {trafficBarWidth > 0 && (
                          <div
                            className="h-full rounded-full overflow-hidden flex transition-all"
                            style={{ width: `${trafficBarWidth}%` }}
                          >
                            {verifiedSplitPct > 0 && (
                              <div
                                className="h-full bg-emerald-500"
                                style={{ width: `${verifiedSplitPct}%` }}
                              />
                            )}
                            {blockedSplitPct > 0 && (
                              <div
                                className="h-full bg-rose-500/85"
                                style={{ width: `${blockedSplitPct}%` }}
                              />
                            )}
                            {remainingClickPct > 0 && (
                              <div
                                className="h-full bg-sky-500/60"
                                style={{ width: `${remainingClickPct}%` }}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Card 2: Front-Gate Review Hours Saved */}
        {studioConfig.visibleDefaultCards.hours_saved !== false && (
          <div
            data-insight-card="hours_saved"
            className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <h2 className="text-[15px] font-bold text-white">
                Front-Gate Review Hours Saved
              </h2>
              <p className="text-[13px] text-slate-400 mt-0.5">
                Calculated at 12 minutes of manual resume &amp; phone-screen time saved per pre-gated block or pre-scored intake.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Hours Saved</p>
                  <span className="ss-pill-emerald shrink-0">Time</span>
                </div>
                <p
                  data-metric-hours-saved={studioMetrics.hoursSaved}
                  className="text-3xl font-bold font-mono text-white mt-3 tabular-nums"
                >
                  {studioMetrics.hoursSaved} hrs
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-rose p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Sponsored Checks Saved</p>
                  <span className="ss-pill-rose shrink-0">Blocked</span>
                </div>
                <p
                  data-metric-checks-saved={studioMetrics.effectiveBlockedCount}
                  className="text-3xl font-bold font-mono text-white mt-3 tabular-nums"
                >
                  {studioMetrics.effectiveBlockedCount}
                </p>
              </div>
            </div>

            <p className="text-[13px] text-slate-400">
              <strong className="text-emerald-300">$0 wasted</strong> on unqualified or logistics-blocked traffic before identity verification.
            </p>
          </div>
        )}

        {/* Card 3: Pipeline Stage Conversion */}
        {studioConfig.visibleDefaultCards.stage_conversion !== false && (
          <div
            data-insight-card="stage_conversion"
            className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-white">
                  Pipeline Stage Conversion
                </h2>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Stage-to-stage progression across verified Professionals.
                </p>
              </div>
              <span className="ss-pill-slate font-mono">
                Archived: {studioMetrics.stageCounts.archived}
              </span>
            </div>

            <div className="space-y-3.5">
              {[
                {
                  key: 'verified_shortlist',
                  label: 'Verified Shortlist',
                  count: studioMetrics.reachedShortlist,
                  conv: '100%',
                  barClass: 'bg-emerald-500',
                },
                {
                  key: 'interviewing',
                  label: 'Interviewing',
                  count: studioMetrics.reachedInterviewing,
                  conv:
                    studioMetrics.reachedShortlist > 0
                      ? `${Math.round((studioMetrics.reachedInterviewing / studioMetrics.reachedShortlist) * 100)}%`
                      : '0%',
                  barClass: 'bg-sky-500',
                },
                {
                  key: 'offer',
                  label: 'Offer',
                  count: studioMetrics.reachedOffer,
                  conv:
                    studioMetrics.reachedInterviewing > 0
                      ? `${Math.round((studioMetrics.reachedOffer / studioMetrics.reachedInterviewing) * 100)}%`
                      : '0%',
                  barClass: 'bg-amber-400',
                },
                {
                  key: 'hired',
                  label: 'Hired',
                  count: studioMetrics.reachedHired,
                  conv:
                    studioMetrics.reachedOffer > 0
                      ? `${Math.round((studioMetrics.reachedHired / studioMetrics.reachedOffer) * 100)}%`
                      : '0%',
                  barClass: 'bg-emerald-400',
                },
              ].map((row) => {
                const maxVal = Math.max(1, studioMetrics.reachedShortlist)
                const widthPct = row.count > 0 ? Math.max(6, Math.round((row.count / maxVal) * 100)) : 0
                return (
                  <Link
                    key={row.key}
                    href={`/dashboard/employer/pipeline?stage=${row.key}`}
                    className="block group"
                  >
                    <div className="flex items-center justify-between text-[13px] mb-1.5">
                      <span className="font-semibold text-slate-200 group-hover:text-emerald-300 transition">
                        {row.label}
                      </span>
                      <span className="font-mono tabular-nums text-[13px] text-slate-400">
                        <strong className="text-white">{row.count}</strong> · {row.conv} step conv.
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#020617] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.barClass} transition-all`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* Card 4: Time-to-Offer Velocity */}
        {studioConfig.visibleDefaultCards.time_to_offer !== false && (
          <div
            data-insight-card="time_to_offer"
            className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 lg:col-span-2 flex flex-col justify-between gap-4"
          >
            <div>
              <h2 className="text-[15px] font-bold text-white">
                Time-to-Offer Velocity
              </h2>
              <p className="text-[13px] text-slate-400 mt-0.5">
                Average elapsed days from verified shortlist entry to key hiring milestones.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: 'To Interviewing', val: studioMetrics.avgDaysToInterview, rail: 'ss-rail-sky', pill: 'ss-pill-sky', tag: 'Screen' },
                { label: 'To Formal Offer', val: studioMetrics.avgDaysToOffer, rail: 'ss-rail-sky', pill: 'ss-pill-sky', tag: 'Offer' },
                { label: 'To Signed Hire', val: studioMetrics.avgDaysToHire, rail: 'ss-rail-emerald', pill: 'ss-pill-emerald', tag: 'Hire' },
              ].map((m) => (
                <div
                  key={m.label}
                  className={`rounded-xl border border-slate-800 bg-[#0b1220] ${m.rail} p-4`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium text-slate-400">{m.label}</p>
                    <span className={`${m.pill} shrink-0`}>{m.tag}</span>
                  </div>
                  <p className="text-3xl font-bold font-mono text-white mt-3 tabular-nums">
                    {m.val != null ? `${m.val}d` : '—'}
                  </p>
                </div>
              ))}
            </div>

            <p className="text-[13px] text-slate-400">
              {studioMetrics.avgDaysToOffer == null
                ? 'Send your first formal offer from Pipeline to track live Time-to-Offer velocity.'
                : 'Measured automatically from verified application timestamps and e-signature logs.'}
            </p>
          </div>
        )}

        {/* Card 5: On-File Archive Reuse & Cost Avoidance */}
        {studioConfig.visibleDefaultCards.archive_cost_avoidance !== false && (
          <div
            data-insight-card="archive_cost_avoidance"
            className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 lg:col-span-2 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h2 className="text-[15px] font-bold text-white">
                On-File Archive Reuse &amp; Cost Avoidance
              </h2>
              <p className="text-[13px] text-slate-400">
                Direct archive fast-tracks, already-verified Fast Pass applicants, and ecosystem connections avoiding duplicate ID checks.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full xl:w-auto shrink-0">
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-amber p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Archive Fast-Tracks</p>
                  <span className="ss-pill-amber shrink-0">$0</span>
                </div>
                <p
                  data-metric-archive-fasttracks={studioMetrics.archiveFastTrackCount}
                  className="text-3xl font-bold font-mono text-white tabular-nums mt-3"
                >
                  {studioMetrics.archiveFastTrackCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Verified Fast Pass</p>
                  <span className="ss-pill-emerald shrink-0">Verified</span>
                </div>
                <p className="text-3xl font-bold font-mono text-white tabular-nums mt-3">
                  {studioMetrics.verifiedFastPassCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-sky p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">Ecosystem Search</p>
                  <span className="ss-pill-sky shrink-0">Match</span>
                </div>
                <p className="text-3xl font-bold font-mono text-white tabular-nums mt-3">
                  {studioMetrics.ecosystemSearchCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-emerald p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-slate-400">ID Checks Avoided</p>
                  <span className="ss-pill-emerald shrink-0">Saved</span>
                </div>
                <p className="text-3xl font-bold font-mono text-white tabular-nums mt-3">
                  {studioMetrics.sponsoredChecksAvoided}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* TAB 2: Team & Interviewer Performance + Referral Funnel */}
      {activeTab === 'team' && (
        <div className="space-y-5">
          {/* Interviewer Performance Table */}
          <div
            data-insight-card="interviewer_performance"
            className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold text-white">
                  Hiring Team &amp; Interviewer Activity
                </h2>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Per-seat applicant reviews, structured scorecards logged, average ratings, and stage progression. Click any row to inspect records.
                </p>
              </div>
              <span className="ss-pill-slate font-mono shrink-0">
                {interviewerPerformanceRows.length} {interviewerPerformanceRows.length === 1 ? 'Seat' : 'Seats'}
              </span>
            </div>

            {interviewerPerformanceRows.length === 0 ? (
              <p className="text-[13px] text-slate-500 py-5 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b1220]">
                No team activity in the current filter slice yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0b1220]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[12.5px] font-semibold text-slate-400">
                      <th className="px-4 py-3">Team Member</th>
                      <th className="px-4 py-3 text-right">Reviewed</th>
                      <th className="px-4 py-3 text-right">Scorecards</th>
                      <th className="px-4 py-3 text-right">Avg Rating</th>
                      <th className="px-4 py-3 text-right">Interviews</th>
                      <th className="px-4 py-3 text-right">Offers</th>
                      <th className="px-4 py-3 text-right">Hires</th>
                      <th className="px-4 py-3 text-right">Drill-Down</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-[13.5px]">
                    {interviewerPerformanceRows.map((row) => {
                      const avgRating =
                        row.scoreCount > 0 ? (row.scoreSum / row.scoreCount).toFixed(1) : '—'
                      return (
                        <tr
                          key={row.name}
                          className="hover:bg-[#0f172a]/70 transition"
                        >
                          <td className="px-4 py-3 font-semibold text-slate-100">
                            {row.name}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-200">
                            {row.reviewed}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-sky-300">
                            {row.scorecards}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-300">
                            {avgRating !== '—' ? `${avgRating}/5` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-300">
                            {row.interviews}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-300">
                            {row.offers}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-400">
                            {row.hires}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDrillDown({
                                  title: `${row.name} — Assigned & Reviewed Professionals`,
                                  subtitle: `${row.reviewed} records · ${row.scorecards} scorecards logged`,
                                  records: row.records,
                                })
                              }
                              className="text-[12.5px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                            >
                              Inspect ({row.reviewed}) →
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Team Seat Referral Funnel Breakdown + CSV Export */}
          <div
            data-insight-card="referrer_funnel"
            className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-bold text-white">
                  Team Referral Funnel Breakdown
                </h2>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Track applications, interviews, offers, and hires attributed to each team seat&apos;s personal referral link (?ref=).
                </p>
              </div>
              <button
                type="button"
                data-export-referrer-csv="true"
                onClick={handleExportReferrerCsv}
                className="rounded-xl border border-slate-800 bg-[#0b1220] hover:bg-slate-800 px-3.5 py-2 text-[13px] font-semibold text-slate-200 hover:text-white transition cursor-pointer shrink-0"
              >
                Export Referrer CSV ↓
              </button>
            </div>

            {studioMetrics.referrerFunnelRows.length === 0 ? (
              <p className="text-[13px] text-slate-500 py-5 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b1220]">
                No applications in the current filter slice yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0b1220]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[13px] font-semibold text-slate-400">
                      <th className="px-4 py-3">Referrer</th>
                      <th className="px-4 py-3 text-right">Applications</th>
                      <th className="px-4 py-3 text-right">Interviews</th>
                      <th className="px-4 py-3 text-right">Offers</th>
                      <th className="px-4 py-3 text-right">Hires</th>
                      <th className="px-4 py-3 text-right">Hire Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-[14px]">
                    {studioMetrics.referrerFunnelRows.map((row) => {
                      const hireRate =
                        row.applications > 0
                          ? Math.round((row.hires / row.applications) * 100)
                          : 0
                      return (
                        <tr key={row.referrer} data-referrer-row={row.referrer}>
                          <td className="px-4 py-3 font-semibold text-slate-100">
                            {row.referrer}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-200">
                            {row.applications}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-sky-300">
                            {row.interviews}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-300">
                            {row.offers}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-300">
                            {row.hires}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-300">
                            {hireRate}%
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Advanced Studio (Power BI-Style Query, Pivot & Granular Explorer) */}
      {activeTab === 'advanced' && (
        <EmployerAdvancedBiStudio
          companyName={companyName}
          applications={filteredRecords}
          roleEconomics={
            selectedRoleIds.length > 0
              ? roleEconomics.filter((re) => selectedRoleIds.includes(re.jobId))
              : roleEconomics
          }
          interviewEvents={
            selectedRoleIds.length > 0
              ? interviewEvents.filter((ev) => selectedRoleIds.includes(ev.jobId))
              : interviewEvents
          }
          interviewerOptions={interviewerOptions}
          savedBiBoard={studioConfig.savedBiBoard || []}
          savingBoard={savingLayout}
          onPinBiWidget={handlePinBiWidget}
          onRemoveBiWidget={handleRemoveBiWidget}
          onDrillDownRecords={(title, subtitle, recs) =>
            setDrillDown({ title, subtitle, records: recs })
          }
        />
      )}

      {/* Pinned Custom Report Cards (Visible on Overview tab) */}
      {activeTab === 'overview' && studioConfig.customCards.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {studioConfig.customCards.map((card) => {
            const { rows, headlineTotal, suffix } = computeCustomCardData(card)
            const maxVal = Math.max(1, ...rows.map((r) => r.value))
            const measureLabel =
              CUSTOM_CARD_MEASURES.find((m) => m.id === card.measure)?.label || card.measure
            const groupLabel =
              CUSTOM_CARD_GROUP_BY.find((g) => g.id === card.groupBy)?.label || card.groupBy

            return (
              <div
                key={card.id}
                data-custom-card={card.id}
                className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-medium text-sky-400">
                      Pinned Custom Card · {measureLabel} by {groupLabel}
                    </span>
                    <h3 className="text-[15px] font-bold text-white mt-0.5">{card.title}</h3>
                  </div>
                  <button
                    type="button"
                    data-remove-custom-card={card.id}
                    onClick={() => handleRemoveCustomCard(card.id)}
                    className="rounded-lg border border-slate-800 bg-[#0b1220] hover:border-rose-500/50 hover:text-rose-300 px-3 py-1.5 text-[13px] font-semibold text-slate-400 transition cursor-pointer"
                  >
                    Remove
                  </button>
                </div>

                {card.chartStyle === 'kpi_tile' ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-5 flex items-center justify-between">
                    <div>
                      <p className="text-[13px] text-slate-400">{measureLabel}</p>
                      <p className="text-3xl font-bold font-mono text-emerald-300 tabular-nums mt-1">
                        {headlineTotal}
                      </p>
                    </div>
                    <p className="text-[13px] text-slate-400">
                      Across <strong className="text-white">{rows.length}</strong>{' '}
                      {groupLabel.toLowerCase()} groups
                    </p>
                  </div>
                ) : rows.length === 0 ? (
                  <p className="text-[13px] text-slate-500 py-5 text-center rounded-xl border border-dashed border-slate-800 bg-[#0b1220]">
                    No matching records in the current filter slice.
                  </p>
                ) : card.chartStyle === 'breakdown_grid' ? (
                  <div className="rounded-xl border border-slate-800 bg-[#0b1220] grid grid-cols-2 sm:grid-cols-3 divide-y divide-x divide-slate-800 overflow-hidden">
                    {rows.slice(0, 6).map((r) => (
                      <div key={r.label} className="p-3.5">
                        <p className="text-[13px] font-medium text-slate-300 truncate">{r.label}</p>
                        <p className="text-2xl font-bold font-mono text-white tabular-nums mt-1">
                          {r.value}
                          {suffix}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : card.chartStyle === 'stacked_signal_noise' ? (
                  <div className="space-y-3">
                    {rows.slice(0, 6).map((r) => {
                      const tot = Math.max(1, r.signal + r.noise)
                      return (
                        <div key={r.label} className="space-y-1.5">
                          <div className="flex justify-between text-[13px]">
                            <span className="font-semibold text-slate-200 truncate">{r.label}</span>
                            <span className="font-mono tabular-nums text-[13px] text-slate-400">
                              <strong className="text-emerald-300">{r.signal}</strong> /{' '}
                              <strong className="text-rose-300">{r.noise}</strong>
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#020617] overflow-hidden flex">
                            {r.signal > 0 && (
                              <div
                                className="h-full bg-emerald-500"
                                style={{ width: `${Math.round((r.signal / tot) * 100)}%` }}
                              />
                            )}
                            {r.noise > 0 && (
                              <div
                                className="h-full bg-rose-500/80"
                                style={{ width: `${Math.round((r.noise / tot) * 100)}%` }}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {rows.slice(0, 6).map((r) => (
                      <div key={r.label} className="space-y-1.5">
                        <div className="flex justify-between text-[13px]">
                          <span className="font-semibold text-slate-200 truncate">{r.label}</span>
                          <span className="font-mono font-bold text-white tabular-nums">
                            {r.value}
                            {suffix}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#020617] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{ width: `${Math.max(6, Math.round((r.value / maxVal) * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
        </div>
      </div>

      {/* Slide-Over Granular Drill-Down Drawer */}
      {drillDown && (
        <div
          data-reporting-drilldown="true"
          className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex justify-end"
          onClick={() => setDrillDown(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl h-full bg-[#0f172a] border-l border-slate-800 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="shrink-0 px-5 py-4 bg-[#0b1220] border-b border-slate-800 flex items-start justify-between gap-3 ss-rail-emerald">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-emerald-400">
                  Granular Slice Drill-Down
                </p>
                <h3 className="text-[16px] font-bold text-white mt-0.5 break-words">
                  {drillDown.title}
                </h3>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  {drillDown.subtitle}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close drill-down drawer"
                onClick={() => setDrillDown(null)}
                className="rounded-lg border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-2.5 py-1.5 text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {drillDown.records.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-[#0b1220] p-6 text-center space-y-1.5">
                  <p className="text-[14px] font-medium text-slate-300">
                    No verified Professionals in this slice yet.
                  </p>
                  <p className="text-[13px] text-slate-500">
                    Front-gate blocked attempts and unfinished clicks are counted in traffic metrics without creating applicant profiles.
                  </p>
                </div>
              ) : (
                drillDown.records.map((r) => {
                  const stageLabel =
                    ATS_PIPELINE_STAGES.find((s) => s.id === r.stage)?.label || r.stage
                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-semibold text-white">
                            {r.professionalName || 'Verified Professional'}
                          </span>
                          <span className="ss-pill-sky font-mono">{r.matchScore}% TrueFit™</span>
                          <span className="ss-pill-emerald">{stageLabel}</span>
                        </div>
                        <p className="text-[13px] text-slate-300 truncate">{r.jobTitle}</p>
                        <p className="text-[12px] text-slate-500 font-mono">
                          {formatChannelTagLabel(r.channelSource)} · {formatIntakeModeLabel(r.intakeMode)} · Applied {formatShortDate(r.createdAtIso)}
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/employer/pipeline?role=${encodeURIComponent(r.jobId)}&stage=${encodeURIComponent(r.stage)}`}
                        className="rounded-lg border border-slate-800 bg-[#0f172a] hover:border-emerald-500/50 px-3 py-1.5 text-[12.5px] font-semibold text-emerald-400 hover:text-emerald-300 transition whitespace-nowrap shrink-0"
                      >
                        Pipeline →
                      </Link>
                    </div>
                  )
                })
              )}
            </div>

            <div className="shrink-0 px-5 py-3.5 bg-[#0b1220] border-t border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={drillDown.records.length === 0}
                onClick={() => handleExportRecordsCsv(drillDown.records, 'specialsauce-drilldown')}
                className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 disabled:opacity-40 px-3.5 py-2 text-[13px] font-semibold text-sky-300 transition cursor-pointer"
              >
                Export Slice CSV ({drillDown.records.length}) ↓
              </button>
              <button
                type="button"
                onClick={() => setDrillDown(null)}
                className="rounded-xl border border-slate-800 bg-[#0f172a] hover:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
