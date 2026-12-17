/**
 * The datetime library's limits on a span or a time, in the reference's words
 * (`SpanDiagnosticTest`, `TemporalDiagnosticTest`): a fraction finer than a nanosecond is a parse
 * error worded by its digits, a duration past its magnitude a validation error worded in seconds,
 * and a period outside its range a validation error naming the end it is past.
 */

import { describe, expect, it } from 'vitest';

import { createDateTimeParser } from '../src/atom/temporal/datetime.js';
import { createDurationParser } from '../src/atom/temporal/duration.js';
import { createPeriodParser } from '../src/atom/temporal/period.js';
import { createTimeParser } from '../src/atom/temporal/time.js';
import { TsonAtomParseError, TsonAtomValidationError } from '../src/core/errors.js';

const token = (text: string) => ({ text, form: 'unquoted' as const });

function refused(
  read: (text: string) => unknown,
  text: string,
  message: string,
  expected: string,
  kind: typeof TsonAtomParseError | typeof TsonAtomValidationError,
): void {
  let thrown: unknown;
  try {
    read(text);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(kind);
  expect((thrown as TsonAtomParseError).message).toBe(message);
  expect((thrown as TsonAtomParseError).expected).toBe(expected);
}

const duration = (text: string) =>
  createDurationParser('duration', { kind: 'duration_type' }).read(token(text));
const period = (text: string) =>
  createPeriodParser('period', { kind: 'period_type' }).read(token(text));
const time = (text: string) => createTimeParser('time', { kind: 'time_type' }).read(token(text));
const datetime = (text: string) =>
  createDateTimeParser('datetime', { kind: 'datetime_type' }).read(token(text));

const FINER = (atom: string, digits: number) =>
  `states ${String(digits)} fractional-second digits, where a ${atom} carries at most 9 -- one ` +
  'nanosecond is the finest resolution the value space admits (§5.5)';

describe('a fraction finer than a nanosecond', () => {
  it('is worded by its digits, for a duration, a time and a datetime', () => {
    refused(
      duration,
      'PT0.0000000001S',
      `"PT0.0000000001S" ${FINER('duration', 10)}`,
      'at most 9 fractional-second digits',
      TsonAtomParseError,
    );
    refused(
      duration,
      'P99999999999DT1.000000000000S',
      `"P99999999999DT1.000000000000S" ${FINER('duration', 12)}`,
      'at most 9 fractional-second digits',
      TsonAtomParseError,
    );
    refused(
      time,
      '24:00:00.1234567890Z',
      `"24:00:00.1234567890Z" ${FINER('time', 10)}`,
      'at most 9 fractional-second digits',
      TsonAtomParseError,
    );
    refused(
      datetime,
      '2025-02-30T10:15:30.000000000000Z',
      `"2025-02-30T10:15:30.000000000000Z" ${FINER('datetime', 12)}`,
      'at most 9 fractional-second digits',
      TsonAtomParseError,
    );
  });
});

describe('a duration past its magnitude', () => {
  it.each([
    'PT9223372036.854775808S',
    '-PT9223372036.854775808S',
    'P400000D',
    'P99999999999999999999999999W',
    'PT2562047H47M16.854775808S',
  ])('%s is worded in seconds', (text) => {
    refused(
      duration,
      text,
      `"${text}" is longer than 9223372036.854775807 seconds, the widest magnitude a duration ` +
        'carries -- a span this long is a calendar span (a period) or a quantity in a unit a ' +
        'schema names (§5.5)',
      'a magnitude of at most 9223372036.854775807 seconds',
      TsonAtomValidationError,
    );
  });
});

describe('a period outside its range', () => {
  it.each(['P2147483648M', '-P2147483649M', 'P178956971Y', 'P9999999999999999999999Y'])(
    '%s names the end it is past',
    (text) => {
      const negative = text.startsWith('-');
      refused(
        period,
        text,
        `"${text}" is a period of a number of months past ${negative ? '-2147483648' : '2147483647'}` +
          ', the end of the range a period carries -- a span this long is a quantity in a unit a ' +
          'schema names (§5.4)',
        negative ? '>= -P2147483648M' : '<= P2147483647M',
        TsonAtomValidationError,
      );
    },
  );
});
