-- Complete one-time bootstrap for a new Supabase school project.
-- Existing deployments should apply versioned migrations instead of rerunning this file.

-- Source: 20261109_school_chat.sql
create table if not exists public.school_chat_messages (
    id uuid primary key default gen_random_uuid(),
    conversation_id text not null,
    conversation_type text not null check (conversation_type in ('private', 'broadcast')),
    sender_id text not null,
    sender_name text not null,
    recipient_id text,
    target_units text[] not null default '{}',
    body text not null check (char_length(btrim(body)) between 1 and 5000),
    attachments jsonb not null default '[]'::jsonb
        check (case when jsonb_typeof(attachments) = 'array' then jsonb_array_length(attachments) <= 10 else false end),
    created_at timestamptz not null default now(),
    constraint school_chat_private_recipient check (
        (conversation_type = 'private' and recipient_id is not null and cardinality(target_units) = 0)
        or (conversation_type = 'broadcast' and recipient_id is null)
    ),
    constraint school_chat_target_units check (
        target_units <@ array['БАЗАН', 'БУЗАН', 'НУЗАН']::text[]
    )
);

create index if not exists school_chat_messages_conversation_created
    on public.school_chat_messages (conversation_id, created_at desc);

create table if not exists public.school_chat_reads (
    message_id uuid not null references public.school_chat_messages (id) on delete cascade,
    user_id text not null,
    read_at timestamptz not null default now(),
    primary key (message_id, user_id)
);

create index if not exists school_chat_reads_user
    on public.school_chat_reads (user_id, message_id);

alter table public.school_chat_messages enable row level security;
alter table public.school_chat_reads enable row level security;

-- Source: 20261113_school_chat_retention.sql
CREATE TABLE IF NOT EXISTS public.school_chat_retention_state (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    last_pruned_size_bytes bigint NOT NULL DEFAULT 0 CHECK (last_pruned_size_bytes >= 0),
    last_pruned_at timestamptz,
    last_deleted_messages bigint NOT NULL DEFAULT 0 CHECK (last_deleted_messages >= 0)
);

ALTER TABLE public.school_chat_retention_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.school_chat_retention_state FROM PUBLIC, anon, authenticated;

