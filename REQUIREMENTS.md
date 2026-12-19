# Tauheed School desktop and Android requirements

## Goal

Ship the existing school demo as an installable Windows desktop app and an Android app published on Google Play. Both apps use the same school workflows and bundled sample data.

## Technology and deliverables

| Component | Technology | Deliverable |
| --- | --- | --- |
| Shared application | Existing Next.js, React and TypeScript | Static build bundled into both apps |
| Windows desktop | Tauri 2 with the Windows system webview | An installable Windows `.exe` or `.msi` |
| Android mobile | Capacitor with Android Studio | A signed Android App Bundle (`.aab`) for Google Play |

Tauri is a framework that packages a web frontend into a desktop application. It displays the bundled interface in a system webview within its own application window. The school screens and rules stay in React and TypeScript. Tauri supplies the desktop window, installer and access to operating system features when needed. [Tauri overview](https://v2.tauri.app/start/) · [Tauri Windows packaging](https://v2.tauri.app/distribute/windows-installer/)

Use the existing Next.js static build as the input for both packages. Bundle the application assets so the installed demo can launch and run its core workflows without a hosted Next.js server or internet connection. Windows packaging uses the Tauri prerequisites, including Rust and the Windows build tools. Android packaging uses the Capacitor-supported Android Studio and SDK toolchain. [Tauri Next.js guide](https://v2.tauri.app/start/frontend/nextjs/) · [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) · [Capacitor Android setup](https://capacitorjs.com/docs/android)

## Functional requirements

- Preserve the Management, Teacher and Student roles and their existing demo workflows. These include admissions, classes, attendance, fees, homework, examinations, library loans, requests, notices and result cards.
- Preserve the rules for Excel marks imports and result publication. A student can see only their own published results within the demo UI.
- Seed each installation with fictional school records. Persist changes locally across app restarts and retain them on a normal app update. Changes on one device stay on that device.
- Label the app as a demo. The existing role selector and demo sign-in are for previewing workflows. Real school records and cross-device sync require a separate backend with authentication and server-side access control.

## Platform requirements

### Windows

- Install and launch Tauheed School in its own desktop window through the Windows installer.
- Support keyboard and mouse use for registers, tables and forms.
- Verify Excel template downloads and marks imports, PDF exports, and printing of result cards and fee vouchers.

### Android

- Provide touch-friendly navigation, forms and readable layouts for the existing roles. Support the Android Back action.
- Allow teachers to select an Excel marks file through the Android file picker. Let users save or share generated PDFs and Excel exports through Android.
- Test a release build on a physical Android device, including fresh install, relaunch, file handling and use without a network connection.

## Release acceptance

- The existing checks and shared static build pass.
- A fresh Windows installation can launch the demo and complete an attendance or marks workflow, then reopen with the saved changes.
- An Android build installed through a Play test track can sign in with demo access, load a student's published result, and share its PDF. Verify local changes survive an app update.
- The production Android release uses a stable application ID and a signed `.aab`. Complete the required Play Console testing for the publisher account, store listing, app access instructions, content rating, target audience, privacy policy and Data safety declarations. Verify the target Android API required at submission and complete the Google Play production rollout. [Android app signing](https://developer.android.com/studio/publish/app-signing) · [Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878) · [Play Console app content](https://support.google.com/googleplay/android-developer/answer/9859455)

The first release targets Windows and Android with fictional data and no cross-device sync.

## Role navigation

- Principal can open Calendar, Fee collection, Teachers, Students, Classes, Attendance, Approval center and Notice board.
- IT can open Teachers, Students, Attendance and Approval center.
- Teacher uses the existing teacher workspace for assigned classes, attendance, homework, exams and requests.
- Principal and IT have a dashboard and can switch roles through demo sign-in. Their navigation uses the existing management screens.
- Role selection and page restrictions are for the demo UI. Production access requires server-side authorization.
