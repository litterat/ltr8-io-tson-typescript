import { describe, expect, it } from 'vitest';
import {
  EMPTY_JSON_POINTER,
  isValidJsonPointer,
  jsonPointerFromTokens,
  type JsonPointerSyntaxReason,
  jsonPointerTokens,
  parseJsonPointer,
  tryParseJsonPointer,
} from '../../src/jsonpointer/index.js';
import { NOT_TEXTS, refusal, utf8 } from './support.js';

/**
 * The pointer's text, RFC 6901 section 3: what it reads to, and what it refuses with which
 * reason and index, as a string and as its UTF-8 octets.
 */

/** A text, and the tokens it reads to. */
const ACCEPTED: readonly (readonly [string, readonly string[]])[] = [
  ['', []],
  // Tokens may be empty.
  ['/', ['']],
  ['//', ['', '']],
  ['/a//b/', ['a', '', 'b', '']],
  // Escapes are read from the left, so `~01` is `~1`.
  ['/~01', ['~1']],
  ['/~10', ['/0']],
  ['/~0~1~0', ['~/~']],
  ['/a~1b/m~0n/0', ['a/b', 'm~n', '0']],
  // Every other code point stands for itself.
  ['/\u0000\u001f\u007fé€\u{1f600} #%?\\"0-', ['\u0000\u001f\u007fé€\u{1f600} #%?\\"0-']],
  ['/é/€~0/\u{1f600}', ['é', '€~', '\u{1f600}']],
];

/** A text refused, the reason, and the index in UTF-16 units. */
const REFUSED: readonly (readonly [string, JsonPointerSyntaxReason, number])[] = [
  // A text that is not empty and does not begin with a slash, at its first character.
  ['a', 'START', 0],
  ['a/b', 'START', 0],
  ['#/a', 'START', 0],
  [' /a', 'START', 0],
  ['~0', 'START', 0],
  ['é', 'START', 0],
  // A tilde not followed by 0 or 1, at the tilde.
  ['/~', 'ESCAPE', 1],
  ['/a~', 'ESCAPE', 2],
  ['/~2', 'ESCAPE', 1],
  ['/~a', 'ESCAPE', 1],
  ['/~/', 'ESCAPE', 1],
  ['/~~0', 'ESCAPE', 1],
  ['/a/~0~', 'ESCAPE', 5],
  ['/~\u{1f600}', 'ESCAPE', 1],
  // A lone surrogate, at itself, wherever it is.
  ['/\ud800', 'ENCODING', 1],
  ['/\udc00', 'ENCODING', 1],
  ['/\ud800a', 'ENCODING', 1],
  ['/\udc00\ud800', 'ENCODING', 1],
  ['/\u{1f600}\ude00', 'ENCODING', 3],
  ['\ud800', 'ENCODING', 0],
  // The encoding is judged before the pointer.
  ['a\ud800', 'ENCODING', 1],
  ['/~x\udc00', 'ENCODING', 3],
  // The first refusal of the pointer is the one given.
  ['a~', 'START', 0],
  ['/~x/~y', 'ESCAPE', 1],
  // An index after a character beyond the Basic Multilingual Plane counts its two units.
  ['/\u{1f600}~', 'ESCAPE', 3],
];

/** Octets refused, the reason, and the index in octets. */
const OCTETS_REFUSED: readonly (readonly [readonly number[], JsonPointerSyntaxReason, number])[] = [
  // An octet that begins no sequence.
  [[0x2f, 0x80], 'ENCODING', 1],
  [[0x61, 0xff], 'ENCODING', 1],
  [[0x2f, 0xf5, 0x80, 0x80, 0x80], 'ENCODING', 1],
  // Overlong forms.
  [[0x2f, 0x61, 0xc0, 0x80], 'ENCODING', 2],
  [[0x2f, 0xc1, 0xbf], 'ENCODING', 1],
  [[0x2f, 0xe0, 0x80, 0x80], 'ENCODING', 1],
  [[0x2f, 0xf0, 0x80, 0x80, 0x80], 'ENCODING', 1],
  // An encoded surrogate, and a code point past U+10FFFF.
  [[0x2f, 0xed, 0xa0, 0x80], 'ENCODING', 1],
  [[0x2f, 0xf4, 0x90, 0x80, 0x80], 'ENCODING', 1],
  // A sequence cut short, by the end and by an octet that continues none.
  [[0x2f, 0xe2, 0x82], 'ENCODING', 1],
  [[0x2f, 0xe2, 0x61, 0x62], 'ENCODING', 1],
  // The pointer's refusals, in octets.
  [[0x2f, 0x7e, 0x32], 'ESCAPE', 1],
  [[0xc3, 0xa9], 'START', 0],
  // The encoding is judged before the pointer.
  [[0x61, 0x7e, 0x80], 'ENCODING', 2],
];

