'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  inviteOrganizationSeat,
  removeOrganizationSeat,
} from '@/app/dashboard/actions'

export interface SeatMemberItem {
  id: string
  email: string
  role: 'owner' | 'hiring_manager' | 'bpo_partner'
  status: 'active' | 'invited'
  addedAt?: string
}

export default function EmployerTeamSeatsPanel({
  orgName,
  tier,
  tierLabel,
  maxSeats,
  initialSeats,
}: {
  orgName: string
  tier: 'free' | 'employer_base' | 'starter' | 'growth' | 'enterprise'
  tierLabel: string
  maxSeats: number
  initialSeats: SeatMemberItem[]
}) {
  const [seats, setSeats] = useState<SeatMemberItem[]>(initialSeats)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'hiring_manager' | 'bpo_partner'>('hiring_manager')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const seatsUsed = seats.length
  const isPaidWorkspace = tier !== 'free'
  const isUnlimitedSeats = isPaidWorkspace || maxSeats >= 999
  const canAddMoreSeats = isPaidWorkspace && seatsUsed < Math.max(maxSeats, 999)

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim()) return

    setIsSubmitting(true)
    setFeedback(null)

    const formData = new FormData()
    formData.append('email', inviteEmail.trim())
    formData.append('seat_role', inviteRole)

    const result = await inviteOrganizationSeat(formData)
    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
    } else if (result?.success && result.seats) {
      setSeats(result.seats)
      setInviteEmail('')
      setFeedback({
        type: 'success',
        text: result.message || 'Team / Recruiter seat invited and notified via email!',
      })
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }

    setIsSubmitting(false)
  }

  const handleRemoveSeat = async (seatId: string, email: string) => {
    setRemovingId(seatId)
    setFeedback(null)

    const result = await removeOrganizationSeat(seatId, email)
    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
    } else if (result?.success && result.seats) {
      setSeats(result.seats)
      setFeedback({
        type: 'success',
        text: `Removed ${email} from your organization seats.`,
      })
    }

    setRemovingId(null)
  }

  return (
    <div className="bg-[#0f172a] p-4 sm:p-6 md:p-8 rounded-2xl border border-slate-800 shadow-sm space-y-6">
      {/* Header & Live Seat Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-white">
              Team &amp; External Recruiter Seats
            </h2>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-extrabold">
              {isPaidWorkspace
                ? `${seatsUsed} Active ${seatsUsed === 1 ? 'Seat' : 'Seats'} • Unlimited ($0/user)`
                : `${seatsUsed} / 1 Admin Seat (Practice Mode)`}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Invite unlimited internal hiring managers, interviewers, HR/paperwork admins, or authorized external recruiters inside{' '}
            <strong className="text-slate-200">{orgName || 'your organization'}</strong> at $0/user.
          </p>
        </div>

        {!isPaidWorkspace ? (
          <Link
            href="/dashboard/employer/membership"
            className="shrink-0 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-500 transition-colors shadow-sm text-center"
          >
            Activate Base Workspace ($99/mo) →
          </Link>
        ) : null}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-xs font-bold border ${
            feedback.type === 'error'
              ? 'bg-rose-950/60 text-rose-200 border-rose-500/40'
              : 'bg-emerald-950/60 text-emerald-200 border-emerald-500/40'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Upgrade Callout for Practice Mode */}
      {!isPaidWorkspace && (
        <div className="p-5 rounded-xl bg-[#0b1220] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-white">
              Need to Add Unlimited Hiring Managers, Interviewers, or HR Admins?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Practice Mode includes 1 admin seat. Activate your{' '}
              <strong className="text-emerald-300">Base Workspace ($99/mo)</strong> to unlock{' '}
              <strong className="text-white">Unlimited Team Seats at $0/user</strong> with role permissions and per-seat calendar booking links.
            </p>
          </div>
          <Link
            href="/dashboard/employer/membership"
            className="shrink-0 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-500 transition-colors text-center shadow-sm"
          >
            Activate Base Workspace →
          </Link>
        </div>
      )}

      {/* Invite Form (Active on Paid Base Workspace) */}
      {isPaidWorkspace && (
        <form
          onSubmit={handleInviteSubmit}
          className="p-4 sm:p-5 rounded-xl bg-[#0b1220] border border-slate-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Invite Team Member or Recruiter Seat
            </span>
            <span className="text-xs font-bold text-emerald-400">
              Unlimited Team Seats Included ($0/user)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <input
                type="email"
                required
                disabled={!canAddMoreSeats || isSubmitting}
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com or recruiter@agency.com"
                className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm font-medium text-white focus:border-emerald-500 focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="sm:col-span-4">
              <select
                disabled={!canAddMoreSeats || isSubmitting}
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as 'hiring_manager' | 'bpo_partner')
                }
                className="w-full rounded-xl border border-slate-700 bg-[#020617] px-3.5 py-2.5 text-sm font-bold text-slate-200 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
              >
                <option value="hiring_manager">Internal Hiring Manager / Interviewer</option>
                <option value="bpo_partner">External Recruiting Partner</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={!canAddMoreSeats || isSubmitting}
                className="w-full h-full py-2.5 px-4 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-500 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Sending Invite...' : '+ Assign Seat ($0)'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Current Seats Roster */}
      <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden">
        {seats.map((seat) => (
          <div
            key={seat.id}
            className="p-4 bg-[#0b1220] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-extrabold text-xs shrink-0 ${
                  seat.role === 'owner'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : seat.role === 'bpo_partner'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                    : 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                }`}
              >
                {seat.email.substring(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-white">{seat.email}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border ${
                      seat.role === 'owner'
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        : seat.role === 'bpo_partner'
                        ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                    }`}
                  >
                    {seat.role === 'owner'
                      ? 'Owner / Full Access'
                      : seat.role === 'bpo_partner'
                      ? 'External Recruiter'
                      : 'Hiring Manager / Interviewer'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      seat.status === 'active'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {seat.status === 'active' ? '● Active Seat' : '● Invite Sent'}
                  </span>
                </div>
                {seat.addedAt && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Added {new Date(seat.addedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>

            {seat.role !== 'owner' && (
              <button
                type="button"
                disabled={removingId === seat.id}
                onClick={() => handleRemoveSeat(seat.id, seat.email)}
                className="self-end sm:self-auto px-3 py-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-rose-300 hover:border-rose-500/40 hover:bg-rose-950/40 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {removingId === seat.id ? 'Removing...' : 'Revoke Seat'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}