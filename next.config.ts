import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
      {
        protocol: "https",
        hostname: "specialsauce.io",
      },
      {
        protocol: "https",
        hostname: "www.specialsauce.io",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/signup/candidate", destination: "/signup/professional", permanent: true }, // DO NOT serve legacy signup path
      { source: "/talent-shield", destination: "/employer-pricing", permanent: true },
      { source: "/hiring-bridge", destination: "/employer-pricing", permanent: true },
      { source: "/shield/:token", destination: "/apply/:token", permanent: true },
      { source: "/hiring-bridge/:token", destination: "/apply/:token", permanent: true },
      { source: "/workflows", destination: "/how-it-works", permanent: true },
      { source: "/inbound-shield", destination: "/how-it-works?tab=professional", permanent: true },
      { source: "/dashboard/hiring-bridge", destination: "/dashboard", permanent: true },
      { source: "/dashboard/talent-shield", destination: "/dashboard", permanent: true },
      { source: "/dashboard/employer/talent-shield", destination: "/dashboard", permanent: true },
      { source: "/dashboard/employer/shield", destination: "/dashboard/employer/hiring-bridge", permanent: true },
      { source: "/dashboard/workflows", destination: "/dashboard/how-it-works", permanent: true },
      { source: "/dashboard/inbound-shield", destination: "/dashboard", permanent: true },
      { source: "/dashboard/shield", destination: "/dashboard", permanent: true },
      { source: "/dashboard/employer", destination: "/dashboard", permanent: true },
      { source: "/dashboard/employer/jobs", destination: "/dashboard/employer/roles", permanent: true },
      { source: "/dashboard/employer/jobs/:path*", destination: "/dashboard/employer/roles/:path*", permanent: true },
      { source: "/dashboard/employer/pitches", destination: "/dashboard/employer/invitations", permanent: true },
      { source: "/dashboard/employer/pitches/:path*", destination: "/dashboard/employer/invitations/:path*", permanent: true },
      { source: "/dashboard/employer/billing", destination: "/dashboard/employer/membership", permanent: true },
      { source: "/dashboard/employer/billing/:path*", destination: "/dashboard/employer/membership/:path*", permanent: true },
      { source: "/dashboard/jobs", destination: "/dashboard/roles", permanent: true },
      { source: "/dashboard/jobs/:path*", destination: "/dashboard/roles/:path*", permanent: true },
      { source: "/dashboard/requests", destination: "/dashboard/invitations", permanent: true },
      { source: "/dashboard/requests/:path*", destination: "/dashboard/invitations/:path*", permanent: true },
      { source: "/dashboard/billing", destination: "/dashboard/membership", permanent: true },
      { source: "/dashboard/billing/:path*", destination: "/dashboard/membership/:path*", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com; object-src 'none'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
