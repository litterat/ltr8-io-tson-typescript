# datetime: the questions, and what this port calls them

The library is `packages/tson/src/datetime/`, the TypeScript counterpart of the Java
`ltr8-datetime` (`io.ltr8.datetime`): RFC 3339's `full-date`, `full-time` and `date-time`, and its
Appendix A `duration` cut in two as XML Schema 1.1 cuts it, a duration (an exact length of time)
and a period (a number of calendar months).

The hub `ltr8-datetime` states the answers: 3,297 cases in 22 files at `1be93e2`, read by
`packages/tson/test/hub/datetime.test.ts`, which asks each of every entry point that answers it.
All 3,297 pass, none is listed as a difference, and the port declares no capability it lacks, so
none is skipped.

An index is into the UTF-16 units of a string and into the octets of a `Uint8Array`. For a string
it is also the code point's, and the octet's of its UTF-8: a refusal is at or before the first
character that is not of the form, and every character of the form is ASCII.

## The values

| Question                                    | Java                                                 | TypeScript                                                                                                    |
| ------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A calendar date                             | `java.time.LocalDate`, the JDK's                     | `PlainDate`: `{ year, month, day }`                                                                           |
| A time of day with its offset               | `java.time.OffsetTime`, the JDK's                    | `OffsetTime`: `{ hour, minute, second, millisecond, microsecond, nanosecond, offsetMinutes, unknownOffset? }` |
| A date-time with its offset                 | `java.time.OffsetDateTime`, the JDK's                | `OffsetDateTime`: the fields of a `PlainDate` and of an `OffsetTime`, flat                                    |
| An exact length of time                     | `java.time.Duration`, the JDK's                      | `Duration`: `{ nanoseconds }`, a `bigint` of magnitude at most 2^63 - 1                                       |
| A number of calendar months                 | `java.time.Period` with no days, the JDK's           | `Period`: `{ months }`, an integer of 32 bits, signed                                                         |
| The fields of a value as written            | the arguments of a `DateValue`, `TimeValue` and each | the value itself: its offset is as written, and `unknownOffset` is the `-00:00`                               |
| A value made from its fields                | `Times.of(…)`, `Periods.of(months)`, the JDK's `of`  | an object of the fields                                                                                       |
| The order of two dates                      | `LocalDate.compareTo`, the JDK's                     | `compareDates(a, b)`                                                                                          |
| The order of two times, by time of day, UTC | none public: `TimeParser` orders its bounds this way | `compareTimes(a, b)`                                                                                          |
| The order of two date-times, by instant     | `OffsetDateTime.toInstant().compareTo`, the JDK's    | `compareDateTimes(a, b)`                                                                                      |
| The instant of a date-time                  | `OffsetDateTime.toInstant()`, the JDK's              | `dateTimeInstant(dateTime)` → `EpochInstant`: `{ epochMilliseconds, epochNanoseconds }`                       |
| Equality                                    | `equals`, the JDK's                                  | field by field for the same spelling; `compare…(a, b) === 0` for the same date, time or instant               |

A value read is frozen. A value a caller makes is any object of the fields, frozen or not.

## Reading and writing

