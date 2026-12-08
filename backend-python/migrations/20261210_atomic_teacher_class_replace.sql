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
