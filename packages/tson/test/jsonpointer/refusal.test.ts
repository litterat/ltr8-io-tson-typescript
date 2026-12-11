import { describe, expect, it } from 'vitest';
import {
  isValidJsonPointer,
  isValidJsonPointerFragment,
  type JsonPointer,
  jsonPointerFragmentRefusal,
  jsonPointerRefusal,
  JsonPointerSyntaxError,
  type JsonPointerSyntaxRefusal,
  parseJsonPointer,
  parseJsonPointerFragment,
  tryParseJsonPointer,
  tryParseJsonPointerFragment,
} from '../../src/jsonpointer/index.js';
import { ascii, generator, NOT_TEXTS, utf8 } from './support.js';

/**
 * A refusal answered as data is the refusal thrown: the same reason and the same index, in the
 * unit of the text given, and nothing of a text that is read.
 */

const CASES = 10_000;

/** The reads of one form, and the function that answers its refusal. */
interface Form {
  readonly parse: (text: string | Uint8Array) => JsonPointer;
  readonly tryParse: (text: string | Uint8Array) => JsonPointer | undefined;
  readonly isValid: (text: string | Uint8Array) => boolean;
  readonly refusal: (text: string | Uint8Array) => JsonPointerSyntaxRefusal | undefined;
}

const TEXT: Form = {
  parse: parseJsonPointer,
  tryParse: tryParseJsonPointer,
  isValid: isValidJsonPointer,
  refusal: jsonPointerRefusal,
};

const FRAGMENT: Form = {
  parse: parseJsonPointerFragment,
  tryParse: tryParseJsonPointerFragment,
  isValid: isValidJsonPointerFragment,
  refusal: jsonPointerFragmentRefusal,
};

/** What a raising read threw, as the data a refusal function answers, or `undefined` if it read. */
function thrownBy(read: () => unknown): JsonPointerSyntaxRefusal | undefined {
  try {
    read();
  } catch (e) {
    if (e instanceof JsonPointerSyntaxError) {
      return { reason: e.reason, index: e.index };
    }
    throw e;
  }
  return undefined;
}

/** A text as a failure names it: each unit of a string, or each octet. */
function shown(text: string | Uint8Array): string {
  return typeof text === 'string'
    ? JSON.stringify(text)
    : `octets ${Array.from(text, (octet) => octet.toString(16).padStart(2, '0')).join(' ')}`;
}

/** What a pointer's text is made of, with what it refuses: a lone surrogate of each half. */
const TEXT_POOL: readonly string[] = [
  ...Array.from('////~~~00112a#% '),
  'é',
  '€',
  '\u{1f600}',
  '\ud800',
  '\udc00',
];

/** What a fragment is made of, with what it refuses: `%7E` is a tilde and `%2F` a slash. */
const FRAGMENT_POOL: readonly string[] = [
  ...Array.from('///~~01a%%%%2F7EeCc39A8Bbf0g#^ '),
  '%7E',
  '%2F',
  '%C3%A9',
  '%F0%9F%98%80',
  '%ED%A0%80',
  '%C0%AF',
  'é',
  '\ud800',
];

/** Octets of every part of a UTF-8 sequence, well formed or not, among a pointer's own. */
const OCTET_POOL: readonly number[] = [
  0x2f, 0x2f, 0x2f, 0x7e, 0x7e, 0x30, 0x31, 0x32, 0x61, 0x25, 0x00, 0x7f, 0x80, 0x8f, 0x90, 0x9f,
  0xa0, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xe1, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf4, 0xf5, 0xff,
];

/** Strings near a form's own, most of them beginning as a pointer does. */
function strings(seed: number, pool: readonly string[]): string[] {
  const next = generator(seed);
  const out: string[] = [];
  for (let i = 0; i < CASES; i++) {
    let text = next(4) === 0 ? '' : '/';
    for (let length = next(10); length > 0; length--) {
      text += pool[next(pool.length)] ?? '';
    }
    out.push(text);
  }
  return out;
}

/** Octets near a pointer's UTF-8: half of them drawn an octet at a time, the rest a string's. */
function octets(seed: number): Uint8Array[] {
  const next = generator(seed);
  const pool = TEXT_POOL.filter((part) => part !== '\ud800' && part !== '\udc00');
  return strings(seed + 1, pool).map((text) =>
    next(2) === 0
      ? utf8(text)
      : Uint8Array.from({ length: next(10) }, () => OCTET_POOL[next(OCTET_POOL.length)] ?? 0),
  );
}

/** Octets near a fragment's ASCII: a string's units, each cut to an octet, so some are beyond it. */
function fragmentOctets(seed: number): Uint8Array[] {
  const next = generator(seed);
  return strings(seed + 1, FRAGMENT_POOL).map((text) => {
    const out = ascii(text);
    if (out.length > 0 && next(4) === 0) {
      out[next(out.length)] = OCTET_POOL[next(OCTET_POOL.length)] ?? 0;
    }
    return out;
  });
}

