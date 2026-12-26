import createCore from 'tesseract.js-core/tesseract-core-simd-lstm.js';
import wasmUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm?url';
import chineseUrl from '@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz?url';
import englishUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import malayUrl from '@tesseract.js-data/msa/4.0.0_best_int/msa.traineddata.gz?url';
import { gunzipSync } from 'fflate';
import { asProblem } from '../core/errors.ts';
import type { Turn } from '../core/geometry.ts';
import { cleanPaper, hasInk } from '../core/ocr/clean.ts';
import { halfGrey, pgmFile, turnGrey, type GreyMap } from '../core/ocr/greyMap.ts';
import { bestTurn, isDoubtful, readScore, turnsToTry } from '../core/ocr/turning.ts';
import { sureLines, type OcrLanguage, type ReadLine } from '../core/ocr/words.ts';
import type { OcrReply, OcrRequest } from './ocrProtocol.ts';

/** Reads the text in pictures of pages. Each worker holds one Tesseract engine. */

const DATA: Record<OcrLanguage, string> = { eng: englishUrl, msa: malayUrl, chi_sim: chineseUrl };
const ONLY_LSTM = 1;
const UPRIGHT = 1;

interface Api {
  Init: (path: string, languages: string, engine: number) => number;
  SetVariable: (name: string, value: string) => boolean;
  SetImageFile: (exif: number, angle: number) => number;
  Recognize: (monitor: null) => number;
  GetJSONText: (page: number) => string;
  Clear: () => void;
}
interface Core { FS: { writeFile: (path: string, bytes: Uint8Array) => void }; TessBaseAPI: new () => Api }
interface Box { x0: number; y0: number; x1: number; y1: number }
interface JsonLine { rowAttributes: { rowHeight: number }; baseline: Box; words: { bbox: Box; text: string; confidence: number }[] }
interface JsonPage { blocks: { paragraphs: { lines: JsonLine[] }[] | null }[] }

/** Some hosts unpack ".gz" files on the way. */
async function load(url: string): Promise<Uint8Array> {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes;
}

async function start(languages: OcrLanguage[]): Promise<{ core: Core; api: Api }> {
  const quiet = () => {};
  const [wasm, ...data] = await Promise.all([fetch(wasmUrl).then((response) => response.arrayBuffer()), ...languages.map((language) => load(DATA[language]))]);
  const core = (await createCore({ wasmBinary: wasm, print: quiet, printErr: quiet })) as Core;
  languages.forEach((language, i) => core.FS.writeFile(`/${language}.traineddata`, data[i]!));
  const api = new core.TessBaseAPI();
  if (api.Init('/', languages.join('+'), ONLY_LSTM) !== 0) throw new Error('Tesseract did not start');
  return { core, api };
}

/** "scale" is the number of pixels for one point. */
function read({ core, api }: { core: Core; api: Api }, image: GreyMap, scale: number): ReadLine[] {
  core.FS.writeFile('/input', pgmFile(image));
  api.SetVariable('user_defined_dpi', String(Math.round(scale * 72)));
  if (api.SetImageFile(UPRIGHT, 0) !== 0) throw new Error('Tesseract cannot open the picture');
  api.Recognize(null);
  const page = JSON.parse(api.GetJSONText(0)) as JsonPage;
  api.Clear();
  const lines = page.blocks.flatMap((block) => (block.paragraphs ?? []).flatMap((paragraph) => paragraph.lines));
  return sureLines(lines.map(({ rowAttributes, baseline, words }) => ({
    from: [baseline.x0 / scale, baseline.y0 / scale], to: [baseline.x1 / scale, baseline.y1 / scale], size: Math.max(2, rowAttributes.rowHeight / scale),
    words: words.map(({ bbox, text, confidence }) => ({ text, x: bbox.x0 / scale, right: bbox.x1 / scale, height: (bbox.y1 - bbox.y0) / scale, sure: confidence })),
  })));
}

let engine: ReturnType<typeof start>;

async function answer(request: OcrRequest): Promise<OcrReply> {
  if (request.type === 'start') {
    engine = start(request.languages);
    await engine;
    return { type: 'ready' };
  }
  const ready = await engine;
  const { scale, canTurn } = request;
  const image = cleanPaper(request.image);
  if (!hasInk(image)) return { type: 'read', lines: [], turn: 0 };
  const turns: Turn[] = canTurn ? turnsToTry(image) : [0];
  // Most pages stand right, so the first look is already the full one.
  const upright = turns[0] === 0 ? read(ready, image, scale) : null;
  if (upright && (!canTurn || !isDoubtful(upright))) return { type: 'read', lines: upright, turn: 0 };
  const small = halfGrey(image);
  const scores = new Map<Turn, number>();
  let turn: Turn | null = null;
  for (const next of turns) {
    const lines = read(ready, turnGrey(small, next), scale / 2);
    scores.set(next, readScore(lines));
    if (isDoubtful(lines)) continue;
    turn = next;
    break;
  }
  turn ??= bestTurn(scores);
  return { type: 'read', lines: turn === 0 && upright ? upright : read(ready, turnGrey(image, turn), scale), turn };
}

self.onmessage = async (event: MessageEvent<OcrRequest>) => {
  let reply: OcrReply;
  try {
    reply = await answer(event.data);
  } catch (error) {
    const problem = asProblem(error);
    reply = { type: 'failed', code: problem.code, detail: problem.detail };
  }
  self.postMessage(reply);
};
