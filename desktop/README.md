# Tauheed School desktop

This Tauri 2 app opens **https://tauheed-school.vercel.app** in a desktop window.
It reuses the website's screens, cookie-based login, school API and Supabase
database. Website updates appear without rebuilding the wrapper. Internet is
required; no local Next.js server or database is needed.

## Run and build on Windows

Install Node.js, the stable Rust MSVC toolchain, Visual Studio C++ Build Tools
with the Windows SDK, and Microsoft Edge WebView2 Runtime.

From this `desktop/` directory:

```powershell
npm ci
npm run dev
npm run build
```

The npm scripts also find Rust in the default `~/.cargo/bin` location when it
isn't on PATH. The website itself is not built or served by these commands.

The per-user installer is generated at
`src-tauri/target/release/bundle/nsis/Tauheed School_1.0.0_x64-setup.exe`.
The standalone executable is `src-tauri/target/release/tauheed-school-desktop.exe`.
The installer downloads WebView2 if it is missing. The demo build is unsigned.

The initial demo build is also available in the repository's `artifacts/` folder:
`Tauheed-School-Desktop-Setup.exe` (installer) and `Tauheed-School-Desktop.exe`
(run directly on a Windows PC with WebView2 installed).

## Desktop behavior

- Login sessions use WebView2's persistent app profile, separate from your browser.
- The School menu provides Home, Reload / retry connection, Print and Exit.
- PDF/Excel/CSV exports use WebView2's normal download handling; file inputs
  use the native file picker. Ctrl+P opens WebView2 print preview; use the
  website's printable record/report views for print layouts.
- Main-window navigation stays on the school HTTPS origin. New popup windows
  are disabled. Remote content is not granted native Tauri command permissions.
- For an unavailable connection, restore internet and choose School > Reload.

Use the website's role-demo accounts for fictional demo data. Demo users share
their demo workspace; real school accounts still affect the live database.

The icon is generated from the existing `mobile/assets/tauheed-icon.png`:

```powershell
npm run tauri -- icon ../mobile/assets/tauheed-icon.png --output src-tauri/icons
```
