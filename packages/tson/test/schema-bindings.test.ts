import { describe, expect, it } from 'vitest';
import type { Infer } from '../src/bind/binding.js';
import { toDataValue } from '../src/bind/encode.js';
import type { DataValue } from '../src/ast/value.js';
import {
  annotationBinding,
  arrayBodyBinding,
  bytesTypeBinding,
  bigintBinding,
  booleanBinding,
  choiceBodyBinding,
  cidr4TypeBinding,
  cidr6TypeBinding,
  complexTypeBinding,
  dateTimeTypeBinding,
  dateTypeBinding,
  decimalBinding,
  decimalTypeBinding,
  durationTypeBinding,
  periodTypeBinding,
  emailTypeBinding,
  enumBodyBinding,
  aliasBinding,
  declaredTypeBinding,
  namespaceBodyBinding,
  refBodyBinding,
  applyBodyBinding,
  dependentBodyBinding,
  externBinding,
  fieldGroupBinding,
  fieldRoleBinding,
  recordExtensionTypeBinding,
  normalizationBinding,
  identifierBaseBinding,
  floatTypeBinding,
  identifierBinding,
  identifierTypeBinding,
  iriTypeBinding,
  integerSizeBinding,
  integerTypeBinding,
  ipv4TypeBinding,
  ipv6TypeBinding,
  macTypeBinding,
  mapBodyBinding,
  metaBindings,
  offsetDateTimeBinding,
  offsetTimeBinding,
  rationalBinding,
  rationalTypeBinding,
  recordBodyBinding,
  recordFieldBinding,
  typeExprBinding,
  typeInlineBinding,
  regexTypeBinding,
  sourcePositionBinding,
  textBinding,
  textTypeBinding,
  tokenBinding,
  topBinding,
  headed,
  tupleBodyBinding,
  tupleElementBinding,
  typeChainBinding,
  typeRefBinding,
  typeRefAnnotatedBinding,
  paramBinding,
  voidTypeBinding,
  uriTypeBinding,
  uuidTypeBinding,
  valueBinding,
} from '../src/schema/bindings.js';
import type { Decimal, DeclaredType, Rational, VoidType } from '../src/schema/meta/algebra.js';
import type {
  Annotation,
  Alias,
  ApplyBody,
  DependentBody,
  Extern,
  Param,
  Token,
  Top,
  TypeChain,
  TypeExpr,
  TypeInline,
  TypeRef,
} from '../src/schema/meta/typedef.js';
import type {
  ArrayBody,
  ChoiceBody,
  EnumBody,
  FieldGroup,
  FieldRole,
  RecordExtensionType,
  MapBody,
  NamespaceBody,
  RecordBody,
  RecordField,
  RefBody,
  TupleBody,
  TupleElement,
} from '../src/schema/meta/bodies.js';
import type { BytesType } from '../src/schema/meta/atoms-bytes.js';
import type {
  EmailType,
  IdentifierBase,
  IdentifierType,
  IriType,
  Normalization,
  RegexType,
  TextType,
  UriType,
  UuidType,
} from '../src/schema/meta/atoms-text.js';
import type {
  ComplexType,
  DecimalType,
  FloatType,
  IntegerSize,
  IntegerType,
  RationalType,
} from '../src/schema/meta/atoms-numeric.js';
import type {
  DateTimeType,
  DateType,
  DurationType,
  OffsetDateTime,
  OffsetTime,
  PeriodType,
} from '../src/schema/meta/atoms-temporal.js';
import type {
  Cidr4Type,
  Cidr6Type,
  Ipv4Type,
  Ipv6Type,
  MacType,
} from '../src/schema/meta/atoms-network.js';
import type { SourcePosition } from '../src/schema/meta/position.js';
import type {
  IdentifierBase as UnicodeIdentifierBase,
  IdentifierProfileDeclaration,
} from '../src/unicode/identifier-profile.js';
import type { Normalization as UnicodeNormalization } from '../src/unicode/normalization.js';
import type { PlainDateTime, PlainTime } from '../src/value/types.js';

/**
 * `schema/bindings.ts` -- Work package 12. These tests exist to satisfy the brief's own explicit
 * obligation ("Check Infer<> on each: the static type a binding infers must equal the hand-written
 * type in schema/meta/. If it does not, the binding is wrong, not the type.") plus runtime coverage
 * of the parts a static check alone cannot see: bridge round-trips, the `Top`/`TypeArgument`
 * variant dispatch, the `TypeRef`<->`TypeArgument` `lazy()` cycle, and `exactOptionalPropertyTypes`
 * compliance in every hand-written `construct()`.
 */

