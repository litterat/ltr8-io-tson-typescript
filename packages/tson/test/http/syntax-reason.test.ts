import { describe, expect, it } from 'vitest';
import {
  isMediaTypeName,
  isValidMediaType,
  MediaTypeSyntaxError,
  mediaTypeText,
  parseMediaType,
  tryParseMediaType,
  type MediaTypeSyntaxReason,
} from '../../src/http/index.js';
import { ADMITTED, REFUSED, texts } from './corpus.js';

/**
 * Each reason a text is refused for, with the index it reports, the order the rules are judged
 * in, and the forms that do not throw agreeing with the one that does.
 */
function refusal(text: string): string {
  try {
    parseMediaType(text);
  } catch (e) {
    if (e instanceof MediaTypeSyntaxError) {
      return `${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
  return 'accepted';
}

describe('a text that is no media type', () => {
  it.each(REFUSED)('%j is refused as %s at %s', (text, reason, index) => {
    expect(refusal(text)).toBe(`${reason} ${String(index)}`);
  });

  it('is refused at no index where its reason names no position', () => {
    for (const text of ['texthtml', '', '\ud83d\ude00']) {
      let thrown: unknown;
      try {
        parseMediaType(text);
      } catch (e) {
        thrown = e;
      }
      expect(thrown).toBeInstanceOf(MediaTypeSyntaxError);
      expect((thrown as MediaTypeSyntaxError).reason).toBe('NO_SLASH');
      // Absent, and not a member holding `undefined` or -1.
      expect('index' in (thrown as MediaTypeSyntaxError)).toBe(false);
    }
  });

  it('is refused for each of the fourteen reasons somewhere in the table', () => {
    const all: readonly MediaTypeSyntaxReason[] = [
      'NO_SLASH',
      'MEDIA_RANGE',
      'TYPE_LENGTH',
      'TYPE_CHARACTER',
      'SUBTYPE_LENGTH',
      'SUBTYPE_CHARACTER',
      'TRAILING_WHITESPACE',
      'SEPARATOR',
      'PARAMETER_NAME',
      'UNCLOSED_QUOTE',
      'QUOTED_PAIR',
      'QUOTED_CHARACTER',
      'NO_VALUE',
      'DUPLICATE_PARAMETER',
    ];
    expect([...new Set(REFUSED.map(([, reason]) => reason))].sort()).toEqual([...all].sort());
  });

  it('is refused with a SyntaxError named for what it is', () => {
    expect(() => parseMediaType('texthtml')).toThrow(SyntaxError);
    expect(() => parseMediaType('texthtml')).toThrow(
      expect.objectContaining({ name: 'MediaTypeSyntaxError' }),
    );
  });

  const notStrings: readonly unknown[] = [undefined, null, 12345, {}, ['text/html']];

  it.each(notStrings)(
    '%j, which is no string, is a TypeError to parse and no media type',
    (value) => {
      const text = value as string;
      expect(() => parseMediaType(text)).toThrow(new TypeError('text must be a string'));
      expect([tryParseMediaType(text), isValidMediaType(text)]).toEqual([undefined, false]);
    },
  );
});

describe('the order the rules are judged in', () => {
  const ordered: readonly (readonly [string, MediaTypeSyntaxReason, number | undefined])[] = [
    // The slash before everything: whatever else is wrong, a text with none is refused for it.
    ['*', 'NO_SLASH', undefined],
    ['t\u00e9xt;a=', 'NO_SLASH', undefined],
    [' ', 'NO_SLASH', undefined],
    // The slash is the first one: what follows a later one is the subtype's.
    ['a/b/c', 'SUBTYPE_CHARACTER', 3],
    ['a//', 'SUBTYPE_CHARACTER', 2],
    ['//', 'TYPE_LENGTH', 0],
    // A media range before the type and the subtype are judged, the type's star before the
    // subtype's.
    ['*/', 'MEDIA_RANGE', 0],
    ['*/\u00e9', 'MEDIA_RANGE', 0],
    ['/*', 'MEDIA_RANGE', 1],
    ['\u00e9/*', 'MEDIA_RANGE', 2],
    ['te xt/*', 'MEDIA_RANGE', 6],
    [`${'x'.repeat(128)}/*`, 'MEDIA_RANGE', 129],
    ['text/*;a', 'MEDIA_RANGE', 5],
    ['text/* ', 'MEDIA_RANGE', 5],
    ['*/*;q=0.8', 'MEDIA_RANGE', 0],
    // Only a star alone is a range: beside another character it is a character refused.
    ['**/html', 'TYPE_CHARACTER', 0],
    ['*x/html', 'TYPE_CHARACTER', 0],
    ['x*/html', 'TYPE_CHARACTER', 1],
    ['text/**', 'SUBTYPE_CHARACTER', 5],
    ['text/*x', 'SUBTYPE_CHARACTER', 5],
    ['text/x*', 'SUBTYPE_CHARACTER', 6],
    // The type before the subtype, each by its length before its characters.
    ['/', 'TYPE_LENGTH', 0],
    ['/\u00e9', 'TYPE_LENGTH', 0],
    [`${'-'.repeat(128)}/html`, 'TYPE_LENGTH', 0],
    [`${'x'.repeat(127)}\u00e9/html`, 'TYPE_LENGTH', 0],
    [`${'x'.repeat(126)}\u00e9/html`, 'TYPE_CHARACTER', 126],
    ['-/', 'TYPE_CHARACTER', 0],
    ['t\u00e9xt/', 'TYPE_CHARACTER', 1],
    ['text/', 'SUBTYPE_LENGTH', 5],
    [`text/${'-'.repeat(128)}`, 'SUBTYPE_LENGTH', 5],
    [`text/${'x'.repeat(127)}\u00e9`, 'SUBTYPE_LENGTH', 5],
    [`text/${'x'.repeat(126)}\u00e9`, 'SUBTYPE_CHARACTER', 131],
    // The first character of a name before a later one.
    ['-t\u00e9xt/html', 'TYPE_CHARACTER', 0],
    ['text/-ht\u00e9ml', 'SUBTYPE_CHARACTER', 5],
    // The subtype before any parameter.
    ['text/-html;a', 'SUBTYPE_CHARACTER', 5],
    ['text/;a', 'SUBTYPE_LENGTH', 5],
    ['text/ ', 'SUBTYPE_LENGTH', 5],
    ['text/\t;a=b', 'SUBTYPE_LENGTH', 5],
    // The parameters from the left, each wholly before the next.
    ['text/html;a;b=', 'PARAMETER_NAME', 11],
    ['text/html;a=;b', 'NO_VALUE', 12],
    ['text/html;a="x;b=', 'UNCLOSED_QUOTE', 12],
    ['text/html;a=1;a=', 'NO_VALUE', 16],
    ['text/html;a=1;a="x', 'UNCLOSED_QUOTE', 16],
    ['text/html;a=1;a=2;b', 'DUPLICATE_PARAMETER', 14],
    ['text/html;a=1;A=2 ', 'DUPLICATE_PARAMETER', 14],
    // Within a quoted value, the first character out of place.
    ['text/html;a="\u00e9\\', 'QUOTED_CHARACTER', 13],
    ['text/html;a="\\\u00e9\u00e9', 'QUOTED_PAIR', 13],
    ['text/html;a="x\\', 'QUOTED_PAIR', 14],
    ['text/html;a="x\\"', 'UNCLOSED_QUOTE', 12],
    ['text/html;a="', 'UNCLOSED_QUOTE', 12],
  ];

  it.each(ordered)('%j is refused as %s at %s', (text, reason, index) => {
    expect(refusal(text)).toBe(`${reason} ${String(index)}`);
  });
});

