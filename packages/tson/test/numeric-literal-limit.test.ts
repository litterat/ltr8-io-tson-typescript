/**
 * [TSON-DATA] §9.1's numeric literal length, counted as the token stream reads a token: a number
 * longer than the configured length, 128 code points by default, the number library's own, is
 * refused under §9.1 (`numeric-literal-length`), with the token's position, and the document is
 * not judged. A token that is no number is a string at any length. A JSON number is held to the
 * same limit.
 */

import { describe, expect, it } from 'vitest';

import { createTson, withLimits } from '../src/config.js';
import { TsonLimitRefusedError } from '../src/core/errors.js';
import { readTree, validate } from '../src/facade/tree.js';
import { parseJson } from '../src/json/index.js';

const encode = (text: string) => new TextEncoder().encode(text);

function refused(read: () => unknown, limit: number): TsonLimitRefusedError {
  try {
    read();
  } catch (error) {
    expect(error).toBeInstanceOf(TsonLimitRefusedError);
    const refusal = error as TsonLimitRefusedError;
    expect(refusal.limit).toBe('numeric-literal-length');
    expect(refusal.configuredThreshold).toBe(limit);
    return refusal;
  }
  return expect.unreachable('the document was read');
}

describe('a numeric literal past the configured length', () => {
  it('is refused by default past 128 code points, and never read as a string', () => {
    expect(validate(encode('1'.repeat(128))).diagnostics).toEqual([]);
    refused(() => validate(encode('1'.repeat(129))), 128);
  });

  it('is refused past a stated length, at the token, and a token that is no number is not', () => {
    const options = { maxNumericLiteralLength: 8 };
    expect(() => readTree(encode('[12345678]'), options)).not.toThrow();
    const refusal = refused(() => readTree(encode('[123456789]'), options), 8);
    expect(refusal.position).toMatchObject({ line: 1, column: 2 });
    expect(() => readTree(encode('[a123456789]'), options)).not.toThrow();
  });

  it('is counted in a map key and an annotation value as in a value', () => {
    const options = { maxNumericLiteralLength: 8 };
    refused(() => readTree(encode('{ 123456789 => a }'), options), 8);
    refused(() => readTree(encode('@n:123456789 a'), options), 8);
  });

  it('is refused past the length a Tson instance states', () => {
    const tson = createTson(withLimits({}, { maxNumericLiteralLength: 8 }));
    expect(tson.processorPolicy.limits.maxNumericLiteralLength).toBe(8);
    expect(() => tson.readTree(encode('12345678'))).not.toThrow();
    refused(() => tson.readTree(encode('123456789')), 8);
  });

  it('is refused at a JSON number, where it is read', () => {
    expect(() => parseJson('[12345678]', { maxNumericLiteralLength: 8 })).not.toThrow();
    const refusal = refused(
      () => parseJson('[12345678, 123456789]', { maxNumericLiteralLength: 8 }),
      8,
    );
    expect(refusal.position).toMatchObject({ line: 1, column: 12, offset: 11 });
    refused(() => parseJson('1'.repeat(129)), 128);
  });
});
