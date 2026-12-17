/**
 * `definitionResolver.ts`'s own §5.5/§5.7 questions about an atom body: does a refinement
 * *tighten* its source rather than loosen it ({@link checkAtomNarrows}, consulted by
 * `checkNarrows`), and does a body's own constraint fields *contradict* each other
 * ({@link checkAtomCoherence}, consulted by `checkCoherent`)?
 *
 * A direct port of the reference implementation's per-family `Atom#constraintsCheck`/
 * `#coherenceCheck` overrides (`tson-schema/.../meta/*Type.java`) — each family there is a
 * `record` overriding two `default` interface methods; `schema/meta`'s own port deliberately
 * drops both (`typedef.ts`'s own doc: "this package ports only the *shape* of each family...
 * never the narrowing/coherence rules... those are resolver logic for a later work package"),
 * so they land here instead, as one dispatch per question rather than twenty small overrides —
 * idiomatic for a closed union switched on `kind`, where Java needed one class per case to hang
 * an override off of.
 *
 * Both functions are total over `Atom`'s own members: a family with no orderable facet and no
 * selector at all (`Unit`, `UuidType`, `MacType`) returns no violations for both questions, and
 * `ComplexType` (a pure selector, `component`) returns no *coherence* violations — a single
 * field has nothing else to contradict — but does narrow, along `component`'s own partial order
 * (§5.7). The four network families (`Ipv4Type`, `Ipv6Type`, `Cidr4Type`, `Cidr6Type`) all narrow
 * their shared `within`/`excluding` pair the same way ({@link networkNarrows}) — `cidr4_type`/
 * `cidr6_type` add their own prefix-bound narrowing on top — and all four carry a *coherence*
 * obligation: §5.5's `within`/`excluding` pair, plus a network family's own prefix bounds, MUST
 * between them admit a value ({@link networkCoherence}).
 */
import type { Atom, Top } from '../schema/meta/typedef.js';
import {
  describeSize,
  sizeAdmits,
  sizeIsAbove,
  sizeIsBelow,
  sizeWithin,
  type ComplexComponent,
  type ComplexType,
  type DecimalType,
  type FloatFormat,
  type FloatType,
  type IntegerType,
  type RationalType,
} from '../schema/meta/atoms-numeric.js';
import type { BytesType } from '../schema/meta/atoms-bytes.js';
import type {
  DateTimeType,
  DateType,
  DurationType,
  PeriodType,
  TimeType,
} from '../schema/meta/atoms-temporal.js';
import type {
  Cidr4Type,
  Cidr6Type,
  HostnameType,
  Ipv4Type,
  Ipv6Type,
  MediaTypeType,
} from '../schema/meta/atoms-network.js';
import type { EnumBody, RefBody } from '../schema/meta/bodies.js';
import type { Decimal, Rational } from '../schema/meta/algebra.js';
import type {
  EmailType,
  IdentifierType,
  IriType,
  Normalization,
  UriType,
  UuidType,
} from '../schema/meta/atoms-text.js';
import { parseNetwork, whyNoValue } from '../atom/network/cidrParsing.js';
import { createUriParser } from '../atom/network/uri.js';
import { createEmailParser } from '../atom/network/email.js';
import {
  admitsLower,
  admitsUpper,
  type Bound,
  bound,
  checkAtLeast,
  checkAtMost,
  checkLower,
  checkMemberSubset,
  checkOnlyWithdraws,
  checkSettableOnce,
  checkSubset,
  checkSuperset,
  checkUpper,
  describeBound,
  renderBoundValue,
} from './atomNarrowing.js';
import {
  asciiCasefold,
  identifierProfileOf,
  identifierViolation,
  nfc,
  normalize,
  profileIncoherence,
} from '@ltr8/unicode-identifier';
import { identifierMessage } from '../core/identifierMessage.js';
import { isMediaTypeName } from '@ltr8/http';
import type { CidrNetwork } from '@ltr8/internet';
import {
  IRegexConstraintError,
  IRegexLimitError,
  parseRegex,
  PATTERN_MAX_LENGTH,
} from '../pattern/index.js';
import { libraryLimitRefusal } from '../core/limits.js';

/**
 * TRIAL: a pattern the library declines for a bound of its own -- its length ceiling, or one of
 * its three limits -- is §8.1's refused outcome, never a finding that the schema is invalid.
 */
function refusedPattern(error: unknown, facet: string): void {
  if (error instanceof IRegexLimitError) {
    throw libraryLimitRefusal('iregex', error.limit, error.bound, facet);
  }
  if (error instanceof IRegexConstraintError) {
    throw libraryLimitRefusal('iregex', error.constraint, error.bound ?? PATTERN_MAX_LENGTH, facet);
  }
}
import {
  checkNonNegative,
  checkOrdered,
  checkPositiveStep,
  checkRange,
  checkWithin,
} from './atomCoherence.js';
import {
  compareBigint,
  compareCalendarDate,
  compareDecimal,
  compareOffsetDateTime,
  compareOffsetTime,
  compareRational,
} from './atomComparators.js';
import { decimalFractionDigits, decimalOf, decimalPrecision } from '../atom/numeric/decimalMath.js';
import { codePointLength } from '@ltr8/unicode-units';

// ── integer_type ─────────────────────────────────────────────────────────────────────────────

function integerStatedLower(t: IntegerType): Bound<bigint> | undefined {
  return bound(t.min, t.exclusiveMin, 'min', 'exclusive_min');
}

function integerStatedUpper(t: IntegerType): Bound<bigint> | undefined {
  return bound(t.max, t.exclusiveMax, 'max', 'exclusive_max');
}

/**
 * A stated bound is compared against the source's stated bound and, apart from it, against the range the
 * source's width fixes; the refinement's own width is compared with the source's by {@link sizeWithin}.
 * Intersecting first would make every widening vacuous, so each facet is judged on its own against what
 * the source already guarantees (§5.7). A width's range is never materialised: every comparison against
 * one is the bit-length test of {@link sizeAdmits}, exact for any `bits`.
 */
function integerNarrows(source: IntegerType, refined: IntegerType): string[] {
  const out: string[] = [];
  const lower = integerStatedLower(refined);
  const upper = integerStatedUpper(refined);
  let before = out.length;
  checkLower(out, integerStatedLower(source), lower, compareBigint);
  if (
    out.length === before &&
    lower !== undefined &&
    source.size !== undefined &&
    sizeIsBelow(source.size, lower.value)
  ) {
    out.push(`${describeBound(lower)} is below the source's own ${describeSize(source.size)} size`);
  }
  before = out.length;
  checkUpper(out, integerStatedUpper(source), upper, compareBigint);
  if (
    out.length === before &&
    upper !== undefined &&
    source.size !== undefined &&
    sizeIsAbove(source.size, upper.value)
  ) {
    out.push(`${describeBound(upper)} is above the source's own ${describeSize(source.size)} size`);
  }
  if (
    source.size !== undefined &&
    refined.size !== undefined &&
    !sizeWithin(refined.size, source.size)
  ) {
    out.push(
      `size ${describeSize(refined.size)} is wider than the source's own ${describeSize(source.size)}`,
    );
  }
  if (
    source.multipleOf !== undefined &&
    refined.multipleOf !== undefined &&
    refined.multipleOf % source.multipleOf !== 0n
  ) {
    out.push(
      `multiple_of ${String(refined.multipleOf)} is not itself a multiple of the source's own ${String(source.multipleOf)}`,
    );
  }
  checkMemberSubset(out, 'members', source.members, refined.members, (a, b) => a === b);
  return out;
}

function integerSignum(v: bigint): number {
  return v > 0n ? 1 : v < 0n ? -1 : 0;
}

/**
 * §7.4's coherence rule over `integer_type.members`, in the three parts the set's own type states.
 *
 * `members` is typed `integer_member_set => !set_type { element_type: integer }`, and the kernel's
 * `@doc` on it says what that buys: "uniqueness comes from `set`'s own contract, non-emptiness
 * from `min_items` (an empty member set is a body admitting no value at all), and member identity
 * is [TSON-DATA] §4.3's, so `80` and `0x50` are one member and a duplicate rather than two." So:
 *
 * 1. **Non-empty**, inherited from `set_type`'s `min_items ~ 1` — an empty set is §7.4's "a body's
 *    facets MUST between them admit a value" failing outright, the same shape `enumCoherence`
 *    already refuses for `!enum []`.
 * 2. **Unique by VALUE**, not by spelling: the members arrive already `value`-read under the
 *    constrained atom (§5.2), which is the whole reason that reading exists, so `[80 0x50]` is one
 *    member written twice and `[1 1]` likewise.
 * 3. **Each member satisfies the body's other facets** — the bounds and the step, folding an
 *    implied `size` range in exactly as {@link integerCoherence}'s own range check does.
 */
