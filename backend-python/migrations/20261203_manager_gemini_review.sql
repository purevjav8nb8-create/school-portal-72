alter table public.teacher_profiles
    add column if not exists assigned_manager_id uuid
        references public.teacher_profiles (user_id) on delete set null,
    add column if not exists gemini_api_key_encrypted text,
    add column if not exists gemini_consent_at timestamptz;

create index if not exists teacher_profiles_assigned_manager_idx
    on public.teacher_profiles (assigned_manager_id)
    where assigned_manager_id is not null;

create table if not exists public.curriculum_alignment_reviews (
    teacher_id uuid not null,
    plan_id text not null,
    manager_id uuid references public.teacher_profiles (user_id) on delete set null,
    status text not null check (status in (
        'pending', 'aligned', 'partially_aligned', 'misaligned',
        'needs_review', 'failed', 'unconfigured', 'no_objectives', 'disabled'
    )),
    result jsonb not null default '{}'::jsonb check (jsonb_typeof(result) = 'object'),
    model text not null default '',
    error_code text not null default '',
    updated_at timestamptz not null default now(),
    primary key (teacher_id, plan_id),
    foreign key (teacher_id, plan_id)
        references public.teacher_program_plans (teacher_id, plan_id) on delete cascade
);

create index if not exists curriculum_alignment_reviews_manager_idx
    on public.curriculum_alignment_reviews (manager_id, updated_at desc);

alter table public.curriculum_alignment_reviews enable row level security;
revoke all on public.curriculum_alignment_reviews from public, anon, authenticated;
drop policy if exists curriculum_alignment_reviews_service_role_all
    on public.curriculum_alignment_reviews;
create policy curriculum_alignment_reviews_service_role_all
    on public.curriculum_alignment_reviews
    for all to service_role using (true) with check (true);
grant all on public.curriculum_alignment_reviews to service_role;
