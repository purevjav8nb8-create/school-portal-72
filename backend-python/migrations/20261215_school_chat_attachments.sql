ALTER TABLE public.school_chat_messages
    ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.school_chat_messages
    DROP CONSTRAINT IF EXISTS school_chat_message_attachments_valid;

ALTER TABLE public.school_chat_messages
    ADD CONSTRAINT school_chat_message_attachments_valid
    CHECK (
        CASE
            WHEN jsonb_typeof(attachments) = 'array'
            THEN jsonb_array_length(attachments) <= 10
            ELSE false
        END
    );
