/** What every configured parser judges of its options and its values, stated once. */

/**
 * An option of a parser that no parser can be built with, as plain data, so that the caller, who
 * holds the values it set, words its own refusal. An option is named as the constraint it sets
 * is: `MIN` is `min`, `EXCLUSIVE_MAX` is `exclusiveMax`, `FRACTION_DIGITS` is `fractionDigits`.
 *
 * - `OUT_OF_RANGE`: the option's value is not one it can have: a bound that is not a value of
 *   the format, `fractionDigits` that is not an integer from 0 to 9, `multipleOf` that is not
 *   greater than zero.
 * - `CONFLICT`: the option and {@link other} admit no value between them. Both forms of one
 *   side are set, `MIN` with `EXCLUSIVE_MIN` or `MAX` with `EXCLUSIVE_MAX`, where a bound is one
 *   or the other; or the lower bound is after the upper; or the two are one value and either is
 *   exclusive.
 */
export interface OptionViolation<Option extends string> {
  /** The option that is wrong. */
  readonly option: Option;
  /** What is wrong with it. */
  readonly violation: 'OUT_OF_RANGE' | 'CONFLICT';
  /** The option it conflicts with, where {@link violation} is `CONFLICT`. */
  readonly other?: Option;
}

/** A violation with the words the factory refuses it in. */
export interface Refusal<Option extends string> {
  readonly violation: OptionViolation<Option>;
  readonly message: string;
}

export type Bound = 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

export interface Bounds<T> {
  readonly min?: T;
  readonly exclusiveMin?: T;
  readonly max?: T;
  readonly exclusiveMax?: T;
}

/** What a format's values are to its bounds. */
export interface Kind<T> {
  /** What keeps a value from being one, having thrown a `TypeError` for a field's type. */
  readonly fault: (value: T, name: string) => string | undefined;
  /** Negative, zero or positive as the first is before, the same as or after the second. */
  readonly order: (a: T, b: T) => number;
  /** The text of a value that is one. */
  readonly text: (value: T) => string;
  /** A frozen copy holding the fields of the type and no other. */
  readonly copy: (value: T) => T;
}

const NANO_DIGITS = 9;

/** The octets a call of `String.fromCharCode` is given at most. */
const CHUNK = 4096;

/**
 * The text a scanner reads: a string as it is, and octets as the characters of their values, one
 * a UTF-16 unit, so that an index into the one is the index into the other. Every character of
 * every form is ASCII, where an octet of UTF-8 is its character; an octet past ASCII is a
 * character past it, which no form holds, and is refused where it stands as any other is.
 * Undefined for what is neither.
 */
function textOf(text: string | Uint8Array): string | undefined {
  if (typeof text === 'string') {
    return text;
  }
  if (!(text instanceof Uint8Array)) {
    return undefined;
  }
  let out = '';
  for (let at = 0; at < text.length; at += CHUNK) {
    out += String.fromCharCode(...text.subarray(at, at + CHUNK));
  }
  return out;
}

/** @throws TypeError if `text` is neither a string nor a `Uint8Array` */
export function requireText(text: string | Uint8Array): string {
  const read = textOf(text);
  if (read === undefined) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
  return read;
}

/** What `scan` reads of `text` without explaining, or undefined for what is no text. */
export function scanned<T>(
  text: string | Uint8Array,
  scan: (text: string, explain: false) => T | undefined,
): T | undefined {
  const read = textOf(text);
  return read === undefined ? undefined : scan(read, false);
}

/** @throws TypeError if `options` is not an object */
export function requireOptions(options: unknown): void {
  if (typeof options !== 'object' || options === null) {
    throw new TypeError('options must be an object');
  }
}

/**
 * The bounds that conflict, in the order they are judged: both forms of the lower side, both of
 * the upper, then a range the two sides leave empty. Where a side has both forms the inclusive
 * one stands for it.
 *
 * @throws TypeError if a bound is not a value by its types
 */
export function boundConflicts<T>(bounds: Bounds<T>, kind: Kind<T>): Refusal<Bound>[] {
  const { min, exclusiveMin, max, exclusiveMax } = bounds;
  const out: Refusal<Bound>[] = [];
  const show = (value: T): string =>
    kind.fault(value, 'bound') === undefined ? kind.text(value) : 'a value out of its range';
  if (min !== undefined && exclusiveMin !== undefined) {
    out.push({
      violation: { option: 'MIN', violation: 'CONFLICT', other: 'EXCLUSIVE_MIN' },
      message: `min ${show(min)} and exclusiveMin ${show(exclusiveMin)} are both set, and a lower bound is one or the other`,
    });
  }
  if (max !== undefined && exclusiveMax !== undefined) {
    out.push({
      violation: { option: 'MAX', violation: 'CONFLICT', other: 'EXCLUSIVE_MAX' },
      message: `max ${show(max)} and exclusiveMax ${show(exclusiveMax)} are both set, and an upper bound is one or the other`,
    });
  }
  const lower = min ?? exclusiveMin;
  const upper = max ?? exclusiveMax;
  if (lower === undefined || upper === undefined) {
    return out;
  }
  const sign = kind.order(lower, upper);
  const exclusive = min === undefined || max === undefined;
  if (sign > 0 || (sign === 0 && exclusive)) {
    const lowerName = min !== undefined ? 'min' : 'exclusiveMin';
    const upperName = max !== undefined ? 'max' : 'exclusiveMax';
    out.push({
      violation: {
        option: min !== undefined ? 'MIN' : 'EXCLUSIVE_MIN',
        violation: 'CONFLICT',
        other: max !== undefined ? 'MAX' : 'EXCLUSIVE_MAX',
      },
      message:
        `${lowerName} ${show(lower)} and ${upperName} ${show(upper)} leave nothing between them: ` +
        (sign > 0
          ? 'the lower is after the upper'
          : 'they are one value, which an exclusive bound excludes'),
    });
  }
  return out;
}

