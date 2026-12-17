/**
 * Parses and validates against the `temporal.datetime_type` constructor (§5.4's `!datetime`
 * atom, RFC 3339 `date-time = full-date "T" full-time`).
 *
 * **The text is the datetime library's to judge** (`datetime/index.ts`): a `date`, a `T` or a
 * `t`, and a `time`, each as its own atom reads it. A space in place of the `T` is refused: RFC
 * 3339's `date-time` names the separator, and a space is another profile's. A leap second and a
 * fraction finer than a nanosecond are refused as a `time`'s are, and the offset is read as
 * written, to RFC 3339's `±23:59`.
 *
 * **The facets are the library's too**, the options of a library parser built once, judged in
 * its order: `fraction_digits`, then `min`, `exclusive_min`, `max`, `exclusive_max`. A bound
 * compares the instant on the UTC timeline alone, so two spellings of one instant tie (§5.5), and
 * `fraction_digits` bounds the value and never the spelling, as `time.ts` states in full.
 */

import { dateTimeRefusal } from '@ltr8/datetime';
import { TsonAtomParseError } from '../../core/errors.js';
import { dateTimeParser, dateTimeText } from '@ltr8/datetime';
import type { DateTimeType } from '../../schema/meta/atoms-temporal.js';
import type { PlainDateTime } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import {
  boundsOf,
  chronologicalBound,
  coherent,
  fractionLength,
  limitOf,
  offGrid,
} from './facets.js';
import {
  hostDateTime,
  libraryTime,
  readLibraryDateTime,
  writeDateTime,
  Z_READING,
} from './host.js';
import { quote } from '@ltr8/unicode-units';

/**
 * Builds the `AtomType` for one fully-parameterised `datetime_type` instance. `typeRef` names
 * the type for error reporting, e.g. `'datetime'` for §5.4's unconstrained
 * `datetime => !datetime_type {}`.
 *
 * `write` throws a `RangeError` for a host value that is no datetime, a field out of its range,
 * a year past 9999 or an offset beyond ±23:59 among them: there is no token to write, and text
 * made from it would not read back.
 *
 * @throws TsonInternalError if the facets admit no datetime, or `fraction_digits` is outside 0 to
 *   9, which the coherence check refuses
 */
export function createDateTimeParser(
  typeRef: string,
  constraints: DateTimeType,
): AtomType<PlainDateTime> {
  const fractionDigits = constraints.fractionDigits;
  const parser = coherent(typeRef, () =>
    dateTimeParser({
      ...boundsOf(constraints, (bound) => ({
        ...bound.date,
        ...libraryTime(bound.time, bound.offsetSeconds / 60),
      })),
      ...(fractionDigits === undefined ? {} : { fractionDigits: Number(fractionDigits) }),
    }),
  );

  function read(token: AtomToken): PlainDateTime {
    const text = token.text;
    const dateTime = readLibraryDateTime(text);
    if (dateTime === undefined) {
      // The library is asked why only once it has refused.
      const refused = dateTimeRefusal(text);
      if (refused !== undefined && 'limit' in refused) {
        throw fractionLength(
          typeRef,
          text,
          refused.bound,
          refused.index ?? text.length,
          'datetime',
        );
      }
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid datetime -- expected RFC 3339 date-time, ` +
          'YYYY-MM-DDTHH:MM:SS[.fraction](Z|+HH:MM) (§5.4)',
        'an RFC 3339 date-time',
      );
    }
    const broken = parser.violation(dateTime);
    if (broken === 'FRACTION_DIGITS') {
      throw offGrid(typeRef, text, fractionDigits ?? 0n, ' (§5.5)');
    }
    if (broken !== undefined) {
      throw chronologicalBound(
        typeRef,
        text,
        broken,
        dateTimeText(limitOf(parser.options, broken), Z_READING),
      );
    }
    return hostDateTime(dateTime);
  }

  return { read, write: writeDateTime };
}
