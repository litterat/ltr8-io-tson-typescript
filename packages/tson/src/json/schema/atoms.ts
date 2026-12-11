/**
 * Atom-typed positions ([TSON-JSON] §5): one rule ("where a family's rules admit a string, the
 * string's content is handed to the atom's own parser exactly as a TSON quoted token's text
 * would be", §5.1) and a per-family table of which JSON kinds reach it (§5's own table, this
 * module's {@link AtomForm}). This encoding adds no atom grammar of its own: a string's content
 * faces the same parser, the same acceptance set and the same error split as the equivalent TSON
 * token (`atom/forType.ts`'s `atomParserFor`), so the two encodings cannot disagree about whether
 * `"2026-07-01"` is a `date`.
 *
 * **Contract rejection and constraint violation stay apart** ({@link atomReader}'s own `try`):
 * `core/diagnostic.ts`'s `diagnosticCodeForAtomError` maps `TsonAtomParseError` to
 * `ATOM_FORM_INVALID` and `TsonAtomValidationError` to `ATOM_CONSTRAINT_VIOLATION` — §5.1's split,
 * applied by the same function that applies it for TSON text.
 *
 * **`void` and `value`** are dispatched on the resolved body's constructor (§4.2), never on a
 * declared name: {@link voidReader} for `void_type` (§5.7 — the void sentinel's own type,
 * admitting JSON null and nothing else) and {@link valuePositionReader} for `value_type` (§5.7 —
 * the escape hatch, classifying a JSON value by its own grammar with no base-type-resolution
 * detour). An alias of either reaches the same reader by [TSON-SCHEMA] §8.3's reference-collapse,
 * since `json/schema/compile.ts` resolves a closed reference to its target's reader once, at
 * compile time, by name — the same collapse an alias of `boolean` (an `enum` body) reaches below.
 *
 * **An `identifier_type` is an ordinary atom** whose parser is the shared one
 * (`atom/text/identifier.ts`): the value is a JSON string's content put into the family's
 * `normalization` form and judged by the family's own profile, exactly as a TSON token's text is,
 * so the two encodings cannot disagree about whether a string is a name under any profile. What
 * this encoding adds is [TSON-DATA] §8.2's name hygiene over the *value* ({@link
 * valueNameRefuses}): a value of an identifier family is a name wherever it stands.
 *
 * **A reference over a constructor is a string naming a member** ([TSON-JSON] §5.6, [TSON-SCHEMA]
 * §4.2): its content is read as a qualified name and judged a member of the reference's linked
 * `members` (`atom/reference.ts`'s `createReferenceParser`), so `meta.ref<net.uuid_type>` takes
 * `"stock_id"` and refuses a uuid, which is a value of a member and no type name. It is an atom like
 * any other here, never a discrimination case over its members. `hostname`, `host` and `media_type` are string content
 * read by the network parsers `atomParserFor` routes them to, as every other string family is.
 *
 * **§5.2's enum rule is applied uniformly, `boolean` included**: `boolean` is the kernel's own
 * `!enum [true false]`, and {@link enumReader} special-cases it (by declared name) only for the
 * *decode* side — every enum, `boolean`'s own instances (an alias, via reference collapse) and
 * every other member set alike, matches on **content**, never on JSON kind: a string contributes
 * its escape-processed content, `true`/`false` their literals, a number its lexeme, so a JSON
 * string, boolean, or number can all reach a `boolean` position (this module's own {@link
 * contentOf}) and only content matching `{"true", "false"}` narrows to the real host boolean.
 *
 * **A JSON number at an enum position is matched by its lexeme — a deliberate divergence from the
 * pinned Java reference, which refuses one.** [TSON-JSON] §5.2 states the rule over "the arriving
 * JSON value's content", enumerating string, `true`/`false`, and "a number, its lexeme" as the three
 * cases with no exception for numbers; the worked example even shows a `TEXT`-profile member spelled
 * `80` decoding from the number `80`. `AtomForm.ENUM.contentOf` in the Java module (`tson-json`) does
 * not admit `JsonEvent.NumberValue` at all — an omission from the table this port does not carry
 * over, since Part 3's own front matter names Part 3 as the authority ("Part 3 is the authority"
 * over the Java reference wherever the two disagree). Reported upstream as a §5.2 conformance gap in
 * the Java module.
 */
