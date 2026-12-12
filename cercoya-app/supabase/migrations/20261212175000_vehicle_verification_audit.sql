-- Preserve an auditable record of document and vehicle verification decisions.
alter table public.vehicles
  add column if not exists verified_by uuid references public.profiles(id) on delete set null,
  add column if not exists verified_at timestamptz,
  add column if not exists verification_notes text,
  add column if not exists verification_checklist jsonb not null default '{}'::jsonb;

alter table public.documents
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

alter table public.vehicles
  drop constraint if exists vehicles_verification_notes_length_check;
alter table public.vehicles
  add constraint vehicles_verification_notes_length_check
  check (verification_notes is null or length(verification_notes) <= 1000);

comment on column public.vehicles.verification_checklist is
  'Admin-reviewed TAXIYA onboarding checklist. This does not replace province-specific legal review.';