function integerMemberCoherence(t: IntegerType): string[] {
  const out: string[] = [];
  if (t.members === undefined) return out;
  if (t.members.length === 0) {
    return ["'members' is empty, so the body admits no value -- a member set states at least one"];
  }
  const seen = new Set<bigint>();
  for (const member of t.members) {
    if (seen.has(member)) {
      out.push(
        `members states ${renderBoundValue(member)} more than once -- members are compared by value, ` +
          'so two spellings of one number are one member',
      );
    }
    seen.add(member);
  }
  const lower = integerStatedLower(t);
  const upper = integerStatedUpper(t);
  for (const member of t.members) {
    if (t.size !== undefined && t.size.bits > 0n && !sizeAdmits(t.size, member)) {
      out.push(`member ${String(member)} is outside the ${describeSize(t.size)} size`);
    } else if (
      !admitsLower(lower, member, compareBigint) ||
      !admitsUpper(upper, member, compareBigint)
    ) {
      out.push(
        `members includes ${renderBoundValue(member)}, which the body's own bounds do not admit`,
      );
    } else if (t.multipleOf !== undefined && member % t.multipleOf !== 0n) {
      out.push(
        `members includes ${renderBoundValue(member)}, not itself a multiple of ${String(t.multipleOf)}`,
      );
    }
  }
  return out;
}

/**
 * Judged on the *effective* range (folding `size` in), unlike {@link integerNarrows}'s
 * source-vs-refined comparison: there is no second body to compare against here, and an implied
 * bound constrains as firmly as a written one — `{ size: { bits: 8 signed: false } min: 300 }` is
 * caught by the same comparison that catches `min: 10 max: 3`.
 */
function integerCoherence(t: IntegerType): string[] {
  const out: string[] = [];
  const lower = integerStatedLower(t);
  const upper = integerStatedUpper(t);
  checkRange(out, lower, upper, compareBigint);
  checkPositiveStep(out, 'multiple_of', t.multipleOf, integerSignum);
  if (t.size !== undefined) {
    const width = t.size;
    if (width.bits <= 0n) {
      out.push(`size.bits ${String(width.bits)} is not a width above zero`);
    } else {
      // An exclusive end excludes the width's own end too: `exclusive_min: 255` leaves nothing of uint8.
      if (
        lower !== undefined &&
        sizeIsAbove(width, lower.inclusive ? lower.value : lower.value + 1n)
      ) {
        out.push(`${describeBound(lower)} is above the ${describeSize(width)} size's ceiling`);
      }
      if (
        upper !== undefined &&
        sizeIsBelow(width, upper.inclusive ? upper.value : upper.value - 1n)
      ) {
        out.push(`${describeBound(upper)} is below the ${describeSize(width)} size's floor`);
      }
    }
  }
  out.push(...integerMemberCoherence(t));
  return out;
}

// ── float_type ───────────────────────────────────────────────────────────────────────────────

/**
 * `float_type.format`'s own narrowing relation (§5.5, §5.7, §9): two chains, ranked separately by
 * width -- the binary radix (`BINARY16 ⊂ BINARY32 ⊂ BINARY64 ⊂ BINARY128 ⊂ BINARY256`) and the
 * decimal radix (`DECIMAL32 ⊂ DECIMAL64 ⊂ DECIMAL128`) -- since a narrower format's every value is
 * exactly representable in a wider one *of the same radix*, and the two radices are incomparable:
 * decimal32's grid (base 10) shares no containment either way with any binary format's (base 2).
 * Mirrors {@link EXACT_COMPONENT_RANK}/{@link APPROXIMATE_COMPONENT_RANK}'s own two-chain shape:
 * a refinement may move to a lower rank in the *same* chain only.
 *
 * Keyed by `string`, not {@link FloatFormat} -- `ieee_format` (`spec/m/meta.tn`) declares all
 * eight members this table lists, but `FloatFormat` itself names only the two a built-in
 * annotation (`float32`/`float64`) produces (that type's own doc), so a refinement naming one of
 * the other six reaches this function as a value outside its own declared TypeScript type. Both
 * tables are `Partial`, and a member absent from both -- unreachable today, since this table is
 * total over `ieee_format`'s own members, but a future ninth member would land here -- fails
 * rather than silently narrowing, the same fail-closed reading {@link complexNarrows} gives an
 * unrecognised {@link ComplexComponent}.
 */
const BINARY_FORMAT_RANK: Readonly<Partial<Record<string, number>>> = {
  BINARY16: 0,
  BINARY32: 1,
  BINARY64: 2,
  BINARY128: 3,
  BINARY256: 4,
};
const DECIMAL_FORMAT_RANK: Readonly<Partial<Record<string, number>>> = {
  DECIMAL32: 0,
  DECIMAL64: 1,
  DECIMAL128: 2,
};

function floatFormatNarrows(source: FloatFormat, refined: FloatFormat): boolean {
  if (source === refined) return true;
  const sourceRank = BINARY_FORMAT_RANK[source] ?? DECIMAL_FORMAT_RANK[source];
  const refinedRank = BINARY_FORMAT_RANK[refined] ?? DECIMAL_FORMAT_RANK[refined];
  const sameRadix = source in BINARY_FORMAT_RANK === refined in BINARY_FORMAT_RANK;
  return (
    sameRadix && sourceRank !== undefined && refinedRank !== undefined && refinedRank <= sourceRank
  );
}

function floatNarrows(source: FloatType, refined: FloatType): string[] {
  const out: string[] = [];
  if (!floatFormatNarrows(source.format, refined.format)) {
    out.push(
      `format ${refined.format} does not narrow the source's own ${source.format} -- a refinement may only ` +
        'move to a narrower width within the same radix (§5.7)',
    );
  }
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareDecimal,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareDecimal,
  );
  checkOnlyWithdraws(out, 'allow_nan', source.allowNan, refined.allowNan);
  checkOnlyWithdraws(out, 'allow_infinity', source.allowInfinity, refined.allowInfinity);
  checkOnlyWithdraws(out, 'allow_subnormal', source.allowSubnormal, refined.allowSubnormal);
  checkOnlyWithdraws(
    out,
    'allow_negative_zero',
    source.allowNegativeZero,
    refined.allowNegativeZero,
  );
  return out;
}

function floatCoherence(t: FloatType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareDecimal,
  );
  return out;
}

// ── decimal_type ─────────────────────────────────────────────────────────────────────────────

/** `x` is an exact multiple of `y` (both `Decimal`s) — scale both to a common exponent and divide as integers, which preserves the "multiple of" relation exactly. */
function decimalIsMultiple(x: Decimal, y: Decimal): boolean {
  const scale = Math.max(x.scale, y.scale);
  const xv = x.unscaledValue * 10n ** BigInt(scale - x.scale);
  const yv = y.unscaledValue * 10n ** BigInt(scale - y.scale);
  return yv !== 0n && xv % yv === 0n;
}

function decimalSignum(d: Decimal): number {
  return d.unscaledValue > 0n ? 1 : d.unscaledValue < 0n ? -1 : 0;
}

function decimalNarrows(source: DecimalType, refined: DecimalType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareDecimal,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareDecimal,
  );
  checkAtMost(out, 'total_digits', source.totalDigits, refined.totalDigits, compareBigint);
  checkAtMost(out, 'fraction_digits', source.fractionDigits, refined.fractionDigits, compareBigint);
  if (
    source.multipleOf !== undefined &&
    refined.multipleOf !== undefined &&
    decimalSignum(source.multipleOf) !== 0 &&
    !decimalIsMultiple(refined.multipleOf, source.multipleOf)
  ) {
    out.push(
      `multiple_of ${String(refined.multipleOf.unscaledValue)}e${String(-refined.multipleOf.scale)} is not itself a multiple of the source's own ${String(source.multipleOf.unscaledValue)}e${String(-source.multipleOf.scale)}`,
    );
  }
  checkMemberSubset(
    out,
    'members',
    source.members,
    refined.members,
    (a, b) => compareDecimal(a, b) === 0,
  );
  return out;
}