import type { AtomToken } from '../../atom/contract.js';
import { atomParserFor, type ScalarParser } from '../../atom/forType.js';
import { createEnumParser } from '../../atom/enum.js';
import { doesNotFit } from '../../atom/numeric/decimalMath.js';
import { createReferenceParser } from '../../atom/reference.js';
import { diagnosticCodeForAtomError } from '../../core/diagnostic.js';
import { TsonAtomParseError, TsonAtomValidationError } from '../../core/errors.js';
import { DATA_NUMBERS } from '../../base/dataNumbers.js';
import {
  JSON_NUMBER_GRAMMAR,
  numberFormToBigInt,
  numberFormToDecimal,
} from '../../number/index.js';
import { type IdentifierProfile, identifierProfileOf } from '@ltr8/unicode-identifier';
import type { Normalization } from '../../schema/meta/atoms-text.js';
import type { EnumBody } from '../../schema/meta/bodies.js';
import type { Atom, Top } from '../../schema/meta/typedef.js';
import type { SchemaLocation } from '../../core/diagnostic.js';
import type { Task } from '../../io/bytes.js';
import type { LinkedSchema } from '../../link/link.js';
import { selfNames, terminal } from '../../link/aliasChain.js';
import type { JsonReadContext } from '../readContext.js';
import { tokenHygieneRefuses } from './tokenHygiene.js';
import type { JsonEvent } from '../stream.js';
import { jsonBoolean, jsonNull, jsonNumber, jsonString, type JsonValue } from '../tree.js';
import { skipNextValue, skipValue } from './eventSkip.js';
import { nameHygieneRefuses, valueNameRefuses } from './nameHygiene.js';
import { lead as leadOf, leadPresent, readWrapped, TYPE } from './tagMembers.js';
import { PLAIN, refusesScope } from './tags.js';
import type { JsonTypeReader } from './types.js';
import { identityOfHost, type Identified } from './valueIdentity.js';

// ---------------------------------------------------------------------------------------------
// AtomForm -- which JSON kinds reach the parser (§5's table)
// ---------------------------------------------------------------------------------------------

export type AtomForm = 'boolean' | 'number' | 'string' | 'number-or-string' | 'enum';

/** §5's table, read off the resolved body -- a refinement of a family takes its parent's form. */
export function atomFormOf(body: Atom): AtomForm {
  switch (body.kind) {
    case 'enum':
      return 'enum';
    case 'integer_type':
    case 'decimal_type':
      return 'number';
    case 'float_type':
      return 'number-or-string';
    default:
      return 'string';
  }
}

/**
 * The text `event` carries for `form`'s parser, or `undefined` when `event`'s kind is one `form`
 * does not admit — exported for `json/schema/dispatchMember.ts`'s own use: a sealed family's
 * discriminator content is read by exactly this rule, at the base's own declared type ([TSON-JSON]
 * §6.1.5), before the member-dispatch table is even consulted.
 */
export function contentOf(form: AtomForm, event: JsonEvent): string | undefined {
  switch (event.kind) {
    case 'boolean':
      // `boolean` and `enum` both match on content (§5.2), so both admit a JSON boolean's own
      // literal -- see this module's own top note on why `boolean` is not a stricter form.
      return form === 'boolean' || form === 'enum' ? String(event.value) : undefined;
    case 'number':
      // The divergence from the Java reference this module's own top note reports: ENUM admits a
      // number's lexeme too, following [TSON-JSON] §5.2 rather than `AtomForm.ENUM.contentOf`.
      return form === 'number' ||
        form === 'number-or-string' ||
        form === 'enum' ||
        form === 'boolean'
        ? event.literal
        : undefined;
    case 'string':
      // `boolean` admits a string's content too (§5.2: `{"flag": "true"}` and `{"flag": true}`
      // are one value) -- membership against `{true, false}` is `enumReader`'s own `parse`
      // callback, not a kind restriction here.
      return form === 'string' ||
        form === 'number-or-string' ||
        form === 'enum' ||
        form === 'boolean'
        ? event.value
        : undefined;
    default:
      return undefined;
  }
}

