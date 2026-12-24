# OwnPDF design

Date: 2026-12-23. Status: approved by the owner on 2026-12-23. Phases 1 and 2 are built. The code moved away from this plan in some places: `CONTRIBUTING.md` describes the code as it is.

## Decisions

| Topic | Decision | Source |
| --- | --- | --- |
| Name, author, license | OwnPDF, OwnWare Labs, Apache-2.0 | Owner |
| Processing | Everything runs in the browser. No server, no Python | Owner |
| Delivery | Web app only: a static build and a ZIP. No Docker, no Tauri | Owner |
| AI | None. This removes summarize, chat and translate from the brief | Owner |
| Price and data | Free forever, no account, no telemetry, no cloud | Owner |
| Languages | English, Bahasa Malaysia, Simplified Chinese from Phase 1 | Brief |

The brief also asked for FastAPI, OCRmyPDF and Docker. The decisions above replace them. OCRmyPDF is not needed, because tesseract.js covers OCR in the browser.

## How it runs

The build is a folder of static files. It can be used in two ways:

1. **ZIP from GitHub Releases.** The user unpacks it and starts a small launcher, which serves the folder on `localhost` and opens the browser. A page opened directly from disk (`file://`) cannot load module workers or separate WASM files, cannot install as a PWA, and cannot get the isolation that LibreOffice needs. A small tool can work around this by packing everything into one HTML file, but the full app needs `localhost`. The Windows launcher uses PowerShell, which is already installed. macOS and Linux use a short script.
2. **Any static web host.** The site sends only program code. Files never leave the browser. After the first visit the app works offline as a PWA.

There are two ZIP files: a normal one with all tools except Office conversion, and a full one that includes the Office pack.

**Office pack.** LibreOffice WASM is about 147 MB of code plus 100 MB of data before compression. The app asks before it loads the pack, shows the size, then stores it for offline use. All other tools work without it.

## Code structure

The project follows the four-layer standard: a pure layer never depends on a wiring layer.

```
src/
  tools/<tool-id>/
    manifest.ts     Logic         id, category, icon, accepted files, phase
    options.ts      Logic         options schema, defaults, validation
    plan.ts         Logic         options + document facts -> list of engine steps
    processor.ts    Connector     runs the steps in a worker
    Panel.tsx       UI            options form, props in and markup out
    *.test.ts       tests
  engines/          Connector     qpdf, pdfium, pdfjs, pdf-lib, tesseract, office
  core/             Logic         page ranges, file names, errors, workflow rules
  shell/            UI            home, tool page, thumbnails, theme
  shell-connect/    UI connector  stores, drag and drop, job progress, routing
  storage/          Connector     IndexedDB for workflows and settings
  i18n/             Logic         en, ms, zh-CN text
```

A new tool is one new folder. The home page, search, routing, batch mode and workflows read the manifest, so no other file changes.

## Data flow

1. The user drops files. The shell checks the real file type from the first bytes, not from the name.
2. A worker opens the file and returns page count, sizes, encryption state and thumbnails.
3. The user sets options. `plan.ts` turns them into steps or returns a clear error.
4. The processor runs the steps in a worker and reports progress. The user can cancel, which ends the worker and frees its memory.
5. The result is checked by reopening it. The user downloads it or sends it to the next tool.

Files live in memory only. OwnPDF stores settings and workflows, never documents.

## Engines and licenses

| Library | Version | License | Use |
| --- | --- | --- | --- |
| @neslinesli93/qpdf-wasm (contains qpdf) | 0.3.1 | ISC (qpdf: Apache-2.0) | merge, split, rotate, crop, lay marks over pages, encrypt, decrypt, flatten, check |
| @embedpdf/pdfium | 2.15.1 | MIT (PDFium: see its LICENSE.pdfium) | render, flatten, redact, edit text |
| pdfjs-dist | 6.5.438 | Apache-2.0 | reader, text extraction |
| @cantoo/pdf-lib | 2.11.1 | MIT | draw on pages, forms, images |
| tesseract.js + core | 7.0.0 | Apache-2.0 | OCR |
| Tesseract language data (eng, msa, chi_sim) | 4.0.0 best_int | Apache-2.0 | OCR, about 6 MB for all three |
| @matbee/libreoffice-converter | 2.7.2 | MPL-2.0 | Office, OpenDocument, RTF, TXT, CSV, EPUB, HTML |
| docx, pptxgenjs, fflate, utif2, @ohah/hwpjs | current | MIT | file writers and readers |
| @signpdf/signpdf + node-forge | 4.1.0 / 1.4.5 | MIT / BSD-3-Clause (chosen from the dual license) | certificate signature |
| diff, pixelmatch, @jsquash/jpeg | current | BSD-3-Clause, ISC, Apache-2.0 | compare, compress |
| @embedpdf/fonts-sc (Noto Sans Hans) | 1.0.0 | OFL-1.1 | draws Chinese text that has no font of its own, and writes new Chinese text |
| @cantoo/fontkit | 2.0.12 | MIT | puts fonts into a PDF |
| Noto Sans, Caveat, Dancing Script, Ma Shan Zheng (@expo-google-fonts) | 0.4.x | OFL-1.1 (package code: MIT) | new text with letters outside Western Europe, handwriting and typed signatures |
| Liberation, Carlito, Caladea | to confirm | to confirm (expected OFL or Apache-2.0) | bundled fonts for later phases |

