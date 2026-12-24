import { memo, useMemo } from 'react';
import { fileOrder } from '../core/arrange.ts';
import { hasPages } from '../core/fileKinds.ts';
import { baseName } from '../core/fileNames.ts';
import { formatBytes } from '../core/format.ts';
import type { Mark } from '../core/marks.ts';
import { matScale, type MatScale } from '../core/scale.ts';
import type { Session } from '../core/session.ts';
import type { Manifest, PageMarks } from '../core/tool.ts';
import type { Doc, PageFacts, PageItem } from '../core/types.ts';
import type { Words } from '../i18n/words.ts';
import { MarksLayer } from '../shell/MarksLayer.tsx';
import { Mat, Paper } from '../shell/Mat.tsx';
import { FileTile, OpeningTile, PageTile, ProblemTile, type DropSide } from '../shell/Tiles.tsx';
import { useTileDrag, type TileDrag } from './hooks.ts';
import { FileFace, PageThumb } from './PageThumb.tsx';
import type { Work } from './useWork.ts';

/** "drawn" holds what the tool will put on each page, by the id of the page. */
interface Props { t: Words; manifest: Manifest; work: Work; docs: Doc[]; marks: PageMarks | null; drawn?: ReadonlyMap<string, Mark[]>; phone: boolean; over: boolean }

const NONE: Mark[] = [];
const Drawn = ({ marks = NONE, page }: { marks: Mark[] | undefined; page: PageFacts }) => <MarksLayer marks={marks} page={page} />;

const Waiting = ({ t, session, unlock, send }: { t: Words; session: Session; unlock: Work['unlock']; send: Work['send'] }) => (
  <>
    {session.files.map((file) => {
      if (file.status === 'opening') return <OpeningTile key={file.id} t={t} name={file.name} />;
      if (file.status !== 'problem') return null;
      return <ProblemTile key={file.id} t={t} name={file.name} problem={file.problem ?? 'damaged'} onPassword={(password) => unlock(file.id, password)} onRemove={() => send({ type: 'remove-file', id: file.id })} />;
    })}
  </>
);

export function FilesMat({ t, manifest, work: { session, send, unlock }, docs, drawn, phone, over }: Props) {
  const drag = useTileDrag(docs.map((doc) => doc.id), (id, before) => send({ type: 'drop-file', id, before }));
  const scale = matScale(docs.flatMap((doc) => doc.pages.slice(0, 1)), phone ? 24 : 30, phone ? 142 : 182);
  const arrange = (manifest.pageMode === 'arrange' || manifest.pageMode === 'order') && docs.length > 1;
  const turns = manifest.pageMode === 'arrange' || manifest.pageMode === 'turn';
  return (
    <Mat scale={scale} over={over} busy={session.job !== null} note={docs.length && docs.every((doc) => hasPages(doc.kind)) ? t.scale(scale.squareCm) : undefined}>
      <ul className="files">
        {docs.map((doc, i) => {
          const own = session.items.filter((item) => item.fileId === doc.id);
          const first = own[0]!;
          const page = doc.pages[first.page - 1]!;
          return (
            <FileTile key={doc.id} t={t} name={doc.name} detail={hasPages(doc.kind) ? t.countPages(own.length) : formatBytes(doc.size)} position={arrange ? i + 1 : null} last={i === docs.length - 1}
              paper={<Paper page={page} turn={first.turn} scale={scale} sheets={own.length}><FileFace fileId={doc.id} facts={doc} page={first.page} width={page.width * scale.pxPerPoint} /><Drawn marks={drawn?.get(first.id)} page={page} /></Paper>}
              drag={arrange ? drag.propsFor(doc.id) : null} drop={drag.over?.id === doc.id ? drag.over.side : null}
              onShift={arrange ? (by) => send({ type: 'shift-file', id: doc.id, by }) : null}
              onTurn={turns ? (by) => send({ type: 'turn-file', id: doc.id, by }) : null}
              onRemove={() => send({ type: 'remove-file', id: doc.id })} />
          );
        })}
        <Waiting t={t} session={session} unlock={unlock} send={send} />
      </ul>
    </Mat>
  );
}

const ConnectedPage = memo(function ConnectedPage({ t, item, facts, index, last, detail, manifest, marks, drawn, scale, propsFor, drop, send }: {
  t: Words; item: PageItem; facts: PageFacts; index: number; last: boolean; detail: string | null; manifest: Manifest; marks: PageMarks | null; drawn: Mark[] | undefined;
  scale: MatScale; propsFor: TileDrag['propsFor']; drop: DropSide; send: Work['send'];
}) {
  const turns = manifest.pageMode === 'turn';
  return (
    <PageTile t={t} id={item.id} number={index + 1} detail={detail} mode={manifest.pageMode} tone={manifest.id === 'delete' ? 'drop' : 'take'} last={last}
      picked={item.picked} cut={marks?.cuts.has(item.id) ?? false} canCut={marks?.canCut ?? false} left={marks?.left.has(item.id) ?? false}
      drop={drop} drag={manifest.pageMode === 'arrange' ? propsFor(item.id) : null}
      onPress={(id, extend) => send(turns ? { type: 'turn-page', id, by: 90 } : { type: 'pick', id, extend })} onCut={(id) => send({ type: 'cut', id })}
      paper={<Paper page={facts} turn={item.turn} scale={scale}><PageThumb fileId={item.fileId} page={item.page} width={facts.width * scale.pxPerPoint} /><Drawn marks={drawn} page={facts} /></Paper>} />
  );
});

export function PagesMat({ t, manifest, work: { session, send, unlock }, docs, marks, drawn, phone, over }: Props) {
  const drag = useTileDrag(session.items.map((item) => item.id), (id, before) => send({ type: 'drop-page', id, before }));
  const byId = new Map(docs.map((doc) => [doc.id, doc]));
  const { files } = session;
  const scale = useMemo(() => matScale(files.flatMap((file) => (file.status === 'ready' && file.facts ? file.facts.pages : [])), phone ? 18 : 24, phone ? 160 : 210), [files, phone]);
  const several = fileOrder(session.items).length > 1;
  const waiting = session.files.some((file) => file.status !== 'ready');
  return (
    <Mat scale={scale} over={over} busy={session.job !== null} note={docs.length ? t.scale(scale.squareCm) : undefined}>
      <ol className="pages">
        {session.items.map((item, i) => {
          const doc = byId.get(item.fileId)!;
          return <ConnectedPage key={item.id} t={t} item={item} facts={doc.pages[item.page - 1]!} index={i} last={i === session.items.length - 1} detail={several ? baseName(doc.name) : null}
            manifest={manifest} marks={marks} drawn={drawn?.get(item.id)} scale={scale} propsFor={drag.propsFor} drop={drag.over?.id === item.id ? drag.over.side : null} send={send} />;
        })}
      </ol>
      {waiting && <ul className="files"><Waiting t={t} session={session} unlock={unlock} send={send} /></ul>}
    </Mat>
  );
}