/** What `form` admits, for a diagnostic's `expected`. */
function describeForm(form: AtomForm): string {
  switch (form) {
    case 'boolean':
      return 'a JSON boolean (or a string/number spelling one of its members)';
    case 'number':
      return 'a JSON number';
    case 'string':
      return 'a JSON string';
    case 'number-or-string':
      return 'a JSON number, or a string for .inf/-.inf/.nan';
    case 'enum':
      return 'a JSON string, boolean or number naming a member';
  }
}

/** A JSON event, described the way a diagnostic's `actual` names it. */
export function describeEvent(event: JsonEvent): string {
  switch (event.kind) {
    case 'object-start':
      return 'an object';
    case 'array-start':
      return 'an array';
    case 'string':
      return `the string '${event.value}'`;
    case 'number':
      return `the number ${event.literal}`;
    case 'boolean':
      return String(event.value);
    case 'null':
      return 'null';
    default:
      return event.kind;
  }
}

// ---------------------------------------------------------------------------------------------
// The atom-position reader -- host value out (this module's "atoms mode", what `treeAtomReader`
// below wraps and discards for tree mode, matching the Java reference's own split between
// `ValueReaderFactoryRegistry.atoms()` and `.tree()`).
// ---------------------------------------------------------------------------------------------

function tokenOf(text: string, unquoted = false): AtomToken {
  // Every JSON string arrives fully decoded already (`json/lexer.ts`), so this is the "quoted"
  // reading §5.1 asks for, with one exception: a reference's value is the reference grammar's own
  // text, which TSON writes unquoted and JSON, having no unquoted form, writes as a string
  // ([TSON-JSON] §5.6), so a reference position reads its string as an unquoted token. No other
  // atom parser in this package inspects `form` -- see `atom/contract.ts`'s own `TokenForm` for the
  // three-way type this satisfies structurally, without importing it (this module must not reach
  // into `lexer/`, per the `src/json/**` ESLint zone).
  return { text, form: unquoted ? 'unquoted' : 'single-line' };
}

/** A record naming the reader an atom position's slot was built for, and the raw host-value reader beneath any tree wrapping -- for `treeAtomKeyedReader`. */
export interface AtomReader extends JsonTypeReader {
  readonly isAtomReader: true;
}

function reportWrongForm(
  ctx: JsonReadContext,
  displayName: string,
  form: AtomForm,
  event: JsonEvent,
): void {
  ctx.report(
    'TYPE_MISMATCH',
    `'${displayName}' takes ${describeForm(form)}, and this is ${describeEvent(event)}`,
    describeForm(form),
    describeEvent(event),
  );
}

/**
 * `content` (a `number-or-string` position's string-event content) is confined to the
 * special-value or hex-float productions ([TSON-JSON] §5.4: "Decode at an approximate position
 * hands string content to the family's parser, which accepts exactly the special-value forms
 * ... and the hex-float production; any other string content is a resolver error") -- a JSON
 * string carrying a plain decimal float, e.g. `"1.5"`, is not admitted even though the family's
 * own token parser (`atom/numeric/float.ts`) would accept that text unquoted, since this
 * restriction is the JSON encoding's own, not the atom's text-token contract.
 */
function isApproximateStringForm(content: string): boolean {
  const form = DATA_NUMBERS.tryParse(content);
  if (form !== undefined) return form.kind === 'SPECIAL_VALUE';
  return DATA_NUMBERS.isHexFloat(content);
}

/**
 * Reports and consumes `found` for a position that cannot read it: the wrong-kind report
 * `reportMismatch` builds, then the whole value is skipped ({@link skipValue}), so the event
 * stream is exactly where a reader that understood this position would have left it. `found` is
 * never itself the start of a §3.3 annotation object at a position this module wraps with
 * {@link withAnnotationObject} — that recognition runs, and consumes, before this position's own
 * reader ever sees the object at all — so reaching here with an object-typed `found` means one
 * this position's own reader must still refuse on its own terms (a map or a record's own object,
 * for instance, at a position this generic report never wraps).
 */
export function* reportUnreadable(
  ctx: JsonReadContext,
  found: JsonEvent,
  reportMismatch: () => void,
): Task<void> {
  reportMismatch();
  yield* skipValue(ctx, found);
}

