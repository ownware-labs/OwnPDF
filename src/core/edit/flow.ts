import { isWide, type Letter } from '../layout/page.ts';
import { spaceOf, type BlockEdit } from './blocks.ts';
import { lengthOf, signsOf, startsOf, type Sign } from './signs.ts';

/** Sets a changed text in lines. Lines before the change stay, and so do those after it when the text meets its old lines again. */

/** Where a letter of the page really stands, and how much room it takes, in points on the page as it is seen. */
export interface Metric { x: number; wide: number }
/** What the fonts say. All answers are numbers that are known already. */
export interface Fonts {
  place: (letter: Letter) => Metric;
  /** The room for a new letter in the font of another one. Null: that font does not have it. */
  room: (text: string, like: Letter) => number | null;
  /** The room for a word in a bundled font. */
  other: (word: string, like: Letter) => number;
}

/** A word that the font of the document cannot write. */
export interface OtherWord { text: string; like: Letter }
/** A letter in its own font, or a whole word in a bundled one. "scale" is the change of its size. */
export type Written = { kind: 'own'; text: string; from: Letter | null; like: Letter; x: number; base: number; wide: number } | ({ kind: 'other'; x: number; base: number; wide: number } & OtherWord);
/** "old" is the line of the block that this is, when only its place changes. */
export interface FlowLine { old: number | null; x: number; right: number; base: number; items: Written[] }
export interface Flow { lines: FlowLine[]; scale: number; /** Lines of the block that are not at their old place any more. */ gone: number[] }

type Token = { kind: 'word'; signs: Sign[]; isOther: boolean } | { kind: 'space' | 'break'; sign: Sign };

