# bytes: the questions, and what this port calls them

The Java is `io.ltr8.bytes` (`ltr8-bytes`). This port is `packages/tson/src/bytes/`, imported only
through `bytes/index.ts`.

## The encodings

| Question                         | Java                                      | TypeScript                           |
| -------------------------------- | ----------------------------------------- | ------------------------------------ |
| One of RFC 4648's four encodings | `BytesEncoding`, an enum                  | `BytesEncoding`, one of four strings |
| The four                         | `BASE64`, `BASE64URL`, `BASE32`, `BASE16` | the same four, as strings            |
| All of them, in the RFC's order  | `BytesEncoding.values()`                  | `BYTES_ENCODINGS`, a frozen array    |
| Octets                           | `byte[]`                                  | `Uint8Array`, the host's             |

## Reading and writing

| Question                                 | Java                       | TypeScript                                    |
| ---------------------------------------- | -------------------------- | --------------------------------------------- |
| The octets of a text                     | `encoding.parse(text)`     | `parseBytes(text, encoding)`                  |
| The same, or nothing where it is refused | `encoding.tryParse(text)`  | `tryParseBytes(text, encoding)` → `undefined` |
| Whether a text is of the encoding        | `encoding.isValid(text)`   | `isValidBytes(text, encoding)`                |
| The text of octets, padded               | `encoding.text(octets)`    | `bytesText(octets, encoding)`                 |
| A range of a text, or of octets          | `(text, from, to)` on each | not here                                      |

## A parser with lengths

| Question                                  | Java                                                            | TypeScript                                                |
| ----------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| A parser of an encoding and its lengths   | `encoding.parser().length(n).minLength(n).maxLength(n).build()` | `bytesParser(encoding, { length, minLength, maxLength })` |
| The parser of an encoding with no length  | `BytesParser.BASE64` and three more                             | `bytesParser(encoding)`                                   |
| Its reads                                 | `parse`, `tryParse`, `isValid`                                  | `parse`, `tryParse`, `isValid`                            |
| Which length octets break, if any         | `parser.violation(octets)` → `Optional<Constraint>`             | `parser.violation(octets)` → a string or `undefined`      |
| What it was made of                       | `encoding()`, `length()`, `minLength()`, `maxLength()`          | `parser.encoding`, `parser.options`, frozen               |
| Why options admit no number of octets     | the message of `build()`'s `IllegalArgumentException`           | `bytesOptionViolations(options)` → every reason, in order |
| Options that admit nothing make no parser | `IllegalArgumentException` from `build()`                       | `RangeError` from `bytesParser`, of the first reason      |

## A refusal

| Question                                 | Java                                                      | TypeScript                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Text that is not of the encoding         | `BytesSyntaxException`, an `IllegalArgumentException`     | `BytesSyntaxError`, a `SyntaxError`                                                                                        |
| Why                                      | `exception.reason()`                                      | `error.reason`, one of four strings                                                                                        |
| The reasons                              | `LENGTH`, `CHARACTER`, `PADDING`, `TRAILING`, `DECODER`   | the first four; no `DECODER`                                                                                               |
| Where                                    | `exception.index()`, `-1` for a refusal of length         | `error.index`, absent for a refusal of length                                                                              |
| Octets of a number the parser refuses    | `BytesConstraintException`, an `IllegalArgumentException` | `BytesConstraintError`, a `RangeError`                                                                                     |
| Which length, and the number of octets   | `exception.constraint()`, `exception.count()`             | `error.constraint`, `error.count`                                                                                          |
| The three constraints                    | `MIN_LENGTH`, `MAX_LENGTH`, `LENGTH`                      | the same three, as strings                                                                                                 |
| Why, and where, with no exception made   | a caller's `BytesRefusal`, given to the read              | `bytesRefusal(text, encoding)`, `parser.refusal(text)`: frozen data, `undefined` where the text is read                    |
| An argument of the wrong JavaScript type | the compiler's                                            | `TypeError` from `parse`, a writer and a factory; `undefined` and `false` from `tryParse` and `isValid`, which never throw |

