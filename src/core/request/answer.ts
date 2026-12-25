import { Problem } from '../errors.ts';
import { withExtension } from '../fileNames.ts';
import type { Signature } from '../marks.ts';
import type { PlanInput } from '../tool.ts';
import type { Doc, Plan } from '../types.ts';
import { answerMarks, type Answer } from './looks.ts';
import { nextPeople, placesOf, waitingPeople, type RequestPlace, type SignRequest } from './request.ts';

/** What a person does with a request: choose the own name, and fill in the own places. */

export interface AnswerOptions {
  /** Null: the page of the first place. */
  page: number | null;
  person: string | null;
  answers: Record<string, Answer>;
  /** The last signature and the last initials. The next place of that kind gets them with one click. */
  hands: Partial<Record<'signature' | 'initials', Signature>>;
  /** The date as this person writes it. */
  today: string;
}
export const newAnswers = (): AnswerOptions => ({ page: null, person: null, answers: {}, hands: {}, today: '' });

/** Another person starts with empty places. */
export const asPerson = ({ today }: AnswerOptions, person: string): AnswerOptions => ({ ...newAnswers(), today, person });

export const requestOf = (doc: Pick<Doc, 'request'> | undefined): SignRequest | null => (doc?.request && doc.request !== 'broken' ? doc.request : null);

/** The person who signs now. When only one can, there is nothing to choose. */
export function signerOf(request: SignRequest, { person }: Pick<AnswerOptions, 'person'>): string | null {
  const next = nextPeople(request);
  return next.find(({ id }) => id === person)?.id ?? (next.length === 1 ? next[0]!.id : null);
}

export function ownPlaces(request: SignRequest | null, options: AnswerOptions): RequestPlace[] {
  const signer = request && signerOf(request, options);
  return signer ? placesOf(request, signer) : [];
}

/** The name and the date fill themselves in. */
export function answerOf(request: SignRequest, place: RequestPlace, { answers, today }: AnswerOptions): Answer | null {
  if (place.kind === 'date') return today;
  const given = answers[place.id];
  if (given !== undefined) return given;
  return place.kind === 'name' ? request.people.find(({ id }) => id === place.person)!.name : null;
}

export const handOf = ({ kind }: RequestPlace): 'signature' | 'initials' => (kind === 'initials' ? 'initials' : 'signature');

export const withAnswer = ({ answers }: AnswerOptions, place: RequestPlace, answer: Answer): Partial<AnswerOptions> => ({ answers: { ...answers, [place.id]: answer } });

export const withHand = (options: AnswerOptions, place: RequestPlace, hand: Signature): Partial<AnswerOptions> =>
  ({ ...withAnswer(options, place, hand), hands: { ...options.hands, [handOf(place)]: hand } });

/** An empty place gets the last signature of its kind at once. Null: there is none yet, or the person wants another one. */
export function withLastHand(options: AnswerOptions, place: RequestPlace): Partial<AnswerOptions> | null {
  const last = options.hands[handOf(place)];
  return last && !options.answers[place.id] ? withAnswer(options, place, last) : null;
}

export const isFilled = (answer: Answer | null): boolean => (typeof answer === 'string' ? answer.trim() !== '' : answer !== null && answer !== false);

/** The places that must have an answer and have none. */
export const openPlaces = (request: SignRequest, options: AnswerOptions): RequestPlace[] =>
  ownPlaces(request, options).filter((place) => place.required && !isFilled(answerOf(request, place, options)));

/** The empty place that comes after the given one on the pages, also when it is optional. After the last one comes the first. */
export function nextPlace(request: SignRequest, options: AnswerOptions, after: string | null): RequestPlace | null {
  const places = ownPlaces(request, options);
  const at = places.findIndex(({ id }) => id === after) + 1;
  return [...places.slice(at), ...places.slice(0, at)].find((place) => !isFilled(answerOf(request, place, options))) ?? null;
}

export const shownPage = (request: SignRequest | null, options: AnswerOptions): number => options.page ?? ownPlaces(request, options)[0]?.page ?? 1;

/** "partly" is the end of the name while others still have to sign, such as "signed 1 of 3". */
type Partly = (signed: number, all: number) => string;

/** The new name shows how many people have signed, this one included. */
export function answerName(request: SignRequest, suffix: string, partly: Partly): string {
  const all = request.people.length;
  const left = waitingPeople(request).length - 1;
  return `${request.title} ${left ? `${suffix} ${partly(all - left, all)}` : suffix}`;
}

export function planAnswer(input: PlanInput<AnswerOptions>, partly: Partly): Plan {
  const { options, docs, outName, suffix } = input;
  const [doc] = docs;
  if (!doc!.request) throw new Problem('no-request');
  const request = requestOf(doc);
  if (!request) throw new Problem('request-broken');
  const person = signerOf(request, options);
  if (!person) throw new Problem('choose-person');
  if (openPlaces(request, options).length) throw new Problem('places-left');
  return {
    kind: 'answer', archive: '',
    outputs: [{
      fileId: doc!.id, name: withExtension(outName?.trim() || answerName(request, suffix, partly), 'pdf'), request, person,
      marks: ownPlaces(request, options).flatMap((place) => answerMarks(place, answerOf(request, place, options))),
    }],
  };
}