| Question                               | Java                                                                    | TypeScript                                                             |
| -------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| A date from its text, or a refusal     | `Dates.parse(text)`                                                     | `parseDate(text)`                                                      |
| A date from its text, or nothing       | `Dates.tryParse(text)` → `Optional`                                     | `tryParseDate(text)` → `PlainDate \| undefined`                        |
| Whether a text is a date               | `Dates.isValid(text)`                                                   | `isValidDate(text)`                                                    |
| The text of a date                     | `Dates.text(date)`                                                      | `dateText(date)`                                                       |
| The same four of a time                | `Times.parse`, `tryParse`, `isValid`, `text`                            | `parseTime`, `tryParseTime`, `isValidTime`, `timeText`                 |
| The same four of a date-time           | `DateTimes.parse`, `tryParse`, `isValid`, `text`                        | `parseDateTime`, `tryParseDateTime`, `isValidDateTime`, `dateTimeText` |
| The same four of a duration            | `Durations.parse`, `tryParse`, `isValid`, `text`                        | `parseDuration`, `tryParseDuration`, `isValidDuration`, `durationText` |
| The same four of a period              | `Periods.parse`, `tryParse`, `isValid`, `text`                          | `parsePeriod`, `tryParsePeriod`, `isValidPeriod`, `periodText`         |
| A text given as its octets             | `parse(byte[], from, to)` and `isValid(byte[], from, to)`               | every read takes `string \| Uint8Array`, a parser's among them         |
| A part of a text, `(text, from, to)`   | an overload of each reader                                              | none: `text.slice(from, to)`, `octets.subarray(from, to)`              |
| A read to a caller's own value         | `parse(text, value, refusal)`, with `DateValue`, `DateRefusal` and each | none: the value read holds the fields as written                       |
| A reader bound once to its functions   | `DateReader` and each                                                   | none                                                                   |
| The text written into a caller's array | `writeText(fields…, byte[], offset)`                                    | none: `<x>Text` returns a string                                       |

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

| Question                                  | Java                                                                   | TypeScript                                                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A text that is no date, time or date-time | `DateTimeSyntaxException`: `reason()`, `index()`, `detail()`           | `DateTimeSyntaxError extends SyntaxError`: `reason`, `index`, `detail`                                                                                                   |
| Its reasons                               | `DateTimeSyntaxException.Reason`, fourteen                             | `DateTimeSyntaxReason`, the same fourteen names as strings                                                                                                               |
| A text that is no duration or period      | `SpanSyntaxException`: `reason()`, `index()`, `detail()`               | `SpanSyntaxError extends SyntaxError`: `reason`, `index`, `detail`                                                                                                       |
| Its reasons                               | `SpanSyntaxException.Reason`, ten                                      | `SpanSyntaxReason`, the same ten names as strings                                                                                                                        |
| A value the options refuse                | `DateConstraintException`: `constraint()`, `date()`; and of each       | `DateConstraintError extends RangeError`: `constraint`, `date`; and `TimeConstraintError`, `DateTimeConstraintError`, `DurationConstraintError`, `PeriodConstraintError` |
| A refusal answered without an exception   | a caller's `DateRefusal<T>` and each, given to `parse` or a `reader`   | `dateRefusal(text)` and each, and a parser's `refusal(text)`: frozen `{ reason, index, detail }` or `{ constraint, date }`, or `undefined`                               |
| A date, time or date-time with no text    | `DateTimeTextException`: `reason()`, `YEAR` or `OFFSET_SECONDS`        | `DateTimeTextError extends RangeError`: `reason`, `YEAR` alone, and no `index`; a time here has no offset with seconds                                                   |
| A duration or period with no text         | `SpanTextException`: `reason()`, `MAGNITUDE`, `DAYS` or `MONTHS_RANGE` | `SpanTextError extends RangeError`: `reason`, `MAGNITUDE` or `MONTHS_RANGE`, and no `index`; a period here has no days                                                   |
| An object that is no value at all         | cannot be made: the JDK's constructors refuse it                       | a plain `RangeError` from `<x>Text`, a comparison, a factory and `violation`                                                                                             |
| An argument of the wrong type             | the compiler's                                                         | `TypeError` from `parse…`, `…Text`, a factory and `violation`; `tryParse…` answers `undefined` and `isValid…` `false`                                                    |

## What is not done

- **Three parts of the Java's surface are not here**, by the family's rule that a port is
  written in its own idiom: the ranged reads `(text, from, to)`; the reads to a caller's own
  value (`DateValue`, `DateReader` and each), which exist so that the JVM allocates nothing; and
  `writeText` into a caller's array. What they let a Java caller see that `parse` does not, the
  offset as written and the unknown offset, is in the value here. What a caller's refusal
  function (`DateRefusal` and each) receives is answered as data: see "A refusal is answered as
  data, with no error made".
