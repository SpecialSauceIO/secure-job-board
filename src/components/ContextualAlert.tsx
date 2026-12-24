'use client'

import { useEffect, useRef } from 'react'

export type ContextualAlertType = 'error' | 'success' | 'info' | 'warning'

interface ContextualAlertProps {
  type: ContextualAlertType
  text?: string | null
  children?: React.ReactNode
  variant?: 'rail' | 'tinted'
  scrollIntoViewIfNeeded?: boolean
  className?: string
  'data-alert-scope'?: string
}

/**
 * Contextual inline alert/feedback banner co-located inside an accordion, capsule,
 * card, or form section. Automatically scrolls smoothly into view ONLY if the
 * newly rendered alert falls outside the visible viewport.
 */
export default function ContextualAlert({
  type,
  text,
  children,
  variant = 'rail',
  scrollIntoViewIfNeeded,
  className = '',
  'data-alert-scope': alertScope,
}: ContextualAlertProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const content = children ?? text
  const shouldScroll = scrollIntoViewIfNeeded ?? type === 'error'

  useEffect(() => {
    if (!shouldScroll || !content) return
    const el = ref.current
    if (!el || typeof window === 'undefined') return
    const rect = el.getBoundingClientRect()
    const inViewport = rect.top >= 76 && rect.bottom <= window.innerHeight - 20
    if (!inViewport) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [shouldScroll, type, text, content])

  if (!content) return null

  const railStyles: Record<ContextualAlertType, string> = {
    error: 'border-slate-800 bg-[#0f172a] ss-rail-rose text-rose-200',
    success: 'border-slate-800 bg-[#0f172a] ss-rail-emerald text-emerald-200',
    warning: 'border-slate-800 bg-[#0f172a] ss-rail-amber text-amber-200',
    info: 'border-slate-800 bg-[#0f172a] ss-rail-sky text-sky-200',
  }

  const tintedStyles: Record<ContextualAlertType, string> = {
    error: 'bg-rose-500/[0.12] border-rose-500/30 text-rose-200',
    success: 'bg-emerald-500/[0.12] border-emerald-500/30 text-emerald-200',
    warning: 'bg-amber-500/[0.12] border-amber-500/30 text-amber-200',
    info: 'bg-sky-500/[0.12] border-sky-500/30 text-sky-200',
  }

  const styleClass = variant === 'tinted' ? tintedStyles[type] : railStyles[type]

  return (
    <div
      ref={ref}
      role={type === 'error' ? 'alert' : 'status'}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
      data-contextual-alert={type}
      data-alert-scope={alertScope}
      className={`rounded-xl border px-4 py-3 text-[13px] font-medium leading-relaxed break-words [overflow-wrap:anywhere] ${styleClass} ${className}`}
    >
      {content}
    </div>
  )
}
