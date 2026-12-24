import type { Metadata } from 'next'
import { createClient } from '@/utils/supabase/server'
import { getOpsServiceClient } from '@/lib/ops-bridge'
import { resolvePublicApplyPortalContext } from '@/lib/apply-portal'
import {
  checkBridgeTrueFitStatus,
  extractRoleBridgeJobMeta,
  appendBridgeRedirectParams,
} from '@/lib/inbound-shield'
import { extractProfessionalDirectoryVisibility } from '@/lib/ecosystem-scope'
import {
  resolveChannelSourceFromParams,
  sanitizeReferralSeatCode,
} from '@/lib/ats-channel-attribution'
import {
  buildPublicJobPostingJsonLd,
  serializeJsonLdSafe,
} from '@/lib/job-posting-jsonld'
import ApplyPortalClient, { type ApplyPortalViewerState } from '@/components/ApplyPortalClient'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>
}): Promise<Metadata> {
  const { token } = await params
  const portal = await resolvePublicApplyPortalContext(token)
  if (!portal.active || !portal.role) {
    return {
      title: 'Position Closed',
      description: 'This position is no longer accepting applications.',
      robots: { index: false, follow: false },
    }
  }
  const shouldNoIndex = Boolean(
    portal.isConfidential ||
      portal.role.isConfidential ||
      portal.role.isPracticeDraft ||
      portal.role.isExpired
  )
  return {
    title: `${portal.role.title} at ${portal.companyName} | Apply`,
    description: `Apply directly for ${portal.role.title} (${portal.role.workModel} · ${portal.role.location}) at ${portal.companyName}.`,
    ...(shouldNoIndex ? { robots: { index: false, follow: false } } : {}),
  }
}

export default async function PublicApplyPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { token } = await params
  const sp = await searchParams
  const identityComplete = sp?.identity === 'complete'
  const previewGate = sp?.preview_gate === '1'
  const resolvedRef = sanitizeReferralSeatCode(sp?.ref)
  const resolvedSrc = resolveChannelSourceFromParams({
    src: sp?.src,
    utm_source: sp?.utm_source,
    ref: resolvedRef,
  })

  const portal = await resolvePublicApplyPortalContext(token)

  const jobPostingJsonLd =
    portal.active && portal.role
      ? buildPublicJobPostingJsonLd({
          isActive: true,
          isPracticeDraft: Boolean(portal.role.isPracticeDraft),
          isConfidential: Boolean(portal.isConfidential || portal.role.isConfidential),
          isExpired: Boolean(portal.role.isExpired),
          roleId: portal.role.id,
          title: portal.role.title,
          description: portal.role.description,
          datePostedIso: portal.role.createdAtIso,
          validThroughIso: portal.role.validThroughIso,
          employmentType: portal.role.employmentType,
          workModel: portal.role.workModel,
          location: portal.role.location,
          companyName: portal.companyName,
          companyWebsiteUrl: portal.companyWebsiteUrl,
          companyLogoUrl: portal.companyLogoUrl,
          salaryMin: portal.role.salaryMin,
          salaryMax: portal.role.salaryMax,
          payType: portal.role.payType,
          canonicalApplyUrl: `https://www.specialsauce.io/apply/${encodeURIComponent(portal.token)}`,
        })
      : null

  const initialViewer: ApplyPortalViewerState = {
    authenticated: false,
    viewerRole: null,
    fullName: null,
    email: null,
    isIdVerified: false,
    hasStructuredSkills: false,
    directoryVisibility: 'this_application_only',
    alreadyRedeemed: false,
    existingReferenceId: null,
    existingPostVerifyRedirectUrl: null,
    existingDestinationUrl: null,
    lockedBelowThreshold: false,
    preStripePassed: false,
    preStripeWaived: false,
  }

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const adminDb = getOpsServiceClient() || supabase
      const { data: profile } = await adminDb
        .from('profiles')
        .select('role, full_name, identity_verified, is_verified, is_discoverable, structured_skills')
        .eq('id', user.id)
        .maybeSingle()

      const isEmployer = profile?.role === 'employer'
      const isDevPreviewGate = previewGate && process.env.NODE_ENV !== 'production'
      const isIdVerified =
        !isDevPreviewGate &&
        Boolean(
          profile?.identity_verified === true ||
            String(profile?.identity_verified) === 'true' ||
            profile?.is_verified === true ||
            String(profile?.is_verified) === 'true'
        )
      const rawSkills = Array.isArray(profile?.structured_skills) ? profile.structured_skills : []
      const visibleSkills = rawSkills.filter(
        (s: any) => s && typeof s === 'object' && !s._ss_meta && !s._ss_pref_meta && (s.skill || s.name)
      )

      initialViewer.authenticated = true
      initialViewer.viewerRole = isEmployer ? 'employer' : 'professional'
      initialViewer.fullName =
        (profile?.full_name ? String(profile.full_name).trim() : null) ||
        (user.user_metadata?.full_name ? String(user.user_metadata.full_name).trim() : null)
      initialViewer.email = user.email || null
      initialViewer.isIdVerified = isIdVerified
      initialViewer.hasStructuredSkills = visibleSkills.length > 0
      initialViewer.directoryVisibility = extractProfessionalDirectoryVisibility(
        profile?.structured_skills,
        profile?.is_discoverable
      )

      if (!isEmployer && portal.active && portal.role) {
        const [{ data: existingApp }, trueFitStatus] = await Promise.all([
          adminDb
            .from('applications')
            .select('id, initiated_by')
            .eq('job_id', portal.role.id)
            .eq('candidate_id', user.id)
            .maybeSingle(),
          checkBridgeTrueFitStatus({
            rawToken: token,
            jobId: portal.role.id,
            mode: portal.mode,
            userId: user.id,
            userEmail: String(user.email || '').trim().toLowerCase(),
            forceFresh: true,
          }),
        ])

        if (existingApp?.id) {
          const refId = `SS-${String(existingApp.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`
          let redirectUrl: string | null = null
          const { data: jobReqsRow } = await adminDb
            .from('jobs')
            .select('structured_requirements')
            .eq('id', portal.role.id)
            .maybeSingle()
          if (jobReqsRow?.structured_requirements) {
            const bridgeMeta = extractRoleBridgeJobMeta(jobReqsRow.structured_requirements)
            redirectUrl = appendBridgeRedirectParams(bridgeMeta.post_verify_redirect_url, refId)
          }
          initialViewer.alreadyRedeemed = true
          initialViewer.existingReferenceId = refId
          initialViewer.existingPostVerifyRedirectUrl = redirectUrl
          initialViewer.existingDestinationUrl =
            existingApp.initiated_by === 'employer'
              ? '/dashboard/invitations'
              : '/dashboard/applications'
        }

        initialViewer.lockedBelowThreshold = Boolean(trueFitStatus.locked && !trueFitStatus.waived)
        initialViewer.preStripePassed = Boolean(trueFitStatus.passed || trueFitStatus.waived)
        initialViewer.preStripeWaived = Boolean(trueFitStatus.waived)
      }
    }
  } catch {
    // Unauthenticated or session check failed — continue cleanly as logged-out guest
  }

  return (
    <>
      {jobPostingJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLdSafe(jobPostingJsonLd),
          }}
        />
      )}
      <ApplyPortalClient
        portal={portal}
        initialViewer={initialViewer}
        initialIdentityComplete={identityComplete}
        initialSrc={resolvedSrc}
        initialRef={resolvedRef}
      />
    </>
  )
}
