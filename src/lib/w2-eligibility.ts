export type W2RoleCategory =
  | 'clerical_corporate'
  | 'information_technology'
  | 'finance_engineering'
  | 'outdoor_sales_marketing'
  | 'retail_hospitality'
  | 'light_industrial_packaging'
  | 'non_heavy_warehouse'
  | 'eligible_healthcare'
  | 'skilled_trades'
  | 'construction_repair'
  | 'property_facility_maintenance'
  | 'delivery_cdl_transport'
  | 'heavy_manufacturing_machinery'
  | 'waste_utility_services'
  | 'law_enforcement_emergency'

export type W2HealthcareSubExclusion =
  | 'physicians'
  | 'emt_paramedics'
  | 'nicu_picu'
  | 'home_health'
  | 'correctional_healthcare'

export type W2WorkplaceHazard =
  | 'working_at_heights'
  | 'underground_work'
  | 'heavy_machinery'
  | 'commercial_driving'

export type W2WorkAuthStatus =
  | 'us_citizen'
  | 'permanent_resident'
  | 'unrestricted_ead'
  | 'f1_cpt'
  | 'f1_initial_opt'
  | 'f1_stem_opt'
  | 'employer_sponsored_visa'

export type W2EligibilityStatus =
  | 'not_applicable'
  | 'eligible'
  | 'custom_review_required'
  | 'blocked_direct_only'

export interface W2CategoryOption {
  value: W2RoleCategory
  label: string
  shortDesc: string
  eligibleForW2: boolean
  supportsCustomReview?: boolean
}

export const W2_SUPPORTED_CATEGORY_OPTIONS: ReadonlyArray<W2CategoryOption> = [
  {
    value: 'clerical_corporate',
    label: 'Clerical, Administrative & Corporate Office',
    shortDesc: 'Operations, HR, legal, customer support, accounting, and general office roles',
    eligibleForW2: true,
  },
  {
    value: 'information_technology',
    label: 'Information Technology, Software & Data',
    shortDesc: 'Software engineering, cloud, cybersecurity, analytics, and IT support',
    eligibleForW2: true,
  },
  {
    value: 'finance_engineering',
    label: 'Finance & Engineering',
    shortDesc: 'Financial analysis, banking, product, civil/electrical/mechanical office engineering',
    eligibleForW2: true,
  },
  {
    value: 'outdoor_sales_marketing',
    label: 'Outdoor Sales & Marketing',
    shortDesc: 'Field sales, brand ambassadors, account executives, and promotional marketing',
    eligibleForW2: true,
  },
  {
    value: 'retail_hospitality',
    label: 'Retail & Hospitality',
    shortDesc: 'Store operations, guest services, front desk, food service, and event staff',
    eligibleForW2: true,
  },
  {
    value: 'light_industrial_packaging',
    label: 'Light Industrial & Controlled Packaging / Assembly',
    shortDesc: 'Clean, climate-controlled light assembly, kitting, and packaging lines',
    eligibleForW2: true,
    supportsCustomReview: true,
  },
  {
    value: 'non_heavy_warehouse',
    label: 'Non-Heavy Warehouse & Fulfillment',
    shortDesc: 'Inventory control, picking/packing, and light parcel sorting without heavy equipment',
    eligibleForW2: true,
    supportsCustomReview: true,
  },
  {
    value: 'eligible_healthcare',
    label: 'Eligible Healthcare (Hospital & Long-Term Care Nursing / Allied)',
    shortDesc: 'RN, LPN, CNA, Med Tech, Medical Assistant, and allied clinical staff in hospitals or long-term care',
    eligibleForW2: true,
  },
]

