# http: the questions, and what this port calls them

The library is `packages/tson/src/http/`, the TypeScript counterpart of the Java's `ltr8-http`
(`io.ltr8.http`). It holds one value, the media type: RFC 9110's `media-type`, its type and
subtype named by RFC 6838's `restricted-name`, with RFC 6839's structured syntax suffix.

## The value

| Question                                                  | Java                                             | TypeScript                                                                  |
| --------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------- |
| A media type                                              | `MediaType`, a final class                       | `MediaType`, frozen plain data under a branded type                         |
| Its type and its subtype, in lower case                   | `type()`, `subtype()`                            | `mediaType.type`, `mediaType.subtype`                                       |
| Its parameters, by name, no name twice                    | `parameters()`, a sorted `Map<String, String>`   | `mediaType.parameters`, a frozen array of `{ name, value }` in name order   |
| One parameter's value, by its name in any case            | `parameters().get(name)`, the name in lower case | `mediaTypeParameter(mediaType, name)` → `string`, or `undefined`            |
| Its structured syntax suffix                              | `suffix()` → `Optional<String>`                  | `mediaTypeSuffix(mediaType)` → `string`, or `undefined`                     |
| Its canonical text                                        | `toString()`                                     | `mediaTypeText(mediaType)`                                                  |
| Equality                                                  | `equals`, `hashCode`                             | `mediaTypesEqual(a, b)`; `mediaTypeText` where a `Map` or `Set` needs a key |
| Whether a text is a name a type, subtype or suffix can be | `MediaType.isRestrictedName(name)`               | `isMediaTypeName(name)`                                                     |

## Reading

| Question                                  | Java                                            | TypeScript                                          |
| ----------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| A media type from its text, or a refusal  | `MediaType.parse(text)`                         | `parseMediaType(text)`                              |
| A media type from its text, or nothing    | `MediaType.tryParse(text)` → `Optional`         | `tryParseMediaType(text)` → `undefined`             |
| Whether a text is a media type            | `MediaType.isValid(text)`                       | `isValidMediaType(text)`                            |
| A parser of the media types options admit | `MediaType.parser()` … `build()`                | `mediaTypeParser(options)`                          |
| Its options                               | `Builder.allowParameters`, `types`, `suffixes`  | `MediaTypeParserOptions`, the same three names      |
| The options as the parser holds them      | `allowParameters()`, `types()`, `suffixes()`    | `parser.options`, frozen                            |
| Reading under the options                 | `parse`, `tryParse`, `isValid`                  | `parser.parse`, `parser.tryParse`, `parser.isValid` |
| The option a media type breaks            | `violation(mediaType)` → `Optional<Constraint>` | `parser.violation(mediaType)` → `undefined`         |
| The options no parser can be made with    | none: `build()` throws at the first             | `mediaTypeOptionViolations(options)`                |
| The parser with no option set             | `MediaTypeParser.ANY`                           | the three top-level functions; no constant          |

## Refusals

| Question                                 | Java                                         | TypeScript                                                    |
| ---------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| A text that is not a media type          | `MediaTypeSyntaxException`                   | `MediaTypeSyntaxError extends SyntaxError`                    |
| Why, and where                           | `reason()` → `Reason`, `index()`             | `error.reason` → `MediaTypeSyntaxReason`, `error.index`       |
| The fourteen reasons                     | `NO_SLASH` … `DUPLICATE_PARAMETER`           | the same fourteen, as strings                                 |
| What is wrong, in words                  | `detail()`                                   | `error.detail`                                                |
| The text refused                         | `text()`                                     | none: the message quotes its first 80 units, escaped          |
| A media type the options refuse          | `MediaTypeConstraintException`               | `MediaTypeConstraintError extends RangeError`                 |
| Which option, and the media type it read | `constraint()` → `Constraint`, `mediaType()` | `error.constraint` → `MediaTypeConstraint`, `error.mediaType` |
| The three constraints                    | `PARAMETERS`, `TYPE`, `SUFFIX`               | the same three, as strings                                    |
| Options no parser can be made with       | `IllegalArgumentException` from `build()`    | `RangeError` from `mediaTypeParser`, the first violation's    |
| An argument of the wrong type            | `NullPointerException` for `null`            | `TypeError`                                                   |

## What is not done

- **The schema-load check that a facet's names are RFC 6838 names** is not added to TSON: it
  belongs in `packages/tson/src/compiler/atomChecks.ts`, a file outside this work's area. See
  the entry headed "Integration".
