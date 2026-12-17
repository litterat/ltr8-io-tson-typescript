/**
 * Identifier diagnostics and per-name refusals in both readers.
 */
import { describe, expect, it } from 'vitest';

import { identifierMessage } from '../src/core/identifierMessage.js';
import { identifierProfile, identifierViolation } from '@ltr8/unicode-identifier';
import { jsonMessages, load, textMessages } from './schema-read-helpers.js';

describe('identifier diagnostics index code points, never UTF-16 units (§2.6, §7.7)', () => {
  const linked = load(`n => !unicode.identifier_type { }\nh => { n: n }`);

  it('names the code point index of a character after a supplementary one, in both readers', () => {
    const text = textMessages(linked, 'h', '{ n: "a\\u{1D400}!" }');
    const json = jsonMessages(linked, 'h', '{"n":"a\u{1D400}!"}');
    expect(text.join(' ')).toContain('at index 2');
    expect(json.join(' ')).toContain('at index 2');
  });

  it('counts a medial run in code points', () => {
    const profile = load(`m => !unicode.identifier_type { medial: "." }\nh => { n: m }`);
    const message = textMessages(profile, 'h', '{ n: "a\\u{1D400}..b" }').join(' ');
    expect(message).toContain('at index 3');
  });
});

describe('a per-name refusal reads the same in both readers (§8.2)', () => {
  it('a per-name refusal reads the same in the text and the JSON reader (§8.2)', () => {
    const linked = load(`n => !unicode.identifier_type { }\nh => { n: n }`);
    const text = textMessages(linked, 'h', '{ n: "a\\u{AD}b" }');
    const json = jsonMessages(linked, 'h', '{"n":"a­b"}');
    expect(text.length).toBeGreaterThan(0);
    expect(text).toEqual(json);
  });
});

describe('identifierMessage restates a string index as a code point index', () => {
  const profile = identifierProfile();
  const message = (text: string): string => {
    const violation = identifierViolation(profile, text);
    if (violation === undefined) throw new Error(`should refuse: ${text}`);
    return identifierMessage(text, violation);
  };

  it('leaves a message alone where the two indices are one', () => {
    expect(message('a!')).toBe("'a!': U+0021 at index 1 cannot appear in an identifier");
    expect(message('')).toBe('an identifier may not be empty');
  });

  it('counts a supplementary character before the place as one', () => {
    expect(identifierViolation(profile, 'a\u{1D400}!')?.index).toBe(3);
    expect(message('a\u{1D400}!')).toContain('U+0021 at index 2 cannot appear');
  });

  it('restates the index after the quoted text, not words like it inside the text', () => {
    const text = '\u{1D400} at index 8 !';
    expect(identifierViolation(profile, text)?.index).toBe(2);
    expect(message(text)).toBe(`'${text}': U+0020 at index 1 cannot appear in an identifier`);
  });
});
