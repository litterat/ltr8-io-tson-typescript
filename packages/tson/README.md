# @ltr8/tson

A TypeScript implementation of **TSON** (Typed Schema Object Notation) — a streaming parser, schema
compiler and validator for a typed, human-readable data format.

**Three runtime dependencies**, the I-Regexp library `@ltr8/iregex`, the Unicode identifier
library `@ltr8/unicode-identifier` and the Unicode units library `@ltr8/unicode-units`, which have
none of their own. Node 24+ and modern browsers.

```bash
npm install @ltr8/tson
```

```ts
import { parse, readTree, validate, write } from '@ltr8/tson';

const value = readTree(bytes); // schemaless: base syntax and the built-in type vocabulary
const result = validate(bytes, { schema: compiled, root: 'order' }); // schema-governed
```

Every read accepts a complete `Uint8Array` (returning synchronously) or a `ReadableStream` /
`AsyncIterable<Uint8Array>` (returning a `Promise`, resolving as bytes arrive). Memory stays
proportional to nesting depth either way — nothing materialises a whole document to read part of it.

## Versioning

`0.<spec revision>.<patch>` — the minor tracks the TSON spec revision this implements, so
`0.40.x` is built against the 2026 Revision 40 series. `@ltr8/tson` and `@ltr8/tson-cli` are
released in lockstep at the same version.

## Entry points

Take only what you need; importing `parse` does not pull in the schema compiler.

| Import                | Holds                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `@ltr8/tson`          | `parse`, `readTree`, `validate`, `write`, and `createTson`                                                  |
| `@ltr8/tson/tree`     | the document tree model alone                                                                               |
| `@ltr8/tson/bind`     | binding descriptors and combinators                                                                         |
| `@ltr8/tson/schema`   | the resolved-schema value model                                                                             |
| `@ltr8/tson/write`    | the writers                                                                                                 |
| `@ltr8/tson/regex`    | RFC 9485 I-Regexp as TSON reads it: `@ltr8/iregex`, its `\p{…}` judged by the host's Unicode data           |
| `@ltr8/tson/identity` | content hashing and canonical identity                                                                      |
| `@ltr8/tson/stdlib`   | the six bundled schemas (`meta` is the kernel), embedded                                                    |
| `@ltr8/tson/source`   | schema fetching over HTTPS and from disk — **Node only**, and deliberately unreachable from a browser build |
| `@ltr8/tson/json`     | the [TSON-JSON] Part 3 encoding — schema-directed JSON reading, validation and writing                      |

## What a browser bundle costs

`sideEffects: false` plus one entry point per separable slice, so a bundler keeps only what you
reach. Measured with esbuild against the published tarball — minified, then gzipped:

| You import                                                         | minified | gzipped   |
| ------------------------------------------------------------------ | -------- | --------- |
| `classifyDocument` — is this data or schema?                       | 69 KB    | **22 KB** |
| `parse` — the parse tree, no schema                                | 80 KB    | **25 KB** |
| `readTree` / `validate`, schemaless (base syntax + built-in types) | 89 KB    | **28 KB** |
| `parseRegex` from `@ltr8/tson/regex`, standalone                   | 26 KB    | **12 KB** |
| `standardLibrary()` — compile a schema and validate against it     | 268 KB   | **80 KB** |
| everything, every entry point                                      | 530 KB   | 160 KB    |

Two things dominate a schema-governed bundle and are worth knowing before you try to trim it. The
compiler is about a third of it, and is what schema-governed validation _is_. The built-in atom
parsers are another ~14%: they are reached through a registry keyed by type name, so a bundler
cannot tell that your schema only uses three of the thirty-three, and none of them can be shaken out.

If you only need **syntax and structure diagnostics** — malformed documents, unknown built-in
types — the schemaless row is the whole cost, and you never load the compiler at all.

`@ltr8/tson/stdlib` adds ~30 KB gzipped for the six bundled schemas as embedded text. Dropping it
means fetching them at runtime instead, which is a `SchemaSource` and a network round trip rather
than a saving.

`@ltr8/tson/source` is deliberately unreachable from a browser build: its `exports` entry offers only
the `node` condition, so a bundler cannot resolve it even by accident.

## Conformance

1485 / 1485 vectors of the shared, language-agnostic
[TSON conformance suite](https://github.com/litterat/ltr8-io-tson-test-suite).

## Documentation

Full documentation, the itemised status checklist and the known gaps are in the
[repository](https://github.com/litterat/ltr8-io-tson-typescript#readme).

Apache-2.0.
