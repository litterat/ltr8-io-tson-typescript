/** A generator of numbers from a seed, so that every run asks the same inputs. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/**
 * One of each width a code point takes, and what breaks a rule: an unpaired high and low
 * surrogate, a combining mark, and a character joined by ZWJ.
 */
const PIECES = [
  'a',
  '~',
  'é',
  'ß',
  '€',
  '中',
  '\u{1F600}',
  '\u{10FFFF}',
  '\uD800',
  '\uDC00',
  'e\u0301',
  '\u{1F469}\u200D\u{1F467}',
  '\r\n',
  '\uFFFD',
];

/** Texts of up to eleven pieces, from a seed. */
export function texts(count: number, seed: number): string[] {
  const next = random(seed);
  const out: string[] = [];
  for (let n = 0; n < count; n++) {
    let text = '';
    const pieces = Math.floor(next() * 12);
    for (let k = 0; k < pieces; k++) {
      text += PIECES[Math.floor(next() * PIECES.length)] ?? '';
    }
    out.push(text);
  }
  return out;
}
