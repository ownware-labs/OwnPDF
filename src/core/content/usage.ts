import { eachCommand, type Operand } from './commands.ts';

/** What the commands of one page, group or pattern use. */

export type Resource = 'Font' | 'XObject' | 'ExtGState' | 'ColorSpace' | 'Pattern' | 'Shading' | 'Properties';
/** The strings that a font writes. "hidden": nobody sees them, as in the text layer of a scan. */
export interface Written { shown: Set<string>; hidden: Set<string> }
export interface Usage {
  names: Record<Resource, Set<string>>;
  fonts: Map<string, Written>;
  /** Uses print colors without a profile. */
  cmyk: boolean;
  /** Text without a font of its own: it takes the font that was set outside. */
  borrowsFont: boolean;
  /** Something that the PDF standard does not know or allow. */
  odd: boolean;
  /** The first number of "d0" or "d1", for a letter that is a drawing. */
  width: number | null;
}

const KNOWN = new Set(`b B b* B* BDC BI BMC BT BX c cm CS cs d d0 d1 Do DP EMC ET EX f F f* G g gs h i j J K k l M m MP n q Q re RG rg ri s S SC sc SCN scn sh T* Tc Td TD Tf Tj TJ TL Tm Tr Ts Tw Tz v w W W* y ' "`.split(' '));
/** The ways of a PDF to bring a color into the range of a printer. */
export const INTENTS = new Set(['/RelativeColorimetric', '/AbsoluteColorimetric', '/Perceptual', '/Saturation']);
const OWN_COLORS = new Set(['/DeviceGray', '/DeviceRGB', '/DeviceCMYK', '/Pattern', '/G', '/RGB', '/CMYK', '/I', '/Indexed']);
const PACKED_BADLY = new Set(['/LZW', '/LZWDecode', '/Crypt']);
const [DEEPEST, LONGEST_TEXT, LARGEST_NUMBER, HIDDEN] = [28, 32_767, 2_147_483_647, 3];

const isText = (operand: Operand | undefined): operand is { bytes: string } => typeof operand === 'object' && operand !== null && 'bytes' in operand;

export function usageOf(bytes: Uint8Array): Usage {
  const usage: Usage = { names: { Font: new Set(), XObject: new Set(), ExtGState: new Set(), ColorSpace: new Set(), Pattern: new Set(), Shading: new Set(), Properties: new Set() }, fonts: new Map(), cmyk: false, borrowsFont: false, odd: false, width: null };
  const { names } = usage;
  let state = { font: null as string | null, mode: 0 };
  const stack: (typeof state)[] = [];
  const add = (kind: Resource, name: Operand | undefined) => { if (typeof name === 'string') names[kind].add(name); };
  const write = (texts: Operand[]) => {
    if (state.font === null) usage.borrowsFont = true;
    else {
      const written = usage.fonts.get(state.font) ?? { shown: new Set<string>(), hidden: new Set<string>() };
      usage.fonts.set(state.font, written);
      for (const text of texts) if (isText(text) && text.bytes) (state.mode === HIDDEN ? written.hidden : written.shown).add(text.bytes);
    }
    if (texts.some((text) => isText(text) && text.bytes.length > LONGEST_TEXT)) usage.odd = true;
  };
  eachCommand(bytes, (command, operands) => {
    if (!KNOWN.has(command) || operands.some((operand) => typeof operand === 'number' && Math.abs(operand) > LARGEST_NUMBER)) usage.odd = true;
    const last = operands.at(-1);
    switch (command) {
      case 'q':
        stack.push({ ...state });
        if (stack.length > DEEPEST) usage.odd = true;
        break;
      case 'Q': state = stack.pop() ?? state; break;
      case 'Tf': add('Font', operands[0]); state.font = typeof operands[0] === 'string' ? operands[0] : null; break;
      case 'Tr': state.mode = typeof last === 'number' ? last : 0; break;
      case 'Tj': case "'": case '"': write(last === undefined ? [] : [last]); break;
      case 'TJ': write(Array.isArray(last) ? last : []); break;
      case 'Do': add('XObject', last); break;
      case 'gs': add('ExtGState', last); break;
      case 'sh': add('Shading', last); break;
      case 'k': case 'K': usage.cmyk = true; break;
      case 'cs': case 'CS':
        if (last === '/DeviceCMYK') usage.cmyk = true;
        else if (typeof last === 'string' && !OWN_COLORS.has(last)) add('ColorSpace', last);
        break;
      case 'scn': case 'SCN': add('Pattern', last); break;
      case 'BDC': case 'DP': add('Properties', last); break;
      case 'ri': if (typeof last !== 'string' || !INTENTS.has(last)) usage.odd = true; break;
      case 'd0': case 'd1': usage.width = typeof operands[0] === 'number' ? operands[0] : null; break;
      case 'BI': {
        const { dict } = operands[0] as { dict: Record<string, Operand> };
        const [filter, space] = [dict['/F'] ?? dict['/Filter'], dict['/CS'] ?? dict['/ColorSpace']];
        if ((Array.isArray(filter) ? filter : [filter]).some((name) => typeof name === 'string' && PACKED_BADLY.has(name)) || dict['/I'] === true || dict['/Interpolate'] === true) usage.odd = true;
        const spaces = Array.isArray(space) ? space : [space];
        if (spaces.some((name) => name === '/CMYK' || name === '/DeviceCMYK')) usage.cmyk = true;
        if (typeof space === 'string' && !OWN_COLORS.has(space)) add('ColorSpace', space);
        break;
      }
      default:
    }
  });
  return usage;
}