// -------------------------------------------------------------------------------------------
// Infer<> == the hand-written schema/meta type, for every exported binding (compile-time only).
// -------------------------------------------------------------------------------------------

type AssertExact<A, B> = [A] extends [B]
  ? [B] extends [A]
    ? true
    : ['expected', B, 'got', A]
  : ['expected', B, 'got', A];
/** `const _check: AssertExact<Infer<typeof binding>, HandWrittenType> = true;` fails to compile -- with a message naming both sides -- whenever the two disagree. */

const _check1: AssertExact<Infer<typeof declaredTypeBinding>, DeclaredType> = true;
const _check1a: AssertExact<Infer<typeof aliasBinding>, Alias> = true;
const _check1b: AssertExact<Infer<typeof voidTypeBinding>, VoidType> = true;
const _check1c: AssertExact<Infer<typeof paramBinding>, Param> = true;
const _check1d: AssertExact<Infer<typeof identifierTypeBinding>, IdentifierType> = true;
const _check1e: AssertExact<Infer<typeof iriTypeBinding>, IriType> = true;
const _check2: AssertExact<Infer<typeof rationalBinding>, Rational> = true;
const _check3: AssertExact<Infer<typeof decimalBinding>, Decimal> = true;
const _check4: AssertExact<Infer<typeof tokenBinding>, Token> = true;
const _check5: AssertExact<Infer<typeof valueBinding>, unknown> = true;
const _check6: AssertExact<Infer<typeof identifierBinding>, string> = true;
const _check7: AssertExact<Infer<typeof textBinding>, string> = true;
const _check8: AssertExact<Infer<typeof booleanBinding>, boolean> = true;
const _check9: AssertExact<Infer<typeof bigintBinding>, bigint> = true;
const _check12: AssertExact<Infer<typeof fieldRoleBinding>, FieldRole> = true;
const _check12b: AssertExact<Infer<typeof recordExtensionTypeBinding>, RecordExtensionType> = true;
const _check12c: AssertExact<Infer<typeof normalizationBinding>, Normalization> = true;
const _check13: AssertExact<Infer<typeof identifierBaseBinding>, IdentifierBase> = true;
const _check14: AssertExact<Infer<typeof sourcePositionBinding>, SourcePosition> = true;
const _check15: AssertExact<Infer<typeof annotationBinding>, Annotation> = true;
const _check19: AssertExact<Infer<typeof typeExprBinding>, TypeExpr> = true;
const _check19b: AssertExact<Infer<typeof typeInlineBinding>, TypeInline> = true;
const _check20: AssertExact<Infer<typeof namespaceBodyBinding>, NamespaceBody> = true;
const _check20b: AssertExact<Infer<typeof refBodyBinding>, RefBody> = true;
const _check20c: AssertExact<Infer<typeof applyBodyBinding>, ApplyBody> = true;
const _check20d: AssertExact<Infer<typeof dependentBodyBinding>, DependentBody> = true;
const _check20e: AssertExact<Infer<typeof externBinding>, Extern> = true;
const _check22: AssertExact<Infer<typeof integerSizeBinding>, IntegerSize> = true;
const _check23: AssertExact<Infer<typeof recordFieldBinding>, RecordField> = true;
const _check24: AssertExact<Infer<typeof fieldGroupBinding>, FieldGroup> = true;
const _check25: AssertExact<Infer<typeof tupleElementBinding>, TupleElement> = true;
const _check26: AssertExact<Infer<typeof recordBodyBinding>, RecordBody> = true;
const _check27: AssertExact<Infer<typeof arrayBodyBinding>, ArrayBody> = true;
const _check28: AssertExact<Infer<typeof mapBodyBinding>, MapBody> = true;
const _check29: AssertExact<Infer<typeof tupleBodyBinding>, TupleBody> = true;
const _check30: AssertExact<Infer<typeof choiceBodyBinding>, ChoiceBody> = true;
const _check31: AssertExact<Infer<typeof enumBodyBinding>, EnumBody> = true;
const _check32: AssertExact<Infer<typeof integerTypeBinding>, IntegerType> = true;
const _check33: AssertExact<Infer<typeof floatTypeBinding>, FloatType> = true;
const _check34: AssertExact<Infer<typeof decimalTypeBinding>, DecimalType> = true;
const _check35: AssertExact<Infer<typeof rationalTypeBinding>, RationalType> = true;
const _check36: AssertExact<Infer<typeof complexTypeBinding>, ComplexType> = true;
const _check37: AssertExact<Infer<typeof textTypeBinding>, TextType> = true;
const _check38: AssertExact<Infer<typeof bytesTypeBinding>, BytesType> = true;
const _check39: AssertExact<Infer<typeof regexTypeBinding>, RegexType> = true;
const _check40: AssertExact<Infer<typeof uriTypeBinding>, UriType> = true;
const _check41: AssertExact<Infer<typeof emailTypeBinding>, EmailType> = true;
const _check42: AssertExact<Infer<typeof uuidTypeBinding>, UuidType> = true;
const _check43: AssertExact<Infer<typeof dateTypeBinding>, DateType> = true;
const _check44: AssertExact<Infer<typeof offsetTimeBinding>, OffsetTime> = true;
const _check45: AssertExact<Infer<typeof offsetDateTimeBinding>, OffsetDateTime> = true;
const _check46: AssertExact<Infer<typeof dateTimeTypeBinding>, DateTimeType> = true;
const _check47: AssertExact<Infer<typeof durationTypeBinding>, DurationType> = true;
const _check47b: AssertExact<Infer<typeof periodTypeBinding>, PeriodType> = true;
const _check48: AssertExact<Infer<typeof ipv4TypeBinding>, Ipv4Type> = true;
const _check49: AssertExact<Infer<typeof ipv6TypeBinding>, Ipv6Type> = true;
const _check50: AssertExact<Infer<typeof cidr4TypeBinding>, Cidr4Type> = true;
const _check51: AssertExact<Infer<typeof cidr6TypeBinding>, Cidr6Type> = true;
const _check52: AssertExact<Infer<typeof macTypeBinding>, MacType> = true;
const _check53: AssertExact<Infer<typeof topBinding>, Top> = true;
const _check54: AssertExact<Infer<typeof typeChainBinding>, TypeChain> = true;
const _check55: AssertExact<Infer<typeof typeRefBinding>, TypeRef> = true;
const _check56: AssertExact<Infer<typeof typeRefAnnotatedBinding>, TypeRef> = true;

