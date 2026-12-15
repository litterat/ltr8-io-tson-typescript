import { vi } from 'vitest';

import {
  checkUtf8,
  codePointIndex,
  codePointLength,
  decodeUtf8,
  isLongerThanCodePoints,
  isLongerThanUtf8Bytes,
  isShorterThanCodePoints,
  isShorterThanUtf8Bytes,
  isValidUtf8,
  loneSurrogateIndex,
  quote,
  utf16Index,
  utf16Length,
  utf8Index,
  utf8Length,
  utf8Refusal,
  Utf8SyntaxError,
  type Utf8Refusal,
} from '../../src/unicode-units/index.js';
import {
  codePointIndex as caseIndex,
  describeHubSuite,
  type Format,
  hasLoneSurrogate,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  type SyntaxRefusal,
} from './suite.js';

/**
 * ltr8-unicode-units' stated cases, each asked of every entry point of `src/unicode-units` that
 * answers the format: of a string, of its UTF-8 octets, or of octets, each whole and again as a
 * range of a larger text or a view of a larger array, the range's start added to every index
 * that counts the host's unit, and UTF-8 judged by every read: raising, checking, answering
 * whether and answering the refusal as data. Each case is asked on the host's decoder and on the
 * library's own scan.
 */

const HUB = 'ltr8-unicode-units';

const NONE: Format = { options: [], reasons: {}, constraints: [], writes: false };
const WHETHER = (option: string): Format => ({ ...NONE, options: [option], answersWhether: true });
const INDEX: Format = { ...NONE, options: ['index'], reasons: { OUT_OF_RANGE: false } };

const FORMATS: Readonly<Record<string, Format>> = {
  'code-points': NONE,
  'utf16-units': NONE,
  'utf8-octets': NONE,
  'code-points-more-than': WHETHER('max'),
  'code-points-fewer-than': WHETHER('min'),
  'utf8-octets-more-than': WHETHER('max'),
  'utf8-octets-fewer-than': WHETHER('min'),
  'first-lone-surrogate': NONE,
  'utf8-text': {
    ...NONE,
    reasons: { INVALID_START: true, INVALID_CONTINUATION: true, TRUNCATED: true },
  },
  'utf8-maximal-subpart': NONE,
  quotation: NONE,
  'utf16-index-of-code-point': INDEX,
  'code-point-index-of-utf16': INDEX,
  'octet-index-of-code-point': INDEX,
  'code-point-index-of-octet': INDEX,
};

/** Text before and after a range read, ASCII, so that no pair or sequence reaches across it. */
const BEFORE = 'x-';
const AFTER = '0-0';

/** What a format reads: a text alone, octets alone, or either. */
const READS: Readonly<Record<string, 'text' | 'octets' | 'both'>> = {
  'code-points': 'both',
  'utf16-units': 'octets',
  'utf8-octets': 'text',
  'code-points-more-than': 'both',
  'code-points-fewer-than': 'both',
  'utf8-octets-more-than': 'text',
  'utf8-octets-fewer-than': 'text',
  'first-lone-surrogate': 'text',
  'utf8-text': 'octets',
  'utf8-maximal-subpart': 'octets',
  quotation: 'both',
  'utf16-index-of-code-point': 'text',
  'code-point-index-of-utf16': 'text',
  'octet-index-of-code-point': 'octets',
  'code-point-index-of-octet': 'octets',
};

/**
 * One read of a case's subject: the whole text or array, `from` and `to` the subject within it,
 * and how the read is named in a difference.
 */
interface Read<T extends string | Uint8Array> {
  readonly name: string;
  readonly whole: T;
  readonly from: number;
  readonly to: number;
  /** Whether the read is of a range, so that it passes `from` and `to`. */
  readonly ranged: boolean;
}

function textReads(text: string): readonly Read<string>[] {
  const whole = BEFORE + text + AFTER;
  return [
    { name: 'of a string', whole: text, from: 0, to: text.length, ranged: false },
    {
      name: 'of a range of a string',
      whole,
      from: BEFORE.length,
      to: BEFORE.length + text.length,
      ranged: true,
    },
  ];
}