- **Nothing was run on a second Unicode version.** Every gate ran on Node 24.3.0 (Unicode 16.0)
  alone. The library asks the host for no character property (its grammar is ASCII), so no test
  of it can differ by host; this is reasoned, not run.
- **No shared corpus.** The tests are the Java library's cases ported by hand and cases added
  here. The Java has no language-neutral corpus for this library to run against.
- **Not ported**, each for the reason its entry gives: the `(text, from, to)` ranges,
  `MediaTypeValue`, `MediaTypeRefusal`, `MediaTypeReader`, `MediaTypeParser.reader`,
  `MediaType.of`, the static `MediaTypeSyntaxException.detail(...)`, `text()`, `hashCode`,
  `MediaTypeParser.ANY`, and `MediaTypeParseAllocationTest`.
- **No value is made from parts.** A caller that holds a type, a subtype and parameters writes
  the text and parses it. The Java offers no such constructor either.

## Is a media type an object only a parse makes?

- **Java:** `MediaType` is a final class with a private constructor; `parse`, `tryParse` and
  `MediaType.of` (which reads a range already judged) are the only ways to one.
- **Here:** `MediaType` is `Object.freeze({ type, subtype, parameters })` under an interface
  carrying a type-only `unique symbol` member, so an object literal is not assignable to it and
  only the scanner's one cast makes one. There is no function from parts.
- **Why:** the brief rules out a class. Without the brand, `mediaTypeText` would have to judge
  every field again or write whatever it was handed into a header; with it, the type says the
  names and values are the grammar's. The brand is compile-time only: a caller that casts can
  forge one, as a caller with reflection can in Java.
- **Needs:** a ruling that the brand is the family's way to say "only a parse makes this" for a
  value that is an object, as the branded string is for `Uuid`.

## In what case are the type, the subtype and the parameter names held and written?

- **Java:** lower case, folded over ASCII alone (`MediaType.fold`); a `charset` value is folded
  too and every other value keeps its case.
- **Here:** the same, by the library's own `asciiLowerCase`, never `String.prototype.toLowerCase`.
- **Why:** RFC 6838 §4.2: "Both top-level type and subtype names are case-insensitive"; §4.3:
  "Parameter names are case-insensitive"; RFC 9110 §8.3.2 matches a charset name without case.
  The host's `toLowerCase` folds U+212A KELVIN SIGN to `k`, so `mediaTypeParameter(m, 'K')`
  would find the parameter `k`. Names read from a text are ASCII already; a name a caller passes
  to `mediaTypeParameter` is not.
- **Needs:** none: recorded as a decision.

## Are the order of the parameters and a repeated parameter kept?

- **Java:** neither. `parameters()` is a `TreeMap`, so the order is the names'; a repeated name
  is refused as `DUPLICATE_PARAMETER`, compared without case.