// -------------------------------------------------------------------------------------------
// schema/meta's stand-ins == the unicode/ declarations they stand in for (compile-time only).
// -------------------------------------------------------------------------------------------
//
// `schema/meta` may not import `unicode/`, and `unicode/` imports nothing outside itself, so each
// declares `Normalization` and `IdentifierBase` for itself. Values cross from the model to
// `unicode/` with no conversion, which holds only while every form the model names is one
// `unicode/` knows, and the bases are the same union: a member the model adds alone stops these
// lines compiling. `unicode/` knows two forms more, NFD and NFKD, which no schema facet names. The third line is the structural match `identifierProfileOf`'s
// callers rely on when they hand it a resolved `identifier_type` body.

const _standIn1: Normalization extends UnicodeNormalization ? true : never = true;
const _standIn2: AssertExact<IdentifierBase, UnicodeIdentifierBase> = true;
const _standIn3: IdentifierType extends IdentifierProfileDeclaration ? true : never = true;

// -------------------------------------------------------------------------------------------
// Runtime coverage
// -------------------------------------------------------------------------------------------

describe('bridge leaves round-trip host <-> wire ([TSON-SCHEMA] §5.6, §9)', () => {
  it('decimalBinding: scale is the negated exponent (BigDecimal vs. unscaled*10^exponent)', () => {
    if (decimalBinding.kind !== 'bridge') throw new Error('expected a bridge');
    const decimal: Decimal = { unscaledValue: 12345n, scale: 2 };
    const wire = decimalBinding.toWire(decimal);
    expect(wire).toEqual({ unscaled: 12345n, exponent: -2 });
    expect(decimalBinding.fromWire(wire)).toEqual(decimal);
  });

  it('offsetTimeBinding: offsetSeconds <-> totalMinutes*60', () => {
    if (offsetTimeBinding.kind !== 'bridge') throw new Error('expected a bridge');
    const offsetTime: OffsetTime = {
      time: { hour: 10, minute: 30, second: 0, nanosecond: 0 },
      offsetSeconds: 3600,
    };
    const wire = offsetTimeBinding.toWire(offsetTime) as PlainTime;
    expect(wire.offset.totalMinutes).toBe(60);
    expect(offsetTimeBinding.fromWire(wire)).toEqual(offsetTime);
  });

  it('offsetDateTimeBinding: date passes through, time+offset reshape the same way', () => {
    if (offsetDateTimeBinding.kind !== 'bridge') throw new Error('expected a bridge');
    const offsetDateTime: OffsetDateTime = {
      date: { year: 2026, month: 8, day: 27 },
      time: { hour: 12, minute: 0, second: 0, nanosecond: 0 },
      offsetSeconds: -18000,
    };
    const wire = offsetDateTimeBinding.toWire(offsetDateTime) as PlainDateTime;
    expect(wire.date).toEqual(offsetDateTime.date);
    expect(wire.time.offset.totalMinutes).toBe(-300);
    expect(offsetDateTimeBinding.fromWire(wire)).toEqual(offsetDateTime);
  });

  it('tokenBinding: form casing round-trips (UNQUOTED <-> unquoted, etc.)', () => {
    if (tokenBinding.kind !== 'bridge') throw new Error('expected a bridge');
    const token: Token = { text: 'hello world', form: 'MULTI_LINE_QUOTED' };
    const wire = tokenBinding.toWire(token);
    expect(wire).toEqual({ text: 'hello world', form: 'multi-line' });
    expect(tokenBinding.fromWire(wire)).toEqual(token);
  });

  it('identifierBinding: a plain string round-trips through the raw lexeme, unquoted', () => {
    if (identifierBinding.kind !== 'bridge') throw new Error('expected a bridge');
    expect(identifierBinding.toWire('int32')).toEqual({ text: 'int32', form: 'unquoted' });
    expect(identifierBinding.fromWire({ text: 'int32', form: 'unquoted' })).toBe('int32');
  });

  it('sourcePositionBinding: "line:column:offset" per SourcePositionStringBridge.java', () => {
    if (sourcePositionBinding.kind !== 'bridge') throw new Error('expected a bridge');
    const position: SourcePosition = { line: 12, column: 3, offset: 481 };
    expect(sourcePositionBinding.toWire(position)).toBe('12:3:481');
    expect(sourcePositionBinding.fromWire('12:3:481')).toEqual(position);
  });
});

