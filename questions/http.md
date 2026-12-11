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
| A refusal that names no position         | `index()` is -1                              | `error.index` is absent                                       |
| The fourteen reasons                     | `NO_SLASH` … `DUPLICATE_PARAMETER`           | the same fourteen, as strings                                 |
| What is wrong, in words                  | `detail()`                                   | `error.detail`                                                |
| Why, and where, without an exception     | `MediaTypeRefusal`, passed to `parse`        | `mediaTypeRefusal(text)`, `parser.refusal(text)`, frozen data |
| The text refused                         | `text()`                                     | none: the message quotes its first 80 units, escaped          |
| A media type the options refuse          | `MediaTypeConstraintException`               | `MediaTypeConstraintError extends RangeError`                 |
| Which option, and the media type it read | `constraint()` → `Constraint`, `mediaType()` | `error.constraint` → `MediaTypeConstraint`, `error.mediaType` |
| The three constraints                    | `ALLOW_PARAMETERS`, `TYPES`, `SUFFIXES`      | the same three, as strings                                    |
| Options no parser can be made with       | `IllegalArgumentException` from `build()`    | `RangeError` from `mediaTypeParser`, the first violation's    |
| An argument of the wrong type            | `NullPointerException` for `null`            | `TypeError` from `parse`; `undefined`, `false` from the rest  |

## The hub's stated cases

`packages/tson/test/hub/http.test.ts` runs every case of `ltr8-http`'s `conformance/cases/`:
2,665 cases in 13 files, read at the hub's commit `3f2d80f`. Every one passes, none is listed as
a difference, and no capability is declared.

- A `media-type` case is asked of `parseMediaType`, `tryParseMediaType` and `isValidMediaType`
  where it sets no option, and always of a parser's `parse`, `tryParse` and `isValid`, and of
  `mediaTypeRefusal` and the parser's `refusal` as each raising read is, the parser built by
  `mediaTypeParser` from the case's options with `mediaTypeOptionViolations` beside it, and
  `parser.options` held to the options given. The value read is held to the case's,
  `mediaTypeSuffix` giving its `suffix` and `mediaTypeText` its `written`; `parser.violation` of
  the media type read names the case's constraint, or none. Beyond what the contract asks:
  `mediaTypeParameter` for each name, the text written read back and compared by
  `mediaTypesEqual`, and `mediaTypeText` of a value the test makes from the case's `accepted`.
- A `restricted-name` case answers whether, and is asked of `isMediaTypeName`, and of `types`
  and `suffixes` holding the name. As the hub's README says a name that is not one is refused as
  a media type's type would be, `NAME/x` is asked too, where the name holds no `/` and is not
  `*`: read where the name is one, and refused for `TYPE_LENGTH` or `TYPE_CHARACTER` where it is
  not.

Two answers of the library changed to pass them, each with its entry below: a length counts code
points, and a refusal for `NO_SLASH` carries no index. Six cases differed before the first
(`beyond-ascii.long-type.10` and `.11`, `beyond-ascii.long-subtype.10` and `.11`,
`restricted-names.beyond-ascii-long.19` and `.21`). The second is the family's rule, and the
test holds it in the 81 cases refused for `NO_SLASH`: an index of -1 is none of the text's, and
fails the case where it could be read as no index.

## What is not done

- **Nothing was run on a second Unicode version.** Every gate ran on one host. The library asks
  the host for no character property (its grammar is ASCII), so no test of it can differ by
  host; this is reasoned, not run.
- **Not ported**, each for the reason its entry gives: the `(text, from, to)` ranges,
  `MediaTypeValue`, the caller's `MediaTypeRefusal` callback, `MediaTypeReader`, `MediaTypeParser.reader`,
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
- **Why:** the port's rules rule out a class. Without the brand, `mediaTypeText` would have to judge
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

## Is the suffix of a subtype that ends in `+` the empty string, or absent? (settled by the cases)

