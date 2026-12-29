'use client'

import React, { useState } from 'react'
import type { KbArticleSection } from '@/constants/faqs'

interface KbVisualAidProps {
  faqId: string
  category?: string
  answer?: string
  sections?: KbArticleSection[]
}

interface ScreenshotGuide {
  src: string
  alt: string
  badge?: string
  title?: string
  steps?: string[]
  accent?: 'emerald' | 'sky' | 'amber'
}

const CACHE_V = '20261228_v2'

function InlineScreenshot({
  src,
  alt,
  onZoom,
}: {
  src: string
  alt: string
  onZoom: (g: { src: string; alt: string; title: string }) => void
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#020617] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-[#0f172a] border-b border-slate-800">
        <span className="text-[12px] font-semibold text-slate-300 truncate">
          {alt}
        </span>
        <button
          type="button"
          onClick={() => onZoom({ src, alt, title: alt })}
          className="text-[11px] font-bold text-sky-300 hover:text-sky-200 underline underline-offset-4 cursor-pointer shrink-0"
        >
          Enlarge ⤢
        </button>
      </div>
      <button
        type="button"
        onClick={() => onZoom({ src, alt, title: alt })}
        aria-label={`Enlarge screenshot: ${alt}`}
        className="block w-full bg-[#020617] text-left cursor-zoom-in group overflow-hidden"
      >
        <img
          src={`${src}?v=${CACHE_V}`}
          alt={alt}
          loading="lazy"
          className="w-full h-auto max-h-[440px] object-contain object-top transition-transform duration-300 group-hover:scale-[1.01]"
        />
      </button>
    </div>
  )
}

