const two = (value: number): string => String(value).padStart(2, '0');

/** The time on the clock of this device, such as "2026-03-04T10:15:00+08:00". */
export function localTime(now = new Date()): string {
  const ahead = -now.getTimezoneOffset();
  const zone = `${ahead < 0 ? '-' : '+'}${two(Math.floor(Math.abs(ahead) / 60))}:${two(Math.abs(ahead) % 60)}`;
  return `${new Date(now.getTime() + ahead * 60_000).toISOString().slice(0, 19)}${zone}`;
}