- **Java:** `MediaType.suffix()` returns `Optional.of("")` for `application/a+`, and
  `Optional.empty()` only where the subtype holds no `+`.
- **Here:** `mediaTypeSuffix` returns `''` and `undefined` likewise.
- **Why:** the hub's README states it, "the text after its last `+`, possibly empty; absent
  otherwise", and four cases hold `"suffix": ""` (`names.both.3`, `options.admits.15`, `.31` and
  `.63`). RFC 6838 §4.2 admits the subtype `a+` and §4.2.8 gives a suffix no grammar, so the RFC
  settles nothing and the README's is the choice. The trap in JavaScript stays: truthiness reads
  `''` as absent, which the TSDoc of `mediaTypeSuffix` says. No suffix a parser admits can be
  empty (an empty entry of `suffixes` is refused, `options.refused-suffixes.1`), so `a/b+`
  matches no `suffixes` option.
- **Needs:** none. The cases that state it are in `names` and `options`, whose answers the
  README gives as RFC 6838's and its own; an empty suffix is neither RFC's, and would sit more
  truly in a `choice-…` family.

## A quoted value holding a character beyond ASCII is refused, and RFC 9110 admits it (ruled: the refusal stands)

- **Java:** `QUOTED_CHARACTER`: `MediaType.isQdtext` is "RFC 9110 §5.6.4's `qdtext`, without
  `obs-text`: nothing beyond US-ASCII", and a `\` may escape only a tab, a space or a visible
  ASCII character.
- **Here:** the same, with the same reason and index, held by the 44 cases of `choice-obs-text`
  (33 `QUOTED_CHARACTER`, 11 `QUOTED_PAIR`). `parseMediaType`'s TSDoc says so: a quoted value is
  refused for a character beyond US-ASCII, though RFC 9110 admits `obs-text` there.
- **Why:** the RFC says otherwise:
  `qdtext = HTAB / SP / %x21 / %x23-5B / %x5D-7E / obs-text`,
  `quoted-pair = "\" ( HTAB / SP / VCHAR / obs-text )` and `obs-text = %x80-FF`. `obs-text` is
  octets, and a field's value reaches a JavaScript caller as one character an octet (the Fetch
  standard's `Headers.get` answers a `ByteString`), or decoded as UTF-8. The library cannot tell
  the two callers apart; for the second the refusal is right, and the owner ruled that it is
  taken for both. The hub's README states the choice, and records the narrow reading (U+0080 to
  U+00FF admitted in a quoted value and after a `\`, everything above refused) as an option not
  built, which would move sixteen of the 44 cases.
- **Needs:** none: ruled.

## A parameter's name is RFC 9110's `token`, where RFC 6838 says `restricted-name` (ruled)

- **Java:** a parameter name is a run of `tchar` (`MediaType.tokenEnd`), of any length; only the
  type and the subtype are judged as `restricted-name`.
- **Here:** the same, held by the cases: 22 of `parameters` and one of `choice-canonical-text`
  accept a parameter whose name is no `restricted-name` (`parameters.name-first.34`,
  `text/plain;!a=b`; `.38`, `text/plain;%a=b`), and none refuses a name for its length.
- **Why:** RFC 6838 §4.3 says "Parameter names have the syntax as media type names and values:
  `parameter-name = restricted-name`", which has no place for the `*` of the names RFC 2231 and
  RFC 8187 make (`title*`, `name*0`). RFC 9110 is the grammar of the field, and a registered
  parameter is always within it. The owner ruled for `token`, and the hub's README now states it
  in its `media-type` section and lists the cases resting on it under its choices, beside the
  choice of `restricted-name` for the type and the subtype and of refusing a repeated name.
- **Needs:** none: ruled.

## The type and the subtype are narrower than RFC 9110's `token` (settled by the cases)

- **Java:** RFC 6838 §4.2's `restricted-name`: 1 to 127 characters, the first a letter or digit,
  the rest letters, digits and `! # $ & - ^ _ . +`.
