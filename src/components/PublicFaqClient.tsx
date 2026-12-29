'use client'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useExclusiveStickyAccordion } from '@/lib/use-sticky-accordion'
import type { FAQ } from '@/constants/faqs'
import KbVisualAid from '@/components/KbVisualAid'
export default function PublicFaqClient({
  faqs,
  initialQuery = '',
}: {
  faqs: FAQ[]
  initialQuery?: string
}) {
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'employer' | 'professional'>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState(initialQuery)
  const [helpfulVoteMap, setHelpfulVoteMap] = useState<Record<string, 'yes' | 'no'>>({})

  const handlePublicFaqVote = async (faq: FAQ, vote: 'yes' | 'no') => {
    if (helpfulVoteMap[faq.id]) return
    setHelpfulVoteMap((prev) => ({ ...prev, [faq.id]: vote }))
    try {
      await fetch('/api/kb/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: vote === 'yes' ? 'helpful_yes' : 'helpful_no',
          surface: 'kb_article_vote',
          articleIds: [faq.id],
          platformArea: faq.category || 'Other / General Platform',
        }),
      })
    } catch {}
  }
  const {
    openKey: openId,
    toggleKey: toggleFaqId,
    registerPanelRef,
    registerHeaderRef,
  } = useExclusiveStickyAccordion<string>({
    initialOpenKey: faqs[0]?.id || null,
    extraOffsetPx: 20,
  })
  const categories = useMemo(() => {
    const set = new Set<string>()
    faqs.forEach((f) => {
      const matchesTarget = audienceFilter === 'all' || f.target === 'all' || (audienceFilter === 'employer' ? f.target === 'employer' : f.target !== 'employer')
      if (matchesTarget && f.category) set.add(f.category)
    })
    return ['All', ...Array.from(set)]
  }, [faqs, audienceFilter])
  const hasActiveFilters = audienceFilter !== 'all' || categoryFilter !== 'All' || searchQuery.trim() !== ''
  const resetAllFilters = () => {
    setAudienceFilter('all')
    setCategoryFilter('All')
    setSearchQuery('')
  }
  const filteredFaqs = useMemo(() => {
    const rawTrimmed = searchQuery.trim().toLowerCase()
    const queryTokens = rawTrimmed ? rawTrimmed.split(/\s+/).filter(Boolean) : []
    const matchesToken = (haystack: string, needle: string) => {
      if (!needle) return true
      const h = haystack.toLowerCase()
      const hDehyphen = h.replace(/-/g, '')
      const nDehyphen = needle.replace(/-/g, '')
      if (needle.length <= 3 || /^[a-z0-9+.#/-]+$/i.test(needle)) {
        const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const boundaryRe = new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9])', 'i')
        if (boundaryRe.test(h)) return true
        if (nDehyphen.length >= 2) {
          const escDehyphen = nDehyphen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          const dehyphenRe = new RegExp('(?:^|[^a-z0-9])' + escDehyphen + '(?:$|[^a-z0-9])', 'i')
          if (dehyphenRe.test(hDehyphen)) return true
        }
        return needle.length > 3 && (h.includes(needle) || (nDehyphen.length > 3 && hDehyphen.includes(nDehyphen)))
      }
      return h.includes(needle)
    }
    return faqs.filter((f) => {
      const matchesTarget = audienceFilter === 'all' || f.target === 'all' || (audienceFilter === 'employer' ? f.target === 'employer' : f.target !== 'employer')
      if (matchesTarget === false) return false
      if (categoryFilter !== 'All' && f.category !== categoryFilter) return false
      if (queryTokens.length === 0) return true
      const combined = f.question + ' ' + f.answer + ' ' + f.category
      if (rawTrimmed.includes(' ') && combined.toLowerCase().includes(rawTrimmed)) return true
      return queryTokens.every((tok) => matchesToken(combined, tok))
    })
  }, [faqs, audienceFilter, categoryFilter, searchQuery])
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center max-w-3xl mx-auto mb-10">
        <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-sky-500/15 text-sky-300 border border-sky-400/35 mb-3">Special Sauce™ Knowledge Base</span>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">Frequently Asked Questions</h1>
        <p className="mt-3 text-base sm:text-lg text-slate-300">Clear answers on how Special Sauce™ verifies every person and business, protects your personal information, and connects Professionals and Employers.</p>
      </div>
      <div className="bg-[#0b1220] rounded-2xl border border-slate-800 p-4 sm:p-6 shadow-lg mb-8 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="inline-flex rounded-xl bg-[#020617] p-1 border border-slate-800">
            {([{ id: 'all', label: 'All Topics' }, { id: 'employer', label: 'For Employers' }, { id: 'professional', label: 'For Professionals' }] as const).map((tab) => (
              <button key={tab.id} type="button" onClick={() => { setAudienceFilter(tab.id); setCategoryFilter('All') }} className={audienceFilter === tab.id ? (tab.id === 'employer' ? 'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition-all bg-emerald-600 text-white shadow-sm cursor-pointer' : 'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold transition-all bg-[#0077D4] text-white shadow-sm cursor-pointer') : 'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all text-slate-300 hover:text-white cursor-pointer'}>{tab.label}</button>
            ))}
          </div>
          <div className="relative flex-1 max-w-md">
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search questions, pricing, privacy, verification..." className="w-full rounded-xl border border-slate-800 bg-[#020617] pl-4 pr-16 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none" />
            {searchQuery.trim() !== '' && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded-md text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer">Clear</button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button key={cat} type="button" onClick={() => setCategoryFilter(cat)} className={categoryFilter === cat ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors bg-[#0077D4] text-white border-sky-400 cursor-pointer' : 'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors bg-[#0f172a] text-slate-200 border-slate-800 hover:border-slate-700 cursor-pointer'}>{cat}</button>
            ))}
          </div>
          {hasActiveFilters && (
            <button type="button" onClick={resetAllFilters} className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200 hover:text-white bg-[#0f172a] hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer">Reset Filters</button>
          )}
        </div>
      </div>
      {filteredFaqs.length === 0 ? (
        <div className="bg-[#0b1220] rounded-2xl border border-slate-800 p-8 text-center space-y-3">
          <p className="text-slate-300 text-sm">No questions matched your search. Try clearing the search box or switching categories.</p>
          {hasActiveFilters && (
            <button type="button" onClick={resetAllFilters} className="inline-flex items-center px-4 py-2 rounded-xl bg-[#0077D4] hover:bg-sky-500 text-white text-xs font-extrabold transition-colors cursor-pointer">Clear Search &amp; Filters</button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-800/70 border-y border-slate-800/70">
          {filteredFaqs.map((item) => {
            const isOpen = openId === item.id
            const badgeLabel = item.target === 'candidate' ? 'Professionals' : item.target === 'employer' ? 'Employers' : 'All Members'
            const targetBadgeClass = badgeLabel === 'Employers' ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35' : 'text-slate-300 bg-[#020617] border-slate-800'
            return (
              <div key={item.id} ref={registerPanelRef(item.id)} data-open={isOpen ? 'true' : 'false'} className="scroll-mt-36 transition-colors">
                <button type="button" ref={registerHeaderRef(item.id)} aria-expanded={isOpen} onClick={() => toggleFaqId(item.id)} className="w-full py-5 px-2 text-left flex items-start justify-between gap-4 hover:bg-slate-900/40 transition-colors cursor-pointer">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-sky-300 bg-sky-500/15 border border-sky-400/35 px-2 py-0.5 rounded-md">{item.category}</span>
                      <span className={`inline-block text-[11px] font-bold border px-2 py-0.5 rounded-md ${targetBadgeClass}`}>{badgeLabel}</span>
                    </div>
                    <h2 className="text-base font-extrabold text-white">{item.question}</h2>
                  </div>
                  <span className="mt-1 text-slate-400 font-bold text-lg select-none">{isOpen ? '−' : '+'}</span>
                </button>
                {isOpen && (
                  <div className="px-2 pb-5 pt-1 text-sm text-slate-200 leading-relaxed space-y-3">
                    <KbVisualAid
                      faqId={item.id}
                      category={item.category}
                      answer={item.answer}
                      sections={item.sections}
                    />
                    <div className="pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400 font-semibold">Was this article helpful?</span>
                      {helpfulVoteMap[item.id] ? (
                        <span className="text-emerald-300 font-bold">
                          ✓ Thanks for your feedback ({helpfulVoteMap[item.id] === 'yes' ? 'Helpful' : 'Noted'})
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePublicFaqVote(item, 'yes')}
                            className="px-2.5 py-1 rounded-lg border border-slate-700 bg-[#020617] hover:border-emerald-500/50 hover:text-emerald-300 text-slate-300 font-bold transition-colors cursor-pointer"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePublicFaqVote(item, 'no')}
                            className="px-2.5 py-1 rounded-lg border border-slate-700 bg-[#020617] hover:border-rose-500/50 hover:text-rose-300 text-slate-300 font-bold transition-colors cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      <div className="mt-10 bg-[#0b1220] text-white rounded-3xl border border-slate-800 p-6 sm:p-9 flex flex-col items-center text-center gap-6 shadow-xl">
        <div className="max-w-2xl space-y-2">
          <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">Ready to Get Verified?</h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Employers start with a free $0 workspace test-drive (no card required); Professionals verify once for $5 ($0/mo free for life).
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 w-full">
          <Link href="/signup/employer" className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold transition-colors shadow-md whitespace-nowrap">Try the Workspace Free ($0 • No Card) →</Link>
          <Link href="/signup/professional" className="px-5 py-3 rounded-xl bg-[#0077D4] hover:bg-[#0284C7] text-white text-xs sm:text-sm font-extrabold transition-colors shadow-md whitespace-nowrap">Verify Once ($5) →</Link>
          <Link href="/employer-pricing" className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-slate-200 hover:text-white text-xs sm:text-sm font-extrabold border border-slate-700 transition-colors whitespace-nowrap">Employer Pricing →</Link>
          <Link href="/professional-pricing" className="px-5 py-3 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-slate-200 hover:text-white text-xs sm:text-sm font-extrabold border border-slate-700 transition-colors whitespace-nowrap">Professional Pricing →</Link>
        </div>
      </div>
    </div>
  )
}
