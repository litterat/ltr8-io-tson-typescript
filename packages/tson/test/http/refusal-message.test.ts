import { describe, expect, it } from 'vitest';
import {
  MediaTypeConstraintError,
  mediaTypeParser,
  MediaTypeSyntaxError,
  parseMediaType,
} from '../../src/http/index.js';
import { REFUSED } from './corpus.js';

/**
 * What a refusal says for a person. The words may change; these pin that each reason has its
 * sentence, that the message is the text quoted and then the sentence, and that neither can
 * break, forge or reorder a line of a log whatever the text.
 */
function refusal(text: string): MediaTypeSyntaxError {
  try {
    parseMediaType(text);
  } catch (e) {
    if (e instanceof MediaTypeSyntaxError) {
      return e;
    }
    throw e;
  }
  throw new Error(`${text} was accepted`);
}

describe('the detail of a refusal', () => {
  const details: readonly (readonly [string, string])[] = [
    ['texthtml', "has no '/', and a media type is a type and a subtype"],
    ['text/*', "is a media range, Accept's pattern over media types, and not a media type"],
    ['*/html', "is a media range, Accept's pattern over media types, and not a media type"],
    ['/html', 'has a type of 0 characters, and a type is 1 to 127 (RFC 6838 §4.2)'],
    [
      `${'x'.repeat(128)}/html`,
      'has a type of 128 characters, and a type is 1 to 127 (RFC 6838 §4.2)',
    ],
    // A length is stated in code points: 127 letters and a character of two units are 128.
    [
      `${'x'.repeat(127)}😀/html`,
      'has a type of 128 characters, and a type is 1 to 127 (RFC 6838 §4.2)',
    ],
    [
      `text/${'😀'.repeat(130)}`,
      'has a subtype of 130 characters, and a subtype is 1 to 127 (RFC 6838 §4.2)',
    ],
    [
      '-text/html',
      'has a type beginning with "-", and a type begins with a letter or digit (RFC 6838 §4.2)',
    ],
    [
      'te xt/html',
      'has U+0020 in its type, and a type is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
    ['text/', 'has a subtype of 0 characters, and a subtype is 1 to 127 (RFC 6838 §4.2)'],
    [
      `text/${'x'.repeat(200)};a=b`,
      'has a subtype of 200 characters, and a subtype is 1 to 127 (RFC 6838 §4.2)',
    ],
    [
      'text/.html',
      'has a subtype beginning with ".", and a subtype begins with a letter or digit (RFC 6838 §4.2)',
    ],
    [
      'text/h\u00e9tml',
      'has U+00E9 in its subtype, and a subtype is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
    [
      'text/a/b',
      'has U+002F in its subtype, and a subtype is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
    ['text/html ', 'ends in whitespace'],
    ['text/ht ml', 'has "m" where \';\' or the end belongs'],
    ['text/html;a="b"\'', "has \"'\" where ';' or the end belongs"],
    ['text/html;charset', "has a parameter that is not a token name, '=', and a value"],
    ['text/html;title="open', "has a quoted parameter value with no closing '\"'"],
    ['text/html;a="x\\', "has a '\\' escaping nothing it may escape"],
    ['text/html;a="\u0001"', 'holds U+0001 in a quoted parameter value, where it may not stand'],
    ['text/html;charset=', 'has the parameter "charset" with no value'],
    ['text/html;a=1;CharSet=;b', 'has the parameter "charset" with no value'],
    ['text/plain;a=1;A=2', 'has the parameter "a" twice, and parameters are a map'],
    ['text/plain;Ab=1;c=2;aB="3"', 'has the parameter "ab" twice, and parameters are a map'],
  ];

  it.each(details)('of %j is %j', (text, detail) => {
    expect(refusal(text).detail).toBe(detail);
  });

  const beyond: readonly (readonly [string, string])[] = [
    // A character that begins a name, or stands where a separator belongs, is quoted, as the
    // text is: as it is written, or escaped where it is a control, format or separator character.
    [
      '\u00e9text/html',
      'has a type beginning with "\u00e9", and a type begins with a letter or digit (RFC 6838 §4.2)',
    ],
    [
      'text/\u202ehtml',
      'has a subtype beginning with "\\u202E", and a subtype begins with a letter or digit (RFC 6838 §4.2)',
    ],
    ['text/html \u00e9', 'has "\u00e9" where \';\' or the end belongs'],
    ['text/html;a=b\n', 'has "\\u000A" where \';\' or the end belongs'],
    ['text/html;a=b\u007f', 'has "\\u007F" where \';\' or the end belongs'],
    // A character of two UTF-16 units is quoted whole; one within a name is named by its code point.
    [
      '\ud83d\ude00text/html',
      'has a type beginning with "\ud83d\ude00", and a type begins with a letter or digit (RFC 6838 §4.2)',
    ],
    [
      'te\ud83d\ude00xt/html',
      'has U+1F600 in its type, and a type is letters, digits and ! # $ & - ^ _ . + (RFC 6838 §4.2)',
    ],
    [
      'text/html;a="\ud83d\ude00"',
      'holds U+1F600 in a quoted parameter value, where it may not stand',
    ],
    ['text/html;a=b \ud83d\ude00', 'has "\ud83d\ude00" where \';\' or the end belongs'],
    // A surrogate that stands alone is escaped as the unit it is.
    [
      '\ud83dtext/html',
      'has a type beginning with "\\uD83D", and a type begins with a letter or digit (RFC 6838 §4.2)',
    ],
    ['text/html;a="\ude00"', 'holds U+DE00 in a quoted parameter value, where it may not stand'],
  ];

  it.each(beyond)(
    'of %j quotes or names a character outside printable ASCII: %j',
    (text, detail) => {
      expect(refusal(text).detail).toBe(detail);
    },
  );

  it('holds no control, format or separator character for any text of the table', () => {
    for (const [text] of [...REFUSED, ...beyond]) {
      expect(refusal(text).detail, text).not.toMatch(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u);
    }
  });
});

describe('the message of a refusal', () => {
  it.each(REFUSED)('of %j is the text in quotes and then the detail', (text) => {
    const error = refusal(text);
    expect(error.message.endsWith(`" ${error.detail}`)).toBe(true);
    expect(error.message.startsWith('"')).toBe(true);
  });

  const messages: readonly (readonly [string, string])[] = [
    ['texthtml', '"texthtml" has no \'/\', and a media type is a type and a subtype'],
    ['', '"" has no \'/\', and a media type is a type and a subtype'],
    ['text/html ', '"text/html " ends in whitespace'],
    // A line break, a bidirectional override, a quote and a backslash are each an escape.
    ['text\n[INFO] forged', '"text\\u000A[INFO] forged" has no \'/\''],
    ['text/html\n[INFO] forged', '"text/html\\u000A[INFO] forged" has U+000A in its subtype'],
    ['\u202etext', '"\\u202Etext" has no \'/\''],
    ['"\\', '"\\u0022\\u005C" has no \'/\''],
    ['\u007f', '"\\u007F" has no \'/\''],
    // A character beyond ASCII is written as it is, and a lone surrogate escaped.
    ['t\u00e9xt', '"t\u00e9xt" has no \'/\''],
    ['\ud83d\ude00', '"\ud83d\ude00" has no \'/\''],
    ['\ud83d', '"\\uD83D" has no \'/\''],
    // At most the first 40 code points of the text.
    ['x'.repeat(40), `"${'x'.repeat(40)}" has no '/'`],
    ['x'.repeat(41), `"${'x'.repeat(40)}..." has no '/'`],
    ['x'.repeat(100000), `"${'x'.repeat(40)}..." has no '/'`],
    // The 40th code point is a pair, which the bound never cuts.
    [`${'x'.repeat(39)}\ud83d\ude00y`, `"${'x'.repeat(39)}\ud83d\ude00..." has no '/'`],
  ];

  it.each(messages)('of %j begins %j', (text, message) => {
    expect(refusal(text).message.startsWith(message)).toBe(true);
  });

  it('holds no control, format or separator character whatever the text', () => {
    const hostile = [
      '\u0000',
      '\r\n',
      '\u001b[31m',
      '\u2028',
      '\u2029',
      '\u0085',
      '\ufeff',
      '\u202e',
      '\u200f',
      '\ud83d',
      '\ude00',
      '\ud83d\ude00',
    ];
    for (const c of hostile) {
      for (const text of [
        c,
        `${c}/html`,
        `text/${c}`,
        `text/html${c}`,
        `text/html;${c}=1`,
        `text/html;a=${c}`,
        `text/html;a="${c}"`,
        `text/html;a="\\${c}"`,
        `text/html;a=1 ${c}`,
        `text/html;a${c}=;a${c}=`,
      ]) {
        const error = refusal(text);
        expect(error.message).not.toMatch(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u);
        expect(error.detail).not.toMatch(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u);
      }
    }
  });

  it('carries the reason and the index beside it', () => {
    const error = refusal('text/plain;a=1;A=2');
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error.name).toBe('MediaTypeSyntaxError');
    expect(error.reason).toBe('DUPLICATE_PARAMETER');
    expect(error.index).toBe(15);
    expect(error.message).toBe(
      '"text/plain;a=1;A=2" has the parameter "a" twice, and parameters are a map',
    );
  });

  it('is the same for an error a caller makes of a reason, an index and a text', () => {
    const made = new MediaTypeSyntaxError('SEPARATOR', 8, 'text/ht ml');
    const thrown = refusal('text/ht ml');
    expect([made.reason, made.index, made.detail, made.message]).toEqual([
      thrown.reason,
      thrown.index,
      thrown.detail,
      thrown.message,
    ]);
  });

  it('is made with no index for the reason that names none', () => {
    const made = new MediaTypeSyntaxError('NO_SLASH', undefined, 'texthtml');
    const thrown = refusal('texthtml');
    expect('index' in made).toBe(false);
    expect('index' in thrown).toBe(false);
    expect([made.reason, made.detail, made.message]).toEqual([
      thrown.reason,
      thrown.detail,
      thrown.message,
    ]);
  });
});

describe('the message of a refusal by an option', () => {
  const parser = mediaTypeParser({
    allowParameters: false,
    types: ['application'],
    suffixes: ['json', 'xml'],
  });

  function message(text: string, options = parser): string {
    try {
      options.parse(text);
    } catch (e) {
      if (e instanceof MediaTypeConstraintError) {
        return e.message;
      }
      throw e;
    }
    return 'accepted';
  }

  it('quotes the canonical text of the media type and says which option refused it', () => {
    expect(message('Application/LD+YAML')).toBe(
      '"application/ld+yaml" has the subtype "ld+yaml", which neither is nor ends with an admitted suffix',
    );
    expect(message('text/plain; A=b')).toBe(
      '"text/plain;a=b" carries parameters, which are not admitted',
    );
    expect(message('Text/Plain')).toBe('"text/plain" has the type "text", which is not admitted');
  });

  it('escapes a control character a value holds, and a quote and a backslash', () => {
    expect(message('text/plain;a="b\tc"')).toBe(
      '"text/plain;a=\\u0022b\\u0009c\\u0022" carries parameters, which are not admitted',
    );
    expect(message('text/plain;a="\\\\"')).toBe(
      '"text/plain;a=\\u0022\\u005C\\u005C\\u0022" carries parameters, which are not admitted',
    );
  });

  it('quotes at most the first 40 code points of the canonical text', () => {
    expect(message(`text/plain;a=${'x'.repeat(100)}`)).toBe(
      `"text/plain;a=${'x'.repeat(27)}..." carries parameters, which are not admitted`,
    );
  });
});
