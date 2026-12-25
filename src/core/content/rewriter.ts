import { isDict, isReference, type Dict, type PdfObjects, type Value } from '../archive/objects.ts';
import type { Area } from '../layout/page.ts';
import { SAME, inverse, move, quadOf, times, type Matrix, type Point, type Quad } from '../matrix.ts';
import { boundsOf, holds, overlaps, touches, without } from './areas.ts';
import { eachCommand, type Operand } from './commands.ts';
import { cutShape, isFilled, type Stroke } from './shapes.ts';
import { readTextFont, type StandardFonts, type TextFont } from './textFont.ts';
import { Patch, letters, name, number, operand } from './write.ts';

/** Follows the drawing commands of a page and takes things out. All other bytes stay as they are. */

/** One letter of the page. "matrix" leads from a letter of size 1 to the page. */
export interface Glyph { quad: Quad; matrix: Matrix; bytes: string; width: number; letters: string | null; font: Dict; paint: string | null; mode: number; look: TextLook }
/** What else belongs to the look of a letter. "source" is the font as the page names it. "gap" is the space after each letter, as a share of its size. "line" is the width of the edge on the page. */
export interface TextLook { source: Value; gap: number; edge: string | null; line: number; alpha: number }

export interface Rules {
  /** Places that must be empty. When something in them cannot be taken out, the page has a fault. */
  holes: Area[];
  /** The part of the page that a reader shows. Things that lie outside it go away. */
  visible?: Area;
  /** Takes single letters out, also outside the holes. */
  letter?: (glyph: Glyph) => boolean;
  /** True: nobody sees this layer, so all that belongs to it goes away. */
  isOff: (layer: Value | undefined) => boolean;
  standard: StandardFonts;
}

/** A picture that needs a copy with holes. The holes are places in the picture, from 0 to 1, from its lower left corner. "around" are the places on the page where the copy can look different: whole pixels go away, and a reader mixes them with their neighbours. */
export interface PictureHole { from: string; to: string; holes: Quad[]; around: Area[] }

/** "fault": something in a strict hole could not be taken out. "changed" says if the new commands differ from the old ones. */
export interface Rewritten { content: Uint8Array; resources: Dict; changed: boolean; fault: boolean; removed: Glyph[]; pictures: PictureHole[]; shown: Quad[] }

interface State {
  matrix: Matrix; font: TextFont | null; fontDict: Dict | null; source: Value; size: number; space: number; word: number; stretch: number; lead: number; rise: number; mode: number;
  /** The command that set the color. Null: a color space of the file. */
  paint: string | null; tiled: boolean;
  edge: string | null; line: number; alpha: number;
}

const START: Omit<State, 'matrix'> = { font: null, fontDict: null, source: null, size: 0, space: 0, word: 0, stretch: 1, lead: 0, rise: 0, mode: 0, paint: '0 g', tiled: false, edge: '0 G', line: 1, alpha: 1 };
/** An area that only touches the edge of a letter does not take it away. */
export const GRAZE = 0.4;
/** Printers cut the edge off, so a picture can be a little larger than the page. That is not a hidden part. */
const BLEED = 9;
/** The pixel at the edge of a hole, the one beside it, and the one that a reader mixes with it. */
const PIXELS_AROUND = 3;
const [FAR, DEEPEST] = [20_000, 12];
/** Text for screen readers and for copy, which repeats what the page shows. */
const SPOKEN = ['/ActualText', '/Alt', '/E'];
const PAINTS = new Set(['S', 's', 'f', 'F', 'f*', 'B', 'B*', 'b', 'b*', 'n']);

const num = (value: Operand | undefined): number => (typeof value === 'number' ? value : 0);
const isText = (value: Operand | undefined): value is { bytes: string } => typeof value === 'object' && value !== null && 'bytes' in value;
const dictOf = (value: Operand | undefined): Record<string, Operand> | null => (typeof value === 'object' && value !== null && 'dict' in value ? value.dict : null);
const matrixOf = (values: (Operand | Value | undefined)[]): Matrix => (values.length === 6 && values.every((value) => typeof value === 'number') ? (values as unknown as Matrix) : SAME);

export class Rewriter {
  readonly removed: Glyph[] = [];
  readonly pictures: PictureHole[] = [];
  /** The places of all pictures that the page shows. */
  readonly shown: Quad[] = [];
  fault = false;
  private readonly objects: PdfObjects;
  private readonly rules: Rules;
  private readonly fonts = new Map<Dict, TextFont | null>();
  private made = 0;

