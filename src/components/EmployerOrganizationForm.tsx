'use client'

import { useState, useEffect } from 'react'
import {
  saveOrganizationProfile,
  verifyOrganizationDomain,
  toggleSandboxDomainVerification,
  toggleSandboxEmployerAdminIdentity,
} from '@/app/dashboard/actions'
import {
  STANDARD_INDUSTRY_VERTICALS,
  normalizeIndustryVertical,
} from '@/constants/industries'
import VerifyButton from '@/app/dashboard/VerifyButton'

const COMPANY_SIZE_OPTIONS = [
  'Seed / Startup (1–50 Employees)',
  'Growth (50–250 Employees)',
  'Mid-Market (250–1,000 Employees)',
  'Enterprise (1,000+ Employees)',
]

const US_STATES = [
  'Alabama (AL)', 'Alaska (AK)', 'Arizona (AZ)', 'Arkansas (AR)', 'California (CA)',
  'Colorado (CO)', 'Connecticut (CT)', 'Delaware (DE)', 'District of Columbia (DC)',
  'Florida (FL)', 'Georgia (GA)', 'Hawaii (HI)', 'Idaho (ID)', 'Illinois (IL)',
  'Indiana (IN)', 'Iowa (IA)', 'Kansas (KS)', 'Kentucky (KY)', 'Louisiana (LA)',
  'Maine (ME)', 'Maryland (MD)', 'Massachusetts (MA)', 'Michigan (MI)', 'Minnesota (MN)',
  'Mississippi (MS)', 'Missouri (MO)', 'Montana (MT)', 'Nebraska (NE)', 'Nevada (NV)',
  'New Hampshire (NH)', 'New Jersey (NJ)', 'New Mexico (NM)', 'New York (NY)',
  'North Carolina (NC)', 'North Dakota (ND)', 'Ohio (OH)', 'Oklahoma (OK)', 'Oregon (OR)',
  'Pennsylvania (PA)', 'Rhode Island (RI)', 'South Carolina (SC)', 'South Dakota (SD)',
  'Tennessee (TN)', 'Texas (TX)', 'Utah (UT)', 'Vermont (VT)', 'Virginia (VA)',
  'Washington (WA)', 'West Virginia (WV)', 'Wisconsin (WI)', 'Wyoming (WY)',
]

