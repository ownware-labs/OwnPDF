import { describe, expect, it } from 'vitest';
import { canShrink, findStep, isGrey, isWorthIt, shrinkPixels, shrunkSize, smallPicture, weighFile } from './compress.ts';
import { answerOf, changedAnswers, countLines, fitSize, letterSize, type FormField } from './forms.ts';
import { savedPercent } from './format.ts';

describe('pictures', () => {
  it('get the size that the paper needs, and never grow', () => {
    expect(shrunkSize({ width: 3000, height: 1500 }, { width: 720, height: 360 }, 150)).toEqual({ width: 1500, height: 750 });
    expect(shrunkSize({ width: 100, height: 100 }, { width: 720, height: 720 }, 150)).toEqual({ width: 100, height: 100 });
    expect(shrunkSize({ width: 1000, height: 1000 }, { width: 460, height: 460 }, 150)).toEqual({ width: 1000, height: 1000 });
  });
  it('become smaller by the average of their pixels', () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 255, 100, 0, 0, 255, 0, 200, 0, 255, 100, 200, 0, 255]);
    expect([...shrinkPixels(pixels, 2, 2, { width: 1, height: 1 })]).toEqual([50, 100, 0, 255]);
    expect([...shrinkPixels(pixels, 2, 2, { width: 2, height: 1 })]).toEqual([0, 100, 0, 255, 100, 100, 0, 255]);
  });
  it('stay as they are when a JPEG would harm them', () => {
    expect([{}, { '/ImageMask': true }, { '/Mask': [0, 1] }, { '/BitsPerComponent': 1 }, { '/ColorSpace': '/DeviceCMYK' }].map(canShrink)).toEqual([true, false, false, false, false]);
    expect(smallPicture({ '/SMask': '9 0 R', '/Decode': [1, 0], '/Width': 900 }, { width: 30, height: 20 }, true)).toEqual({ '/SMask': '9 0 R', '/Width': 30, '/Height': 20, '/BitsPerComponent': 8, '/ColorSpace': '/DeviceGray', '/Filter': '/DCTDecode' });
  });
  it('are grey when no pixel has a colour', () => {
    expect(isGrey(new Uint8ClampedArray([9, 10, 11, 255]))).toBe(true);
    expect(isGrey(new Uint8ClampedArray([9, 10, 11, 255, 9, 9, 30, 255]))).toBe(false);
  });
  it('change only when it saves enough', () => expect([isWorthIt(100, 96), isWorthIt(100, 90)]).toEqual([false, true]));
});

describe('the search for a target size', () => {
  const search = (limit: number, sizes: number[], untouched = 1000) => {
    const steps = findStep(limit, sizes.length);
    let asked = 1;
    let next = steps.next();
    while (!next.done) {
      next = steps.next(next.value < 0 ? untouched : sizes[next.value]!);
      asked += 1;
    }
    return { step: next.value, asked: asked - 1 };
  };
  const sizes = [900, 800, 700, 600, 500, 400, 300, 200, 100];
  it('leaves the pictures alone when the file fits', () => expect(search(1000, sizes)).toEqual({ step: -1, asked: 1 }));
  it('takes the gentlest step under the limit, with few tries', () => {
    for (const [i, size] of sizes.entries()) expect(search(size, sizes).step).toBe(i);
    expect(search(450, sizes).asked).toBeLessThanOrEqual(5);
  });
  it('ends at the last step when nothing fits', () => expect(search(1, sizes).step).toBe(8));
});

it('never says 100% smaller', () => expect([savedPercent(8_000_000, 100), savedPercent(100, 60), savedPercent(100, 110)]).toEqual([99, 40, 0]));

describe('answers', () => {
  const field = (name: string, answer: FormField['answer']): FormField => ({ key: name, name, label: name, type: 'text', page: 1, answer, options: [], index: 0, multiline: false, secret: false, open: false, readOnly: false, required: false, x: 0, y: 0, width: 1, height: 1 });
  const fields = [field('a', 'old'), field('b', ['x']), field('c', false)];
  it('count only when they differ from the file', () => {
    expect(changedAnswers(fields, { a: 'old', b: ['x'], c: true, gone: 'x' })).toEqual({ c: true });
    expect(answerOf(fields[0]!, { a: '' })).toBe('');
  });
  const measure = (text: string, size = 1) => text.length * size;
  it('break into lines at spaces and between Chinese letters', () => {
    expect(countLines('aaa bbb ccc', 7, measure)).toBe(2);
    expect(countLines('一二三四五', 2, measure)).toBe(3);
    expect(countLines('a\n\nb', 9, measure)).toBe(3);
  });
  it('get smaller letters when the field is full', () => {
    expect(fitSize('a', { width: 100, height: 50 }, measure)).toBe(12);
    const size = fitSize('word '.repeat(20), { width: 100, height: 50 }, (text, at) => text.length * at * 0.5);
    expect(size).toBeLessThan(12);
    expect(size).toBeGreaterThan(3);
  });
});

describe('the smaller file', () => {
  it('replaces the original only when it is smaller', () => {
    expect(weighFile(1000, 500, null, false)).toEqual({ isNew: true, notes: [] });
    expect(weighFile(1000, 995, null, false)).toEqual({ isNew: false, notes: ['already-small'] });
  });
  it('replaces a protected original always, because that one still has its password', () => expect(weighFile(1000, 1200, null, true)).toEqual({ isNew: true, notes: ['already-small'] }));
  it('says when it is over the size that the user wants', () => {
    expect(weighFile(1000, 500, 400, false).notes).toEqual(['over-target']);
    expect(weighFile(300, 500, 400, false).notes).toEqual(['already-small']);
  });
});

describe('the letters of a field', () => {
  it('fit its height, within limits', () => expect([letterSize(5), letterSize(16), letterSize(50), letterSize(5, true)]).toEqual([6, 9.92, 12, 12]));
});