Choices worth knowing:

- **@cantoo/pdf-lib instead of pdf-lib.** The original had its last release in November 2021. The fork is active and keeps a close API.
- **No signature_pad.** The drawing tool of the editor already gives smooth lines, so one more library is not needed.
- **New content goes into its own layer.** @cantoo/pdf-lib draws it into a new PDF, and qpdf lays that over or under the original pages. The original content is not rewritten. Only the form tools change fields in place.
- **No exceljs or xlsx.** exceljs had its last release in 2023 and the npm version of xlsx in 2022. A small XLSX writer is safer.
- **Rejected:** Ghostscript, MuPDF and PyMuPDF (AGPL), libheif (LGPL). BentoPDF is AGPL-3.0. No code is copied from it or from Stirling PDF.
- **MPL-2.0** is compatible with an Apache-2.0 project when the MPL files stay unmodified and we link to their source.

A CI job reads every direct and indirect dependency, fails on a license that is not on the allow list, and writes `THIRD_PARTY_LICENSES.md`.

## Security

- A Content Security Policy blocks every request to another host. Offline use and "no upload" are then enforced by the browser, not only promised.
- PDF scripts are never executed. HTML input is cleaned before use.
- Office macros must not run. This is tested with a macro file before the Office tools ship.
- Limits exist for file size, page count, job time and ZIP expansion (zip bombs).
- Unlock always asks for the password. OwnPDF does not guess passwords.
- Redaction deletes the content, then rewrites the whole file, and removes metadata, hidden text, attachments and old versions. If an area cannot be cleaned safely, the page becomes an image.

## Tests

- **Logic:** Vitest, no mocks.
- **Each tool:** Playwright in a real browser with the network off, on six generated samples: small, 200+ pages, scanned, encrypted, damaged, Chinese text.
- **Output:** opens in pdf.js and passes `qpdf --check`.
- **Redaction:** search for the removed text in extracted text, in all decompressed streams, and by OCR of the rendered page.
- **PDF/A:** validated with veraPDF in CI only.
- **Browsers:** Chromium for all tests, Firefox and WebKit for a smoke test.

## Phases

| Phase | Content |
| --- | --- |
| 1 | UI mock-up for approval, app shell, plugin system, batch, merge, split, extract, delete, organize, rotate, images to and from PDF, reader, PWA, launcher, ZIP release |
| 2 | Compress, crop, watermark, page numbers, protect, unlock, forms, flatten, add text/image/shape, draw, highlight, comment, simple signature |
| 3 | Engine test first, then OCR, Office and other formats to PDF, PDF to Word/Excel/PowerPoint/Markdown/text, PDF/A, repair, compare, scan |
| 4 | Edit existing text, redaction, certificate signature |
| 5 | Saved workflows, signature requests by file |

Each phase ends with tests, an updated FEATURES.md, a commit and a demo. Work stops until the owner approves.

## Risks

1. **LibreOffice in the browser is the largest risk.** It has not been run yet. Memory use, speed, Safari support and Chinese fonts are unknown. Phase 3 starts with this test. If it fails, the owner decides again between an optional server and no Office tools.
2. **The LibreOffice package declares MPL-2.0 but contains no license file.** The source and build must be confirmed before use.
3. **LibreOffice needs two special HTTP headers** (cross-origin isolation). The launcher can send them. Some static hosts cannot, so a service worker must add them there.
4. **The qpdf and LibreOffice WASM builds come from single maintainers.** Versions are pinned with checksums, and a build from source is the fallback.

## Approvals

Given on 2026-12-23:

1. The feature list in `docs/FEATURES.md` and this plan.
2. veraPDF as a CI-only test tool, used under MPLv2+ and never shipped.
3. A project-only commit identity: OwnWare Labs with a GitHub no-reply address.
