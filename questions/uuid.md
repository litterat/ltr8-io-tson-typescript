# uuid: questions for the owner and the hub

`packages/tson/src/uuid/` is the TypeScript port of `ltr8-uuid`. Three sources state what it
answers:

- **the hub's stated cases**, `ltr8-uuid`'s `conformance/cases/` at the commit
  `scripts/fetch-references.sh` pins: 1,686 cases in 17 files, with the contract in their
  `README.md`. `packages/tson/test/hub/uuid.test.ts` holds every one through every entry point
  of the library, and none is listed as a difference;
- **tson-java's copy**, `ltr8-io-tson-java/ltr8-uuid`, the Java module the cases were written
  beside, which passes all of them, one by an allowance (see "A refusal by an option names the
  option");
- **the hub's documents**, `README.md` and `docs/`, of which `docs/surface.md` describes an
  earlier library and is behind the cases (see the Integration entry).

The owner's ruling is that tson-java's copy is followed wherever it and the hub disagree, for
the name of the variant and for all of the library. The cases now state both of the answers that
ruling named. Where the cases and tson-java's copy still differ, one place, this port answers as
the cases do, and the entry says why and how to go back.

## The questions, and their names

A row marked **new** is a question the hub's `docs/surface.md` does not list. The Java names are
those of tson-java's copy.

| Question                                   | Java (tson-java's copy)                                             | TypeScript, here                                                                 |         |
| ------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------- |
| A UUID                                     | `java.util.UUID`                                                    | `Uuid`, its lower-case text under a branded type                                 |         |
| A UUID from its text                       | `Uuids.parse(text)`                                                 | `parseUuid(text)`                                                                |         |
| A UUID from the octets of its text         | `Uuids.parse(octets, from, to)`, a `byte[]` and a range of it       | `parseUuid(octets)`, a `Uint8Array`; a range is `octets.subarray(from, to)`      | new     |
| The same, or nothing                       | `Uuids.tryParse(text)` → `Optional<UUID>`                           | `tryParseUuid(text)` → `Uuid` or `undefined`, of a string or of octets           | new     |
| Whether text is a UUID's                   | `Uuids.isValid(text)`                                               | `isValidUuid(text)`, of a string or of octets                                    | new     |
| Its text, in lower case                    | `uuid.toString()`                                                   | the value itself                                                                 |         |
| Its text from its two halves               | `Uuids.writeText(most, least, destination)`                         | none: `uuidFromBytes(octets)` is the text of the 16 octets                       | differs |
| Its 16 octets, and a UUID from them        | `Uuids.toBytes(uuid)`, `Uuids.ofBytes(octets)`                      | `uuidToBytes(uuid)`, `uuidFromBytes(octets)`                                     |         |
| The all-zero and the all-one UUIDs         | `Uuids.NIL`, `Uuids.MAX`                                            | `NIL_UUID`, `MAX_UUID`                                                           |         |
| Order by the octets as unsigned numbers    | `Uuids.OCTET_ORDER`                                                 | `compareUuids(a, b)`                                                             |         |
| Equality                                   | `equals`, `hashCode`                                                | `===`                                                                            |         |
| The variant                                | `Uuids.variant(uuid)` → `UuidVariant`                               | `uuidVariant(uuid)` → one of four strings                                        |         |
| The four variants                          | `NCS_COMPATIBLE`, `IETF`, `MICROSOFT_COMPATIBLE`, `RESERVED_FUTURE` | `NCS_COMPATIBLE`, `IETF`, `MICROSOFT_COMPATIBLE`, `RESERVED_FUTURE`              |         |
| The version, in the RFC's variant alone    | `Uuids.version(uuid)` → `OptionalInt`                               | `uuidVersion(uuid)` → `number` or `undefined`                                    |         |
| The timestamp field as the RFC lays it out | `Uuids.timestampField(uuid)` → `OptionalLong`                       | `uuidTimestampField(uuid)` → `bigint` or `undefined`                             | new     |
| The time, in milliseconds from 1970        | `Uuids.unixMillis(uuid)` → `OptionalLong`                           | `uuidEpochMilliseconds(uuid)` → `number` or `undefined`                          | new     |
| The time, exactly                          | `Uuids.timestampInstant(uuid)` → `Optional<Instant>`                | `uuidTimestamp(uuid)` → `{ epochMilliseconds, epochNanoseconds }` or `undefined` | differs |
| A parser of some variants or versions      | `Uuids.parser().variants(..).versions(..).build()` → `UuidParser`   | `uuidParser({ variants, versions })` → `UuidParser`, a frozen object             | new     |
| The parser of every UUID                   | `UuidParser.ANY`                                                    | `uuidParser()`                                                                   | new     |
| Its reads                                  | `parser.parse`, `tryParse`, `isValid`, of text and of octets        | `parser.parse`, `tryParse`, `isValid`, of a string and of octets                 | new     |
| The first option a UUID breaks             | `parser.violation(uuid)` → `Optional<Constraint>`                   | `parser.violation(uuid)` → `'VARIANTS'`, `'VERSIONS'` or `undefined`             | new     |
| The two refusals of a UUID                 | `VARIANT`, `VERSION`: what is wrong with the UUID                   | `VARIANTS`, `VERSIONS`: the option that refused it                               | differs |
| Its options                                | `parser.variants()`, `parser.versions()`                            | `parser.options` → `{ variants, versions }`, frozen                              | new     |
| Options judged without a parser            | `builder.validate(refusal)`, a call for each violation              | `uuidOptionViolations(options)` → a list                                         | new     |
| A violation of the options                 | `(option, violation, other, value)`                                 | `{ option, violation, value }` or `{ option, violation, other }`                 | new     |
| The options and what is wrong              | `VARIANTS`, `VERSIONS`; `OUT_OF_RANGE`, `CONFLICT`                  | the same, as strings                                                             | new     |
| Text that is no UUID is refused            | `UuidSyntaxException`                                               | `UuidSyntaxError`, a `SyntaxError`                                               |         |
| Why, and where                             | `reason()`, `index()`                                               | `error.reason`, `error.index`                                                    |         |
| A UUID the options refuse                  | `UuidConstraintException`                                           | `UuidConstraintError`, a `RangeError`                                            | new     |
| Which option, and the UUID                 | `constraint()`, `uuid()`                                            | `error.constraint`, `error.uuid`                                                 | new     |
| Why and where, with no exception made      | `parse(text, value, refusal)`, the caller's `UuidRefusal`           | `uuidRefusal(text)`, `parser.refusal(text)` → frozen data or `undefined`         | differs |
| Options no parser has                      | `IllegalArgumentException` from `build()`                           | `RangeError` from `uuidParser`                                                   | new     |
| Octets that are not 16                     | `IllegalArgumentException`                                          | `RangeError`                                                                     |         |
| An argument of the wrong type              | `NullPointerException` for null                                     | `TypeError`                                                                      |         |

## What is not done

- **Text over a range of a larger string.** `parse(text, from, to)` and its `tryParse` and
  `isValid` are not ported: a caller reads `text.slice(from, to)` and adds `from` to a refusal's
  index. A range of octets needs no function: `octets.subarray(from, to)` is a view and no copy.
- **The caller's value and refusal functions, and the reader bound once** (`UuidValue`,
  `UuidRefusal`, `UuidReader`, `parse(text, value, refusal)`). Not ported. See "Is a refusal
  answered without an exception".
- **`writeText`, and the 16 octets at an offset** (`ofBytes(octets, offset)`,
  `toBytes(uuid, destination, offset)`). Not ported. See "There is no writer, because the value
  is its text".
- **The hub's `docs/surface.md` is not changed.** See the Integration entry.
- **Run on one host only**: Node 24.3.0, which carries Unicode 16.0. Nothing in the library reads
  a Unicode property, so no answer depends on the host's version, but the newest Node 24 was not
  run.
- **No test holds a fast reading to the scan** as the Java's `ExactFormOracleTest` does: there is
  one scan here and no faster reading beside it. What that test holds of octets is held here:
  `octets.test.ts` reads every octet value in every one of the 36 places and holds the answer to
  the scan of the string of the same values.

## The variant RFC 9562 defines is named `IETF`

- **Java:** `UuidVariant.IETF` in tson-java's copy, "named for the body that defines it and not
  `rfc9562`, so that the name outlives the RFC's number" (`SPEC-FEEDBACK.md` #6).
- **Here:** `'IETF'`: in `UuidVariant`, in what `uuidVariant` answers, in
  `UuidParserOptions.variants`, and in the message of the conflicting-options `RangeError`
  ("does not hold IETF"). `'RFC_9562'` is no variant, and a parser given it is a `TypeError`.
- **Why:** the owner's ruling, and the hub's cases state it: `variant` is `IETF` in every
  accepted case and in the `variants` option.
- **Needs:** the hub's `docs/surface.md` to say `IETF`. It lists `RFC_9562` for both languages
  and says of the TypeScript "the same four, as strings", which the cases contradict.

## A refusal for the length states a position, so every refusal has an index

- **Java:** tson-java's copy states "the index of the 37th character where there are more, and
  the end of the text where there are fewer" (`UuidSyntaxException.Reason.LENGTH`): `""` is
  `LENGTH 0`, `"f81d4fae"` is `LENGTH 8`, a valid text and one more character is `LENGTH 36`.
- **Here:** the same: `Math.min(text.length, 36)` (`parser.ts` `faultIndex`). `UuidSyntaxError`'s
  `index` is a `number` and never absent: the family's rule that a refusal with no position has
  no `index` does not arise in this library, because the hub's README says "Every reason names
  an index". It is the same number in every unit, since every character before it is ASCII. TSON
  does not read the index of a `LENGTH` refusal (`atom/network/uuid.ts` says "it is not 36
  characters long").
- **Why:** the owner's ruling, and the hub's cases state it: 102 cases are refused for `LENGTH`,
  each with an index (`lengths`, `module-tables`, `first-fault`, `sampled`, `octets`, `options`),
  and the README's table of reasons gives "the end of a short text; 36, the 37th character, of a
  long one". The hub's `docs/answers.md` says the same.
- **Needs:** the hub's `docs/surface.md` alone still says "Where, `-1` for a refusal of length".

## A refusal by an option names the option: `VARIANTS` and `VERSIONS`

This is the one answer of the library that changed to meet the cases, and the one place this
port and tson-java's copy now differ on what a refusal states.

- **Java:** `UuidConstraintException.Constraint` is `VARIANT` or `VERSION`, what is wrong with
  the UUID: `VARIANT` where `variants` does not list its variant, and also where `versions` is
  set and the UUID is of another variant than `IETF`; `VERSION` for a version `versions` does
  not list. The hub's cases state the option instead, `variants` or `versions`, and the hub
  lists the Java's answer in `docs/differences.md` as a difference "that changes an answer",
  held by a rule of the cases' README: its reader tells the two refusals of a variant apart by
  the case's options.
- **Here:** `UuidConstraint` is `'VARIANTS' | 'VERSIONS'`, the option that refused the UUID, in
  `error.constraint` and in what `parser.violation(uuid)` answers. `variants` is judged first: a
  UUID whose variant it does not list is `VARIANTS`. Then `versions`: a UUID of another variant
  than `IETF`, or of a version not listed, is `VERSIONS`.
  - **Before:** `'VARIANT' | 'VERSION'`, as the Java. `uuidParser({ versions: [7] })` refused the
    nil UUID as `VARIANT`.
  - **After:** it refuses the nil UUID as `VERSIONS`, with the message "… is of the variant
    NCS_COMPATIBLE and has no version, which is not admitted". 17 of the cases' 67 constraint
    refusals are such: `versions` refusing a UUID that has no version.
  - Which texts are admitted and which refused did not change, and nothing is lost: with
    `error.uuid` a caller has the Java's answer, `VARIANT` exactly where the constraint is
    `VARIANTS` or `uuidVersion(error.uuid)` is `undefined`.
- **Why:** the contract every hub shares defines `constraint` as "the name of the option the
  value read breaks, as `options` names it", which is what `MIN_LENGTH` and its kin already are
  in the other five libraries. The allowance in the cases' README is for a port
  `docs/differences.md` lists, and it lists the Java alone. The owner's ruling to follow
  tson-java's copy was made of the two answers above, before any case stated a constraint, so it
  is read here as not reaching this one; if it does, the way back is the two names, the body of
  `violation` in `parser.ts`, and the mapping the Java's `HubVectorsTest.named` has, in
  `test/hub/uuid.test.ts`.
- **Needs:** the owner's word on which the library states. If the option: the Java could follow
  and the hub's one difference "that changes an answer" would go. If what is wrong with the
  UUID: the hub's `docs/differences.md` must list the TypeScript beside the Java, and then no
  port answers the cases as they are stated.

## A UUID is read from the octets of its text, by the same functions

- **Java:** `Uuids.parse(byte[], from, to)`, `tryParse` and `isValid`, and a parser's, read ASCII
  or UTF-8 octets over a range of an array, in place, with a refusal's index into the caller's
  array (`ByteInputTest`). There is no form for a whole array.
- **Here:** `parseUuid`, `tryParseUuid`, `isValidUuid` and a parser's three take a
  `string | Uint8Array`. Octets are judged one at a time as they stand, so one beyond ASCII is
  never a digit nor a hyphen and no decoding is done; a refusal's index counts octets, into the
  array given, which for a range is the view `octets.subarray(from, to)`. Only a `Uint8Array` is
  octets: an `ArrayBuffer`, a `DataView`, another typed array and an array of numbers are no
  text, a `TypeError` from `parse` and `undefined` and `false` from the other two. A refusal's
  message quotes each octet as the character of its value, as the Java's does, and says
  "expected 36 octets, found N".
- **Why:** the hub's suite reads octets: 42 cases hold `octets` that are no UTF-8, and the
  contract asks that a text's own octets be read "where a port reads octets". A UUID arriving in
  a `Uint8Array` is common, and decoding 36 octets to judge them is a string made for nothing.
  One name for both, and not a `parseUuidOctets` beside it, because the question is the same and
  a `typeof` tells them apart; the Java overloads `parse` the same way.
- **Needs:** the owner's word on the union against a second set of names, since it is the first
  library of the family to read octets as text, as `datetime` and `jsonpointer` now do. The family's rule that `tryParse` and `isValid`
  throw nothing "a non-string included" reads here as "what is neither a string nor a
  `Uint8Array`".

## There is no writer, because the value is its text

- **Java:** `Uuids.writeText(most, least, byte[], offset)` and
  `writeText(most, least, StringBuilder)` write the text from the two halves, so that a caller
  holding them builds no `UUID` (`WriteTextTest`); `Uuids.toBytes(uuid, destination, offset)`
  and `Uuids.ofBytes(octets, offset)` convert in place. The hub's `writes` family states 32
  values as `most` and `least` with the text written.
- **Here:** no `uuidText`. A `Uuid` is its lower-case text, so the value read is what is
  written, and the hub's test writes it as it stands. A case that states a value states 16
  octets, and `uuidFromBytes(octets)` is their text: that is the writer the `writes` family is
  held to. `uuidFromBytes(buffer.subarray(offset, offset + 16))` reads in place, a view and no
  copy (`conversion.test.ts`); `destination.set(uuidToBytes(uuid), offset)` writes through one
  array of 16. The text as ASCII octets is the host's `TextEncoder`.
- **Why:** the Java's writers exist so that a JVM caller allocates nothing. A `uuidText(uuid)`
  here would return its argument.
- **Needs:** none, unless the family wants `<x>Text` on every library for uniformity; the
  libraries whose value is its canonical text (host names, IRIs) have none either.

## The time is three questions, as in tson-java's copy: are these the TypeScript names?

- **Java:** tson-java's copy has `Uuids.timestampField` (the field as the RFC lays it out, in
  its own unit), `Uuids.unixMillis` (milliseconds from 1970) and `Uuids.timestampInstant` (an
  `Instant`), and has no `Uuids.timestamp`. The hub's cases state the three as `timestamp`,
  `unix_millis` and `instant`; its `docs/surface.md` has `Uuids.timestamp(uuid)` →
  `Optional<Instant>` alone.
- **Here:** the same three questions and answers: `uuidTimestampField(uuid)`, a `bigint`
  because 60 bits are more than a `number` holds exactly; `uuidEpochMilliseconds(uuid)`, a
  `number`; and `uuidTimestamp(uuid)`, the counterpart of `timestampInstant`
  (`timestamp.test.ts` holds the last two equal over 3,016 UUIDs). The hub's test makes the
  cases' `instant`, seconds and nanoseconds, from `epochNanoseconds`.
- **Why:** the questions are tson-java's; the names are this host's. There is no `Instant` here
  to name `uuidTimestamp` for: its value is a `UuidTimestamp`, the two counts a `Date` and a
  `Temporal.Instant` are made from. `uuidEpochMilliseconds` is named for the property it equals
  and for `Temporal`'s own word, not `uuidUnixMillis`.
- **Needs:** the owner's word on the two names, if they are to follow the Java's letter
  (`uuidTimestampInstant`, `uuidUnixMillis`).

## Would `Temporal` change what the time is?

- **Java:** `Optional<Instant>`, the JDK's.
- **Here:** `UuidTimestamp`, frozen plain data of the two counts a `Date` and a
  `Temporal.Instant` are made from. Node 24.3.0, the oldest runtime admitted, has `Temporal`
  only under `--harmony-temporal`.
- **Why:** a `Date` cannot hold 100 nanoseconds. Where every admitted host has `Temporal`,
  `uuidTimestamp` could answer a `Temporal.Instant`, which has both properties under the same
  names, so a caller reading `epochMilliseconds` and `epochNanoseconds` would not change.
- **Needs:** none now: recorded for the day the oldest runtime admitted has `Temporal`.

## `tryParse` and `isValid` of a value that is no text answer `undefined` and `false`

- **Java:** `Uuids.tryParse(null)`, `Uuids.isValid(null)` and a parser's throw a
  `NullPointerException` naming `text` (`ConfigurableParserTest.aNullOptionIsRefusedWhenGiven`,
  `aRangeOutsideTheTextIsRefusedAtEntryByEveryForm`).
- **Here:** `tryParseUuid` and `parser.tryParse` answer `undefined`, and `isValidUuid` and
  `parser.isValid` answer `false`, for `undefined`, `null`, a number, an object and an array, and
  throw nothing. `parseUuid` and `parser.parse` throw a `TypeError`.
- **Why:** it is the rule the seven libraries share: the two forms that exist so that a caller
  need not catch are total. A caller without types that asks whether a field of a request is a
  UUID has a value of any type in hand. The other reading is that the wrong type is a
  programming error at every entry.
- **Needs:** the owner's word that the family's rule stands, against the Java's exception. No
  case of the hub can state it.

## Which option values are a violation, and which a `TypeError`?

- **Java:** `versions` is `long...` or `Collection<Integer>`, so every value is a whole number
  and `validate` judges its range; a null list or a null member is a `NullPointerException` when
  given. `validate` reports `(option, violation, other, value)` with `other` null and `value` 0
  where they do not apply.
- **Here:** a member of `versions` that is a `number` and not a whole number from 0 to 15 is
  `OUT_OF_RANGE` with that value: `-1`, `16`, and also `4.5`, `NaN` and `Infinity`, which Java
  cannot be given. `-0` is 0. A `TypeError` is thrown, by `uuidOptionViolations` and `uuidParser`
  alike, for options that are not an object, an option that is not an array, a member of
  `variants` that is not one of the four strings, and a member of `versions` that is not a
  `number` (a `bigint` included). A violation is a frozen object that has `value` only where it
  is `OUT_OF_RANGE` and `other` only where it is `CONFLICT`.
- **Why:** a number outside the field is a wrong value of the right type, which is what a
  violation is; anything else is the wrong type. A `TypeError`'s message holds no value given,
  and the `RangeError`'s only a number or a variant's own name, so each is safe to log.
- **Needs:** none: recorded as a difference. The hub's eight cases of refused options are all
  whole numbers and known variants, and each is a `RangeError` here. TSON gives the facet, a
  `bigint`, as `Number(version)`, which keeps every value from 0 to 15 and leaves every other
  one out of range.

## Is a refusal answered without an exception being made?

- **Java:** `parse(text, value, refusal)` hands the reason and index, or the constraint, to the
  caller's `UuidRefusal`, and `UuidParser.reader(value, refusal)` binds the two functions once
  (`CallerFunctionsTest`). `tson-atom`'s `UuidParser` uses it so that "a refused read builds one
  exception and not the library's as well".
- **Here:** `uuidRefusal(text)` answers why and where `parseUuid` would refuse a text, a string
  or its octets, as frozen data, `{ reason, index }`, and `undefined` where it would return a
  UUID. `parser.refusal(text)` answers the same, and `{ constraint, uuid }` where the text is a
  UUID and an option refuses it; `'reason' in refusal` tells the two apart. The types are
  `UuidSyntaxRefusal`, `UuidConstraintRefusal` and `UuidRefusal`, their union. The data is what
  the error states: the index counts UTF-16 units of a string and octets of an array, every
  reason states one, and the UUID is the one `UuidConstraintError` carries. `parseUuid` throws
  the error made from that data, so the two cannot disagree, and what is no text is a `TypeError`
  from each. TSON's atom asks `tryParseUuid` and, only where that answers `undefined`,
  `uuidRefusal`, so text that is no UUID makes one error; for the `version` facet it asks
  `parser.violation(uuid)` of the UUID read. The caller's functions and the reader bound once
  are not ported.
- **Why:** the owner's ruling for the seven libraries: one function beside each `parse<X>`, with
  its arguments, and one on each parser, answering as data what a hub's case states under
  `refused`. The caller's functions answer JVM allocation; what they carry that a JavaScript
  caller wants is the reason and index with no throw, and data gives it with no callback. The
  hub's 1,686 cases are asked of both functions, of the string and of its octets
  (`test/hub/uuid.test.ts`), and none differs.
- **Needs:** the hub's word on the name: `UuidRefusal` is the caller's function in the Java and
  the data here. A refusal as data is in no case's contract beyond what `refused` states, so the
  `uuid` of a constraint refusal is held by this repository's tests alone.

## Hub: what its contract leaves to a second reader

Each of these was settled here by reading the Java's `HubVectorsTest` or by a guess, and none
changes an answer of the library.

- **A port that reads no octets.** The README says the format reads "the same text as ASCII or
  UTF-8 octets where a port reads octets", and the shared contract lets a reader skip a case
  only for a lone surrogate. It does not say what a port that reads no octets does with the 42
  cases that hold `octets`. This port reads octets, so none is skipped.
- **A text with a lone surrogate has no UTF-8.** Two cases hold one
  (`beyond-ascii.surrogate.1`, `.2`). The contract does not say their octets are not read; the
  Java's reader leaves them out, and so does this one.
- **Whether a range is asked of every case.** "A read of a range of a larger text where the port
  has one": here a range of octets is a view, so every read of octets is of a view of a larger
  array, and no range of a string is read because there is no such function.
- **What reads the value's members.** The README's table of the value gives seven members and
  not which of a port's functions answers each. `unix_millis` and `instant` are one fact twice,
  and `instant`'s `seconds` and `nanos` are the fields of `java.time.Instant`; this port has
  that time as nanoseconds since 1970 and the test divides.
- **Whether a parser's judgement of a value is an entry point.** `parser.violation(uuid)` is not
  a read of a text, so the contract does not name it; the test holds it to every case with
  options, as the Java's does.
- **An empty list.** No case sets `"variants": []` or `"versions": []`. Here and in the Java an
  empty list is the option unset, which admits every UUID; "a UUID of a variant listed" could
  as well be read as admitting none.
- **A name in `variants` that is no variant.** No case states one, and the contract's faults
  cover an option's name and not its value. Here it is a `TypeError`.
- **What a value is made from.** "The reader makes the port's value from `value`": `most` and
  `least` are the two arguments of `java.util.UUID`'s constructor, and the `writes` family aims
  at "the sign bit of each set and clear", which is a hazard of signed 64-bit halves alone. A
  port without them joins the halves into 16 octets, as the README's next paragraph allows.
- **The order has no stated answer.** "A reader holds the port's order to it over the accepted
  values": the test sorts the 682 values the suite accepts, 553 of them distinct, by
  `compareUuids`, by the host's own order of strings, and by their octets as one unsigned
  number, and holds the three equal.

## Hub: where the suite leans on the Java

- **`module-tables` is the Java module's own tests**, by its `about`, and `choice-times` gives
  "the Java module's README" as where its answers come from. The rounding of the milliseconds of
  versions 1 and 6 toward the past is stated in the cases' README and in that README, and not in
  `docs/answers.md`, whose "What the time is" speaks of neither milliseconds nor rounding. The
  hub's own rule is that no port is the reference, so the choice belongs in `docs/answers.md`.
- **The one difference "that changes an answer" is the Java's**, and the cases' README carries a
  rule to admit it (see "A refusal by an option names the option").
- **Needs:** the hub's word. Nothing here disagrees with an answer: this port answers all 1,686
  cases as stated.

## TSON: `version: N` refuses a UUID of a variant RFC 9562 does not define

- **Java:** the Java TSON at its `main` builds `io.ltr8.uuid.UuidParser` with `versions(N)` and
  refuses a UUID of another variant as a validation error, "is not of RFC 9562's variant and has
  no version, expected version N", the nil and max UUIDs among them
  (`tson-atom` `UuidParser`, `UuidParserTest.aUuidOfAnotherVariantHasNoVersionAndIsRefusedInTheFamilysOwnWords`,
  `theVersionFacetAdmitsEveryVariantDigitOfRfc9562AndNoOther`,
  `theNilAndMaxUuidsHaveNoVersionUnderAnyFacet`; `SPEC-FEEDBACK.md` #4).
- **Here:** the same, through `uuidParser({ versions: [N] })`.
  - **Before the library was read through:** `!uuid ^ { version: 4 }` admitted
    `9f1c8e2a-4b7d-4e6f-0a3b-2c5d8e7f1a09`: the four bits were compared whatever the variant,
    read from the seventh octet. Under `version: 0` the nil UUID was admitted, and under
    `version: 15` the max.
  - **After:** each is a `TsonAtomValidationError` whose message is the text in quotes, then
    "is not of RFC 9562's variant and has no version, expected version N", and whose `expected`
    is `version N`. A UUID of the RFC's variant is judged as before, with the message as before.
    A `uuid` with no `version` admits every variant, as before.
  - **Holding the library to the hub's cases changed nothing TSON says.** The atom asks the
    parser only whether it refuses the UUID, and words the refusal from `uuidVersion`, so the
    constraint's new name does not reach it: `atom-uuid.test.ts` is unchanged and passes.
- **Why:** the change is in the Java TSON at its `main`. No conformance vector reads a UUID
  under a `version` (none of `tests/` does), so none decides it. The vendored spec is unchanged
  and words the facet as "a UUID whose RFC 9562 version field equals it"
  (`spec/tson-part2-schema.md`, §5.5), which does not say whether the variant is part of the
  test.
- **Needs:** none for the port, which agrees with the reference. The spec's wording is the
  reference's open feedback item, not this repository's.

## TSON: a `version` no UUID can have is refused when the schema loads

- **Java:** `!uuid ^ { version: 16 }` and `!net.uuid_type { version: 99 }` are refused at schema
  load, "version 16 is outside the family range 0-15" (`UuidVersionCoherenceTest`,
  `SPEC-FEEDBACK.md` #5). `tson-atom`'s `UuidParser` then treats such a version reaching it as a
  broken invariant, an `IllegalStateException`.
- **Here:** the same refusal, in the same words, from `uuid_type`'s coherence in
  `compiler/atomChecks.ts` (`atomChecks.test.ts`). Before the library was read through, the
  schema loaded and every UUID read under it was refused. The atom still refuses every UUID
  where it is built directly from such a body, by a step of its own, and does not throw.
- **Why:** the reference refuses it, and a body that admits no value is no type.
- **Needs:** whether the atom's step becomes a thrown invariant, as the Java's is.

## TSON: a text that is no UUID is refused with the place, which the Java TSON does not state

- **Java:** the message ends "expected RFC 9562's 8-4-4-4-12 hex-and-hyphen form (§5.5)"
  (`UuidParserTest.aMalformedUuidIsRefusedInTheFamilysOwnWords`).
- **Here:** the same, and then ": a hexadecimal digit belongs at index 1" for `1-2-3-4-5`.
- **Why:** it is behaviour that tests hold (`atom-uuid.test.ts`, "a refusal says where the text
  stopped being a UUID").
- **Needs:** none: recorded as a difference between the two TSONs.

## Integration: the hub's documents are behind its cases

- **Java:** n/a.
- **Here:** the hub's `docs/surface.md` names the variant `RFC_9562`, gives `-1` as the index of
  a refusal for the length, and lacks every row marked **new** above: the reads of octets,
  `tryParse` and `isValid`, the three questions of the time, the parser, its options and the
  constraint refusal. Its `README.md` says of the conformance suite "It is not written yet", and
  its "What the library answers" lacks the parser.
- **Why:** they are the hub's.
- **Needs:** the hub's documents brought to its cases, and its ruling on the entries above.