/**
 * {@link integerMemberCoherence}'s twin, over the same three parts: non-empty, unique by value, and
 * every member satisfying the body's own bounds, step and digit-count facets.
 *
 * Uniqueness is where the two differ in mechanism and not in rule. §5.5 makes the exact numeric
 * tiers values with no scale — "`1`, `1.0` and `1.00` are one value" — so `[1 1.0]` is a duplicate,
 * and the check has to compare through {@link compareDecimal} rather than through a host `Set`,
 * which would key on the scale the spelling happened to carry.
 */
function decimalMemberCoherence(t: DecimalType): string[] {
  const out: string[] = [];
  if (t.members === undefined) return out;
  if (t.members.length === 0) {
    return ["'members' is empty, so the body admits no value -- a member set states at least one"];
  }
  t.members.forEach((member, index) => {
    if (t.members?.slice(0, index).some((earlier) => compareDecimal(earlier, member) === 0)) {
      out.push(
        `members states ${renderBoundValue(member)} more than once -- members are compared by value, ` +
          'so 1 and 1.0 are one member (§5.5)',
      );
    }
  });
  const lower = bound(t.min, t.exclusiveMin, 'min', 'exclusive_min');
  const upper = bound(t.max, t.exclusiveMax, 'max', 'exclusive_max');
  for (const member of t.members) {
    if (
      !admitsLower(lower, member, compareDecimal) ||
      !admitsUpper(upper, member, compareDecimal)
    ) {
      out.push(
        `members includes ${renderBoundValue(member)}, which the body's own bounds do not admit`,
      );
      continue;
    }
    if (
      t.multipleOf !== undefined &&
      decimalSignum(t.multipleOf) !== 0 &&
      !decimalIsMultiple(member, t.multipleOf)
    ) {
      out.push(
        `members includes ${renderBoundValue(member)}, not itself a multiple of the body's own multiple_of`,
      );
      continue;
    }
    const asExact = decimalOf(member);
    if (t.totalDigits !== undefined && BigInt(decimalPrecision(asExact.unscaled)) > t.totalDigits) {
      out.push(
        `members includes ${renderBoundValue(member)}, with more than the body's own total_digits`,
      );
    }
    if (
      t.fractionDigits !== undefined &&
      BigInt(decimalFractionDigits(asExact)) > t.fractionDigits
    ) {
      out.push(
        `members includes ${renderBoundValue(member)}, with more than the body's own fraction_digits`,
      );
    }
  }
  return out;
}

function decimalCoherence(t: DecimalType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareDecimal,
  );
  checkPositiveStep(out, 'multiple_of', t.multipleOf, decimalSignum);
  checkNonNegative(out, 'total_digits', t.totalDigits);
  checkNonNegative(out, 'fraction_digits', t.fractionDigits);
  checkOrdered(
    out,
    'fraction_digits',
    t.fractionDigits,
    'total_digits',
    t.totalDigits,
    compareBigint,
  );
  out.push(...decimalMemberCoherence(t));
  return out;
}

// ── rational_type ────────────────────────────────────────────────────────────────────────────

/** Whether `step` divides evenly into `of` — a zero `of` admits nothing to check against. */
function isIntegerMultiple(step: Rational, of: Rational): boolean {
  if (of.numerator === 0n) return true;
  const dividend = step.numerator * of.denominator;
  const divisor = step.denominator * of.numerator;
  return dividend % divisor === 0n;
}

function rationalSignum(r: Rational): number {
  return r.numerator > 0n ? 1 : r.numerator < 0n ? -1 : 0;
}

function rationalNarrows(source: RationalType, refined: RationalType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareRational,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareRational,
  );
  if (
    source.multipleOf !== undefined &&
    refined.multipleOf !== undefined &&
    !isIntegerMultiple(refined.multipleOf, source.multipleOf)
  ) {
    out.push(
      `multiple_of ${String(refined.multipleOf.numerator)}/${String(refined.multipleOf.denominator)} is not itself a multiple of the source's own ${String(source.multipleOf.numerator)}/${String(source.multipleOf.denominator)}`,
    );
  }
  return out;
}

function rationalCoherence(t: RationalType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareRational,
  );
  checkPositiveStep(out, 'multiple_of', t.multipleOf, rationalSignum);
  return out;
}

// ── text-shaped families: text_type, bytes_type, regex_type, uri_type, email_type ──────────────

interface TextConstraints {
  readonly minLength?: bigint;
  readonly maxLength?: bigint;
  readonly length?: bigint;
  readonly pattern?: string;
  readonly members?: readonly string[];
  readonly normalization: Normalization;
}

function effectiveMinLength(t: TextConstraints): bigint | undefined {
  return t.minLength ?? t.length;
}

function effectiveMaxLength(t: TextConstraints): bigint | undefined {
  return t.maxLength ?? t.length;
}

/**
 * Set equality by NFC-compared value, for {@link checkSettableOnce}'s own `members` call — a
 * settable-once facet compares what the list admits, not its written order: §7.5 gives set
 * element order no meaning, `text_member_set` (§7.4) is `set_type`'s unordered, unique refinement
 * of `array`, and members compare as text, NFC (§7.4), matching identifier equality's own rule
 * (§7.7) and {@link textUniqueMembers}'s own comparison.
 */
function sameMembers(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const normalized = new Set(a.map(nfc));
  return b.every((value) => normalized.has(nfc(value)));
}

/**
 * A **fixed-at-construction** facet (§5.7's facet kind): a refinement restates it or leaves it,
 * and never moves it. `text_type.normalization` and `identifier_type`'s profile facets are this
 * kind. Setting `normalization` on a source that left it at `NONE` would not narrow the source's
 * values but change what a token means -- `Content-Type` would be one value under the source and
 * another under the refinement -- and an addition set cannot follow the settable-once rule,
 * because setting `start_add` on a source that left it unset widens the profile, the one direction
 * a refinement never goes. `equals` compares what the facet admits, so a set facet compares as a
 * set however its text was spelled. A new constructor application is the way to a different one.
 */
function checkFixed<T>(
  out: string[],
  facet: string,
  source: T,
  refined: T,
  render: (value: T) => string,
  equals: (a: T, b: T) => boolean = (a, b) => a === b,
): void {
  if (!equals(source, refined)) {
    out.push(
      `changes '${facet}' from ${render(source)} to ${render(refined)} -- '${facet}' is fixed where ` +
        'the type is constructed, and a refinement only restates it',
    );
  }
}

/** Whether `a` and `b` hold the same set of code points, an absent text holding none. */
function sameCodePoints(a: string | undefined, b: string | undefined): boolean {
  const left = new Set(a ?? '');
  const right = new Set(b ?? '');
  if (left.size !== right.size) return false;
  for (const character of left) if (!right.has(character)) return false;
  return true;
}

/**
 * `text_type`'s own narrowing rule — reused verbatim by `regex_type`/`uri_type`/`email_type`,
 * which compose `text_type`'s length facets flat (§5.7).
 *
 * `pattern` and `members` are each **settable once** (§5.7's facet-kind table, #22): a
 * refinement may set either where the source left it unset, restate the source's own verbatim, or
 * leave it alone, but never change it. `pattern`'s reason is that the narrowing question is
 * undecided in general (regular-language containment); `members`' reason is that the pair shares
 * one logical position — "what does this text admit" — and giving them two rules would make the
 * relation an artifact of which spelling an author reached for, even though `members` alone is
 * decidably narrowable (a member set could otherwise shrink like the numeric tiers' own).
 */
function textNarrows(source: TextConstraints, refined: TextConstraints): string[] {
  const out: string[] = [];
  checkAtLeast(out, 'min_length', effectiveMinLength(source), refined.minLength, compareBigint);
  checkAtLeast(out, 'length', effectiveMinLength(source), refined.length, compareBigint);
  checkAtMost(out, 'max_length', effectiveMaxLength(source), refined.maxLength, compareBigint);
  checkAtMost(out, 'length', effectiveMaxLength(source), refined.length, compareBigint);
  checkSettableOnce(out, 'pattern', source.pattern, refined.pattern);
  checkSettableOnce(
    out,
    'members',
    source.members,
    refined.members,
    sameMembers,
    'members and pattern share one position and pattern cannot be narrowed',
  );
  checkFixed(out, 'normalization', source.normalization, refined.normalization, String);
  return out;
}

/**
 * `identifier_type`'s narrowing: the text facets, then **the profile does not move at all** -- a
 * refinement restates each profile facet or leaves it, since narrowing a profile has no use a
 * fresh `!identifier_type` does not serve better (§5.7). The sets compare as sets.
 */
