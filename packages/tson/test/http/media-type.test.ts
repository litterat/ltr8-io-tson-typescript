import { describe, expect, it } from 'vitest';
import {
  isMediaTypeName,
  mediaTypeParameter,
  mediaTypesEqual,
  mediaTypeSuffix,
  mediaTypeText,
  parseMediaType,
} from '../../src/http/index.js';
import { ADMITTED, MEDIA_TYPES, texts } from './corpus.js';

/**
 * A media type with its parameters: one value for every spelling of it, its parts, its one text,
 * and what makes two the same.
 */
describe('the parts of a media type', () => {
  it('are the type, the subtype and the parameters, as plain data', () => {
    expect(parseMediaType('application/ld+json')).toEqual({
      type: 'application',
      subtype: 'ld+json',
      parameters: [],
    });
    expect(parseMediaType('text/html;charset=utf-8')).toEqual({
      type: 'text',
      subtype: 'html',
      parameters: [{ name: 'charset', value: 'utf-8' }],
    });
  });

  it('holds the type, the subtype and each parameter name in lower case', () => {
    expect(parseMediaType('TEXT/HtMl;ChArSeT=x;Q=Y')).toEqual({
      type: 'text',
      subtype: 'html',
      parameters: [
        { name: 'charset', value: 'x' },
        { name: 'q', value: 'Y' },
      ],
    });
  });

  it('folds each of A to Z and no other character of a name', () => {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const rest = '0123456789!#$&-^_.+';
    const read = parseMediaType(`${upper}${rest}/${upper}${rest};${upper}${rest}%'*\`|~=1`);
    expect(read.type).toBe(`${lower}${rest}`);
    expect(read.subtype).toBe(`${lower}${rest}`);
    expect(read.parameters).toEqual([{ name: `${lower}${rest}%'*\`|~`, value: '1' }]);
  });

  it('keeps the case of a value, but of the value of charset', () => {
    expect(parseMediaType('multipart/form-data;boundary=AbC').parameters).toEqual([
      { name: 'boundary', value: 'AbC' },
    ]);
    expect(parseMediaType('text/html;charset=UTF-8').parameters).toEqual([
      { name: 'charset', value: 'utf-8' },
    ]);
    expect(parseMediaType('text/html;CHARSET="ISO-8859-1"').parameters).toEqual([
      { name: 'charset', value: 'iso-8859-1' },
    ]);
    // A name that only begins or ends with charset is another parameter.
    expect(parseMediaType('text/html;charsets=UTF-8;xcharset=UTF-8').parameters).toEqual([
      { name: 'charsets', value: 'UTF-8' },
      { name: 'xcharset', value: 'UTF-8' },
    ]);
  });

  it('holds the parameters in the order of their names as strings', () => {
    expect(
      parseMediaType('a/b;b=1;a=2;B2=3;_=4;0=5;~=6;aa=7').parameters.map(({ name }) => name),
    ).toEqual(['0', '_', 'a', 'aa', 'b', 'b2', '~']);
  });

  it('holds a quoted value without its quotes and with each escape resolved', () => {
    const value = (text: string): string | undefined =>
      mediaTypeParameter(parseMediaType(text), 'a');
    expect(value('a/b;a="b"')).toBe('b');
    expect(value('a/b;a=""')).toBe('');
    expect(value('a/b;a="b c"')).toBe('b c');
    expect(value('a/b;a="\tb\t"')).toBe('\tb\t');
    expect(value('a/b;a="b\\"c\\\\d"')).toBe('b"c\\d');
    // An escape of a character that needs none is that character.
    expect(value('a/b;a="\\b\\ \\c"')).toBe('b c');
    expect(value('a/b;a="\\\\\\\\"')).toBe('\\\\');
    expect(value('a/b;a="\\""')).toBe('"');
    // What ends a token stands in a quoted value as itself.
    expect(value('a/b;a="x;y=z, (w) <v> [u] {t} @s ?r :q /p"')).toBe(
      'x;y=z, (w) <v> [u] {t} @s ?r :q /p',
    );
  });

  it('is frozen, its parameters and each of them too', () => {
    const read = parseMediaType('text/html;charset=utf-8;q=1');
    expect(Object.isFrozen(read)).toBe(true);
    expect(Object.isFrozen(read.parameters)).toBe(true);
    expect(read.parameters.every((parameter) => Object.isFrozen(parameter))).toBe(true);
    expect(Object.isFrozen(parseMediaType('text/html').parameters)).toBe(true);
    expect(() => {
      (read as { type: string }).type = 'image';
    }).toThrow(TypeError);
    expect(() => {
      (read.parameters as unknown[]).push({ name: 'x', value: 'y' });
    }).toThrow(TypeError);
  });

  it('holds nothing of the spelling', () => {
    expect(Object.keys(parseMediaType('Text/HTML ; Charset="UTF-8"'))).toEqual([
      'type',
      'subtype',
      'parameters',
    ]);
  });
});

