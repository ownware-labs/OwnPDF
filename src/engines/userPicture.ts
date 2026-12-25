import { Problem } from '../core/errors.ts';
import { jpegOrientation } from '../core/exif.ts';
import { jpegChannels } from '../core/jpeg.ts';

const LARGEST = 3000;

/** Makes a picture that the user chose ready for a page: an upright JPEG or PNG of a sensible size. A good JPEG stays as it is. */
export async function readPicture(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Problem('unsupported'); });
  const { width, height } = bitmap;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const channels = jpegChannels(bytes);
  if ((channels === 1 || channels === 3) && jpegOrientation(bytes) === 1 && Math.max(width, height) <= LARGEST) {
    bitmap.close();
    return { blob: file, width, height };
  }
  const scale = Math.min(1, LARGEST / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, channels ? 'image/jpeg' : 'image/png', 0.92));
  if (!blob) throw new Problem('out-of-memory');
  return { blob, width: canvas.width, height: canvas.height };
}

/** A picture as text, so that a workflow can keep it. */
export const pictureData = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Problem('job-failed', String(reader.error)));
    reader.readAsDataURL(blob);
  });

/** The way back. The security rules of the page do not allow "fetch" for such an address. */
export function dataBlob(src: string): Blob {
  const [, type = '', data = ''] = /^data:([^;,]+);base64,(.*)$/s.exec(src) ?? [];
  return new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], { type });
}