- **The library is not compared with the Java by running both.** It was, once, before the hub
  held cases: 200,171 texts through the Java's jar and through this library. That run is not
  repeated. What holds the two to one answer now is the hub's cases, which the Java's `HubVectorsTest` reads too. The Java was not built or
  run for this work.
- **Four kinds of the Java's tests are not ported**: the allocation tests (`AllocationProbe`,
  `DateTimeParseAllocationTest`, `SpanParseAllocationTest`), `CharSequenceInputTest`, the
  comparisons with `java.time`'s own readers and the readers this library replaced
  (`EquivalenceTest`, `SpanEquivalenceTest`, `LegacyDateTimeReads`, `LegacySpanReads`), and the
  fuzz of a parser's options against those (`ConstraintEquivalenceTest`,
  `SpanConstraintEquivalenceTest`). Each tests the JVM or needs a second implementation.
- **An octet text is scanned as a string of its octets.** Each octet is made one UTF-16 unit and
  the one scanner reads it, so a read of octets allocates a string of the text's length. A
  second scanner over octets would not; it would also be a second copy of the grammar.
- **One host.** The gates ran on one Node 24. The library reads no Unicode data.

## An offset beyond ±18:00 is kept as written

- **Java:** `Times.parse` and `DateTimes.parse` admit an offset to `±23:59` and, because
  `java.time.ZoneOffset` ends at `±18:00`, return a wider one at UTC: `10:00:00+19:00` is the
  `OffsetTime` `15:00Z`. The fields as written are what its value functions (`TimeValue`,
  `DateTimeValue`) receive and what `writeText` writes.
- **Here:** `offsetMinutes` is -1439 to 1439 and a text is read as written:
  `parseTime('10:00:00+19:00')` has `hour: 10`, `offsetMinutes: 1140`, and is written back as
  read. The order and the instant are the Java's: the same time of day in UTC, the same instant.
- **Why:** the hub's cases state the fields as written, which is this library's value: all 54
  accepted cases with an offset past `±18:00` state `offset_minutes` as written and a `written`
  text with that offset (`21:30:00-23:59` is `offset_minutes` -1439 and written
  `21:30:00-23:59`).
- **Needs:** none. The hub's `docs/differences.md` names the Java's value at UTC as that port's
  difference ("An offset past ±18:00"), and the cases' README allows "this and nothing wider".

## `-00:00` is the unknown local offset, and is written back

- **Java:** `Times.parse` returns `ZoneOffset.UTC`, as for `Z`. Its value functions receive
  `unknownOffset`, true for `-00:00` alone, and `writeText` writes `-00:00` when it is set.
  `Times.text(OffsetTime)` writes `Z`.
- **Here:** before: `-00:00` read to the value `Z` reads to, and was written `Z`. After: a time
  or date-time read from `-00:00` holds `unknownOffset: true` beside `offsetMinutes: 0`, and is
  written `-00:00`. A time read from any other offset has no such field; a caller's value may
  state `false`. It is no part of `compareTimes`, `compareDateTimes`, `dateTimeInstant` or a
  bound. Set with an offset that is not zero, the object is no value (`RangeError`).
- **Why:** the hub's cases: nine accepted cases state `unknown_offset: true` and a `written`
  ending `-00:00`. RFC 3339 section 4.3 gives `-00:00` a meaning `Z` does not have. The field is
  optional so that every time not read from `-00:00` is the same object it was.
- **Needs:** confirmation of the shape for a port whose value is its own: an optional boolean
  (here), or a third state of the offset. TSON's answer is unchanged, below.

## `P1DT`, a `T` with no component after a day, is refused

- **Java:** `Durations.parse("P1DT")` is refused, `END` at the text's length, where a digit
  belongs. `PT` and `-PT` are refused (`EMPTY`).
- **Here:** the same: `END` at 4, and at 5 for `-P1DT`. The `T` is judged where it stands, so
  `P400000DT` is `END` at 9 and not `MAGNITUDE`. `PT` and `-PT` are `EMPTY`, and `P1WT` is
  `TRAILING`.