describe("topBinding -- the polymorphic binding of an entry's value ([TSON-SCHEMA] §4.1, §8.1)", () => {
  it('every member is keyed by the constructor name the resolved wire actually writes', () => {
    const names = topBinding.members.map((m) => m.wireName).sort();
    // A constructor is named by its path (§4.1): the kernel's machinery is nested under its map.
    expect(names).toContain('meta.record');
    expect(names).toContain('numeric.integer_type');
    expect(names).toContain('meta.alias');
  });

  it('an incomplete entry is no member: a completion of `meta.set_type` or `enum` is the plain construction (§5.5, §8.1)', () => {
    const names = topBinding.members.map((m) => m.wireName);
    expect(names).not.toContain('meta.set_type');
    expect(names).not.toContain('enum');
    expect(names).toContain('meta.array');
    expect(names).toContain('meta.enum_type');
  });

  // The head of a written value is the constructor its entry's facts name (§8.1), never a guess
  // from the body's shape.
  const writtenBody = (head: string | undefined, body: Top): DataValue =>
    toDataValue(topBinding, headed(body, head));
  const headOf = (source: string | undefined, body: Top): string | undefined =>
    writtenBody(source, body).typeRef;

  it('an unordered unique array is written !meta.array, whatever completed it (§5.5, §8.1)', () => {
    const element: TypeRef = { name: 'text', annotations: [] };
    const set: ArrayBody = {
      kind: 'array',
      elementType: element,
      voidable: false,
      ordered: false,
      uniqueItems: true,
    };
    expect(headOf('meta.array', set)).toBe('meta.array');
    expect(headOf(undefined, set)).toBe('meta.array');
  });

  it('an array body writes the facets it states beside their defaults (§8.1)', () => {
    const element: TypeRef = { name: 'text', annotations: [] };
    const set: ArrayBody = {
      kind: 'array',
      elementType: element,
      voidable: false,
      ordered: false,
      uniqueItems: true,
    };
    const fieldNames = (source: string): string[] => {
      const core = writtenBody(source, set).coreValue;
      return core.kind === 'record' ? core.fields.map((f) => f.name) : [];
    };
    expect(fieldNames('meta.array')).toEqual(
      expect.arrayContaining(['element_type', 'ordered', 'unique_items']),
    );
  });

  it('void_type is a member of its own, with no value type nor unit beside it (§4.2)', () => {
    const names = topBinding.members.map((m) => m.wireName);
    expect(names).toContain('meta.void_type');
    expect(names).not.toContain('value_type');
    expect(names).not.toContain('unit');
    expect(topBinding.memberFor({ kind: 'void_type' })?.wireName).toBe('meta.void_type');
  });

  it('the declared_type, namespace, ref, apply, dependent and extern constructors are members of their own (§4.1, §4.2, §5.2, §5.10, §5.13, §7.8)', () => {
    const names = topBinding.members.map((m) => m.wireName);
    for (const name of [
      'meta.declared_type',
      'meta.namespace',
      'meta.ref',
      'meta.apply',
      'meta.dependent',
      'meta.extern',
    ]) {
      expect(names).toContain(name);
    }
    expect(names).not.toContain('meta.reference_type');
    expect(names).not.toContain('meta.record_template');
    expect(topBinding.memberFor({ kind: 'declared_type' })?.wireName).toBe('meta.declared_type');
    expect(topBinding.memberFor({ kind: 'dependent', on: 'kind' })?.wireName).toBe(
      'meta.dependent',
    );
  });

  it('an enum is written under meta.enum_type whatever its name type, `enum` being incomplete (§5.5, §8.1)', () => {
    expect(topBinding.members.some((m) => m.wireName === 'text_enum')).toBe(false);
    const body = (nameType: string): EnumBody => ({ kind: 'enum', nameType, members: ['a'] });
    expect(headOf('meta.enum_type', body('meta.identifier'))).toBe('meta.enum_type');
    expect(headOf('meta.enum_type', body('text'))).toBe('meta.enum_type');
    expect(headOf('meta.enum_type', body('kebab'))).toBe('meta.enum_type');
    // No source: the base constructor.
    expect(headOf(undefined, body('meta.identifier'))).toBe('meta.enum_type');
  });

  it('is sealed, matching every other variant in this module', () => {
    expect(topBinding.sealed).toBe(true);
  });
});

