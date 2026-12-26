/**
 * Connector. Writes one photo as a JPEG file.
 * On the page itself, Chromium does this only in the free moments between two pictures of the video. On a phone that takes up to ten seconds.
 */
self.onmessage = async ({ data }: MessageEvent<ImageBitmap>) => {
  try {
    const canvas = new OffscreenCanvas(data.width, data.height);
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(data, 0, 0);
    data.close();
    self.postMessage(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 }));
  } catch {
    self.postMessage(null);
  }
};
