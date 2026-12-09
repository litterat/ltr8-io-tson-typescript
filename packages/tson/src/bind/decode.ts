/**
 * `fromDataValue`/`fromCoreValue` -- the read direction `encode.ts`'s own top comment says does
 * not exist yet: a bound host value in reverse, turning the structural AST (`ast/`) back into
 * whatever host type a {@link Binding} describes, without ever routing through a schema-compiled
 * reader or the event stream. This is what lets a data-value be bound back into a `schema/meta`
 * value through a `Binding` -- the read half of `PORT-PLAN.md`'s "a `Binding` is bidirectional by
 * construction" -- for exactly the position `encode.ts` already occupies on the write side:
 * `compiler/`'s own `import/no-restricted-paths` zone still forbids it from reaching this module,
 * so a caller that needs both (`schema/`, which carries no such restriction) is the one place they
 * meet.
 *
 * **Depends on `ast/` and `bind/` only** -- no `atom/`, no lexer, no compiler, mirroring
 * `encode.ts`'s own boundary exactly and for the same reason: an atom leaf's wire text needs
 * interpreting to the precision `atom/`'s own parsers give (int128 overflow, RFC 3339 date
 * validity, ...), and that is exactly the responsibility this module must not reach for.
 * {@link AtomDecoder} is the seam a caller who *does* have `atom/`/`base/` in scope plugs in; the
 * built-in default is intentionally the minimal thing this layer can do on its own -- see
 * {@link defaultAtomDecoder}. {@link RecordFieldsProvider} is the equivalent seam for a
 * `record`-shaped position -- see its own doc.
 *
 * **This is not the suspendable reader stack.** `reader/` (`ReadContext`/`TypeReader`) pulls
 * `TsonEvent`s one at a time off a possibly-incomplete `EventSource` and is `Task`-shaped for
 * exactly that reason (`reader/contracts.ts`'s own top comment). This module instead consumes an
 * already-fully-parsed {@link DataValue}/{@link CoreValue} -- the Tier 3 AST `compiler/dataParser.ts`
 * and `compiler/schemaParser.ts` already produce whole, in memory, before either module returns --
 * so there is nothing left to starve on and no `Task` to return. The two are complementary, not
 * competing: a schema *source* document's own constructor-application bodies (`!enum [true false]`,
 * read back into a `schema.meta` `Top` by `schema/metaReader.ts`) are exactly this shape, where a
 * schema-*governed* reader building a compiled reader stack over live application data is the
 * suspendable one.
 */
import type {
  ArrayValue,
  CoreValue,
  DataValue,
  MapEntry,
  RecordField,
  TokenValue,
} from '../ast/value.js';
import { TsonReadError } from '../core/errors.js';
import { nfc } from '@ltr8/unicode-identifier';
import type { Diagnostic, DiagnosticCode } from '../core/diagnostic.js';
import type { Annotations } from '../annotations/index.js';
import type { AtomBinding, Binding, BindingRef, RecordBinding, VariantMember } from './binding.js';

/**
 * Converts a wire {@link TokenValue} at an {@link AtomBinding} leaf to its host value. Consulted
 * by both {@link fromDataValue} and {@link fromCoreValue} for every atom position they reach; a
 * caller that owns `atom/`'s real per-type parsers (or, for the closed meta-kernel vocabulary,
 * `base/`'s base-type resolution) passes one that delegates to them, getting exact conformance
 * (overflow checks, RFC-grade validation) at every atom leaf without this module ever importing
 * either.
 */
export type AtomDecoder = (binding: AtomBinding<unknown>, wire: TokenValue) => unknown;

/**
 * The default {@link AtomDecoder}, used when a caller supplies none: the token's own text,
 * unconverted. Correct only for a `Binding<string>` atom leaf reading its wire text as-is; every
 * other host type (a `boolean`, a `bigint`, a structured temporal/network/decimal value) needs a
 * real {@link AtomDecoder} from a caller that has `atom/`/`base/` in scope, exactly as
 * `encode.ts`'s `defaultAtomEncoder` is correct only for its own narrow default case.
 */
