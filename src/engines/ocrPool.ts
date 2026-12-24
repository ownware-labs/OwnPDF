import { Problem } from '../core/errors.ts';
import type { GreyMap } from '../core/ocr/greyMap.ts';
import type { OcrLanguage } from '../core/ocr/words.ts';
import type { OcrReply, OcrRequest, ReadPicture } from './ocrProtocol.ts';
import { end, keep } from './workers.ts';

/** Each engine needs about 150 MB, so a small device gets fewer. */
function engineCount(): number {
  const { hardwareConcurrency = 2, deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  return Math.max(1, Math.min(deviceMemory <= 4 ? 2 : 4, Math.floor(hardwareConcurrency / 2)));
}

/** Most pages need a few seconds. A photo full of small patterns can keep the engine busy for minutes. */
const LONGEST_MS = 90_000;

/** One engine in its own worker. */
class Reader {
  private readonly languages: OcrLanguage[];
  private worker!: Worker;
  private started!: Promise<OcrReply>;

  constructor(languages: OcrLanguage[]) {
    this.languages = languages;
    this.start();
  }

  private start(): void {
    this.worker = keep(new Worker(new URL('./ocr.worker.ts', import.meta.url), { type: 'module' }));
    this.started = this.ask({ type: 'start', languages: this.languages });
    // "read" waits for this too and passes the error on.
    this.started.catch(() => {});
  }

  private ask(request: OcrRequest, moved: Transferable[] = []): Promise<OcrReply> {
    return new Promise((resolve, reject) => {
      this.worker.onmessage = ({ data }: MessageEvent<OcrReply>) => (data.type === 'failed' ? reject(new Problem(data.code, data.detail)) : resolve(data));
      this.worker.onerror = (event) => reject(new Problem('job-failed', event.message));
      this.worker.postMessage(request, moved);
    });
  }

  async read(image: GreyMap, scale: number, canTurn: boolean): Promise<ReadPicture> {
    await this.started;
    let timer = 0;
    const late = new Promise<null>((resolve) => { timer = self.setTimeout(() => resolve(null), LONGEST_MS); });
    const reply = await Promise.race([this.ask({ type: 'read', image, scale, canTurn }, [image.data.buffer]), late]).finally(() => clearTimeout(timer));
    if (reply?.type === 'read') return reply;
    this.close();
    this.start();
    return { lines: [], turn: 0, stopped: true };
  }

  close(): void {
    end(this.worker);
  }
}

/** Several engines that read pages at the same time. */
export class OcrPool {
  private readonly readers: Reader[] = [];
  private readonly languages: OcrLanguage[];

  constructor(languages: OcrLanguage[]) {
    this.languages = languages;
  }

  /** "draw" makes the picture of a page only when an engine is free, so only a few pictures are in memory. */
  async each(pages: number[], canTurn: boolean, draw: (page: number) => Promise<{ image: GreyMap; scale: number }>, done: (page: number, result: ReadPicture) => void): Promise<void> {
    const count = Math.min(engineCount(), pages.length);
    while (this.readers.length < count) this.readers.push(new Reader(this.languages));
    const queue = [...pages];
    await Promise.all(this.readers.map(async (reader) => {
      for (let page = queue.shift(); page !== undefined; page = queue.shift()) {
        const { image, scale } = await draw(page);
        done(page, await reader.read(image, scale, canTurn));
      }
    }));
  }

  close(): void {
    for (const reader of this.readers) reader.close();
  }
}
