import {
  type ComplexForm,
  type Decimal,
  floatText,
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
 * format: a grammar's three reads of each form and its two scans, a parser's two reads of each
 * target with `violation` beside them, the refusal answered as data beside each raising read,
 * the writer of a binary64, and the two judges of a parser's options.
 */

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
  // The hub names the one reason itself, for a port that answers only whether.
  'hex-float': { options: SWITCHES, reasons: { SYNTAX: false }, constraints: [], writes: false },
  long: typed(true),
  'big-integer': typed(true),
  double: typed(false),
  'big-decimal': typed(false),
  'float-token': { options: [], reasons: {}, constraints: [], writes: false },
};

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
  return { scale: 0 - value.exponent, unscaled: value.unscaled.toString() };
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

/**
 * A hex float's refusal as the hub states one, with no reason of the library's and no index:
 * the library's own are held to `END` exactly where the index is the end of the text.
 */
function hexFloatRefused(text: string, refusal: NumberSyntaxRefusal): SyntaxRefusal | undefined {
  return (refusal.reason === 'END' || refusal.reason === 'CHARACTER') &&
    (refusal.reason === 'END') === (refusal.index === text.length) &&
    refusal.index >= 0 &&
    refusal.index <= text.length
    ? { reason: 'SYNTAX', index: undefined }
    : undefined;
}

// ── the forms a grammar reads ───────────────────────────────────────────────────────────────

/**
 * The three reads of one form and its refusal as data, of the case's grammar and, with no
 * option, of JSON's too.
 */
function judgeForm<F>(
  c: HubCase,
  text: string,
  name: string,
  reads: (grammar: NumberGrammar) => {
    readonly parse: (text: string) => F;
    readonly tryParse: (text: string) => F | undefined;
    readonly is: (text: string) => boolean;
    readonly refusal: (text: string) => NumberSyntaxRefusal | undefined;
  },
  json: (form: F) => Json,
): string[] {
  const made = reads(grammarOf(c));
  const plain = c.options === undefined ? reads(JSON_NUMBER_GRAMMAR) : undefined;
  const refusal =
    name === '' ? 'refusal' : `${name.charAt(0).toLowerCase()}${name.slice(1)}Refusal`;
  return judgeRead<F, NumberSyntaxRefusal>(c, {
    raising: {
      [`grammar.parse${name}`]: () => made.parse(text),
      ...(plain === undefined
        ? {}
        : { [`JSON_NUMBER_GRAMMAR.parse${name}`]: () => plain.parse(text) }),
    },
    optional: {
      [`grammar.tryParse${name}`]: () => made.tryParse(text),
      ...(plain === undefined
        ? {}
        : { [`JSON_NUMBER_GRAMMAR.tryParse${name}`]: () => plain.tryParse(text) }),
    },
    boolean: {
      [`grammar.is${name === '' ? 'Valid' : name}`]: () => made.is(text),
      ...(plain === undefined
        ? {}
        : { [`JSON_NUMBER_GRAMMAR.is${name === '' ? 'Valid' : name}`]: () => plain.is(text) }),
    },
    syntax: syntaxOf(text),
    differs: (form, accepted) => jsonDiffers(json(form), accepted),
    refusal: {
      [`grammar.${refusal}`]: () => made.refusal(text),
      ...(plain === undefined
        ? {}
        : { [`JSON_NUMBER_GRAMMAR.${refusal}`]: () => plain.refusal(text) }),
    },
    refused: refusedOf(text),
  });
}

/**
 * A hex float. The hub states no reason and no index for one, for a port that answers only
 * whether; this library's raising read refuses with a reason and an index, and its refusal as
 * data answers them, which are held to the rule the hub gives every other form: `END` exactly
 * where the index is the end of the text.
 */
