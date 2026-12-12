import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  type ComplexForm,
  type Decimal,
  floatText,
  hexFloatFormToNumber,
  JSON_NUMBER_GRAMMAR,
  NumberConstraintError,
  type NumberConstraintOptions,
  type NumberForm,
  type NumberGrammar,
  numberFormToBigInt,
  numberFormToDecimal,
  numberGrammar,
  numberOptionViolations,
  type NumberParser,
  numberParser,
  type NumberRefusal,
  type NumberSign,
  NumberSyntaxError,
  type NumberSyntaxRefusal,
  type RationalForm,
} from '../../src/number/index.js';
import {
  type CaseRefusal,
  codePointIndex,
  describeHubSuite,
  describeThrown,
  type Format,
  hubCases,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  outcomeOf,
  type SyntaxRefusal,
} from './suite.js';

/**
 * ltr8-number's stated cases, each asked of every entry point of `src/number` that answers its
 * format: a grammar's three reads of each form, of a hex float's value and of a binary32, and its
 * two scans; a parser's two reads of each target with `violation` beside them; the refusal
 * answered as data beside each raising read; the writer of a binary64; and the two judges of a
 * parser's options. A case with no options is asked of the grammar of JSON and a parser of it
 * too, the reads the port has with no option given.
 */

const HUB = 'ltr8-number';

const SWITCHES = [
  'allow_plus_sign',
  'allow_leading_point',
  'allow_separators',
  'allow_radix_prefixes',
  'allow_special_values',
] as const;
const BOUNDS = ['min', 'exclusive_min', 'max', 'exclusive_max', 'multiple_of'] as const;
const SYNTAX = { CHARACTER: true, END: true };
const TYPED = { ...SYNTAX, DECIMAL: true, SPECIAL_VALUE: true, RANGE: true };

const FORM: Format = { options: SWITCHES, reasons: SYNTAX, constraints: [], writes: false };

function typed(integral: boolean): Format {
  return {
    options: [...SWITCHES, ...BOUNDS, ...(integral ? ['allow_integral_decimals'] : [])],
    reasons: TYPED,
    constraints: BOUNDS,
    writes: false,
  };
}

const FORMATS: Readonly<Record<string, Format>> = {
  number: FORM,
  scan: FORM,
  rational: FORM,
  complex: FORM,
  'hex-float': FORM,
  binary32: FORM,
  int64: typed(true),
  integer: typed(true),
  binary64: typed(false),
  decimal: typed(false),
  'binary64-text': { options: [], reasons: {}, constraints: [], writes: false },
};

/**
 * Whether the hub's `docs/differences.md` lists this port as rounding a binary32 twice, which
 * its README's Allowed differences then holds it to on a `binary32` case that accepts a text.
 */
const ROUNDS_BINARY32_TWICE = ((): boolean => {
  const where = hubCases(HUB);
  if ('missing' in where) return false;
  const path = join(where.directory, '..', '..', 'docs', 'differences.md');
  return (
    existsSync(path) &&
    readFileSync(path, 'utf8').includes('**The TypeScript port rounds a binary32 twice.**')
  );
})();

/** Text before a scan's start, none of it a character a number continues with at its end. */
const BEFORE = 'x9.';

function on(c: HubCase, option: string): boolean {
  return c.options?.[option] === true;
}

function grammarOf(c: HubCase): NumberGrammar {
  return numberGrammar({
    allowPlusSign: on(c, 'allow_plus_sign'),
    allowLeadingPoint: on(c, 'allow_leading_point'),
    allowSeparators: on(c, 'allow_separators'),
    allowRadixPrefixes: on(c, 'allow_radix_prefixes'),
    allowSpecialValues: on(c, 'allow_special_values'),
  });
}

/** A bound as a case states one: a decimal string of RFC 8259's form. */
const BOUND = numberParser({ grammar: JSON_NUMBER_GRAMMAR });

