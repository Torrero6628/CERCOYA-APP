create index if not exists documents_reviewed_by_idx
  on public.documents (reviewed_by);

create index if not exists vehicles_verified_by_idx
  on public.vehicles (verified_by);
