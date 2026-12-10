# datetime: the questions, and what this port calls them

The library is `packages/tson/src/datetime/`, the TypeScript counterpart of the Java
`ltr8-datetime` (`io.ltr8.datetime`): RFC 3339's `full-date`, `full-time` and `date-time`, and its
Appendix A `duration` cut in two as XML Schema 1.1 cuts it, a duration (an exact length of time)
and a period (a number of calendar months).

Every index is a UTF-16 unit, as the Java's is. It is also the code point's: a refusal is at or
before the first character that is not of the form, and every character of the form is ASCII.

## The values

| Question                                    | Java                                                 | TypeScript                                                                                      |
| ------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A calendar date                             | `java.time.LocalDate`, the JDK's                     | `PlainDate`: `{ year, month, day }`                                                             |
| A time of day with its offset               | `java.time.OffsetTime`, the JDK's                    | `OffsetTime`: `{ hour, minute, second, millisecond, microsecond, nanosecond, offsetMinutes }`   |
| A date-time with its offset                 | `java.time.OffsetDateTime`, the JDK's                | `OffsetDateTime`: the fields of a `PlainDate` and of an `OffsetTime`, flat                      |
| An exact length of time                     | `java.time.Duration`, the JDK's                      | `Duration`: `{ nanoseconds }`, a `bigint` of magnitude at most 2^63 - 1                         |
| A number of calendar months                 | `java.time.Period` with no days, the JDK's           | `Period`: `{ months }`, an integer of 32 bits, signed                                           |
| The order of two dates                      | `LocalDate.compareTo`, the JDK's                     | `compareDates(a, b)`                                                                            |
| The order of two times, by time of day, UTC | none public: `TimeParser` orders its bounds this way | `compareTimes(a, b)`                                                                            |
| The order of two date-times, by instant     | `OffsetDateTime.toInstant().compareTo`, the JDK's    | `compareDateTimes(a, b)`                                                                        |
| The instant of a date-time                  | `OffsetDateTime.toInstant()`, the JDK's              | `dateTimeInstant(dateTime)` → `EpochInstant`: `{ epochMilliseconds, epochNanoseconds }`         |
| Equality                                    | `equals`, the JDK's                                  | field by field for the same spelling; `compare…(a, b) === 0` for the same date, time or instant |

A value read is frozen. A value a caller makes is any object of the fields, frozen or not.

## Reading and writing

| Question                             | Java                                             | TypeScript                                                             |
| ------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------- |
| A date from its text, or a refusal   | `Dates.parse(text)`                              | `parseDate(text)`                                                      |
| A date from its text, or nothing     | `Dates.tryParse(text)` → `Optional`              | `tryParseDate(text)` → `PlainDate \| undefined`                        |
| Whether a text is a date             | `Dates.isValid(text)`                            | `isValidDate(text)`                                                    |
| The text of a date                   | `Dates.text(date)`                               | `dateText(date)`                                                       |
| The same four of a time              | `Times.parse`, `tryParse`, `isValid`, `text`     | `parseTime`, `tryParseTime`, `isValidTime`, `timeText`                 |
| The same four of a date-time         | `DateTimes.parse`, `tryParse`, `isValid`, `text` | `parseDateTime`, `tryParseDateTime`, `isValidDateTime`, `dateTimeText` |
| The same four of a duration          | `Durations.parse`, `tryParse`, `isValid`, `text` | `parseDuration`, `tryParseDuration`, `isValidDuration`, `durationText` |
| The same four of a period            | `Periods.parse`, `tryParse`, `isValid`, `text`   | `parsePeriod`, `tryParsePeriod`, `isValidPeriod`, `periodText`         |
| A part of a text, `(text, from, to)` | an overload of each of the three readers         | none: `text.slice(from, to)`                                           |

## A configured parser

