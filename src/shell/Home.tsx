import type { ReactNode } from 'react';
import { matches } from '../core/search.ts';
import { CATEGORIES, LANGS, type Lang } from '../core/tool.ts';
import type { Words } from '../i18n/words.ts';
import { DrawnSheet } from './DrawnSheet.tsx';
import { Mat } from './Mat.tsx';
import type { ToolDef } from './toolDef.ts';

const HERO_SCALE = { squarePx: 45, squareCm: 5, pxPerPoint: (45 * 25.4) / 72 / 50 };

export const ToolButton = ({ tool, lang, onOpen }: { tool: ToolDef; lang: Lang; onOpen: (id: string) => void }) => (
  <li><button type="button" className="tool" onClick={() => onOpen(tool.logic.manifest.id)}><tool.Icon /><span>{tool.words[lang].name}</span></button></li>
);

export function EmptyHero({ t, over, onChoose }: { t: Words; over: boolean; onChoose: () => void }) {
  return (
    <Mat scale={HERO_SCALE} over={over} className="hero">
      <div className="hero-copy"><h1>{t.headline}</h1><p><span className="for-mouse">{t.introDrop} </span>{t.intro}</p><button type="button" className="go" onClick={onChoose}>{t.chooseFiles}</button></div>
      <div className="hero-sheets">
        <DrawnSheet kind="contract" style={{ left: '6%', top: 36, rotate: '-3deg' }} />
        <DrawnSheet kind="photo" style={{ right: '5%', top: 30, rotate: '2deg' }} />
        <DrawnSheet kind="receipt" style={{ right: '34%', top: 176, rotate: '-6deg' }} />
      </div>
    </Mat>
  );
}

export const FileHero = ({ over, title, children, sheet }: { over: boolean; title: string; children: ReactNode; sheet: ReactNode }) => (
  <Mat scale={HERO_SCALE} over={over} className="hero has-file">
    <div className="hero-copy"><h1>{title}</h1>{children}</div>
    <div className="hero-sheets center">{sheet}</div>
  </Mat>
);

export function ToolIndex({ t, lang, tools, query, onOpen }: { t: Words; lang: Lang; tools: ToolDef[]; query: string; onOpen: (id: string) => void }) {
  const found = tools.filter((tool) => matches(query, t.category[tool.logic.manifest.category], ...LANGS.flatMap((code) => [tool.words[code].name, tool.words[code].keywords])));
  const groups = CATEGORIES.map((category) => ({ category, tools: found.filter((tool) => tool.logic.manifest.category === category) })).filter((group) => group.tools.length);
  return (
    <div className="index">
      {groups.map((group) => (
        <section key={group.category} className="group">
          <h2>{t.category[group.category]}</h2>
          <ul className="tools">{group.tools.map((tool) => <ToolButton key={tool.logic.manifest.id} tool={tool} lang={lang} onOpen={onOpen} />)}</ul>
        </section>
      ))}
      {!groups.length && <p className="none" role="status">{t.noTool}</p>}
      <div className="legend">
        <span><i className="key-page" />{t.legendPage}</span><span><i className="key-result" />{t.legendResult}</span><span><i className="key-action" />{t.legendAction}</span>
      </div>
    </div>
  );
}
