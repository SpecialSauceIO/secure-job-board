-- Security Hardening Wave (#1): Lock down SECURITY DEFINER RPCs
-- Safe to run idempotently in Supabase SQL Editor.
-- Adds SET search_path = '' with fully schema-qualified table references
-- and restricts EXECUTE exclusively to service_role (zero PUBLIC/anon/authenticated access).

CREATE OR REPLACE FUNCTION public.consume_employer_sponsored_verification(p_organization_id uuid)
RETURNS TABLE(
  consumed boolean,
  bucket text,
  monthly_remaining integer,
  rollover_balance integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_monthly integer;
  v_rollover integer;
BEGIN
  SELECT o.sponsored_verifications_monthly_remaining, o.sponsored_verifications_rollover_balance
  INTO v_monthly, v_rollover
  FROM public.organizations o
  WHERE o.id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'none'::text, 0, 0;
    RETURN;
  END IF;

  IF coalesce(v_monthly, 0) > 0 THEN
    UPDATE public.organizations
    SET sponsored_verifications_monthly_remaining = sponsored_verifications_monthly_remaining - 1
    WHERE id = p_organization_id
    RETURNING sponsored_verifications_monthly_remaining, sponsored_verifications_rollover_balance
    INTO v_monthly, v_rollover;
    RETURN QUERY SELECT true, 'monthly'::text, v_monthly, v_rollover;
    RETURN;
  END IF;

  IF coalesce(v_rollover, 0) > 0 THEN
    UPDATE public.organizations
    SET sponsored_verifications_rollover_balance = sponsored_verifications_rollover_balance - 1
    WHERE id = p_organization_id
    RETURNING sponsored_verifications_monthly_remaining, sponsored_verifications_rollover_balance
    INTO v_monthly, v_rollover;
    RETURN QUERY SELECT true, 'rollover'::text, v_monthly, v_rollover;
    RETURN;
  END IF;

  RETURN QUERY SELECT false, 'none'::text, coalesce(v_monthly, 0), coalesce(v_rollover, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.add_employer_bridge_pack_credits(p_organization_id uuid, p_credits integer)
RETURNS TABLE(
  monthly_remaining integer,
  rollover_balance integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF coalesce(p_credits, 0) <= 0 THEN
    RETURN QUERY
    SELECT coalesce(o.sponsored_verifications_monthly_remaining, 0), coalesce(o.sponsored_verifications_rollover_balance, 0)
    FROM public.organizations o
    WHERE o.id = p_organization_id;
    RETURN;
  END IF;

  RETURN QUERY
  UPDATE public.organizations
  SET sponsored_verifications_rollover_balance = coalesce(sponsored_verifications_rollover_balance, 0) + p_credits
  WHERE id = p_organization_id
  RETURNING sponsored_verifications_monthly_remaining, sponsored_verifications_rollover_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_employer_sponsored_verification(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_employer_sponsored_verification(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.add_employer_bridge_pack_credits(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_employer_bridge_pack_credits(uuid, integer) TO service_role;
