# unicode-units

A proposed eighth library, `ltr8-unicode-units`: the Unicode functions that TSON and the seven
libraries each write for themselves today, held once. The name is the owner's choice: the library
counts and reads text in Unicode's units (code points, UTF-8 bytes, UTF-16 units), and the name
leaves out what it does not do, such as graphemes, normalization, case and character properties,
as `ltr8-unicode-identifier` beside it does those. It is at `packages/tson/src/unicode-units/`,
held as the seven are. It was written without reading `ltr8-io-tson-java`'s version of the same
library, then compared with it, and reviewed from the point of view of a developer using it for
other work.

TSON takes it as the reference does: the atoms quote the text a refusal names through `quote`,
where they quoted it whole and unescaped between single quotes, and count a length through
`codePointLength`, as the coherence checks count an enum member's; the identity rules decode
percent-encoded UTF-8 through `isValidUtf8` and `decodeUtf8`, in place of a decoder of their own.
A fetched schema document reaches the lexer as its bytes, which refuses one that is not UTF-8
([TSON-DATA] §7.1), so the reference's change to its schema sources needs none here; a test holds
it. The seven may not import it under the port's rules as they stand.

## The surface

Every index is a UTF-16 code unit's, or a byte's where the input is a `Uint8Array`. Every range
is `from` (included) to `to` (excluded), defaulting to the whole input. A range that is not one
of the input is a `RangeError`, and an input of the wrong type a `TypeError`. No Unicode property
of the host is read.

The modules are the Java's classes, split by the unit they count in, with the Java's names
beside each (the owner approved the split). A module exports plain functions whose names carry
the unit, as the family's names do, rather than a namespace object; each reads through the
internal `sequences.ts` alone, as the Java's classes read through its package-private
`Sequences`, and none calls another's public function.

The library exports the shared questions and nothing else (the owner's ruling: for a library
this stable, every export is a promise every port keeps).

| Module          | Exported                                                                                                                                                                              | Java                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `codePoints.ts` | `codePointLength`, `isLongerThanCodePoints`, `isShorterThanCodePoints`, `codePointAt`, `codePointIndex`                                                                               | `CodePoints.length`, `isLongerThan`, `isShorterThan`, `at`, `index`                           |
| `utf8.ts`       | `utf8Length`, `isLongerThanUtf8Bytes`, `isShorterThanUtf8Bytes`, `isValidUtf8`, `checkUtf8`, `decodeUtf8`, `utf8Refusal`, `utf8Index`, `Utf8SyntaxError`, `Utf8Reason`, `Utf8Refusal` | `Utf8.length`, `isLongerThan`, `isShorterThan`, `isValid`, `check`, `decode`, `read`, `index` |
| `utf16.ts`      | `utf16Length`, `loneSurrogateIndex`, `utf16Index`                                                                                                                                     | `Utf16.length`, `loneSurrogateIndex`, `index`                                                 |
| `quote.ts`      | `quote`                                                                                                                                                                               | `Quote.of`                                                                                    |

Held unexported, each marked `@internal` in its module for the library's own use and its tests,
until the owner decides whether a caller needs one as a shared question (below):
`codePointBefore`, `nextCodePointIndex`, `previousCodePointIndex`, `codePointOfPair`,
`utf16LengthOf`, `utf8LengthOf`, `MAX_CODE_POINT`, `isScalarValue` and the surrogate predicates;
`isLoneSurrogateAt`; `tryDecodeUtf8`,
`utf8SequenceLength`, `encodeUtf8`; `codePointName`, `QUOTE_BOUND`; `isAscii`,
`asciiLowerCase`.

The bounded checks take `(text, limit)` or `(text, from, to, limit)`, as
`docs/length-limits.md` of `ltr8-io-standards` names them. Each settles from the length in UTF-16
units where it can, and otherwise reads only until the units left cannot change the answer.

## Agreed with the Java

Settled in comparison with `ltr8-io-tson-java`'s `ltr8-unicode-units`, the owner approving the
Java side's changes on 2026-12-15:

- **Names.** `codePointLength`, `utf8Length`, `utf16Length`, the four bounded checks,
  `codePointAt(text, index, to)`, `loneSurrogateIndex` (-1 where there is none) and
  `codePointName`; the modules by unit, as the Java's classes are.
- **No grapheme count.** A "character" here is a code point or a UTF-16 unit, never a grapheme
  cluster, so nothing asks `Intl`.
