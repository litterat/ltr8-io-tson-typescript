# CLAUDE.md

Orientation for Claude Code sessions in this repo. It describes the code **as it stands** — current
form, present tense. How it got here lives in git history, not here.

## Project

A TypeScript implementation of TSON (Typed Schema Object Notation), ported from the reference Java
implementation at https://github.com/litterat/ltr8-io-tson-java, built against the TSON spec series
(2026 revision):

- Part 1 — lexer, structural grammar, base type resolution, built-in type vocabulary:
  https://tson.io/raw/2026/40/tson-part1-data.md
- Part 2 — schema grammar, type system, resolution, linking, compilation:
  https://tson.io/raw/2026/40/tson-part2-schema.md
- Part 3 — the JSON encoding: https://tson.io/raw/2026/40/tson-part3-json.md

The spec is a _working revision_ that changes between revisions without compatibility guarantees.
When in doubt, **re-fetch the current URL** and check the revision number at the top rather than
trusting a cached copy.

`scripts/fetch-references.sh` populates the gitignored `.references/` with the repositories this
port is written against:

- `.references/ltr8-io-tson-java` — the reference implementation, **pinned** to a fixed commit so the
  port target cannot move underneath the work. Its `spec/` holds the spec snapshots, the six
  live bundled schemas `spec/m/{meta,numeric,temporal,net,core,policy}.tn` (`meta.tn` is the kernel)
  and the `*-resolved.tn` resolver-output fixtures of the first five, under `spec/fixtures/`.
- `.references/ltr8-io-tson-test-suite` — the shared, language-agnostic conformance corpus, 1497
  subjects over `tests/<class>/<layer>/<bucket>/`: Class 1 (329: `lexer`, `parser`, `reader`,
  `resolver`, `vocabulary` and `identity`) and Class 2 (1168: `schema`, `link`, `validate`). **Pinned**, like the Java: a corpus that tracked
  `main` turned this repo's CI red on an upstream commit with no change here.

- `.references/hubs/ltr8-<name>` — the hub of each of the eight libraries under
  `packages/tson/src/`, for its `conformance/cases/`: 31,418 stated cases that every port of a
  library answers alike. **Pinned**, each to a commit of its `main`. The contract of a suite is
  the section between the `common` markers of a hub's `conformance/cases/README.md`, and
  `packages/tson/test/hub/suite.ts` is that contract's reader.

The first two are required before the conformance project will run, and the hubs before the
unit project's `test/hub/` runs rather than skips. A SessionStart hook fetches them
automatically in cloud sessions; run the script yourself locally.

`spec/` holds the same spec snapshots, the change log, and bundled schemas — Parts 1 through 3 plus
`tson-rev40-changelog.md` — **vendored verbatim** from that pinned commit and committed here.
`.references/` is gitignored and absent from a bare clone, but the six bundled schemas are loaded
at runtime and every `§` citation in the source refers to the spec text, so both have to be readable
without network access. They are copies: do not edit them, and move the pin and re-copy together.
`spec/PROVENANCE.md` records where they came from and `vendored-spec.test.ts` fails if they drift.

## Hard constraints

- **The runtime dependencies of `@ltr8/tson` are `@ltr8/*` libraries and nothing else.** Any of
  them may be one, without limit of number: `@ltr8/iregex` and `@ltr8/unicode-identifier` are, and
  each library under `src/` becomes one once its package is published. No other runtime dependency
  is added. Dev dependencies are fine.
- **Node 24+ and modern browsers.** No `DOM` lib in the type configuration, no Node built-ins in code
  that must run in a browser. Platform-specific pieces go behind conditional exports.
- **Streaming is non-negotiable.** Memory is proportional to nesting depth. Nothing materialises a
  whole document to read part of it.
- **The number grammar is hand-written, one function per ABNF rule, and must not be a host regex.**
  The reference implementation states this explicitly for the benefit of ports: a grammar expressed
  as a regex is expressed in a dialect no other language shares. It is the number library's
  (`src/number/`): no `RegExp` in its grammar, nor in `src/base/`. The one `RegExp` of each
  library is `quoting.ts`'s property escape for a refused text's General_Category, which no host
  answers otherwise and which is no grammar.
