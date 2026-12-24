# Source of the Office pack

The Office pack of OwnPDF is LibreOffice, built as WebAssembly. LibreOffice has the Mozilla Public License 2.0 (`MPL-2.0.txt`). The libraries and fonts inside it have the licenses in `THIRD-PARTY.txt`.

| Part | Where |
|---|---|
| LibreOffice source | <https://github.com/LibreOffice/core/tree/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1> (branch `libreoffice-24-8`) |
| Changes to it | `wasm-build-fixes.patch` in this folder |
| Build settings and script | `autogen.input` and `build-wasm.sh` in this folder, Emscripten 3.1.74 |
| Built file | npm package `@matbee/libreoffice-converter` 2.7.2, folder `wasm`, from <https://github.com/matbeedotcom/libreoffice-document-converter> |
| What OwnPDF changes after the build | `scripts/office-pack.ts` in the source of OwnPDF |

The commit is the one that the built file names in `versionrc`. The patch and the build files come from the same project as the built file. OwnPDF did not build LibreOffice itself, so it cannot prove that the published file comes from exactly these sources.

OwnPDF does not change the WebAssembly file. It changes the loader so that it needs no code made from text, and it leaves out fonts and screens that a conversion does not need.
