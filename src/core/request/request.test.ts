import { describe, expect, it } from 'vitest';
import { askWords } from '../../i18n/request.ts';
import { PdfObjects } from '../archive/objects.ts';
import { drawnMark, placeMark } from '../editing.ts';
import { Problem } from '../errors.ts';
import type { PlaceKind, PlaceMark, Signature } from '../marks.ts';
import type { Doc, Plan } from '../types.ts';
import { answerOf, newAnswers, nextPlace, openPlaces, ownPlaces, planAnswer, signerOf, withHand, withLastHand, type AnswerOptions } from './answer.ts';
import { activePerson, addPerson, dressed, forPerson, newAsk, placesIn, planAsk, removePerson, renamePerson, shiftPerson, type AskOptions } from './ask.ts';
import { readRequest, writeRequest } from './file.ts';
import { answerMarks, placeLook } from './looks.ts';
import { afterSigning, nextPeople, personColor, placesOf, stampName, type SignRequest } from './request.ts';
import { dropEmptyFileList, keepStartView, removeStamps } from './objects.ts';

const PAGE = { width: 600, height: 800 };
const words = askWords('en');
const doc = (more: Partial<Doc> = {}): Doc => ({ id: 'a', name: 'Lease 2027.pdf', size: 1, kind: 'pdf', format: 'pdf', pages: [PAGE, PAGE], guard: 'none', printable: true, ...more }) as Doc;
const input = <O extends object>(options: O, from = doc(), suffix = 'to sign') => ({ docs: [from], items: [], options, outName: null, suffix, lang: 'en' as const });

/** The user takes a tool and clicks on a page. */
const put = (state: AskOptions, kind: PlaceKind, page: number, x: number, y: number): AskOptions => {
  const ready = { ...state, page, armed: `place-${kind}` as const };
  return { ...ready, ...placeMark(ready, drawnMark(ready, PAGE, [[x, y]], { today: '', fields: { text: '', check: '', radio: '', choice: '' }, option: '' })!) };
};
const codeOf = (work: () => unknown): string => {
  try {
    work();
    return 'no problem';
  } catch (error) {
    return error instanceof Problem ? error.code : String(error);
  }
};

const request = (more: Partial<SignRequest> = {}): SignRequest => ({
  title: 'Lease', message: 'Please sign', ordered: false,
  people: [{ id: 'p1', name: 'Aminah', signed: null }, { id: 'p2', name: '陈伟', signed: null }],
  places: [
    { id: 'f1', person: 'p1', kind: 'signature', page: 2, label: '', required: true, x: 10, y: 300, width: 170, height: 46 },
    { id: 'f2', person: 'p2', kind: 'signature', page: 1, label: '', required: true, x: 10, y: 10, width: 170, height: 46 },
    { id: 'f3', person: 'p1', kind: 'name', page: 1, label: '', required: true, x: 10, y: 200, width: 160, height: 22 },
    { id: 'f4', person: 'p1', kind: 'date', page: 1, label: '', required: true, x: 200, y: 200, width: 110, height: 22 },
    { id: 'f5', person: 'p1', kind: 'check', page: 1, label: 'I agree', required: false, x: 10, y: 400, width: 16, height: 16 },
  ],
  ...more,
});
const stampsOf = ({ places }: SignRequest): Map<string, number> => new Map(places.map(({ id, page }) => [stampName(id), page]));
const hand: Signature = { kind: 'ink', strokes: [[[0, 0], [1, 1]]], width: 90, height: 30, color: '#14261f' };

describe('who signs next', () => {
  it('lets everybody sign when there is no order, and one person when there is', () => {
    expect(nextPeople(request()).map(({ id }) => id)).toEqual(['p1', 'p2']);
    expect(nextPeople(request({ ordered: true })).map(({ id }) => id)).toEqual(['p1']);
  });

  it('takes the places of a person away when they have signed', () => {
    const next = afterSigning(request({ ordered: true }), 'p1', '2026-12-25T10:00:00+08:00');
    expect(next.places.map(({ id }) => id)).toEqual(['f2']);
    expect(nextPeople(next).map(({ id }) => id)).toEqual(['p2']);
    expect(nextPeople(afterSigning(next, 'p2', '2026-12-25T11:00:00+08:00'))).toEqual([]);
  });

  it('sorts the places as somebody reads the pages', () => {
    expect(placesOf(request(), 'p1').map(({ id }) => id)).toEqual(['f3', 'f4', 'f5', 'f1']);
  });
});

