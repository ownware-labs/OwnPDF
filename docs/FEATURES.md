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
| Scan to PDF | Yes | Yes | iL: phone camera linked by QR code. S: mobile app | Browser camera API + own code | 3 | Weak |

## Optimize

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Compress PDF | Yes | Yes | iL: extreme, recommended, less. S: basic, moderate (Pro), strong (Pro), estimated new size | PDFium WASM + @jsquash/jpeg + qpdf WASM | 2 | Weak |
| Compress to a target size | No | No | Not found as a tool on either site. Requested in the brief | Same as Compress, with a search loop | 2 | Weak |
| Repair PDF | Yes | No | iL: no options | qpdf WASM + PDFium WASM | 3 | Weak |
| OCR PDF | Yes | Yes | iL: standard or advanced (Pro), auto rotate, deskew, dewarp, output color, up to 3 languages. S: panel not opened | tesseract.js-core + @cantoo/pdf-lib + qpdf WASM | 3 | Weak |

## Convert to PDF

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| JPG, PNG, WebP, BMP, GIF, TIFF to PDF | JPG | Yes | iL: names only JPG; orientation, page size (fit, A4, US Letter), margin (none, small, big), merge all. S: page size, orientation, margins, separate PDFs | @cantoo/pdf-lib, utif2 for TIFF | 1 | Weak |
| Word to PDF | Yes | Yes | Panel not opened | LibreOffice WASM, the "Office pack" | 3 | Weak |
| Excel to PDF | Yes | Yes | Panel not opened | LibreOffice WASM, the "Office pack" | 3 | Weak |
| PowerPoint to PDF | Yes | Yes | Panel not opened | LibreOffice WASM, the "Office pack" | 3 | Weak |
| ODT, ODS, ODP to PDF | No | Yes | Panel not opened | LibreOffice WASM, the "Office pack" | 3 | Weak |
| RTF, TXT, CSV to PDF | No | Yes | Panel not opened | LibreOffice WASM, the "Office pack" | 3 | Weak |
| EPUB to PDF | No | Yes | Panel not opened | Own code + LibreOffice WASM | 3 | Weak |
| HTML to PDF | Yes | Yes | iL: website URL only. S: panel not opened | LibreOffice WASM | 3 | Weak |
| Apple Pages to PDF | No | Yes | Panel not opened | Own code: takes the PDF inside the file | 3 | Weak |
| ZIP to PDF | No | Yes | Panel not opened | fflate + the converters above | 3 | Done |

## Convert from PDF

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| PDF to JPG | Yes | Yes | iL: page to JPG or extract images, normal or high quality. S: converts at once, ZIP download | PDFium WASM | 1 | Weak |
| PDF to PNG | No | Yes | Panel not opened | PDFium WASM | 1 | Weak |
| Extract images | Part | Part | iL: a mode of PDF to JPG | PDFium WASM | 1 | Weak |
| PDF to Word | Yes | Yes | iL: no OCR, or OCR (Pro). S: basic, OCR (Pro) | PDFium WASM + own layout code + own DOCX writer | 3 | Weak |
| PDF to Excel | Yes | Yes | iL: no OCR or OCR (Pro), one sheet or multiple sheets | PDFium WASM + own layout code + own XLSX writer | 3 | Weak |
| PDF to PowerPoint | Yes | Yes | Panel not opened | PDFium WASM + own layout code + own PPTX writer | 3 | Weak |
| PDF to PDF/A | Pro | Yes | iL: levels 1b, 1a, 2b, 2u, 2a, 3b, 3u, 3a, allow downgrade | qpdf WASM + PDFium WASM + own code. Levels 2b, 2u and 3b | 3 | Weak |
| PDF to Markdown | Yes | No | iL: no options, labelled AI. Ours uses rules, not AI | PDFium WASM + own layout code | 3 | Weak |
| PDF to text | No | No | Requested in the brief | PDFium WASM + own layout code | 3 | Weak |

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
| Edit existing text | Pro | Pro | A separate "Edit" mode on both sites. Ours: write in the page, move, delete, size, color, font | Own code + qpdf WASM + PDFium WASM | 4 | Weak |
| PDF reader | No | Yes | S: view, print | pdf.js | 1 | Weak |