function octetReads(octets: Uint8Array): readonly Read<Uint8Array>[] {
  const before = new TextEncoder().encode(BEFORE);
  const whole = Uint8Array.from([...before, ...octets, ...new TextEncoder().encode(AFTER)]);
  const view = whole.subarray(before.length, before.length + octets.length);
  return [
    { name: 'of octets', whole: octets, from: 0, to: octets.length, ranged: false },
    { name: 'of a view of octets', whole: view, from: 0, to: view.length, ranged: false },
    {
      name: 'of a range of octets',
      whole,
      from: before.length,
      to: before.length + octets.length,
      ranged: true,
    },
  ];
}

/** The integer option a case of the format sets. */
function optionOf(c: HubCase, option: string): number {
  const value = c.options?.[option];
  if (typeof value !== 'number') throw new TypeError(`the case sets no integer ${option}`);
  return value;
}

/** The refusal a case states of an index read, from what the read threw. */
function outOfRange(thrown: unknown): SyntaxRefusal | undefined {
  return thrown instanceof RangeError ? { reason: 'OUT_OF_RANGE', index: undefined } : undefined;
}

/** A read of a string, the range passed where the read is of one. */
function ofText<V>(read: Read<string>, ask: (text: string, from?: number, to?: number) => V): V {
  return read.ranged ? ask(read.whole, read.from, read.to) : ask(read.whole);
}

/** A read of octets, the range passed where the read is of one. */
function ofOctets<V>(
  read: Read<Uint8Array>,
  ask: (octets: Uint8Array, from?: number, to?: number) => V,
): V {
  return read.ranged ? ask(read.whole, read.from, read.to) : ask(read.whole);
}

/**
 * A read whose last argument is a limit or an index, `(subject, last)` or, of a range,
 * `(subject, from, to, last)`.
 */
function withLast<T extends string | Uint8Array, V>(
  read: Read<T>,
  ask: (subject: T, ...args: number[]) => V,
  last: number,
): V {
  return read.ranged ? ask(read.whole, read.from, read.to, last) : ask(read.whole, last);
}

/** Holds a read that refuses nothing to the case's `accepted`. */
function answered(c: HubCase, name: string, ask: () => Json): string[] {
  return judgeRead<Json>(c, {
    raising: { [name]: ask },
    syntax: () => undefined,
    differs: jsonDiffers,
  });
}

function judgeText(c: HubCase, read: Read<string>): string[] {
  const at = (name: string): string => `${name} ${read.name}`;
  const plain = (name: string, ask: () => Json): string[] => answered(c, at(name), ask);
  switch (c.format) {
    case 'code-points':
      return plain('codePointLength', () => ofText(read, codePointLength));
    case 'utf8-octets':
      return plain('utf8Length', () => ofText(read, utf8Length));
    case 'code-points-more-than': {
      const max = optionOf(c, 'max');
      return plain('isLongerThanCodePoints', () => withLast(read, isLongerThanCodePoints, max));
    }
    case 'code-points-fewer-than': {
      const min = optionOf(c, 'min');
      return plain('isShorterThanCodePoints', () => withLast(read, isShorterThanCodePoints, min));
    }
    case 'utf8-octets-more-than': {
      const max = optionOf(c, 'max');
      return plain('isLongerThanUtf8Bytes', () => withLast(read, isLongerThanUtf8Bytes, max));
    }
    case 'utf8-octets-fewer-than': {
      const min = optionOf(c, 'min');
      return plain('isShorterThanUtf8Bytes', () => withLast(read, isShorterThanUtf8Bytes, min));
    }
    case 'first-lone-surrogate':
      // The index counts code points of the case's text: the read's is a UTF-16 index of the
      // whole, restated after the range's start.
      return plain('loneSurrogateIndex', (): Json => {
        const index = ofText(read, loneSurrogateIndex);
        if (index === -1) return {};
        const text = read.whole.slice(read.from, read.to);
        return { index: caseIndex(text, index - read.from) };
      });
    case 'quotation':
      return plain('quote', () => ofText(read, quote));
    case 'utf16-index-of-code-point': {
      const index = optionOf(c, 'index');
      return judgeRead<number>(c, {
        raising: {
          [at('utf16Index')]: () => withLast(read, utf16Index, index) - read.from,
        },
        syntax: outOfRange,
        differs: jsonDiffers,
      });
    }
    case 'code-point-index-of-utf16': {
      const index = optionOf(c, 'index') + read.from;
      return judgeRead<number>(c, {
        raising: {
          [at('codePointIndex')]: () => withLast(read, codePointIndex, index),
        },
        syntax: outOfRange,
        differs: jsonDiffers,
      });
    }
    default:
      return [`${c.format} reads no text, and the judge was asked one`];
  }
}