- **Here:** the same. `parameters` is in the order of the names as strings (UTF-16 code unit
  order, which for ASCII names is the `TreeMap`'s), and the order written is not recoverable.
- **Why:** RFC 6838 §4.3: "no meaning is attached to the order in which they appear. It is an
  error for a specific parameter to be specified more than once." RFC 9110 does not say which of
  two wins, and recipients differ (WHATWG keeps the first), so refusing is the one reading that
  cannot be used to make two recipients disagree.
- **Needs:** none: recorded as a decision. A caller that must echo a field byte for byte keeps
  the text it read.

## How is a quoted parameter value held, and when is it written in quotes?

- **Java:** held without its quotes and with each `\` escape resolved; written as a token where
  it is one and otherwise in quotes, with `\` before `"` and `\` alone.
- **Here:** the same. The empty value, which only `""` spells, is written `""`. A tab in a value
  is written as it is, inside quotes.
- **Why:** RFC 9110 §5.6.6: "Parameter values might or might not be case-sensitive... a
  parameter value that matches the token production can be transmitted either as a token or
  within a quoted-string. The quoted and unquoted values are equivalent." So `a=b` and `a="b"`
  must be one value, and the value held cannot remember which was written. §5.6.4: "A sender
  SHOULD NOT generate a quoted-pair in a quoted-string except where necessary to quote DQUOTE
  and backslash octets".
- **Needs:** none: recorded as a decision.

## What does equality between two media types mean, and does the library offer it?

- **Java:** `equals` and `hashCode`: the same type, subtype and parameter map, however each was
  spelled.
- **Here:** `mediaTypesEqual(a, b)`, the same relation. Two media types are equal exactly when
  `mediaTypeText` gives one string for both, and the tests hold that over a corpus, so the text
  is what a `Map` or `Set` is keyed by. `===` on two parses of one text is `false`: there is no
  interning.
- **Why:** a JavaScript object has no `equals` a collection calls. Offering the function and
  stating that the text is the key gives both uses without a class. The case of a parameter's
  value, other than `charset`'s, is part of the value: `boundary=AbC` is not `boundary=abc`.
- **Needs:** none: recorded as a decision.

## Are the parameters an array of pairs or an object keyed by name?

- **Java:** an unmodifiable `Map<String, String>`.
- **Here:** a frozen array of frozen `{ name, value }` pairs, with `mediaTypeParameter` to find
  one. No object is keyed by a name anywhere in the library; the scanner finds a repeated name
  with a `Set`.
- **Why:** a parameter's name is the text's own. `a/b;__proto__=1;constructor=2` is a media type,
  and a plain object keyed by those names loses the first and shadows a member with the second.
  A `Map` cannot be frozen, and the value is to be plain frozen data. Parameters are few, so the
  linear search costs nothing that matters.
- **Needs:** none: recorded as a decision. TSON's own value keeps its `ReadonlyMap`, built in the
  atom module from the pairs.

## Is the suffix of a subtype that ends in `+` the empty string, or absent?

- **Java:** `MediaType.suffix()` returns `Optional.of("")` for `application/a+`, and
  `Optional.empty()` only where the subtype holds no `+`.
- **Here:** `mediaTypeSuffix` returns `''` and `undefined` likewise.
- **Why:** kept as the Java's. RFC 6838 §4.2 admits the subtype `a+` (`+` is a
  `restricted-name-chars`), and §4.2.8 speaks of "a suffix" without a grammar for it, so the RFC
  does not settle whether an empty one is one. The trap in JavaScript is truthiness:
  `if (mediaTypeSuffix(m))` reads `''` as absent. No suffix a parser admits can be empty (an
  empty entry of `suffixes` is refused), so `a/b+` matches no `suffixes` option.
- **Needs:** a ruling: `''`, or `undefined` for a suffix that is no name. The second is the
  safer answer in every language with truthiness and would be a change to the Java.

## A quoted value holding a character beyond ASCII is refused, and RFC 9110 admits it

- **Java:** `QUOTED_CHARACTER`: `MediaType.isQdtext` is "RFC 9110 §5.6.4's `qdtext`, without
  `obs-text`: nothing beyond US-ASCII", and a `\` may escape only a tab, a space or a visible
  ASCII character.
- **Here:** the same, with the same reason and index.
- **Why:** this is a place the Java and its RFC differ, and this port follows the Java against
  the brief's rule. RFC 9110 §5.6.4: `qdtext = HTAB / SP / %x21 / %x23-5B / %x5D-7E / obs-text`
  and `quoted-pair = "\" ( HTAB / SP / VCHAR / obs-text )`, with `obs-text = %x80-FF`. But
  `obs-text` is octets, and §5.5 says "a recipient SHOULD treat other allowed octets in field
  content (i.e., obs-text) as opaque data". The library reads a string: it cannot tell whether
  U+00E9 was the octet `E9` or two octets of UTF-8, so admitting "obs-text" over text means
  admitting every character, and the canonical text would then carry characters no header may
  hold as text. The refusal is also the contract shared with the Java (`reason`, `index`), and
  TSON's tests pin it.
- **Needs:** a ruling that the library reads text and so admits no `obs-text`, said in the
  README of each port, or a design for an octet-level reader that does.

## A parameter's name is RFC 9110's `token`, where RFC 6838 says `restricted-name`

- **Java:** a parameter name is a run of `tchar` (`MediaType.tokenEnd`), of any length; only the
  type and the subtype are judged as `restricted-name`.
- **Here:** the same.
- **Why:** the two RFCs differ and the Java follows RFC 9110 here while following RFC 6838 for
  the type and subtype. RFC 9110 §5.6.6: `parameter-name = token`. RFC 6838 §4.3: "Parameter
  names have the syntax as media type names and values: `parameter-name = restricted-name`". So
  `a/b;%x=1`, `a/b;'=1` and a 200-character name are admitted here, and RFC 6838 registers none
  of them. Followed as the Java's because RFC 9110 is the grammar of the field, and a registered
  parameter is always inside it.