- **Why:** the hub's cases state it (`choice-duration-forms`), and both standards refuse the
  text: RFC 3339 Appendix A has `dur-time = "T" (dur-hour / dur-minute / dur-second)`, and XML
  Schema 1.1 Part 2 production [13] has `duTimeFrag ::= 'T' ((duHourFrag duMinuteFrag?
duSecondFrag?) | (duMinuteFrag duSecondFrag?) | duSecondFrag)`.
- **Needs:** none.

## `PT1H30S`, hours then seconds with no minutes between, is a duration

- **Java:** admitted, as each of `D`, `H`, `M`, `S` may be absent.
- **Here:** admitted, as before.
- **Why:** the hub's cases state it (`PT1H30S` in `duration-values`, `PT1H1S` in
  `choice-duration-forms`). RFC 3339 Appendix A's ABNF, read to the letter, refuses it; XML
  Schema's production [13], above, admits it, and the hub names XML Schema's `dayTimeDuration`
  as the format's standard.
- **Needs:** none: settled by the hub.

## A leap second and a tenth fraction digit are refused, where RFC 3339 admits both

- **Java:** `23:59:60` is refused (`LEAP_SECOND`), and a fraction of more than nine digits
  (`FRACTION_LENGTH`). A space for the `T` is refused (`SEPARATOR`); `t` and `z` are read.
- **Here:** the same, each with the Java's reason and index.
- **Why:** the hub's `choice-leap-second` (11 cases, "its owner has ruled") and
  `choice-fraction-length` (22 cases). RFC 3339 has `time-second = 2DIGIT ; 00-58, 00-59, 00-60`
  and `time-secfrac = "." 1*DIGIT`.
- **Needs:** none for the answers. The hub's stated ground for the leap second is "`java.time`
  has no 61st second", which is a reason of one host: a port reads it as a ruling and not as
  that argument, which no other host makes.

## A period is held to 32 bits of months, and a duration to 2^63 - 1 nanoseconds

- **Java:** `java.time.Period`, whose months are an `int`, and `java.time.Duration` held to a
  `long` of nanoseconds: `P2147483648M` is refused (`MONTHS_RANGE`) and `PT2562047H47M16.854775808S`
  (`MAGNITUDE`).
- **Here:** the same ranges, reasons and indexes.
- **Why:** the hub's `choice-span-range` (20 cases) and the edges in `duration-values` and
  `period-values`. The ranges are the JDK's, not the form's: neither RFC 3339 nor XML Schema
  bounds either. A JavaScript `number` holds a whole count to 2^53 and a `bigint` any.
- **Needs:** none: settled by the hub as the library's range, which its README states as -2^31
  to 2^31 - 1 months and 2^63 - 1 nanoseconds and not as a host's types. TSON's ranges are the
  same two, below.

## A value whose fields hold what the form does not write is refused with a reason

- **Java:** `DateTimeTextException` (`YEAR`, `OFFSET_SECONDS`) and `SpanTextException`
  (`MAGNITUDE`, `DAYS`, `MONTHS_RANGE`) from `text(value)`, because a `java.time` value can be
  one the form does not write.
- **Here:** `DateTimeTextError` and `SpanTextError`, each a `RangeError` with a `reason` and no
  `index` property, for the three the hub states:
  - `YEAR`: a `year` that is an integer outside 0 to 9999, the other fields those of a date;
  - `MAGNITUDE`: a `nanoseconds` past 2^63 - 1 either side of zero;
  - `MONTHS_RANGE`: a `months` that is an integer outside 32 bits.

  Any other object that is not a value (month 13, hour 24, an offset of 1440 minutes or of half
  a minute, months of 1.5) is a plain `RangeError`, and a field of the wrong type a `TypeError`.
  A caller that catches `RangeError` catches all of them.