/** Chinese signs that never start a line, and those that never end one. */
const [CLOSING, OPENING] = [/[，。、；：？！）》】」』”’…,.;:?!)\]}]/, /[（《【「『“‘([{]/];
/** The top of the letters, as a share of their size. It stays when the size changes. */
const TOP = 0.8;
/** A line can be a little longer than its place, because spaces can be made smaller. */
const [SLACK, SQUEEZE] = [0.5, 0.015];
/** Spaces that would get wider than this many letter heights stay as they are. */
const WIDEST = 2;

function tokensOf(signs: Sign[], isOwn: (sign: Sign) => boolean): Token[] {
  const out: Token[] = [];
  let glued = false;
  for (const sign of signs) {
    if (sign.text === '\n' || !sign.text.trim()) {
      out.push({ kind: sign.text === '\n' ? 'break' : 'space', sign });
      glued = false;
      continue;
    }
    const last = out.at(-1);
    const end = last?.kind === 'word' ? last.signs.at(-1)!.text : '';
    const isApart = (isWide(sign.text) || isWide(end)) && !CLOSING.test(sign.text) && !glued;
    if (last?.kind === 'word' && !isApart) last.signs.push(sign);
    else out.push({ kind: 'word', signs: [sign], isOther: false });
    glued = OPENING.test(sign.text);
  }
  for (const token of out) if (token.kind === 'word') token.isOther = !token.signs.every(isOwn);
  return out;
}

const wordOf = (signs: Sign[]): OtherWord => ({ text: signs.map((sign) => sign.text).join(''), like: (signs.find((sign) => !sign.from) ?? signs[0]!).like });
const lengthOfSign = (sign: Sign): number => Array.from(sign.text).length;
const isRebuilt = ({ block, size, font }: BlockEdit): boolean => size !== block.size || font !== 'own';
const ownTest = ({ font }: BlockEdit, room: Fonts['room']) => (sign: Sign): boolean => font === 'own' && (sign.from !== null || room(sign.text, sign.like) !== null);

/** The words that need a bundled font. The engine measures them before the text is set. */
export const otherWords = (edit: BlockEdit, room: Fonts['room']): OtherWord[] =>
  tokensOf(signsOf(edit.block, edit.text), ownTest(edit, room)).flatMap((token) => (token.kind === 'word' && token.isOther ? [wordOf(token.signs)] : []));

export function flowOf(edit: BlockEdit, fonts: Fonts): Flow {
  const { block, text, size, color, dx, dy } = edit;
  const { lines: olds, align, justified, from, to } = block;
  const scale = size / block.size;
  const signs = signsOf(block, text);
  const tokens = tokensOf(signs, ownTest(edit, fonts.room));
  const [starts, length, chars] = [startsOf(olds), lengthOf(olds), Array.from(text).length];
  const top = olds[0]!.base - TOP * block.size;
  const last = olds.length - 1;
  const oldBase = (n: number): number => (n <= last ? olds[n]!.base : olds[last]!.base + (n - last) * block.step);
  const baseOf = (n: number): number => top + (oldBase(n) - top) * scale;
  // The font knows the space of a justified text better than its stretched lines.
  const space = ((justified ? fonts.room(' ', olds[0]!.pieces.find((piece) => piece.letter)!.letter!) : null) ?? spaceOf(block) * block.size) * scale;

  // The number of the sign with which each token starts.
  const signAt: number[] = [];
  let count = 0;
  for (const token of tokens) {
    signAt.push(count);
    count += token.kind === 'word' ? token.signs.length : 1;
  }
  /** The end of the signs from "start" on that follow each other as in the old text. */
  const longest = (start: number, end = signs.length): number => {
    let at = start;
    for (let old = signs[start]?.old ?? -1; at < end && old >= 0 && signs[at]!.old === old; at += 1) old += lengthOfSign(signs[at]!);
    return at;
  };
  // The first sign that is not where it was. A text that only lost its end differs there.
  const changed = signs[0]?.old === 0 ? longest(0) : 0;
  const same = changed ? signs[changed - 1]!.old + lengthOfSign(signs[changed - 1]!) : 0;
  const isSame = same === length && changed === signs.length;
  const firstLine = (): number => {
    if (isRebuilt(edit)) return 0;
    if (isSame) return olds.length;
    // A word at the start of a line can move to the line before, when it gets shorter or when another one takes its place.
    const word = tokens.findLastIndex((token, i) => token.kind === 'word' && signAt[i]! <= changed);
    const own = word >= 0 && changed <= signAt[word]! + (tokens[word] as { signs: Sign[] }).signs.length ? signs[signAt[word]!]!.old : -1;
    let line = Math.max(0, starts.findLastIndex((entry) => entry < (own >= 0 ? Math.min(own, same) : same)));
    // A divided word starts on the line before.
    while (line > 0 && olds[line - 1]!.glue === '-') line -= 1;
    return line;
  };
  const first = firstLine();
  /** The old line with exactly these signs. */
  const oldLine = (start: number, end: number): number | null => {
    if (isRebuilt(edit) || longest(start, end) < end) return null;
    const line = starts.indexOf(signs[start]!.old);
    const after = signs[end - 1]!.old + lengthOfSign(signs[end - 1]!);
    return line >= 0 && after === (line === last ? length : starts[line + 1]! - (olds[line]!.glue === ' ' ? 1 : 0)) && olds[line]!.glue !== '-' ? line : null;
  };

  const step = (sign: Sign, next: Sign | undefined): number => {
    if (!sign.from) return fonts.room(sign.text, sign.like)! * scale;
    const place = fonts.place(sign.from);
    const isNext = next?.from && next.line === sign.line && next.old === sign.old + lengthOfSign(sign);
    return (isNext ? fonts.place(next.from!).x - place.x : place.wide) * scale;
  };
  const wideOf = (token: Token & { kind: 'word' }): number => {
    if (!token.isOther) return token.signs.reduce((sum, sign, i) => sum + step(sign, token.signs[i + 1]), 0);
    const word = wordOf(token.signs);
    return fonts.other(word.text, word.like) * scale;
  };
  /** A space between two words that were neighbours keeps its width. */
  const gapOf = (n: number): number => {
    const [before, token, after] = [tokens[n - 1], tokens[n], tokens[n + 1]];
    if (token?.kind !== 'space' || justified || before?.kind !== 'word' || after?.kind !== 'word' || before.isOther || after.isOther) return space;
    const [a, b] = [before.signs.at(-1)!, after.signs[0]!];
    return a.from && b.from && a.line === b.line && token.sign.line === a.line && b.old === a.old + lengthOfSign(a) + 1 ? (fonts.place(b.from).x - fonts.place(a.from).x - fonts.place(a.from).wide) * scale : space;
  };

  const middle = (block.x + block.right) / 2;
  const lefts = olds.map((line) => fonts.place(line.pieces.find((piece) => piece.letter)!.letter!).x);
  const startOf = (n: number): number => (n === 0 ? lefts[0]! : Math.min(...(last > 0 ? lefts.slice(1) : lefts)));
  const roomOf = (n: number): number => (align === 'left' ? to - startOf(n) : align === 'right' ? block.right - from : 2 * Math.min(middle - from, to - middle));

  /** Writes the tokens from "start" to "end" as line "n". */
  const write = (n: number, start: number, end: number, isEnd: boolean): FlowLine => {
    const base = baseOf(n);
    const parts = tokens.slice(start, end).map((token, i) => ({ token, wide: token.kind === 'word' ? wideOf(token) : gapOf(start + i) }));
    const full = parts.reduce((sum, part) => sum + part.wide, 0);
    const spare = roomOf(n) - full;
    const spaces = parts.filter(({ token }) => token.kind === 'space').length;
    // A Chinese line has no spaces. There the words themselves move a little.
    const joints = spaces || parts.length - 1;
    const isFilled = align === 'left' && justified && !isEnd && joints > 0 && spare / joints < WIDEST * size;
    const more = isFilled ? spare / joints : 0;
    let x = align === 'left' ? startOf(n) : align === 'right' ? block.right - full : middle - full / 2;
    const line: FlowLine = { old: null, x, right: x, base, items: [] };
    for (const [i, { token, wide }] of parts.entries()) {
      if (token.kind === 'word' && token.isOther) line.items.push({ kind: 'other', ...wordOf(token.signs), x, base: base + token.signs[0]!.drop * scale, wide });
      else {
        let place = x;
        for (const [k, sign] of (token.kind === 'word' ? token.signs : token.kind === 'space' ? [token.sign] : []).entries()) {
          const own = token.kind === 'word' ? step(sign, token.signs[k + 1]) : wide;
          line.items.push({ kind: 'own', text: sign.text, from: sign.from, like: sign.like, x: place, base: base + sign.drop * scale, wide: own });
          place += own;
        }
      }
      x += wide + (i < parts.length - 1 && (spaces ? token.kind === 'space' : true) ? more : 0);
      if (token.kind === 'word') line.right = x;
    }
    return line;
  };
  /** Moves an old line as it is. */
  const keep = (old: number, n: number): FlowLine => ({
    old, x: olds[old]!.x, right: olds[old]!.right, base: baseOf(n),
    items: olds[old]!.pieces.flatMap((piece): Written[] => (piece.letter ? [{ kind: 'own', text: piece.text, from: piece.letter, like: piece.letter, x: fonts.place(piece.letter).x, base: baseOf(n) + piece.letter.base - olds[old]!.base, wide: fonts.place(piece.letter).wide }] : [])),
  });

  const lines: FlowLine[] = olds.slice(0, first).map((_, n) => keep(n, n));
  let now = first < olds.length ? tokens.findIndex((_, i) => signAt[i]! >= changed || signs[signAt[i]!]!.old >= starts[first]!) : tokens.length;
  if (now < 0) now = tokens.length;
  while (now < tokens.length) {
    const n = lines.length;
    // From here on, the text can be the same as from one of the old lines on.
    const old = isRebuilt(edit) || longest(signAt[now]!) < signs.length || signs.at(-1)!.old + lengthOfSign(signs.at(-1)!) !== length ? -1 : starts.indexOf(signs[signAt[now]!]!.old);
    if (old >= 0) {
      for (let line = old; line <= last; line += 1) lines.push(keep(line, lines.length));
      break;
    }
    const most = roomOf(n) + (justified ? SQUEEZE * roomOf(n) : 0) + SLACK;
    let [end, wide, waiting] = [now, 0, 0];
    for (let i = now; i < tokens.length && tokens[i]!.kind !== 'break'; i += 1) {
      const token = tokens[i]!;
      if (token.kind === 'space') waiting += gapOf(i);
      else if (token.kind === 'word') {
        const own = wideOf(token);
        if (end > now && wide + waiting + own > most) break;
        [end, wide, waiting] = [i + 1, wide + waiting + own, 0];
      }
    }
    if (end === now) while (end < tokens.length && tokens[end]!.kind === 'space') end += 1;
    let next = end;
    while (tokens[next]?.kind === 'space') next += 1;
    const isEnd = next >= tokens.length || tokens[next]!.kind === 'break';
    const known = end > now ? oldLine(signAt[now]!, signAt[end] ?? signs.length) : null;
    lines.push(known === null ? write(n, now, end, isEnd) : keep(known, n));
    now = tokens[next]?.kind === 'break' ? next + 1 : next;
  }
  const isMoved = dx !== 0 || dy !== 0 || color !== null || isRebuilt(edit);
  const stays = (n: number): boolean => !isMoved && lines.some((line, i) => line.old === n && i === n);
  const moved = lines.map((line) => ({ ...line, x: line.x + dx, right: line.right + dx, base: line.base + dy, items: line.items.map((item) => ({ ...item, x: item.x + dx, base: item.base + dy })) }));
  return { lines: chars ? moved.filter((line, n) => isMoved || line.old !== n) : [], scale, gone: olds.flatMap((_, n) => (stays(n) ? [] : [n])) };
}
