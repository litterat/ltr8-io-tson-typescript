import { describe, expect, it } from 'vitest';

import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';
import {
  createMediaTypeParser,
  parseMediaType,
  parseMediaTypeText,
} from '../src/atom/network/index.js';

function refusal(text: string): string {
  try {
    parseMediaType(text, { allowParameters: true });
  } catch (error) {
    if (error instanceof TsonAtomParseError) return error.message;
    throw error;
  }
  throw new Error(`'${text}' was accepted`);
}

describe('media_type: RFC 6838 type/subtype ([TSON-DATA] §5.5)', () => {
  it('compares type and subtype without ASCII case; the canonical text is lowercase', () => {
    const value = parseMediaType('Application/LD+JSON');
    expect(value.text).toBe('application/ld+json');
    expect(value.type).toBe('application');
    expect(value.subtype).toBe('ld+json');
    expect(value.suffix).toBe('json');
  });

  it('reads a plain and a vendor-tree type', () => {
    expect(parseMediaType('text/html').text).toBe('text/html');
    expect(parseMediaType('application/vnd.api+json').text).toBe('application/vnd.api+json');
    expect(parseMediaType('text/html').suffix).toBeUndefined();
  });

  it('takes the structured suffix from the last +', () => {
    expect(parseMediaType('application/vnd.a+b+xml').suffix).toBe('xml');
  });

  it('refuses a missing subtype, a media range and a leading punctuation mark (RFC 6838 §4.2)', () => {
    expect(refusal('text')).toContain("no '/'");
    expect(refusal('text/')).toContain('subtype of 0 characters');
    expect(refusal('text/*')).toContain('media range');
    expect(refusal('*/*')).toContain('media range');
    expect(refusal('text/-html')).toContain('begins with a letter or digit');
    expect(refusal('+text/html')).toContain('begins with a letter or digit');
  });

  it('refuses a character beyond the restricted-name set, and anything beyond US-ASCII', () => {
    expect(refusal('text/héllo')).toContain('U+00E9');
    expect(refusal('te xt/html')).toContain('U+0020');
  });

  it('bounds a type or subtype to 127 characters (RFC 6838 §4.2)', () => {
    expect(parseMediaType(`text/${'a'.repeat(127)}`).subtype).toHaveLength(127);
    expect(refusal(`text/${'a'.repeat(128)}`)).toContain('1 to 127');
  });

  it('counts the 127 in code points, and states a length in them', () => {
    const pair = '😀';
    // 127 characters, the last of two UTF-16 units: refused for the character, not the length.
    expect(refusal(`text/${'a'.repeat(126)}${pair}`)).toBe(
      `'text/${'a'.repeat(126)}${pair}' is not a media type: it has U+1F600 in its subtype, ` +
        'and a subtype is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    );
    expect(refusal(`${'a'.repeat(126)}${pair}/html`)).toContain('has U+1F600 in its type');
    // 128 characters, and 129 units.
    expect(refusal(`text/${'a'.repeat(127)}${pair}`)).toContain('a subtype of 128 characters');
    expect(refusal(`${'a'.repeat(127)}${pair}/html`)).toContain('a type of 128 characters');
  });
});

describe('media_type: parameters (RFC 9110 §8.3.1) and the allow_parameters facet', () => {
  it('admits no parameters by default, as a constraint violation (§5.2)', () => {
    expect(() => parseMediaType('text/plain;charset=utf-8')).toThrow(TsonAtomValidationError);
    expect(() => parseMediaType('text/plain', { allowParameters: false })).not.toThrow();
  });

  it('sorts parameters by name, folds names and the charset value, and keeps other values', () => {
    const value = parseMediaType('Text/Plain; Format=Flowed; CHARSET=UTF-8', {
      allowParameters: true,
    });
    expect(value.text).toBe('text/plain;charset=utf-8;format=Flowed');
    expect([...value.parameters.keys()]).toEqual(['charset', 'format']);
  });

  it('makes a quoted value equal its token form, and re-quotes only where needed', () => {
    const quoted = parseMediaType('text/plain;a="b"', { allowParameters: true });
    expect(quoted.text).toBe('text/plain;a=b');
    const spaced = parseMediaType('text/plain;a="b c"', { allowParameters: true });
    expect(spaced.text).toBe('text/plain;a="b c"');
    const escaped = parseMediaType('text/plain;a="b\\"c\\\\d"', { allowParameters: true });
    expect(escaped.parameters.get('a')).toBe('b"c\\d');
    expect(escaped.text).toBe('text/plain;a="b\\"c\\\\d"');
    expect(parseMediaType('text/plain;a=""', { allowParameters: true }).text).toBe(
      'text/plain;a=""',
    );
  });

  it('admits whitespace around the semicolon and an empty parameter', () => {
    expect(parseMediaType('text/plain ;\ta=b ;; c=d', { allowParameters: true }).text).toBe(
      'text/plain;a=b;c=d',
    );
    expect(parseMediaType('text/plain;', { allowParameters: true }).text).toBe('text/plain');
  });

  it('refuses a repeated parameter name, since parameters are a map', () => {
    expect(refusal('text/plain;a=1;A=2')).toContain('twice');
  });

  it('refuses malformed parameters', () => {
    expect(refusal('text/plain;a')).toContain('token name');
    expect(refusal('text/plain;=b')).toContain('token name');
    expect(refusal('text/plain;a=')).toContain('no value');
    expect(refusal('text/plain;a="b')).toContain('no closing');
    expect(refusal('text/plain;a="b\\')).toContain('escaping nothing');
    expect(refusal('text/plain;a="é"')).toContain('U+00E9');
    expect(refusal('text/plain ')).toContain('ends in whitespace');
    expect(refusal('text/plain x')).toContain("';' or the end");
  });
});

describe('media_type: the types and suffixes facets', () => {
  it('admits only the listed types, compared without ASCII case (§5.5)', () => {
    const facets = { types: ['Text', 'application'] };
    expect(parseMediaType('TEXT/html', facets).type).toBe('text');
    expect(() => parseMediaType('image/png', facets)).toThrow(TsonAtomValidationError);
  });

  it('admits a subtype that is, or ends after a + with, a listed suffix', () => {
    const facets = { suffixes: ['JSON'] };
    expect(parseMediaType('application/json', facets).subtype).toBe('json');
    expect(parseMediaType('application/ld+json', facets).subtype).toBe('ld+json');
    expect(() => parseMediaType('application/xml', facets)).toThrow(TsonAtomValidationError);
    expect(() => parseMediaType('application/jsonx', facets)).toThrow(TsonAtomValidationError);
  });

  it('a type outside the grammar is a parse failure whatever the facets say', () => {
    expect(() => parseMediaType('not a media type', { types: ['text'] })).toThrow(
      TsonAtomParseError,
    );
  });
});

describe('media_type: the AtomType', () => {
  it('reads to the canonical text, so two spellings of one media type are one value', () => {
    const atom = createMediaTypeParser('media_type', { allowParameters: true });
    const form = 'unquoted' as const;
    expect(atom.read({ text: 'Text/Plain; b=2; A="1"', form })).toBe(
      atom.read({ text: 'text/plain;a=1;b=2', form }),
    );
  });

  it('writes the host value, the canonical text, as it is', () => {
    const atom = createMediaTypeParser('media_type', { allowParameters: true });
    const read = atom.read({ text: 'Text/Plain; A="b c"', form: 'unquoted' });
    expect(read).toBe('text/plain;a="b c"');
    expect(atom.write(read)).toBe('text/plain;a="b c"');
  });

  it('names the type the error is of', () => {
    const atom = createMediaTypeParser('my.media', { types: ['text'] });
    expect(() => atom.read({ text: 'image/png', form: 'unquoted' })).toThrow(
      expect.objectContaining({ name: 'TsonAtomValidationError', typeRef: 'my.media' }),
    );
    expect(() => atom.read({ text: 'image', form: 'unquoted' })).toThrow(
      expect.objectContaining({ name: 'TsonAtomParseError', typeRef: 'my.media' }),
    );
  });
});

/** What a read refused answers: the class of the error, its message and its `expected`. */
function refused(
  text: string,
  facets: Parameters<typeof parseMediaType>[1] = {},
): readonly [string, string, string] {
  try {
    parseMediaType(text, facets);
  } catch (error) {
    if (error instanceof TsonAtomParseError || error instanceof TsonAtomValidationError) {
      return [error.name, error.message, error.expected];
    }
    throw error;
  }
  throw new Error(`'${text}' was accepted`);
}

describe('media_type: each refusal, by its class, its message and its expected', () => {
  const types = { allowParameters: true, types: ['Application', 'text'] };
  const suffixes = { allowParameters: true, suffixes: ['JSON', 'xml'] };
  const all = { types: ['application'], suffixes: ['json'] };

  const refusals: readonly (readonly [object, string, string, string, string])[] = [
    [
      {},
      'texthtml',
      'TsonAtomParseError',
      "'texthtml' is not a media type: it has no '/', and a media type is a type and a subtype",
      'a media type',
    ],
    [
      {},
      'text/*',
      'TsonAtomParseError',
      "'text/*' is not a media type: it is a media range, Accept's pattern over media types, and not a media type",
      'a media type',
    ],
    [
      {},
      'text/hétml',
      'TsonAtomParseError',
      "'text/hétml' is not a media type: it has U+00E9 in its subtype, and a subtype is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)",
      'a media type',
    ],
    [
      {},
      'text/html;a=1;A=2',
      'TsonAtomParseError',
      "'text/html;a=1;A=2' is not a media type: it has the parameter 'a' twice, and parameters are a map",
      'a media type',
    ],
    [
      {},
      'text/plain;charset=utf-8',
      'TsonAtomValidationError',
      "'text/plain;charset=utf-8' carries parameters, and this type admits a media type without them (allow_parameters: false)",
      'a media type without parameters',
    ],
    [
      types,
      'Image/PNG',
      'TsonAtomValidationError',
      "'Image/PNG' has the type 'image', which is not one of [Application, text]",
      'a media type of type Application, text',
    ],
    [
      suffixes,
      'Application/LD+YAML',
      'TsonAtomValidationError',
      "'Application/LD+YAML' has the subtype 'ld+yaml', which is none of [JSON, xml] and has none of them as its suffix",
      'a media type with the suffix JSON, xml',
    ],
    [
      all,
      'text/plain;a=b',
      'TsonAtomValidationError',
      "'text/plain;a=b' carries parameters, and this type admits a media type without them (allow_parameters: false)",
      'a media type without parameters',
    ],
    [
      all,
      'text/json',
      'TsonAtomValidationError',
      "'text/json' has the type 'text', which is not one of [application]",
      'a media type of type application',
    ],
    [
      all,
      'application/xml',
      'TsonAtomValidationError',
      "'application/xml' has the subtype 'xml', which is none of [json] and has none of them as its suffix",
      'a media type with the suffix json',
    ],
  ];

  it.each(refusals)('under %j, %j is a %s', (facets, text, kind, message, expected) => {
    expect(refused(text, facets)).toEqual([kind, message, expected]);
  });

  it('admits under each facet without ASCII case', () => {
    expect(parseMediaType('APPLICATION/LD+JSON', all).text).toBe('application/ld+json');
    expect(parseMediaType('application/json', all).text).toBe('application/json');
    expect(parseMediaType('TEXT/html; Charset=UTF-8', types).text).toBe('text/html;charset=utf-8');
    expect(parseMediaType('application/xml', suffixes).text).toBe('application/xml');
  });
});

describe('media_type: a character refused is quoted as it is written', () => {
  const quoted: readonly (readonly [string, string])[] = [
    [
      '-text/html',
      "has a type beginning with '-', and a type begins with a letter or digit (RFC 6838 §4.2)",
    ],
    [
      'étext/html',
      "has a type beginning with 'é', and a type begins with a letter or digit (RFC 6838 §4.2)",
    ],
    [
      'text/éhtml',
      "has a subtype beginning with 'é', and a subtype begins with a letter or digit (RFC 6838 §4.2)",
    ],
    ['text/html é', "has 'é' where ';' or the end belongs"],
    ['text/html x', "has 'x' where ';' or the end belongs"],
    // A character of two UTF-16 units is quoted whole.
    [
      '\ud83d\ude00text/html',
      "has a type beginning with '\ud83d\ude00', and a type begins with a letter or digit (RFC 6838 §4.2)",
    ],
    ['text/html;a=1 \ud83d\ude00', "has '\ud83d\ude00' where ';' or the end belongs"],
    // One that is not the first of its name is named by its code point, as the library names it.
    [
      'téxt/html',
      'has U+00E9 in its type, and a type is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
    [
      'te\ud83d\ude00xt/html',
      'has U+1F600 in its type, and a type is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
    [
      'text/a/b',
      'has U+002F in its subtype, and a subtype is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
  ];

  it.each(quoted)('%j: it %s', (text, sentence) => {
    expect(refused(text, { allowParameters: true })).toEqual([
      'TsonAtomParseError',
      `'${text}' is not a media type: it ${sentence}`,
      'a media type',
    ]);
    const syntax = parseMediaTypeText(text);
    expect(syntax.ok ? 'accepted' : syntax.reason).toBe(sentence);
  });
});

describe('media_type: a facet whose list holds no name a media type can match', () => {
  it('admits no media type by an empty list, where the library admits every one', () => {
    expect(refused('text/html', { types: [] })).toEqual([
      'TsonAtomValidationError',
      "'text/html' has the type 'text', which is not one of []",
      'a media type of type ',
    ]);
    expect(refused('application/json', { suffixes: [] })).toEqual([
      'TsonAtomValidationError',
      "'application/json' has the subtype 'json', which is none of [] and has none of them as its suffix",
      'a media type with the suffix ',
    ]);
  });

  it('judges it in the order of the facets: parameters, then types, then suffixes', () => {
    const closed = { types: [], suffixes: [] };
    expect(refused('text/html;a=b', closed)[2]).toBe('a media type without parameters');
    expect(refused('text/html', closed)[2]).toBe('a media type of type ');
    expect(refused('text/html', { types: [], suffixes: ['json'] })[2]).toBe(
      'a media type of type ',
    );
    expect(refused('text/html', { types: ['image'], suffixes: [] })[2]).toBe(
      'a media type of type image',
    );
    expect(refused('text/html', { types: ['text'], suffixes: [] })[2]).toBe(
      'a media type with the suffix ',
    );
    expect(refused('text/html;a=b', { types: ['text'], suffixes: [] })[2]).toBe(
      'a media type without parameters',
    );
    // A text that is no media type is that, whatever the facets.
    expect(refused('texthtml', closed)[0]).toBe('TsonAtomParseError');
  });

  it('leaves out an entry that is no RFC 6838 name, and quotes the list as it was written', () => {
    const some = { types: ['te xt', 'Image'] };
    expect(parseMediaType('image/png', some).text).toBe('image/png');
    expect(refused('text/html', some)).toEqual([
      'TsonAtomValidationError',
      "'text/html' has the type 'text', which is not one of [te xt, Image]",
      'a media type of type te xt, Image',
    ]);
    expect(refused('text/html', { types: ['*'] })).toEqual([
      'TsonAtomValidationError',
      "'text/html' has the type 'text', which is not one of [*]",
      'a media type of type *',
    ]);
    expect(parseMediaType('application/xml', { suffixes: ['-json', 'xml'] }).text).toBe(
      'application/xml',
    );
    expect(refused('application/json', { suffixes: ['-json'] })).toEqual([
      'TsonAtomValidationError',
      "'application/json' has the subtype 'json', which is none of [-json] and has none of them as its suffix",
      'a media type with the suffix -json',
    ]);
  });

  it('leaves out a suffix that holds a plus, which is no suffix', () => {
    expect(refused('application/ld+json', { suffixes: ['ld+json'] })).toEqual([
      'TsonAtomValidationError',
      "'application/ld+json' has the subtype 'ld+json', which is none of [ld+json] and has none of them as its suffix",
      'a media type with the suffix ld+json',
    ]);
    expect(parseMediaType('application/ld+json', { suffixes: ['ld+json', 'json'] }).text).toBe(
      'application/ld+json',
    );
  });

  it('builds a reader of any facets without throwing', () => {
    for (const facets of [
      { types: [] },
      { suffixes: [] },
      { types: ['*'] },
      { suffixes: ['-json'] },
      { suffixes: ['json;'] },
      { suffixes: ['ld+json'] },
    ]) {
      expect(() => createMediaTypeParser('media_type', facets)).not.toThrow();
    }
  });
});

describe('media_type: the text alone', () => {
  it('reads to the value whatever the facets would say', () => {
    const syntax = parseMediaTypeText('Text/Plain; b=2; A="1"');
    expect(syntax.ok && [syntax.value.text, [...syntax.value.parameters]]).toEqual([
      'text/plain;a=1;b=2',
      [
        ['a', '1'],
        ['b', '2'],
      ],
    ]);
  });

  it('holds a parameter named for a member of an object as any other', () => {
    const value = parseMediaType('a/b;__proto__=1;constructor=2', { allowParameters: true });
    expect([...value.parameters]).toEqual([
      ['__proto__', '1'],
      ['constructor', '2'],
    ]);
    expect(value.text).toBe('a/b;__proto__=1;constructor=2');
  });
});
