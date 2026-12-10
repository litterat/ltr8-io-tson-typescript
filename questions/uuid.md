# uuid: questions for the owner and the hub

`packages/tson/src/uuid/` is the TypeScript port of `ltr8-uuid`. Three sources state what it
answers, and they do not agree:

- **the hub**, `ltr8-uuid` (`README.md`, `docs/surface.md`, `docs/answers.md`,
  `docs/differences.md`), the contract for the names and answers it states;
- **the hub's Java port**, `ltr8-uuid-java`, which is what the hub's documents describe;
- **tson-java's copy**, `ltr8-io-tson-java/ltr8-uuid`, which is ahead of both (its `BACKLOG.md`
  lists by how much: #1261, #1265, #1268, #1272, #1287, #1294) and is the newest statement of the
  questions.

This port follows the hub for every name and answer the hub states, adds what tson-java's copy
asks beyond it, and records each disagreement below.

## The questions, and their names

A row marked **new** is a question the hub's `docs/surface.md` does not list yet. The Java names
are those of tson-java's copy.

| Question                                   | Java (tson-java's copy)                                             | TypeScript, here                                                                 |               |
| ------------------------------------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------- |
| A UUID                                     | `java.util.UUID`                                                    | `Uuid`, its lower-case text under a branded type                                 |               |
| A UUID from its text                       | `Uuids.parse(text)`                                                 | `parseUuid(text)`                                                                |               |
| The same, or nothing                       | `Uuids.tryParse(text)` → `Optional<UUID>`                           | `tryParseUuid(text)` → `Uuid` or `undefined`                                     | new           |
| Whether text is a UUID's                   | `Uuids.isValid(text)`                                               | `isValidUuid(text)`                                                              | new           |
| Its text, in lower case                    | `uuid.toString()`                                                   | the value itself                                                                 |               |
| Its 16 octets, and a UUID from them        | `Uuids.toBytes(uuid)`, `Uuids.ofBytes(octets)`                      | `uuidToBytes(uuid)`, `uuidFromBytes(octets)`                                     |               |
| The all-zero and the all-one UUIDs         | `Uuids.NIL`, `Uuids.MAX`                                            | `NIL_UUID`, `MAX_UUID`                                                           |               |
| Order by the octets as unsigned numbers    | `Uuids.OCTET_ORDER`                                                 | `compareUuids(a, b)`                                                             |               |
| Equality                                   | `equals`, `hashCode`                                                | `===`                                                                            |               |
| The variant                                | `Uuids.variant(uuid)` → `UuidVariant`                               | `uuidVariant(uuid)` → one of four strings                                        |               |
| The four variants                          | `NCS_COMPATIBLE`, `IETF`, `MICROSOFT_COMPATIBLE`, `RESERVED_FUTURE` | `NCS_COMPATIBLE`, `RFC_9562`, `MICROSOFT_COMPATIBLE`, `RESERVED_FUTURE`          | differs       |
| The version, in the RFC's variant alone    | `Uuids.version(uuid)` → `OptionalInt`                               | `uuidVersion(uuid)` → `number` or `undefined`                                    |               |
| The timestamp field as the RFC lays it out | `Uuids.timestampField(uuid)` → `OptionalLong`                       | `uuidTimestampField(uuid)` → `bigint` or `undefined`                             | new           |
| The time, in milliseconds from 1970        | `Uuids.unixMillis(uuid)` → `OptionalLong`                           | `uuidEpochMilliseconds(uuid)` → `number` or `undefined`                          | new           |
| The time, exactly                          | `Uuids.timestampInstant(uuid)` → `Optional<Instant>`                | `uuidTimestamp(uuid)` → `{ epochMilliseconds, epochNanoseconds }` or `undefined` | differs       |
| A parser of some variants or versions      | `Uuids.parser().variants(..).versions(..).build()` → `UuidParser`   | `uuidParser({ variants, versions })` → `UuidParser`, a frozen object             | new           |
| The parser of every UUID                   | `UuidParser.ANY`                                                    | `uuidParser()`                                                                   | new           |
| Its reads                                  | `parser.parse`, `tryParse`, `isValid`                               | `parser.parse`, `tryParse`, `isValid`                                            | new           |
| The first option a UUID breaks             | `parser.violation(uuid)` → `Optional<Constraint>`                   | `parser.violation(uuid)` → `'VARIANT'`, `'VERSION'` or `undefined`               | new           |
| Its options                                | `parser.variants()`, `parser.versions()`                            | `parser.options` → `{ variants, versions }`, frozen                              | new           |
| Options judged without a parser            | `builder.validate(refusal)`, a call for each violation              | `uuidOptionViolations(options)` → a list                                         | new           |
| A violation of the options                 | `(option, violation, other, value)`                                 | `{ option, violation, value }` or `{ option, violation, other }`                 | new           |
| The options and what is wrong              | `VARIANTS`, `VERSIONS`; `OUT_OF_RANGE`, `CONFLICT`                  | the same, as strings                                                             | new           |
| Text that is no UUID is refused            | `UuidSyntaxException`                                               | `UuidSyntaxError`, a `SyntaxError`                                               |               |
| Why, and where                             | `reason()`, `index()`                                               | `error.reason`, `error.index`                                                    | index differs |
| A UUID the options refuse                  | `UuidConstraintException`                                           | `UuidConstraintError`, a `RangeError`                                            | new           |
| Which option, and the UUID                 | `constraint()`, `uuid()`                                            | `error.constraint`, `error.uuid`                                                 | new           |
| Options no parser has                      | `IllegalArgumentException` from `build()`                           | `RangeError` from `uuidParser`                                                   | new           |
| Octets that are not 16                     | `IllegalArgumentException`                                          | `RangeError`                                                                     |               |
| An argument of the wrong type              | `NullPointerException` for null                                     | `TypeError`                                                                      |               |

## What is not done

- **Text over a range, and text held as octets.** `parse(text, from, to)`, `parse(byte[], from, to)`
  and their `tryParse` and `isValid` are not ported. See "Is a UUID read from octets".
- **The caller's value and refusal functions, and the reader bound once** (`UuidValue`,
  `UuidRefusal`, `UuidReader`, `parse(text, value, refusal)`). Not ported. See "Is a refusal
  answered without an exception".