## Security and signing

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Protect PDF | Yes | Yes | iL: password, repeat password. S: same, 128-bit AES. Ours: 256-bit AES plus permissions | qpdf WASM | 2 | Weak |
| Unlock PDF | Yes | Yes | Panel not opened. Ours always asks for the password | qpdf WASM | 2 | Done |
| Redact PDF | Yes | Yes | iL: mark text, search text, mark pages. S: mark areas | Own code + qpdf WASM + PDFium WASM | 4 | Weak |
| Compare PDF | Yes | No | iL: text differences or content overlay, scroll sync, search, change report download | Own code + PDFium WASM | 3 | Weak |
| Sign PDF | Yes | Yes | iL: simple signature, only me or several people. S: draw, type or upload, initials, date, text, checkbox | Own drawing pad + @cantoo/pdf-lib + qpdf WASM | 2 | Weak |
| Certificate signature | Pro | No | iL: "Digital Signature" | Own code + WebCrypto (signs) + node-forge (opens certificate files) + qpdf WASM | 4 | Weak |
| Request signatures | Yes | Yes | iL: several people, by email. S: moved to Sign.com. Ours: several people, any or a fixed order, a message, six kinds of places | Own code, by file exchange + @cantoo/pdf-lib + qpdf WASM + PDFium WASM | 5 | Weak |

## General

| Feature | iLovePDF | Smallpdf | Options shown | Our library | Phase | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Batch processing | Yes | Yes | Add more files in most tools, ZIP result | Own code | 1 | Done |
| Send result to the next tool | Not checked | Yes | iL: result page not opened. S: "Or continue in" with a tool list | Own code | 1 | Done |
| Universal converter | No | Yes | S: one drop area, picks the converter by file type | Own code. The home page and the tool "Any files" both do this | 3 | Done |
| Saved workflows | Yes | No | iL: chain of tools, reusable. Ours: also as a file for another device | Own code | 5 | Weak |

## Not included

| Item | Site | Reason |
| --- | --- | --- |
| AI Summarizer, Translate PDF | iLovePDF | Owner decision: no AI features |
| AI Assistant, Chat with PDF, AI Summarizer, Translate PDF, Question Generator | Smallpdf | Owner decision: no AI features |
| Smart redact, automatic form field detection | iLovePDF | AI features |
| Google Drive, Dropbox and OneDrive import or export, share links, accounts | Both | Need a cloud service |
| Phone-to-browser scan by QR code | iLovePDF | Needs a relay server. Open OwnPDF on the phone and use its camera instead |
| HWP to PDF | Smallpdf | LibreOffice reads only the version of this format from 1996, and the one JavaScript reader names no source repository |
| Dewarp for OCR | iLovePDF | No suitable library reviewed yet |

OCR is included. It runs on the user's machine and only reads characters from a scan.

## Limits of the finished tools

Phase 1 was tested on 2026-12-23, Phases 2 and 3 on 2026-12-24, and Phases 4 and 5 on 2026-12-25. "Weak" in the tables means that one of these limits applies.

**All tools that write a PDF**

1. A digital signature in the original is no longer valid in the new file, because the file changed.
2. The new file has no password, also when the original had one. The result page says so. Protect is the only tool that sets one.
3. A file that its owner restricted needs the owner password before a tool changes it. The reader opens it without.
4. A file with a broken index is rebuilt and the result page says so. A file that is cut off in the middle opens only in Repair PDF.

**Merge**

5. The new file gets one bookmark for each source file. Bookmarks inside the source files are not kept.

**Images to PDF**

6. HEIC photos cannot be opened, because the known decoder has the LGPL license. Save them as JPG first.
7. An animated GIF or WebP gives one page with its first picture.

**Word, Excel, PowerPoint, web pages and books to PDF**

8. These tools need the "Office pack" with LibreOffice 24.8. It is 66 MB. The full ZIP file has it. On a website the app loads it when somebody opens one of these tools for the first time, and then keeps it for work without a network. A copy without the pack says so.
9. The pack has free fonts only. Arial, Times New Roman, Courier New, Calibri and Cambria get free fonts with the same widths, so lines end at the same place. Other fonts, such as Aptos or Segoe UI, get a font with other widths, so lines and pages can end at another place. Chinese and Japanese text uses one bundled font. Korean, Thai and Indian letters have no font and are missing.
10. Macros never run, and nothing is loaded from the web. A picture that a document links from the web is missing.
11. A file with a password must be unlocked in its own program first. The message says so.
12. A web page is a saved HTML file, or a ZIP file with its pictures. The app cannot take an address, because a browser page may not read other websites. Only basic layout stays: columns, flexible boxes and scripts do not work.
13. An EPUB book keeps its chapters, text and pictures. Styles that the book gives to classes are lost.
14. Files of Apple Pages, Numbers and Keynote work only when they hold a preview as PDF. Newer programs often leave it out. The message says so.
15. The pack needs a lot of memory. A phone can fail here with a message.