The reason and the index are the Java's for every text, with the one exception of `DECODER`. The
messages are the Java's too, word for word, and are held by tests; no caller should route on them.

## What is not done

- **TSON's schema layer does not carry `bytes_type.length`.** The atom judges it, and no schema
  can state it. See the Integration entry.
- **Nothing is checked on a host with `Uint8Array.fromBase64`.** This host is Node 24.3.0, which
  has none of the four methods; the library does not call them, so a host that has them changes
  nothing here, but no test compares the library with them.
- **A text too long for a `Uint8Array` is not tested.** The refusal there is the host's
  `RangeError` from the allocation, not one of the library's.
- **No allocation test.** The Java's `BytesParseAllocationTest` and `AllocationProbe` have no
  counterpart: the host gives no measure to assert. Speed was measured once by hand (below) and is
  held by no test.
- **`packages/tson/src/bytes` is not a published subpath.** `package.json` is not mine to edit.

## What does the JavaScript host have, and why is the scanner the library's own?

- **Java:** `JdkBase64` hands a base64 or base64url text of 24 characters or more, held in a
  `String` or `StringBuilder`, to `java.util.Base64`, having first checked what the JDK does not
  (length, padding); `Rfc4648` scans everything else.
- **Here:** one scanner, `rfc4648.ts`, for all four encodings and every length. No host decoder is
  called. On Node 24.3.0 (V8 13.6) `Uint8Array.fromBase64`, `Uint8Array.prototype.toBase64`,
  `Uint8Array.fromHex` and `toHex` are all `undefined`; the host has `atob`/`btoa`, and Node alone
  has `Buffer`.
- **Why:** none of them can be the verdict. `atob` takes whitespace and missing padding, returns
  a string of one character per octet, and reads no base64url. `Buffer.from(text, 'base64')`
  never refuses: it skips what it does not know. `Uint8Array.fromBase64`, where a host has it,
  skips ASCII whitespace in every mode, and its `lastChunkHandling: 'strict'` refuses non-zero
  trailing bits, which this library reads, while `'loose'` takes missing padding, which this
  library refuses; and it gives no reason or index. No host reads or writes base32. `Buffer` is a
  Node built-in, which the library may not import. Measured on this host, over 1 KiB to 16 MiB:
  a read at 110 to 320 MB/s and a write at 200 to 400 MB/s, so there is no speed to buy either.
- **Needs:** a ruling on whether a port should use `toBase64`/`toHex` for writing once every host
  it admits has them. The answers would be equal; it is only less code against one more
  host-dependent path.

## Is there a `DECODER` reason?

- **Java:** `BytesSyntaxException.Reason.DECODER`, index `-1`, for a long base64 or base64url text
  the JDK decoder refuses; its Javadoc says the reason and index are "the same in every port of
  this library, but where the reason is `DECODER`".
- **Here:** `BytesSyntaxReason` has four members. A text the Java refuses for `DECODER` is refused
  here for `CHARACTER`, `PADDING` or `TRAILING` at an index, the same answer the Java gives the
  same text held in any other `CharSequence`.
- **Why:** there is no second decoder here to give it.
- **Needs:** none. The hub's `docs/differences.md` lists `DECODER` as the Java port's allowed
  difference, and its cases state the reason and index a port that scans gives, which are these.

## Is the encoding a receiver or an argument?

- **Java:** `BytesEncoding.BASE64.parse(text)`, `.text(octets)`, `.parser()`; the enum constant
  carries the methods.
- **Here:** `parseBytes(text, encoding)`, `tryParseBytes`, `isValidBytes`, `bytesText(octets,
encoding)`, `bytesParser(encoding, options)`. The encoding is a string, last in the four
  functions and first in the factory.
- **Why:** a closed set is a string-literal union here, which carries no method. The alternative
  is sixteen functions (`parseBase64`, `base64Text`, ...), which a caller holding an encoding as
  data, as TSON's atom does, would have to switch over.
