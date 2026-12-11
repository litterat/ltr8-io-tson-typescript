# jsonpointer: questions for the owner and the hub

`packages/tson/src/jsonpointer/` is the TypeScript port of `ltr8-jsonpointer`: JSON Pointer to
RFC 6901. Two sources state what it answers:

- **the hub**, `ltr8-jsonpointer`, whose `conformance/cases/README.md` is the contract for the
  2,957 stated cases, whose `docs/surface.md` names each question in each port, and whose
  `docs/differences.md` lists the two differences of the ports that change no answer;
- **the reference**, `ltr8-io-tson-java`'s `ltr8-jsonpointer` (`JsonPointer`,
  `JsonPointerSyntaxException`, `JsonPointerValue`, `JsonPointerRefusal`, `JsonPointerReader`).

The library answers every case of the hub (`packages/tson/test/hub/jsonpointer.test.ts`: 17
files, 2,957 cases at the hub's commit `8b405e2`, none listed as a difference and no capability
declared), and nothing in it was changed to make a case hold: it was written to the hub's README
and the reference, and held on its first run.

Beside the reads, the test asks every accepted case of `pointer` and `fragment`, and every
`value` written, the questions the hub's README asks of each: the text written read back to the
same pointer, the tokens of the pointer made from the case's tokens (by `jsonPointerFromTokens`
and a child at a time by `jsonPointerChild`), the pointer read equal to the pointer made, the
parent's text that of all the tokens but the last and its child with the last token the pointer,
and the pointer of no token the empty text. A `value` holding a token with a lone surrogate is
refused by both ways of making the pointer, held to the verdict.

## The questions, and their names

The names are the hub's `docs/surface.md`'s, which this table restates with what it leaves out.

| Question                                  | Java                                                                     | TypeScript, here                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| A pointer                                 | `JsonPointer`, a class holding its tokens                                | `JsonPointer`, its text under a branded type                               |
| The pointer of no token                   | `JsonPointer.EMPTY`                                                      | `EMPTY_JSON_POINTER`, the empty string                                     |
| A pointer from its text                   | `JsonPointer.parse(text)`                                                | `parseJsonPointer(text)`                                                   |
| The same, or nothing                      | `JsonPointer.tryParse(text)` → `Optional<JsonPointer>`                   | `tryParseJsonPointer(text)` → `JsonPointer` or `undefined`                 |
| Whether text is a pointer's               | `JsonPointer.isValid(text)`                                              | `isValidJsonPointer(text)`                                                 |
| A pointer from its text in UTF-8 octets   | `parse(byte[], from, to)`, `tryParse`, `isValid`                         | the same three functions, given a `Uint8Array`                             |
| A pointer from a URI fragment identifier  | `JsonPointer.parseFragment(text)`                                        | `parseJsonPointerFragment(text)`                                           |
| The same, or nothing                      | `JsonPointer.tryParseFragment(text)`                                     | `tryParseJsonPointerFragment(text)`                                        |
| Whether text is a pointer's fragment      | `JsonPointer.isValidFragment(text)`                                      | `isValidJsonPointerFragment(text)`                                         |
| A pointer from a fragment in ASCII octets | `parseFragment(byte[], from, to)`, `tryParseFragment`, `isValidFragment` | the same three functions, given a `Uint8Array`                             |
| A pointer from its tokens                 | `JsonPointer.of(String...)`, `JsonPointer.of(List<String>)`              | `jsonPointerFromTokens(tokens)`                                            |
| Its tokens, decoded                       | `pointer.tokens()` → an immutable `List<String>`                         | `jsonPointerTokens(pointer)` → a new `string[]`                            |
| How many tokens, and the one at an index  | `pointer.size()`, `pointer.token(index)`                                 | `jsonPointerTokens(pointer).length`, `jsonPointerTokens(pointer)[index]`   |
| Its text                                  | `pointer.text()`, `pointer.toString()`                                   | the value itself                                                           |
| Its fragment                              | `pointer.fragment()`                                                     | `jsonPointerFragment(pointer)`                                             |
| Without its last token                    | `pointer.parent()`, which throws for `EMPTY`                             | `jsonPointerParent(pointer)` → `JsonPointer`, or `undefined` for the empty |
| With one more token                       | `pointer.child(token)`                                                   | `jsonPointerChild(pointer, token)`                                         |
| Equality                                  | `equals`, `hashCode`                                                     | `===`                                                                      |
| Whether a token is an array index         | `JsonPointer.isArrayIndex(token)`                                        | `isJsonPointerArrayIndex(token)`                                           |
| Its value, to 2^53 - 1                    | `JsonPointer.arrayIndex(token)` → `long`, -1 for none                    | `jsonPointerArrayIndex(token)` → `number`, or `undefined` for none         |
| Whether a token is `-`                    | `JsonPointer.isAfterLast(token)`                                         | `isJsonPointerAfterLast(token)`                                            |
| Text that is no pointer is refused        | `JsonPointerSyntaxException`                                             | `JsonPointerSyntaxError`, a `SyntaxError`                                  |
| Why, and where                            | `reason()`, `index()`                                                    | `error.reason`, `error.index`                                              |
| Why, and where, with no exception made    | `parse(text, start, value, refusal)`, with a `JsonPointerRefusal`        | `jsonPointerRefusal(text)`, `jsonPointerFragmentRefusal(text)` → data      |
| The five reasons                          | `CHARACTER`, `PERCENT`, `ENCODING`, `START`, `ESCAPE`                    | the same, as strings (`JsonPointerSyntaxReason`)                           |
| A token that is no string of code points  | `IllegalArgumentException`                                               | `RangeError`                                                               |
| An argument of the wrong type             | `NullPointerException` for null                                          | `TypeError`                                                                |

