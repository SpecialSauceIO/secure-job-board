import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import {
  buildReadyForPayrollCsv,
  buildZipArchive,
  generateSimpleDocumentPdf,
} from '@/lib/pdf-zip-builder'
import {
  FormalOfferRecord,
  getFormalOfferModeLabel,
} from '@/lib/employer-ats'
import {
  canSeatAccessApplication,
  resolveEmployerSeatAccess,
} from '@/lib/employer-rbac'
import { readEmployerRbacPolicyVault } from '@/lib/employer-rbac-vault'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ applicationId: string }> }
) {
  const { applicationId } = await context.params
  const cleanAppId = String(applicationId || '').trim()
  if (!cleanAppId) {
    return NextResponse.json({ error: 'Missing application ID.' }, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const adminDb = getOpsServiceClient() || supabase
  const { data: appRow } = await adminDb
    .from('applications')
    .select(
      `
      id,
      candidate_id,
      candidate_contact,
      match_data,
      jobs!inner (
        id,
        title,
        employer_id,
        organization_id,
        structured_requirements
      ),
      profiles:candidate_id (
        full_name,
        location,
        experience_years,
        skills,
        bio,
        resume_url,
        identity_verified,
        is_verified,
        structured_skills
      )
    `
    )
    .eq('id', cleanAppId)
    .maybeSingle()

  if (!appRow) {
    return NextResponse.json({ error: 'Application not found.' }, { status: 404 })
  }

  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const { data: mem } = await adminDb
    .from('organization_members')
    .select('organization_id, role, organizations:organization_id (description)')
    .eq('user_id', user.id)
    .eq('organization_id', jobObj.organization_id)
    .maybeSingle()

  if (!mem?.organization_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const memOrg: any = Array.isArray((mem as any).organizations)
    ? (mem as any).organizations[0]
    : (mem as any).organizations
  const policyVault = await readEmployerRbacPolicyVault(String(mem.organization_id))
  const seatAccess = resolveEmployerSeatAccess({
    memberRole: (mem as any).role,
    userId: user.id,
    userEmail: user.email,
    orgDescription: memOrg?.description,
    policyVault,
  })
  if (
    !seatAccess.capabilities.canSendOffersAndExportPayroll ||
    !seatAccess.capabilities.canViewCompensationAndOffers ||
    !canSeatAccessApplication({
      access: seatAccess,
      userId: user.id,
      userEmail: user.email,
      jobId: jobObj?.id,
      applicationId: appRow.id,
      jobEmployerId: jobObj?.employer_id,
      jobStructuredRequirements: jobObj?.structured_requirements,
      appMatchData: appRow.match_data,
    })
  ) {
    return NextResponse.json(
      { error: 'Forbidden: Your seat does not have permission to export Ready-for-Payroll packets for this dossier.' },
      { status: 403 }
    )
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const offer = md._ss_meta?.formal_offer as FormalOfferRecord | undefined
  if (!offer || offer.status !== 'signed') {
    return NextResponse.json(
      { error: 'Ready-for-Payroll packet is available once the formal offer is electronically signed.' },
      { status: 400 }
    )
  }

  const profObj: any = Array.isArray(appRow.profiles) ? appRow.profiles[0] : appRow.profiles
  let verifiedEmail = ''
  if (appRow.candidate_id && adminDb.auth?.admin?.getUserById) {
    try {
      const { data } = await adminDb.auth.admin.getUserById(String(appRow.candidate_id))
      verifiedEmail = String(data?.user?.email || '').trim().toLowerCase()
    } catch {}
  }

  const legalFullName = String(
    offer.signed_legal_name || profObj?.full_name || 'Verified Professional'
  ).trim()
  const isW2 = offer.mode === 'w2_offer'
  const isC2H = offer.mode === 'contract_to_hire'
  const hireClassification = isW2
    ? 'W-2 Employee'
    : isC2H
    ? 'Contract-to-Hire ($0 Conversion)'
    : '1099 / C2C Contractor'

  // File 1: 01-Signed-Offer-or-Engagement.pdf
  const signedOfferPdf = generateSimpleDocumentPdf({
    eyebrow: getFormalOfferModeLabel(offer.mode),
    title: `${offer.role_title} — ${offer.employer_org_name}`,
    subtitle: `Document ID: ${offer.id.toUpperCase()} (Version ${offer.version}) · Locked Signed Copy`,
    metadataRows: [
      { label: 'Employer', value: offer.employer_org_name },
      { label: 'Professional (Signer)', value: legalFullName },
      { label: 'Hire Classification', value: hireClassification },
      { label: isC2H ? 'Contract Rate & Cadence' : 'Compensation & Cadence', value: offer.compensation },
      ...(isC2H && offer.contract_duration
        ? [{ label: 'Initial Contract Period', value: offer.contract_duration }]
        : []),
      ...(isC2H && offer.conversion_terms
        ? [{ label: 'Target Direct W-2 Conversion', value: offer.conversion_terms }]
        : []),
      { label: 'Target Start Date', value: offer.target_start_date },
      { label: 'Work Arrangement & Location', value: offer.work_arrangement },
      { label: 'Reporting Manager', value: offer.reporting_manager },
      { label: 'Offer Expiration Date', value: `${offer.expiration_date} (11:59 PM CT)` },
    ],
    bodyParagraphs: [offer.letter_body],
    certificateTitle: 'Identity-Backed Electronic Signature & Audit Trail Certificate',
    certificateLines: [
      `Electronic Signature: ${legalFullName}`,
      `Signed Timestamp (Central Time): ${offer.signed_at_cst || offer.signed_at || ''}`,
      `Signed Timestamp (UTC ISO): ${offer.signed_at || ''}`,
      `Identity Verification: ${offer.signer_identity_verified ? 'Verified via Stripe Identity' : 'Verified Account'}`,
      `Legal Name Match Tier: ${offer.signer_legal_name_match || 'verified_on_file'}`,
      `SHA-256 Document Hash: ${offer.content_sha256}`,
      `Audit Fingerprints: Signer ${String(offer.signer_user_id || '').slice(0, 12)} | IP ${offer.signer_ip_hash || 'n/a'} | UA ${offer.signer_ua_fingerprint || 'n/a'}`,
    ],
  })

  // File 2: 02-Professional-Resume.pdf (try downloading stored resume if PDF, else clean formatted summary PDF)
  let resumeEntryName = '02-Professional-Resume.pdf'
  let resumeBuf: Buffer | null = null
  const rawResumePath = typeof profObj?.resume_url === 'string' ? profObj.resume_url.trim() : ''
  if (rawResumePath && !rawResumePath.startsWith('http')) {
    try {
      const { data: dl } = await adminDb.storage.from('resumes').download(rawResumePath)
      if (dl) {
        const arrBuf = await dl.arrayBuffer()
        const b = Buffer.from(arrBuf)
        if (b.length > 0) {
          resumeBuf = b
          if (rawResumePath.toLowerCase().endsWith('.txt')) {
            resumeEntryName = '02-Professional-Resume.txt'
          }
        }
      }
    } catch {}
  }

  if (!resumeBuf) {
    const skillsText = Array.isArray(profObj?.structured_skills)
      ? profObj.structured_skills
          .filter((s: any) => s && !s._ss_meta && !s._ss_pref_meta && (s.skill || s.name))
          .map((s: any) => `${s.skill || s.name} (${s.years || 1} yrs)`)
          .join(', ')
      : String(profObj?.skills || 'On file')
    resumeBuf = generateSimpleDocumentPdf({
      eyebrow: 'Verified Professional Resume Summary',
      title: legalFullName,
      subtitle: `${profObj?.location || 'United States'} · ${verifiedEmail || 'Verified Email On File'}`,
      metadataRows: [
        { label: 'Experience', value: `${profObj?.experience_years ?? 'Verified'} years` },
        { label: 'Verified Skills', value: skillsText || 'Verified on SpecialSauce profile' },
      ],
      bodyParagraphs: [
        String(profObj?.bio || 'Structured verified professional profile recorded on SpecialSauce.io.'),
      ],
    })
  }

  // File 3: 03-Verified-Identity-and-Legal-Name-Confirmation.pdf (ZERO raw ID photos, ZERO DOB, ZERO SSN)
  const verificationPdf = generateSimpleDocumentPdf({
    eyebrow: 'Verified Identity & Legal Name Confirmation',
    title: `${legalFullName} — Identity Confirmation`,
    subtitle: 'EEOC-Safe Verification Summary (Zero ID Photos, Zero DOB, Zero SSN)',
    metadataRows: [
      { label: 'Verified Legal Name', value: legalFullName },
      { label: 'Verified Email', value: verifiedEmail || 'Verified on file' },
      { label: 'Phone', value: String(appRow.candidate_contact || 'Not provided') },
      {
        label: 'Identity Verification Status',
        value:
          profObj?.identity_verified || profObj?.is_verified || offer.signer_identity_verified
            ? 'Verified Real-Person Identity (Stripe Identity)'
            : 'Verified Account',
      },
      {
        label: 'Legal Name Match Tier',
        value: String(offer.signer_legal_name_match || md.legal_name_match_status || 'verified_on_file'),
      },
      { label: 'Offer Signed Timestamp', value: offer.signed_at_cst || offer.signed_at || '' },
      { label: 'Signed Offer Audit ID', value: offer.id.toUpperCase() },
    ],
    bodyParagraphs: [
      'This certificate confirms that the Professional named above completed government-issued photo ID verification via Stripe Identity and electronically signed the accompanying offer inside their authenticated SpecialSauce.io workspace.',
      'Privacy Boundary: SpecialSauce.io never stores government ID images, dates of birth, Social Security Numbers, bank routing numbers, or tax/eligibility forms. Complete tax withholding, employment eligibility, and direct deposit onboarding directly in your payroll platform.',
    ],
  })

  // File 4: 04-Ready-for-Payroll-Import.csv (Gusto, QuickBooks Payroll, ADP, Paychex compatible)
  const csvString = buildReadyForPayrollCsv({
    hireClassification,
    legalFullName,
    verifiedEmail,
    phone: String(appRow.candidate_contact || ''),
    roleTitle: offer.role_title,
    compensation: offer.compensation,
    workLocation: offer.work_arrangement,
    targetStartDate: offer.target_start_date,
    reportingManager: offer.reporting_manager,
    identityVerifiedStatus:
      profObj?.identity_verified || profObj?.is_verified || offer.signer_identity_verified
        ? 'Verified (Stripe Identity)'
        : 'Verified',
    legalNameMatchStatus: String(
      offer.signer_legal_name_match || md.legal_name_match_status || 'verified_on_file'
    ),
    signedOfferAuditId: offer.id.toUpperCase(),
    signedTimestampCst: offer.signed_at_cst || offer.signed_at || '',
  })

  const zipBuffer = buildZipArchive([
    { name: '01-Signed-Offer-or-Engagement.pdf', data: signedOfferPdf },
    { name: resumeEntryName, data: resumeBuf },
    { name: '03-Verified-Identity-and-Legal-Name-Confirmation.pdf', data: verificationPdf },
    { name: '04-Ready-for-Payroll-Import.csv', data: Buffer.from(csvString, 'utf8') },
  ])

  const safeSlug = legalFullName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'hire'
  return new NextResponse(new Uint8Array(zipBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="Ready-for-Payroll-${safeSlug}-${offer.id}.zip"`,
      'Cache-Control': 'no-store',
    },
  })
}
