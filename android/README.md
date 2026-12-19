# Tauheed School Android

The Android app opens https://tauheed-school.vercel.app in a restricted WebView. It uses the live website's login and data. An internet connection is required.

## Build

Install JDK 17 or newer, Android SDK platform 35, Android build tools, and Gradle 8.9. Set ANDROID_HOME to the SDK directory.

For a debug APK, run `gradle -p android :app:assembleDebug` from the repository root.

For a signed release, keep `android/tauheed-release.p12` and its password in `.env.android-signing` private. Run `./scripts/build-android-release.ps1` from PowerShell. The script writes `artifacts/Tauheed-School.apk`.

Back up the signing key and password securely. Android updates must use the same signing key. Neither file belongs in source control.