  constructor(objects: PdfObjects, rules: Rules) {
    this.objects = objects;
    this.rules = rules;
  }

  page(content: Uint8Array, resources: Dict): Rewritten {
    const { bytes, own, changed } = this.walk(content, resources, { ...START, matrix: SAME }, 0);
    return { content: bytes, resources: own, changed, fault: this.fault, removed: this.removed, pictures: this.pictures, shown: this.shown };
  }

  private walk(content: Uint8Array, resources: Dict, start: State, depth: number, hidden = 0): { bytes: Uint8Array; own: Dict; changed: boolean } {
    const walk = new Walk(this, this.objects, this.rules, new Patch(content), resources, start, depth, hidden);
    eachCommand(content, (command, operands, from, to) => walk.step(command, operands, from, to));
    return walk.end();
  }

  /** The new name of a changed group. Null: it stays as it is. */
  group(ref: string, form: Dict, outer: Dict, state: State, depth: number, hidden: number): string | null {
    const { objects } = this;
    const data = objects.data(ref);
    if (!data || depth >= DEEPEST) {
      this.fault ||= this.rules.holes.length > 0;
      return null;
    }
    const inner = matrixOf(objects.list(form['/Matrix']).map((value) => objects.number(value) ?? 0));
    const { bytes, own, changed } = this.walk(data, objects.dict(form['/Resources']) ?? outer, { ...state, matrix: times(inner, state.matrix) }, depth + 1, hidden);
    if (!changed) return null;
    const next: Dict = { ...form, '/Resources': own };
    for (const key of ['/Length', '/Filter', '/DecodeParms', '/StructParents', '/StructParent']) delete next[key];
    return objects.add(next, bytes);
  }

  picture(from: string, matrix: Matrix, back: Matrix, holes: Area[]): string {
    const { objects } = this;
    const to = objects.add({});
    const picture = objects.dict(from)!;
    const pixels = (key: string) => Math.max(1, Math.min(...[picture, objects.dict(picture['/SMask']), objects.dict(picture['/Mask'])].map((part) => objects.number(part?.[key]) ?? Infinity)));
    const [acrossX, acrossY, upX, upY] = matrix;
    const [wide, high] = [pixels('/Width'), pixels('/Height')];
    const [dx, dy] = [PIXELS_AROUND * Math.max(Math.abs(acrossX) / wide, Math.abs(upX) / high), PIXELS_AROUND * Math.max(Math.abs(acrossY) / wide, Math.abs(upY) / high)];
    this.pictures.push({
      from, to, holes: holes.map((hole) => quadOf(back, hole.x, hole.y, hole.right, hole.bottom)),
      around: holes.map((hole) => ({ x: hole.x - dx, y: hole.y - dy, right: hole.right + dx, bottom: hole.bottom + dy })),
    });
    return to;
  }

  font(dict: Dict | null): TextFont | null {
    if (!dict) return null;
    if (!this.fonts.has(dict)) this.fonts.set(dict, readTextFont(this.objects, dict, this.rules.standard));
    return this.fonts.get(dict)!;
  }

  newName(): string { return `/OwnPDF${(this.made += 1)}`; }
}

/** One stream of commands: a page or a group. */
class Walk {
  private readonly job: Rewriter;
  private readonly objects: PdfObjects;
  private readonly rules: Rules;
  private readonly patch: Patch;
  private resources: Dict;
  private readonly lists = new Set<string>();
  private readonly depth: number;
  private hidden: number;
  private state: State;
  private readonly stack: State[] = [];
  private readonly marks: boolean[] = [];
  private line: Matrix = SAME;
  private at: Matrix = SAME;
  /** The place of the next letter is not known, because a font before it could not be read. */
  private lost = false;
  private shape: { from: number; strokes: Stroke[]; clips: string } | null = null;

  constructor(job: Rewriter, objects: PdfObjects, rules: Rules, patch: Patch, resources: Dict, state: State, depth: number, hidden: number) {
    [this.job, this.objects, this.rules, this.patch, this.resources, this.state, this.depth, this.hidden] = [job, objects, rules, patch, resources, { ...state }, depth, hidden];
  }

  end(): { bytes: Uint8Array; own: Dict; changed: boolean } {
    // Whatever comes after this content starts with a clean state.
    return { bytes: this.patch.done(' Q'.repeat(this.stack.length)), own: this.resources, changed: this.patch.changed };
  }

  private entry(kind: string, key: Operand | undefined): Value | undefined { return typeof key === 'string' ? this.objects.dict(this.resources[kind])?.[key] : undefined; }

