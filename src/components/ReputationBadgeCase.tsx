"use client"

import { useState } from "react"
import {
  GamificationSummary,
  MetalTierConfig,
} from "@/constants/gamification"

const SIGNAL_PALETTES = [
  {
    pill: "bg-emerald-500/[0.12] text-emerald-300",
    icon: "text-emerald-400 font-semibold",
    card: "bg-[#0f172a] border-slate-800 ss-rail-emerald",
    tag: "bg-emerald-500/[0.12] text-emerald-300",
  },
  {
    pill: "bg-sky-500/[0.12] text-sky-300",
    icon: "text-sky-400 font-semibold",
    card: "bg-[#0f172a] border-slate-800 ss-rail-sky",
    tag: "bg-sky-500/[0.12] text-sky-300",
  },
  {
    pill: "bg-amber-500/[0.12] text-amber-300",
    icon: "text-amber-400 font-semibold",
    card: "bg-[#0f172a] border-slate-800 ss-rail-amber",
    tag: "bg-amber-500/[0.12] text-amber-300",
  },
  {
    pill: "bg-teal-500/[0.12] text-teal-300",
    icon: "text-teal-400 font-semibold",
    card: "bg-[#0f172a] border-slate-800 ss-rail-emerald",
    tag: "bg-teal-500/[0.12] text-teal-300",
  },
]

function getSignalPalette(badgeId: string, idx: number) {
  let hash = idx
  for (let i = 0; i < badgeId.length; i++) {
    hash = (hash * 31 + badgeId.charCodeAt(i)) % SIGNAL_PALETTES.length
  }
  return SIGNAL_PALETTES[Math.abs(hash) % SIGNAL_PALETTES.length]
}

export function RankAndFounderPill({
  isFounder = true,
  founderText = "Founding Member",
  size = "sm",
}: {
  level?: number
  tier?: MetalTierConfig
  isFounder?: boolean
  founderText?: string
  size?: "xs" | "sm"
}) {
  if (!isFounder) return null

  const paddingClass =
    size === "xs" ? "px-2.5 py-0.5 text-[13px]" : "px-3 py-1 text-[13px]"

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${paddingClass} bg-amber-500/[0.12] text-amber-300`}
    >
      <span className="text-amber-400">★</span>
      <span>{founderText}</span>
    </span>
  )
}

export default function ReputationBadgeCase({
  summary,
}: {
  summary: GamificationSummary
}) {
  const [isExpanded, setIsExpanded] = useState(false)

  const unlockedBadges = summary.badges.filter((b) => b.unlocked)
  const unlockedCount = unlockedBadges.length

  const isFounderBadge = (id: string) =>
    id === "founder_season_0" || id === "founder_partner"

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden">
      {/* Minimalist Single-Row Earned Behavioral Signals Bar */}
      <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Earned Distinctions
          </span>

          {unlockedBadges.map((badge, idx) => {
            const isFounder = isFounderBadge(badge.id)
            const palette = getSignalPalette(badge.id, idx)
            return (
              <span
                key={badge.id}
                title={badge.description}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-semibold ${
                  isFounder
                    ? "bg-amber-500/[0.12] text-amber-300"
                    : palette.pill
                }`}
              >
                <span
                  className={
                    isFounder
                      ? "text-amber-400 font-semibold"
                      : palette.icon
                  }
                >
                  {isFounder ? "★" : "✓"}
                </span>
                <span>{badge.title}</span>
              </span>
            )
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[13px] font-mono tabular-nums text-slate-400 font-semibold">
            {unlockedCount} of {summary.badges.length} Active
          </span>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 hover:border-slate-600 bg-[#0b1220] hover:bg-slate-800 text-slate-200 text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <span>{isExpanded ? "Hide Details" : "Distinction Criteria"}</span>
            <svg
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                isExpanded ? "rotate-180" : ""
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.25"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Collapsible Behavioral Distinction Criteria Drawer */}
      {isExpanded && (
        <div className="px-5 py-5 bg-[#0b1220] border-t border-slate-800 space-y-4">
          <p className="text-[14px] text-slate-400 leading-relaxed">
            Profile distinctions are earned automatically through verified account setup, timely responsiveness, and milestone activity.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {summary.badges.map((badge, idx) => {
              const isFounder = isFounderBadge(badge.id)
              const palette = getSignalPalette(badge.id, idx)
              return (
                <div
                  key={badge.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    badge.unlocked
                      ? isFounder
                        ? "bg-[#0f172a] border-slate-800 ss-rail-amber"
                        : palette.card
                      : "bg-[#0f172a]/60 border-slate-800/80 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4
                      className={`text-[14px] font-semibold truncate ${
                        badge.unlocked
                          ? isFounder
                            ? "text-amber-300"
                            : "text-white"
                          : "text-slate-400"
                      }`}
                    >
                      {isFounder && badge.unlocked ? `★ ${badge.title}` : badge.title}
                    </h4>
                    <span
                      className={`text-[13px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                        badge.unlocked
                          ? isFounder
                            ? "bg-amber-500/[0.12] text-amber-300"
                            : palette.tag
                          : "bg-slate-500/[0.12] text-slate-400"
                      }`}
                    >
                      {badge.unlocked ? (isFounder ? "★ Charter" : "✓ Active") : "Pending"}
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed mt-2 text-slate-300">
                    {badge.description}
                  </p>
                  {!badge.unlocked && badge.progressText && (
                    <p className="text-[13px] font-medium text-slate-400 mt-2">
                      To unlock: {badge.progressText}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
