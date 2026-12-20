# Tauheed School mobile

This is the standalone React Native / Expo app. Its screens, assets and JavaScript
are bundled into the installed app. It does not open the Vercel website.

## Repository layout

| Directory | Purpose |
| --- | --- |
| `../app`, `../components`, `../lib` | Existing Next.js web app and school API |
| `../android` | Previous Android WebView app, retained separately |
| `src/app` | Expo Router screens |
| `src/features/workspace` | Role-specific workspace, records and forms |
| `src/services` | Authenticated school API client |
| `src/state` | Session and workspace state |
| `src/data` | Fictional offline demo and SQLite persistence |
| `src/types`, `src/ui` | Mobile types and visual components |

The mobile project has its own package lock and TypeScript configuration.
Run commands from `mobile/` to avoid changing web dependencies.
Generated native projects and build outputs are ignored.

## Develop

Use Node 22.18 or newer. Run `npm ci`, then `npm run check`.
Run `npx expo start` for development. Native modules require a compatible
Expo Go version or a development build made with `npx expo run:android`.
The app defaults to the hosted API. To point at another deployment, copy
`.env.example` to `.env.local` and change the HTTPS origin. For a local
Android emulator, use `http://10.0.2.2:3100` with the web server on port 3100
and configure Android cleartext access for development if needed.

## Standalone APK

For a cloud preview build, run `npx eas-cli@latest build --platform android --profile preview`.
This requires an Expo account and project setup. Set the public API origin in
the build environment if overriding the default. For a local build with the
Android SDK and JDK installed, run `npx expo prebuild --platform android`, then
`android/gradlew.bat -p android :app:assembleRelease` on Windows.
The generated local release uses the debug signing key for testing. Configure
an owned release signing key or Expo credentials before distributing production
updates. The app ID is `app.tauheed.school.mobile`, so it can coexist with the
old WebView APK.

On Windows, long paths can break native compilation. Use
`./scripts/build-android-preview.ps1` from `mobile/` to build from a short
temporary path. Set `JAVA_HOME` and `ANDROID_HOME` first. The script leaves
the temporary directory in place. Supply `-BuildDirectory` to choose a new
short path. The repository preview APK is debug-signed for testing.

## Online and offline

Choose **Explore offline demo** to use fictional records stored in SQLite.
Each role has its own demo data. Demo edits remain on the device and never
sync to the school. Real accounts sign in through
`/api/school/mobile-session`; the server verifies Supabase identity and role
mapping. Records use the existing role-filtered `/api/school/data` endpoint.
Refresh tokens are kept in SecureStore. Live records are held in memory and
live sign-in, refresh and saves require internet. Conflicting saves require
refreshing the records before retrying.

## Role navigation

The workspace tabs follow the root `REQUIREMENTS.md`. School Admin has Fees,
Calendar, Teacher, Student, Classes, Attendance, Approval Center and Notification.
IT has Teacher, Student, Attendance and Approval Center. Teachers have their
assigned classes and students, attendance, homework, exams, published result
cards, leave, calendar, notifications and profile. Parents select a linked child
to view overview, attendance, homework, timetable, published results, fees,
leave and notifications.

Teachers can enter exam marks or import a CSV with columns `roll,score,feedback`
or `studentId,score,feedback`. Rows are checked before saving. Results can be
published after every active student has a valid mark. Result cards and fee
vouchers support native printing and PDF saving or sharing.

The print, sharing and file-system modules require a new native build. The
existing repository preview APK predates these changes. Deploy the updated
school API for teachers to receive assigned students' guardian contact details.

Deploy the updated Next.js API before testing live mobile sign-in against the
hosted site. Keep Supabase service-role keys on the server. No server secrets
belong in the mobile bundle. The offline demo works without that deployment.
