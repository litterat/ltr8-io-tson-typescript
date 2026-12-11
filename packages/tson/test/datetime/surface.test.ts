import { describe, expect, it } from 'vitest';
import * as library from '../../src/datetime/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The orders, and the instant of a date-time.
        'compareDates',
        'compareTimes',
        'compareDateTimes',
        'dateTimeInstant',
        // A date.
        'parseDate',
        'tryParseDate',
        'isValidDate',
        'dateRefusal',
        'dateText',
        'dateParser',
        'dateOptionViolations',
        // A time of day with its offset.
        'parseTime',
        'tryParseTime',
        'isValidTime',
        'timeRefusal',
        'timeText',
        'timeParser',
        'timeOptionViolations',
        // A date-time.
        'parseDateTime',
        'tryParseDateTime',
        'isValidDateTime',
        'dateTimeRefusal',
        'dateTimeText',
        'dateTimeParser',
        'dateTimeOptionViolations',
        // A duration.
        'parseDuration',
        'tryParseDuration',
        'isValidDuration',
        'durationRefusal',
        'durationText',
        'durationParser',
        'durationOptionViolations',
        // A period.
        'parsePeriod',
        'tryParsePeriod',
        'isValidPeriod',
        'periodRefusal',
        'periodText',
        'periodParser',
        'periodOptionViolations',
        // A refusal.
        'DateTimeSyntaxError',
        'SpanSyntaxError',
        'DateTimeTextError',
        'SpanTextError',
        'DateConstraintError',
        'TimeConstraintError',
        'DateTimeConstraintError',
        'DurationConstraintError',
        'PeriodConstraintError',
      ].sort(),
    );
  });
});
