-- TAXIYA-APP security correction: the legacy documents metadata table was
-- denied client privileges and given a deny-all policy, but RLS itself was
-- not enabled. Enable it so the policy is enforced for every client role.
-- Trusted server-side review continues through the service_role backend.
alter table public.documents enable row level security;

drop policy if exists taxiya_legacy_deny_all on public.documents;
create policy taxiya_legacy_deny_all
  on public.documents
  for all
  to anon, authenticated
  using (false)
  with check (false);