INSERT INTO public.school_chat_retention_state (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS school_chat_messages_created_id
    ON public.school_chat_messages (created_at, id);

CREATE OR REPLACE FUNCTION public.prune_old_school_chat_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    database_size_bytes bigint;
    last_pruned_size_bytes bigint;
    deleted_messages bigint;
    cleanup_threshold_bytes bigint := 450 * 1024 * 1024;
    cleanup_growth_bytes bigint := 25 * 1024 * 1024;
    cleanup_batch_bytes bigint := 50 * 1024 * 1024;
BEGIN
    database_size_bytes := pg_catalog.pg_database_size(pg_catalog.current_database());

    IF database_size_bytes < cleanup_threshold_bytes THEN
        UPDATE public.school_chat_retention_state
        SET last_pruned_size_bytes = 0
        WHERE id = 1;
        RETURN NEW;
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(721560, 13);

    database_size_bytes := pg_catalog.pg_database_size(pg_catalog.current_database());
    SELECT state.last_pruned_size_bytes
    INTO last_pruned_size_bytes
    FROM public.school_chat_retention_state AS state
    WHERE state.id = 1
    FOR UPDATE;

    -- Deleted pages can be reused without immediately shrinking pg_database_size.
    IF database_size_bytes < last_pruned_size_bytes + cleanup_growth_bytes THEN
        RETURN NEW;
    END IF;

    WITH ordered_messages AS (
        SELECT
            message.id,
            pg_catalog.pg_column_size(message) AS row_bytes,
            sum(pg_catalog.pg_column_size(message)) OVER (
                ORDER BY message.created_at, message.id
            ) AS cumulative_bytes
        FROM public.school_chat_messages AS message
    ),
    oldest_messages AS (
        SELECT ordered_messages.id
        FROM ordered_messages
        WHERE ordered_messages.cumulative_bytes - ordered_messages.row_bytes < cleanup_batch_bytes
    )
    DELETE FROM public.school_chat_messages AS message
    USING oldest_messages
    WHERE message.id = oldest_messages.id;

    GET DIAGNOSTICS deleted_messages = ROW_COUNT;

    UPDATE public.school_chat_retention_state
    SET
        last_pruned_size_bytes = database_size_bytes,
        last_pruned_at = pg_catalog.now(),
        last_deleted_messages = deleted_messages
    WHERE id = 1;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_old_school_chat_messages() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_old_school_chat_messages() TO service_role;

DROP TRIGGER IF EXISTS prune_old_school_chat_messages_before_insert
    ON public.school_chat_messages;

CREATE TRIGGER prune_old_school_chat_messages_before_insert
BEFORE INSERT ON public.school_chat_messages
FOR EACH ROW
EXECUTE FUNCTION public.prune_old_school_chat_messages();

-- Source: 20261113_usage_sizes.sql
CREATE OR REPLACE FUNCTION public.get_usage_sizes()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, storage
AS $$
    SELECT jsonb_build_object(
        'database_size_mb',
        round(pg_catalog.pg_database_size(pg_catalog.current_database())::numeric / 1048576, 2),
        'storage_size_mb',
        round(
            COALESCE(
                (
                    SELECT SUM(
                        CASE
                            WHEN objects.metadata->>'size' ~ '^[0-9]+([.][0-9]+)?$'
                            THEN (objects.metadata->>'size')::numeric
                            ELSE 0
                        END
                    )
                    FROM storage.objects AS objects
                ),
                0
            ) / 1048576,
            2
        )
    );
$$;

REVOKE ALL ON FUNCTION public.get_usage_sizes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_usage_sizes() TO service_role;

-- Source: 20261114_vercel_monthly_usage.sql
CREATE TABLE IF NOT EXISTS public.vercel_monthly_usage (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    month text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    fast_data_transfer_gb numeric(16, 8) NOT NULL DEFAULT 0 CHECK (fast_data_transfer_gb >= 0),
    fast_origin_transfer_gb numeric(16, 8) NOT NULL DEFAULT 0 CHECK (fast_origin_transfer_gb >= 0),
    cdn_requests bigint NOT NULL DEFAULT 0 CHECK (cdn_requests >= 0),
    isr_reads bigint NOT NULL DEFAULT 0 CHECK (isr_reads >= 0),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vercel_monthly_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vercel_monthly_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vercel_monthly_usage TO service_role;

ALTER TABLE public.vercel_monthly_usage
    ALTER COLUMN fast_data_transfer_gb TYPE numeric(16, 8),
    ALTER COLUMN fast_origin_transfer_gb TYPE numeric(16, 8);

INSERT INTO public.vercel_monthly_usage (
    id,
    month,
    fast_data_transfer_gb,
    fast_origin_transfer_gb,
    cdn_requests,
    isr_reads,
    updated_at
)
VALUES (
    1,
    to_char(now() AT TIME ZONE 'Asia/Ulaanbaatar', 'YYYY-MM'),
    0.04577,
    0.00088709,
    1400,
    190,
    now()
)
ON CONFLICT (id) DO NOTHING;

-- Source: 20261119_school_public_holidays.sql
create table if not exists public.school_public_holidays (
    holiday_date date primary key,
    name text not null default 'Бүх нийтийн амралт',
    created_by uuid references auth.users (id) on delete set null,
    updated_at timestamptz not null default now()
);

alter table public.school_public_holidays enable row level security;

revoke all on public.school_public_holidays from public, anon, authenticated;
grant all on public.school_public_holidays to service_role;

-- Source: 20261120_program_plan_approval_assets.sql
create table if not exists public.program_plan_approval_assets (
    user_id uuid primary key references auth.users (id) on delete cascade,
    signature_url text not null,
    stamp_url text not null,
    composite_url text,
    updated_at timestamptz not null default now()
);

alter table public.program_plan_approval_assets enable row level security;

revoke all on public.program_plan_approval_assets from public, anon, authenticated;
grant all on public.program_plan_approval_assets to service_role;

insert into public.program_plan_approval_assets (user_id, signature_url, stamp_url)
select
    id,
    raw_app_meta_data -> 'program_plan_approval_assets' ->> 'signature_url',
    raw_app_meta_data -> 'program_plan_approval_assets' ->> 'stamp_url'
from auth.users
where nullif(raw_app_meta_data -> 'program_plan_approval_assets' ->> 'signature_url', '') is not null
  and nullif(raw_app_meta_data -> 'program_plan_approval_assets' ->> 'stamp_url', '') is not null
on conflict (user_id) do nothing;

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'program_plan_approval_assets'
where raw_app_meta_data ? 'program_plan_approval_assets';

-- Source: 20261120_teacher_attendance.sql
create table if not exists public.teacher_attendance (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    attendance_date date not null,
    status text not null,
    primary key (teacher_id, attendance_date)
);

alter table public.teacher_attendance enable row level security;

revoke all on public.teacher_attendance from public, anon, authenticated;
grant all on public.teacher_attendance to service_role;

insert into public.teacher_attendance (teacher_id, attendance_date, status)
select
    users.id,
    nullif(record ->> 'date', '')::date,
    record ->> 'status'
from auth.users as users
cross join lateral jsonb_array_elements(
    case
        when jsonb_typeof(users.raw_app_meta_data -> 'teacher_attendance') = 'array'
            then users.raw_app_meta_data -> 'teacher_attendance'
        else '[]'::jsonb
    end
) as records(record)
where nullif(record ->> 'date', '') is not null
  and nullif(record ->> 'status', '') is not null
on conflict (teacher_id, attendance_date) do nothing;

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'teacher_attendance'
where raw_app_meta_data ? 'teacher_attendance';

-- Source: 20261121_teacher_portal_records.sql
-- This consolidated section also includes schema changes from:
-- 20261203_curriculum_alignment.sql and 20261203_manager_gemini_review.sql.
create table if not exists public.teacher_profiles (
    user_id uuid primary key references auth.users (id) on delete cascade,
    email text not null default '',
    first_name text not null default '',
    last_name text not null default '',
    unit text not null default '',
    subject text not null default '',
    role text not null check (role in ('teacher', 'manager', 'admin')),
    assigned_manager_id uuid references public.teacher_profiles (user_id) on delete set null,
    gemini_api_key_encrypted text,
    gemini_consent_at timestamptz,
    updated_at timestamptz not null default now()
);

create table if not exists public.teacher_program_plans (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    plan_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    updated_at timestamptz not null default now(),
    primary key (teacher_id, plan_id)
);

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

create index if not exists teacher_profiles_assigned_manager_idx
    on public.teacher_profiles (assigned_manager_id)
    where assigned_manager_id is not null;
create index if not exists curriculum_alignment_reviews_manager_idx
    on public.curriculum_alignment_reviews (manager_id, updated_at desc);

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

create table if not exists public.teacher_trainings (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    record_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    teacher_name text not null default '',
    teacher_email text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, record_id)
);

create table if not exists public.teacher_evaluations (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    record_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    teacher_name text not null default '',
    teacher_email text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, record_id)
);