## What is not done

- **Text over a range.** `(text, from, to)` of each read and of the three array-index functions
  is not ported: a slice of a string and a `subarray` of a `Uint8Array` are what this host has.
  A `Uint8Array` that is a view of a larger buffer is read from where the view starts to where it
  ends (`text.test.ts`, `fragment.test.ts`).
- **The caller's value and refusal functions, and the reader bound once** (`JsonPointerValue`,
  `JsonPointerRefusal`, `JsonPointerReader`, `parse(text, start, value, refusal)`, `reader`,
  `fragmentReader`). Not ported: they exist for the JVM's allocation. What the refusal function
  carries is answered as data. See "A refusal is answered as data, with no exception made".
- **The writers into a buffer, and their counts** (`writeText(StringBuilder)`,
  `writeText(byte[], offset)`, `textOctets()`, `writeFragment(byte[], offset)`,
  `fragmentOctets()`). Not ported. See "Are the octets of a pointer written".
- **No options and no parser.** The reference has none and the hub's formats take none, so there
  is no `jsonPointerParser`, no `jsonPointerOptionViolations` and no `JsonPointerConstraintError`.
- **No evaluation.** As in the reference and the hub: no function takes a document. Relative
  JSON Pointer and JSON Patch are not here, nor is JSONPath.
- **TSON does not read or write through the library.** See the TSON entry.
- **No recogniser written apart from the scanner** as the Java's `OracleFuzzTest` has. The hub's
  cases are computed twice by its own tools, and `round-trip.test.ts` holds the writers to a
  writer of its own and to the host's `encodeURIComponent` over 5,000 pointers.
- **Run on one host only**: Node 24.3.0, which carries Unicode 16.0. Nothing in the library reads
  a Unicode property, so no answer depends on the host's version, but the newest Node 24 was not
  run.

## A pointer is its text under a branded type, where the Java's is a class of tokens

- **Java:** `JsonPointer` is a final class holding a `String[]` of decoded tokens, equal by
  them, which makes its text when first asked and holds the text of a whole `String` it parsed.
- **Here:** `JsonPointer` is `string & { brand }`: section 3's text. `parseJsonPointer` of a
  string returns that string. `jsonPointerTokens` splits and unescapes it on each call, and
  `jsonPointerFromTokens` writes it. Two pointers are the same exactly when they are `===`, and
  a pointer is a key of a `Map` as it stands (`value.test.ts`).
