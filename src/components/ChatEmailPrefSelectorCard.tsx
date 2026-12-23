'use client'

import { useState } from 'react'
import {
  CHAT_EMAIL_PREF_OPTIONS,
  type ChatEmailNotificationPref,
} from '@/lib/chat-preferences'
import { updateChatEmailNotificationPreference } from '@/app/dashboard/messaging-actions'

export default function ChatEmailPrefSelectorCard({
  initialPref,
}: {
  initialPref: ChatEmailNotificationPref
}) {
  const [selectedPref, setSelectedPref] =
    useState<ChatEmailNotificationPref>(initialPref)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  const handleSelect = async (nextPref: ChatEmailNotificationPref) => {
    if (saving || nextPref === selectedPref) return
    setSelectedPref(nextPref)
    setSaving(true)
    setStatusMsg(null)
    const res = await updateChatEmailNotificationPreference(nextPref)
    if (res.ok) {
      setStatusMsg({
        type: 'ok',
        text: 'Secure Chat email alert preference saved.',
      })
    } else {
      setStatusMsg({
        type: 'err',
        text: res.error || 'Could not update preference.',
      })
    }
    setSaving(false)
  }

  return (
    <div
      data-chat-email-pref-card="true"
      className="pt-4 border-t border-slate-800 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[14px] font-semibold text-slate-100">
            Secure Chat Email Alerts
          </p>
          <p className="text-[13px] text-slate-400 mt-0.5">
            First-unread smart throttling: you only receive one email per thread until you open and read it in Special Sauce.
          </p>
        </div>
        {saving && (
          <span className="ss-pill-sky">Saving...</span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {CHAT_EMAIL_PREF_OPTIONS.map((opt) => {
          const active = selectedPref === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              disabled={saving}
              onClick={() => handleSelect(opt.value)}
              className={`text-left rounded-xl border p-3.5 transition cursor-pointer space-y-1 ${
                active
                  ? 'border-sky-500/60 bg-sky-500/10 ss-rail-sky'
                  : 'border-slate-800 bg-[#0b1220] hover:border-slate-700'
              }`}
            >
              <span
                className={`block text-[13px] font-semibold ${
                  active ? 'text-sky-300' : 'text-slate-200'
                }`}
              >
                {opt.label}
              </span>
              <span className="block text-[13px] text-slate-400 leading-snug">
                {opt.description}
              </span>
            </button>
          )
        })}
      </div>

      {statusMsg && (
        <p
          className={`text-[13px] font-medium ${
            statusMsg.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {statusMsg.text}
        </p>
      )}
    </div>
  )
}
