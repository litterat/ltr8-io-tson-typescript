# uuid: questions for the owner and the hub

`packages/tson/src/uuid/` is the TypeScript port of `ltr8-uuid`. Three sources state what it
answers:

- **the hub's stated cases**, `ltr8-uuid`'s `conformance/cases/` at `6b7f809`, the commit
  `scripts/fetch-references.sh` pins: 1,690 cases in 17 files, written to version 2 of the case
  format, with the contract in their `README.md`. A case states a UUID as its 16 octets and its
  exact time as one count of nanoseconds. `packages/tson/test/hub/uuid.test.ts` holds every one
  through every entry point of the library; all 1,690 pass, none is listed as a difference, and
  the port declares no capability it lacks, so none is skipped;
- **tson-java's copy**, `ltr8-io-tson-java/ltr8-uuid`, the Java module the cases were written
  beside;
- **the hub's documents**, `README.md` and `docs/`, whose `docs/surface.md` names each port's
  entry point for each question.

The owner's ruling is that tson-java's copy is followed wherever it and the hub disagree, for
the name of the variant and for all of the library. The cases, the hub's documents and
tson-java's copy now agree on every answer: the variant `IETF`, a refusal for the length at a
position, a constraint named as its option, and an empty list that makes no parser.

## The questions, and their names

A row marked **new** is a question the hub's `docs/surface.md` gives the TypeScript no name for.
The Java names are those of tson-java's copy.