function boundsOf(c: HubCase): NumberConstraintOptions {
  const read = (option: string): Decimal | undefined => {
    const value = c.options?.[option];
    if (value === undefined) return undefined;
    if (typeof value !== 'string') throw new TypeError(`the option ${option} is no string`);
    return BOUND.parseDecimal(value);
  };
  const min = read('min');
  const exclusiveMin = read('exclusive_min');
  const max = read('max');
  const exclusiveMax = read('exclusive_max');
  const multipleOf = read('multiple_of');
  return {
    ...(min === undefined ? {} : { min }),
    ...(exclusiveMin === undefined ? {} : { exclusiveMin }),
    ...(max === undefined ? {} : { max }),
    ...(exclusiveMax === undefined ? {} : { exclusiveMax }),
    ...(multipleOf === undefined ? {} : { multipleOf }),
  };
}

// ── what the library answers, as a case states it ───────────────────────────────────────────

function signText(sign: NumberSign): string {
  return sign === 'PLUS' ? '+' : '-';
}

function formJson(form: NumberForm): Json {
  const sign = form.sign === undefined ? {} : { sign: signText(form.sign) };
  switch (form.kind) {
    case 'INTEGER':
      return {
        ...sign,
        kind: 'integer',
        digits: form.digits,
        value: numberFormToBigInt(form).toString(),
      };
    case 'BASED_INTEGER':
      return {
        ...sign,
        kind: 'based-integer',
        radix: form.radix === 'HEX' ? 16 : form.radix === 'OCTAL' ? 8 : 2,
        digits: form.digits,
        value: numberFormToBigInt(form).toString(),
      };
    case 'FLOAT': {
      const value = numberFormToDecimal(form);
      return {
        ...sign,
        kind: 'float',
        ...(form.integerPart === undefined ? {} : { integer: form.integerPart }),
        ...(form.fractionDigits === undefined ? {} : { fraction: form.fractionDigits }),
        ...(form.exponent === undefined ? {} : { exponent: form.exponent.digits }),
        ...(form.exponent?.sign === undefined
          ? {}
          : { exponent_sign: signText(form.exponent.sign) }),
        unscaled: value.unscaled.toString(),
        scale: 0 - value.exponent,
      };
    }
    case 'SPECIAL_VALUE':
      return {
        ...sign,
        kind: 'special-value',
        special: form.special === 'NAN' ? 'nan' : 'infinity',
      };
  }
}

function rationalJson(form: RationalForm): Json {
  return {
    ...(form.sign === undefined ? {} : { sign: signText(form.sign) }),
    numerator: form.numerator,
    denominator: form.denominator,
  };
}

function complexJson(form: ComplexForm): Json {
  return {
    ...(form.realSign === undefined ? {} : { real_sign: signText(form.realSign) }),
    ...(form.realMagnitude === undefined ? {} : { real: form.realMagnitude }),
    ...(form.imaginarySign === undefined ? {} : { imaginary_sign: signText(form.imaginarySign) }),
    imaginary: form.imaginaryMagnitude,
  };
}

/**
 * The bits a case states for `value`. A NaN is the one the hub states: a `number` that is NaN
 * has no bits a program can tell apart, and the encoding a buffer is given for one is the
 * host's to choose.
 */
function bitsOf(value: number): string {
  if (Number.isNaN(value)) {
    return '7ff8000000000000';
  }
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
}

function numberOfBits(bits: string): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt(`0x${bits}`));
  return view.getFloat64(0);
}

function decimalJson(value: Decimal): Json {
  return { exponent: String(value.exponent), unscaled: value.unscaled.toString() };
}

/** The bits a case states for a binary32 held in `value`, NaN as the one the hub states. */
function bits32Of(value: number): string {
  if (Number.isNaN(value)) {
    return '7fc00000';
  }
  // Writing the bits rounds, so a value that is no binary32 is told as one before it is written.
  if (!Object.is(value, Math.fround(value))) {
    return `no binary32, ${String(value)}`;
  }
  const view = new DataView(new ArrayBuffer(4));
  view.setFloat32(0, value);
  return view.getUint32(0).toString(16).padStart(8, '0');
}

/**
 * A reason and an index of the library as a case states them, the index counted from `offset`.
 * An index outside the text is a fault and is thrown as one, never read as a refusal that names
 * none.
 */