| Question                             | Java                                                                 | TypeScript                                                                                            |
| ------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| A parser with options                | `Dates.parser()` → `DateParser.Builder`, `build()`; the same of each | `dateParser(options)`, `timeParser`, `dateTimeParser`, `durationParser`, `periodParser`               |
| The bounds                           | `min`, `exclusiveMin`, `max`, `exclusiveMax` on each builder         | `min`, `exclusiveMin`, `max`, `exclusiveMax` in each options object                                   |
| The most fraction digits of a second | `fractionDigits(int)` on a time, date-time and duration              | `fractionDigits`, on the same three                                                                   |
| A step every value is a multiple of  | `multipleOf` on a duration and a period                              | `multipleOf`, on the same two                                                                         |
| Reading under the options            | `parse`, `tryParse`, `isValid` of the parser                         | `parse`, `tryParse`, `isValid` of the parser                                                          |
| The option a value breaks            | `violation(value)` → `Optional<Constraint>`                          | `violation(value)` → the constraint's name, or `undefined`                                            |
| The options a parser was built with  | `min()`, `exclusiveMin()`, … one accessor each                       | `options`, frozen                                                                                     |
| The parser with no option            | `DateParser.ANY` and its like                                        | `dateParser()`, or the top-level functions                                                            |
| Options no parser can be built with  | `IllegalArgumentException` from `build()`, at the first              | `dateOptionViolations(options)` and its like, every one; the factory throws `RangeError` at the first |

## Refusals

| Question                                  | Java                                                             | TypeScript                                                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A text that is no date, time or date-time | `DateTimeSyntaxException`: `reason()`, `index()`, `detail()`     | `DateTimeSyntaxError extends SyntaxError`: `reason`, `index`, `detail`                                                                                                   |
| Its reasons                               | `DateTimeSyntaxException.Reason`, fourteen                       | `DateTimeSyntaxReason`, the same fourteen names as strings                                                                                                               |
| A text that is no duration or period      | `SpanSyntaxException`: `reason()`, `index()`, `detail()`         | `SpanSyntaxError extends SyntaxError`: `reason`, `index`, `detail`                                                                                                       |
| Its reasons                               | `SpanSyntaxException.Reason`, ten                                | `SpanSyntaxReason`, the same ten names as strings                                                                                                                        |
| A value the options refuse                | `DateConstraintException`: `constraint()`, `date()`; and of each | `DateConstraintError extends RangeError`: `constraint`, `date`; and `TimeConstraintError`, `DateTimeConstraintError`, `DurationConstraintError`, `PeriodConstraintError` |
| A value with no text                      | `DateTimeTextException`, `SpanTextException`, each a `reason()`  | `RangeError`                                                                                                                                                             |
| An argument of the wrong type             | the compiler's                                                   | `TypeError` from `parse…`, `…Text`, a factory and `violation`; `tryParse…` answers `undefined` and `isValid…` `false`                                                    |

## What is not done

- **A configured parser is not compared with the Java by running both.** The unconfigured
  readers and writers were: 200,171 texts (the Java tests' tables and a fuzz) through the Java's
  jar and through this library, with the verdict, reason, index, value, written text and detail
  compared. 195,049 were the same; 4,473 differ by the offset question below and 649 by the `T`
  question below; none differ otherwise. The comparison is a script outside the repository and
  is not a test. The parsers with options are held by the Java's test cases alone, ported.
- **Four kinds of the Java's tests are not ported**: the allocation tests (`AllocationProbe`,
  `DateTimeParseAllocationTest`, `SpanParseAllocationTest`), `CharSequenceInputTest`, the
  comparisons with `java.time`'s own readers and the readers this library replaced
  (`EquivalenceTest`, `SpanEquivalenceTest`, `LegacyDateTimeReads`, `LegacySpanReads`), and the
  fuzz of a parser's options against those (`ConstraintEquivalenceTest`,
  `SpanConstraintEquivalenceTest`). Each tests the JVM or needs a second implementation.
- **One host.** The six gates ran on one Node 24. The library reads no Unicode data.
- **No document outside the library names it.** `CLAUDE.md` and `STATUS.md` are not edited
  (see "Integration").

## When the oldest runtime has `Temporal`, do the values become `Temporal`'s?

- **Java:** the values are `java.time`'s: `LocalDate`, `OffsetTime`, `OffsetDateTime`,
  `Duration`, `Period`.