- **`writeText`, and the 16 octets at an offset** (`ofBytes(octets, offset)`,
  `toBytes(uuid, destination, offset)`). Not ported. See "Are the writers into a buffer wanted".
- **A `version` outside 0 to 15 is not refused at schema load.** The Java TSON refuses it there;
  the check belongs to `packages/tson/src/compiler/atomChecks.ts`, which is not this library's
  file. See the Integration entries.
- **`CLAUDE.md`, `STATUS.md` and the hub's `docs/surface.md` are not changed.** Each describes
  the library without a parser. See the Integration entries.
- **Run on one host only**: Node 24.3.0, which carries Unicode 16.0. Nothing in the library reads
  a Unicode property, so no answer depends on the host's version, but the newest Node 24 was not
  run.
- **No test holds every form to one scan** as the Java's `ExactFormOracleTest` does: there is
  one scan here and no faster reading beside it to hold to it.

## The variant RFC 9562 defines is named `RFC_9562` at the hub and `IETF` in tson-java's copy: which is it?

- **Java:** `UuidVariant.IETF` in tson-java's copy (renamed from `RFC_9562`, #1265), and
  `UuidVariant.RFC_9562` in `ltr8-uuid-java`. The hub's `docs/surface.md` lists `RFC_9562` for
  both languages. tson-java's `SPEC-FEEDBACK.md` #6 gives the reason for `IETF`: "named for the
  body that defines it and not `rfc9562`, so that the name outlives the RFC's number."
- **Here:** `'RFC_9562'`: in `UuidVariant`, in what `uuidVariant` answers, in
  `UuidParserOptions.variants`, and in the message of the conflicting-options `RangeError`
  ("does not hold RFC_9562").