create table if not exists public.teacher_activities (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    record_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    teacher_name text not null default '',
    teacher_email text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, record_id)
);

create table if not exists public.teacher_awards (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    record_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    teacher_name text not null default '',
    teacher_email text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, record_id)
);

create table if not exists public.teacher_professional_degrees (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    record_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    teacher_name text not null default '',
    teacher_email text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, record_id)
);

create table if not exists public.teacher_teaching_classes (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    record_id text not null,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    teacher_name text not null default '',
    teacher_email text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, record_id)
);

create table if not exists public.teacher_teaching_class_sets (
    teacher_id uuid primary key references auth.users (id) on delete cascade,
    updated_at text not null
);

create table if not exists public.teacher_survey_responses (
    teacher_id uuid not null references auth.users (id) on delete cascade,
    survey_id text not null,
    question_index integer not null default 0,
    record_order integer not null default 0,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    respondent_name text not null default '',
    created_at timestamptz not null default now(),
    primary key (teacher_id, survey_id, question_index)
);

create table if not exists public.school_announcements (
    id text primary key,
    owner_id uuid not null references auth.users (id) on delete cascade,
    owner_type text not null check (owner_type in ('admin', 'teacher')),
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    created_at timestamptz not null default now()
);

create table if not exists public.school_surveys (
    id text primary key,
    owner_id uuid not null references auth.users (id) on delete cascade,
    created_by text,
    payload jsonb not null check (jsonb_typeof(payload) = 'object'),
    created_at timestamptz not null default now()
);

create index if not exists teacher_trainings_order_idx on public.teacher_trainings (teacher_id, record_order);
create index if not exists teacher_program_plans_order_idx on public.teacher_program_plans (teacher_id, record_order);
create index if not exists teacher_evaluations_order_idx on public.teacher_evaluations (teacher_id, record_order);
create index if not exists teacher_evaluations_homeroom_idx on public.teacher_evaluations using gin ((payload));
create index if not exists teacher_activities_order_idx on public.teacher_activities (teacher_id, record_order);
create index if not exists teacher_awards_order_idx on public.teacher_awards (teacher_id, record_order);
create index if not exists teacher_professional_degrees_order_idx on public.teacher_professional_degrees (teacher_id, record_order);
create index if not exists teacher_teaching_classes_order_idx on public.teacher_teaching_classes (teacher_id, record_order);
create index if not exists teacher_survey_responses_survey_idx on public.teacher_survey_responses (survey_id, teacher_id);
create index if not exists school_announcements_owner_idx on public.school_announcements (owner_id, created_at desc);
create index if not exists school_surveys_created_by_idx on public.school_surveys (created_by, created_at desc);

