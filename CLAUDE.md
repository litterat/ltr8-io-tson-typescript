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

`scripts/fetch-references.sh` populates the gitignored `.references/` with the three repositories this
port is written against:

- `.references/ltr8-io-tson-java` — the reference implementation, **pinned** to a fixed commit so the
  port target cannot move underneath the work. Its `spec/` holds the spec snapshots, the six
  live bundled schemas `spec/m/{meta,numeric,temporal,net,core,policy}.tn` (`meta.tn` is the kernel)
  and the `*-resolved.tn` resolver-output fixtures of the first five, under `spec/fixtures/`.
- `.references/ltr8-io-tson-test-suite` — the shared, language-agnostic conformance corpus, 1458
  subjects over `tests/<class>/<layer>/<bucket>/`: Class 1 (319: `lexer`, `parser`, `reader`,
  `resolver`, `vocabulary` and `identity`) and Class 2 (1139: `schema`, `link`, `validate`). **Pinned**, like the Java: a corpus that tracked
  `main` turned this repo's CI red on an upstream commit with no change here.
- `.references/ltr8-unicode-identifier-java` — the Unicode identifier library the reference is
  built on, **pinned** to its 1.0.0 release. Its `src/tables/resources/.../ucd/<version>/` holds
  the Unicode data files `scripts/gen-unicode-version-tables.mjs` reads: `IdentifierStatus.txt`,
  `confusables.txt` and `DerivedGeneralCategory.txt` for each Unicode version carried.

The first two are required before the conformance project will run. A SessionStart hook fetches them
automatically in cloud sessions; run the script yourself locally.

`spec/` holds the same spec snapshots, the change log, and bundled schemas — Parts 1 through 3 plus
`tson-rev40-changelog.md` — **vendored verbatim** from that pinned commit and committed here.
`.references/` is gitignored and absent from a bare clone, but the six bundled schemas are loaded
at runtime and every `§` citation in the source refers to the spec text, so both have to be readable
without network access. They are copies: do not edit them, and move the pin and re-copy together.
`spec/PROVENANCE.md` records where they came from and `vendored-spec.test.ts` fails if they drift.

## Hard constraints

- **One runtime dependency** in `@ltr8/tson`: `@ltr8/iregex`, the I-Regexp library, which has none
  of its own. Dev dependencies are fine; a second runtime one is not.
- **Node 24+ and modern browsers.** No `DOM` lib in the type configuration, no Node built-ins in code
  that must run in a browser. Platform-specific pieces go behind conditional exports.
- **Streaming is non-negotiable.** Memory is proportional to nesting depth. Nothing materialises a
  whole document to read part of it.
- **The number grammar is hand-written, one function per ABNF rule, and must not be a host regex.**
  The reference implementation states this explicitly for the benefit of ports: a grammar expressed
  as a regex is expressed in a dialect no other language shares. No `RegExp` in `src/base/`.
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

Suspension stops at two boundaries. Below the token, `src/base/` and `src/atom/` run on already-lexed
text and are ordinary sync functions. Above `TypeReader`, the facades drive with `runSync`/`runAsync`.

## Layering

There is one published library package with subpath entries rather than a package per Java module.
JPMS is replaced by ESLint `import/no-restricted-paths` zones in `eslint.config.js`. If a zone rule
fires, the fix is the import, not the rule. Five zones and one import rule carry real design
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
  `ltr8-iregex`, with no dependency and no Unicode data of its own: its `\p{..}` is judged by a
  source of general categories its caller passes, and by the host where none is passed.
  `src/pattern` is the one place that passes it, binding the library to
  `unicode/general-category.ts`, and is what `./regex` publishes. A pattern read through any other
  door would mean what the host's Unicode version says, which is why there is no other door.
- `src/json` (the Part 3 JSON encoding, published under `./json`) may not import `lexer`, `stream`,
  `reader`, `compiler`, `tree`, `write` or `facade` — the TypeScript form of the reference's own
  `tson-json` module carrying no dependency on `tson-compiler`. It may import `core`, `io`,
  `unicode`, `atom`, `base`, `value`, `schema`, `link`, `annotations` and `bind`. The two encodings
  share the grammar below the token and the schema model above it; they do not share a reader, so a
  JSON-side bug can never come from the text reader and cannot introduce one there. `IDIOM-DEBT.md`
  §9 records where this costs a second copy of the read-plan shape and what would unify it.
- `src/unicode` imports nothing outside itself. It is the reference's `ltr8-unicode` module, which
  has no project dependency: Unicode Character Database properties and the algorithms over them,
  liftable into a package of its own. It declares the types its functions take (`Normalization`,
  `IdentifierBase`, `IdentifierProfileDeclaration`), and `schema/meta` keeps the same two unions as
  local stand-ins, since neither may import the other; `schema-bindings.test.ts` fails the
  typecheck if they differ. The policy types (`IdentifierPolicy`, `TokenPolicy`, `ProcessorPolicy`)
  are TSON's and sit above it in `core/policy.ts`, as the reference keeps them in `tson-base`.
  TSON's unquoted-token profile and its whitespace groups are the lexer's (`lexer/tokenProfile.ts`,
  `lexer/whitespace.ts`).