- **Needs:** a ruling on which RFC names a parameter; if RFC 6838's, a new reason code or a
  widening of `PARAMETER_NAME`'s meaning in every port.

## The type and the subtype are narrower than RFC 9110's `token`

- **Java:** RFC 6838 §4.2's `restricted-name`: 1 to 127 characters, the first a letter or digit,
  the rest letters, digits and `! # $ & - ^ _ . +`.
- **Here:** the same.
- **Why:** RFC 9110 §8.3.1 has `type = token` and `subtype = token`, which also admit
  `%`, `'`, `*`, a backtick, `|` and `~`, a first character that is no letter or digit, and any
  length. `text/x~y` is a
  `Content-Type` of RFC 9110's grammar and is refused here as `SUBTYPE_CHARACTER`. RFC 6838 says
  of its grammar that "all registered media types MUST" conform to it, so what is refused is
  what cannot be registered. `*` alone is told apart as `MEDIA_RANGE`.
- **Needs:** none: recorded as a difference, the Java's README stating it. A caller that must
  pass on whatever a peer sent does not put it through this library.

## An index counts UTF-16 units, and one reason's index can follow a character beyond ASCII

- **Java:** `MediaTypeSyntaxException.index()` is an index of `char`s.
- **Here:** the same unit, said in the TSDoc of `MediaTypeSyntaxError.index`.
- **Why:** for thirteen of the fourteen reasons every character before the index has been judged
  and is ASCII, so the index is the same in units, code points and UTF-8 octets. The exception
  is `MEDIA_RANGE` at the subtype's `*`: a range is judged before the type's characters, so
  `é/*` reports 2 in every unit but octets, and a type holding a supplementary character
  reports one more in UTF-16 units than in code points (`😀/*` is 3 here, 2 in a port
  that counts code points).
- **Needs:** a ruling on the unit of the family's indexes, or on judging the type's characters
  before the range, which makes the question vanish for this library.

## A length counts UTF-16 units, so the reason for one refusal can differ between ports

- **Java:** `TYPE_LENGTH` and `SUBTYPE_LENGTH` are judged on `char` counts, before the
  characters.
- **Here:** the same.
- **Why:** a name of 126 ASCII characters and one supplementary character is 128 units and 127
  code points: here it is `TYPE_LENGTH` at 0, and in a port counting code points
  `TYPE_CHARACTER` at 126. The text is refused either way; only a name holding a character
  beyond ASCII has two lengths, and it is refused for that character if not for its length.
- **Needs:** a ruling with the one above. Judging characters before length would give every port
  one answer.

## What a refusal's `detail` says of a character outside printable ASCII