- **Why:** the hub states the name, and a name the hub states is followed. RFC 9562 itself names
  the variant neither way: Table 1 of section 4.1 calls it "The variant specified in this
  document."
- **Needs:** the hub's ruling on the name. A rename here is the type, one message and the tests
  that name it; in TSON nothing names the variant.

## A refusal for the length states index `-1` at the hub and a position in tson-java's copy: which is it?

- **Java:** tson-java's copy (#1294) states "the index of the 37th character where there are
  more, and the end of the text where there are fewer" (`UuidSyntaxException.Reason.LENGTH`,
  `UuidParser.scan`): `""` is `LENGTH 0`, `"f81d4fae"` is `LENGTH 8`, a valid text and one more
  character is `LENGTH 36`. `ltr8-uuid-java` states `-1`, and the hub's `docs/answers.md` says a
  port "refuses for the length, with the index `-1`".
- **Here:** `-1` (`UuidSyntaxError.index`, `parser.ts` `faultIndex`).
- **Why:** the hub states the answer. tson-java's index is also the same in every unit, since
  every character before it is ASCII: for a whole string it is `Math.min(text.length, 36)`, so
  the change here is one line and the nine `LENGTH` rows of `parse.test.ts`. TSON does not read
  the index of a `LENGTH` refusal (`atom/network/uuid.ts` says "it is not 36 characters long").
- **Needs:** the hub's ruling, since `reason` and `index` are the contract across ports.

## The time is one question at the hub and three in tson-java's copy: are these the names?

- **Java:** tson-java's copy (#1272) has `Uuids.timestampField` (the field as the RFC lays it
  out, in its own unit), `Uuids.unixMillis` (milliseconds from 1970) and `Uuids.timestampInstant`
  (an `Instant`), and has no `Uuids.timestamp`. `ltr8-uuid-java` and the hub's `docs/surface.md`
  have `Uuids.timestamp(uuid)` → `Optional<Instant>` alone.
- **Here:** `uuidTimestamp(uuid)` is kept, with the hub's name and answer, and is the
  counterpart of `timestampInstant`. Two are added: `uuidTimestampField(uuid)`, a `bigint`
  because 60 bits are more than a `number` holds exactly, and `uuidEpochMilliseconds(uuid)`, a
  `number`, which is always `uuidTimestamp(uuid)?.epochMilliseconds`
  (`timestamp.test.ts` holds the two equal over 3,016 UUIDs).
- **Why:** the hub's name is followed for what the hub states. `uuidEpochMilliseconds` is named
  for the property it equals and for `Temporal`'s own word, not `uuidUnixMillis`: it is what
  `new Date` takes, and a caller sorting version 7 UUIDs by time wants the number without a
  `bigint` and an object made for it.
- **Needs:** whether `uuidTimestamp` keeps its name once the Java's is `timestampInstant`;
  whether `uuidEpochMilliseconds` stays, being a second way to an answer `uuidTimestamp` gives;
  and its name.

## Would `Temporal` change what the time is?

- **Java:** `Optional<Instant>`, the JDK's.
- **Here:** `UuidTimestamp`, frozen plain data of the two counts a `Date` and a
  `Temporal.Instant` are made from. Node 24.3.0, the oldest runtime admitted, has `Temporal`
  only under `--harmony-temporal`.
- **Why:** a `Date` cannot hold 100 nanoseconds. Where every admitted host has `Temporal`,
  `uuidTimestamp` could answer a `Temporal.Instant`, which has both properties under the same
  names, so a caller reading `epochMilliseconds` and `epochNanoseconds` would not change.
- **Needs:** none now: recorded for the day the oldest runtime admitted has `Temporal`.

## `tryParse` and `isValid` of a value that is no string: nothing, or a `TypeError`?

- **Java:** `Uuids.tryParse(null)`, `Uuids.isValid(null)` and a parser's throw a
  `NullPointerException` naming `text` (`ConfigurableParserTest.aNullOptionIsRefusedWhenGiven`,
  `aRangeOutsideTheTextIsRefusedAtEntryByEveryForm`).