- **Needs:** a ruling on the argument order, and on whether per-encoding functions are wanted as
  well. `BYTES_ENCODINGS` is added for the Java's `values()`.

## Is a length option a `number`?

- **Java:** `Builder.length(long)`, `minLength(long)`, `maxLength(long)`; accessors are
  `OptionalLong`. A test holds that an option beyond any array length is legal.
- **Here:** `BytesParserOptions` are `number`, each an integer or unset. Any integer `number` is
  taken, `2 ** 63` included; a non-integer, a `bigint`, `NaN` or an infinity is a `TypeError`.
  `-0` is read as `0`.
- **Why:** a count of octets is `Uint8Array.prototype.length`, a `number`, and comparing it with a
  `bigint` at every read buys nothing below 2^53. Above 2^53 a `number` cannot state every `long`,
  and no count of octets reaches there either.
- **Needs:** none: recorded as a difference. TSON's facets are `bigint` and are converted in the
  atom module; see below.

## What is copied of a `Uint8Array`?

- **Java:** `parse` returns a new `byte[]`; `text(octets)` reads the array and keeps nothing.
- **Here:** the same, said in TSDoc and held by tests: every read returns a new array over a
  buffer of its own, of exactly the octets' length; a write keeps nothing of its argument, reads a
  view (`subarray`) as the view and not as its buffer; a parser copies its options into a frozen
  object. `octets` is judged by `instanceof Uint8Array`, so a Node `Buffer` is written as its
  octets and an array of another realm is a `TypeError`.
- **Why:** the value is mutable and the host's, so the library holds none.
- **Needs:** none: recorded as a difference.

## What unit is the index in, and what unit is a length?

- **Java:** a `char` index, "into the caller's own buffer". A length is counted in code points
  (`42b0a1f2`), as the hub's cases state it.
- **Here:** the index is a UTF-16 unit index into the text, what `charAt` takes. Every character
  before it is ASCII, so it is the same number counted in code points; a character beyond the
  BMP at the index is refused at its first unit. A length is counted in code points: `TW😀`, four
  units and three characters, is refused for `LENGTH`, where it was refused for `CHARACTER` at 2.
  Only a refused text is counted a second time: a text of an encoding is ASCII.
- **Why:** the hub's contract, so that a text beyond ASCII is refused for one reason in every
  port. The index stays the host's unit because it is what a caller here indexes the string
  with, and the two agree for every index this library gives.
- **Needs:** none: recorded as a change (the length) and a difference (the unit).

## A refusal for the length has no index

- **Java:** `index()` is `-1` for `LENGTH` and `DECODER`.
- **Here:** `error.index` is absent for `LENGTH` (`readonly index?: number`), where it was `-1`.
- **Why:** the hub's contract states a refusal with no position as `index` absent, and names
  `-1` as the alternative it did not take. Here an absent property is how "there is none" is
  said, and a caller that writes `text.charAt(error.index)` is stopped by the compiler where
  `-1` would have run and read nothing. It is the rule for all seven libraries.
- **Needs:** the owner's word that a port states "no position" in its host's own way, since the
  Java keeps `-1`.

## The hub's cases: 2,757 of 2,757 hold

- **Java:** `HubVectorsTest` passes them, with the allowance for `DECODER` its entry in the hub's
  `docs/differences.md` gives.
- **Here:** `packages/tson/test/hub/bytes.test.ts` asks each case of `parseBytes`,
  `tryParseBytes`, `isValidBytes`, a parser's three reads, `bytesText`, `bytesOptionViolations`
  and `bytesParser`. All hold, with no allowance and none listed as a difference.
  `planted.test.ts` plants four wrong answers, four breaches of the layout and nine of the
  contract in a copy of this suite, and the reader reports exactly those.
