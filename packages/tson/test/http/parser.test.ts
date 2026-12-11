import { describe, expect, it } from 'vitest';
import {
  MediaTypeConstraintError,
  mediaTypeOptionViolations,
  mediaTypeParser,
  MediaTypeSyntaxError,
  mediaTypeText,
  parseMediaType,
  type MediaTypeConstraint,
  type MediaTypeParser,
  type MediaTypeParserOptions,
} from '../../src/http/index.js';
import { ADMITTED, MEDIA_TYPES, outcome, REFUSED, texts } from './corpus.js';

/**
 * A parser made with options: what each option refuses, the order they are judged in, the
 * options no parser is made with, and the forms that do not throw agreeing with the one that
 * does.
 */
const ANY = mediaTypeParser();
const NO_PARAMETERS = mediaTypeParser({ allowParameters: false });
const TEXT_OR_IMAGE = mediaTypeParser({ types: ['Text', 'image'] });
const JSON_SUFFIX = mediaTypeParser({ suffixes: ['JSON'] });
const ALL = mediaTypeParser({
  allowParameters: false,
  types: ['application'],
  suffixes: ['json', 'xml'],
});

const PARSERS: readonly (readonly [string, MediaTypeParser])[] = [
  ['no option', ANY],
  ['no parameters', NO_PARAMETERS],
  ['text or image', TEXT_OR_IMAGE],
  ['the json suffix', JSON_SUFFIX],
  ['every option', ALL],
];

function verdict(parser: MediaTypeParser, text: string): MediaTypeConstraint | undefined {
  try {
    parser.parse(text);
    return undefined;
  } catch (e) {
    if (e instanceof MediaTypeConstraintError) {
      return e.constraint;
    }
    throw e;
  }
}

describe('a parser with options', () => {
  const p = 'ALLOW_PARAMETERS';
  const t = 'TYPES';
  const s = 'SUFFIXES';
  const _ = undefined;
  // One verdict for each of MEDIA_TYPES, in its order.
  const judged: readonly (readonly [string, readonly (MediaTypeConstraint | undefined)[]])[] = [
    ['no option', [_, _, _, _, _, _, _, _, _, _, _]],
    ['no parameters', [_, p, _, _, _, _, _, _, _, p, _]],
    ['text or image', [_, _, _, t, t, t, t, t, t, t, _]],
    ['the json suffix', [s, s, s, _, _, _, s, s, s, s, _]],
    ['every option', [t, p, t, _, _, _, s, s, _, p, t]],
  ];

  it.each(judged)('of %s admits and refuses as written', (name, verdicts) => {
    const parser = PARSERS.find(([named]) => named === name)?.[1] ?? ANY;
    expect(MEDIA_TYPES.map((text) => [text, verdict(parser, text)])).toEqual(
      MEDIA_TYPES.map((text, i) => [text, verdicts[i]]),
    );
  });

  it.each(PARSERS)('of %s judges a media type as it judges the text of one', (_name, parser) => {
    for (const text of MEDIA_TYPES) {
      expect(parser.violation(parseMediaType(text)), text).toBe(verdict(parser, text));
    }
  });

  it('judges the parameters, then the type, then the suffix', () => {
    expect(ALL.violation(parseMediaType('text/plain;a=b'))).toBe('ALLOW_PARAMETERS');
    expect(ALL.violation(parseMediaType('text/plain'))).toBe('TYPES');
    expect(ALL.violation(parseMediaType('application/plain'))).toBe('SUFFIXES');
    expect(ALL.violation(parseMediaType('application/xml'))).toBeUndefined();
  });

  it('admits by a suffix the subtype that is the suffix, and one that ends with + and it', () => {
    expect(JSON_SUFFIX.isValid('application/json')).toBe(true);
    expect(JSON_SUFFIX.isValid('application/geo+json')).toBe(true);
    expect(JSON_SUFFIX.isValid('application/a+b+json')).toBe(true);
    expect(JSON_SUFFIX.isValid('application/json+xml')).toBe(false);
    expect(JSON_SUFFIX.isValid('application/geojson')).toBe(false);
    expect(JSON_SUFFIX.isValid('application/json+')).toBe(false);
    expect(JSON_SUFFIX.isValid('application/+json')).toBe(false);
    // A type is no subtype: the suffix is asked of the subtype alone.
    expect(JSON_SUFFIX.isValid('json/plain')).toBe(false);
    expect(JSON_SUFFIX.isValid('a+json/plain')).toBe(false);
  });

  it('compares a type and a suffix without ASCII case', () => {
    expect(TEXT_OR_IMAGE.isValid('TEXT/plain')).toBe(true);
    expect(TEXT_OR_IMAGE.isValid('Image/PNG')).toBe(true);
    expect(JSON_SUFFIX.isValid('application/LD+Json')).toBe(true);
    expect(mediaTypeParser({ suffixes: ['Json'] }).isValid('APPLICATION/JSON')).toBe(true);
  });

  it('counts as parameters only parameters: a semicolon alone is none', () => {
    expect(NO_PARAMETERS.isValid('text/html;')).toBe(true);
    expect(NO_PARAMETERS.isValid('text/html ; ;')).toBe(true);
    expect(verdict(NO_PARAMETERS, 'text/html;a=""')).toBe('ALLOW_PARAMETERS');
  });

  it('refuses a text that is no media type as that, before any option is judged', () => {
    for (const [text, reason, index] of REFUSED) {
      for (const [, parser] of PARSERS) {
        expect(outcome(parser, text)).toBe(`syntax ${reason} ${String(index)}`);
      }
    }
    expect(outcome(ALL, 'text/*;a=b')).toBe('syntax MEDIA_RANGE 5');
  });

  it('refuses with the constraint and the media type read', () => {
    let refusal: unknown;
    try {
      ALL.parse('Application/LD+YAML');
    } catch (e) {
      refusal = e;
    }
    expect(refusal).toBeInstanceOf(MediaTypeConstraintError);
    expect(refusal).toBeInstanceOf(RangeError);
    const error = refusal as MediaTypeConstraintError;
    expect(error.name).toBe('MediaTypeConstraintError');
    expect(error.constraint).toBe('SUFFIXES');
    expect(error.mediaType).toEqual(parseMediaType('application/ld+yaml'));
    expect(Object.isFrozen(error.mediaType)).toBe(true);
  });

  it('refuses with a media type the caller may admit after all', () => {
    let admitted;
    try {
      admitted = ALL.parse('Text/HTML; Q=1');
    } catch (e) {
      if (!(e instanceof MediaTypeConstraintError)) {
        throw e;
      }
      admitted = e.mediaType;
    }
    expect(mediaTypeText(admitted)).toBe('text/html;q=1');
  });

  it('is told apart from a refusal of the text by the class of the error', () => {
    expect(() => ALL.parse('text/html')).toThrow(MediaTypeConstraintError);
    expect(() => ALL.parse('text/html')).not.toThrow(MediaTypeSyntaxError);
    expect(() => ALL.parse('texthtml')).toThrow(MediaTypeSyntaxError);
    expect(() => ALL.parse('texthtml')).not.toThrow(MediaTypeConstraintError);
  });
});