| Question                                   | Java (tson-java's copy)                                             | TypeScript, here                                                                 |     |
| ------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --- |
| A UUID                                     | `java.util.UUID`                                                    | `Uuid`, its lower-case text under a branded type                                 |     |
| A UUID from its text                       | `Uuids.parse(text)`                                                 | `parseUuid(text)`                                                                |     |
| A UUID from the octets of its text         | `Uuids.parse(octets, from, to)`, a `byte[]` and a range of it       | `parseUuid(octets)`, a `Uint8Array`; a range is `octets.subarray(from, to)`      |     |
| The same, or nothing                       | `Uuids.tryParse(text)` → `Optional<UUID>`                           | `tryParseUuid(text)` → `Uuid` or `undefined`, of a string or of octets           |     |
| Whether text is a UUID's                   | `Uuids.isValid(text)`                                               | `isValidUuid(text)`, of a string or of octets                                    |     |
| Its text, in lower case                    | `uuid.toString()`                                                   | the value itself                                                                 |     |
| Its text from its two halves               | `Uuids.writeText(most, least, destination)`                         | none: `uuidFromBytes(octets)` is the text of the 16 octets                       |     |
| Its 16 octets, and a UUID from them        | `Uuids.toBytes(uuid)`, `Uuids.ofBytes(octets)`                      | `uuidToBytes(uuid)`, `uuidFromBytes(octets)`                                     |     |
| The all-zero and the all-one UUIDs         | `Uuids.NIL`, `Uuids.MAX`                                            | `NIL_UUID`, `MAX_UUID`                                                           |     |
| Order by the octets as unsigned numbers    | `Uuids.OCTET_ORDER`                                                 | `compareUuids(a, b)`                                                             |     |
| Equality                                   | `equals`, `hashCode`                                                | `===`                                                                            |     |
| The variant                                | `Uuids.variant(uuid)` → `UuidVariant`                               | `uuidVariant(uuid)` → one of four strings                                        |     |
| The four variants                          | `NCS_COMPATIBLE`, `IETF`, `MICROSOFT_COMPATIBLE`, `RESERVED_FUTURE` | `NCS_COMPATIBLE`, `IETF`, `MICROSOFT_COMPATIBLE`, `RESERVED_FUTURE`              |     |
| The version, in the RFC's variant alone    | `Uuids.version(uuid)` → `OptionalInt`                               | `uuidVersion(uuid)` → `number` or `undefined`                                    |     |
| The timestamp field as the RFC lays it out | `Uuids.timestampField(uuid)` → `OptionalLong`                       | `uuidTimestampField(uuid)` → `bigint` or `undefined`                             |     |
| The time, in milliseconds from 1970        | `Uuids.unixMillis(uuid)` → `OptionalLong`                           | `uuidEpochMilliseconds(uuid)` → `number` or `undefined`                          |     |
| The time, exactly                          | `Uuids.timestampInstant(uuid)` → `Optional<Instant>`                | `uuidTimestamp(uuid)` → `{ epochMilliseconds, epochNanoseconds }` or `undefined` |     |
| A parser of some variants or versions      | `Uuids.parser().variants(..).versions(..).build()` → `UuidParser`   | `uuidParser({ variants, versions })` → `UuidParser`, a frozen object             |     |
| The parser of every UUID                   | `UuidParser.ANY`                                                    | `uuidParser()`                                                                   |     |
| Its reads                                  | `parser.parse`, `tryParse`, `isValid`, of text and of octets        | `parser.parse`, `tryParse`, `isValid`, of a string and of octets                 |     |
| The first option a UUID breaks             | `parser.violation(uuid)` → `Optional<Constraint>`                   | `parser.violation(uuid)` → `'VARIANTS'`, `'VERSIONS'` or `undefined`             |     |
| Its options                                | `parser.variants()`, `parser.versions()`, an unset one empty        | `parser.options` → `{ variants, versions }`, frozen, an unset one empty          |     |
| Options judged without a parser            | `builder.validate(refusal)`, a call for each violation              | `uuidOptionViolations(options)` → a list                                         |     |
| A violation of the options                 | `(option, violation, other, value)`                                 | `{ rule, option, message }`, with `other` or `index` where they apply            | new |
| The options and what is wrong              | `VARIANTS`, `VERSIONS`; `EMPTY`, `OUT_OF_RANGE`, `CONFLICT`         | `variants`, `versions`; the same three rules, as strings                         | new |
| Text that is no UUID is refused            | `UuidSyntaxException`                                               | `UuidSyntaxError`, a `SyntaxError`                                               |     |
| Why, and where                             | `reason()`, `index()`                                               | `error.reason`, `error.index`                                                    |     |
| A UUID the options refuse                  | `UuidConstraintException`                                           | `UuidConstraintError`, a `RangeError`                                            |     |
| Which option, and the UUID                 | `constraint()`, `uuid()`: `VARIANTS` or `VERSIONS`                  | `error.constraint`, `error.uuid`: `'VARIANTS'` or `'VERSIONS'`                   |     |
| Why and where, with no exception made      | `parse(text, value, refusal)`, the caller's `UuidRefusal`           | `uuidRefusal(text)`, `parser.refusal(text)` → frozen data or `undefined`         | new |
| Options no parser has                      | `IllegalArgumentException` from `build()`                           | `RangeError` from `uuidParser`                                                   |     |
| Octets that are not 16                     | `IllegalArgumentException`                                          | `RangeError`                                                                     |     |
| An argument of the wrong type              | `NullPointerException` for null                                     | `TypeError`                                                                      |     |

## What is not done

- **Text over a range of a larger string.** `parse(text, from, to)` and its `tryParse` and
  `isValid` are not ported: a caller reads `text.slice(from, to)` and adds `from` to a refusal's
  index. A range of octets needs no function: `octets.subarray(from, to)` is a view and no copy.
  The contract asks a range only of a port that has one, so no case is skipped for it.
- **The caller's value and refusal functions, and the reader bound once** (`UuidValue`,
  `UuidRefusal`, `UuidReader`, `parse(text, value, refusal)`). Not ported: the refusal is
  answered as data. See "A refusal is answered without an exception being made".
- **`writeText`, and the 16 octets at an offset** (`ofBytes(octets, offset)`,
  `toBytes(uuid, destination, offset)`). Not ported. See "There is no writer, because the value
  is its text".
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
- **Why:** the owner's ruling. The hub's cases, its `docs/surface.md` and its `docs/answers.md`
  state it.
- **Needs:** none.

## A refusal for the length states a position, so every refusal has an index

- **Java:** tson-java's copy states "the index of the 37th character where there are more, and
  the end of the text where there are fewer" (`UuidSyntaxException.Reason.LENGTH`): `""` is
  `LENGTH 0`, `"f81d4fae"` is `LENGTH 8`, a valid text and one more character is `LENGTH 36`.
