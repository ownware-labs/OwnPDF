# How OwnPDF is built

This page is for people who want to change the code. [CONTRIBUTING.md](../CONTRIBUTING.md) has the rules and the steps to add a tool. The files in `docs/plans/` show how the project grew. They are history: where they differ from this page, this page is right.

## In short

OwnPDF is a folder of static files. There is no server program and no database. The browser does all the work, in workers, with PDF engines that are compiled to WebAssembly.

```mermaid
flowchart LR
  User([User]) --> Screen
  subgraph Page
    Screen["Screen<br>src/shell"]
    Connect["UI connector<br>src/shell-connect"]
    Core["Logic<br>src/core, src/tools"]
  end
  Screen <--> Connect
  Connect -- "files and settings" --> Core
  Core -- plan --> Connect
  Connect -- "open, draw" --> View["View worker"]
  Connect -- "plan and files" --> Job["Job worker<br>one for each job"]
  Job -- "checked files" --> Connect
```

## Four layers

| | Computes only | Connects things |
| --- | --- | --- |
| Not the screen | **Logic**: `src/core`, `src/i18n`, `src/tools/*/tool.ts`, `words.ts` | **Connector**: `src/engines`, `src/storage` |
| The screen | **UI**: `src/shell`, `src/tools/*/Panel.tsx`, `Icon.tsx`, `index.ts` | **UI connector**: `src/shell-connect` |

- Logic and UI never import a connector. They do not use the network, the clock, random numbers, browser objects or the PDF libraries. Such values arrive as arguments.
- A connector does not know the screen and holds no product rule.
- `eslint.config.js` checks these rules, and a limit of 400 lines for each file. `build/imports.test.ts` checks that no files import each other in a circle.

## Folders

| Folder | Content |
| --- | --- |
| `src/core` | The state of the open files, page ranges, layout, plans, problems, and the rules of each kind of work |
| `src/tools` | One folder for each tool |
| `src/i18n` | All texts of the screen in three languages |
| `src/engines` | The workers, the PDF libraries, the camera, and the door to the Android app |
| `src/storage` | Settings, workflows, offline use and the Office pack |
| `src/shell` | The parts of the screen and their styles |
| `src/shell-connect` | Pages, editors, dialogs and hooks |
| `build` | Parts of the build: service worker, files for pdf.js, the Android page |
| `scripts` | Office pack, licenses, ZIP files, signed APK, launcher test |
| `launcher` | The small programs that start OwnPDF from the ZIP file |
| `android` | The Android app |
| `tests` | Sample files, browser tests and checks with qpdf, OpenSSL and veraPDF |

## From files to a result

1. **Open.** `src/engines/view.worker.ts` reads each file. The first bytes decide its type, not its name. The worker returns facts: pages, sizes, protection. It also draws the pages for the screen, and it never writes a file.
2. **State.** `src/core/session.ts` holds the open files, the pages on the mat, the job and its result. It holds no bytes. They stay in the view client and in the results. `src/shell-connect/useWork.ts` joins the state to the workers.
3. **Plan.** The tool looks at the files, pages and settings and returns a `Plan` (`src/core/types.ts`), or throws a `Problem`. A plan is plain data, for example "page 3 of file A, turned by 90 degrees, then page 1 of file B". So a unit test of a tool needs no PDF and no mock.
4. **Job.** `src/engines/job.worker.ts` carries out the plan. Each job gets a new worker, so all its memory comes back at the end. Cancel ends the worker at once.
5. **Check.** `checked()` in `src/engines/sources.ts` opens the new PDF with PDFium and counts its pages. Redact, Edit text and Certificate signature check more. `stored()` reads the last byte of each result, because a browser reports full storage only then.
6. **Result.** The user downloads the files or gives them to the next tool.

A workflow runs steps 3 to 5 for each of its tools (`src/engines/chain.ts`). The files between two steps stay in memory.

## Problems

Every message that a user can meet has a code in `src/core/errors.ts` and its text in `src/i18n`. An engine throws `new Problem('damaged', file.name)`. The type checker makes sure that each code has a text in all three languages. An unknown error becomes `job-failed`.

## Engines

| Library | Used for |
| --- | --- |
| qpdf | Merge, split, rotate, crop, passwords, laying a layer over pages, reading and writing objects |
| PDFium | Drawing pages, reading text and pictures, form fields, and the second look at each new file |
| pdf.js | The reader only |
| @cantoo/pdf-lib and fontkit | Drawing new content and embedding fonts |
| @jsquash/jpeg | Writing JPG |
| Tesseract | Reading words in scans |
| node-forge | Opening and making certificate files. The browser itself signs |
| utif2, fflate | TIFF pictures, ZIP files |
| LibreOffice | Office files, web pages and books to PDF |

**New content goes into its own layer.** pdf-lib draws it into a small new PDF, and qpdf lays that over the original pages. The original content is not written again. Forms, Edit text and Redact are different, because their work is to change the content.

The converters from PDF to Word, Excel, PowerPoint, Markdown and text, and the writers of these files, are our own code: `src/core/layout`, `src/core/export` and `src/engines/export.ts`.

## The Office pack

`npm run office` downloads LibreOffice for WebAssembly from the npm registry once and puts it into `public/office/`, which git ignores. It is 66 MB, so the app loads it only when somebody opens an Office tool, and then keeps it in its own cache.

LibreOffice needs memory that several threads share. Browsers allow this only when the page has two special headers (COOP and COEP). The launcher for Windows and the development server send them. Everywhere else, the service worker adds them after the page has loaded once more.

## Offline use and privacy

- The service worker (`build/sw.template.js`) stores the whole app at the first visit. A new version waits until the user presses "Reload".
- The Content Security Policy in `index.html` allows requests only to the app itself.
- `src/storage` keeps the language, the colors, the workflows and the Office pack. It never keeps documents, their names or passwords.

[SECURITY.md](../SECURITY.md) tells what follows from this, and what does not.

## The Android app

`android/` is a thin shell around the same page. `npm run android:web` builds the page without the Office tools into `dist-android/`, and Gradle puts it into the APK.

- `AppServer.kt` answers every request of the page from the files in the APK and refuses all other addresses. The app has no permission for the internet.
- `PageDoor.kt` and `src/engines/device.ts` are the two sides of the only door between the page and the shell. It carries saving, sharing, printing, files from other apps, and the colors of the system bars. In a browser this door is closed.
- `AppFiles.kt` and `FileNames.kt` are Logic, `MainActivity.kt` is a UI connector, and the other files are Connectors.
- Android does not show the shell the requests of a worker that another worker started. `passOnWorker()` in `build/android.ts` adds a small service worker that passes them on.

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Logic and build rules, without a browser |
| `npm run e2e` | Every tool in a real browser, on the finished app |
| `BROWSERS=firefox,webkit npm run e2e` | The same in other engines |
| `PHONE=1 npx playwright test` | The same inside the Android test app |
| `cd android && ./gradlew testDebugUnitTest lintDebug` | The Logic of the shell, and Android's own rules |
| `npm run test:launcher` | The launcher of this system |
| `npm run licenses -- --check` | Each library has an allowed license |

`tests/fixtures/make.ts` makes the sample files: small, long, scanned, locked, damaged, Chinese and more. Each new PDF must open in pdf.js and pass `qpdf --check`. The redaction tests search the whole new file for the removed words.
