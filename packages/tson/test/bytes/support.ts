import {
  BytesConstraintError,
  BytesSyntaxError,
  type BytesEncoding,
} from '../../src/bytes/index.js';

/**
 * What the tests of the library share: each encoding's alphabet, a second reading and writing of
 * RFC 4648 that shares nothing with the library's, and a source of the same texts on every run.
 */

/** The characters each encoding reads, base16's in both cases. */
export const ALPHABET: Readonly<Record<BytesEncoding, string>> = {
  BASE64: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',
  BASE64URL: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_',
  BASE32: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
  BASE16: '0123456789abcdefABCDEF',
};

/** The characters of one quantum. */
export const QUANTUM: Readonly<Record<BytesEncoding, number>> = {
  BASE64: 4,
  BASE64URL: 4,
  BASE32: 8,
  BASE16: 2,
};

/** The bits one character holds. */
const BITS: Readonly<Record<BytesEncoding, number>> = {
  BASE64: 6,
  BASE64URL: 6,
  BASE32: 5,
  BASE16: 4,
};

/**
 * The characters a drawn text is made of: every alphabet's, padding, whitespace, and characters
 * beyond ASCII, two of them outside the Basic Multilingual Plane and two of them the halves of a
 * pair on their own.
 */
export const POOL: readonly string[] = [
  ...characters('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/-_='),
  ...characters(' \t\r\n.,:!$?@'),
  '\u0000',
  '\u007f',
  '\u0080',
  '\u0085',
  '\u00a0',
  '\u00e9',
  '\u00ff',
  '\u0100',
  '\u2028',
  '\u2029',
  '\u4e2d',
  '\ufeff',
  '\uff21',
  '\u0661',
  '\u{1f600}',
  '\u{10000}',
  '\ud83d',
  '\ude00',
];

/** The characters of a text, each a code point. */
export function characters(text: string): string[] {
  return Array.from(text);
}

/** The whole grammar of each encoding's text, as a second statement of it. */
const FORM: Readonly<Record<BytesEncoding, RegExp>> = {
  BASE64: /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
  BASE64URL: /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2}==|[A-Za-z0-9_-]{3}=)?$/,
  BASE32: /^(?:[A-Z2-7]{8})*(?:[A-Z2-7]{2}={6}|[A-Z2-7]{4}={4}|[A-Z2-7]{5}={3}|[A-Z2-7]{7}=)?$/,
  BASE16: /^(?:[0-9A-Fa-f]{2})*$/,
};

/**
 * The octets `text` spells, or `undefined` where it is not of the encoding: the text judged by a
 * pattern, and its octets cut from the characters' bits written out as `0` and `1`.
 */
export function reference(text: string, encoding: BytesEncoding): Uint8Array | undefined {
  // The `$` of a JavaScript pattern is the end of the text, so no final line break passes it.
  if (!FORM[encoding].test(text)) {
    return undefined;
  }
  const alphabet = ALPHABET[encoding];
  let bits = '';
  for (const character of text) {
    if (character === '=') {
      break;
    }
    const value =
      encoding === 'BASE16' ? Number.parseInt(character, 16) : alphabet.indexOf(character);
    bits += value.toString(2).padStart(BITS[encoding], '0');
  }
  const octets = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < octets.length; i++) {
    octets[i] = Number.parseInt(bits.slice(8 * i, 8 * i + 8), 2);
  }
  return octets;
}

/** The text of `octets`, made from their bits written out as `0` and `1`. */
export function referenceText(octets: Uint8Array, encoding: BytesEncoding): string {
  const width = BITS[encoding];
  let bits = '';
  for (const octet of octets) {
    bits += octet.toString(2).padStart(8, '0');
  }
  bits = bits.padEnd(Math.ceil(bits.length / width) * width, '0');
  let text = '';
  for (let i = 0; i < bits.length; i += width) {
    text += ALPHABET[encoding].charAt(Number.parseInt(bits.slice(i, i + width), 2));
  }
  return text.padEnd(Math.ceil(text.length / QUANTUM[encoding]) * QUANTUM[encoding], '=');
}

/** A source of numbers in [0, 1) that gives the same ones for the same seed on every host. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, bound). */
export function below(random: () => number, bound: number): number {
  return Math.floor(random() * bound);
}

/** A text of `length` characters drawn from `pool`. */
export function drawnText(random: () => number, length: number, pool: readonly string[]): string {
  let text = '';
  for (let i = 0; i < length; i++) {
    text += pool[below(random, pool.length)] ?? '';
  }
  return text;
}

/** `count` octets, drawn. */
export function drawnOctets(random: () => number, count: number): Uint8Array {
  return Uint8Array.from({ length: count }, () => below(random, 256));
}

/** The octets as lower-case hexadecimal, so that two arrays compare as one string. */
export function hex(octets: Uint8Array): string {
  return Array.from(octets, (octet) => octet.toString(16).padStart(2, '0')).join('');
}

/** A text with each character outside printable ASCII shown as its escape, to name a failure. */
export function shown(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out +=
      unit >= 0x20 && unit < 0x7f ? text.charAt(i) : `\\u${unit.toString(16).padStart(4, '0')}`;
  }
  return out;
}

/**
 * What a read came to, as one string: the octets in hexadecimal, a syntax refusal's reason and
 * its index where it names one, or a constraint refusal's constraint and count. Any other error is thrown on.
 */
export function outcome(read: () => Uint8Array): string {
  try {
    return hex(read());
  } catch (e) {
    if (e instanceof BytesSyntaxError) {
      return e.index === undefined ? e.reason : `${e.reason} ${String(e.index)}`;
    }
    if (e instanceof BytesConstraintError) {
      return `${e.constraint} of ${String(e.count)}`;
    }
    throw e;
  }
}
