alter table public.teacher_program_plans add column if not exists plan_id text;
alter table public.teacher_program_plans add column if not exists record_order integer not null default 0;
update public.teacher_program_plans
set plan_id = coalesce(nullif(payload ->> 'id', ''), gen_random_uuid()::text)
where plan_id is null;
update public.teacher_program_plans
set payload = jsonb_set(payload, '{id}', to_jsonb(plan_id), true)
where nullif(payload ->> 'id', '') is null;
alter table public.teacher_program_plans alter column plan_id set not null;
alter table public.teacher_program_plans drop constraint if exists teacher_program_plans_pkey;
alter table public.teacher_program_plans
    add constraint teacher_program_plans_pkey primary key (teacher_id, plan_id);
create index if not exists teacher_program_plans_order_idx on public.teacher_program_plans (teacher_id, record_order);

create table if not exists public.learning_objectives (
    id text primary key,
    grade smallint not null check (grade between 1 and 12),
    subject text not null,
    document_url text not null,
    document_name text not null,
    sheets jsonb not null default '[]'::jsonb,
    objective_text text not null,
    uploaded_by uuid not null references auth.users (id) on delete cascade,
    uploaded_at timestamptz not null default now(),
    unique (grade, subject)
);

alter table public.learning_objectives enable row level security;
revoke all on public.learning_objectives from public, anon, authenticated;
drop policy if exists learning_objectives_service_role_all on public.learning_objectives;
create policy learning_objectives_service_role_all
    on public.learning_objectives for all to service_role using (true) with check (true);
grant all on public.learning_objectives to service_role;
