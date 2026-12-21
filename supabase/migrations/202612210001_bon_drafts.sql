begin;
create table if not exists public.bon_pilotage_drafts (
  employee_id uuid not null references public.bon_pilotage_employees(user_id),
  id uuid not null,
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  step smallint not null check (step between 0 and 5),
  updated_at timestamptz not null default now(),
  primary key (employee_id, id)
);
alter table public.bon_pilotage_drafts enable row level security;
revoke all on public.bon_pilotage_drafts from anon, authenticated;
grant select, insert, update, delete on public.bon_pilotage_drafts to service_role;
commit;
