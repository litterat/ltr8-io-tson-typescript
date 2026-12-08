import { describe, expect, it } from 'vitest';
import * as pattern from '../src/pattern/index.js';
import * as engine from '../src/regex/index.js';

/**
 * What the I-Regexp engine publishes: a pattern, whether an input matches it, and the refusal of
 * a pattern that is not I-Regexp. The syntax tree, the automaton and the vocabulary of general
 * categories are the engine's own, so that none of them is a promise to a caller.
 */
describe('the surface of the I-Regexp engine', () => {
  it('is parseRegex and its error', () => {
    expect(Object.keys(engine).sort()).toEqual(['TsonRegexSyntaxError', 'parseRegex']);
  });

  it('is those and the checked-in tables, as @ltr8/tson/regex publishes it', () => {
    expect(Object.keys(pattern).sort()).toEqual([
      'TsonRegexSyntaxError',
      'UNICODE_VERSION',
      'generalCategory',
      'parseRegex',
    ]);
    expect(pattern.TsonRegexSyntaxError).toBe(engine.TsonRegexSyntaxError);
  });

  it.each([
    ['the engine', engine.parseRegex],
    ['@ltr8/tson/regex', pattern.parseRegex],
  ])('gives a parsed pattern its text and its match alone, from %s', (_, parseRegex) => {
    const regex = parseRegex('[a-z]+(\\p{Nd})?');
    expect(Object.keys(regex).sort()).toEqual(['matches', 'pattern']);
    expect(regex.pattern).toBe('[a-z]+(\\p{Nd})?');
    expect(regex.matches('abc1')).toBe(true);
    expect(regex.matches('abc12')).toBe(false);
  });
});
