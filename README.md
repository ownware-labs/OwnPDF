# OwnPDF

Free PDF tools that run fully on your own device. No upload, no account, no limits, no tracking.

You open OwnPDF in a browser, but there is no server behind it. Your files are read and written by the browser itself. After the first visit it also works with the network off.

## Tools

| Group | Tools |
| --- | --- |
| Organize | Merge, split, extract pages, delete pages, organize pages, rotate, crop |
| Improve | Compress, also to a size that you choose, make scanned text searchable (OCR), repair damaged files |
| Edit | Change the text of a page, add text, pictures, shapes, drawing, highlight, comments, page numbers, watermark |
| Forms | Fill in, create, flatten |
| Protect and sign | Set a password, remove a password that you know, redact private content, sign by drawing, typing or with a picture, sign with a certificate, ask other people to sign, compare two files |
| Turn into PDF | Images, Word, Excel, PowerPoint, OpenDocument, RTF, text, CSV, saved web pages, EPUB books, ZIP files, and paper with the camera |
| Turn PDF into | Word, Excel, PowerPoint, text, Markdown, PDF/A, JPG or PNG, or save the pictures inside it |
| Read | View, search and print |
| Repeat work | Save several tools with their settings as a workflow, and run them with one click |

[docs/FEATURES.md](docs/FEATURES.md) lists every feature, its status and its known limits.

The screen is available in English, Bahasa Malaysia and Simplified Chinese, in light and dark colors, on computers and phones.

## Use it

1. Download `OwnPDF-<version>.zip` from the Releases page and extract it.
2. Windows: double-click `OwnPDF.cmd`. Mac: right-click `OwnPDF.command` and choose Open. Linux: run `sh OwnPDF.command`.
3. Your browser opens `http://localhost:5236/`.

The launcher only gives the app files to your own browser. On Windows it needs nothing extra. On Mac and Linux it uses Ruby, Python 3 or PHP, whichever is there.

You can also put the `app` folder on any static web host. It needs HTTPS there, because browsers allow offline use only over HTTPS or on `localhost`.

## Build it

You need Node.js 22.18 or later.

```sh
npm ci
npm run office     # optional: downloads LibreOffice once (80 MB), for the tools that turn Office files into PDF
npm run dev        # development server
npm run build      # finished app in dist/
npm test           # unit tests
npx playwright install chromium
npm run e2e        # browser tests, on the finished app
npm run release    # ZIP file in release/
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the code and how to add a tool.

## How your files stay private

- A Content Security Policy in the page lets the browser block every request to another host.
- The browser tests run with the network off and fail if the app asks for anything from another host.
- OwnPDF stores only your language, your color choice and the workflows that you save. It never stores documents, their names or passwords.

[SECURITY.md](SECURITY.md) has the details.

## License

OwnPDF is made by OwnWare Labs and has the [Apache-2.0](LICENSE) license. [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) lists the libraries in it. No library of the app has a GPL or AGPL license. The Office pack is LibreOffice with the MPL-2.0 license, and its parts are listed beside it.