function stated(text: string, offset: number, refusal: NumberSyntaxRefusal): SyntaxRefusal {
  const index = refusal.index - offset;
  if (!Number.isInteger(index) || index < 0 || index > text.length) {
    throw new RangeError(
      `${refusal.reason} at ${String(refusal.index)} is outside the text "${text}"`,
    );
  }
  return { reason: refusal.reason, index: codePointIndex(text, index) };
}

/** The library's syntax refusal in what was thrown, its index counted from `offset`. */
function syntaxOf(text: string, offset = 0): (thrown: unknown) => SyntaxRefusal | undefined {
  return (thrown) =>
    thrown instanceof NumberSyntaxError ? stated(text, offset, thrown) : undefined;
}

function constraintOf(thrown: unknown): string | undefined {
  return thrown instanceof NumberConstraintError ? thrown.constraint.toLowerCase() : undefined;
}

/** A refusal the library answered as data, its index counted from `offset`. */
function refusedOf(text: string, offset = 0): (answer: NumberRefusal) => CaseRefusal {
  return (answer) =>
    'constraint' in answer
      ? { constraint: answer.constraint.toLowerCase() }
      : stated(text, offset, answer);
}

// ── the forms a grammar reads ───────────────────────────────────────────────────────────────

/** The four entry points of one read of a grammar. */
interface Reads<F> {
  readonly parse: (text: string) => F;
  readonly tryParse: (text: string) => F | undefined;
  readonly is: (text: string) => boolean;
  readonly refusal: (text: string) => NumberSyntaxRefusal | undefined;
}

/**
 * The three reads of one form and its refusal as data, of the case's grammar and, with no
 * option, of JSON's too. `name` is the form's in the names of its entry points, `''` for
 * `number`.
 */
function judgeForm<F>(
  c: HubCase,
  text: string,
  name: string,
  reads: (grammar: NumberGrammar) => Reads<F>,
  differs: (form: F, accepted: Json) => string | undefined,
): string[] {
  const grammars: [string, Reads<F>][] = [['grammar', reads(grammarOf(c))]];
  if (c.options === undefined) grammars.push(['JSON_NUMBER_GRAMMAR', reads(JSON_NUMBER_GRAMMAR)]);
  const refusal =
    name === '' ? 'refusal' : `${name.charAt(0).toLowerCase()}${name.slice(1)}Refusal`;
  const each = <T>(entry: string, ask: (made: Reads<F>) => () => T): Record<string, () => T> =>
    Object.fromEntries(grammars.map(([of, made]) => [`${of}.${entry}`, ask(made)]));
  return judgeRead<F, NumberSyntaxRefusal>(c, {
    raising: each(`parse${name}`, (made) => () => made.parse(text)),
    optional: each(`tryParse${name}`, (made) => () => made.tryParse(text)),
    boolean: each(`is${name === '' ? 'Valid' : name}`, (made) => () => made.is(text)),
    syntax: syntaxOf(text),
    differs,
    refusal: each(refusal, (made) => () => made.refusal(text)),
    refused: refusedOf(text),
  });
}

// ── a binary32's value, rounded by the reader ───────────────────────────────────────────────

/** The exact value of a text a `binary32` case accepts, or the special value it names. */
type ExactText =
  | { readonly special: 'nan' }
  | { readonly special: 'infinity'; readonly negative: boolean }
  | {
      readonly negative: boolean;
      /** The value is `mantissa` times `base` to the power `exponent`. */
      readonly mantissa: bigint;
      readonly base: 2n | 10n;
      readonly exponent: bigint;
    };