- **Here:** `tryParseUuid` and `parser.tryParse` answer `undefined`, and `isValidUuid` and
  `parser.isValid` answer `false`, for `undefined`, `null`, a number, an object and an array, and
  throw nothing. `parseUuid` and `parser.parse` throw a `TypeError`, as before.
- **Why:** the brief says `tryParse` "throws nothing". A caller without types that asks whether
  a field of a request is a UUID has a value of any type in hand, and a validator that throws on
  what it is asked to judge is no validator. The other reading is that the wrong type is a
  programming error at every entry.
- **Needs:** one rule for the six libraries, since each makes this choice.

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
- **Needs:** none: recorded as a difference. TSON gives the facet, a `bigint`, as
  `Number(version)`, which keeps every value from 0 to 15 and leaves every other one out of
  range.

## Is a UUID read from octets, or from a range of a larger text?

- **Java:** every read takes a `CharSequence` whole or over `[from, to)`, and ASCII or UTF-8
  octets over a range of a `byte[]`, read in place, with a refusal's index into the caller's own
  buffer (`CharSequenceInputTest`, `ByteInputTest`).
- **Here:** a read takes a string, whole. A caller with a larger text reads
  `text.slice(from, to)` and adds `from` to a refusal's index; one with octets decodes them
  first.
- **Why:** the brief names ranges as what is not ported: they avoid a copy the JVM makes and a
  JavaScript engine mostly does not (a slice of 36 characters). Octets are another matter: a
  UUID arriving in a `Uint8Array` is common, and decoding 36 octets to judge them is a string
  made for nothing.
- **Needs:** whether `parseUuid`, `tryParseUuid` and `isValidUuid` should also take a
  `Uint8Array` of the text's octets. The scan is by code unit already, so it is small.

## Is a refusal answered without an exception being made?

- **Java:** `parse(text, value, refusal)` hands the reason and index, or the constraint, to the
  caller's `UuidRefusal`, and `UuidParser.reader(value, refusal)` binds the two functions once
  (`CallerFunctionsTest`). `tson-atom`'s `UuidParser` uses it so that "a refused read builds one
  exception and not the library's as well".
- **Here:** not ported. `tryParse` answers `undefined` with no reason; the reason and index come
  only from a caught `UuidSyntaxError`. For a constraint there is `parser.violation(uuid)`, which
  TSON's atom uses, so a UUID the `version` facet refuses makes one error. For text that is no
  UUID the atom catches the library's error and throws TSON's: two errors, each with a stack
  trace.
- **Why:** the brief sets the caller's functions aside as answers to JVM allocation. What they
  carry that a JavaScript caller may want is the reason and index without a throw.
- **Needs:** whether the family wants that as a function, such as one answering
  `{ reason, index }` or `undefined` for a text. Not designed here, so that the six libraries get
  one shape.

## Are the writers into a buffer wanted?

- **Java:** `Uuids.writeText(most, least, byte[], offset)`, `writeText(most, least, StringBuilder)`,
  `Uuids.toBytes(uuid, destination, offset)` and `Uuids.ofBytes(octets, offset)`
  (`WriteTextTest`, `ConversionTest`).
- **Here:** none. The value is its text, so there is nothing to write from two halves;
  `uuidFromBytes(buffer.subarray(offset, offset + 16))` reads in place, a view and no copy
  (`conversion.test.ts`); `destination.set(uuidToBytes(uuid), offset)` writes through one array
  of 16.
- **Why:** they exist so that a JVM caller allocates nothing.
- **Needs:** none: recorded as a difference.

## TSON: `version: N` now refuses a UUID of a variant RFC 9562 does not define