function identifierNarrows(source: IdentifierType, refined: IdentifierType): string[] {
  const out = textNarrows(source, refined);
  checkFixed(out, 'start', source.start, refined.start, String);
  checkFixed(out, 'continue', source.continue, refined.continue, String);
  for (const facet of ['startAdd', 'continueAdd', 'medial', 'exclude'] as const) {
    checkFixed(
      out,
      facet === 'startAdd' ? 'start_add' : facet === 'continueAdd' ? 'continue_add' : facet,
      source[facet],
      refined[facet],
      (value) => `"${value ?? ''}"`,
      sameCodePoints,
    );
  }
  return out;
}

/**
 * `text_member_set`'s own non-emptiness and uniqueness, folded in here the same way
 * {@link integerMemberCoherence} folds `integer_member_set`'s: `text_member_set => !set_type {
 * element_type: text }` (§7.4) carries `min_items ~ 1` and a pinned `unique_items: true`, and
 * nothing below the schema's own field-vocabulary binding re-checks a `set_type` instance's shape
 * against its own facets, so this atom family states the obligation for itself, as every member
 * set family in this module does. **Members compare as text, NFC** (§7.4, matching identifier
 * equality's own rule, §7.7), so two members that are one NFC-normalised string are one member
 * stated twice, not two.
 */
function textUniqueMembers(members: readonly string[], form: Normalization = 'NONE'): string[] {
  const out: string[] = [];
  if (members.length === 0) {
    return ["'members' is empty, so the body admits no value -- a member set states at least one"];
  }
  const seen = new Map<string, string>();
  for (const member of members) {
    // A member is a value of the type (§5.5): put into its form, compared in NFC.
    const identity = nfc(normalize(form, member));
    const earlier = seen.get(identity);
    if (earlier !== undefined) {
      out.push(
        `members '${earlier}' and '${member}' are one value under ${form}` +
          (form === 'NONE' || form === 'NFC' ? ' -- members are compared as text, NFC' : ''),
      );
    } else {
      seen.set(identity, member);
    }
  }
  return out;
}

/**
 * §7.4's uniform members rule, over the text tier: every member of `members` MUST satisfy the
 * body's other facets, `pattern` included — one rule, checked once here and reused by
 * `regex_type`/`uri_type`/`email_type` alike. Lengths are counted in Unicode code points, matching
 * the kernel's own `text_type.members` doc ("Lengths count code points") — `Array.from` iterates a
 * string by code point, not by UTF-16 code unit. `pattern` arrives already parsed (`undefined`
 * when unset, or when it failed to parse and {@link textCoherence} has already reported that) so
 * this function never re-parses it and never reports a pattern-syntax problem twice.
 *
 * **`uri_type`/`email_type`'s own family-specific facets (`schemes`, and email's own address
 * grammar) are not asked of a member here** — `text_type`'s length/pattern facets are the only
 * ones this shared function owns. Each family's own obligation runs alongside this one instead
 * ({@link regexMemberSyntaxCoherence} for `regex_type`, {@link uriMemberCoherence}/
 * {@link emailMemberCoherence} for `uri_type`/`email_type`), every one of them a member of
 * `checkAtomCoherence`'s own per-family list rather than folded into this shared function, since
 * this one function's whole point is to be the part every text-shaped family owns identically.
 */
function textMemberCoherence(
  t: TextConstraints,
  pattern: ReturnType<typeof parseRegex> | undefined,
): string[] {
  const out: string[] = [];
  if (t.members === undefined) return out;
  out.push(...textUniqueMembers(t.members, t.normalization));
  const fixedLength = t.length;
  const minLength = effectiveMinLength(t);
  const maxLength = effectiveMaxLength(t);
  for (const written of t.members) {
    // Judged as the value it is, in the type's form (§5.5).
    const member = normalize(t.normalization, written);
    const codePoints = BigInt(codePointLength(member));
    if (fixedLength !== undefined && codePoints !== fixedLength) {
      out.push(
        `members includes '${member}', ${codePoints.toString()} characters, and length is ${fixedLength.toString()}`,
      );
      continue;
    }
    if (minLength !== undefined && codePoints < minLength) {
      out.push(
        `members includes '${member}', ${codePoints.toString()} characters, under min_length ${minLength.toString()}`,
      );
      continue;
    }
    if (maxLength !== undefined && codePoints > maxLength) {
      out.push(
        `members includes '${member}', ${codePoints.toString()} characters, over max_length ${maxLength.toString()}`,
      );
      continue;
    }
    if (pattern !== undefined && !pattern.matches(member)) {
      out.push(`members includes '${member}', which does not match pattern ${t.pattern ?? ''}`);
    }
  }
  return out;
}

/**
 * §5.7's length-family coherence, shared by `text_type`, `regex_type`, `uri_type` and
 * `email_type` alike (§9): the floor may not exceed the ceiling, no count may be negative, and
 * `length` — pinning both ends at once — must itself fall inside whatever range the other two
 * leave. `pattern` is parsed here, once, against RFC 9485's I-Regexp grammar (`pattern/`): a
 * pattern that fails to parse is itself a coherence violation, naming why, rather than a silent
 * pass that leaves {@link textMemberCoherence}'s own member-vs-pattern rule unable to run.
 */
function textCoherence(t: TextConstraints): string[] {
  const out: string[] = [];
  checkNonNegative(out, 'min_length', t.minLength);
  checkNonNegative(out, 'max_length', t.maxLength);
  checkNonNegative(out, 'length', t.length);
  checkOrdered(out, 'min_length', t.minLength, 'max_length', t.maxLength, compareBigint);
  checkOrdered(out, 'min_length', t.minLength, 'length', t.length, compareBigint);
  checkOrdered(out, 'length', t.length, 'max_length', t.maxLength, compareBigint);
  let pattern: ReturnType<typeof parseRegex> | undefined;
  if (t.pattern !== undefined) {
    try {
      pattern = parseRegex(t.pattern);
    } catch (error) {
      refusedPattern(error, 'pattern');
      const why = error instanceof Error ? error.message : String(error);
      out.push(`pattern '${t.pattern}' is not a valid I-Regexp pattern (RFC 9485): ${why}`);
    }
  }
  out.push(...textMemberCoherence(t, pattern));
  return out;
}

/**
 * `identifier_type`'s coherence: the text facets' (a `pattern`, lengths, a member set judged in the
 * profile's form), the profile's own ({@link profileIncoherence}: a Start set left empty admits
 * nothing, and a medial character that is also Start or Continue could be read as either), and one
 * rule joining them (§5.5): every member, as the value it is in `normalization`'s form, is an
 * identifier under the profile. A member the profile refuses is one no value can ever be, since a
 * value is refused by the profile before a facet is asked, so it is refused here with the rest.
 */
function identifierCoherence(t: IdentifierType): string[] {
  const out = textCoherence(t);
  const profile = identifierProfileOf(t);
  for (const problem of profileIncoherence(profile)) out.push(problem.message);
  for (const member of t.members ?? []) {
    const value = normalize(t.normalization, member);
    const found = identifierViolation(profile, value);
    const why = found === undefined ? undefined : identifierMessage(value, found);
    if (why !== undefined) out.push(`member '${member}' is not an identifier: ${why}`);
  }
  return out;
}

/**
 * `normalization` on the families that fix it to `NONE` (§5.5, §5.7): `regex_type`, `uri_type`,
 * `iri_type` and `email_type` are each their text as written, because a form over the whole text
 * would change what a pattern matches, which resource a URI names, or which mailbox an address is.
 * A construction stating another form contradicts the fixed field.
 */
function fixedNormalization(atom: { readonly normalization: Normalization }): string[] {
  return atom.normalization === 'NONE'
    ? []
    : [
        `normalization is ${atom.normalization}, but this type fixes it to NONE -- its value is its ` +
          'text as written',
      ];
}

/**
 * `schemes` is a `scheme_set` (meta-kernel §5.5): a non-empty set of `scheme_name`s, an identifier
 * whose profile is RFC 3986 §3.1's -- a letter, then letters, digits, `+`, `-` and `.` -- valued
 * as ASCII-folded text. The binding folds each scheme, so a scheme reaching here is already in its
 * form: one that still holds an uppercase letter, a full-width letter or a space is not a
 * `scheme_name`, and two that fold to one value list that scheme twice.
 */