- **Here:** frozen plain data under `Temporal`'s property names with `Temporal`'s meanings, so
  `Temporal.PlainDate.from(date)`, `Temporal.PlainTime.from(time)`,
  `Temporal.PlainDateTime.from(dateTime)` and `Temporal.Duration.from(period)` each take the
  value as it is, and `Temporal.Instant.fromEpochNanoseconds(dateTimeInstant(dateTime).epochNanoseconds)`
  is its instant. Three things are not `Temporal`'s. The fraction of a second is three fields of
  0 to 999 (`millisecond`, `microsecond`, `nanosecond`), which is `Temporal`'s and is not the one
  count of nanoseconds `java.time` and TSON hold. The offset is `offsetMinutes`, a number, because
  `Temporal` has no time of day with an offset and no date-time with an offset that is not a
  `ZonedDateTime`, whose offset is a string and whose zone is more than RFC 3339 states. A
  duration is `{ nanoseconds: bigint }` and not `Temporal.Duration`'s ten fields, because the
  value is one exact count and `Temporal.Duration` is a spelling: `PT90M` and `PT1H30M` are two
  `Temporal.Duration`s.
- **Why:** Node 24 has no `Temporal`, and `Date` holds neither an offset nor a nanosecond.
- **Needs:** a decision, when `Temporal` is in every runtime admitted: keep the plain values
  (every `Temporal` type takes them), or return `Temporal.PlainDate` for a date and keep the
  library's own for the three `Temporal` has no type for. A change of a value's type is a major
  version.

## Is an offset beyond ±18:00 kept as written?

- **Java:** `Times.parse` and `DateTimes.parse` admit an offset to `±23:59` and, because
  `java.time.ZoneOffset` ends at `±18:00`, return a wider one at UTC: `10:00:00+19:00` is the
  `OffsetTime` `15:00Z`, and the written offset is gone. One result has no text:
  `DateTimes.parse("0000-01-01T00:00:00+20:00")` is a date-time of year -1, which
  `DateTimes.text` refuses with `DateTimeTextException` (`YEAR`).
- **Here:** `offsetMinutes` is -1439 to 1439 and a text is read as written:
  `parseTime('10:00:00+19:00')` has `hour: 10`, `offsetMinutes: 1140`, and is written back as
  read. The order and the instant are the Java's: the same time of day in UTC, the same instant.
- **Why:** RFC 3339's `time-numoffset = ("+" / "-") time-hour ":" time-minute` admits to
  `23:59`, and a value that keeps what was written reads back; the 18 hours are the JDK's.
- **Needs:** a ruling for the ports: the offset as written (here), or at UTC (the Java).

## Is `P1DT`, a `T` with no component after it, a duration?

- **Java:** `Durations.parse("P1DT")` is one day; `SpanGrammar` admits a trailing `T` after a
  day and says so, as wider than RFC 3339 and XML Schema. `PT` and `-PT` are refused (`EMPTY`).
- **Here:** refused: `SpanSyntaxError`, reason `END`, index the text's length, expecting a digit.
  So a text the Java refuses for another reason after a trailing `T` has that reason first here:
  `P400000DT` is `MAGNITUDE` in the Java and `END` here.
- **Why:** RFC 3339 Appendix A: `dur-time = "T" (dur-hour / dur-minute / dur-second)`, and XML
  Schema's `duTimeFrag` is the same: a `T` is followed by a component. The brief makes the RFC
  right where the two differ.
- **Needs:** a ruling for the ports. TSON here refused `P1DT` before this work and still does;
  the Java TSON reads it as one day, and its `SPEC-FEEDBACK.md` (10) asks the specification to
  make it an error.

## Is `PT1H30S`, hours then seconds with no minutes between, a duration?

- **Java:** admitted, as each of `D`, `H`, `M`, `S` may be absent.
- **Here:** admitted, as the Java.
- **Why:** RFC 3339 Appendix A's ABNF, read to the letter, refuses it:
  `dur-hour = 1*DIGIT "H" [dur-minute]` and `dur-minute = 1*DIGIT "M" [dur-second]`, so seconds
  follow minutes alone. XML Schema's `dayTimeDuration`, which the library's cut is stated in,
  admits it, as does ISO 8601, which the appendix collects and is informative. TSON read it
  before this work and its specification states "any of D, H, M and S omitted". This is the one
  place the port follows the Java where the RFC's letter differs.
- **Needs:** a ruling: XML Schema's reading (here, the Java) or the ABNF's letter. The Java
  TSON's `SPEC-FEEDBACK.md` (10) takes the first as intended.

