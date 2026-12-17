/**
 * `readTree`/`validate` -- the recommended default read: a whole document into a `tree/nodes.ts`
 * {@link Value} (structure-preserving, typed leaves, null-safe navigation), schema-governed when
 * a {@link CompiledSchema} is supplied (§4-§6) and schemaless otherwise (§4's base-type
 * vocabulary alone, Class 1). Mirrors the reference implementation's own front door
 * (`Tson#treeReader`/`Tson#validate`): "the recommended default... no Java class per schema
 * type."
 *
 * **Both share one whole-document framing**, {@link readWholeDocument} below: consume
 * `document-start`, read the root value through whichever `TypeReader<Value>` {@link
 * pickReader} selects, then consume `document-end` -- reported, not thrown, when the cursor finds
 * unconsumed content there, so a collecting read still gets everything the root value itself
 * found. This is `compiler/compile.ts`'s own `readValue` generalised over *any* `TypeReader<Value>`
 * rather than only a `CompiledSchema`'s, so the schemaless branch (`reader/schemaless/tree.ts`'s
 * own `schemalessTreeReader`, which owns no document-level framing of its own either) gets the
 * identical trailing-content check the schema-governed branch already had. Kept as this module's
 * own copy rather than exported from `compile.ts` and reused: `compile.ts` is `compiler/`-zoned
 * frozen work from an earlier wave, and duplicating nine lines here costs less than editing it.
 *
 * `readTree` throws {@link TsonReadError} at the first problem (the fail-fast counterpart);
 * `validate` collects every one and reports it, in one pass, but hands back `value` only when
 * `diagnostics` is empty (a read is all-or-nothing, `compiler/compile.ts`'s own
 * {@link ValidationResult} doc has the reasoning) -- `compile.ts`'s own `read`/`validate` split,
 * generalised the same way.
 *
 * **Both hold to that split even for a failure raised before any reader is running.** A document
 * that will not lex or parse, and a construct this library has no reader for, are both routed
 * through the receiver by {@link readWholeDocument} rather than thrown past it; see its own note
 * for why each keeps a distinct diagnostic code. Without that, `validate` threw for exactly the
 * documents a caller reached for a collecting read to handle.
 */
import type { ByteInput, Task } from '../io/bytes.js';
import {
  collector,
  diagnosticCodeForFetch,
  throwing,
  type Diagnostic,
  type DiagnosticsReceiver,
} from '../core/diagnostic.js';
import {
  TsonBindMismatchError,
  TsonContentHashMismatchError,
  TsonInternalError,
  TsonLexError,
  TsonNotImplementedError,
  TsonParseError,
  TsonReadError,
  TsonSchemaFetchError,
  TsonSchemaValidationError,
  TsonUnsupportedDocumentError,
} from '../core/errors.js';
import { createDataStream, requireDataDocument } from '../stream/dataStream.js';
import { createReadContext } from '../reader/context.js';
import type { ReadContext, TypeReader } from '../reader/contracts.js';
import {
  schemalessTreeReader,
  type SchemalessTreeReaderOptions,
} from '../reader/schemaless/index.js';
import type { NestingLimitOptions } from '../core/limits.js';
import type { CompiledSchema, ValidationResult } from '../compiler/compile.js';
import type { Value } from '../tree/nodes.js';
import { abandonedValue } from '../reader/tree/support.js';
import { skipDataValue, typeRefAhead } from '../reader/tree/grammar.js';
import {
  runOverAsyncSource,
  runOverBytes,
  type AsyncByteSource,
  type ByteSource,
} from './byteSource.js';

export type { CompiledSchema, ValidationResult } from '../compiler/compile.js';

/** Reads `rootName` from a {@link CompiledSchema} already built (`compile()`, `@ltr8/tson/schema`'s resolve/link pipeline, or `createTson`'s own `compile`). */
export interface SchemaGovernedReadOptions extends NestingLimitOptions {
  readonly schema: CompiledSchema;
  readonly root: string;
}

/** No schema in scope -- Class 1 reading, `reader/schemaless/tree.ts`'s own contract. */
export interface SchemalessReadOptions extends SchemalessTreeReaderOptions {
  readonly schema?: undefined;
}

