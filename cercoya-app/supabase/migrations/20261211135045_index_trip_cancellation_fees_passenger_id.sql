-- Index passenger foreign key lookups for the private cancellation-fee ledger.
create index if not exists trip_cancellation_fees_passenger_id_idx
  on public.trip_cancellation_fees (passenger_id);