- **Here:** the same, held by `names` (543 cases) and `restricted-names` (326).
- **Why:** RFC 9110 §8.3.1 has `type = token` and `subtype = token`, which also admit
  `%`, `'`, `*`, a backtick, `|` and `~`, a first character that is no letter or digit, and any
  length. `text/x~y` is a `Content-Type` of RFC 9110's grammar and is refused here as
  `SUBTYPE_CHARACTER`. RFC 6838 says of its grammar that "all registered media types MUST"
  conform to it, so what is refused is what cannot be registered. `*` alone is told apart as
  `MEDIA_RANGE`. The hub's README states the choice in its `media-type` section.
- **Needs:** none. A caller that must pass on whatever a peer sent does not put it through this
  library.

## An index counts UTF-16 units, and the cases state code points (settled)

- **Java:** `MediaTypeSyntaxException.index()` is an index of `char`s, and its test of the hub's
  cases converts it.
- **Here:** the same unit, said in the TSDoc of `MediaTypeSyntaxError.index`; the hub's test
  converts it with `codePointIndex`, and fails a case whose index stands inside a character or
  outside the text.
- **Why:** the contract: "A port whose own index counts another unit, UTF-16 units in Java and
  JavaScript or octets in Go and Rust, converts it before comparing." For thirteen of the
  fourteen reasons every character before the index has been judged and is ASCII, so the index
  is the same in every unit. The exception is `MEDIA_RANGE` at the subtype's `*`: a range is
  judged before the type's characters, so `é/*` is at 2 in units and code points and 3 in
  octets, and a type holding a character of two units is one further on in units than in code
  points (U+1F600 then `/*` is 3 here, 2 in code points, 5 in octets).
- **Needs:** none. `media-ranges.range.23` and `.24` state `é/*` and U+1F600 then `/*` at 2,
  so a port that compared its own unit unconverted would fail the second.
  `media-ranges` wants a type beyond ASCII and one beyond the Basic Multilingual Plane before
  `/*`. Here `test/http/syntax-reason.test.ts` holds the UTF-16 answers.

## A length counts code points (a behaviour change)

- **Java:** `TYPE_LENGTH` and `SUBTYPE_LENGTH` are judged on code points, before the characters:
  `MediaType.isNameLength` counts them once a name is longer than 127 `char`s and no longer
  than 254.
- **Here:** the same, by the library's own count, which asks the host nothing. Before, a length
  was UTF-16 units: a name of 126 ASCII characters and one of two units was `TYPE_LENGTH` at 0,
  and is now `TYPE_CHARACTER` at 126. `detail` states the length in code points, and
  `isMediaTypeName` counts the same way, its verdict unchanged, such a name being refused
  either way.
- **Why:** the contract: "A length a format judges a text by, a whole number of quanta or a
  maximum, counts code points". Whether a text is refused does not change; the reason does, for
  a name of 128 to 254 units holding a pair.
- **Needs:** none for the rule. A surrogate that stands alone is counted as one, as the Java's
  `Character.codePointCount` counts it and as the contract's array of code points implies; no
  case of the hub holds one in a media type, so `test/http/syntax-reason.test.ts` alone holds
  that.

## A refusal for `NO_SLASH` carries no index (a behaviour change)

- **Java:** `index()` is -1, and its test of the hub's cases reads a negative index as none.
- **Here:** `error.index` is absent. Before, it was -1. The member is declared and not defined
  (`declare readonly index?: number`) and assigned only where there is one, so that
  `'index' in error` is `false`.
- **Why:** the case states no index, and the family's rule is that a refusal naming no position
  has none: -1 is a number a caller can slice by.
