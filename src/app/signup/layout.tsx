import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Get Started",
  description: "Join The World's First Secured Workforce Ecosystem™ as a Stripe-verified Employer or Professional.",
  alternates: {
    canonical: "/signup",
  },
};

export default function RouteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