/**
 * Wraps `inner` (an atom, array or tuple position's own reader — a shape with no subtype of its
 * own to select into) with §3.3's voluntary recognition: "at any typed position other than a
 * map-typed one, when the object's first member is an annotation member — this is what admits
 * voluntary tags: a redundant `$type` restating the position's own type". §7.2 subsumption at a
 * shape with no subtypes reduces to exactly that — itself, or an alias of itself
 * ({@link selfNames}) — so a `$type` naming anything else is refused the same way a record-family
 * dispatcher refuses one: resolves and is inadmissible (`TYPE_MISMATCH`), or resolves nowhere
 * (`UNKNOWN_TYPE_REF`). Records, choices and every record-family dispatch position read §3.3
 * themselves (`json/schema/record.ts`, `dispatchTag.ts`, `dispatchMember.ts`, `dispatchChoice.ts`)
 * and are never wrapped with this; a map position is never recognized at all (§3.2) and is never
 * wrapped either.
 *
 * A peek, never a consume, when the position holds an ordinary value: `inner` then reads the
 * stream exactly as it would unwrapped, at the cost of one `peek`/{@link lead} this package's
 * contexts already give for free.
 */
export function withAnnotationObject(
  displayName: string,
  entries: ReadonlyMap<string, Top>,
  inner: JsonTypeReader,
): JsonTypeReader {
  const own = selfNames(displayName, entries);
  return {
    *read(ctx: JsonReadContext): Task<unknown> {
      const first = yield* ctx.peek();
      if (first.kind !== 'object-start') return yield* inner.read(ctx);
      const found = yield* leadOf(ctx);
      if (!leadPresent(found)) return yield* inner.read(ctx);
      // §3.3: `$import` stands at the top of the document alone.
      if (yield* refusesScope(ctx, found, displayName, PLAIN)) return undefined;
      if (found.type === undefined) {
        // §9.4's table: "a `$value` in an object not led by `$type`" is a resolver error, not
        // `VALIDATION_ERROR` -- the same divergence `tagMembers.ts`'s top note records. A
        // bare `$value` (`found.wrapper`) with nothing naming a type has nothing for this
        // no-subtype position to validate it as.
        ctx.report(
          'UNKNOWN_TYPE_REF',
          `an annotation object at '${displayName}' needs a leading '$type' before '$value' ` +
            `(§3.3) -- a bare '$value' names nothing to read it as`,
          `'$type' naming '${displayName}'`,
          '(no $type)',
        );
        yield* skipNextValue(ctx);
        return undefined;
      }
      if (!own.has(found.type)) {
        if (!nameHygieneRefuses(ctx.field(TYPE), found.type)) {
          const resolves = entries.has(found.type);
          // Located at the value and not at `/$type` -- matches `dispatchTag.ts`'s own pointer
          // convention (its top note there): [TSON-JSON] §9.4 holds both encodings to one pointer
          // for a rule they share, and TSON text's tag is an annotation with no pointer step of
          // its own (`compiler/subsumption.ts`'s own `guardSubsumption` reports every one of these
          // cases at the value's own position, atom and array/tuple positions included).
          ctx.report(
            resolves ? 'TYPE_MISMATCH' : 'UNKNOWN_TYPE_REF',
            resolves
              ? `'$type' names '${found.type}', which is not '${displayName}' or an alias of ` +
                  `it -- this position has no subtype for §7.2 subsumption to select`
              : `'$type' names '${found.type}', which does not resolve in the governing ` +
                  `schema's namespace (§7.2)`,
            displayName,
            found.type,
          );
        }
        yield* skipNextValue(ctx);
        return undefined;
      }
      return yield* readWrapped(ctx, inner);
    },
  };
}

/** What an atom position's reader needs beyond its body: facts of the closure the schema linked over. */
export interface AtomReaderOptions {
  /**
   * Whether a value at a reference over a constructor is judged a member of it ([TSON-JSON] §5.6,
   * [TSON-SCHEMA] §4.2): `meta.ref<net.uuid_type>` takes `"stock_id"` where the governing schema's
   * closure builds `stock_id` with `uuid_type`, and refuses `"sku"`, a text type, as no member. True
   * wherever the names a document writes resolve in the closure the reference's `members` were
   * listed over -- everywhere but
   * a schema the meta-kernel governs and the bootstrap, whose documents name the types of the
   * schema they describe, which that schema's own link judges (`atom/reference.ts`).
   */
  readonly judgesKindMembers?: boolean;
}