/** The refusal a case states of UTF-8, from a refusal of the read's octets. */
function stated(refusal: Utf8Refusal, read: Read<Uint8Array>): SyntaxRefusal {
  return { reason: refusal.reason, index: refusal.index - read.from };
}

function judgeOctets(c: HubCase, read: Read<Uint8Array>): string[] {
  const at = (name: string): string => `${name} ${read.name}`;
  const plain = (name: string, ask: () => Json): string[] => answered(c, at(name), ask);
  switch (c.format) {
    case 'code-points':
      return plain('codePointLength', () => ofOctets(read, codePointLength));
    case 'utf16-units':
      return plain('utf16Length', () => ofOctets(read, utf16Length));
    case 'code-points-more-than': {
      const max = optionOf(c, 'max');
      return plain('isLongerThanCodePoints', () => withLast(read, isLongerThanCodePoints, max));
    }
    case 'code-points-fewer-than': {
      const min = optionOf(c, 'min');
      return plain('isShorterThanCodePoints', () => withLast(read, isShorterThanCodePoints, min));
    }
    case 'quotation':
      return plain('quote', () => ofOctets(read, quote));
    case 'utf8-maximal-subpart':
      return plain('utf8Refusal', () => ofOctets(read, utf8Refusal)?.length ?? 0);
    case 'utf8-text': {
      const syntax = (thrown: unknown): SyntaxRefusal | undefined =>
        thrown instanceof Utf8SyntaxError ? stated(thrown, read) : undefined;
      return judgeRead<string, Utf8Refusal>(c, {
        raising: {
          [at('decodeUtf8')]: () => ofOctets(read, decodeUtf8),
          [at('checkUtf8')]: () => {
            ofOctets(read, checkUtf8);
            return ofOctets(read, decodeUtf8);
          },
        },
        boolean: { [at('isValidUtf8')]: () => ofOctets(read, isValidUtf8) },
        refusal: { [at('utf8Refusal')]: () => ofOctets(read, utf8Refusal) },
        refused: (refusal) => stated(refusal, read),
        syntax,
        differs: jsonDiffers,
      });
    }
    case 'octet-index-of-code-point': {
      const index = optionOf(c, 'index');
      return judgeRead<number>(c, {
        raising: {
          [at('utf8Index')]: () => withLast(read, utf8Index, index) - read.from,
        },
        syntax: outOfRange,
        differs: jsonDiffers,
      });
    }
    case 'code-point-index-of-octet': {
      const index = optionOf(c, 'index') + read.from;
      return judgeRead<number>(c, {
        raising: {
          [at('codePointIndex')]: () => withLast(read, codePointIndex, index),
        },
        syntax: outOfRange,
        differs: jsonDiffers,
      });
    }
    default:
      return [`${c.format} reads no octets, and the judge was asked them`];
  }
}

function judge(c: HubCase): readonly string[] {
  const reads = READS[c.format];
  if (reads === undefined) return [`no read answers ${c.format}`];
  const out: string[] = [];
  if (c.octets !== undefined) {
    if (reads === 'text') return [`${c.format} reads a text alone, and the case holds octets`];
    for (const read of octetReads(c.octets)) out.push(...judgeOctets(c, read));
    return out;
  }
  const input = c.input;
  if (input === undefined) return ['the case holds no input'];
  if (reads !== 'octets') {
    for (const read of textReads(input)) out.push(...judgeText(c, read));
  }
  if (reads !== 'text' && !hasLoneSurrogate(input)) {
    for (const read of octetReads(new TextEncoder().encode(input))) {
      out.push(...judgeOctets(c, read));
    }
  }
  return out;
}

/**
 * Each case asked twice: on this host, whose `TextDecoder` decodes, and again with none, so that
 * `decodeUtf8` reads by the library's own scan. The hub asks the suite of both paths of a port
 * that falls back.
 */
function judgeBothPaths(c: HubCase): readonly string[] {
  const out = [...judge(c)];
  vi.stubGlobal('TextDecoder', undefined);
  try {
    out.push(...judge(c).map((difference) => `with no TextDecoder: ${difference}`));
  } finally {
    vi.unstubAllGlobals();
  }
  return out;
}

describeHubSuite(HUB, FORMATS, judgeBothPaths);
