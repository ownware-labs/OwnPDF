import type { ReactNode } from 'react';
import type { StepPlace } from '../core/errors.ts';
import type { Words } from '../i18n/words.ts';

export const ProgressBar = ({ t, done, total, label, onCancel }: { t: Words; done: number; total: number; label: string; onCancel: () => void }) => (
  <div className="working">
    <p role="status">{label}</p>
    <progress value={done} max={Math.max(total, 1)} aria-label={label} />
    <button type="button" className="plain" onClick={onCancel}>{t.cancel}</button>
  </div>
);

export function SidePanel({ t, children, action, message, isError, disabled, job, onRun, onCancel }: {
  t: Words; children: ReactNode; action: string; message: string | null; isError: boolean; disabled: boolean;
  job: { done: number; total: number; step?: StepPlace } | null; onRun: () => void; onCancel: () => void;
}) {
  return (
    <aside className="side" aria-label={t.settings}>
      <div inert={job !== null}><h2>{t.settings}</h2>{children}</div>
      <div className="side-go">
        {job ? <ProgressBar t={t} done={job.done} total={job.total} label={job.step ? t.stepOf(job.step) : t.working} onCancel={onCancel} /> : (
          <>
            {message && <p className={isError ? 'blocked bad' : 'blocked'} role={isError ? 'alert' : 'status'}>{message}</p>}
            <button type="button" className="go" disabled={disabled} onClick={onRun}>{action}</button>
          </>
        )}
      </div>
    </aside>
  );
}