- **Why:** the hub's `choice-writing` family: 12 cases hold a `value` the writer refuses, with a
  reason. There is no `DAYS`: a period here has no days, and no case states it. There is no
  `OFFSET_SECONDS`: the offset here is whole minutes, as RFC 3339's is, so a value with an
  offset of 30 seconds does not exist, and an `offsetMinutes` of 0.5 is out of its range as
  1440 is. The hub's `docs/differences.md` lists the reason as the Java port's own ("An offset
  with seconds"), and no case states it.
- **Needs:** none.

## The hub's `value` cases are made of a host value wider than the form

- **Java:** a `value` case's fields make a `java.time` value by its `of`, which holds a year of
  any sign, a duration to a `long` of seconds, and a `Period` whose total months pass an `int`.
  `HubVectorsTest` writes that with `text(value)`.
- **Here:** the test makes this library's value of the same fields (`nanosecond` as three fields
  of 0 to 999, `nanoseconds` as the `bigint` it names) and asks `<x>Text`. All 46 pass.
- **Why:** the hub's README: "the reader makes its host's value from the fields and writes it as
  text. A value … may hold what no read gives, where a host's value is wider than the form".
- **Needs:** none. A port whose value cannot hold what a writer refuses declares that it lacks
  the reason's capability (`YEAR`, `MAGNITUDE`, `MONTHS_RANGE`) and its reader skips the cases
  the reason marks. This port's values hold all three (a year of any sign, a `bigint`, a number
  past 32 bits), so it declares none, as the hub's `docs/differences.md` states for it.

## What a `value` case's `written` is read against is two writers in the Java

- **Java:** `text(hostValue)`, which refuses with a reason, and `writeText(fields…)`, which
  writes `-00:00` and an offset past `±18:00` and throws `IllegalArgumentException` for fields
  it cannot write. `HubVectorsTest` asks the first of a `value` case and the second of a read
  case's `written`.
- **Here:** one writer, `<x>Text`, asked of both: it writes the value read, with its offset and
  its unknown offset, and refuses a caller's value with a reason.
- **Why:** this library's value holds the fields as written, so the two are one.
- **Needs:** none. The README says which answers which: `written` "in a case reading a text, is
  the text the library writes from the fields read; in a `value` case, the text it writes of the
  host's value the reader makes from the fields".

## Reading octets is a capability, which this port has

- **Java:** `parse(byte[], from, to)` and `isValid(byte[], from, to)`; no `tryParse` of octets.
- **Here:** every read, a parser's and the refusal functions among them, takes a `Uint8Array`.
  Its index counts octets. An octet of 0x80 or above is refused where it stands, by the reason
  of that place, and is shown in a message as `U+0080` to `U+00FF`, the octet's own number.
- **Why:** the hub's `octets` family (48 cases of octets that are no UTF-8), and the common
  contract's "a port reads a case's `input` as its UTF-8 octets" where it has such a read. The
  test asks every case of both: the string, and its UTF-8.
- **Needs:** none. The contract names `octets` a capability: a port that reads none declares
  so and its reader skips the 48. This port declares nothing.

## The text written of a duration is hours carrying every day

- **Java:** `Durations.text` writes hours carrying every day: `P3W` is `PT504H`.
- **Here:** the same.
- **Why:** the hub's `choice-writing` and every accepted duration's `written`. XML Schema 1.1
  Part 2 Appendix E.2 states another canonical text, carrying days (`P21D`,
  `duDayTimeCanonicalFragmentMap`), and the hub's README argues the library's choice against
  it: an hour is no unit a calendar-aware consumer reads as nominal, where a `D` is added as a
  wall-clock day. The period's text is Appendix E.2's (`duYearMonthCanonicalFragmentMap`), and
  zero is `PT0S` and `P0M` in both.
- **TSON:** the atom's text is the specification's and not the library's to choose: Part 1 §5.4
  has "A text encoding emits `PTnHnMnS` and nothing else". The library writes that form, so the
  atom writes what the library does.
- **Needs:** none.

## The value shapes of the cases name no host's fields

