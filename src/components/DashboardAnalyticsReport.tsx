'use client'

import { useState, useMemo } from 'react'

export interface AnalyticsRecordItem {
  id: string
  referenceId: string
  roleTitle: string
  channel: 'Inbound Application' | 'Sent Invitation' | 'Employer Invitation' | 'My Application'
  counterpartyId: string
  matchScore: number | null
  status: string
  vaultStage: string
  createdAt?: string
}

export default function DashboardAnalyticsReport({
  mode,
  orgOrBlindId,
  activeRolesCount = 0,
  creditsRemaining = 0,
  records,
}: {
  mode: 'employer' | 'candidate'
  orgOrBlindId: string
  activeRolesCount?: number
  creditsRemaining?: number
  records: AnalyticsRecordItem[]
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [channelFilter, setChannelFilter] = useState<'all' | 'inbound' | 'pitch'>('all')

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (channelFilter === 'inbound') {
        return r.channel === 'Inbound Application' || r.channel === 'My Application'
      }
      if (channelFilter === 'pitch') {
        return r.channel === 'Sent Invitation' || r.channel === 'Employer Invitation'
      }
      return true
    })
  }, [records, channelFilter])

  const stats = useMemo(() => {
    const total = filteredRecords.length
    const inbound = filteredRecords.filter(
      (r) => r.channel === 'Inbound Application' || r.channel === 'My Application'
    ).length
    const pitches = filteredRecords.filter(
      (r) => r.channel === 'Sent Invitation' || r.channel === 'Employer Invitation'
    ).length
    const scored = filteredRecords.filter((r) => typeof r.matchScore === 'number' && r.matchScore > 0)
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((acc, r) => acc + (r.matchScore || 0), 0) / scored.length)
        : 0
    const stage1 = filteredRecords.filter((r) => r.vaultStage.includes('Introduction') || r.vaultStage.includes('Conversation')).length
    const stage2 = filteredRecords.filter((r) => r.vaultStage.includes('Conversation')).length
    const archived = filteredRecords.filter((r) => r.status === 'rejected' || r.status === 'declined').length

    return { total, inbound, pitches, avgScore, stage1, stage2, archived }
  }, [filteredRecords])

  const handleExportCsv = () => {
    const headers = [
      'Reference ID',
      'Channel',
      'Role Title',
      mode === 'employer' ? 'Professional Protected ID' : 'Organization / Role Ref',
      'TrueFit Score™ %',
      'Vault Stage',
      'Decision Status',
      'Account Ref',
    ]

    const escapeCsv = (val: any) => {
      const raw = String(val ?? '')
      const safe = typeof val === 'number' ? raw : /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
      return `"${safe.replace(/"/g, '""')}"`
    }

    const rows = filteredRecords.map((r) => [
      escapeCsv(r.referenceId),
      escapeCsv(r.channel),
      escapeCsv(r.roleTitle),
      escapeCsv(r.counterpartyId),
      escapeCsv(r.matchScore !== null ? `${r.matchScore}%` : 'N/A'),
      escapeCsv(r.vaultStage),
      escapeCsv(r.status.toUpperCase()),
      escapeCsv(orgOrBlindId),
    ])

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const dateStamp = new Date().toISOString().slice(0, 10)
    link.href = url
    link.setAttribute(
      'download',
      `special-sauce-${mode}-report-${dateStamp}.csv`
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden">
      <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
            {mode === 'employer' ? 'Hiring Funnel & ROI Reporting' : 'Application & Match Reporting'}
          </span>
          <span className="ss-pill-sky font-mono tabular-nums">
            {stats.total} Total Records
          </span>
          <span className="ss-pill-emerald font-mono tabular-nums">
            Avg TrueFit: {stats.avgScore > 0 ? `${stats.avgScore}%` : '—'}
          </span>
          <span className="ss-pill-slate font-mono tabular-nums">
            {stats.stage1} Unlocked · {stats.stage2} Vault Released
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRecords.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <span>⬇ Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:border-slate-600 bg-[#0b1220] hover:bg-slate-800 text-slate-200 text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <span>{isOpen ? 'Hide Report' : 'View Funnel Report'}</span>
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-5 py-5 bg-[#0b1220] border-t border-slate-800 space-y-4">
          {/* Funnel KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 ss-rail-sky">
              <span className="block text-[13px] font-medium text-slate-400">
                {mode === 'employer' ? 'Inbound Apps' : 'Apps Submitted'}
              </span>
              <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-white mt-1 block">
                {stats.inbound}
              </span>
            </div>
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 ss-rail-sky">
              <span className="block text-[13px] font-medium text-slate-400">
                {mode === 'employer' ? 'Sent Invitations' : 'Invitations Received'}
              </span>
              <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-sky-300 mt-1 block">
                {stats.pitches}
              </span>
            </div>
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 ss-rail-emerald">
              <span className="block text-[13px] font-medium text-slate-400">
                Avg 5-Point Fit
              </span>
              <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-emerald-300 mt-1 block">
                {stats.avgScore > 0 ? `${stats.avgScore}%` : '—'}
              </span>
            </div>
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 ss-rail-sky">
              <span className="block text-[13px] font-medium text-slate-400">
                Private Chat Open
              </span>
              <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-sky-300 mt-1 block">
                {stats.stage1}
              </span>
            </div>
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 ss-rail-emerald">
              <span className="block text-[13px] font-medium text-slate-400">
                Full Resume Shared
              </span>
              <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-emerald-300 mt-1 block">
                {stats.stage2}
              </span>
            </div>
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 ss-rail-amber">
              <span className="block text-[13px] font-medium text-slate-400">
                {mode === 'employer' ? 'Active Roles / Credits' : 'Archived / Declined'}
              </span>
              <span className="text-[28px] font-mono tabular-nums font-semibold tracking-tight text-slate-200 mt-1 block">
                {mode === 'employer'
                  ? `${activeRolesCount} / ${creditsRemaining}`
                  : stats.archived}
              </span>
            </div>
          </div>

          {/* Filter & Ledger Table */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['all', 'inbound', 'pitch'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setChannelFilter(tab)}
                  className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold border transition-colors cursor-pointer ${
                    channelFilter === tab
                      ? 'bg-[#0077D4] text-white border-sky-500'
                      : 'bg-[#0f172a] text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {tab === 'all'
                    ? 'All Channels'
                    : tab === 'inbound'
                    ? mode === 'employer'
                      ? 'Inbound Applications'
                      : 'My Applications'
                    : mode === 'employer'
                    ? 'Sent Invitations'
                    : 'Employer Invitations'}
                </button>
              ))}
            </div>
            <span className="text-[13px] font-mono tabular-nums text-slate-400">
              Report Ref: {orgOrBlindId}
            </span>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="bg-[#0f172a] p-6 rounded-xl border border-slate-800 text-center text-[14px] text-slate-400">
              No records match the selected channel filter yet.
            </div>
          ) : (
            <div className="bg-[#0f172a] rounded-xl border border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0b1220] text-[13px] font-semibold text-slate-400">
                    <th className="py-3 px-4">Ref ID</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">
                      {mode === 'employer' ? 'Professional Protected ID' : 'Role / Org Ref'}
                    </th>
                    <th className="py-3 px-4">TrueFit</th>
                    <th className="py-3 px-4">Vault Stage</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {filteredRecords.slice(0, 15).map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-white">
                        {rec.referenceId}
                      </td>
                      <td className="py-3 px-4">{rec.channel}</td>
                      <td className="py-3 px-4 font-semibold text-white truncate max-w-[220px]">
                        {rec.roleTitle}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-sky-300 font-semibold">
                        {rec.counterpartyId}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-emerald-300">
                        {rec.matchScore !== null ? `${rec.matchScore}%` : '—'}
                      </td>
                      <td className="py-3 px-4">{rec.vaultStage}</td>
                      <td className="py-3 px-4 uppercase text-[13px] font-semibold text-slate-200">
                        {rec.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