function schemeCoherence(schemes: readonly string[] | undefined): string[] {
  if (schemes === undefined) return [];
  const out: string[] = [];
  if (schemes.length === 0) {
    out.push("'schemes' is empty, so the body admits no value -- a scheme set states at least one");
  }
  const seen = new Set<string>();
  for (const scheme of schemes) {
    if (!isSchemeName(scheme)) {
      out.push(`scheme '${scheme}' is not a scheme_name (RFC 3986 §3.1)`);
    } else if (seen.has(scheme)) {
      out.push(`schemes lists '${scheme}' twice, since schemes compare with ASCII case folded`);
    }
    seen.add(scheme);
  }
  return out;
}

/** `scheme_name`'s profile over a value already ASCII-folded: `[a-z][a-z0-9+.-]*`. */
function isSchemeName(text: string): boolean {
  if (text.length === 0) return false;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const letter = code >= 0x61 && code <= 0x7a;
    const tail = (code >= 0x30 && code <= 0x39) || code === 0x2b || code === 0x2d || code === 0x2e;
    if (!(letter || (i > 0 && tail))) return false;
  }
  return true;
}

/**
 * `regex_type`'s own family-specific member obligation, beyond {@link textCoherence}'s shared
 * length/pattern rule: a `regex_type` value's own parsing contract is "a valid I-Regexp pattern"
 * (§5.7, RFC 9485), and §7.4's "the family's own parsing contract still applies" to a member set
 * reaches that too — a member that does not itself parse as I-Regexp is not a value `regex_type`
 * could ever read, member set or not.
 */
function regexMemberSyntaxCoherence(members: readonly string[] | undefined): string[] {
  if (members === undefined) return [];
  const out: string[] = [];
  for (const member of members) {
    try {
      parseRegex(member);
    } catch (error) {
      refusedPattern(error, 'members');
      const why = error instanceof Error ? error.message : String(error);
      out.push(
        `members includes '${member}', which is not a valid I-Regexp pattern (RFC 9485): ${why}`,
      );
    }
  }
  return out;
}

/**
 * §7.4's "every member satisfies the body's other facets", for the two families
 * {@link textMemberCoherence} deliberately leaves alone: a `uri_type`/`email_type` member is
 * checked against the family's OWN obligation -- `schemes` and RFC 3986's grammar for a URI,
 * RFC 5322's dot-atom grammar for an email address -- by running it through the family's own
 * compiled parser ({@link createUriParser}/{@link createEmailParser}), the single source of
 * truth `compiler/atomBuilder.ts` reads at data-read time too, rather than a second, drifting
 * copy of either grammar here. The parser's own length/pattern checks fire identically for a
 * member that also violates one of those (already reported by {@link textMemberCoherence}) --
 * accepted as one violation surfacing under two messages, rather than teaching this function to
 * suppress a family check because a shared one already ran.
 */
function uriMemberCoherence(atom: UriType | IriType): string[] {
  if (atom.members === undefined) return [];
  const parser = createUriParser('uri', atom);
  const out: string[] = [];
  for (const member of atom.members) {
    try {
      parser.read(memberToken(member));
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      out.push(
        `members includes '${member}', which does not satisfy uri_type's own facets: ${why}`,
      );
    }
  }
  return out;
}

/** {@link uriMemberCoherence}'s own twin for `email_type`. */
function emailMemberCoherence(atom: EmailType): string[] {
  if (atom.members === undefined) return [];
  const parser = createEmailParser('email', atom);
  const out: string[] = [];
  for (const member of atom.members) {
    try {
      parser.read(memberToken(member));
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      out.push(
        `members includes '${member}', which does not satisfy email_type's own facets: ${why}`,
      );
    }
  }
  return out;
}

/** A member string as the `AtomToken` a family's own parser reads -- `form` is never consulted by `createUriParser`/`createEmailParser`, so any well-formed choice is exact. */
function memberToken(text: string): { readonly text: string; readonly form: 'single-line' } {
  return { text, form: 'single-line' };
}

/**
 * `bytes_type.encoding` carries no narrowing relation at all (§5.5, §5.7): a refinement may
 * neither set nor change it, so the only legal comparison is equality -- an alphabet is a
 * spelling, and another one is a fresh instance, never a tightening of this one.
 *
 * `length` is settable once. §5.7 names no kind for an exact length, which is a floor and a
 * ceiling at once, and the reference reads a bytes type's as settable once: a source's exact
 * length admits one length, so a refinement stating another admits nothing its source admits.
 * A range bound written over an inherited `length` is left to {@link bytesCoherence}, which
 * refuses the pair where no length satisfies both.
 */
function bytesNarrows(source: BytesType, refined: BytesType): string[] {
  const out: string[] = [];
  if (source.encoding !== refined.encoding) {
    out.push(
      `encoding ${refined.encoding} carries no narrowing relation to the source's own ${source.encoding} (§5.5) -- another alphabet is a fresh instance, never a refinement`,
    );
  }
  checkAtLeast(out, 'min_length', source.minLength, refined.minLength, compareBigint);
  checkAtMost(out, 'max_length', source.maxLength, refined.maxLength, compareBigint);
  if (source.length !== undefined && refined.length !== source.length) {
    const stated = refined.length === undefined ? '(unset)' : refined.length.toString();
    out.push(
      `length ${stated} replaces the source's own ${source.length.toString()}; an exact length is not re-settable`,
    );
  }
  return out;
}

/**
 * The lengths count octets (§5.5). An exact length and a range are each legal alone and admit
 * nothing together where the one falls outside the other, so the pair is refused (§7.4).
 */
function bytesCoherence(t: BytesType): string[] {
  const out: string[] = [];
  checkNonNegative(out, 'min_length', t.minLength);
  checkNonNegative(out, 'max_length', t.maxLength);
  checkOrdered(out, 'min_length', t.minLength, 'max_length', t.maxLength, compareBigint);
  checkNonNegative(out, 'length', t.length);
  const { length, minLength, maxLength } = t;
  if (length !== undefined) {
    if (minLength !== undefined && length < minLength) {
      out.push(`length ${length.toString()} is below min_length ${minLength.toString()}`);
    }
    if (maxLength !== undefined && length > maxLength) {
      out.push(`length ${length.toString()} is above max_length ${maxLength.toString()}`);
    }
  }
  return out;
}

// ── date_type / time_type / datetime_type ───────────────────────────────────────────────────

function dateNarrows(source: DateType, refined: DateType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareCalendarDate,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareCalendarDate,
  );
  return out;
}

function dateCoherence(t: DateType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareCalendarDate,
  );
  return out;
}

function timeNarrows(source: TimeType, refined: TimeType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareOffsetTime,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareOffsetTime,
  );
  // `fraction_digits` is an upper bound on the value's own fractional-second grid (§5.5: "a
  // constraint on the value, not on a spelling"), so it refines the way every other upper bound
  // does: a refinement may lower it (a coarser grid), never raise it.
  checkAtMost(out, 'fraction_digits', source.fractionDigits, refined.fractionDigits, compareBigint);
  return out;
}

function timeCoherence(t: TimeType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareOffsetTime,
  );
  checkWithin(out, 'fraction_digits', t.fractionDigits, 0n, 9n);
  return out;
}

function dateTimeNarrows(source: DateTimeType, refined: DateTimeType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareOffsetDateTime,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareOffsetDateTime,
  );
  // `fraction_digits` is an upper bound on the value's own fractional-second grid (§5.5: "a
  // constraint on the value, not on a spelling"), so it refines the way every other upper bound
  // does: a refinement may lower it (a coarser grid), never raise it.
  checkAtMost(out, 'fraction_digits', source.fractionDigits, refined.fractionDigits, compareBigint);
  return out;
}

function dateTimeCoherence(t: DateTimeType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareOffsetDateTime,
  );
  checkWithin(out, 'fraction_digits', t.fractionDigits, 0n, 9n);
  return out;
}

// ── duration_type / period_type ─────────────────────────────────────────────────────────────

/**
 * `duration`'s bounds, step and `fraction_digits` are all bigint (nanoseconds, §5.5), so this reuses
 * {@link compareBigint} and {@link integerSignum} directly rather than a family-specific
 * comparator -- the same value space {@link IntegerType}'s own facets share, only the unit
 * differs.
 */
