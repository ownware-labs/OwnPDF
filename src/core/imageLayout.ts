import type { ImageLayout, PageFacts } from './types.ts';

export const A4: PageFacts = { width: 595.28, height: 841.89 };
export const LETTER: PageFacts = { width: 612, height: 792 };
const MARGIN = { none: 0, small: 28.35, big: 56.7 };
const POINTS_PER_PIXEL = 72 / 96;

export interface PlacedImage { page: PageFacts; x: number; y: number; width: number; height: number }

const flip = (size: PageFacts): PageFacts => ({ width: size.height, height: size.width });

/** "Fit" gives a page in the shape of the image: its size at 96 dpi, but never larger than A4. */
function fitPage(image: PageFacts): PageFacts {
  const width = image.width * POINTS_PER_PIXEL;
  const height = image.height * POINTS_PER_PIXEL;
  const box = width > height ? flip(A4) : A4;
  const scale = Math.min(1, box.width / width, box.height / height);
  return { width: width * scale, height: height * scale };
}

/** Places an image, given its size in pixels as it should be seen, in the middle of a page. */
export function placeImage(image: PageFacts, layout: ImageLayout): PlacedImage {
  const margin = MARGIN[layout.margin];
  if (layout.size === 'fit') {
    const inner = fitPage(image);
    return { page: { width: inner.width + margin * 2, height: inner.height + margin * 2 }, x: margin, y: margin, ...inner };
  }
  const paper = layout.size === 'a4' ? A4 : LETTER;
  const wide = layout.orientation === 'landscape' || (layout.orientation === 'auto' && image.width > image.height);
  const page = wide ? flip(paper) : paper;
  const scale = Math.min((page.width - margin * 2) / image.width, (page.height - margin * 2) / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { page, x: (page.width - width) / 2, y: (page.height - height) / 2, width, height };
}

export const PLAIN_LAYOUT: ImageLayout = { size: 'fit', orientation: 'auto', margin: 'none' };
