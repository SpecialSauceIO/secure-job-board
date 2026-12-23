'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  inviteOrganizationSeat,
  removeOrganizationSeat,
} from '@/app/dashboard/actions'

import {
  EmployerAtsRole,
  EMPLOYER_ATS_ROLES,
  getEmployerRoleMeta,
  normalizeEmployerAtsRole,
} from '@/lib/employer-rbac'

export interface SeatMemberItem {
  id: string
  email: string
  name?: string
  role: 'owner' | 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer' | 'bpo_partner'
  atsRole?: EmployerAtsRole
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
  const [inviteRole, setInviteRole] = useState<EmployerAtsRole>('hiring_manager')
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

  const getRolePillClass = (role: EmployerAtsRole) => {
    if (role === 'admin') return 'ss-pill-emerald'
    if (role === 'recruiter') return 'ss-pill-sky'
    if (role === 'hiring_manager') return 'ss-pill-amber'
    return 'ss-pill-slate'
  }

  return (
    <div className="bg-[#0f172a] p-5 sm:p-6 rounded-xl border border-slate-800 space-y-6">
      {/* Header & Live Seat Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-white">
              Team &amp; External Recruiter Seats
            </h2>
            <span className="ss-pill-emerald font-mono tabular-nums">
              {isPaidWorkspace
                ? `${seatsUsed} Active ${seatsUsed === 1 ? 'Seat' : 'Seats'} • Unlimited ($0/user)`
                : `${seatsUsed} / 1 Admin Seat (Practice Mode)`}
            </span>
          </div>
          <p className="text-[15px] text-slate-400 mt-1.5 leading-relaxed">
            Invite unlimited internal hiring managers, interviewers, HR/paperwork admins, or authorized external recruiters inside{' '}
            <strong className="text-slate-200">{orgName || 'your organization'}</strong> at{' '}
            <span className="font-mono tabular-nums text-slate-200">$0/user</span>.
          </p>
        </div>

        {!isPaidWorkspace ? (
          <Link
            href="/dashboard/employer/membership"
            className="shrink-0 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors text-center"
          >
            Activate Employer Workspace ($99/mo) →
          </Link>
        ) : null}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-medium border ${
            feedback.type === 'error'
              ? 'bg-rose-500/[0.12] text-rose-200 border-rose-500/30'
              : 'bg-emerald-500/[0.12] text-emerald-200 border-emerald-500/30'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Upgrade Callout for Practice Mode */}
      {!isPaidWorkspace && (
        <div className="p-5 rounded-xl bg-[#0b1220] border border-slate-800 ss-rail-amber flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-[15px] font-bold text-white">
              Need to Add Unlimited Hiring Managers, Interviewers, or HR Admins?
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Practice Mode includes <span className="font-mono tabular-nums">1</span> admin seat. Activate your{' '}
              <strong className="text-emerald-300">Employer Workspace ($99/mo)</strong> to unlock{' '}
              <strong className="text-white">Unlimited Team Seats at $0/user</strong> with role permissions and per-seat calendar booking links.
            </p>
          </div>
          <Link
            href="/dashboard/employer/membership"
            className="shrink-0 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors text-center"
          >
            Activate Employer Workspace →
          </Link>
        </div>
      )}

      {/* Invite Form (Active on Paid Employer Workspace) */}
      {isPaidWorkspace && (
        <form
          onSubmit={handleInviteSubmit}
          className="p-5 rounded-xl bg-[#0b1220] border border-slate-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
              Invite Team Member or Recruiter Seat
            </span>
            <span className="ss-pill-emerald">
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
                className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="sm:col-span-4">
              <select
                disabled={!canAddMoreSeats || isSubmitting}
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as EmployerAtsRole)
                }
                className="w-full rounded-lg border border-slate-800 bg-[#0b1220] px-3.5 py-2.5 text-[15px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
              >
                {EMPLOYER_ATS_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={!canAddMoreSeats || isSubmitting}
                className="w-full h-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Sending Invite...' : '+ Assign Seat ($0)'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Current Seats Roster */}
      <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-[#0f172a] overflow-hidden">
        {seats.map((seat) => {
          const resolvedRole = seat.atsRole || normalizeEmployerAtsRole(seat.role)
          const roleMeta = getEmployerRoleMeta(resolvedRole)
          return (
            <div
              key={seat.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#0b1220]/70 transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono font-bold text-[13px] shrink-0 ${
                    seat.role === 'owner'
                      ? 'bg-emerald-500/[0.12] text-emerald-300'
                      : seat.role === 'bpo_partner'
                      ? 'bg-amber-500/[0.12] text-amber-300'
                      : 'bg-sky-500/[0.12] text-sky-300'
                  }`}
                >
                  {seat.email.substring(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-semibold text-white truncate">{seat.email}</span>
                    <span className={getRolePillClass(resolvedRole)}>
                      {seat.role === 'owner' ? 'Admin (Owner)' : roleMeta.label}
                    </span>
                    <span
                      className={
                        seat.status === 'active' ? 'ss-pill-emerald' : 'ss-pill-amber'
                      }
                    >
                      {seat.status === 'active' ? 'Active Seat' : 'Invite Sent'}
                    </span>
                  </div>
                  {seat.addedAt && (
                    <p className="text-[13px] font-mono tabular-nums text-slate-400 mt-1">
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
                  className="self-end sm:self-auto px-3.5 py-1.5 rounded-lg border border-slate-800 bg-[#0b1220] text-slate-300 hover:text-rose-300 hover:border-rose-500/40 hover:bg-rose-500/[0.12] text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {removingId === seat.id ? 'Removing...' : 'Revoke Seat'}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}