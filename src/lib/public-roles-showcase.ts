export interface PublicDirectoryRoleItem {
  id: string
  token: string
  applyHref: string
  title: string
  companyName: string
  companyDomain: string
  companySlug: string | null
  industry: string
  workModel: 'Remote' | 'Hybrid' | 'On-Site'
  location: string
  employmentType: 'Direct W-2' | '1099 / C2C' | 'Contract-to-Hire'
  payLabel: string
  salaryMin: number | null
  salaryMax: number | null
  payType: 'annual' | 'hourly'
  skills: string[]
  description: string
  daysRemaining: number
  createdAtIso: string
  validThroughIso: string
  isConfidential?: boolean
}

export function getPublicRolesShowcaseItems(): PublicDirectoryRoleItem[] {
  const now = Date.now()
  const makeDates = (daysAgo: number) => {
    const createdMs = now - daysAgo * 86400000
    const validMs = createdMs + 30 * 86400000
    return {
      daysRemaining: Math.max(1, Math.ceil((validMs - now) / 86400000)),
      createdAtIso: new Date(createdMs).toISOString(),
      validThroughIso: new Date(validMs).toISOString(),
    }
  }

  const r1 = makeDates(3)
  const r2 = makeDates(5)
  const r3 = makeDates(6)
  const r4 = makeDates(8)
  const r5 = makeDates(10)
  const r6 = makeDates(12)
  const r7 = makeDates(4)
  const r8 = makeDates(9)

  return [
    {
      id: 'showcase_hvac_lead',
      token: 'ss_inv_showcase_hvac_lead',
      applyHref: '/apply/ss_inv_showcase_hvac_lead?src=ecosystem_directory',
      title: 'Commercial HVAC Lead Technician',
      companyName: 'Lone Star Mechanical & HVAC',
      companyDomain: 'lonestarhvac.com',
      companySlug: null,
      industry: 'Skilled Trades & Mechanical',
      workModel: 'On-Site',
      location: 'Austin, TX',
      employmentType: 'Direct W-2',
      payLabel: '$38 – $46/hr',
      salaryMin: 38,
      salaryMax: 46,
      payType: 'hourly',
      skills: ['Commercial Rooftop Units', 'EPA Section 608 Universal', 'Chillers & Boilers', 'Preventive Maintenance'],
      description:
        'Lead commercial HVAC diagnostics, rooftop unit changeouts, and preventive maintenance across Austin-area medical offices and retail centers.\n\n- Diagnose and repair 5-to-50 ton packaged RTUs, VRF systems, and building automation controls\n- Mentor junior service technicians and sign off on jobsite safety checklists\n- Company service truck, fuel card, tool allowance, and full W-2 benefits included',
      ...r1,
    },
    {
      id: 'showcase_dental_hygienist',
      token: 'ss_inv_showcase_dental_hygienist',
      applyHref: '/apply/ss_inv_showcase_dental_hygienist?src=ecosystem_directory',
      title: 'Registered Dental Hygienist (RDH)',
      companyName: 'Brazos Valley Dental Group',
      companyDomain: 'brazosvalleydental.com',
      companySlug: null,
      industry: 'Healthcare & Dental',
      workModel: 'On-Site',
      location: 'Round Rock, TX',
      employmentType: 'Direct W-2',
      payLabel: '$52 – $60/hr',
      salaryMin: 52,
      salaryMax: 60,
      payType: 'hourly',
      skills: ['Texas RDH License', 'Periodontal Maintenance', 'Digital Radiography', 'Open Dental'],
      description:
        'Join a patient-first family dental clinic with 60-minute hygiene appointments and modern digital imaging.\n\n- Perform comprehensive cleanings, periodontal charting, and patient education\n- Collaborate directly with two general dentists on treatment plans\n- 4-day clinical schedule (Monday–Thursday) with paid CE allowance and 401(k) match',
      ...r2,
    },
    {
      id: 'showcase_staff_accountant',
      token: 'ss_inv_showcase_staff_accountant',
      applyHref: '/apply/ss_inv_showcase_staff_accountant?src=ecosystem_directory',
      title: 'Senior Staff Accountant / CPA',
      companyName: 'Bluebonnet Advisory CPA',
      companyDomain: 'bluebonnetcpa.com',
      companySlug: null,
      industry: 'Accounting & Advisory',
      workModel: 'Hybrid',
      location: 'Dallas, TX',
      employmentType: 'Direct W-2',
      payLabel: '$96k – $116k/yr',
      salaryMin: 96000,
      salaryMax: 116000,
      payType: 'annual',
      skills: ['GAAP Financial Statements', 'Monthly Close', 'QuickBooks Online', 'Multi-Entity Reconciliations'],
      description:
        'Own monthly close, financial reporting, and advisory reconciliations for a portfolio of Texas small and midsize business clients.\n\n- Prepare GAAP-compliant monthly financials, cash-flow forecasts, and year-end audit workpapers\n- Lead client close review calls directly with business owners and controllers\n- Hybrid schedule (2 days in North Dallas office, 3 days remote)',
      ...r3,
    },
    {
      id: 'showcase_ops_dispatch',
      token: 'ss_inv_showcase_ops_dispatch',
      applyHref: '/apply/ss_inv_showcase_ops_dispatch?src=ecosystem_directory',
      title: 'Regional Operations & Dispatch Coordinator',
      companyName: 'Hill Country Logistics',
      companyDomain: 'hillcountrylogistics.com',
      companySlug: null,
      industry: 'Logistics & Distribution',
      workModel: 'Hybrid',
      location: 'San Antonio, TX',
      employmentType: 'Direct W-2',
      payLabel: '$68k – $82k/yr',
      salaryMin: 68000,
      salaryMax: 82000,
      payType: 'annual',
      skills: ['Fleet Dispatch', 'Route Optimization', 'DOT Compliance', 'Inventory Control'],
      description:
        'Coordinate daily regional freight schedules, warehouse staging, and carrier communication across Central and South Texas routes.\n\n- Manage dispatch board for 24 company drivers and regional flatbed partners\n- Track on-time delivery KPIs, dock turnaround, and customer delivery confirmations\n- Hybrid operations schedule with direct reporting to the VP of Operations',
      ...r4,
    },
    {
      id: 'showcase_paralegal',
      token: 'ss_inv_showcase_paralegal',
      applyHref: '/apply/ss_inv_showcase_paralegal?src=ecosystem_directory',
      title: 'Corporate Paralegal — Commercial Contracts',
      companyName: 'Alamo Commercial Law Group',
      companyDomain: 'alamocommerciallaw.com',
      companySlug: null,
      industry: 'Legal Services',
      workModel: 'Hybrid',
      location: 'Houston, TX',
      employmentType: 'Direct W-2',
      payLabel: '$84k – $102k/yr',
      salaryMin: 84000,
      salaryMax: 102000,
      payType: 'annual',
      skills: ['Contract Redlining', 'Entity Formation', 'Corporate Governance', 'Document Management'],
      description:
        'Support commercial transaction attorneys on vendor MSAs, commercial leases, M&A closing binders, and Texas entity filings.\n\n- Draft initial contract markups, board resolutions, and closing checklists\n- Maintain corporate minute books and state compliance calendars\n- 3 days in Galleria-area office, 2 days remote',
      ...r5,
    },
    {
      id: 'showcase_hospitality_gm',
      token: 'ss_inv_showcase_hospitality_gm',
      applyHref: '/apply/ss_inv_showcase_hospitality_gm?src=ecosystem_directory',
      title: 'General Manager — Boutique Hospitality',
      companyName: 'Redbud Boutique Hospitality',
      companyDomain: 'redbudhospitality.com',
      companySlug: null,
      industry: 'Hospitality & Operations',
      workModel: 'On-Site',
      location: 'Fredericksburg, TX',
      employmentType: 'Direct W-2',
      payLabel: '$88k – $105k/yr',
      salaryMin: 88000,
      salaryMax: 105000,
      payType: 'annual',
      skills: ['P&L Ownership', 'Guest Experience', 'Staff Scheduling', 'Vendor Management'],
      description:
        'Lead daily operations for a 38-suite Hill Country boutique inn and private event venue.\n\n- Oversee front desk, housekeeping, private events, and local hospitality vendors\n- Own property P&L, seasonal staffing plans, and guest review excellence\n- Competitive base salary plus quarterly occupancy performance bonus',
      ...r6,
    },
    {
      id: 'showcase_cloud_infra',
      token: 'ss_inv_showcase_cloud_infra',
      applyHref: '/apply/ss_inv_showcase_cloud_infra?src=ecosystem_directory',
      title: 'Senior Cloud Infrastructure Engineer',
      companyName: 'Apex Cloud Systems',
      companyDomain: 'apexcloud.io',
      companySlug: null,
      industry: 'Cloud & Infrastructure',
      workModel: 'Remote',
      location: 'United States',
      employmentType: 'Contract-to-Hire',
      payLabel: '$145k – $168k/yr',
      salaryMin: 145000,
      salaryMax: 168000,
      payType: 'annual',
      skills: ['AWS', 'Terraform', 'Kubernetes', 'SOC 2 Security Controls'],
      description:
        'Architect resilient multi-region AWS infrastructure and automated deployment pipelines for enterprise SaaS workloads.\n\n- Build and maintain Terraform modules, EKS clusters, and zero-downtime CI/CD pipelines\n- Partner directly with security leadership on SOC 2 observability and IAM hardening\n- 100% remote within the United States; 90-day Contract-to-Hire with direct W-2 conversion',
      ...r7,
    },
    {
      id: 'showcase_security_arch',
      token: 'ss_inv_showcase_security_arch',
      applyHref: '/apply/ss_inv_showcase_security_arch?src=ecosystem_directory',
      title: 'Solutions Architect — Enterprise Security',
      companyName: 'Apex Cloud Systems',
      companyDomain: 'apexcloud.io',
      companySlug: null,
      industry: 'Cybersecurity & Consulting',
      workModel: 'Remote',
      location: 'United States',
      employmentType: '1099 / C2C',
      payLabel: '$95 – $115/hr',
      salaryMin: 95,
      salaryMax: 115,
      payType: 'hourly',
      skills: ['Zero-Trust Architecture', 'IAM / SSO', 'Cloud Security Audits', 'Client Workshops'],
      description:
        'Lead independent security architecture assessments and cloud hardening engagements for mid-market clients.\n\n- Conduct IAM, network segmentation, and compliance readiness reviews\n- Deliver clear executive roadmaps and hands-on reference architectures\n- Direct 1099 / C2C engagement; 100% remote U.S.',
      ...r8,
    },
  ]
}

export function getDevShowcaseRoleByToken(token: string): PublicDirectoryRoleItem | null {
  if (token === 'ss_inv_showcase_confidential_cloud') {
    const base = getPublicRolesShowcaseItems().find((r) => r.id === 'showcase_cloud_infra')
    if (!base) return null
    return {
      ...base,
      id: 'showcase_confidential_cloud',
      token: 'ss_inv_showcase_confidential_cloud',
      title: 'VP of Platform Engineering (Confidential)',
      isConfidential: true,
    }
  }
  return getPublicRolesShowcaseItems().find((r) => r.token === token) || null
}