- **UTF-8 is judged as Table 3-7 judges it**: by the first byte, then each byte after it
  against the range allowed in its place. A sequence that can never be valid is refused as soon as
  that is known, so a streaming reader can wait on `TRUNCATED` alone.
- **The reasons are Python's three** (the owner's ruling): `INVALID_START`, a first byte that
  begins no sequence (0x80 to 0xBF, 0xC0, 0xC1, 0xF5 to 0xFF); `INVALID_CONTINUATION`, a byte
  after the first outside the range allowed in its place, which takes in an overlong form, a
  surrogate and a value past U+10FFFF that begin with 0xE0, 0xED, 0xF0 or 0xF4; and `TRUNCATED`,
  the bytes ending inside a sequence allowed so far. The message says which of those it is, and
  is no contract. Each fixed case of the Java's tests is one of the TypeScript's.
- **A refusal carries the refused sequence's length**, its maximal subpart (Unicode section
  3.9): what a replacing decoder writes one U+FFFD for, as `TextDecoder` and Python do. The JDK
  differs in one case, writing one U+FFFD for all of `ED A0 80` where section 3.9 writes three;
  the library follows section 3.9, so that is `INVALID_CONTINUATION` at its first byte, of length 1.
  `TRUNCATED` runs to the end of the range. A caller can resynchronise at `index + length`.
- **`checkUtf8`** throws what `decodeUtf8` would, without building the string.
- **Lengths of the text that bytes encode** (the owner's ruling, so that the library is
  complete for other developers): `codePointLength` of a `Uint8Array` and `utf16Length`, each
  maximal subpart that is not UTF-8 counting as one U+FFFD, as `TextDecoder` counts it.