describe('parseJsonPointer', () => {
  it.each(ACCEPTED)('reads %j to its tokens, and is the text', (text, tokens) => {
    const pointer = parseJsonPointer(text);
    expect(pointer).toBe(text);
    expect(jsonPointerTokens(pointer)).toEqual(tokens);
    expect(pointer).toBe(jsonPointerFromTokens(tokens));
    expect(tryParseJsonPointer(text)).toBe(text);
    expect(isValidJsonPointer(text)).toBe(true);
  });

  it.each(ACCEPTED)('reads the UTF-8 octets of %j to the same pointer', (text) => {
    const octets = utf8(text);
    expect(parseJsonPointer(octets)).toBe(text);
    expect(tryParseJsonPointer(octets)).toBe(text);
    expect(isValidJsonPointer(octets)).toBe(true);
  });

  it('reads the empty text to the pointer of no token', () => {
    expect(parseJsonPointer('')).toBe(EMPTY_JSON_POINTER);
    expect(parseJsonPointer(new Uint8Array(0))).toBe(EMPTY_JSON_POINTER);
    expect(jsonPointerTokens(EMPTY_JSON_POINTER)).toEqual([]);
  });

  it.each(REFUSED)('refuses %j as %s at %i', (text, reason, index) => {
    expect(refusal(() => parseJsonPointer(text))).toBe(`${reason} ${String(index)}`);
    expect(tryParseJsonPointer(text)).toBeUndefined();
    expect(isValidJsonPointer(text)).toBe(false);
  });

  it.each(OCTETS_REFUSED)('refuses the octets %j as %s at %i', (octets, reason, index) => {
    const text = Uint8Array.from(octets);
    expect(refusal(() => parseJsonPointer(text))).toBe(`${reason} ${String(index)}`);
    expect(tryParseJsonPointer(text)).toBeUndefined();
    expect(isValidJsonPointer(text)).toBe(false);
  });

  it('counts octets in a refusal of octets, and UTF-16 units in one of a string', () => {
    expect(refusal(() => parseJsonPointer('/€~'))).toBe('ESCAPE 2');
    expect(refusal(() => parseJsonPointer(utf8('/€~')))).toBe('ESCAPE 4');
    expect(refusal(() => parseJsonPointer('/\u{1f600}~'))).toBe('ESCAPE 3');
    expect(refusal(() => parseJsonPointer(utf8('/\u{1f600}~')))).toBe('ESCAPE 5');
  });

  it('reads a view of a larger buffer from where the view starts to where it ends', () => {
    const buffer = utf8('ref=/é/€~0/\u{1f600};');
    const view = buffer.subarray(4, buffer.length - 1);
    expect(jsonPointerTokens(parseJsonPointer(view))).toEqual(['é', '€~', '\u{1f600}']);
    expect(isValidJsonPointer(buffer)).toBe(false);
    expect(refusal(() => parseJsonPointer(buffer.subarray(0, 7)))).toBe('START 0');
    // The octets past the view complete nothing in it.
    expect(refusal(() => parseJsonPointer(utf8('/€').subarray(0, 3)))).toBe('ENCODING 1');
  });

  it('does not keep the octets it reads', () => {
    const octets = utf8('/a/b');
    const pointer = parseJsonPointer(octets);
    octets[1] = 0x78;
    expect(pointer).toBe('/a/b');
  });

  it.each(NOT_TEXTS)('throws a TypeError for %j, which the other reads answer', (value) => {
    const text = value as string;
    expect(() => parseJsonPointer(text)).toThrow(TypeError);
    expect(tryParseJsonPointer(text)).toBeUndefined();
    expect(isValidJsonPointer(text)).toBe(false);
  });
});
