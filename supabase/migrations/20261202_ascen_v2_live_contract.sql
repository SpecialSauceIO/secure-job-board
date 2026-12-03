-- Ascen v2 Live W-2 EOR Contract Migration
-- Safe to run idempotently in Supabase SQL Editor.
-- Preserves legacy ascen_company_id, ascen_worker_id, and ascen_placement_id columns
-- while adding native Ascen v2 IDs, AssignmentStatus, clearance booleans, and onboarding progress.

-- 1. Upgrade public.eor_placements
alter table public.eor_placements
  add column if not exists ascen_client_id text null,
  add column if not exists ascen_contractor_id text null,
  add column if not exists ascen_assignment_id text null,
  add column if not exists ascen_job_id text null,
  add column if not exists ascen_work_location_id text null,
  add column if not exists assignment_status text not null default 'pending',
  add column if not exists can_enter_time boolean not null default false,
  add column if not exists has_completed_screenings boolean not null default false,
  add column if not exists effective_has_completed_i9 boolean not null default false,
  add column if not exists work_from_home boolean not null default true,
  add column if not exists onboarding_progress jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'eor_placements_assignment_status_check'
      and conrelid = 'public.eor_placements'::regclass
  ) then
    alter table public.eor_placements
      add constraint eor_placements_assignment_status_check
      check (assignment_status in ('pending', 'awaiting_approval', 'live', 'complete', 'denied'));
  end if;
end
$$;

-- Backfill new v2 identifier columns from existing columns when present
update public.eor_placements
set
  ascen_client_id = coalesce(ascen_client_id, ascen_company_id),
  ascen_contractor_id = coalesce(ascen_contractor_id, ascen_worker_id),
  ascen_assignment_id = coalesce(ascen_assignment_id, ascen_placement_id)
where
  (ascen_client_id is null and ascen_company_id is not null)
  or (ascen_contractor_id is null and ascen_worker_id is not null)
  or (ascen_assignment_id is null and ascen_placement_id is not null);

create index if not exists idx_eor_placements_ascen_client_id
  on public.eor_placements (ascen_client_id);
create index if not exists idx_eor_placements_ascen_contractor_id
  on public.eor_placements (ascen_contractor_id);
create index if not exists idx_eor_placements_ascen_assignment_id
  on public.eor_placements (ascen_assignment_id);
create index if not exists idx_eor_placements_assignment_status
  on public.eor_placements (assignment_status);

-- 2. Upgrade public.organizations with persistent Ascen client ID & 3-party agreement gate
alter table public.organizations
  add column if not exists ascen_client_id text null,
  add column if not exists ascen_client_agreement_status text not null default 'pending',
  add column if not exists ascen_client_agreement_signed_at timestamptz null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'organizations_ascen_client_agreement_status_check'
      and conrelid = 'public.organizations'::regclass
  ) then
    alter table public.organizations
      add constraint organizations_ascen_client_agreement_status_check
      check (ascen_client_agreement_status in ('pending', 'sent', 'signed'));
  end if;
end
$$;

create index if not exists idx_organizations_ascen_client_id
  on public.organizations (ascen_client_id);
