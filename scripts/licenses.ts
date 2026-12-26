import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Checks the license of every direct and indirect package, and writes THIRD_PARTY_LICENSES.md for the packages that ship with the app.
 * With --check it only compares the file, and fails when it is old.
 */

const SHIPPED = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Zlib', 'OFL-1.1']);
/** Tools that only build or test the app. No part of them is in the release. */
const TOOLS = new Set([...SHIPPED, 'BlueOak-1.0.0', 'CC-BY-4.0', 'CC0-1.0', 'MPL-2.0', 'Python-2.0', 'Unlicense']);

/** Libraries inside the WebAssembly files. npm does not know them. Their texts are in the "licenses" folder. */
const INSIDE: [string, string, string, string][] = [
  ['qpdf 12.2.0', 'Apache-2.0', '@neslinesli93/qpdf-wasm', 'qpdf-NOTICE.md'],
  ['libjpeg-turbo', 'IJG and BSD-3-Clause and Zlib', '@neslinesli93/qpdf-wasm, @embedpdf/pdfium', 'libjpeg-turbo.md'],
  ['MozJPEG', 'IJG and BSD-3-Clause and Zlib', '@jsquash/jpeg', 'mozjpeg.md'],
  ['Independent JPEG Group code', 'IJG', '@neslinesli93/qpdf-wasm, @embedpdf/pdfium, @jsquash/jpeg, tesseract.js-core', 'libjpeg-ijg.txt'],
  ['zlib', 'Zlib', '@neslinesli93/qpdf-wasm, @embedpdf/pdfium, tesseract.js-core', 'zlib.txt'],
  ['FreeType', 'FTL', '@embedpdf/pdfium', 'freetype.txt'],
  ['Anti-Grain Geometry 2.3', 'AGG permissive', '@embedpdf/pdfium', 'agg23.txt'],
  ['Little CMS', 'MIT', '@embedpdf/pdfium', 'lcms2.txt'],
  ['libpng', 'libpng-2.0', '@embedpdf/pdfium, tesseract.js-core', 'libpng.txt'],
  ['ICU', 'Unicode-3.0', '@embedpdf/pdfium', 'icu.txt'],
  ['Abseil', 'Apache-2.0', '@embedpdf/pdfium', 'abseil.txt'],
  ['Leptonica', 'BSD-2-Clause', 'tesseract.js-core', 'leptonica.txt'],
  ['LibTIFF', 'libtiff', 'tesseract.js-core', 'libtiff.txt'],
  ['libwebp', 'BSD-3-Clause', 'tesseract.js-core', 'libwebp.txt'],
  ['GIFLIB', 'MIT', 'tesseract.js-core', 'giflib.txt'],
  ['OpenLibm', 'MIT and ISC and BSD-2-Clause and FDLIBM', 'tesseract.js-core', 'openlibm.txt'],
];

/** Libraries that only the Android app has. Gradle brings them. The first one takes its version from the plugin. */
const kotlin = /org\.jetbrains\.kotlin\.android"\) version "([\d.]+)"/.exec(readFileSync('android/build.gradle.kts', 'utf8'))![1];
const ANDROID: [string, string, string][] = [
  [`Kotlin standard library ${kotlin}`, 'Apache-2.0 and BSD-3-Clause and BSL-1.0', 'kotlin.txt'],
  ['JetBrains annotations 13.0', 'Apache-2.0', 'jetbrains-annotations.txt'],
];

/** Packages that name a license, but forgot to add its text. Look at the package again when its version changes. */
const WITHOUT_TEXT: Record<string, string> = {
  'brotli 1.3.3': 'brotli-js.txt', 'dfa 1.2.0': 'dfa.txt',
  '@tesseract.js-data/eng 1.0.0': 'tessdata.txt', '@tesseract.js-data/msa 1.0.0': 'tessdata.txt', '@tesseract.js-data/chi_sim 1.0.0': 'tessdata.txt',
};

interface Package { version: string; license?: string; dev?: boolean; devOptional?: boolean; optional?: boolean }
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, Package> };
const packages = Object.entries(lock.packages).filter(([path]) => path !== '').map(([path, info]) => ({ path, name: path.slice(path.lastIndexOf('node_modules/') + 13), ...info, ships: !info.dev && !info.devOptional && !info.optional }));