do $$
declare
    table_name text;
begin
    foreach table_name in array array[
        'teacher_program_plans',
        'curriculum_alignment_reviews',
        'learning_objectives',
        'teacher_profiles',
        'teacher_trainings',
        'teacher_evaluations',
        'teacher_activities',
        'teacher_awards',
        'teacher_professional_degrees',
        'teacher_teaching_classes',
        'teacher_teaching_class_sets',
        'teacher_survey_responses',
        'school_announcements',
        'school_surveys'
    ]
    loop
        execute format('alter table public.%I enable row level security', table_name);
        execute format('revoke all on public.%I from public, anon, authenticated', table_name);
        execute format('drop policy if exists %I on public.%I', table_name || '_service_role_all', table_name);
        execute format(
            'create policy %I on public.%I for all to service_role using (true) with check (true)',
            table_name || '_service_role_all',
            table_name
        );
        execute format('grant all on public.%I to service_role', table_name);
    end loop;
end
$$;

create index if not exists teacher_profiles_role_email_idx on public.teacher_profiles (role, email);

insert into public.teacher_profiles (
    user_id, email, first_name, last_name, unit, subject, role
)
select
    users.id,
    coalesce(users.email, ''),
    coalesce(users.raw_user_meta_data ->> 'first_name', ''),
    coalesce(users.raw_user_meta_data ->> 'last_name', ''),
    coalesce(users.raw_user_meta_data ->> 'unit', ''),
    coalesce(users.raw_user_meta_data ->> 'subject', ''),
    case
        when users.raw_app_meta_data ->> 'role' in ('admin', 'manager') then users.raw_app_meta_data ->> 'role'
        when lower(users.email) = 'admin@moes.edu.mn' then 'admin'
        else 'teacher'
    end
from auth.users as users
where users.raw_app_meta_data ->> 'role' in ('admin', 'manager')
   or lower(users.email) = 'admin@moes.edu.mn'
   or users.raw_user_meta_data ->> 'role' = 'teacher'
   or lower(users.email) like '%@moes.edu.mn'
on conflict (user_id) do nothing;

-- Source: 20261203_gemini_single_manager_backfill.sql
do $migration$
declare
    manager_ids uuid[];
begin
    select array_agg(user_id)
    into manager_ids
    from public.teacher_profiles
    where role = 'manager'
      and lower(email) like '%@moes.edu.mn';

    if array_length(manager_ids, 1) = 1 then
        update public.teacher_profiles as teacher
        set assigned_manager_id = manager_ids[1]
        where teacher.role = 'teacher'
          and teacher.assigned_manager_id is null;

        update public.curriculum_alignment_reviews
        set manager_id = manager_ids[1]
        where manager_id is null;
    end if;
end
$migration$;

insert into public.teacher_program_plans (teacher_id, plan_id, record_order, payload)
select users.id,
       coalesce(nullif(users.raw_user_meta_data #>> '{teacher_portal,program_plan,id}', ''), md5(users.id::text || 'legacy-program-plan')),
       0,
       users.raw_user_meta_data #> '{teacher_portal,program_plan}'
from auth.users as users
where jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,program_plan}') = 'object'
  and not exists (
      select 1
      from public.teacher_program_plans as existing
      where existing.teacher_id = users.id
  )
on conflict (teacher_id, plan_id) do nothing;

insert into public.teacher_trainings (teacher_id, record_id, record_order, payload, teacher_name, teacher_email)
select users.id,
       coalesce(nullif(record ->> 'id', ''), md5(record::text || records.ordinality::text)),
       (records.ordinality - 1)::integer,
       record,
       concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')),
       coalesce(users.email, '')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,trainings}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,trainings}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
on conflict (teacher_id, record_id) do nothing;

insert into public.teacher_evaluations (teacher_id, record_id, record_order, payload, teacher_name, teacher_email)
select users.id,
       coalesce(nullif(record ->> 'id', ''), md5(record::text || records.ordinality::text)),
       (records.ordinality - 1)::integer, record,
       concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')),
       coalesce(users.email, '')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,evaluations}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,evaluations}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
