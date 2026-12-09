import { describe, expect, it } from 'vitest';
import { DEFAULT_IDENTIFIER_POLICY, judgeName, perSegment } from '../src/core/policy.js';
import { type IdentifierProfile, identifierProfileOf } from '@ltr8/unicode-identifier';
import { NAME_PROFILE } from '../src/core/identifier.js';

// [TSON-DATA] §8.2: every name-hygiene rule a name fails, in the order a report states them.

const CYR_A = 'а';
const NKO = 'ߨ'; // XID_Continue, Identifier_Status=Restricted

function profile(
  facets: Partial<Parameters<typeof identifierProfileOf>[0]> = {},
): IdentifierProfile {
  return identifierProfileOf({
    start: 'XID',
    continue: 'XID',
    normalization: 'NFC',
    ...facets,
  });
}

describe('judgeName -- every rule a name fails (§8.2)', () => {
  it('reports the restricted-character rule before the restricted-script rule, and both for a name failing both', () => {
    const name = `${CYR_A}dmin${NKO}`;
    const violations = judgeName(name, NAME_PROFILE, DEFAULT_IDENTIFIER_POLICY);
    expect(violations.map((v) => v.mechanism)).toEqual(['identifier-status', 'restriction-level']);
  });

  it('reports one rule alone when only one fails', () => {
    expect(
      judgeName(`${CYR_A}dmin`, NAME_PROFILE, DEFAULT_IDENTIFIER_POLICY).map((v) => v.mechanism),
    ).toEqual(['restriction-level']);
    expect(judgeName('admin', NAME_PROFILE, DEFAULT_IDENTIFIER_POLICY)).toEqual([]);
  });

  it('divides a name at the profile’s own separators under a per-segment unit', () => {
    const policy = perSegment(DEFAULT_IDENTIFIER_POLICY);
    const mixed = `id-${CYR_A}${CYR_A}`;
    expect(judgeName(mixed, NAME_PROFILE, policy)).toEqual([]);
    // Under a profile that does not add `-`, the hyphen is not a separator and the name mixes scripts.
    const dollar = profile({ continueAdd: '$' });
    expect(judgeName(`id$${CYR_A}${CYR_A}`, dollar, policy)).toEqual([]);
    expect(judgeName(`id-${CYR_A}${CYR_A}`, profile(), policy)).toHaveLength(1);
  });
});
