import { strFromU8, unzipSync } from 'fflate';
import { expect, type App } from './app.ts';

/** Every part of an Office file must be XML that the browser accepts, and every part must be in the list of parts. */
export async function expectOffice(app: App, bytes: Uint8Array): Promise<Record<string, string>> {
  const files = unzipSync(bytes);
  const parts = Object.fromEntries(Object.entries(files).filter(([name]) => /\.(xml|rels)$/.test(name)).map(([name, body]) => [name, strFromU8(body)]));
  const wrong = await app.page.evaluate((all) => Object.entries(all).filter(([, body]) => new DOMParser().parseFromString(body, 'text/xml').querySelector('parsererror')).map(([name]) => name), parts);
  expect(wrong).toEqual([]);
  expect(Object.keys(files)[0]).toBe('[Content_Types].xml');
  const listed = [...parts['[Content_Types].xml']!.matchAll(/PartName="\/([^"]+)"/g)].map(([, name]) => name);
  expect(listed.filter((name) => !files[name!])).toEqual([]);
  for (const [name, body] of Object.entries(parts).filter(([name]) => name.endsWith('.rels'))) {
    const folder = name.replace(/_rels\/[^/]+$/, '');
    const targets = [...body.matchAll(/Target="([^"]+)"(?! TargetMode)/g)].map(([, target]) => new URL(target!, `http://x/${folder}`).pathname.slice(1));
    expect(targets.filter((target) => !files[target]), name).toEqual([]);
  }
  return parts;
}