- **Java:** `java.time`'s `getNano()` and `ZoneOffset.getTotalSeconds()`, and a duration as
  `getSeconds()` and `getNano()`, a floor division; its reader converts each from the case's.
- **Here:** `millisecond`, `microsecond` and `nanosecond`, each 0 to 999; `offsetMinutes`;
  `nanoseconds`, one signed `bigint`. The test converts one thing: a case's `nanosecond`, the
  whole fraction as one count, is the three joined.
- **Why:** the cases state a time's fraction as `nanosecond`, its offset as `offset_minutes`,
  which is RFC 3339's unit, and a duration as `nanoseconds`, one signed count written as a
  string since it may pass 2^53 - 1. The values here take `Temporal`'s property names (below).
- **Needs:** none.

## When the oldest runtime has `Temporal`, do the values become `Temporal`'s?

- **Java:** the values are `java.time`'s: `LocalDate`, `OffsetTime`, `OffsetDateTime`,
  `Duration`, `Period`.
- **Here:** frozen plain data under `Temporal`'s property names with `Temporal`'s meanings, so
  `Temporal.PlainDate.from(date)`, `Temporal.PlainTime.from(time)`,
  `Temporal.PlainDateTime.from(dateTime)` and `Temporal.Duration.from(period)` each take the
  value as it is, and `Temporal.Instant.fromEpochNanoseconds(dateTimeInstant(dateTime).epochNanoseconds)`
  is its instant. Four things are not `Temporal`'s. The fraction of a second is three fields of
  0 to 999 (`millisecond`, `microsecond`, `nanosecond`), which is `Temporal`'s and is not the one
  count of nanoseconds `java.time` and TSON hold. The offset is `offsetMinutes`, a number, because
  `Temporal` has no time of day with an offset and no date-time with an offset that is not a
  `ZonedDateTime`, whose offset is a string and whose zone is more than RFC 3339 states.
  `unknownOffset` is this library's. A duration is `{ nanoseconds: bigint }` and not
  `Temporal.Duration`'s ten fields, because the value is one exact count and `Temporal.Duration`
  is a spelling: `PT90M` and `PT1H30M` are two `Temporal.Duration`s.
- **Why:** Node 24 has no `Temporal`, and `Date` holds neither an offset nor a nanosecond.
- **Needs:** a decision, when `Temporal` is in every runtime admitted: keep the plain values
  (every `Temporal` type takes them), or return `Temporal.PlainDate` for a date and keep the
  library's own for the three `Temporal` has no type for. A change of a value's type is a major
  version.

## The order of two values and the instant of a date-time are on the surface

- **Java:** none of its own: `compareTo`, `toInstant` and `equals` are `java.time`'s. The order
  a `TimeParser` compares its bounds in, the time of day in UTC wrapping at midnight, is private.
- **Here:** `compareDates`, `compareTimes`, `compareDateTimes` (each -1, 0 or 1, and a
  `RangeError` for a value that is none) and `dateTimeInstant`.
- **Why:** plain data has no methods, and a caller of a parser with bounds needs the order the
  bounds are judged in. TSON's equality needs the instant.
- **Needs:** confirmation that the four are the surface of every port whose values are not its
  platform's. The hub's `docs/surface.md` holds no row to check them against.

## Every violation of a set of options is listed

- **Java:** `build()` throws `IllegalArgumentException` at the first and lists none.
- **Here:** `<x>OptionViolations(options)` returns each, frozen, as
  `{ rule: 'OUT_OF_RANGE' | 'CONFLICT', option, other?, message }`, the option named as the
  options object spells it (`min`, `exclusiveMax`, `fractionDigits`, `multipleOf`) and the
  message the factory's `RangeError` states for the first, in the order the Java's
  `build()` checks: for a date, time and date-time, each bound that is no value, then the bounds
  that conflict, then `fractionDigits`; for a duration, the conflicts, `fractionDigits`, a
  `multipleOf` not above zero, then each bound and step past the magnitude; for a period, each
  bound and step out of range, the conflicts, then a `multipleOf` not above zero.