function durationNarrows(source: DurationType, refined: DurationType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareBigint,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareBigint,
  );
  checkAtMost(out, 'fraction_digits', source.fractionDigits, refined.fractionDigits, compareBigint);
  if (
    source.multipleOf !== undefined &&
    refined.multipleOf !== undefined &&
    refined.multipleOf % source.multipleOf !== 0n
  ) {
    out.push(
      `multiple_of ${String(refined.multipleOf)} is not itself a multiple of the source's own ${String(source.multipleOf)}`,
    );
  }
  return out;
}

function durationCoherence(t: DurationType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareBigint,
  );
  checkPositiveStep(out, 'multiple_of', t.multipleOf, integerSignum);
  checkWithin(out, 'fraction_digits', t.fractionDigits, 0n, 9n);
  return out;
}

/** `period`'s bounds and step are bigint months (§5.5); no `fraction_digits` facet -- a month count has no fractional part. */
function periodNarrows(source: PeriodType, refined: PeriodType): string[] {
  const out: string[] = [];
  checkLower(
    out,
    bound(source.min, source.exclusiveMin, 'min', 'exclusive_min'),
    bound(refined.min, refined.exclusiveMin, 'min', 'exclusive_min'),
    compareBigint,
  );
  checkUpper(
    out,
    bound(source.max, source.exclusiveMax, 'max', 'exclusive_max'),
    bound(refined.max, refined.exclusiveMax, 'max', 'exclusive_max'),
    compareBigint,
  );
  if (
    source.multipleOf !== undefined &&
    refined.multipleOf !== undefined &&
    refined.multipleOf % source.multipleOf !== 0n
  ) {
    out.push(
      `multiple_of ${String(refined.multipleOf)} is not itself a multiple of the source's own ${String(source.multipleOf)}`,
    );
  }
  return out;
}

function periodCoherence(t: PeriodType): string[] {
  const out: string[] = [];
  checkRange(
    out,
    bound(t.min, t.exclusiveMin, 'min', 'exclusive_min'),
    bound(t.max, t.exclusiveMax, 'max', 'exclusive_max'),
    compareBigint,
  );
  checkPositiveStep(out, 'multiple_of', t.multipleOf, integerSignum);
  return out;
}

// ── complex_type ─────────────────────────────────────────────────────────────────────────────

/**
 * `complex_type.component`'s own narrowing relation (§5.7, §9): two chains, ranked separately --
 * the exact tiers (`INTEGER ⊂ NUMBER ⊂ RATIONAL`) and the approximate ones (`FLOAT32 ⊂
 * FLOAT64`), incomparable across chains since binary64 carries `±inf`/`NaN` no exact decimal
 * represents. A refinement may move to a lower rank in the *same* chain only; the identical
 * value is always a (vacuous) narrowing regardless of chain.
 */
const EXACT_COMPONENT_RANK: Readonly<Partial<Record<ComplexComponent, number>>> = {
  INTEGER: 0,
  NUMBER: 1,
  RATIONAL: 2,
};
const APPROXIMATE_COMPONENT_RANK: Readonly<Partial<Record<ComplexComponent, number>>> = {
  FLOAT32: 0,
  FLOAT64: 1,
};

function complexNarrows(source: ComplexType, refined: ComplexType): string[] {
  if (source.component === refined.component) return [];
  const sourceRank =
    EXACT_COMPONENT_RANK[source.component] ?? APPROXIMATE_COMPONENT_RANK[source.component];
  const refinedRank =
    EXACT_COMPONENT_RANK[refined.component] ?? APPROXIMATE_COMPONENT_RANK[refined.component];
  const sameChain =
    source.component in EXACT_COMPONENT_RANK === refined.component in EXACT_COMPONENT_RANK;
  if (
    !sameChain ||
    sourceRank === undefined ||
    refinedRank === undefined ||
    refinedRank > sourceRank
  ) {
    return [
      `component ${refined.component} does not narrow the source's own ${source.component} (§5.7)`,
    ];
  }
  return [];
}

// ── ipv4_type / ipv6_type / cidr4_type / cidr6_type ─────────────────────────────────────────────

/**
 * §5.5's schema-load network obligation, common to all four families: `within` and `excluding`
 * MUST between them admit at least one value, decided exactly rather than pairwise
 * (`cidrParsing.ts`'s own `admitsSomeValue` walks a prefix tree rather than comparing each
 * pair in isolation, for the reason its own doc states). A list is the set it holds, so an empty
 * `within` admits nothing and is reported as that, as an empty `schemes` is. A
 * `within`/`excluding` entry that isn't itself a valid network in the family's own CIDR notation
 * is reported and stops the question there — admission can't be judged over an entry that
 * couldn't be parsed as a network at all.
 *
 * `lowPrefix`/`highPrefix` bound the candidate's own prefix length: an address family calls this
 * with both equal to `addressBits` (an address is a single-point block, §5.5's ADDRESS rule), a
 * network family with its own `min_prefix`/`max_prefix` (defaulted to `0`/`addressBits`), since
 * "for a network family the prefix bounds participate" in the same question.
 */
function networkCoherence(
  out: string[],
  within: readonly string[] | undefined,
  excluding: readonly string[],
  addressBits: 32 | 128,
  lowPrefix: number,
  highPrefix: number,
): void {
  if (within?.length === 0) {
    out.push(
      "'within' is empty, so the body admits no value -- an absent 'within' admits every " +
        'network, and a list admits only what it holds (§5.5)',
    );
    return;
  }
  const before = out.length;
  let withinBlocks: CidrNetwork[] | undefined;
  if (within !== undefined) {
    withinBlocks = [];
    for (const text of within) {
      const block = parseNetwork(text, addressBits);
      if (block === undefined) {
        out.push(`'within' entry '${text}' is not a valid network in CIDR notation (§5.5)`);
      } else {
        withinBlocks.push(block);
      }
    }
  }
  const excludingBlocks: CidrNetwork[] = [];
  for (const text of excluding) {
    const block = parseNetwork(text, addressBits);
    if (block === undefined) {
      out.push(`'excluding' entry '${text}' is not a valid network in CIDR notation (§5.5)`);
    } else {
      excludingBlocks.push(block);
    }
  }
  if (out.length > before) return;
  // §5.5 asks the diagnostic to name which of the two causes it found, "since the two want
  // different edits": widening `excluding` is one repair and loosening the prefix bounds is
  // another, and a message offering both alternatives tells an author neither.
  const cause = whyNoValue(withinBlocks, excludingBlocks, lowPrefix, highPrefix, addressBits);
  if (cause === 'excluded') {
    out.push(
      "'within' and 'excluding' admit no value between them (§5.5): 'excluding' covers every " +
        "'within' network entirely",
    );
  } else if (cause === 'prefix-bounds') {
    out.push(
      "'within' and 'excluding' admit no value between them (§5.5): what 'excluding' leaves " +
        `uncovered is narrower than the prefix bounds [${String(lowPrefix)}, ${String(highPrefix)}] allow`,
    );
  }
}

function ipv4Coherence(t: Ipv4Type): string[] {
  const out: string[] = [];
  networkCoherence(out, t.within, t.excluding, 32, 32, 32);
  return out;
}

function ipv6Coherence(t: Ipv6Type): string[] {
  const out: string[] = [];
  networkCoherence(out, t.within, t.excluding, 128, 128, 128);
  return out;
}

/**
 * `within`/`excluding`'s own narrowing relation (§5.5, §5.7), shared by all four network
 * families: `within` admits addresses, so a refinement narrows it by *shrinking* ({@link
 * checkSubset}); `excluding` removes them, so a refinement narrows it by *growing* ({@link
 * checkSuperset}) -- the mirror-image pair `checkSuperset`'s own doc states. `ipv4_type`/
 * `ipv6_type` (the address families) and `cidr4_type`/`cidr6_type` (the network families, which
 * add their own prefix-bound check on top, in {@link cidrNarrows}) apply exactly this one rule to
 * the pair: neither family gets a pass, and the two agree.
 */
function networkNarrows(
  out: string[],
  source: { readonly within?: readonly string[]; readonly excluding: readonly string[] },
  refined: { readonly within?: readonly string[]; readonly excluding: readonly string[] },
): void {
  checkSubset(out, 'within', source.within ?? [], refined.within ?? []);
  checkSuperset(out, 'excluding', source.excluding, refined.excluding);
}

function ipv4Narrows(source: Ipv4Type, refined: Ipv4Type): string[] {
  const out: string[] = [];
  networkNarrows(out, source, refined);
  return out;
}

