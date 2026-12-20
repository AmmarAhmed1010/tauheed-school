# Tauheed School desktop

This Tauri 2 app opens https://tauheed-school.vercel.app in a Windows desktop window. It uses the hosted website, cookie-based login, school API and Supabase database. Internet is required.

## Run and build on Windows

Install Node.js, the stable Rust MSVC toolchain, Visual Studio C++ Build Tools with the Windows SDK, and Microsoft Edge WebView2 Runtime. From `desktop/` run

```powershell
npm ci
npm run dev
npm run build
```

The npm scripts also look for Rust in `~/.cargo/bin`. The installer is generated under `src-tauri/target/release/bundle/nsis/`. The executable is under `src-tauri/target/release/`. Configure Windows code signing before distributing an installer.

## Desktop behavior

- Login sessions use a persistent WebView2 app profile separate from the browser.
- The School menu provides Home, Reload, Print and Exit.
- Exports and file inputs use WebView2 and native file handling.
- Main-window navigation stays on the school HTTPS origin. Remote content has no native Tauri command permissions.
- Restore internet and choose School > Reload if the connection is unavailable.
