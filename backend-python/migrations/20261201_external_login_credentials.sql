alter table public.teacher_profiles
    add column if not exists moes_id text,
    add column if not exists moes_pass text,
    add column if not exists medle_id text,
    add column if not exists medle_pass text,
    add column if not exists esis_id text,
    add column if not exists esis_pass text;

comment on column public.teacher_profiles.moes_id is
    'Optional MOES login identifier; the browser extension currently uses its local vault.';
comment on column public.teacher_profiles.moes_pass is
    'Reserved only; do not store real passwords. The browser extension uses its encrypted local vault.';
comment on column public.teacher_profiles.medle_id is
    'Optional Medle login identifier; the browser extension currently uses its local vault.';
comment on column public.teacher_profiles.medle_pass is
    'Reserved only; do not store real passwords. The browser extension uses its encrypted local vault.';
comment on column public.teacher_profiles.esis_id is
    'Optional ESIS login identifier; the browser extension currently uses its local vault.';
comment on column public.teacher_profiles.esis_pass is
    'Reserved only; do not store real passwords. The browser extension uses its encrypted local vault.';
