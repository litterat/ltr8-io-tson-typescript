import { describe, expect, it } from 'vitest';
import {
  isValidMediaType,
  MediaTypeConstraintError,
  mediaTypeParser,
  type MediaTypeRefusal,
  mediaTypeRefusal,
  mediaTypesEqual,
  MediaTypeSyntaxError,
  mediaTypeText,
  parseMediaType,
  tryParseMediaType,
} from '../../src/http/index.js';
import { ADMITTED, MEDIA_TYPES, REFUSED } from './corpus.js';

/**
 * A refusal answered as data is the refusal thrown: the same reason, index and detail, or the
 * same constraint and media type, and nothing of a text that is read.
 */

/** What a raising read threw, as the data a refusal function answers, or `undefined` if it read. */
function thrownBy(read: () => unknown): MediaTypeRefusal | undefined {
  try {
    read();
  } catch (e) {
    if (e instanceof MediaTypeSyntaxError) {
      return 'index' in e
        ? { reason: e.reason, index: e.index, detail: e.detail }
        : { reason: e.reason, detail: e.detail };
    }
    if (e instanceof MediaTypeConstraintError) {
      return { constraint: e.constraint, mediaType: e.mediaType };
    }
    throw e;
  }
  return undefined;
}

/** The text as a failure names it: printable ASCII, every other unit escaped. */
function shown(text: string): string {
  return JSON.stringify(text).replace(
    /[^\x20-\x7e]/g,
    (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * What a drawn text is changed by: the grammar's own characters, and characters beyond ASCII,
 * one of two UTF-16 units and the halves of a pair on their own.
 */
const CHANGES: readonly string[] = [
  ...Array.from('aZ09/;= \t"\\*+-.!#%xjsontml'),
  '\u0001',
  '\u007f',
  '\u00e9',
  '\u2028',
  '\u{1f600}',
  '\ud83d',
  '\ude00',
];

/**
 * The tables' texts, each as it is and changed by one to three characters added, replaced or
 * removed, the same on every run for one seed: some are media types, and the others are refused
 * each in its own way.
 */
function texts(seed: number, count: number): string[] {
  const seeds = [
    ...MEDIA_TYPES,
    ...ADMITTED,
    ...REFUSED.map(([text]) => text),
    'a/b;x=1;y=2;z=3;X=4',
    'Application/LD+YAML',
    'text/plain; A=b',
    'image/png;a="b\\"c";d=e',
  ];
  let state = seed;
  const below = (bound: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >>> 8) % bound;
  };
  const out = [...seeds];
  while (out.length < count) {
    let text = seeds[below(seeds.length)] ?? '';
    for (let n = 1 + below(3); n > 0; n--) {
      const change = CHANGES[below(CHANGES.length)] ?? '';
      const at = text.length === 0 ? 0 : below(text.length + 1);
      const how = below(3);
      if (how === 0) {
        text = text.slice(0, at) + change + text.slice(at);
      } else if (how === 1) {
        text = text.slice(0, at) + change + text.slice(at + 1);
      } else {
        text = text.slice(0, at) + text.slice(at + 1);
      }
    }
    out.push(text);
  }
  return out;
}

describe('mediaTypeRefusal', () => {
  it('answers what parseMediaType throws, and nothing where it reads', () => {
    const reasons = new Set<string>();
    let read = 0;
    for (const text of texts(1, 20000)) {
      const answered = mediaTypeRefusal(text);
      const thrown = thrownBy(() => parseMediaType(text));
      // Strictly: an index that is absent is not one that is `undefined`.
      expect(answered, shown(text)).toStrictEqual(thrown);
      expect(answered === undefined, shown(text)).toBe(isValidMediaType(text));
      expect(answered === undefined, shown(text)).toBe(tryParseMediaType(text) !== undefined);
      if (answered === undefined) {
        read++;
      } else {
        reasons.add(answered.reason);
      }
    }
    // The texts reach every reason the library has, and are read often enough to hold both sides.
    expect([...reasons].sort()).toEqual([...new Set(REFUSED.map(([, reason]) => reason))].sort());
    expect(reasons.size).toBe(14);
    expect(read).toBeGreaterThan(1000);
  });

  it('answers the reason, the index and the detail of each text of the table', () => {
    for (const [text, reason, index] of REFUSED) {
      const answered = mediaTypeRefusal(text);
      expect([answered?.reason, answered?.index], shown(text)).toEqual([reason, index]);
      expect(answered?.detail, shown(text)).toBe(
        new MediaTypeSyntaxError(reason, index, text).detail,
      );
    }
  });

  it('has an index only where the reason names a position', () => {
    const none = mediaTypeRefusal('texthtml');
    expect(none).toStrictEqual({
      reason: 'NO_SLASH',
      detail: "has no '/', and a media type is a type and a subtype",
    });
    expect(none !== undefined && 'index' in none).toBe(false);
    expect(none === undefined ? [] : Object.keys(none)).toEqual(['reason', 'detail']);
    expect(mediaTypeRefusal('text/*')).toStrictEqual({
      reason: 'MEDIA_RANGE',
      index: 5,
      detail: "is a media range, Accept's pattern over media types, and not a media type",
    });
    for (const text of texts(2, 4000)) {
      const answered = mediaTypeRefusal(text);
      if (answered === undefined) continue;
      expect('index' in answered, shown(text)).toBe(answered.reason !== 'NO_SLASH');
      if ('index' in answered) expect(typeof answered.index, shown(text)).toBe('number');
    }
  });

  it('counts an index in UTF-16 units, as the error does', () => {
    // The star follows a type of one character, which is two units.
    expect(mediaTypeRefusal('\u{1f600}/*')?.index).toBe(3);
    expect(mediaTypeRefusal(`text/${'y'.repeat(126)}\u{1f600}`)?.index).toBe(131);
  });

  it('answers frozen data', () => {
    for (const [text] of REFUSED) {
      expect(Object.isFrozen(mediaTypeRefusal(text)), shown(text)).toBe(true);
    }
  });

  it('throws a TypeError for what is no text, as parseMediaType does', () => {
    for (const value of [undefined, null, 42, {}, ['text/html'], new String('text/html')]) {
      expect(() => mediaTypeRefusal(value as string)).toThrow(TypeError);
      expect(() => parseMediaType(value as string)).toThrow(TypeError);
    }
  });
});

describe("a parser's refusal", () => {
  const PARSERS = [
    mediaTypeParser(),
    mediaTypeParser({ allowParameters: false }),
    mediaTypeParser({ types: ['text', 'image'] }),
    mediaTypeParser({ suffixes: ['json'] }),
    mediaTypeParser({ suffixes: ['xml', 'JSON'] }),
    mediaTypeParser({ allowParameters: false, types: ['Application'], suffixes: ['json'] }),
    mediaTypeParser({ types: ['a', 'x'], suffixes: ['b', 'html'] }),
  ];

  it('answers what parse throws, and nothing where it reads', () => {
    const constraints = new Set<string>();
    for (const text of texts(3, 3000)) {
      for (const parser of PARSERS) {
        const named = `${JSON.stringify(parser.options)} ${shown(text)}`;
        const answered = parser.refusal(text);
        expect(answered, named).toStrictEqual(thrownBy(() => parser.parse(text)));
        expect(answered === undefined, named).toBe(parser.isValid(text));
        expect(answered === undefined, named).toBe(parser.tryParse(text) !== undefined);
        if (answered !== undefined && 'constraint' in answered) {
          constraints.add(answered.constraint);
          // The media type is the one the text spells, and the option is the first it breaks.
          const spelled = tryParseMediaType(text);
          expect(spelled !== undefined && mediaTypesEqual(answered.mediaType, spelled), named).toBe(
            true,
          );
          expect(parser.violation(answered.mediaType), named).toBe(answered.constraint);
        }
      }
    }
    expect([...constraints].sort()).toEqual(['ALLOW_PARAMETERS', 'SUFFIXES', 'TYPES']);
  });

  it('is the refusal of the text alone where no option is set', () => {
    const any = mediaTypeParser();
    for (const text of texts(4, 4000)) {
      expect(any.refusal(text), shown(text)).toStrictEqual(mediaTypeRefusal(text));
    }
  });

  it('names the option and the media type read where the text is a media type', () => {
    const refused = mediaTypeParser({ types: ['image'] }).refusal('Text/HTML; Charset="UTF-8"');
    expect(refused !== undefined && 'constraint' in refused).toBe(true);
    if (refused === undefined || !('constraint' in refused)) return;
    expect(refused.constraint).toBe('TYPES');
    expect(mediaTypeText(refused.mediaType)).toBe('text/html;charset=utf-8');
    expect(Object.keys(refused)).toEqual(['constraint', 'mediaType']);
    expect(Object.isFrozen(refused)).toBe(true);
    expect(Object.isFrozen(refused.mediaType)).toBe(true);
  });

  it('names the first option broken, in the order parameters, type, suffix', () => {
    const parser = mediaTypeParser({ allowParameters: false, types: ['text'], suffixes: ['xml'] });
    const constraint = (text: string): unknown => {
      const refused = parser.refusal(text);
      return refused !== undefined && 'constraint' in refused ? refused.constraint : refused;
    };
    expect(constraint('image/png;a=b')).toBe('ALLOW_PARAMETERS');
    expect(constraint('image/png')).toBe('TYPES');
    expect(constraint('text/html')).toBe('SUFFIXES');
    expect(constraint('text/xml')).toBeUndefined();
  });

  it('refuses a text that is no media type as such, whatever the options', () => {
    const parser = mediaTypeParser({ allowParameters: false, types: ['image'] });
    expect(parser.refusal('text/html;a=')).toStrictEqual({
      reason: 'NO_VALUE',
      index: 12,
      detail: 'has the parameter "a" with no value',
    });
    expect(parser.refusal('texthtml')).toStrictEqual(mediaTypeRefusal('texthtml'));
  });

  it('answers frozen data', () => {
    for (const parser of PARSERS) {
      for (const text of [...REFUSED.map(([refused]) => refused), ...MEDIA_TYPES]) {
        const answered = parser.refusal(text);
        expect(answered === undefined || Object.isFrozen(answered), shown(text)).toBe(true);
      }
    }
  });

  it('needs no this, as each function of a parser', () => {
    const { refusal } = mediaTypeParser({ allowParameters: false });
    expect(refusal('text/html')).toBeUndefined();
    expect(refusal('text/html;a=b')).toMatchObject({ constraint: 'ALLOW_PARAMETERS' });
  });

  it('throws a TypeError for what is no text, as parse does', () => {
    const parser = mediaTypeParser({ types: ['text'] });
    for (const value of [undefined, null, 42, {}]) {
      expect(() => parser.refusal(value as string)).toThrow(TypeError);
      expect(() => parser.parse(value as string)).toThrow(TypeError);
    }
  });
});
