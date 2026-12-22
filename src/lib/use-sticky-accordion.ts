'use client'

import { useCallback, useRef, useState, type RefObject } from 'react'

export function measureWindowStickyHeaderBottom(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 128
  let maxBottom = 0
  const candidates = document.querySelectorAll('header, nav')
  for (const el of Array.from(candidates)) {
    const style = window.getComputedStyle(el)
    if (style.position !== 'sticky' && style.position !== 'fixed') continue
    if (style.display === 'none' || style.visibility === 'hidden') continue
    const rect = el.getBoundingClientRect()
    if (rect.height <= 0) continue
    if (rect.top <= 80 && rect.bottom > maxBottom) {
      maxBottom = rect.bottom
    }
  }
  return Math.max(maxBottom, 128)
}

export interface UseExclusiveStickyAccordionOptions<T extends string> {
  initialOpenKey?: T | null | (() => T | null)
  scrollContainerRef?: RefObject<HTMLElement | null>
  stickyHeaderRef?: RefObject<HTMLElement | null>
  extraOffsetPx?: number
}

export function useExclusiveStickyAccordion<T extends string>(
  options: UseExclusiveStickyAccordionOptions<T> = {}
) {
  const {
    initialOpenKey = null,
    scrollContainerRef,
    stickyHeaderRef,
    extraOffsetPx,
  } = options

  const [openKey, setOpenKey] = useState<T | null>(initialOpenKey)
  const panelRefs = useRef<Partial<Record<T, HTMLElement | null>>>({})
  const headerRefs = useRef<Partial<Record<T, HTMLElement | null>>>({})

  const scrollAfterLayout = useCallback(
    (key: T, next: T | null) => {
      if (typeof window === 'undefined') return
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const headerEl = headerRefs.current[key]
          const panelEl = panelRefs.current[key] || headerEl
          if (!headerEl || !panelEl) return

          const container = scrollContainerRef?.current || null
          const headerRect = headerEl.getBoundingClientRect()
          const panelRect = panelEl.getBoundingClientRect()

          if (container) {
            const containerRect = container.getBoundingClientRect()
            const stickyBottom = stickyHeaderRef?.current
              ? stickyHeaderRef.current.getBoundingClientRect().bottom
              : containerRect.top
            const safeTop =
              Math.max(containerRect.top, stickyBottom) + (extraOffsetPx ?? 16)

            if (next === null) {
              if (headerRect.top < safeTop) {
                container.scrollTo({
                  top: Math.max(0, container.scrollTop + (headerRect.top - safeTop)),
                  behavior: 'smooth',
                })
              }
              return
            }

            if (headerRect.top < safeTop) {
              container.scrollTo({
                top: Math.max(0, container.scrollTop + (headerRect.top - safeTop)),
                behavior: 'smooth',
              })
            } else if (
              panelRect.bottom > containerRect.bottom - 16 &&
              headerRect.top > safeTop
            ) {
              const neededDown = panelRect.bottom - (containerRect.bottom - 16)
              const maxDown = Math.max(0, headerRect.top - safeTop)
              const delta = Math.min(neededDown, maxDown)
              if (delta > 4) {
                container.scrollTo({
                  top: container.scrollTop + delta,
                  behavior: 'smooth',
                })
              }
            }
            return
          }

          // Window-scrolled page
          const safeTop = measureWindowStickyHeaderBottom() + (extraOffsetPx ?? 20)

          if (next === null) {
            if (headerRect.top < safeTop) {
              window.scrollTo({
                top: Math.max(0, window.scrollY + (headerRect.top - safeTop)),
                behavior: 'smooth',
              })
            }
            return
          }

          if (headerRect.top < safeTop) {
            window.scrollTo({
              top: Math.max(0, window.scrollY + (headerRect.top - safeTop)),
              behavior: 'smooth',
            })
          } else if (
            panelRect.bottom > window.innerHeight - 24 &&
            headerRect.top > safeTop
          ) {
            const neededDown = panelRect.bottom - (window.innerHeight - 24)
            const maxDown = Math.max(0, headerRect.top - safeTop)
            const delta = Math.min(neededDown, maxDown)
            if (delta > 4) {
              window.scrollTo({
                top: window.scrollY + delta,
                behavior: 'smooth',
              })
            }
          }
        })
      })
    },
    [scrollContainerRef, stickyHeaderRef, extraOffsetPx]
  )

  const toggleKey = useCallback(
    (key: T) => {
      setOpenKey((prev) => {
        const next = prev === key ? null : key
        scrollAfterLayout(key, next)
        return next
      })
    },
    [scrollAfterLayout]
  )

  const openOnly = useCallback(
    (key: T) => {
      setOpenKey(key)
      scrollAfterLayout(key, key)
    },
    [scrollAfterLayout]
  )

  const registerPanelRef = useCallback(
    (key: T) => (el: HTMLElement | null) => {
      panelRefs.current[key] = el
    },
    []
  )

  const registerHeaderRef = useCallback(
    (key: T) => (el: HTMLElement | null) => {
      headerRefs.current[key] = el
    },
    []
  )

  return {
    openKey,
    setOpenKey,
    toggleKey,
    openOnly,
    registerPanelRef,
    registerHeaderRef,
  }
}
