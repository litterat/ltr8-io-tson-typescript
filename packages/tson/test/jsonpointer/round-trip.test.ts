import { describe, expect, it } from 'vitest';
import {
  EMPTY_JSON_POINTER,
  jsonPointerChild,
  jsonPointerFragment,
  jsonPointerFromTokens,
  jsonPointerParent,
  jsonPointerTokens,
  parseJsonPointer,
  parseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';
import { ascii, utf8 } from './support.js';

/**
 * Any tokens written in either form read back to the same tokens, as a string and as octets,
 * and the text is the one a walk over the tokens writes.
 */

const CASES = 5_000;

/**
 * Characters of every kind the writers treat apart: escaped, admitted, percent-encoded, and
 * each end of every UTF-8 length.
 */
const CODE_POINTS: readonly number[] = [
  ...Array.from('aZ01-~/%# "\\?:@![^', (character) => character.codePointAt(0) ?? 0),
  0x00,
  0x1f,
  0x7f,
  0x80,
  0xe9,
  0x7ff,
  0x800,
  0x20ac,
  0xd7ff,
  0xe000,
  0xfffd,
  0xffff,
  0x10000,
  0x1f600,
  0x10ffff,
];

/** A generator of whole numbers below a bound, the same sequence on every run and every host. */
function generator(seed: number): (bound: number) => number {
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

function token(next: (bound: number) => number): string {
  let out = '';
  for (let length = next(6); length > 0; length--) {
    // Every surrogate has bit 11 set, so a code point drawn without it is never one.
    out += String.fromCodePoint(
      next(4) === 0 ? next(0x110000) & ~0x800 : (CODE_POINTS[next(CODE_POINTS.length)] ?? 0),
    );
  }
  return out;
}

/** The text by the RFC's own account of it, written apart from the library's writer. */
function textOf(tokens: readonly string[]): string {
  let out = '';
  for (const part of tokens) {
    out += '/';
    for (const character of part) {
      out += character === '~' ? '~0' : character === '/' ? '~1' : character;
    }
  }
  return out;
}

describe('tokens written and read back', () => {
  it('are the same tokens, in both forms, as a string and as octets', () => {
    const next = generator(6901);
    for (let i = 0; i < CASES; i++) {
      const tokens: string[] = [];
      for (let count = next(5); count > 0; count--) {
        tokens.push(token(next));
      }
      const pointer = jsonPointerFromTokens(tokens);
      expect(pointer).toBe(textOf(tokens));
      expect(jsonPointerTokens(pointer)).toEqual(tokens);
      expect(parseJsonPointer(pointer)).toBe(pointer);
      expect(parseJsonPointer(utf8(pointer))).toBe(pointer);

      const fragment = jsonPointerFragment(pointer);
      expect(fragment).toBe(
        // The host's writer encodes ten characters a fragment admits: $ & + , / : ; = ? @.
        encodeURIComponent(pointer).replace(/%(?:2[46BCF]|3[ABDF]|40)/gu, decodeURIComponent),
      );
      expect(parseJsonPointerFragment(fragment)).toBe(pointer);
      expect(parseJsonPointerFragment(ascii(fragment))).toBe(pointer);

      let built = EMPTY_JSON_POINTER;
      for (const part of tokens) {
        const child = jsonPointerChild(built, part);
        expect(jsonPointerParent(child)).toBe(built);
        built = child;
      }
      expect(built).toBe(pointer);
    }
  });
});