/**
 * The atom-position reader for an ordinary (non-`value_type`, non-`void_type`, non-`enum`) family:
 * §5's table, then `atomParserFor`'s own parser. An identifier family's value is then judged as a
 * name under the family's profile and this read's policy (§8.2); a value the policy refuses is
 * reported apart from §8.1's four categories and yields no value.
 */
export function atomReader(
  displayName: string,
  body: Atom,
  schemaLocation: SchemaLocation,
  options: AtomReaderOptions = {},
): AtomReader {
  const form = atomFormOf(body);
  const parser: ScalarParser | undefined =
    body.kind === 'ref'
      ? createReferenceParser(displayName, body, options.judgesKindMembers ?? false)
      : atomParserFor(displayName, body);
  const profile = body.kind === 'identifier_type' ? identifierProfileOf(body) : undefined;
  return makeAtomReader(
    displayName,
    form,
    schemaLocation,
    (content) => {
      if (parser === undefined) {
        throw new Error(`'${displayName}' is an atom body with no parser -- this is a library bug`);
      }
      return parser.read(tokenOf(content, body.kind === 'ref'));
    },
    profile === undefined
      ? undefined
      : (ctx, value) => typeof value === 'string' && valueNameRefuses(ctx, value, profile),
  );
}

/**
 * The enum-position reader (§5.2): `boolean` reads a real JSON boolean (never the general
 * content-matching form, per this module's own top note); every other enum matches the arriving
 * value's *content* against its member set, and its host value is the natural parse of whichever
 * member matched.
 */
export function enumReader(
  displayName: string,
  body: EnumBody,
  schemaLocation: SchemaLocation,
  labelForm: Normalization = 'NONE',
): AtomReader {
  const members = body.members;
  const memberSet = new Set(members);
  const isBooleanFamily =
    displayName === 'boolean' &&
    members.length === 2 &&
    memberSet.has('true') &&
    memberSet.has('false');
  const form: AtomForm = isBooleanFamily ? 'boolean' : 'enum';
  const parser = createEnumParser(displayName, body, labelForm);
  return makeAtomReader(displayName, form, schemaLocation, (content) =>
    enumValue(parser.read(tokenOf(content)), isBooleanFamily),
  );
}

/** The enum parser's value for this encoding: a real boolean only for the `boolean` family itself. */
function enumValue(value: string | boolean, isBooleanFamily: boolean): string | boolean {
  return typeof value === 'boolean' && !isBooleanFamily ? String(value) : value;
}

/**
 * The form the enum `typeName` (an alias followed to its enum) matches its members in — its label
 * type's `normalization`, as linking recorded it ([TSON-SCHEMA] §5.5, §7.4); `NONE` for any other
 * type.
 */
export function enumFormOf(schema: LinkedSchema, typeName: string): Normalization {
  const entries = schema.entries;
  return schema.enumForms.get(terminal(typeName, (name) => entries.get(name))) ?? 'NONE';
}

/**
 * The bare (context-free) form and parser for `body` under `displayName` — what {@link
 * atomReader}/{@link enumReader} wrap with the read protocol, and what
 * `json/schema/record.ts`'s own `fieldValueOf` needs to resolve a schema-stated `~`/`=` token
 * (§5.2 confines one to an atom- or enum-typed field) into a host value and a spelling, with no
 * `JsonReadContext` in hand at compile time. `identifier_type` is the one case routed here rather than
 * through `atomParserFor` (this module's own top note); `void`/`value` carry no content grammar a stated token
 * could denote at all, so §5.2's own confinement rules them out before this is ever reached.
 */
export interface FieldValueParser {
  readonly form: AtomForm;
  readonly parse: (content: string) => unknown;
  /** The family's profile, present only for an `identifier_type`: a value of it is a name (§8.2). */
  readonly profile?: IdentifierProfile;
  /** `read`'s inverse, present only for the general `atomParserFor` branch — see this function's own use of it below. */
  readonly write?: (value: unknown) => string;
}

