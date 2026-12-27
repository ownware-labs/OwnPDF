# Android app plan (APK)

Status: approved on 2026-12-27, with way A, the package name below, and without the five Office tools in the first version.

The goal is one APK file that a person installs on an Android phone. It holds the same OwnPDF, works without a network, and takes part in "Share" and "Open with" like any other app. The web app stays the main product. The APK is the same build in a thin shell, so every tool has one home.

## Result of the engine test (2026-12-27)

A throw-away APK showed the finished web build in an Android WebView. It ran on a virtual phone with Android 16, first with WebView 133 and then with WebView 159. It had no permission for the internet.

| Question | Result |
|---|---|
| Does the app start from inside an APK? | Yes, in 1.7 to 3.3 seconds. |
| Do the engines run (qpdf, PDFium, workers, WebAssembly)? | Yes. Two files were merged, and the result passed the check of the app. |
| Does OCR run? | Yes. 7 scanned pages took 29 seconds. |
| Does the screen fit a phone? | Yes. The phone layout of the web app is good enough to start with. |
| Can it work without the internet permission? | Yes. Then Android itself stops every connection. |
| Does "Download" save a file? | **No.** The button does nothing. The shell must save the file. |
| Do the Office tools run? | **No.** LibreOffice needs shared memory between workers, and WebView does not offer it, not even in version 159. |

Not tested yet: printing, the camera, large files, and a real phone.

## The way to build it

| Way | For | Against |
|---|---|---|
| **A. Own thin shell with WebView (recommended)** | Small, about 26 MB. Hardly any new dependency. No internet permission. Uses the tested web build. | No Office tools. Saving, printing and sharing need own code. |
| B. Capacitor | Ready-made plugins | Same WebView, so no Office tools either. More dependencies to check and to update. |
| C. GeckoView (the engine of Firefox) | May run the Office tools. Not tested. | Brings its own browser, so the APK gets much larger, and we must update it for every security fault. |
| D. Web app from an address, installed with Chrome | Chrome has the shared memory for the Office tools. No APK work. | Needs a public website. It is not an APK that a person can keep and pass on. |

**Decision:** way A. The first version leaves out the five tools that need LibreOffice: Word, Excel, PowerPoint, web page and any file to PDF. They do not show in the app, because a button that cannot work is not allowed here. PDF to Word, Excel and PowerPoint do not need LibreOffice and stay.

## What the app does on the phone

1. **Open files** with the file window of Android. The app sees only the files that the person picks.
2. **Save** to the Downloads folder. A second button, "Share", hands the result to another app.
3. **Open with and Share to OwnPDF.** A PDF or a picture from another app lands on the home page, which asks what to do with it.
4. **Print** with the print window of Android. It gets the PDF itself, not pictures of the pages.
5. **Camera** for "Scan". Android asks for the permission at the first use.
6. **Back** goes one step back in the app and closes an open dialog first.
7. English, Malay and Chinese, light and dark, as on the web.

Permissions: camera only. No internet, no storage, no accounts, no measuring of use.

## Structure

The shell lives in `android/`. The web build is copied into it, never changed by hand. The four layers hold in Kotlin too.

| File | Layer | Job |
|---|---|---|
| `AppFiles.kt` | Logic | Which address belongs to which file in the APK, and its type |
| `SavedName.kt` | Logic | A safe and free file name |
| `AppServer.kt` | Connector | Gives the files of the APK and the received files to the WebView. Refuses every other address |
| `Saver.kt`, `Printer.kt`, `Incoming.kt` | Connector | Downloads folder and Share, print window, files from other apps |
| `MainActivity.kt` | UI connector | The WebView, the back button, permissions |

On the web side there is one new connector, `src/engines/device.ts`. `saveFile`, printing and the list of tools ask it what the device can do. In a browser it answers as before, so the web app does not change. The rule which tools need LibreOffice stays in the manifests of the tools.

Files go from the page to the shell in pieces, so a large result does not have to fit into memory twice. Only the page of the app can talk to the shell.

- Package name: `com.ownware.ownpdf`. It can never change after the first release.
- Android 10 or newer. The app also checks the version of WebView and says clearly when it is too old.
- One APK for all phones, because the engines are WebAssembly.

## Steps

Each step ends with tests, a commit and a demo.

**Step 1: The shell.** App starts offline, files can be opened and saved, back button, icon. Office tools hidden.
Done when: merge, split and OCR work on the virtual phone, and the saved files pass `qpdf --check`.

