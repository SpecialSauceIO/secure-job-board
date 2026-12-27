'use client';

interface ProblemStep {
  num: string;
  title: string;
  oldProblem: string;
  solved: string;
  metricBadge: string;
}

const PROBLEM_STEPS: readonly ProblemStep[] = [
  {
    num: '01',
    title: 'No More Bot Floods',
    oldProblem: '600 mass-apply bot submissions burying your inbox',
    solved: 'Automatic resume matching (TrueFit™) stops unqualified spam before it reaches your team.',
    metricBadge: 'Unqualified Spam Blocked',
  },
  {
    num: '02',
    title: 'No More Fake-Resume Guessing',
    oldProblem: 'Polished AI resumes hiding fake or unverified applicants',
    solved: 'Stripe government photo ID confirms a real person before you spend time reviewing their resume.',
    metricBadge: 'Stripe Photo ID Verified',
  },
  {
    num: '03',
    title: 'No More Per-Seat Ransom',
    oldProblem: 'Legacy hiring software charging per user while spam floods in',
    solved: 'Unlimited team seats and full reporting included in one $99/mo Employer Workspace.',
    metricBadge: '$99/mo • Unlimited Seats',
  },
];

export function ProblemSolvedScrollStage() {
  return (
    <section
      id="problem-solved"
      aria-label="Why Teams Switch to Special Sauce"
      className="scroll-mt-16 sm:scroll-mt-20 border-t border-slate-800/80 bg-[#020617] py-14 lg:py-16 px-4 sm:px-6 md:px-12"
    >
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="text-center max-w-3xl mx-auto space-y-2.5">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
            PROBLEM SOLVED
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-white">
            What Breaks Hiring—Fixed at the Door.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-800 border border-slate-800 rounded-2xl bg-[#0b1220] overflow-hidden">
          {PROBLEM_STEPS.map((step) => (
            <div key={step.num} className="p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-slate-400">
                    {step.num}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-[11px] font-bold text-emerald-300">
                    {step.metricBadge}
                  </span>
                </div>

                <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  {step.title}
                </h3>

                <div className="space-y-3 pt-1">
                  <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    <span className="font-extrabold text-slate-500 shrink-0 mt-0.5" aria-hidden="true">
                      ✕
                    </span>
                    <p>
                      <span className="font-bold text-slate-300">Before: </span>
                      {step.oldProblem}
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5 text-sm text-slate-100 leading-relaxed font-medium">
                    <span className="font-extrabold text-emerald-400 shrink-0 mt-0.5" aria-hidden="true">
                      ✓
                    </span>
                    <p>
                      <span className="font-bold text-emerald-300">Special Sauce: </span>
                      {step.solved}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