describe('the reference atoms ([TSON-SCHEMA] §4.2, [TSON-DATA] §7.4)', () => {
  it('typeRefBinding is a leaf of its own wire type, read by the data grammar: a reference is a name (§4.2)', () => {
    expect(typeRefBinding.kind).toBe('atom');
    if (typeRefBinding.kind !== 'atom') throw new Error('atom');
    expect(typeRefBinding.wireType).toBe('type_ref');
  });

  it('typeExprBinding is untagged: a name and a type written in place are told apart by class (§4.2, §5.4)', () => {
    expect(typeExprBinding.kind).toBe('variant');
    expect(typeExprBinding.untagged).toBe(true);
  });
});

describe("typeRefAnnotatedBinding -- a type_ref value's own wire annotations ([TSON-SCHEMA] §3.1)", () => {
  it('every type slot binds through typeExprBinding, and every slot holding a name alone through typeRefAnnotatedBinding (§4.2)', () => {
    // A type slot holds a name or a type written in place.
    expect(recordFieldBinding.fields[0]?.binding).toBe(typeExprBinding);
    expect(tupleElementBinding.fields[0]?.binding).toBe(typeExprBinding);
    // A type body's first slot is `type`'s `chain` (§4.1); its type slots follow it.
    expect(arrayBodyBinding.fields[1]?.binding).toBe(typeExprBinding);
    // `meta.map.key_type` holds a name alone.
    expect(mapBodyBinding.fields[1]?.binding).toBe(typeRefAnnotatedBinding);
    expect(mapBodyBinding.fields[2]?.binding).toBe(typeExprBinding);
  });

  it('construct() attaches the wire annotations onto TypeRef.annotations, on top of the bare name typeRefBinding builds', () => {
    const inner: TypeRef = { name: 'user_id', annotations: [] };
    const built = typeRefAnnotatedBinding.construct(inner, {
      values: [
        {
          name: 'since',
          value: {
            annotations: [],
            coreValue: { kind: 'token', text: '0.35.0', form: 'unquoted' },
          },
        },
      ],
    });
    expect(built).toEqual({
      name: 'user_id',
      annotations: [{ name: 'since', value: '0.35.0' }],
    });
  });

  it('construct() carries a valueless annotation with no "value" key (exactOptionalPropertyTypes)', () => {
    const built = typeRefAnnotatedBinding.construct(
      { name: 'x', annotations: [] },
      {
        values: [{ name: 'synthetic' }],
      },
    );
    expect(built.annotations).toEqual([{ name: 'synthetic' }]);
    const [firstAnnotation] = built.annotations;
    expect(firstAnnotation === undefined ? undefined : 'value' in firstAnnotation).toBe(false);
  });

  it('unwrap()/annotationsOf() round-trip a TypeRef carrying its own annotation back to wire shape', () => {
    const typeRef: TypeRef = {
      name: 'text',
      annotations: [{ name: 'since', value: '0.35.0' }],
    };
    expect(typeRefAnnotatedBinding.unwrap(typeRef)).toBe(typeRef);
    expect(typeRefAnnotatedBinding.annotationsOf(typeRef)).toEqual({
      values: [
        {
          name: 'since',
          value: {
            annotations: [],
            coreValue: { kind: 'token', text: '0.35.0', form: 'unquoted' },
          },
        },
      ],
    });
  });
});

