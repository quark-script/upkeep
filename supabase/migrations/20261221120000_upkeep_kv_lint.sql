-- Two things Supabase's linter asks for. Who can see and change what stays the same.

-- Work out who is asking once per query, not once per row.
alter policy own_rows on public.upkeep_kv
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Without a fixed search path, a function finds names wherever its caller looks first.
alter function public.upkeep_kv_derive() set search_path = '';
