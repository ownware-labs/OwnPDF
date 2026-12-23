const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/** Every typed word must be somewhere in the text of the tool. */
export function matches(query: string, ...texts: string[]): boolean {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const text = plain(texts.join(' '));
  return words.every((word) => text.includes(word));
}
