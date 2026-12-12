'use client'

import { useState } from 'react'

function normalizeChipDomain(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/^@+/, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .trim()
  if (cleaned.includes('@')) {
    return cleaned.split('@')[1]?.trim() || ''
  }
  return cleaned
}

export default function PartnerDomainChipManager({
  target,
  domains,
  canEdit,
  busy,
  onSaveDomains,
}: {
  target: 'pro' | 'emp'
  domains: string[]
  canEdit: boolean
  busy: boolean
  onSaveDomains: (nextDomains: string[]) => Promise<void>
}) {
  const [draft, setDraft] = useState('')
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const isPro = target === 'pro'
  const isLocked = domains.length > 0
  const accentPill = isPro
    ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'

  const handleAdd = async () => {
    setLocalError(null)
    const tokens = draft
      .split(/[\s,;]+/)
      .map((t) => normalizeChipDomain(t))
      .filter(Boolean)
    if (tokens.length === 0) return
    const invalid = tokens.find((t) => !t.includes('.') || t.includes(' '))
    if (invalid) {
      setLocalError(`"${invalid}" is not a valid domain (example: ${isPro ? 'uta.edu' : 'acme.com'}).`)
      return
    }
    const next = Array.from(new Set([...domains, ...tokens]))
    setDraft('')
    await onSaveDomains(next)
  }

  const handleRemove = async (domainToRemove: string) => {
    setLocalError(null)
    const next = domains.filter((d) => d !== domainToRemove)
    await onSaveDomains(next)
  }

  const handleSaveEdit = async (idx: number) => {
    setLocalError(null)
    const norm = normalizeChipDomain(editValue)
    if (!norm || !norm.includes('.') || norm.includes(' ')) {
      setLocalError('Please enter a valid domain name (e.g., domain.edu).')
      return
    }
    const next = domains.map((d, i) => (i === idx ? norm : d))
    setEditingIdx(null)
    setEditValue('')
    await onSaveDomains(Array.from(new Set(next)))
  }

  const handleClearAll = async () => {
    setLocalError(null)
    setEditingIdx(null)
    await onSaveDomains([])
  }

  return (
    <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-slate-300">
            {isPro ? 'Participant Email Domain Filter' : 'Allowed Employer Domains'}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider border ${
              isLocked
                ? isPro
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800/80 text-slate-400'
            }`}
          >
            {isLocked ? `LOCKED (${domains.length})` : 'OPEN'}
          </span>
        </div>

        {canEdit && isLocked && (
          <button
            type="button"
            disabled={busy}
            onClick={handleClearAll}
            className="text-[10px] font-bold text-slate-400 hover:text-rose-300 disabled:opacity-50 cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      {domains.length === 0 ? (
        <div className="text-[11px] text-slate-500">
          {isPro
            ? 'Unrestricted — any valid participant email may redeem this code.'
            : 'Unrestricted — any verified direct-employer corporate domain may redeem this code.'}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {domains.map((dom, idx) =>
            editingIdx === idx && canEdit ? (
              <div
                key={`${dom}-${idx}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-[#020617] px-2 py-1"
              >
                <input
                  type="text"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSaveEdit(idx)
                    } else if (e.key === 'Escape') {
                      setEditingIdx(null)
                    }
                  }}
                  className="w-32 bg-transparent text-[11px] font-mono text-white focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveEdit(idx)}
                  className="text-[10px] font-extrabold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingIdx(null)}
                  className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <span
                key={dom}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold ${accentPill}`}
              >
                <span>@{dom}</span>
                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingIdx(idx)
                        setEditValue(dom)
                      }}
                      title="Edit domain"
                      className="text-[10px] opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemove(dom)}
                      title="Remove domain"
                      className="text-xs font-bold leading-none opacity-80 hover:text-white cursor-pointer"
                    >
                      ×
                    </button>
                  </>
                )}
              </span>
            )
          )}
        </div>
      )}

      {canEdit ? (
        <div className="flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault()
                handleAdd()
              }
            }}
            placeholder={isPro ? 'Add domain (e.g., uta.edu)' : 'Add employer domain (e.g., acme.com)'}
            className="flex-1 rounded-lg border border-slate-700 bg-[#020617] px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 font-mono focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !draft.trim()}
            onClick={handleAdd}
            className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
          >
            + Add
          </button>
        </div>
      ) : (
        <div className="text-[10px] text-slate-500">
          Read-only for Coordinators. Primary Block Owner manages domain allowlists.
        </div>
      )}

      {localError && <div className="text-[11px] text-rose-300">{localError}</div>}
    </div>
  )
}