- **Why:** the family's rule: the host's type where it is exact, else canonical text under a
  brand, never a class. A pointer has exactly one text (the hub's README, The text), so the text
  is canonical with no choice to make, as a UUID's lower-case text is. The hub's README says a
  port's value "equals one where it holds the same tokens in the same order", which the text
  does. The cost is that tokens are decoded each time they are asked for, where the Java holds
  them; a caller that walks a pointer more than once keeps the array.
- **Needs:** the owner's word that the value is the text. The other reading is a frozen array
  of tokens, which is the hub README's own shape for `accepted` and `value`, is not a key of a
  `Map`, and would need an equality function.

## Is text in octets read by the same function as a string?

- **Java:** overloads: `parse(CharSequence)` and `parse(byte[], from, to)`, and the same for
  `tryParse`, `isValid` and the three of the fragment.
- **Here:** one function each, taking `string | Uint8Array`: `parseJsonPointer(octets)` reads
  UTF-8 and `parseJsonPointerFragment(octets)` reads ASCII, an octet beyond it refused as
  `CHARACTER`. The octets are read and not kept. `tryParse` and `isValid` answer `undefined` and
  `false` for anything that is neither, a `Uint16Array` among them.
- **Why:** the hub's cases give `octets` that are the UTF-8 of no string, so a read of octets
  must exist; and it is the one way a caller holding the bytes of a request learns at which
  octet they stop being UTF-8, which a decode to a string first would lose. Six more names
  (`parseJsonPointerBytes` and its kin) would say what the argument's type already says. Of the
  other six as this branch found them, none reads a text from octets, so this is the first of
  the family to do it.
- **Needs:** none. The hub's `docs/surface.md` gives the read of octets as "the same three
  functions, given a `Uint8Array`".

## What unit is the index in?

- **Java:** `char`s, UTF-16 units, over a `CharSequence`, and octets over a `byte[]`.
- **Here:** the same: `error.index` counts UTF-16 units of a string, which is what
  `String.prototype.charCodeAt` takes, and octets of a `Uint8Array`. It is never inside a
  surrogate pair. The hub's cases state code points: `/😀~` is `ESCAPE` at 2 in a case, 3 here
  in a string and 5 here in octets (`text.test.ts`). The hub test converts with `codePointIndex`
  and `utf8Index`.
- **Why:** an index a caller cannot hand to its own string is of no use to it, and the hub's
  contract lets a port count its own unit and convert.
- **Needs:** nothing, unless the family comes to state code points itself.

## A refusal is answered as data, with no exception made

- **Java:** `parse(text, start, value, refusal)` and `parseFragment(text, start, value, refusal)`
  call the caller's `JsonPointerRefusal` in place of throwing, with the text, its range, the
  reason and the index, and `reader(value, refusal)` and `fragmentReader(value, refusal)` bind
  the two functions once. `JsonPointerRefusal.throwing()` is the one `parse` uses.
- **Here:** `jsonPointerRefusal(text)` beside `parseJsonPointer` and
  `jsonPointerFragmentRefusal(text)` beside `parseJsonPointerFragment`, each given a string or a
  `Uint8Array` as its read is. Each answers `undefined` where the read would return a pointer,
  and otherwise a frozen `JsonPointerSyntaxRefusal`, `{ reason, index }`: what the read's
  `JsonPointerSyntaxError` states, the index counting UTF-16 units of a string and octets of a
  `Uint8Array`. Every reason names an index, so `index` is never absent. A value that is no text
  is a `TypeError`, as the read's is. The read and its refusal function are the one scan
  (`scan.ts`), and `refusal.test.ts` holds each to the other over 40,000 texts; the hub test
  asks every case of both, as a string and as octets. The library has no options, so there is
  no parser's `refusal`, no `JsonPointerConstraintRefusal` and no union of the two named
  `JsonPointerRefusal`, which is also the Java's name for the caller's function. The value
  function and the reader bound once are not ported.
- **Why:** the family's shape, as the owner ruled it for the seven: what the caller's refusal
  function carries that a caller here wants is the reason and the index with no error made and
  no stack captured. A caller that words a refusal itself asks `tryParseJsonPointer`, and the
  refusal only where that answers `undefined`, which scans a refused text twice and a text read
  once. A token with a lone surrogate, refused by `jsonPointerFromTokens` and
  `jsonPointerChild`, is a writer's refusal and has no such function.
- **Needs:** the hub's `docs/surface.md` to name the two functions: its row for a refusal
  answered without raising has an empty TypeScript cell. Nothing of TSON asks it, as no atom
  reads through the library.

## The parent of the pointer of no token is `undefined`, where the Java throws

- **Java:** `JsonPointer.EMPTY.parent()` throws `IllegalStateException`.
- **Here:** `jsonPointerParent(EMPTY_JSON_POINTER)` is `undefined`, and the return type says so.
- **Why:** "the whole document has no parent" is an answer a caller walking up a pointer asks
  for at every step, not a programming error, and this host's idiom for no answer is
  `undefined`, as `tryParse` gives. The hub's `docs/differences.md` lists it as a difference
  that changes no answer: its README asks the parent only of a pointer with a token.
- **Needs:** none.

## A token that holds a lone surrogate is a `RangeError`, and the cases state the refusal as `ENCODING`

- **Java:** `JsonPointer.of("a\uD800")` and `child("\uD800")` throw `IllegalArgumentException`
  ("a token holds a lone surrogate at index 1"), not a `JsonPointerSyntaxException`.
- **Here:** `jsonPointerFromTokens` and `jsonPointerChild` throw a `RangeError` with the same
  message (`value.test.ts`), and a `TypeError` for a token that is no string.
- **Why:** a `JsonPointerSyntaxError` is a refusal of a text, with an index into it, and a token
  is a value. `RangeError` is what the family throws where the Java throws
  `IllegalArgumentException` for a value (`uuidFromBytes` of 15 octets), and what the hub's
  `docs/surface.md` names. The owner ruled that such a token is refused: the 16 `value` cases of
  `choice-lone-surrogates` state `ENCODING` with no index, and the hub test lists `ENCODING` as
  the writers' reason and holds both ways of making the pointer to the verdict, as the contract
  holds a writer's refusal. This port's string holds a lone surrogate, so it declares no
  capability and refuses each.
- **Needs:** none.

## An index past 2^53 - 1 has no value: `undefined`, where the Java answers -1

- **Java:** `arrayIndex` answers a `long`, and -1 for a token that is no index or is past the
  bound.
- **Here:** `jsonPointerArrayIndex` answers a `number` or `undefined`. A token of 16 digits is
  compared with `9007199254740991` as text before any number is made, so no number is made that
  would not be exact (`array-index.test.ts`).
- **Why:** the hub's README: "A port answers no value in its own idiom."
- **Needs:** nothing.

## `tryParse`, `isValid` and the questions of a token throw nothing

- **Java:** every function refuses a null argument with a `NullPointerException`.
- **Here:** the six `tryParse` and `isValid` answer `undefined` and `false` for a value that is
  neither a string nor a `Uint8Array`, and `isJsonPointerArrayIndex`, `jsonPointerArrayIndex`
  and `isJsonPointerAfterLast` answer `false`, `undefined` and `false` for one that is no
  string. Only the two `parse` throw a `TypeError`.
- **Why:** the family's rule (`README.md`, "Questions the seven share").
- **Needs:** the owner's word on the family's rule, which is one question for every library.

## Are the octets of a pointer written?

- **Java:** `writeText(byte[], offset)` and `textOctets()` write and count the text's UTF-8,
  and `writeFragment(byte[], offset)` and `fragmentOctets()` the fragment's ASCII.
- **Here:** neither. A pointer is a string with no lone surrogate, so
  `new TextEncoder().encode(pointer)` is its UTF-8 exactly, and a fragment written is ASCII.
- **Why:** the writers into a caller's array are the JVM's way to write without allocating. The
  read of octets has no such stand-in, since octets that are not UTF-8 are no string.
- **Needs:** the hub's word if a port must write octets. `jsonPointerToBytes(pointer)` would be
  the name, beside `uuidToBytes`.

## The decoder of UTF-8 is the library's own

- **Java:** its own, `PointerScanner.sequence`, to the Unicode Standard's Table 3-7.
- **Here:** its own too (`scan.ts`, `sequenceLength` and `decodeUtf8`).
- **Why:** this host's strict decoder, `new TextDecoder('utf-8', { fatal: true })`, throws a
  `TypeError` that states no position, and the refusal must state the first octet of the
  sequence that is not well formed. `TextDecoder` is also outside the types `src/` is compiled
  with. The hub's README says where the sequence begins by naming two hosts' decoders, "Python's
  `UnicodeDecodeError.start`, Java's `CharsetDecoder` with its malformed input reported". A
  JavaScript port has no decoder to check its own against.
- **Needs:** nothing here. For the hub: the rule is fully stated in the README's own words (the
  first octet that is not part of a well-formed sequence, by Table 3-7), and the 121 cases of
  `octets` and 129 of `percent-utf8` hold it, so a port needs no host decoder. Saying so beside
  the two it names would spare a second implementer the search for a third.