describe('an index', () => {
  it('counts UTF-16 units, so the star after a type outside the Basic Multilingual Plane is two further on', () => {
    // GRINNING FACE (U+1F600), two units, and the same type with a character of one.
    expect(refusal('\ud83d\ude00/*')).toBe('MEDIA_RANGE 3');
    expect(refusal('\u00e9/*')).toBe('MEDIA_RANGE 2');
  });

  it('is of the first unit of a character of two', () => {
    expect(refusal('te\ud83d\ude00xt/html')).toBe('TYPE_CHARACTER 2');
    expect(refusal('text/html;a="\ud83d\ude00"')).toBe('QUOTED_CHARACTER 13');
    expect(refusal('text/html;a="\\\ud83d\ude00"')).toBe('QUOTED_PAIR 13');
    expect(refusal('text/html\ud83d\ude00')).toBe('SUBTYPE_CHARACTER 9');
  });
});

describe('a length', () => {
  const pair = '\ud83d\ude00';

  it('counts code points: 126 letters and a character of two units are 127, refused for the character', () => {
    expect(refusal(`${'x'.repeat(126)}${pair}/html`)).toBe('TYPE_CHARACTER 126');
    expect(refusal(`${'x'.repeat(125)}${pair}/html`)).toBe('TYPE_CHARACTER 125');
    expect(refusal(`text/${'x'.repeat(126)}${pair}`)).toBe('SUBTYPE_CHARACTER 131');
    expect(refusal(`text/${'x'.repeat(125)}${pair}`)).toBe('SUBTYPE_CHARACTER 130');
  });

  it('is too long at 128 code points, however many units they are', () => {
    expect(refusal(`${'x'.repeat(127)}${pair}/html`)).toBe('TYPE_LENGTH 0');
    expect(refusal(`${pair.repeat(127)}/html`)).toBe('TYPE_CHARACTER 0');
    expect(refusal(`${pair.repeat(128)}/html`)).toBe('TYPE_LENGTH 0');
    expect(refusal(`${pair.repeat(64)}${'x'.repeat(64)}/html`)).toBe('TYPE_LENGTH 0');
    expect(refusal(`text/${'x'.repeat(127)}${pair}`)).toBe('SUBTYPE_LENGTH 5');
    expect(refusal(`text/${pair.repeat(127)}`)).toBe('SUBTYPE_CHARACTER 5');
    expect(refusal(`text/${pair.repeat(128)}`)).toBe('SUBTYPE_LENGTH 5');
  });

  it('counts a surrogate that stands alone as one', () => {
    // 127 high surrogates pair with nothing, so they are 127 characters and not 64.
    expect(refusal(`${'\ud83d'.repeat(127)}/html`)).toBe('TYPE_CHARACTER 0');
    expect(refusal(`${'\ud83d'.repeat(128)}/html`)).toBe('TYPE_LENGTH 0');
    // A low surrogate before a high one is no pair.
    expect(refusal(`${'x'.repeat(125)}\ude00\ud83d/html`)).toBe('TYPE_CHARACTER 125');
    expect(refusal(`${'x'.repeat(126)}\ude00\ud83d/html`)).toBe('TYPE_LENGTH 0');
    // A high surrogate that ends the name pairs with nothing after it: the `/` is not the name's.
    expect(refusal(`${'x'.repeat(126)}\ud83d/html`)).toBe('TYPE_CHARACTER 126');
    expect(refusal(`${'x'.repeat(127)}\ud83d/html`)).toBe('TYPE_LENGTH 0');
  });

  it('is the same for a name judged alone', () => {
    expect(isMediaTypeName('x'.repeat(127))).toBe(true);
    expect(isMediaTypeName('x'.repeat(128))).toBe(false);
    // Refused for the character at 127 code points, and for the length at 128: either way no name.
    expect(isMediaTypeName(`${'x'.repeat(126)}${pair}`)).toBe(false);
    expect(isMediaTypeName(`${'x'.repeat(127)}${pair}`)).toBe(false);
  });
});