describe('the forms of a parser that do not throw', () => {
  it.each(PARSERS)('agree with parse for the parser of %s', (_name, parser) => {
    const all = [...MEDIA_TYPES, ...ADMITTED, ...texts()];
    let admitted = 0;
    for (const text of all) {
      const read = outcome(parser, text);
      const tried = parser.tryParse(text);
      if (read.startsWith('read ')) {
        admitted += 1;
        expect(tried === undefined ? undefined : `read ${mediaTypeText(tried)}`, text).toBe(read);
        expect(parser.isValid(text), text).toBe(true);
        expect(tried === undefined ? 'none' : parser.violation(tried), text).toBeUndefined();
      } else {
        expect(tried, text).toBeUndefined();
        expect(parser.isValid(text), text).toBe(false);
      }
    }
    expect(admitted).toBeGreaterThan(10);
    expect(admitted).toBeLessThan(all.length);
  });

  it('refuse a text that is no string: parse with a TypeError, the others by their answer', () => {
    const notStrings: readonly unknown[] = [undefined, null, 1, {}];
    for (const value of notStrings) {
      const text = value as string;
      expect(() => ALL.parse(text)).toThrow(new TypeError('text must be a string'));
      expect([ALL.tryParse(text), ALL.isValid(text)]).toEqual([undefined, false]);
    }
  });
});

