'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { resolveEmployerTierInfo } from '@/app/dashboard/actions'
import { getEmployerRbacPolicyAction } from '@/app/dashboard/employer-rbac-actions'
import EmployerRestrictedAccessPanel from '@/components/EmployerRestrictedAccessPanel'
import EmployerAtsRoleBuilder from '@/components/EmployerAtsRoleBuilder'

export default function NewJobPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [isPracticeMode, setIsPracticeMode] = useState(false)
  const [restrictedRoleLabel, setRestrictedRoleLabel] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }
      const [{ data: member }, rbacRes] = await Promise.all([
        supabase
          .from('organization_members')
          .select('organization_id, role')
          .eq('user_id', user.id)
          .maybeSingle(),
        getEmployerRbacPolicyAction(),
      ])

      if (rbacRes.ok && rbacRes.access && !rbacRes.access.capabilities.canManageRolesAndTemplates) {
        setRestrictedRoleLabel(rbacRes.access.baseRoleLabel)
        setLoading(false)
        return
      }

      if (member?.organization_id) {
        const { data: orgObj } = await supabase
          .from('organizations')
          .select('verification_status, subscription_status, subscription_tier, description')
          .eq('id', member.organization_id)
          .single()
        const resolved = await resolveEmployerTierInfo(orgObj)
        const hasFounding = Boolean(
          resolved.tier === 'free' && resolved.isFoundingLaunch && !resolved.foundingRoleConsumed
        )
        const hasLive = (resolved.tier !== 'free' && resolved.maxActiveJobs > 0) || hasFounding
        setIsPracticeMode(!hasLive)
      }
      setLoading(false)
    }
    void load()
  }, [router])

  if (!loading && restrictedRoleLabel) {
    return (
      <EmployerRestrictedAccessPanel
        title="Role Builder Access Restricted"
        description="Your current seat permissions do not include creating or editing Protected Roles. Ask a Workspace Owner or Admin if you need Role Builder permissions."
        roleLabel={restrictedRoleLabel}
        backHref="/dashboard/employer/roles"
        backLabel="Return to Roles"
      />
    )
  }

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
          Loading Role Builder...
        </div>
      ) : (
        <EmployerAtsRoleBuilder
          mode="create"
          isPracticeMode={isPracticeMode}
          onCancel={() => router.push('/dashboard/employer/roles')}
        />
      )}
    </div>
  )
}