describe('an index of a surrogate', () => {
  it('is of a surrogate that stands alone as of any other character', () => {
    expect(refusal('\ud83dtext/html')).toBe('TYPE_CHARACTER 0');
    expect(refusal('text/html;a="\ude00"')).toBe('QUOTED_CHARACTER 13');
  });
});

describe('the forms that do not throw', () => {
  it.each(REFUSED)('answer undefined and false for %j', (text) => {
    expect(tryParseMediaType(text)).toBeUndefined();
    expect(isValidMediaType(text)).toBe(false);
  });

  it.each(ADMITTED)('answer the media type and true for %j', (text) => {
    expect(tryParseMediaType(text)).toEqual(parseMediaType(text));
    expect(isValidMediaType(text)).toBe(true);
  });

  it('agree with parseMediaType on every text of the corpus', () => {
    let refused = 0;
    for (const text of texts()) {
      let read: string | undefined;
      try {
        read = mediaTypeText(parseMediaType(text));
      } catch (e) {
        if (!(e instanceof MediaTypeSyntaxError)) {
          throw e;
        }
        refused += 1;
      }
      const tried = tryParseMediaType(text);
      expect(tried === undefined ? undefined : mediaTypeText(tried)).toBe(read);
      expect(isValidMediaType(text)).toBe(read !== undefined);
    }
    expect(refused).toBeGreaterThan(100);
  });
});