describe('the options of a parser', () => {
  it('are each unset where not given, which refuses nothing', () => {
    expect(ANY.options).toStrictEqual({ allowParameters: true });
    expect(mediaTypeParser({}).options).toEqual(ANY.options);
    for (const text of MEDIA_TYPES) {
      expect(mediaTypeText(ANY.parse(text))).toBe(mediaTypeText(parseMediaType(text)));
    }
  });

  it('are unset where given as undefined', () => {
    const options = {
      allowParameters: undefined,
      types: undefined,
      suffixes: undefined,
    } as unknown as MediaTypeParserOptions;
    expect(mediaTypeParser(options).options).toStrictEqual(ANY.options);
    expect(mediaTypeOptionViolations(options)).toEqual([]);
  });

  it('make no parser of an empty list, which admits no media type', () => {
    expect(mediaTypeOptionViolations({ types: [] })).toEqual([
      { rule: 'EMPTY', option: 'types', message: 'types is empty, and admits no media type' },
    ]);
    expect(mediaTypeOptionViolations({ suffixes: [], types: [] }).map((v) => v.option)).toEqual([
      'types',
      'suffixes',
    ]);
    expect(() => mediaTypeParser({ suffixes: [] })).toThrow(
      new RangeError('suffixes is empty, and admits no media type'),
    );
    expect(() => mediaTypeParser({ types: [], suffixes: ['json'] })).toThrow(RangeError);
  });

  it('read a list as the set it holds: its order and a name twice change nothing', () => {
    const once = mediaTypeParser({ types: ['image', 'text'] });
    const twice = mediaTypeParser({ types: ['text', 'Text', 'image', 'text'] });
    for (const text of [...MEDIA_TYPES, 'image/png', 'audio/ogg']) {
      expect(twice.isValid(text), text).toBe(once.isValid(text));
    }
  });

  it('are answered as given, allowParameters stated', () => {
    expect(TEXT_OR_IMAGE.options).toStrictEqual({
      allowParameters: true,
      types: ['Text', 'image'],
    });
    expect(JSON_SUFFIX.options).toStrictEqual({ allowParameters: true, suffixes: ['JSON'] });
    expect(ALL.options).toEqual({
      allowParameters: false,
      types: ['application'],
      suffixes: ['json', 'xml'],
    });
  });

  it('are frozen, and so is the parser', () => {
    expect(Object.isFrozen(ALL)).toBe(true);
    expect(Object.isFrozen(ALL.options)).toBe(true);
    expect(Object.isFrozen(ALL.options.types)).toBe(true);
    expect(Object.isFrozen(ALL.options.suffixes)).toBe(true);
    expect(() => {
      (TEXT_OR_IMAGE.options.types as string[]).push('audio');
    }).toThrow(TypeError);
  });

  it('are copied when given: the list the caller keeps changes no parser', () => {
    const types = ['text'];
    const parser = mediaTypeParser({ types });
    types.push('image');
    expect(parser.options.types).toEqual(['text']);
    expect(parser.isValid('image/png')).toBe(false);
  });

  it('need no this: each function of a parser stands by itself', () => {
    const { parse, tryParse, isValid, violation } = ALL;
    expect(mediaTypeText(parse('application/json'))).toBe('application/json');
    expect(tryParse('text/html')).toBeUndefined();
    expect(isValid('application/ld+json')).toBe(true);
    expect(violation(parseMediaType('text/html'))).toBe('TYPES');
    expect(['application/json', 'text/html'].map(isValid)).toEqual([true, false]);
  });

  it('take a type that holds a plus, which is a name', () => {
    expect(mediaTypeParser({ types: ['a+b'] }).isValid('a+b/c')).toBe(true);
  });

  it('take the longest name', () => {
    const longest = 'x'.repeat(127);
    expect(mediaTypeParser({ types: [longest], suffixes: [longest] }).options).toEqual({
      allowParameters: true,
      types: [longest],
      suffixes: [longest],
    });
    expect(mediaTypeParser({ types: ['vnd.a-b_c'] }).options.types).toEqual(['vnd.a-b_c']);
  });
});