- **Needs:** the same looked at in the other five. A class field written
  `readonly index?: number` without `declare` is defined on every instance, holding `undefined`:
  absent to a read, present to `in`, to `Object.keys` and to a spread. It was so here until
  `declare`: the test for it failed first.

## The hub's `restricted-name` answers whether (ruled)

- **Java:** `MediaType.isRestrictedName(name)` answers a boolean.
- **Here:** `isMediaTypeName(name)`, the same, and `false` for what is no string: it throws
  nothing, as the family's `isValid<X>` does not.
- **Why:** the owner ruled that the format answers whether: its cases state `accepted` `true` or
  `false` and no reason. Why a name is not one is the media type's question, and the hub's
  README says a name that is not one is refused as a type would be, for `TYPE_LENGTH` or
  `TYPE_CHARACTER`, which the test holds of `NAME/x`.
- **Needs:** none: ruled. `isMediaTypeName` of what is no string was a `TypeError` before.

## What the hub's cases and README do not state

- **Java:** each of these is answered by its code and by no case.
- **Here:** answered as the Java answers, from reading it.
  - **An unclosed quoted value holding a character it may not.** `a/b;c="é` is
    `QUOTED_CHARACTER` at the character, the first fault met from the left, and not
    `UNCLOSED_QUOTE` at the `"` before it. The README's order goes no finer than "each
    [parameter] wholly before the next", and a reader that finds the closing quote first
    answers the other. Two cases hold the like for a `\` that ends the text
    (`module-tables.media-type.26`, `quoted.forms.5`); none for a character.
  - **Which `/` ends the type.** The first. The README says where the subtype ends and not
    where the type does; six cases refused for a second `/` in the subtype settle it.
  - **A value to write.** No case holds `value`, and the README gives no shape a port makes its
    media type from. The test makes one from each accepted case's `accepted` and writes it.
  - **The value read rests on the canonical choice too.** `accepted` holds the type, the
    subtype and the names in lower case, and `charset`'s value folded. The README says every
    `written` rests on the library's choice of spelling; so does the `accepted` of every case
    whose names are not written in lower case (`names.both.3`). A port that held a name as
    written and compared it without case would be to the RFC and fail them.
- **Why:** each is a place a second implementer guesses or reads the first.
- **Needs:** a case or a sentence for each.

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
- **Why:** the port's rules require a message safe to log whatever the text. A line feed, U+2028, a
  bidirectional override or a lone surrogate quoted raw breaks, forges or reorders a log line,
  and a lone surrogate is not text any encoder will write. A caller holds the text it passed, so
  the error need not carry a second, unbounded copy.
- **Needs:** none for this port. For the Java: whether its `detail()` and message should be made
  safe the same way, since they are what the Java TSON prints.

## `tryParse` and `isValid` of an argument that is no string answer `undefined` and `false`

- **Java:** `MediaType.tryParse(null)` and `isValid(null)` throw `NullPointerException`.
- **Here:** `tryParseMediaType`, `isValidMediaType` and a parser's two throw nothing and answer
  `undefined` and `false`. `parseMediaType` and a parser's `parse` throw
  `TypeError('text must be a string')`.
- **Why:** it is the rule the seven libraries share: the two forms that exist so that a caller
  need not catch are total. The cost is that a wrong type, which is the caller's defect, reads
  as text that is not a media type.
- **Needs:** the owner's word that the family's rule stands, against the Java's exception.

## What a violation of the options is, as data

- **Java:** there is no `validate`. `Builder.build()` throws `IllegalArgumentException` at the
  first entry it refuses, with a message and no code: every entry of `types` in order, then each
  entry of `suffixes`, a `+` judged before the name.
- **Here:** `mediaTypeOptionViolations(options)` returns every violation in that order, each
  frozen, in the seven libraries' one shape: `{ rule: 'EMPTY', option, message }` for a list
  that is empty, and `{ rule: 'OUT_OF_RANGE', option, index, message }` for an entry that is no
  name or a suffix that holds `+`, `option` being `types` or `suffixes`. No two options
  conflict, so no violation has an `other`. `mediaTypeParser` throws `RangeError(first.message)`.
  The message is the Java's sentence with the entry quoted in `"` and escaped as an error's text
  is, and is what tells a `+` from a name refused; the entry itself is the caller's, at `index`.
