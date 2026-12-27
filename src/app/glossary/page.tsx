import type { Metadata } from 'next'
import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import GlossaryClient from '@/components/GlossaryClient'

export const metadata: Metadata = {
  alternates: { canonical: '/glossary' },
  title: 'Hiring & Platform Glossary',
  description:
    'Plain-English definitions of hiring terms and Special Sauce features—including Applicant Tracking System (ATS), Hiring Pipeline, TrueFit™ Score, Pay Masking, and Ready-for-Payroll Packets—with links to Help Center guides.',
}

export default function PublicGlossaryPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#020617] text-white selection:bg-sky-500/30 selection:text-white">
      <PublicHeader />
      <main className="flex-1">
        <GlossaryClient inDashboard={false} />
      </main>
      <PublicFooter />
    </div>
  )
}
