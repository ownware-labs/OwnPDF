/** Finds the number in the text of a table cell, so that Excel can work with it. */

export interface CellNumber { value: number; format: string }

const SHAPE = /^(\()?\s*([-−+])?\s*([A-Z]{0,3}[$€£¥₹]|RM|[A-Z]{3})?\s*([-−])?\s*(\d[\d.,' ]*)\s*(%)?\s*([$€£¥₹]|[A-Z]{3})?\s*(\))?$/;

/** The digits with a dot before the decimals, or null when the text is no clear number. */
function digits(text: string): { value: string; decimals: number; grouped: boolean } | null {
  const t = text.trim();
  const plain = /^\d+$/.exec(t);
  if (plain) return { value: t, decimals: 0, grouped: false };
  // One sign divides thousands, and the other one the decimals. Which is which depends on the country.
  for (const [group, point] of [[',', '.'], ['.', ','], [' ', ','], [' ', '.'], ["'", '.']] as const) {
    const [whole, rest, ...more] = t.split(point);
    if (more.length || (rest !== undefined && !/^\d+$/.test(rest))) continue;
    const grouped = whole!.includes(group);
    if (!(grouped ? new RegExp(`^\\d{1,3}(\\${group}\\d{3})+$`) : /^\d+$/).test(whole!)) continue;
    // "1.250" can be 1250 or one and a quarter. The dot is read as in English. "12,50" can only be a decimal.
    if (!grouped && point === ',' && rest?.length === 3) continue;
    return { value: `${whole!.replaceAll(group, '')}${rest === undefined ? '' : `.${rest}`}`, decimals: rest?.length ?? 0, grouped };
  }
  return null;
}

export function cellNumber(text: string): CellNumber | null {
  const found = SHAPE.exec(text.trim());
  if (!found) return null;
  const [, open, sign, before, inner, body, percent, after, close] = found;
  if (Boolean(open) !== Boolean(close) || (before && after)) return null;
  const parsed = digits(body!);
  // A code such as 0042 loses its zeros as a number, and Excel keeps only 15 digits.
  if (!parsed || (/^0\d/.test(body!) && !parsed.decimals) || body!.replaceAll(/\D/g, '').length > 15) return null;
  const minus = Boolean(open) || sign === '-' || sign === '−' || Boolean(inner);
  const value = Number(parsed.value) * (minus ? -1 : 1);
  const base = `${parsed.grouped ? '#,##0' : '0'}${parsed.decimals ? `.${'0'.repeat(parsed.decimals)}` : ''}`;
  if (percent) return { value: Number((value / 100).toPrecision(15)), format: `${base}%` };
  const shown = `${before ? `"${before}"${/[A-Z]$/.test(before) ? '\\ ' : ''}` : ''}${base}${after ? `\\ "${after}"` : ''}`;
  return { value, format: open ? `${shown};(${shown})` : shown === '0' ? 'General' : shown };
}