on conflict (teacher_id, record_id) do nothing;

insert into public.teacher_activities (teacher_id, record_id, record_order, payload, teacher_name, teacher_email)
select users.id,
       coalesce(nullif(record ->> 'id', ''), md5(record::text || records.ordinality::text)),
       (records.ordinality - 1)::integer,
       record,
       concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')),
       coalesce(users.email, '')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,activities}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,activities}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
on conflict (teacher_id, record_id) do nothing;

insert into public.teacher_awards (teacher_id, record_id, record_order, payload, teacher_name, teacher_email)
select users.id,
       coalesce(nullif(record ->> 'id', ''), md5(record::text || records.ordinality::text)),
       (records.ordinality - 1)::integer, record,
       concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')),
       coalesce(users.email, '')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,awards}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,awards}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
on conflict (teacher_id, record_id) do nothing;

insert into public.teacher_professional_degrees (teacher_id, record_id, record_order, payload, teacher_name, teacher_email)
select users.id,
       coalesce(nullif(record ->> 'id', ''), md5(record::text || records.ordinality::text)),
       (records.ordinality - 1)::integer, record,
       concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')),
       coalesce(users.email, '')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,professional_degrees}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,professional_degrees}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
on conflict (teacher_id, record_id) do nothing;

insert into public.teacher_teaching_classes (teacher_id, record_id, record_order, payload, teacher_name, teacher_email)
select users.id,
       records.ordinality::text,
       (records.ordinality - 1)::integer, record,
       concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')),
       coalesce(users.email, '')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,teaching_classes}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,teaching_classes}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
on conflict (teacher_id, record_id) do nothing;

insert into public.teacher_teaching_class_sets (teacher_id, updated_at)
select users.id, users.raw_user_meta_data #>> '{teacher_portal,teaching_classes_updated_at}'
from auth.users as users
where nullif(users.raw_user_meta_data #>> '{teacher_portal,teaching_classes_updated_at}', '') is not null
on conflict (teacher_id) do nothing;

insert into public.teacher_survey_responses (teacher_id, survey_id, question_index, record_order, payload, respondent_name)
select users.id,
       nullif(record ->> 'survey_id', ''),
       case when coalesce(record ->> 'question_index', '') ~ '^[0-9]{1,6}$'
            then (record ->> 'question_index')::integer else 0 end,
       (records.ordinality - 1)::integer,
       record,
       coalesce(nullif(concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')), ''),
                users.email, 'Нэргүй багш')
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,survey_responses}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,survey_responses}' else '[]'::jsonb end
) with ordinality as records(record, ordinality)
where jsonb_typeof(record) = 'object'
  and nullif(record ->> 'survey_id', '') is not null
on conflict (teacher_id, survey_id, question_index) do nothing;

insert into public.school_announcements (id, owner_id, owner_type, payload)
select coalesce(nullif(item ->> 'id', ''), md5(item::text || users.id::text || records.ordinality::text)),
       users.id,
       'admin',
       item
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_app_meta_data -> 'school_announcements') = 'array'
         then users.raw_app_meta_data -> 'school_announcements' else '[]'::jsonb end
) with ordinality as records(item, ordinality)
where jsonb_typeof(item) = 'object'
  and (
      users.raw_app_meta_data ->> 'role' in ('admin', 'manager')
      or lower(users.email) = 'admin@moes.edu.mn'
  )
union all
select coalesce(nullif(item ->> 'id', ''), md5(item::text || users.id::text || records.ordinality::text)),
       users.id,
       'teacher',
       item || jsonb_build_object(
           'author',
           coalesce(nullif(item ->> 'author', ''),
                    nullif(concat_ws(' ', nullif(users.raw_user_meta_data ->> 'last_name', ''), nullif(users.raw_user_meta_data ->> 'first_name', '')), ''),
                    users.email, '')
       )
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_user_meta_data #> '{teacher_portal,announcements}') = 'array'
         then users.raw_user_meta_data #> '{teacher_portal,announcements}' else '[]'::jsonb end
) with ordinality as records(item, ordinality)
where jsonb_typeof(item) = 'object'
  and (
      users.raw_user_meta_data ->> 'role' = 'teacher'
      or (
          lower(users.email) like '%@moes.edu.mn'
          and lower(users.email) <> 'admin@moes.edu.mn'
      )
  )
on conflict (id) do nothing;

