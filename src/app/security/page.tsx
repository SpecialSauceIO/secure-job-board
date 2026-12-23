import { PublicHeader } from "@/components/PublicHeader"
import { PublicFooter } from "@/components/PublicFooter"
import { SecurityTrustClient } from "@/components/SecurityTrustClient"

export const metadata = {
  alternates: { canonical: "/security" },
  title: "Security & Privacy",
  description: "How Special Sauce protects your identity, resume, and time\u2014with both a plain-language overview and full AES-256, TLS 1.3, Stripe Identity, and database row-level access controls technical specifications.",
}

export default function SecurityTrustPage() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#020617] text-white font-sans selection:bg-emerald-500/30 selection:text-white flex flex-col justify-between">
      <PublicHeader />
      <div className="flex-1">
        <SecurityTrustClient />
      </div>
      <PublicFooter />
    </div>
  )
}
