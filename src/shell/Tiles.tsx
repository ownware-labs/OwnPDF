import { memo, type DragEvent, type ReactNode } from 'react';
import type { ProblemCode } from '../core/errors.ts';
import type { Words } from '../i18n/words.ts';
import { Glyph, type GlyphName } from './glyphs.tsx';

export interface DragProps {
  draggable: boolean;
  onDragStart: (event: DragEvent) => void;
  onDragOver: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
  onDragEnd: () => void;
}
export type DropSide = 'before' | 'after' | null;

const Act = ({ name, label, disabled, onClick }: { name: GlyphName; label: string; disabled?: boolean; onClick: () => void }) => (
  <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}><Glyph name={name} /></button>
);

export function FileTile({ t, name, detail, position, last, paper, drag, drop, onShift, onTurn, onRemove }: {
  t: Words; name: string; detail: string; position: number | null; last: boolean; paper: ReactNode; drag: DragProps | null; drop: DropSide;
  onShift: ((by: -1 | 1) => void) | null; onTurn: ((by: number) => void) | null; onRemove: () => void;
}) {
  return (
    <li className="file" data-drop={drop} {...drag}>
      <div className="stack">{paper}</div>
      <div className="plate">
        <p className="name">{position !== null && <span className="pos">{position}</span>}{name}</p>
        <p className="meta">{detail}</p>
        <div className="acts">
          {onShift && <Act name="left" label={`${t.moveEarlier}: ${name}`} disabled={position === 1} onClick={() => onShift(-1)} />}
          {onShift && <Act name="right" label={`${t.moveLater}: ${name}`} disabled={last} onClick={() => onShift(1)} />}
          {onTurn && !onShift && <Act name="turnLeft" label={`${t.turnLeft}: ${name}`} onClick={() => onTurn(-90)} />}
          {onTurn && <Act name="turnRight" label={`${t.turnRight}: ${name}`} onClick={() => onTurn(90)} />}
          <Act name="close" label={`${t.remove}: ${name}`} onClick={onRemove} />
        </div>
      </div>
    </li>
  );
}

export interface PageTileProps {
  t: Words;
  id: string;
  number: number;
  detail: string | null;
  paper: ReactNode;
  mode: 'arrange' | 'order' | 'turn' | 'pick' | 'cut' | 'show';
  /** What a selected page means: it stays, or it goes away. */
  tone: 'take' | 'drop';
  picked: boolean;
  cut: boolean;
  canCut: boolean;
  left: boolean;
  last: boolean;
  drop: DropSide;
  drag: DragProps | null;
  onPress: (id: string, extend: boolean) => void;
  onCut: (id: string) => void;
}

export const PageTile = memo(function PageTile(props: PageTileProps) {
  const { t, id, number, detail, paper, mode, tone, picked, cut, canCut, left, last, drop, drag, onPress, onCut } = props;
  const label = <span className="num">{number}{detail && <small>{detail}</small>}</span>;
  const pressable = mode !== 'cut' && mode !== 'show';
  return (
    <li className="page" data-picked={picked || undefined} data-tone={tone} data-left={left || undefined} data-drop={drop} data-mode={mode} {...drag}>
      {pressable ? (
        <button type="button" className="face" aria-pressed={mode === 'turn' ? undefined : picked}
          aria-label={mode === 'turn' ? `${t.pageNumber(number)}, ${t.turnRight}` : t.pageNumber(number)} onClick={(event) => onPress(id, event.shiftKey)}>
          {paper}{picked && <span className="tick"><Glyph name={tone === 'drop' ? 'close' : 'check'} /></span>}{label}
        </button>
      ) : <span className="face">{paper}{label}</span>}
      {mode === 'cut' && !last && (canCut
        ? <button type="button" className="cut" aria-pressed={cut} aria-label={t.cutAfter(number)} title={t.cutAfter(number)} onClick={() => onCut(id)} />
        : <span className="cut fixed" data-on={cut || undefined} />)}
    </li>
  );
});

export const OpeningTile = ({ t, name }: { t: Words; name: string }) => (
  <li className="file fix"><p className="name">{name}</p><p role="status">{t.opening}</p></li>
);

const ASKS_PASSWORD = new Set<ProblemCode>(['locked', 'wrong-password', 'restricted']);

/** Explains a problem with one file, and asks for the password when that is the way out. */
export function FileProblem({ t, problem, onPassword, actions }: { t: Words; problem: ProblemCode; onPassword: (password: string) => void; actions: ReactNode }) {
  const { title, help } = t.problem[problem];
  if (!ASKS_PASSWORD.has(problem)) return <><p role="alert"><strong>{title}.</strong> {help}</p><div className="row">{actions}</div></>;
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      const password = new FormData(event.currentTarget).get('password');
      if (typeof password === 'string' && password) onPassword(password);
    }}>
      <p role="alert"><strong>{title}.</strong> {help}</p>
      <label>{problem === 'restricted' ? t.ownerPassword : t.password}<input name="password" type="password" autoComplete="off" required /></label>
      <div className="row"><button type="submit" className="plain y">{t.openFile}</button>{actions}</div>
    </form>
  );
}

export const ProblemTile = ({ t, name, problem, onPassword, onRemove }: { t: Words; name: string; problem: ProblemCode; onPassword: (password: string) => void; onRemove: () => void }) => (
  <li className="file fix">
    <p className="name">{name}</p>
    <FileProblem t={t} problem={problem} onPassword={onPassword} actions={<button type="button" className="plain" onClick={onRemove}>{t.remove}</button>} />
  </li>
);