/** The exact value of a text the grammar reads as a `number` or a `hex-float`. */
function exactOfText(text: string): ExactText {
  let t = text.replaceAll('_', '');
  const negative = t.startsWith('-');
  if (negative || t.startsWith('+')) t = t.slice(1);
  if (t === '.nan') return { special: 'nan' };
  if (t === '.inf' || t === '.infinity') return { special: 'infinity', negative };
  const integer = (digits: string): bigint =>
    BigInt(digits.startsWith('+') ? digits.slice(1) : digits);
  if (t.startsWith('0x') && /[pP]/u.test(t)) {
    const [significand = '', exponent = '0'] = t.slice(2).split(/[pP]/u);
    const [whole = '', fraction = ''] = significand.split('.');
    return {
      negative,
      mantissa: BigInt(`0x${whole + fraction}`),
      base: 2n,
      exponent: integer(exponent) - 4n * BigInt(fraction.length),
    };
  }
  if (t.startsWith('0x') || t.startsWith('0o') || t.startsWith('0b')) {
    return { negative, mantissa: BigInt(t), base: 2n, exponent: 0n };
  }
  const [significand = '', exponent = '0'] = t.split(/[eE]/u);
  const [whole = '', fraction = ''] = significand.split('.');
  return {
    negative,
    mantissa: BigInt(whole + fraction === '' ? '0' : whole + fraction),
    base: 10n,
    exponent: integer(exponent) - BigInt(fraction.length),
  };
}

/** A binary format: its significand's bits, its smallest quantum, and its largest exponent. */
interface Binary {
  readonly precision: bigint;
  readonly minQuantum: bigint;
  readonly maxExponent: bigint;
}

const BINARY64: Binary = { precision: 53n, minQuantum: -1074n, maxExponent: 1023n };
const BINARY32: Binary = { precision: 24n, minQuantum: -149n, maxExponent: 127n };

/**
 * The value of `format` nearest the finite exact value of a text, rounded once, ties to even, as
 * the `number` that holds it: an infinity past the largest finite value and a zero at or below
 * half the smallest, each of the text's sign. This is the reader's own rounding, in integers.
 */
function nearest(value: Extract<ExactText, { readonly mantissa: bigint }>, format: Binary): number {
  const sign = value.negative ? -1 : 1;
  if (value.mantissa === 0n) return sign * 0;
  // Far past either end of both formats, no power as long as the exponent is made.
  const digits = BigInt(value.mantissa.toString(Number(value.base)).length);
  const lead = digits + value.exponent;
  const far = value.base === 10n ? 400n : 1200n;
  if (lead > far) return sign * Number.POSITIVE_INFINITY;
  if (lead < -far) return sign * 0;
  const power = value.base ** (value.exponent < 0n ? -value.exponent : value.exponent);
  const [numerator, denominator] =
    value.exponent < 0n ? [value.mantissa, power] : [value.mantissa * power, 1n];
  // 2^k <= numerator / denominator < 2^(k + 1)
  let k = BigInt(numerator.toString(2).length - denominator.toString(2).length);
  if (k >= 0n ? numerator < denominator << k : numerator << -k < denominator) k -= 1n;
  let quantum = k - (format.precision - 1n);
  if (quantum < format.minQuantum) quantum = format.minQuantum;
  const [a, b] =
    quantum >= 0n ? [numerator, denominator << quantum] : [numerator << -quantum, denominator];
  let count = a / b;
  const twice = 2n * (a - count * b);
  if (twice > b || (twice === b && (count & 1n) === 1n)) count += 1n;
  if (count === 1n << format.precision) {
    count >>= 1n;
    quantum += 1n;
  }
  if (quantum + format.precision - 1n > format.maxExponent) {
    return sign * Number.POSITIVE_INFINITY;
  }
  return sign * Number(count) * 2 ** Number(quantum);
}

/**
 * A `binary32` case's value as the reader holds the port to it: the case's own, or, where the
 * hub lists this port as rounding twice, the binary32 nearest the binary64 nearest the text's
 * exact value. The case's own is first held to the reader's rounding once, so that the rounding
 * twice is the reader's arithmetic, checked against the hub's, and not the port's.
 */
function binary32Expected(text: string, accepted: Json): string | { readonly fault: string } {
  if (typeof accepted !== 'string') return { fault: 'the case accepts no string of bits' };
  const exact = exactOfText(text);
  if ('special' in exact) return accepted;
  const once = bits32Of(nearest(exact, BINARY32));
  if (once !== accepted) {
    return { fault: `the reader rounds the text once to ${once}, and the case states ${accepted}` };
  }
  return ROUNDS_BINARY32_TWICE ? bits32Of(Math.fround(nearest(exact, BINARY64))) : accepted;
}