- **The lexer decodes UTF-8 itself and is code-point addressed.** Never index a JS string by UTF-16
  unit to derive a column or an offset. Malformed UTF-8 is an error, never U+FFFD.

## Suspension: `Task<T>`

The whole read stack — lexer, event stream, parser, readers — is written in
_suspendable-but-sync-shaped_ style. Any function that can starve for input is `function*` returning
`Task<T>` (`src/io/bytes.ts`), and every call to one is `yield*`. Two drivers sit at the top:
`runSync` for complete input, `runAsync` for chunked input.

This exists so the grammar is written **once**. Do not add a second, async-only copy of any parsing
code. Do not "simplify" a `Task`-returning signature to a plain return type — that breaks every
caller above it, and the suspension cannot be reintroduced locally.

Suspension stops at two boundaries. Below the token, `src/base/`, `src/atom/` and the
libraries they read through run on already-lexed text and are ordinary sync functions. Above `TypeReader`, the facades drive with `runSync`/`runAsync`.

## Layering

There is one published library package with subpath entries rather than a package per Java module.
JPMS is replaced by ESLint `import/no-restricted-paths` zones in `eslint.config.js`. If a zone rule
fires, the fix is the import, not the rule. Five zones, one import rule and the rule of the seven libraries carry real design
weight:

- `src/schema/meta` may import only itself, `src/core` and `src/annotations`. It names no compiler
  type — that is what lets the schema model ship to a browser that never compiles a schema, and why
  it carries local stand-ins (`schema.meta` has its own `Token` mirroring `ast.TokenValue`, and its
  own `SourcePosition` that the compiler's `Position` satisfies).
- `src/bind` must not be imported from `src/compiler`. In the Java, the definition resolver holds an
  object writer because a chained atom refinement must merge on the wire record before binding, and
  that dependency is why the writers cannot leave the compiler module. Here a `Binding` is
  bidirectional by construction, so `src/bind/encode.ts` exposes `toCoreValue(binding, value)`
  depending only on `ast/` and `bind/`, the resolver merges on that, and the text round-trip is gone.
  Keep it that way.
- Only `src/pattern` may import `@ltr8/iregex`, which a `no-restricted-imports` rule holds rather
  than a zone, the library being a package. It is the TypeScript counterpart of the reference's
  `ltr8-iregex`, with no dependency and no Unicode data of its own: its `\p{..}` is judged by the
  host's General_Category, as every other property here is. `src/pattern` is the one door to it,
  naming the dependency once, and is what `./regex` publishes.
- `src/json` (the Part 3 JSON encoding, published under `./json`) may not import `lexer`, `stream`,
  `reader`, `compiler`, `tree`, `write` or `facade` — the TypeScript form of the reference's own
  `tson-json` module carrying no dependency on `tson-compiler`. It may import `core`, `io`,
  `atom`, `base`, `value`, `schema`, `link`, `annotations` and `bind`. The two encodings
  share the grammar below the token and the schema model above it; they do not share a reader, so a
  JSON-side bug can never come from the text reader and cannot introduce one there. `IDIOM-DEBT.md`
  §9 records where this costs a second copy of the read-plan shape and what would unify it.
- The identifier rules of UAX #31, UAX #15 and UTS #39 are the library `@ltr8/unicode-identifier`,
  the TypeScript counterpart of the reference's `ltr8-unicode-identifier`, with no dependency:
  the host's character data and the few tables no host answers. Any module may import it, since
  it names nothing of TSON. `schema/meta` names no library, so it declares `Normalization` and
  `IdentifierBase` for itself, the same string literals, and `schema-bindings.test.ts` fails the
  typecheck if a form the model names is not one the library knows. What is TSON's reading of
  those rules is here: the policy types (`IdentifierPolicy`, `TokenPolicy`, `ProcessorPolicy`) in
  `core/policy.ts`, as the reference keeps them in `tson-base`; §7.7's identifier grammar and its
  profile in `core/identifier.ts`; §8.2's unit in `core/restrictionUnit.ts`; the unquoted-token
  profile, its NFC rule and the whitespace groups in the lexer (`lexer/tokenProfile.ts`,
  `lexer/tokenNfc.ts`, `lexer/whitespace.ts`).
- `src/bytes`, `src/datetime`, `src/http`, `src/internet`, `src/jsonpointer`, `src/number` and
  `src/uuid` are libraries, the TypeScript counterparts of the reference's `ltr8-bytes`,
  `ltr8-datetime`, `ltr8-http`, `ltr8-internet`, `ltr8-jsonpointer`, `ltr8-number` and
  `ltr8-uuid`, held here until each is published as a package of its own (`@ltr8/<name>`), which
  `@ltr8/tson` then depends on in place of the copy here. Each imports nothing outside itself, no
  other library included, but `internet`, which imports the identifier library; and nothing outside
  one imports a file of it but its `index.ts`, the whole surface as an explicit list. A zone and two
  `no-restricted-imports` rules hold that. Nothing in a library cites TSON or its spec, and what
  is written in one keeps the rules of an extracted library's repository
  (`ltr8-uuid-typescript`'s `CLAUDE.md`): functions over plain data, errors the only classes, no
  Node built-in and no DOM API. Nothing of TSON reads through `jsonpointer` here; the
  reference's `TsonValue.at` reads its pointer through the counterpart.

  The seven read as one family. A value is the host's type where the host has one that is exact
  (`string`, `number`, `bigint`, `Uint8Array`), and otherwise the library's own: frozen plain
  data, or its canonical text under a branded type, never a class. `parse<X>` returns the value
  or throws; `tryParse<X>` and `isValid<X>` throw nothing, a non-string included; `<x>Text`
  writes the canonical text. `<x>Parser(options)` is a frozen parser of some values only, with
  `violation(value)` and the options as resolved, and `<x>OptionViolations(options)` judges
  options no parser can be made with, each violation `{ rule, option, other?, index?, message }`
  under the rules `EMPTY`, `OUT_OF_RANGE` and `CONFLICT`. Text not of the form is an `<X>SyntaxError`, a
  `SyntaxError` with `reason` and `index`; a value the options refuse is an
  `<X>ConstraintError`, a `RangeError` with `constraint`. `<x>Refusal(text)`, beside each
  `parse<X>` and on each parser, answers the same refusal as frozen data and makes no error,
  or `undefined` where the text is read: `{ reason, index }`, or `{ constraint }`, with what
  else the error carries. A raising read throws the error made from it, so the two cannot
  disagree, and an atom asks `tryParse<X>` and then the refusal, building one error.

  **A library answers as its hub's stated cases do.** `packages/tson/test/hub/<name>.test.ts`
  asks every case of the hub of every entry point the library gives the format, and holds the
  value, or the refusal's reason and index, or the constraint. Three rules come from the cases'
  contract. An `index` is what the host's strings take, UTF-16 units (octets, where a
  `Uint8Array` was read), and the test restates it in code points. A length a format judges a
  text by counts code points, in the library. A refusal that names no position has no `index`:
  the field is `declare readonly index?: number`, absent and never `-1`. A case is never
  changed. Where the library answers otherwise and should, the case's id is listed in the
  `differences` argument of `describeHubSuite`, where it must differ, with the entry of
  `questions/<name>.md` that argues it; none is listed today. A case is skipped only where it
  asks what a port cannot be asked: a capability (`octets`, `lone_surrogates`, a writer's
  reason) the port declares it lacks, in the `declared` argument, which must mark a case. This
  port declares none. `test/hub/planted.test.ts` plants
  wrong answers and breaches of the contract in a copy of a suite and holds the reader to
  reporting exactly those. Moving a hub's pin is a deliberate commit, as moving the corpus's is.

  What is TSON's stays above them, in the atom modules (`src/atom/`): the host values
  (`value/types.ts`), the facet-to-option translation, the atom errors and their wording, and
  each answer TSON gives that the library does not, kept as a step of the atom's own. A
  library's answer may change with its hub's cases; TSON's changes only with the spec and the
  corpus. A library index is restated in code points before a diagnostic states it.
  `src/internet` holds IDNA2008's code-point rules and RFC 5893's Bidi rule with the tables
  they read. It supports only runtimes of Unicode 16.0 or later (Node 24, Chrome or Edge 143,
  Firefox 134, Safari on macOS 15.4 or iOS 18.4): on an older one a label beyond ASCII throws
  from every read, `tryParse...` and `isValid...` included, which is outside the family's rule
  because such a runtime is outside the contract. `questions/<name>.md` records, for each library, its surface beside the
  reference's, what is not done, and each question that waits on the owner or on the hub that
  manages its ports; `questions/README.md` what the seven share.

- `src/unicode-units` is the library `ltr8-unicode-units`, the counterpart of the reference's
  module of that name, held here as the seven are until it is published as
  `@ltr8/unicode-units`: a text's length and its bounds in code points, UTF-8 bytes and UTF-16
  units, UTF-8 judged and decoded without substitution, and refused text quoted by one rule whose
  escape set is frozen. It is the bottom of the family: it imports nothing, and asks the host no
  Unicode property, so it answers alike on every runtime. Its `index.ts` exports only the
  questions its hub's cases ask of every port; the rest of a module is marked `@internal`. TSON's
  atoms quote the text a refusal names through its `quote` and count a length through
  `codePointLength`, the identity rules decode percent-encoded UTF-8 through it, and a diagnostic
  restates a UTF-16 index in code points through its `codePointIndex`. The seven do not import it
  yet. `questions/unicode-units.md` records its rulings.

  Its `decodeUtf8` is the one exception, by the owner's ruling, to "no DOM API": it decodes
  through the host's strict `TextDecoder` (the Encoding Standard's, not the DOM's, though
  TypeScript declares it only in the DOM lib), many times faster than a scan on ASCII. The
  exception is held narrow: the type is declared in `utf8.ts` as far as it is used, never by
  adding a lib; the decoder is looked for on `globalThis`, and a host without one, or one that
  cannot read the bytes, decodes by the library's own scan; and a refusal is always the scan's,
  since `TextDecoder` names no reason and no position. A test holds the two paths to the same
  answers. Nothing else in a library, and nothing in the lexer, uses a host decoder.

