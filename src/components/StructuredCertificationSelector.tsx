'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  STANDARD_CERTIFICATIONS,
  getCertificationsForIndustry,
  parseAndNormalizeCertifications,
  normalizeSingleCertification,
} from '@/constants/certifications'

interface StructuredCertificationSelectorProps {
  name: string
  initialValue?: string
  value?: string
  industryVertical?: string
  industrySelectName?: string
  onChange?: (serializedCsv: string) => void
  placeholder?: string
}

export default function StructuredCertificationSelector({
  name,
  initialValue = '',
  value,
  industryVertical = '',
  industrySelectName = 'industry_vertical',
  onChange,
  placeholder = 'Search certifications or licenses (e.g. CompTIA A+, PMP, RN, EPA 608, CDL)...',
}: StructuredCertificationSelectorProps) {
  const isControlled = typeof value === 'string'
  const [selectedCerts, setSelectedCerts] = useState<string[]>(() =>
    parseAndNormalizeCertifications(isControlled ? value : initialValue)
  )
  const [activeIndustry, setActiveIndustry] = useState<string>(industryVertical || '')
  const [searchQuery, setSearchQuery] = useState('')
  const [showAllVerticals, setShowAllVerticals] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  // Sync controlled value OR updated server initialValue (e.g. AI Resume/Job Parser auto-fill)
  useEffect(() => {
    if (isControlled) {
      setSelectedCerts(parseAndNormalizeCertifications(value))
    } else {
      setSelectedCerts(parseAndNormalizeCertifications(initialValue))
    }
  }, [isControlled, value, initialValue])

  // Sync prop industryVertical changes
  useEffect(() => {
    if (industryVertical) {
      setActiveIndustry(industryVertical)
    }
  }, [industryVertical])

  // Automatically listen to changes on the page's <select name="industry_vertical"> if uncontrolled
  useEffect(() => {
    if (!industrySelectName || typeof document === 'undefined') return
    const selectEl = document.querySelector(
      `select[name="${industrySelectName}"]`
    ) as HTMLSelectElement | null
    if (!selectEl) return

    if (selectEl.value) {
      setActiveIndustry(selectEl.value)
    }

    const handleSelectChange = (e: Event) => {
      const target = e.target as HTMLSelectElement
      setActiveIndustry(target.value)
    }

    selectEl.addEventListener('change', handleSelectChange)
    return () => selectEl.removeEventListener('change', handleSelectChange)
  }, [industrySelectName])

  const updateCerts = (nextList: string[]) => {
    setSelectedCerts(nextList)
    if (onChange) {
      onChange(nextList.join(', '))
    }
  }

  const addCertification = (rawLabel: string) => {
    const normalized = normalizeSingleCertification(rawLabel)
    if (!normalized) return
    const exists = selectedCerts.some(
      (c) => c.toLowerCase() === normalized.toLowerCase()
    )
    if (!exists) {
      updateCerts([...selectedCerts, normalized])
    }
    setSearchQuery('')
  }

  const removeCertification = (certToRemove: string) => {
    updateCerts(selectedCerts.filter((c) => c !== certToRemove))
  }

  const { domainRecommended, crossIndustry, otherVerticals } = useMemo(
    () => getCertificationsForIndustry(activeIndustry),
    [activeIndustry]
  )

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const selectedSet = new Set(selectedCerts.map((c) => c.toLowerCase()))

    const matchesQuery = (cert: (typeof STANDARD_CERTIFICATIONS)[number]) => {
      if (selectedSet.has(cert.canonical.toLowerCase())) return false
      if (!q) return true
      if (cert.canonical.toLowerCase().includes(q)) return true
      if (cert.category.toLowerCase().includes(q)) return true
      return cert.aliases.some((a) => a.toLowerCase().includes(q))
    }

    return {
      domain: domainRecommended.filter(matchesQuery),
      cross: crossIndustry.filter(matchesQuery),
      other: (showAllVerticals || q.length > 0) ? otherVerticals.filter(matchesQuery) : [],
    }
  }, [searchQuery, selectedCerts, domainRecommended, crossIndustry, otherVerticals, showAllVerticals])

  const serializedValue = selectedCerts.join(', ')

  return (
    <div className="space-y-2.5">
      {/* Hidden input ensures standard FormData submission works seamlessly */}
      <input type="hidden" name={name} value={serializedValue} />

      {/* Selected Certification Pills */}
      {selectedCerts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 p-2.5 rounded-lg bg-[#0b1220] border border-slate-800">
          {selectedCerts.map((cert) => (
            <span
              key={cert}
              className="ss-pill-sky"
            >
              <span>{cert}</span>
              <button
                type="button"
                onClick={() => removeCertification(cert)}
                className="text-sky-300 hover:text-rose-300 font-semibold px-1 rounded transition-colors cursor-pointer"
                title={`Remove ${cert}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="text-[13px] text-slate-400 italic">
          No certifications or licenses selected yet. Choose from your industry vertical below or search by keyword.
        </div>
      )}

      {/* Search & Combobox Input */}
      <div className="relative">
        <div className="flex gap-2">
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setDropdownOpen(true)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                e.preventDefault()
                const topMatch =
                  filteredResults.domain[0] ||
                  filteredResults.cross[0] ||
                  filteredResults.other[0]
                if (topMatch) {
                  addCertification(topMatch.canonical)
                } else {
                  addCertification(searchQuery.trim())
                }
              }
            }}
            placeholder={placeholder}
            className="block w-full rounded-lg border border-slate-700 bg-[#0b1220] text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none py-2.5 px-3 text-[14px]"
          />
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="px-3.5 py-2.5 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-slate-800 text-slate-200 text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            {dropdownOpen ? 'Hide List ▲' : 'Browse List ▼'}
          </button>
        </div>

        {/* Categorized Dropdown Menu */}
        {dropdownOpen && (
          <div className="mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-[#0b1220] p-3.5 space-y-3 z-30">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <span className="text-[13px] font-semibold text-slate-400">
                {activeIndustry
                  ? `Filtered for: ${activeIndustry}`
                  : 'Standardized Certification & License Directory'}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAllVerticals((prev) => !prev)}
                  className="text-[13px] font-semibold text-sky-400 hover:text-sky-300 underline cursor-pointer"
                >
                  {showAllVerticals ? 'Show My Industry Only' : 'Show All 28 Industries'}
                </button>
                <button
                  type="button"
                  onClick={() => setDropdownOpen(false)}
                  className="text-[13px] font-semibold text-slate-400 hover:text-white px-1.5 cursor-pointer"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            {/* 1. Industry-Specific Recommendations */}
            {filteredResults.domain.length > 0 && (
              <div>
                <p className="text-[13px] font-semibold text-emerald-300 mb-1.5">
                  ★ Top Credentials for {activeIndustry || 'Selected Vertical'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {filteredResults.domain.map((cert) => (
                    <button
                      key={cert.canonical}
                      type="button"
                      onClick={() => addCertification(cert.canonical)}
                      className="text-left px-2.5 py-1 rounded-lg text-[13px] font-medium bg-emerald-500/[0.12] hover:bg-emerald-500/20 text-emerald-300 transition-colors cursor-pointer"
                    >
                      + {cert.canonical}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Cross-Industry PM, Agile & Operations */}
            {filteredResults.cross.length > 0 && (
              <div>
                <p className="text-[13px] font-semibold text-sky-300 mb-1.5">
                  Cross-Industry Project Mgmt, Agile &amp; Operations
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {filteredResults.cross.map((cert) => (
                    <button
                      key={cert.canonical}
                      type="button"
                      onClick={() => addCertification(cert.canonical)}
                      className="text-left px-2.5 py-1 rounded-lg text-[13px] font-medium bg-sky-500/[0.12] hover:bg-sky-500/20 text-sky-300 transition-colors cursor-pointer"
                    >
                      + {cert.canonical}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Other Industry Verticals (when searching or toggled) */}
            {filteredResults.other.length > 0 && (
              <div>
                <p className="text-[13px] font-semibold text-slate-400 mb-1.5">
                  Other Industry Licenses &amp; Certifications
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {filteredResults.other.map((cert) => (
                    <button
                      key={cert.canonical}
                      type="button"
                      onClick={() => addCertification(cert.canonical)}
                      className="text-left px-2.5 py-1 rounded-lg text-[13px] font-medium bg-[#0f172a] hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors cursor-pointer"
                    >
                      + {cert.canonical}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Escape Hatch for Custom / Niche Credential */}
            {searchQuery.trim().length > 1 && (
              <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[13px] text-slate-400">
                  Don&apos;t see an exact match for <strong className="text-white">&ldquo;{searchQuery.trim()}&rdquo;</strong>?
                </span>
                <button
                  type="button"
                  onClick={() => addCertification(searchQuery.trim())}
                  className="px-3 py-1.5 rounded-lg bg-[#0077D4] text-white text-[13px] font-semibold hover:bg-sky-500 transition-colors cursor-pointer"
                >
                  + Add Custom Credential
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