## A leap second and a tenth fraction digit are refused, where RFC 3339 admits both

- **Java:** `23:59:60` is refused (`LEAP_SECOND`), and a fraction of more than nine digits
  (`FRACTION_LENGTH`): no `java.time` value holds either. A space for the `T` is refused
  (`SEPARATOR`); `t` and `z` are read.
- **Here:** the same, each with the Java's reason and index.
- **Why:** RFC 3339 has `time-second = 2DIGIT ; 00-58, 00-59, 00-60` and
  `time-secfrac = "." 1*DIGIT`. The brief names these as answers to port. A value here could
  hold second 60 only by ceasing to be a `Temporal.PlainTime`'s fields.
- **Needs:** none: recorded as a difference from the RFC that the Java and this port share.

## Is a period held to 32 bits of months?

- **Java:** `java.time.Period`, whose months of years and months together are an `int`:
  `Periods.parse("P2147483648M")` is refused (`MONTHS_RANGE`).
- **Here:** the same: `months` is an integer from -2147483648 to 2147483647, and the reason and
  index are the Java's.
- **Why:** the range is the JDK's, not the form's: neither RFC 3339 nor XML Schema bounds it. A
  JavaScript `number` holds a whole count to 2^53 and a `bigint` any.
- **Needs:** a ruling for the ports: the Java's range everywhere, or a wider one. TSON here
  holds a period as a `bigint` of any size (see "TSON reads a period past 32 bits").

## The order of two values and the instant of a date-time are on the surface

- **Java:** none of its own: `compareTo`, `toInstant` and `equals` are `java.time`'s. The order
  a `TimeParser` compares its bounds in, the time of day in UTC wrapping at midnight, is private.
- **Here:** `compareDates`, `compareTimes`, `compareDateTimes` (each -1, 0 or 1, and a
  `RangeError` for a value that is none) and `dateTimeInstant`.
- **Why:** plain data has no methods, and a caller of a parser with bounds needs the order the
  bounds are judged in. TSON's equality needs the instant.
- **Needs:** confirmation that the four are the surface of every port whose values are not its
  platform's.

## What does `<x>Text` throw for a value with no text?

- **Java:** `DateTimeTextException` (`YEAR`, `OFFSET_SECONDS`) and `SpanTextException`
  (`MAGNITUDE`, `DAYS`, `MONTHS_RANGE`), because a `java.time` value can be one the form does
  not spell.
- **Here:** a `RangeError` whose message names the field and its range
  (`date.day is 30, not an integer from 1 to 28`), and a `TypeError` for a field of the wrong
  type. No class and no reason.
- **Why:** a value of the library's types that is in range always has a text. What remains is an
  object that is not a value, which is an argument error.
- **Needs:** none, unless a port's caller must route on why: then a class with the Java's
  reasons.

## Every violation of a set of options is listed

- **Java:** `build()` throws `IllegalArgumentException` at the first and lists none.
- **Here:** `<x>OptionViolations(options)` returns each as
  `{ option, violation: 'OUT_OF_RANGE' | 'CONFLICT', other? }`, in the order the Java's
  `build()` checks: for a date, time and date-time, each bound that is no value, then the bounds
  that conflict, then `fractionDigits`; for a duration, the conflicts, `fractionDigits`, a
  `multipleOf` not above zero, then each bound and step past the magnitude; for a period, each
  bound and step out of range, the conflicts, then a `multipleOf` not above zero.
- **Why:** the brief's family rule. The names `OUT_OF_RANGE` and `CONFLICT` are this port's: the
  Java has no constant to take them from.
- **Needs:** the two names confirmed or replaced, for the six libraries together.

## The wording of a refusal is not the Java's where the Java names the JDK

