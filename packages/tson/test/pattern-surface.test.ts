import { describe, expect, it } from 'vitest';
import * as library from '@ltr8/iregex';
import * as pattern from '../src/pattern/index.js';

/**
 * What `@ltr8/tson/regex` publishes: `@ltr8/iregex`'s parse and its error.
 */
describe('the surface of @ltr8/tson/regex', () => {
  it('is parseRegex and the error of the library', () => {
    expect(Object.keys(pattern).sort()).toEqual([
      'IRegexConstraintError',
      'IRegexLimitError',
      'IRegexSyntaxError',
      'PATTERN_MAX_LENGTH',
      'parseRegex',
    ]);
    // One class: an error a pattern throws through either door is caught by either name.
    expect(pattern.IRegexSyntaxError).toBe(library.IRegexSyntaxError);
  });

  it('gives a parsed pattern its text and its match alone', () => {
    const regex = pattern.parseRegex('[a-z]+(\\p{Nd})?');
    expect(Object.keys(regex).sort()).toEqual(['matches', 'pattern']);
    expect(regex.pattern).toBe('[a-z]+(\\p{Nd})?');
    expect(regex.matches('abc1')).toBe(true);
    expect(regex.matches('abc12')).toBe(false);
  });
});
