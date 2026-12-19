'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type {
  InstitutionalEntityIdType,
  InstitutionalOrgCategory,
  InstitutionalPackageKey,
} from '@/lib/ops-bridge'

const PACKAGES: Array<{
  key: InstitutionalPackageKey
  name: string
  price: string
  proSeats: number
  empPasses: number
  tagline: string
}> = [
  {
    key: 'campus_pilot',
    name: 'Campus & Chapter Pilot',
    price: '$2,250',
    proSeats: 50,
    empPasses: 10,
    tagline: 'Ideal for graduating classes, career centers, and chapter program groups.',
  },
  {
    key: 'regional_pack',
    name: 'Regional Program Pack',
    price: '$4,450',
    proSeats: 100,
    empPasses: 15,
    tagline: 'Built for multi-department college programs, veteran nonprofits, and regional centers.',
  },
  {
    key: 'workforce_board_pack',
    name: 'Workforce Board Pack',
    price: '$9,450',
    proSeats: 225,
    empPasses: 30,
    tagline: 'Under the $10,000 federal micro-purchase threshold for public workforce boards.',
  },
]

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

function formatEntityIdentifier(raw: string, idType: InstitutionalEntityIdType): string {
  if (idType === 'ein') {
    const digits = raw.replace(/\D/g, '').slice(0, 9)
    return digits.length > 2 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : digits
  }
  if (idType === 'ipeds') {
    return raw.replace(/\D/g, '').slice(0, 6)
  }
  return raw.toUpperCase().replace(/[^A-Z0-9\-_ ]/g, '').slice(0, 24)
}

function cleanDomainChip(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/^@+/, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .trim()
  if (cleaned.includes('@')) {
    return cleaned.split('@')[1]?.trim() || ''
  }
  return cleaned
}

