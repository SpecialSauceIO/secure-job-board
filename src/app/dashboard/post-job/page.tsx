import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { createJob } from '../actions'
import { SubmitButton } from '@/components/SubmitButton'
import Link from 'next/link'

export default async function PostJobPage() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
    
  if (profile?.role !== 'employer') redirect('/dashboard')
  redirect('/dashboard/employer/roles/new')

  return (
    <div className="mx-auto max-w-3xl rounded-xl bg-[#0f172a] p-5 sm:p-8 border border-slate-800 ss-rail-emerald">
      <div className="mb-8 flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold text-slate-100">
            Post a New Role
          </h2>
          <p className="text-[14px] text-slate-400 mt-1">
            Create a protected posting to attract verified talent.
          </p>
        </div>
        <Link 
          href="/dashboard" 
          className="text-[13px] font-semibold text-emerald-400 hover:text-emerald-300"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <form action={createJob} className="space-y-6">
        <div className="space-y-4 rounded-xl bg-[#0b1220] p-6 border border-slate-800">
          <div>
            <label className="block text-[13px] font-medium text-slate-300">
              Job Title
            </label>
            <input 
              type="text" 
              name="title" 
              required 
              placeholder="e.g. Senior Frontend Developer" 
              className="mt-1.5 block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none text-[14px] py-2.5 px-3.5" 
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-slate-300">
              Job Description
            </label>
            <p className="text-[13px] text-slate-400 mb-2 mt-1">
              Focus on responsibilities and required skills. Do not include your company name.
            </p>
            <textarea 
              name="description" 
              rows={5} 
              required 
              placeholder="We are looking for..." 
              className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none text-[14px] py-2.5 px-3.5" 
            />
          </div>
        </div>

        <div className="space-y-4 rounded-xl bg-[#0b1220] p-6 border border-slate-800">
          <h3 className="text-[15px] font-semibold text-slate-100 border-b pb-2.5 border-slate-800">
            Targeting Details
          </h3>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-[13px] font-medium text-slate-300">
                Industry
              </label>
              <input 
                type="text" 
                name="industry" 
                placeholder="e.g. Fintech, Healthcare" 
                className="mt-1.5 block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none text-[14px] py-2.5 px-3.5" 
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-slate-300">
                Work Model
              </label>
              <select 
                name="workModel" 
                className="mt-1.5 block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 focus:border-emerald-500 focus:outline-none text-[14px] py-2.5 px-3.5"
              >
                <option value="On-Site">On-Site</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Remote">Remote</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-slate-300">
                Minimum Salary (USD)
              </label>
              <div className="mt-1.5 relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <span className="text-slate-400 text-[14px]">$</span>
                </div>
                <input 
                  type="number" 
                  name="minSalary" 
                  placeholder="80000" 
                  className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 pl-8 pr-3.5 py-2.5 focus:border-emerald-500 focus:outline-none text-[14px] font-mono" 
                />
              </div>
            </div>
            
            <div>
              <label className="block text-[13px] font-medium text-slate-300">
                Maximum Salary (USD)
              </label>
              <div className="mt-1.5 relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                  <span className="text-slate-400 text-[14px]">$</span>
                </div>
                <input 
                  type="number" 
                  name="maxSalary" 
                  placeholder="120000" 
                  className="block w-full rounded-xl border border-slate-800 bg-[#020617] text-slate-100 placeholder:text-slate-500 pl-8 pr-3.5 py-2.5 focus:border-emerald-500 focus:outline-none text-[14px] font-mono" 
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-[#0b1220] p-5 border border-slate-800 ss-rail-sky flex items-start gap-4">
          <div className="flex h-6 items-center">
            <input 
              type="checkbox" 
              name="aiReview" 
              id="aiReview" 
              defaultChecked 
              className="h-4 w-4 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500" 
            />
          </div>
          <div>
            <label htmlFor="aiReview" className="text-[15px] font-semibold text-slate-100">
              Enable Automated TrueFit Score™ Screening
            </label>
            <p className="text-[13px] text-slate-400 mt-1">
              Our TrueFit Score™ engine automatically evaluates incoming protected profiles against your role requirements to highlight top matches.
            </p>
          </div>
        </div>

        <div className="pt-4 flex justify-end gap-3">
          <Link 
            href="/dashboard" 
            className="rounded-xl border border-slate-800 bg-[#0b1220] px-4 py-2.5 text-[13px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition"
          >
            Cancel
          </Link>
          <SubmitButton 
            pendingText="Publishing..." 
            className="rounded-xl bg-emerald-600 px-6 py-2.5 text-[13px] font-semibold text-white hover:bg-emerald-500 transition cursor-pointer"
          >
            Publish Job
          </SubmitButton>
        </div>
      </form>
    </div>
  )
}