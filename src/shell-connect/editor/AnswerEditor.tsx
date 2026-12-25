import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { Signature } from '../../core/marks.ts';
import { answerOf, asPerson, isFilled, nextPlace, ownPlaces, requestOf, shownPage, signerOf, type AnswerOptions } from '../../core/request/answer.ts';
import { answerMarks, type Answer } from '../../core/request/looks.ts';
import { nextPeople, personColor, type RequestPlace } from '../../core/request/request.ts';
import type { Lang } from '../../core/tool.ts';
import { HTML_LANG } from '../../i18n/languages.ts';
import { REQUEST_WORDS, placeName } from '../../i18n/request.ts';
import { Glyph } from '../../shell/glyphs.tsx';
import { MarksLayer } from '../../shell/MarksLayer.tsx';
import type { EditorProps } from './props.ts';
import { SignatureDialog } from './SignatureDialog.tsx';
import { Stage } from './Stage.tsx';

/** A text place that is this high has room for a second line. */
const TWO_LINES = 32;
const LARGEST = 12;

/** The places of one person, as things to click and to write in. */
export function AnswerEditor({ lang, doc, options, set, pickPicture }: EditorProps<AnswerOptions>) {
  const w = REQUEST_WORDS[lang];
  const { answers, hands } = options;
  const request = requestOf(doc);
  const page = shownPage(request, options);
  const size = doc.pages[page - 1]!;
  const sheet = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState<RequestPlace | null>(null);
  const [goal, setGoal] = useState<{ id: string } | null>(null);
  const setToday = useEffectEvent((today: string) => set({ today }));
  useEffect(() => setToday(new Intl.DateTimeFormat(HTML_LANG[lang], { dateStyle: 'medium' }).format(new Date())), [lang]);

  const signer = request && signerOf(request, options);
  const places = ownPlaces(request, options);
  const next = request && nextPlace(request, options, goal?.id ?? null);
  const put = (place: RequestPlace, answer: Answer) => set({ answers: { ...answers, [place.id]: answer } });
  const toNext = () => {
    if (!next) return;
    set({ page: next.page });
    setGoal({ id: next.id });
  };
  const press = (place: RequestPlace) => {
    const last = hands[handOf(place)];
    if (last && !answers[place.id]) put(place, last);
    else setAsking(place);
  };
  const bar = request && (!signer ? (
    <span className="group-acts guide">
      <span className="count">{w.youAre}</span>
      {nextPeople(request).map(({ id, name }) => <button key={id} type="button" onClick={() => set(asPerson(options, id))}><i className="dot" style={{ background: personColor(request.people, id) }} /><span>{name}</span></button>)}
    </span>
  ) : (
    <span className="group-acts guide">
      <button type="button" disabled={!next} onClick={toNext}><Glyph name="down" /><span>{w.next}</span></button>
      <span className="count" role="status">{w.progress(places.filter((place) => isFilled(answerOf(request, place, options))).length, places.length)}</span>
    </span>
  ));
  return (
    <div className="editor">
      <Stage lang={lang} doc={doc} page={page} sheet={sheet} bar={bar} onPage={(number) => set({ page: number })}>
        {(scale) => (
          <div className="surface">
            {request && signer && places.filter((place) => place.page === page).map((place) => (
              <PlaceInput key={place.id} lang={lang} place={place} answer={answerOf(request, place, options)} letters={Math.min(LARGEST, place.height * 0.62) * scale} onPress={() => press(place)} onAnswer={(answer) => put(place, answer)}
                style={{ left: `${(place.x / size.width) * 100}%`, top: `${(place.y / size.height) * 100}%`, width: place.width * scale, height: place.height * scale, borderColor: personColor(request.people, signer), color: personColor(request.people, signer) }} />
            ))}
            {goal && <Visit goal={goal} sheet={sheet} />}
          </div>
        )}
      </Stage>
      {asking && request && (
        <SignatureDialog lang={lang} kind={handOf(asking)} name={request.people.find(({ id }) => id === signer)?.name} last={hands[handOf(asking)] ?? null} pickPicture={pickPicture} onClose={() => setAsking(null)} onDone={(signature) => {
          set({ answers: { ...answers, [asking.id]: signature }, hands: { ...hands, [handOf(asking)]: signature } });
          setAsking(null);
        }} />
      )}
    </div>
  );
}

/** Goes to a place. It is on the page only after the page itself, so this part comes after the places. */
function Visit({ goal, sheet }: { goal: { id: string }; sheet: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const element = sheet.current?.querySelector<HTMLElement>(`[data-place="${goal.id}"]`);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [goal, sheet]);
  return null;
}

const handOf = ({ kind }: RequestPlace): 'signature' | 'initials' => (kind === 'initials' ? 'initials' : 'signature');

function PlaceInput({ lang, place, answer, letters, style, onPress, onAnswer }: {
  lang: Lang; place: RequestPlace; answer: Answer | null; letters: number; style: CSSProperties; onPress: () => void; onAnswer: (answer: Answer) => void;
}) {
  const w = REQUEST_WORDS[lang];
  const { kind, required, width, height } = place;
  const label = place.label || placeName(lang, kind);
  const look = <MarksLayer marks={answerMarks({ ...place, x: 0, y: 0 }, answer)} page={{ width, height }} />;
  const common = { 'data-place': place.id, style: { ...style, fontSize: letters }, title: label };
  switch (kind) {
    case 'signature': case 'initials': {
      const hand = answer as Signature | null;
      return <button type="button" {...common} className={hand ? 'ask filled' : 'ask'} aria-label={hand ? w.filled(label) : undefined} onClick={onPress}>{hand ? look : <span>{kind === 'signature' ? w.sign : w.initial}</span>}</button>;
    }
    case 'date': return <div {...common} className="ask filled" role="img" aria-label={`${label}: ${String(answer)}`}>{look}</div>;
    case 'check': return <input type="checkbox" {...common} className="answer" aria-label={label} aria-required={required || undefined} checked={answer === true} onChange={(event) => onAnswer(event.target.checked)} />;
    default: {
      const text = { ...common, className: 'answer', style: { ...common.style, color: undefined }, 'aria-label': label, 'aria-required': required || undefined, value: String(answer ?? ''), maxLength: 500, placeholder: label };
      return height >= TWO_LINES ? <textarea {...text} onChange={(event) => onAnswer(event.target.value)} /> : <input type="text" autoComplete="off" {...text} onChange={(event) => onAnswer(event.target.value)} />;
    }
  }
}