## The fragment this host's URL parser hands back holds its `#`, and characters the library refuses

- **Java:** the fragment is given without its `#`: "what a URI parser hands back as the
  fragment, `java.net.URI.getRawFragment()` among them" (the module's README).
- **Here:** the same, as the owner ruled and the `choice-fragment-input` cases state:
  `parseJsonPointerFragment('#/foo')` is `CHARACTER` at 0.
- **Why it is recorded:** the reason given for the ruling is true of the JVM and not of this
  host. On Node 24.3.0, checked:
  - `new URL('http://x/doc#/foo').hash` is `'#/foo'`: the host's parser hands back the `#`. A
    caller writes `parseJsonPointerFragment(url.hash.slice(1))`, and one that forgets the slice
    is refused at 0, which is at least a refusal that says where.
  - `new URL('http://x/doc#/e^f/g|h/i\\j/m[0]/{a}').hash` is `'#/e^f/g|h/i\\j/m[0]/{a}'`: the
    URL Standard's fragment percent-encode set is the C0 controls, space, `"`, `<`, `>` and the
    backtick, so the host leaves `^`, `|`, `\`, `[`, `]`, `{`, `}` and a second `#` as written.
    RFC 3986's `fragment` admits none of them, and the library refuses each as `CHARACTER`. So
    a fragment taken from this host's parser, of a URI a browser accepts, can be refused, where
    RFC 6901 section 6's own table writes `#/e%5Ef` and `#/g%7Ch`.
  - A character beyond ASCII is percent-encoded by the host, so the ruling that the fragment is
    a URI's and not an IRI's costs a caller of `URL` nothing.
