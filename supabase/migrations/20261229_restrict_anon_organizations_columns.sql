-- Restrict anonymous (`anon`) SELECT access on public.organizations to public profile columns only.
-- Prevents unauthenticated PostgREST queries from reading billing/Stripe/credit metadata
-- (stripe_customer_id, stripe_subscription_id, subscription_tier, subscription_status,
-- connection_credits, total_requests_*, sponsored_verifications_*).
-- Authenticated users and service_role are unaffected.

REVOKE SELECT ON TABLE public.organizations FROM anon;

GRANT SELECT (
  id,
  name,
  domain,
  description,
  logo_url,
  verification_status,
  created_at
) ON TABLE public.organizations TO anon;