**Scan to PDF**

16. The paper must be lighter than the table. Without a clear edge the photo stays whole, and the result page says so. The corners cannot be moved by hand.
17. Curved pages are not made flat. A dark band at the edge of the paper can be cut off, and light grey boxes can become white.
18. The camera needs HTTPS or `localhost`. Photos from the device always work.

**Make text searchable (OCR)**

19. It reads printed English, Malay and simplified Chinese, and no handwriting. Small, pale or blurred letters give wrong words. The page keeps its look, because the words lie invisible over the picture.
20. Each language makes the work slower. A page that takes longer than 90 seconds is left out, and the result page names it.

**Repair PDF**

21. Pages that are missing in the file cannot come back. When a file is built again from its parts, pages can miss text, fonts or pictures, and bookmarks and form fields can be lost. The result page names these pages.
22. A file with a password that is damaged in its own key cannot be saved.

**PDF to Word, Excel, PowerPoint, text and Markdown**

23. A PDF knows only letters at places. The tools rebuild headings, paragraphs, lists, columns and tables from them with fixed rules. Simple documents convert well. A complex layout needs some work afterwards.
24. A scan has no text. Use "Make text searchable" first. The message says so.
25. Lines of the same length without a gap become one paragraph. Text from right to left is not supported. A title in capital letters with wide gaps between them can fall apart.
26. Word files do not keep backgrounds, drawings made of lines, clipped pictures or exact positions.
27. In Excel, a value such as "1.234" stays as it stands, because it can mean two different numbers. Tables on one sheet share the widths of the columns.
28. In PowerPoint, everything except level text becomes one picture in the background of the slide.
29. Markdown and text files leave out pictures.

**PDF to PDF/A**

30. The tool writes the levels 2b, 2u and 3b. It does not write level 1, and not level "a", because that level needs a description of the structure that no program can make reliably.
31. A page becomes a picture with hidden text when it uses a font that is missing or faulty, or something that PDF/A forbids and that cannot be taken out. The result page names these pages. Some older Chinese, Japanese and Korean files need a public table that the app does not have, so their pages become pictures too.
32. Form fields and comments become part of the page. Sticky notes stay. Scripts, sounds, videos and, below level 3b, attached files are taken out.
33. The official test program veraPDF 1.30 judged 17 new files that the tests made from 15 samples, at the levels 2b, 2u and 3b, and found no fault. Another file can still have a fault that no sample has. If a file must follow the standard for a court or an office, check it with veraPDF.

**Compare**

34. "Words" compares the text. It does not see changes of fonts or colors. Text that only runs on to the next page is no difference. A paragraph that moved to another place shows as removed and added. Scans need "Make text searchable" first.
35. "Look" compares page by page, so text that moved to another page shows as different. The tool has no search box for the text of the two files.
36. In the report, a letter that no bundled font has shows as "?".

**PDF to JPG, PNG and thumbnails**

37. Chinese text without its own font is drawn with one bundled font, so it can look different. Korean and rare letters without their own font can stay blank. The text inside a new PDF is not affected.
38. One picture can have 16,384 pixels on a side and 200 million pixels in total. A larger one is refused with a message.

**Extract images**

39. JPG pictures are saved without a change. All other pictures are saved as PNG, without their transparency.
40. Drawings made of lines are not pictures and are not saved.

**Reader**

41. Forms are shown, but the reader does not fill them in. The tool "Fill in a form" does that.
42. Printing sends each page as a picture with 200 dpi. The paper looks the same, but a "PDF printer" gives a file without text.

**Crop**

43. The part outside the frame is hidden, but it stays inside the file, as on the sites that we compared. The tool says so. Crop is not a way to remove private content. Use Redact for that.

**Compress**

