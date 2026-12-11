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

  it('is, of a grammar, the entry points listed here and no other', () => {
    expect(Object.keys(library.JSON_NUMBER_GRAMMAR).sort()).toEqual(
      [
        'options',
        // A number in full: its form, whether, and why not.
        'parse',
        'tryParse',
        'isValid',
        'refusal',
        // A number out of a larger text.
        'scan',
        'tryScan',
        'scanRefusal',
        // The three forms beside a number, and a binary32's value.
        'parseBinary32',
        'tryParseBinary32',
        'isBinary32',
        'binary32Refusal',
        'parseHexFloat',
        'tryParseHexFloat',
        'isHexFloat',
        'hexFloatRefusal',
        'parseRational',
        'tryParseRational',
        'isRational',
        'rationalRefusal',
        'parseComplex',
        'tryParseComplex',
        'isComplex',
        'complexRefusal',
      ].sort(),
    );
  });

  it('is, of a parser, the entry points listed here and no other', () => {
    const parser = library.numberParser({ grammar: library.JSON_NUMBER_GRAMMAR });
    expect(Object.keys(parser).sort()).toEqual(
      [
        'options',
        // Each target: its value, its value or nothing, and why not.
        'parseSafeInteger',
        'tryParseSafeInteger',
        'safeIntegerRefusal',
        'parseInt64',
        'tryParseInt64',
        'int64Refusal',
        'parseNumber',
        'tryParseNumber',
        'numberRefusal',
        'parseBigInt',
        'tryParseBigInt',
        'bigIntRefusal',
        'parseDecimal',
        'tryParseDecimal',
        'decimalRefusal',
        // A value already held.
        'violation',
      ].sort(),
    );
  });
});