function defaultAtomDecoder(_binding: AtomBinding<unknown>, wire: TokenValue): unknown {
  return wire.text;
}

/**
 * What a caller who knows `binding`'s own *schema* field facts (§5.2's `record_field`, §5.3's
 * `field_group`) offers a `record`-shaped decode -- deliberately opaque to this module, which
 * knows only `RecordBinding` shapes and nothing of `RecordField`/`FieldGroup` (see this file's own
 * top comment on the `ast/`+`bind/`-only boundary). `schema/metaReader.ts` is the one caller
 * today: `type_ref`'s own `name` is required with no default, so it names `positionalField`;
 * `field_group.optional` defaults to `false` when the wire omits it, so `defaultFor('optional')`
 * hands back that default re-spelled as a `DataValue`.
 */
export interface RecordFieldPolicy {
  /** The wire name of the one field a non-record value fills positionally (§5.6), or `undefined` if none/ambiguous for this binding. */
  readonly positionalField?: string;
  /** A default/fixed value for `wireName` when the wire record omits it, or `undefined` when there is none. */
  defaultFor(wireName: string): DataValue | undefined;
}

/**
 * Looks up a {@link RecordFieldPolicy} for one `record`-kind {@link RecordBinding}, keyed by the
 * binding's own identity -- every position bound through the *same* `RecordBinding` object (e.g.
 * every `type_ref`-typed field in `schema/bindings.ts`, all sharing one `typeRefBinding`) shares
 * one policy, since it is a fact about the *type*, not the position. Passed through every
 * recursive {@link fromDataValue}/{@link fromCoreValue} call unchanged, so a nested `record`
 * position -- a field's own field, an array element, a map entry -- gets the same policy lookup a
 * top-level one does. `undefined` (no provider at all, or the provider returning `undefined` for
 * this particular binding) falls back to {@link fromCoreValue}'s own self-contained heuristic --
 * see its own doc.
 */
export interface RecordFieldsProvider {
  (binding: RecordBinding<unknown>): RecordFieldPolicy | undefined;
  /**
   * The names a {@link VariantBinding} position tries after a value's own `!type-ref` names no member, in order: the
   * constructors a composed constructor that adds no field binds as (§5.8). A tag naming no member and no such
   * parent is still refused. The member read is the parent's, and the value keeps the tag it was written under.
   */
  readonly memberNamesFor?: (typeRef: string) => readonly string[];
  /**
   * The {@link RecordFieldPolicy} of the constructor a value was tagged with, for the parent's member read under a
   * composed constructor's tag: its pins and defaults are the composed constructor's, not the parent's (§5.8).
   */
  readonly policyOfTag?: (typeRef: string) => RecordFieldPolicy | undefined;
}

/** Resolves a {@link BindingRef} past any number of {@link LazyBinding} hops -- identical to `encode.ts`'s own private helper. */
function resolveRef<T>(ref: BindingRef<T>): Exclude<Binding<T>, { readonly kind: 'lazy' }> {
  let current: Binding<T> = ref;
  while (current.kind === 'lazy') current = current.get();
  return current;
}

/** Builds a minimal {@link Diagnostic} for a {@link TsonReadError} this module raises -- no path/position tracking here (see this file's own top comment: there is no `ReadContext` at this layer), just enough for a caller to classify and report the failure. */
function readError(code: DiagnosticCode, message: string): TsonReadError {
  const diagnostic: Diagnostic = { code, message };
  return new TsonReadError(diagnostic);
}

/** `value`'s own fields as a plain list, treating `{}` as the empty record `§2.8` resolves it to at a record-typed position. */
function recordFieldsOf(value: CoreValue): readonly RecordField[] | undefined {
  if (value.kind === 'empty-brace') return [];
  if (value.kind === 'record') return value.fields;
  return undefined;
}

