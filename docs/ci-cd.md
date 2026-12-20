# CI/CD operations

## Pipeline

GitHub Actions runs on pull requests to `main`, pushes to `main`, weekly,
and on demand. The **Quality gate** requires all four jobs to pass.

| Job | Checks |
| --- | --- |
| Web | ESLint, TypeScript, school workflow tests, isolated PostgreSQL migration tests, release helper tests and the Next.js production build |
| Mobile | TypeScript, ESLint, domain tests and an Android JavaScript export |
| Dependencies | npm audits for both lockfiles, failing on high or critical findings |
| Security | Full Git history secret scan and GitHub Actions validation |

Dependabot opens weekly dependency and Actions updates. Review and merge these
through the same quality gate. Moderate audit findings remain visible in the
audit output and should be reviewed regularly.

Web releases stage both production builds with their Vercel production
settings. The pipeline verifies each project and commit, checks the staged
health and unauthenticated session endpoints, then promotes the builds in order.
It checks both public domains after promotion. A newer `main` commit prevents
an older release from being promoted. Releases are serialized with rollbacks.
The two Vercel promotions are sequential and can partially succeed.

Android builds use EAS. Preview builds produce an internal APK and production
builds produce a signed AAB. Store submission remains a separate release
operation. The workflow can build on demand or automatically after a successful
main-branch run when enabled.

## One-time activation

1. Protect `main` in GitHub. Require pull requests, review, and the **Quality
   gate** check. Block force pushes and direct changes where the repository
   plan permits. Limit who can change workflows and repository settings.
2. Create GitHub environments named `production`, `mobile-preview`, and
   `mobile-production`. Restrict deployments to `main`. Require reviewers for
   production environments where available. Private repository protection
   features depend on the GitHub plan.
3. Set these repository variables in GitHub Actions settings.

   | Variable | Current project value |
   | --- | --- |
   | `VERCEL_ORG_ID` | `team_ETnd4RgAEMSmd2mWa00LRa0R` |
   | `VERCEL_PRIMARY_PROJECT_ID` | `prj_3rcEXU5iKJQouCB2ht6ve2AHzmx0` |
   | `VERCEL_SECONDARY_PROJECT_ID` | `prj_WuJXF18gsB0J4psZIToA63kVilLZ` |

   Verify these values against the Vercel project settings before activation.
4. In the `production` environment, add `VERCEL_TOKEN` as an environment
   secret with access to both projects. If staging URLs require Vercel
   protection bypass, add `VERCEL_PRIMARY_BYPASS_SECRET` and
   `VERCEL_SECONDARY_BYPASS_SECRET` as environment secrets. Configure them
   directly in GitHub and Vercel. Keep tokens out of the repository.
5. Set both Vercel projects to Node.js 24.x and confirm the production
   domains, build settings and environment variables. The primary requires
   the Supabase settings described in the root README. The secondary uses
   `SCHOOL_API_ORIGIN=https://tauheed-school.vercel.app` when it relays to the
   primary. Ensure the Vercel deployment policy permits CLI deployments.
6. Before enabling the release workflow, disable automatic Git deployments
   for both Vercel projects, for example by disconnecting their Git
   integrations after verifying the impact on previews. Otherwise Git pushes
   can reach production independently of the quality gate. Existing domains
   and deployments should remain configured. Confirm the settings in Vercel.
7. In `mobile/`, run `npx eas-cli@28.5.0 init` to link the Expo project if it
   is not already linked. Commit the resulting project configuration. Configure
   Android signing credentials with EAS and complete an initial build as
   described in the [Expo CI guide](https://docs.expo.dev/build/building-on-ci/).
   Add an `EXPO_TOKEN` secret to each mobile environment that will build.
8. After verifying the settings, set `ENABLE_WEB_RELEASE=true` to release on
   successful pushes to main. Set `ENABLE_ANDROID_RELEASE=true` to build a
   production Android app on every successful push. Both flags default to off.

After the first CI run, select **CI and release → Run workflow** on `main` to
request a web release or Android preview/production build. All requests run the
quality gate first. Explicit manual release requests work independently of the
automatic release flags and remain subject to environment protection.

## Recovery

Open **Roll back web production** in GitHub Actions, select `main`, choose the
project, and supply a previously successful production deployment ID from
Vercel. The workflow checks the project and deployment before requesting the
rollback. Verify the public domain and school sign-in after it completes.
The workflow requires a deployment marked `PROMOTED`. For older records
without that field, use the Vercel dashboard. Vercel plan limits may restrict
which deployment can be restored.

If one promotion succeeds and the other fails, inspect both Vercel projects.
Roll back the affected project or rerun the latest approved release after
diagnosing the failure. A failed post-promotion check leaves the deployment in
place for operator review. Review Vercel function logs and set up alerting in
the hosting platform for runtime errors.

## Database changes

CI tests migrations in an isolated database. Production migrations require
the reviewed [Supabase cutover procedure](../supabase/README.md), backups and
compatibility checks. Apply compatible schema changes before releasing the
application. Coordinate any rollback with the database state. A code rollback
does not reverse database writes or migrations.

## Local checks

Use the Node version in `.nvmrc`. From the repository root run
`npm ci`, `npm run lint`, `npm run check`, `npm run check:master`,
`node --test scripts/ci/*.test.mjs`, and `npm run build`. In `mobile/`, run
`npm ci` and `npm run check`. Workflow validation uses
[actionlint](https://github.com/rhysd/actionlint) and secret scanning uses
[Gitleaks](https://github.com/gitleaks/gitleaks).
