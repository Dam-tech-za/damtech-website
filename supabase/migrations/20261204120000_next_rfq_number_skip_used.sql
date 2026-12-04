-- next_rfq_number(): never hand out a number that is already used.
-- On 4 Dec 2026 three website enquiries failed with
-- 'duplicate key value violates unique constraint "rfqs_rfq_number_key"':
-- enquiries created outside this function (operations session using
-- max+1) had left the counter behind. The counter now jumps past the
-- highest number in use for the year. The row lock taken by the upsert
-- keeps concurrent calls distinct. Non-destructive: replaces the function only.

create or replace function public.next_rfq_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y integer := extract(year from timezone('Africa/Johannesburg', now()))::integer;
  prefix text := 'RFQ-' || y::text || '-';
  max_used integer;
  n integer;
begin
  select coalesce(max(substring(rfq_number from '^RFQ-\d{4}-(\d+)$')::integer), 0)
    into max_used
    from public.rfqs
   where rfq_number like prefix || '%';

  insert into public.rfq_number_sequences as seq (year, last_value)
  values (y, max_used + 1)
  on conflict (year) do update
    set last_value = greatest(seq.last_value, max_used) + 1
  returning last_value into n;

  return prefix || lpad(n::text, 5, '0');
end;
$$;