- `src/net` may import only itself and `src/unicode`. It holds IDNA2008's code-point rules and RFC
  5893's Bidi rule with the tables they read, which the reference keeps in `ltr8-net`: a protocol
  over Unicode properties, and no part of the Unicode library.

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

- Identifier characters use real `XID_Start`/`XID_Continue` tables, and the reference agrees.
  Approximating them with a host predicate like `Character.isUnicodeIdentifier*` is the trap: it
  admits every _identifier-ignorable_ character, so U+00AD, U+2060, U+FEFF and the non-whitespace
  ISO controls all reach an unquoted token. Note that ZWNJ and ZWJ are _not_ in
  that list any more: §7.1 admits both into the token profile, because they are `XID_Continue`, and
  what makes that safe is the identifier grammar's contextual rule at naming positions (§7.7 rule
  2), not a subtraction from the profile.

  **The tables are checked in and authoritative; the host is not consulted for these
  properties.** NFC and NFD are the exceptions, and deliberate ones: `unicode/nfc.ts` and
  `unicode/normalization.ts` call `String.prototype.normalize`, which is ECMA-262 rather than
  `Intl` and so needs no data of its
  own to ship. That is safe where shipping a table would not be, because Unicode's own
  normalization stability policy freezes it: a character's canonical decomposition never changes
  once encoded, and no new canonically-decomposable characters are added — so for every character
  the checked-in `XID` tables admit, every host answers the NFC and NFD questions identically (NFD
  is canonical decomposition, covered by the same policy; `skeleton.ts` uses it too).
  NFC and NFD are the _only_ normalization forms the host answers: `NFKC` and `NFKC_CASEFOLD` (the
  `normalization` facet's compatibility forms, which decide which spellings of a name are one
  value) read a checked-in compatibility-decomposition table and `NFKC_Casefold` table, and
  `ASCII_CASEFOLD` maps A–Z alone. Never call `toLowerCase` or `Intl` for a fold. The tables
  themselves are
  generated by `scripts/gen-unicode-tables.mjs` into `src/unicode/xid.ts` (identifiers) and
  `src/unicode/general-category.ts` (general categories, for a pattern's `\p{..}`), and by
  `scripts/gen-normalization-tables.mjs` into `src/unicode/normalization-tables.ts`, and — for the
  `hostname` and `host` atoms and the identity rules of §2.2.1 — by `scripts/gen-idna-tables.mjs`
  into `src/net/idna-tables.ts` (RFC 5892's IDNA2008 derived property) and
  `scripts/gen-bidi-tables.mjs` into `src/net/bidi-tables.ts` (the `Bidi_Class` values RFC
  5893's rule reads). Two tables are a Unicode version's and not the host's, because UTS #39 changes
  them for characters that already existed: `Identifier_Status` and the confusables map are
  generated by `scripts/gen-unicode-version-tables.mjs` into `src/unicode/version-tables.ts`, once
  for each of Unicode 16.0, 17.0 and 18.0, from the data files of
  `.references/ltr8-unicode-identifier-java`. `unicode/version.ts` reads them through a `Unicode`
  object of one version, and `core/unicode.ts` is the one place this processor chooses which:
  16.0, the version of every other table. `check:unicode` regenerates that file on every host and
  requires a no-op diff, the data files being the same everywhere. ECMAScript has no property escape for `Bidi_Class`, so the Bidi generator
  reads the `@unicode/unicode-16.0.0` UCD package instead of the host; that package is installed
  with `npm install --no-save` for the run and is never a dependency of the repository. All five
  record the `UNICODE_VERSION` they were derived from, and `npm run check:unicode` requires the five
  to agree on one version. This matters more than it looks: pinning a Node major
  does **not** pin the character data. GitHub's Node 24 runners carry Unicode 17.0 while other
  Node 24 builds carry 16.0, which changes `XID_Start` from 684 ranges to 691 — i.e. it changes
  which documents are well-formed. `npm run check:unicode` therefore regenerates the four
  host-derivable tables (the Bidi table is recorded-only) and requires a no-op diff only when the
  host's version matches theirs, and reports rather than fails when it does not. Regenerating
  on a host with a different Unicode version is a **behavioural change** and belongs in its own
  commit.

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

```bash
./scripts/fetch-references.sh   # populate .references/ (required for conformance)
npm ci                          # ci, never install -- see below
npm run typecheck               # tsc --build
npm run lint
npm run format:check            # prettier --check; `npm run format` writes
npm run check:lockfile          # every declared peer resolves within the lockfile
npm run check:unicode           # the tables against the host's own UCD, when the versions match
npm test                        # unit
npm run test:conformance        # the shared vectors
npm run build                   # tsup, ESM + CJS + dts
npm run check:package           # publint + are-the-types-wrong over both packages
npm run smoke:cli               # packs, installs into a throwaway project, checks the exit codes
npm run demo:web                # the browser bundle still builds
```

The conformance project skips with a message when `.references/` is absent, rather than failing.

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
  naming a UTS #39 data version this build does not carry. Anything else is a failure.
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