- **Needs:** nothing of the ruling, which stands. For the hub: a line in its README or in the
  TypeScript port's that says the fragment is not `URL.hash`, and why a fragment the host
  accepted can be refused. Whether a port may offer a second, lenient read (the host's set) is a
  question for `docs/surface.md`; none is offered here.

## What the hub's contract left to be read from the Java

Each is a place where the README alone did not settle what a reader does, and the Java's
`HubVectorsTest` was read to find out.

- **How a fragment's `input` is read as octets.** The contract says a port may read a case's
  `input` as its UTF-8 octets, the index then counting octets. The table of formats says a
  fragment is read "from its ASCII octets". An `input` of `fragment` that holds a character
  beyond ASCII has no ASCII octets. The reader here, as the Java's, reads its UTF-8, and the
  index agrees only because of a fact the README states further down ("every refusal falls at
  or before its first character beyond ASCII"). One sentence joining the two would do.
- **An `input` with a lone surrogate has no octets.** A reader must not read such a case as
  octets, and the contract does not say so. In JavaScript the mistake is silent:
  `TextEncoder.encode` writes U+FFFD for the surrogate, which is well-formed UTF-8, so the read
  of octets would accept `/\uD800` and the case would fail for a reason that is the reader's.
- **What "the writer, given the value read" is where the value is the text.** For `pointer` the
  value read here is the text, so the writer of the value read is the identity. The reader here
  holds the pointer read to be `written` itself, writes it again from its tokens, and reads the
  text written back. A port whose value is tokens does other work for the same sentence.
- **Which entry points a case reaches.** A pointer's parent and child, the pointer of no token
  and equality are in no format. The hub's README now states them as questions every accepted
  case asks, and the test asks them (`derived`); the refusal of a token with a lone surrogate is
  a `value` case of `choice-lone-surrogates`.
- **`array-index` reads no text and refuses nothing**, and its `accepted` is an object. The
  contract's "a format reads a text to a value, writes a value as text, or both" covers it, but
  a shared reader's `Question` (raising, optional, boolean) has nothing to hold; the reader here
  judges it apart, comparing the three answers as one object.

## Where the cases lean to the JVM

Nothing in a case's answer was found to be the JVM's rather than RFC 6901's or the README's
stated choice. Three things lean in how the suite is told:

- **The fragment "a URI parser hands back"** is the JVM's. See the entry above.
- **`module-tables`, 141 cases, is "the reads, refusals and writes the Java module's own tests
  state"**, in a hub whose rule is that no port is the reference. Every one holds here, and
  every one is also computed by the hub's tools; the family's name and source are the lean, not
  its answers.
- **A read of a range of a larger text** is among the entry points a reader "asks the question
  through ... where the port has one". This port has none, by the family's rule.

The bound of 2^53 - 1 leans the other way: it is this host's, and the Java caps a `long` to it.

## TSON: nothing reads or writes a pointer through the library

- **Java:** no module of `ltr8-io-tson-java` requires `ltr8-jsonpointer`: its `CLAUDE.md` says
  "depends on nothing, and nothing here uses it", `design/modules.md` that it "is a leaf that no
  module of this build requires", and a search of the build for `io.ltr8.jsonpointer` outside
  the module finds nothing. `TsonValue.at` splits and unescapes a pointer itself, and reads an
  array's index with `Integer.parseInt`. No bundled schema has an atom for a JSON Pointer.
- **Here:** the same: no file outside `src/jsonpointer/` imports it, and no behaviour of TSON
  changed. TSON's own RFC 6901 code is as it was:
  - writing a token escaped, six times: `reader/context.ts` and `json/readContext.ts`
    (`escapePointerToken`), `tree/accessors.ts` (`escapeToken`), `schema/namespaceReader.ts`,
    `link/valuesByName.ts` and `compiler/heldValues.ts` (in line);
  - reading: `tree/accessors.ts`, where `at` splits a pointer at each `/`, unescapes each token
    (`unescapeToken`) and steps into the tree.
- **Why:** the port's rule: route TSON through the library only if the Java does.
- **What could move:** the six writers are `jsonPointerChild` or `jsonPointerFromTokens`, and
  `at`'s split and unescape are `jsonPointerTokens`. Three answers of TSON's would have to be
  kept by a step of TSON's own, since the library's differ:
  - `at` reads a text that is no pointer, and never throws. Run against a tree: `/a~2` reaches
    the field `a~2` and `/~` the field `~`, where the library refuses both as `ESCAPE`; `a` is
    a missing node holding `a`, where the library refuses it as `START`; `/\uD800` reaches a
    field of that name, where the library refuses it as `ENCODING`.
  - `at`'s index is `Number(token)` held to `String(index) === token`, standing in for
    `Integer.parseInt`. Run: `/list/1` reaches the element, and `/list/-1`, `/list/01`,
    `/list/+1` and `/list/-0` are missing. `isJsonPointerArrayIndex` answers the same for each
    of those; the two readings differ only on a negative whole number, which `at` takes as an
    index no array holds and section 4 as no index, and both end at a missing node.
  - a diagnostic's path is built a step at a time from an index or a name. Whether a name there
    can hold a lone surrogate, which `jsonPointerChild` refuses, was checked for the text
    encoding only: its lexer refuses a surrogate in an escape and in UTF-8 (`lexer/lexer.ts`).
    The JSON encoding's reader was not checked.
- **Needs:** the owner's word on whether TSON's pointers are the library's once the Java's are.
  Until then the two are apart, and a `Diagnostic.path` is not typed `JsonPointer`.

## Integration: the library is not published

- **Here:** `src/jsonpointer/index.ts` is the whole surface and `surface.test.ts` pins it, but
  `@ltr8/tson` exports no subpath for it, as for the other in-tree libraries, and nothing in the
  package uses it. A bundle of `@ltr8/tson` does not hold it.
- **Needs:** nothing until it moves to `ltr8-jsonpointer-typescript`, whose `src/index.ts`
  exports nothing yet.
