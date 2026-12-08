-- Permanent Ascen & W-2 EOR Teardown Migration
-- Safe to run idempotently in Supabase SQL Editor.
-- Drops all Ascen/EOR tables, indexes, constraints, and columns on public.organizations,
-- and strips any legacy [EOR_CFG:...] tags from organizations.description.

-- 1. Drop EOR webhook events and placements tables (cascades policies and indexes)
drop table if exists public.eor_webhook_events cascade;
drop table if exists public.eor_placements cascade;

-- 2. Drop Ascen index, check constraint, and columns on public.organizations
drop index if exists public.idx_organizations_ascen_client_id;

alter table public.organizations
  drop constraint if exists organizations_ascen_client_agreement_status_check;

alter table public.organizations
  drop column if exists ascen_client_id,
  drop column if exists ascen_client_agreement_status,
  drop column if exists ascen_client_agreement_signed_at;

-- 3. Strip legacy [EOR_CFG:...] tags from organizations.description if present
update public.organizations
set description = trim(regexp_replace(description, '\s*\[EOR_CFG:[A-Za-z0-9+/=]+\]', '', 'gi'))
where description ~* '\[EOR_CFG:[A-Za-z0-9+/=]+\]';
