import { describe, expect, it } from 'vitest';
import {
  MediaTypeSyntaxError,
  mediaTypeText,
  parseMediaType,
  type MediaType,
} from '../../src/http/index.js';

/**
 * The grammar, character by character: every ASCII character, and some beyond it, at each place
 * a character class is judged, and whitespace at each place it may and may not stand. Each class
 * is written out here as the RFC's own list, and not taken from the library.
 */
const DIGITS = '0123456789';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ALPHANUM = DIGITS + LOWER + UPPER;

/** RFC 9110: tchar. */
const TCHAR = `${ALPHANUM}!#$%&'*+-.^_\`|~`;
/** RFC 6838: restricted-name-chars. */
const NAME_CHAR = `${ALPHANUM}!#$&-^_.+`;

/**
 * Every ASCII character, then characters beyond it that a careless class admits: the first and
 * last of Latin-1, a letter with an accent, the first beyond Latin-1, the two the host's case
 * mapping makes ASCII letters (KELVIN SIGN, LONG S), a fullwidth letter and digit, a line
 * separator, a byte order mark, and each half of a surrogate pair.
 */
const CHARACTERS: readonly string[] = [
  ...Array.from({ length: 0x80 }, (_, unit) => String.fromCharCode(unit)),
  '\u0080',
  '\u00a0',
  '\u00e9',
  '\u00ff',
  '\u0100',
  '\u212a',
  '\u017f',
  '\uff41',
  '\uff11',
  '\u2028',
  '\ufeff',
  '\ud83d',
  '\ude00',
];

function lower(c: string): string {
  const at = UPPER.indexOf(c);
  return at < 0 ? c : LOWER.charAt(at);
}

