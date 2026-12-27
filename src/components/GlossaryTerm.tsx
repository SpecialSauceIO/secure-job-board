'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARY_BY_SLUG } from '@/constants/glossary'

interface GlossaryTermProps {
  slug: string
  children?: ReactNode
  inDashboard?: boolean
  tone?: 'emerald' | 'sky'
  className?: string
}

interface PopoverCoords {
  top: number
  left: number
  placement: 'above' | 'below'
}

const TOOLTIP_WIDTH_PX = 312
const VIEWPORT_MARGIN_PX = 12
const ESTIMATED_HEIGHT_PX = 168

export function GlossaryTerm({
  slug,
  children,
  inDashboard = false,
  tone = 'emerald',
  className = '',
}: GlossaryTermProps) {
  const entry = GLOSSARY_BY_SLUG[slug]
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<PopoverCoords | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tooltipId = useId()

  const computeCoords = useCallback(() => {
    const el = triggerRef.current
    if (!el || typeof window === 'undefined') return
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const width = Math.min(TOOLTIP_WIDTH_PX, vw - VIEWPORT_MARGIN_PX * 2)
    const centeredLeft = rect.left + rect.width / 2 - width / 2
    const clampedLeft = Math.max(
      VIEWPORT_MARGIN_PX,
      Math.min(centeredLeft, vw - width - VIEWPORT_MARGIN_PX)
    )
    const spaceAbove = rect.top
    const placement: 'above' | 'below' =
      spaceAbove >= ESTIMATED_HEIGHT_PX + 14 ? 'above' : 'below'
    const top = placement === 'above' ? rect.top - 10 : rect.bottom + 10
    setCoords({ top, left: clampedLeft, placement })
  }, [])

  useEffect(() => {
    if (!open) return
    computeCoords()
    const handleReposition = () => computeCoords()
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        (!tooltipRef.current || !tooltipRef.current.contains(target))
      ) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('scroll', handleReposition, true)
    window.addEventListener('resize', handleReposition)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      window.removeEventListener('scroll', handleReposition, true)
      window.removeEventListener('resize', handleReposition)
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open, computeCoords])

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    }
  }, [])

  if (!entry) {
    return <>{children || slug}</>
  }

  const glossaryHref = inDashboard
    ? `/dashboard/glossary#${entry.slug}`
    : `/glossary#${entry.slug}`
  const kbHref = `/dashboard/support?tab=kb&q=${encodeURIComponent(entry.kbQuery)}`

  const openNow = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    computeCoords()
    setOpen(true)
  }

  const scheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => setOpen(false), 180)
  }

  const underlineClass =
    tone === 'sky'
      ? 'decoration-sky-400/70 hover:text-sky-300'
      : 'decoration-emerald-400/70 hover:text-emerald-300'

  const badgeClass =
    tone === 'sky'
      ? 'bg-sky-500/15 text-sky-300 border-sky-400/35'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'

  const linkClass =
    tone === 'sky'
      ? 'text-sky-300 hover:text-sky-200'
      : 'text-emerald-300 hover:text-emerald-200'

  return (
    <span
      className="inline"
      onMouseEnter={openNow}
      onMouseLeave={scheduleClose}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={() => (open ? setOpen(false) : openNow())}
        onFocus={openNow}
        className={`inline font-inherit text-inherit underline decoration-dotted underline-offset-4 cursor-help transition-colors ${underlineClass} ${className}`}
      >
        {children || entry.shortLabel}
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: `min(${TOOLTIP_WIDTH_PX}px, calc(100vw - ${VIEWPORT_MARGIN_PX * 2}px))`,
              transform: coords.placement === 'above' ? 'translateY(-100%)' : 'none',
            }}
            className="z-[9999] rounded-xl border border-slate-700 bg-[#0b1220] p-4 text-left shadow-2xl shadow-black/75"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-extrabold text-white leading-snug">
                {entry.term}
              </span>
              <span
                className={`shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${badgeClass}`}
              >
                Glossary
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed font-normal m-0">
              {entry.shortDefinition}
            </p>
            <div className="mt-3 pt-2.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
              <a
                href={glossaryHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`underline underline-offset-2 ${linkClass}`}
              >
                View in Glossary →
              </a>
              {inDashboard && (
                <a
                  href={kbHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-300 hover:text-white underline underline-offset-2"
                >
                  View Related Articles ↗
                </a>
              )}
            </div>
          </div>,
          document.body
        )}
    </span>
  )
}