export function fieldValueParser(
  displayName: string,
  body: Atom,
  enumForm: Normalization = 'NONE',
  options: { readonly readsReferences?: boolean } = {},
): FieldValueParser {
  if (body.kind === 'ref' && options.readsReferences === true) {
    // A reference is the reference grammar's own text, which JSON writes as a string and a map keys by as a
    // member name ([TSON-JSON] §5.6, §6.4); a JSON read is of data, so what a name reaches is judged (§4.2, §5.12).
    const parser = createReferenceParser(displayName, body, true);
    return {
      form: atomFormOf(body),
      parse: (content: string) => parser.read(tokenOf(content, true)),
    };
  }
  if (body.kind === 'enum') {
    const members = new Set(body.members);
    const isBooleanFamily =
      displayName === 'boolean' &&
      members.size === 2 &&
      members.has('true') &&
      members.has('false');
    const parser = createEnumParser(displayName, body, enumForm);
    return {
      form: isBooleanFamily ? 'boolean' : 'enum',
      parse: (content: string) => enumValue(parser.read(tokenOf(content)), isBooleanFamily),
    };
  }
  const parser = atomParserFor(displayName, body) as
    (ScalarParser & { write(value: unknown): string }) | undefined;
  if (parser === undefined) {
    throw new Error(
      `'${displayName}' carries a schema-stated value but has no parser to read it with -- ` +
        '[TSON-SCHEMA] §5.2 confines a ~/= value to an atom- or enum-typed field',
    );
  }
  return {
    form: atomFormOf(body),
    parse: (content: string) => parser.read(tokenOf(content)),
    write: (value: unknown) => parser.write(value),
    ...(body.kind === 'identifier_type' ? { profile: identifierProfileOf(body) } : {}),
  };
}

