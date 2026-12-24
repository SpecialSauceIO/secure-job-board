'use client'

import { useState } from 'react'
import { confirmProposedInterviewSlotAction } from '@/app/dashboard/employer-ats-wave2-actions'
import {
  DirectInterviewRecord,
  getMeetingFormatLabel,
} from '@/lib/interview-calendar'

export default function ProfessionalInterviewSlotCard({
  applicationId,
  initialInterview,
  roleTitle,
  companyName,
  onInterviewUpdated,
}: {
  applicationId: string
  initialInterview: DirectInterviewRecord
  roleTitle?: string
  companyName?: string
  onInterviewUpdated?: (nextInterview: DirectInterviewRecord) => void
}) {
  const [interview, setInterview] = useState<DirectInterviewRecord>(initialInterview)
  const [confirmingSlotId, setConfirmingSlotId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const displayRole = roleTitle || interview.roleTitle || 'Open Role'
  const displayCompany = companyName || interview.employerOrgName || 'Verified Employer'
  const formatLabel = getMeetingFormatLabel(interview.meetingFormat)

  const handleConfirmSlot = async (slotId: string) => {
    setConfirmingSlotId(slotId)
    setFeedback(null)
    try {
      const res = await confirmProposedInterviewSlotAction({
        applicationId,
        slotId,
      })
      if (!res.ok || !res.interview) {
        setFeedback({ type: 'err', text: res.error || 'Could not confirm this interview slot.' })
      } else {
        setInterview(res.interview)
        onInterviewUpdated?.(res.interview)
        setFeedback({
          type: 'ok',
          text: `Interview confirmed for ${res.interview.confirmedSlot?.displayLabel || 'your selected time'}. Calendar invites (.ics) have been emailed to you and the hiring team.`,
        })
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error confirming interview slot.' })
    } finally {
      setConfirmingSlotId(null)
    }
  }

  if (interview.status === 'confirmed' && interview.confirmedSlot) {
    return (
      <div
        data-pro-interview-card="confirmed"
        className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="ss-pill-emerald">✓ Interview Confirmed (.ics Emailed)</span>
            <span className="ss-pill-slate">
              {formatLabel} · {interview.durationMinutes} min
            </span>
          </div>
          <span className="text-[13px] text-slate-400">{interview.timezone}</span>
        </div>
        <div>
          <h3 className="text-[16px] font-semibold text-white">
            {displayRole} · {displayCompany}
          </h3>
          <p className="text-[15px] font-semibold text-emerald-300 mt-1">
            {interview.confirmedSlot.displayLabel}
          </p>
        </div>
        <p className="text-[14px] text-slate-300 break-all">
          <strong className="text-slate-200">Meeting Details:</strong> {interview.meetingLocation}
        </p>
        {interview.prepNote && (
          <p className="text-[13px] text-slate-400 leading-relaxed">
            <strong className="text-slate-200">Prep Note:</strong> {interview.prepNote}
          </p>
        )}
        {feedback && (
          <p
            className={`text-[13px] font-medium ${
              feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>
    )
  }

  const slots = Array.isArray(interview.proposedSlots) ? interview.proposedSlots : []
  if (slots.length === 0) return null

  return (
    <div
      data-pro-interview-card="proposed"
      className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="ss-pill-sky">Action Needed · Pick Interview Time</span>
            <span className="ss-pill-slate">
              {formatLabel} · {interview.durationMinutes} min
            </span>
          </div>
          <h3 className="text-[17px] font-semibold text-white pt-1">
            {displayRole} · {displayCompany}
          </h3>
          <p className="text-[14px] text-slate-300">
            Choose one of the proposed times below. Confirming locks the slot and emails a calendar invite (.ics) to both sides automatically.
          </p>
        </div>
        <span className="text-[13px] font-mono text-slate-400 shrink-0">
          {interview.timezone}
        </span>
      </div>

      {interview.prepNote && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-3 text-[13px] text-slate-300">
          <strong className="text-slate-100">Prep Note:</strong> {interview.prepNote}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {slots.map((slot, idx) => {
          const isBusy = confirmingSlotId === slot.id
          return (
            <div
              key={slot.id}
              className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <span className="text-[13px] font-semibold text-sky-400">
                  Option {idx + 1}
                </span>
                <p className="text-[15px] font-semibold text-white leading-snug">
                  {slot.displayLabel}
                </p>
                <p className="text-[13px] text-slate-400">
                  {formatLabel} · {interview.durationMinutes} min
                </p>
              </div>
              <button
                type="button"
                data-confirm-interview-slot={slot.id}
                disabled={Boolean(confirmingSlotId)}
                onClick={() => handleConfirmSlot(slot.id)}
                className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-2 text-[13px] font-semibold text-white transition cursor-pointer"
              >
                {isBusy ? 'Confirming...' : 'Confirm Time Slot'}
              </button>
            </div>
          )
        })}
      </div>

      {feedback && (
        <p
          className={`text-[13px] font-medium ${
            feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  )
}
