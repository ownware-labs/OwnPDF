import { qpdf } from './qpdf.ts';

/** A small check of PDF/A files that shares no code with the app. It finds the most common faults. The full judge is veraPDF. */

type Dict = Record<string, unknown>;
interface Entry { value?: unknown; stream?: { dict: Dict; data?: string } }

const FORBIDDEN_KEYS = ['/AA', '/JS', '/OpenAction', '/AcroForm', '/XFA', '/Perms', '/PS', '/TR', '/HTP', '/OPI', '/Ref', '/Alternates', '/Requirements', '/NeedsRendering', '/PresSteps', '/CIDSet'];
const FORBIDDEN_ACTIONS = ['/Launch', '/Sound', '/Movie', '/ResetForm', '/ImportData', '/JavaScript', '/Hide', '/SetOCGState', '/Rendition', '/Trans', '/GoTo3DView', '/SubmitForm', '/GoToE'];
const isDict = (value: unknown): value is Dict => typeof value === 'object' && value !== null && !Array.isArray(value);

export async function archiveFaults(bytes: Uint8Array, level: '2b' | '2u' | '3b'): Promise<string[]> {
  const { text } = await qpdf({ 'in.pdf': bytes }, ['--json=2', '--json-key=qpdf', '--json-key=pages', '--json-stream-data=inline', '--decode-level=generalized', 'in.pdf']);
  const { qpdf: [, all], pages } = JSON.parse(text) as { qpdf: [object, Record<string, Entry>]; pages: { object: string }[] };
  const objects = new Map(Object.entries(all).map(([key, entry]) => [key.replace('obj:', ''), entry]));
  const get = (value: unknown): unknown => {
    const entry = typeof value === 'string' && / \d+ R$/.test(value) ? objects.get(value) : null;
    return entry ? (entry.stream?.dict ?? entry.value) : value;
  };
  const dict = (value: unknown): Dict => { const found = get(value); return isDict(found) ? found : {}; };
  const list = (value: unknown): unknown[] => { const found = get(value); return Array.isArray(found) ? found : []; };
  const data = (value: unknown): Buffer => Buffer.from(objects.get(String(value))?.stream?.data ?? '', 'base64');
  const faults: string[] = [];
  const need = (good: boolean, fault: string): void => { if (!good) faults.push(fault); };

  const head = Buffer.from(bytes.slice(0, 20)).toString('latin1');
  need(/^%PDF-1\.7\n%[\x80-\xff]{4}/.test(head), 'the first lines');
  need(!/[^\r\n]endstream\s+endobj/.test(Buffer.from(bytes).toString('latin1')), 'the line break after a stream');
  const trailer = all.trailer!.value as Dict;
  need(Array.isArray(trailer['/ID']) && !trailer['/Encrypt'], 'the trailer');
  const root = dict(trailer['/Root']);
  const xmp = data(root['/Metadata']).toString('utf8');
  need(xmp.includes(`<pdfaid:part>${level[0]}</pdfaid:part>`) && xmp.includes(`<pdfaid:conformance>${level[1]!.toUpperCase()}</pdfaid:conformance>`), 'the description');
  const [intent] = list(root['/OutputIntents']);
  need(list(root['/OutputIntents']).length === 1 && dict(intent)['/S'] === '/GTS_PDFA1' && data(dict(intent)['/DestOutputProfile']).toString('latin1', 36, 40) === 'acsp', 'the output intent');
  need(!dict(root['/Names'])['/JavaScript'] && (level === '3b' || (!dict(root['/Names'])['/EmbeddedFiles'] && !root['/AF'])), 'the names');
  if (root['/OCProperties']) need(typeof dict(dict(root['/OCProperties'])['/D'])['/Name'] === 'string', 'the layers');

  const visit = (value: unknown, where: string): void => {
    if (Array.isArray(value)) return value.forEach((part) => visit(part, where));
    if (!isDict(value)) return;
    for (const key of FORBIDDEN_KEYS) need(!(key in value), `${key} in ${where}`);
    need(!FORBIDDEN_ACTIONS.includes(String(value['/S'])), `${String(value['/S'])} in ${where}`);
    need(value['/Interpolate'] !== true && !JSON.stringify(value['/Filter'] ?? '').match(/LZW|Crypt/), `a picture setting in ${where}`);
    Object.values(value).forEach((part) => visit(part, where));
  };
  for (const [ref, entry] of objects) visit(entry.stream?.dict ?? entry.value, ref);

  for (const page of pages) {
    const own = dict(page.object);
    for (const comment of list(own['/Annots']).map(dict)) {
      need(['/Link', '/Text'].includes(String(comment['/Subtype'])) && (Number(comment['/F']) & 0b100111) === 4 && (comment['/Subtype'] === '/Link' || !!comment['/AP']), `a comment on ${page.object}`);
    }
    const resources = dict(own['/Resources']);
    for (const [name, value] of Object.entries(dict(resources['/Font']))) {
      const font = dict(value);
      const inner = font['/Subtype'] === '/Type0' ? dict(list(font['/DescendantFonts'])[0]) : font;
      const descriptor = dict(inner['/FontDescriptor']);
      const isHidden = !['/FontFile', '/FontFile2', '/FontFile3'].some((key) => descriptor[key]);
      if (isHidden && font['/Subtype'] !== '/Type3') {
        // Only text that nobody sees can do without a font in the file.
        const content = (Array.isArray(get(own['/Contents'])) ? list(own['/Contents']) : [own['/Contents']]).map((part) => data(part).toString('latin1')).join('\n');
        need(!content.includes(name) || /\b3 Tr\b/.test(content), `the font ${name} of ${page.object}`);
      }
    }
  }
  return [...new Set(faults)];
}
