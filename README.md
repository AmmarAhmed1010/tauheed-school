# Tauheed School

School management for one school, Tauheed School. The web app, standalone mobile app and desktop wrapper share the school API and Supabase database.

## Access

School Admin, IT, Teacher and Parent accounts sign in with an email and password. Students are school records without logins. School Admin creates accounts in Account settings. Create a teacher record before linking its account. Parent accounts can be created before a child is admitted, then linked to active student records in Account settings.

Passwords must contain 12–128 characters. Give each account its own strong initial password and ask the recipient to change it after sign-in. Never commit credentials. The locally provisioned account credentials are in the ignored `.env.school-accounts` file.

The internal school reference is retained for database relationships. The application uses one school and has no campus selection.

## Run locally

Install the Node version in `.nvmrc`, then run

```powershell
npm ci
npm run dev
```

For a direct Supabase connection, copy `.env.example` to `.env.local` and set the three Supabase variables. Keep `SUPABASE_SERVICE_ROLE_KEY` on the server. Partial configuration fails closed.

Local development can explicitly relay to the live API by setting `SCHOOL_API_ORIGIN=https://tauheed-school.vercel.app` without Supabase credentials. This permits live writes. Use a separate Supabase project for development whenever possible.

## Mobile and desktop

The standalone React Native app is documented in [mobile/README.md](mobile/README.md). The [desktop wrapper](desktop/README.md) opens the hosted website. Both require internet for school records.

## Deployment

Follow the [Supabase cutover guide](supabase/README.md) and [release guide](docs/ci-cd.md). Apply migrations through `202612200007_scan_payments_print.sql` before releasing the web/API. Verify the deployment's Supabase target and take a fresh backup first. See the [scan and print guide](docs/scan-and-print.md).

The current source removes demonstration sign-in and campus selection. The hosted website may still run the previous version until the release is promoted. Existing historical Auth identities and snapshots are retained for review. Coordinate database and application rollback before release.

## Checks

```powershell
npm run lint
npm run check
npm run check:master
npm run check:records
npm run check:reports
node --test scripts/ci/*.test.mjs
npm run build
```

See [docs/on-demand-records.md](docs/on-demand-records.md) for record queries and release ordering. The hosted site is https://tauheed-school.vercel.app.
