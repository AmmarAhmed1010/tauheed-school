# Tauheed School

The Next.js website and Android app use Supabase Auth and Postgres through the school API. The Android app opens the live Vercel website and requires internet access.

The primary site is https://tauheed-school.vercel.app. The secondary
https://school-demo-olive.vercel.app deployment uses the primary site's
authenticated API when SCHOOL_API_ORIGIN is set to the primary URL.

The main school workspace starts empty and stores changes in Supabase.
The original sample dataset was archived as
handover-backup-20261219-r2 in school_state. Role demos use a separate state.

The initial client administrator credentials are in the local, ignored
.env.client-admin file. Sign in and open Account settings to create school
accounts, change your password, or revoke access. Create an administrator
with the client's real email, verify that login, then revoke the placeholder
administrator. Use Manage campuses to add the first campus before adding
teachers, classes and students.

## Role demo accounts

The following accounts use the shared demo password **demo1234**.

| Role | Email |
| --- | --- |
| Management | management.roles-demo@tauheed-school.example |
| Principal | principal.roles-demo@tauheed-school.example |
| IT | it.roles-demo@tauheed-school.example |
| Teacher | teacher.roles-demo@tauheed-school.example |
| Student | student.roles-demo@tauheed-school.example |

These accounts use a separate fictional Supabase state. Changes made by
demo users are shared with other demo users. They cannot access the main
school state. Shared credentials are unsuitable for real school accounts.

## Sign in as a teacher or student

1. In the Management workspace, add the teacher or student with their school login email. For an existing record, open it and save the school login email.
2. In the Supabase dashboard, open Authentication → Users and create a user with the same email and a password. Confirm the email using the dashboard option or the confirmation email.
3. Sign in at https://tauheed-school.vercel.app or in the Android app. The first sign-in links the confirmed email to the unique active school record. The app selects the role from that record.

Duplicate emails and inactive records cannot be linked automatically. An already linked account stays linked to its original record when a contact email changes. Manage the Auth user and its school_accounts mapping in Supabase when transferring access.

Management, Principal and IT accounts require an explicit school_accounts entry for the Auth user ID. These privileged roles are never assigned by matching an email.

## Run locally

Install dependencies with npm install, then run npm run dev. Open the localhost address printed by Next.js.

Without direct Supabase credentials, localhost uses the authenticated API on the live Vercel site. Changes made locally affect the live school database. The development relay is limited to localhost and is disabled in production.

For a direct connection, copy .env.example to .env.local and set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and the server-only SUPABASE_SERVICE_ROLE_KEY. Keep the server key private. Partial configuration fails closed.

## Deployment

Set the same three environment variables in Vercel and apply the SQL migration in supabase/migrations. SCHOOL_SEED_DEMO=true seeds fictional records only when the database has no school state. Leave it unset for an empty installation.

School records are stored in a revision-checked JSON row in Postgres. Concurrent edits can require a reload. Review authorization, auditing, backups and retention before using real student data. Rotate any credentials exposed during setup.

## Checks

Run npm run check for workflow, server and identity checks. Build with npm run build. Run node scripts/check-live-school.mjs for a read-only live check using the local client administrator credentials. Add --secondary or --local to check the other deployment. Add --write-probe to create and remove a temporary draft notice.

## Android

The signed APK is in artifacts/Tauheed-School.apk. Android build and signing instructions are in android/README.md. Keep the signing key and password private and backed up.
