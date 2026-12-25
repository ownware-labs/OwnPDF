import { Problem } from '../core/errors.ts';
import type { Comparison } from '../core/compare/comparison.ts';
import type { TextBlock } from '../core/edit/blocks.ts';
import type { FormField } from '../core/forms.ts';
import type { Letter } from '../core/layout/page.ts';
import type { SignFacts } from '../core/sign/places.ts';
import type { FileFacts } from '../core/types.ts';
import type { DifferentAreas, OpenKey, Unpacked, ViewReply, ViewRequest, ViewValue } from './protocol.ts';

/** Talks to the view worker. Opening a file goes first; page pictures wait in a queue, newest first. */

type Send = ViewRequest extends infer R ? (R extends { call: number } ? Omit<R, 'call'> : never) : never;
interface Waiting { id: string; page: number; width: number; signal: AbortSignal; done: (bitmap: ImageBitmap | null) => void }

const MAX_CACHED_PIXELS = 40_000_000;
const MAX_ACTIVE = 2;

class ViewClient {
  private worker: Worker | null = null;
  private calls = new Map<number, { resolve: (value: ViewValue) => void; reject: (problem: Problem) => void }>();
  private nextCall = 1;
  private sources = new Map<string, { name: string; blob: Blob; password: string }>();
  private opened = new Map<string, Promise<FileFacts | Unpacked>>();
  private waiting: Waiting[] = [];
  private active = 0;
  private cache = new Map<string, ImageBitmap>();

  /** Remembers a file, so that its pages can be drawn when the screen needs them. */
  register(id: string, name: string, blob: Blob, password: string): void {
    this.sources.set(id, { name, blob, password });
  }

  source(id: string): { name: string; blob: Blob; password: string } | undefined {
    return this.sources.get(id);
  }

  /** Reads what the file is. For a ZIP file it gives the files inside. */
  open(id: string): Promise<FileFacts | Unpacked> {
    const source = this.sources.get(id);
    if (!source) return Promise.reject(new Problem('job-failed', 'unknown file'));
    const opening = this.call({ type: 'open', id, ...source }) as Promise<FileFacts | Unpacked>;
    this.opened.set(id, opening);
    opening.catch(() => this.opened.delete(id));
    return opening;
  }

  /** The form fields of a PDF. */
  async fields(id: string): Promise<FormField[]> {
    await (this.opened.get(id) ?? this.open(id));
    return (await this.call({ type: 'fields', id })) as FormField[];
  }

  /** What a PDF says about signatures. */
  async signatures(id: string, guarded: boolean): Promise<SignFacts> {
    const source = this.sources.get(id);
    if (!source) throw new Problem('job-failed', 'unknown file');
    return (await this.call({ type: 'signatures', blob: source.blob, password: source.password, guarded })) as SignFacts;
  }

  openKey(blob: Blob, password: string): Promise<OpenKey> { return this.call({ type: 'open-key', blob, password }) as Promise<OpenKey>; }
  /** A new certificate file for a name. */
  makeKey(name: string, password: string): Promise<Blob> { return this.call({ type: 'make-key', name, password }) as Promise<Blob>; }

  /** The letters of a page, with the answers and comments on it. */
  async letters(id: string, page: number): Promise<Letter[]> {
    await (this.opened.get(id) ?? this.open(id));
    return (await this.call({ type: 'letters', id, page })) as Letter[];
  }

  /** The texts of a page that can be changed. */
  async blocks(id: string, page: number): Promise<TextBlock[]> {
    await (this.opened.get(id) ?? this.open(id));
    return (await this.call({ type: 'blocks', id, page })) as TextBlock[];
  }

  /** What the words of two PDFs have different. Null when one of them was closed. */
  async compare(id: string, other: string): Promise<Comparison | null> {
    for (const file of [id, other]) await (this.opened.get(file) ?? this.open(file));
    return (await this.call({ type: 'compare', id, other })) as Comparison | null;
  }

  /** Where one page of each PDF looks different. */
  async look(id: string, page: number, other: string, otherPage: number): Promise<DifferentAreas | null> {
    for (const file of [id, other]) await (this.opened.get(file) ?? this.open(file));
    return (await this.call({ type: 'look', id, page, other, otherPage })) as DifferentAreas | null;
  }

  forget(id: string): void {
    this.sources.delete(id);
    for (const [key, bitmap] of this.cache) {
      if (key.startsWith(`${id}/`)) {
        bitmap.close();
        this.cache.delete(key);
      }
    }
    if (this.opened.delete(id)) void this.call({ type: 'close', id }).catch(() => undefined);
  }

  /** The caller must draw the bitmap at once: the cache may close it later. */
  thumb(id: string, page: number, width: number, signal: AbortSignal): Promise<ImageBitmap | null> {
    const key = `${id}/${page}/${width}`;
    const known = this.cache.get(key);
    if (known) {
      this.cache.delete(key);
      this.cache.set(key, known);
      return Promise.resolve(known);
    }
    return new Promise((done) => {
      this.waiting.push({ id, page, width, signal, done });
      void this.pump();
    });
  }

  private async pump(): Promise<void> {
    if (this.active >= MAX_ACTIVE) return;
    const next = this.waiting.pop();
    if (!next) return;
    if (next.signal.aborted) {
      next.done(null);
      return this.pump();
    }
    this.active += 1;
    try {
      await (this.opened.get(next.id) ?? this.open(next.id));
      const bitmap = (await this.call({ type: 'thumb', id: next.id, page: next.page, width: next.width })) as ImageBitmap | null;
      if (bitmap) this.keep(`${next.id}/${next.page}/${next.width}`, bitmap);
      next.done(bitmap);
    } catch {
      next.done(null);
    } finally {
      this.active -= 1;
      void this.pump();
    }
  }

  private keep(key: string, bitmap: ImageBitmap): void {
    this.cache.get(key)?.close();
    this.cache.set(key, bitmap);
    let pixels = [...this.cache.values()].reduce((sum, item) => sum + item.width * item.height, 0);
    for (const [old, item] of this.cache) {
      if (pixels <= MAX_CACHED_PIXELS || old === key) break;
      pixels -= item.width * item.height;
      item.close();
      this.cache.delete(old);
    }
  }

  private call(request: Send): Promise<ViewValue> {
    const worker = (this.worker ??= this.start());
    const call = this.nextCall++;
    return new Promise((resolve, reject) => {
      this.calls.set(call, { resolve, reject });
      worker.postMessage({ ...request, call } as ViewRequest);
    });
  }

  private start(): Worker {
    const worker = new Worker(new URL('./view.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<ViewReply>) => {
      const reply = event.data;
      const waiting = this.calls.get(reply.call);
      this.calls.delete(reply.call);
      if ('value' in reply) return waiting?.resolve(reply.value);
      const problem = new Problem(reply.problem, reply.detail);
      waiting?.reject(problem);
      // After a crash the engine cannot be trusted. A new worker opens the files again when needed.
      if (problem.code === 'job-failed' || problem.code === 'out-of-memory') this.restart(problem);
    };
    worker.onerror = (event) => this.restart(new Problem('job-failed', event.message));
    return worker;
  }

  private restart(problem: Problem): void {
    this.worker?.terminate();
    this.worker = null;
    this.opened.clear();
    const lost = [...this.calls.values()];
    this.calls.clear();
    for (const { reject } of lost) reject(problem);
  }
}

export const view = new ViewClient();
