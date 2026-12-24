import encode, { init } from '@jsquash/jpeg/encode.js';
import wasmUrl from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';
import { isGrey } from '../core/compress.ts';

let ready: Promise<void> | null = null;
const GREY = 1;
const COLOR = 3;

/** Writes a JPEG with MozJPEG. A picture without colours gets one channel. */
export async function encodeJpeg(image: ImageData, quality: number): Promise<{ bytes: Uint8Array<ArrayBuffer>; grey: boolean }> {
  await (ready ??= fetch(wasmUrl).then((response) => response.arrayBuffer()).then((bytes) => WebAssembly.compile(bytes)).then((module) => (init as (module: WebAssembly.Module) => Promise<void>)(module)));
  const grey = isGrey(image.data);
  return { bytes: new Uint8Array(await encode(image, { quality, color_space: grey ? GREY : COLOR })), grey };
}