44. Only pictures get smaller, and the file is packed again. Text, lines and fonts stay as they are, so a file without large pictures saves little. The result page shows both sizes.
45. Black-and-white scans with one bit for each pixel, pictures with inverted or masked colours, and pictures in print colours (CMYK) stay as they are.
46. A target size can be out of reach. Then the tool gives the smallest file that it can make and says so. The tool tries several levels, so this takes about seven times longer than one level: 77 seconds instead of 11 for 20 scanned pages with 300 dpi on a desktop PC.

**Edit, Sign, Watermark, Page numbers and Create a form**

47. The bundled fonts have Latin, Greek, Cyrillic, Chinese and Japanese letters. Text in Korean, Thai, Arabic, Hebrew, Hindi and other scripts, and emoji, is refused, and the message names the missing letter. In the fonts "Plain", "Book" and "Typewriter", a line with letters outside Western Europe, such as Polish, Turkish or Greek, is written in one plain font.
48. Highlight draws a rectangle. It does not follow the lines of the text.
49. New marks lie on top of the page. To change text that is already in the PDF, use "Edit text".
50. A mark cannot be changed any more after the file is saved and opened again.
51. A page that is cropped keeps the content outside its visible part in the file, but after these tools that content no longer appears when somebody makes the visible part larger again.

**Edit text**

52. A click on a text opens its whole paragraph, and the lines break again while you write. The rest of the page stays where it is, so a longer paragraph can cover what is below it. The tool makes no new hyphens.
53. Text in scans and pictures, and text that stands at an angle on the page, cannot be changed. Some older Chinese, Japanese and Korean files need a public table that the app does not have. Their text cannot be changed either, and the message says so.
54. A PDF often holds only the letters that it uses. A word with a letter that its font does not have is written with a similar bundled font, and the result page names the word.
55. Links and comments do not move with the text. A changed paragraph loses its mark for screen readers.
56. A deleted text is gone from the page, but this tool does not search the rest of the file for it. Use Redact for private content.

**Redact**

57. Text, pictures and lines below a marked area are deleted from the file, and the tool reads the new file to check this before it gives it to you. The same text on another page, or beside the marked area, stays. Use the search to mark every place.
58. The box shows how long the removed text was. The list of letters inside a font can show which letters the document used.
59. Comments, hidden text, attached files, scripts, the document information and the marks for screen readers are always taken out, and so are links that touch a marked area. Answers in a form become part of the page. Bookmarks go too, unless you keep them. Data that a camera wrote into a photo stays when no marked area touches the photo.
60. A page becomes one picture when a marked area lies on something that cannot be cut, such as a repeated pattern or a slanted line. The result page names these pages. Their other text stays searchable below the picture.
61. The search cannot read scans. Use "Make text searchable" first, or mark the area by hand. Check a scan with your own eyes, because the text recognition can miss a word.

**Fill in a form**

62. One answer uses one font. An answer that mixes Chinese with letters such as Polish or Turkish is refused. Calculations and checks that a form runs in Adobe Reader do not run here. Forms that exist only in the old XFA format have no fields that the tool can find. Signature fields and buttons are left out.
63. On a phone, zoom in to reach small fields.

**Create a form**

64. There are text fields, check boxes, "choose one" groups and lists. Fields that are already in the file stay, but the tool does not change them.

**Flatten**

65. The choice "The whole page" makes one picture of each page. Nobody can select or search the text any more, and links are gone.
66. The words inside a sticky note are not printed on the page. Only its icon stays. A note without its own icon stays a comment.

**Protect**

67. The password to open a file is strong: 256-bit AES. The limits for printing, copying and changing are only a request. Some PDF programs do not respect them.

**Sign**

68. A signature is a picture on the page, the same as on paper. It is not a certificate and does not prove who signed or that the file did not change. The tool says so. Use "Certificate signature" for that.

**Certificate signature**

69. The certificate must be a file that ends with .p12 or .pfx. A certificate on a smart card or USB key, or in the certificate store of the system, cannot be used, because a web page cannot reach it.
70. The time in the signature comes from the clock of your device. There is no trusted time stamp, and the tool does not ask if a certificate was withdrawn, because both need an online service.
71. A certificate that you make here shows that nobody changed the file after you signed. It does not prove your name. PDF readers show a warning until a person decides to trust it. They do the same for each certificate authority that they do not know.
72. Signatures that are already in the file stay valid. A file with a password or with damage must be written again before it can be signed, so the tool refuses it when it already has a signature. All other tools write a new file, and a signature in the original no longer counts there.
73. The tool counts the signatures of a file, but it does not check them. It respects a signature that forbids later changes. It does not read special wishes of a signature field, such as a fixed reason or a list of fields to lock.
74. A visible signature can break the rules of PDF/A, because its font may not be part of the file. Turn off "Show the signature on a page" for a PDF/A file.
75. OpenSSL confirms the signatures in the tests, with RSA keys and with the elliptic curves P-256, P-384 and P-521. pyHanko, a separate checker for PDF signatures, confirmed 24 signed files on 2026-12-27, with up to three signatures in one file, and refused the changed copies. They were not opened in Adobe Reader.

