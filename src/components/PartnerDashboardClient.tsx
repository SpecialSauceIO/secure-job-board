'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type {
  InstitutionalBlockStatus,
  InstitutionalCollaborator,
  InstitutionalEntityIdType,
  InstitutionalOrgCategory,
  InstitutionalPackageKey,
} from '@/lib/ops-bridge'
import PartnerDomainChipManager from '@/components/PartnerDomainChipManager'
import PartnerBlockSettingsPanel from '@/components/PartnerBlockSettingsPanel'

export interface SafePartnerProRow {
  redemption_id: string
  email: string
  display_name: string
  redeemed_at: string
  expires_at: string
  status: 'active' | 'revoked' | 'expired'
  id_verified: boolean
  revoked_at: string | null
  revoked_reason: string | null
}

export interface SafePartnerEmpRow {
  redemption_id: string
  org_name: string
  official_domain: string
  contact_email: string
  redeemed_at: string
  status: 'active' | 'revoked'
  revoked_at: string | null
  revoked_reason: string | null
}

export interface SafePartnerBlockView {
  block_id: string
  viewer_role: 'owner' | 'coordinator'
  is_qa_test: boolean
  org_name: string
  org_category: InstitutionalOrgCategory
  official_domain: string
  website_url: string
  department_or_program: string
  street_address: string
  address_line2: string
  city: string
  state: string
  zip_code: string
  city_state: string
  contact_name: string
  contact_title: string
  contact_email: string
  contact_phone: string
  verification_url: string
  entity_identifier: string
  entity_identifier_type: InstitutionalEntityIdType
  package_key: InstitutionalPackageKey
  amount_cents: number
  pro_seats_total: number
  emp_passes_total: number
  pro_code: string | null
  emp_code: string | null
  pro_code_paused: boolean
  emp_code_paused: boolean
  pro_code_rotated_at: string | null
  emp_code_rotated_at: string | null
  revoked_codes: string[]
  revoked_codes_count: number
  allowed_email_domains: string[]
  allowed_employer_domains: string[]
  collaborators: InstitutionalCollaborator[]
  collaborator_cap: number
  status: InstitutionalBlockStatus
  paid_at: string | null
  approved_at: string | null
  refunded_at: string | null
  rejection_reason: string | null
  created_at: string
  pro_seats_claimed: number
  pro_identity_verified_count: number
  emp_passes_claimed: number
  pro_redemptions: SafePartnerProRow[]
  employer_redemptions: SafePartnerEmpRow[]
}

const PACKAGE_LABELS: Record<InstitutionalPackageKey, string> = {
  campus_pilot: 'Campus & Chapter Pilot ($2,250)',
  regional_pack: 'Regional Program Pack ($4,450)',
  workforce_board_pack: 'Workforce Board Pack ($9,450)',
}

function fmtShortDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/Chicago',
  })
}

