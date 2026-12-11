import { JsonPointerSyntaxError } from '../../src/jsonpointer/index.js';

/** The octets of the UTF-8 of a string that holds no lone surrogate. */
export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** The octets of a string of ASCII, one a character. */
export function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

/** A generator of whole numbers below a bound, the same sequence on every run and every host. */
export function generator(seed: number): (bound: number) => number {
  let state = seed >>> 0;
  return (bound) => {
    // xorshift32.
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state % bound;
  };
}

/** What a read did, as `REASON index`, or `accepted`. Anything else it threw is thrown. */
export function refusal(read: () => unknown): string {
  try {
    read();
  } catch (e) {
    if (e instanceof JsonPointerSyntaxError) {
      return `${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
  return 'accepted';
}

/** Values no text is: a caller outside the type checker may give anything. */
export const NOT_TEXTS: readonly unknown[] = [
  undefined,
  null,
  12345,
  {},
  ['/a'],
  new Uint16Array(2),
];