  /** Adds a resource. The list can belong to other pages too, so this page gets its own. */
  private put(kind: string, value: Value): string {
    if (!this.lists.has(kind)) {
      this.resources = { ...this.resources, [kind]: { ...this.objects.dict(this.resources[kind]) } };
      this.lists.add(kind);
    }
    const key = this.job.newName();
    (this.resources[kind] as Dict)[key] = value;
    return key;
  }

  private isHit(quad: Quad): boolean { return this.rules.holes.some((hole) => touches(quad, hole, GRAZE)); }
  private isOutside(quad: Quad): boolean { return this.rules.visible !== undefined && !touches(quad, this.rules.visible); }
  /** Nothing of this can be seen, or all of it lies in one hole. */
  private isGone(quad: Quad): boolean { return this.hidden > 0 || this.isOutside(quad) || this.rules.holes.some((hole) => holds(hole, boundsOf(quad), GRAZE)); }

  step(command: string, operands: Operand[], from: number, to: number): void {
    const { state } = this;
    const last = operands.at(-1);
    const n = operands.map(num);
    switch (command) {
      case 'q': this.stack.push({ ...state }); return;
      case 'Q':
        if (this.stack.length) this.state = this.stack.pop()!;
        else this.patch.replace(from, to, '');
        return;
      case 'cm': state.matrix = times(matrixOf(operands), state.matrix); return;
      case 'gs': this.look(this.objects.dict(this.entry('/ExtGState', last))); return;
      case 'BT': this.place(SAME); return;
      case 'Tf': this.useFont(this.entry('/Font', operands[0]), num(last)); return;
      case 'Tc': state.space = num(last); return;
      case 'Tw': state.word = num(last); return;
      case 'Tz': state.stretch = num(last) / 100; return;
      case 'TL': state.lead = num(last); return;
      case 'Ts': state.rise = num(last); return;
      case 'Tr': state.mode = num(last); return;
      case 'Tm': this.place(matrixOf(operands)); return;
      case 'Td': this.nextLine(n[0] ?? 0, n[1] ?? 0); return;
      case 'TD': state.lead = -(n[1] ?? 0); this.nextLine(n[0] ?? 0, n[1] ?? 0); return;
      case 'T*': this.nextLine(0, -state.lead); return;
      case 'Tj': this.show([last ?? null], '', from, to); return;
      case 'TJ': this.show(Array.isArray(last) ? last : [], '', from, to); return;
      case "'": this.nextLine(0, -state.lead); this.show([last ?? null], 'T* ', from, to); return;
      case '"':
        [state.word, state.space] = [n[0] ?? 0, n[1] ?? 0];
        this.nextLine(0, -state.lead);
        this.show([last ?? null], `${number(state.word)} Tw ${number(state.space)} Tc T* `, from, to);
        return;
      case 'g': case 'rg': case 'k': [state.paint, state.tiled] = [`${n.map(number).join(' ')} ${command}`, false]; return;
      case 'G': case 'RG': case 'K': state.edge = `${n.map(number).join(' ')} ${command}`; return;
      case 'CS': case 'SC': case 'SCN': state.edge = null; return;
      case 'w': state.line = num(last); return;
      case 'cs': case 'sc': [state.paint, state.tiled] = [null, false]; return;
      case 'scn': [state.paint, state.tiled] = [null, this.objects.number(this.objects.dict(this.entry('/Pattern', last))?.['/PatternType']) === 1]; return;
      case 'm': case 'l': case 'c': case 'v': case 'y': case 'h': case 're': this.draw(command, n, from); return;
      case 'W': case 'W*': if (this.shape) this.shape.clips = command; return;
      case 'sh': if (this.hidden) this.patch.replace(from, to, ''); return;
      case 'BI': this.smallPicture(from, to); return;
      case 'Do': this.object(last, from, to); return;
      case 'BMC': this.marks.push(false); return;
      case 'BDC': case 'DP': this.mark(command, operands, from, to); return;
      case 'EMC': if (this.marks.pop()) this.hidden -= 1; return;
      default: if (PAINTS.has(command)) this.paint(command, from, to);
    }
  }

  private place(matrix: Matrix): void { [this.line, this.at, this.lost] = [matrix, matrix, false]; }
  private nextLine(x: number, y: number): void { this.place(times([1, 0, 0, 1, x, y], this.line)); }

  private useFont(source: Value | undefined, size: number): void {
    const { state } = this;
    [state.source, state.fontDict, state.size] = [source ?? null, this.objects.dict(source), size];
    state.font = this.job.font(state.fontDict);
  }