export const W2_BLOCKED_CATEGORY_OPTIONS: ReadonlyArray<W2CategoryOption> = [
  {
    value: 'skilled_trades',
    label: 'Skilled Trades (HVAC, Electrical, Plumbing, Carpentry, Welding, Machining, Roofing, Commercial Painting)',
    shortDesc: 'Direct Hire only — not covered under W-2 Payroll & Compliance Partner underwriting',
    eligibleForW2: false,
  },
  {
    value: 'construction_repair',
    label: 'Construction & Repair',
    shortDesc: 'Direct Hire only — jobsite construction, structural repair, and demolition',
    eligibleForW2: false,
  },
  {
    value: 'property_facility_maintenance',
    label: 'Property & Facility Maintenance',
    shortDesc: 'Direct Hire only — building maintenance, groundskeeping, and mechanical repair',
    eligibleForW2: false,
  },
  {
    value: 'delivery_cdl_transport',
    label: 'Delivery, Transportation & CDL Drivers',
    shortDesc: 'Direct Hire only — route delivery, trucking, fleet, and commercial driving',
    eligibleForW2: false,
  },
  {
    value: 'heavy_manufacturing_machinery',
    label: 'Heavy Manufacturing, Metal / Foundry & Heavy Machinery',
    shortDesc: 'Direct Hire only — steel, foundry, heavy stamping, and industrial fabrication',
    eligibleForW2: false,
  },
  {
    value: 'waste_utility_services',
    label: 'Waste & Utility Services',
    shortDesc: 'Direct Hire only — sanitation, waste hauling, power lines, and municipal utilities',
    eligibleForW2: false,
  },
  {
    value: 'law_enforcement_emergency',
    label: 'Law Enforcement & Emergency Services',
    shortDesc: 'Direct Hire only — police, fire, armed security, corrections, and emergency response',
    eligibleForW2: false,
  },
]

export const ALL_W2_CATEGORY_OPTIONS: ReadonlyArray<W2CategoryOption> = [
  ...W2_SUPPORTED_CATEGORY_OPTIONS,
  ...W2_BLOCKED_CATEGORY_OPTIONS,
]

export const W2_HEALTHCARE_EXCLUSION_OPTIONS: ReadonlyArray<{
  value: W2HealthcareSubExclusion
  label: string
}> = [
  { value: 'physicians', label: 'Physicians (MD / DO)' },
  { value: 'emt_paramedics', label: 'EMTs / Paramedics' },
  { value: 'nicu_picu', label: 'NICU / PICU Units' },
  { value: 'home_health', label: 'Home Health Care' },
  { value: 'correctional_healthcare', label: 'Correctional Healthcare' },
]

export const W2_WORKPLACE_HAZARD_OPTIONS: ReadonlyArray<{
  value: W2WorkplaceHazard
  label: string
  detail: string
}> = [
  {
    value: 'working_at_heights',
    label: 'Working at heights',
    detail: 'Ladders, scaffolding, rooftops, or elevated lifts',
  },
  {
    value: 'underground_work',
    label: 'Underground work',
    detail: 'Tunnels, trenches, excavations, or subterranean utilities',
  },
  {
    value: 'heavy_machinery',
    label: 'Heavy machinery operation',
    detail: 'Cranes, heavy presses, foundry equipment, or heavy forklifts',
  },
  {
    value: 'commercial_driving',
    label: 'Commercial driving (CDL)',
    detail: 'CDL vehicles, freight transport, or route delivery driving',
  },
]

