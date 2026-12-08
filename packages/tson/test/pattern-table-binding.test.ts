import { describe, expect, it, vi } from 'vitest';

// The checked-in tables replaced by a source no Unicode version could be mistaken for: every code
// point a decimal digit. A host whose Unicode matches the tables' cannot otherwise tell a pattern
// judged by the tables from one judged by the host.
vi.mock('../src/unicode/general-category.js', () => ({
  GENERAL_CATEGORY_UNICODE_VERSION: 'test',
  generalCategory: () => 'Nd',
}));

const { parseRegex } = await import('../src/pattern/index.js');
const { parseRegex: parseWithHost } = await import('../src/regex/index.js');
const { createPatternCheck } = await import('../src/atom/text/text.js');
const { checkAtomCoherence } = await import('../src/compiler/atomChecks.js');

describe('a pattern TSON reads', () => {
  it('is judged by the tables of unicode/, not by the host', () => {
    expect(parseRegex('\\p{Nd}+').matches('abc')).toBe(true);
    expect(parseRegex('\\p{L}+').matches('abc')).toBe(false);
    expect(parseWithHost('\\p{Nd}+').matches('abc')).toBe(false);
    expect(parseWithHost('\\p{L}+').matches('abc')).toBe(true);
  });

  it('is judged so where a text value is read', () => {
    const digits = createPatternCheck('t', '\\p{Nd}+');
    expect(() => digits?.('abc')).not.toThrow();
    const letters = createPatternCheck('t', '\\p{L}+');
    expect(() => letters?.('abc')).toThrow();
  });

  it('is judged so where a schema is checked', () => {
    // A member its own pattern does not admit is a coherence violation (§7.4).
    expect(
      checkAtomCoherence({
        kind: 'text_type',
        normalization: 'NONE',
        pattern: '\\p{Nd}+',
        members: ['abc'],
      }),
    ).toEqual([]);
    expect(
      checkAtomCoherence({
        kind: 'text_type',
        normalization: 'NONE',
        pattern: '\\p{L}+',
        members: ['abc'],
      }),
    ).not.toEqual([]);
  });
});
