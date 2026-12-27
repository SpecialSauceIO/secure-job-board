'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  type GlossaryCategory,
} from '@/constants/glossary'

export interface AllowedGlossaryArticle {
  id: string
  question: string
  category: string
}

interface GlossaryClientProps {
  inDashboard?: boolean
  allowedFaqs?: AllowedGlossaryArticle[]
  hasPaidEmployerAts?: boolean
}

export default function GlossaryClient({
  inDashboard = false,
  allowedFaqs = [],
  hasPaidEmployerAts = false,
}: GlossaryClientProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<'All' | GlossaryCategory>('All')
  const [activeHash, setActiveHash] = useState<string>('')

  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, '').trim()
      setActiveHash(h)
    }
    syncHash()
    window.addEventListener('hashchange', syncHash)
    return () => window.removeEventListener('hashchange', syncHash)
  }, [])

  const faqMap = useMemo(() => {
    const map = new Map<string, AllowedGlossaryArticle>()
    for (const f of allowedFaqs) {
      map.set(f.id, f)
    }
    return map
  }, [allowedFaqs])

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return GLOSSARY_ENTRIES.filter((entry) => {
      if (selectedCategory !== 'All' && entry.category !== selectedCategory) {
        return false
      }
      if (!q) return true
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.shortLabel.toLowerCase().includes(q) ||
        entry.shortDefinition.toLowerCase().includes(q) ||
        entry.fullExplanation.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q)
      )
    })
  }, [searchQuery, selectedCategory])

  const kbBasePath = '/dashboard/support?tab=kb&q='

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 py-10 sm:py-14 space-y-8">
      {/* Header */}
      <div className="space-y-3 text-center max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-extrabold uppercase tracking-wider">
          Plain-English Platform Glossary
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight">
          Hiring &amp; Platform Terms, Explained Clearly
        </h1>
        <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
          {inDashboard
            ? 'Every hiring term and Special Sauce feature explained in plain, everyday language—with direct links to your workspace Knowledge Base guides.'
            : 'Every hiring term and Special Sauce feature explained in plain, everyday language. Step-by-step Knowledge Base guides unlock inside your signed-in workspace.'}
        </p>
      </div>

      {/* Search & Category Filters */}
      <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-4">
        <div className="relative">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search terms (e.g., ATS, TrueFit, Pay Masking, Payroll Packet)..."
            aria-label="Search glossary terms"
            className="w-full rounded-xl border border-slate-700 bg-[#0f172a] px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['All', ...GLOSSARY_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-white'
                    : 'bg-[#0f172a] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {cat}
              </button>
            )
          })}
        </div>
      </div>

      {/* Entries */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0f172a] p-8 text-center text-sm text-slate-400">
          No glossary terms matched &ldquo;{searchQuery}&rdquo;. Try clearing your search filter.
        </div>
      ) : (
        <div className="space-y-5">
          {filteredEntries.map((entry) => {
            const isHighlighted = activeHash === entry.slug
            const relatedArticles = inDashboard
              ? (entry.relatedFaqIds
                  .map((id) => faqMap.get(id))
                  .filter(Boolean) as AllowedGlossaryArticle[])
              : []

            return (
              <article
                key={entry.slug}
                id={entry.slug}
                className={`scroll-mt-24 rounded-2xl border p-6 sm:p-7 transition-colors ${
                  isHighlighted
                    ? 'border-sky-400 bg-[#0f172a] shadow-[0_0_28px_rgba(56,189,248,0.16)]'
                    : 'border-slate-800 bg-[#0f172a]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-emerald-400 mb-1">
                      {entry.category}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black text-white">
                      {entry.term}
                    </h2>
                  </div>
                  <a
                    href={`#${entry.slug}`}
                    className="text-xs font-semibold text-slate-400 hover:text-sky-300 transition-colors"
                  >
                    #{entry.slug}
                  </a>
                </div>

                <p className="mt-3 text-sm sm:text-base font-medium text-slate-100 leading-relaxed">
                  {entry.shortDefinition}
                </p>
                <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">
                  {entry.fullExplanation}
                </p>

                {/* Related Knowledge Base Articles — Authenticated Workspace Only */}
                {inDashboard && relatedArticles.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-slate-800/90 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        Related Knowledge Base Guides
                      </span>
                      <a
                        href={`${kbBasePath}${encodeURIComponent(entry.kbQuery)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-sky-400 hover:text-sky-300 underline underline-offset-4"
                      >
                        Browse related guides ↗
                      </a>
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {relatedArticles.map((art) => (
                        <li key={art.id}>
                          <a
                            href={`${kbBasePath}${encodeURIComponent(art.question.slice(0, 48))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl border border-slate-800 bg-[#0b1220] hover:border-sky-500/50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-200 hover:text-white transition-colors"
                          >
                            <span className="font-semibold">{art.question}</span>
                            <span className="ml-1.5 text-sky-400">↗</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {inDashboard && relatedArticles.length === 0 && !hasPaidEmployerAts && entry.category === 'Hiring & ATS' && (
                  <div className="mt-4 pt-3 border-t border-slate-800/70 text-xs text-slate-500">
                    Detailed Employer ATS Operations Manual guides unlock with an active $99/mo Employer Workspace.
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