export const W2_WORK_AUTH_OPTIONS: ReadonlyArray<{
  value: W2WorkAuthStatus
  label: string
  w2Eligible: boolean
  summary: string
}> = [
  {
    value: 'us_citizen',
    label: 'U.S. Citizen',
    w2Eligible: true,
    summary: 'Eligible for Direct Hire and all W-2 Contract / Contract-to-Hire tracks.',
  },
  {
    value: 'permanent_resident',
    label: 'U.S. Permanent Resident (Green Card)',
    w2Eligible: true,
    summary: 'Eligible for Direct Hire and all W-2 Contract / Contract-to-Hire tracks.',
  },
  {
    value: 'unrestricted_ead',
    label: 'Unrestricted Work Authorization (EAD)',
    w2Eligible: true,
    summary: 'Eligible for Direct Hire and all W-2 Contract / Contract-to-Hire tracks.',
  },
  {
    value: 'f1_cpt',
    label: 'Standard F-1 CPT (Current Authorization Period)',
    w2Eligible: true,
    summary:
      'Eligible for W-2 Contract and W-2 Contract-to-Hire through your current CPT end date, with $0 conversion to Employer direct payroll.',
  },
  {
    value: 'f1_initial_opt',
    label: 'Standard F-1 Initial 12-Month OPT (No Sponsorship Needed)',
    w2Eligible: true,
    summary:
      'Eligible for W-2 Contract and W-2 Contract-to-Hire through your initial 12-month OPT end date, with $0 conversion if the Employer sponsors STEM OPT or H-1B directly.',
  },
  {
    value: 'f1_stem_opt',
    label: 'F-1 STEM OPT Extension (Form I-983 Required)',
    w2Eligible: false,
    summary:
      'Eligible for Direct Full-Time Hire onto company payroll. Not eligible for W-2 Employer of Record payroll because STEM OPT requires Form I-983 employer sponsorship.',
  },
  {
    value: 'employer_sponsored_visa',
    label: 'Employer-Sponsored Visa (H-1B, TN, L-1, O-1, E-3, etc.)',
    w2Eligible: false,
    summary:
      'Eligible for Direct Full-Time Hire when an Employer sponsors directly. Not eligible for W-2 Employer of Record payroll.',
  },
]

export const W2_CORE_DISCLOSURES = {
  preDayOne:
    'Form I-9 (Sections 1 & 2) and a $6.75 Basic Criminal background check (billed to the Employer at cost, $0 SpecialSauce markup; optional role-specific add-ons also billed strictly at cost) must clear prior to Day 1 before work begins.',
  workAuthorization:
    'Standard F-1 CPT and initial 12-month OPT (alongside U.S. Citizens, Permanent Residents, and unrestricted EAD holders) are supported for W-2 placements. STEM OPT extensions (Form I-983) and employer-sponsored visas (H-1B, TN, L-1, O-1, E-3) require Direct Hire. CPT and initial OPT Professionals on W-2 Contract-to-Hire can convert onto permanent company payroll for a $0 conversion fee if the Employer chooses to sponsor STEM OPT or H-1B directly.',
  remoteAndMunicipal:
    'Remote W-2 placements register the Professional\u2019s verified home city and state as the statutory work location, and local statutory ordinances (such as San Francisco HCSO or Chicago Paid Leave accruals) pass through at actual statutory cost.',
  partnerRole:
    'W-2 payroll, statutory tax filings, Workers\u2019 Comp, and Form I-9 / W-4 onboarding are administered by our licensed U.S. Employer of Record partner.',
} as const

const VALID_CATEGORY_SET = new Set<string>(ALL_W2_CATEGORY_OPTIONS.map((c) => c.value))
const VALID_HC_EXCLUSION_SET = new Set<string>(W2_HEALTHCARE_EXCLUSION_OPTIONS.map((h) => h.value))
const VALID_HAZARD_SET = new Set<string>(W2_WORKPLACE_HAZARD_OPTIONS.map((h) => h.value))
const VALID_WORK_AUTH_SET = new Set<string>(W2_WORK_AUTH_OPTIONS.map((w) => w.value))

export function isW2EorTrack(track?: string | null, employmentType?: string | null): boolean {
  const normTrack = String(track || '').trim().toLowerCase()
  if (normTrack === 'trial_to_hire_90d' || normTrack === 'fixed_term_w2' || normTrack === 'open_ended_w2') {
    return true
  }
  const normEmp = String(employmentType || '').trim().toLowerCase()
  return (
    normEmp === 'contract-to-hire' ||
    normEmp === 'contract (w-2 fixed-term)' ||
    normEmp === 'contract (w-2 open-ended)'
  )
}

export function isValidW2Category(val?: string | null): val is W2RoleCategory {
  return Boolean(val && VALID_CATEGORY_SET.has(val))
}

export function normalizeW2HealthcareExclusions(raw: unknown): W2HealthcareSubExclusion[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim())
    : []
  return Array.from(
    new Set(list.map((v) => String(v || '').trim()).filter((v) => VALID_HC_EXCLUSION_SET.has(v)))
  ) as W2HealthcareSubExclusion[]
}

