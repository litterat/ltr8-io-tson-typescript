import { describe, expect, it } from 'vitest';
import { describeToken } from '../src/atom/describeToken.js';

describe('describeToken -- how a refusal names a token (§5.5)', () => {
  it('names the written spelling alone when the form did not change it', () => {
    expect(describeToken('put', 'put', 'NFKC_CASEFOLD')).toBe('"put"');
  });

  it('names the written spelling and then the value it was read as when the form changed it', () => {
    expect(describeToken('PUT', 'put', 'NFKC_CASEFOLD')).toBe(
      '"PUT" (read as "put" under NFKC_CASEFOLD)',
    );
  });

  it('quotes each by the one rule, escaping what would hide in a message', () => {
    expect(describeToken('a‮b', 'a‮b', 'NONE')).toBe('"a\\u202Eb"');
  });
});