/**
 * A read governed by the schema a document's own `!!import`s merge into ([TSON-DATA] §2.2, [TSON-SCHEMA]
 * §2.2.3): one namespace over their closures, the root type the one the document's root `!type-ref` names. A
 * document with no `!!import` has no schema to read under and reads schemaless. `governedBy` obtains the
 * compiled schema for the header's imports and throws what a schema that cannot be obtained throws; the read
 * reports that as a diagnostic, as every other problem is reported.
 */
export interface ImportGovernedReadOptions extends SchemalessReadOptions {
  readonly governedBy: (imports: readonly string[]) => CompiledSchema;
}

export type ReadTreeOptions =
  SchemaGovernedReadOptions | SchemalessReadOptions | ImportGovernedReadOptions;

/**
 * The reader for one document. A schemaless read of a document that names a schema holds its
 * field names to no name rule (`judgeFieldNames`): they are values of that schema's record types'
 * name types (Part 2 §7.7), which a reader without the schema cannot know.
 */
function pickReader(options: ReadTreeOptions | undefined, namesSchema: boolean): TypeReader<Value> {
  if (options?.schema !== undefined) {
    return options.schema.reader(options.root);
  }
  return schemalessTreeReader({
    judgeFieldNames: !namesSchema,
    ...(options?.preserveUnknownTypeRefs === undefined
      ? {}
      : { preserveUnknownTypeRefs: options.preserveUnknownTypeRefs }),
    ...(options?.maxNestingDepth === undefined ? {} : { maxNestingDepth: options.maxNestingDepth }),
    ...(options?.identifierPolicy === undefined
      ? {}
      : { identifierPolicy: options.identifierPolicy }),
    ...(options?.tokenPolicy === undefined ? {} : { tokenPolicy: options.tokenPolicy }),
  });
}

/**
 * A failure the lexer or the event stream raises **before** any {@link ReadContext} exists to
 * report through: malformed UTF-8, an unlexable token, a structural violation of §2's grammar, or
 * a document this implementation will not read at all (a declared encoding other than UTF-8).
 * Everything a *reader* finds already goes through the receiver; these three do not, because at
 * the point they are raised there is nothing to go through yet.
 */
function isBaseSyntaxError(
  error: unknown,
): error is TsonLexError | TsonParseError | TsonUnsupportedDocumentError {
  return (
    error instanceof TsonLexError ||
    error instanceof TsonParseError ||
    error instanceof TsonUnsupportedDocumentError
  );
}

/**
 * Reports `diagnostic`, and — if the receiver answers by throwing, which is what a fail-fast read
 * does — attaches `cause` to that error on its way out. {@link DiagnosticsReceiver} passes only a
 * diagnostic, so this is the one place the original error can stay attached to the throw it
 * produced, which is what lets a caller who wants the narrower `TsonLexError` back still reach it.
 */
function reportCaused(receiver: DiagnosticsReceiver, diagnostic: Diagnostic, cause: unknown): void {
  try {
    receiver.report(diagnostic);
  } catch (thrown) {
    if (thrown instanceof Error && thrown.cause === undefined) {
      thrown.cause = cause;
    }
    throw thrown;
  }
}

/** {@link compiler/compile.ts}'s own `readValue`, generalised over any `TypeReader<Value>` -- see this module's own top note. */
function* readDocumentValue(
  input: ByteInput,
  receiver: DiagnosticsReceiver,
  options: ReadTreeOptions | undefined,
): Task<Value> {
  const events = createDataStream(input, options);
  // The schemaless reader carries the bound itself; the compiled one gets it here, since a
  // `CompiledSchema` is built long before the read that uses it and cannot know the limit.
  const ctx: ReadContext = createReadContext(events, receiver, options);
  const start = yield* ctx.next();
  if (start.kind !== 'document-start') {
    throw new TsonInternalError(
      `expected the event stream to open with 'document-start', found '${start.kind}' -- this is ` +
        'an event-stream invariant, not a document problem',
    );
  }
  // A schemaless read is Class 1, which refuses a schema document (§1.5); a read naming its root
  // type against a compiled schema is how a resolved form, a data document rooted `!schema`, reads.
  if (options?.schema === undefined) yield* requireDataDocument(events, start.position);
  const governedBy =
    options !== undefined && 'governedBy' in options && start.imports.length > 0
      ? options.governedBy
      : undefined;
  const value =
    governedBy === undefined
      ? yield* pickReader(options, start.imports.length > 0).read(ctx)
      : yield* readUnderImports(ctx, governedBy, start.imports);
  const end = yield* ctx.next();
  if (end.kind !== 'document-end') {
    ctx.report(
      'VALIDATION_ERROR',
      'the document carries content after its root value, which the read did not consume',
      'end of document',
      end.kind,
    );
  }
  return value;
}

