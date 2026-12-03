# Supabase database setup

The individual SQL migrations have been consolidated into [`school_portal_setup.sql`](./school_portal_setup.sql). It contains all database setup steps in their original dependency order, including data backfills from legacy Auth metadata.

## Learning objectives and multiple plans

For an existing project, run [`20261203_curriculum_alignment.sql`](./20261203_curriculum_alignment.sql) in the Supabase SQL Editor before deploying this feature. It preserves current plan payloads while changing storage to allow multiple plans per teacher, and creates the grade/subject learning-objective table. New projects get these changes from `school_portal_setup.sql`.

The existing keyword-overlap alignment check is disabled by default. Set the backend-only `CURRICULUM_ALIGNMENT_ENABLED=true` to re-enable it for testing; it is not an AI or pedagogical evaluation. When disabled, plans and objective workbooks can still be submitted and managed, and plan review shows that alignment checking is temporarily disabled.

## Existing Supabase project

Do not run the whole setup file if this project has already had the earlier migrations applied. The legacy data-migration sections can remove old metadata after copying it to the new tables.

For the current project, where `teacher_profiles` already has `esis_id`, `esis_pass`, `medle_id`, and `medle_pass`:

1. In Supabase Dashboard, select the same project used by the Render backend's `SUPABASE_URL`.
2. Open **SQL Editor** → **New query**.
3. Open `school_portal_setup.sql`, find the section starting with `-- Source: 20261201_external_login_credential_encryption.sql`, and run that section through the end of the file. It adds the legacy `shared_login_pass` column and `moes_id`/`moes_pass`, migrates a non-empty legacy `lms_username` into `esis_id` when `esis_id` is blank, and then removes the obsolete `lms_username` column and Auth metadata. Gmail and Mozaik now use the MOES credentials, not `shared_login_pass`.
4. Verify the seven columns:

   ```sql
   select column_name, data_type
   from information_schema.columns
   where table_schema = 'public'
     and table_name = 'teacher_profiles'
     and column_name in ('esis_id', 'esis_pass', 'medle_id', 'medle_pass', 'shared_login_pass', 'moes_id', 'moes_pass')
   order by column_name;
   ```

   The result should contain all seven columns. If any of the first four is missing, run both external-credential sections in `school_portal_setup.sql`, starting with `-- Source: 20261201_external_login_credentials.sql`.

## New Supabase project

Back up the project first if it contains data. In **SQL Editor** → **New query**, paste and run the entire `school_portal_setup.sql` file once. It creates the tables and service-role-only RPCs and moves supported legacy Auth metadata into the new tables. Run it before deploying the matching backend.

## Encryption key and deployment

Before creating or importing teacher external-login passwords, set `EXTERNAL_CREDENTIALS_ENCRYPTION_KEY` as a backend-only secret in Render. Generate a Fernet key locally:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Paste the generated output as the value of `EXTERNAL_CREDENTIALS_ENCRYPTION_KEY` in the Render backend service's **Environment** settings, then save and deploy/restart the backend. This is not the Supabase `SUPABASE_SERVICE_ROLE_KEY`; do not put either key in SQL, Vercel, or source control. Keep the Fernet key stable: losing or changing it without re-encrypting existing credentials makes saved ciphertext unrecoverable.

External passwords previously kept in browser-extension storage or entered directly into the database are not migrated or encrypted automatically; re-enter them through the teacher creation form/import. External passwords are only returned to the authenticated teacher, never in the admin teacher list or its Excel export.

For teacher invitations, configure the Supabase Auth Site URL and allowed redirect URLs to return to the portal. The API does not return generated passwords.

The Render Free service can sleep, so its midnight scheduler is not guaranteed to run on time. Attendance listing fills missing records when the service wakes; use an always-on plan or an external scheduled job if exact midnight execution is required.