export function normalizeW2WorkplaceHazards(raw: unknown): W2WorkplaceHazard[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim())
    : []
  return Array.from(
    new Set(list.map((v) => String(v || '').trim()).filter((v) => VALID_HAZARD_SET.has(v)))
  ) as W2WorkplaceHazard[]
}

export function normalizeW2WorkAuthStatus(raw?: string | null): W2WorkAuthStatus {
  const cleaned = String(raw || '').trim()
  if (VALID_WORK_AUTH_SET.has(cleaned)) return cleaned as W2WorkAuthStatus
  return 'us_citizen'
}

export function evaluateW2WorkAuthorization(status?: string | null): {
  status: W2WorkAuthStatus
  w2Eligible: boolean
  label: string
  summary: string
  conversionNote: string | null
} {
  const normalized = normalizeW2WorkAuthStatus(status)
  const found =
    W2_WORK_AUTH_OPTIONS.find((opt) => opt.value === normalized) || W2_WORK_AUTH_OPTIONS[0]
  const conversionNote =
    normalized === 'f1_cpt' || normalized === 'f1_initial_opt'
      ? 'Professionals on standard CPT or initial 12-month OPT can work on W-2 Contract-to-Hire through their current authorization end date and convert onto the Employer\u2019s permanent payroll for $0 if the Employer wishes to sponsor STEM OPT or H-1B directly.'
      : null
  return {
    status: found.value,
    w2Eligible: found.w2Eligible,
    label: found.label,
    summary: found.summary,
    conversionNote,
  }
}

export function detectBlockedRoleKeywords(title?: string | null, description?: string | null): {
  inferredBlockedCategory: W2RoleCategory | null
  detectedHealthcareExclusions: W2HealthcareSubExclusion[]
  detectedHazards: W2WorkplaceHazard[]
  keywordNotes: string[]
} {
  const text = `${String(title || '')} ${String(description || '')}`.toLowerCase()
  const detectedHealthcareExclusions: W2HealthcareSubExclusion[] = []
  const detectedHazards: W2WorkplaceHazard[] = []
  const keywordNotes: string[] = []
  let inferredBlockedCategory: W2RoleCategory | null = null

  if (/\b(physician|medical doctor|attending physician|hospitalist|md\/do)\b/.test(text)) {
    detectedHealthcareExclusions.push('physicians')
  }
  if (/\b(emt|paramedic|emergency medical technician)\b/.test(text)) {
    detectedHealthcareExclusions.push('emt_paramedics')
  }
  if (/\b(nicu|picu|neonatal intensive|pediatric intensive)\b/.test(text)) {
    detectedHealthcareExclusions.push('nicu_picu')
  }
  if (/\b(home health|home healthcare|in-home nursing|visiting nurse)\b/.test(text)) {
    detectedHealthcareExclusions.push('home_health')
  }
  if (/\b(correctional health|correctional nurse|prison clinic|jail nurse)\b/.test(text)) {
    detectedHealthcareExclusions.push('correctional_healthcare')
  }

  if (/\b(hvac|electrician|plumber|pipefitter|carpenter|welder|machinist|roofer|roofing|commercial painter|industrial painter)\b/.test(text)) {
    inferredBlockedCategory = 'skilled_trades'
    keywordNotes.push('Skilled trade role keywords detected (Direct Hire only).')
  } else if (/\b(cdl|commercial driver|delivery driver|box truck|semi-truck|tractor-trailer|long-haul|courier driver)\b/.test(text)) {
    inferredBlockedCategory = 'delivery_cdl_transport'
    detectedHazards.push('commercial_driving')
    keywordNotes.push('Delivery or CDL driving keywords detected (Direct Hire only).')
  } else if (/\b(construction worker|general laborer|framing|concrete finisher|demolition|ironworker|heavy equipment operator)\b/.test(text)) {
    inferredBlockedCategory = 'construction_repair'
    keywordNotes.push('Construction or structural repair keywords detected (Direct Hire only).')
  } else if (/\b(facility maintenance|building maintenance|maintenance technician|groundskeep|janitorial maintenance|property maintenance)\b/.test(text)) {
    inferredBlockedCategory = 'property_facility_maintenance'
    keywordNotes.push('Property or facility maintenance keywords detected (Direct Hire only).')
  } else if (/\b(foundry|metal fabrication|steel mill|smelting|heavy manufacturing|cnc machinist|press brake operator|crane operator)\b/.test(text)) {
    inferredBlockedCategory = 'heavy_manufacturing_machinery'
    detectedHazards.push('heavy_machinery')
    keywordNotes.push('Heavy manufacturing or foundry keywords detected (Direct Hire only).')
  } else if (/\b(waste collection|sanitation driver|lineman|utility worker|wastewater operator|refuse collector)\b/.test(text)) {
    inferredBlockedCategory = 'waste_utility_services'
    keywordNotes.push('Waste or utility service keywords detected (Direct Hire only).')
  } else if (/\b(police officer|sheriff|deputy|firefighter|correctional officer|armed guard|law enforcement)\b/.test(text)) {
    inferredBlockedCategory = 'law_enforcement_emergency'
    keywordNotes.push('Law enforcement or emergency service keywords detected (Direct Hire only).')
  }

  if (/\b(working at heights|scaffolding|rooftop work|aerial lift|tower climber)\b/.test(text)) {
    detectedHazards.push('working_at_heights')
  }
  if (/\b(underground work|trenching|tunneling|excavation|confined space)\b/.test(text)) {
    detectedHazards.push('underground_work')
  }

  return {
    inferredBlockedCategory,
    detectedHealthcareExclusions: Array.from(new Set(detectedHealthcareExclusions)),
    detectedHazards: Array.from(new Set(detectedHazards)),
    keywordNotes,
  }
}

