import { describe, expect, it } from 'vitest';
import { complexFormToComplex, type ComplexForm } from '../../src/number/index.js';
import { ALL_ON } from './grammars.js';

/**
 * A complex number is two exact decimals, each with the digits and the sign it is written with.
 */
function form(text: string): ComplexForm {
  const read = ALL_ON.tryParseComplex(text);
  if (read === undefined) {
    throw new Error(`"${text}" is no complex number`);
  }
  return read;
}

type Part = readonly [unscaled: bigint, exponent: number];

describe('complexFormToComplex', () => {
  const values: readonly (readonly [string, Part, Part])[] = [
    ['3+4i', [3n, 0], [4n, 0]],
    ['3-4i', [3n, 0], [-4n, 0]],
    ['-3+4j', [-3n, 0], [4n, 0]],
    ['+3+4i', [3n, 0], [4n, 0]],
    ['-3.5-2e1j', [-35n, -1], [-2n, 1]],
    ['0.5-0.25i', [5n, -1], [-25n, -2]],
    ['1.50+2.00i', [150n, -2], [200n, -2]],
    ['1_0+2_0.5i', [10n, 0], [205n, -1]],
    ['1e+5+2i', [1n, 5], [2n, 0]],
    ['.5+.25i', [5n, -1], [25n, -2]],
    // An imaginary part alone: the real part is zero.
    ['4i', [0n, 0], [4n, 0]],
    ['-2.5j', [0n, 0], [-25n, -1]],
    ['+2.5j', [0n, 0], [25n, -1]],
    ['1e+5i', [0n, 0], [1n, 5]],
    ['0e3j', [0n, 0], [0n, 3]],
    ['.5i', [0n, 0], [5n, -1]],
    ['-0i', [0n, 0], [0n, 0]],
  ];

  it.each(values)('reads %s exactly', (text, real, imaginary) => {
    expect(complexFormToComplex(form(text))).toStrictEqual({
      real: { unscaled: real[0], exponent: real[1] },
      imaginary: { unscaled: imaginary[0], exponent: imaginary[1] },
    });
  });

  it('answers a frozen value, with both of its parts', () => {
    for (const text of ['3+4i', '4i', '1.5-2e1j']) {
      const value = complexFormToComplex(form(text));
      expect(Object.isFrozen(value)).toBe(true);
      expect(Object.isFrozen(value.real)).toBe(true);
      expect(Object.isFrozen(value.imaginary)).toBe(true);
    }
  });

  it('refuses a part whose exponent is not a safe integer', () => {
    expect(() => complexFormToComplex(form('1e9007199254740992i'))).toThrow(RangeError);
    expect(() => complexFormToComplex(form('1e-9007199254740992+2i'))).toThrow(RangeError);
  });

  // A magnitude has no sign, no prefix and no unit of its own, and is not a special value.
  it.each(['-4', '+4', '0x1F', '4i', '.nan', '.inf', '', '1/2', '4 ', '1e'])(
    'refuses the magnitude %j, which the grammar does not give',
    (magnitude) => {
      expect(() => complexFormToComplex({ imaginaryMagnitude: magnitude })).toThrow(RangeError);
      expect(() =>
        complexFormToComplex({
          realMagnitude: magnitude,
          imaginarySign: 'PLUS',
          imaginaryMagnitude: '1',
        }),
      ).toThrow(RangeError);
    },
  );

  it('refuses a magnitude that is not a string', () => {
    expect(() => complexFormToComplex({ imaginaryMagnitude: 4 as unknown as string })).toThrow(
      TypeError,
    );
  });
});