describe('a parameter by its name', () => {
  const read = parseMediaType('text/html;Charset=UTF-8;title="";boundary=AbC');

  it('is found whatever the case of the name asked for', () => {
    expect(mediaTypeParameter(read, 'charset')).toBe('utf-8');
    expect(mediaTypeParameter(read, 'CHARSET')).toBe('utf-8');
    expect(mediaTypeParameter(read, 'Boundary')).toBe('AbC');
  });

  it('is the empty string where the value is empty, and undefined where there is none', () => {
    expect(mediaTypeParameter(read, 'title')).toBe('');
    expect(mediaTypeParameter(read, 'q')).toBeUndefined();
    expect(mediaTypeParameter(read, '')).toBeUndefined();
    expect(mediaTypeParameter(parseMediaType('text/html'), 'charset')).toBeUndefined();
  });

  it('is found by the ASCII fold alone: the Kelvin sign is not k', () => {
    const k = parseMediaType('a/b;k=1;s=2');
    expect(mediaTypeParameter(k, 'K')).toBe('1');
    expect(mediaTypeParameter(k, '\u212a')).toBeUndefined();
    // LATIN SMALL LETTER LONG S, which the host's upper-casing makes S.
    expect(mediaTypeParameter(k, '\u017f')).toBeUndefined();
    // Beside a letter that does fold, it is still not k.
    const ak = parseMediaType('a/b;ak=1');
    expect(mediaTypeParameter(ak, 'AK')).toBe('1');
    expect(mediaTypeParameter(ak, 'A\u212a')).toBeUndefined();
  });

  it('is a name of the text and never a member of an object', () => {
    const named = parseMediaType('a/b;__proto__=1;constructor=2;toString=3;hasOwnProperty=4');
    expect(named.parameters).toEqual([
      { name: '__proto__', value: '1' },
      { name: 'constructor', value: '2' },
      { name: 'hasownproperty', value: '4' },
      { name: 'tostring', value: '3' },
    ]);
    expect(mediaTypeParameter(named, '__proto__')).toBe('1');
    expect(mediaTypeParameter(named, 'constructor')).toBe('2');
    expect(mediaTypeParameter(named, 'toString')).toBe('3');
    expect(mediaTypeText(named)).toBe('a/b;__proto__=1;constructor=2;hasownproperty=4;tostring=3');
    const none = parseMediaType('a/b');
    for (const name of ['__proto__', 'constructor', 'toString', 'valueOf', 'length', '0']) {
      expect(mediaTypeParameter(none, name)).toBeUndefined();
    }
  });

  it('refuses a name that is no string with a TypeError', () => {
    expect(() => mediaTypeParameter(read, undefined as unknown as string)).toThrow(
      new TypeError('name must be a string'),
    );
  });
});

describe('the structured syntax suffix', () => {
  const suffixes: readonly (readonly [string, string | undefined])[] = [
    ['application/ld+json', 'json'],
    ['application/LD+JSON', 'json'],
    ['image/svg+xml', 'xml'],
    // The text after the last plus.
    ['application/vnd.a+b+xml', 'xml'],
    ['application/a+json+xml', 'xml'],
    ['text/html', undefined],
    ['application/json', undefined],
    ['application/vnd.api.v1', undefined],
    // A plus that ends the subtype, and one that begins what follows the first character.
    ['application/a+', ''],
    ['application/a++', ''],
    ['application/a+b', 'b'],
    // A plus in the type or in a parameter is none of the subtype's.
    ['a+b/c;d+e=f+g', undefined],
  ];

  it.each(suffixes)('of %j is %j', (text, suffix) => {
    expect(mediaTypeSuffix(parseMediaType(text))).toBe(suffix);
  });
});