- **Why:** the port's rules ask for the violations as plain data in the order the Java's `build()`
  judges them, in the shape and rules the seven share (`README.md`). An empty list is refused by the owner's ruling for the seven: a list is
  the set it holds, and an empty admitting list admits nothing, so no parser is made with it
  (`options.refused-empty.*`). `parser.options` holds a list as it was given and leaves out a
  list not given, an unset option being no list at all.
- **Needs:** none: the shape is the owner's ruling for the seven.

## A refusal without an exception, and what the library does not port

- **Java:** `MediaTypeParser.parse(text, value, refusal)`, and its form over a range of the
  text, call the caller's `MediaTypeRefusal` in place of throwing:
  `syntax(text, from, to, reason, index)`, the index -1 where the reason names none, and
  `constraint(text, from, to, constraint, slash, subtypeEnd)`. The static
  `MediaTypeSyntaxException.detail(text, from, to, reason, index)` words the first. Beside them:
  `MediaTypeValue`, `MediaTypeReader` and `MediaTypeParser.reader`;
  `MediaType.of(text, from, to, slash, subtypeEnd)`; `text()`; `hashCode`;
  `MediaTypeParser.ANY`; and `MediaTypeParseAllocationTest` with the README's allocation table.
- **Here:** the refusal is answered as data, and nothing is passed in. `mediaTypeRefusal(text)`
  beside `parseMediaType`, and `parser.refusal(text)` on a parser, answer `undefined` where the
  read would return a media type, and otherwise a frozen object with no error made:
  - `MediaTypeSyntaxRefusal`, `{ reason, index, detail }`, where the text is not a media type:
    what a `MediaTypeSyntaxError` states, `index` in UTF-16 units and absent for `NO_SLASH`;
  - `MediaTypeConstraintRefusal`, `{ constraint, mediaType }`, of a parser alone, where the
    text is a media type and an option refuses it: what a `MediaTypeConstraintError` states.

  `MediaTypeRefusal` is the two, told apart by `'reason' in refusal`. The answer and the error
  of the raising read come from one scan and one wording, so they cannot differ, and
  `test/http/refusal.test.ts` holds them equal over generated texts. What is no string is a
  `TypeError`, as it is of `parse`. `isMediaTypeName` has no raising read and so no refusal.
  The hub's test asks both wherever it asks the raising reads, a name alone as `NAME/x`.
  TSON's atom asks `tryParse` and, of a text refused, the refusal, and words its one error
  from that data; it catches no error of the library.

  None of the rest is ported: the caller's value and reader, the ranges, `MediaType.of`, the
  static `detail`, `text()`, `hashCode`, `MediaTypeParser.ANY`, and the allocation test. A
  parser's `tryParse` and `isValid` build no error either. What `MediaTypeRefusal.constraint`
  gives its caller, the media type an option refused so that the caller may admit it after
  all, is the refusal's `mediaType`, `MediaTypeConstraintError.mediaType` and
  `parser.violation(mediaType)`.

- **Why:** the shape is the family's, ruled by the owner for the seven: one function beside each
  `parse<X>` with its arguments and one on a parser, the data being what a hub case states
  under `refused` and what the library's error carries beside it, here `detail` and the media
  type. The Java passes functions in so that a refusal allocates nothing on the JVM; a
  JavaScript caller has no allocation contract to hold and wants an answer to route on without
  a `try`, and gets the error's data without the error and its stack. The ranges exist to read
  part of a larger `CharSequence`, and a JavaScript caller slices.
