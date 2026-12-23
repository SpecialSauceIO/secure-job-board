'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import EmployerAtsRoleBuilder, {
  RoleBuilderInitialData,
} from '@/components/EmployerAtsRoleBuilder'
import { extractRoleAtsMeta } from '@/lib/employer-ats'

export default function EditJobPage() {
  const router = useRouter()
  const params = useParams()
  const jobId = String(params?.id || '')

  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [initialData, setInitialData] = useState<RoleBuilderInitialData | null>(null)

  useEffect(() => {
    const loadJob = async () => {
      if (!jobId) return
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      const { data: job, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', jobId)
        .single()

      if (error || !job) {
        setErrorMsg('Role not found or you do not have permission to edit it.')
        setLoading(false)
        return
      }

      const rawReqs = Array.isArray(job.structured_requirements)
        ? job.structured_requirements
        : []
      const meta =
        rawReqs.find((r: any) => r && typeof r === 'object' && r._ss_job_meta === true) || {}
      const visibleSkills = rawReqs
        .filter((r: any) => r && typeof r === 'object' && !r._ss_job_meta && (r.skill || r.name))
        .map((r: any) => ({
          skill: String(r.skill || r.name || '').trim(),
          years: Math.max(1, Number(r.years) || 3),
        }))
        .filter((r: any) => r.skill.length > 0)

      const atsMeta = extractRoleAtsMeta(rawReqs)
      const payType: 'annual' | 'hourly' =
        meta.pay_type === 'hourly' ||
        (job.salary_max && job.salary_max > 0 && job.salary_max <= 500)
          ? 'hourly'
          : 'annual'

      setInitialData({
        id: String(job.id),
        title: String(job.title || ''),
        work_model: String(job.work_model || 'remote').toLowerCase(),
        location: String(meta.location || job.location || ''),
        employment_type: String(meta.employment_type || 'Full-Time (W-2)'),
        experience_level: String(meta.experience_level || 'Senior (5–8 yrs)'),
        openings_count: String(meta.openings_count || 1),
        education_req: String(
          meta.education_req || "Bachelor's Degree OR Equivalent Practical Experience"
        ),
        required_certifications: String(meta.required_certifications || ''),
        pay_type: payType,
        salary_min: job.salary_min != null ? String(job.salary_min) : '',
        salary_max: job.salary_max != null ? String(job.salary_max) : '',
        comp_perks: String(meta.comp_perks || 'Base Salary Only'),
        industry: String(meta.industry || 'Technology, Software & SaaS'),
        work_auth: String(meta.work_auth || 'US Authorized Only (No Sponsorship)'),
        hiring_timeline: String(meta.hiring_timeline || 'Active Hiring (2–4 Weeks)'),
        bridge_gate_mode:
          meta.bridge_gate_mode === 'advisory_score_verify' ||
          meta.bridge_gate_mode === 'identity_fast_pass'
            ? meta.bridge_gate_mode
            : 'credit_shield',
        post_verify_redirect_url: String(meta.post_verify_redirect_url || ''),
        dossier_notify_email: String(meta.dossier_notify_email || ''),
        dossier_webhook_url: String(meta.dossier_webhook_url || ''),
        mirror_to_directory: meta.mirror_to_directory !== false,
        visibility_mode: atsMeta.visibility_mode,
        confidential_teaser: atsMeta.confidential_teaser,
        pre_id_logistics: atsMeta.pre_id_logistics,
        human_intent_prompt: atsMeta.human_intent_prompt || '',
        description: String(job.description || ''),
        structured_requirements: visibleSkills,
        isPracticeDraft: Boolean(meta.practice_draft === true),
      })
      setLoading(false)
    }
    void loadJob()
  }, [jobId, router])

  return (
    <div className="max-w-5xl mx-auto py-3 space-y-5">
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard/employer/roles"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-400 hover:text-sky-300 transition"
        >
          ← Back to Roles
        </Link>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-8 text-center text-[15px] text-slate-400">
          Loading role details...
        </div>
      ) : errorMsg || !initialData ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.12] ss-rail-rose p-6 text-[15px] font-medium text-rose-200">
          {errorMsg || 'Role not found.'}
        </div>
      ) : (
        <EmployerAtsRoleBuilder
          mode="edit"
          initialData={initialData}
          onCancel={() => router.push('/dashboard/employer/roles')}
        />
      )}
    </div>
  )
}
