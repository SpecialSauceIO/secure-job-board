import { PublicHeader } from '@/components/PublicHeader'
import { PublicFooter } from '@/components/PublicFooter'
import PublicFaqClient from '@/components/PublicFaqClient'
import { SUPPORT_FAQS } from '@/constants/faqs'
import { getMergedPublicSupportFaqs } from '@/lib/ops-bridge'
export const dynamic = 'force-dynamic'
export const metadata = {
  alternates: { canonical: "/faq" }, title: 'Frequently Asked Questions' }
export default async function PublicFaqPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>
}) {
  const sp = searchParams ? await searchParams : {}
  const initialQuery = typeof sp?.q === 'string' ? sp.q.trim() : ''
  const liveFaqs = await getMergedPublicSupportFaqs(SUPPORT_FAQS)
  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#020617] text-white selection:bg-emerald-500/30 selection:text-white">
      <PublicHeader />
      <main className="flex-1"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: liveFaqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }) }} />
      <PublicFaqClient faqs={liveFaqs} initialQuery={initialQuery} /></main>
      <PublicFooter />
    </div>
  )
}