function makeAtomReader(
  displayName: string,
  form: AtomForm,
  schemaLocation: SchemaLocation,
  parse: (content: string) => unknown,
  refuses?: (ctx: JsonReadContext, value: unknown) => boolean,
): AtomReader {
  return {
    isAtomReader: true,
    *read(ctx: JsonReadContext): Task<unknown> {
      ctx = ctx.underDeclaration(schemaLocation);
      const event = yield* ctx.next();
      // [TSON-JSON] §9.4: the token policy, when a deployment sets one, reaches string values --
      // checked before this event is asked to satisfy `form` at all, exactly as
      // `nameHygieneRefuses` judges hygiene before drawing the verdict it would otherwise report.
      if (event.kind === 'string' && tokenHygieneRefuses(ctx, event.value)) {
        return undefined;
      }
      const content = contentOf(form, event);
      if (content === undefined) {
        yield* reportUnreadable(ctx, event, () => {
          reportWrongForm(ctx, displayName, form, event);
        });
        return undefined;
      }
      if (
        form === 'number-or-string' &&
        event.kind === 'string' &&
        !isApproximateStringForm(content)
      ) {
        ctx.report(
          'ATOM_FORM_INVALID',
          `'${content}' is a string at an approximate-numeric position, and [TSON-JSON] §5.4 ` +
            'confines string content there to .inf/-.inf/.nan or a hex-float',
          'a special-value (.inf/-.inf/.nan) or hex-float string',
          `'${content}'`,
        );
        return undefined;
      }
      try {
        const value = parse(content);
        // A value the processor declines under its name-hygiene policy (§8.2) has been reported,
        // apart from §8.1's four categories, and is no value of the document.
        return refuses?.(ctx, value) === true ? undefined : value;
      } catch (error) {
        if (error instanceof TsonAtomParseError || error instanceof TsonAtomValidationError) {
          ctx.report(diagnosticCodeForAtomError(error), error.message, error.expected, content);
          return undefined;
        }
        throw error;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// void, value, identifier -- dispatched by constructor (§4.2, §5.7)
// ---------------------------------------------------------------------------------------------

/** §5.7: `void`'s sole value is the void sentinel, and JSON null is its one spelling. */
export function voidReader(
  displayName: string,
  schemaLocation: SchemaLocation,
): JsonTypeReader<JsonValue> {
  return {
    *read(ctx: JsonReadContext): Task<JsonValue | undefined> {
      ctx = ctx.underDeclaration(schemaLocation);
      const event = yield* ctx.next();
      if (event.kind === 'null') return jsonNull();
      yield* reportUnreadable(ctx, event, () => {
        ctx.report(
          'TYPE_MISMATCH',
          `'${displayName}' admits only the void sentinel, spelled null, and this is ${describeEvent(event)}`,
          'null',
          describeEvent(event),
        );
      });
      return undefined;
    },
  };
}

/**
 * §5.7: `value` admits boolean, number, or string, classified by JSON's own grammar -- a number
 * with no fraction or exponent is an integer, one with either a float, and a string's content is
 * uninspected. No base-type-resolution detour: JSON's forms are not overloaded the way unquoted
 * tokens are, so `"null"` is simply the four-character string.
 */
export function valuePositionReader(
  displayName: string,
  schemaLocation: SchemaLocation,
): JsonTypeReader {
  return {
    *read(ctx: JsonReadContext): Task<unknown> {
      ctx = ctx.underDeclaration(schemaLocation);
      const event = yield* ctx.next();
      switch (event.kind) {
        case 'boolean':
          return event.value;
        case 'string':
          return event.value;
        case 'number': {
          // The lexer hands on only what RFC 8259's grammar reads, which is an integer or a float.
          const form = JSON_NUMBER_GRAMMAR.tryParse(event.literal);
          if (form?.kind === 'INTEGER') {
            return numberFormToBigInt(form);
          }
          if (form?.kind === 'FLOAT') {
            try {
              return numberFormToDecimal(form);
            } catch (error) {
              // A float whose scale no decimal of this processor holds: of the form, and refused
              // as a value that does not fit the host value it is read to.
              if (!(error instanceof RangeError)) throw error;
              const refusal = doesNotFit(displayName, event.literal, error);
              ctx.report(
                'ATOM_CONSTRAINT_VIOLATION',
                refusal.message,
                refusal.expected,
                event.literal,
              );
              return undefined;
            }
          }
          throw new Error(
            `'${event.literal}' is a JSON number literal that the number library's JSON grammar ` +
              'does not read -- the JSON lexer and that grammar disagree, which is a library bug',
          );
        }
        default:
          yield* reportUnreadable(ctx, event, () => {
            ctx.report(
              'TYPE_MISMATCH',
              `'${displayName}' admits a boolean, number or string, and this is ${describeEvent(event)}`,
              'a boolean, number or string',
              describeEvent(event),
            );
          });
          return undefined;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Tree mode's wrapping -- the JSON node the document carried, validated but not decoded
// ---------------------------------------------------------------------------------------------

/** `event`'s own node -- the four leaves and null (`json/schema/atoms.ts`'s own port of the Java reference's `Nodes.scalar`). `undefined` for a composite opener. */
export function scalarNodeOf(event: JsonEvent): JsonValue | undefined {
  switch (event.kind) {
    case 'string':
      return jsonString(event.value);
    case 'number':
      return jsonNumber(event.literal);
    case 'boolean':
      return jsonBoolean(event.value);
    case 'null':
      return jsonNull();
    default:
      return undefined;
  }
}

/**
 * Tree mode's atom position (§7.2's "a schema-directed tree read hands back JSON, not TSON"): the
 * family's parser runs -- which is the validation -- and the JSON value comes back unchanged. A
 * refused value yields no node (all-or-nothing).
 */
export function treeAtomReader(delegate: JsonTypeReader): JsonTypeReader<JsonValue> {
  return {
    *read(ctx: JsonReadContext): Task<JsonValue | undefined> {
      const event = yield* ctx.peek();
      const node = scalarNodeOf(event);
      const before = ctx.reported();
      yield* delegate.read(ctx);
      return node === undefined || ctx.reported() > before ? undefined : node;
    },
  };
}

/**
 * Tree mode's atom as a set's element (`json/schema/array.ts`): the node {@link treeAtomReader}
 * would yield, with the parsed value's {@link identityOfHost} identity beside it -- what a set's
 * duplicate check judges on, since two spellings of one value (`1`/`1.0`) are one element.
 */
export function treeAtomKeyedReader(delegate: JsonTypeReader): JsonTypeReader<Identified> {
  return {
    *read(ctx: JsonReadContext): Task<Identified | undefined> {
      const event = yield* ctx.peek();
      const node = scalarNodeOf(event);
      const before = ctx.reported();
      const value = yield* delegate.read(ctx);
      if (node === undefined || ctx.reported() > before) return undefined;
      return { node, identity: identityOfHost(value), value };
    },
  };
}