Done on 2026-12-27. Found on the way: Android does not ask the shell for the files of a worker inside a worker, so the app has a small service worker that passes requests on. The build tools rename ".gz" files, so the shell gives them without that ending. The plan's "Saver" is `Downloads.kt`; `SavedName.kt` was not needed, because Android finds a free name itself.

**Step 2: Part of the phone.** Share, open with, print, camera.
Done when: a PDF from another app can be opened, changed, shared and printed.

Done on 2026-12-27, on the virtual phone. Found on the way: an app can give a file and still not let OwnPDF read it, so this case has its own message. Every shared file has a folder with a random name, because an app that may read one file must never find a later file at the same address. The print window gets a copy without the password, and the app deletes this copy when the window closes. Not tested: a real printer.

**Step 3: Every tool.** The browser tests drive the app on the virtual phone, with the same sample files (200+ pages, scanned, encrypted, damaged, Chinese). Then the limits of memory are measured on a real phone.
Done when: every tool in the app passes, and FEATURES.md names the limits.

Done on 2026-12-27, on the virtual phone, apart from the measurement on a real phone. `PHONE=1 npx playwright test` runs the browser tests inside the app. Found on the way, and corrected for the web version too: a photo from the camera needed up to ten seconds to become a page, and a person who went on at once lost it. A result that did not fit into the browser's part of the storage was shown as ready, but could not be saved. In the app only: a large file from another app got lost without a message. To check on a real phone: the memory limits, and the time until the first content, which is about 5 seconds on the virtual phone without a graphics chip.

**Step 4: Release.** Signed APK, checksum, install guide in README, third-party licenses, GitHub workflow.
Done when: the APK from the release page installs on a real phone and updates an older version.

Prepared on 2026-12-27. `npm run android:release -- <key file>` builds the APK, lets Android's own tool ask for the password, and refuses a key that differs from the first release. Tested on the virtual phone with a test key: 0.1.0 installs, 0.2.0 installs over it, and the language and the colors stay. The key for the releases was made on the same day, and `android/release-key.sha256` has its fingerprint. The signed 0.2.0 was installed on the virtual phone, where it opened, rotated and saved a PDF. Open: a real phone.

## What only the owner can do

- **The signing key.** Android accepts an update only when it is signed with the same key. The owner makes the key with one command, types the password, and keeps a copy in a safe place. A lost key means that no installed app can be updated.
- **A real phone** for steps 3 and 4, with a USB cable.
- **The way to publish** (see below). It is not needed before step 4.

## Publishing

| Place | Cost and rules |
|---|---|
| APK on the GitHub release page (recommended first) | Free. The person must allow the installation. |
| Google Play | A developer account. A personal account made after 13 November 2023 needs a closed test with 12 people for 14 days. |
| F-Droid | Free, but it builds the app itself from the source. The ready-made WebAssembly files must be discussed with F-Droid first. |

Google brings in **developer verification**. Checked again on 2026-12-27:

- Since 30 September 2026 it applies to some app stores in Brazil, Indonesia, Singapore and Thailand. A direct download is not part of this phase.
- The worldwide start is January 2027, first with seven stores. All ways to install an app follow over several months. Google gives no date for a single country.
- After that, a phone takes an app of an unregistered developer only when its owner turns on the "advanced flow" once: developer mode, a restart, a wait of 24 hours, and a confirmation. Updates need it too. A PC with ADB works without it.
- A free account covers 50 devices that agree one by one, so it does not fit a public download. An account without this limit costs 25 USD once and needs proof of identity. Google asks for the package name and the SHA-256 of the signing key.
- An app that is already published can be registered later with the same key. So the first release does not need an account.

Sources: [the plan for 2027](https://developer.android.com/blog/posts/android-developer-verification-2027), [questions and answers](https://developer.android.com/developer-verification/guides/faq), [open-source apps](https://developer.android.com/developer-verification/guides/open-source-app-registration), [limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution), [closed tests on Google Play](https://support.google.com/googleplay/android-developer/answer/14151465).

## Risks

| Risk | Answer |
|---|---|
| Large files need more memory than a phone gives | Measure in step 3, show a clear message, write the limit into FEATURES.md |
| Android closes the app in the background and the open work is gone | Write the limit down, keep saved workflows (they are stored already) |
| A new WebView changes something | Playwright runs the tests against the WebView, so they can be repeated |
| People expect Word to PDF on the phone | FEATURES.md and README say that this needs the web app on a computer |