- **Why:** the one shape and the three rules of the seven libraries (`README.md`). No option is
  a list, so no violation has an `index`. A hub case states only that the options are refused
  (`{"options": true}`, 46 cases), so no case holds a violation's fields.
- **Needs:** none: the shape is the owner's ruling for the seven.

## A refusal is answered as data, with no error made

- **Java:** a parse takes the caller's refusal function beside its value function:
  `parse(text, value, refusal)` of `Dates` and of a `DateParser`, and `reader(value, refusal)`
  binding the two once; the same of each format. `DateRefusal<T>.syntax` receives the reason and
  the index, `constraint` the option broken and the value's fields, and each answers the parse's
  result or throws. The detail is not handed over: the static `DateRefusal.detail` words it when
  asked.
- **Here:** one function beside each `parse<X>`, with its argument: `dateRefusal(text)`,
  `timeRefusal`, `dateTimeRefusal`, `durationRefusal`, `periodRefusal`, each answering `undefined`
  where the read would return a value and otherwise a frozen `{ reason, index, detail }`
  (`DateTimeSyntaxRefusal` for the first three, `SpanSyntaxRefusal` for the spans). A parser has
  `refusal(text)`, which answers that, or, where the text is of the form and an option refuses
  its value, a frozen `{ constraint }` with the value refused under the name its error holds it
  by: `date`, `time`, `dateTime`, `duration`, `period` (`DateConstraintRefusal` and each;
  `DateRefusal`, `TimeRefusal`, `DateTimeRefusal`, `DurationRefusal` and `PeriodRefusal` are the
  unions). `'reason' in refusal` tells the two apart. Every reason of the library names a
  position, so `index` is always present. A text is a string or a `Uint8Array`, as every read
  takes, and the index counts what was given. What is no text is a `TypeError`, as from `parse`.
  The scanner answers the refusal and throws nothing: `parse<X>` makes its error of that data, so
  the two cannot differ. A writer's refusal (`DateTimeTextError`, `SpanTextError`) has no such
  function. The duration atom and the period's reading of months (`atom/temporal/duration.ts`,
  `host.ts`) ask `tryParse` and then the refusal, and catch no error of the library's, so a
  refused token makes one error.
- **Why:** the owner's ruling for the seven libraries: the reason and index without a throw are
  what the caller's functions carry that a JavaScript caller wants, and a function that returns
  data is this host's form of it. The data is what a hub case states under `refused`, with what
  else the error carries: the detail, worded when the refusal is made and not on request as the
  Java's is, and the value an option refused. `packages/tson/test/hub/datetime.test.ts` asks
  every case of each refusal function, of the text and of its octets.
- **Needs:** none of the library. The hub's contract holds a read that answers without raising
  to its verdict alone ("Every other entry point refuses"), so the reason, index and constraint
  a refusal function answers are held by this port's reader and by no sentence of the contract.

## The wording of a refusal is not the Java's where the Java names the JDK