/**
 * What a read reports when it cannot obtain a compiled schema for the document it is reading: the
 * code and the `expected`, chosen by what actually failed. Not obtaining a schema is no verdict on the
 * document or on the schema (a source that would not supply it, a reading application whose classes
 * disagree), where a schema that arrived and is wrong is (`SCHEMA_ERROR`). Anything none of these claims is
 * a fault in this library and propagates as itself.
 */
function schemaFailureOf(
  error: unknown,
): { readonly code: Diagnostic['code']; readonly expected: string } | undefined {
  if (error instanceof TsonBindMismatchError) {
    return { code: 'BIND_MISMATCH', expected: 'a schema whose types the bound classes match' };
  }
  if (error instanceof TsonSchemaFetchError) {
    return {
      code: diagnosticCodeForFetch(error.reason),
      expected: 'a schema that can be obtained',
    };
  }
  if (error instanceof TsonSchemaValidationError) {
    return { code: 'SCHEMA_ERROR', expected: 'a resolvable schema' };
  }
  if (error instanceof TsonContentHashMismatchError) {
    return { code: 'SCHEMA_ERROR', expected: 'a schema matching its ?sha256= pin' };
  }
  return undefined;
}

/**
 * Reads the root value against the type the document's own root `!type-ref` names, in the namespace its
 * imports merge into ([TSON-DATA] §2.2). A problem reaching the schema is reported like any other, and the
 * document's own value is then skipped -- parsed, so a syntax error still reports, and judged by no other
 * rule, since no schema is judging it -- so the stream still lands on `document-end`.
 */
function* readUnderImports(
  ctx: ReadContext,
  governedBy: (imports: readonly string[]) => CompiledSchema,
  imports: readonly string[],
): Task<Value> {
  function* abandon(): Task<Value> {
    yield* skipDataValue(ctx);
    return abandonedValue();
  }
  let compiled: CompiledSchema;
  try {
    compiled = governedBy(imports);
  } catch (error) {
    const failure = schemaFailureOf(error);
    if (failure === undefined) throw error;
    ctx.report(
      failure.code,
      error instanceof Error ? error.message : String(error),
      failure.expected,
      imports.join(' '),
    );
    return yield* abandon();
  }
  // Past any leading annotations, which are part of the root value rather than something before it.
  const name = yield* typeRefAhead(ctx);
  if (name === undefined) {
    ctx.report(
      'VALIDATION_ERROR',
      'data imports a schema but has no root type-ref (e.g. `!person`) to select a type',
      'a root type-ref',
      '(none)',
    );
    return yield* abandon();
  }
  if (!compiled.linked.entries.has(name)) {
    // The root-position analogue of an unrecognized field: the name denotes no type of the closure.
    ctx.report(
      'UNKNOWN_TYPE',
      `'${name}' is not a type this document's imports declare`,
      'a type declared by the governing schema',
      name,
    );
    return yield* abandon();
  }
  return yield* compiled.reader(name).read(ctx);
}

/**
 * {@link readDocumentValue} with the two failures that would otherwise escape a collecting read
 * routed through the receiver instead — so `validate()` really does hold to its own contract that
 * an empty `diagnostics` means the document conforms, and a non-empty one is the whole story. The
 * reference implementation's facade documents the same behaviour ("both facades catch a document
 * that will not lex or parse ... a collecting read never throws for a bad document").
 *
 * Two, not one:
 *
 * - **A base-syntax failure** ({@link isBaseSyntaxError}) is a verdict on the document, and
 *   reaches the receiver as `VALIDATION_ERROR` carrying the position the error already knew.
 * - **{@link TsonNotImplementedError}** is a verdict on *this library*, and reaches it as
 *   `NOT_IMPLEMENTED` — the code `core/diagnostic.ts` defines for exactly that ("a library gap,
 *   not bad input"). It escapes at read time rather than at compile time because
 *   `compiler/compile.ts` builds each entry's reader lazily, so a construct with no reader yet is
 *   discovered only when a value of that type is actually read. A caller must still be able to
 *   tell it apart from a document that is genuinely invalid, which is why it keeps its own code
 *   rather than being folded into `VALIDATION_ERROR`.
 *
 * Neither is swallowed: a fail-fast read's receiver ({@link throwing}) turns the diagnostic
 * straight back into a throw, so `readTree` still stops at the first problem — as one
 * {@link TsonReadError}, with the original error as its `cause`, which is what its own TSDoc
 * has always claimed it raises.
 *
 * Anything else — {@link TsonInternalError} above all — propagates untouched. A broken invariant
 * is not a diagnostic about the document, and reporting one as though it were would tell a caller
 * their input was bad when the bug is here.
 */
