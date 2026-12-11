/**
 * The dates and times of RFC 3339, and the durations of its Appendix A: a date, a time of day
 * with its offset, a date-time, and a span cut in two as XML Schema 1.1 cuts it, a duration that
 * is an exact length of time and a period that is a number of calendar months.
 *
 * Each is read from its text, a string or the octets of one, to a frozen plain value and written
 * back to it, by the strict form and nothing wider. A text refused says why and where, in the
 * error a read raises or as data with no error made, and a value whose fields hold what the form
 * does not write says why it has no text. A parser made with options also holds a value within
 * bounds, on a grid of the fraction of a second, or to a step. A time keeps its offset as it is
 * written, the unknown local offset included. Dates, times and date-times are ordered, and a
 * date-time answers its instant. Nothing here reads a clock or a time zone, and nothing adds a
 * span to a date.
 *
 * This is the whole surface, an explicit list.
 */

// The values, their orders, and the instant of a date-time.
export {
  compareDateTimes,
  compareDates,
  compareTimes,
  dateTimeInstant,
  type Duration,
  type EpochInstant,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
} from './values.js';

// A date.
export {
  dateOptionViolations,
  dateParser,
  dateRefusal,
  dateText,
  isValidDate,
  parseDate,
  tryParseDate,
  type DateOptions,
  type DateParser,
} from './dates.js';

// A time of day with its offset.
export {
  isValidTime,
  parseTime,
  timeOptionViolations,
  timeParser,
  timeRefusal,
  timeText,
  tryParseTime,
  type TimeOptions,
  type TimeParser,
} from './times.js';

// A date-time.
export {
  dateTimeOptionViolations,
  dateTimeParser,
  dateTimeRefusal,
  dateTimeText,
  isValidDateTime,
  parseDateTime,
  tryParseDateTime,
  type DateTimeOptions,
  type DateTimeParser,
} from './dateTimes.js';

// A duration: an exact length of time.
export {
  durationOptionViolations,
  durationParser,
  durationRefusal,
  durationText,
  isValidDuration,
  parseDuration,
  tryParseDuration,
  type DurationOptions,
  type DurationParser,
} from './durations.js';

// A period: a number of calendar months.
export {
  isValidPeriod,
  parsePeriod,
  periodOptionViolations,
  periodParser,
  periodRefusal,
  periodText,
  tryParsePeriod,
  type PeriodOptions,
  type PeriodParser,
} from './periods.js';

// Options no parser can be built with.
export { type OptionRule, type OptionViolation } from './options.js';

// Why and where a text was refused and which option refused a value, thrown and as data, and
// why a value has no text.
export {
  DateConstraintError,
  DateTimeConstraintError,
  DateTimeSyntaxError,
  DateTimeTextError,
  DurationConstraintError,
  PeriodConstraintError,
  SpanSyntaxError,
  SpanTextError,
  TimeConstraintError,
  type DateConstraint,
  type DateConstraintRefusal,
  type DateRefusal,
  type DateTimeConstraint,
  type DateTimeConstraintRefusal,
  type DateTimeRefusal,
  type DateTimeSyntaxReason,
  type DateTimeSyntaxRefusal,
  type DateTimeTextReason,
  type DurationConstraint,
  type DurationConstraintRefusal,
  type DurationRefusal,
  type PeriodConstraint,
  type PeriodConstraintRefusal,
  type PeriodRefusal,
  type SpanSyntaxReason,
  type SpanSyntaxRefusal,
  type SpanTextReason,
  type TimeConstraint,
  type TimeConstraintRefusal,
  type TimeRefusal,
} from './errors.js';
