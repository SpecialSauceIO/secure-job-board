import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import Script from "next/script";
import "./globals.css"
import { Suspense } from "react"
import MarketingPixels from "@/components/MarketingPixels";
import SeoJsonLd from "@/components/SeoJsonLd";
import ThemeToggle from "@/components/ThemeToggle";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.specialsauce.io"),
  title: {
    template: "%s | SpecialSauce.io",
    default: "SpecialSauce.io | The World's First Secured Workforce Ecosystem",
  },
  description: "SpecialSauce.io is the world's first secured workforce ecosystem—connecting Stripe-verified Professionals and Employers with automatic resume matching (TrueFit™), 3-way directory privacy controls, built-in digital offers, and direct in-house W-2, Contract-to-Hire, and 1099 hiring.",
  applicationName: "SpecialSauce.io",
  keywords: ["SpecialSauce.io", "Special Sauce", "secured workforce ecosystem", "verified workforce ecosystem", "verified professionals", "verified employers", "automatic resume matching", "TrueFit", "direct W-2 and 1099 hiring", "Special Sauce hiring"],
  alternates: {
    canonical: "/",
  },
  verification: {
    other: {
      "facebook-domain-verification":
        process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION?.trim() ||
        "bqyppl8kpas6ub1hddlkcnlut7aayr",
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "SpecialSauce.io | The World's First Secured Workforce Ecosystem™",
    description: "Direct-Hire ATS with Stripe-verified Employers and Professionals, automatic resume matching (TrueFit™), 3-way directory privacy controls, built-in digital offers, and direct in-house W-2, 1099/C2C, and Contract-to-Hire hiring.",
    url: "https://www.specialsauce.io",
    siteName: "SpecialSauce.io",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/opengraph-image?v=20261226_v4",
        width: 2400,
        height: 1260,
        alt: "SpecialSauce.io | The World's First Secured Workforce Ecosystem™",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SpecialSauce.io | The World's First Secured Workforce Ecosystem™",
    description: "Direct-Hire ATS • Stripe-verified Employers & Professionals • Automatic resume matching (TrueFit™) • Direct W-2, 1099/C2C & Contract-to-Hire.",
    images: [
      {
        url: "/twitter-image?v=20261226_v4",
        width: 2400,
        height: 1260,
        alt: "SpecialSauce.io | The World's First Secured Workforce Ecosystem™",
      },
    ],
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("ss_theme")?.value;
  const serverDarkClass = themeCookie === "light" ? "" : "dark";

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased ${serverDarkClass}`.trim()}
    >
      <body className="min-h-full flex flex-col">
        <Script id="ss-theme-init" strategy="beforeInteractive">
          {`
            (function() {
              try {
                var isDash = window.location.pathname.indexOf('/dashboard') === 0;
                if (!isDash) {
                  document.documentElement.classList.add('dark');
                } else {
                  var saved = localStorage.getItem('ss_theme');
                  if (!saved) {
                    var match = document.cookie.match(/(?:^|; )ss_theme=([^;]*)/);
                    if (match) saved = decodeURIComponent(match[1]);
                  }
                  if (saved === 'light') {
                    document.documentElement.classList.remove('dark');
                  } else {
                    document.documentElement.classList.add('dark');
                  }
                }
              } catch (e) {
                document.documentElement.classList.add('dark');
              }
            })();
          `}
        </Script>
        {children}
        <ThemeToggle />
        <Suspense fallback={null}>
          <MarketingPixels />
        </Suspense>
        <SeoJsonLd />
      </body>
    </html>
  );
}