describe('the data in the file', () => {
  const read = (data: unknown, from = request()) => readRequest(typeof data === 'string' ? data : JSON.stringify(data), [PAGE, PAGE], stampsOf(from));
  const written = () => JSON.parse(writeRequest(request())) as { places: Record<string, unknown>[]; people: Record<string, unknown>[] } & Record<string, unknown>;

  it('comes back as it was written', () => {
    expect(read(writeRequest(request()))).toEqual(request());
    const half = afterSigning(request(), 'p1', '2026-12-25T10:00:00+08:00');
    expect(read(writeRequest(half), half)).toEqual(half);
  });

  it('drops what this app does not know', () => {
    expect(read({ ...written(), script: 'alert(1)' })).toEqual(request());
  });

  it.each<[string, (data: ReturnType<typeof written>) => unknown]>([
    ['not JSON', () => '{"format":'],
    ['a list', () => []],
    ['nothing', () => null],
    ['another format', (data) => ({ ...data, format: 'other' })],
    ['a newer version', (data) => ({ ...data, version: 2 })],
    ['no people', (data) => ({ ...data, people: [] })],
    ['too many people', (data) => ({ ...data, people: Array.from({ length: 21 }, (_, i) => ({ id: `p${i}`, name: 'x', signed: null })) })],
    ['two people with one id', (data) => ({ ...data, people: [data.people[0], data.people[0]] })],
    ['a person without a name', (data) => ({ ...data, people: [{ ...data.people[0], name: '  ' }, data.people[1]] })],
    ['a name that is not text', (data) => ({ ...data, people: [{ ...data.people[0], name: { toString: 1 } }, data.people[1]] })],
    ['a strange id', (data) => ({ ...data, people: [{ ...data.people[0], id: '__proto__' }, data.people[1]] })],
    ['a strange time', (data) => ({ ...data, people: [{ ...data.people[0], signed: 'yesterday' }, data.people[1]] })],
    ['a very long message', (data) => ({ ...data, message: 'x'.repeat(2001) })],
    ['a place for nobody', (data) => ({ ...data, places: [...data.places, { ...data.places[0], id: 'f9', person: 'p9' }] })],
    ['a place for somebody who signed', (data) => ({ ...data, people: [{ ...data.people[0], signed: '2026-12-25T10:00:00+08:00' }, data.people[1]] })],
    ['a person without a place', (data) => ({ ...data, places: data.places.filter(({ person }) => person === 'p1') })],
    ['an unknown kind', (data) => ({ ...data, places: [{ ...data.places[0], kind: 'script' }, ...data.places.slice(1)] })],
    ['a page that is not there', (data) => ({ ...data, places: [{ ...data.places[0], page: 3 }, ...data.places.slice(1)] })],
    ['half a page', (data) => ({ ...data, places: [{ ...data.places[0], page: 1.5 }, ...data.places.slice(1)] })],
    ['a place outside the page', (data) => ({ ...data, places: [{ ...data.places[0], x: 500 }, ...data.places.slice(1)] })],
    ['a size that is no number', (data) => ({ ...data, places: [{ ...data.places[0], width: '170' }, ...data.places.slice(1)] })],
  ])('refuses %s', (_, change) => {
    expect(read(change(written()))).toBe('broken');
  });

  it('refuses a file whose pages changed', () => {
    const text = writeRequest(request());
    const moved = stampsOf(request()).set(stampName('f1'), 1);
    expect(readRequest(text, [PAGE, PAGE], moved)).toBe('broken');
    expect(readRequest(text, [PAGE, PAGE], new Map())).toBe('broken');
    expect(readRequest(text, [PAGE], stampsOf(request()))).toBe('broken');
  });
});

