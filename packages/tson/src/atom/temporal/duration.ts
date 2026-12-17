/**
 * Parses and validates against meta's `duration_type` constructor (§5.4's `!duration` atom).
 *
 * **The text is the datetime library's to judge** (`datetime/index.ts`): RFC 3339 Appendix A's
 * `dur-date`, `dur-time` and `dur-week` with no `Y` or month-`M` component, an optional leading
 * `-`, a fraction on the seconds alone, any of D, H, M and S omitted and at least one present,
 * and the week form standing alone. A `T` is followed by a component, as `dur-time` has it, so
 * `P1DT` is no duration.
 *
 * **The value space is a signed exact count of nanoseconds, of magnitude at most 2^63 - 1**
 * (§5.4), about 292 years, stated as a magnitude so that negating an admitted duration yields an
 * admitted one. A token that is not shaped like a duration is a {@link TsonAtomParseError}; one
 * that is and whose magnitude is past the ceiling is a {@link TsonAtomValidationError}, which
 * §5.4 makes it: the token names a real span, longer than this value space carries. The library
 * tells the two apart by its reason.
 *
 * **The facets are the library's too**, the options of a library parser built once, judged on
 * the value and never the written form (§5.5, §5.7) in its order: `fraction_digits`, a whole
 * number of 10^-N seconds; then `min`, `exclusive_min`, `max`, `exclusive_max`, which compare
 * signed values; then `multiple_of`, which tests the magnitude with the sign ignored. The body's
 * bounds and step are read under `duration`'s own atom at schema load, so `DurationType` holds
 * the nanoseconds this module hands to the library.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import { durationParser, durationText, type Duration } from '@ltr8/datetime';
import { libraryLimitRefusal } from '../../core/limits.js';
import type { DurationType } from '../../schema/meta/atoms-temporal.js';
import type { TsonDuration } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { boundsOf, coherent, limitOf, offGrid, offStep, spanBound } from './facets.js';
import { writeDurationNanoseconds } from './host.js';
import { quote } from '@ltr8/unicode-units';

/** 2^63 - 1: the widest nanosecond magnitude a duration carries (§5.4). */
const MAX_DURATION_NANOSECONDS = 9_223_372_036_854_775_807n;

/**
 * TRIAL: the longest text the datetime library reads as a span, its ceiling for `maxLength`; it
 * reads 64 code points where it is given none, and exports neither figure.
 */
export const SPAN_MAX_LENGTH = 512;

/** What reads a duration's form, of any length the library reads. */
const FORM = durationParser({ maxLength: SPAN_MAX_LENGTH });

function ofNanoseconds(nanoseconds: bigint): Duration {
  return { nanoseconds };
}

/**
 * Builds the `AtomType` for one fully-parameterised `duration_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'duration'` for §5.4's unconstrained `duration => !duration_type
 * {}`.
 *
 * `write` throws a `RangeError` for a host value whose magnitude is past 2^63 - 1 nanoseconds:
 * it is no duration, and text made from it would not read back.
 *
 * @throws TsonInternalError if the facets admit no duration, a bound or the step is past the
 *   magnitude, the step is not greater than zero, or `fraction_digits` is outside 0 to 9, which
 *   the coherence check refuses
 */
export function createDurationParser(
  typeRef: string,
  constraints: DurationType,
): AtomType<TsonDuration> {
  const { fractionDigits, multipleOf } = constraints;
  const parser = coherent(typeRef, () =>
    durationParser({
      ...boundsOf(constraints, ofNanoseconds),
      ...(fractionDigits === undefined ? {} : { fractionDigits: Number(fractionDigits) }),
      ...(multipleOf === undefined ? {} : { multipleOf: ofNanoseconds(multipleOf) }),
    }),
  );

  function notOfTheForm(text: string): TsonAtomParseError {
    return new TsonAtomParseError(
      typeRef,
      `${quote(text)} is not a valid duration -- expected the RFC 3339 Appendix A dur-date/dur-time/` +
        'dur-week form without a Y or month-M component (a month is a period, a minute is PT1M), ' +
        'the week form standing alone, uppercase designators only, and at least one designator ' +
        'present (§5.4)',
      'a duration',
    );
  }

  function parse(text: string): Duration {
    const duration = FORM.tryParse(text);
    if (duration !== undefined) return duration;
    // The library is asked why only once it has refused, and makes no error of its own.
    const refused = FORM.refusal(text);
    if (refused === undefined) {
      throw new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
    }
    if ('constraint' in refused) {
      // FORM states no option but the length, so this is the library's own bound.
      throw libraryLimitRefusal('datetime', refused.constraint, SPAN_MAX_LENGTH, typeRef);
    }
    // MAGNITUDE is §5.4's range of a duration, a type rule here, and the library's limit.
    if ('limit' in refused && refused.limit === 'MAGNITUDE') {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is longer than ${MAX_DURATION_NANOSECONDS.toString()} nanoseconds, the widest ` +
          'magnitude a duration carries -- a span this long is a calendar span (a period) or a ' +
          'quantity in a unit a schema names (§5.4)',
        `a magnitude of at most ${MAX_DURATION_NANOSECONDS.toString()} nanoseconds`,
      );
    }
    throw notOfTheForm(text);
  }

  function read(token: AtomToken): TsonDuration {
    const text = token.text;
    const duration = parse(text);
    const broken = parser.violation(duration);
    if (broken === 'FRACTION_DIGITS') {
      throw offGrid(typeRef, text, fractionDigits ?? 0n, '');
    }
    if (broken === 'MULTIPLE_OF') {
      throw offStep(typeRef, text, writeDurationNanoseconds(multipleOf ?? 0n));
    }
    if (broken === 'MIN_LENGTH' || broken === 'MAX_LENGTH') {
      throw new TsonInternalError(`'${typeRef}': a value was refused for a length`);
    }
    if (broken !== undefined) {
      throw spanBound(typeRef, text, broken, durationText(limitOf(parser.options, broken)));
    }
    return { nanoseconds: duration.nanoseconds };
  }

  function write(value: TsonDuration): string {
    return writeDurationNanoseconds(value.nanoseconds);
  }

  return { read, write };
}
