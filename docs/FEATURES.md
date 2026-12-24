# OwnPDF feature list

Source: live capture of ilovepdf.com and smallpdf.com on 2026-12-23. iLovePDF lists 33 tools in its menu plus a workflow builder. Smallpdf lists 48 tools.

**How to read the table**

- **iLovePDF / Smallpdf:** `Yes`, `No` (not in the tool list), `Pro` (visible, but behind a paid plan), `Part` (inside another tool), `Not checked`.
- **Options shown:** what the sites display after a synthetic test file is loaded, plus options named on the tool page. `iL` = iLovePDF, `S` = Smallpdf. "Panel not opened" means the tool exists but its options were not captured.
- **Our library:** the planned engine. "Own code" means original code in this repository.
- **Status:** `Not started`, `In progress`, `Done`, `Weak` (works with a limit listed below).

## Organize

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Merge PDF | Yes | Yes | iL: drag order, sort by name. S: Files view and Pages view, rotate, duplicate, delete, mix PDF, images and Office files | qpdf WASM | 1 | Weak |
| Split PDF | Yes | Yes | iL: by range (custom, fixed, smart), by pages, by size (Pro), merge ranges into one file. S: cut points between pages, split after every N pages | qpdf WASM | 1 | Done |
| Extract pages | Yes | Yes | iL: a mode of Split. S: a mode of Split | qpdf WASM | 1 | Done |
| Delete pages | Yes | Yes | iL: click pages, Shift for a range, text field such as `1,5-8` | qpdf WASM | 1 | Done |
| Organize pages | Yes | Yes | iL: drag, add files, sort by number, reset. S: rotate, duplicate, delete, add documents | qpdf WASM | 1 | Done |
| Rotate PDF | Yes | Yes | iL: left, right, per file, reset all. S: panel not opened | qpdf WASM | 1 | Done |
| Crop PDF | Yes | Yes | iL: draw area, all pages or current page, reset. S: selected page or all pages | qpdf WASM + own code | 2 | Weak |
| Scan to PDF | Yes | Yes | iL: phone camera linked by QR code. S: mobile app | Browser camera API + own code | 3 | Not started |

## Optimize

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Compress PDF | Yes | Yes | iL: extreme, recommended, less. S: basic, moderate (Pro), strong (Pro), estimated new size | PDFium WASM + @jsquash/jpeg + qpdf WASM | 2 | Weak |
| Compress to a target size | No | No | Not found as a tool on either site. Requested in the brief | Same as Compress, with a search loop | 2 | Weak |
| Repair PDF | Yes | No | iL: no options | qpdf WASM, PDFium as fallback | 3 | Not started |
| OCR PDF | Yes | Yes | iL: standard or advanced (Pro), auto rotate, deskew, dewarp, output color, up to 3 languages. S: panel not opened | tesseract.js + @cantoo/pdf-lib | 3 | Not started |

## Convert to PDF

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| JPG, PNG, WebP, BMP, GIF, TIFF to PDF | JPG | Yes | iL: names only JPG; orientation, page size (fit, A4, US Letter), margin (none, small, big), merge all. S: page size, orientation, margins, separate PDFs | @cantoo/pdf-lib, utif2 for TIFF | 1 | Weak |
| Word to PDF | Yes | Yes | Panel not opened | LibreOffice WASM | 3 | Not started |
| Excel to PDF | Yes | Yes | Panel not opened | LibreOffice WASM | 3 | Not started |
| PowerPoint to PDF | Yes | Yes | Panel not opened | LibreOffice WASM | 3 | Not started |
| ODT, ODS, ODP to PDF | No | Yes | Panel not opened | LibreOffice WASM | 3 | Not started |
| RTF, TXT, CSV to PDF | No | Yes | Panel not opened | LibreOffice WASM | 3 | Not started |
| EPUB to PDF | No | Yes | Panel not opened | LibreOffice WASM | 3 | Not started |
| HTML to PDF | Yes | Yes | iL: website URL only. S: panel not opened | LibreOffice WASM, browser print as second path | 3 | Not started |
| HWP to PDF | No | Yes | Panel not opened | @ohah/hwpjs | 3 | Not started |
| Apple Pages to PDF | No | Yes | Panel not opened | LibreOffice WASM, or the preview PDF inside the file | 3 | Not started |
| ZIP to PDF | No | Yes | Panel not opened | fflate + the converters above | 3 | Not started |

