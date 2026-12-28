'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export interface SectionTabItem<T extends string> {
  key: T
  label: string
  /** Deprecated: kept optional for backwards compatibility, not rendered */
  step?: number
  /** Optional compact status badge or count */
  badge?: string | number | null
  badgeTone?: 'emerald' | 'sky' | 'amber' | 'rose' | 'slate'
  /** Optional tooltip / subtitle shown as title attribute */
  title?: string
  /** Optional icon */
  icon?: ReactNode
}

function badgeClass(tone: SectionTabItem<string>['badgeTone'], active: boolean): string {
  if (active) {
    switch (tone) {
      case 'amber':
        return 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
      case 'rose':
        return 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
      case 'sky':
        return 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
      case 'emerald':
        return 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
      default:
        return 'bg-white/10 text-white border border-white/15'
    }
  }
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/30'
    case 'sky':
      return 'bg-sky-500/12 text-sky-300 border border-sky-500/30'
    case 'amber':
      return 'bg-amber-500/12 text-amber-300 border border-amber-500/30'
    case 'rose':
      return 'bg-rose-500/12 text-rose-300 border border-rose-500/30'
    default:
      return 'bg-slate-800/90 text-slate-300 border border-slate-700'
  }
}

export default function SectionTabBar<T extends string>({
  tabs,
  activeKey,
  onSelect,
  accent = 'emerald',
  ariaLabel = 'Section navigation',
  compact = false,
  activeSurfaceClass = 'bg-[#0f172a]',
  className = '',
}: {
  tabs: SectionTabItem<T>[]
  activeKey: T
  onSelect: (key: T) => void
  accent?: 'emerald' | 'sky'
  ariaLabel?: string
  compact?: boolean
  /** Background class of the active folder tab so it merges cleanly with the panel below */
  activeSurfaceClass?: string
  className?: string
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const hoverVelocityRef = useRef<number>(0)
  const rafRef = useRef<number | null>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const activeAccentBorder =
    accent === 'sky' ? 'border-t-sky-400' : 'border-t-emerald-400'

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(maxScroll - el.scrollLeft > 4)
  }, [])

  const stopAutoScroll = useCallback(() => {
    hoverVelocityRef.current = 0
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const startAutoScrollLoop = useCallback(() => {
    if (rafRef.current !== null) return
    const step = () => {
      const el = scrollRef.current
      const v = hoverVelocityRef.current
      if (!el || Math.abs(v) < 0.2) {
        rafRef.current = null
        return
      }
      el.scrollLeft += v
      updateScrollState()
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
  }, [updateScrollState])

  useEffect(() => {
    updateScrollState()
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => updateScrollState())
    ro.observe(el)
    return () => {
      ro.disconnect()
      stopAutoScroll()
    }
  }, [tabs.length, updateScrollState, stopAutoScroll])

  // Bring newly selected tab smoothly into view if partially clipped
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const activeBtn = el.querySelector<HTMLElement>(`[data-tab-key="${activeKey}"]`)
    if (activeBtn) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
    }
  }, [activeKey])

  // Hover near left/right edge of the tab bar to gently glide and reveal overflow tabs
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const el = scrollRef.current
    if (!el) return
    if (el.scrollWidth <= el.clientWidth + 4) {
      stopAutoScroll()
      return
    }
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const edgeZone = Math.min(64, rect.width * 0.2)
    const maxSpeed = 5.5

    if (x < edgeZone && el.scrollLeft > 0) {
      const intensity = (edgeZone - x) / edgeZone
      hoverVelocityRef.current = -Math.max(1.2, intensity * maxSpeed)
      startAutoScrollLoop()
    } else if (x > rect.width - edgeZone && el.scrollLeft < el.scrollWidth - el.clientWidth) {
      const intensity = (x - (rect.width - edgeZone)) / edgeZone
      hoverVelocityRef.current = Math.max(1.2, intensity * maxSpeed)
      startAutoScrollLoop()
    } else {
      stopAutoScroll()
    }
  }

  // Translate vertical mouse wheel over the tab bar into horizontal scroll
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current
    if (!el || el.scrollWidth <= el.clientWidth + 4) return
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault()
      el.scrollLeft += e.deltaY
      updateScrollState()
    }
  }

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollRef.current
    if (!el) return
    const distance = Math.max(140, Math.round(el.clientWidth * 0.55))
    el.scrollBy({ left: direction * distance, behavior: 'smooth' })
  }

  return (
    <div
      className={`relative group/tabbar ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={stopAutoScroll}
    >
      {/* Left overflow cue & click-to-scroll arrow */}
      {canScrollLeft && (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-40 flex items-center pl-0.5 pr-4 bg-gradient-to-r from-[#0b1220] via-[#0b1220]/85 to-transparent">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Scroll tabs left"
            onClick={() => scrollByStep(-1)}
            className="pointer-events-auto h-6 w-6 rounded-full border border-slate-700 bg-[#0f172a]/95 text-slate-300 hover:text-white hover:border-slate-500 flex items-center justify-center shadow-md cursor-pointer transition"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        </div>
      )}

      {/* Right overflow cue & click-to-scroll arrow */}
      {canScrollRight && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-40 flex items-center pl-4 pr-0.5 bg-gradient-to-l from-[#0b1220] via-[#0b1220]/85 to-transparent">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Scroll tabs right"
            onClick={() => scrollByStep(1)}
            className="pointer-events-auto h-6 w-6 rounded-full border border-slate-700 bg-[#0f172a]/95 text-slate-300 hover:text-white hover:border-slate-500 flex items-center justify-center shadow-md cursor-pointer transition"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}

      <div
        ref={scrollRef}
        role="tablist"
        aria-label={ariaLabel}
        data-ss-section-tabs="true"
        data-ss-tab-accent={accent}
        onScroll={updateScrollState}
        onWheel={handleWheel}
        className={`flex items-end overflow-x-auto pt-1 px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          className.includes('border-b-0') ? 'border-b-0' : 'border-b border-slate-700/80'
        }`}
      >
        {tabs.map((tab, index) => {
          const isActive = tab.key === activeKey
          // Stack inactive tabs slightly behind each other left-to-right; active tab always pops to front
          const zIndexStyle = { zIndex: isActive ? 30 : Math.max(1, 20 - index) }
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-tab-key={tab.key}
              data-accordion-trigger={tab.key}
              data-ss-folder-tab="true"
              data-ss-folder-active={isActive ? 'true' : 'false'}
              data-ss-folder-accent={accent}
              title={tab.title}
              style={zIndexStyle}
              onClick={() => onSelect(tab.key)}
              className={`relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-xl rounded-b-none border-x border-b-0 font-semibold transition-all cursor-pointer shrink-0 select-none ${
                index > 0 ? (compact ? '-ml-1.5' : '-ml-2') : ''
              } ${
                compact
                  ? isActive
                    ? 'px-3 pt-2 pb-2 text-[12.5px]'
                    : 'mt-1 px-2.5 pt-1.5 pb-1.5 text-[12px]'
                  : isActive
                  ? 'px-4.5 pt-2.5 pb-2.5 text-[13.5px]'
                  : 'mt-1 px-4 pt-2 pb-2 text-[13px]'
              } ${
                isActive
                  ? `${activeSurfaceClass} ${activeAccentBorder} border-t-2 border-x-slate-600/90 text-white -mb-px shadow-[0_-4px_12px_rgba(0,0,0,0.45)]`
                  : 'bg-[#060c18] border-t border-t-slate-800 border-x-slate-800/90 text-slate-400 hover:bg-[#0b1324] hover:text-slate-100 shadow-[-4px_0_8px_rgba(0,0,0,0.45)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${badgeClass(
                    tab.badgeTone,
                    isActive
                  )}`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