function formatEinInput(val: string): string {
  const digits = val.replace(/\D/g, '').slice(0, 9)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}-${digits.slice(2)}`
}

export default function EmployerOrganizationForm({
  initialOrg,
  userEmail,
  initialAdminIdVerified = false,
}: {
  initialOrg: any
  userEmail: string
  initialAdminIdVerified?: boolean
}) {
  const [name, setName] = useState(initialOrg?.name || '')
  const [domain, setDomain] = useState(initialOrg?.domain || '')
  const [ein, setEin] = useState(initialOrg?.ein || '')
  const [incorporationState, setIncorporationState] = useState(
    initialOrg?.incorporation_state || 'Delaware (DE)'
  )
  const [attestedEntity, setAttestedEntity] = useState(
    Boolean(initialOrg?.ein && initialOrg?.incorporation_state)
  )
  const [adminIdVerified, setAdminIdVerified] = useState(initialAdminIdVerified)

  const [industryVertical, setIndustryVertical] = useState(
    initialOrg?.industry_vertical
      ? normalizeIndustryVertical(initialOrg.industry_vertical)
      : 'Technology, Software & SaaS'
  )
  const [companySize, setCompanySize] = useState(
    initialOrg?.company_size || 'Growth (50–250 Employees)'
  )
  const [description, setDescription] = useState(initialOrg?.description || '')
  const [logoUrl, setLogoUrl] = useState(initialOrg?.logo_url || '')
  const [verificationStatus, setVerificationStatus] = useState<
    'verified' | 'pending'
  >(initialOrg?.verification_status === 'verified' ? 'verified' : 'pending')
  const [orgId, setOrgId] = useState<string | null>(initialOrg?.id || null)

  const [isSaving, setIsSaving] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isTogglingAdminId, setIsTogglingAdminId] = useState(false)
  const [showDnsInstructions, setShowDnsInstructions] = useState(false)
  const [showQaControls, setShowQaControls] = useState(
    process.env.NODE_ENV === 'development'
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const isLocal =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    if (isLocal) {
      setShowQaControls(true)
    }
  }, [])

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const userEmailDomain = (userEmail.split('@')[1] || '').toLowerCase().trim()
  const cleanedDomain = domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]

  const isEmailMatchingDomain = Boolean(
    cleanedDomain && userEmailDomain === cleanedDomain
  )
  const dnsTxtToken = `special-sauce-verification=${(orgId || 'org').split('-')[0]}`
  const hasValidEinFormat = /^\d{2}-\d{7}$/.test(ein.trim())
  const pillar1Done = verificationStatus === 'verified'
  const pillar2Done = Boolean(hasValidEinFormat && incorporationState && attestedEntity)
  const pillar3Done = adminIdVerified
  const completedPillarsCount =
    (pillar1Done ? 1 : 0) + (pillar2Done ? 1 : 0) + (pillar3Done ? 1 : 0)

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!attestedEntity) {
      setFeedback({
        type: 'error',
        text: 'Please check the confirmation box at the bottom before saving.',
      })
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
      return
    }
    setIsSaving(true)
    setFeedback(null)

    const cleanDescText = description
      .replace(/\s*\[IND:[^\]]*\]/gi, '')
      .replace(/\s*\[SIZE:[^\]]*\]/gi, '')
      .trim()

    const encodedDescription = `${cleanDescText} [IND:${industryVertical}] [SIZE:${companySize}]`.trim()

    const formData = new FormData()
    formData.append('name', name)
    formData.append('domain', domain)
    formData.append('ein', ein.trim())
    formData.append('incorporation_state', incorporationState)
    formData.append('industry_vertical', industryVertical)
    formData.append('company_size', companySize)
    formData.append('description', encodedDescription)
    formData.append('logo_url', logoUrl)

    const result = await saveOrganizationProfile(formData)

    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    } else if (result?.success) {
      setDomain(result.domain || '')
      setVerificationStatus(
        result.verification_status === 'verified' ? 'verified' : 'pending'
      )
      if (result.organizationId) setOrgId(result.organizationId)
      setFeedback({
        type: 'success',
        text: result.message || 'Company profile saved!',
      })
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }

    setIsSaving(false)
  }

  const handleVerifyDomain = async () => {
    setIsVerifying(true)
    setFeedback(null)

    const result = await verifyOrganizationDomain(domain)

    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
    } else if (result?.success) {
      setDomain(result.domain || domain)
      setVerificationStatus('verified')
      setFeedback({
        type: 'success',
        text: result.message || 'Business domain verified!',
      })
    }

    setIsVerifying(false)
  }

  const handleSandboxToggle = async (target: 'verified' | 'pending') => {
    setIsVerifying(true)
    setFeedback(null)

    const result = await toggleSandboxDomainVerification(target)

    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
    } else if (result?.success) {
      setVerificationStatus(target)
      setFeedback({
        type: 'success',
        text: result.message || 'Status updated!',
      })
    }

    setIsVerifying(false)
  }

  const handleSandboxAdminIdToggle = async (target: boolean) => {
    setIsTogglingAdminId(true)
    setFeedback(null)
    const result = await toggleSandboxEmployerAdminIdentity(target)
    if (result?.error) {
      setFeedback({ type: 'error', text: result.error })
    } else if (result?.success) {
      setAdminIdVerified(target)
      setFeedback({ type: 'success', text: result.message || 'Updated!' })
    }
    setIsTogglingAdminId(false)
  }

  return (
    <div className="space-y-6">
      {/* ORGANIZATION VERIFICATION SUMMARY */}
      <div className="p-5 sm:p-6 rounded-xl border border-slate-800 bg-[#0f172a] ss-rail-emerald space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="ss-pill-emerald">
                🛡️ Organization Verification
              </span>
              <span className="text-[13px] font-mono font-semibold text-slate-400">
                {completedPillarsCount}/3 Steps Complete
              </span>
            </div>
            <h2 className="text-lg font-semibold text-slate-100 mt-2">
              Verify Your Company to Post Roles &amp; Invite Talent
            </h2>
            <p className="text-[13px] text-slate-400 mt-1">
              Complete the 3 quick verification steps below so professionals know your organization is a real, trusted business.
            </p>
          </div>
          <div
            className={`shrink-0 ${
              completedPillarsCount === 3
                ? 'ss-pill-emerald'
                : 'ss-pill-amber'
            }`}
          >
            {completedPillarsCount === 3
              ? '✓ Organization Verified'
              : '🔒 Verification Required'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1220] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-800 text-[13px]">
          {/* Step 1 */}
          <div className="p-4">
            <div className="flex items-center justify-between font-semibold text-slate-100 mb-1.5">
              <span>1. Business Domain</span>
              <span className={pillar1Done ? 'text-emerald-400' : 'text-amber-300'}>
                {pillar1Done ? '✓ Verified' : 'Pending'}
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Confirms your company website and work email domain.
            </p>
          </div>

          {/* Step 2 */}
          <div className="p-4">
            <div className="flex items-center justify-between font-semibold text-slate-100 mb-1.5">
              <span>2. Business Tax ID (EIN)</span>
              <span className={pillar2Done ? 'text-emerald-400 font-mono' : 'text-amber-300'}>
                {pillar2Done ? `✓ ${ein}` : 'Required Below'}
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Confirms your 9-digit Federal EIN and state of registration.
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-4">
            <div className="flex items-center justify-between font-semibold text-slate-100 mb-1.5">
              <span>3. Admin ID Check</span>
              <span className={pillar3Done ? 'text-emerald-400' : 'text-amber-300'}>
                {pillar3Done ? '✓ Verified' : 'Action Required'}
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Quick 60-second photo ID check for the account admin via Stripe.
            </p>
          </div>
        </div>

        {/* STEP 3 ACTION BAR: ADMIN STRIPE IDENTITY */}
        <div
          className={`p-4 rounded-xl border border-slate-800 bg-[#0b1220] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            pillar3Done
              ? 'ss-rail-emerald'
              : 'ss-rail-amber'
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold text-slate-100">
                {pillar3Done
                  ? '✓ Admin Identity Verified'
                  : '🔒 Step 3: Verify Admin Identity with Stripe'}
              </span>
            </div>
            <p className="text-[13px] text-slate-400 mt-1">
              {pillar3Done
                ? 'Your identity is verified. Professionals see the Verified Employer badge on your roles and invitations.'
                : 'Complete a quick 60-second Stripe ID check so professionals know a real hiring leader is behind your company.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!pillar3Done ? (
              <VerifyButton />
            ) : (
              <span className="ss-pill-emerald">
                ✓ Admin ID Verified
              </span>
            )}

            {showQaControls && (
              <button
                type="button"
                disabled={isTogglingAdminId}
                onClick={() => handleSandboxAdminIdToggle(!pillar3Done)}
                className="px-3.5 py-2 rounded-xl bg-amber-500/12 text-amber-300 text-[13px] font-semibold hover:bg-amber-500/20 transition-colors cursor-pointer"
              >
                {pillar3Done
                  ? '⚡ Dev QA: Reset Admin ID'
                  : '⚡ Dev QA: Mark Admin ID Verified'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DOMAIN VERIFICATION CARD */}
      <div
        className={`p-5 sm:p-6 rounded-xl border border-slate-800 bg-[#0f172a] transition-all ${
          verificationStatus === 'verified'
            ? 'ss-rail-emerald'
            : 'ss-rail-amber'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                verificationStatus === 'verified'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              {verificationStatus === 'verified' ? (
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              ) : (
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-lg font-semibold text-slate-100">
                  {verificationStatus === 'verified'
                    ? 'Business Domain Verified'
                    : 'Step 1: Verify Your Business Domain'}
                </h3>

                <span
                  className={
                    verificationStatus === 'verified'
                      ? 'ss-pill-emerald'
                      : 'ss-pill-amber'
                  }
                >
                  {verificationStatus === 'verified' ? '✓ Verified' : 'Pending'}
                </span>
              </div>

              <p className="text-[14px] text-slate-400 mt-1 leading-relaxed">
                {verificationStatus === 'verified'
                  ? `Your company domain (${
                      cleanedDomain || 'company domain'
                    }) is verified.`
                  : 'Confirm your company domain using your work email address.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            {verificationStatus !== 'verified' && (
              <button
                type="button"
                disabled={isVerifying || !orgId}
                onClick={handleVerifyDomain}
                className="px-5 py-2.5 bg-emerald-600 text-white text-[13px] font-semibold rounded-xl hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isVerifying ? 'Verifying Domain...' : 'Verify Domain Now'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[13px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-slate-400">
              Signed-in Email:{' '}
              <span className="text-slate-100 font-semibold">{userEmail}</span>
            </span>
            {cleanedDomain && (
              <span
                className={
                  isEmailMatchingDomain
                    ? 'ss-pill-emerald'
                    : 'ss-pill-slate'
                }
              >
                {isEmailMatchingDomain
                  ? `✓ Matches @${cleanedDomain}`
                  : `Email domain (@${userEmailDomain}) ≠ @${cleanedDomain}`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {verificationStatus !== 'verified' && (
            <button
              type="button"
              onClick={() => setShowDnsInstructions(!showDnsInstructions)}
              className="font-semibold text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
            >
              {showDnsInstructions
                ? 'Hide DNS Instructions'
                : 'Verify via DNS Record'}
            </button>
            )}

            {showQaControls && verificationStatus !== 'verified' && orgId && (
              <button
                type="button"
                disabled={isVerifying}
                onClick={() => handleSandboxToggle('verified')}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500/12 text-amber-300 font-semibold hover:bg-amber-500/20 transition-colors cursor-pointer"
              >
                ⚡ Dev QA: Simulate Verified
              </button>
            )}
          </div>
        </div>

        {showDnsInstructions && (
          <div className="mt-4 p-4 rounded-xl bg-[#0b1220] border border-slate-800 text-[13px] space-y-2">
            <p className="font-semibold text-slate-100">
              Alternative Method: DNS TXT Record
            </p>
            <p className="text-slate-400">
              If your login email (<span className="font-mono text-slate-200">{userEmail}</span>
              ) uses a different domain than{' '}
              <span className="font-mono font-semibold text-slate-200">
                {cleanedDomain || 'your-company.com'}
              </span>
              , add this <strong className="text-slate-100">TXT</strong> record to your domain settings and click <strong className="text-slate-100">Verify Domain Now</strong>:
            </p>
            <div className="p-3 rounded-xl bg-[#020617] border border-slate-800 text-emerald-300 font-mono text-[13px] flex items-center justify-between gap-2 overflow-x-auto">
              <span>{dnsTxtToken}</span>
            </div>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl text-[13px] font-medium border border-slate-800 bg-[#0f172a] ${
            feedback.type === 'error'
              ? 'ss-rail-rose text-rose-300'
              : 'ss-rail-emerald text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* COMPANY PROFILE FORM */}
      <form
        onSubmit={handleSave}
        className="bg-[#0f172a] p-5 sm:p-6 md:p-7 rounded-xl border border-slate-800 space-y-6"
      >
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            Step 2: Company Profile &amp; Business Tax ID (EIN)
          </h2>
          <p className="text-[14px] text-slate-400 mt-1">
            Your company name and EIN remain private on job listings until you connect with a professional.
          </p>
        </div>

        <div className="space-y-5 rounded-xl bg-[#0b1220] p-5 sm:p-6 border border-slate-800">
          {/* Row 1: Company Name & Corporate Domain */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                Legal / Operating Company Name *
              </label>
              <input
                type="text"
                name="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Acme Corp LLC"
                className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px] font-medium"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                Company Domain *
              </label>
              <input
                type="text"
                name="domain"
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="e.g. acmecorp.com"
                className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px] font-medium"
              />
              <p className="text-[13px] text-slate-400 mt-1.5">
                Tip: Enter <strong className="text-slate-200">{userEmailDomain}</strong> to match your signed-in work email.
              </p>
            </div>
          </div>

          {/* Row 1B: Federal EIN & State */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-800">
            <div>
              <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                Federal Tax ID / EIN (XX-XXXXXXX) *
              </label>
              <input
                type="text"
                name="ein"
                required
                maxLength={10}
                value={ein}
                onChange={(e) => setEin(formatEinInput(e.target.value))}
                placeholder="e.g. 43-2607769"
                className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px] font-mono font-semibold"
              />
              <p className="text-[13px] text-slate-400 mt-1.5">
                Kept private and never displayed publicly.
              </p>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                State of Registration *
              </label>
              <select
                name="incorporation_state"
                value={incorporationState}
                onChange={(e) => setIncorporationState(e.target.value)}
                className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px] font-medium cursor-pointer"
              >
                {US_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Primary Industry & Company Size */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-800">
            <div>
              <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                Primary Industry
              </label>
              <select
                name="industry_vertical"
                value={industryVertical}
                onChange={(e) => setIndustryVertical(e.target.value)}
                className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px] font-medium cursor-pointer"
              >
                {STANDARD_INDUSTRY_VERTICALS.map((vertical) => (
                  <option key={vertical} value={vertical}>
                    {vertical}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
                Company Size
              </label>
              <select
                name="company_size"
                value={companySize}
                onChange={(e) => setCompanySize(e.target.value)}
                className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px] font-medium cursor-pointer"
              >
                {COMPANY_SIZE_OPTIONS.map((sizeOpt) => (
                  <option key={sizeOpt} value={sizeOpt}>
                    {sizeOpt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Company Description */}
          <div className="pt-4 border-t border-slate-800">
            <label className="block text-[13px] font-medium text-slate-300 mb-1">
              Company Description
            </label>
            <p className="text-[13px] text-slate-400 mb-2">
              Shared with professionals once you connect.
            </p>
            <textarea
              name="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does your company build, and what makes your team great?"
              className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px]"
            />
          </div>

          {/* Row 4: Logo URL */}
          <div>
            <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
              Logo URL (Optional)
            </label>
            <input
              type="url"
              name="logo_url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://example.com/logo.png"
              className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none py-2.5 px-3.5 text-[14px]"
            />
          </div>

          {/* Attestation Checkbox */}
          <div className="pt-4 border-t border-slate-800">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={attestedEntity}
                onChange={(e) => setAttestedEntity(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
              <span className="text-[13px] text-slate-300 leading-relaxed">
                <strong className="text-slate-100">Authorized Representative Confirmation:</strong> I confirm that I am an authorized representative for <strong className="text-slate-100">{name || 'this business'}</strong>, that the EIN and state registration above are accurate, and that I will use Special Sauce solely for genuine hiring.
              </span>
            </label>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto rounded-xl bg-emerald-600 px-8 py-3 text-[14px] font-semibold text-white hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? 'Saving...' : 'Save Company Profile'}
          </button>
        </div>
      </form>
    </div>
  )
}