insert into public.school_surveys (id, owner_id, created_by, payload)
select coalesce(nullif(item ->> 'id', ''), md5(item::text || users.id::text || records.ordinality::text)),
       users.id,
       nullif(item ->> 'created_by', ''),
       item
from auth.users as users
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(users.raw_app_meta_data -> 'school_surveys') = 'array'
         then users.raw_app_meta_data -> 'school_surveys' else '[]'::jsonb end
) with ordinality as records(item, ordinality)
where jsonb_typeof(item) = 'object'
  and (
      users.raw_app_meta_data ->> 'role' in ('admin', 'manager')
      or lower(users.email) = 'admin@moes.edu.mn'
  )
on conflict (id) do nothing;

update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'teacher_portal'
where raw_user_meta_data ? 'teacher_portal';

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'school_announcements' - 'school_surveys'
where raw_app_meta_data ? 'school_announcements'
   or raw_app_meta_data ? 'school_surveys';

-- Source: 20261122_school_schedule_and_years.sql
create table if not exists public.school_academic_years (
    academic_year text primary key
        check (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
    start_date date not null,
    end_date date not null,
    terms jsonb not null default '[]'::jsonb
        check (jsonb_typeof(terms) = 'array'),
    created_by uuid references auth.users (id) on delete set null,
    updated_at timestamptz not null default now(),
    constraint school_academic_year_dates check (start_date <= end_date)
);

create table if not exists public.school_teacher_schedules (
    academic_year text primary key
        references public.school_academic_years (academic_year) on delete cascade,
    lessons jsonb not null default '[]'::jsonb
        check (jsonb_typeof(lessons) = 'array'),
    uploaded_by uuid references auth.users (id) on delete set null,
    updated_at timestamptz not null default now()
);

create table if not exists public.school_substitute_hours (
    academic_year text not null
        references public.school_academic_years (academic_year) on delete cascade,
    work_month date not null,
    teacher_id uuid not null references auth.users (id) on delete cascade,
    hours numeric(6,2) not null default 0
        check (hours >= 0 and hours <= 400),
    updated_by uuid references auth.users (id) on delete set null,
    updated_at timestamptz not null default now(),
    primary key (academic_year, work_month, teacher_id),
    constraint school_substitute_month_start check (extract(day from work_month) = 1)
);

create index if not exists school_substitute_hours_month
    on public.school_substitute_hours (academic_year, work_month);

alter table public.school_academic_years enable row level security;
alter table public.school_teacher_schedules enable row level security;
alter table public.school_substitute_hours enable row level security;

revoke all on public.school_academic_years from public, anon, authenticated;
revoke all on public.school_teacher_schedules from public, anon, authenticated;
revoke all on public.school_substitute_hours from public, anon, authenticated;
grant all on public.school_academic_years to service_role;
grant all on public.school_teacher_schedules to service_role;
grant all on public.school_substitute_hours to service_role;

-- Source: 20261201_external_login_credentials.sql
alter table public.teacher_profiles
    add column if not exists medle_id text,
    add column if not exists medle_pass text,
    add column if not exists esis_id text,
    add column if not exists esis_pass text;

comment on column public.teacher_profiles.medle_id is
    'Optional Medle login identifier.';
comment on column public.teacher_profiles.medle_pass is
    'Fernet-encrypted Medle login password; decrypt only in the authenticated teacher endpoint.';
comment on column public.teacher_profiles.esis_id is
    'Optional ESIS login identifier for Ikh Nuudel.';
comment on column public.teacher_profiles.esis_pass is
    'Fernet-encrypted ESIS login password; decrypt only in the authenticated teacher endpoint.';
-- Source: 20261201_external_login_credential_encryption.sql
alter table public.teacher_profiles
    add column if not exists shared_login_pass text,
    add column if not exists moes_id text,
    add column if not exists moes_pass text;

comment on column public.teacher_profiles.shared_login_pass is
    'Legacy Fernet-encrypted shared password; Gmail and Mozaik now use moes_id and moes_pass.';
comment on column public.teacher_profiles.moes_id is
    'Optional MOES login identifier; visible only to the authenticated teacher.';
comment on column public.teacher_profiles.moes_pass is
    'Fernet-encrypted MOES login password; decrypt only in the authenticated teacher endpoint.';

do $$
begin
    if exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'teacher_profiles'
          and column_name = 'lms_username'
    ) then
        execute $sql$
            update public.teacher_profiles
            set esis_id = nullif(btrim(lms_username), '')
            where nullif(btrim(esis_id), '') is null
              and nullif(btrim(lms_username), '') is not null
        $sql$;
    end if;