/**
 * The bounds that are not values of the format, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`.
 *
 * @throws TypeError if a bound is not a value by its types
 */
export function boundsOutOfRange<T>(bounds: Bounds<T>, kind: Kind<T>): Refusal<Bound>[] {
  const out: Refusal<Bound>[] = [];
  const judge = (option: Bound, name: string, value: T | undefined): void => {
    const fault = value === undefined ? undefined : kind.fault(value, name);
    if (fault !== undefined) {
      out.push({ violation: { option, violation: 'OUT_OF_RANGE' }, message: fault });
    }
  };
  judge('MIN', 'min', bounds.min);
  judge('EXCLUSIVE_MIN', 'exclusiveMin', bounds.exclusiveMin);
  judge('MAX', 'max', bounds.max);
  judge('EXCLUSIVE_MAX', 'exclusiveMax', bounds.exclusiveMax);
  return out;
}

/**
 * `fractionDigits` where it is not an integer from 0 to 9.
 *
 * @throws TypeError if it is not a number
 */
export function fractionDigitsOutOfRange(
  fractionDigits: number | undefined,
): Refusal<'FRACTION_DIGITS'>[] {
  if (fractionDigits === undefined) {
    return [];
  }
  if (typeof fractionDigits !== 'number') {
    throw new TypeError('fractionDigits must be a number');
  }
  if (Number.isInteger(fractionDigits) && fractionDigits >= 0 && fractionDigits <= NANO_DIGITS) {
    return [];
  }
  return [
    {
      violation: { option: 'FRACTION_DIGITS', violation: 'OUT_OF_RANGE' },
      message: `fractionDigits is ${String(fractionDigits)}, outside 0 to 9, the fractional-second digits of a nanosecond`,
    },
  ];
}

/** The step a value's fraction of a second in nanoseconds must be a multiple of, 1 admitting all. */
export function fractionStep(fractionDigits: number | undefined): number {
  return fractionDigits === undefined ? 1 : 10 ** (NANO_DIGITS - fractionDigits);
}

/** The first bound `value` breaks, lower before upper, or undefined where each admits it. */
export function brokenBound<T>(
  value: T,
  bounds: Bounds<T>,
  order: (a: T, b: T) => number,
): Bound | undefined {
  const { min, exclusiveMin, max, exclusiveMax } = bounds;
  if (min !== undefined && order(value, min) < 0) {
    return 'MIN';
  }
  if (exclusiveMin !== undefined && order(value, exclusiveMin) <= 0) {
    return 'EXCLUSIVE_MIN';
  }
  if (max !== undefined && order(value, max) > 0) {
    return 'MAX';
  }
  return exclusiveMax !== undefined && order(value, exclusiveMax) >= 0
    ? 'EXCLUSIVE_MAX'
    : undefined;
}

/** The bounds set, each a frozen copy, so that what the caller holds is no part of the parser. */
export function resolvedBounds<T>(bounds: Bounds<T>, kind: Kind<T>): Bounds<T> {
  const { min, exclusiveMin, max, exclusiveMax } = bounds;
  return {
    ...(min === undefined ? {} : { min: kind.copy(min) }),
    ...(exclusiveMin === undefined ? {} : { exclusiveMin: kind.copy(exclusiveMin) }),
    ...(max === undefined ? {} : { max: kind.copy(max) }),
    ...(exclusiveMax === undefined ? {} : { exclusiveMax: kind.copy(exclusiveMax) }),
  };
}

/** The limit a bound sets, which is set where the bound was broken. */
export function limitOf<T>(bounds: Bounds<T>, bound: Bound): T | undefined {
  switch (bound) {
    case 'MIN':
      return bounds.min;
    case 'EXCLUSIVE_MIN':
      return bounds.exclusiveMin;
    case 'MAX':
      return bounds.max;
    case 'EXCLUSIVE_MAX':
      return bounds.exclusiveMax;
  }
}

/** The message of a constraint error: the value, the option it broke and the option's limit. */
export function refusal(constraint: string, value: string, limit: string): string {
  switch (constraint) {
    case 'FRACTION_DIGITS':
      return `${value} is not a whole number of 10^-${limit} seconds, as fractionDigits ${limit} requires`;
    case 'MIN':
      return `${value} is before min ${limit}`;
    case 'EXCLUSIVE_MIN':
      return `${value} is not after exclusiveMin ${limit}`;
    case 'MAX':
      return `${value} is after max ${limit}`;
    case 'EXCLUSIVE_MAX':
      return `${value} is not before exclusiveMax ${limit}`;
    default:
      return `${value} is not a multiple of multipleOf ${limit}`;
  }
}

/**
 * Refuses options no parser can be built with.
 *
 * @throws RangeError at the first of `refusals`, in its words
 */
export function requireNone(refusals: readonly Refusal<string>[]): void {
  const first = refusals[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
}