  private look(settings: Dict | null): void {
    const { objects, state } = this;
    const [font, size] = objects.list(settings?.['/Font']);
    if (font) this.useFont(font, objects.number(size) ?? 0);
    [state.alpha, state.line] = [objects.number(settings?.['/ca']) ?? state.alpha, objects.number(settings?.['/LW']) ?? state.line];
    const mask = objects.dict(settings?.['/SMask'])?.['/G'];
    if (!isReference(mask) || !this.rules.holes.length) return;
    // A mask can hold the shape of a text. It cannot get holes, because then the page would look different.
    const { holes, isOff, standard } = this.rules;
    const probe = new Rewriter(objects, { holes, isOff, standard });
    if (probe.group(mask, objects.dict(mask) ?? {}, this.resources, state, this.depth, 0) || probe.fault) this.job.fault = true;
  }

  /** Writes a text again without the letters that go away. Each of them leaves a gap of its own width. */
  private show(parts: Operand[], before: string, from: number, to: number): void {
    const { state, rules } = this;
    const { font, fontDict, size, stretch } = state;
    const unit: Matrix = [size * stretch, 0, 0, size, 0, state.rise];
    if (!font || !fontDict || this.lost) {
      this.lost = true;
      const band = quadOf(times(times(unit, this.at), state.matrix), 0, -0.3, FAR / Math.max(1, Math.abs(size)), 1);
      if (this.hidden) this.patch.replace(from, to, before);
      else if (this.isHit(band)) this.job.fault = true;
      return;
    }
    const [, , upX, upY] = state.matrix;
    const look: TextLook = { source: state.source, gap: size ? state.space / size : 0, edge: state.edge, line: state.line * Math.hypot(upX, upY), alpha: state.alpha };
    const out: (string | number)[] = [];
    const add = (part: string | number) => {
      const end = out.at(-1);
      if (typeof end === 'string' && typeof part === 'string') out[out.length - 1] = end + part;
      else if (typeof end === 'number' && typeof part === 'number') out[out.length - 1] = end + part;
      else out.push(part);
    };
    const go = (by: number) => { this.at = times([1, 0, 0, 1, by, 0], this.at); };
    let removes = false;
    for (const part of parts) {
      if (typeof part === 'number') {
        go((-part / 1000) * size * stretch);
        add(part);
      }
      if (!isText(part)) continue;
      for (const bytes of font.cut(part.bytes)) {
        const width = font.width(bytes);
        const step = width * size + state.space + (bytes === ' ' ? state.word : 0);
        const matrix = times(times(unit, this.at), state.matrix);
        const glyph: Glyph = { quad: quadOf(matrix, 0, font.bottom, width, font.top), matrix, bytes, width, letters: font.letters(bytes), font: fontDict, paint: state.paint, mode: state.mode, look };
        const goes = this.hidden > 0 || this.isHit(glyph.quad) || this.isOutside(glyph.quad) || rules.letter?.(glyph);
        if (goes) {
          this.job.removed.push(glyph);
          removes = true;
          if (size) add((-step / size) * 1000);
        } else add(bytes);
        go(step * stretch);
      }
    }
    if (removes) this.patch.replace(from, to, `${before}[${out.map((part) => (typeof part === 'number' ? number(part) : letters(part))).join(' ')}] TJ`);
  }

  private draw(command: string, n: number[], from: number): void {
    const shape = (this.shape ??= { from, strokes: [], clips: '' });
    const { matrix } = this.state;
    const at = (i: number): Point => move(matrix, [n[i] ?? 0, n[i + 1] ?? 0]);
    const raw = `${n.map(number).join(' ')} ${command} `;
    if (command === 're') {
      const [x = 0, y = 0, width = 0, height = 0] = n;
      shape.strokes.push({ points: [...quadOf(matrix, x, y, x + width, y + height)], closed: true, curved: false, raw });
      return;
    }
    if (command === 'm' || !shape.strokes.length) {
      shape.strokes.push({ points: command === 'h' ? [] : [at(Math.max(0, n.length - 2))], closed: false, curved: false, raw });
      return;
    }
    let stroke = shape.strokes.at(-1)!;
    if (stroke.closed && command !== 'h') {
      // After a closed line, the next one starts at the same place.
      const start = stroke.points[0]!;
      const back = inverse(matrix);
      stroke = { points: [start], closed: false, curved: false, raw: back ? `${move(back, start).map(number).join(' ')} m ` : '' };
      shape.strokes.push(stroke);
    }
    stroke.raw += raw;
    if (command === 'h') stroke.closed = true;
    else for (let i = 0; i + 1 < n.length; i += 2) stroke.points.push(at(i));
    if (command === 'c' || command === 'v' || command === 'y') stroke.curved = true;
  }

