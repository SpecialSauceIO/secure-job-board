'use client'

import { useState } from 'react'
import { submitSafetyReport } from '@/app/dashboard/actions'

const REPORT_REASONS: Record<string, string[]> = {
  application: [
    'Misrepresented Skills, Experience, or Credentials',
    'Prompt Injection / TrueFit Score™ Manipulation Attempt',
    'Off-Platform Contact Lure or Solicitation',
    'Spam, Duplicate Account, or Abusive Conduct',
  ],
  candidate: [
    'Suspected Fake Profile or Misrepresented Credentials',
    'Adversarial Bio / Keyword Stuffing Manipulation',
    'Spam or Policy Violation',
  ],
  pitch: [
    'Ghost Role or Inaccurate Compensation Band',
    'Off-Platform Lure (WhatsApp / Telegram / Wire Request)',
    'Unverified Third-Party Headhunter / Recruiting Spam',
    'Unprofessional or Abusive Communication',
  ],
  job: [
    'Suspected Ghost Job / No Active Hiring Intent',
    'Misleading Compensation or Work Model',
    'Request for Personal Contact Info or Off-Platform Payment',
  ],
}

export default function SafetyReportButton({
  targetType,
  referenceId,
  compact = true,
}: {
  targetType: 'application' | 'pitch' | 'job' | 'candidate'
  referenceId: string
  compact?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const reasons = REPORT_REASONS[targetType] || REPORT_REASONS.application

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason) return
    setIsSubmitting(true)
    setErrorMsg(null)
    const res: any = await submitSafetyReport({
      targetType,
      referenceId,
      reason,
      details,
    })
    setIsSubmitting(false)
    if (res?.error) {
      setErrorMsg(res.error)
    } else {
      setSubmittedTicket(res?.ticketId || 'Submitted')
      setTimeout(() => {
        setIsOpen(false)
      }, 2000)
    }
  }

  if (submittedTicket && !isOpen) {
    return (
      <span
        title="Trust & Safety team notified"
        className="ss-pill-rose font-mono"
      >
        ⚑ Reported ({submittedTicket})
      </span>
    )
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev)
          if (!reason) setReason(reasons[0])
        }}
        title={`Report this item (${referenceId}) to Trust & Safety`}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b1220] hover:bg-rose-500/[0.12] hover:border-rose-500/40 text-slate-300 hover:text-rose-300 font-semibold transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[13px]' : 'px-3 py-1.5 text-[14px]'
        }`}
      >
        <span>⚑</span>
        <span>Report</span>
      </button>

      {isOpen && (
        <div className="mt-2 p-4 rounded-xl bg-[#0f172a] border border-slate-800 ss-rail-rose space-y-3 text-left z-30 min-w-[290px] sm:min-w-[350px]">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <span className="text-[13px] font-semibold text-rose-300">
              ⚑ Trust &amp; Safety Report <span className="font-mono text-slate-300">({referenceId})</span>
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close safety report"
              className="text-[13px] font-semibold text-slate-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>

          {submittedTicket ? (
            <div className="p-3 rounded-lg bg-emerald-500/[0.12] border border-emerald-500/30 text-[13px] font-medium text-emerald-200">
              ✓ Report logged (<span className="font-mono">{submittedTicket}</span>). Our Trust &amp; Safety team will review Ref <span className="font-mono">{referenceId}</span>.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Reason for Flagging
                </label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b1220] px-3 py-2 text-[14px] text-white focus:border-rose-400 focus:outline-none"
                >
                  {reasons.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-300 mb-1.5">
                  Optional Details
                </label>
                <input
                  type="text"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Brief context for Trust & Safety..."
                  className="w-full rounded-lg border border-slate-700 bg-[#0b1220] px-3 py-2 text-[15px] text-white placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <p className="text-[13px] font-medium text-rose-300">{errorMsg}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#0b1220] text-slate-300 text-[13px] font-semibold hover:text-white cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-[13px] font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
