import { Problem } from '../core/errors.ts';
import { end, keep } from './workers.ts';

/** The camera of the device. The pictures stay in the memory of this page. */
export interface Camera { stream: MediaStream; id: string; others: { id: string; name: string }[]; stop: () => void }

const CODES: Record<string, 'camera-refused' | 'camera-missing' | 'camera-busy'> = {
  NotAllowedError: 'camera-refused', SecurityError: 'camera-refused', NotFoundError: 'camera-missing', OverconstrainedError: 'camera-missing', NotReadableError: 'camera-busy', AbortError: 'camera-busy',
};

/** Without an id it opens the camera on the back of a phone, or the only one there is. The browser asks the user first. */
export async function openCamera(id: string | null): Promise<Camera> {
  // Browsers give a page this door only on a safe address.
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  if (!devices) throw new Problem('camera-missing');
  try {
    const stream = await devices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 3840 }, height: { ideal: 2160 } } });
    const all = (await devices.enumerateDevices()).filter((device) => device.kind === 'videoinput');
    return {
      stream, id: stream.getVideoTracks()[0]?.getSettings().deviceId ?? '', others: all.map((device, i) => ({ id: device.deviceId, name: device.label || String(i + 1) })),
      stop: () => stream.getTracks().forEach((track) => track.stop()),
    };
  } catch (error) {
    throw new Problem(CODES[error instanceof Error ? error.name : ''] ?? 'camera-busy');
  }
}

async function writeInWorker(video: HTMLVideoElement): Promise<Blob | null> {
  const picture = await createImageBitmap(video);
  const worker = keep(new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' }));
  try {
    return await new Promise((done, fail) => {
      worker.onmessage = ({ data }: MessageEvent<Blob | null>) => done(data);
      worker.onerror = () => fail(new Problem('job-failed'));
      worker.postMessage(picture, [picture]);
    });
  } finally {
    end(worker);
  }
}

/** For a browser that cannot draw in a worker. */
function writeHere(video: HTMLVideoElement): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [video.videoWidth, video.videoHeight];
  canvas.getContext('2d')!.drawImage(video, 0, 0);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.95));
}

/** Takes the picture that the video shows now. */
export async function takePhoto(video: HTMLVideoElement, name: string): Promise<File> {
  const blob = await ('OffscreenCanvas' in window ? writeInWorker(video) : writeHere(video));
  if (!blob) throw new Problem('out-of-memory');
  return new File([blob], name, { type: 'image/jpeg' });
}