function judgeBinary32(c: HubCase, text: string): string[] {
  return judgeForm(
    c,
    text,
    'Binary32',
    (g) => ({
      parse: g.parseBinary32,
      tryParse: g.tryParseBinary32,
      is: g.isBinary32,
      refusal: g.binary32Refusal,
    }),
    (value, accepted) => {
      const expected = binary32Expected(text, accepted);
      if (typeof expected !== 'string') return expected.fault;
      return jsonDiffers(bits32Of(value), expected);
    },
  );
}

/** A scan from the start of the text, and one from a place in a larger text. */
function judgeScan(c: HubCase, text: string): string[] {
  const grammar = grammarOf(c);
  // Every character before the end of a number is ASCII, so the end a case states in code
  // points is the same number in the units the library counts, and any other number differs.
  const differs = (end: number, accepted: Json): string | undefined =>
    jsonDiffers({ end }, accepted);
  const buffer = BEFORE + text;
  const from = BEFORE.length;
  return [
    ...judgeRead<number, NumberSyntaxRefusal>(c, {
      raising: { 'grammar.scan': () => grammar.scan(text) },
      optional: { 'grammar.tryScan': () => grammar.tryScan(text) },
      syntax: syntaxOf(text),
      differs,
      refusal: { 'grammar.scanRefusal': () => grammar.scanRefusal(text) },
      refused: refusedOf(text),
    }),
    ...judgeRead<number, NumberSyntaxRefusal>(c, {
      raising: { 'grammar.scan(text, from)': () => grammar.scan(buffer, from) - from },
      optional: {
        'grammar.tryScan(text, from)': () => {
          const end = grammar.tryScan(buffer, from);
          return end === undefined ? undefined : end - from;
        },
      },
      syntax: syntaxOf(text, from),
      differs,
      refusal: { 'grammar.scanRefusal(text, from)': () => grammar.scanRefusal(buffer, from) },
      refused: refusedOf(text, from),
    }),
  ];
}

// ── the typed reads ─────────────────────────────────────────────────────────────────────────

/** The three entry points of one read of a parser. */
interface TypedReads<V> {
  readonly parse: (text: string) => V;
  readonly tryParse: (text: string) => V | undefined;
  readonly refusal: (text: string) => NumberRefusal | undefined;
}