/** `value`'s own entries as a plain list, treating `{}` as the empty map `§2.8` resolves it to at a map-typed position. */
function mapEntriesOf(value: CoreValue): readonly MapEntry[] {
  if (value.kind === 'empty-brace') return [];
  if (value.kind === 'map') return value.entries;
  throw readError('TYPE_MISMATCH', `expected a map (or '{}'), found a ${value.kind}`);
}

/**
 * A map's keys are distinct ([TSON-DATA] §2.6): a key written twice is a resolver error at the
 * repeat, before any key type is consulted -- which is how one field name written twice in an
 * explicit `!record { fields: { x => …  x => … } }` is refused, `record.fields` being a map keyed by
 * the name (§5.2). Compared by the textual identity §2.6 makes every processor's minimum: a token
 * key's decoded text, NFC-normalised. A key that is no token is left to its key type's equality.
 */
function refuseRepeatedKey(entries: readonly MapEntry[]): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    const key = entry.key.coreValue;
    if (key.kind !== 'token') continue;
    const text = nfc(key.text);
    if (seen.has(text)) {
      throw readError(
        'DUPLICATE_MAP_KEY',
        `duplicate map key '${key.text}' -- a map states each key at most once (§2.6)`,
      );
    }
    seen.add(text);
  }
}

function tokenOf(value: CoreValue, wireType: string): TokenValue {
  if (value.kind !== 'token') {
    throw readError(
      'TYPE_MISMATCH',
      `expected a token for atom '${wireType}', found a ${value.kind}`,
    );
  }
  return value;
}

/**
 * §5.6's positional form with no {@link RecordFieldPolicy} to consult: the one field, if any,
 * that is both bind-required and not itself collection-shaped ({@link ArrayBinding}/
 * {@link MapBinding} already default to empty when absent, so they are never the field a bare
 * value must fill); when every field is collection-shaped (a record with exactly one field, all
 * of it a list -- `enum_body.members`), that sole field is the fallback. Correct for the closed
 * meta-kernel vocabulary this module was built against (`type_ref.name`, `binary_type.encoding`,
 * `enum_body.members`) without consulting a single `record_field`; ambiguous elsewhere, in which
 * case this returns `undefined` and positional form is refused.
 */
export function inferPositionalField<
  F extends {
    readonly wireName: string;
    readonly required: boolean;
    readonly unbound?: boolean;
    readonly binding: BindingRef<unknown>;
  },
>(fields: readonly F[]): F | undefined {
  // Two exclusions, and both are load-bearing. An `unbound` slot never receives wire data at all,
  // so it can never be the field a bare value fills. A collection-shaped field already defaults to
  // empty when absent ("absent and empty list are the same"), so a bare value is never meant for
  // one either.
  //
  // This is exported and shared rather than reimplemented: `reader/bind.ts` had its own copy that
  // kept the unbound exclusion and dropped the collection one, so the same Binding read through
  // the two paths could infer two different fields.
  const bindable = fields.filter((f) => f.unbound !== true);
  const candidates = bindable.filter((f) => {
    if (!f.required) return false;
    const kind = resolveRef(f.binding).kind;
    return kind !== 'array' && kind !== 'map';
  });
  if (candidates.length === 1) return candidates[0];
  // A record whose every field is collection-shaped (`enum_body.members`) falls back to its sole
  // field.
  if (bindable.length === 1) return bindable[0];
  return undefined;
}

/**
 * Converts a {@link DataValue} back to a bound host value -- the read counterpart of
 * `encode.ts`'s {@link toDataValue}. Interprets the value's own framing (`§3.1`'s annotations,
 * `§3.2`'s `!type-ref`) wherever a {@link Binding} gives that framing meaning: an
 * {@link AnnotatedBinding} position reads its wire annotations back into the host box;
 * a {@link VariantBinding} position dispatches on `value.typeRef` to pick its member, the wire's
 * own answer to "which member is this" (`binding.ts`'s own doc: "a wire value's own `!type-ref`
 * ... already says which member is present"). Every other binding kind ignores this position's
 * own framing -- it is not theirs to interpret -- and reads only `value.coreValue`.
 *
 * `fieldsFor` is passed through unchanged to every recursive call -- see
 * {@link RecordFieldsProvider}'s own doc.
 */
