/**
 * A number of the form whose exact value has a scale outside -2^31 to 2^31 - 1, which no decimal
 * of this processor holds, is refused as a value that does not fit the host value it is read to:
 * `ATOM_CONSTRAINT_VIOLATION`, a verdict, as an integer its bound host class cannot hold is. It
 * is no §9.1 limit, which would decline to judge. Each reader that turns a number into a decimal
 * reports it so: the schemaless tree, a `number` position read from JSON, and a schema's bound.
 */

import { describe, expect, it } from 'vitest';

import { isVerdict } from '../src/core/diagnostic.js';
import { TsonReadError } from '../src/core/errors.js';
import { readTree, validate } from '../src/facade/tree.js';
import { validateJson } from '../src/json/facade.js';
import { compileJsonSchema } from '../src/json/schema/compile.js';
import { DEFAULT_IDENTIFIER_POLICY } from '../src/core/policy.js';
import { resolveUserSchema } from './compiler-schema-fixtures.js';

const PAST = '1e2147483649';
const WIDEST = '1e2147483648';

describe('a number whose scale no decimal of this processor holds', () => {
  it('is refused in a schemaless read as a value that does not fit, a verdict', () => {
    const result = validate(new TextEncoder().encode(`{ x: ${PAST} }`));
    expect(result.diagnostics.map((d) => d.code)).toEqual(['ATOM_CONSTRAINT_VIOLATION']);
    const [diagnostic] = result.diagnostics;
    expect(diagnostic?.path).toBe('/x');
    expect(diagnostic?.message).toContain('does not fit');
    expect(isVerdict('ATOM_CONSTRAINT_VIOLATION')).toBe(true);
    expect(validate(new TextEncoder().encode(`{ x: ${WIDEST} }`)).diagnostics).toEqual([]);
  });

  it('is refused at a JSON number position as a value that does not fit', () => {
    const schema = compileJsonSchema(
      resolveUserSchema(`
!!id:"https://example.test/number-scale-fit.tn"
!!import:"https://tson.io/2026/40/m/core.tn"
!schema {
  exact => number
}
`),
    );
    const read = (json: string) =>
      validateJson(json, {
        schema,
        root: 'exact',
        identifierPolicy: DEFAULT_IDENTIFIER_POLICY,
      });
    expect(read(PAST).diagnostics.map((d) => d.code)).toEqual(['ATOM_CONSTRAINT_VIOLATION']);
    expect(read(WIDEST).diagnostics).toEqual([]);
  });

  it('is refused at a schema bound as a value that does not fit, and the schema does not load', () => {
    const load = (bound: string) => () =>
      resolveUserSchema(`
!!id:"https://example.test/number-scale-fit-bound.tn"
!!import:"https://tson.io/2026/40/m/core.tn"
!schema {
  q => !number ^ { min: ${bound} }
}
`);
    expect(load(PAST)).toThrow(/does not fit/u);
    expect(load(WIDEST)).not.toThrow();
  });
});

describe('a fail-fast read', () => {
  it('throws the read error carrying the diagnostic', () => {
    const read = () => readTree(new TextEncoder().encode(PAST));
    expect(read).toThrow(TsonReadError);
    try {
      read();
    } catch (error) {
      expect(error instanceof TsonReadError && error.diagnostic.code).toBe(
        'ATOM_CONSTRAINT_VIOLATION',
      );
    }
  });
});
