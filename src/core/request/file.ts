import type { PageFacts } from '../geometry.ts';
import { PLACE_KINDS, type PlaceKind } from '../marks.ts';
import { MAX_LABEL, MAX_MESSAGE, MAX_NAME, MAX_PEOPLE, MAX_PLACES, stampName, type Person, type RequestPlace, type SignRequest } from './request.ts';

/** Reads and writes the data of a request. The file can come from anybody, so nothing in it is trusted. */

const FORMAT = 'ownpdf-request';
const VERSION = 1;
/** Rounding can put a place a little outside the page. */
const SPARE = 1;
/** Longer data is not from this app. */
export const MAX_BYTES = 1_000_000;

export const writeRequest = (request: SignRequest): string => JSON.stringify({ format: FORMAT, version: VERSION, ...request });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown, longest: number): value is string => typeof value === 'string' && value.length <= longest;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z]\d{1,6}$/.test(value);
const isTime = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(value);
const isLength = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const areDifferent = (values: string[]): boolean => new Set(values).size === values.length;

function readPerson(value: unknown): Person | null {
  if (!isRecord(value)) return null;
  const { id, name, signed } = value;
  return isId(id) && isText(name, MAX_NAME) && name.trim() && (signed === null || isTime(signed)) ? { id, name, signed } : null;
}

function readPlace(value: unknown, pages: PageFacts[]): RequestPlace | null {
  if (!isRecord(value)) return null;
  const { id, person, kind, page, label, required, x, y, width, height } = value;
  const size = typeof page === 'number' ? pages[page - 1] : undefined;
  if (!size || !isId(id) || !isId(person) || !PLACE_KINDS.includes(kind as PlaceKind) || !isText(label, MAX_LABEL) || typeof required !== 'boolean') return null;
  if (!isLength(x) || !isLength(y) || !isLength(width) || !isLength(height) || width <= 0 || height <= 0) return null;
  if (x < -SPARE || y < -SPARE || x + width > size.width + SPARE || y + height > size.height + SPARE) return null;
  return { id, person, kind: kind as PlaceKind, page: page as number, label, required, x, y, width, height };
}

function readList<T>(value: unknown, most: number, read: (entry: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || !value.length || value.length > most) return null;
  const list = value.flatMap((entry) => read(entry) ?? []);
  return list.length === value.length ? list : null;
}

/**
 * "stamps" are the visible places in the file: the page of each name. "broken" means that the data is not right, or
 * that the pages have changed since the request was made.
 */
export function readRequest(text: string, pages: PageFacts[], stamps: ReadonlyMap<string, number>): SignRequest | 'broken' {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return 'broken';
  }
  if (!isRecord(data) || data.format !== FORMAT || data.version !== VERSION) return 'broken';
  const { title, message, ordered } = data;
  const people = readList(data.people, MAX_PEOPLE, readPerson);
  const places = readList(data.places, MAX_PLACES, (value) => readPlace(value, pages));
  if (!isText(title, MAX_LABEL) || !isText(message, MAX_MESSAGE) || typeof ordered !== 'boolean' || !people || !places) return 'broken';
  if (!areDifferent(people.map(({ id }) => id)) || !areDifferent(places.map(({ id }) => id))) return 'broken';
  const waiting = new Set(people.filter((person) => person.signed === null).map(({ id }) => id));
  if (!places.every((place) => waiting.has(place.person) && stamps.get(stampName(place.id)) === place.page)) return 'broken';
  if (![...waiting].every((id) => places.some((place) => place.person === id))) return 'broken';
  return { title, message, ordered, people, places };
}