export function inferW2CategoryFromRole(params: {
  industry?: string | null
  title?: string | null
  description?: string | null
}): W2RoleCategory {
  const kw = detectBlockedRoleKeywords(params.title, params.description)
  if (kw.inferredBlockedCategory) return kw.inferredBlockedCategory

  const ind = String(params.industry || '').toLowerCase()
  const titleLower = String(params.title || '').toLowerCase()

  if (
    ind.includes('public safety') ||
    ind.includes('law enforcement') ||
    ind.includes('emergency')
  ) {
    return 'law_enforcement_emergency'
  }
  if (ind.includes('construction') || ind.includes('skilled trades')) {
    // Allow corporate/office roles inside real estate/construction companies if title is clearly corporate
    if (
      /\b(accountant|analyst|coordinator|manager|engineer|developer|architect|recruiter|assistant|marketing|sales|finance|controller|payroll|hr)\b/.test(
        titleLower
      )
    ) {
      return 'clerical_corporate'
    }
    return 'construction_repair'
  }
  if (ind.includes('automotive') || ind.includes('transportation') || ind.includes('aviation')) {
    if (
      /\b(analyst|planner|coordinator|engineer|developer|accountant|manager|sales|marketing|support|specialist)\b/.test(
        titleLower
      )
    ) {
      return 'clerical_corporate'
    }
    return 'delivery_cdl_transport'
  }
  if (ind.includes('energy') || ind.includes('utilities')) {
    if (
      /\b(analyst|engineer|developer|accountant|manager|coordinator|sales|marketing|finance|admin)\b/.test(
        titleLower
      )
    ) {
      return 'finance_engineering'
    }
    return 'waste_utility_services'
  }
  if (ind.includes('healthcare') || ind.includes('biotech') || ind.includes('pharma')) {
    if (
      /\b(rn|lpn|cna|nurse|nursing|med tech|medical assistant|clinical|phlebotom|therapist|pharmacy|dental|physician|emt|paramedic|nicu|picu)\b/.test(
        titleLower
      )
    ) {
      return 'eligible_healthcare'
    }
    return 'clerical_corporate'
  }
  if (ind.includes('manufacturing') || ind.includes('industrial')) {
    if (/\b(packaging|assembly|assembler|kitting|inspector|quality|production associate)\b/.test(titleLower)) {
      return 'light_industrial_packaging'
    }
    if (/\b(engineer|analyst|accountant|manager|planner|buyer|coordinator|admin)\b/.test(titleLower)) {
      return 'finance_engineering'
    }
    return 'light_industrial_packaging'
  }
  if (ind.includes('wholesale') || ind.includes('supply chain') || ind.includes('logistics')) {
    if (/\b(warehouse|fulfillment|picker|packer|inventory|receiving|shipping clerk)\b/.test(titleLower)) {
      return 'non_heavy_warehouse'
    }
    return 'clerical_corporate'
  }
  if (ind.includes('hospitality') || ind.includes('retail') || ind.includes('e-commerce')) {
    if (/\b(developer|engineer|data|analyst|cloud|security|it )\b/.test(titleLower)) {
      return 'information_technology'
    }
    return 'retail_hospitality'
  }
  if (
    ind.includes('technology') ||
    ind.includes('artificial intelligence') ||
    ind.includes('cybersecurity') ||
    ind.includes('it services') ||
    ind.includes('telecommunications')
  ) {
    return 'information_technology'
  }
  if (
    ind.includes('finance') ||
    ind.includes('accounting') ||
    ind.includes('architecture') ||
    ind.includes('civil engineering') ||
    ind.includes('defense')
  ) {
    return 'finance_engineering'
  }
  if (ind.includes('media') || ind.includes('marketing')) {
    return 'outdoor_sales_marketing'
  }

  return 'clerical_corporate'
}

