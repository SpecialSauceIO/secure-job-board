'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'

export default function PitchFilters({ 
  currentStatus, 
  currentDays, 
  currentQuery 
}: { 
  currentStatus: string, 
  currentDays: string, 
  currentQuery: string 
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [query, setQuery] = useState(currentQuery)

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    updateFilters('q', query)
  }

  const updateFilters = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value && value !== 'all') {
      params.set(key, value)
    } else {
      params.delete(key)
    }
    router.push(`/dashboard/employer/invitations?${params.toString()}`)
  }

  return (
    <div className="flex flex-col gap-3 bg-[#0f172a] p-4 sm:p-5 rounded-xl border border-slate-800">
      
      {/* Search Bar Row */}
      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pipeline by role, professional skills, or bio..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-800 bg-[#0b1220] focus:border-emerald-500 focus:outline-none text-[14px] font-medium text-slate-100 transition-all placeholder:text-slate-500"
          />
        </div>
        <button 
          type="submit" 
          className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-500 transition-colors text-[13px] shrink-0 cursor-pointer"
        >
          Search
        </button>
      </form>

      {/* Dropdown Filters Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative w-full sm:w-48">
          <select 
            value={currentStatus}
            onChange={(e) => updateFilters('status', e.target.value)}
            className="w-full text-[13px] font-medium text-slate-100 border border-slate-800 rounded-xl focus:border-emerald-500 focus:outline-none cursor-pointer bg-[#0b1220] px-3 py-2.5"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Only</option>
            <option value="accepted">Accepted Only</option>
            <option value="declined">Declined Only</option>
          </select>
        </div>

        <div className="relative w-full sm:w-48">
          <select 
            value={currentDays}
            onChange={(e) => updateFilters('days', e.target.value)}
            className="w-full text-[13px] font-medium text-slate-100 border border-slate-800 rounded-xl focus:border-emerald-500 focus:outline-none cursor-pointer bg-[#0b1220] px-3 py-2.5"
          >
            <option value="">All Time</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="180">Last 180 Days</option>
            <option value="365">Last 365 Days</option>
          </select>
        </div>
      </div>

    </div>
  )
}