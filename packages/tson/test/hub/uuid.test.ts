import { describe, expect, it } from 'vitest';

import {
  compareUuids,
  isValidUuid,
  parseUuid,
  tryParseUuid,
  UuidConstraintError,
  uuidEpochMilliseconds,
  uuidFromBytes,
  uuidOptionViolations,
  uuidParser,
  uuidRefusal,
  UuidSyntaxError,
  uuidTimestamp,
  uuidTimestampField,
  uuidToBytes,
  uuidVariant,
  uuidVersion,
  type Uuid,
  type UuidParser,
  type UuidParserOptions,
  type UuidRefusal,
  type UuidVariant,
} from '../../src/uuid/index.js';
import {
  base16,
  codePointIndex,
  describeHubSuite,
  describeThrown,
  type Format,
  hasLoneSurrogate,
  hubCases,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  namesConstraint,
  octetsOf,
  outcomeOf,
  type Question,
  utf8Index,
} from './suite.js';

/**
 * ltr8-uuid's stated cases, each asked of every entry point of `src/uuid`: the three reads and
 * the three of a parser, and the refusal answered as data by each, of the text as a string and
 * as its octets, the two judges of a parser's options, a parser's judgement of a value, every function over the value read, and
 * the conversion from the 16 octets, which is this library's writer: a `Uuid` is its text.
 */

const HUB = 'ltr8-uuid';

const FORMAT: Format = {
  options: ['variants', 'versions'],
  reasons: { DIGIT: true, SEPARATOR: true, LENGTH: true },
  constraints: ['variants', 'versions'],
  writes: true,
};

/** Octets before and after those read, so that a view is seen to be read as its own text. */
const BEFORE = [0x78, 0x79];
const AFTER = [0x30, 0x2d, 0x30];

/** Every UUID the suite accepts, for the order, which no single case states. */
const accepted: Uuid[] = [];

/** The members of an option that is an array, or `undefined` where the case does not set it. */
function membersOf(c: HubCase, option: string): readonly Json[] | undefined {
  const value = c.options?.[option];
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || !Array.isArray(value)) {
    throw new TypeError(`the option ${option} is no array`);
  }
  return value as readonly Json[];
}

function optionsOf(c: HubCase): UuidParserOptions {
  const variants = membersOf(c, 'variants')?.map((name) => {
    if (typeof name !== 'string') throw new TypeError('the option variants holds no name');
    // A name that is no variant is the library's to refuse, so none is judged here.
    return name as UuidVariant;
  });
  const versions = membersOf(c, 'versions')?.map((version) => {
    if (typeof version !== 'number') throw new TypeError('the option versions holds no integer');
    return version;
  });
  return {
    ...(variants === undefined ? {} : { variants }),
    ...(versions === undefined ? {} : { versions }),
  };
}

/** `octets` as a view of a larger array, the octets about it such as would continue the form. */
function within(octets: Uint8Array): Uint8Array {
  const buffer = Uint8Array.from([...BEFORE, ...octets, ...AFTER]);
  return buffer.subarray(BEFORE.length, BEFORE.length + octets.length);
}

/**
 * The value read as the README's table of members states it, each from the library's own
 * answer: the 16 octets, and the time exactly as its count of nanoseconds since 1970.
 */
function valueOf(uuid: Uuid): Json {
  const version = uuidVersion(uuid);
  const field = uuidTimestampField(uuid);
  const millis = uuidEpochMilliseconds(uuid);
  const time = uuidTimestamp(uuid);
  return {
    octets: base16(uuidToBytes(uuid)),
    variant: uuidVariant(uuid),
    ...(version === undefined ? {} : { version }),
    ...(field === undefined ? {} : { timestamp: field.toString() }),
    ...(millis === undefined ? {} : { unix_millis: millis }),
    ...(time === undefined ? {} : { instant: time.epochNanoseconds.toString() }),
  };
}

/** The 16 octets a value of a case states, as its `octets`. */
function octetsOfValue(value: Json): Uint8Array {
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('the value is no object');
  }
  const { octets } = value as Readonly<Record<string, Json>>;
  if (typeof octets !== 'string') {
    throw new TypeError('the value holds no octets');
  }
  return octetsOf(octets);
}

/**
 * The constraint the library names, as the case names it where the library's name is the
 * case's in the library's casing, and as the library names it where it is not.
 */
function stated(c: HubCase, named: string): string {
  const expected = c.refused?.constraint;
  return expected !== undefined && namesConstraint(named, expected) ? expected : named;
}

/**
 * The entry points that read `text`, a string or octets, each under the name `of` ends. The
 * library's own reads are asked only where the case sets no option: they are the parser with
 * none set.
 */