export default function PartnerDashboardClient({
  blocks,
  userEmail,
  isPartnerOnly = false,
  isQaBypassViewer = false,
}: {
  blocks: SafePartnerBlockView[]
  userEmail: string
  isPartnerOnly?: boolean
  isQaBypassViewer?: boolean
}) {
  const router = useRouter()
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ blockId: string; type: 'ok' | 'err'; text: string } | null>(null)
  const [confirmRotate, setConfirmRotate] = useState<{ blockId: string; target: 'pro' | 'emp' } | null>(null)
  const [showRetiredCodes, setShowRetiredCodes] = useState<Record<string, boolean>>({})
  const [rosterTabs, setRosterTabs] = useState<Record<string, 'pro' | 'emp'>>({})
  const [rosterSearch, setRosterSearch] = useState<Record<string, string>>({})
  const [revokeTarget, setRevokeTarget] = useState<{
    blockId: string
    kind: 'pro' | 'emp'
    redemptionId: string
    label: string
  } | null>(null)
  const [revokeReason, setRevokeReason] = useState('')

  const copyText = (key: string, value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {})
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    }
  }

  const runManageAction = async (blockId: string, key: string, payload: Record<string, any>) => {
    setBusyKey(key)
    setFeedback(null)
    try {
      const res = await fetch('/api/institutional/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ block_id: blockId, ...payload }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.ok) {
        setFeedback({
          blockId,
          type: 'err',
          text: data?.error || 'Could not update institutional block.',
        })
      } else {
        setFeedback({
          blockId,
          type: 'ok',
          text: data.message || 'Updated successfully.',
        })
        setConfirmRotate(null)
        setRevokeTarget(null)
        setRevokeReason('')
        router.refresh()
      }
    } catch (err: any) {
      setFeedback({
        blockId,
        type: 'err',
        text: err?.message || 'Network error updating block.',
      })
    } finally {
      setBusyKey(null)
    }
  }

  const exportRosterCsv = (block: SafePartnerBlockView) => {
    const csvCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`
    const rows = [
      ['Type', 'Identifier / Email', 'Organization / Domain', 'Claimed Date', 'Window Ends', 'ID Shield', 'Status', 'Revoked Date', 'Revoked Reason'],
      ...block.pro_redemptions.map((r) => [
        'Professional Seat',
        r.email,
        r.display_name || '',
        r.redeemed_at,
        r.expires_at,
        r.id_verified ? 'Verified' : 'Pending',
        r.status === 'active' && Date.now() > Date.parse(r.expires_at || '') ? 'Stepped Down' : r.status,
        r.revoked_at || '',
        r.revoked_reason || '',
      ]),
      ...block.employer_redemptions.map((r) => [
        'Employer Pass',
        r.contact_email,
        `${r.org_name}${r.official_domain ? ` (${r.official_domain})` : ''}`,
        r.redeemed_at,
        'N/A',
        'Admin Required',
        r.status,
        r.revoked_at || '',
        r.revoked_reason || '',
      ]),
    ]
    const csvText = rows.map((row) => row.map(csvCell).join(',')).join('\n')
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `specialsauce-partner-roster-${block.block_id}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
            Institutional Partner Portal • License Roster &amp; Aggregate Outcomes
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            Institutional Seat Blocks &amp; Redemption Codes
          </h1>
          <p className="text-xs text-slate-400">
            Signed in as {userEmail} • FERPA &amp; WIOA Privacy By Design (license stewardship only — zero access to Private Resume Vaults, messages, or applications)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isPartnerOnly && (
            <Link
              href="/dashboard"
              className="rounded-xl border border-slate-700 bg-[#0f172a] hover:border-slate-500 px-4 py-2 text-xs font-bold text-slate-200 transition-colors"
            >
              ← Workspace Overview
            </Link>
          )}
          <Link
            href="/dashboard/partner/enroll"
            className="rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-black text-slate-950 transition-colors"
          >
            + Purchase Additional Seat Block
          </Link>
          <Link
            href="/dashboard/support?tab=security"
            className="rounded-xl border border-slate-800 bg-[#0b1220] hover:border-sky-500/50 px-4 py-2 text-xs font-bold text-sky-300 transition-colors"
          >
            Privacy &amp; Security Specs
          </Link>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0b1220] p-8 text-center space-y-4">
          <h2 className="text-lg font-bold text-white">No Institutional Seat Blocks Found</h2>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            No institutional seat blocks are linked to <strong className="text-slate-200">{userEmail}</strong> yet. Purchase a seat block directly or contact Special Sauce Operations through Support.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/dashboard/partner/enroll"
              className="inline-flex items-center rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-2.5 text-xs font-black text-slate-950 transition-colors"
            >
              + Purchase Seat Block
            </Link>
            <Link
              href="/dashboard/support"
              className="inline-flex items-center rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition-colors"
            >
              Contact Partner Support
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {blocks.map((block) => {
            const proRemaining = Math.max(0, block.pro_seats_total - block.pro_seats_claimed)
            const empRemaining = Math.max(0, block.emp_passes_total - block.emp_passes_claimed)
            const proInviteUrl = block.pro_code
              ? `https://www.specialsauce.io/signup?code=${encodeURIComponent(block.pro_code)}`
              : ''
            const empInviteUrl = block.emp_code
              ? `https://www.specialsauce.io/signup?code=${encodeURIComponent(block.emp_code)}`
              : ''
            const proInviteKit = block.pro_code
              ? [
                  `You are invited to join SpecialSauce.io — The World's First Secured Workforce Ecosystem™ — sponsored by ${block.org_name}.`,
                  ``,
                  `• 90 Days of Full Professional Access ($0 personal card required)`,
                  `• 15 Outbound Protected Applications/mo at 40%+ TrueFit Score™ + Private Resume Vault`,
                  `• Transitions automatically to $0/mo Explorer on Day 91 with zero surprise charges`,
                  ...(block.allowed_email_domains.length > 0
                    ? [`• Required Email Domain(s): ${block.allowed_email_domains.map((d) => '@' + d).join(', ')}`]
                    : []),
                  ``,
                  `Redemption Code: ${block.pro_code}`,
                  `Direct Activation Link: ${proInviteUrl}`,
                ].join('\n')
              : ''
            const empInviteKit = block.emp_code
              ? [
                  `${block.org_name} has sponsored a Founding Employer Pass for your organization on SpecialSauce.io — The World's First Secured Workforce Ecosystem™.`,
                  ``,
                  `• $25 Employer Verification Pass fee waived ($0 card required)`,
                  `• 1 Active Protected Role + up to 10 sponsored Verified Hiring Bridge applicant ID checks`,
                  `• $0 direct W-2 or 1099 / C2C hiring commissions — hire directly through your own HR workflow`,
                  ...(block.allowed_employer_domains.length > 0
                    ? [`• Invited Corporate Domain(s): ${block.allowed_employer_domains.map((d) => '@' + d).join(', ')}`]
                    : []),
                  ``,
                  `Employer Pass Code: ${block.emp_code}`,
                  `Direct Activation Link: ${empInviteUrl}`,
                ].join('\n')
              : ''
            const canManage = block.status === 'active' || block.status === 'paused'
            const isBlockOwner = block.viewer_role === 'owner'
            const showQaControls = Boolean(block.is_qa_test && isQaBypassViewer && isBlockOwner)
            const activeRosterTab = rosterTabs[block.block_id] || 'pro'
            const q = (rosterSearch[block.block_id] || '').trim().toLowerCase()

            const filteredPro = block.pro_redemptions.filter(
              (r) =>
                !q ||
                r.email.toLowerCase().includes(q) ||
                r.display_name.toLowerCase().includes(q) ||
                r.status.toLowerCase().includes(q)
            )
            const filteredEmp = block.employer_redemptions.filter(
              (r) =>
                !q ||
                r.org_name.toLowerCase().includes(q) ||
                r.official_domain.toLowerCase().includes(q) ||
                r.contact_email.toLowerCase().includes(q) ||
                r.status.toLowerCase().includes(q)
            )

            return (
              <div
                key={block.block_id}
                className="rounded-2xl border border-slate-800 bg-[#0b1220] p-6 space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-xl font-extrabold text-white">{block.org_name}</h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider border ${
                          block.status === 'active'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : block.status === 'pending_review'
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : block.status === 'paused'
                            ? 'border-slate-600 bg-slate-800 text-slate-300'
                            : block.status === 'rejected_refunded'
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                            : 'border-slate-700 bg-slate-800/80 text-slate-400'
                        }`}
                      >
                        {block.status === 'active'
                          ? 'Active & Unlocked'
                          : block.status === 'pending_review'
                          ? 'Pending Verification'
                          : block.status === 'paused'
                          ? 'Paused'
                          : block.status === 'rejected_refunded'
                          ? 'Refunded'
                          : 'Awaiting Payment'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {PACKAGE_LABELS[block.package_key]} • Block ID:{' '}
                      <code className="text-slate-300">{block.block_id}</code>
                      {block.revoked_codes_count > 0 && (
                        <>
                          {' '}
                          • Rotated Codes Retired: <span className="text-amber-300">{block.revoked_codes_count}</span>
                        </>
                      )}
                    </p>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => exportRosterCsv(block)}
                      className="rounded-xl border border-slate-700 bg-[#0f172a] hover:border-sky-400 px-3.5 py-2 text-xs font-bold text-sky-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Export Roster CSV ↓
                    </button>
                  )}
                </div>

                {feedback && feedback.blockId === block.block_id && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                      feedback.type === 'ok'
                        ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                        : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                {/* Status Banners */}
                {block.status === 'pending_review' && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-5 space-y-2">
                    <h3 className="text-sm font-extrabold text-amber-200">
                      Payment Received — Institutional Verification in Progress
                    </h3>
                    <p className="text-xs text-amber-100/90 leading-relaxed">
                      Your seat block and Founding Employer pass codes unlock automatically as soon as our operations team confirms your organization details (or a full refund is issued automatically if an organization does not meet institutional eligibility).
                    </p>
                  </div>
                )}

                {block.status === 'paused' && (
                  <div className="rounded-xl border border-slate-700 bg-[#0f172a] p-5 space-y-1.5">
                    <h3 className="text-sm font-bold text-white">Seat Block Currently Paused</h3>
                    <p className="text-xs text-slate-400">
                      New redemptions are temporarily paused. Already-verified participants keep their Verified Shields and active access. Contact Partner Support if you need to resume distribution.
                    </p>
                  </div>
                )}

                {block.status === 'rejected_refunded' && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 space-y-1.5">
                    <h3 className="text-sm font-bold text-rose-200">
                      Organization Not Eligible — Full Refund Issued
                    </h3>
                    <p className="text-xs text-rose-100/90 leading-relaxed">
                      Your payment has been refunded in full to the original payment method and redemption codes for this block have been disabled.
                      {block.rejection_reason ? ` Reason: ${block.rejection_reason}` : ''}
                    </p>
                  </div>
                )}

                {/* Utilization Metrics */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Seats Provisioned
                    </div>
                    <div className="text-2xl font-extrabold text-white mt-1">
                      {block.pro_seats_total}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{proRemaining} remaining</div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                      Seats Claimed
                    </div>
                    <div className="text-2xl font-extrabold text-sky-300 mt-1">
                      {block.pro_seats_claimed}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Active 90-day seats</div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      ID Checks Completed
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-300 mt-1">
                      {block.pro_identity_verified_count}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Verified Shields active</div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Employer Passes Claimed
                    </div>
                    <div className="text-2xl font-extrabold text-white mt-1">
                      {block.emp_passes_claimed} / {block.emp_passes_total}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{empRemaining} passes remaining</div>
                  </div>
                </div>

                {/* Active / Paused Codes + Leak Remediation Controls */}
                {canManage && block.pro_code && block.emp_code && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* SS-PRO Code Card */}
                      <div className="rounded-xl border border-sky-500/30 bg-[#0f172a] p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                              Participant Professional Code
                            </span>
                            {block.pro_code_paused && (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 uppercase">
                                Claims Paused
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {proRemaining} of {block.pro_seats_total} left
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#020617] px-3.5 py-2.5">
                          <code className="text-base font-extrabold tracking-wider text-sky-300">
                            {block.pro_code}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(`pro-${block.block_id}`, block.pro_code || '')}
                            className="rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 px-3 py-1 text-xs font-bold text-sky-200 cursor-pointer"
                          >
                            {copiedKey === `pro-${block.block_id}` ? 'Copied!' : 'Copy Code'}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmRotate({ blockId: block.block_id, target: 'pro' })}
                            disabled={busyKey !== null}
                            className="rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-300 cursor-pointer disabled:opacity-50"
                          >
                            Rotate Code
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              runManageAction(block.block_id, `pause-pro-${block.block_id}`, {
                                action: 'toggle_code_pause',
                                target: 'pro',
                                paused: !block.pro_code_paused,
                              })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer disabled:opacity-50"
                          >
                            {block.pro_code_paused ? 'Resume Claims' : 'Pause Claims'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(`pro-kit-${block.block_id}`, proInviteKit)}
                            className="rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-[11px] font-bold text-sky-300 cursor-pointer"
                          >
                            {copiedKey === `pro-kit-${block.block_id}`
                              ? '✓ Invite Kit Copied'
                              : 'Copy Participant Invite Kit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(`pro-url-${block.block_id}`, proInviteUrl)}
                            className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer ml-auto"
                          >
                            {copiedKey === `pro-url-${block.block_id}`
                              ? '✓ Link Copied'
                              : 'Copy Link →'}
                          </button>
                        </div>

                        {confirmRotate?.blockId === block.block_id && confirmRotate.target === 'pro' && (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-3 space-y-2 text-xs text-amber-200">
                            <p>
                              Rotating generates a new code immediately and permanently blocks the leaked code for new claims. Existing active participants keep their seats.
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  runManageAction(block.block_id, `rot-pro-${block.block_id}`, {
                                    action: 'rotate_code',
                                    target: 'pro',
                                  })
                                }
                                className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1 text-xs font-black text-slate-950 cursor-pointer"
                              >
                                {busyKey === `rot-pro-${block.block_id}` ? 'Rotating...' : 'Confirm Rotate SS-PRO'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRotate(null)}
                                className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
                              >
                                Keep Current
                              </button>
                            </div>
                          </div>
                        )}

                        <PartnerDomainChipManager
                          target="pro"
                          domains={block.allowed_email_domains}
                          canEdit={isBlockOwner}
                          busy={busyKey !== null}
                          onSaveDomains={(nextDomains) =>
                            runManageAction(block.block_id, `dom-pro-${block.block_id}`, {
                              action: 'update_allowed_domains',
                              target: 'pro',
                              domains: nextDomains,
                            })
                          }
                        />
                      </div>

                      {/* SS-EMP Code Card */}
                      <div className="rounded-xl border border-emerald-500/30 bg-[#0f172a] p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                              Hiring Partner Employer Pass Code
                            </span>
                            {block.emp_code_paused && (
                              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 uppercase">
                                Claims Paused
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {empRemaining} of {block.emp_passes_total} left
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#020617] px-3.5 py-2.5">
                          <code className="text-base font-extrabold tracking-wider text-emerald-300">
                            {block.emp_code}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(`emp-${block.block_id}`, block.emp_code || '')}
                            className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 px-3 py-1 text-xs font-bold text-emerald-200 cursor-pointer"
                          >
                            {copiedKey === `emp-${block.block_id}` ? 'Copied!' : 'Copy Code'}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmRotate({ blockId: block.block_id, target: 'emp' })}
                            disabled={busyKey !== null}
                            className="rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-[11px] font-bold text-amber-300 cursor-pointer disabled:opacity-50"
                          >
                            Rotate Code
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              runManageAction(block.block_id, `pause-emp-${block.block_id}`, {
                                action: 'toggle_code_pause',
                                target: 'emp',
                                paused: !block.emp_code_paused,
                              })
                            }
                            className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer disabled:opacity-50"
                          >
                            {block.emp_code_paused ? 'Resume Claims' : 'Pause Claims'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(`emp-kit-${block.block_id}`, empInviteKit)}
                            className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-300 cursor-pointer"
                          >
                            {copiedKey === `emp-kit-${block.block_id}`
                              ? '✓ Invite Kit Copied'
                              : 'Copy Employer Invite Kit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(`emp-url-${block.block_id}`, empInviteUrl)}
                            className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer ml-auto"
                          >
                            {copiedKey === `emp-url-${block.block_id}`
                              ? '✓ Link Copied'
                              : 'Copy Link →'}
                          </button>
                        </div>

                        {confirmRotate?.blockId === block.block_id && confirmRotate.target === 'emp' && (
                          <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-3 space-y-2 text-xs text-amber-200">
                            <p>
                              Rotating generates a new Employer Pass code immediately and permanently blocks the leaked code for new claims. Existing active employer passes stay intact.
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  runManageAction(block.block_id, `rot-emp-${block.block_id}`, {
                                    action: 'rotate_code',
                                    target: 'emp',
                                  })
                                }
                                className="rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1 text-xs font-black text-slate-950 cursor-pointer"
                              >
                                {busyKey === `rot-emp-${block.block_id}` ? 'Rotating...' : 'Confirm Rotate SS-EMP'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRotate(null)}
                                className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
                              >
                                Keep Current
                              </button>
                            </div>
                          </div>
                        )}

                        <PartnerDomainChipManager
                          target="emp"
                          domains={block.allowed_employer_domains}
                          canEdit={isBlockOwner}
                          busy={busyKey !== null}
                          onSaveDomains={(nextDomains) =>
                            runManageAction(block.block_id, `dom-emp-${block.block_id}`, {
                              action: 'update_allowed_domains',
                              target: 'emp',
                              domains: nextDomains,
                            })
                          }
                        />
                      </div>
                    </div>

                    {/* Collapsible Retired / Rotated Codes Disclosure */}
                    {block.revoked_codes.length > 0 && (
                      <div className="rounded-xl border border-slate-800 bg-[#0f172a] px-4 py-3 space-y-2">
                        <button
                          type="button"
                          onClick={() =>
                            setShowRetiredCodes((prev) => ({
                              ...prev,
                              [block.block_id]: !prev[block.block_id],
                            }))
                          }
                          className="w-full flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                        >
                          <span>Retired / Rotated Codes ({block.revoked_codes.length})</span>
                          <span className="text-[11px] text-slate-400">
                            {showRetiredCodes[block.block_id] ? 'Hide ▲' : 'Show ▼'}
                          </span>
                        </button>
                        {showRetiredCodes[block.block_id] && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {block.revoked_codes.map((code) => (
                              <span
                                key={code}
                                className="rounded-md border border-slate-700 bg-[#020617] px-2.5 py-1 font-mono text-[11px] text-slate-400 line-through"
                              >
                                {code}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Strictly Gated QA Test Controls */}
                    {showQaControls && (
                      <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="text-xs font-extrabold text-sky-300 uppercase tracking-wider">
                            QA Test Controls
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Simulate participant or employer redemptions on this QA block to test roster search, CSV export, and Revoke &amp; Restore.
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              runManageAction(block.block_id, `qasim-pro-${block.block_id}`, {
                                action: 'qa_simulate_claim',
                                target: 'pro',
                              })
                            }
                            className="rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-sky-200 cursor-pointer"
                          >
                            + Simulate Pro Seat Claim
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              runManageAction(block.block_id, `qasim-emp-${block.block_id}`, {
                                action: 'qa_simulate_claim',
                                target: 'emp',
                              })
                            }
                            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 px-3 py-1.5 text-[11px] font-bold text-emerald-200 cursor-pointer"
                          >
                            + Simulate Employer Pass Claim
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Seat & Employer Pass Audit Roster Tabs */}
                    <div className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setRosterTabs((prev) => ({ ...prev, [block.block_id]: 'pro' }))
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                              activeRosterTab === 'pro'
                                ? 'bg-sky-500/20 border border-sky-500/40 text-sky-300'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Sponsored Professionals ({block.pro_seats_claimed} / {block.pro_seats_total})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRosterTabs((prev) => ({ ...prev, [block.block_id]: 'emp' }))
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                              activeRosterTab === 'emp'
                                ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            Sponsored Employers ({block.emp_passes_claimed} / {block.emp_passes_total})
                          </button>
                        </div>

                        <input
                          type="text"
                          value={rosterSearch[block.block_id] || ''}
                          onChange={(e) =>
                            setRosterSearch((prev) => ({
                              ...prev,
                              [block.block_id]: e.target.value,
                            }))
                          }
                          placeholder={
                            activeRosterTab === 'pro'
                              ? 'Search participant email...'
                              : 'Search org, domain, or admin email...'
                          }
                          className="w-full sm:w-64 rounded-lg border border-slate-700 bg-[#020617] px-3 py-1.5 text-xs text-white placeholder-slate-500"
                        />
                      </div>

                      {/* Inline Revoke Confirmation Bar */}
                      {revokeTarget && revokeTarget.blockId === block.block_id && (
                        <div className="px-4 py-3 bg-rose-950/35 border-b border-rose-500/40 space-y-2">
                          <div className="text-xs font-bold text-rose-200">
                            Confirm Revoke &amp; Restore ({revokeTarget.label}):
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={revokeReason}
                              onChange={(e) => setRevokeReason(e.target.value)}
                              placeholder="Optional reason (e.g., Unauthorized claim from leaked code)"
                              className="flex-1 rounded-lg border border-rose-500/30 bg-[#020617] px-3 py-1.5 text-xs text-white placeholder-slate-500"
                            />
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() =>
                                runManageAction(block.block_id, `rev-${revokeTarget.redemptionId}`, {
                                  action:
                                    revokeTarget.kind === 'pro'
                                      ? 'revoke_pro_seat'
                                      : 'revoke_emp_pass',
                                  redemption_id: revokeTarget.redemptionId,
                                  reason: revokeReason,
                                })
                              }
                              className="rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-50 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                            >
                              {busyKey === `rev-${revokeTarget.redemptionId}`
                                ? 'Revoking...'
                                : 'Confirm Revoke & Restore +1'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRevokeTarget(null)
                                setRevokeReason('')
                              }}
                              className="text-xs text-slate-400 hover:text-white px-2 py-1 cursor-pointer"
                            >
                              Keep Active
                            </button>
                          </div>
                        </div>
                      )}

                      {activeRosterTab === 'pro' ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#0b1220] text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                              <tr>
                                <th className="px-4 py-2.5">Participant Email</th>
                                <th className="px-4 py-2.5">Claimed</th>
                                <th className="px-4 py-2.5">90-Day Ends</th>
                                <th className="px-4 py-2.5">ID Shield</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                              {filteredPro.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="px-4 py-6 text-xs text-slate-500 text-center">
                                    No Professional seat redemptions match your current view yet.
                                  </td>
                                </tr>
                              ) : (
                                filteredPro.map((row) => {
                                  const isExpired =
                                    row.status === 'active' &&
                                    Date.now() > Date.parse(row.expires_at || '')
                                  return (
                                    <tr key={row.redemption_id} className="hover:bg-slate-900/50">
                                      <td className="px-4 py-2.5 font-mono text-slate-200">
                                        {row.email}
                                      </td>
                                      <td className="px-4 py-2.5 text-slate-400">
                                        {fmtShortDate(row.redeemed_at)}
                                      </td>
                                      <td className="px-4 py-2.5 text-slate-400">
                                        {fmtShortDate(row.expires_at)}
                                      </td>
                                      <td className="px-4 py-2.5">
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                            row.id_verified
                                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                              : 'border-slate-700 bg-slate-800 text-slate-400'
                                          }`}
                                        >
                                          {row.id_verified ? 'Verified' : 'Pending'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-2.5">
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase border ${
                                            row.status === 'revoked'
                                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                              : isExpired
                                              ? 'border-slate-600 bg-slate-800 text-slate-300'
                                              : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                          }`}
                                        >
                                          {row.status === 'revoked'
                                            ? 'Revoked'
                                            : isExpired
                                            ? 'Stepped Down'
                                            : 'Active'}
                                        </span>
                                      </td>
                                      <td className="px-4 py-2.5 text-right">
                                        {row.status === 'active' && !isExpired ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setRevokeTarget({
                                                blockId: block.block_id,
                                                kind: 'pro',
                                                redemptionId: row.redemption_id,
                                                label: row.email,
                                              })
                                            }
                                            className="rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                                          >
                                            Revoke &amp; Restore Seat
                                          </button>
                                        ) : (
                                          <span className="text-[11px] text-slate-500">
                                            {row.revoked_reason || '—'}
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  )
                                })
                              )}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#0b1220] text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                              <tr>
                                <th className="px-4 py-2.5">Organization &amp; Domain</th>
                                <th className="px-4 py-2.5">Admin Email</th>
                                <th className="px-4 py-2.5">Claimed</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/80">
                              {filteredEmp.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="px-4 py-6 text-xs text-slate-500 text-center">
                                    No Employer Pass redemptions match your current view yet.
                                  </td>
                                </tr>
                              ) : (
                                filteredEmp.map((row) => (
                                  <tr key={row.redemption_id} className="hover:bg-slate-900/50">
                                    <td className="px-4 py-2.5">
                                      <div className="font-bold text-white">{row.org_name}</div>
                                      <div className="font-mono text-[11px] text-emerald-300">
                                        {row.official_domain}
                                      </div>
                                    </td>
                                    <td className="px-4 py-2.5 font-mono text-slate-300">
                                      {row.contact_email || '—'}
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-400">
                                      {fmtShortDate(row.redeemed_at)}
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase border ${
                                          row.status === 'revoked'
                                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                            : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                        }`}
                                      >
                                        {row.status === 'revoked' ? 'Revoked' : 'Active'}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5 text-right">
                                      {row.status === 'active' ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setRevokeTarget({
                                              blockId: block.block_id,
                                              kind: 'emp',
                                              redemptionId: row.redemption_id,
                                              label: `${row.org_name} (${row.official_domain})`,
                                            })
                                          }
                                          className="rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                                        >
                                          Revoke &amp; Restore Pass
                                        </button>
                                      ) : (
                                        <span className="text-[11px] text-slate-500">
                                          {row.revoked_reason || '—'}
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <PartnerBlockSettingsPanel
                      blockId={block.block_id}
                      viewerRole={block.viewer_role}
                      orgName={block.org_name}
                      officialDomain={block.official_domain}
                      websiteUrl={block.website_url}
                      entityIdentifier={block.entity_identifier}
                      entityIdentifierType={block.entity_identifier_type}
                      departmentOrProgram={block.department_or_program}
                      streetAddress={block.street_address}
                      addressLine2={block.address_line2}
                      city={block.city}
                      state={block.state}
                      zipCode={block.zip_code}
                      cityState={block.city_state}
                      contactName={block.contact_name}
                      contactTitle={block.contact_title}
                      contactEmail={block.contact_email}
                      contactPhone={block.contact_phone}
                      verificationUrl={block.verification_url}
                      collaborators={block.collaborators}
                      collaboratorCap={block.collaborator_cap}
                      busyKey={busyKey}
                      onRunAction={runManageAction}
                    />
                  </div>
                )}

                <div className="text-[11px] text-slate-500 border-t border-slate-800 pt-3">
                  FERPA &amp; WIOA Privacy-by-Design Boundary: This roster provides license stewardship only (participant email / employer domain, verification status, and seat controls). Individual Private Resume Vault files, confidential messages, job application histories, salary preferences, and perimeter Stripe Identity documents remain strictly isolated and inaccessible to sponsors.
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
