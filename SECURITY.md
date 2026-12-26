# Security

## Report a problem

Use "Report a vulnerability" in the Security tab of this repository. The report stays private until a fix is ready. Do not open a public issue for it, and do not attach private documents.

Fixes go into the newest release only.

## What OwnPDF promises

- **No upload.** Files are read and written inside the browser. A Content Security Policy blocks requests to other hosts, and the browser tests check for them.
- **No tracking.** There is no telemetry, no account and no cookie. Only the language, the color choice and the workflows that you save are stored on the device.
- **Passwords are not kept.** They stay in memory while a file is open. OwnPDF never guesses a password.
- **No scripts from PDF files.** JavaScript inside a PDF is never run.
- **No macros and no web content from Office files.** The LibreOffice in the Office pack has no part that runs macros and no part that loads from the web. Tests check both.
- **OCR runs on the device.** The language data is part of the app.
- **Redacted content is really gone.** Redact deletes the marked text, pictures and lines from the file, reads the new file again and stops when something is still there. Tests search the new file for the removed words, also with text recognition.
- **Your signing key stays with you.** Certificate signature opens your certificate file in memory and gives the key to the cryptography of the browser, in a form that nobody can read out again. OwnPDF never stores the key or its password, and forgets both when you leave the tool.
- **Workflows have no passwords.** A saved workflow keeps the settings of its tools and the pictures for watermarks, never a password or a document. A workflow file or a signature request from somebody else is checked strictly before OwnPDF uses it.
- **Deleted pages are really gone.** A test searches the new file for the text of the deleted page.
- **The launcher answers this computer only.** It listens on `localhost` and gives out only the `app` folder.
- **The Android app has no permission for the internet.** Android itself stops every connection. The app sees only files that you pick or send to it. A file that you share waits in the private storage of the app, which deletes it at its first start after one day. A copy for the print window is deleted when that window closes.

## What it cannot promise

- PDF files are complex, and the engines (PDFium, qpdf, pdf.js, Tesseract and LibreOffice) can have bugs. They run as WebAssembly or JavaScript inside the browser's sandbox.
- Browser extensions can read pages and files that you open. Use a clean browser profile for very private documents.
- If you use OwnPDF from a website, you trust that host to give you the real app. Your own copy from the ZIP file avoids this. Each release has a SHA-256 checksum.
- Repair opens damaged files. It shows only what it finds, and it can miss parts of a file. Keep the original.
- Removing a page is not the same as redaction. Crop only hides content, and a shape on top of text does not remove the text. "Edit text" is for corrections, not for private content. Use Redact, look at every page of the result, and read its limits in [docs/FEATURES.md](docs/FEATURES.md).
- "Protect" encrypts a file with 256-bit AES. Limits such as "no printing" are only a request to the reader program.
- A drawn or typed signature is a picture. It does not prove who signed.
- A signature request is a normal PDF. The names, the message and the times of signing are in it until the last person has signed, and everybody who has the file can read and change them. A request is as safe as the way that you send it.
- A certificate signature proves as much as its certificate. One that you make yourself does not prove your name. OwnPDF does not check signatures that other people made.
