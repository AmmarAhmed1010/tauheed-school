# Tauheed School mobile

This standalone React Native / Expo app bundles its screens and assets. It connects to the authenticated school API for sign-in, records and changes. School records require internet access. Refresh tokens are stored in SecureStore.

## Develop

Use the Node version in the root `.nvmrc`. From `mobile/` run

```powershell
npm ci
npm run check
npx expo start
```

The app defaults to the hosted API. To use another deployment, copy `.env.example` to `.env.local` and set its public API origin. Do not put server keys in the mobile environment.

Signed-in apps refresh records every 15 seconds while in the foreground and when returning to the app. Saves use the school API and require a refresh after a revision conflict.

Student ID cards appear after admission and are available from student details.
Cards can be printed or saved as PDF. The QR code contains a versioned student ID
reference only. Scanning it does not grant access to school records.

## Roles

School Admin manages school operations and records. IT has access to its assigned operational sections. Teachers see their assigned classes and students, attendance, homework, exams, results, requests and notices. Parents see records for explicitly linked children and can submit leave requests. An unlinked parent sees an empty child view until an administrator links a student.

## Builds

Use `npx eas-cli@28.5.0 build --platform android --profile production` for a signed production Android App Bundle. Configure the Expo project and owned Android signing credentials first. The `preview` profile creates an internal APK.

For a local test APK, install the Android SDK and JDK, set `JAVA_HOME` and `ANDROID_HOME`, then run `./scripts/build-android-preview.ps1`. The script builds in a short temporary path and produces a debug-signed APK. Configure release signing and test supported physical device architectures before distribution.

For a locally signed release APK, run `./scripts/build-android-release.ps1`
with the same SDK settings. It uses the existing private
`android/tauheed-release.p12` and `.env.android-signing` from the repository
root. The output is `artifacts/Tauheed-School-Mobile.apk` and includes ARM64 and
x86_64. Keep the key and password backed up privately for future updates.

The local single-school x86_64 APK in `dist/` is debug-signed for Android emulators. Production web/API changes must be released for all updated server behavior to take effect.
