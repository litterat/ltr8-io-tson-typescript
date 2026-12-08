import { hostProperty } from './host.js';
import { UNICODE_VERSIONS, newlyAssignedRanges, type UnicodeVersion } from './version-tables.js';

/**
 * Which Unicode version the host's character data is, and how a report names it. A property the
 * host answers is judged by the host's version whatever version's tables a caller forced, so a
 * refusal by one says which version judged.
 */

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