**Request signatures and Sign a request**

76. OwnPDF sends nothing. You send the file yourself, and it goes from one person to the next. There are no reminders. Every PDF program shows the places, but only OwnPDF fills them in, so each person opens it in a browser.
77. The people sign one after another in the same file. Two copies that were signed at the same time cannot be joined.
78. Nothing proves who signed. A name is what the sender wrote, and the date comes from the clock of the device. There is no record of events. The signatures are pictures and do not protect the file against changes. For that, sign the finished file with a certificate.
79. Everybody who has the file can read the names, the message and the times of signing until the last person has signed. After that they are gone from the file.
80. A request stops when somebody removes, moves or flattens its pages. It can have up to 20 people and 500 places.

**Saved workflows**

81. A tool that needs a person for each file cannot be a step: Organize, Crop, the editors, forms, signatures, Redact, Compare, Read and Unlock. Protect and PDF/A can only be the last step. Word, Excel, PowerPoint and web pages to PDF can only be the first one. A workflow has up to 20 steps.
82. You get only the files of the last step. When one step fails, the run stops with its name and makes no file.
83. Workflows are in this browser only. They are gone when you clear its data, and a private window may not keep them. "Save as a file" makes a copy for another device.

**Browsers and languages**

84. The app is tested in current versions of Chromium, Firefox and WebKit, the engine of Safari. Browsers that are more than about two years old may fail. Images, Scan, PDF to Word, PDF to PowerPoint, Redact, Edit text, Cancel, printing and workflows with pictures were not run in WebKit, because its Windows build lacks a function that Safari has. Nothing was tested on a real iPhone or Mac.
85. The Chinese screen text uses the font of the device.
86. The size of a file is limited by the memory of the browser. On a desktop PC, a PDF of 990 MB with 660 pages opened in 1.4 seconds and was rotated in 32 seconds. A browser also keeps each result in a part of the free storage. When that part is full, the app says that the result does not fit. Item 93 has the numbers for a phone.

**Android app (in work, not released yet)**

87. The app has no permission for the internet, so Android itself stops every connection. The page, all tools, the fonts and the OCR data are in the APK.
88. Word, Excel, PowerPoint and web pages to PDF and "Any file to PDF" are not in the app: they need LibreOffice, and Android's WebView has no shared memory for it. PDF to Word, Excel and PowerPoint are there.
89. Files are saved in the Downloads folder of the phone. The app sees only the files that a person picks or sends to it with "Open with" or "Share". Such a file takes the place of the open work, and the app must copy it first. When a large file does not fit, the app says so. "Choose files" in the app needs no copy, so it takes larger files.
90. A shared file stays in the cache of the app, because the other app can need it for a while. The app deletes it at its first start after one day. A PDF with a password goes to the print window of Android as a copy without it. The app deletes this copy when the window closes.
91. When Android updates its WebView, it stops every app that shows a page, also this one. Android can also stop the app when it is in the background for a long time. An unfinished job is then lost. The original files are unchanged.
92. Tested on a virtual phone with Android 16 and WebView 159: the browser tests ran inside the app, for all 37 tools that it has, with small, long, scanned, locked, damaged and Chinese files. 197 passed and 5 were left out, because they change the browser itself, use its own print window, or need LibreOffice. Sharing, "Open with", the preview of the print window and the camera were tested by hand. A real printer and a real phone were not tested yet.
93. Large files on the same virtual phone, with 4 GB of memory: a scan of 200 MB and 200 pages was rotated in 15 seconds, compressed in 28 and protected in 25, with up to 2 GB of memory. A scan of 420 MB and 400 pages opened with "Choose files" and was rotated in 37 seconds, with 2.4 GB. From another app, 200 MB opened and 420 MB did not. This limit depends on the storage of the phone. The virtual phone has only 6 GB.
