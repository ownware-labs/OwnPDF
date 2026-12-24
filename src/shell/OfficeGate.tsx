import { formatBytes } from '../core/format.ts';
import type { PackState } from '../core/officePack.ts';
import { matScale } from '../core/scale.ts';
import type { Words } from '../i18n/words.ts';
import { Mat } from './Mat.tsx';
import { ProgressBar } from './SidePanel.tsx';

/** Stands in front of the tools that need LibreOffice, until it is on this device. */
export function OfficeGate({ t, title, pack, waiting, onLoad, onCancel, onRestart }: {
  t: Words; title: string; pack: PackState; waiting: boolean; onLoad: () => void; onCancel: () => void; onRestart: () => void;
}) {
  const w = t.office;
  const [lead, help] = pack.kind === 'reload' ? [w.restartLead, w.restartHelp] : pack.kind === 'blocked' ? [w.blockedLead, w.blockedHelp] : pack.kind === 'missing' ? [w.missingLead, w.missingHelp] : [w.lead, w.help];
  return (
    <main className="wrap">
      <div className="bar"><h1 tabIndex={-1}>{title}</h1></div>
      <Mat scale={matScale([], 30, 200)} className="start">
        <div className="start-copy gate">
          {pack.kind === 'checking' ? <p role="status">{t.opening}</p> : (
            <>
              <p className="lead">{lead}</p>
              <p>{help}</p>
              {pack.kind === 'offered' && pack.failed && <p role="alert"><strong>{w.failed}</strong></p>}
              {pack.kind === 'offered' && <button type="button" className="go" onClick={onLoad}>{w.load(formatBytes(pack.bytes))}</button>}
              {pack.kind === 'loading' && <ProgressBar t={t} done={pack.done} total={pack.total} label={w.loading} onCancel={onCancel} />}
              {pack.kind === 'reload' && <button type="button" className="go" disabled={waiting} onClick={onRestart}>{waiting ? t.working : w.restart}</button>}
            </>
          )}
        </div>
      </Mat>
    </main>
  );
}
