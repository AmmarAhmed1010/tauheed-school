# Tauheed School end-to-end QA

## Scope and environment

The Android release build was exercised on three emulators using a separate QA application ID and an isolated local Next.js server. The server used a local Supabase protocol adapter and an in-memory PostgreSQL database with the repository migrations applied. Test records and accounts were confined to that database. Production was checked with read-only requests using the existing school accounts.

## Results

| Area | Result |
| --- | --- |
| Android navigation | 32 role-specific screens passed across Teacher, Parent, School Admin and IT |
| Desktop browser | 46 checks passed across sign-in, navigation, attendance and student search |
| API integration | 17 checks covering authentication, role scope, shared records, mutations, conflict handling, account administration, partial payments and reversal, parent record linking, report publication, notice targeting and push device registration |
| Cross-device sync | A teacher attendance change appeared automatically on the parent and admin emulators. A parent leave request reached admin approval and the updated status appeared on the parent emulator |
| Local checks | Root type checks, domain checks and lint passed. Mobile type checks, lint and domain checks passed |
| Android release package | Rebuilt with the accessibility fix. Verified the existing signing certificate, application ID, ARM64 and x86_64 support, and production API origin |
| Production read-only | All three school accounts signed in and loaded their shared workspace. Staff bootstrap queries succeeded |

## Issues found

- Saving a student report crashed Android because an unsupported accessibility role was used. The source now uses a live region, a regression check was added, and saving was retested successfully on Android.
- The legacy workspace endpoint accepted unrestricted IT edits to request details and student records. Local server validation now limits IT edits to permitted fields, decisions and attendance. Regression tests cover forged changes and valid IT operations.
- The hosted production API returned HTTP 400 with “Choose a valid record query” for the new student-report query. The updated local API passed report tests. The hosted deployment still needs the corresponding server changes and database migrations verified before report functionality can be considered live.

## Limits

The screen sweep verifies navigation and visible headings. Mutating workflows were additionally exercised through the API and selected Android and desktop interactions. Physical Android devices, iOS, real printers and external share destinations were not tested. The production database was not modified during QA. No production deployment was performed.

The three existing emulators use a different signing certificate from the release APK. A copy of the same compiled bundle was signed with their existing debug certificate for installation with data preserved. The release artifact retains the school signing certificate.

## Reproduce

Install the root and mobile dependencies and use the repository Node version. In separate PowerShell terminals from the repository root run

```powershell
node mobile/qa/local-supabase.cjs
./mobile/qa/start-local.ps1
```

Then run the API and desktop suites against the isolated server

```powershell
node mobile/qa/api-e2e.cjs
node mobile/qa/desktop-e2e.cjs
```

Restart the local adapter between suites and before repeating a suite to reset its fixtures. The desktop suite uses Chrome and accepts `QA_CHROME` for its executable path. The Android suite requires the separate QA APK, emulator ports 5554, 5556 and 5558, and an ADB reverse mapping for port 3102. The QA build configuration and Android plugin are in this directory. After signing in with the local role accounts, run

```powershell
node mobile/qa/android-e2e.cjs 5554 teacher
node mobile/qa/android-e2e.cjs 5556 parent
node mobile/qa/android-e2e.cjs 5558 admin
```

The local accounts use `teacher@qa.invalid`, `parent@qa.invalid`, `management@qa.invalid` and `it@qa.invalid` with the adapter’s test password. The Android driver accepts `QA_ADB` for the ADB executable path. The production smoke script is read-only and requires the existing ignored school account environment file.
