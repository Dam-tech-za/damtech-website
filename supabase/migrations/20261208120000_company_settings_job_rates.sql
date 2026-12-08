-- Job profit rates. NOT APPLIED: needs André's YES.
-- Adds two nullable columns to the existing single-row company_settings table (no new table, so no new grants).
-- The values are set separately in the database, not in this public repository.
alter table public.company_settings
  add column if not exists job_labour_rate_per_crew_day numeric(12,2),
  add column if not exists job_overhead_rate_per_site_day numeric(12,2);

comment on column public.company_settings.job_labour_rate_per_crew_day is 'Labour cost per crew day (ex VAT) used by the job profit view.';
comment on column public.company_settings.job_overhead_rate_per_site_day is 'Overhead cost per site day (ex VAT) used by the job profit view.';
