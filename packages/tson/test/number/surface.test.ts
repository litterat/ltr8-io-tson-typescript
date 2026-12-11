import { describe, expect, it } from 'vitest';
import * as library from '../../src/number/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The grammar.
        'JSON_NUMBER_GRAMMAR',
        'numberGrammar',
        // A text read straight to its value and judged against bounds and a step.
        'numberParser',
        'numberOptionViolations',
        // Why a text, or the value it writes, was refused.
        'NumberConstraintError',
        'NumberSyntaxError',
        // What a form's value is, and a number written back.
        'floatText',
        'hexFloatFormToNumber',
        'numberFormToBigInt',
        'numberFormToDecimal',
        'numberFormToNumber',
        // The exact values the host has no type for.
        'compareDecimals',
        'decimalText',
        'compareRationals',
        'rational',
        'rationalFormToRational',
        'rationalText',
        'complexFormToComplex',
        // An exact value as another of the host's kinds of number.
        'bigintToSafeInteger',
        'decimalFromBigInt',
        'decimalFromNumber',
        'decimalToNumber',
      ].sort(),
    );
  });
});
