/**
 * Parses and validates against the `temporal.time_type` constructor (§5.4's `!time` atom, RFC
 * 3339 `full-time`).
 *
 * **The text is the datetime library's to judge** (`datetime/index.ts`): `HH:MM:SS`, an optional
 * fraction of one to nine digits, and a mandatory offset, `Z`, `z` or `±HH:MM`. A leap second,
 * second 60, is refused as §5.4 requires, and so is a fraction finer than a nanosecond. The
 * offset is read as written, to RFC 3339's `±23:59`.
 *
 * **The facets are the library's too**, the options of a library parser built once, judged in
 * its order: `fraction_digits`, then `min`, `exclusive_min`, `max`, `exclusive_max`.
 *
 * - **A bound compares the time of day in UTC** on [00:00:00, 24:00:00) (§5.5): the offset is a
 *   spelling, `10:00:00+01:00` ties with `09:00:00Z`, and the order wraps at midnight.
 * - **`fraction_digits` bounds the value, never the spelling** (§5.5). `fraction_digits: N`
 *   admits a value that is a whole number of 10^-N seconds, however many digits the token wrote:
 *   `12:00:00.500` is admitted under 1. The writer writes the fewest digits that state a value,
 *   so one that passes is written in at most N.
 *
 * **No `requireTimezone` facet exists**: RFC 3339 `full-time`, which this atom's `spec` pins,
 * already makes the offset mandatory, so a facet requiring it would be vacuous and one relaxing
 * it would widen the atom against its own pin (§5.5).
 */

import { timeRefusal } from '@ltr8/datetime';
import { TsonAtomParseError } from '../../core/errors.js';
import { timeParser, timeText } from '@ltr8/datetime';
import type { TimeType } from '../../schema/meta/atoms-temporal.js';
import type { PlainTime } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import {
  boundsOf,
  chronologicalBound,
  coherent,
  fractionLength,
  limitOf,
  offGrid,
} from './facets.js';
import { hostTime, libraryTime, readLibraryTime, writeTime, Z_READING } from './host.js';
import { quote } from '@ltr8/unicode-units';

/**
 * Builds the `AtomType` for one fully-parameterised `time_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'time'` for §5.4's unconstrained `time => !time_type {}`.
 *
 * `write` throws a `RangeError` for a host value that is no time, a field out of its range or an
 * offset beyond ±23:59: there is no token to write, and text made from it would not read back.
 *
 * @throws TsonInternalError if the facets admit no time, or `fraction_digits` is outside 0 to 9,
 *   which the coherence check refuses
 */
export function createTimeParser(typeRef: string, constraints: TimeType): AtomType<PlainTime> {
  const fractionDigits = constraints.fractionDigits;
  const parser = coherent(typeRef, () =>
    timeParser({
      ...boundsOf(constraints, (bound) => libraryTime(bound.time, bound.offsetSeconds / 60)),
      ...(fractionDigits === undefined ? {} : { fractionDigits: Number(fractionDigits) }),
    }),
  );

  function read(token: AtomToken): PlainTime {
    const text = token.text;
    const time = readLibraryTime(text);
    if (time === undefined) {
      // The library is asked why only once it has refused.
      const refused = timeRefusal(text);
      if (refused !== undefined && 'limit' in refused) {
        throw fractionLength(typeRef, text, refused.bound, refused.index ?? text.length, 'time');
      }
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid time -- expected RFC 3339 full-time, ` +
          'HH:MM:SS[.fraction](Z|+HH:MM) (§5.4)',
        'an RFC 3339 full-time',
      );
    }
    const broken = parser.violation(time);
    if (broken === 'FRACTION_DIGITS') {
      throw offGrid(typeRef, text, fractionDigits ?? 0n, ' (§5.5)');
    }
    if (broken !== undefined) {
      throw chronologicalBound(
        typeRef,
        text,
        broken,
        timeText(limitOf(parser.options, broken), Z_READING),
      );
    }
    return hostTime(time);
  }

  return { read, write: writeTime };
}