describe('the text of a media type', () => {
  const canonical: readonly (readonly [string, string])[] = [
    ['text/html', 'text/html'],
    ['Text/HTML', 'text/html'],
    ['Text/HTML;Charset="UTF-8"', 'text/html;charset=utf-8'],
    ['text/html ; charset=utf-8', 'text/html;charset=utf-8'],
    ['text/html \t;\t charset=utf-8', 'text/html;charset=utf-8'],
    ['text/plain;b=2;a=1', 'text/plain;a=1;b=2'],
    ['Text/Plain; Format=Flowed; CHARSET=UTF-8', 'text/plain;charset=utf-8;format=Flowed'],
    // No parameter after a semicolon is no parameter.
    ['text/html;', 'text/html'],
    ['text/html; ', 'text/html'],
    ['text/html ;', 'text/html'],
    ['text/html;;;', 'text/html'],
    ['text/html; ; ;a=b; ;', 'text/html;a=b'],
    // A value that is a token is written as one, however it was read.
    ['text/plain;a="b"', 'text/plain;a=b'],
    ['text/plain;a="\\b"', 'text/plain;a=b'],
    ['text/plain;a="!#$%&\'*+-.^_`|~"', "text/plain;a=!#$%&'*+-.^_`|~"],
    // Any other is written in quotes, with a backslash before a quote and a backslash alone.
    ['text/plain;a=""', 'text/plain;a=""'],
    ['text/plain;a="b c"', 'text/plain;a="b c"'],
    ['text/plain;a="\\b\\ \\c"', 'text/plain;a="b c"'],
    ['text/plain;title="a b\\"c"', 'text/plain;title="a b\\"c"'],
    ['text/plain;a="b\\"c\\\\d"', 'text/plain;a="b\\"c\\\\d"'],
    ['text/plain;a="\\\\"', 'text/plain;a="\\\\"'],
    ['text/plain;a="\\""', 'text/plain;a="\\""'],
    ['text/plain;a="x;y=z"', 'text/plain;a="x;y=z"'],
    ['text/plain;a="\t"', 'text/plain;a="\t"'],
    ['text/plain;a="/"', 'text/plain;a="/"'],
  ];

  it.each(canonical)('of %j is %j', (text, written) => {
    expect(mediaTypeText(parseMediaType(text))).toBe(written);
  });

  it('writes each character a value may hold so that it reads back', () => {
    const token = "!#$%&'*+-.^_`|~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    const units = [0x09, ...Array.from({ length: 0x7f - 0x20 }, (_, i) => 0x20 + i)];
    for (const unit of units) {
      const c = String.fromCharCode(unit);
      const read = parseMediaType(`a/b;x="\\${c}"`);
      expect(read.parameters).toEqual([{ name: 'x', value: c }]);
      const written = token.includes(c) ? c : c === '"' || c === '\\' ? `"\\${c}"` : `"${c}"`;
      expect(mediaTypeText(read)).toBe(`a/b;x=${written}`);
      expect(parseMediaType(mediaTypeText(read))).toEqual(read);
    }
  });

  it('reads back to an equal media type, and is then its own text', () => {
    let read = 0;
    for (const text of texts()) {
      let mediaType;
      try {
        mediaType = parseMediaType(text);
      } catch {
        continue;
      }
      read += 1;
      const written = mediaTypeText(mediaType);
      const again = parseMediaType(written);
      expect(again).toEqual(mediaType);
      expect(mediaTypesEqual(again, mediaType)).toBe(true);
      expect(mediaTypeText(again)).toBe(written);
    }
    // The corpus is mostly refused; this holds the test to having read a good part of it.
    expect(read).toBeGreaterThan(100);
  });
});