function judgeHexFloat(c: HubCase, text: string): string[] {
  const grammar = grammarOf(c);
  return judgeRead<unknown, NumberSyntaxRefusal>(c, {
    raising: { 'grammar.parseHexFloat': () => grammar.parseHexFloat(text) },
    optional: { 'grammar.tryParseHexFloat': () => grammar.tryParseHexFloat(text) },
    boolean: { 'grammar.isHexFloat': () => grammar.isHexFloat(text) },
    syntax: (thrown) =>
      thrown instanceof NumberSyntaxError ? hexFloatRefused(text, thrown) : undefined,
    differs: () => undefined,
    refusal: { 'grammar.hexFloatRefusal': () => grammar.hexFloatRefusal(text) },
    refused: (answer) => hexFloatRefused(text, answer),
  });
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
  const syntax = syntaxOf(text);
  const refused = refusedOf(text);
  switch (c.format) {
    case 'long':
      return [
        ...out,
        ...judgeRead<bigint, NumberRefusal>(c, {
          raising: { 'parser.parseInt64': () => parser.parseInt64(text) },
          optional: { 'parser.tryParseInt64': () => parser.tryParseInt64(text) },
          syntax,
          constraint: constraintOf,
          refusal: { 'parser.int64Refusal': () => parser.int64Refusal(text) },
          refused,
          differs: (value, accepted) => jsonDiffers(value.toString(), accepted),
        }),
        ...judgeSafeInteger(c, parser, text),
        ...judgeViolation(c, parser, text),
      ];
    case 'big-integer':
      return [
        ...out,
        ...judgeRead<bigint, NumberRefusal>(c, {
          raising: { 'parser.parseBigInt': () => parser.parseBigInt(text) },
          optional: { 'parser.tryParseBigInt': () => parser.tryParseBigInt(text) },
          syntax,
          constraint: constraintOf,
          refusal: { 'parser.bigIntRefusal': () => parser.bigIntRefusal(text) },
          refused,
          differs: (value, accepted) => jsonDiffers(value.toString(), accepted),
        }),
        ...judgeViolation(c, parser, text),
      ];
    case 'double':
      return [
        ...out,
        ...judgeRead<number, NumberRefusal>(c, {
          raising: { 'parser.parseNumber': () => parser.parseNumber(text) },
          optional: { 'parser.tryParseNumber': () => parser.tryParseNumber(text) },
          syntax,
          constraint: constraintOf,
          refusal: { 'parser.numberRefusal': () => parser.numberRefusal(text) },
          refused,
          differs: (value, accepted) => jsonDiffers(bitsOf(value), accepted),
        }),
      ];
    default:
      return [
        ...out,
        ...judgeRead<Decimal, NumberRefusal>(c, {
          raising: { 'parser.parseDecimal': () => parser.parseDecimal(text) },
          optional: { 'parser.tryParseDecimal': () => parser.tryParseDecimal(text) },
          syntax,
          constraint: constraintOf,
          refusal: { 'parser.decimalRefusal': () => parser.decimalRefusal(text) },
          refused,
          differs: (value, accepted) => jsonDiffers(decimalJson(value), accepted),
        }),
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
 * `parser.violation`, asked of the exact value the text writes: none for a text the case
 * accepts, and the case's constraint for one it refuses for a constraint. The value is the
 * integer the case states, and otherwise the decimal a parser of the same grammar with no bound
 * reads, which multiplies no exponent out.
 */
function judgeViolation(c: HubCase, parser: NumberParser, text: string): string[] {
  const expected = c.refused === undefined ? undefined : c.refused.constraint;
  if (c.refused !== undefined && expected === undefined) return [];
  const value =
    typeof c.accepted === 'string'
      ? BigInt(c.accepted)
      : numberParser({ grammar: parser.options.grammar }).tryParseDecimal(text);
  if (value === undefined) return ['the text the case judges by its value reads as no decimal'];
  const broken = outcomeOf(() => parser.violation(value));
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

function judgeFloatToken(c: HubCase): string[] {
  if (typeof c.value !== 'string') return ['the value of a float-token case is no string of bits'];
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
  if (c.format === 'float-token') return judgeFloatToken(c);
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
        formJson,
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
        rationalJson,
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
        complexJson,
      );
    case 'hex-float':
      return judgeHexFloat(c, text);
    case 'scan':
      return judgeScan(c, text);
    default:
      return [`no question of the library is the format ${c.format}`];
  }
}

describeHubSuite('ltr8-number', FORMATS, judge);