## Convert from PDF

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| PDF to JPG | Yes | Yes | iL: page to JPG or extract images, normal or high quality. S: converts at once, ZIP download | PDFium WASM | 1 | Weak |
| PDF to PNG | No | Yes | Panel not opened | PDFium WASM | 1 | Weak |
| Extract images | Part | Part | iL: a mode of PDF to JPG | PDFium WASM | 1 | Weak |
| PDF to Word | Yes | Yes | iL: no OCR, or OCR (Pro). S: basic, OCR (Pro) | pdf.js text + own layout code + docx | 3 | Not started |
| PDF to Excel | Yes | Yes | iL: no OCR or OCR (Pro), one sheet or multiple sheets | pdf.js text + own table code + own XLSX writer on fflate | 3 | Not started |
| PDF to PowerPoint | Yes | Yes | Panel not opened | PDFium WASM + pptxgenjs | 3 | Not started |
| PDF to PDF/A | Pro | Yes | iL: levels 1b, 1a, 2b, 2u, 2a, 3b, 3u, 3a, allow downgrade | Own code on @cantoo/pdf-lib | 3 | Not started |
| PDF to Markdown | Yes | No | iL: no options, labelled AI. Ours uses rules, not AI | pdf.js text + own code | 3 | Not started |
| PDF to text | No | No | Requested in the brief | pdf.js | 3 | Not started |

## Edit

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Add text, image, shape | Yes | Yes | iL: text, image, shape with size, font, color. S: same tools in one editor | @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Draw, highlight, comment | Part | Yes | iL: freehand. S: draw, highlight, sticky note | @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Page numbers | Yes | Yes | iL: single or facing pages, position, margin, first number, page range, text pattern `Page {n} of {p}`, font. S: 6 positions, margins, start number | @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Watermark | Yes | Yes | iL: text or image, position grid, mosaic, transparency, rotation, page range, over or below content. S: text, font, size, color, opacity | @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Fill forms | Yes | Yes | iL: Fill Form mode. S: panel not opened | PDFium WASM + @cantoo/pdf-lib | 2 | Weak |
| Create forms | Yes | No | iL: add text field, checkbox, multiple choice, list. Automatic field detection is Pro | @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Flatten PDF | No | Yes | S: lock annotations, or turn every page into an image | qpdf WASM, or PDFium WASM + @jsquash/jpeg | 2 | Weak |
| Edit existing text | Pro | Pro | A separate "Edit" mode on both sites | PDFium WASM | 4 | Not started |
| PDF reader | No | Yes | S: view, print | pdf.js | 1 | Weak |

## Security and signing

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Protect PDF | Yes | Yes | iL: password, repeat password. S: same, 128-bit AES. Ours: 256-bit AES plus permissions | qpdf WASM | 2 | Weak |
| Unlock PDF | Yes | Yes | Panel not opened. Ours always asks for the password | qpdf WASM | 2 | Done |
| Redact PDF | Yes | Yes | iL: mark text, search text, mark pages. S: mark areas | PDFium WASM (`EPDFPage_ApplyRedactions`) | 4 | Not started |
| Compare PDF | Yes | No | iL: text differences or content overlay, scroll sync, search, change report download | pdf.js + diff + pixelmatch | 3 | Not started |
| Sign PDF | Yes | Yes | iL: simple signature, only me or several people. S: draw, type or upload, initials, date, text, checkbox | Own drawing pad + @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Certificate signature | Pro | No | iL: "Digital Signature" | @signpdf/signpdf + node-forge | 4 | Not started |
| Request signatures | Yes | Yes | iL: several people, by email. S: moved to Sign.com | Own code, by file exchange | 5 | Not started |

## General

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Batch processing | Yes | Yes | Add more files in most tools, ZIP result | Own code | 1 | Done |
| Send result to the next tool | Not checked | Yes | iL: result page not opened. S: "Or continue in" with a tool list | Own code | 1 | Done |
| Universal converter | No | Yes | S: one drop area, picks the converter by file type | Own code | 3 | Not started |
| Saved workflows | Yes | No | iL: chain of tools, reusable | Own code | 5 | Not started |

## Not included

| Item | Site | Reason |
| --- | --- | --- |
| AI Summarizer, Translate PDF | iLovePDF | Owner decision: no AI features |
| AI Assistant, Chat with PDF, AI Summarizer, Translate PDF, Question Generator | Smallpdf | Owner decision: no AI features |
| Smart redact, automatic form field detection | iLovePDF | AI features |
| Google Drive, Dropbox and OneDrive import or export, share links, accounts | Both | Need a cloud service |
| Phone-to-browser scan by QR code | iLovePDF | Needs a relay server. Open OwnPDF on the phone and use its camera instead |
| Dewarp for OCR | iLovePDF | No suitable library reviewed yet |

OCR is included. It runs on the user's machine and only reads characters from a scan.

## Limits of the finished tools

Phase 1 was tested on 2026-12-23 and Phase 2 on 2026-12-24. "Weak" in the tables means that one of these limits applies.

**All tools that write a PDF**

1. A digital signature in the original is no longer valid in the new file, because the file changed.
2. The new file has no password, also when the original had one. The result page says so. Protect is the only tool that sets one.
3. A file that its owner restricted needs the owner password before a tool changes it. The reader opens it without.
4. A file with a broken index is rebuilt and the result page says so. A file that is cut off in the middle cannot be opened. Repair comes in Phase 3.

**Merge**

5. The new file gets one bookmark for each source file. Bookmarks inside the source files are not kept.

