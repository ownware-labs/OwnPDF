/** Turns an EPUB book into one web page: all chapters in reading order, with the pictures inside the page. */

type Parts = ReadonlyMap<string, Uint8Array>;
export type Book = { html: string } | { problem: 'damaged' | 'copy-protected' };

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const plain = (value: string): string => value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const quoted = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const attribute = (tag: string, name: string): string | null => {
  const found = new RegExp(`[\\s:]${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return found ? plain(found[2] ?? found[3] ?? '') : null;
};
const tags = (xml: string, name: string): string[] => xml.match(new RegExp(`<(?:\\w+:)?${name}[\\s/>][^>]*>?`, 'gi')) ?? [];

/** Finds "../pictures/a.png" from the folder of the page that names it. */
function resolve(from: string, link: string): string {
  const folders = from.split('/').slice(0, -1);
  let path = link;
  try {
    path = decodeURIComponent(link);
  } catch {
    // A stray percent sign is part of the name.
  }
  for (const step of path.split('/')) {
    if (step === '..') folders.pop();
    else if (step && step !== '.') folders.push(step);
  }
  return folders.join('/');
}

const PICTURES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };

function dataUrl(path: string, bytes: Uint8Array): string | null {
  const type = PICTURES[/\.(\w+)$/.exec(path)?.[1]?.toLowerCase() ?? ''];
  if (!type) return null;
  let binary = '';
  for (let at = 0; at < bytes.length; at += 8192) binary += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return `data:${type};base64,${btoa(binary)}`;
}

/** Digital rights management locks the chapters. Fonts may be scrambled in a book that anybody can read. */
const isLocked = (parts: Parts, chapters: string[]): boolean => {
  const list = parts.get('META-INF/encryption.xml');
  if (!list) return false;
  const locked = tags(text(list), 'CipherReference').map((tag) => decodeURIComponent(attribute(tag, 'URI') ?? ''));
  return chapters.some((path) => locked.includes(path));
};

export function readBook(parts: Parts): Book {
  const container = parts.get('META-INF/container.xml');
  const root = container && attribute(tags(text(container), 'rootfile')[0] ?? '', 'full-path');
  const list = root && parts.get(root);
  if (!root || !list) return { problem: 'damaged' };
  const xml = text(list);
  const items = new Map(tags(xml, 'item').map((tag) => [attribute(tag, 'id') ?? '', resolve(root, attribute(tag, 'href') ?? '')]));
  const chapters = tags(xml, 'itemref').flatMap((tag) => items.get(attribute(tag, 'idref') ?? '') ?? []).filter((path) => parts.has(path));
  if (!chapters.length) return { problem: 'damaged' };
  if (isLocked(parts, chapters)) return { problem: 'copy-protected' };

  const anchor = (path: string, id = '') => `c${chapters.indexOf(path)}${id && `-${id}`}`;
  const bodies = chapters.map((path, i) => {
    const page = text(parts.get(path)!);
    const body = (/<body[^>]*>([\s\S]*)<\/body>/i.exec(page)?.[1] ?? page).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<svg\b[^>]*>|<\/svg>/gi, '');
    const linked = body
      .replace(/<(img|image)\b[^>]*>/gi, (tag) => {
        const target = resolve(path, attribute(tag, 'src') ?? attribute(tag, 'href') ?? '');
        const picture = parts.get(target);
        const source = picture && dataUrl(target, picture);
        return source ? `<img src="${source}" alt="${quoted(attribute(tag, 'alt') ?? '')}">` : '';
      })
      .replace(/(\sid\s*=\s*)("([^"]*)"|'([^']*)')/gi, (_, start: string, _all, a?: string, b?: string) => `${start}"${quoted(anchor(path, plain(a ?? b ?? '')))}"`)
      .replace(/(<a\b[^>]*?\shref\s*=\s*)("([^"]*)"|'([^']*)')/gi, (whole, start: string, _all, a?: string, b?: string) => {
        const link = plain(a ?? b ?? '');
        if (/^[a-z][\w+.-]*:/i.test(link)) return whole;
        const [file, id] = link.split('#');
        const target = file ? resolve(path, file) : path;
        return chapters.includes(target) ? `${start}"#${quoted(anchor(target, id))}"` : `${start}""`;
      });
    return `<div${i ? ' style="page-break-before: always"' : ''}><a name="${anchor(path)}"></a>${linked}</div>`;
  });
  const title = /<dc:title[^>]*>([^<]*)</i.exec(xml)?.[1] ?? '';
  return { html: `<html><head><title>${title}</title></head><body>${bodies.join('\n')}</body></html>` };
}