function TrueFitPillarChart() {
  const pillars = [
    { label: 'Core Competencies (Required Skills Match)', pct: 50, color: 'bg-sky-500' },
    { label: 'Skill Tenure (Years of Experience)', pct: 25, color: 'bg-emerald-500' },
    { label: 'Industry & Credentials (Certifications / Licenses)', pct: 15, color: 'bg-sky-400' },
    { label: 'Logistics & Pay Alignment', pct: 5, color: 'bg-emerald-400' },
    { label: 'Execution & Profile Completeness', pct: 5, color: 'bg-slate-400' },
  ]
  return (
    <div
      data-kb-visual-aid="true"
      className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-bold text-white">
          TrueFit™ 5-Pillar Weight Breakdown
        </span>
        <span className="text-[11px] font-mono font-bold text-emerald-300">
          40%+ Required to Apply
        </span>
      </div>
      <div className="space-y-2">
        {pillars.map((p) => (
          <div key={p.label} className="space-y-1">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-slate-200">{p.label}</span>
              <span className="font-mono font-bold text-white">{p.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${p.color}`}
                style={{ width: `${Math.max(p.pct * 1.8, 10)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function RbacMatrixTable() {
  const rows = [
    { role: 'Admin', roles: 'All', pipeline: 'All', scorecards: 'Yes', offers: 'Yes', pay: 'Visible', billing: 'Full' },
    { role: 'Recruiter / HR', roles: 'All', pipeline: 'All', scorecards: 'Yes', offers: 'Yes', pay: 'Visible', billing: 'View' },
    { role: 'Hiring Manager', roles: 'Assigned', pipeline: 'Assigned', scorecards: 'Yes', offers: 'Assigned', pay: 'Visible', billing: 'Hidden' },
    { role: 'Interviewer', roles: 'Assigned', pipeline: 'View Only', scorecards: 'Yes', offers: 'Masked', pay: 'Masked', billing: 'Hidden' },
  ]
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4 overflow-x-auto">
      <div className="text-[13px] font-bold text-white mb-2.5">
        4-Role RBAC Permission Matrix ($0/user Unlimited Seats)
      </div>
      <table className="w-full text-left text-[12px] border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400">
            <th className="py-2 pr-3 font-bold">Seat Role</th>
            <th className="py-2 px-2 font-bold">Roles</th>
            <th className="py-2 px-2 font-bold">Pipeline</th>
            <th className="py-2 px-2 font-bold">Scorecards</th>
            <th className="py-2 px-2 font-bold">Offers</th>
            <th className="py-2 px-2 font-bold">Pay Bands</th>
            <th className="py-2 pl-2 font-bold">Billing</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70 text-slate-200">
          {rows.map((r) => (
            <tr key={r.role}>
              <td className="py-2 pr-3 font-bold text-white whitespace-nowrap">{r.role}</td>
              <td className="py-2 px-2">{r.roles}</td>
              <td className="py-2 px-2">{r.pipeline}</td>
              <td className="py-2 px-2 text-emerald-300 font-semibold">{r.scorecards}</td>
              <td className={`py-2 px-2 ${r.offers === 'Masked' ? 'text-amber-300 font-semibold' : ''}`}>{r.offers}</td>
              <td className={`py-2 px-2 ${r.pay === 'Masked' ? 'text-amber-300 font-semibold' : 'text-emerald-300'}`}>{r.pay}</td>
              <td className="py-2 pl-2 text-slate-400">{r.billing}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Employer ATS screenshots (Batches 2 & 3 will be audited and converted to inline sections next)
const LEGACY_ATS_SCREENSHOTS: Record<string, ScreenshotGuide[]> = {
  ats1: [{ src: '/media/kb/ats1-team-seats.png', alt: 'Company & Portal → Team Seats & Personal Referral Links' }],
  ats2: [{ src: '/media/kb/ats2-custom-roles-recusals.png', alt: 'Company & Portal → Team Seats → Custom Roles & Recusals' }],
  ats3: [{ src: '/media/kb/ats3-role-builder.png', alt: 'Roles → New Role (4-Tab Role Builder)' }],
  ats4: [
    { src: '/media/kb/ats4-careers-portal.png', alt: 'Company & Portal → Profile & Careers Portal' },
    { src: '/media/kb/ats4-share-qr-kit.png', alt: 'Roles → Share & QR Kit' },
  ],
  ats5: [{ src: '/media/kb/ats5-talent-directory.png', alt: 'Talent Directory → Search Verified Professionals' }],
  ats6: [{ src: '/media/kb/ats6-pipeline-triple-pane.png', alt: 'Pipeline → Triple-Pane Dossier & Side-by-Side PDF Resume' }],
  ats7: [{ src: '/media/kb/ats7-interview-scheduling.png', alt: 'Pipeline Dossier → Schedule Tab' }],
  ats8: [{ src: '/media/kb/ats8-secure-chat-dock.png', alt: 'Secure Chat Dock → Hiring Team vs. Applicants' }],
  ats10: [{ src: '/media/kb/ats10-reporting-general.png', alt: 'Reporting Studio → General Reporting & CSV Exports' }],
  ats11: [{ src: '/media/kb/ats11-advanced-bi.png', alt: 'Reporting Studio → Advanced Studio (BI)' }],
  ats12: [{ src: '/media/kb/ats12-offer-payroll.png', alt: 'Pipeline Dossier → Offer Tab' }],
  ats13: [{ src: '/media/kb/ats13-billing-runrate.png', alt: 'Billing & Plan Settings → Monthly Run-Rate & Reserve Packs' }],
}

export default function KbVisualAid({ faqId, answer, sections }: KbVisualAidProps) {
  const [zoomed, setZoomed] = useState<{ src: string; alt: string; title: string } | null>(null)

  const showTrueFitChart = faqId === 'c10'
  const showRbacTable = faqId === 'ats1' || faqId === 'e6'
  const legacyScreenshots = !sections ? LEGACY_ATS_SCREENSHOTS[faqId] || [] : []

  return (
    <div className="space-y-4">
      {sections && sections.length > 0 ? (
        <div className="space-y-5">
          {sections.map((sec, idx) => (
            <div
              key={`${faqId}-sec-${idx}`}
              className={idx > 0 ? 'pt-4 border-t border-slate-800/70 space-y-3' : 'space-y-3'}
            >
              {sec.heading && (
                <h4 className="text-[15px] font-bold text-white">
                  {sec.heading}
                </h4>
              )}
              <div className="whitespace-pre-line">{sec.body}</div>
              {sec.screenshot && (
                <InlineScreenshot
                  src={sec.screenshot.src}
                  alt={sec.screenshot.alt}
                  onZoom={setZoomed}
                />
              )}
            </div>
          ))}
        </div>
      ) : (
        <>
          {answer && <div className="whitespace-pre-line">{answer}</div>}
          {legacyScreenshots.map((g) => (
            <InlineScreenshot
              key={`${faqId}-${g.src}`}
              src={g.src}
              alt={g.alt}
              onZoom={setZoomed}
            />
          ))}
        </>
      )}

      {showTrueFitChart && <TrueFitPillarChart />}
      {showRbacTable && <RbacMatrixTable />}

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomed.title}
          onClick={() => setZoomed(null)}
          className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-6xl w-full rounded-2xl border border-slate-700 bg-[#0b1220] overflow-hidden shadow-2xl cursor-default"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-[#020617]">
              <span className="text-sm font-bold text-white truncate">
                {zoomed.title}
              </span>
              <button
                type="button"
                onClick={() => setZoomed(null)}
                className="px-3 py-1 rounded-lg border border-slate-700 bg-[#0f172a] hover:bg-slate-800 text-xs font-bold text-white cursor-pointer shrink-0"
              >
                Close ✕
              </button>
            </div>
            <div className="max-h-[78vh] overflow-auto bg-[#020617]">
              <img
                src={`${zoomed.src}?v=${CACHE_V}`}
                alt={zoomed.alt}
                className="w-full h-auto block"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