function ipv6Narrows(source: Ipv6Type, refined: Ipv6Type): string[] {
  const out: string[] = [];
  networkNarrows(out, source, refined);
  return out;
}

function cidrNarrows(source: Cidr4Type | Cidr6Type, refined: Cidr4Type | Cidr6Type): string[] {
  const out: string[] = [];
  checkAtLeast(out, 'min_prefix', source.minPrefix, refined.minPrefix, compareBigint);
  checkAtMost(out, 'max_prefix', source.maxPrefix, refined.maxPrefix, compareBigint);
  networkNarrows(out, source, refined);
  return out;
}

function cidrCoherence(t: Cidr4Type | Cidr6Type, prefixBits: bigint): string[] {
  const out: string[] = [];
  checkWithin(out, 'min_prefix', t.minPrefix, 0n, prefixBits);
  checkWithin(out, 'max_prefix', t.maxPrefix, 0n, prefixBits);
  checkOrdered(out, 'min_prefix', t.minPrefix, 'max_prefix', t.maxPrefix, compareBigint);
  // The admits-a-value question needs a coherent, in-range prefix bound pair to mean anything --
  // asking it against a bound already reported above would only produce a second, redundant
  // complaint about the same mistake.
  if (out.length === 0) {
    const addressBits = prefixBits === 32n ? 32 : 128;
    const lowPrefix = t.minPrefix === undefined ? 0 : Number(t.minPrefix);
    const highPrefix = t.maxPrefix === undefined ? addressBits : Number(t.maxPrefix);
    networkCoherence(out, t.within, t.excluding, addressBits, lowPrefix, highPrefix);
  }
  return out;
}

// ── enum ─────────────────────────────────────────────────────────────────────────────────────

/**
 * An enum's own coherence: its member set is non-empty and states no member twice as text (NFC).
 * What `type` obliges -- that it names a text family, that each member is a value of it, and that no
 * two members are one value under its equality -- needs `type`'s own definition, which lives in a
 * namespace this body cannot see, so it is checked at linking (`link/enumLabels.ts`, [TSON-SCHEMA]
 * §7.4) rather than here. `enum_set`'s element type is `text`, so nothing below that check makes a
 * member a name.
 */
function enumCoherence(t: EnumBody): string[] {
  return textUniqueMembers(t.members);
}

/**
 * `version` names RFC 9562's version field, a UUID layout rather than a bound (§5.5, §5.7): the versions are
 * disjoint sets, not progressively smaller ones, so a refinement changing one claims an IS-A that does not hold --
 * no v7 UUID is a v4 UUID. Setting it where the source left it unset narrows, every versioned UUID being a UUID, so
 * it is settable once.
 */
function uuidNarrows(source: UuidType, refined: UuidType): string[] {
  const out: string[] = [];
  checkSettableOnce(
    out,
    'version',
    source.version,
    refined.version,
    (a, b) => a === b,
    'the versions are disjoint layouts, not narrower sets',
  );
  return out;
}

/**
 * An enum's value set is written out in full, so narrowing is plain subset containment (`members`
 * may drop members but never introduce one the source does not admit). `name_type` is fixed where
 * the enum is constructed (§5.7): a refinement narrows the members and never the name type, so
 * restating the source's `name_type` verbatim is the only form that narrows.
 */
function enumNarrows(source: EnumBody, refined: EnumBody): string[] {
  const out: string[] = [];
  checkSubset(out, 'members', source.members, refined.members);
  if (source.nameType !== refined.nameType) {
    out.push(
      `name_type '${refined.nameType}' replaces the source's own '${source.nameType}' -- an ` +
        "enum's name_type is fixed where it is constructed, and a refinement narrows its members",
    );
  }
  return out;
}

/**
 * `meta.ref`'s one facet is `of`. Whether the refined `of` narrows the source's -- is the source's or IS-A it --
 * is an IS-A question about two names, which only the namespace they resolve in answers; the linker asks it
 * (§5.7), so nothing is judged here.
 */
function referenceNarrows(source: RefBody, refined: RefBody): string[] {
  void source;
  void refined;
  return [];
}

/** `hostname_type`'s `allow_idn` may be withdrawn and never granted back (§5.7). */
function hostnameNarrows(source: HostnameType, refined: HostnameType): string[] {
  const out: string[] = [];
  checkOnlyWithdraws(out, 'allow_idn', source.allowIdn, refined.allowIdn);
  return out;
}

/** `media_type_type` withdraws `allow_parameters` and shrinks `types` and `suffixes`, compared without ASCII case (§5.7). */
function mediaTypeNarrows(source: MediaTypeType, refined: MediaTypeType): string[] {
  const out: string[] = [];
  checkOnlyWithdraws(out, 'allow_parameters', source.allowParameters, refined.allowParameters);
  const fold = (names: readonly string[] | undefined): readonly string[] =>
    (names ?? []).map(asciiCasefold);
  checkSubset(out, 'types', fold(source.types), fold(refined.types));
  checkSubset(out, 'suffixes', fold(source.suffixes), fold(refined.suffixes));
  return out;
}

/**
 * `uri_type`'s and `iri_type`'s narrowing: the text facets, then `schemes` as a subset compared
 * with ASCII case folded, and `allow_relative`/`allow_fragment` as permissions a refinement may
 * withdraw and never grant back (§5.7).
 */
function uriNarrows(source: UriType | IriType, refined: UriType | IriType): string[] {
  const out = textNarrows(source, refined);
  checkSubset(
    out,
    'schemes',
    (source.schemes ?? []).map(asciiCasefold),
    (refined.schemes ?? []).map(asciiCasefold),
  );
  checkOnlyWithdraws(out, 'allow_relative', source.allowRelative, refined.allowRelative);
  checkOnlyWithdraws(out, 'allow_fragment', source.allowFragment, refined.allowFragment);
  return out;
}

// ── Dispatch ─────────────────────────────────────────────────────────────────────────────────

/**
 * How `refined` fails to narrow `source`'s own constraints — an empty list means it is a valid
 * refinement (§5.7: a refinement tightens, it never loosens). `refined` MUST be the fully merged
 * result of applying a refinement body to `source` (`definitionResolver.ts`'s own
 * `mergeWithSource`), not the refinement body alone, so a facet the body never mentioned still
 * holds `source`'s own value and tightens vacuously.
 *
 * A mismatched pair (comparing an `integer_type` refinement against a `text_type` source, which
 * cannot happen through `resolveAtomRefinement`'s own dispatch — both bodies bind through the
 * same source constructor) reports a single violation naming the mismatch rather than throwing,
 * mirroring each Java override's own `if (!(refined instanceof X other))` guard.
 */