function question(
  c: HubCase,
  text: string | Uint8Array,
  of: string,
  parser: UuidParser,
  plain: boolean,
): Question<Uuid, UuidRefusal> {
  return {
    raising: {
      ...(plain ? { [`parseUuid(${of})`]: () => parseUuid(text) } : {}),
      [`parser.parse(${of})`]: () => parser.parse(text),
    },
    optional: {
      ...(plain ? { [`tryParseUuid(${of})`]: () => tryParseUuid(text) } : {}),
      [`parser.tryParse(${of})`]: () => parser.tryParse(text),
    },
    boolean: {
      ...(plain ? { [`isValidUuid(${of})`]: () => isValidUuid(text) } : {}),
      [`parser.isValid(${of})`]: () => parser.isValid(text),
    },
    // The library's index counts UTF-16 units of a string, and octets of octets, which is what
    // a case read as octets states.
    syntax: (thrown) =>
      thrown instanceof UuidSyntaxError
        ? {
            reason: thrown.reason,
            index: typeof text === 'string' ? codePointIndex(text, thrown.index) : thrown.index,
          }
        : undefined,
    // The library names the option that refused, in upper case.
    constraint: (thrown) =>
      thrown instanceof UuidConstraintError ? stated(c, thrown.constraint) : undefined,
    differs: (value, expected) => jsonDiffers(valueOf(value), expected),
    // A `Uuid` is its lower-case text, so the value read is what is written.
    write: (value) => value,
    refusal: {
      ...(plain ? { [`uuidRefusal(${of})`]: () => uuidRefusal(text) } : {}),
      [`parser.refusal(${of})`]: () => parser.refusal(text),
    },
    // The data counts as the error does: UTF-16 units of a string, octets of octets.
    refused: (answer) =>
      'constraint' in answer
        ? { constraint: stated(c, answer.constraint) }
        : {
            reason: answer.reason,
            index: typeof text === 'string' ? codePointIndex(text, answer.index) : answer.index,
          },
  };
}

function judge(c: HubCase): string[] {
  const options = optionsOf(c);
  const violations = uuidOptionViolations(options);

  if (c.refused?.options === true) {
    const out: string[] = [];
    if (violations.length === 0) {
      out.push('uuidOptionViolations found none, expected a refusal of the options');
    }
    const built = outcomeOf(() => uuidParser(options));
    if ('value' in built) {
      out.push('uuidParser built a parser, expected a refusal of the options');
    } else if (!(built.thrown instanceof RangeError)) {
      out.push(`uuidParser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
    return out;
  }

  const out: string[] = [];
  if (violations.length > 0) {
    out.push('uuidOptionViolations found one, and the case builds a parser');
  }
  const parser = uuidParser(options);

  // A value to write is its 16 octets, and the library's writer of them is the conversion from
  // the octets, whose answer is the text.
  if (c.value !== undefined) {
    const value = c.value;
    return [...out, ...judgeWrite(c, () => uuidFromBytes(octetsOfValue(value)))];
  }

  const plain = c.options === undefined;
  const text = c.input;
  if (text !== undefined) {
    out.push(...judgeRead(c, question(c, text, 'text', parser, plain)));
    // The same text as its UTF-8 octets, where it has any: the index then counts octets.
    if (!hasLoneSurrogate(text)) {
      const index = c.refused?.index;
      const overOctets: HubCase =
        c.refused === undefined || index === undefined
          ? c
          : { ...c, refused: { ...c.refused, index: utf8Index(text, index) } };
      const octets = within(new TextEncoder().encode(text));
      out.push(...judgeRead(overOctets, question(c, octets, 'UTF-8', parser, plain)));
    }
  } else if (c.octets !== undefined) {
    out.push(...judgeRead(c, question(c, within(c.octets), 'octets', parser, plain)));
  } else {
    return [...out, 'the case holds no input, no octets and no value'];
  }

  if (c.accepted !== undefined) {
    // What the case states, so that a wrong read is not also what the next checks are held to.
    const octets = octetsOfValue(c.accepted);
    const uuid = uuidFromBytes(octets);
    accepted.push(uuid);
    if (uuid !== c.written) {
      out.push(`uuidFromBytes read ${uuid} from ${base16(octets)}, expected ${String(c.written)}`);
    }
    if (base16(uuidToBytes(uuid)) !== base16(octets)) {
      out.push(`uuidToBytes wrote ${base16(uuidToBytes(uuid))}, expected ${base16(octets)}`);
    }
    const broken = parser.violation(uuid);
    if (broken !== undefined) {
      out.push(`parser.violation answered ${broken}, expected none`);
    }
  } else if (c.refused?.constraint !== undefined) {
    // The text is of the form, so it is read with no option, and the parser judges the value.
    const uuid = parseUuid(text ?? c.octets ?? '');
    const named = parser.violation(uuid);
    const broken = named === undefined ? undefined : stated(c, named);
    if (broken !== c.refused.constraint) {
      out.push(`parser.violation answered ${String(broken)}, expected ${c.refused.constraint}`);
    }
  }
  return out;
}

describeHubSuite(HUB, { uuid: FORMAT }, judge);

/**
 * The README's order: by the 16 octets as unsigned numbers, the first most significant, which is
 * the order of the lower-case text. It follows the suite's tests, which gather the values.
 */
describe(`${HUB}'s order`, () => {
  it.skipIf('missing' in hubCases(HUB))('is that of the octets, over every UUID accepted', () => {
    expect(accepted.length, "the suite's tests ran first and gathered values").toBeGreaterThan(0);
    const number = (uuid: Uuid): bigint => BigInt(`0x${base16(uuidToBytes(uuid))}`);
    const byOctets = [...accepted].sort((a, b) => {
      const [x, y] = [number(a), number(b)];
      return x < y ? -1 : x > y ? 1 : 0;
    });
    expect([...accepted].sort(compareUuids)).toEqual(byOctets);
    expect([...accepted].sort()).toEqual(byOctets);
    const wrong: string[] = [];
    for (let i = 1; i < byOctets.length; i++) {
      const [a, b] = [byOctets[i - 1], byOctets[i]];
      if (a === undefined || b === undefined) continue;
      const expected = number(a) < number(b) ? -1 : 0;
      if (
        Math.sign(compareUuids(a, b)) !== expected ||
        Math.sign(compareUuids(b, a)) !== -expected
      ) {
        wrong.push(`${a} and ${b}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