- **Java:** the Java TSON at its `main` builds `io.ltr8.uuid.UuidParser` with `versions(N)` and
  refuses a UUID of another variant as a validation error, "is not of RFC 9562's variant and has
  no version, expected version N", the nil and max UUIDs among them
  (`tson-atom` `UuidParser`, `UuidParserTest.aUuidOfAnotherVariantHasNoVersionAndIsRefusedInTheFamilysOwnWords`,
  `theVersionFacetAdmitsEveryVariantDigitOfRfc9562AndNoOther`,
  `theNilAndMaxUuidsHaveNoVersionUnderAnyFacet`; `SPEC-FEEDBACK.md` #4).
- **Here:** the same, through `uuidParser({ versions: [N] })`.
  - **Before:** `!uuid ^ { version: 4 }` admitted `9f1c8e2a-4b7d-4e6f-0a3b-2c5d8e7f1a09`: the
    four bits were compared whatever the variant, read from the seventh octet. Under
    `version: 0` the nil UUID was admitted, and under `version: 15` the max.
  - **After:** each is a `TsonAtomValidationError` whose message is the text in quotes, then
    "is not of RFC 9562's variant and has no version, expected version N", and whose `expected`
    is `version N`. A UUID of the RFC's variant is judged as before, with the message as before.
    A `uuid` with no `version` admits every variant, as before.
- **Why:** the brief's rule: the change is in the Java TSON at its `main`. No conformance vector
  reads a UUID under a `version` (none of `tests/` does), so none decides it. The vendored spec
  is unchanged and still words the facet as "a UUID whose RFC 9562 version field equals it"
  (`spec/tson-part2-schema.md`, §5.5), which does not say whether the variant is part of the
  test.
- **Needs:** none for the port, which now agrees with the reference. The spec's wording is the
  reference's open feedback item, not this repository's.

## Integration: a `version` no UUID can have is a resolver error in the Java TSON and loads here

- **Java:** `!uuid ^ { version: 16 }` and `!net.uuid_type { version: 99 }` are refused at schema
  load, "version 16 is outside the family range 0-15" (`UuidVersionCoherenceTest`,
  `SPEC-FEEDBACK.md` #5). `tson-atom`'s `UuidParser` then treats such a version reaching it as a
  broken invariant, an `IllegalStateException`.
- **Here:** the schema loads, as it did: `compiler/atomChecks.ts` answers no violation for
  `uuid_type`. So the atom keeps its outcome by a step of its own: the library makes no parser of
  that version (`uuidOptionViolations` says so), and the instance refuses every UUID as a
  validation error, `is version 4, expected version 16` for one of the RFC's variant, as before,
  and the no-version message for one of another variant (`atom-uuid.test.ts`, "a version no UUID
  can have admits no value").
- **Why:** the compiler is not this library's file, and throwing from `createUuidParser` would
  turn a schema that loads today into a `RangeError` out of the compiler.
- **Needs:** in `packages/tson/src/compiler/atomChecks.ts`, the coherence of `uuid_type` becomes
  `checkWithin(out, 'version', atom.version, 0n, 15n)` (`atomCoherence.ts`), which gives the
  Java's message. After that the atom's step is unreachable and can become a thrown invariant.

## Integration: the documents that describe the library do not name the parser

- **Java:** n/a.
- **Here:** `CLAUDE.md` (Layering, "`src/uuid` imports nothing outside itself") and `STATUS.md`
  ("UUIDs are a library in `src/uuid/`") list what the library answers without `tryParseUuid`,
  `isValidUuid`, a parser of some variants or versions, or the timestamp field. The hub's
  `docs/surface.md` lacks every row marked **new** above, and its README's "What the library
  answers" lacks the parser.
- **Why:** none is this library's file.
- **Needs:** the three updated when the branch is integrated, and the hub's when it rules on the
  entries above.

## TSON: a text that is no UUID is refused with the place, which the Java TSON does not state

- **Java:** the message ends "expected RFC 9562's 8-4-4-4-12 hex-and-hyphen form (§5.5)"
  (`UuidParserTest.aMalformedUuidIsRefusedInTheFamilysOwnWords`).
- **Here:** the same, and then ": a hexadecimal digit belongs at index 1" for `1-2-3-4-5`, as
  before this work; not changed.
- **Why:** it is existing behaviour that existing tests hold (`atom-uuid.test.ts`, "a refusal
  says where the text stopped being a UUID").
- **Needs:** none: recorded as a difference between the two TSONs.
