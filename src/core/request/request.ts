import type { Box } from '../geometry.ts';
import type { PlaceKind } from '../marks.ts';

/** A signature request travels inside the PDF that it is about. These are its rules. */

/** "signed" is the time on the clock of the person who signed. Null: this person has not signed yet. */
export interface Person { id: string; name: string; signed: string | null }
/** A place that waits for one person. When the person has signed, the place is no longer here. */
export interface RequestPlace extends Box { id: string; person: string; kind: PlaceKind; page: number; label: string; required: boolean }
/** "title" is the name of the first file. "ordered": the people sign one after another, as listed. */
export interface SignRequest { title: string; message: string; ordered: boolean; people: Person[]; places: RequestPlace[] }

/** The name of the data file inside the PDF. */
export const REQUEST_FILE = 'ownpdf-request.json';
/** The visible place of "f3" is a stamp with this name. */
export const stampName = (id: string): string => `ownpdf-${id}`;

export const MAX_PEOPLE = 20;
export const MAX_PLACES = 500;
export const MAX_NAME = 100;
export const MAX_LABEL = 200;
export const MAX_MESSAGE = 2000;

const COLORS = ['#17614C', '#9A4A00', '#3D4FA1', '#A3245B', '#0B6480', '#6B5A00', '#7A3E9D', '#B3261E'];
export const personColor = (people: readonly { id: string }[], id: string): string => COLORS[Math.max(0, people.findIndex((person) => person.id === id)) % COLORS.length]!;

export const waitingPeople = ({ people }: SignRequest): Person[] => people.filter((person) => person.signed === null);
/** The people who can sign now. */
export const nextPeople = (request: SignRequest): Person[] => (request.ordered ? waitingPeople(request).slice(0, 1) : waitingPeople(request));

const inOrder = (a: RequestPlace, b: RequestPlace): number => a.page - b.page || a.y - b.y || a.x - b.x;
/** The places of one person, as somebody reads the pages. */
export const placesOf = (request: SignRequest, person: string): RequestPlace[] => request.places.filter((place) => place.person === person).sort(inOrder);

/** The request after one person has signed. */
export const afterSigning = (request: SignRequest, person: string, when: string): SignRequest => ({
  ...request, people: request.people.map((entry) => (entry.id === person ? { ...entry, signed: when } : entry)), places: request.places.filter((place) => place.person !== person),
});