export function checkAtomNarrows(source: Atom, refined: Atom): readonly string[] {
  switch (source.kind) {
    case 'integer_type':
      return refined.kind === 'integer_type'
        ? integerNarrows(source, refined)
        : mismatch('an integer', refined);
    case 'float_type':
      return refined.kind === 'float_type'
        ? floatNarrows(source, refined)
        : mismatch('a float', refined);
    case 'decimal_type':
      return refined.kind === 'decimal_type'
        ? decimalNarrows(source, refined)
        : mismatch('a decimal', refined);
    case 'rational_type':
      return refined.kind === 'rational_type'
        ? rationalNarrows(source, refined)
        : mismatch('a rational', refined);
    case 'text_type':
      return refined.kind === 'text_type'
        ? textNarrows(source, refined)
        : mismatch('text', refined);
    case 'bytes_type':
      return refined.kind === 'bytes_type'
        ? bytesNarrows(source, refined)
        : mismatch('bytes', refined);
    case 'regex_type':
      return refined.kind === 'regex_type'
        ? textNarrows(source, refined)
        : mismatch('a regex', refined);
    case 'uri_type':
      return refined.kind === 'uri_type' ? uriNarrows(source, refined) : mismatch('a uri', refined);
    case 'iri_type':
      return refined.kind === 'iri_type'
        ? uriNarrows(source, refined)
        : mismatch('an iri', refined);
    case 'identifier_type':
      return refined.kind === 'identifier_type'
        ? identifierNarrows(source, refined)
        : mismatch('an identifier', refined);
    case 'email_type':
      return refined.kind === 'email_type'
        ? textNarrows(source, refined)
        : mismatch('an email', refined);
    case 'date_type':
      return refined.kind === 'date_type'
        ? dateNarrows(source, refined)
        : mismatch('a date', refined);
    case 'time_type':
      return refined.kind === 'time_type'
        ? timeNarrows(source, refined)
        : mismatch('a time', refined);
    case 'datetime_type':
      return refined.kind === 'datetime_type'
        ? dateTimeNarrows(source, refined)
        : mismatch('a datetime', refined);
    case 'cidr4_type':
      return refined.kind === 'cidr4_type'
        ? cidrNarrows(source, refined)
        : mismatch('a cidr4', refined);
    case 'cidr6_type':
      return refined.kind === 'cidr6_type'
        ? cidrNarrows(source, refined)
        : mismatch('a cidr6', refined);
    case 'enum':
      return refined.kind === 'enum' ? enumNarrows(source, refined) : mismatch('an enum', refined);
    case 'duration_type':
      return refined.kind === 'duration_type'
        ? durationNarrows(source, refined)
        : mismatch('a duration', refined);
    case 'period_type':
      return refined.kind === 'period_type'
        ? periodNarrows(source, refined)
        : mismatch('a period', refined);
    case 'complex_type':
      return refined.kind === 'complex_type'
        ? complexNarrows(source, refined)
        : mismatch('a complex', refined);
    case 'ipv4_type':
      return refined.kind === 'ipv4_type'
        ? ipv4Narrows(source, refined)
        : mismatch('an ipv4', refined);
    case 'ipv6_type':
      return refined.kind === 'ipv6_type'
        ? ipv6Narrows(source, refined)
        : mismatch('an ipv6', refined);
    case 'ref':
      return refined.kind === 'ref'
        ? referenceNarrows(source, refined)
        : mismatch('a reference', refined);
    case 'hostname_type':
      return refined.kind === 'hostname_type'
        ? hostnameNarrows(source, refined)
        : mismatch('a hostname', refined);
    case 'media_type_type':
      return refined.kind === 'media_type_type'
        ? mediaTypeNarrows(source, refined)
        : mismatch('a media_type', refined);
    case 'uuid_type':
      return refined.kind === 'uuid_type'
        ? uuidNarrows(source, refined)
        : mismatch('a uuid', refined);
    // No orderable facet and no selector at all: `void_type` (an empty vocabulary), `mac_type` and
    // `host_type` (spec-pinned, no facet of their own to compare).
    case 'void_type':
    case 'mac_type':
    case 'host_type':
      return [];
  }
}

function mismatch(sourceLabel: string, refined: Atom): readonly string[] {
  return [`refines ${sourceLabel} with a ${refined.kind}`];
}

/** Every `Atom` union member's own `kind` literal — used by {@link isAtom} to tell an atom body from every other `Top` shape without importing each family's type just to name it. */
const ATOM_KINDS: ReadonlySet<string> = new Set([
  'void_type',
  'enum',
  'integer_type',
  'text_type',
  'identifier_type',
  'uri_type',
  'iri_type',
  'regex_type',
  'decimal_type',
  'float_type',
  'rational_type',
  'uuid_type',
  'bytes_type',
  'date_type',
  'time_type',
  'datetime_type',
  'duration_type',
  'period_type',
  'cidr4_type',
  'cidr6_type',
  'email_type',
  'mac_type',
  'ipv4_type',
  'ipv6_type',
  'complex_type',
  'ref',
  'hostname_type',
  'host_type',
  'media_type_type',
]);

/**
 * Whether a resolved body is an `Atom` — the one question `definitionResolver.ts`'s own
 * `checkNarrows`/`checkCoherent` need before consulting {@link checkAtomNarrows}/
 * {@link checkAtomCoherence}, since every other `Top` shape (a container, a sum, a reference, the
 * open `Data` extension point) has no constraint facets to narrow or
 * contradict.
 */
export function isAtom(body: Top): body is Atom {
  const kind = (body as { readonly kind?: unknown }).kind;
  return typeof kind === 'string' && ATOM_KINDS.has(kind);
}

/**
 * How a single atom body's own constraint fields contradict each other — an empty list means the
 * body is internally coherent. Nothing but `definitionResolver.ts`'s own `checkCoherent` asks
 * this: a facet pair admitting no value at all otherwise resolves, links and compiles clean, and
 * the mistake would surface (if ever) at a read that rejects every value for reasons the author
 * never sees stated.
 */
export function checkAtomCoherence(atom: Atom): readonly string[] {
  switch (atom.kind) {
    case 'integer_type':
      return integerCoherence(atom);
    case 'float_type':
      return floatCoherence(atom);
    case 'decimal_type':
      return decimalCoherence(atom);
    case 'rational_type':
      return rationalCoherence(atom);
    case 'text_type':
      return textCoherence(atom);
    case 'bytes_type':
      return bytesCoherence(atom);
    case 'regex_type':
      return [
        ...fixedNormalization(atom),
        ...textCoherence(atom),
        ...regexMemberSyntaxCoherence(atom.members),
      ];
    case 'identifier_type':
      return identifierCoherence(atom);
    case 'uri_type':
    case 'iri_type':
      return [
        ...fixedNormalization(atom),
        ...schemeCoherence(atom.schemes),
        ...textCoherence(atom),
        ...uriMemberCoherence(atom),
      ];
    case 'email_type':
      return [...fixedNormalization(atom), ...textCoherence(atom), ...emailMemberCoherence(atom)];
    case 'date_type':
      return dateCoherence(atom);
    case 'time_type':
      return timeCoherence(atom);
    case 'datetime_type':
      return dateTimeCoherence(atom);
    case 'cidr4_type':
      return cidrCoherence(atom, 32n);
    case 'cidr6_type':
      return cidrCoherence(atom, 128n);
    case 'ipv4_type':
      return ipv4Coherence(atom);
    case 'ipv6_type':
      return ipv6Coherence(atom);
    case 'enum':
      return enumCoherence(atom);
    case 'duration_type':
      return durationCoherence(atom);
    case 'period_type':
      return periodCoherence(atom);
    // `component` is `complex_type`'s only field: a single selector has nothing else to
    // contradict.
    case 'uuid_type':
      return uuidCoherence(atom);
    case 'void_type':
    case 'complex_type':
    case 'mac_type':
    case 'ref':
    case 'hostname_type':
    case 'host_type':
      return [];
    case 'media_type_type':
      return mediaTypeCoherence(atom);
  }
}

/**
 * `media_type_type`'s own coherence (§5.5): a `types` or `suffixes` facet that is present and
 * empty admits no media type at all, a suffix holding `+` is no suffix (a suffix is the text
 * after a subtype's last `+`), and every other entry is an RFC 6838 name, as the media-type
 * library reads one. They are the rules a parser of those options is refused by, so a coherent
 * body always has a reader.
 */
function mediaTypeCoherence(atom: MediaTypeType): string[] {
  const out: string[] = [];
  mediaTypeNames(out, 'types', atom.types);
  mediaTypeNames(out, 'suffixes', atom.suffixes);
  return out;
}

function mediaTypeNames(
  out: string[],
  facet: 'types' | 'suffixes',
  names: readonly string[] | undefined,
): void {
  if (names === undefined) return;
  if (names.length === 0) out.push(`${facet} is empty, so no media type is admitted`);
  for (const name of names) {
    if (facet === 'suffixes' && name.includes('+')) {
      out.push(`suffixes holds '${name}', and a suffix is the text after a subtype's last '+'`);
    } else if (!isMediaTypeName(name)) {
      out.push(`${facet} holds '${name}', which is not an RFC 6838 name`);
    }
  }
}

/**
 * `uuid_type`'s own coherence (§7.4): `version` lies in 0-15, RFC 9562's four-bit version field,
 * or the body admits no UUID.
 */
function uuidCoherence(atom: UuidType): string[] {
  const out: string[] = [];
  checkWithin(out, 'version', atom.version, 0n, 15n);
  return out;
}

/**
 * §7.4's coherence rule over any body (§5.3, §5.5): an atom's facets between them admit a value, and a
 * container's `min_items` does not exceed its `max_items` -- one rule over arrays, maps and namespace
 * types, so a size specifier and the explicit `!meta.array { ... }` body it denotes are refused alike. Every
 * other shape has no orderable facet and admits everything.
 */
export function checkBodyCoherence(body: Top): readonly string[] {
  if (isAtom(body)) return checkAtomCoherence(body);
  if (body.kind === 'array' || body.kind === 'map' || body.kind === 'namespace') {
    const out: string[] = [];
    checkOrdered(out, 'min_items', body.minItems, 'max_items', body.maxItems, compareBigint);
    return out;
  }
  return [];
}
