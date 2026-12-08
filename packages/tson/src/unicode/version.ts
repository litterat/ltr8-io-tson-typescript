import { inRanges } from './encoded.js';
import { hostUnicodeVersion } from './host-version.js';
import {
  restrictedCharacterBy,
  type IdentifierProfile,
  type Violation,
} from './identifier-profile.js';
import {
  restrictsCharacters,
  scriptResolution,
  type RestrictionLevel,
  type ScriptCombination,
  type ScriptResolution,
} from './restriction-level.js';
import { scriptExtensionsOf, type ScriptId } from './script.js';
import {
  confusableScopeBy,
  firstCollisionBy,
  skeletonBy,
  type ConfusableCollision,
  type ConfusableScope,
} from './skeleton.js';
import {
  UNICODE_VERSIONS,
  confusableMappings,
  identifierAllowedRanges,
  type UnicodeVersion,
} from './version-tables.js';

export { UNICODE_VERSIONS, type UnicodeVersion };

/**
 * One Unicode version's answers to the questions whose answer changes between versions for
 * characters that already existed: UTS #39's `IdentifierStatus.txt` ({@link isIdentifierAllowed})
 * and `confusables.txt` ({@link skeleton}). A caller settles the version once, in this object,
 * and asks it whatever reads the two tables.
 *
 * {@link unicodeRuntime} is the version of the host's character data, and the one to use unless a
 * caller has a reason to pin one; {@link unicodeOf} forces a version. A forced version changes
 * these tables and the rules of UTS #39 that changed with the version, and no property the host
 * answers, so it answers as that version does only for text whose every character both it and
 * the host assign.
 *
 * There is one object per version, immutable. Its members are functions that hold it, so each
 * may be passed on its own.
 */
export interface Unicode {
  /** The version this answers from. */
  readonly version: UnicodeVersion;

  /**
   * Whether `codePoint` is `Identifier_Status=Allowed` (UTS #39 §3.1), the General Security
   * Profile: `XID_Continue` less the characters UTS #39 calls Obsolete, Technical, Limited_Use
   * and Exclusion. It is per character, with no cross-script judgement, so it refuses no ordinary
   * mixed-script name. ZWNJ and ZWJ are Restricted; `joining-controls.ts` admits them where they
   * shape text. A number that is no code point is not Allowed.
   */
  readonly isIdentifierAllowed: (codePoint: number) => boolean;

  /**
   * The skeleton of `text` (UTS #39 §4): `text` in NFD, its default ignorable code points
   * removed, each code point left replaced by its mapping in this version's `confusables.txt`,
   * and NFD again. Two strings are confusable exactly when their skeletons are equal; the value
   * itself means nothing and is not for display. It is a relation, so it says nothing about one
   * string alone. It folds no case, `PayPal` and `paypal` having different skeletons: names
   * compared without regard to case are folded first.
   *
   * UTS #39 names this operation `internalSkeleton`, and its `skeleton` first reorders the text
   * as the Bidirectional Algorithm displays it, which this does not: it reads text in the order
   * it is stored.
   */
  readonly skeleton: (text: string) => string;

  /**
   * Whether `first` and `second` read alike under this version's `confusables.txt`: their
   * skeletons are equal and the strings differ. A string is not confusable with itself, as
   * {@link ConfusableScope} treats a repeat as a duplicate and not a collision.
   */
  readonly confusable: (first: string, second: string) => boolean;

  /** An empty scope of names, judged by this version's skeletons as each is added. */
  readonly confusableScope: () => ConfusableScope;

  /**
   * A pair of `names` that share a skeleton, or `undefined` when every name is distinguishable:
   * the earlier name first, and a name equal to an earlier one colliding with nothing.
   */
  readonly firstCollision: (names: Iterable<string>) => ConfusableCollision | undefined;

  /**
   * `codePoint`'s `Script_Extensions` (UAX #24): the scripts it is used in, which for most code
   * points is its `Script` alone, `Common`, `Inherited` and `Unknown` included. The host's,
   * whatever this version: a host answers for the version it carries. A number that is no code
   * point has none.
   */
  readonly scriptExtensions: (codePoint: number) => readonly ScriptId[];

  /**
   * The scripts `text` is written in, for a refusal to name: the union of each character's
   * `Script_Extensions`, leaving out a character that is Common or Inherited, which stands for
   * every script.
   */
  readonly scripts: (text: string) => readonly ScriptId[];

  /**
   * The restricted-character rule over a name `profile` admits: the first character that is not
   * `Identifier_Status=Allowed` in this version and that the profile did not add itself, as a
   * `RESTRICTED_CHARACTER` violation, or `undefined`. ZWNJ and ZWJ are passed over, their
   * admission being `identifierViolation`'s.
   */
  readonly restrictedCharacter: (text: string, profile: IdentifierProfile) => Violation | undefined;