export function evaluateMunicipalPassThrough(params: {
  workModel?: string | null
  location?: string | null
}): {
  hasSpecificLocalJurisdiction: boolean
  jurisdictionLabel: string | null
  notice: string
} {
  const model = String(params.workModel || '').toLowerCase()
  const loc = String(params.location || '').toLowerCase()

  if (loc.includes('san francisco') || loc.includes('sf bay')) {
    return {
      hasSpecificLocalJurisdiction: true,
      jurisdictionLabel: 'San Francisco, CA',
      notice:
        'San Francisco statutory ordinances (including the Health Care Security Ordinance — HCSO — and local paid leave rules) pass through at actual statutory cost on W-2 invoices.',
    }
  }
  if (loc.includes('chicago')) {
    return {
      hasSpecificLocalJurisdiction: true,
      jurisdictionLabel: 'Chicago, IL',
      notice:
        'Chicago statutory ordinances (including Chicago Paid Leave and Paid Leave for Any Reason accruals) pass through at actual statutory cost on W-2 invoices.',
    }
  }
  if (loc.includes('seattle') || loc.includes('new york') || loc.includes('los angeles')) {
    const label = loc.includes('seattle')
      ? 'Seattle, WA'
      : loc.includes('new york')
      ? 'New York, NY'
      : 'Los Angeles, CA'
    return {
      hasSpecificLocalJurisdiction: true,
      jurisdictionLabel: label,
      notice: `${label} local statutory leave and payroll ordinances pass through at actual statutory cost on W-2 invoices.`,
    }
  }
  if (model === 'remote') {
    return {
      hasSpecificLocalJurisdiction: false,
      jurisdictionLabel: null,
      notice: W2_CORE_DISCLOSURES.remoteAndMunicipal,
    }
  }
  return {
    hasSpecificLocalJurisdiction: false,
    jurisdictionLabel: null,
    notice:
      'Applicable state and local statutory ordinances (such as San Francisco HCSO or Chicago Paid Leave accruals) pass through at actual statutory cost.',
  }
}

export interface W2RoleEligibilityInput {
  eorContractTrack?: string | null
  employmentType?: string | null
  industry?: string | null
  title?: string | null
  description?: string | null
  workModel?: string | null
  location?: string | null
  workAuth?: string | null
  w2RoleCategory?: W2RoleCategory | string | null
  healthcareSubExclusions?: unknown
  workplaceHazards?: unknown
  customReviewRequested?: boolean
}

