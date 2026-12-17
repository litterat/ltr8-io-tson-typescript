/**
 * Parses and validates against meta's `period_type` constructor (§5.4's `!period` atom): a
 * calendar span, as a signed whole number of months.
 *
 * **The text is the datetime library's to judge** (`datetime/index.ts`): an optional `-`, `P`,
 * and a `Y` component, an `M` component, or both in that order, with no D, W or T part and no
 * fraction.
 *
 * **The value space is a signed 32-bit number of months**, -2^31 to 2^31 - 1, the library's
 * range. A token that is not shaped like a period is a {@link TsonAtomParseError}; one that is
 * and whose months, summed from the `Y` and the `M`, are outside the range is a
 * {@link TsonAtomValidationError}, as a duration past its magnitude is (§5.4): the range is
 * fixed, so a processor whose own type would hold more rejects the token all the same, and a
 * document means the same whoever reads it. The library tells the two apart by its reason.
 *
 * **The facets are judged here**, on the months and never the written form (§5.5, §5.7), in the
 * order `min`, `exclusive_min`, `max`, `exclusive_max`, then `multiple_of`, which tests the
 * magnitude with the sign ignored. The body's bounds and step are read under `period`'s own atom
 * at schema load, so `PeriodType` holds the months this module compares against. No
 * `fraction_digits` facet: a month count has no fraction to bound.
 */

import {
  TsonAtomParseError,
  TsonAtomValidationError,
  TsonInternalError,
} from '../../core/errors.js';
import { periodParser } from '@ltr8/datetime';
import { lengthRefusal } from '../../core/limits.js';
import { SPAN_MAX_LENGTH } from './duration.js';
import type { PeriodType } from '../../schema/meta/atoms-temporal.js';
import type { TsonPeriod } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { offStep, spanBound, type Bound } from './facets.js';
import { writePeriodMonths } from './host.js';
import { quote } from '@ltr8/unicode-units';

/**
 * What reads a period's form, at the library's default length: a longer text is refused under
 * §9.1, as no schema states a period's length.
 */
const FORM = periodParser();

/** The first bound `months` breaks, lower before upper, or undefined where each admits it. */
function brokenBound(months: bigint, constraints: PeriodType): Bound | undefined {
  const { min, exclusiveMin, max, exclusiveMax } = constraints;
  if (min !== undefined && months < min) return 'MIN';
  if (exclusiveMin !== undefined && months <= exclusiveMin) return 'EXCLUSIVE_MIN';
  if (max !== undefined && months > max) return 'MAX';
  return exclusiveMax !== undefined && months >= exclusiveMax ? 'EXCLUSIVE_MAX' : undefined;
}

/**
 * Builds the `AtomType` for one fully-parameterised `period_type` instance -- `period` (§5.4).
 * `constraints` defaults to the unconstrained body so an unconstrained caller need not spell
 * `{ kind: 'period_type' }` out, the one asymmetry from {@link createDurationParser}'s own
 * required parameter.
 *
 * `write` throws a `RangeError` for a host value whose months are outside the range: it is no
 * period, and text made from it would not read back.
 */
export function createPeriodParser(
  typeRef: string,
  constraints: PeriodType = { kind: 'period_type' },
): AtomType<TsonPeriod> {
  function validate(months: bigint, text: string): void {
    const broken = brokenBound(months, constraints);
    if (broken !== undefined) {
      const limit = {
        MIN: constraints.min,
        EXCLUSIVE_MIN: constraints.exclusiveMin,
        MAX: constraints.max,
        EXCLUSIVE_MAX: constraints.exclusiveMax,
      }[broken];
      throw spanBound(typeRef, text, broken, writePeriodMonths(limit ?? 0n));
    }
    const { multipleOf } = constraints;
    if (multipleOf !== undefined) {
      const magnitude = months < 0n ? -months : months;
      const step = multipleOf < 0n ? -multipleOf : multipleOf;
      if (magnitude % step !== 0n) {
        throw offStep(typeRef, text, writePeriodMonths(multipleOf));
      }
    }
  }

  function parse(text: string): bigint {
    const period = FORM.tryParse(text);
    if (period !== undefined) return BigInt(period.months);
    // The library is asked why only once it has refused, and makes no error of its own.
    const refused = FORM.refusal(text);
    if (refused === undefined) {
      throw new TsonInternalError(`'${typeRef}': a text refused has no refusal`);
    }
    if ('constraint' in refused) {
      throw lengthRefusal('datetime', 'period', refused.bound ?? SPAN_MAX_LENGTH);
    }
    // MONTHS_RANGE is §5.4's range of a period, a type rule here, and the library's limit.
    if ('limit' in refused && refused.limit === 'MONTHS_RANGE') {
      throw new TsonAtomValidationError(
        typeRef,
        `${quote(text)} is a period of a number of months outside -2147483648 to 2147483647, the ` +
          'range a period carries -- a span this long is a quantity in a unit a schema names ' +
          '(§5.4)',
        '>= -P2147483648M and <= P2147483647M',
      );
    }
    throw new TsonAtomParseError(
      typeRef,
      `${quote(text)} is not a valid period -- expected P with a Y component, an M component, or ` +
        'both in that order, and no D, W, T part or fraction (§5.4)',
      'a period',
    );
  }

  function read(token: AtomToken): TsonPeriod {
    const text = token.text;
    const months = parse(text);
    validate(months, text);
    return { months };
  }

  function write(value: TsonPeriod): string {
    return writePeriodMonths(value.months);
  }

  return { read, write };
}