## Conventions

**TSDoc documents current contract only, no change history.** Never dates, "renamed from X", "ported
from Y", "used to do Z". If a design needs a WHY, state the current invariant and its rationale
directly. When you edit an exported type, clean up its TSDoc in the same edit.

**Cite the spec section.** `§2.5`, `§7.2.2`. Where this implementation makes a choice the spec leaves
open, say so and say why.

**The `Tson` prefix is for errors.** Module namespacing gives the disambiguation the Java prefix
bought, so types and functions are bare: `Schema`, `Config`, `ObjectReader`, `CompiledSchema`,
`DataParser`. Errors keep it — `TsonParseError`, `TsonLexError` — because an error name appears
verbatim in a stack trace and in `instanceof` checks across bundle boundaries, where a bare
`ParseError` names nothing.

**Tree nodes take a `Node` suffix** — `RecordNode`, `MapNode`, `ArrayNode`. The Java drops the suffix
deliberately; TypeScript forces it back, because `Record` is a global utility type and `Map`/`Array`
are globals, and importing those names shadows them for the whole file. This is a divergence, not an
oversight.

**Optionality is `readonly x?: T`**, never `readonly x: T | undefined`. `exactOptionalPropertyTypes`
is on and the distinction is meaningful. The same rule is why `SchemaLocation.pointer` at a schema
root is `undefined` rather than `''` — `''` is itself a valid RFC 6901 pointer meaning exactly
that, and `undefined` there means no schema sub-location at all. `Diagnostic.path` reads the
opposite way at the _data_ root: `''` **is** the root and is emitted, since the diagnostic really
is anchored there; `undefined` on that field means the diagnostic isn't anchored in the data at
all (a schema-only problem, say), not that it sits at the root.

**`STATUS.md` is the only checklist.** Git history is the log.

**Java-shaped code is held on purpose while the reference moves.** `IDIOM-DEBT.md` registers every
place this port mirrors the Java rather than TypeScript, and states the trigger that ends each
hold. Structural parity is worth more than idiom until `ltr8-io-tson-java` settles: a port shaped
like its reference takes an upstream change by reading a diff. Check that file before re-idiomising
anything, and add to it rather than to `STATUS.md` when a new divergence is worth holding.

## Spec feedback

This port is the spec's second implementation, and the first in a language without the JDK's value
types. Where the prose resolves ambiguously, or where TypeScript forces a different reading, say so
in conversation rather than silently picking.