end
$$;

alter table public.teacher_profiles
    drop column if exists lms_username;

update public.teacher_profiles as profile
set esis_id = nullif(btrim(users.raw_user_meta_data ->> 'lms_username'), '')
from auth.users as users
where profile.user_id = users.id
  and nullif(btrim(profile.esis_id), '') is null
  and nullif(btrim(users.raw_user_meta_data ->> 'lms_username'), '') is not null;

update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'lms_username'
where raw_user_meta_data ? 'lms_username';

-- Source: 20261207_school_chat_groups.sql
ALTER TABLE public.school_chat_messages
    DROP CONSTRAINT IF EXISTS school_chat_messages_conversation_type_check;

ALTER TABLE public.school_chat_messages
    ADD CONSTRAINT school_chat_messages_conversation_type_check
    CHECK (conversation_type IN ('private', 'group', 'broadcast'));

ALTER TABLE public.school_chat_messages
    DROP CONSTRAINT IF EXISTS school_chat_private_recipient;

ALTER TABLE public.school_chat_messages
    ADD CONSTRAINT school_chat_private_recipient CHECK (
        (conversation_type = 'private' AND recipient_id IS NOT NULL AND cardinality(target_units) = 0)
        OR (conversation_type IN ('group', 'broadcast') AND recipient_id IS NULL)
    );

CREATE TABLE IF NOT EXISTS public.school_chat_groups (
    conversation_id text PRIMARY KEY,
    title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
    participant_ids text[] NOT NULL CHECK (cardinality(participant_ids) BETWEEN 3 AND 40),
    target_units text[] NOT NULL DEFAULT '{}',
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT school_chat_groups_conversation_id CHECK (conversation_id LIKE 'group:%'),
    CONSTRAINT school_chat_groups_target_units CHECK (
        target_units <@ array['БАЗАН', 'БУЗАН', 'НУЗАН']::text[]
    )
);

CREATE INDEX IF NOT EXISTS school_chat_groups_participants
    ON public.school_chat_groups USING gin (participant_ids);

ALTER TABLE public.school_chat_groups ENABLE ROW LEVEL SECURITY;

-- Source: 20261208_dashboard_cache_version.sql
CREATE TABLE IF NOT EXISTS public.dashboard_cache_version (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    version bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.dashboard_cache_version (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.dashboard_cache_version ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.dashboard_cache_version FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.dashboard_cache_version TO authenticated;

DROP POLICY IF EXISTS dashboard_cache_version_authenticated_read
    ON public.dashboard_cache_version;
CREATE POLICY dashboard_cache_version_authenticated_read
    ON public.dashboard_cache_version
    FOR SELECT
    TO authenticated
    USING (true);

CREATE OR REPLACE FUNCTION public.bump_dashboard_cache_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE public.dashboard_cache_version
    SET version = version + 1,
        updated_at = clock_timestamp()
    WHERE id = 1;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_dashboard_cache_version() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
    target_table record;
BEGIN
    FOR target_table IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename NOT IN (
              'dashboard_cache_version',
              'school_chat_reads',
              'school_chat_retention_state'
          )
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_trigger
            WHERE tgrelid = format('public.%I', target_table.tablename)::regclass
              AND tgname = 'bump_dashboard_cache_version_after_write'
              AND NOT tgisinternal
        ) THEN
            EXECUTE format(
                'CREATE TRIGGER bump_dashboard_cache_version_after_write
                 AFTER INSERT OR UPDATE OR DELETE ON public.%I
                 FOR EACH STATEMENT
                 EXECUTE FUNCTION public.bump_dashboard_cache_version()',
                target_table.tablename
            );
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'dashboard_cache_version'
    ) THEN
        ALTER PUBLICATION supabase_realtime
        ADD TABLE public.dashboard_cache_version;
    END IF;
END;
$$;

