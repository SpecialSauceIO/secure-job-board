'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { submitQuickFeedbackReliable } from '@/app/dashboard/feedback-actions'
import type { SystemStatusBanner } from '@/lib/ops-bridge'

export default function QuickFeedbackWidget({
  activeBanner,
}: {
  activeBanner?: SystemStatusBanner | null
}) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const [feedbackType, setFeedbackType] = useState<'Bug' | 'UX Idea' | 'Praise'>(
    'Bug'
  )
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [resultMsg, setResultMsg] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!notes.trim()) return

    setIsSubmitting(true)
    setResultMsg(null)

    const formData = new FormData()
    formData.append('feedback_type', feedbackType)
    formData.append('notes', notes.trim())
    formData.append('page_url', pathname || '/dashboard')
    formData.append(
      'user_agent',
      typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown Browser'
    )

    const res = await submitQuickFeedbackReliable(formData)

    if (res?.error) {
      setResultMsg({ type: 'error', text: res.error })
      setIsSubmitting(false)
      return
    }

    setResultMsg({
      type: 'success',
      text: `Delivered (${res.referenceId}) to ${
        res.deliveredTo || 'inbox'
      }! Thank you for helping improve Special Sauce.`,
    })
    setNotes('')
    setIsSubmitting(false)

    setTimeout(() => {
      setIsOpen(false)
      setResultMsg(null)
    }, 2600)
  }

  return (
    <div className="relative">
      {/* Compact Top Navbar Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev)
          setResultMsg(null)
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/[0.12] hover:bg-amber-500/20 text-amber-300 border border-amber-500/35 text-[13px] font-semibold transition-colors cursor-pointer"
        title="Report a bug or share quick feedback (Auto-attaches current page URL)"
      >
        <span>🐞</span>
        <span className="hidden sm:inline">Feedback</span>
        {activeBanner?.active && (
          <span
            className={`w-2 h-2 rounded-full animate-pulse ${
              activeBanner.severity === 'outage'
                ? 'bg-rose-400'
                : activeBanner.severity === 'degraded'
                ? 'bg-amber-400'
                : 'bg-sky-400'
            }`}
          />
        )}
      </button>

      {/* Popover Telemetry Feedback Form */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#0f172a] rounded-xl border border-slate-800 p-4 z-50">
            <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
              <div className="min-w-0">
                <h4 className="text-[14px] font-semibold text-white flex items-center gap-1.5">
                  <span>Quick Feedback</span>
                </h4>
                <p className="text-[13px] text-slate-400 mt-0.5 truncate">
                  Page:{' '}
                  <code className="font-mono text-sky-400">
                    {pathname || '/dashboard'}
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close feedback popover"
                className="w-7 h-7 rounded-lg bg-[#0b1220] hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center text-[13px] font-semibold cursor-pointer shrink-0 transition-colors"
              >
                ✕
              </button>
            </div>

            {/* PROACTIVE TICKET DEFLECTOR WHEN AN INCIDENT BANNER IS ACTIVE */}
            {activeBanner?.active && (
              <div
                className={`mb-3 p-3 rounded-xl border border-slate-800 bg-[#0b1220] text-left space-y-1.5 ${
                  activeBanner.severity === 'outage'
                    ? 'ss-rail-rose'
                    : activeBanner.severity === 'degraded'
                    ? 'ss-rail-amber'
                    : 'ss-rail-sky'
                }`}
              >
                <div className="text-[13px] font-semibold flex items-center justify-between gap-2">
                  <span
                    className={
                      activeBanner.severity === 'outage'
                        ? 'text-rose-300'
                        : activeBanner.severity === 'degraded'
                        ? 'text-amber-300'
                        : 'text-sky-300'
                    }
                  >
                    {activeBanner.severity === 'outage'
                      ? 'Active Service Outage'
                      : activeBanner.severity === 'degraded'
                      ? 'Known Issue In Progress'
                      : 'Scheduled Maintenance Notice'}
                  </span>
                  {activeBanner.incident_ref && (
                    <span className="font-mono text-[13px] px-2 py-0.5 rounded bg-[#0f172a] border border-slate-700 text-slate-300">
                      {activeBanner.incident_ref}
                    </span>
                  )}
                </div>
                <p className="text-[14px] font-semibold text-white leading-snug">
                  {activeBanner.title}
                </p>
                <p className="text-[13px] text-slate-300 leading-relaxed">
                  {activeBanner.message}
                </p>
                <p className="text-[13px] text-slate-400 pt-1">
                  ✓ Our team is already resolving this—no need to submit a duplicate ticket unless reporting a separate issue.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0b1220] border border-slate-800">
                {(['Bug', 'UX Idea', 'Praise'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFeedbackType(t)}
                    className={`py-1.5 px-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                      feedbackType === t
                        ? 'bg-[#0077D4] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t === 'Bug'
                      ? 'Bug'
                      : t === 'UX Idea'
                      ? 'Idea'
                      : 'Praise'}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What happened or what can we make better on this page?"
                required
                className="w-full rounded-lg border border-slate-700 bg-[#0b1220] focus:border-sky-500 focus:outline-none p-3 text-[15px] text-white placeholder:text-slate-500"
              />

              {resultMsg && (
                <div
                  className={`p-3 rounded-lg text-[13px] font-medium leading-relaxed border ${
                    resultMsg.type === 'error'
                      ? 'bg-rose-500/[0.12] text-rose-200 border-rose-500/30'
                      : 'bg-emerald-500/[0.12] text-emerald-200 border-emerald-500/30'
                  }`}
                >
                  {resultMsg.text}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-mono text-[13px] text-slate-400">
                  {notes.trim().length} chars
                </span>
                <button
                  type="submit"
                  disabled={isSubmitting || !notes.trim()}
                  className="px-4 py-2 rounded-lg bg-[#0077D4] hover:bg-sky-500 text-white text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Sending...' : 'Send Report →'}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
