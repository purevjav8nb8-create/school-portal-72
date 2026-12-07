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