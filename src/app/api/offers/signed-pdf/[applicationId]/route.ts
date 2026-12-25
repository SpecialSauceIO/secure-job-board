import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { generateSimpleDocumentPdf } from '@/lib/pdf-zip-builder'
import {
  FormalOfferRecord,
  getFormalOfferClassificationLabel,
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
    .select('id, candidate_id, match_data, jobs(id, title, employer_id, organization_id, structured_requirements)')
    .eq('id', cleanAppId)
    .maybeSingle()

  if (!appRow) {
    return NextResponse.json({ error: 'Application not found.' }, { status: 404 })
  }

  const jobObj: any = Array.isArray(appRow.jobs) ? appRow.jobs[0] : appRow.jobs
  const isProfessionalOwner = String(appRow.candidate_id) === String(user.id)
  let isEmployerAuthorized = false
  if (!isProfessionalOwner && jobObj?.organization_id) {
    const { data: mem } = await adminDb
      .from('organization_members')
      .select('organization_id, role, organizations:organization_id (description)')
      .eq('user_id', user.id)
      .eq('organization_id', jobObj.organization_id)
      .maybeSingle()
    if (mem?.organization_id) {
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
      isEmployerAuthorized = Boolean(
        seatAccess.capabilities.canViewCompensationAndOffers &&
          canSeatAccessApplication({
            access: seatAccess,
            userId: user.id,
            userEmail: user.email,
            jobId: jobObj?.id,
            applicationId: appRow.id,
            jobEmployerId: jobObj?.employer_id,
            jobStructuredRequirements: jobObj?.structured_requirements,
            appMatchData: appRow.match_data,
          })
      )
    }
  }

  if (!isProfessionalOwner && !isEmployerAuthorized) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const md = appRow.match_data && typeof appRow.match_data === 'object' ? appRow.match_data : {}
  const offer = md._ss_meta?.formal_offer as FormalOfferRecord | undefined
  if (!offer || offer.status !== 'signed') {
    return NextResponse.json(
      { error: 'Signed offer PDF is available only after electronic acceptance.' },
      { status: 404 }
    )
  }

  const isC2H = offer.mode === 'contract_to_hire'
  const pdfBuf = generateSimpleDocumentPdf({
    eyebrow: getFormalOfferModeLabel(offer.mode),
    title: `${offer.role_title} — ${offer.employer_org_name}`,
    subtitle: `Document ID: ${offer.id.toUpperCase()} (Version ${offer.version}) · Locked Signed Copy`,
    metadataRows: [
      { label: 'Employer', value: offer.employer_org_name },
      { label: 'Professional (Signer)', value: offer.signed_legal_name || 'Verified Professional' },
      { label: 'Classification', value: getFormalOfferClassificationLabel(offer.mode) },
      { label: isC2H ? 'Contract Rate & Cadence' : 'Compensation & Cadence', value: offer.compensation },
      ...(isC2H && offer.contract_duration
        ? [{ label: 'Initial Contract Period', value: offer.contract_duration }]
        : []),
      ...(isC2H && offer.conversion_terms
        ? [{ label: 'Target Direct W-2 Conversion', value: offer.conversion_terms }]
        : []),
      { label: 'Target Start Date', value: offer.target_start_date },
      { label: 'Work Arrangement & Location', value: offer.work_arrangement },
      { label: 'Reporting Contact / Manager', value: offer.reporting_manager },
      { label: 'Offer Expiration Date', value: `${offer.expiration_date} (11:59 PM CT)` },
    ],
    bodyParagraphs: [offer.letter_body],
    certificateTitle: 'Identity-Backed Electronic Signature & Audit Trail Certificate',
    certificateLines: [
      `Electronic Signature (Legal Full Name): ${offer.signed_legal_name || 'Verified Signer'}`,
      `Signed Timestamp (Central Time): ${offer.signed_at_cst || offer.signed_at || ''}`,
      `Signed Timestamp (UTC ISO): ${offer.signed_at || ''}`,
      `SpecialSauce Verified Identity Status: ${offer.signer_identity_verified ? 'Verified via Stripe Identity' : 'Verified Account'}`,
      `Legal Name Match Tier: ${offer.signer_legal_name_match || 'verified_on_file'}`,
      `Document Integrity Hash (SHA-256): ${offer.content_sha256}`,
      `Audit Fingerprints: Signer ID ${String(offer.signer_user_id || '').slice(0, 12)} | IP Hash ${offer.signer_ip_hash || 'n/a'} | UA Hash ${offer.signer_ua_fingerprint || 'n/a'}`,
    ],
    footerNote:
      'Generated by SpecialSauce.io. Tax withholding, employment eligibility, and direct deposit onboarding occur directly in the employer HR/payroll platform.',
  })

  return new NextResponse(new Uint8Array(pdfBuf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Signed-Offer-${offer.id}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
