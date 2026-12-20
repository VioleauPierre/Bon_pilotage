begin;
create table if not exists public.bon_pilotage_employees (
  user_id uuid primary key references auth.users(id),
  pilot_name text not null check (length(btrim(pilot_name)) between 1 and 120),
  active boolean not null default true
);
create table if not exists public.bon_pilotage_work_days (
  employee_id uuid not null references public.bon_pilotage_employees(user_id),
  work_date date not null,
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (employee_id, work_date)
);
create index if not exists bp_work_days_date on public.bon_pilotage_work_days (work_date, employee_id);
alter table public.bon_pilotage_employees enable row level security;
alter table public.bon_pilotage_work_days enable row level security;
revoke all on public.bon_pilotage_employees, public.bon_pilotage_work_days from anon, authenticated;
grant select, insert, update on public.bon_pilotage_employees, public.bon_pilotage_work_days to service_role;
alter table public.bon_pilotage_submissions add column if not exists employee_id uuid references public.bon_pilotage_employees(user_id);
commit;