- **Java:** two details name `java.time` ("the finest resolution java.time holds", "which no
  java.time value holds"); a constraint's message shows the values by `toString`
  (`2026-01-01T00:00Z`); the character shown at an index is the UTF-16 unit's.
- **Here:** "the finest resolution a value holds", "which no value holds"; the values by their
  RFC 3339 text; the character shown is the code point's, so a character outside the Basic
  Multilingual Plane is `U+1F600` and not half of it. Every other detail is the Java's, word for
  word.
- **Why:** the reason, index and constraint are the contract, and no hub case states a message.
- **Needs:** none: recorded as a difference.

## TSON reads an offset beyond ±18:00 as written

- **Java:** the Java TSON reads `10:15:30+19:00`, at UTC as its library does (`CONFORMANCE.md`,
  "An offset beyond ±18:00 is read at UTC"): the `OffsetTime` `15:15:30Z`, written so.
- **Here:** read as written: `UtcOffset.totalMinutes` is -1439 to 1439, the library's
  `offsetMinutes`, so `10:15:30+19:00` has `hour: 10` and an offset of 1140 minutes and is
  written `10:15:30+19:00`. A schema's bound in such an offset is read, and `write` throws a
  `RangeError` only for an offset of a day or more. The atom has no step of its own.
- **Why:** the corpus: seven `class2/validate` vectors read a time and a datetime past `±18:00`
  and judge a bound by the instant. They state no written form, because the two ports write
  two texts of the one value: this port the offset as written, which §5.4 asks ("This notation
  preserves the offset as written"), and the Java `Z`. The values are equal: §5.4 compares the
  instant.
- **Needs:** none.

## TSON reads `-00:00` as `Z`, and writes `Z`

- **Java:** the Java TSON's value is an `OffsetTime` at `ZoneOffset.UTC`, written `Z`.
- **Here:** unchanged: `PlainTime.offset.totalMinutes` is 0, the value is the one `Z` reads to,
  and it is written `Z`. The library's `unknownOffset` is not carried into the host value, a
  step of `host.ts`.
- **Why:** TSON's `UtcOffset` has one zero, and the specification (§5.4) calls `-00:00` the same
  instant as `Z`. TSON's behaviour does not change without warrant.
- **Needs:** none unless TSON is to keep the spelling: then a field of `UtcOffset`, which is a
  change to `value/types.ts` and to equality.

## TSON refuses `P1DT` as the library does

- **Java:** the Java TSON refuses `P1DT` with its library.
- **Here:** refused, a parse error, whatever the days and the facets: `P400000DT` is a parse
  error and not a magnitude refused, since the library judges the `T` where it stands. The
  duration atom and `readDurationNanoseconds`, which reads a schema's bound, ask the library
  and nothing before it.
- **Why:** the library refuses the text (above), and the corpus holds a vector of it
  (`duration-time-designator-with-no-component-rejected`).
- **Needs:** none.

## TSON rejects a period past 32 bits of months, as a verdict on the value

- **Java:** the Java TSON rejects `P2147483648M` with an `AtomValidationException`: a
  validation error, as a duration past its magnitude is.
- **Here:** the same. A token of the form whose months, summed from the `Y` and the `M`, are
  outside -2^31 to 2^31 - 1 is a `TsonAtomValidationError`; one not of the form is a parse
  error. The atom asks the library and tells the two apart by its reason (`MONTHS_RANGE`).
  `TsonPeriod.months` stays a `bigint`, as a duration's nanoseconds are, and `write` throws a
  `RangeError` for a count outside the range. `period.ts` judges `min`, `max` and `multiple_of`
  on the months itself, since the facets are `bigint`s.
- **Why:** the corpus: five `class1/vocabulary` vectors state the two edges and the rejection
  past each, with category `validation`. The range is the format's and not a processor's limit
  (§9.1): it is fixed, so §5.4's reason for rejecting a duration outside its range "whether or
  not its own representation could hold it" holds of a period, and no limit diagnostic is
  involved.
- **Needs:** the specification's text. The vectors cite §5.4, which states a duration's range
  and none for a period; the Java's `SPEC-FEEDBACK.md` (11) asks for the sentence.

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
- **Here:** `!duration ^ { max: P400000D }` does not load ("expected a duration (RFC 3339
  Appendix A, §5.5) at this 'value'-typed bound, found 'P400000D'"), because the bound is read
  by the library, which holds no such duration. A period's bound past 32 bits of months is
  refused the same way.
- **Why:** the same change is in the Java TSON, and a bound is a value of the type it bounds.
- **Needs:** none. The message says the token is no duration, where it is one past the
  magnitude; a better message is a change to `schema/bindings.ts`.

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
  does for a value that is no UUID. A duration past the magnitude is the library's
  `SpanTextError`, which is a `RangeError` with the message it had.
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
- **Why:** the port's rules ask that the code the library replaces be deleted, with no second copy.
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
