'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  inviteOrganizationSeat,
  removeOrganizationSeat,
} from '@/app/dashboard/actions'
import {
  createConflictRecusalAction,
  deleteCustomAtsRoleAction,
  getEmployerRbacPolicyAction,
  liftConflictRecusalAction,
  resetSeatPermissionOverridesAction,
  saveCustomAtsRoleAction,
  saveSeatPolicyAssignmentAction,
  type RbacTargetApplicationOption,
  type RbacTargetRoleOption,
} from '@/app/dashboard/employer-rbac-actions'
import {
  BUILT_IN_ROLE_CAPABILITIES,
  CUSTOM_ROLE_STARTER_TEMPLATES,
  EMPLOYER_ATS_ROLES,
  getEmployerRoleMeta,
  normalizeEmployerAtsRole,
  resolveEmployerSeatAccess,
  type CustomAtsRoleRecord,
  type EmployerAtsRole,
  type EmployerRbacPolicyVault,
  type EmployerSeatCapabilities,
  type ExternalApplicantChatCapability,
  type PipelineScopeCapability,
  type SeatPermissionOverrides,
} from '@/lib/employer-rbac'
import { deriveSeatReferralCode } from '@/lib/ats-channel-attribution'
import ContextualAlert from '@/components/ContextualAlert'
import {
  isBasicEmailSyntaxValid,
  isInstantBlockedEmployerDomain,
} from '@/lib/employer-domain-client'

export interface SeatMemberItem {
  id: string
  email: string
  name?: string
  role: 'owner' | 'admin' | 'recruiter' | 'hiring_manager' | 'interviewer' | 'bpo_partner'
  atsRole?: EmployerAtsRole
  status: 'active' | 'invited'
  addedAt?: string
}

type PanelSubTab = 'seats' | 'roles' | 'recusals'

interface CapabilityGroupMeta {
  id: string
  title: string
  items: Array<{
    key: keyof EmployerSeatCapabilities
    label: string
    hint: string
    kind: 'boolean' | 'pipelineScope' | 'externalChat'
  }>
}

const CAPABILITY_GROUPS: CapabilityGroupMeta[] = [
  {
    id: 'scope',
    title: '1 · Pipeline & Applicant Profile Scope',
    items: [
      {
        key: 'pipelineScope',
        label: 'Role & Applicant Profile Visibility',
        hint: 'All workspace roles or only assigned roles & stage handoffs.',
        kind: 'pipelineScope',
      },
    ],
  },
  {
    id: 'roles_directory',
    title: '2 · Roles & Talent Directory',
    items: [
      {
        key: 'canManageRolesAndTemplates',
        label: 'Manage Roles & Shared Templates',
        hint: 'Create/edit Protected Roles and save/delete org-shared Scorecard & Pre-ID Logistics templates.',
        kind: 'boolean',
      },
      {
        key: 'canSearchDirectoryAndInvite',
        label: 'Talent Directory & Outbound Invites',
        hint: 'Search the Talent Directory / On-File Archive and send outbound invitations.',
        kind: 'boolean',
      },
    ],
  },
  {
    id: 'evaluation',
    title: '3 · Evaluation & Pipeline Actions',
    items: [
      {
        key: 'canMoveStagesAndAssign',
        label: 'Move Stages, Schedule & Assign Handoffs',
        hint: 'Advance pipeline stages, send interview booking links, close roles, and assign seat handoffs.',
        kind: 'boolean',
      },
      {
        key: 'canSubmitScorecards',
        label: 'Submit Structured Scorecards',
        hint: 'Fill out and submit own Structured Interview Scorecards on accessible applicant profiles.',
        kind: 'boolean',
      },
      {
        key: 'canManageTeamScorecards',
        label: 'Manage Teammate Scorecards',
        hint: 'Remove submitted scorecards authored by other teammates.',
        kind: 'boolean',
      },
    ],
  },
  {
    id: 'chat',
    title: '4 · Secure Chat Access',
    items: [
      {
        key: 'externalApplicantChat',
        label: 'External Applicant Chat',
        hint: 'Send & Reply, Read-Only, or No Access for direct threads with applicants.',
        kind: 'externalChat',
      },
      {
        key: 'canAccessInternalGeneralAndDms',
        label: 'Hiring Team #general & 1-on-1 DMs',
        hint: 'Access internal #general workspace room and private 1-on-1 teammate DMs.',
        kind: 'boolean',
      },
      {
        key: 'canAccessApplicantHuddles',
        label: 'Internal Applicant Team Chats',
        hint: 'Join internal per-applicant Hiring Team chat channels on accessible applicant profiles.',
        kind: 'boolean',
      },
    ],
  },
  {
    id: 'offers_analytics',
    title: '5 · Offers, Compensation & Analytics',
    items: [
      {
        key: 'canViewCompensationAndOffers',
        label: 'View Compensation & Offer Terms',
        hint: 'View proposed salary/rate figures and formal offer details inside Applicant Profiles.',
        kind: 'boolean',
      },
      {
        key: 'canSendOffersAndExportPayroll',
        label: 'Send Offers & Export Payroll Packets',
        hint: 'Send digital e-sign W-2/1099 offers and export Ready-for-Payroll ZIP/CSV packets.',
        kind: 'boolean',
      },
      {
        key: 'canViewReportingStudio',
        label: 'Reporting Studio Analytics',
        hint: 'Access funnel conversion, source attribution, and hiring team analytics.',
        kind: 'boolean',
      },
      {
        key: 'canManageTeamAndBilling',
        label: 'Manage Team Seats, Roles & Billing',
        hint: 'Edit team seats, custom roles, per-seat overrides, recusals, and workspace billing.',
        kind: 'boolean',
      },
    ],
  },
]

