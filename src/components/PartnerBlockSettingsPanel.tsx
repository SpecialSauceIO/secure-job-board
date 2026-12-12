'use client'

import { useState } from 'react'
import type { InstitutionalCollaborator, InstitutionalEntityIdType } from '@/lib/ops-bridge'

const US_STATE_CODES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL',
  'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
  'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH',
  'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI',
  'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI',
  'WY', 'PR', 'GU', 'VI', 'AS', 'MP',
] as const

function formatUsPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 10)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}

export interface PartnerBlockSettingsProps {
  blockId: string
  viewerRole: 'owner' | 'coordinator'
  orgName: string
  officialDomain: string
  websiteUrl: string
  entityIdentifier: string
  entityIdentifierType: InstitutionalEntityIdType
  departmentOrProgram: string
  streetAddress: string
  addressLine2: string
  city: string
  state: string
  zipCode: string
  cityState: string
  contactName: string
  contactTitle: string
  contactEmail: string
  contactPhone: string
  verificationUrl: string
  collaborators: InstitutionalCollaborator[]
  collaboratorCap: number
  busyKey: string | null
  onRunAction: (blockId: string, key: string, payload: Record<string, any>) => Promise<void>
}

export default function PartnerBlockSettingsPanel(props: PartnerBlockSettingsProps) {
  const isOwner = props.viewerRole === 'owner'
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [dept, setDept] = useState(props.departmentOrProgram)
  const [street, setStreet] = useState(props.streetAddress)
  const [line2, setLine2] = useState(props.addressLine2)
  const [city, setCity] = useState(props.city)
  const [stateCode, setStateCode] = useState(props.state)
  const [zip, setZip] = useState(props.zipCode)
  const [cName, setCName] = useState(props.contactName)
  const [cTitle, setCTitle] = useState(props.contactTitle)
  const [cPhone, setCPhone] = useState(props.contactPhone)
  const [verUrl, setVerUrl] = useState(props.verificationUrl)

  const [colName, setColName] = useState('')
  const [colEmail, setColEmail] = useState('')

  const idLabel =
    props.entityIdentifierType === 'ipeds'
      ? 'NCES IPEDS ID'
      : props.entityIdentifierType === 'gov_agency_id'
      ? 'Gov / WIOA Board ID'
      : 'IRS Tax-Exempt EIN'

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isOwner) return
    await props.onRunAction(props.blockId, `prof-${props.blockId}`, {
      action: 'update_block_profile',
      department_or_program: dept,
      street_address: street,
      address_line2: line2,
      city,
      state: stateCode,
      zip_code: zip,
      contact_name: cName,
      contact_title: cTitle,
      contact_phone: cPhone,
      verification_url: verUrl,
    })
  }

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isOwner || !colName.trim() || !colEmail.trim()) return
    await props.onRunAction(props.blockId, `addcol-${props.blockId}`, {
      action: 'add_collaborator',
      name: colName.trim(),
      email: colEmail.trim().toLowerCase(),
    })
    setColName('')
    setColEmail('')
  }

  return (
    <div className="space-y-4">
      {/* Team Collaborators Section */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white">
              Team Collaborators ({props.collaborators.length} / {props.collaboratorCap})
            </h3>
            <p className="text-[11px] text-slate-400">
              Coordinators on your institutional domain can copy invite kits, audit rosters, pause/rotate codes, and revoke seats. Only the Primary Owner manages domain filters, settings, and team members.
            </p>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-300">
            Your Role: {isOwner ? 'Primary Owner' : 'Coordinator'}
          </span>
        </div>

        <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#020617]">
          {/* Primary Owner Row */}
          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-bold text-white">{props.contactName || props.contactEmail}</div>
              <div className="font-mono text-[11px] text-sky-300">{props.contactEmail}</div>
            </div>
            <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-300">
              Primary Owner
            </span>
          </div>

          {props.collaborators.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">
              No additional team coordinators added yet.
            </div>
          ) : (
            props.collaborators.map((col) => (
              <div
                key={col.collaborator_id}
                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-200">{col.name}</div>
                  <div className="font-mono text-[11px] text-slate-400">{col.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                    Coordinator
                  </span>
                  {isOwner && (
                    <button
                      type="button"
                      disabled={props.busyKey !== null}
                      onClick={() =>
                        props.onRunAction(props.blockId, `rmcol-${col.collaborator_id}`, {
                          action: 'remove_collaborator',
                          collaborator_id: col.collaborator_id,
                          email: col.email,
                        })
                      }
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-2.5 py-1 text-[11px] font-bold text-rose-300 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {isOwner && props.collaborators.length < props.collaboratorCap && (
          <form onSubmit={handleAddCollaborator} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="Coordinator Full Name"
              className="rounded-lg border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder-slate-500"
            />
            <input
              type="email"
              required
              value={colEmail}
              onChange={(e) => setColEmail(e.target.value)}
              placeholder={`colleague@${props.officialDomain || 'institution.edu'}`}
              className="rounded-lg border border-slate-700 bg-[#020617] px-3 py-2 text-xs text-white placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={props.busyKey !== null}
              className="rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
            >
              {props.busyKey === `addcol-${props.blockId}`
                ? 'Inviting...'
                : '+ Invite Team Collaborator'}
            </button>
          </form>
        )}
      </div>

      {/* Organization & Contact Settings */}
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white">
              Organization &amp; Contact Settings
            </h3>
            <p className="text-[11px] text-slate-400">
              Verified entity credentials are locked after approval. {isOwner ? 'Update your department, US physical address, or primary contact details below.' : 'Read-only for Coordinators.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className="rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer"
          >
            {settingsOpen ? 'Hide Settings ▲' : isOwner ? 'Edit Settings ▼' : 'View Details ▼'}
          </button>
        </div>

        {/* Locked Verified Entity Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] rounded-lg border border-slate-800 bg-[#020617] p-3">
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Verified Legal Entity</div>
            <div className="text-white font-semibold">{props.orgName}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Official Domain</div>
            <div className="font-mono text-emerald-300">{props.officialDomain}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">{idLabel} (Locked)</div>
            <div className="font-mono text-slate-200">{props.entityIdentifier || 'Verified'}</div>
          </div>
        </div>

        {settingsOpen && (
          <form onSubmit={handleSaveProfile} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Department / Program</label>
                <input
                  type="text"
                  required
                  disabled={!isOwner}
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Staff Directory / Program URL</label>
                <input
                  type="text"
                  required
                  disabled={!isOwner}
                  value={verUrl}
                  onChange={(e) => setVerUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Primary Contact Name</label>
                <input
                  type="text"
                  required
                  disabled={!isOwner}
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Primary Contact Title</label>
                <input
                  type="text"
                  required
                  disabled={!isOwner}
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Direct Phone</label>
                <input
                  type="tel"
                  required
                  disabled={!isOwner}
                  value={cPhone}
                  onChange={(e) => setCPhone(formatUsPhone(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Street Address</label>
                <input
                  type="text"
                  required
                  disabled={!isOwner}
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-slate-300">Suite / Building (Optional)</label>
                <input
                  type="text"
                  disabled={!isOwner}
                  value={line2}
                  onChange={(e) => setLine2(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-6 gap-2">
                <div className="col-span-3 space-y-1">
                  <label className="block font-semibold text-slate-300">City</label>
                  <input
                    type="text"
                    required
                    disabled={!isOwner}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-2.5 py-2 text-white"
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <label className="block font-semibold text-slate-300">State</label>
                  <select
                    required
                    disabled={!isOwner}
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-2 py-2 text-white"
                  >
                    <option value="">State</option>
                    {US_STATE_CODES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-1 space-y-1">
                  <label className="block font-semibold text-slate-300">ZIP</label>
                  <input
                    type="text"
                    required
                    maxLength={5}
                    disabled={!isOwner}
                    value={zip}
                    onChange={(e) => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    className="w-full rounded-lg border border-slate-700 bg-[#020617] disabled:opacity-60 px-2 py-2 text-white"
                  />
                </div>
              </div>
            </div>

            {isOwner && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={props.busyKey !== null}
                  className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-2 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  {props.busyKey === `prof-${props.blockId}` ? 'Saving...' : 'Save Organization Settings'}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