- **Needs:** none for the shape. Two costs stand as they are. A caller that asks `tryParse` and
  then the refusal has a refused text scanned twice, no one function answering both the value
  and the refusal. And `detail` is worded for every refusal, read or not.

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

## TSON: a facet the coherence check refuses is an internal error when it reaches a reader (a behaviour change)

- **Java:** the Java TSON's `tson-atom` `MediaTypeParser` throws `IllegalStateException` where
  the library refuses the facets as options (a list empty, or holding a name that is none), the
  schema's coherence check having refused them before.
- **Here:** the same, as the owner ruled: `readerOf` in
  `packages/tson/src/atom/network/mediaType.ts` hands the facets to the library as they stand,
  and a `RangeError` from `mediaTypeParser` is a `TsonInternalError`, as the byte-string and
  temporal atoms answer a facet that reached a reader without its coherence check. Before, an
  empty list closed the reader, `parseMediaType('text/html', { types: [] })` being a
  `TsonAtomValidationError`, and an entry that is no name was left out of the list. Now both
  are `TsonInternalError`, from `parseMediaType` and `createMediaTypeParser` alike.
- **Why:** the compiler's `mediaTypeCoherence` refuses an empty list, a name that is none and a
  suffix holding `+` at schema load (`compiler/atomChecks.ts`), so only a caller of the atom
  module that skips the schema reaches a reader with one, and that is a defect of the caller
  and no fault of a document. The library now refuses an empty list itself, so passing it on
  can no longer turn "admits nothing" into "admits everything".
- **Needs:** none: ruled.

## TSON: a facet entry that is no RFC 6838 name is refused when the schema loads

- **Java:** `tson-schema`'s `MediaTypeType` coherence refuses a `types` or `suffixes` entry that
  is not an RFC 6838 name, with `<facet> holds '<name>', which is not an RFC 6838 name`, by
  `MediaType.isRestrictedName`.
- **Here:** the same refusal, in the same words and order, from `mediaTypeCoherence` in
  `compiler/atomChecks.ts`, which asks `isMediaTypeName` (`atomChecks.test.ts`). Before, a
  schema with `types: ['te xt']` or `suffixes: ['.json']` loaded.
- **Why:** the reference refuses it, and they are the rules a parser of those options is refused
  by, so a coherent body always has a reader.
- **Needs:** none: recorded as a change.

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

## TSON: a name of 127 characters holding one of two UTF-16 units is refused for the character (a behaviour change)

- **Java:** the Java TSON's message is the library's `detail`, which since `42b0a1f2` judges and
  states a length in code points ("A TSON diagnostic for such a text names the reason the count
  now gives").
- **Here:** the same, the atom's sentence being the library's. For a `!media_type` token whose
  subtype is 126 letters and U+1F600, the sentence after `is not a media type: it` was
  `has a subtype of 128 characters, and a subtype is 1 to 127 (RFC 6838 §4.2)` and now begins
  `has U+1F600 in its subtype` (the Java's names the character's first `char`, `U+D83D`, the
  difference the entry above records). And a length is stated in code points: 127 letters and
  U+1F600 are `128 characters`, where they were 129.
- **Why:** TSON's answer follows the Java TSON's, which changed. The token is a parse failure
  before and after, of the same class and `expected`; only the sentence differs, and the
  conformance run is unchanged. That the Java TSON gives these sentences is read from its
  source, not run.
- **Needs:** none: recorded as a change.

## TSON: a reader's facets are read when it is made

- **Java:** the `tson-atom` parser builds its library parser from the facets once, at
  construction.
- **Here:** `createMediaTypeParser(typeRef, facets)` builds the library's parser once; before,
  each read consulted the `facets` object, so a caller that changed its arrays after making the
  reader changed what it admitted. `parseMediaType(text, facets)` builds per call, as before.
- **Why:** the library's parser is made from options and is frozen; this is the Java's shape.
- **Needs:** none: recorded as a difference.