-- Source: 20261209_atomic_schedule_import.sql
CREATE OR REPLACE FUNCTION public.merge_school_teacher_schedule(
    p_academic_year text,
    p_term_id text,
    p_lessons jsonb,
    p_uploaded_by uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF p_lessons IS NULL OR jsonb_typeof(p_lessons) <> 'array' THEN
        RAISE EXCEPTION 'Schedule lessons must be a JSON array.';
    END IF;

    INSERT INTO public.school_teacher_schedules (
        academic_year,
        lessons,
        uploaded_by,
        updated_at
    )
    VALUES (
        p_academic_year,
        p_lessons,
        p_uploaded_by,
        clock_timestamp()
    )
    ON CONFLICT (academic_year) DO UPDATE
    SET
        lessons = CASE
            WHEN p_term_id IS NULL THEN EXCLUDED.lessons
            ELSE COALESCE(
                (
                    SELECT jsonb_agg(entry.lesson ORDER BY entry.ordinality)
                    FROM jsonb_array_elements(school_teacher_schedules.lessons)
                        WITH ORDINALITY AS entry(lesson, ordinality)
                    WHERE entry.lesson ->> 'term_id' IS NOT NULL
                      AND entry.lesson ->> 'term_id' IS DISTINCT FROM p_term_id
                ),
                '[]'::jsonb
            ) || EXCLUDED.lessons
        END,
        uploaded_by = EXCLUDED.uploaded_by,
        updated_at = EXCLUDED.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_school_teacher_schedule(text, text, jsonb, uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_school_teacher_schedule(text, text, jsonb, uuid)
    TO service_role;

-- Source: 20261210_atomic_teacher_class_replace.sql
CREATE OR REPLACE FUNCTION public.replace_teacher_teaching_classes(
    p_teacher_id uuid,
    p_classes jsonb,
    p_homerooms_only boolean,
    p_teacher_name text,
    p_teacher_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF p_classes IS NULL OR jsonb_typeof(p_classes) <> 'array' THEN
        RAISE EXCEPTION 'Teaching classes must be a JSON array.';
    END IF;

    INSERT INTO public.teacher_teaching_class_sets (teacher_id, updated_at)
    VALUES (p_teacher_id, clock_timestamp()::text)
    ON CONFLICT (teacher_id) DO NOTHING;

    PERFORM 1
    FROM public.teacher_teaching_class_sets
    WHERE teacher_id = p_teacher_id
    FOR UPDATE;

    IF p_homerooms_only THEN
        DELETE FROM public.teacher_teaching_classes
        WHERE teacher_id = p_teacher_id
          AND payload ->> 'homeroom' = 'true';
    ELSE
        DELETE FROM public.teacher_teaching_classes
        WHERE teacher_id = p_teacher_id;
    END IF;

    INSERT INTO public.teacher_teaching_classes (
        teacher_id,
        record_id,
        record_order,
        payload,
        teacher_name,
        teacher_email
    )
    SELECT
        p_teacher_id,
        COALESCE(
            NULLIF(class.payload ->> 'id', ''),
            md5(p_teacher_id::text || class.payload::text || class.ordinality::text)
        ),
        (class.ordinality - 1)::integer,
        class.payload,
        COALESCE(p_teacher_name, ''),
        COALESCE(p_teacher_email, '')
    FROM jsonb_array_elements(p_classes)
        WITH ORDINALITY AS class(payload, ordinality)
    ON CONFLICT (teacher_id, record_id) DO UPDATE
    SET
        record_order = EXCLUDED.record_order,
        payload = EXCLUDED.payload,
        teacher_name = EXCLUDED.teacher_name,
        teacher_email = EXCLUDED.teacher_email;

    UPDATE public.teacher_teaching_class_sets
    SET updated_at = clock_timestamp()::text
    WHERE teacher_id = p_teacher_id;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_teacher_teaching_classes(uuid, jsonb, boolean, text, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_teacher_teaching_classes(uuid, jsonb, boolean, text, text)
    TO service_role;

CREATE OR REPLACE FUNCTION public.remove_school_schedule_terms(
    p_academic_year text,
    p_term_ids text[],
    p_uploaded_by uuid
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    UPDATE public.school_teacher_schedules AS schedule
    SET
        lessons = COALESCE(
            (
                SELECT jsonb_agg(entry.lesson ORDER BY entry.ordinality)
                FROM jsonb_array_elements(schedule.lessons)
                    WITH ORDINALITY AS entry(lesson, ordinality)
                WHERE entry.lesson ->> 'term_id' IS NULL
                   OR NOT (entry.lesson ->> 'term_id' = ANY(p_term_ids))
            ),
            '[]'::jsonb
        ),
        uploaded_by = p_uploaded_by,
        updated_at = clock_timestamp()
    WHERE schedule.academic_year = p_academic_year;
$$;

REVOKE ALL ON FUNCTION public.remove_school_schedule_terms(text, text[], uuid)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_school_schedule_terms(text, text[], uuid)
    TO service_role;