describe('making a request', () => {
  const two = (): AskOptions => {
    let state = newAsk();
    state = { ...state, ...renamePerson(state, 'p1', ' Aminah ') };
    state = put(state, 'signature', 1, 100, 100);
    state = { ...state, ...addPerson(state) };
    state = { ...state, ...renamePerson(state, 'p2', '陈伟') };
    return put(state, 'signature', 2, 100, 100);
  };

  it('gives each new place to the active person', () => {
    const state = two();
    expect(activePerson(state)).toBe('p2');
    expect(placesIn(state).map(({ person, page }) => [person, page])).toEqual([['p1', 1], ['p2', 2]]);
    // A signature must be there. A check box is a choice.
    expect(placesIn(put(state, 'check', 1, 50, 50)).map(({ required }) => required)).toEqual([true, true, false]);
    expect(placesIn(put({ ...state, ...forPerson(state, 'p1') }, 'date', 1, 300, 300)).at(-1)!.person).toBe('p1');
  });

  it('writes the plan with names, places and the look of each place', () => {
    const plan = planAsk(input({ ...two(), ordered: true, message: ' Hello ' }), words) as Extract<Plan, { kind: 'request' }>;
    const [output] = plan.outputs;
    expect(output!.name).toBe('Lease 2027 to sign.pdf');
    expect(output!.request).toMatchObject({ title: 'Lease 2027', message: 'Hello', ordered: true, people: [{ id: 'p1', name: 'Aminah', signed: null }, { id: 'p2', name: '陈伟', signed: null }] });
    expect(output!.stamps.map(({ text, page }) => [text, page])).toEqual([['Signature: Aminah', 1], ['Signature: 陈伟', 2]]);
    expect(readRequest(writeRequest(output!.request), [PAGE, PAGE], stampsOf(output!.request))).toEqual(output!.request);
  });

  it('says what is missing', () => {
    const state = two();
    expect(codeOf(() => planAsk(input({ ...state, ...renamePerson(state, 'p2', ' ') }), words))).toBe('person-name');
    expect(codeOf(() => planAsk(input({ ...state, ...renamePerson(state, 'p2', 'AMINAH') }), words))).toBe('person-same');
    expect(codeOf(() => planAsk(input({ ...state, people: [...state.people, { id: 'p3', name: 'Ravi' }] }), words))).toBe('person-place');
    expect(codeOf(() => planAsk(input(state, doc({ request: request() })), words))).toBe('request-there');
    expect(codeOf(() => planAsk(input(state, doc({ request: 'broken' })), words))).toBe('request-there');
  });

  it('removes a person with all their places, also from the undo steps', () => {
    const state = two();
    const left = { ...state, ...removePerson(state, 'p2') };
    expect(left.people.map(({ id }) => id)).toEqual(['p1']);
    expect(activePerson(left)).toBe('p1');
    const all = [left.drawing.marks, ...left.drawing.past, ...left.drawing.future].flat();
    expect(all.some((mark) => mark.kind === 'place' && mark.person === 'p2')).toBe(false);
    expect(removePerson(left, 'p1')).toEqual({});
    // A new person never gets the id of somebody who was removed.
    expect(addPerson(left).people!.map(({ id }) => id)).toEqual(['p1', 'p3']);
  });

  it('changes the order, and stays in the list at its ends', () => {
    const state = two();
    expect(shiftPerson(state, 'p2', -1).people!.map(({ id }) => id)).toEqual(['p2', 'p1']);
    expect(shiftPerson(state, 'p1', -1).people!.map(({ id }) => id)).toEqual(['p1', 'p2']);
    expect(shiftPerson(state, 'p2', 1).people!.map(({ id }) => id)).toEqual(['p1', 'p2']);
  });

  it('shows whose place it is', () => {
    const state = two();
    const [first, second] = placesIn(state);
    expect(dressed(first!, state.people, words)).toMatchObject({ text: 'Signature: Aminah', color: personColor(state.people, 'p1') });
    expect(dressed({ ...second!, label: 'Director' }, [state.people[0]!, { id: 'p2', name: '' }], words).text).toBe('Director: Person 2');
    expect(placeLook({ ...(first as PlaceMark), want: 'check' })).toHaveLength(2);
  });
});