export default function InstitutionalEnrollClient({
  initialTier,
  cancelled,
  defaultEmail,
  defaultName,
  inDashboard = false,
}: {
  initialTier: InstitutionalPackageKey
  cancelled?: boolean
  defaultEmail: string
  defaultName: string
  inDashboard?: boolean
}) {
  const [packageKey, setPackageKey] = useState<InstitutionalPackageKey>(initialTier)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    setHydrated(true)
  }, [])

  useEffect(() => {
    setPackageKey(initialTier)
  }, [initialTier])
  const [orgName, setOrgName] = useState('')
  const [orgCategory, setOrgCategory] = useState<InstitutionalOrgCategory>('higher_education')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [contactName, setContactName] = useState(defaultName)
  const [contactTitle, setContactTitle] = useState('')
  const [contactEmail, setContactEmail] = useState(defaultEmail)
  const [departmentOrProgram, setDepartmentOrProgram] = useState('')
  const [entityIdentifierType, setEntityIdentifierType] = useState<InstitutionalEntityIdType>('ipeds')
  const [entityIdentifier, setEntityIdentifier] = useState('')
  const [streetAddress, setStreetAddress] = useState('')
  const [addressLine2, setAddressLine2] = useState('')
  const [city, setCity] = useState('')
  const [stateCode, setStateCode] = useState('')
  const [zipCode, setZipCode] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [verificationUrl, setVerificationUrl] = useState('')
  const [allowedDomains, setAllowedDomains] = useState<string[]>([])
  const [domainDraft, setDomainDraft] = useState('')
  const [noFeeAttestation, setNoFeeAttestation] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(
    cancelled ? 'Checkout was paused before payment. You can review your details and continue anytime.' : null
  )

  const activePkg = PACKAGES.find((p) => p.key === packageKey) || PACKAGES[0]

  const addDomainChip = (rawInput?: string) => {
    const source = rawInput !== undefined ? rawInput : domainDraft
    const tokens = source.split(/[\s,;]+/).filter(Boolean)
    if (tokens.length === 0) return
    const next = [...allowedDomains]
    for (const token of tokens) {
      const normalized = cleanDomainChip(token)
      if (normalized && normalized.includes('.') && !next.includes(normalized)) {
        next.push(normalized)
      }
    }
    setAllowedDomains(next)
    setDomainDraft('')
  }

  const removeDomainChip = (domain: string) => {
    setAllowedDomains((prev) => prev.filter((d) => d !== domain))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!noFeeAttestation) {
      setErrorMsg('Please confirm the direct institutional program eligibility attestation.')
      return
    }
    const finalDomains = [...allowedDomains]
    if (domainDraft.trim()) {
      for (const token of domainDraft.split(/[\s,;]+/).filter(Boolean)) {
        const normalized = cleanDomainChip(token)
        if (normalized && normalized.includes('.') && !finalDomains.includes(normalized)) {
          finalDomains.push(normalized)
        }
      }
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/stripe/create-institutional-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          package_key: packageKey,
          org_name: orgName,
          org_category: orgCategory,
          website_url: websiteUrl,
          contact_name: contactName,
          contact_title: contactTitle,
          contact_email: contactEmail,
          department_or_program: departmentOrProgram,
          entity_identifier_type: entityIdentifierType,
          entity_identifier: entityIdentifier,
          street_address: streetAddress,
          address_line2: addressLine2,
          city,
          state: stateCode,
          zip_code: zipCode,
          contact_phone: contactPhone,
          verification_url: verificationUrl,
          allowed_email_domains: finalDomains,
          no_fee_attestation: noFeeAttestation,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.url) {
        setErrorMsg(data?.error || 'Unable to start institutional checkout. Please try again.')
        setSubmitting(false)
        return
      }
      window.location.href = data.url
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error starting checkout. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={inDashboard ? '/dashboard/partner' : '/partners'}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-sky-300 transition-colors"
        >
          {inDashboard
            ? '← Back to Partner Dashboard'
            : '← Back to Workforce & Education Partners Overview'}
        </Link>
        <Link
          href={inDashboard ? '/dashboard/support?tab=security' : '/partners/compliance'}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 transition-colors"
        >
          {inDashboard
            ? 'FERPA, WIOA & Privacy Specs →'
            : 'FERPA, WIOA & Micro-Purchase Guide →'}
        </Link>
      </div>

      <div className="text-center space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
          The World&apos;s First Secured Workforce Ecosystem™ • Institutional Partner Enrollment
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Sponsor Verified Direct-Hire Access for Your Program Group
        </h1>
        <p className="text-slate-400 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
          One-time institutional seat blocks give your participants 90 days of Sponsored Professional access ($0 personal card required; automatic step-down to $0/mo Explorer on Day 91) plus Founding Employer Passes for your local hiring partners.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        data-institutional-enroll-form="true"
        data-hydrated={hydrated ? 'true' : 'false'}
        className="space-y-6"
      >
        {/* Step 1: Package Selection */}
        <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-white">1. Select Your Institutional Seat Block</h2>
            <span className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-full">
              All tiers under $10,000 federal micro-purchase threshold
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PACKAGES.map((pkg) => {
              const selected = packageKey === pkg.key
              return (
                <button
                  key={pkg.key}
                  type="button"
                  onClick={() => setPackageKey(pkg.key)}
                  className={`text-left rounded-xl p-5 border transition-all flex flex-col justify-between ${
                    selected
                      ? 'border-sky-400 bg-[#0f172a] ring-1 ring-sky-400/50'
                      : 'border-slate-800 bg-[#0f172a]/70 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{pkg.name}</span>
                      {selected && (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300 bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 rounded-full">
                          Selected
                        </span>
                      )}
                    </div>
                    <div className="text-2xl font-extrabold text-white">
                      {pkg.price}
                      <span className="text-xs font-medium text-slate-400 ml-1.5">one-time</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{pkg.tagline}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-sky-300 font-semibold">
                      <span>Sponsored Professional Seats</span>
                      <span>{pkg.proSeats} seats (90 days)</span>
                    </div>
                    <div className="flex items-center justify-between text-emerald-300 font-semibold">
                      <span>Founding Employer Passes</span>
                      <span>{pkg.empPasses} passes</span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* Step 2: Organization & Primary Contact Details */}
        <section className="rounded-2xl border border-slate-800 bg-[#0b1220] p-5 sm:p-7 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white">2. Organization &amp; Eligibility Details</h2>
            <p className="text-xs text-slate-400 mt-1">
              Our operations team confirms institutional eligibility before unlocking your redemption codes. Commercial recruiting or staffing agencies are automatically refunded in full.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Organization Legal Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g., Midwest State University Career Services"
                className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Institution Type <span className="text-rose-400">*</span>
              </label>
              <select
                value={orgCategory}
                onChange={(e) => setOrgCategory(e.target.value as InstitutionalOrgCategory)}
                className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
              >
                <option value="higher_education">
                  Accredited College / University / Technical Institute
                </option>
                <option value="workforce_board">
                  Public Workforce Board / Government Agency
                </option>
                <option value="nonprofit_veteran">
                  Tax-Exempt Workforce / Veteran Transition Program
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Official Organization Website <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://career.midweststate.edu"
                className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Official Work Email <span className="text-rose-400">*</span>
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="director@midweststate.edu"
                className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Primary Contact Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                Primary Contact Title <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={contactTitle}
                onChange={(e) => setContactTitle(e.target.value)}
                placeholder="Director of Career Services"
                className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Entity & Program Verification Details */}
          <div className="pt-4 border-t border-slate-800 space-y-4">
            <div>
              <h3 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider">
                Entity &amp; Program Verification Details
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Provide verifiable public registry and program details so Special Sauce Operations can confirm institutional eligibility quickly.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Department or Program Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={departmentOrProgram}
                  onChange={(e) => setDepartmentOrProgram(e.target.value)}
                  placeholder="e.g., Career Services — Engineering or Workforce Solutions"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Direct Institutional Phone <span className="text-rose-400">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(formatUsPhone(e.target.value))}
                  placeholder="(512) 555-0148"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Tax ID / Registry Identifier Type <span className="text-rose-400">*</span>
                </label>
                <select
                  value={entityIdentifierType}
                  onChange={(e) => {
                    const nextType = e.target.value as InstitutionalEntityIdType
                    setEntityIdentifierType(nextType)
                    setEntityIdentifier((prev) => formatEntityIdentifier(prev, nextType))
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="ipeds">NCES IPEDS ID (Higher Ed)</option>
                  <option value="ein">IRS Tax-Exempt EIN (501c3 / 501c19 / Board)</option>
                  <option value="gov_agency_id">Government Agency / WIOA Board ID</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  {entityIdentifierType === 'ipeds'
                    ? '6-Digit NCES IPEDS ID'
                    : entityIdentifierType === 'gov_agency_id'
                    ? 'State / Federal Agency or WIOA Board ID'
                    : '9-Digit IRS EIN (XX-XXXXXXX)'}{' '}
                  <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={entityIdentifierType === 'ipeds' ? 6 : entityIdentifierType === 'ein' ? 10 : 24}
                  value={entityIdentifier}
                  onChange={(e) =>
                    setEntityIdentifier(formatEntityIdentifier(e.target.value, entityIdentifierType))
                  }
                  placeholder={
                    entityIdentifierType === 'ipeds'
                      ? '228723'
                      : entityIdentifierType === 'gov_agency_id'
                      ? 'TX-WIOA-04'
                      : '74-1234567'
                  }
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300">
                  Public Staff Directory or Official Program Page URL <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={verificationUrl}
                  onChange={(e) => setVerificationUrl(e.target.value)}
                  placeholder="https://career.midweststate.edu/staff"
                  className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Link to an official .edu, .gov, or organization webpage where our team can confirm your program or staff listing.
                </p>
              </div>
            </div>

            {/* Structured US Physical Address */}
            <div className="pt-2 space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  US Physical Campus / Headquarters Address
                </div>
                <p className="text-[11px] text-slate-500">
                  Used for public registry verification. If your P-Card or payment card uses a separate Accounts Payable billing address, enter that billing address on the next screen during secure checkout.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Street Address <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="501 W Mitchell St"
                    className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Suite / Building / Mailstop <span className="text-slate-500 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    placeholder="Suite 210"
                    className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
                <div className="space-y-1.5 sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-300">
                    City <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Austin"
                    className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    State <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">Select state…</option>
                    {US_STATE_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-300">
                    ZIP <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={5}
                    value={zipCode}
                    onChange={(e) => setZipCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder="78731"
                    className="w-full rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">
              Optional: Restrict Participant Seat Code to Specific Email Domain(s)
            </label>
            <div className="flex flex-wrap gap-2">
              {allowedDomains.map((dom) => (
                <span
                  key={dom}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200"
                >
                  @{dom}
                  <button
                    type="button"
                    onClick={() => removeDomainChip(dom)}
                    aria-label={`Remove ${dom}`}
                    className="text-sky-300 hover:text-white font-bold leading-none cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={domainDraft}
                onChange={(e) => setDomainDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault()
                    addDomainChip()
                  }
                }}
                placeholder="e.g., midweststate.edu (press Enter or Add)"
                className="flex-1 rounded-xl border border-slate-800 bg-[#0f172a] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addDomainChip()}
                className="rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-sky-300 transition-colors cursor-pointer"
              >
                + Add
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Leave blank for veteran transition or public workforce participants who use personal email addresses. You can also add or edit participant and employer domain rules anytime inside your Partner Dashboard.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={noFeeAttestation}
                onChange={(e) => setNoFeeAttestation(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-300 leading-relaxed">
                I attest that this organization is a direct educational institution, public workforce board, government agency, or tax-exempt nonprofit workforce program—not a third-party recruiting, staffing, or placement-fee agency—and charges zero placement fees to participants or employers. I understand that ineligible commercial staffing submissions are automatically refunded in full upon operations review.
              </span>
            </label>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <div className="text-xs text-slate-400">
              <div>
                Selected: <strong className="text-white">{activePkg.name} ({activePkg.price})</strong>
              </div>
              <div>
                Zero raw participant PII shared • FERPA &amp; WIOA aggregate-only partner telemetry
              </div>
            </div>

            <button
              type="submit"
              disabled={!hydrated || submitting}
              aria-disabled={!hydrated || submitting}
              data-hydrated={hydrated ? 'true' : 'false'}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-6 py-3 text-sm font-extrabold text-slate-950 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Preparing Secure Stripe Checkout...'
                : `Continue to Secure Payment (${activePkg.price}) →`}
            </button>
          </div>
        </section>

        <div className="text-center text-xs text-slate-500">
          Already purchased a block?{' '}
          <Link href="/dashboard/partner" className="text-sky-400 hover:text-sky-300 font-semibold">
            Open your Institutional Partner Dashboard →
          </Link>
        </div>
      </form>
    </div>
  )
}