  /**
   * The tightest level `text` meets (UTS #39 §5.2), by this version's rules.
   *
   * With no profile it is the tightest level whose script conditions the text meets: a level
   * {@link admits} the text exactly when it is this one or looser. Empty text, and text all
   * ASCII, is `ASCII_ONLY`; the answer is never `UNRESTRICTED`, levels 5 and 6 restricting no
   * scripts and differing in the `Identifier_Status` condition alone.
   *
   * With a profile it is the tightest level the text meets entire, so that {@link admits} with
   * the profile is true of a level exactly when it is this one or looser: `UNRESTRICTED` for
   * text holding a {@link restrictedCharacter}, and the level of its scripts otherwise.
   */
  readonly restrictionLevel: (text: string, profile?: IdentifierProfile) => RestrictionLevel;

  /**
   * Whether `text` meets `level` by this version's rules.
   *
   * With combinations of scripts, or nothing, it judges `level`'s script conditions alone:
   * whether the text meets them or is covered by one of `alsoAdmitted`, as
   * `restriction-level.ts`'s {@link ScriptResolution.admits} states them. That each character is
   * `Identifier_Status=Allowed`, which §5.2 also asks below `UNRESTRICTED`, it does not check:
   * `admits('SINGLE_SCRIPT', 'abc\u01C0')` is true though U+01C0 is not Allowed.
   *
   * With a profile it judges the level entire: the script conditions and, at every level below
   * `UNRESTRICTED`, no {@link restrictedCharacter}, the profile's own additions counting as
   * allowed. It does not ask that `text` be an identifier of the profile, which is
   * `identifierViolation`'s.
   */
  readonly admits: (
    level: RestrictionLevel,
    text: string,
    also?: readonly ScriptCombination[] | IdentifierProfile,
  ) => boolean;
}

/** A profile is a record and a list of combinations an array, which is what tells the two apart. */
function isCombinations(
  also: readonly ScriptCombination[] | IdentifierProfile,
): also is readonly ScriptCombination[] {
  return Array.isArray(also);
}

function build(version: UnicodeVersion): Unicode {
  // Each table is decoded when first read: a caller that asks one question pays for one table.
  let allowed: Uint32Array | undefined;
  let mappings: Map<number, string> | undefined;
  let resolution: ScriptResolution | undefined;
  const scripts = (): ScriptResolution => (resolution ??= scriptResolution(version));

  const skeleton = (text: string): string =>
    skeletonBy((mappings ??= confusableMappings(version)), text);

  const isIdentifierAllowed = (codePoint: number): boolean =>
    inRanges((allowed ??= identifierAllowedRanges(version)), codePoint);
  const restricted = (text: string, profile: IdentifierProfile): Violation | undefined =>
    restrictedCharacterBy(isIdentifierAllowed, profile, text);

  return {
    version,
    isIdentifierAllowed,
    skeleton,
    confusable: (first, second) => first !== second && skeleton(first) === skeleton(second),
    confusableScope: () => confusableScopeBy(skeleton),
    firstCollision: (names) => firstCollisionBy(skeleton, names),
    scriptExtensions: scriptExtensionsOf,
    scripts: (text) => scripts().scripts(text),
    restrictedCharacter: restricted,
    restrictionLevel: (text, profile) =>
      profile !== undefined && restricted(text, profile) !== undefined
        ? 'UNRESTRICTED'
        : scripts().level(text),
    admits(level, text, also) {
      if (also === undefined || isCombinations(also)) return scripts().admits(level, text, also);
      return (
        scripts().admits(level, text) &&
        !(restrictsCharacters(level) && restricted(text, also) !== undefined)
      );
    },
  };
}

/**
 * The carried version `text` names, as a version is written: `16.0`.
 *
 * @throws RangeError if `text` names no carried version, its message listing those carried
 */
export function unicodeVersionOf(text: string): UnicodeVersion {
  const version = UNICODE_VERSIONS.find((each) => each === text);
  if (version === undefined) {
    throw new RangeError(
      `'${text}' is no Unicode version carried: [${UNICODE_VERSIONS.join(', ')}]`,
    );
  }
  return version;
}

const INSTANCES = new Map<UnicodeVersion, Unicode>();

/** `version`'s tables, whatever the host's character data; always the same object for a version. */
export function unicodeOf(version: UnicodeVersion): Unicode {
  let instance = INSTANCES.get(version);
  if (instance === undefined) {
    instance = build(version);
    INSTANCES.set(version, instance);
  }
  return instance;
}

/**
 * The newest version carried, forced as {@link unicodeOf} forces one: the same tables on every
 * host, which change with a release of this library and not with the host.
 */
export function unicodeLatest(): Unicode {
  return unicodeOf(UNICODE_VERSIONS[UNICODE_VERSIONS.length - 1] ?? '16.0');
}

/** The {@link Unicode} of the host's character data: `unicodeOf(hostUnicodeVersion().version)`. */
export function unicodeRuntime(): Unicode {
  return unicodeOf(hostUnicodeVersion().version);
}
