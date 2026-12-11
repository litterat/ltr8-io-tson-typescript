import {
  MediaTypeConstraintError,
  MediaTypeSyntaxError,
  mediaTypeText,
  type MediaTypeParser,
  type MediaTypeSyntaxReason,
} from '../../src/http/index.js';

/** The tables the tests of the media type share: what is refused and why, and what is read. */

const LONG = 'x'.repeat(128);

/** MATHEMATICAL BOLD CAPITAL A (U+1D400): one character, two UTF-16 units. */
const PAIR = '\ud835\udc00';

/**
 * A text that is no media type, with the reason and the index its refusal carries, in UTF-16
 * units, or `undefined` where it carries none.
 */
export const REFUSED: readonly (readonly [string, MediaTypeSyntaxReason, number | undefined])[] = [
  ['texthtml', 'NO_SLASH', undefined],
  ['', 'NO_SLASH', undefined],
  ['*/*', 'MEDIA_RANGE', 0],
  ['*/html', 'MEDIA_RANGE', 0],
  ['text/*', 'MEDIA_RANGE', 5],
  ['/html', 'TYPE_LENGTH', 0],
  [`${LONG}/html`, 'TYPE_LENGTH', 0],
  ['-text/html', 'TYPE_CHARACTER', 0],
  ['te xt/html', 'TYPE_CHARACTER', 2],
  ['t\u00e9xt/html', 'TYPE_CHARACTER', 1],
  ['text/', 'SUBTYPE_LENGTH', 5],
  ['text/;a=b', 'SUBTYPE_LENGTH', 5],
  [`text/${LONG}`, 'SUBTYPE_LENGTH', 5],
  // A name's length counts code points: 127 of them here, the last of two units.
  [`${'x'.repeat(126)}${PAIR}/html`, 'TYPE_CHARACTER', 126],
  [`text/${'y'.repeat(126)}${PAIR}`, 'SUBTYPE_CHARACTER', 131],
  [`${PAIR.repeat(127)}/html`, 'TYPE_CHARACTER', 0],
  [`text/${PAIR.repeat(127)}`, 'SUBTYPE_CHARACTER', 5],
  [`${'x'.repeat(127)}${PAIR}/html`, 'TYPE_LENGTH', 0],
  [`${PAIR.repeat(128)}/html`, 'TYPE_LENGTH', 0],
  [`text/${PAIR.repeat(128)}`, 'SUBTYPE_LENGTH', 5],
  ['text/.html', 'SUBTYPE_CHARACTER', 5],
  ['text/h\u00e9tml', 'SUBTYPE_CHARACTER', 6],
  ['text/a/b', 'SUBTYPE_CHARACTER', 6],
  ['text/html ', 'TRAILING_WHITESPACE', 9],
  ['text/html;a=b \t', 'TRAILING_WHITESPACE', 13],
  ['text/ht ml', 'SEPARATOR', 8],
  ['text/html;a=b x', 'SEPARATOR', 14],
  ['text/html;a="b"c', 'SEPARATOR', 15],
  ['text/html;charset', 'PARAMETER_NAME', 17],
  ['text/html;=x', 'PARAMETER_NAME', 10],
  ['text/html;a b=c', 'PARAMETER_NAME', 11],
  ['text/html;title="open', 'UNCLOSED_QUOTE', 16],
  ['text/html;a="x\\', 'QUOTED_PAIR', 14],
  ['text/html;a="\\\u00e9"', 'QUOTED_PAIR', 13],
  ['text/html;a="\u00e9"', 'QUOTED_CHARACTER', 13],
  ['text/html;a="\u0001"', 'QUOTED_CHARACTER', 13],
  ['text/html;charset=', 'NO_VALUE', 18],
  ['text/html;a=;b=c', 'NO_VALUE', 12],
  ['text/plain;a=1;A=2', 'DUPLICATE_PARAMETER', 15],
];

/** Texts that are media types, in spellings that are not the canonical one among them. */
export const ADMITTED: readonly string[] = [
  'text/html',
  'Text/HTML; Charset="UTF-8"',
  'application/ld+json',
  'application/json',
  'image/svg+xml',
  'multipart/form-data;boundary=AbC',
  'text/plain;a=1;b=2',
  'text/plain;title="a b\\"c"',
  'text/html; ',
  'text/html;;a=b',
  `x/${'y'.repeat(127)}`,
];

/** Media types that the options of a parser tell apart. */
export const MEDIA_TYPES: readonly string[] = [
  'text/html',
  'text/html;charset=utf-8',
  'image/svg+xml',
  'application/json',
  'application/ld+json',
  'Application/LD+JSON',
  'application/jsonx',
  'application/xjson',
  'application/a+json+xml',
  'application/json+xml;q=1',
  'text/json',
];

/**
 * The tables' texts and 600 made from them by changing, adding or removing one to three
 * characters, the same on every run: most are refused, each in its own way.
 */
export function texts(): readonly string[] {
  const seeds = [
    ...MEDIA_TYPES,
    ...ADMITTED,
    ...REFUSED.map(([text]) => text),
    'a/b;x=1;y=2;z=3;X=4',
    'Application/LD+YAML',
    'text/plain; A=b',
  ];
  const out = [...seeds];
  let state = 1268;
  const next = (bound: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    return (state >>> 8) % bound;
  };
  const alphabet = 'aZ09/;= \t"\\*+-.!#\u00e9\u0001xjsontml';
  for (let i = 0; i < 600; i++) {
    let text = seeds[next(seeds.length)] ?? '';
    for (let n = 1 + next(3); n > 0; n--) {
      const c = alphabet.charAt(next(alphabet.length));
      const at = text.length === 0 ? 0 : next(text.length);
      const how = next(3);
      if (how === 0) {
        text = text.slice(0, at) + c + text.slice(at);
      } else if (how === 1) {
        text = text.slice(0, at) + c + text.slice(at + 1);
      } else {
        text = text.slice(0, at) + text.slice(at + 1);
      }
    }
    out.push(text);
  }
  return out;
}

/**
 * What a parse came to, as one line: the canonical text of the media type read, or the codes of
 * the refusal.
 */
export function outcome(parser: Pick<MediaTypeParser, 'parse'>, text: string): string {
  try {
    return `read ${mediaTypeText(parser.parse(text))}`;
  } catch (e) {
    if (e instanceof MediaTypeSyntaxError) {
      return `syntax ${e.reason} ${String(e.index)}`;
    }
    if (e instanceof MediaTypeConstraintError) {
      return `constraint ${e.constraint} ${mediaTypeText(e.mediaType)}`;
    }
    throw e;
  }
}