export function fromDataValue<T>(
  binding: BindingRef<T>,
  value: DataValue,
  decodeAtom: AtomDecoder = defaultAtomDecoder,
  fieldsFor?: RecordFieldsProvider,
): T {
  const resolved = resolveRef(binding);
  if (resolved.kind === 'annotated') {
    const inner = fromDataValue(resolved.value, value, decodeAtom, fieldsFor);
    const annotations: Annotations = { values: value.annotations };
    return resolved.construct(inner, annotations);
  }
  if (resolved.kind === 'variant') {
    // `TYPE_MISMATCH` throughout, not `UNKNOWN_TYPE_REF`: `resolved.members` is this decode's
    // whole view of the world (`reader/bind.ts`'s own `readVariant` has the same dispatch and the
    // same reasoning -- no schema namespace in view to ask whether an unadmitted `typeRef`
    // resolves to some other entry), so every unadmitted name is reported the same way regardless
    // of whether it happens to resolve somewhere this decode cannot see.
    if (value.typeRef === undefined && resolved.untagged === true) {
      const byClass = memberByClass(resolved.members, value.coreValue);
      if (byClass !== undefined) {
        return fromDataValue(byClass.binding, value, decodeAtom, fieldsFor) as T;
      }
    }
    if (value.typeRef === undefined) {
      // A variant whose members are a field group's options (`type_argument`'s `name` | `value`,
      // §5.11) is told apart by which field the record writes, not by a `!type-ref`.
      const byField = memberByWrittenField(resolved.members, value.coreValue);
      if (byField !== undefined) {
        return fromDataValue(byField.binding, value, decodeAtom, fieldsFor) as T;
      }
      throw readError(
        'TYPE_MISMATCH',
        `a '${resolved.members.map((m) => m.wireName).join('/')}' value needs its own !type-ref to say which member it is`,
      );
    }
    const member =
      resolved.members.find((m) => m.wireName === value.typeRef) ??
      memberNamedBy(resolved.members, fieldsFor?.memberNamesFor?.(value.typeRef));
    if (member === undefined) {
      throw readError('TYPE_MISMATCH', `'!${value.typeRef}' names no member of this variant`);
    }
    const decoded = fromDataValue(
      member.binding,
      value,
      decodeAtom,
      member.wireName === value.typeRef
        ? fieldsFor
        : taggedPolicy(fieldsFor, member, value.typeRef),
    );
    return (
      resolved.fromMember === undefined ? decoded : resolved.fromMember(decoded, value.typeRef)
    ) as T;
  }
  if (resolved.kind === 'bridge') {
    return resolved.fromWire(fromDataValue(resolved.wire, value, decodeAtom, fieldsFor));
  }
  return fromCoreValue(resolved, value.coreValue, decodeAtom, fieldsFor);
}

/**
 * `fieldsFor` with the policy of `member`'s binding replaced by the one the written tag `typeRef` carries, where the
 * provider offers one: a member reached through a composed constructor is read under that constructor's own pins and
 * defaults.
 */
function taggedPolicy(
  fieldsFor: RecordFieldsProvider | undefined,
  member: VariantMember,
  typeRef: string,
): RecordFieldsProvider | undefined {
  if (fieldsFor?.policyOfTag === undefined) return fieldsFor;
  const own = resolveRef(member.binding);
  const scoped = (binding: RecordBinding<unknown>): RecordFieldPolicy | undefined =>
    binding === own ? (fieldsFor.policyOfTag?.(typeRef) ?? fieldsFor(binding)) : fieldsFor(binding);
  return Object.assign(scoped, {
    ...(fieldsFor.memberNamesFor === undefined ? {} : { memberNamesFor: fieldsFor.memberNamesFor }),
    policyOfTag: fieldsFor.policyOfTag,
  });
}

