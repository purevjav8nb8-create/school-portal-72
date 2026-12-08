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
