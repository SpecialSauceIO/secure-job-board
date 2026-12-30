import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://js.stripe.com https://checkout.stripe.com https://verify.stripe.com https://connect-js.stripe.com https://www.googletagmanager.com https://connect.facebook.net https://snap.licdn.com https://static.ads-twitter.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co https://*.stripe.com https://*.link.com https://i.ytimg.com https://www.youtube-nocookie.com https://www.google-analytics.com https://www.googletagmanager.com https://connect.facebook.net https://www.facebook.com https://px.ads.linkedin.com https://analytics.twitter.com https://t.co",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*" : ""} https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://checkout.stripe.com https://billing.stripe.com https://verify.stripe.com https://*.stripe.network https://link.com https://*.link.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://connect.facebook.net https://www.facebook.com https://px.ads.linkedin.com https://analytics.twitter.com`,
  "frame-src 'self' https://*.supabase.co https://www.youtube-nocookie.com https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com https://billing.stripe.com https://verify.stripe.com https://link.com https://*.link.com",
  "media-src 'self' blob: data: https://*.supabase.co",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com https://www.facebook.com",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
            value: CONTENT_SECURITY_POLICY,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
