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
