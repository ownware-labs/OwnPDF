import type { PanelProps } from '../../shell/toolDef.ts';
import { words } from './words.ts';

export function Panel({ lang, send }: PanelProps<object>) {
  const t = words[lang];
  return (
    <>
      <p className="help">{t.help}</p>
      <div className="stack-buttons">
        <button type="button" className="plain" onClick={() => send({ type: 'turn-all', by: -90 })}>{t.allLeft}</button>
        <button type="button" className="plain" onClick={() => send({ type: 'turn-all', by: 90 })}>{t.allRight}</button>
        <button type="button" className="plain" onClick={() => send({ type: 'reset-pages' })}>{t.reset}</button>
      </div>
    </>
  );
}