- **Why:** the 44 cases that failed at first were the length in code points, above.
- **Needs:** nothing of the library. Of the contract, as a second reader's author found it:
  - _An option's unit is not said to be a unit of the value._ `min_length`, `max_length` and
    `length` count octets, and the section "Indexes and lengths" speaks of "a length a format
    judges a text by" in code points. The two are different lengths under one word; the hub's
    README is clear on each, the shared contract is not.
  - _Which entry points a case with `options` is asked of is the reader's guess._ "The port's
    parser for the format with the case's options" is clear; whether the reads that take no
    option must also be asked a case with none is not said. This reader asks them.
  - _An options refusal has no reason._ A port that lists every violation as data
    (`bytesOptionViolations`) has nothing in a case to hold its list to: `{"options": true}`
    says only that a parser is refused.
  - _The layout rule is checkable only by a reader that also writes._ A reader that does not
    write the file back cannot find a key held twice, since its JSON parser keeps the last. The
    contract says a reader need not; then the hub's own `check.py` is the only guard, and a port
    in CI never runs it.

## Are the reasons options admit nothing a list?

- **Java:** `Builder.build()` throws at the first, with a message; there is no list.
- **Here:** `bytesOptionViolations(options)` returns every reason, each a `{ rule, option,
message }`, in the order `build()` judges; `bytesParser` throws `RangeError` with the first's
  message, which is the Java's message. `BytesOptionRule` is `NEGATIVE`,
  `MIN_LENGTH_ABOVE_MAX_LENGTH`, `LENGTH_BELOW_MIN_LENGTH`, `LENGTH_ABOVE_MAX_LENGTH`.
- **Why:** the port's rules ask it of every library. The rule names are this port's own, there being no
  Java name to take.
- **Needs:** a ruling on the four rule names, if the Java is to gain the same list.

## What the Java has that is not here

- **Java:** `(text, from, to)` on every read and `text(octets, from, to)`; reads of any
  `CharSequence`; `BytesParser.BASE64` and three more constants; `BytesParseAllocationTest`,
  `CharSequenceInputTest`, `JdkPathTest`.
- **Here:** none of them. A caller slices; `bytesParser(encoding)` is the constant.
- **Why:** the port's rules rule out ranges and allocation tables. A string is the only text here, and
  there is no JDK path to test.
- **Needs:** none: recorded as a difference.

## TSON: are the atom's messages the library's?

- **Java:** TSON's `tson-atom` `BytesParser` words a refused text in its own words, and for base64
  and base16 those are the JDK's (`Illegal base64 character 24`, and the JDK decoder's own message
  for `DECODER`).
- **Here:** `atom/numeric/binary.ts` keeps this port's messages, byte for byte, by a step of its
  own over the library's reason and index. Two places need more than the reason: a base64 text
  ending in more than two `=` is named for that count before any character, wherever the library
  stopped; and a `=` the library refuses for `PADDING` or `TRAILING` is named as a character not
  of the alphabet. Compared over 80,144 texts per encoding (the Java's hand table and 40,000 drawn
  texts, each with and without length facets) against the outcomes of the code it replaces, taken
  before the change: no difference. That comparison is not kept as a test; the messages are pinned
  in `test/atom-binary.test.ts` by 16 cases.
- **Why:** the port's rules hold TSON's observable behaviour. The Java's words are the JDK's and no
  vector states them.
- **Needs:** a ruling on whether the two TSONs should word these alike. Today they agree on the
  category and the code, and differ in the message.

## TSON: the `length` facet is now judged by the atom

- **Java:** `BytesParser` hands `length`, `minLength` and `maxLength` to the library's builder and
  words a `LENGTH` refusal `'T' decodes to N bytes, not the required L`, expected `exactly L
bytes`.
- **Here:** the same, in the same words. **Before:** `createBinaryParser` read `minLength` and
  `maxLength` and ignored a `BytesType.length`. **After:** it judges all three, the bounds before
  the exact length.
- **Why:** it is the Java TSON's answer at its `main`, and `BytesType` already declares the field.
  No schema can reach it yet (next entry), so no document reads differently today.
- **Needs:** none: recorded as a difference.