describe('construct() round-trips the wire-name mapping ([TSON-SCHEMA] §8.1)', () => {
  it('recordFieldBinding wire names match RecordField.java field-for-field: no name, the field map keys it (§5.2)', () => {
    expect(recordFieldBinding.fields.map((f) => f.wireName)).toEqual([
      'type',
      'optional',
      'voidable',
      'role',
      'value',
      'annotations',
    ]);
  });

  it('recordFieldBinding.construct omits an absent optional "value" rather than writing undefined (exactOptionalPropertyTypes)', () => {
    const type: TypeRef = { name: 'text', annotations: [] };
    const withoutValue = recordFieldBinding.construct([type, false, false, 'FREE', undefined, []]);
    expect('value' in withoutValue).toBe(false);
    const withValue = recordFieldBinding.construct([
      type,
      true,
      false,
      'DEFAULT',
      { text: '3', form: 'UNQUOTED' },
      [],
    ]);
    expect(withValue.value).toEqual({ text: '3', form: 'UNQUOTED' });
  });

  it('arrayBodyBinding wire names carry the Java @Field renames (element_type, unique_items, min_items, max_items)', () => {
    expect(arrayBodyBinding.fields.map((f) => f.wireName)).toEqual([
      'chain',
      'element_type',
      'voidable',
      'ordered',
      'unique_items',
      'min_items',
      'max_items',
    ]);
  });

  it('fieldGroupBinding holds options, optional_members and optional; construct omits an absent optional_members (§5.11, §8.1)', () => {
    expect(fieldGroupBinding.fields.map((f) => f.wireName)).toEqual([
      'members',
      'optional_members',
      'optional',
    ]);
    const plain = fieldGroupBinding.construct([[['a'], ['b']], undefined, false]);
    expect(plain).toEqual({ members: [['a'], ['b']], optional: false });
    expect('optionalMembers' in plain).toBe(false);
    expect(fieldGroupBinding.construct([[['a', 'b']], ['a', 'b'], false])).toEqual({
      members: [['a', 'b']],
      optionalMembers: ['a', 'b'],
      optional: false,
    });
  });

  it("paramBinding records a parameter's name and, where written, its bound (§5.10, §8.1)", () => {
    expect(paramBinding.fields.map((f) => f.wireName)).toEqual(['name', 'bound']);
    const built = paramBinding.construct(['T', undefined]);
    expect(built).toEqual({ name: 'T' });
    expect('bound' in built).toBe(false);
    const bound: TypeRef = { name: 'text', annotations: [] };
    expect(paramBinding.construct(['T', bound]).bound).toBe(bound);
  });

  it('the text families carry normalization, and uri_type/iri_type carry schemes and the two permissions (§5.5, §5.7)', () => {
    expect(textTypeBinding.fields.map((f) => f.wireName)).toContain('normalization');
    expect(regexTypeBinding.fields.map((f) => f.wireName)).toContain('normalization');
    expect(emailTypeBinding.fields.map((f) => f.wireName)).toContain('normalization');
    for (const binding of [uriTypeBinding, iriTypeBinding]) {
      expect(binding.fields.map((f) => f.wireName)).toEqual([
        'chain',
        'spec',
        'min_length',
        'max_length',
        'length',
        'pattern',
        'members',
        'schemes',
        'allow_relative',
        'allow_fragment',
        'normalization',
      ]);
    }
    expect(
      iriTypeBinding.construct([
        undefined,
        'https://www.rfc-editor.org/rfc/rfc3987',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        ['https'],
        false,
        true,
        'NONE',
      ]),
    ).toEqual({
      kind: 'iri_type',
      spec: 'https://www.rfc-editor.org/rfc/rfc3987',
      schemes: ['https'],
      allowRelative: false,
      allowFragment: true,
      normalization: 'NONE',
    });
  });

  it('identifierTypeBinding names the six profile facets the kernel declares, `continue` among them (§7.7)', () => {
    expect(identifierTypeBinding.fields.map((f) => f.wireName)).toEqual([
      'chain',
      'spec',
      'min_length',
      'max_length',
      'length',
      'pattern',
      'members',
      'normalization',
      'start',
      'continue',
      'start_add',
      'continue_add',
      'medial',
      'exclude',
    ]);
  });

  it('tupleElementBinding, arrayBodyBinding and mapBodyBinding carry `voidable` (§5.3)', () => {
    expect(tupleElementBinding.fields.map((f) => f.wireName)).toEqual(['element_type', 'voidable']);
    expect(mapBodyBinding.fields.map((f) => f.wireName)).toEqual([
      'chain',
      'key_type',
      'value_type',
      'voidable',
      'ordered',
      'min_items',
      'max_items',
    ]);
  });

  it('an enum body always writes its name type: no constructor that builds one pins it (§8.1)', () => {
    const nameTypeWritten = (head: string, nameType: string): boolean => {
      const written = toDataValue(
        topBinding,
        headed({ kind: 'enum', nameType, members: ['a'] }, head),
      ).coreValue;
      if (written.kind !== 'record') throw new Error('expected a record');
      return written.fields.some((f) => f.name === 'name_type');
    };
    expect(nameTypeWritten('meta.enum_type', 'meta.identifier')).toBe(true);
    expect(nameTypeWritten('meta.enum_type', 'kebab')).toBe(true);
  });

  it('integerTypeBinding.construct synthesises kind and omits every absent bound', () => {
    const built = integerTypeBinding.construct([
      undefined,
      undefined,
      1n,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(built).toEqual({ kind: 'integer_type', min: 1n });
  });

  it("every type body's binding states `type`'s one field, `chain`, first, and omits it when empty (§4.1)", () => {
    expect(voidTypeBinding.fields.map((f) => f.wireName)).toEqual(['chain']);
    expect(integerTypeBinding.fields[0]?.wireName).toBe('chain');
    expect(voidTypeBinding.construct([undefined])).toEqual({ kind: 'void_type' });
    const chain: TypeChain = {
      parents: [],
      supertypes: ['meta.atom', 'meta.top'],
      subtypes: [],
    };
    expect(voidTypeBinding.construct([chain])).toEqual({ kind: 'void_type', chain });
  });

  it('no member binding carries a position: where an entry sat is a fact beside its value (§8.1)', () => {
    for (const member of topBinding.members) {
      const binding = member.binding;
      if (binding.kind !== 'record') continue;
      expect(binding.byWireName.has('position')).toBe(false);
    }
  });
});

describe('metaBindings -- the constructor-name lookup table ([TSON-SCHEMA] §8.1)', () => {
  it('resolves every Top-variant wire name to the same binding topBinding itself uses', () => {
    for (const member of topBinding.members) {
      expect(metaBindings.get(member.wireName)).toBe(member.binding);
    }
  });

  it('resolves "meta.type_chain" to typeChainBinding, and holds no "type_definition" (an entry is its value, §8.1)', () => {
    expect(metaBindings.get('meta.type_chain')).toBe(typeChainBinding);
    expect(metaBindings.get('type_definition')).toBeUndefined();
  });

  it('returns undefined for a name outside the kernel/meta/core vocabulary', () => {
    expect(metaBindings.get('not_a_real_type')).toBeUndefined();
  });
});