- **Here:** the same: `Math.min(text.length, 36)` (`parser.ts` `faultIndex`). `UuidSyntaxError`'s
  `index` is a `number` and never absent: the family's rule that a refusal with no position has
  no `index` property does not arise in this library, because every reason names an index. It
  is the same number in every unit, since every character before it is ASCII. TSON does not
  read the index of a `LENGTH` refusal (`atom/network/uuid.ts` says "it is not 36 characters
  long").
- **Why:** the owner's ruling. The hub's cases state it, 102 of them refused for `LENGTH`, each
  with an index, and so do its `docs/surface.md` and `docs/answers.md`.
- **Needs:** none.

## A refusal by an option names the option: `VARIANTS` and `VERSIONS`

- **Java:** `UuidConstraintException.Constraint` is `VARIANTS` or `VERSIONS`, the option that
  refused the UUID.
- **Here:** `UuidConstraint` is `'VARIANTS' | 'VERSIONS'`, in `error.constraint`, in a
  constraint refusal's data, and in what `parser.violation(uuid)` answers. `variants` is judged
  first: a UUID whose variant it does not list is `VARIANTS`. Then `versions`: a UUID of another
  variant than `IETF`, or of a version not listed, is `VERSIONS`. With `error.uuid` a caller
  tells the two refusals of `VERSIONS` apart: `uuidVersion(error.uuid)` is `undefined` where the
  UUID has no version.
- **Why:** the owner's ruling for every library, that a constraint is named as its option. The
  contract every hub shares defines `constraint` as "the name of the option the value read
  breaks", named in the port's own casing; the hub's 67 constraint refusals state `variants` or
  `versions`, and its `docs/differences.md` lists no difference that changes an answer.
- **Needs:** none.

## A list option is the set it holds, and an empty one makes no parser

- **Java:** `Builder.validate` reports `variants`, then `versions`, set to an empty list as
  `EMPTY`, before any value of `versions` out of range, and `build()` throws an
  `IllegalArgumentException`, "variants is empty, so the parser would admit nothing".
  `parser.variants()` and `parser.versions()` answer an unset option as an empty list.
- **Here:** the same, in the same order and the same words: `uuidOptionViolations` answers
  `{ rule: 'EMPTY', option: 'variants', message }` and `uuidParser` throws a `RangeError`. A list's
  order and repeats change nothing a parser admits. `parser.options` answers an unset option as
  an empty list, which no parser holds, so the two cannot be confused.
- **Why:** the owner's ruling for every library: an option list is the set it holds, never a way
  of saying the option is unset, and an empty list that admits what it holds admits nothing. The
  hub's `options.refused.9` and `.10` state it.
- **Needs:** none.

## A UUID is read from the octets of its text, by the same functions

- **Java:** `Uuids.parse(byte[], from, to)`, `tryParse` and `isValid`, and a parser's, read ASCII
  or UTF-8 octets over a range of an array, in place, with a refusal's index into the caller's
  array (`ByteInputTest`). There is no form for a whole array.
- **Here:** `parseUuid`, `tryParseUuid`, `isValidUuid`, `uuidRefusal` and a parser's four take a
  `string | Uint8Array`. Octets are judged one at a time as they stand, so one beyond ASCII is
  never a digit nor a hyphen and no decoding is done; a refusal's index counts octets, into the
  array given, which for a range is the view `octets.subarray(from, to)`. Only a `Uint8Array` is
  octets: an `ArrayBuffer`, a `DataView`, another typed array and an array of numbers are no
  text, a `TypeError` from `parse` and `undefined` and `false` from the other two. A refusal's
  message quotes each octet as the character of its value, as the Java's does, and says
  "expected 36 octets, found N".
- **Why:** the hub's suite reads octets: 42 cases hold `octets` that are no UTF-8, and the
  contract asks that a text's own octets be read where a port reads octets. One name for both,
  and not a `parseUuidOctets` beside it, because the question is the same and a `typeof` tells
  them apart; the Java overloads `parse` the same way. The hub's `docs/surface.md` gives these
  names.
- **Needs:** none. The family's rule that `tryParse` and `isValid` throw nothing "a non-string
  included" reads here as "what is neither a string nor a `Uint8Array`".

## There is no writer, because the value is its text

- **Java:** `Uuids.writeText(most, least, byte[], offset)` and
  `writeText(most, least, StringBuilder)` write the text from the two halves, so that a caller
  holding them builds no `UUID` (`WriteTextTest`); `Uuids.toBytes(uuid, destination, offset)`
  and `Uuids.ofBytes(octets, offset)` convert in place.
- **Here:** no `uuidText`. A `Uuid` is its lower-case text, so the value read is what is
  written, and the hub's test writes it as it stands. A case that states a value states its 16
  octets, and `uuidFromBytes(octets)` is their text: that is the writer the `writes` family is
  held to. `uuidFromBytes(buffer.subarray(offset, offset + 16))` reads in place, a view and no
  copy (`conversion.test.ts`); `destination.set(uuidToBytes(uuid), offset)` writes through one
  array of 16. The text as ASCII octets is the host's `TextEncoder`.
- **Why:** the Java's writers exist so that a JVM caller allocates nothing. A `uuidText(uuid)`
  here would return its argument. The hub's `docs/surface.md` gives the TypeScript's text as
  "the value itself" and no writer from the halves.
- **Needs:** none.

## The time is three questions, as in tson-java's copy

- **Java:** `Uuids.timestampField` (the field as the RFC lays it out, in its own unit),
  `Uuids.unixMillis` (milliseconds from 1970) and `Uuids.timestampInstant` (an `Instant`). The
  hub's cases state the three as `timestamp`, `unix_millis` and `instant`, the last as one count
  of nanoseconds since 1970.
- **Here:** the same three questions and answers: `uuidTimestampField(uuid)`, a `bigint`
  because 60 bits are more than a `number` holds exactly; `uuidEpochMilliseconds(uuid)`, a
  `number`; and `uuidTimestamp(uuid)`, the counterpart of `timestampInstant`
  (`timestamp.test.ts` holds the last two equal over 3,016 UUIDs). A case's `instant` is
  `epochNanoseconds` as it stands.
- **Why:** the questions are tson-java's; the names are this host's, and the hub's
  `docs/surface.md` gives them. There is no `Instant` here: the value of `uuidTimestamp` is a
  `UuidTimestamp`, the two counts a `Date` and a `Temporal.Instant` are made from, under
  `Temporal`'s own property names.
- **Needs:** none.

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
  throw nothing. `parseUuid`, `parser.parse`, `uuidRefusal` and `parser.refusal` throw a
  `TypeError`.
- **Why:** it is the rule the seven libraries share: the two forms that exist so that a caller
  need not catch are total. A caller without types that asks whether a field of a request is a
  UUID has a value of any type in hand.
- **Needs:** the owner's word that the family's rule stands, against the Java's exception. No
  case of the hub can state it.

## Which option values are a violation, and which a `TypeError`?

- **Java:** `versions` is `long...` or `Collection<Integer>`, so every value is a whole number
  and `validate` judges its range; a null list or a null member is a `NullPointerException` when
  given. `validate` reports `(option, violation, other, value)` with `other` null and `value` 0
  where they do not apply.
- **Here:** a list set empty is `EMPTY`. A member of `versions` that is a `number` and not a
  whole number from 0 to 15 is `OUT_OF_RANGE` with its index: `-1`, `16`, and also `4.5`, `NaN`
  and `Infinity`, which Java cannot be given. `-0` is 0. A `TypeError` is thrown, by
  `uuidOptionViolations` and `uuidParser` alike, for options that are not an object, an option
  that is not an array, a member of `variants` that is not one of the four strings, and a member
  of `versions` that is not a `number` (a `bigint` included). A violation is a frozen object in
  the seven libraries' one shape (`README.md`), `{ rule, option, other?, index?, message }`: it
  has `index` only where it is `OUT_OF_RANGE` and `other` only where it is `CONFLICT`, and holds
  no value, the caller holding its options; the message states the value.
- **Why:** a number outside the field, and a list that admits nothing, are wrong values of the
  right type, which is what a violation is; anything else is the wrong type. A `TypeError`'s
  message holds no value given, and the `RangeError`'s only a number or a variant's own name, so
  each is safe to log.
- **Needs:** none: recorded as a difference. The hub's 12 cases of refused options are all
  whole numbers, known variants and empty lists, and each is a `RangeError` here.

## A refusal is answered without an exception being made

- **Java:** `parse(text, value, refusal)` hands the reason and index, or the constraint, to the
  caller's `UuidRefusal`, and `UuidParser.reader(value, refusal)` binds the two functions once
  (`CallerFunctionsTest`).
- **Here:** `uuidRefusal(text)` answers why and where `parseUuid` would refuse a text, a string
  or its octets, as frozen data, `{ reason, index }`, and `undefined` where it would return a
  UUID. `parser.refusal(text)` answers the same, and `{ constraint, uuid }` where the text is a
  UUID and an option refuses it; `'reason' in refusal` tells the two apart. The types are
  `UuidSyntaxRefusal`, `UuidConstraintRefusal` and `UuidRefusal`, their union. The data is what
  the error states, and `parseUuid` throws the error made from it, so the two cannot disagree.
  TSON's atom asks `tryParseUuid` and, only where that answers `undefined`, `uuidRefusal`, so
  text that is no UUID makes one error; for the `version` facet it asks `parser.violation(uuid)`
  of the UUID read.
- **Why:** the owner's ruling for the seven libraries: one function beside each `parse<X>`, and
  one on each parser, answering as data what a hub's case states under `refused`. The hub's
  1,690 cases are asked of both, of the string and of its octets (`test/hub/uuid.test.ts`).
- **Needs:** the hub's `docs/surface.md` to give the TypeScript's names: its row "Why and where a
  text is refused, answered without raising" names the Java's alone. `UuidRefusal` is the
  caller's function in the Java and the data here.

## Hub: what its contract leaves to a second reader

Version 2 of the case format answers most of what a second reader had to guess: a port that
reads no octets declares the capability, a text holding a lone surrogate is never read as
octets, the judgement of a value by the options is an entry point, a value is made from its 16
octets, and an empty list builds no parser. What remains, none of which changes an answer:

- **A name in `variants` that is no variant.** No case states one, and the contract's faults
  cover an option's name and not its value. Here it is a `TypeError`.
- **The order has no stated answer.** "A reader holds the port's order to it over the accepted
  values": the test sorts the 682 values the suite accepts, 553 of them distinct, by
  `compareUuids`, by the host's own order of strings, and by their octets as one unsigned
  number, and holds the three equal.

## TSON: `version: N` refuses a UUID of a variant RFC 9562 does not define

- **Java:** the Java TSON builds `io.ltr8.uuid.UuidParser` with `versions(N)` and refuses a UUID
  of another variant as a validation error, "is not of RFC 9562's variant and has no version,
  expected version N", the nil and max UUIDs among them (`tson-atom` `UuidParser`,
  `UuidParserTest.aUuidOfAnotherVariantHasNoVersionAndIsRefusedInTheFamilysOwnWords`,
  `theVersionFacetAdmitsEveryVariantDigitOfRfc9562AndNoOther`,
  `theNilAndMaxUuidsHaveNoVersionUnderAnyFacet`; `SPEC-FEEDBACK.md` #4).
- **Here:** the same, through `uuidParser({ versions: [N] })`: a `TsonAtomValidationError` whose
  message is the text in quotes, then "is not of RFC 9562's variant and has no version, expected
  version N", and whose `expected` is `version N`. A UUID of the RFC's variant and another
  version "is version M, expected version N". A `uuid` with no `version` admits every variant.
  The atom asks the parser only whether it refuses the UUID, and words the refusal from
  `uuidVersion`, so the constraint's name does not reach it.
- **Why:** the reference does so. No conformance vector reads a UUID under a `version`, so none
  decides it. The vendored spec words the facet as "a UUID whose RFC 9562 version field equals
  it" (`spec/tson-part2-schema.md`, §5.5), which does not say whether the variant is part of the
  test.
- **Needs:** none for the port, which agrees with the reference. The spec's wording is the
  reference's open feedback item, not this repository's.

## TSON: a `version` no UUID can have is refused when the schema loads

- **Java:** `!uuid ^ { version: 16 }` and `!net.uuid_type { version: 99 }` are refused at schema
  load, "version 16 is outside the family range 0-15" (`UuidVersionCoherenceTest`,
  `SPEC-FEEDBACK.md` #5). `tson-atom`'s `UuidParser` treats such a version reaching it as a
  broken invariant, an `IllegalStateException`.
- **Here:** the same refusal, in the same words, from `uuid_type`'s coherence in
  `compiler/atomChecks.ts` (`atomChecks.test.ts`; the corpus's
  `a-uuid-refinement-with-a-version-above-fifteen`). `createUuidParser` given such a body throws
  a `TsonInternalError`, "a facet of 'uuid' reached a reader without its coherence check", as
  the temporal atoms do (`atom/temporal/facets.ts`, `coherent`), and builds no reader.
- **Why:** the owner's ruling: a broken body is an invariant broken, never a diagnostic of the
  data.
- **Needs:** none.

## TSON: a text that is no UUID is refused with the place, which the Java TSON does not state

- **Java:** the message ends "expected RFC 9562's 8-4-4-4-12 hex-and-hyphen form (§5.5)"
  (`UuidParserTest.aMalformedUuidIsRefusedInTheFamilysOwnWords`).
- **Here:** the same, and then ": a hexadecimal digit belongs at index 1" for `1-2-3-4-5`.
- **Why:** it is behaviour that tests hold (`atom-uuid.test.ts`, "a refusal says where the text
  stopped being a UUID").
- **Needs:** none: recorded as a difference between the two TSONs.