describe('whether two media types are the same', () => {
  it('holds for the four spellings RFC 9110 gives of one', () => {
    const canonical = parseMediaType('text/html;charset=utf-8');
    for (const spelling of [
      'text/html;charset=utf-8',
      'Text/HTML;Charset="utf-8"',
      'text/html; charset="utf-8"',
      'text/html;charset=UTF-8',
      'text/html ; charset=utf-8',
    ]) {
      const read = parseMediaType(spelling);
      expect(mediaTypesEqual(read, canonical)).toBe(true);
      expect(mediaTypesEqual(canonical, read)).toBe(true);
      expect(read).toEqual(canonical);
      expect(mediaTypeText(read)).toBe('text/html;charset=utf-8');
    }
  });

  it('holds whatever the order of the parameters', () => {
    expect(
      mediaTypesEqual(parseMediaType('text/plain;a=1;b=2'), parseMediaType('text/plain;b=2;a=1')),
    ).toBe(true);
  });

  const different: readonly (readonly [string, string])[] = [
    ['text/html', 'text/plain'],
    ['text/html', 'image/html'],
    ['text/html', 'text/html;charset=utf-8'],
    ['text/html;a=1', 'text/html;a=2'],
    ['text/html;a=1', 'text/html;b=1'],
    ['text/html;a=1', 'text/html;a=1;b=2'],
    ['text/html;a=1;b=2', 'text/html;a=1;c=2'],
    // The case of a value other than charset's is the value's.
    ['multipart/form-data;boundary=AbC', 'multipart/form-data;boundary=abc'],
    // An empty value is a value.
    ['text/html;a=""', 'text/html'],
    ['application/json', 'application/ld+json'],
  ];

  it.each(different)('does not hold for %j and %j', (a, b) => {
    expect(mediaTypesEqual(parseMediaType(a), parseMediaType(b))).toBe(false);
    expect(mediaTypesEqual(parseMediaType(b), parseMediaType(a))).toBe(false);
    expect(mediaTypeText(parseMediaType(a))).not.toBe(mediaTypeText(parseMediaType(b)));
  });

  it('is having the same text, for every pair of the media types read', () => {
    const read = [...MEDIA_TYPES, ...ADMITTED].map((text) => parseMediaType(text));
    for (const a of read) {
      for (const b of read) {
        expect(mediaTypesEqual(a, b)).toBe(mediaTypeText(a) === mediaTypeText(b));
      }
    }
  });

  it('holds for a media type and itself', () => {
    const read = parseMediaType('text/html;charset=utf-8');
    expect(mediaTypesEqual(read, read)).toBe(true);
  });
});

describe('a name of RFC 6838', () => {
  const names: readonly string[] = [
    'a',
    '0',
    'text',
    'TEXT',
    'vnd.a-b_c',
    'a+b',
    'a+',
    'X!#$&-^_.+',
    '3gpp',
    'x'.repeat(127),
  ];

  it.each(names)('is %j', (name) => {
    expect(isMediaTypeName(name)).toBe(true);
  });

  const notNames: readonly string[] = [
    '',
    '-a',
    '+a',
    '.a',
    '_a',
    '!a',
    '*',
    'a*',
    'a/b',
    'a;b',
    'a b',
    'a=b',
    'a%b',
    "a'b",
    'a`b',
    'a|b',
    'a~b',
    ' a',
    'a ',
    't\u00e9xt',
    '\u00e9',
    // KELVIN SIGN, which the host's lower-casing makes k.
    '\u212a',
    'x'.repeat(128),
  ];

  it.each(notNames)('is not %j', (name) => {
    expect(isMediaTypeName(name)).toBe(false);
  });

  it('is what a type and a subtype each are', () => {
    for (const name of names) {
      expect(parseMediaType(`${name}/${name}`)).toEqual({
        type: name.toLowerCase(),
        subtype: name.toLowerCase(),
        parameters: [],
      });
    }
  });

  it('refuses what is no string with a TypeError', () => {
    const notStrings: readonly unknown[] = [undefined, null, 1, {}, ['a']];
    for (const value of notStrings) {
      expect(() => isMediaTypeName(value as string)).toThrow(
        new TypeError('name must be a string'),
      );
    }
  });
});
