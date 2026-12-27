# User guide

This guide explains how to start OwnPDF, how every tool works, and what to do when something goes wrong. [FEATURES.md](FEATURES.md) lists the exact limits.

- [Start](#start)
- [The basics](#the-basics)
- [Organize](#organize)
- [Improve](#improve)
- [Turn into PDF](#turn-into-pdf)
- [Turn PDF into](#turn-pdf-into)
- [Read and edit](#read-and-edit)
- [Protect and sign](#protect-and-sign)
- [Repeat work](#repeat-work)
- [On a phone](#on-a-phone)
- [Keys](#keys)
- [When something goes wrong](#when-something-goes-wrong)

## Start

### On a computer

The [Releases page](https://github.com/ownware-labs/OwnPDF/releases) has two ZIP files:

| File | Content |
| --- | --- |
| `OwnPDF-<version>.zip` | All tools except those that turn Office files and web pages into PDF |
| `OwnPDF-<version>-full.zip` | All tools. The Office tools need about 1.5 GB of free memory |

1. Download one of them and extract the whole ZIP file.
2. Windows: double-click `OwnPDF.cmd`. Mac: right-click `OwnPDF.command` and choose Open. Linux: run `sh OwnPDF.command`.
3. Your browser opens `http://localhost:5236/`. Keep the small window open while you work. Close it to stop OwnPDF.

If another program uses this address, start OwnPDF with another number: `OwnPDF.cmd -Port 5237` on Windows, or `sh OwnPDF.command 5237` on Mac and Linux.

After the first start, the browser keeps the whole app. "Works offline" at the top of the page tells you when it is ready.

### On Android

Download `OwnPDF-<version>.apk` with your phone and open it. The [README](../README.md#use-it-on-android) has the steps. [On a phone](#on-a-phone) tells you what is different there.

## The basics

![The start page with the tools in groups](images/home.png)

Every tool works in the same way:

1. **Choose a tool, or choose files first.** When you start with "Choose files", OwnPDF shows only the tools that fit them. You can also drop files anywhere on the page.
2. **Arrange and set.** Your pages lie on a green mat, drawn to scale. The settings are beside it.
3. **Press the yellow button.** A long job shows its progress, and you can cancel it at any time.
4. **Download.** Several new files come as one ZIP file, or one by one.

![Three files in the Merge tool](images/merge.png)

Your original files never change. OwnPDF opens each new PDF again and counts its pages before it says "Opens correctly".

**Continue with this result** gives the new file to another tool, so you do not have to download it in between. **Back to the pages** returns to your settings.

**Pages in a text field:** write `1, 5-8, 12-` for page 1, pages 5 to 8, and page 12 to the end.

**Several files at once:** most tools take as many files as you like and use the same settings for all. Split, Extract pages, Delete pages, Crop, Read, the editors, the form tools, the signature tools and Redact take one file at a time. Compare takes two.

**Files with a password:** OwnPDF asks for the password when you open them. The new file has no password, and the result page reminds you of that. Use Protect to set a new one.

**Language and colors:** choose English, Bahasa Malaysia or Simplified Chinese at the top right. The button beside it changes between light and dark.

## Organize

### Merge

Joins PDF files and images into one PDF. Put the files in order with the arrows, by dragging, or with "Sort by name". Open "Pages" to see the single pages. You can fit every page to A4, add a bookmark for each file, and start each file on a right-hand page for double-sided printing.

### Split

Makes several files from one. There are four ways: cut where you choose with the lines between the pages, cut after every few pages, take page ranges such as `1-3, 4-10`, or keep each file under a size.

### Extract pages

Saves the pages that you select, as one file or as one file for each page. Click pages, or write their numbers.

### Delete pages

Select the pages to remove. The new file does not contain them any more.

### Organize pages

Move, rotate, duplicate or remove pages, also from several files. Drag a page to a new place, or select pages and use the buttons.

### Rotate

Turns a whole file or all files. To turn one page, open "Pages" and click it.

### Crop

Drag on the page to draw the part to keep, or write the distances in millimeters. It works for all pages together or for each page on its own. The rest is only hidden and stays in the file. Use [Redact](#redact) to remove private content.

## Improve

### Compress

Makes the pictures in a PDF smaller. Text and lines stay sharp. Choose one of three levels, or a largest size in MB, for example for an email. A file without large pictures saves little.

### Make text searchable

Reads the words in scans and photos (OCR), so that you can search and copy them. The page keeps its look. Choose only the languages that are in the file: English, Malay or Simplified Chinese. It does not read handwriting.

### Repair PDF

Opens damaged files and saves every page that is still there. The result page names pages that are lost or not complete. Keep the original.

## Turn into PDF

### Images

JPG, PNG, WebP, BMP, GIF and TIFF become pages. Choose the page size, the direction and the margin, and one PDF for all images or one for each. For iPhone photos in HEIC format, save them as JPG first.

### Scan to PDF

Take photos of paper pages with the camera, or choose photos. OwnPDF finds the paper, makes it straight and cleans it. Put the paper on a dark table, so that its edge is clear. "Done" closes the camera when all photos are pages.

### Word to PDF

Takes Word, OpenDocument text, RTF and text files. It can make bookmarks from the headings.

### Excel to PDF

Takes Excel, OpenDocument and CSV tables. Choose "As the file prints", or one page for each sheet, so that nothing is cut.

### PowerPoint to PDF

Takes PowerPoint and OpenDocument presentations. Speaker notes and hidden slides are optional.

### Web page or e-book

Takes a web page that you saved as an HTML file, a ZIP file with the page and its pictures, or an EPUB book. It cannot open a web address.

### Any files

Takes all these types together, also inside a ZIP file, and makes one PDF from all or one from each.

> Word, Excel, PowerPoint, "Web page or e-book" and "Any files" use LibreOffice. They need the full ZIP, and OwnPDF loads LibreOffice once, when you open the first of these tools. Fonts that LibreOffice does not have are replaced, so look at the result.

## Turn PDF into

### PDF to Word

Writes headings, paragraphs, lists, tables and pictures into a Word document. Simple documents convert well. A complex layout needs some work afterwards.

### PDF to Excel

Takes the tables: each on its own sheet, all on one sheet, or the whole text of each page.

### PDF to PowerPoint

Each page becomes a slide. You can change the text. Everything else on the page is one picture behind it.

### PDF to text

"As you read it" gives whole paragraphs. "As it stands on the page" keeps each line in its place.

### PDF to Markdown

Writes headings, lists and tables as Markdown.

### PDF to PDF/A

Makes a file for long storage. Choose level 2b for most files, 2u when all text must be searchable, or 3b to keep attached files.

### JPG or PNG

Makes one picture from each page, with 96, 150 or 300 dpi. Leave "Pages" empty for all pages.

### Pictures inside it

Saves the pictures that are stored in a PDF, each one once and in its original size.

> A scan has no text. Use [Make text searchable](#make-text-searchable) before you turn a scan into Word, Excel or text.

## Read and edit

### Read

Shows a PDF. You can search, zoom, turn the view and print.

### Edit

Adds text, pictures, shapes, lines, drawings, highlights and comments. Choose a tool above the page, then click on the page or drag. Select something to move it, change it or delete it. "Put on every page" repeats it. After you save the file, these marks are part of the page and cannot be changed again.

### Edit text

Changes text that is already in the PDF. Click a text and type. Drag it to move it. Lines break again inside the paragraph, but the rest of the page stays where it is.

### Fill in a form

Fill in the fields on the page and save. "Make the answers fixed" stops later changes in a PDF reader. When a file has no fields, write on it with [Edit](#edit).

### Create a form

Put text fields, check boxes, "choose one" groups and lists on a page. Give each field a name, and mark the ones that must be filled in.

### Page numbers

Choose the place, the text (for example `Page {n} of {p}`), the first number and the pages. "Mirror on even pages" keeps the numbers on the outer side of a book.

### Watermark

Puts a text or a picture over or under the pages, once or nine times on each page.

### Flatten

Makes form answers and comments a fixed part of the page. "The whole page" turns each page into one picture, so nobody can select or search the text.

## Protect and sign

### Protect

Sets a password that is needed to open the file, or limits for printing, copying and changing, or both. The password is strong. Nobody can open the file without it, and OwnPDF does not store it. The limits are only a request, and some programs ignore them.

### Unlock

Removes a password that you know. OwnPDF does not guess or break passwords.

### Redact

Removes private content for good. This is not a black box on top of the text: the text itself is deleted.

![The Redact tool with seven marked words](images/redact.png)

1. Mark the text or an area. "Find text" marks a word on all pages. Other buttons mark e-mail addresses, web addresses, and phone, ID and account numbers.
2. Look at every page. The search can miss a word, and it cannot read scans.
3. Press "Remove what is marked". OwnPDF deletes the content, reads the new file again, and stops when something is still there.
4. Look at the new file before you send it.

### Sign

Draw your signature, type your name, or use a photo of your signature. Put it on the page, with initials, a date or text if you need them. This is a picture, the same as on paper. It does not prove who signed.

### Certificate signature

Signs with a certificate file (`.p12` or `.pfx`). PDF readers then show who signed, and if somebody changed the file later. You can also make your own certificate. It proves that nobody changed the file, but it does not prove your name. Sign last, because every other tool writes a new file and breaks the signature.

### Request signatures

Asks other people to sign.

1. Add the people, and choose if they sign in a fixed order.
2. Choose a person and a tool, and click where this person must sign.
3. Make the request and **send the file yourself**. OwnPDF sends nothing.

### Sign a request

Open the file that you received, choose your name, and fill in your places. "Next place" finds the empty ones. Then send the file to the next person, or back to the sender when everybody has signed. Only one person at a time can work on it, because two copies cannot be joined.

### Compare

Choose the old file first, then the new one. "The words" finds new, removed and changed text. "How the pages look" also finds other pictures, colors and lines. You can save a report as PDF.

## Repeat work

### Make a workflow

A workflow runs several tools one after another, for example "Make text searchable", then "Compress", then "Page numbers".

1. Press "New workflow", choose the steps and set each one.
2. Give it a name and save it. It appears on the start page.
3. Open it, add files and run it.

A step works alone, so tools that need you for each file cannot be a step. OwnPDF never stores a password: it asks for it at each run. Workflows are only in this browser. "Save as a file" makes a copy for another device, and "Open a workflow file" reads it there.

## On a phone

<img src="images/android.png" alt="The Rotate tool in the Android app" width="300">

- The Android app has all tools except the five that need LibreOffice.
- "Download" saves in the Downloads folder. "Share" gives the file to another app.
- In another app, use "Open with" or "Share" to send a PDF to OwnPDF.
- "Choose files" takes larger files than "Open with", because it needs no copy.
- The app cannot use the internet, so it does not tell you about new versions. Look at the Releases page from time to time, and install the new APK over the old one. Your settings and workflows stay.
- On other phones, open OwnPDF in the browser from a web host. The camera and offline use need HTTPS.

## Keys

| Key | What it does |
| --- | --- |
| Shift and click | Selects all pages from the last one to this one |
| Arrow keys | Move the selected mark by one point, with Shift by ten |
| Delete | Removes the selected mark |
| Enter | Writes in the selected text |
| Esc | Ends the current tool in an editor |
| Ctrl+Z, Ctrl+Y | Undo and redo in the editors. On a Mac, use Cmd |

"Mark text" in Redact needs a mouse or a finger. With the keyboard, use the search or "Mark area".

## When something goes wrong

| Message or problem | What to do |
| --- | --- |
| This file is damaged | Copy or download it again. If OwnPDF finds pages in it, open it with [Repair PDF](#repair-pdf) |
| This file has no text | It is a scan. Use [Make text searchable](#make-text-searchable) first |
| The owner restricted this file | You can read it. To make a new file from it, you need the owner password |
| The browser ran out of memory | Close other tabs, or work with fewer or smaller files |
| The result does not fit on this device | Free some space, or work with fewer or smaller files |
| This copy of OwnPDF has no Office tools | Download the ZIP file whose name ends with `full` |
| The Office tools could not start | Close other tabs. They need about 1 GB of free memory |
| The camera is not allowed | Allow it in the settings of your browser or phone |
| No font here has one of the letters | OwnPDF writes Latin, Greek, Cyrillic, Vietnamese, Chinese and Japanese text only. Remove the letter |
| The page does not open after you closed the small window | Start OwnPDF again. If your browser kept the app, it also opens without it |
| Your workflows are gone | Somebody cleared the data of the browser. Open the copy that you saved as a file |

Did you find a fault? [Open an issue](https://github.com/ownware-labs/OwnPDF/issues) and say which tool, browser and file type you used. Never attach a private document. For a security problem, read [SECURITY.md](../SECURITY.md).
