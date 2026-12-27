# Contributing

Thank you for your help. Bug reports, translations and new tools are welcome.

## Report a problem

Say which tool, browser and file type you used, and what you expected. Do not attach private documents. A small file that you made for the report is best. For a security problem, read [SECURITY.md](SECURITY.md) first.

## Set up

```sh
npm ci
npm run office   # optional: the Office pack, 80 MB from the npm registry
npm run dev
```

Before you open a pull request, all of these must pass:

```sh
npm run lint
npm test
npm run licenses -- --check
npm run build
npm run e2e
```

The browser tests need OpenSSL 3, which makes test certificates and checks signatures. Linux has it, on Windows it comes with Git, and on macOS `brew install openssl` adds it.

`BROWSERS=firefox,webkit npm run e2e` runs the browser tests in other engines. The sample files are made by `tests/fixtures/make.ts` at the first run. Each browser test stores the whole app in its own profile, about 2.5 GB for one run. If tests fail while they wait for "Works offline", the disk of the temp folder is too slow: point `TEMP` and `TMP` (or `TMPDIR`) to another disk, or use `--workers 2`.

## How the code is arranged

Every file has one job and belongs to one of four layers.

| | Computes only | Connects things |
| --- | --- | --- |
| Not the screen | **Logic**: `src/core`, `src/i18n`, `src/tools/*/tool.ts` | **Connector**: `src/engines`, `src/storage` |
| The screen | **UI**: `src/shell`, `src/tools/*/Panel.tsx`, `Icon.tsx` | **UI connector**: `src/shell-connect` |

Logic and UI never import a connector, and never use the network, the clock, random numbers or browser objects. `npm run lint` checks this. Logic tests need no mocks.

A job runs like this:

1. A tool looks at the open files and settings, and returns a **plan**. A plan is plain data, such as "page 3 of file A, turned by 90 degrees".
2. `src/engines/job.worker.ts` carries out the plan in its own worker. Cancel ends the worker.
3. A second engine opens each new PDF and counts its pages before the user gets it.

## The Android app

`android/` is a thin shell: one window with the same web app in it. It uses only Android itself and the Kotlin standard library. You need JDK 21 and the Android SDK with platform 36.

```sh
npm run android:web                          # the page, without the Office tools, in dist-android/
cd android
./gradlew testDebugUnitTest assembleDebug    # the APK, in app/build/outputs/apk/debug/
```

- `AppFiles.kt` and `FileNames.kt` are Logic, `MainActivity.kt` is a UI connector, and the other files are Connectors.
- `src/engines/device.ts` is the only door between the page and the shell. In a browser it is closed, and nothing else changes.
- `tests/e2e/android.spec.ts` checks the page's side in every browser, with a stand-in for the shell.
- `npm run android:release -- <key file>` makes the signed APK in `release/`. Only the owner of the key can do this. A new key: `keytool -genkeypair -keystore <key file> -alias ownpdf -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=OwnWare Labs"`. A key without a password works too: a `.pk8` file with its certificate (`.x509.pem`) beside it. Keep a copy of the key in a safe place, never in this repository: without it, no installed app can be updated.
- The test app has its own name, so it can stand beside the real one on a phone.
- `PHONE=1 npx playwright test` runs the browser tests inside the test app, on the phone or virtual phone that `adb devices` shows. One page serves all tests, one after the other, so all of them need about 40 minutes. `tests/e2e/phone.ts` has the details. The tests save files in the Downloads folder and delete them there: use a phone for tests.

## Add a tool

Make a folder `src/tools/<id>/` with these files:

| File | Content |
| --- | --- |
| `tool.ts` | The manifest, the default settings and the function that returns a plan |
| `words.ts` | Name, search words and texts in English, Bahasa Malaysia and Simplified Chinese |
| `Icon.tsx` | A drawing with the parts from `src/shell/iconParts.tsx`: white is the user's page, green is the result, yellow is a cut or mark |
| `Panel.tsx` | The settings, if there are any |
| `index.ts` | `export default defineTool({ logic, words, Icon, Panel })` |

The home page, the search and the "continue with" list find the tool by themselves.

When the settings alone say what to do, the tool can also be a step of a saved workflow. Then its manifest gets a `step`. Name every password setting in `secrets`, so that it is never stored.

A tool is finished when:

- unit tests cover its plan
- browser tests run it with every sample file, with the network off
- each new PDF opens in pdf.js and passes `qpdf --check`
- a bad file gives a clear message
- its limits are in `docs/FEATURES.md`

A tool that does not work yet stays out of the app. No placeholder buttons.

## Dependencies and other projects

- Ask in an issue before you add a dependency. `npm run licenses` refuses GPL, AGPL and LGPL packages. Some packages call such a program without saying so, so check that too.
- Everything ships with the app: fonts, WebAssembly and data. No CDN, no telemetry.
- Write your own code. Do not copy code, texts, icons or designs from other PDF tools.

## License of your work

By sending a contribution, you agree that it gets the Apache-2.0 license of this project.
