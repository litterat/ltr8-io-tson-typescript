import {
  DateConstraintError,
  dateOptionViolations,
  dateParser,
  dateRefusal,
  dateText,
  DateTimeConstraintError,
  dateTimeOptionViolations,
  dateTimeParser,
  dateTimeRefusal,
  DateTimeSyntaxError,
  dateTimeText,
  DateTimeTextError,
  DurationConstraintError,
  durationOptionViolations,
  durationParser,
  durationRefusal,
  durationText,
  isValidDate,
  isValidDateTime,
  isValidDuration,
  isValidPeriod,
  isValidTime,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  PeriodConstraintError,
  periodOptionViolations,
  periodParser,
  periodRefusal,
  periodText,
  SpanSyntaxError,
  SpanTextError,
  TimeConstraintError,
  timeOptionViolations,
  timeParser,
  timeRefusal,
  timeText,
  tryParseDate,
  tryParseDateTime,
  tryParseDuration,
  tryParsePeriod,
  tryParseTime,
  type Duration,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
} from '../../src/datetime/index.js';
import {
  codePointIndex,
  describeHubSuite,
  describeThrown,
  type Format,
  hasLoneSurrogate,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  outcomeOf,
} from './suite.js';

/**
 * ltr8-datetime's stated cases, each asked of every entry point of `src/datetime`: the three
 * reads of a text and the three of a parser, and the refusal answered as data by each, all of
 * the text and of its UTF-8 octets; the writer, a parser's `violation`, and the two judges of a
 * parser's options.
 */

const BOUNDS = ['min', 'exclusive_min', 'max', 'exclusive_max'];

const DATE_TIME_REASONS = {
  DIGIT: true,
  SEPARATOR: true,
  OFFSET: true,
  END: true,
  TRAILING: true,
  FRACTION_LENGTH: true,
  MONTH: true,
  DAY: true,
  HOUR: true,
  MINUTE: true,
  SECOND: true,
  LEAP_SECOND: true,
  OFFSET_HOUR: true,
  OFFSET_MINUTE: true,
};

const SPAN_REASONS = {
  DIGIT: true,
  DESIGNATOR: true,
  COMPONENT: true,
  ORDER: true,
  END: true,
  TRAILING: true,
  EMPTY: true,
  FRACTION_LENGTH: true,
  MAGNITUDE: true,
  MONTHS_RANGE: true,
};

function format(
  options: readonly string[],
  reasons: Readonly<Record<string, boolean>>,
  writerReasons: readonly string[],
): Format {
  return { options, reasons, constraints: options, writes: true, writerReasons };
}

