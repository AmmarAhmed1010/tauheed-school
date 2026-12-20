# Tauheed School

CI/CD setup, release controls and recovery are documented in
[docs/ci-cd.md](docs/ci-cd.md).

## Windows desktop app

The [Tauri desktop wrapper](desktop/README.md) opens the hosted website with its
existing login, API and database. It requires internet and does not need the
website running locally. Run `npm ci` and `npm run dev` from `desktop/`; use
`npm run build` there to create the Windows installer.

## Mobile app

The standalone React Native app lives in [mobile/](mobile/README.md), with
independent dependencies and build configuration. The older WebView project
remains in `android/`. See the mobile README for offline demo and APK builds.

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

## Roles and family access

The four roles are School Admin (stored as Management), IT, Teacher and Parent.
School Admin combines the former Management and Principal workspaces. Students
remain school records and have no login.

In Account settings, a School Admin can create a Parent account and select
one or more active students. Use Edit children to change the links later.
Parents can switch between linked children to view attendance, homework,
timetables, published results, fees, books and notices, and submit leave requests.
The server filters records by the account's linked student IDs.

Apply `supabase/migrations/202612200001_parent_roles.sql` before deploying
this version. It converts Principal mappings to Management and removes Student
school-access mappings. Auth identities are retained for review. Create parent
accounts and link their children explicitly after migration.

## Role demo accounts

The following accounts use the shared demo password **demo1234**.

| Role | Email |
| --- | --- |
| School Admin | management.roles-demo@tauheed-school.example |
| IT | it.roles-demo@tauheed-school.example |
| Teacher | teacher.roles-demo@tauheed-school.example |
| Parent | parent.roles-demo@tauheed-school.example |

These accounts use a separate fictional Supabase state. Changes made by
demo users are shared with other demo users. They cannot access the main
school state. Shared credentials are unsuitable for real school accounts.

The updated Parent demo links two fictional children. Provision the new
accounts with the updated provisioning script in the configured environment.

## Teacher sign-in

Create a teacher record with a unique email. School Admin can create its
linked account in Account settings. Alternatively, create and confirm a
Supabase Auth user with the same email. The first sign-in links the active
teacher record. Parent, School Admin and IT accounts require explicit mappings
created through Account settings.

## Run locally

Fees, Students, Attendance and Classes now load records on demand, with searches
starting at one character. Apply `supabase/migrations/202612200004_on_demand_records.sql`
before deploying this API version. See [the records guide](docs/on-demand-records.md)
for query behavior, release order and an isolated local UI preview.

Install dependencies with npm install, then run npm run dev. Open the localhost address printed by Next.js.

Without direct Supabase credentials, localhost uses the authenticated API on the live Vercel site. Changes made locally affect the live school database. The development relay is limited to localhost and is disabled in production.

For a direct connection, copy .env.example to .env.local and set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and the server-only SUPABASE_SERVICE_ROLE_KEY. Keep the server key private. Partial configuration fails closed.

## Deployment

Set the same three environment variables in Vercel. Follow [the Supabase cutover guide](supabase/README.md) to migrate and verify the relational backend before deploying this version.

School records are stored in related Postgres tables. Workspace revisions prevent concurrent edits from overwriting one another. Review authorization, auditing, backups and retention before using real student data. Rotate any credentials exposed during setup.

## Checks

Run npm run check for workflow, server and identity checks. Build with npm run build. Run node scripts/check-live-school.mjs for a read-only live check using the local client administrator credentials. Add --secondary or --local to check the other deployment. Add --write-probe to create and remove a temporary draft notice.

## Android

The signed APK is in artifacts/Tauheed-School.apk. Android build and signing instructions are in android/README.md. Keep the signing key and password private and backed up.