**Images to PDF**

6. HEIC photos cannot be opened, because the known decoder has the LGPL license. Save them as JPG first.
7. An animated GIF or WebP gives one page with its first picture.

**PDF to JPG, PNG and thumbnails**

8. Chinese text without its own font is drawn with one bundled font, so it can look different. Korean and rare letters without their own font can stay blank. The text inside a new PDF is not affected.
9. One picture can have 16,384 pixels on a side and 200 million pixels in total. A larger one is refused with a message.

**Extract images**

10. JPG pictures are saved without a change. All other pictures are saved as PNG, without their transparency.
11. Drawings made of lines are not pictures and are not saved.

**Reader**

12. Forms are shown, but the reader does not fill them in. The tool "Fill in a form" does that.
13. Printing sends each page as a picture with 200 dpi. The paper looks the same, but a "PDF printer" gives a file without text.

**Crop**

14. The part outside the frame is hidden, but it stays inside the file, as on the sites that we compared. The tool says so. Crop is not a way to remove private content. Redaction comes in Phase 4.

**Compress**

15. Only pictures get smaller, and the file is packed again. Text, lines and fonts stay as they are, so a file without large pictures saves little. The result page shows both sizes.
16. Black-and-white scans with one bit for each pixel, pictures with inverted or masked colours, and pictures in print colours (CMYK) stay as they are.
17. A target size can be out of reach. Then the tool gives the smallest file that it can make and says so. The tool tries several levels, so this takes about seven times longer than one level: 77 seconds instead of 11 for 20 scanned pages with 300 dpi on a desktop PC.

**Edit, Sign, Watermark, Page numbers and Create a form**

18. The bundled fonts have Latin, Greek, Cyrillic, Chinese and Japanese letters. Text in Korean, Thai, Arabic, Hebrew, Hindi and other scripts, and emoji, is refused, and the message names the missing letter. In the fonts "Plain", "Book" and "Typewriter", a line with letters outside Western Europe, such as Polish, Turkish or Greek, is written in one plain font.
19. Highlight draws a rectangle. It does not follow the lines of the text.
20. New marks lie on top of the page. Text that is already in the PDF cannot be changed. That comes in Phase 4.
21. A mark cannot be changed any more after the file is saved and opened again.
22. A page that is cropped keeps the content outside its visible part in the file, but after these tools that content no longer appears when somebody makes the visible part larger again.

**Fill in a form**

23. One answer uses one font. An answer that mixes Chinese with letters such as Polish or Turkish is refused. Calculations and checks that a form runs in Adobe Reader do not run here. Forms that exist only in the old XFA format have no fields that the tool can find. Signature fields and buttons are left out.
24. On a phone, zoom in to reach small fields.

**Create a form**

25. There are text fields, check boxes, "choose one" groups and lists. Fields that are already in the file stay, but the tool does not change them.

**Flatten**

26. The choice "The whole page" makes one picture of each page. Nobody can select or search the text any more, and links are gone.
27. The words inside a sticky note are not printed on the page. Only its icon stays. A note without its own icon stays a comment.

**Protect**

28. The password to open a file is strong: 256-bit AES. The limits for printing, copying and changing are only a request. Some PDF programs do not respect them.

**Sign**

29. A signature is a picture on the page, the same as on paper. It is not a certificate and does not prove who signed or that the file did not change. The tool says so. Certificate signatures come in Phase 4.

**Browsers and languages**

30. The app is tested in current versions of Chromium, Firefox and WebKit, the engine of Safari. Browsers that are more than about two years old may fail. The image tools, Cancel and printing were not run in WebKit, because its Windows build lacks a function that Safari has. Nothing was tested on a real iPhone or Mac.
31. The Chinese screen text uses the font of the device.
32. The size of a file is limited by the memory of the browser. On a desktop PC, a PDF of 990 MB with 660 pages opened in 1.4 seconds and was rotated in 32 seconds. Phones have much less memory and were not measured.

## Limits that we expect in later phases

Each one is measured in its phase and then moves to the section above.

1. **HTML to PDF** takes an HTML file, a ZIP, or pasted HTML. It cannot take a website URL, because a browser page may not read other websites. LibreOffice also supports only part of modern CSS.
2. **PDF to Word, Excel and PowerPoint** rebuild a layout from positioned text. Simple documents convert well. Complex layouts will be weaker than on the paid sites.
3. **PDF to PDF/A** targets level 2b first. Level "a" needs a tagged document structure, which cannot be created reliably from an untagged file.
4. **Edit existing text** works one line or text run at a time. Paragraphs do not reflow. An embedded font often lacks new letters, so a bundled font replaces it.
5. **HWP and Apple Pages** support is uncertain. If the test in Phase 3 fails, the tool is removed, not faked.
6. **Certificate signature** has no trusted timestamp, because a timestamp needs an online service.
7. **Request signatures** works by file. You send the prepared PDF yourself, the other person signs it in OwnPDF, and sends it back.
