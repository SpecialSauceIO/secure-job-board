import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Professional Sign Up",
  description:
    "Create your verified professional profile on SpecialSauce.io. Complete a one-time $5 Stripe ID check for $0/mo free-for-life access, 3-way directory privacy controls, and direct in-house W-2, Contract-to-Hire, and 1099 hiring.",
  alternates: {
    canonical: "/signup/professional",
  },
};

export default function RouteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