/** Holds a form's refusal function to its three reads over `texts`, and counts each outcome. */
function held(form: Form, texts: readonly (string | Uint8Array)[]): Record<string, number> {
  const seen: Record<string, number> = {};
  for (const text of texts) {
    const answered = form.refusal(text);
    expect(answered, shown(text)).toEqual(thrownBy(() => form.parse(text)));
    expect(answered === undefined, shown(text)).toBe(form.isValid(text));
    expect(answered === undefined, shown(text)).toBe(form.tryParse(text) !== undefined);
    const outcome = answered?.reason ?? 'read';
    seen[outcome] = (seen[outcome] ?? 0) + 1;
  }
  return seen;
}

describe('jsonPointerRefusal', () => {
  it('answers what parseJsonPointer throws of a string, and nothing where it reads', () => {
    const seen = held(TEXT, strings(1, TEXT_POOL));
    // The texts drawn reach every outcome of the form.
    expect(Object.keys(seen).sort()).toEqual(['ENCODING', 'ESCAPE', 'START', 'read']);
  });

  it('answers what parseJsonPointer throws of octets, and nothing where it reads', () => {
    const seen = held(TEXT, octets(2));
    expect(Object.keys(seen).sort()).toEqual(['ENCODING', 'ESCAPE', 'START', 'read']);
  });

  it('counts the units of a string and the octets of an array', () => {
    expect(jsonPointerRefusal('/\u{1f600}~')).toEqual({ reason: 'ESCAPE', index: 3 });
    expect(jsonPointerRefusal(utf8('/\u{1f600}~'))).toEqual({ reason: 'ESCAPE', index: 5 });
  });
});

describe('jsonPointerFragmentRefusal', () => {
  const ALL = ['CHARACTER', 'ENCODING', 'ESCAPE', 'PERCENT', 'START', 'read'];

  it('answers what parseJsonPointerFragment throws of a string, and nothing where it reads', () => {
    const seen = held(FRAGMENT, strings(3, FRAGMENT_POOL));
    expect(Object.keys(seen).sort()).toEqual(ALL);
  });

  it('answers what parseJsonPointerFragment throws of octets, and nothing where it reads', () => {
    const seen = held(FRAGMENT, fragmentOctets(4));
    expect(Object.keys(seen).sort()).toEqual(ALL);
  });

  it('answers the index of the character an octet is written in', () => {
    expect(jsonPointerFragmentRefusal('/a%7E2')).toEqual({ reason: 'ESCAPE', index: 2 });
    expect(jsonPointerFragmentRefusal(ascii('/a%7E2'))).toEqual({ reason: 'ESCAPE', index: 2 });
    expect(jsonPointerFragmentRefusal('/%C3%A9%ED%A0%80')).toEqual({
      reason: 'ENCODING',
      index: 7,
    });
  });
});

describe('a refusal answered as data', () => {
  /** A text of each reason, in the form that refuses it so. */
  const REFUSED: readonly (readonly [Form, string, JsonPointerSyntaxRefusal])[] = [
    [TEXT, 'a', { reason: 'START', index: 0 }],
    [TEXT, '/a~', { reason: 'ESCAPE', index: 2 }],
    [TEXT, '/a\ud800', { reason: 'ENCODING', index: 2 }],
    [FRAGMENT, '/a b', { reason: 'CHARACTER', index: 2 }],
    [FRAGMENT, '/a%2', { reason: 'PERCENT', index: 2 }],
    [FRAGMENT, '/a%FF', { reason: 'ENCODING', index: 2 }],
    [FRAGMENT, 'a', { reason: 'START', index: 0 }],
    [FRAGMENT, '/a%7E', { reason: 'ESCAPE', index: 2 }],
  ];

  it('has an index, whatever the reason', () => {
    for (const [form, text, expected] of REFUSED) {
      const answered = form.refusal(text);
      expect(answered, text).toEqual(expected);
      expect(answered !== undefined && Object.hasOwn(answered, 'index'), text).toBe(true);
    }
  });

  it('is frozen, of a string and of octets', () => {
    for (const [form, text] of REFUSED) {
      expect(Object.isFrozen(form.refusal(text)), text).toBe(true);
      // A lone surrogate has no UTF-8.
      if (!text.includes('\ud800')) {
        expect(Object.isFrozen(form.refusal(utf8(text))), text).toBe(true);
      }
    }
  });

  it('is nothing of a text that is read', () => {
    for (const text of ['', '/', '/a~0b/~1', '/\u{1f600}']) {
      expect(jsonPointerRefusal(text), text).toBeUndefined();
      expect(jsonPointerRefusal(utf8(text)), text).toBeUndefined();
    }
    for (const text of ['', '/', '/a%7E0b/~1', '/%F0%9F%98%80']) {
      expect(jsonPointerFragmentRefusal(text), text).toBeUndefined();
      expect(jsonPointerFragmentRefusal(ascii(text)), text).toBeUndefined();
    }
  });

  it('throws a TypeError for what is no text, as the raising reads do', () => {
    for (const value of NOT_TEXTS) {
      const text = value as string;
      expect(() => jsonPointerRefusal(text)).toThrow(TypeError);
      expect(() => parseJsonPointer(text)).toThrow(TypeError);
      expect(() => jsonPointerFragmentRefusal(text)).toThrow(TypeError);
      expect(() => parseJsonPointerFragment(text)).toThrow(TypeError);
    }
  });
});