  private paint(paint: string, from: number, to: number): void {
    const { shape } = this;
    this.shape = null;
    if (this.hidden) {
      if (paint !== 'n') this.patch.replace(from, to, 'n');
      return;
    }
    const strokes = shape?.strokes.filter(({ points }) => points.length) ?? [];
    if (!shape || !strokes.length) return;
    const all = strokes.flatMap(({ points }) => points);
    const bounds = boundsOf(all);
    const spread = { ...bounds, right: bounds.right + 1e-6, bottom: bounds.bottom + 1e-6 };
    const { holes: every, visible } = this.rules;
    const write = (text: string) => this.patch.replace(shape.from, to, text);
    // The width of a line can reach into the page from outside.
    const isFar = visible !== undefined && !overlaps(spread, { x: visible.x - BLEED, y: visible.y - BLEED, right: visible.right + BLEED, bottom: visible.bottom + BLEED });
    // Nothing is left to see through a clip that lies in an empty place.
    if (isFar || every.some((hole) => holds(hole, bounds, GRAZE))) return write(shape.clips ? `0 0 0 0 re ${shape.clips} n` : '');
    const holes = every.filter((hole) => overlaps(spread, hole));
    if (!holes.length) return;
    if (isFilled(paint) && this.state.tiled) {
      this.job.fault = true;
      return;
    }
    if (!all.some(([x, y]) => holes.some((hole) => x > hole.x + GRAZE && x < hole.right - GRAZE && y > hole.y + GRAZE && y < hole.bottom - GRAZE))) return;
    if (paint === 'n' && !shape.clips) return write('');
    const next = cutShape(strokes, shape.clips ? 'f' : paint, holes, this.state.matrix);
    if (next === null) this.job.fault = true;
    // The edge of a box that only clips tells no more than the black box itself.
    else if (!shape.clips) write(next);
  }

  private smallPicture(from: number, to: number): void {
    const quad = quadOf(this.state.matrix, 0, 0, 1, 1);
    if (this.isGone(quad)) return this.patch.replace(from, to, '');
    this.job.shown.push(quad);
    if (this.isHit(quad)) this.job.fault = true;
  }

  private object(key: Operand | undefined, from: number, to: number): void {
    const { objects } = this;
    const ref = this.entry('/XObject', key);
    const object = objects.dict(ref);
    if (!object || !isReference(ref)) return;
    if (this.hidden || this.rules.isOff(object['/OC'])) return this.patch.replace(from, to, '');
    if (object['/Subtype'] === '/Form') {
      const next = this.job.group(ref, object, this.resources, this.state, this.depth, 0);
      if (next) this.patch.replace(from, to, `${this.put('/XObject', next)} Do`);
      return;
    }
    const quad = quadOf(this.state.matrix, 0, 0, 1, 1);
    if (this.isGone(quad)) return this.patch.replace(from, to, '');
    this.job.shown.push(quad);
    const back = inverse(this.state.matrix);
    const holes = [...this.rules.holes.filter((hole) => touches(quad, hole, GRAZE)), ...this.edges(quad)];
    if (back && holes.length) this.patch.replace(from, to, `${this.put('/XObject', this.job.picture(ref, this.state.matrix, back, holes))} Do`);
  }

  /** The parts of a picture that lie far outside the page. */
  private edges(quad: Quad): Area[] {
    const { visible } = this.rules;
    if (!visible) return [];
    const box = boundsOf(quad);
    return without({ x: box.x - 1, y: box.y - 1, right: box.right + 1, bottom: box.bottom + 1 }, visible).filter((part) => touches(quad, part, BLEED / 2));
  }

  private mark(command: string, [tag, settings]: Operand[], from: number, to: number): void {
    const { objects } = this;
    const listed = this.entry('/Properties', settings);
    const isHidden = command === 'BDC' && tag === '/OC' && this.rules.isOff(listed);
    if (command === 'BDC') this.marks.push(isHidden);
    if (isHidden) this.hidden += 1;
    const own = dictOf(settings) ?? objects.dict(listed);
    if (!own || !SPOKEN.some((entry) => entry in own)) return;
    const id = isDict(own as Value) ? objects.number(own['/MCID'] as Value) : null;
    this.patch.replace(from, to, `${name(typeof tag === 'string' ? tag : '/Span')} ${id === null ? (command === 'BDC' ? 'BMC' : 'MP') : `${operand({ dict: { '/MCID': id } })} ${command}`}`);
  }
}