export default function EmployerTeamSeatsPanel({
  organizationId = '',
  portalSlug = '',
  orgName,
  tier,
  maxSeats,
  initialSeats,
  initialVault,
  canManageTeam = true,
  embedded = false,
}: {
  organizationId?: string
  portalSlug?: string
  orgName: string
  tier: 'free' | 'employer_base' | 'starter' | 'growth' | 'enterprise'
  tierLabel: string
  maxSeats: number
  initialSeats: SeatMemberItem[]
  initialVault?: EmployerRbacPolicyVault
  canManageTeam?: boolean
  embedded?: boolean
}) {
  const [activeTab, setActiveTab] = useState<PanelSubTab>('seats')
  const [seats, setSeats] = useState<SeatMemberItem[]>(initialSeats)
  const [vault, setVault] = useState<EmployerRbacPolicyVault>(
    initialVault || {
      version: 1,
      organization_id: '',
      updated_at: new Date().toISOString(),
      customRoles: [],
      seatAssignments: {},
      recusals: [],
    }
  )
  const [roleOptions, setRoleOptions] = useState<RbacTargetRoleOption[]>([])
  const [applicationOptions, setApplicationOptions] = useState<RbacTargetApplicationOption[]>([])
  const [loadingPolicy, setLoadingPolicy] = useState(!initialVault)

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteEmailError, setInviteEmailError] = useState<string | null>(null)
  const [inviteRoleId, setInviteRoleId] = useState<string>('hiring_manager')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Per-seat expandable override drawer
  const [expandedSeatEmail, setExpandedSeatEmail] = useState<string | null>(null)
  const [draftSeatBaseRole, setDraftSeatBaseRole] = useState<Record<string, string>>({})
  const [draftSeatOverrides, setDraftSeatOverrides] = useState<
    Record<string, SeatPermissionOverrides>
  >({})
  const [savingSeatEmail, setSavingSeatEmail] = useState<string | null>(null)

  // Custom role builder form
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null)
  const [roleNameDraft, setRoleNameDraft] = useState('')
  const [roleDescDraft, setRoleDescDraft] = useState('')
  const [roleClonePreset, setRoleClonePreset] = useState<EmployerAtsRole>('interviewer')
  const [roleCapsDraft, setRoleCapsDraft] = useState<EmployerSeatCapabilities>({
    ...BUILT_IN_ROLE_CAPABILITIES.interviewer,
  })
  const [savingCustomRole, setSavingCustomRole] = useState(false)
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null)

  // Recusal registry form
  const [recusalSeatEmail, setRecusalSeatEmail] = useState<string>(
    initialSeats[0]?.email?.toLowerCase() || ''
  )
  const [recusalTargetType, setRecusalTargetType] = useState<'job' | 'application'>('application')
  const [recusalTargetId, setRecusalTargetId] = useState<string>('')
  const [recusalReason, setRecusalReason] = useState<string>('')
  const [savingRecusal, setSavingRecusal] = useState(false)
  const [liftingRecusalId, setLiftingRecusalId] = useState<string | null>(null)
  const [copiedRefSeatEmail, setCopiedRefSeatEmail] = useState<string | null>(null)

  const effectiveOrgId = organizationId || vault.organization_id || ''

  const handleCopySeatReferral = async (seatEmail: string, seatCode: string) => {
    if (!seatCode) return
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.specialsauce.io'
    const textToCopy = portalSlug
      ? `${origin}/careers/${encodeURIComponent(portalSlug)}?src=referral&ref=${encodeURIComponent(seatCode)}`
      : `?src=referral&ref=${encodeURIComponent(seatCode)}`
    await navigator.clipboard.writeText(textToCopy).catch(() => {})
    setCopiedRefSeatEmail(seatEmail)
    setTimeout(() => {
      setCopiedRefSeatEmail((cur) => (cur === seatEmail ? null : cur))
    }, 2500)
  }

  useEffect(() => {
    setSeats(initialSeats)
  }, [initialSeats])

  useEffect(() => {
    let active = true
    setLoadingPolicy(true)
    getEmployerRbacPolicyAction()
      .then((res) => {
        if (!active || !res.ok) return
        if (res.vault) setVault(res.vault)
        if (res.roleOptions) setRoleOptions(res.roleOptions)
        if (res.applicationOptions) setApplicationOptions(res.applicationOptions)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPolicy(false)
      })
    return () => {
      active = false
    }
  }, [])

  const seatsUsed = seats.length
  const isPaidWorkspace = tier !== 'free'
  const canAddMoreSeats = isPaidWorkspace && seatsUsed < Math.max(maxSeats, 999)

  const resolvedSeatMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveEmployerSeatAccess>>()
    for (const seat of seats) {
      const emailKey = seat.email.toLowerCase()
      const access = resolveEmployerSeatAccess({
        memberRole: seat.role,
        userId: seat.id,
        userEmail: emailKey,
        policyVault: vault,
      })
      map.set(emailKey, access)
    }
    return map
  }, [seats, vault])

  const seatsWithOverridesCount = useMemo(() => {
    let count = 0
    for (const acc of resolvedSeatMap.values()) {
      if (acc.overrideCount > 0) count++
    }
    return count
  }, [resolvedSeatMap])

  const openSeatCustomizer = (seat: SeatMemberItem) => {
    const emailKey = seat.email.toLowerCase()
    if (expandedSeatEmail === emailKey) {
      setExpandedSeatEmail(null)
      return
    }
    const access = resolvedSeatMap.get(emailKey)
    setDraftSeatBaseRole((prev) => ({
      ...prev,
      [emailKey]: access?.baseRoleId || normalizeEmployerAtsRole(seat.role),
    }))
    setDraftSeatOverrides((prev) => ({
      ...prev,
      [emailKey]: { ...(access?.overrides || {}) },
    }))
    setExpandedSeatEmail(emailKey)
  }

  const getBaseCapabilitiesForRoleId = (roleId: string): EmployerSeatCapabilities => {
    if (
      roleId === 'admin' ||
      roleId === 'recruiter' ||
      roleId === 'hiring_manager' ||
      roleId === 'interviewer'
    ) {
      return BUILT_IN_ROLE_CAPABILITIES[roleId]
    }
    const found = vault.customRoles.find((r) => r.id === roleId)
    return found ? found.capabilities : BUILT_IN_ROLE_CAPABILITIES.interviewer
  }

  const validateInviteEmailClient = (raw: string): string | null => {
    const trimmed = raw.trim().toLowerCase()
    if (!trimmed) return null
    if (!isBasicEmailSyntaxValid(trimmed)) {
      return 'Please enter a valid business email address (e.g., colleague@company.com or recruiter@agency.com).'
    }
    if (isInstantBlockedEmployerDomain(trimmed)) {
      return 'All team and consultant seats require a verified business email domain (e.g., colleague@company.com or recruiter@agency.com). Personal webmail, residential ISP, and disposable domains are not accepted—if bringing in an independent contractor without a business domain, invite a temporary alias on your company domain instead.'
    }
    return null
  }

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim() || !canManageTeam) return

    const clientDomainErr = validateInviteEmailClient(inviteEmail)
    if (clientDomainErr) {
      setInviteEmailError(clientDomainErr)
      setFeedback({ type: 'error', text: clientDomainErr })
      return
    }
    setInviteEmailError(null)

    setIsSubmitting(true)
    setFeedback(null)

    const matchedCustom = vault.customRoles.find((r) => r.id === inviteRoleId)
    const fallbackBuiltIn: EmployerAtsRole = matchedCustom
      ? matchedCustom.clonedFromPreset
      : normalizeEmployerAtsRole(inviteRoleId, 'hiring_manager')

    const formData = new FormData()
    formData.append('email', inviteEmail.trim())
    formData.append('seat_role', fallbackBuiltIn)

    const result = await inviteOrganizationSeat(formData)
    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
    } else if (result?.success && result.seats) {
      setSeats(result.seats)
      if (matchedCustom) {
        const assignRes = await saveSeatPolicyAssignmentAction({
          seatEmail: inviteEmail.trim().toLowerCase(),
          baseRoleId: matchedCustom.id,
          overrides: {},
        })
        if (assignRes.ok && assignRes.vault) setVault(assignRes.vault)
      }
      setInviteEmail('')
      setFeedback({
        type: 'success',
        text: result.message || 'Teammate invited and assigned to your workspace.',
      })
    }

    setIsSubmitting(false)
  }

  const handleRemoveSeat = async (seatId: string, email: string) => {
    if (!canManageTeam) return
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

  const handleQuickRoleChange = async (seat: SeatMemberItem, nextRoleId: string) => {
    if (!canManageTeam || seat.role === 'owner') return
    const emailKey = seat.email.toLowerCase()
    const currentOverrides =
      draftSeatOverrides[emailKey] ?? resolvedSeatMap.get(emailKey)?.overrides ?? {}
    setDraftSeatBaseRole((prev) => ({ ...prev, [emailKey]: nextRoleId }))
    setSavingSeatEmail(emailKey)
    setFeedback(null)
    const res = await saveSeatPolicyAssignmentAction({
      seatEmail: emailKey,
      seatUserId: seat.id,
      baseRoleId: nextRoleId,
      overrides: currentOverrides,
    })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not update seat role.' })
    } else if (res.vault) {
      setVault(res.vault)
      setFeedback({ type: 'success', text: `Updated role policy for ${seat.email}.` })
    }
    setSavingSeatEmail(null)
  }

  const handleSaveSeatOverrides = async (seat: SeatMemberItem) => {
    if (!canManageTeam) return
    const emailKey = seat.email.toLowerCase()
    const baseRoleId =
      seat.role === 'owner'
        ? 'admin'
        : draftSeatBaseRole[emailKey] ||
          resolvedSeatMap.get(emailKey)?.baseRoleId ||
          normalizeEmployerAtsRole(seat.role)
    const overrides = draftSeatOverrides[emailKey] || {}
    setSavingSeatEmail(emailKey)
    setFeedback(null)
    const res = await saveSeatPolicyAssignmentAction({
      seatEmail: emailKey,
      seatUserId: seat.id,
      baseRoleId,
      overrides,
    })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not save permission overrides.' })
    } else if (res.vault) {
      setVault(res.vault)
      setFeedback({
        type: 'success',
        text: `Saved granular permission policy for ${seat.email}.`,
      })
    }
    setSavingSeatEmail(null)
  }

  const handleResetSeatOverrides = async (seat: SeatMemberItem) => {
    if (!canManageTeam) return
    const emailKey = seat.email.toLowerCase()
    setSavingSeatEmail(emailKey)
    setFeedback(null)
    const res = await resetSeatPermissionOverridesAction({ seatEmail: emailKey })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not reset seat overrides.' })
    } else if (res.vault) {
      setVault(res.vault)
      setDraftSeatOverrides((prev) => ({ ...prev, [emailKey]: {} }))
      setFeedback({
        type: 'success',
        text: `Reset all custom overrides for ${seat.email} back to role defaults.`,
      })
    }
    setSavingSeatEmail(null)
  }

  const handleStartCustomRoleFromStarter = (starterKey: string) => {
    const tpl = CUSTOM_ROLE_STARTER_TEMPLATES.find((t) => t.key === starterKey)
    if (!tpl) return
    setEditingRoleId(null)
    setRoleNameDraft(tpl.name)
    setRoleDescDraft(tpl.description)
    setRoleClonePreset(tpl.clonedFromPreset)
    setRoleCapsDraft({ ...tpl.capabilities })
  }

  const handleEditCustomRole = (role: CustomAtsRoleRecord) => {
    setEditingRoleId(role.id)
    setRoleNameDraft(role.name)
    setRoleDescDraft(role.description)
    setRoleClonePreset(role.clonedFromPreset)
    setRoleCapsDraft({ ...role.capabilities })
  }

  const handleCloneCustomRole = (role: CustomAtsRoleRecord) => {
    setEditingRoleId(null)
    setRoleNameDraft(`${role.name} Copy`.slice(0, 48))
    setRoleDescDraft(role.description)
    setRoleClonePreset(role.clonedFromPreset)
    setRoleCapsDraft({ ...role.capabilities })
  }

  const handleSaveCustomRole = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManageTeam) return
    setSavingCustomRole(true)
    setFeedback(null)
    const res = await saveCustomAtsRoleAction({
      id: editingRoleId,
      name: roleNameDraft,
      description: roleDescDraft,
      clonedFromPreset: roleClonePreset,
      capabilities: roleCapsDraft,
    })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not save custom role.' })
    } else if (res.vault) {
      setVault(res.vault)
      setEditingRoleId(null)
      setRoleNameDraft('')
      setRoleDescDraft('')
      setRoleClonePreset('interviewer')
      setRoleCapsDraft({ ...BUILT_IN_ROLE_CAPABILITIES.interviewer })
      setFeedback({
        type: 'success',
        text: `Saved custom role "${res.role?.name || roleNameDraft}".`,
      })
    }
    setSavingCustomRole(false)
  }

  const handleDeleteCustomRole = async (roleId: string, roleName: string) => {
    if (!canManageTeam) return
    setDeletingRoleId(roleId)
    setFeedback(null)
    const res = await deleteCustomAtsRoleAction({ roleId })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not delete custom role.' })
    } else if (res.vault) {
      setVault(res.vault)
      const fallbackNote =
        res.reassignedCount && res.reassignedCount > 0
          ? ` ${res.reassignedCount} seat${res.reassignedCount === 1 ? '' : 's'} safely reassigned to Interviewer.`
          : ''
      setFeedback({
        type: 'success',
        text: `Deleted custom role "${roleName}".${fallbackNote}`,
      })
    }
    setDeletingRoleId(null)
  }

  const handleAssignRecusal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManageTeam || !recusalSeatEmail || !recusalTargetId) return
    setSavingRecusal(true)
    setFeedback(null)
    const matchedSeat = seats.find(
      (s) => s.email.toLowerCase() === recusalSeatEmail.toLowerCase()
    )
    const targetLabel =
      recusalTargetType === 'job'
        ? roleOptions.find((r) => r.id === recusalTargetId)?.title || 'Protected Role'
        : (() => {
            const app = applicationOptions.find((a) => a.id === recusalTargetId)
            return app ? `${app.applicantName} · ${app.roleTitle}` : 'Applicant Dossier'
          })()
    const res = await createConflictRecusalAction({
      seatEmail: recusalSeatEmail,
      seatUserId: matchedSeat?.id,
      seatName: matchedSeat?.name,
      targetType: recusalTargetType,
      targetId: recusalTargetId,
      targetLabel,
      reason: recusalReason,
    })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not assign recusal.' })
    } else if (res.vault) {
      setVault(res.vault)
      setRecusalTargetId('')
      setRecusalReason('')
      setFeedback({
        type: 'success',
        text: `Recusal recorded for ${recusalSeatEmail}. Access to dossier, scorecards, offers, and chat channels is now blocked.`,
      })
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('ss-rbac-refresh'))
      }
    }
    setSavingRecusal(false)
  }

  const handleLiftRecusal = async (recusalId: string) => {
    if (!canManageTeam) return
    setLiftingRecusalId(recusalId)
    setFeedback(null)
    const res = await liftConflictRecusalAction({ recusalId })
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error || 'Could not lift recusal.' })
    } else if (res.vault) {
      setVault(res.vault)
      setFeedback({
        type: 'success',
        text: 'Conflict-of-Interest recusal lifted. Standard seat permissions restored.',
      })
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('ss-rbac-refresh'))
      }
    }
    setLiftingRecusalId(null)
  }

  const getRolePillClass = (roleId: string, isCustom: boolean) => {
    if (isCustom) return 'ss-pill-sky'
    if (roleId === 'admin') return 'ss-pill-emerald'
    if (roleId === 'recruiter') return 'ss-pill-sky'
    if (roleId === 'hiring_manager') return 'ss-pill-amber'
    return 'ss-pill-slate'
  }

  return (
    <div
      data-rbac-policy-panel="true"
      className={
        embedded
          ? 'space-y-5'
          : 'bg-[#0f172a] p-5 sm:p-6 rounded-xl border border-slate-800 space-y-6'
      }
    >
      {/* Header (Standalone mode only) */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-white">
                Team Seats, Custom Roles &amp; Recusals
              </h2>
              <span className="ss-pill-emerald font-mono tabular-nums">
                {isPaidWorkspace
                  ? `${seatsUsed} Active ${seatsUsed === 1 ? 'Seat' : 'Seats'} · Unlimited ($0/user)`
                  : `${seatsUsed} / 1 Admin Seat (Free Test-Drive)`}
              </span>
            </div>
            <p className="text-[15px] text-slate-400 mt-1.5 leading-relaxed">
              Manage built-in presets, named custom roles, per-seat permission overrides, and Conflict-of-Interest recusals across{' '}
              <strong className="text-slate-200">{orgName || 'your workspace'}</strong>.
            </p>
          </div>
          {!isPaidWorkspace && (
            <Link
              href="/dashboard/employer/membership"
              className="shrink-0 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-[14px] font-semibold hover:bg-emerald-500 transition-colors text-center"
            >
              Activate Employer Workspace ($99/mo) →
            </Link>
          )}
        </div>
      )}

      {/* Top B2 KPI Summary Strip (4 Individual gap-4 Cards with 3px Left Accent Rails) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald p-4 space-y-1">
          <p className="text-[13px] font-medium text-slate-400">Active Seats</p>
          <p className="font-mono tabular-nums text-[28px] leading-tight font-bold text-white">
            {seatsUsed}
          </p>
          <p className="text-[13px] text-slate-500">
            {isPaidWorkspace ? 'Unlimited ($0/user)' : 'Free Test-Drive (1 seat)'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-4 space-y-1">
          <p className="text-[13px] font-medium text-slate-400">Custom Roles</p>
          <p className="font-mono tabular-nums text-[28px] leading-tight font-bold text-white">
            {vault.customRoles.length}
          </p>
          <p className="text-[13px] text-slate-500">+ 4 built-in presets</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-amber p-4 space-y-1">
          <p className="text-[13px] font-medium text-slate-400">Seats with Overrides</p>
          <p className="font-mono tabular-nums text-[28px] leading-tight font-bold text-white">
            {seatsWithOverridesCount}
          </p>
          <p className="text-[13px] text-slate-500">Granular per-seat tuning</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-rose p-4 space-y-1">
          <p className="text-[13px] font-medium text-slate-400">Active Conflict Blocks</p>
          <p className="font-mono tabular-nums text-[28px] leading-tight font-bold text-white">
            {vault.recusals.length}
          </p>
          <p className="text-[13px] text-slate-500">Conflict-of-interest locks</p>
        </div>
      </div>

      {/* Segmented Sub-View Switcher */}
      <div
        role="tablist"
        aria-label="Role Permissions and Conflict Block Sections"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-[#0b1220] p-1.5"
      >
        {(
          [
            { id: 'seats', label: 'Team Seats & Overrides', count: seatsUsed },
            { id: 'roles', label: 'Custom Roles Builder', count: vault.customRoles.length },
            {
              id: 'recusals',
              label: 'Conflict-of-Interest Blocks',
              count: vault.recusals.length,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-rbac-tab={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[14px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#0f172a] text-white border border-slate-800'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono tabular-nums px-2 py-0.5 rounded-full text-[13px] ${
                  active
                    ? tab.id === 'recusals'
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {loadingPolicy && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 text-[14px] text-slate-400">
          Loading encrypted workspace RBAC policy...
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: TEAM SEATS & PER-SEAT PERMISSION OVERRIDES                 */}
      {/* ================================================================= */}
      {activeTab === 'seats' && (
        <div className="space-y-4">
          {!embedded && isPaidWorkspace && canManageTeam && (
            <form
              onSubmit={handleInviteSubmit}
              className="p-4 rounded-xl bg-[#0b1220] border border-slate-800 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                  Invite Team Member or External Recruiter Seat
                </span>
                <span className="ss-pill-emerald">Unlimited Seats ($0/user)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <input
                    type="email"
                    required
                    disabled={!canAddMoreSeats || isSubmitting}
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value)
                      if (inviteEmailError) setInviteEmailError(null)
                    }}
                    onBlur={() => setInviteEmailError(validateInviteEmailClient(inviteEmail))}
                    placeholder="colleague@company.com or recruiter@agency.com"
                    className={`w-full rounded-lg border bg-[#020617] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-50 ${
                      inviteEmailError
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-slate-800 focus:border-emerald-500'
                    }`}
                  />
                </div>
                <div className="sm:col-span-4">
                  <select
                    disabled={!canAddMoreSeats || isSubmitting}
                    value={inviteRoleId}
                    onChange={(e) => setInviteRoleId(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#020617] px-3.5 py-2.5 text-[15px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                  >
                    <optgroup label="Built-In Role Presets">
                      {EMPLOYER_ATS_ROLES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </optgroup>
                    {vault.customRoles.length > 0 && (
                      <optgroup label="Named Custom Roles">
                        {vault.customRoles.map((cr) => (
                          <option key={cr.id} value={cr.id}>
                            {cr.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={!canAddMoreSeats || isSubmitting}
                    className="w-full h-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-[14px] font-semibold hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting ? 'Sending...' : '+ Assign Seat ($0)'}
                  </button>
                </div>
              </div>
              {inviteEmailError && (
                <p
                  role="alert"
                  className="text-[12.5px] leading-relaxed text-rose-400"
                >
                  {inviteEmailError}
                </p>
              )}
              <p className="text-[12.5px] leading-relaxed text-slate-400">
                External recruiters and consultants must use a verified business email domain (or a temporary alias on your company domain). Each email address links to one Employer Workspace at a time.
              </p>
            </form>
          )}

          {feedback && activeTab === 'seats' && (
            <ContextualAlert
              type={feedback.type === 'error' ? 'error' : 'success'}
              text={feedback.text}
              variant="tinted"
              data-alert-scope="rbac-seats"
            />
          )}

          <div className="space-y-3">
            {seats.map((seat) => {
              const emailKey = seat.email.toLowerCase()
              const access = resolvedSeatMap.get(emailKey)
              const isPrimaryOwner = seat.role === 'owner' || Boolean(access?.isPrimaryOwner)
              const currentBaseId =
                draftSeatBaseRole[emailKey] ||
                access?.baseRoleId ||
                normalizeEmployerAtsRole(seat.role)
              const isExpanded = expandedSeatEmail === emailKey
              const seatOverrides = draftSeatOverrides[emailKey] ?? access?.overrides ?? {}
              const baseCaps = getBaseCapabilitiesForRoleId(currentBaseId)
              const seatRecusalCount = access?.activeRecusals.length || 0
              const seatRefCode = effectiveOrgId
                ? deriveSeatReferralCode({
                    organizationId: effectiveOrgId,
                    email: emailKey,
                    userId: seat.id,
                  })
                : ''

              return (
                <div
                  key={seat.id}
                  data-rbac-seat-row={emailKey}
                  className={`rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden ${
                    isPrimaryOwner ? 'ss-rail-emerald' : ''
                  }`}
                >
                  <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono font-bold text-[13px] shrink-0 ${
                          isPrimaryOwner
                            ? 'bg-emerald-500/[0.12] text-emerald-300'
                            : 'bg-sky-500/[0.12] text-sky-300'
                        }`}
                      >
                        {seat.email.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-white truncate">
                            {seat.name || seat.email}
                          </span>
                          <span
                            className={getRolePillClass(
                              access?.baseRoleId || 'recruiter',
                              Boolean(access?.isCustomRole)
                            )}
                          >
                            {isPrimaryOwner
                              ? 'Admin (Owner)'
                              : access?.baseRoleLabel || getEmployerRoleMeta(normalizeEmployerAtsRole(seat.role)).label}
                          </span>
                          {(access?.overrideCount || 0) > 0 && (
                            <span className="ss-pill-amber font-mono tabular-nums">
                              {access?.overrideCount}{' '}
                              {access?.overrideCount === 1 ? 'Override' : 'Overrides'}
                            </span>
                          )}
                          {seatRecusalCount > 0 && (
                            <span className="ss-pill-rose font-mono tabular-nums">
                              {seatRecusalCount}{' '}
                              {seatRecusalCount === 1 ? 'Recusal' : 'Recusals'}
                            </span>
                          )}
                          {seatRefCode && (
                            <span
                              data-seat-ref-code={seatRefCode}
                              className="ss-pill-slate font-mono tabular-nums"
                            >
                              Ref: {seatRefCode}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-slate-400 truncate mt-0.5">
                          {seat.email}
                          {isPrimaryOwner
                            ? ' · Protected Primary Owner (cannot be demoted or locked out)'
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {seatRefCode && (
                        <button
                          type="button"
                          data-copy-seat-ref={emailKey}
                          onClick={() => void handleCopySeatReferral(emailKey, seatRefCode)}
                          className={`h-9 px-3 rounded-lg border text-[13px] font-semibold transition cursor-pointer ${
                            copiedRefSeatEmail === emailKey
                              ? 'border-emerald-500/50 bg-emerald-500/[0.12] text-emerald-300'
                              : 'border-slate-800 bg-[#0b1220] text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          {copiedRefSeatEmail === emailKey ? '✓ Copied Ref' : 'Copy Referral Link'}
                        </button>
                      )}
                      {canManageTeam && (
                        <select
                          aria-label={`Base role for ${seat.email}`}
                          disabled={isPrimaryOwner || savingSeatEmail === emailKey}
                          value={isPrimaryOwner ? 'admin' : currentBaseId}
                          onChange={(e) => handleQuickRoleChange(seat, e.target.value)}
                          className="h-9 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[13px] font-medium text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                        >
                          <optgroup label="Built-In Presets">
                            {EMPLOYER_ATS_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </optgroup>
                          {vault.customRoles.length > 0 && (
                            <optgroup label="Custom Roles">
                              {vault.customRoles.map((cr) => (
                                <option key={cr.id} value={cr.id}>
                                  {cr.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      )}

                      <button
                        type="button"
                        data-customize-seat-btn={emailKey}
                        onClick={() => openSeatCustomizer(seat)}
                        className={`h-9 px-3 rounded-lg border text-[13px] font-semibold transition cursor-pointer ${
                          isExpanded
                            ? 'border-sky-500/40 bg-sky-500/[0.12] text-sky-300'
                            : 'border-slate-800 bg-[#0b1220] text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {isExpanded ? 'Close Permissions' : 'Customize Permissions'}
                      </button>

                      {canManageTeam && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecusalSeatEmail(emailKey)
                            setActiveTab('recusals')
                          }}
                          className="h-9 px-3 rounded-lg border border-slate-800 bg-[#0b1220] text-slate-300 hover:text-rose-300 hover:border-rose-500/40 text-[13px] font-semibold transition cursor-pointer"
                        >
                          Recusals
                        </button>
                      )}

                      {!embedded && canManageTeam && !isPrimaryOwner && (
                        <button
                          type="button"
                          disabled={removingId === seat.id}
                          onClick={() => handleRemoveSeat(seat.id, seat.email)}
                          className="h-9 px-3 rounded-lg border border-slate-800 bg-[#0b1220] text-slate-300 hover:text-rose-300 hover:border-rose-500/40 hover:bg-rose-500/[0.12] text-[13px] font-semibold transition disabled:opacity-50 cursor-pointer"
                        >
                          {removingId === seat.id ? 'Removing...' : 'Revoke'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Expandable Per-Seat 5-Group Permission Override Drawer */}
                  {isExpanded && (
                    <div
                      data-seat-override-drawer={emailKey}
                      className="border-t border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="text-[15px] font-bold text-white">
                            Granular Permission Overrides · {seat.name || seat.email}
                          </h4>
                          <p className="text-[13px] text-slate-400 mt-0.5">
                            Defaults inherit from the assigned base role. Set explicit overrides below to fine-tune individual capabilities.
                          </p>
                        </div>
                        {canManageTeam && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={savingSeatEmail === emailKey}
                              onClick={() => handleResetSeatOverrides(seat)}
                              className="px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0f172a] text-[13px] font-semibold text-slate-300 hover:text-white transition cursor-pointer disabled:opacity-50"
                            >
                              Reset Overrides
                            </button>
                            <button
                              type="button"
                              disabled={savingSeatEmail === emailKey}
                              onClick={() => handleSaveSeatOverrides(seat)}
                              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[13px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                            >
                              {savingSeatEmail === emailKey ? 'Saving...' : 'Save Seat Policy'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {CAPABILITY_GROUPS.map((group) => (
                          <div
                            key={group.id}
                            className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3"
                          >
                            <p className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                              {group.title}
                            </p>
                            <div className="space-y-3">
                              {group.items.map((item) => {
                                const baseVal = baseCaps[item.key]
                                const overrideVal = seatOverrides[item.key]
                                const isOverridden =
                                  overrideVal !== undefined && overrideVal !== baseVal
                                const effectiveVal =
                                  overrideVal !== undefined ? overrideVal : baseVal
                                const lockedByOwner =
                                  isPrimaryOwner && item.key === 'canManageTeamAndBilling'

                                return (
                                  <div
                                    key={item.key}
                                    className="flex flex-col gap-1.5 pb-2.5 border-b border-slate-800/70 last:border-b-0 last:pb-0"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[14px] font-semibold text-slate-100">
                                        {item.label}
                                      </span>
                                      <span
                                        className={
                                          lockedByOwner
                                            ? 'ss-pill-emerald'
                                            : isOverridden
                                            ? 'ss-pill-amber'
                                            : 'ss-pill-slate'
                                        }
                                      >
                                        {lockedByOwner
                                          ? 'Owner Lock'
                                          : isOverridden
                                          ? 'Custom Override'
                                          : 'Inherited from Role'}
                                      </span>
                                    </div>
                                    <p className="text-[13px] text-slate-400 leading-snug">
                                      {item.hint}
                                    </p>

                                    {item.kind === 'pipelineScope' ? (
                                      <select
                                        disabled={!canManageTeam}
                                        value={
                                          overrideVal === undefined
                                            ? '__inherit__'
                                            : String(overrideVal)
                                        }
                                        onChange={(e) => {
                                          const v = e.target.value
                                          setDraftSeatOverrides((prev) => {
                                            const next = { ...(prev[emailKey] || {}) }
                                            if (v === '__inherit__') {
                                              delete next.pipelineScope
                                            } else {
                                              next.pipelineScope = v as PipelineScopeCapability
                                            }
                                            return { ...prev, [emailKey]: next }
                                          })
                                        }}
                                        className="mt-1 h-9 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[13px] text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                                      >
                                        <option value="__inherit__">
                                          Inherit ({baseVal === 'all_roles' ? 'All Workspace Roles' : 'Assigned Roles & Handoffs Only'})
                                        </option>
                                        <option value="all_roles">Override: All Workspace Roles</option>
                                        <option value="assigned_only">
                                          Override: Assigned Roles &amp; Handoffs Only
                                        </option>
                                      </select>
                                    ) : item.kind === 'externalChat' ? (
                                      <select
                                        disabled={!canManageTeam}
                                        value={
                                          overrideVal === undefined
                                            ? '__inherit__'
                                            : String(overrideVal)
                                        }
                                        onChange={(e) => {
                                          const v = e.target.value
                                          setDraftSeatOverrides((prev) => {
                                            const next = { ...(prev[emailKey] || {}) }
                                            if (v === '__inherit__') {
                                              delete next.externalApplicantChat
                                            } else {
                                              next.externalApplicantChat =
                                                v as ExternalApplicantChatCapability
                                            }
                                            return { ...prev, [emailKey]: next }
                                          })
                                        }}
                                        className="mt-1 h-9 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[13px] text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                                      >
                                        <option value="__inherit__">
                                          Inherit (
                                          {baseVal === 'send_reply'
                                            ? 'Send & Reply'
                                            : baseVal === 'read_only'
                                            ? 'Read-Only'
                                            : 'No Access'}
                                          )
                                        </option>
                                        <option value="send_reply">Override: Send &amp; Reply</option>
                                        <option value="read_only">Override: Read-Only</option>
                                        <option value="none">Override: No Access</option>
                                      </select>
                                    ) : (
                                      <div className="mt-1 flex items-center gap-1.5">
                                        {(
                                          [
                                            { id: 'inherit', label: `Inherit (${baseVal ? 'Allow' : 'Deny'})` },
                                            { id: 'allow', label: 'Allow' },
                                            { id: 'deny', label: 'Deny' },
                                          ] as const
                                        ).map((opt) => {
                                          const activeOpt =
                                            (opt.id === 'inherit' && overrideVal === undefined) ||
                                            (opt.id === 'allow' && overrideVal === true) ||
                                            (opt.id === 'deny' && overrideVal === false)
                                          const disabledBtn =
                                            !canManageTeam ||
                                            (lockedByOwner && opt.id === 'deny')
                                          return (
                                            <button
                                              key={opt.id}
                                              type="button"
                                              disabled={disabledBtn}
                                              onClick={() => {
                                                setDraftSeatOverrides((prev) => {
                                                  const next: any = { ...(prev[emailKey] || {}) }
                                                  if (opt.id === 'inherit') {
                                                    delete next[item.key]
                                                  } else {
                                                    next[item.key] = opt.id === 'allow'
                                                  }
                                                  return { ...prev, [emailKey]: next }
                                                })
                                              }}
                                              className={`px-2.5 py-1 rounded-lg text-[13px] font-semibold transition cursor-pointer disabled:opacity-40 ${
                                                activeOpt
                                                  ? opt.id === 'allow'
                                                    ? 'bg-emerald-500/[0.15] text-emerald-300 border border-emerald-500/40'
                                                    : opt.id === 'deny'
                                                    ? 'bg-rose-500/[0.15] text-rose-300 border border-rose-500/40'
                                                    : 'bg-sky-500/[0.15] text-sky-300 border border-sky-500/40'
                                                  : 'bg-[#020617] text-slate-400 border border-slate-800 hover:text-slate-200'
                                              }`}
                                            >
                                              {opt.label}
                                            </button>
                                          )
                                        })}
                                        <span className="ml-auto text-[13px] font-mono text-slate-400">
                                          Effective: {effectiveVal ? 'Allow' : 'Deny'}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: CUSTOM ROLES BUILDER                                       */}
      {/* ================================================================= */}
      {activeTab === 'roles' && (
        <div className="space-y-5">
          {/* Built-In Presets Read-Only Reference */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                4 Built-In Role Presets (Read-Only Baseline)
              </p>
              <span className="ss-pill-slate">1-Click Clone Available</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {EMPLOYER_ATS_ROLES.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <span className={getRolePillClass(preset.id, false)}>{preset.label}</span>
                    <p className="text-[13px] text-slate-400 leading-relaxed">{preset.summary}</p>
                  </div>
                  {canManageTeam && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRoleId(null)
                        setRoleNameDraft(`Custom ${preset.shortLabel}`.slice(0, 48))
                        setRoleDescDraft(preset.summary.slice(0, 140))
                        setRoleClonePreset(preset.id)
                        setRoleCapsDraft({ ...BUILT_IN_ROLE_CAPABILITIES[preset.id] })
                      }}
                      className="self-start text-[13px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Clone into Custom Role →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Saved Named Custom Roles */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-white">
                Workspace Named Custom Roles ({vault.customRoles.length})
              </h3>
            </div>
            {vault.customRoles.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-5 text-[14px] text-slate-400">
                No custom roles created yet. Pick a 1-click starter template below or clone any built-in preset.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {vault.customRoles.map((cr) => (
                  <div
                    key={cr.id}
                    data-custom-role-card={cr.id}
                    className="rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-sky p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[15px] font-bold text-white truncate">{cr.name}</h4>
                        <span className="ss-pill-slate shrink-0">
                          {cr.capabilities.pipelineScope === 'all_roles'
                            ? 'All Roles'
                            : 'Assigned Only'}
                        </span>
                      </div>
                      <p className="text-[13px] text-slate-400 leading-relaxed">
                        {cr.description || 'Custom workspace role policy.'}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="ss-pill-slate">
                          Ext Chat:{' '}
                          {cr.capabilities.externalApplicantChat === 'send_reply'
                            ? 'Send'
                            : cr.capabilities.externalApplicantChat === 'read_only'
                            ? 'Read-Only'
                            : 'None'}
                        </span>
                        <span
                          className={
                            cr.capabilities.canAccessApplicantHuddles
                              ? 'ss-pill-emerald'
                              : 'ss-pill-rose'
                          }
                        >
                          Huddles: {cr.capabilities.canAccessApplicantHuddles ? 'Allowed' : 'Blocked'}
                        </span>
                        <span
                          className={
                            cr.capabilities.canViewCompensationAndOffers
                              ? 'ss-pill-amber'
                              : 'ss-pill-slate'
                          }
                        >
                          Comp: {cr.capabilities.canViewCompensationAndOffers ? 'Visible' : 'Redacted'}
                        </span>
                      </div>
                    </div>

                    {canManageTeam && (
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() => handleEditCustomRole(cr)}
                          className="px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0b1220] text-[13px] font-semibold text-slate-200 hover:border-sky-500/40 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCloneCustomRole(cr)}
                          className="px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0b1220] text-[13px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                        >
                          Clone
                        </button>
                        <button
                          type="button"
                          disabled={deletingRoleId === cr.id}
                          onClick={() => handleDeleteCustomRole(cr.id, cr.name)}
                          className="ml-auto px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0b1220] text-[13px] font-semibold text-slate-300 hover:text-rose-300 hover:border-rose-500/40 cursor-pointer disabled:opacity-50"
                        >
                          {deletingRoleId === cr.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Create / Edit Named Custom Role Form */}
          {canManageTeam && (
            <form
              onSubmit={handleSaveCustomRole}
              data-custom-role-form="true"
              className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-[15px] font-bold text-white">
                    {editingRoleId ? 'Edit Named Custom Role' : 'Create Named Custom Role'}
                  </h4>
                  <p className="text-[13px] text-slate-400">
                    Spin up a reusable role in seconds using a 1-click starter template or custom capability toggles.
                  </p>
                </div>
                {editingRoleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoleId(null)
                      setRoleNameDraft('')
                      setRoleDescDraft('')
                    }}
                    className="self-start text-[13px] font-semibold text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {/* 1-Click Starter Templates */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold text-slate-400">Starter Templates:</span>
                {CUSTOM_ROLE_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    onClick={() => handleStartCustomRoleFromStarter(tpl.key)}
                    className="px-3 py-1 rounded-full bg-sky-500/[0.12] text-sky-300 hover:bg-sky-500/20 text-[13px] font-semibold transition cursor-pointer"
                  >
                    + {tpl.name}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5 space-y-1">
                  <label className="text-[13px] font-semibold text-slate-300">
                    Role Name (max 48 chars)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={roleNameDraft}
                    onChange={(e) => setRoleNameDraft(e.target.value)}
                    placeholder="e.g. Outside Recruiting Consultant"
                    className="w-full h-10 rounded-lg border border-slate-800 bg-[#020617] px-3.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-7 space-y-1">
                  <label className="text-[13px] font-semibold text-slate-300">
                    Short Description (max 140 chars)
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={roleDescDraft}
                    onChange={(e) => setRoleDescDraft(e.target.value)}
                    placeholder="Plain-English summary of what this role can access"
                    className="w-full h-10 rounded-lg border border-slate-800 bg-[#020617] px-3.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {CAPABILITY_GROUPS.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3"
                  >
                    <p className="text-[13px] font-semibold uppercase tracking-wider text-slate-400">
                      {group.title}
                    </p>
                    <div className="space-y-3">
                      {group.items.map((item) => {
                        const val = roleCapsDraft[item.key]
                        return (
                          <div key={item.key} className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[14px] font-semibold text-slate-100">
                                {item.label}
                              </span>
                              {item.kind === 'boolean' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRoleCapsDraft((prev) => ({
                                      ...prev,
                                      [item.key]: !prev[item.key],
                                    }))
                                  }
                                  className={`px-3 py-1 rounded-lg text-[13px] font-semibold transition cursor-pointer ${
                                    val
                                      ? 'bg-emerald-500/[0.15] text-emerald-300 border border-emerald-500/40'
                                      : 'bg-[#020617] text-slate-400 border border-slate-800'
                                  }`}
                                >
                                  {val ? 'Allowed' : 'Blocked'}
                                </button>
                              )}
                            </div>
                            <p className="text-[13px] text-slate-400 leading-snug">{item.hint}</p>
                            {item.kind === 'pipelineScope' && (
                              <select
                                value={String(val)}
                                onChange={(e) =>
                                  setRoleCapsDraft((prev) => ({
                                    ...prev,
                                    pipelineScope: e.target.value as PipelineScopeCapability,
                                  }))
                                }
                                className="mt-1 h-9 w-full rounded-lg border border-slate-800 bg-[#020617] px-3 text-[13px] text-slate-100 focus:border-emerald-500 focus:outline-none"
                              >
                                <option value="all_roles">All Workspace Roles</option>
                                <option value="assigned_only">Assigned Roles &amp; Handoffs Only</option>
                              </select>
                            )}
                            {item.kind === 'externalChat' && (
                              <select
                                value={String(val)}
                                onChange={(e) =>
                                  setRoleCapsDraft((prev) => ({
                                    ...prev,
                                    externalApplicantChat: e.target
                                      .value as ExternalApplicantChatCapability,
                                  }))
                                }
                                className="mt-1 h-9 w-full rounded-lg border border-slate-800 bg-[#020617] px-3 text-[13px] text-slate-100 focus:border-emerald-500 focus:outline-none"
                              >
                                <option value="send_reply">Send &amp; Reply</option>
                                <option value="read_only">Read-Only</option>
                                <option value="none">No Access</option>
                              </select>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {feedback && activeTab === 'roles' && (
                <ContextualAlert
                  type={feedback.type === 'error' ? 'error' : 'success'}
                  text={feedback.text}
                  variant="tinted"
                  data-alert-scope="rbac-roles"
                />
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingCustomRole || !roleNameDraft.trim()}
                  className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[14px] font-semibold text-white transition cursor-pointer disabled:opacity-50"
                >
                  {savingCustomRole
                    ? 'Saving Role...'
                    : editingRoleId
                    ? 'Update Custom Role'
                    : 'Save Named Custom Role'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: CONFLICT-OF-INTEREST RECUSALS REGISTRY                     */}
      {/* ================================================================= */}
      {activeTab === 'recusals' && (
        <div className="space-y-5">
          {feedback && activeTab === 'recusals' && (
            <ContextualAlert
              type={feedback.type === 'error' ? 'error' : 'success'}
              text={feedback.text}
              variant="tinted"
              data-alert-scope="rbac-recusals"
            />
          )}
          {canManageTeam && (
            <form
              onSubmit={handleAssignRecusal}
              data-recusal-create-form="true"
              className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-4"
            >
              <div>
                <h4 className="text-[15px] font-bold text-white">
                  Assign Role-Level or Applicant Dossier Recusal
                </h4>
                <p className="text-[13px] text-slate-400 mt-0.5">
                  Recused seats immediately lose visibility into the selected role or dossier, scorecards, offers, external applicant chat, and internal applicant huddles.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4 space-y-1">
                  <label className="text-[13px] font-semibold text-slate-300">Workspace Seat</label>
                  <select
                    required
                    value={recusalSeatEmail}
                    onChange={(e) => setRecusalSeatEmail(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[14px] text-white focus:border-rose-500 focus:outline-none"
                  >
                    {seats.map((s) => (
                      <option key={s.id} value={s.email.toLowerCase()}>
                        {s.name ? `${s.name} (${s.email})` : s.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <label className="text-[13px] font-semibold text-slate-300">Block Scope</label>
                  <select
                    value={recusalTargetType}
                    onChange={(e) => {
                      setRecusalTargetType(e.target.value as 'job' | 'application')
                      setRecusalTargetId('')
                    }}
                    className="w-full h-10 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[14px] text-white focus:border-rose-500 focus:outline-none"
                  >
                    <option value="application">Specific Applicant Profile</option>
                    <option value="job">Entire Protected Role</option>
                  </select>
                </div>

                <div className="md:col-span-5 space-y-1">
                  <label className="text-[13px] font-semibold text-slate-300">
                    {recusalTargetType === 'job' ? 'Select Protected Role' : 'Select Applicant Profile'}
                  </label>
                  <select
                    required
                    value={recusalTargetId}
                    onChange={(e) => setRecusalTargetId(e.target.value)}
                    className="w-full h-10 rounded-lg border border-slate-800 bg-[#020617] px-3 text-[14px] text-white focus:border-rose-500 focus:outline-none"
                  >
                    <option value="">
                      {recusalTargetType === 'job'
                        ? 'Choose a Protected Role...'
                        : 'Choose an Applicant Profile...'}
                    </option>
                    {recusalTargetType === 'job'
                      ? roleOptions.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title} {r.isActive ? '' : '(Closed)'}
                          </option>
                        ))
                      : applicationOptions.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.applicantName} · {a.roleTitle}
                          </option>
                        ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1 space-y-1">
                  <label className="text-[13px] font-semibold text-slate-300">
                    Reason (optional, max 200 chars)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={recusalReason}
                    onChange={(e) => setRecusalReason(e.target.value)}
                    placeholder="e.g. Former colleague / personal conflict of interest"
                    className="w-full h-10 rounded-lg border border-slate-800 bg-[#020617] px-3.5 text-[15px] text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingRecusal || !recusalSeatEmail || !recusalTargetId}
                  className="h-10 px-5 rounded-lg bg-rose-600 hover:bg-rose-500 text-[14px] font-semibold text-white transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {savingRecusal ? 'Recording...' : 'Apply Conflict Block'}
                </button>
              </div>
            </form>
          )}

          {/* Active Recusals Ledger */}
          <div className="space-y-3">
            <h4 className="text-[15px] font-bold text-white">
              Active Conflict-of-Interest Blocks ({vault.recusals.length})
            </h4>
            {vault.recusals.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-5 text-[14px] text-slate-400">
                No active Conflict-of-Interest blocks. Any teammate can also step away directly from an open Applicant Profile.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#0f172a] overflow-hidden">
                {vault.recusals.map((rec) => {
                  const isSelf = rec.initiatedBy === 'self'
                  return (
                    <div
                      key={rec.id}
                      data-recusal-row={rec.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-white">
                            {rec.seatName ? `${rec.seatName} (${rec.seatEmail})` : rec.seatEmail}
                          </span>
                          <span className={isSelf ? 'ss-pill-amber' : 'ss-pill-rose'}>
                            {isSelf ? 'Stepped Away' : `Admin-Assigned · ${rec.initiatedBy}`}
                          </span>
                          <span className="ss-pill-slate">
                            {rec.targetType === 'job' ? 'Role-Level' : 'Applicant Profile'}
                          </span>
                        </div>
                        <p className="text-[14px] text-slate-200 font-medium">
                          Blocked Target: {rec.targetLabel}
                        </p>
                        <p className="text-[13px] text-slate-400">
                          Reason: {rec.reason || 'Conflict of interest'} ·{' '}
                          <span className="font-mono tabular-nums text-slate-500">
                            {new Date(rec.createdAt).toLocaleString()}
                          </span>
                        </p>
                      </div>

                      {canManageTeam && (
                        <button
                          type="button"
                          disabled={liftingRecusalId === rec.id}
                          onClick={() => handleLiftRecusal(rec.id)}
                          className="self-start sm:self-center px-3.5 py-2 rounded-lg border border-slate-800 bg-[#0b1220] text-[13px] font-semibold text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {liftingRecusalId === rec.id ? 'Removing...' : 'Remove Block'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