function* readWholeDocument(
  input: ByteInput,
  receiver: DiagnosticsReceiver,
  options: ReadTreeOptions | undefined,
): Task<Value> {
  try {
    return yield* readDocumentValue(input, receiver, options);
  } catch (error) {
    if (isBaseSyntaxError(error)) {
      reportCaused(
        receiver,
        { code: 'VALIDATION_ERROR', message: error.message, dataPosition: error.position },
        error,
      );
      return abandonedValue();
    }
    if (error instanceof TsonNotImplementedError) {
      reportCaused(receiver, { code: 'NOT_IMPLEMENTED', message: error.message }, error);
      return abandonedValue();
    }
    throw error;
  }
}

function readTreeTask(
  options: ReadTreeOptions | undefined,
  receiver: DiagnosticsReceiver,
): (input: ByteInput) => Task<Value> {
  return (input: ByteInput): Task<Value> => readWholeDocument(input, receiver, options);
}

/**
 * Reads `source` as a whole document into a {@link Value} tree, throwing {@link TsonReadError} at
 * the first problem. Schemaless with no `options.schema`; validated against `options.schema`'s
 * `options.root` entry otherwise.
 *
 * Synchronous for a complete `Uint8Array`; a streaming `source` returns a `Promise` instead.
 */
export function readTree(source: Uint8Array, options?: ReadTreeOptions): Value;
export function readTree(source: AsyncByteSource, options?: ReadTreeOptions): Promise<Value>;
export function readTree(source: ByteSource, options?: ReadTreeOptions): Value | Promise<Value> {
  const receiver = throwing((diagnostic) => new TsonReadError(diagnostic));
  const makeTask = readTreeTask(options, receiver);
  return source instanceof Uint8Array
    ? runOverBytes(source, makeTask)
    : runOverAsyncSource(source, makeTask);
}

/**
 * Reads `source` as a whole document into a {@link Value} tree, collecting every problem rather
 * than stopping at the first -- an empty `diagnostics` means the document conforms. Schemaless
 * with no `options.schema`; validated against `options.schema`'s `options.root` entry otherwise.
 *
 * **A read is all-or-nothing**: every diagnostic is still reported, in one pass, but
 * `value` is present only when `diagnostics` is empty -- see `compiler/compile.ts`'s own
 * {@link ValidationResult} doc, which this facade's schemaless branch shares unchanged (a
 * token-policy refusal counts here exactly as a schema-governed construction failure does there).
 *
 * Synchronous for a complete `Uint8Array`; a streaming `source` returns a `Promise` instead.
 */
export function validate(source: Uint8Array, options?: ReadTreeOptions): ValidationResult;
export function validate(
  source: AsyncByteSource,
  options?: ReadTreeOptions,
): Promise<ValidationResult>;
export function validate(
  source: ByteSource,
  options?: ReadTreeOptions,
): ValidationResult | Promise<ValidationResult> {
  const diagnostics = collector();
  const makeTask = readTreeTask(options, diagnostics);
  // The document-level counting checkpoint (`CountingReceiver`): `value` is withheld whenever
  // anything was reported, whatever route it took -- see `ValidationResult`'s own doc.
  if (source instanceof Uint8Array) {
    const value = runOverBytes(source, makeTask);
    return diagnostics.diagnostics.length === 0
      ? { value, diagnostics: diagnostics.diagnostics }
      : { diagnostics: diagnostics.diagnostics };
  }
  return runOverAsyncSource(source, makeTask).then((value) =>
    diagnostics.diagnostics.length === 0
      ? { value, diagnostics: diagnostics.diagnostics }
      : { diagnostics: diagnostics.diagnostics },
  );
}
