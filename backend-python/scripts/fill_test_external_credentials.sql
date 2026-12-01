-- TEST ONLY. Run only on a database where all teacher_profiles rows are test accounts.
-- These shared credentials are not safe for production use.
begin;

with alphabet(source, target) as (
    values
        ('а', 'a'), ('б', 'b'), ('в', 'v'), ('г', 'g'), ('д', 'd'),
        ('е', 'e'), ('ё', 'yo'), ('ж', 'j'), ('з', 'z'), ('и', 'i'),
        ('й', 'y'), ('к', 'k'), ('л', 'l'), ('м', 'm'), ('н', 'n'),
        ('о', 'o'), ('ө', 'oe'), ('п', 'p'), ('р', 'r'), ('с', 's'),
        ('т', 't'), ('у', 'u'), ('ү', 'ue'), ('ф', 'f'), ('х', 'kh'),
        ('ц', 'ts'), ('ч', 'ch'), ('ш', 'sh'), ('щ', 'shch'), ('ъ', ''),
        ('ы', 'y'), ('ь', ''), ('э', 'e'), ('ю', 'yu'), ('я', 'ya')
),
name_characters as (
    select
        profiles.user_id,
        'first' as name_part,
        characters.position,
        coalesce(alphabet.target, substr(lower(trim(profiles.first_name)), characters.position, 1)) as latin_character
    from public.teacher_profiles as profiles
    cross join lateral generate_series(1, char_length(trim(profiles.first_name))) as characters(position)
    left join alphabet
        on alphabet.source = substr(lower(trim(profiles.first_name)), characters.position, 1)
    where profiles.role = 'teacher'

    union all

    select
        profiles.user_id,
        'last' as name_part,
        characters.position,
        coalesce(alphabet.target, substr(lower(trim(profiles.last_name)), characters.position, 1)) as latin_character
    from public.teacher_profiles as profiles
    cross join lateral generate_series(1, char_length(trim(profiles.last_name))) as characters(position)
    left join alphabet
        on alphabet.source = substr(lower(trim(profiles.last_name)), characters.position, 1)
    where profiles.role = 'teacher'
),
latin_names as (
    select
        user_id,
        regexp_replace(
            string_agg(latin_character, '' order by position) filter (where name_part = 'first'),
            '[^a-z0-9]+', '', 'g'
        ) as first_name,
        regexp_replace(
            string_agg(latin_character, '' order by position) filter (where name_part = 'last'),
            '[^a-z0-9]+', '', 'g'
        ) as last_name
    from name_characters
    group by user_id
)
update public.teacher_profiles as profiles
set
    moes_id = latin_names.first_name || '.' || latin_names.last_name,
    moes_pass = '123456',
    medle_id = latin_names.first_name || '.' || latin_names.last_name,
    medle_pass = '123456',
    esis_id = latin_names.first_name || '.' || latin_names.last_name,
    esis_pass = '123456'
from latin_names
where profiles.user_id = latin_names.user_id
  and profiles.role = 'teacher'
  and latin_names.first_name <> ''
  and latin_names.last_name <> '';

commit;