function read(text: string): MediaType | string {
  try {
    return parseMediaType(text);
  } catch (e) {
    if (e instanceof MediaTypeSyntaxError) {
      return `${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
}

function named(c: string): string {
  return `U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
}

describe('a name of a type or a subtype, by character', () => {
  it('begins a type with a letter or a digit alone', () => {
    for (const c of CHARACTERS) {
      const expected = ALPHANUM.includes(c)
        ? { type: `${lower(c)}a`, subtype: 'b', parameters: [] }
        : c === '/'
          ? 'TYPE_LENGTH 0'
          : 'TYPE_CHARACTER 0';
      expect(read(`${c}a/b`), named(c)).toEqual(expected);
    }
  });

  it('continues a type with a letter, a digit or one of ! # $ & - ^ _ . +', () => {
    for (const c of CHARACTERS) {
      const expected = NAME_CHAR.includes(c)
        ? { type: `a${lower(c)}a`, subtype: 'b', parameters: [] }
        : c === '/'
          ? // The type ends at the first slash, and the second is the subtype's.
            'SUBTYPE_CHARACTER 3'
          : 'TYPE_CHARACTER 1';
      expect(read(`a${c}a/b`), named(c)).toEqual(expected);
    }
  });

  it('begins a subtype with a letter or a digit alone', () => {
    for (const c of CHARACTERS) {
      const expected = ALPHANUM.includes(c)
        ? { type: 'a', subtype: `${lower(c)}b`, parameters: [] }
        : c === ';' || c === ' ' || c === '\t'
          ? // Each ends the subtype, which is then empty.
            'SUBTYPE_LENGTH 2'
          : 'SUBTYPE_CHARACTER 2';
      expect(read(`a/${c}b`), named(c)).toEqual(expected);
    }
  });

  it('continues a subtype with a letter, a digit or one of ! # $ & - ^ _ . +', () => {
    for (const c of CHARACTERS) {
      const expected = NAME_CHAR.includes(c)
        ? { type: 'a', subtype: `b${lower(c)}b`, parameters: [] }
        : c === ';'
          ? // The subtype ends, and what follows is a parameter with no value.
            'PARAMETER_NAME 5'
          : c === ' ' || c === '\t'
            ? 'SEPARATOR 4'
            : 'SUBTYPE_CHARACTER 3';
      expect(read(`a/b${c}b`), named(c)).toEqual(expected);
    }
  });

  it('is 1 to 127 characters', () => {
    const longest = 'x'.repeat(127);
    expect(read(`a/b`)).toEqual({ type: 'a', subtype: 'b', parameters: [] });
    expect(read(`${longest}/${longest}`)).toEqual({
      type: longest,
      subtype: longest,
      parameters: [],
    });
    expect(read(`${longest}x/b`)).toBe('TYPE_LENGTH 0');
    expect(read(`a/${longest}x`)).toBe('SUBTYPE_LENGTH 2');
    expect(read(`a/${longest}x;a=b`)).toBe('SUBTYPE_LENGTH 2');
    expect(read('/b')).toBe('TYPE_LENGTH 0');
    expect(read('a/')).toBe('SUBTYPE_LENGTH 2');
    // The 127 are the name's own: parameters after it do not count.
    expect(read(`a/${longest};a=b`)).toEqual({
      type: 'a',
      subtype: longest,
      parameters: [{ name: 'a', value: 'b' }],
    });
  });
});

describe('a parameter name, by character', () => {
  it('begins with a token character', () => {
    for (const c of CHARACTERS) {
      const expected = TCHAR.includes(c)
        ? { type: 'a', subtype: 'b', parameters: [{ name: `${lower(c)}x`, value: '1' }] }
        : c === ';' || c === ' ' || c === '\t'
          ? // An empty parameter or whitespace, and then a name that is one character on.
            { type: 'a', subtype: 'b', parameters: [{ name: 'x', value: '1' }] }
          : 'PARAMETER_NAME 4';
      expect(read(`a/b;${c}x=1`), named(c)).toEqual(expected);
    }
  });

  it('continues with a token character', () => {
    for (const c of CHARACTERS) {
      const expected = TCHAR.includes(c)
        ? { type: 'a', subtype: 'b', parameters: [{ name: `x${lower(c)}y`, value: '1' }] }
        : c === '='
          ? // The name is x and the value y, and the second = follows a parameter.
            'SEPARATOR 7'
          : 'PARAMETER_NAME 5';
      expect(read(`a/b;x${c}y=1`), named(c)).toEqual(expected);
    }
  });

  it('is followed at once by =', () => {
    expect(read('a/b;x')).toBe('PARAMETER_NAME 5');
    expect(read('a/b;x;y=1')).toBe('PARAMETER_NAME 5');
    expect(read('a/b;x y=1')).toBe('PARAMETER_NAME 5');
    expect(read('a/b;x:1')).toBe('PARAMETER_NAME 5');
    expect(read('a/b;"x"=1')).toBe('PARAMETER_NAME 4');
    expect(read('a/b;=')).toBe('PARAMETER_NAME 4');
    expect(read('a/b;==1')).toBe('PARAMETER_NAME 4');
  });
});

describe('a parameter value, by character', () => {
  it('begins as a token with a token character, and as a quoted string with a quote', () => {
    for (const c of CHARACTERS) {
      const expected = TCHAR.includes(c)
        ? { type: 'a', subtype: 'b', parameters: [{ name: 'x', value: c }] }
        : c === '"'
          ? 'UNCLOSED_QUOTE 6'
          : 'NO_VALUE 6';
      expect(read(`a/b;x=${c}`), named(c)).toEqual(expected);
    }
  });

  it('continues as a token with a token character, and keeps its case', () => {
    for (const c of CHARACTERS) {
      const expected = TCHAR.includes(c)
        ? { type: 'a', subtype: 'b', parameters: [{ name: 'x', value: `1${c}2` }] }
        : c === ';'
          ? // The value is 1, and 2 is a parameter name the text ends after.
            'PARAMETER_NAME 9'
          : c === ' ' || c === '\t'
            ? 'SEPARATOR 8'
            : 'SEPARATOR 7';
      expect(read(`a/b;x=1${c}2`), named(c)).toEqual(expected);
    }
  });

  it('holds, in quotes and unescaped, a tab, a space or a visible character but " and \\', () => {
    for (const c of CHARACTERS) {
      const unit = c.charCodeAt(0);
      const qdtext =
        unit === 0x09 || (unit >= 0x20 && unit <= 0x7e && unit !== 0x22 && unit !== 0x5c);
      const expected = qdtext
        ? { type: 'a', subtype: 'b', parameters: [{ name: 'x', value: c }] }
        : c === '"'
          ? // The quote closes an empty value, and the third quote follows a parameter.
            'SEPARATOR 8'
          : c === '\\'
            ? // The backslash escapes the quote, and nothing closes the value.
              'UNCLOSED_QUOTE 6'
            : 'QUOTED_CHARACTER 7';
      expect(read(`a/b;x="${c}"`), named(c)).toEqual(expected);
    }
  });

  it('holds, after a backslash, a tab, a space or any visible character', () => {
    for (const c of CHARACTERS) {
      const unit = c.charCodeAt(0);
      const expected =
        unit === 0x09 || (unit >= 0x20 && unit <= 0x7e)
          ? { type: 'a', subtype: 'b', parameters: [{ name: 'x', value: c }] }
          : 'QUOTED_PAIR 7';
      expect(read(`a/b;x="\\${c}"`), named(c)).toEqual(expected);
    }
  });

  it('refuses the controls a field value may not hold, escaped or not', () => {
    for (const c of ['\u0000', '\n', '\r', '\u007f', '\u000b', '\u000c', '\u001b']) {
      expect(read(`a/b;x="a${c}b"`), named(c)).toBe('QUOTED_CHARACTER 8');
      expect(read(`a/b;x="a\\${c}b"`), named(c)).toBe('QUOTED_PAIR 8');
      expect(read(`a/b;x=a${c}b`), named(c)).toBe('SEPARATOR 7');
      expect(read(`a/b${c}`), named(c)).toBe('SUBTYPE_CHARACTER 3');
    }
  });

  it('ends a quoted string at the first quote that no backslash escapes', () => {
    expect(read('a/b;x="1";y="2"')).toEqual({
      type: 'a',
      subtype: 'b',
      parameters: [
        { name: 'x', value: '1' },
        { name: 'y', value: '2' },
      ],
    });
    expect(read('a/b;x="1\\";y="')).toEqual({
      type: 'a',
      subtype: 'b',
      parameters: [{ name: 'x', value: '1";y=' }],
    });
    // Two backslashes are one, escaped, and the quote after them closes the value.
    expect(read('a/b;x="1\\\\";y="2"')).toEqual({
      type: 'a',
      subtype: 'b',
      parameters: [
        { name: 'x', value: '1\\' },
        { name: 'y', value: '2' },
      ],
    });
    expect(read('a/b;x="1\\\\\\";y="2"')).toBe('SEPARATOR 16');
    expect(read('a/b;x="1"2')).toBe('SEPARATOR 9');
    expect(read('a/b;x="1""2"')).toBe('SEPARATOR 9');
    expect(read('a/b;x=1"2"')).toBe('SEPARATOR 7');
    expect(read('a/b;x="')).toBe('UNCLOSED_QUOTE 6');
    expect(read('a/b;x="\\')).toBe('QUOTED_PAIR 7');
    expect(read('a/b;x="\\"')).toBe('UNCLOSED_QUOTE 6');
  });

  it('is not a quoted string by a single quote, which is a token character', () => {
    expect(read("a/b;x='1'")).toEqual({
      type: 'a',
      subtype: 'b',
      parameters: [{ name: 'x', value: "'1'" }],
    });
    expect(read("a/b;x='1 2'")).toBe('SEPARATOR 9');
  });
});

describe('whitespace', () => {
  const admitted: readonly (readonly [string, string])[] = [
    // Spaces and tabs, any number, on either side of a semicolon.
    ['a/b ;x=1', 'a/b;x=1'],
    ['a/b; x=1', 'a/b;x=1'],
    ['a/b ; x=1', 'a/b;x=1'],
    ['a/b\t;\tx=1', 'a/b;x=1'],
    ['a/b \t \t;\t \t x=1', 'a/b;x=1'],
    ['a/b;x=1 ;y=2', 'a/b;x=1;y=2'],
    ['a/b;x=1; y=2', 'a/b;x=1;y=2'],
    ['a/b;x="1" ; y="2"', 'a/b;x=1;y=2'],
    // After a semicolon that no parameter follows, the last one included.
    ['a/b;', 'a/b'],
    ['a/b; ', 'a/b'],
    ['a/b;\t', 'a/b'],
    ['a/b ;', 'a/b'],
    ['a/b ; ', 'a/b'],
    ['a/b;x=1;', 'a/b;x=1'],
    ['a/b;x=1; ', 'a/b;x=1'],
    ['a/b;x=1 ; ', 'a/b;x=1'],
    ['a/b;;', 'a/b'],
    ['a/b; ;', 'a/b'],
    ['a/b;;x=1', 'a/b;x=1'],
    ['a/b; ; ;x=1; ;', 'a/b;x=1'],
    // Within a quoted value it is the value's.
    ['a/b;x=" 1 "', 'a/b;x=" 1 "'],
    ['a/b;x="\t"', 'a/b;x="\t"'],
  ];

  it.each(admitted)('is admitted in %j, which is %j', (text, written) => {
    const mediaType = read(text);
    expect(typeof mediaType === 'string' ? mediaType : mediaTypeText(mediaType)).toBe(written);
  });

  const refused: readonly (readonly [string, string])[] = [
    // Before the type and around the slash.
    [' a/b', 'TYPE_CHARACTER 0'],
    ['\ta/b', 'TYPE_CHARACTER 0'],
    ['a /b', 'TYPE_CHARACTER 1'],
    ['a/ b', 'SUBTYPE_LENGTH 2'],
    ['a/\tb', 'SUBTYPE_LENGTH 2'],
    // Between the subtype or a parameter and anything but a semicolon.
    ['a/b c', 'SEPARATOR 4'],
    ['a/b x=1', 'SEPARATOR 4'],
    ['a/b;x=1 y=2', 'SEPARATOR 8'],
    ['a/b;x="1" y=2', 'SEPARATOR 10'],
    // Around an equals sign, on neither side.
    ['a/b;x =1', 'PARAMETER_NAME 5'],
    ['a/b;x\t=1', 'PARAMETER_NAME 5'],
    ['a/b;x= 1', 'NO_VALUE 6'],
    ['a/b;x=\t1', 'NO_VALUE 6'],
    ['a/b;x = 1', 'PARAMETER_NAME 5'],
    ['a/b;x= "1"', 'NO_VALUE 6'],
    // At the end, where no semicolon comes after it.
    ['a/b ', 'TRAILING_WHITESPACE 3'],
    ['a/b\t', 'TRAILING_WHITESPACE 3'],
    ['a/b \t ', 'TRAILING_WHITESPACE 3'],
    ['a/b;x=1 ', 'TRAILING_WHITESPACE 7'],
    ['a/b;x=1 \t', 'TRAILING_WHITESPACE 7'],
    ['a/b;x="1" ', 'TRAILING_WHITESPACE 9'],
    ['a/b;x=1; y=2 ', 'TRAILING_WHITESPACE 12'],
    // Whitespace that is not a space or a tab is a character like any other.
    ['a/b\n', 'SUBTYPE_CHARACTER 3'],
    ['a/b\r\n', 'SUBTYPE_CHARACTER 3'],
    ['a/b \n', 'SEPARATOR 4'],
    ['a/b;\nx=1', 'PARAMETER_NAME 4'],
    ['a/b;\u00a0x=1', 'PARAMETER_NAME 4'],
    ['a/b;\u3000x=1', 'PARAMETER_NAME 4'],
    ['a/b;x=1\n', 'SEPARATOR 7'],
    ['a/b;x=1 \u000b', 'SEPARATOR 8'],
    ['\ufeffa/b', 'TYPE_CHARACTER 0'],
  ];

  it.each(refused)('is refused in %j, as %s', (text, refusal) => {
    expect(read(text)).toBe(refusal);
  });
});

describe('a parameter given twice', () => {
  const twice: readonly (readonly [string, string])[] = [
    ['a/b;x=1;x=1', 'DUPLICATE_PARAMETER 8'],
    ['a/b;x=1;x=2', 'DUPLICATE_PARAMETER 8'],
    ['a/b;x=1;X=1', 'DUPLICATE_PARAMETER 8'],
    ['a/b;X=1;x=1', 'DUPLICATE_PARAMETER 8'],
    ['a/b;x=1; x=1', 'DUPLICATE_PARAMETER 9'],
    ['a/b;x=1;;x=1', 'DUPLICATE_PARAMETER 9'],
    ['a/b;x=1;x="1"', 'DUPLICATE_PARAMETER 8'],
    ['a/b;x="";x=""', 'DUPLICATE_PARAMETER 9'],
    ['a/b;charset=utf-8;CharSet=UTF-8', 'DUPLICATE_PARAMETER 18'],
    // The third is the first again, and the fourth is not reached.
    ['a/b;x=1;y=2;x=3;y=4', 'DUPLICATE_PARAMETER 12'],
    ['a/b;x=1;y=2;z=3;X=4', 'DUPLICATE_PARAMETER 16'],
    // Names of an object's own members are names like any other.
    ['a/b;__proto__=1;__proto__=2', 'DUPLICATE_PARAMETER 16'],
    ['a/b;constructor=1;CONSTRUCTOR=2', 'DUPLICATE_PARAMETER 18'],
  ];

  it.each(twice)('refuses %j as %s', (text, refusal) => {
    expect(read(text)).toBe(refusal);
  });

  it('is told from a name that only begins or ends with another', () => {
    expect(read('a/b;x=1;xx=2;xxx=3')).toEqual({
      type: 'a',
      subtype: 'b',
      parameters: [
        { name: 'x', value: '1' },
        { name: 'xx', value: '2' },
        { name: 'xxx', value: '3' },
      ],
    });
  });

  it('is found among many without reading them again', () => {
    const many = Array.from({ length: 5000 }, (_, i) => `p${String(i)}=${String(i)}`);
    const read5000 = read(`a/b;${many.join(';')}`);
    expect(typeof read5000 === 'string' ? read5000 : read5000.parameters.length).toBe(5000);
    const index = `a/b;${many.join(';')};`.length;
    expect(read(`a/b;${many.join(';')};P4999=x`)).toBe(`DUPLICATE_PARAMETER ${String(index)}`);
  });
});