describe('answering a request', () => {
  const asked = (more: Partial<SignRequest> = {}) => doc({ name: 'Lease to sign.pdf', request: request(more) });
  const options = (more: Partial<AnswerOptions> = {}): AnswerOptions => ({ ...newAnswers(), person: 'p1', today: '25 Dec 2026', ...more });
  const partly = (signed: number, all: number) => `${signed} of ${all}`;

  it('chooses the person only when there is no choice', () => {
    expect(signerOf(request(), newAnswers())).toBeNull();
    expect(signerOf(request({ ordered: true }), newAnswers())).toBe('p1');
    expect(signerOf(request({ ordered: true }), { person: 'p2' })).toBe('p1');
    expect(ownPlaces(request(), newAnswers())).toEqual([]);
  });

  it('fills in the name and the date, and waits for the rest', () => {
    const [name, date] = placesOf(request(), 'p1');
    expect(answerOf(request(), name!, options())).toBe('Aminah');
    expect(answerOf(request(), date!, options({ answers: { f4: 'another day' } }))).toBe('25 Dec 2026');
    expect(openPlaces(request(), options()).map(({ id }) => id)).toEqual(['f1']);
    expect(openPlaces(request(), options({ answers: { f1: hand, f3: ' ' } })).map(({ id }) => id)).toEqual(['f3']);
  });

  it('leads through all empty places, and starts again after the last one', () => {
    const next = (after: string | null, answers = {}) => nextPlace(request(), options({ answers }), after)?.id ?? null;
    expect([next(null), next('f5'), next('f1')]).toEqual(['f5', 'f1', 'f5']);
    expect(next('f5', { f1: hand })).toBe('f5');
    expect(next(null, { f1: hand, f5: true })).toBeNull();
  });

  it('gives an empty place the last signature of its kind', () => {
    const signature = placesOf(request(), 'p1').at(-1);
    const initials = { ...signature!, id: 'f8', kind: 'initials' as const };
    const other = { ...signature!, id: 'f9' };
    expect(withLastHand(options(), signature!)).toBeNull();
    const signed = { ...options(), ...withHand(options(), signature!, hand) };
    expect(withLastHand(signed, other)).toEqual({ answers: { f1: hand, f9: hand } });
    expect(withLastHand(signed, initials)).toBeNull();
    // A second click on a filled place asks for another signature.
    expect(withLastHand(signed, signature!)).toBeNull();
  });

  it('puts the answers on the right pages and names the file by its state', () => {
    const plan = planAnswer(input(options({ answers: { f1: hand, f5: true } }), asked(), 'signed'), partly) as Extract<Plan, { kind: 'answer' }>;
    const [output] = plan.outputs;
    expect(output!.name).toBe('Lease signed 1 of 2.pdf');
    expect(new Set(output!.marks.map(({ page }) => page))).toEqual(new Set([1, 2]));
    const ids = output!.marks.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const last = asked(afterSigning(request(), 'p1', '2026-12-25T10:00:00+08:00'));
    expect(planAnswer(input({ ...newAnswers(), answers: { f2: hand } }, last, 'signed'), partly)).toMatchObject({ outputs: [{ name: 'Lease signed.pdf', person: 'p2' }] });
  });

  it('says what is missing', () => {
    expect(codeOf(() => planAnswer(input(options(), doc()), partly))).toBe('no-request');
    expect(codeOf(() => planAnswer(input(options(), doc({ request: 'broken' })), partly))).toBe('request-broken');
    expect(codeOf(() => planAnswer(input(newAnswers(), asked()), partly))).toBe('choose-person');
    expect(codeOf(() => planAnswer(input(options(), asked()), partly))).toBe('places-left');
  });

  it('draws nothing for an empty answer, and stays inside the place', () => {
    const [name, , check] = placesOf(request(), 'p1');
    expect([null, false, ''].flatMap((answer) => answerMarks(name!, answer))).toEqual([]);
    for (const mark of [...answerMarks(name!, 'A very long name that does not fit into its place at all, so it gets smaller'), ...answerMarks(check!, true)]) {
      const place = mark.kind === 'text' ? name! : check!;
      expect(mark).toMatchObject({ page: place.page });
      if ('x' in mark) expect(mark.x >= place.x && mark.y >= place.y - 0.01 && mark.y + mark.height <= place.y + place.height + 0.01).toBe(true);
    }
  });
});

describe('the traces of a request in the PDF', () => {
  it('removes only the stamps of this person', () => {
    const json = { qpdf: [{}, {
      'obj:1 0 R': { value: { '/Type': '/Page', '/Annots': ['2 0 R', '3 0 R', '4 0 R'] } },
      'obj:2 0 R': { value: { '/NM': 'u:ownpdf-f1' } }, 'obj:3 0 R': { value: { '/NM': 'u:ownpdf-f2' } }, 'obj:4 0 R': { value: { '/Subtype': '/Link' } },
    }] };
    const objects = new PdfObjects(json as never, new Map());
    removeStamps(objects, ['1 0 R'], ['f1']);
    expect(objects.dict('1 0 R')!['/Annots']).toEqual(['3 0 R', '4 0 R']);
  });

  const catalog = (root: object, files: object = {}) => new PdfObjects({ qpdf: [{}, { 'trailer': { value: { '/Root': '1 0 R' } }, 'obj:1 0 R': { value: root }, 'obj:2 0 R': { value: files } }] } as never, new Map());

  it('opens with the pages, unless the file already says how it opens', () => {
    const [plain, own] = [catalog({}), catalog({ '/PageMode': '/UseOutlines' })];
    [plain, own].forEach(keepStartView);
    expect([plain, own].map((objects) => objects.dict('1 0 R')!['/PageMode'])).toEqual(['/UseNone', '/UseOutlines']);
  });

  it('drops the empty list of files, but no files and no other names', () => {
    const after = (root: object, files: object) => {
      const objects = catalog(root, files);
      dropEmptyFileList(objects);
      return objects.dict('1 0 R');
    };
    expect(after({ '/Names': { '/EmbeddedFiles': '2 0 R' } }, { '/Names': [] })).toEqual({});
    expect(after({ '/Names': { '/EmbeddedFiles': '2 0 R', '/Dests': '3 0 R' } }, { '/Names': [] })).toEqual({ '/Names': { '/Dests': '3 0 R' } });
    expect(after({ '/Names': { '/EmbeddedFiles': '2 0 R' } }, { '/Names': ['u:other.txt', '5 0 R'] })).toEqual({ '/Names': { '/EmbeddedFiles': '2 0 R' } });
  });
});
