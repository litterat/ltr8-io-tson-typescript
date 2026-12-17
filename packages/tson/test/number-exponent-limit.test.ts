/**
 * A number whose leading digit's power of ten lies outside decimal128's, -6176 to 6144, is past the
 * exact decimals the number library reads: a bound no option moves, so it is refused under §9.1
 * (`TsonLimitRefusedError`, `library:number.EXPONENT`) and the document is not judged. Each reader
 * that turns a number into a decimal refuses it so: the schemaless tree, a `number` position read
 * from JSON, a schema's bound and the `number` atom.
 */

import { describe, expect, it } from 'vitest';

import { TsonLimitRefusedError } from '../src/core/errors.js';
import { createDecimalParser } from '../src/atom/numeric/decimal.js';
import { readTree, validate } from '../src/facade/tree.js';
import { validateJson } from '../src/json/facade.js';
import { compileJsonSchema } from '../src/json/schema/compile.js';
import { DEFAULT_IDENTIFIER_POLICY } from '../src/core/policy.js';
import { resolveUserSchema } from './compiler-schema-fixtures.js';

/** Past each end of decimal128's exponents, and each end itself. */
const PAST = ['1e6145', '1e-6177', '-9.9e6145', '1e9007199254740993'];
const ENDS = ['1e6144', '1e-6176', '-9.9e6144', '0.1e-6175'];

function refusedAsTheLimit(read: () => unknown, text: string): void {
  try {
    read();
    expect.unreachable(`${text} was read`);
  } catch (error) {
    expect(error, text).toBeInstanceOf(TsonLimitRefusedError);
    const refusal = error as TsonLimitRefusedError;
    expect(refusal.limit).toBe('library:number.EXPONENT');
    expect(refusal.message).toContain('outside -6176 to 6144');
  }
}

const encode = (text: string) => new TextEncoder().encode(text);

describe('a number past decimal128 exponents', () => {
  it('is refused in a schemaless read, at its position', () => {
    for (const text of PAST) {
      refusedAsTheLimit(() => validate(encode(`{ x: ${text} }`)), text);
    }
    try {
      readTree(encode('{ x: 1e6145 }'));
    } catch (error) {
      expect((error as TsonLimitRefusedError).position).toMatchObject({ line: 1, column: 6 });
    }
    for (const text of ENDS) {
      expect(validate(encode(`{ x: ${text} }`)).diagnostics, text).toEqual([]);
    }
  });

  it('is refused at a JSON number position', () => {
    const schema = compileJsonSchema(
      resolveUserSchema(`
!!id:"https://example.test/number-exponent-limit.tn"
!!import:"https://tson.io/2026/40/m/core.tn"
!schema {
  exact => number
}
`),
    );
    const read = (json: string) =>
      validateJson(json, { schema, root: 'exact', identifierPolicy: DEFAULT_IDENTIFIER_POLICY });
    for (const text of PAST) refusedAsTheLimit(() => read(text), text);
    for (const text of ENDS) expect(read(text).diagnostics, text).toEqual([]);
  });

  it('is refused at a schema bound, and the schema does not load', () => {
    const load = (bound: string) => () =>
      resolveUserSchema(`
!!id:"https://example.test/number-exponent-limit-bound.tn"
!!import:"https://tson.io/2026/40/m/core.tn"
!schema {
  q => !number ^ { min: ${bound} }
}
`);
    refusedAsTheLimit(load('1e6145'), '1e6145');
    expect(load('1e6144')).not.toThrow();
  });

  it('is refused by the number atom, and each end is read', () => {
    const parser = createDecimalParser('number', { kind: 'decimal_type' });
    const token = (text: string) => ({ text, form: 'unquoted' as const });
    for (const text of PAST) refusedAsTheLimit(() => parser.read(token(text)), text);
    expect(parser.read(token('1e6144'))).toEqual({ unscaled: 1n, exponent: 6144 });
    expect(parser.read(token('1e-6176'))).toEqual({ unscaled: 1n, exponent: -6176 });
  });
});