export interface W2RoleEligibilityResult {
  isW2Track: boolean
  status: W2EligibilityStatus
  inferredCategory: W2RoleCategory
  effectiveCategory: W2RoleCategory
  effectiveCategoryLabel: string
  headline: string
  reasons: string[]
  warnings: string[]
  canRequestCustomReview: boolean
  customReviewRequested: boolean
  municipalNotice: string
  workAuthNotice: string | null
  detectedKeywords: {
    inferredBlockedCategory: W2RoleCategory | null
    detectedHealthcareExclusions: W2HealthcareSubExclusion[]
    detectedHazards: W2WorkplaceHazard[]
  }
}

export function evaluateW2RoleEligibility(
  input: W2RoleEligibilityInput
): W2RoleEligibilityResult {
  const isW2 = isW2EorTrack(input.eorContractTrack, input.employmentType)
  const inferredCategory = inferW2CategoryFromRole({
    industry: input.industry,
    title: input.title,
    description: input.description,
  })
  const effectiveCategory: W2RoleCategory = isValidW2Category(input.w2RoleCategory)
    ? input.w2RoleCategory
    : inferredCategory
  const catMeta =
    ALL_W2_CATEGORY_OPTIONS.find((c) => c.value === effectiveCategory) ||
    ALL_W2_CATEGORY_OPTIONS[0]

  const detected = detectBlockedRoleKeywords(input.title, input.description)
  const selectedHcExclusions = normalizeW2HealthcareExclusions(input.healthcareSubExclusions)
  const selectedHazards = normalizeW2WorkplaceHazards(input.workplaceHazards)
  const effectiveHcExclusions = Array.from(
    new Set([...selectedHcExclusions, ...detected.detectedHealthcareExclusions])
  )
  const effectiveHazards = Array.from(
    new Set([...selectedHazards, ...detected.detectedHazards])
  )

  const municipal = evaluateMunicipalPassThrough({
    workModel: input.workModel,
    location: input.location,
  })

  const workAuthLower = String(input.workAuth || '').trim().toLowerCase()
  const offersVisaSponsorship =
    workAuthLower.includes('sponsorship') &&
    !workAuthLower.includes('no sponsorship') &&
    !workAuthLower.includes('without sponsorship')
  const workAuthNotice = offersVisaSponsorship
    ? 'W-2 Contract and W-2 Contract-to-Hire placements support U.S.-authorized Professionals plus standard F-1 CPT and initial 12-month OPT (no employer sponsorship needed). STEM OPT extensions (Form I-983) and employer-sponsored visas (H-1B, TN, L-1, O-1, E-3) must be hired directly onto your company payroll—or converted from W-2 Contract-to-Hire for $0 when sponsorship starts.'
    : null

  if (!isW2) {
    return {
      isW2Track: false,
      status: 'not_applicable',
      inferredCategory,
      effectiveCategory,
      effectiveCategoryLabel: catMeta.label,
      headline: 'Direct Hire — All Legal Industries & Employer Visa Sponsorships Supported',
      reasons: [],
      warnings: [],
      canRequestCustomReview: false,
      customReviewRequested: false,
      municipalNotice: municipal.notice,
      workAuthNotice: null,
      detectedKeywords: {
        inferredBlockedCategory: detected.inferredBlockedCategory,
        detectedHealthcareExclusions: detected.detectedHealthcareExclusions,
        detectedHazards: detected.detectedHazards,
      },
    }
  }

  const reasons: string[] = []
  const warnings: string[] = []

  // 1. Category check
  if (!catMeta.eligibleForW2) {
    reasons.push(
      `W-2 Contract and W-2 Contract-to-Hire coverage is unavailable for "${catMeta.label}". Direct Hire onto your own payroll remains 100% available.`
    )
  } else if (detected.inferredBlockedCategory) {
    const blockedOpt = ALL_W2_CATEGORY_OPTIONS.find(
      (c) => c.value === detected.inferredBlockedCategory
    )
    reasons.push(
      `This role title or description references duties under "${blockedOpt?.label || 'an excluded trade/field'}", which cannot be covered under W-2 Employer of Record payroll. Switch to Direct Hire or update the role scope if this is a strictly office/corporate position.`
    )
  }

  // 2. Healthcare sub-exclusions check
  if (effectiveHcExclusions.length > 0) {
    const labels = effectiveHcExclusions
      .map(
        (ex) =>
          W2_HEALTHCARE_EXCLUSION_OPTIONS.find((o) => o.value === ex)?.label || ex
      )
      .join(', ')
    reasons.push(
      `W-2 Employer of Record coverage excludes ${labels}. Eligible Hospital & Long-Term Care nursing/allied roles (RN, LPN, CNA, Med Tech, Medical Assistant) are supported; excluded clinical settings must use Direct Hire.`
    )
  }

  // 3. Workplace hazard disqualifiers check
  const isBorderlineLightIndustrialOrWarehouse =
    catMeta.supportsCustomReview === true &&
    !detected.inferredBlockedCategory &&
    effectiveHcExclusions.length === 0

  const hasHardHazardOnly =
    effectiveHazards.includes('underground_work') ||
    effectiveHazards.includes('commercial_driving')

  let canRequestCustomReview = false

  if (effectiveHazards.length > 0) {
    const hazardLabels = effectiveHazards
      .map((h) => W2_WORKPLACE_HAZARD_OPTIONS.find((o) => o.value === h)?.label || h)
      .join(', ')

    if (isBorderlineLightIndustrialOrWarehouse && !hasHardHazardOnly) {
      canRequestCustomReview = true
      warnings.push(
        `Workplace hazard check flagged (${hazardLabels}) for a Light Industrial or Non-Heavy Warehouse role. You may either switch to Direct Hire or request a 24-hour custom coverage review with our W-2 Payroll & Compliance Partner.`
      )
    } else {
      reasons.push(
        `W-2 Employer of Record coverage does not cover roles involving ${hazardLabels}. Direct Hire onto your company payroll remains fully available.`
      )
    }
  }

  if (workAuthNotice) {
    warnings.push(workAuthNotice)
  }

  if (reasons.length > 0) {
    return {
      isW2Track: true,
      status: 'blocked_direct_only',
      inferredCategory,
      effectiveCategory,
      effectiveCategoryLabel: catMeta.label,
      headline: 'W-2 Coverage Unavailable for This Role — Direct Hire Fully Available',
      reasons,
      warnings,
      canRequestCustomReview: false,
      customReviewRequested: false,
      municipalNotice: municipal.notice,
      workAuthNotice,
      detectedKeywords: {
        inferredBlockedCategory: detected.inferredBlockedCategory,
        detectedHealthcareExclusions: detected.detectedHealthcareExclusions,
        detectedHazards: detected.detectedHazards,
      },
    }
  }

  if (canRequestCustomReview) {
    const requested = Boolean(input.customReviewRequested)
    return {
      isW2Track: true,
      status: 'custom_review_required',
      inferredCategory,
      effectiveCategory,
      effectiveCategoryLabel: catMeta.label,
      headline: requested
        ? '24-Hour Custom W-2 Coverage Review Requested'
        : 'Borderline Light-Industrial / Warehouse Role — 24-Hour Custom Review or Direct Hire Required',
      reasons: [],
      warnings,
      canRequestCustomReview: true,
      customReviewRequested: requested,
      municipalNotice: municipal.notice,
      workAuthNotice,
      detectedKeywords: {
        inferredBlockedCategory: detected.inferredBlockedCategory,
        detectedHealthcareExclusions: detected.detectedHealthcareExclusions,
        detectedHazards: detected.detectedHazards,
      },
    }
  }

  return {
    isW2Track: true,
    status: 'eligible',
    inferredCategory,
    effectiveCategory,
    effectiveCategoryLabel: catMeta.label,
    headline: 'Eligible for Built-In W-2 Payroll & Compliance Coverage',
    reasons: [],
    warnings,
    canRequestCustomReview: false,
    customReviewRequested: false,
    municipalNotice: municipal.notice,
    workAuthNotice,
    detectedKeywords: {
      inferredBlockedCategory: detected.inferredBlockedCategory,
      detectedHealthcareExclusions: detected.detectedHealthcareExclusions,
      detectedHazards: detected.detectedHazards,
    },
  }
}