- **Java:** `detail()` quotes the `char` refused as it is in three sentences (`has a type
beginning with 'é'`, the subtype's, and `has 'é' where ';' or the end belongs`) and names it
  `U+%04X` of the `char` in the others, so a supplementary character is a lone surrogate in the
  first and `U+D83D` in the second. `getMessage()` is `'<text>' <detail>`, the text whole and
  raw.
- **Here:** `detail` quotes a character only where it is printable ASCII and otherwise names it
  `U+XXXX` by its code point (`U+1F600`). The message is `"<text>" <detail>` with at most the
  first 80 UTF-16 units of the text, each outside printable ASCII, and `"` and `\`, as `\uXXXX`.
  The error has no `text` member.
- **Why:** the brief requires a message safe to log whatever the text. A line feed, U+2028, a
  bidirectional override or a lone surrogate quoted raw breaks, forges or reorders a log line,
  and a lone surrogate is not text any encoder will write. A caller holds the text it passed, so
  the error need not carry a second, unbounded copy.
- **Needs:** none for this port. For the Java: whether its `detail()` and message should be made
  safe the same way, since they are what the Java TSON prints.

## `tryParse` and `isValid` throw a `TypeError` for an argument that is no string

- **Java:** `MediaType.tryParse(null)` and `isValid(null)` throw `NullPointerException`.
- **Here:** `tryParseMediaType`, `isValidMediaType` and a parser's two throw
  `TypeError('text must be a string')`, as `parse` does, and throw nothing else.
- **Why:** the brief says both that `tryParse<X>` "throws nothing" and that "an argument of the
  wrong JavaScript type is a `TypeError`". A wrong type is the caller's defect, not a text that
  is not a media type, and answering `undefined` or `false` for it would hide the defect behind
  the answer for bad input.
- **Needs:** a ruling for the family, so that the six libraries answer alike.

## What a violation of the options is, as data

- **Java:** there is no `validate`. `Builder.build()` throws `IllegalArgumentException` at the
  first entry it refuses, with a message and no code: every entry of `types` in order, then each
  entry of `suffixes`, a `+` judged before the name.
- **Here:** `mediaTypeOptionViolations(options)` returns every violation in that order, each
  frozen `{ option: 'types' | 'suffixes', index, name, reason: 'NOT_A_NAME' | 'SUFFIX_HOLDS_PLUS',
message }`, and `mediaTypeParser` throws `RangeError(first.message)`. The message is the
  Java's sentence with the entry quoted in `"` and escaped as an error's text is.
- **Why:** the brief asks for the violations as plain data in the order the Java's `validate`
  reports them, and the Java has none to take the shape and the codes from. The two reason names
  are this port's.
- **Needs:** the shape and the two codes confirmed, or the Java given a `validate` to copy.

## What the library does not port

- **Java:** `MediaTypeParser.parse(text, from, to, value, refusal)` and its `(text, value,
refusal)` form; `MediaTypeValue`, `MediaTypeRefusal`, `MediaTypeReader` and
  `MediaTypeParser.reader`; `MediaType.of(text, from, to, slash, subtypeEnd)`; the static
  `MediaTypeSyntaxException.detail(text, from, to, reason, index)`; `text()`; `hashCode`;
  `MediaTypeParser.ANY`; and `MediaTypeParseAllocationTest` with the README's allocation table.
- **Here:** none of them. A parser's `tryParse` and `isValid` build no error, the one saving of
  those forms that carries over. What `MediaTypeRefusal.constraint` gives its caller, the media
  type an option refused so that the caller may admit it after all, is
  `MediaTypeConstraintError.mediaType` and `parser.violation(mediaType)`.
- **Why:** they exist to read a range of a larger `CharSequence` and to refuse without
  allocating on the JVM. A JavaScript caller slices, and has no allocation contract to hold.
- **Needs:** none, unless a port to a language without a garbage collector needs the pattern
  named in the map of questions.

## Would a host type change the answer?

- **Java:** none in the JDK.
- **Here:** none that is adequate. Node has `util.MIMEType`, a Node built-in and so not usable in
  a library that must run in a browser, and it is WHATWG's MIME Sniffing reading, not RFC
  9110's: on Node 24.3.0 `new MIMEType('Text/HTML; a=1; A=2; b="x y";c')` is
  `text/html;a=1;b="x y"` (the repeated name and the parameter without a value dropped in
  silence, the order written kept), and `text/*;q=1` and a value holding U+00E9 are admitted.
- **Why:** the two grammars are different answers to "what is this text", and a library to the
  RFCs cannot be a wrapper over the other.
- **Needs:** none: recorded so that nobody replaces the scanner with the host's.

## TSON: a facet whose list is empty admits no media type, and the library reads an empty list as no restriction

- **Java:** `MediaTypeParser.Builder.types()` and `suffixes()` empty mean no restriction. The
  Java TSON's `tson-atom` `MediaTypeParser` refuses to be constructed with an empty facet list
  (`IllegalStateException`), the schema's coherence check having refused it before.
- **Here:** the library reads an empty list as the Java's does. TSON's atom keeps its answer by
  a step of its own (`readerOf` in `packages/tson/src/atom/network/mediaType.ts`): a facet list
  that is present and holds no usable entry closes the reader, which then refuses every media
  type with the validation error of that facet, judged in the facets' order (parameters, then
  types, then suffixes). Before and after are the same: `parseMediaType('text/html', { types: []
})` is a `TsonAtomValidationError`, `'text/html' has the type 'text', which is not one of []`.
- **Why:** `createMediaTypeParser` and `parseMediaType` are exported and may not start to throw
  for facets they took before, and passing an empty list on would turn "admits nothing" into
  "admits everything". The compiler's `mediaTypeCoherence` refuses an empty list at schema load,
  so only a direct caller reaches this.
- **Needs:** none for the library. For TSON: whether the atom should throw as the Java's does
  once every caller is behind the coherence check.

## TSON: a suffix entry that is no RFC 6838 name no longer admits anything (a behaviour change)

- **Java:** `Builder.build()` refuses a suffix holding `+` and a type or suffix that is not a
  `restricted-name`; the Java TSON refuses such a schema at load (`MediaTypeType`'s coherence
  check) and its atom parser throws `IllegalStateException` for one.