- **Java:** two details name `java.time` ("the finest resolution java.time holds", "which no
  java.time value holds"); a constraint's message shows the values by `toString`
  (`2026-01-01T00:00Z`); the character shown at an index is the UTF-16 unit's.
- **Here:** "the finest resolution a value holds", "which no value holds"; the values by their
  RFC 3339 text; the character shown is the code point's, so a character outside the Basic
  Multilingual Plane is `U+1F600` and not half of it. Every other detail is the Java's, word for
  word.
- **Why:** the reason, index and constraint are the contract; the message is for reading.
- **Needs:** none: recorded as a difference.

## TSON refuses an offset beyond ±18:00 by a step of its own

- **Java:** the Java TSON at `main` reads `10:15:30+19:00`, at UTC as its library does, and its
  `SPEC-FEEDBACK.md` (8) asks the specification to say that no processor refuses a token for an
  offset its host does not hold.
- **Here:** refused as before this work, a parse error with the same message, by a step in
  `atom/temporal/host.ts` on the value the library reads; a schema bound in such an offset is
  refused as before; `write` throws a `RangeError` for a host value in one. The existing test
  `atom-time.test.ts` ("rejects an offset beyond ±18:00") requires the refusal, and
  `UtcOffset.totalMinutes` is documented as -1080 to 1080.
- **Why:** TSON's behaviour does not change without the Java TSON's or a test's warrant, and the
  test stands.
- **Needs:** a ruling: TSON follows the Java TSON, or keeps the bound.

## TSON reads a period past 32 bits by a step of its own

- **Java:** the Java TSON refuses `P2147483648M` as a limit exceeded (`AtomLimitException`,
  its `CONFORMANCE.md` and `SPEC-FEEDBACK.md` 11).
- **Here:** read, as before this work: `TsonPeriod.months` is a `bigint` of any size. Where the
  library refuses a token for `MONTHS_RANGE` alone, which it does only once the form is whole,
  `host.ts` sums the digits; it writes a count past the library's itself; and `period.ts` judges
  `min`, `max` and `multiple_of` in `bigint` rather than by a library parser.
- **Why:** the specification states no range, and TSON's behaviour does not change without
  warrant.
- **Needs:** a ruling: TSON holds a period to 32 bits and refuses as the Java TSON does, which
  removes the step, or keeps every whole number.

## A duration's facets are judged in the library's order

- **Java:** the Java TSON judges `fraction_digits`, then the bounds, then `multiple_of`, its
  library's order.
- **Here:** before: the bounds, then `multiple_of`, then `fraction_digits`. After:
  `fraction_digits`, then the bounds, then `multiple_of`. A value that breaks one facet is
  refused with the same message as before; a value that breaks two is refused for the other of
  them (`PT1M0.5S` under `min: PT1H`, `fraction_digits: 0` was below the minimum and is now off
  the grid). The diagnostic's code and category are the same.
- **Why:** the facets are a library parser's options, and the order is the Java TSON's.
- **Needs:** none: recorded as a change.

## A schema's duration bound past 2^63 - 1 nanoseconds is refused when the schema loads

- **Java:** the Java TSON's coherence check refuses such a bound.
- **Here:** before: `!duration ^ { max: P400000D }` loaded, with a bound no value reaches.
  After: the schema does not load ("expected a duration (RFC 3339 Appendix A, §5.5) at this
  'value'-typed bound, found 'P400000D'"), because the bound is read by the library, which holds
  no such duration.
- **Why:** the same change is in the Java TSON, and a bound is a value of the type it bounds.
- **Needs:** none: recorded as a change. The message says the token is no duration, where it is
  one past the magnitude; a better message is a change to `schema/bindings.ts`.

## A time read in `-00:00` has an offset of `0`, where it had `-0`

- **Java:** `ZoneOffset.UTC`; the JVM has no negative zero of an `int`.
- **Here:** before: `PlainTime.offset.totalMinutes` was `-0` for `-00:00`. After: `0`.
  `Object.is` and a `Map` key tell them apart; `===`, arithmetic and the written text (`Z`) do
  not.
- **Why:** the library's `offsetMinutes` is an integer, and `-0` was an accident of
  `-(0 * 60 + 0)`.
- **Needs:** none: recorded as a change.

## A host value that is no value of its atom is not written

- **Java:** the Java TSON throws its `WriteException`.
- **Here:** before: `write` formatted whatever fields it was given (second 60, month 13, a
  duration past the magnitude) into text that does not read back. After: `write` throws the
  library's `RangeError`, or `TypeError` for a field of the wrong type, as `atom/network/uuid.ts`
  does for a value that is no UUID.
- **Why:** what is written is read back. The class is the library's because the atom modules
  throw nothing of their own on write today.
- **Needs:** a decision on the class: a `RangeError` (here), or TSON's write error, which is a
  change to the writer and not to the atom.

## A reader built from facets the coherence check refuses is an internal error

- **Java:** the Java TSON throws `IllegalStateException`, "a temporal facet reached a reader
  without its coherence check".
- **Here:** before: `createTimeParser('t', { kind: 'time_type', min, max })` with `min` after
  `max` built a reader that refused every value. After: it throws `TsonInternalError` with the
  Java's words and the library's `RangeError` as its cause. No schema reaches it: over 60,000
  random bodies of the four constructors, `checkAtomCoherence` found a body coherent exactly
  when a reader could be built from it (a run made once, not a test).
- **Why:** the library builds no parser from options that admit nothing.
- **Needs:** none: recorded as a change.

## TSON's messages are as they were, and carry nothing of the library's refusal

- **Java:** the Java TSON words a temporal refusal from its library's (`TemporalRefusal`): the
  message carries the library's detail.
- **Here:** every message and `expected` text of the five atoms is word for word what it was, so
  the library's reason, index and detail are not in a diagnostic. No index is restated because
  none is reported.
- **Why:** TSON's behaviour does not change without warrant. A duration the library refuses for
  `MAGNITUDE` is a validation error and every other reason a parse error, as before.
- **Needs:** a decision: keep the messages, or word them as the Java TSON does.

## Integration: four files outside the area are edited

- **Java:** not applicable.
- **Here:** each imported a file this work deletes.
  - `packages/tson/src/schema/metaReader.ts`: reads a `date`, `time` and `datetime` bound through
    `atom/temporal/host.ts` (`readDate`, `readTime`, `readDateTime`) where it called the deleted
    `rfc3339.ts` and joined a date and a time itself. Behaviour: the `-0` above; nothing else
    (the old and new readings agree on 200,171 texts).
  - `packages/tson/src/schema/bindings.ts`: reads and writes a `duration` and `period` bound
    through `host.ts` where it called the deleted `isoDuration.ts` and `isoPeriod.ts`. Behaviour:
    the duration bound past the magnitude, above; nothing else.
  - `packages/tson/src/value/equality.ts`: `deepEqual` and `dateTimeInstantSeconds` take the
    instant from `host.ts` (`compareDateTimeValues`, `epochSeconds`) where they called the
    deleted `compareDateTime` and `daysFromCivil`; two private adapters to the deleted types
    are gone, and three TSDoc links to deleted names are reworded. Behaviour: none for a value
    an atom reads. For two objects that carry `date` and `time` and are no datetime (month 13,
    second 60), the old arithmetic compared them as numbers; now they are equal only if they are
    one object, and `dateTimeInstantSeconds` is `NaN`. Nothing is thrown now; before, a `time`
    with no `offset` was a `TypeError`.
  - `test/conformance/vocabulary.ts`: the runner imported `fractionDigits` from the deleted
    `rfc3339.ts` to state a duration's seconds; it trims the zeros itself. Behaviour: none.
- **Why:** the brief asks that the code the library replaces be deleted, with no second copy.
- **Needs:** review of the four.

## Integration: date arithmetic remains in two files outside the area

- **Java:** not applicable.
- **Here:** `packages/tson/src/compiler/atomComparators.ts` has its own `daysFromCivil` and
  orders dates, times and date-times for the coherence and narrowing checks;
  `packages/tson/src/value/equality.ts` has `timeOfDayWrapped`. Neither is changed. Each is what
  `compareDates`, `compareTimes` and `compareDateTimes` answer.
- **Why:** not in the area, and no compile error forces it.
- **Needs:** a decision to move them onto the library, which would leave one implementation of
  the calendar.

## Integration: comments and documents name what is gone or do not name what is new

- **Java:** not applicable.
- **Here:** `packages/tson/src/atom/network/uriGrammar.ts` cites `temporal/rfc3339.ts` in two
  comments; the file is deleted. `CLAUDE.md` and `STATUS.md` describe `src/uuid` as a library
  and say nothing of `src/datetime`.
- **Why:** the files are not in the area.
- **Needs:** the two comments reworded, and the library described where `src/uuid` is.