describe('options no parser is made with', () => {
  const notNames: readonly string[] = [
    '',
    '-json',
    'a b',
    'a/b',
    '*',
    't\u00e9xt',
    'a;b',
    'x'.repeat(128),
  ];

  it.each(notNames)('are a type or a suffix that is no name: %j', (name) => {
    expect(mediaTypeOptionViolations({ types: ['text', name] })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'types',
        index: 1,
        message: expect.stringMatching(/, which is not an RFC 6838 name$/) as unknown,
      },
    ]);
    expect(mediaTypeOptionViolations({ suffixes: [name] })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'suffixes',
        index: 0,
        message: expect.stringMatching(/, which is not an RFC 6838 name$/) as unknown,
      },
    ]);
    expect(() => mediaTypeParser({ types: ['text', name] })).toThrow(RangeError);
    expect(() => mediaTypeParser({ suffixes: [name] })).toThrow(RangeError);
  });

  it.each(['ld+json', '+json', 'json+', 'a+b;'])(
    'are a suffix that holds a plus, which is judged before its name: %j',
    (suffix) => {
      expect(mediaTypeOptionViolations({ suffixes: [suffix] })).toEqual([
        {
          rule: 'OUT_OF_RANGE',
          option: 'suffixes',
          index: 0,
          message: `suffixes holds "${suffix}", and a suffix is the text after a subtype's last '+'`,
        },
      ]);
      expect(() => mediaTypeParser({ suffixes: [suffix] })).toThrow(
        new RangeError(
          `suffixes holds "${suffix}", and a suffix is the text after a subtype's last '+'`,
        ),
      );
    },
  );

  it('are listed whole, the types before the suffixes and each list in its order', () => {
    const violations = mediaTypeOptionViolations({
      allowParameters: false,
      types: ['text', '*', 'image', ''],
      suffixes: ['json', 'ld+json', '-xml', 'xml', '+'],
    });
    expect(violations).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'types',
        index: 1,
        message: 'types holds "*", which is not an RFC 6838 name',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'types',
        index: 3,
        message: 'types holds "", which is not an RFC 6838 name',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'suffixes',
        index: 1,
        message: "suffixes holds \"ld+json\", and a suffix is the text after a subtype's last '+'",
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'suffixes',
        index: 2,
        message: 'suffixes holds "-xml", which is not an RFC 6838 name',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'suffixes',
        index: 4,
        message: "suffixes holds \"+\", and a suffix is the text after a subtype's last '+'",
      },
    ]);
    expect(Object.isFrozen(violations)).toBe(true);
    expect(violations.every((violation) => Object.isFrozen(violation))).toBe(true);
  });

  it('are refused by the factory with the message of the first', () => {
    expect(() => mediaTypeParser({ types: ['text', '*', ''], suffixes: ['ld+json'] })).toThrow(
      new RangeError('types holds "*", which is not an RFC 6838 name'),
    );
    expect(() => mediaTypeParser({ suffixes: ['-xml', 'ld+json'] })).toThrow(
      new RangeError('suffixes holds "-xml", which is not an RFC 6838 name'),
    );
  });

  it('are none where the factory takes the options', () => {
    expect(mediaTypeOptionViolations()).toEqual([]);
    expect(mediaTypeOptionViolations({})).toEqual([]);
    expect(
      mediaTypeOptionViolations({ types: ['Text', 'a+b'], suffixes: ['JSON', 'xml'] }),
    ).toEqual([]);
  });

  it('are quoted in a message so that no entry breaks or forges a line of a log', () => {
    expect(mediaTypeOptionViolations({ types: ['a\n[INFO] forged'] })[0]?.message).toBe(
      'types holds "a\\u000A[INFO] forged", which is not an RFC 6838 name',
    );
    expect(mediaTypeOptionViolations({ suffixes: ['"\\+\u202e'] })[0]?.message).toBe(
      "suffixes holds \"\\u0022\\u005C+\\u202E\", and a suffix is the text after a subtype's last '+'",
    );
    expect(mediaTypeOptionViolations({ types: ['x'.repeat(128)] })[0]?.message).toBe(
      `types holds "${'x'.repeat(80)}...", which is not an RFC 6838 name`,
    );
  });

  const wrong: readonly (readonly [unknown, string])[] = [
    [null, 'options must be an object'],
    ['text', 'options must be an object'],
    [1, 'options must be an object'],
    [{ allowParameters: 'no' }, 'allowParameters must be a boolean'],
    [{ allowParameters: 0 }, 'allowParameters must be a boolean'],
    [{ allowParameters: null }, 'allowParameters must be a boolean'],
    [{ types: 'text' }, 'types must be an array of strings'],
    [{ types: null }, 'types must be an array of strings'],
    [{ types: ['text', null] }, 'types must be an array of strings'],
    [{ types: [1] }, 'types must be an array of strings'],
    [{ suffixes: 'json' }, 'suffixes must be an array of strings'],
    [{ suffixes: ['json', undefined] }, 'suffixes must be an array of strings'],
    [{ suffixes: new Set(['json']) }, 'suffixes must be an array of strings'],
  ];

  it.each(wrong)('of the wrong type are a TypeError: %j', (options, message) => {
    expect(() => mediaTypeParser(options as MediaTypeParserOptions)).toThrow(
      new TypeError(message),
    );
    expect(() => mediaTypeOptionViolations(options as MediaTypeParserOptions)).toThrow(
      new TypeError(message),
    );
  });
});