## TSON: facets that admit no octets make no reader

- **Java:** the atom's constructor throws `IllegalStateException("a length facet reached a reader
without its coherence check")`.
- **Here:** `createBinaryParser` throws `TsonInternalError` in the same words, naming the type and
  the library's reason. **Before:** a parser was made, and refused every value by one bound or
  the other. **After:** no parser is made.
- **Why:** it mirrors the Java. A schema stating such facets is refused when it is resolved
  (`'d': the body's own 'binary.bytes_type' constraints contradict each other: min_length 3 is
above max_length 2`), which I checked for a refinement, a refinement of a refinement and a
  constructor application; so only a `BytesType` built by hand reaches the throw.
- **Needs:** none: recorded as a difference.

## TSON: a facet is a `bigint`, and the library's option a `number`

- **Java:** `Optional<Long>` facets to `long` options, with no conversion.
- **Here:** `Number(facet)` in `binary.ts`. Beyond 2^53 it rounds, to a number no count of octets
  reaches, and it never reorders two facets, so every count is judged as the facet judges it. The
  message states the bound from the facet, not from the option: `less than the minimum
9223372036854775807`.
- **Why:** see "Is a length option a `number`?".
- **Needs:** none: recorded as a difference. Two facets above 2^53 that differ may round to one
  number, so facets `min 2^53+1, length 2^53` (incoherent) could make a parser; no octets reach
  either, and the coherence check refuses them first.

## TSON: which other code reads or writes these encodings?

- **Java:** not applicable.
- **Here:** moved to the library, being the same question (octets to lower-case base16):
  `link/contentHash.ts` (the digest's text; its `toHex` is deleted) and `value/equality.ts` (the
  identity key of a `Uint8Array`; its `bytesIdentityKey` is deleted). Left alone:
  `link/contentHash.ts`'s `/^[0-9a-f]{64}$/u`, which is a rule about a pin's spelling (lower case
  only, exactly 64) and not a read of base16, which takes either case; percent-encoding in
  `link/identity.ts`; `\u` escapes in the lexer, the JSON reader and `write/emitter.ts`; the
  EUI-48 digits of `atom/network/mac.ts`. The JSON encoding has no copy: it reads bytes through
  `atom/forType.ts` and so through this atom.
- **Why:** those four read hexadecimal digits of another grammar, not an RFC 4648 text.
- **Needs:** none: recorded as a difference.

## Integration: `bytes_type.length` is declared in `meta.tn` and not carried by the schema layer

- **Java:** `BytesType(encoding, length, minLength, maxLength)`; `coherenceCheck` judges `length`
  non-negative and inside the bounds, and `narrows` refuses a refinement that re-sets it.
- **Here:** `spec/m/meta.tn` declares `length?: numeric.count` on `binary.bytes_type` and
  `schema/meta/atoms-bytes.ts` has the field, but `schema/bindings.ts` (`bytesTypeBinding`) binds
  only `encoding`, `min_length` and `max_length`, and `compiler/atomChecks.ts` (`bytesCoherence`,
  `bytesNarrows`) judges only the two bounds. A schema `!bytes ^ { length: 2 }` is refused with
  `'length' is not a field of this record`.
- **Why:** none of those files is in this library's area. The atom is ready for the facet.
- **Needs:** the binding of `length` in `bytesTypeBinding`, and its coherence and narrowing in
  `atomChecks.ts` as the Java's `BytesType` has them. Until the coherence check knows `length`,
  binding it alone would let `{ min_length: 3 length: 2 }` reach `createBinaryParser`, which then
  throws `TsonInternalError`: do both in one change.

## Integration: the library is not published

- **Java:** `ltr8-bytes` is a module of its own.
- **Here:** `packages/tson/src/bytes` is reachable only inside the package. It imports nothing
  outside itself, and ESLint holds that.
- **Why:** `package.json` and `tsup` entries are not this library's to edit.
- **Needs:** a decision on a `./bytes` subpath, or a package, with the other five.
