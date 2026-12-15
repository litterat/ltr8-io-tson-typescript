/**
 * Parses and validates against the `temporal.date_type` constructor (§5.4's `!date` atom, RFC
 * 3339 `full-date`).
 *
 * **The text is the datetime library's to judge** (`datetime/index.ts`): four digits of year, two
 * of month and two of day, the day within its month, and nothing else, so no sign and no fifth
 * digit of year. A token that names no calendar date, a 29th of February in a year that is not a
 * leap year among them, is a {@link TsonAtomParseError}: it is not a value outside a bound, it is
 * no date.
 *
 * **The bounds are the library's too.** The body's `min`, `exclusive_min`, `max` and
 * `exclusive_max` are the options of a library parser built once, which judges a date read in
 * that order by the calendar (§5.5, §5.7).
 */

import { TsonAtomParseError } from '../../core/errors.js';
import { dateParser, dateText } from '../../datetime/index.js';
import type { DateType } from '../../schema/meta/atoms-temporal.js';
import type { PlainDate } from '../../value/types.js';
import type { AtomToken, AtomType } from '../contract.js';
import { boundsOf, chronologicalBound, coherent, limitOf } from './facets.js';
import { readDate, writeDate } from './host.js';
import { quote } from '../../unicode-units/index.js';

/**
 * Builds the `AtomType` for one fully-parameterised `date_type` instance. `typeRef` names the
 * type for error reporting, e.g. `'date'` for §5.4's unconstrained `date => !date_type {}`.
 *
 * `write` throws a `RangeError` for a host value that is no date, a year past 9999 or a day its
 * month does not have: there is no token to write, and text made from it would not read back.
 *
 * @throws TsonInternalError if the bounds admit no date, which the coherence check refuses
 */
export function createDateParser(typeRef: string, constraints: DateType): AtomType<PlainDate> {
  const parser = coherent(typeRef, () => dateParser(boundsOf(constraints, (bound) => bound)));

  function read(token: AtomToken): PlainDate {
    const text = token.text;
    const value = readDate(text);
    if (value === undefined) {
      throw new TsonAtomParseError(
        typeRef,
        `${quote(text)} is not a valid date -- expected RFC 3339 full-date, YYYY-MM-DD (§5.4)`,
        'an RFC 3339 full-date',
      );
    }
    const broken = parser.violation(value);
    if (broken !== undefined) {
      throw chronologicalBound(typeRef, text, broken, dateText(limitOf(parser.options, broken)));
    }
    return value;
  }

  return { read, write: writeDate };
}