- **Here:** the library refuses to build such a parser, so the atom leaves the entry out before
  building, and a list left with no entry is closed as an empty one is. The error's list is
  still quoted as the schema wrote it. For `types` nothing changes: a media type's type could
  never equal an entry that is no name. For `suffixes` three kinds of entry used to match and no
  longer do, the old rule being "the subtype is the entry, or ends with `+` and the entry",
  compared as text:
  - a suffix holding `+`: `{ suffixes: ['ld+json'] }` admitted `application/ld+json` and
    `application/x+ld+json` before; both are now `'application/ld+json' has the subtype
'ld+json', which is none of [ld+json] and has none of them as its suffix`;
  - the empty suffix: `{ suffixes: [''] }` admitted `application/a+` before, refused now;
  - a suffix that begins with a character a name may not begin with: `{ suffixes: ['.json',
'xml'] }` admitted `application/a+.json` before, refused now.
- **Why:** this is the one change to which values TSON admits. It moves toward the Java, where
  no such facet admits anything because no such schema loads. The first kind is reachable only
  by a direct caller, the compiler refusing it already; the other two are reachable from a
  schema, because this port's coherence check does not yet ask whether an entry is a name (the
  next entry). Keeping the old answers would take a second copy of the suffix rule in the atom
  for entries the Java calls incoherent. Measured over 9310 (facets, text) cases against the
  code before: 20 results differ in this class and none in any other but the next entry's.
- **Needs:** the change accepted, or the old matching kept in the atom until the coherence
  check lands.

## Integration: the schema's coherence check does not ask whether a facet's entries are names

- **Java:** `tson-schema`'s `MediaTypeType` coherence refuses a `types` or `suffixes` entry that
  is not an RFC 6838 name, with `<facet> holds '<name>', which is not an RFC 6838 name`, by
  `MediaType.isRestrictedName`.
- **Here:** `mediaTypeCoherence` in `packages/tson/src/compiler/atomChecks.ts` refuses an empty
  list and a suffix holding `+`, and its comment says the name check is "asked once that grammar
  is wired in". It is wired in now: `isMediaTypeName` from `src/http/index.js` is the question.
  The file is outside this work's area and is not edited.
- **Why:** until it is added, a schema with `types: ['te xt']` or `suffixes: ['.json']` loads
  here and is refused by the Java, and its values meet the atom's leaving-out of the entry
  (above) where the Java never reads one.
- **Needs:** the check added to `atomChecks.ts`, importing `isMediaTypeName` from
  `http/index.js` (no zone of `eslint.config.js` that was found forbids `compiler/` that
  import), and a test of the message for each facet.

## TSON: a refused character is still quoted as written, and a supplementary one is now quoted whole

- **Java:** the Java TSON's message is `'<text>' is not a media type: it <detail>`, the detail
  being the library's, which quotes the `char`.
- **Here:** the atom's message is the same sentence, with the library's `detail` reworded by a
  step of its own (`sentence` in the atom module) in the three sentences that quote the
  character, where it is not printable ASCII: `'étext/html' is not a media type: it has a type
beginning with 'é', and …`, as before, where the library's own `detail` says `U+00E9`. Two
  things change, both for a character of two UTF-16 units alone:
  - quoted, it is the whole character: before `has a type beginning with '\ud83d'` (a lone
    surrogate), now `'😀'`;
  - named, it is its code point: before `has U+D83D in its type`, now `has U+1F600 in its type`,
    and likewise in a subtype and in a quoted value.
- **Why:** the first is TSON's existing answer, kept. The change is that a diagnostic of this
  processor speaks of code points, and a message holding half a character is one no UTF-8
  writer will write. The Java TSON still gives the surrogate, so this is a difference from its
  `main`.
- **Needs:** the change accepted (and the Java brought to it), or the atom told to restate the
  unit as before.

## TSON: a reader's facets are read when it is made

- **Java:** the `tson-atom` parser builds its library parser from the facets once, at
  construction.
- **Here:** `createMediaTypeParser(typeRef, facets)` builds the library's parser once; before,
  each read consulted the `facets` object, so a caller that changed its arrays after making the
  reader changed what it admitted. `parseMediaType(text, facets)` builds per call, as before.
- **Why:** the library's parser is made from options and is frozen; this is the Java's shape.
- **Needs:** none: recorded as a difference.