const allowed = (license: string | undefined, list: Set<string>): boolean => {
  if (!license) return false;
  const text = license.replaceAll(/[()]/g, '');
  return text.split(' OR ').some((choice) => choice.split(' AND ').every((part) => list.has(part.trim())));
};
const bad = packages.filter((entry) => !allowed(entry.license, entry.ships ? SHIPPED : TOOLS));
if (bad.length) {
  console.error(`License not on the allow list:\n${bad.map((entry) => `  ${entry.name} ${entry.version}: ${entry.license ?? 'none'}`).join('\n')}`);
  process.exit(1);
}

const isLicense = (name: string) => /^(licen[cs]e|notice|copying|copyright)/i.test(name);
const read = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n').trim();
const block = (title: string, text: string) => `### ${title}\n\n\`\`\`\`text\n${text}\n\`\`\`\`\n`;

const shipped = packages.filter((entry) => entry.ships).sort((a, b) => a.name.localeCompare(b.name));
const texts = shipped.map((entry) => {
  const title = `${entry.name} ${entry.version}`;
  const files = readdirSync(entry.path).filter(isLicense);
  if (!files.length) {
    if (!WITHOUT_TEXT[title]) throw new Error(`${title} has no license file. Find its text and add it to the "licenses" folder.`);
    return block(title, read(join('licenses', WITHOUT_TEXT[title])));
  }
  return block(title, files.map((file) => read(join(entry.path, file))).join('\n\n----\n\n'));
});
const reader = ['cmaps', 'iccs', 'standard_fonts', 'wasm'].flatMap((dir) => readdirSync(join('node_modules/pdfjs-dist', dir)).filter(isLicense).map((file) => block(`pdf.js: ${dir}/${file}`, read(join('node_modules/pdfjs-dist', dir, file)))));

const page = `# Third-party licenses

OwnPDF is made by OwnWare Labs and has the Apache-2.0 license. It contains the packages below.
\`npm run licenses\` writes this file. Do not edit it by hand.

## Packages in the app

| Package | Version | License |
|---|---|---|
${shipped.map((entry) => `| ${entry.name} | ${entry.version} | ${entry.license} |`).join('\n')}

## Libraries inside the WebAssembly files

| Library | License | Inside |
|---|---|---|
${INSIDE.map(([name, license, where]) => `| ${name} | ${license} | ${where} |`).join('\n')}

This software is based in part on the work of the Independent JPEG Group.
Portions of this software are copyright The FreeType Project (www.freetype.org). All rights reserved.

## Libraries in the Android app

| Library | License |
|---|---|
${ANDROID.map(([name, license]) => `| ${name} | ${license} |`).join('\n')}

## Office pack

The full ZIP also has the folder \`app/office\`. It holds LibreOffice 24.8 (MPL-2.0) as a WebAssembly file, with its own libraries and fonts.
The licenses are in \`app/office/licenses\`, and in \`licenses/office\` in the source. \`SOURCE.md\` there says where its source code is.

## Fonts in the files that you make

New text in a PDF uses fonts of the list above, and the new file holds the letters that it needs. A PDF/A file holds the free fonts of PDFium for Helvetica, Times, Courier, Symbol and ZapfDingbats. Their license stands below as \`pdf.js: standard_fonts/LICENSE_FOXIT\`.

## License texts

${[...texts, ...INSIDE.map(([name, , , file]) => block(name, read(join('licenses', file)))), ...ANDROID.map(([name, , file]) => block(name, read(join('licenses', file)))), ...reader].join('\n')}`;

const target = 'THIRD_PARTY_LICENSES.md';
if (process.argv.includes('--check')) {
  if (!existsSync(target) || read(target) !== page.trim()) {
    console.error(`${target} is old. Run "npm run licenses" and commit the result.`);
    process.exit(1);
  }
} else {
  writeFileSync(target, page);
}
console.log(`${packages.length} packages checked, ${shipped.length} of them ship with the app.`);
