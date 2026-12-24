import type { FontName, Picture } from '../core/marks.ts';
import type { MarkWords } from '../i18n/marks.ts';
import { CheckField, ColorField, NumberField, SelectField } from './fields.tsx';

/** Settings that several tools share. */

const FONTS: FontName[] = ['sans', 'serif', 'mono', 'hand', 'script', 'brush'];
const ONE_WEIGHT = new Set<FontName>(['hand', 'script', 'brush']);
interface Style { font: FontName; bold: boolean; size: number; color: string }

export const TextStyle = ({ t, style, set }: { t: MarkWords; style: Style; set: (patch: Partial<Style>) => void }) => (
  <>
    <SelectField label={t.font} value={style.font} onChange={(font) => set({ font })} options={FONTS.map((value) => ({ value, text: t.fonts[value] }))} />
    <div className="pair">
      <NumberField label={t.size} value={style.size} onChange={(size) => set({ size })} />
      <ColorField label={t.color} value={style.color} onChange={(color) => set({ color })} />
    </div>
    {!ONE_WEIGHT.has(style.font) && <div className="field"><CheckField checked={style.bold} onChange={(bold) => set({ bold })}>{t.bold}</CheckField></div>}
  </>
);

export const PictureField = ({ t, picture, onPick }: { t: MarkWords; picture: Picture | null; onPick: () => void }) => (
  <div className="field picture-field">
    {picture && <img src={picture.src} alt="" />}
    <button type="button" className="plain" onClick={onPick}>{picture ? t.otherPicture : t.choosePicture}</button>
    <p className="help">{t.pictureHelp}</p>
  </div>
);
