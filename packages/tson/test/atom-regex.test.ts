/**
 * §5.7: a `regex_type` value is an I-Regexp pattern (RFC 9485), judged after `text_type`'s
 * facets. A text that is no I-Regexp is a parse error; a pattern past the regex library's default
 * length or one of its limits is refused under §9.1, as the reference's `RegexParser` does.
 */

import { describe, expect, it } from 'vitest';

import { createRegexParser } from '../src/atom/text/regex.js';
import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonLimitRefusedError,
} from '../src/core/errors.js';
import type { RegexType } from '../src/schema/meta/atoms-text.js';

const REGEX: RegexType = {
  kind: 'regex_type',
  spec: 'https://www.rfc-editor.org/rfc/rfc9485',
  normalization: 'NONE',
};
const token = (text: string) => ({ text, form: 'single-line' as const });

function limit(read: () => unknown): string {
  try {
    read();
  } catch (error) {
    expect(error).toBeInstanceOf(TsonLimitRefusedError);
    return (error as TsonLimitRefusedError).limit;
  }
  return expect.unreachable('the pattern was read');
}

describe('§5.7 regex', () => {
  const atom = createRegexParser('regex', REGEX);

  it('reads an I-Regexp pattern as written', () => {
    expect(atom.read(token('[a-z]+(-[a-z]+)*'))).toBe('[a-z]+(-[a-z]+)*');
  });

  it('refuses a text that is no I-Regexp as a parse error', () => {
    expect(() => atom.read(token('a{2,1}'))).toThrow(TsonAtomParseError);
    expect(() => atom.read(token('\\d'))).toThrow(
      /^"\\u005Cd" is not a valid I-Regexp \(RFC 9485\): /u,
    );
  });

  it('refuses a pattern past the library under §9.1, never as a verdict', () => {
    expect(limit(() => atom.read(token('a{200000}')))).toBe('library:iregex.EXPANSION');
    expect(limit(() => atom.read(token('a{2147483648}')))).toBe('library:iregex.QUANTITY');
    expect(limit(() => atom.read(token('('.repeat(1001))))).toBe('library:iregex.NESTING');
    expect(atom.read(token('a'.repeat(1024)))).toHaveLength(1024);
    expect(limit(() => atom.read(token('a'.repeat(1025))))).toBe('library:iregex.MAX_LENGTH');
  });

  it('judges the text facets first', () => {
    const short = createRegexParser('short', { ...REGEX, maxLength: 3n });
    expect(() => short.read(token('a{2,1}'))).toThrow(TsonAtomValidationError);
  });
});
