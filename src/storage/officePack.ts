import { PACK_FOLDER, packBytes, readPackInfo, type PackInfo, type PackState } from '../core/officePack.ts';

/** Keeps the Office pack on the device, in its own cache. The service worker gives it to the engine from there. */

const CACHE = 'ownpdf-office';
const RESTARTED = 'ownpdf-office-restart';
const LIST = 'pack.json';
const address = (name: string): string => new URL(PACK_FOLDER + name, document.baseURI).href;

/** The list of files is stored last. So when it is there, everything is there. */
async function isStored(): Promise<boolean> {
  const list = await (await caches.open(CACHE)).match(address(LIST));
  if (!list) return false;
  if (readPackInfo(await list.json())) return true;
  await caches.delete(CACHE);
  return false;
}

const offeredPack = (): Promise<PackInfo | null> =>
  fetch(address(LIST), { cache: 'no-cache' }).then(async (response) => (response.ok ? readPackInfo(await response.json()) : null)).catch(() => null);

/** The pack is here. Can the engine start on this page? */
function startState(): PackState {
  if (crossOriginIsolated) {
    sessionStorage.removeItem(RESTARTED);
    return { kind: 'ready' };
  }
  return { kind: 'serviceWorker' in navigator && !sessionStorage.getItem(RESTARTED) ? 'reload' : 'blocked' };
}

export async function checkPack(): Promise<PackState> {
  // Browsers have no caches on an address without HTTPS, and no shared memory either.
  if (!('caches' in window)) return { kind: 'blocked' };
  if (await isStored()) return startState();
  const info = await offeredPack();
  return info ? { kind: 'offered', bytes: packBytes(info), failed: false } : { kind: 'missing' };
}

const TYPES: Record<string, string> = { js: 'text/javascript', json: 'application/json' };
const typeOf = (name: string): string => TYPES[name.split('.').at(-1)!] ?? 'application/octet-stream';

export async function loadPack(progress: (done: number, total: number) => void, signal: AbortSignal): Promise<PackState> {
  const info = await offeredPack();
  if (!info) return { kind: 'missing' };
  const total = packBytes(info);
  let done = 0;
  progress(0, total);
  try {
    const cache = await caches.open(CACHE);
    for (const { name, size } of info.files) {
      const response = await fetch(address(name), { signal, cache: 'no-cache' });
      if (!response.ok || !response.body) throw new Error(`${name}: ${response.status}`);
      const start = done;
      const counted = response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, controller) {
          done += chunk.length;
          progress(done, total);
          controller.enqueue(chunk);
        },
      }));
      await cache.put(address(name), new Response(counted, { headers: { 'content-type': typeOf(name) } }));
      if (done - start !== size) throw new Error(`${name}: ${done - start} bytes`);
    }
    await cache.put(address(LIST), new Response(JSON.stringify(info), { headers: { 'content-type': typeOf(LIST) } }));
    return startState();
  } catch {
    await caches.delete(CACHE);
    return { kind: 'offered', bytes: total, failed: !signal.aborted };
  }
}

/** The service worker adds the headers to the next load of the page, so it must be there first. */
export async function restartForPack(): Promise<void> {
  await Promise.race([navigator.serviceWorker.ready, new Promise((done) => setTimeout(done, 60_000))]);
  sessionStorage.setItem(RESTARTED, 'yes');
  location.reload();
}

/** On the user's own computer the pack is already on the disk, so nobody needs to ask. */
export const isOwnComputer = (): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
