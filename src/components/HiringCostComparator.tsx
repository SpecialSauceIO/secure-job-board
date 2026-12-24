'use client';

import Link from 'next/link';
import { useState } from 'react';

const TEAM_SEAT_PRESETS = [3, 5, 10, 25] as const;
const OPEN_ROLE_PRESETS = [
  { value: 0, label: '0 (Between Hires)' },
  { value: 1, label: '1' },
  { value: 3, label: '3' },
  { value: 5, label: '5' },
] as const;

const clampInt = (val: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(val)));

export function HiringCostComparator() {
  const [teamSeats, setTeamSeats] = useState<number>(5);
  const [openRoles, setOpenRoles] = useState<number>(0);

  const ssMonthlyTotal = 99 + openRoles * 149;
  const legacyLow = 299 + Math.max(0, teamSeats - 2) * 35 + openRoles * 175;
  const legacyHigh = 699 + Math.max(0, teamSeats - 2) * 65 + openRoles * 375;

  const updateTeamSeats = (next: number) => {
    setTeamSeats(clampInt(next, 1, 100));
  };

  const updateOpenRoles = (next: number) => {
    setOpenRoles(clampInt(next, 0, 30));
  };

  return (
    <div className="space-y-7">
      {/* Section Header */}
      <div className="max-w-3xl mx-auto text-center">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider mb-3">
          TRANSPARENT PRICING MATH
        </span>
        <h2 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-white tracking-tight">
          Hire More. Spend a Fraction.
        </h2>
        <p className="mt-2.5 text-sm sm:text-base text-slate-200">
          Set open roles to 0 to see your cost between hires, or add the roles you are filling right now.
        </p>
      </div>

      {/* Dual-Mode Interactive Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Control A: Hiring Team Seats */}
        <div className="rounded-2xl border border-slate-700 bg-[#0b1220] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p
                id="comparator-team-seats-label"
                className="block text-base sm:text-lg font-extrabold text-white"
              >
                Hiring Team Seats
              </p>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Admins, HR, Hiring Managers &amp; Interviewers
              </p>
            </div>

            <div
              role="group"
              aria-labelledby="comparator-team-seats-label"
              className="inline-flex items-center rounded-xl border border-slate-700 bg-[#0f172a] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => updateTeamSeats(teamSeats - 1)}
                disabled={teamSeats <= 1}
                aria-label="Decrease hiring team seats"
                className="w-10 h-10 flex items-center justify-center text-lg font-bold text-slate-100 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                −
              </button>
              <span
                id="comparator-team-seats"
                role="status"
                aria-live="polite"
                aria-label={`Hiring Team Seats: ${teamSeats}`}
                data-stepper-value="team-seats"
                className="w-16 h-10 bg-[#020617] flex items-center justify-center text-base font-sans font-extrabold tracking-tight [font-variant-numeric:tabular-nums_normal] text-white border-x border-slate-700 select-none"
              >
                {teamSeats}
              </span>
              <button
                type="button"
                onClick={() => updateTeamSeats(teamSeats + 1)}
                disabled={teamSeats >= 100}
                aria-label="Increase hiring team seats"
                className="w-10 h-10 flex items-center justify-center text-lg font-bold text-slate-100 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {TEAM_SEAT_PRESETS.map((preset) => {
              const isSelected = teamSeats === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateTeamSeats(preset)}
                  aria-pressed={isSelected}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/20 border-sky-400 text-white shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                      : 'bg-[#0f172a] border-slate-700 text-slate-200 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {preset} Seats
                </button>
              );
            })}
          </div>
        </div>

        {/* Control B: Active Open Roles */}
        <div className="rounded-2xl border border-slate-700 bg-[#0b1220] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p
                id="comparator-open-roles-label"
                className="block text-base sm:text-lg font-extrabold text-white"
              >
                Active Open Roles
              </p>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                +$149 per open role for 30 days (25 Stripe ID checks included)
              </p>
            </div>

            <div
              role="group"
              aria-labelledby="comparator-open-roles-label"
              className="inline-flex items-center rounded-xl border border-slate-700 bg-[#0f172a] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => updateOpenRoles(openRoles - 1)}
                disabled={openRoles <= 0}
                aria-label="Decrease active open roles"
                className="w-10 h-10 flex items-center justify-center text-lg font-bold text-slate-100 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                −
              </button>
              <span
                id="comparator-open-roles"
                role="status"
                aria-live="polite"
                aria-label={`Active Open Roles: ${openRoles}`}
                data-stepper-value="open-roles"
                className="w-16 h-10 bg-[#020617] flex items-center justify-center text-base font-sans font-extrabold tracking-tight [font-variant-numeric:tabular-nums_normal] text-white border-x border-slate-700 select-none"
              >
                {openRoles}
              </span>
              <button
                type="button"
                onClick={() => updateOpenRoles(openRoles + 1)}
                disabled={openRoles >= 30}
                aria-label="Increase active open roles"
                className="w-10 h-10 flex items-center justify-center text-lg font-bold text-slate-100 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {OPEN_ROLE_PRESETS.map((preset) => {
              const isSelected = openRoles === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => updateOpenRoles(preset.value)}
                  aria-pressed={isSelected}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                      : 'bg-[#0f172a] border-slate-700 text-slate-200 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Two High-Contrast Side-by-Side Software Scoreboard Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Card 1: Special Sauce (Featured First on Mobile & Prominent Emerald-Framed on Desktop) */}
        <div
          data-comparator-card="special-sauce"
          className="rounded-2xl border-2 border-emerald-500/80 bg-gradient-to-b from-emerald-950/40 to-[#0f172a] p-6 flex flex-col justify-between shadow-[0_0_36px_rgba(16,185,129,0.16)]"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
              SPECIAL SAUCE • MONTH-TO-MONTH
            </span>

            <div className="mt-4 pb-4 border-b border-emerald-500/25">
              <p
                data-comparator-price="special-sauce"
                className="flex items-baseline flex-wrap font-sans tracking-tight [font-variant-numeric:tabular-nums_normal]"
              >
                <span className="text-4xl font-extrabold text-white">
                  ${ssMonthlyTotal.toLocaleString()}
                </span>
                <span
                  data-price-suffix="special-sauce"
                  className="ml-2.5 text-lg sm:text-xl font-semibold tracking-normal text-emerald-400"
                >
                  / month
                </span>
              </p>
              <p className="mt-1 text-xs sm:text-sm font-semibold text-emerald-300">
                {openRoles === 0
                  ? 'Flat monthly workspace between hires'
                  : `Employer workspace + ${openRoles} active 30-day ${openRoles === 1 ? 'role' : 'roles'}`}
              </p>
            </div>

            <ul className="mt-4 space-y-3 text-sm text-slate-100">
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-extrabold shrink-0" aria-hidden="true">
                  ✓
                </span>
                <span>$99/month Employer Workspace — month-to-month, no annual lock-in</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-extrabold shrink-0" aria-hidden="true">
                  ✓
                </span>
                <span>
                  $0 for all {teamSeats} team {teamSeats === 1 ? 'seat' : 'seats'} — unlimited users with optional pay masking
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-extrabold shrink-0" aria-hidden="true">
                  ✓
                </span>
                <span>
                  {openRoles === 0
                    ? '$0 role fees between hires — open a 30-day role anytime for +$149'
                    : `+$${(openRoles * 149).toLocaleString()} for ${openRoles} active 30-day ${openRoles === 1 ? 'role' : 'roles'} (${openRoles * 25} Stripe photo ID checks included)`}
                </span>
              </li>
            </ul>
          </div>

          <div className="mt-5 px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-xs sm:text-sm font-bold text-emerald-200">
            {openRoles === 0
              ? 'Keep every hire in-house at flat software pricing with no agency middlemen.'
              : `Drops right back to $99/month the day your ${openRoles === 1 ? 'role closes' : 'roles close'} • flat software pricing.`}
          </div>
        </div>

        {/* Card 2: Legacy ATS + Verification Add-Ons */}
        <div
          data-comparator-card="legacy-ats"
          className="rounded-2xl border border-slate-700 bg-[#0f172a] p-6 flex flex-col justify-between"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-300 text-[11px] font-extrabold uppercase tracking-wider">
              TYPICAL LEGACY ATS + ADD-ONS
            </span>

            <div className="mt-4 pb-4 border-b border-slate-700">
              <p
                data-comparator-price="legacy-ats"
                className="flex items-baseline flex-wrap font-sans tracking-tight [font-variant-numeric:tabular-nums_normal]"
              >
                <span className="text-3xl sm:text-4xl font-extrabold text-white">
                  ${legacyLow.toLocaleString()}–${legacyHigh.toLocaleString()}
                </span>
                <span
                  data-price-suffix="legacy-ats"
                  className="ml-2.5 text-lg sm:text-xl font-semibold tracking-normal text-emerald-400"
                >
                  / month
                </span>
              </p>
              <p className="mt-1 text-xs sm:text-sm font-medium text-slate-200">
                Typical legacy base, per-seat &amp; ID vendor add-on fees
              </p>
            </div>

            <ul className="mt-4 space-y-3 text-sm text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="text-rose-400 font-extrabold shrink-0" aria-hidden="true">
                  ✕
                </span>
                <span>Often locked into a 12-month contract — billed even with 0 open roles</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-rose-400 font-extrabold shrink-0" aria-hidden="true">
                  ✕
                </span>
                <span>
                  Per-user seat charges or tier upgrades as your {teamSeats}-person team grows
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-rose-400 font-extrabold shrink-0" aria-hidden="true">
                  ✕
                </span>
                <span>
                  Separate vendor contract and per-check fees required for government ID verification
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Understated Link to Full Feature Breakdown + Estimate Footnote */}
      <div className="pt-1 text-center space-y-3">
        <div>
          <Link
            href="/employer-pricing"
            className="inline-flex items-center text-sm font-medium text-emerald-400 hover:text-emerald-300 underline-offset-4 hover:underline transition-colors"
          >
            See everything included in your workspace →
          </Link>
        </div>
        <p data-comparator-footnote="true" className="text-center text-xs text-slate-300">
          Competitor figures reflect typical published small and midsize ATS subscription, per-user seat, job-post boost, and third-party ID-verification add-on ranges.
        </p>
      </div>
    </div>
  );
}