/** The first of `names` that names a member of `members`, or `undefined`. */
function memberNamedBy(
  members: readonly VariantMember[],
  names: readonly string[] | undefined,
): VariantMember | undefined {
  for (const name of names ?? []) {
    const found = members.find((m) => m.wireName === name);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * The one variant member whose binding reads `value`'s class -- a token an atom member, a braced record a record
 * member -- or `undefined` when none or several do: the dispatch of a choice disjoint by class (§5.4).
 */
function memberByClass(
  members: readonly VariantMember[],
  value: CoreValue,
): VariantMember | undefined {
  const wanted =
    value.kind === 'token'
      ? 'atom'
      : value.kind === 'record' || value.kind === 'empty-brace'
        ? 'record'
        : undefined;
  if (wanted === undefined) return undefined;
  const matching = members.filter((member) => {
    let binding = resolveRef(member.binding);
    while (binding.kind === 'annotated') binding = resolveRef(binding.value);
    return binding.kind === wanted;
  });
  return matching.length === 1 ? matching[0] : undefined;
}

/**
 * The one variant member whose record shape owns a field `value` writes, or `undefined` when none
 * or several do — the dispatch a field group's options need, since each option is a record naming
 * its own field and carries no `!type-ref` (§5.11).
 */
function memberByWrittenField(
  members: readonly VariantMember[],
  value: CoreValue,
): VariantMember | undefined {
  if (value.kind !== 'record') return undefined;
  const matching = members.filter((member) => {
    const binding = resolveRef(member.binding);
    return (
      binding.kind === 'record' &&
      value.fields.some((written) => binding.byWireName.has(written.name))
    );
  });
  return matching.length === 1 ? matching[0] : undefined;
}

/**
 * Converts a bare {@link CoreValue} back to a bound host value -- the read counterpart of
 * `encode.ts`'s {@link toCoreValue}. No framing to interpret at this position (`§2.3`'s
 * `core-value`, not `data-value`): a {@link VariantBinding} or {@link AnnotatedBinding} passed
 * here has nowhere to read its own discriminant/annotations from, which is an authoring error in
 * the caller -- use {@link fromDataValue} for any position where that framing might matter, which
 * is every position but a caller already holding a bare `CoreValue` with nothing above it.
 *
 * **A `record`-shaped position with no wire record framing at all** (a bare token, array, ...)
 * takes §5.6's positional form: `fieldsFor?.(resolved).positionalField` when a
 * {@link RecordFieldsProvider} names one, else {@link inferPositionalField}'s own self-contained
 * fallback.
 *
 * **A bind-required field absent from the wire record** tries, in order: `fieldsFor`'s own
 * {@link RecordFieldPolicy.defaultFor} (a field's `DEFAULT` or `FIXED` value); the
 * empty collection, when the field's own binding resolves to {@link ArrayBinding}/
 * {@link MapBinding} (`CLAUDE.md`'s "absent and empty are the same list"); otherwise a
 * {@link TsonReadError} -- a scalar/atom field genuinely has nothing left to default to.
 */
export function fromCoreValue<T>(
  binding: BindingRef<T>,
  value: CoreValue,
  decodeAtom: AtomDecoder = defaultAtomDecoder,
  fieldsFor?: RecordFieldsProvider,
): T {
  const resolved = resolveRef(binding);
  switch (resolved.kind) {
    case 'atom':
      return decodeAtom(resolved, tokenOf(value, resolved.wireType)) as T;

    case 'record': {
      const policy = fieldsFor?.(resolved);
      let fields = recordFieldsOf(value);
      if (fields === undefined) {
        const positionalField =
          policy?.positionalField ?? inferPositionalField(resolved.fields)?.wireName;
        if (positionalField === undefined) {
          throw readError(
            'TYPE_MISMATCH',
            `expected a record (or '{}'), found a ${value.kind}, and no single-REQUIRED-field ` +
              'positional form (§5.6) applies here',
          );
        }
        fields = [{ name: positionalField, value: { annotations: [], coreValue: value } }];
      }
      const byName = new Map(fields.map((f) => [f.name, f] as const));
      const slots: unknown[] = new Array(resolved.fields.length);
      for (const field of fields) {
        const slot = resolved.byWireName.get(field.name);
        if (slot === undefined) {
          throw readError('UNRECOGNIZED_FIELD', `'${field.name}' is not a field of this record`);
        }
        slots[slot.index] = fromDataValue(slot.binding, field.value, decodeAtom, fieldsFor);
      }
      for (const slot of resolved.fields) {
        if (slot.unbound || byName.has(slot.wireName)) continue;
        // A field the schema gives a `DEFAULT` or `FIXED` value yields it when omitted (§5.2), whether the host
        // slot is required or optional: a constructor pinning an optional facet (`max_length?: = 4`) states it.
        const fallback = policy?.defaultFor(slot.wireName);
        if (fallback !== undefined) {
          slots[slot.index] = fromDataValue(slot.binding, fallback, decodeAtom, fieldsFor);
          continue;
        }
        if (!slot.required) continue; // OPTIONAL: leave the slot undefined
        const slotBinding = resolveRef(slot.binding);
        if (slotBinding.kind === 'array' || slotBinding.kind === 'map') {
          slots[slot.index] = slotBinding.construct([]);
        } else {
          throw readError('FIELD_REQUIRED', `missing required field '${slot.wireName}'`);
        }
      }
      return resolved.construct(slots);
    }

    case 'tuple': {
      if (value.kind !== 'array') {
        throw readError('TYPE_MISMATCH', `expected an array for a tuple, found a ${value.kind}`);
      }
      if (value.elements.length !== resolved.elements.length) {
        throw readError(
          'WRONG_ARITY',
          `expected ${String(resolved.elements.length)} elements, found ${String(value.elements.length)}`,
        );
      }
      const elements = value.elements;
      const values = resolved.elements.map((slot, i) => {
        const element = elements.at(i);
        if (element === undefined) {
          throw readError('WRONG_ARITY', `no element at index ${String(i)}`);
        }
        return fromDataValue(slot.binding, element, decodeAtom, fieldsFor);
      });
      return resolved.construct(values);
    }

    case 'array': {
      // `_` reads as the empty list, the same rule a collection-shaped *field* already follows
      // ("absent and empty list are the same"). It reaches this position wherever a collection is
      // the declared type of something optional that is not a field -- a map's value, say, which
      // is exactly how [TSON-SCHEMA] §7.8 spells "every type this schema declares"
      // (`schemas: { uri => _ }`).
      const elements: ArrayValue['elements'] | undefined =
        value.kind === 'empty-brace' || value.kind === 'void'
          ? []
          : value.kind === 'array'
            ? value.elements
            : undefined;
      if (elements === undefined) {
        throw readError('TYPE_MISMATCH', `expected an array (or '{}'), found a ${value.kind}`);
      }
      const values = elements.map((el) =>
        fromDataValue(resolved.element, el, decodeAtom, fieldsFor),
      );
      return resolved.construct(values);
    }

    case 'map': {
      refuseRepeatedKey(mapEntriesOf(value));
      const entries = mapEntriesOf(value).map(
        (e) =>
          [
            fromDataValue(resolved.key, e.key, decodeAtom, fieldsFor),
            fromDataValue(resolved.value, e.value, decodeAtom, fieldsFor),
          ] as const,
      );
      return resolved.construct(entries);
    }

    case 'variant':
      throw readError(
        'TYPE_MISMATCH',
        'a variant position needs its own !type-ref to dispatch on -- read it via fromDataValue, not fromCoreValue',
      );

    case 'bridge':
      return resolved.fromWire(fromCoreValue(resolved.wire, value, decodeAtom, fieldsFor));

    case 'annotated':
      throw readError(
        'TYPE_MISMATCH',
        'an annotated position needs its own wire annotations -- read it via fromDataValue, not fromCoreValue',
      );
  }
}