- Identifier characters are the real `XID_Start`/`XID_Continue` properties, and the reference
  agrees. Approximating them with a host predicate like `Character.isUnicodeIdentifier*` is the
  trap: it admits every _identifier-ignorable_ character, so U+00AD, U+2060, U+FEFF and the
  non-whitespace ISO controls all reach an unquoted token. Note that ZWNJ and ZWJ are _not_ in
  that list any more: §7.1 admits both into the token profile, because they are `XID_Continue`, and
  what makes that safe is the identifier grammar's contextual rule at naming positions (§7.7 rule
  2), not a subtraction from the profile.

  **A processor answers as its host's Unicode version, and says which.** Every implementation
  runs on a host that carries one version of the Unicode Character Database, and two hosts on
  different versions are a fact of a distributed system that no table checked in here can undo.
  `@ltr8/unicode-identifier` is built on that: every property the host can answer it asks of the
  host, it carries a table only for what no host answers (UTS #39's `Identifier_Status` and
  confusables map for each of Unicode 16.0, 17.0 and 18.0, and the joining properties), and a
  refusal the host's data decided names the version that judged and says when that version does
  not assign the character. That is what tells a reader to change the host. `core/unicode.ts` is
  the one place this processor chooses a `Unicode`, and it chooses the host's, `unicodeRuntime()`.
  The one property this repository asks the host itself is `Nd`, for the unquoted-token profile
  (`lexer/tokenProfile.ts`). Do not check in a table of a property the host answers, and do not
  ask `Intl`.

  A restriction level is the library's, judged by UTS #39 §5.1's resolved script set. §8.2's
  unit, the whole name or each `_`/`-` segment, is TSON's own and sits above in
  `core/restrictionUnit.ts`.

  **An identifier violation carries a string index, and a diagnostic states a code point's.**
  The library reports a `Violation` whose `rule`, `index` and `codePoint` are what a caller
  routes on, `index` being what `String.prototype.codePointAt` takes.
  `core/identifierMessage.ts` restates it in code points for a diagnostic, as every position this
  processor reports is a code point's. The reference reports the JVM's string index there, which
  is the same number until a supplementary character precedes the place.

  The network tables are another matter and stay of one recorded version: for the `hostname` and
  `host` atoms and the identity rules of §2.2.1, `scripts/gen-idna-tables.mjs` writes
  `src/internet/idna-tables.ts` (RFC 5892's IDNA2008 derived property) from the host's data, and
  `scripts/gen-bidi-tables.mjs` writes `src/internet/bidi-tables.ts` (the `Bidi_Class` values RFC
  5893's rule reads) from the `@unicode/unicode-16.0.0` UCD package, ECMAScript having no property
  escape for `Bidi_Class`; that package is installed with `npm install --no-save` for the run and
  is never a dependency of the repository. Both record the `UNICODE_VERSION` they were derived
  from.

  `npm run check:unicode` requires the two network tables to agree on one version, and regenerates
  `idna-tables.ts` only when the host's version matches theirs, reporting rather than failing
  when it does not. Regenerating a network table on a host with a different Unicode version is a
  **behavioural change** and belongs in its own commit.

  Pinning a Node major does **not** pin the character data: Node 24.3.0 carries Unicode 16.0 and
  GitHub's newest Node 24 a later version, which changes `XID_Start` — i.e. which documents are
  well-formed. CI therefore runs on both, and a test must hold on any host: one that needs a
  version's answer asks the library's `unicodeOf` for it and never assumes the host's.

- Every built-in atom is parsed here from scratch, since JS has no host `UUID`, `InetAddress`,
  `LocalDate` or `BigDecimal` to delegate to. `.references/ltr8-io-tson-java/CONFORMANCE.md` records
  where the Java is deliberately stricter than the JDK; read it before writing any atom parser, since
  those checks are the behaviour, not the JDK's.

- Resolved-output writing names the applied constructor from a fact recorded beside the entry, not
  from the body. §8.1 says a closed entry's value is "a binding record headed by the applied
  constructor", and `spec/fixtures/*-resolved.tn` writes `!numeric.integer_type { … }` and
  `!meta.record { … }` as heads. A constructor composed over another restates its parent's fields
  and may add none, so the head cannot always be recovered from the body: the
  resolver records it in the entry's facts (`link/facts.ts`, `head`), and the writer
  (`schema/bindings.ts`, `topBinding`) writes the body under that name, never a guess from the
  body's shape. A body with no recorded head is written under its base constructor. A completion
  of an incomplete entry is written under its base constructor (`!meta.array { … }`,
  `!meta.enum_type { … }`) with the derived `@meta.completion:{ of: [...] }` on its key, and an
  incomplete entry itself is written in no resolved form. A field the head pins is left out at its
  pinned value. A type written in place is written `{ of: !C { … } }`, its head carried on the
  in-place wrapper rather than in a fact. This port compares written form.

- **Name hygiene is policy, not validity** (§8.2, and §11.4 for the schema-layer scopes). The three
  UTS #39 mechanisms — skeleton distinctness, `Identifier_Status`, restriction level — are
  implemented and enforced by default, and a refusal is its own outcome — one of the two (with
  _undetermined_, a schema that could not be obtained) Part 1 §8.1 states beside its four error
  categories — reported apart from them and naming the UTS #39 data version. That separation is the whole
  design: `confusables.txt`, `IdentifierStatus.txt` and the script-based restriction levels are
  data Unicode declines to freeze, so a verdict over them can change under a routine UCD refresh,
  and a content-addressed document (§2.2.1) must mean the same thing forever. Nothing here may
  decide whether a document is valid. Relaxation is a code decision the caller makes explicitly —
  never an environment variable, because a security policy read from the environment is ambient
  authority, invisible at the call site.

## Build and test

**This list is the CI job, in order.** `.github/workflows/ci.yml` runs exactly these, so a green
run of all of them locally is what a green run there means -- and a gate missing from this list is
one nobody runs until CI says so.

CI runs the list twice, on Node 24.3.0 and on the newest Node 24, which carry different Unicode
versions. A local run is one host's: a change to what a name or token admits can pass here and fail
on the other host, and the job that fails says which Unicode version it ran on.

```bash
./scripts/fetch-references.sh   # populate .references/ (required for conformance)
npm ci                          # ci, never install -- see below
npm run typecheck               # tsc --build
npm run lint
npm run format:check            # prettier --check; `npm run format` writes
npm run check:lockfile          # every declared peer resolves within the lockfile
npm run check:unicode           # each checked-in table against what it is generated from
npm test                        # unit, the hubs' stated cases among them
npm run test:conformance        # the shared vectors
npm run build                   # tsup, ESM + CJS + dts
npm run check:package           # publint + are-the-types-wrong over both packages
npm run smoke:cli               # packs, installs into a throwaway project, checks the exit codes
npm run demo:web                # the browser bundle still builds
```

The conformance project skips with a message when `.references/` is absent, rather than failing,
and so do the hubs' cases in the unit project. CI sets `LTR8_REQUIRE_HUB_VECTORS`, under which a
hub that is not found fails; `LTR8_HUBS` or `LTR8_HUB_<NAME>` points the reader at another
checkout of a hub.

**Install with `npm ci`, and do not commit what `npm install` does to the lockfile.** This is not
tidiness. `unrs-resolver` (through `eslint-import-resolver-typescript`) ships one native binding
per platform plus a `wasm32-wasi` fallback, and the fallback pulls `@napi-rs/wasm-runtime`, which
declares **hard peer dependencies** on `@emnapi/core` and `@emnapi/runtime`. A correct lockfile
hoists those two to the top level, where the peer can see them. Running `npm install` on linux-x64
takes the native binding, decides the hoisted entries are unused, and **deletes them** — leaving a
lockfile that `npm ci` refuses on every platform that does use the fallback, while still passing
here. That is a one-way ratchet: the platform that breaks it is the platform that cannot detect it.

`npm ci` only reads the lockfile, so it cannot do this; the SessionStart hook uses it, and falls
back to `npm install` with a warning only when the lockfile is itself the problem. When the
lockfile genuinely needs fixing, incremental repair does not reach a correct tree —
`npm install --package-lock-only` leaves the broken shape untouched. Regenerate it:

```bash
rm -rf node_modules package-lock.json && npm install && npm run check:lockfile
```

`check:lockfile` is what makes this visible anywhere: it reads the lockfile instead of installing
from it, so it judges the optional bindings the current platform never fetches, and returns the
same verdict everywhere.

## Conformance suite

**`RUNNER.md` in the corpus is normative for runners.** It exists because the contract used to live
only in README prose and two runners written against that prose already disagreed. Read it before
touching `test/conformance/`; what follows is orientation, not the contract.

Discovery is by directory walk and naming convention — there is no manifest. Each `*.tn` under
`tests/<class>/<layer>/<bucket>/` that does not end `-expected.tn` is a subject; its sibling
`<slug>-expected.tn` is a TSON sidecar describing the expected outcome. `<class>` is the spec's own
conformance class, so a Class 1 processor runs `class1/` and skips `class2/` — that is what the
directory is for. **This port runs both**: it implements the schema layer, so a `class2/` vector is
a vector it must pass, not one it may decline.

The sidecar states its outcome as a **field group** (Part 2 §5.11): the record carries exactly one
of `valid`, `error`, `refused` or `schema-document` as a member, and that member's _name_ is the
outcome — `refused` being §8.2's outcome, which is never one of §8.1's four categories.
There is no `outcome:` field. The same treatment replaced the flat `kind:`/`shape:` discriminators
inside the parser, resolver and vocabulary payloads.

The rules the runner must keep:

- **Parse sidecars with our own parser.** The suite expects an implementation to dogfood.
- **Feed subjects raw bytes**, never a string that has been decoded and re-encoded. Eight vectors
  carry deliberately malformed UTF-8; a `TextDecoder` round trip destroys exactly what they test.
- **Assert the `category` on every error vector, at every layer** — and never the position. The
  category is not derivable from the layer: the vocabulary layer raises `resolver` and `validation`
  errors and never a "vocabulary" one.
- **At the reader layer, parse the subject cleanly first**, then assert the read reports. A reader
  vector exists because no tier below the reader can fail on it, so one that had accidentally
  become a parse error would otherwise pass for the wrong reason.
- **At the Class 2 schema and link layers the category is the phase's**, not the code's: an error
  vector there always states `resolver`, because §8.1 makes every error that stops a schema loading
  a resolver error however value-like the violated rule. Decide it from the schema having failed to
  load, never by reading whichever internal diagnostic fired.
- **At the identity layer judge the subject's first directive alone** (RUNNER.md rule 3e). The
  subject is a header and an empty body and nothing is fetched. `!!id` must be written in canonical
  form; `!!import` may be any spelling of its identity. A `valid` vector's `identity` is compared
  byte for byte with the computed canonical identity; an `error` vector's category is `resolver`.
- **A fixture schema's own records need no host class here.** RUNNER.md asks a runner that binds
  to supply one per record a fixture schema's namespace types hold. This port binds nothing for
  them: an entry applying a namespace type is read into a generic `MetaValue` (the record's
  constructor name and its fields by wire name, a name at a kind- or reference-typed slot kept as
  written), so the rule is met by construction.
- **A non-verdict diagnostic never satisfies an error vector.** A gap, a bind mismatch, or one of
  the five fetch codes says _could not judge_, not _invalid_; accepting one reports a pass for a
  vector that never ran. `core/diagnostic.ts`'s own `isVerdict` is the list — do not keep a second.
- **Assert both halves of a `refused` vector**: something was refused, _and_ nothing was also
  reported under one of §8.1's four categories.
- **Report every skip, and skip only for the four legitimate grounds** — an encoding we do not
  read (`utf-16`, `utf-32`; `invalid-utf8` is not one, it must reach the lexer), a `class2/` vector
  under a Class 1 processor (not this port), anything under `proposed/`, and a `refused` vector
  naming a UTS #39 data version this processor does not judge by, which is its host's. Anything
  else is a failure.
- **Compare every name as written.** No entry is minted (Part 2 §8.2; a type at a slot stays where
  it is written), so nothing carries an implementation-chosen suffix. An expected resolved form
  lists complete entries only, and each key's `@meta.application` and `@meta.completion` are
  compared.
- **A `parser`-category validate vector is judged by the subject failing a Class 1 parse**, since a
  Class 2 read reports base syntax under no category (an argument list or `kind!` in a data value).
- **An extern's schema is served as an import's is, and a reference reaching the subject's own
  `!!id` is a cycle, never served** (`fixtures/cycle-*.tn`). The harness loads a schema document
  through `Tson.loadSchema`, which puts it in flight under its own identity before fetching what
  it names.