function judgeTyped(c: HubCase): string[] {
  const grammar = grammarOf(c);
  const bounds = boundsOf(c);
  const options = { grammar, allowIntegralDecimals: on(c, 'allow_integral_decimals'), ...bounds };

  if (c.refused?.options === true) {
    const out: string[] = [];
    if (numberOptionViolations(bounds).length === 0) {
      out.push('numberOptionViolations found none, expected a refusal of the options');
    }
    const built = outcomeOf(() => numberParser(options));
    if ('value' in built) {
      out.push('numberParser built a parser, expected a refusal of the options');
    } else if (!(built.thrown instanceof RangeError)) {
      out.push(`numberParser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
    return out;
  }

  const text = c.input;
  if (text === undefined) return ['the case holds no input, and a typed read reads a text'];
  const out: string[] = [];
  if (numberOptionViolations(bounds).length > 0) {
    out.push('numberOptionViolations found one, and the case builds a parser');
  }
  const parser = numberParser(options);
  const parsers: [string, NumberParser][] = [['parser', parser]];
  if (c.options === undefined) {
    parsers.push(['the parser of JSON', numberParser({ grammar: JSON_NUMBER_GRAMMAR })]);
  }
  /** One read of each parser, by the name of its `parse...` less the `parse`. */
  const read = <V>(
    target: string,
    reads: (made: NumberParser) => TypedReads<V>,
    differs: (value: V, accepted: Json) => string | undefined,
  ): string[] => {
    const each = <T>(entry: string, ask: (made: TypedReads<V>) => T): Record<string, T> =>
      Object.fromEntries(parsers.map(([of, made]) => [`${of}.${entry}`, ask(reads(made))]));
    return judgeRead<V, NumberRefusal>(c, {
      raising: each(`parse${target}`, (made) => () => made.parse(text)),
      optional: each(`tryParse${target}`, (made) => () => made.tryParse(text)),
      syntax: syntaxOf(text),
      constraint: constraintOf,
      refusal: each(
        `${target.charAt(0).toLowerCase()}${target.slice(1)}Refusal`,
        (made) => () => made.refusal(text),
      ),
      refused: refusedOf(text),
      differs,
    });
  };
  const integer = (value: bigint, accepted: Json): string | undefined =>
    jsonDiffers(value.toString(), accepted);
  switch (c.format) {
    case 'int64':
      return [
        ...out,
        ...read(
          'Int64',
          (p) => ({ parse: p.parseInt64, tryParse: p.tryParseInt64, refusal: p.int64Refusal }),
          integer,
        ),
        ...judgeSafeInteger(c, parser, text),
        ...judgeViolation(c, parser, text),
      ];
    case 'integer':
      return [
        ...out,
        ...read(
          'BigInt',
          (p) => ({ parse: p.parseBigInt, tryParse: p.tryParseBigInt, refusal: p.bigIntRefusal }),
          integer,
        ),
        ...judgeViolation(c, parser, text),
      ];
    case 'binary64':
      return [
        ...out,
        ...read(
          'Number',
          (p) => ({ parse: p.parseNumber, tryParse: p.tryParseNumber, refusal: p.numberRefusal }),
          (value, accepted) => jsonDiffers(bitsOf(value), accepted),
        ),
        ...judgeViolation(c, parser, text),
      ];
    default:
      return [
        ...out,
        ...read(
          'Decimal',
          (p) => ({
            parse: p.parseDecimal,
            tryParse: p.tryParseDecimal,
            refusal: p.decimalRefusal,
          }),
          (value, accepted) => jsonDiffers(decimalJson(value), accepted),
        ),
        ...judgeViolation(c, parser, text),
      ];
  }
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * `parseSafeInteger`, which the hub has no format for, held to what a `long` case says of it: a
 * text refused as a `long` is refused the same way, a `long` that is a safe integer is read as
 * that `number`, and one that is not is `RANGE` at 0. A `long` that breaks a constraint is
 * refused for it, or as `RANGE` at 0, the case not stating which side of 2^53 its value is.
 * `safeIntegerRefusal` is held to the same, and to answering what `parseSafeInteger` threw.
 */
function judgeSafeInteger(c: HubCase, parser: NumberParser, text: string): string[] {
  const read = outcomeOf(() => parser.parseSafeInteger(text));
  const quiet = outcomeOf(() => parser.tryParseSafeInteger(text));
  const out: string[] = [];
  const range = (thrown: unknown): boolean => {
    const refusal = syntaxOf(text)(thrown);
    return refusal?.reason === 'RANGE' && refusal.index === 0;
  };
  let accepts = false;
  if (typeof c.accepted === 'string') {
    const value = BigInt(c.accepted);
    if (value >= -MAX_SAFE && value <= MAX_SAFE) {
      accepts = true;
      if (!('value' in read) || read.value !== Number(value)) {
        out.push(`parser.parseSafeInteger did not read ${c.accepted}`);
      }
    } else if (!('thrown' in read) || !range(read.thrown)) {
      out.push(`parser.parseSafeInteger did not refuse ${c.accepted} as RANGE at 0`);
    }
  } else if ('value' in read) {
    out.push(`parser.parseSafeInteger accepted ${String(read.value)}, and the long is refused`);
  } else if (c.refused?.constraint !== undefined) {
    if (constraintOf(read.thrown) !== c.refused.constraint && !range(read.thrown)) {
      out.push(`parser.parseSafeInteger threw ${describeThrown(read.thrown)}`);
    }
  } else {
    const refusal = syntaxOf(text)(read.thrown);
    if (refusal?.reason !== c.refused?.reason || refusal?.index !== c.refused?.index) {
      out.push(`parser.parseSafeInteger threw ${describeThrown(read.thrown)}`);
    }
  }
  if ('thrown' in quiet) {
    out.push(`parser.tryParseSafeInteger threw ${describeThrown(quiet.thrown)}`);
  } else if ((quiet.value !== undefined) !== accepts) {
    out.push(`parser.tryParseSafeInteger answered ${String(quiet.value)}`);
  }
  const answer = outcomeOf(() => parser.safeIntegerRefusal(text));
  if ('thrown' in answer) {
    out.push(`parser.safeIntegerRefusal threw ${describeThrown(answer.thrown)}`);
    return out;
  }
  const answered = answer.value === undefined ? undefined : refusedOf(text)(answer.value);
  const told = answer.value === undefined ? 'nothing' : JSON.stringify(answer.value);
  if (answer.value !== undefined && !Object.isFrozen(answer.value)) {
    out.push('parser.safeIntegerRefusal answered data that is not frozen');
  }
  if (accepts) {
    if (answered !== undefined) {
      out.push(`parser.safeIntegerRefusal answered ${told} of a safe integer`);
    }
  } else if (answered === undefined) {
    out.push('parser.safeIntegerRefusal answered nothing of a text refused');
  } else if ('constraint' in answered) {
    if (answered.constraint !== c.refused?.constraint) {
      out.push(`parser.safeIntegerRefusal answered ${told}`);
    }
  } else if (
    typeof c.accepted === 'string' || c.refused?.constraint !== undefined
      ? answered.reason !== 'RANGE' || answered.index !== 0
      : answered.reason !== c.refused?.reason || answered.index !== c.refused.index
  ) {
    out.push(`parser.safeIntegerRefusal answered ${told}`);
  }
  // What is answered as data is what the raising read threw, whichever of the two a case admits.
  const thrown =
    'thrown' in read
      ? (syntaxOf(text)(read.thrown) ?? { constraint: constraintOf(read.thrown) })
      : undefined;
  if (JSON.stringify(answered) !== JSON.stringify(thrown)) {
    out.push(`parser.safeIntegerRefusal answered ${told}, and parseSafeInteger did otherwise`);
  }
  return out;
}

/**
 * The exact value `form` writes, its exponent of any size the decimals hold: a `bigint` for an
 * integer, a decimal for a float, and the binary64 a special value is.
 */
function exactOfForm(form: NumberForm): bigint | Decimal | number {
  switch (form.kind) {
    case 'INTEGER':
    case 'BASED_INTEGER':
      return numberFormToBigInt(form);
    case 'SPECIAL_VALUE':
      return form.special === 'NAN'
        ? Number.NaN
        : form.sign === 'MINUS'
          ? Number.NEGATIVE_INFINITY
          : Number.POSITIVE_INFINITY;
    case 'FLOAT': {
      const plain = (digits: string | undefined): string => (digits ?? '').replaceAll('_', '');
      const fraction = plain(form.fractionDigits);
      const magnitude = BigInt(plain(form.integerPart) + fraction);
      const exponent =
        (form.exponent === undefined
          ? 0
          : Number(plain(form.exponent.digits)) * (form.exponent.sign === 'MINUS' ? -1 : 1)) -
        fraction.length;
      return { unscaled: form.sign === 'MINUS' ? -magnitude : magnitude, exponent };
    }
  }
}

/**
 * `parser.violation`, asked of the value the case's read answers under no bound: none for a
 * text the case accepts, and the case's constraint for one it refuses for a constraint. That
 * value is read by a parser of the same grammar and the same `allowIntegralDecimals`, with no
 * bound.
 *
 * Where that value is not the exact value the text writes, which is what the hub's README has
 * every bound judge ("not the value read"), the exact value is asked in its place: a `binary64`
 * of a finite text, rounded from it, and an `integer` the read refuses as `RANGE` for its zeros,
 * which a bound it breaks is named before.
 */
function judgeViolation(c: HubCase, parser: NumberParser, text: string): string[] {
  const expected = c.refused === undefined ? undefined : c.refused.constraint;
  if (c.refused !== undefined && expected === undefined) return [];
  const unbounded = numberParser({
    grammar: parser.options.grammar,
    allowIntegralDecimals: parser.options.allowIntegralDecimals,
  });
  const form = unbounded.options.grammar.tryParse(text);
  if (form === undefined) return ['the text the case judges by its value is no number'];
  const value =
    c.format === 'int64'
      ? unbounded.tryParseInt64(text)
      : c.format === 'integer'
        ? unbounded.tryParseBigInt(text)
        : c.format === 'decimal'
          ? unbounded.tryParseDecimal(text)
          : form.kind === 'SPECIAL_VALUE'
            ? unbounded.tryParseNumber(text)
            : undefined;
  const judged = value ?? exactOfForm(form);
  const broken = outcomeOf(() => parser.violation(judged));
  if ('thrown' in broken) return [`parser.violation threw ${describeThrown(broken.thrown)}`];
  return broken.value?.toLowerCase() === expected
    ? []
    : [`parser.violation answered ${String(broken.value)}, expected ${String(expected)}`];
}

// ── the writer ──────────────────────────────────────────────────────────────────────────────

const EVERY_SWITCH = numberParser({
  grammar: numberGrammar({
    allowPlusSign: true,
    allowLeadingPoint: true,
    allowSeparators: true,
    allowRadixPrefixes: true,
    allowSpecialValues: true,
  }),
});

function judgeBinary64Text(c: HubCase): string[] {
  if (typeof c.value !== 'string')
    return ['the value of a binary64-text case is no string of bits'];
  const value = numberOfBits(c.value);
  const out = judgeWrite(c, () => floatText(value));
  const back = outcomeOf(() => EVERY_SWITCH.parseNumber(floatText(value)));
  if ('thrown' in back) {
    out.push(`the text written was read back as ${describeThrown(back.thrown)}`);
  } else if (bitsOf(back.value) !== c.value) {
    out.push(`the text written was read back as ${bitsOf(back.value)}`);
  }
  return out;
}

function judge(c: HubCase): string[] {
  if (c.format === 'binary64-text') return judgeBinary64Text(c);
  if (FORMATS[c.format]?.reasons === TYPED) return judgeTyped(c);
  const text = c.input;
  if (text === undefined) return ['the case holds no input, and the format reads a text'];
  switch (c.format) {
    case 'number':
      return judgeForm(
        c,
        text,
        '',
        (g) => ({ parse: g.parse, tryParse: g.tryParse, is: g.isValid, refusal: g.refusal }),
        (form, accepted) => jsonDiffers(formJson(form), accepted),
      );
    case 'rational':
      return judgeForm(
        c,
        text,
        'Rational',
        (g) => ({
          parse: g.parseRational,
          tryParse: g.tryParseRational,
          is: g.isRational,
          refusal: g.rationalRefusal,
        }),
        (form, accepted) => jsonDiffers(rationalJson(form), accepted),
      );
    case 'complex':
      return judgeForm(
        c,
        text,
        'Complex',
        (g) => ({
          parse: g.parseComplex,
          tryParse: g.tryParseComplex,
          is: g.isComplex,
          refusal: g.complexRefusal,
        }),
        (form, accepted) => jsonDiffers(complexJson(form), accepted),
      );
    case 'hex-float':
      // The value is the binary64 `hexFloatFormToNumber` reads the form to.
      return judgeForm(
        c,
        text,
        'HexFloat',
        (g) => ({
          parse: g.parseHexFloat,
          tryParse: g.tryParseHexFloat,
          is: g.isHexFloat,
          refusal: g.hexFloatRefusal,
        }),
        (form, accepted) => jsonDiffers(bitsOf(hexFloatFormToNumber(form)), accepted),
      );
    case 'binary32':
      return judgeBinary32(c, text);
    case 'scan':
      return judgeScan(c, text);
    default:
      return [`no question of the library is the format ${c.format}`];
  }
}

describeHubSuite(HUB, FORMATS, judge);
