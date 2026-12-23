'use client'

import { useState, useEffect } from 'react'

export function StructuredSkillEditor({ initialSkills = [] }: { initialSkills?: any[] }) {
  const [skills, setSkills] = useState<{skill: string, years: number | string}[]>([])
  const initialSig = JSON.stringify(initialSkills || [])
  useEffect(() => {
    setSkills(Array.isArray(initialSkills) ? initialSkills : [])
  }, [initialSig])

  // This ensures the UI instantly updates when the AI finishes scanning the resume
  useEffect(() => {
    if (Array.isArray(initialSkills) && initialSkills.length > 0) {
      setSkills(initialSkills)
    } else if (skills.length === 0) {
      setSkills([{ skill: '', years: '' }])
    }
  }, [initialSkills])

  const addSkill = () => {
    setSkills([...skills, { skill: '', years: '' }])
  }

  const removeSkill = (index: number) => {
    const newSkills = [...skills]
    newSkills.splice(index, 1)
    setSkills(newSkills)
  }

  const updateSkill = (index: number, field: string, value: string) => {
    const newSkills = [...skills]
    // @ts-ignore
    newSkills[index][field] = field === 'years' ? (value === '' ? '' : parseInt(value)) : value
    setSkills(newSkills)
  }

  const cleanSkills = skills.filter(s => s.skill.trim() !== '')

  return (
    <div className="bg-[#0b1220] p-4 sm:p-5 rounded-xl border border-slate-800">
      <label className="block text-[14px] font-semibold text-slate-200 mb-1">Structured Skills &amp; Experience</label>
      <p className="text-[13px] text-slate-400 mb-4">List your core skills and years of experience with each.</p>

      <div className="space-y-3 mb-4">
        {skills.map((s, i) => (
          <div key={i} className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <input
              type="text"
              value={s.skill}
              onChange={(e) => updateSkill(i, 'skill', e.target.value)}
              placeholder="Skill (e.g. React, Agile, Python)"
              className="flex-1 w-full rounded-lg border border-slate-700 px-3.5 py-2.5 text-[15px] focus:border-sky-500 focus:outline-none bg-[#0f172a] text-white placeholder:text-slate-500"
              required
            />
            <div className="relative w-full sm:w-40 shrink-0">
              <input
                type="number"
                value={s.years}
                onChange={(e) => updateSkill(i, 'years', e.target.value)}
                placeholder="Years"
                className="w-full rounded-lg border border-slate-700 px-3.5 py-2.5 text-[15px] font-mono tabular-nums focus:border-sky-500 focus:outline-none bg-[#0f172a] text-white placeholder:text-slate-500"
                required
                min="0"
              />
              <span className="absolute right-8 top-1/2 -translate-y-1/2 text-[13px] text-slate-400 font-medium pointer-events-none">
                Yrs
              </span>
            </div>
            <button
              type="button"
              onClick={() => removeSkill(i)}
              className="text-slate-400 hover:text-rose-400 transition-colors p-2 shrink-0 self-end sm:self-auto cursor-pointer"
              title="Remove Skill"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addSkill}
        className="text-[14px] font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1.5 mt-3 transition-colors cursor-pointer"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4"></path></svg>
        Add Another Skill
      </button>

      {/* Hidden input securely passes the JSON array to the server action */}
      <input type="hidden" name="structured_skills" value={JSON.stringify(cleanSkills)} />
    </div>
  )
}