- **`quote` stays, its escape set frozen, and its output a contract between ports** (the owner's
  rulings). It escapes `"`, `\`, U+0000 to U+001F, U+007F to U+009F, U+2028, U+2029, every
  surrogate, and a frozen list of invisible ranges: the format characters and the other
  default-ignorable characters assigned when the list was fixed (the Hangul fillers such as U+3164,
  the variation selectors, U+034F, U+17B4 and U+17B5), and the blocks Unicode reserves for
  default-ignorable code points not yet assigned (U+2065, U+FFF0 to U+FFF8, U+E0000 to U+E0FFF),
  where a later one would go. The list is tied to no Unicode version, never extended and never
  compared with the runtime, since a release for each Unicode version is what the library exists not
  to need; a format character assigned outside it is written as itself. A test holds every code
  point to the list, written out apart from the library. Every port quotes a text alike at the same
  version, and the hub's cases hold each to it; a minor release may change the quotation, and the
  cases change with it. A `Uint8Array` is quoted as the text its UTF-8 encodes, each maximal subpart
  that is not UTF-8 as one U+FFFD counting one toward the bound, so that the quotation of bytes is
  the quotation of what `TextDecoder` makes of them. Each of the seven quotes bytes a byte to a
  character today, and changes to this when it takes the library. The library reads no Unicode
  property of the runtime anywhere.
- **The limit on combining marks in a row is not this library's.** It reads General_Category
  and default ignorables, which change with each Unicode version, so it belongs with
  `@ltr8/unicode-identifier`'s versioned tables (ltr8-io/ltr8-unicode-identifier#34). Until then
  TSON checks it itself.
- **The host's decoder** (the owner's ruling, an exception to the family's "no DOM API"):
  `decodeUtf8` decodes through the host's `TextDecoder` with `fatal` and `ignoreBOM`, which
  refuses what Table 3-7 refuses and keeps a byte order mark, as the library's scan does. On
  Node 24 it decodes 1 MB of ASCII in 0.15 ms where the scan takes 5.9 ms, and mixed text in
  about half the time. The rule exists so that the compiler admits only what every engine has;
  `TextDecoder` is the Encoding Standard's, present in every runtime this repository supports,
  and declared only in TypeScript's DOM lib for want of a smaller one. So the type is declared in
  `utf8.ts` as far as it is used, the decoder is looked for on `globalThis` at each call, and a
  host without one, or a decoder that cannot read the bytes (a view of shared memory), falls
  back to the scan. A refusal is always the scan's, which alone names the reason and the index.
  `utf8.test.ts` holds both paths to the same answers over every run of one or two bytes and
  4,000 random runs, and the hub test asks every case of each path, as the hub's surface asks
  of a port that falls back.
- **The reason without an error** (the owner's ruling): the reference's `Utf8.read(octets, value,
refusal)`, the family's refusal-function form, hands the reason, the index and the length to a
  function of the caller's and builds an exception only in `throwing()`. The TypeScript family's
  form of the same question is `<x>Refusal`, the refusal as frozen data or `undefined`, as
  `CLAUDE.md` states it, so here it is `utf8Refusal(octets, from?, to?)`, which `checkUtf8` and
  `decodeUtf8` throw the error made from, so the three cannot disagree;
  `new Utf8SyntaxError(refusal, octets)` words its message.
- **A limit below zero is answered, not refused** (the owner's ruling). Every count is more
  than a negative `max`, and none is fewer than a `min` of zero or below, for code points and
  UTF-8 bytes, of strings and of bytes. A limit that is not a safe integer is still refused.
- **A byte order mark is kept** (the owner's ruling). EF BB BF decodes to U+FEFF and counts as
  one code point; stripping it is the caller's.
- **Code-point bounds of bytes.** `isLongerThanCodePoints` and `isShorterThanCodePoints` take a
  `Uint8Array` too, counting as `codePointLength` does. Of `n` bytes, which hold `ceil(n / 4)` to
  `n` code points, they read nothing where `n <= max` or `n > 4 * max`. The owner has ruled that
  the ltr8 libraries count a text's length in code points through this library, once it is
  published (SPEC-FEEDBACK #18 on the Java's branch): a value's code points, after the reader's
  escapes are decoded, a library's own escapes counted as written, and resource limits in the
  input's bytes as written.

## The internal functions, and who would call them

TSON imports only exported questions. The callers of an internal function would be the copies
TSON and the seven keep today, each replaced when it takes the library; these are those copies,
and what each does without it.

- **`codePointName`** (`U+XXXX`): `internet/text.ts`, `http/errors.ts` `codePoint`,
  `datetime/errors.ts` `shown`, `io/utf8.ts` `hexCodePoint`, and inline in `json/write.ts` and
  `lexer/lexer.ts`, all for messages. Without it, each keeps a one-line formatter.
- **`tryDecodeUtf8`, `utf8SequenceLength`**: `jsonpointer/scan.ts` steps through a pointer's
  octets a sequence at a time, its own syntax checks between them. Without them, it asks the
  exported `utf8Refusal` for the first sequence that is not UTF-8, as `link/identity.ts` asks
  `isValidUtf8` before `decodeUtf8`.
- **`encodeUtf8`**: `io/utf8.ts` `encodeUtf8`, for the writer and the identity hash. Without it,
  TSON keeps its own: no `TextEncoder` type is declared without the DOM lib.
- **Stepping by code point** (`codePointBefore`, `nextCodePointIndex`): `internet/idna.ts`, and
  `> 0xffff ? 2 : 1` after `codePointAt` in `core/identifier.ts`, `core/restrictionUnit.ts`,
  `internet/hostName.ts` and three times in `internet/uriTemplate.ts`. Without them, the step stays
  inline beside the exported `codePointAt`.
- **The surrogate predicates, `isLoneSurrogateAt`**: `lexer/lexer.ts`, `json/lexer.ts`,
  `jsonpointer/scan.ts`, `json/write.ts` `isUnpairedSurrogate`, and inline in some twenty files.
  Without them, the range checks stay inline; `loneSurrogateIndex` covers `internet/mailbox.ts`.
- **`isAscii`, `asciiLowerCase`**: `http/chars.ts`, `internet/hostName.ts`, `internet/iri.ts`.
  Without them, each keeps its loop.
- **`QUOTE_BOUND`, `codePointOfPair`, `utf16LengthOf`, `utf8LengthOf`,
  `MAX_CODE_POINT`, `isScalarValue`**: no caller outside the copies of `quoting.ts`, which `quote`
  replaces whole.

## Decided, and done elsewhere

- **A dependency of the seven** (the owner's ruling): each of the seven will depend on
  `@ltr8/unicode-units`, in place of its own copies (below). That is a pass across every
  language's ports, made by the hub's maintainers, not by this repository.
- **The hub.** Its suite of 9,570 cases is merged into `ltr8-unicode-units`, and
  `test/hub/unicode-units.test.ts` asks every case of every read here, at the commit
  `scripts/fetch-references.sh` pins.

## A position in code points

A string's index is the host's unit, UTF-16 here and in Java, octets in Go and Rust, code points
in Python, and two ports state different numbers for one place once a character outside the
Basic Multilingual Plane precedes it. The owner's ruling, which the hub's cases hold:

- **An API's index stays in the host's unit**, so a caller can cut its own string with it.
- **What a person reads states code points**: a message, a diagnostic, a position in a document.
- **Converting between the two is this library's question**, both ways, of a string and of
  UTF-8 octets: `utf16Index`, `utf8Index` and `codePointIndex`, each with a range form
  `(text, from, to, index)` whose unit index is into the whole text and whose code-point index
  counts from `from`, as the bounds take their limit.
- **An index inside a character answers that character's start**: between a pair's halves,
  the pair's; within a UTF-8 sequence or a maximal subpart, its first octet's. It is never
  refused, because the conversion is asked while a fault is being reported, and a refusal there
  would replace that fault with another. A fault at the very start answers 0.
- **An index below 0 or past the end** is the one refusal, a `RangeError`.

`core/identifierMessage.ts` restates an identifier violation's UTF-16 index through
`codePointIndex`. The hub reader (`test/hub/suite.ts`) keeps its own conversion, which refuses an
index inside a character: there it checks the index a library reports, where such an index is a
fault of the library that rounding would hide.

## Asked for, and left out

The review asked for these, and nothing in the family needs them yet: truncating a text to a
limit without splitting a pair; incremental decoding, or how many trailing bytes are an
incomplete sequence; a configurable quotation bound; `ArrayBuffer` input; index conversion
faster than reading from the start (each call is linear); `asciiUpperCase` and an ASCII
case-insensitive comparison.

## What it would replace

Counted on `main` at 7ffc4f1. "Inline" means the arithmetic is written where it is used.

| Function                                          | Copies today                                                                                                                                                   |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `quote`, `QUOTE_BOUND`                            | `quoting.ts` of each of the seven, identical, and of each extracted port                                                                                       |
| `codePointName`                                   | `internet/text.ts`; `http/errors.ts` `codePoint`; `datetime/errors.ts` `shown`; `io/utf8.ts` `hexCodePoint`; inline in `json/write.ts` and `lexer/lexer.ts`    |
| `codePointLength`                                 | replaced in TSON; `http/chars.ts` `codePointCount`; `codePoints` in `uuid/errors.ts` and `bytes/rfc4648.ts`                                                    |
| `utf8Length`                                      | `internet/mailbox.ts` `utf8Octets`; `ltr8-bytes-typescript`'s `utf8Size`                                                                                       |
| the bounded checks                                | `utf8-length.ts` of the number, internet, http, datetime and jsonpointer ports, identical                                                                      |
| `codePointIndex`                                  | replaced in `core/identifierMessage.ts`; `test/hub/suite.ts` keeps its own, which refuses                                                                      |
| `encodeUtf8`                                      | `io/utf8.ts`                                                                                                                                                   |
| `decodeUtf8`, `utf8Refusal`, `utf8SequenceLength` | replaced in `link/identity.ts`; `jsonpointer/scan.ts` `decodeUtf8` and `sequenceLength`                                                                        |
| `loneSurrogateIndex`, `isLoneSurrogateAt`         | `jsonpointer/scan.ts`; `json/write.ts` `isUnpairedSurrogate`; `internet/mailbox.ts` `nonAscii`                                                                 |
| the surrogate predicates                          | `jsonpointer/scan.ts`, `json/lexer.ts`, `lexer/lexer.ts`, and inline in some twenty files                                                                      |
| `codePointAt`                                     | `internet/uriTemplate.ts` `codePointAt`                                                                                                                        |
| `codePointBefore`, `nextCodePointIndex`           | `internet/idna.ts`; `> 0xffff ? 2 : 1` in `core/identifier.ts`, `core/restrictionUnit.ts`, `internet/hostName.ts` and three times in `internet/uriTemplate.ts` |
| `asciiLowerCase`, `isAscii`                       | `http/chars.ts`; `internet/hostName.ts`; `internet/iri.ts`                                                                                                     |

Left where they are: the lexer's streaming UTF-8 decoder (`io/utf8.ts` `decodeCodePoint`), which
suspends on a `Task` and is TSON's, though it would take the library's order of reasons; the
unquoted token's NFC check (`lexer/tokenNfc.ts`), TSON's rule; identifier properties and the
host's Unicode version, `@ltr8/unicode-identifier`'s; and a hexadecimal digit's value and
`requireString`, which are ASCII grammar and the family's entry check.
