import { inRanges } from './encoded.js';
import { hostProperty } from './host.js';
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
  newlyAssignedRanges,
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
 * these tables and nothing else, so it answers as that version does only for text whose every
 * character both it and the host assign.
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
   * The skeleton of `text` (UTS #39 §4): `text` in NFD, each code point replaced by its mapping in
   * this version's `confusables.txt`, and NFD again. Two strings are confusable exactly when
   * their skeletons are equal; the value itself means nothing and is not for display. It folds no
   * case: names compared without regard to case are folded first.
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
}

function build(version: UnicodeVersion): Unicode {
  // Each table is decoded when first read: a caller that asks one question pays for one table.
  let allowed: Uint32Array | undefined;
  let mappings: Map<number, string> | undefined;

  const skeleton = (text: string): string =>
    skeletonBy((mappings ??= confusableMappings(version)), text);

  return {
    version,
    isIdentifierAllowed: (codePoint) =>
      inRanges((allowed ??= identifierAllowedRanges(version)), codePoint),
    skeleton,
    confusable: (first, second) => first !== second && skeleton(first) === skeleton(second),
    confusableScope: () => confusableScopeBy(skeleton),
    firstCollision: (names) => firstCollisionBy(skeleton, names),
  };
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

/** What {@link detectUnicodeVersion} finds. */
export interface DetectedUnicodeVersion {
  /** The carried version to answer from. */
  readonly version: UnicodeVersion;
  /**
   * Whether the character data is at least the oldest version carried. Where it is not,
   * `version` is the oldest carried, the nearest there is, and its tables hold characters the
   * data does not assign.
   */
  readonly carried: boolean;
}

/**
 * Which carried version character data is, the data being a function that says whether it
 * assigns a code point: the newest version all of whose newly assigned code points it assigns.
 * No one code point proves a version, since a host may carry a character of a later one.
 *
 * Data newer than every carried version is answered as the newest carried, there being no table
 * that tells the two apart.
 */
export function detectUnicodeVersion(
  assigns: (codePoint: number) => boolean,
): DetectedUnicodeVersion {
  for (let i = UNICODE_VERSIONS.length - 1; i >= 0; i--) {
    const version = UNICODE_VERSIONS[i];
    if (version !== undefined && assignsAll(assigns, newlyAssignedRanges(version))) {
      return { version, carried: true };
    }
  }
  return { version: UNICODE_VERSIONS[0], carried: false };
}

function assignsAll(assigns: (codePoint: number) => boolean, ranges: Uint32Array): boolean {
  for (let i = 0; i + 1 < ranges.length; i += 2) {
    const high = ranges[i + 1] ?? 0;
    for (let codePoint = ranges[i] ?? 0; codePoint <= high; codePoint++) {
      if (!assigns(codePoint)) return false;
    }
  }
  return true;
}

let host: DetectedUnicodeVersion | undefined;

/**
 * The version of the host's character data, as {@link detectUnicodeVersion} finds it from the
 * host's General_Category. The host states no version a program can read on every platform, so
 * the first call asks it about each carried version's newly assigned code points, which costs a
 * few milliseconds once.
 */
export function hostUnicodeVersion(): DetectedUnicodeVersion {
  if (host === undefined) {
    const unassigned = hostProperty('Cn');
    host = detectUnicodeVersion((codePoint) => !unassigned(codePoint));
  }
  return host;
}

/**
 * How a report names the character data that judged: `Unicode 17.0`, and `Unicode before 16.0`
 * for a host older than every version carried. A property of the host is judged by the host's
 * own version whatever version's tables a caller forced, so a report of one names this.
 */
export function describeHostUnicode(): string {
  const { version, carried } = hostUnicodeVersion();
  return carried ? `Unicode ${version}` : `Unicode before ${version}`;
}

const hostLeavesUnassigned = hostProperty('Cn');

/**
 * What a report adds where the host's character data refused `codePoint`: the Unicode version
 * that judged, and that the version does not assign the code point where that is why. A code
 * point two hosts judge differently is one a later version assigned or recategorised, so the
 * version is what explains the difference, and what a reader changes to change the answer.
 * ASCII is judged alike by every version, and adds nothing.
 */
export function hostJudgement(codePoint: number): string {
  if (codePoint < 0x80) return '';
  return hostLeavesUnassigned(codePoint)
    ? ` -- ${describeHostUnicode()}, the version of this host's character data, does not assign it`
    : ` (judged by ${describeHostUnicode()})`;
}

/** The {@link Unicode} of the host's character data: `unicodeOf(hostUnicodeVersion().version)`. */
export function unicodeRuntime(): Unicode {
  return unicodeOf(hostUnicodeVersion().version);
}