const FORMATS: Readonly<Record<string, Format>> = {
  date: format(BOUNDS, DATE_TIME_REASONS, ['YEAR']),
  time: format([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, ['OFFSET_SECONDS']),
  'date-time': format([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, [
    'YEAR',
    'OFFSET_SECONDS',
  ]),
  duration: format([...BOUNDS, 'fraction_digits', 'multiple_of'], SPAN_REASONS, ['MAGNITUDE']),
  period: format([...BOUNDS, 'multiple_of'], SPAN_REASONS, ['MONTHS_RANGE']),
};

/**
 * A refusal the library answers as data, as much of it as a case states: every refusal type of
 * the five formats is one.
 */
type Answered =
  { readonly reason: string; readonly index: number } | { readonly constraint: string };

/** A parser of the library, as much of it as a case asks. */
interface Parser<V> {
  readonly parse: (text: string | Uint8Array) => V;
  readonly tryParse: (text: string | Uint8Array) => V | undefined;
  readonly isValid: (text: string | Uint8Array) => boolean;
  readonly refusal: (text: string | Uint8Array) => Answered | undefined;
  readonly violation: (value: V) => string | undefined;
}

/** The entry points the library gives one format, and its value beside a case's fields. */
interface Kit<V> {
  readonly name: string;
  /** The name of the format's refusal function, `dateRefusal`. */
  readonly refusalName: string;
  readonly parse: (text: string | Uint8Array) => V;
  readonly tryParse: (text: string | Uint8Array) => V | undefined;
  readonly isValid: (text: string | Uint8Array) => boolean;
  readonly refusal: (text: string | Uint8Array) => Answered | undefined;
  readonly text: (value: V) => string;
  /** The parser of the case's options, each bound and step read by the format's own `parse`. */
  readonly parser: (options: Readonly<Record<string, Json>>) => Parser<V>;
  readonly optionViolations: (options: Readonly<Record<string, Json>>) => readonly unknown[];
  /** The value as a case states one read. */
  readonly fields: (value: V) => Json;
  /** The library's value of the fields a case states, which may be one no read gives. */
  readonly value: (fields: Readonly<Record<string, Json>>) => V;
  readonly syntax: (thrown: unknown) => { reason: string; index: number } | undefined;
  readonly constraint: (thrown: unknown) => string | undefined;
  readonly writerReason: (thrown: unknown) => string | undefined;
}

function integer(fields: Readonly<Record<string, Json>>, name: string): number {
  const held = fields[name];
  if (typeof held !== 'number') throw new TypeError(`the field ${name} is no integer`);
  return held;
}

/** An integer a case states as a number, or as a string where it may pass 2^53 - 1. */
function big(fields: Readonly<Record<string, Json>>, name: string): bigint {
  const held = fields[name];
  if (typeof held !== 'number' && typeof held !== 'string') {
    throw new TypeError(`the field ${name} is no integer`);
  }
  return BigInt(held);
}

function text(options: Readonly<Record<string, Json>>, name: string): string | undefined {
  const held = options[name];
  if (held !== undefined && typeof held !== 'string') {
    throw new TypeError(`the option ${name} is no text`);
  }
  return held;
}

/** The four bounds of a case's options, each read from its text by the format's `parse`. */
function bounds<V>(
  options: Readonly<Record<string, Json>>,
  parse: (text: string) => V,
): { min?: V; exclusiveMin?: V; max?: V; exclusiveMax?: V } {
  const read = (name: string): V | undefined => {
    const held = text(options, name);
    return held === undefined ? undefined : parse(held);
  };
  const min = read('min');
  const exclusiveMin = read('exclusive_min');
  const max = read('max');
  const exclusiveMax = read('exclusive_max');
  return {
    ...(min === undefined ? {} : { min }),
    ...(exclusiveMin === undefined ? {} : { exclusiveMin }),
    ...(max === undefined ? {} : { max }),
    ...(exclusiveMax === undefined ? {} : { exclusiveMax }),
  };
}

function fractionDigits(options: Readonly<Record<string, Json>>): { fractionDigits?: number } {
  return options.fraction_digits === undefined
    ? {}
    : { fractionDigits: integer(options, 'fraction_digits') };
}

function multipleOf<V>(
  options: Readonly<Record<string, Json>>,
  parse: (text: string) => V,
): { multipleOf?: V } {
  const held = text(options, 'multiple_of');
  return held === undefined ? {} : { multipleOf: parse(held) };
}

/** `MIN` as a case names it, `min`. */
function optionName(constraint: string): string {
  return constraint.toLowerCase();
}

function dateTimeSyntax(thrown: unknown): { reason: string; index: number } | undefined {
  return thrown instanceof DateTimeSyntaxError
    ? { reason: thrown.reason, index: thrown.index }
    : undefined;
}

function spanSyntax(thrown: unknown): { reason: string; index: number } | undefined {
  return thrown instanceof SpanSyntaxError
    ? { reason: thrown.reason, index: thrown.index }
    : undefined;
}

function dateTimeWriterReason(thrown: unknown): string | undefined {
  return thrown instanceof DateTimeTextError ? thrown.reason : undefined;
}

function spanWriterReason(thrown: unknown): string | undefined {
  return thrown instanceof SpanTextError ? thrown.reason : undefined;
}

function dateFields(date: PlainDate): { year: number; month: number; day: number } {
  return { year: date.year, month: date.month, day: date.day };
}

function dateOf(fields: Readonly<Record<string, Json>>): PlainDate {
  return {
    year: integer(fields, 'year'),
    month: integer(fields, 'month'),
    day: integer(fields, 'day'),
  };
}

/**
 * A time as a case states one: the fraction is one count of nanoseconds, where the library's is
 * three fields of three digits, and the offset is in seconds, where the library's is in minutes.
 */
function timeFields(time: OffsetTime): Record<string, Json> {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    nano: time.millisecond * 1_000_000 + time.microsecond * 1_000 + time.nanosecond,
    offset_seconds: time.offsetMinutes * 60,
    unknown_offset: time.unknownOffset === true,
  };
}

/**
 * The library's time of a case's fields. An offset with seconds is a number of minutes that is
 * not whole, which the library's value holds and its form does not write.
 */
function timeOf(fields: Readonly<Record<string, Json>>): OffsetTime {
  const nano = integer(fields, 'nano');
  return {
    hour: integer(fields, 'hour'),
    minute: integer(fields, 'minute'),
    second: integer(fields, 'second'),
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    offsetMinutes: integer(fields, 'offset_seconds') / 60,
    ...(fields.unknown_offset === true ? { unknownOffset: true } : {}),
  };
}

const NANOS_PER_SECOND = 1_000_000_000n;

const DATE: Kit<PlainDate> = {
  name: 'Date',
  refusalName: 'dateRefusal',
  parse: parseDate,
  tryParse: tryParseDate,
  isValid: isValidDate,
  refusal: dateRefusal,
  text: dateText,
  parser: (options) => dateParser(bounds(options, parseDate)),
  optionViolations: (options) => dateOptionViolations(bounds(options, parseDate)),
  fields: dateFields,
  value: dateOf,
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof DateConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: dateTimeWriterReason,
};

const TIME: Kit<OffsetTime> = {
  name: 'Time',
  refusalName: 'timeRefusal',
  parse: parseTime,
  tryParse: tryParseTime,
  isValid: isValidTime,
  refusal: timeRefusal,
  text: timeText,
  parser: (options) => timeParser({ ...bounds(options, parseTime), ...fractionDigits(options) }),
  optionViolations: (options) =>
    timeOptionViolations({ ...bounds(options, parseTime), ...fractionDigits(options) }),
  fields: timeFields,
  value: timeOf,
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof TimeConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: dateTimeWriterReason,
};

const DATE_TIME: Kit<OffsetDateTime> = {
  name: 'DateTime',
  refusalName: 'dateTimeRefusal',
  parse: parseDateTime,
  tryParse: tryParseDateTime,
  isValid: isValidDateTime,
  refusal: dateTimeRefusal,
  text: dateTimeText,
  parser: (options) =>
    dateTimeParser({ ...bounds(options, parseDateTime), ...fractionDigits(options) }),
  optionViolations: (options) =>
    dateTimeOptionViolations({ ...bounds(options, parseDateTime), ...fractionDigits(options) }),
  fields: (dateTime) => ({ ...dateFields(dateTime), ...timeFields(dateTime) }),
  value: (fields) => ({ ...dateOf(fields), ...timeOf(fields) }),
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof DateTimeConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: dateTimeWriterReason,
};

const DURATION: Kit<Duration> = {
  name: 'Duration',
  refusalName: 'durationRefusal',
  parse: parseDuration,
  tryParse: tryParseDuration,
  isValid: isValidDuration,
  refusal: durationRefusal,
  text: durationText,
  parser: (options) =>
    durationParser({
      ...bounds(options, parseDuration),
      ...fractionDigits(options),
      ...multipleOf(options, parseDuration),
    }),
  optionViolations: (options) =>
    durationOptionViolations({
      ...bounds(options, parseDuration),
      ...fractionDigits(options),
      ...multipleOf(options, parseDuration),
    }),
  // A floor division, as the cases state a duration: -PT1.5S is -2 seconds and 500000000.
  fields: (duration) => {
    const nano = ((duration.nanoseconds % NANOS_PER_SECOND) + NANOS_PER_SECOND) % NANOS_PER_SECOND;
    return {
      seconds: Number((duration.nanoseconds - nano) / NANOS_PER_SECOND),
      nano: Number(nano),
    };
  },
  value: (fields) => ({
    nanoseconds: big(fields, 'seconds') * NANOS_PER_SECOND + big(fields, 'nano'),
  }),
  syntax: spanSyntax,
  constraint: (thrown) =>
    thrown instanceof DurationConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: spanWriterReason,
};

const PERIOD: Kit<Period> = {
  name: 'Period',
  refusalName: 'periodRefusal',
  parse: parsePeriod,
  tryParse: tryParsePeriod,
  isValid: isValidPeriod,
  refusal: periodRefusal,
  text: periodText,
  parser: (options) =>
    periodParser({ ...bounds(options, parsePeriod), ...multipleOf(options, parsePeriod) }),
  optionViolations: (options) =>
    periodOptionViolations({
      ...bounds(options, parsePeriod),
      ...multipleOf(options, parsePeriod),
    }),
  fields: (period) => ({ months: period.months }),
  value: (fields) => ({ months: Number(big(fields, 'months')) }),
  syntax: spanSyntax,
  constraint: (thrown) =>
    thrown instanceof PeriodConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: spanWriterReason,
};

/**
 * An index the library states, which is within what it read or at its end: one outside is the
 * library's fault and is thrown as one, never taken for a refusal that names no position.
 */
function within(index: number, length: number): number {
  if (!Number.isInteger(index) || index < 0 || index > length) {
    throw new RangeError(`the library's index ${String(index)} is outside 0 to ${String(length)}`);
  }
  return index;
}

/**
 * `index`, an index into the UTF-8 octets of `text`, as the code-point index a case states.
 *
 * @throws RangeError if it is outside the octets or inside a character, which no index is
 */
function codePointOfOctet(text: string, index: number): number {
  let at = 0;
  let octets = 0;
  for (const character of text) {
    if (octets >= index) break;
    const codePoint = character.codePointAt(0) ?? 0;
    octets += codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4;
    at++;
  }
  if (octets !== index) {
    throw new RangeError(`the library's index ${String(index)} is at no character of the text`);
  }
  return at;
}

function isFields(value: Json): value is Readonly<Record<string, Json>> {
  return typeof value === 'object' && !Array.isArray(value);
}

function judgeWith<V>(c: HubCase, kit: Kit<V>): string[] {
  if (c.value !== undefined) {
    const fields = c.value;
    if (!isFields(fields)) return ['the value is no object of fields'];
    return judgeWrite(c, () => kit.text(kit.value(fields)), kit.writerReason);
  }

  const options = c.options ?? {};
  if (c.refused?.options === true) {
    const out: string[] = [];
    const violations = outcomeOf(() => kit.optionViolations(options));
    if ('thrown' in violations) {
      out.push(`${kit.name}OptionViolations threw ${describeThrown(violations.thrown)}`);
    } else if (violations.value.length === 0) {
      out.push(`${kit.name}OptionViolations found none, expected a refusal of the options`);
    }
    const built = outcomeOf(() => kit.parser(options));
    if ('value' in built) {
      out.push(`${kit.name}Parser built a parser, expected a refusal of the options`);
    } else if (!(built.thrown instanceof RangeError)) {
      out.push(`${kit.name}Parser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
    return out;
  }

  const out: string[] = [];
  if (kit.optionViolations(options).length > 0) {
    out.push(`${kit.name}OptionViolations found one, and the case builds a parser`);
  }
  const parser = kit.parser(options);
  // A case with no option is asked of the library's own reads too: they are the parser with no
  // option set.
  const plain = c.options === undefined;
  const reads = <T>(
    suffix: string,
    own: (text: string | Uint8Array) => T,
    ofParser: (text: string | Uint8Array) => T,
    what: string,
    given: string | Uint8Array,
  ): Record<string, () => T> => ({
    ...(plain ? { [`${what}${kit.name}${suffix}`]: () => own(given) } : {}),
    [`parser.${what}${suffix}`]: () => ofParser(given),
  });
  const question = (
    given: string | Uint8Array,
    suffix: string,
    index: (at: number) => number | undefined,
    length: number,
  ) =>
    judgeRead<V, Answered>(c, {
      raising: reads(suffix, kit.parse, parser.parse, 'parse', given),
      optional: reads(suffix, kit.tryParse, parser.tryParse, 'tryParse', given),
      boolean: reads(suffix, kit.isValid, parser.isValid, 'isValid', given),
      syntax: (thrown) => {
        const refusal = kit.syntax(thrown);
        return refusal === undefined
          ? undefined
          : { reason: refusal.reason, index: index(within(refusal.index, length)) };
      },
      constraint: kit.constraint,
      differs: (value, accepted) => jsonDiffers(kit.fields(value), accepted),
      write: kit.text,
      refusal: {
        ...(plain ? { [`${kit.refusalName}${suffix}`]: () => kit.refusal(given) } : {}),
        [`parser.refusal${suffix}`]: () => parser.refusal(given),
      },
      refused: (answer) =>
        'constraint' in answer
          ? { constraint: optionName(answer.constraint) }
          : { reason: answer.reason, index: index(within(answer.index, length)) },
    });

  if (c.octets !== undefined) {
    // Octets that are no UTF-8: the index a case states counts them, as the library's does.
    out.push(...question(c.octets, '(octets)', (at) => at, c.octets.length));
    return out;
  }
  const input = c.input;
  if (input === undefined) return ['the case holds neither a text, octets nor a value'];
  out.push(...question(input, '', (at) => codePointIndex(input, at), input.length));
  // A text is read as its UTF-8 octets too, the index then counting octets. A lone surrogate
  // has no UTF-8, so such a text is asked as a string alone.
  if (!hasLoneSurrogate(input)) {
    const octets = new TextEncoder().encode(input);
    out.push(...question(octets, '(octets)', (at) => codePointOfOctet(input, at), octets.length));
  }

  // The option a value breaks is asked of the value too, where the case's text names one.
  const read = outcomeOf(() => kit.parse(input));
  if ('value' in read) {
    const broken = outcomeOf(() => parser.violation(read.value));
    const expected = c.refused?.constraint;
    if ('thrown' in broken) {
      out.push(`parser.violation threw ${describeThrown(broken.thrown)}`);
    } else if ((broken.value === undefined ? undefined : optionName(broken.value)) !== expected) {
      out.push(`parser.violation answered ${String(broken.value)}, expected ${String(expected)}`);
    }
  }
  return out;
}

function judge(c: HubCase): string[] {
  switch (c.format) {
    case 'date':
      return judgeWith(c, DATE);
    case 'time':
      return judgeWith(c, TIME);
    case 'date-time':
      return judgeWith(c, DATE_TIME);
    case 'duration':
      return judgeWith(c, DURATION);
    case 'period':
      return judgeWith(c, PERIOD);
    default:
      return [`no format of the library is ${c.format}`];
  }
}

describeHubSuite('ltr8-datetime', FORMATS, judge);
