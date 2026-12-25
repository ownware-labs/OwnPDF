import { newEditState, type EditState } from '../editing.ts';
import { Problem } from '../errors.ts';
import { baseName } from '../fileNames.ts';
import { selectMark, type Mark, type PlaceKind, type PlaceMark } from '../marks.ts';
import { pdfName, type PlanInput } from '../tool.ts';
import type { Plan } from '../types.ts';
import { stampOf } from './looks.ts';
import { MAX_LABEL, MAX_MESSAGE, MAX_NAME, MAX_PEOPLE, MAX_PLACES, personColor, type RequestPlace } from './request.ts';

/** What the sender of a request chooses: the people, and the places on the pages. */

export interface AskPerson { id: string; name: string }
export interface AskOptions extends EditState { people: AskPerson[]; ordered: boolean; message: string; nextPerson: number }
/** "caption" is the text in a place, such as "Signature: Aminah". */
export interface AskWords { kinds: Record<PlaceKind, string>; caption: (what: string, who: string) => string; person: (number: number) => string }

export const newAsk = (): AskOptions => ({ ...newEditState(), people: [{ id: 'p1', name: '' }], ordered: false, message: '', nextPerson: 2 });

export const placesIn = ({ drawing }: Pick<AskOptions, 'drawing'>): PlaceMark[] => drawing.marks.filter((mark) => mark.kind === 'place');
/** The person who gets the next place. */
export const activePerson = ({ styles }: AskOptions): string => styles.place.person ?? '';

/** The next places are for this person. The selected place stays as it is. */
export const forPerson = (state: AskOptions, person: string): Partial<AskOptions> =>
  ({ styles: { ...state.styles, place: { ...state.styles.place, person } }, drawing: selectMark(state.drawing, null) });

export function addPerson(state: AskOptions): Partial<AskOptions> {
  if (state.people.length >= MAX_PEOPLE) return {};
  const id = `p${state.nextPerson}`;
  return { ...forPerson(state, id), people: [...state.people, { id, name: '' }], nextPerson: state.nextPerson + 1 };
}

export const renamePerson = ({ people }: AskOptions, id: string, name: string): Partial<AskOptions> =>
  ({ people: people.map((person) => (person.id === id ? { ...person, name: name.slice(0, MAX_NAME) } : person)) });

/** The places of the person go too, also from the steps that "undo" can bring back. */
export function removePerson(state: AskOptions, id: string): Partial<AskOptions> {
  if (state.people.length < 2) return {};
  const people = state.people.filter((person) => person.id !== id);
  const others = (marks: Mark[]) => marks.filter((mark) => mark.kind !== 'place' || mark.person !== id);
  const { marks, past, future } = state.drawing;
  const active = activePerson(state) === id ? people[0]!.id : activePerson(state);
  return { ...forPerson(state, active), people, drawing: { ...state.drawing, marks: others(marks), past: past.map(others), future: future.map(others), selected: null, step: null } };
}

export function shiftPerson({ people }: AskOptions, id: string, by: -1 | 1): Partial<AskOptions> {
  const from = people.findIndex((person) => person.id === id);
  const next = [...people];
  const [person] = next.splice(from, 1);
  next.splice(Math.max(0, from + by), 0, person!);
  return { people: next };
}

export const nameOf = (people: AskPerson[], id: string, words: Pick<AskWords, 'person'>): string => {
  const at = people.findIndex((person) => person.id === id);
  return people[at]?.name.trim() || words.person(at + 1);
};

/** Gives a place the color of its person, and its text. */
export const dressed = (mark: PlaceMark, people: AskPerson[], words: AskWords): PlaceMark =>
  ({ ...mark, color: personColor(people, mark.person), text: words.caption(mark.label.trim() || words.kinds[mark.want], nameOf(people, mark.person, words)) });

const rounded = (value: number): number => Math.round(value * 100) / 100;

export function planAsk(input: PlanInput<AskOptions>, words: AskWords): Plan {
  const [doc] = input.docs;
  const { ordered, message } = input.options;
  if (doc!.request) throw new Problem('request-there');
  const marks = placesIn(input.options);
  const people = input.options.people.map(({ id, name }) => ({ id, name: name.trim(), signed: null }));
  if (people.some(({ name }) => !name)) throw new Problem('person-name');
  if (new Set(people.map(({ name }) => name.toLowerCase())).size < people.length) throw new Problem('person-same');
  if (!people.every(({ id }) => marks.some((mark) => mark.person === id && mark.want === 'signature'))) throw new Problem('person-place');
  if (marks.length > MAX_PLACES) throw new Problem('places-many');
  const places = marks.map(({ person, want, page, label, required, x, y, width, height }, i): RequestPlace =>
    ({ id: `f${i + 1}`, person, kind: want, page, label: label.trim().slice(0, MAX_LABEL), required: required || want === 'signature', x: rounded(x), y: rounded(y), width: rounded(width), height: rounded(height) }));
  return {
    kind: 'request', archive: '',
    outputs: [{
      fileId: doc!.id, name: pdfName(input), request: { title: baseName(doc!.name).slice(0, MAX_LABEL), message: message.trim().slice(0, MAX_MESSAGE), ordered, people, places },
      stamps: places.map((place, i) => {
        const { color, text } = dressed(marks[i]!, people, words);
        return stampOf(place, color, text);
      }),
    }],
  };
}
