/**
 * The properties of UTS #39 §3.1.1.1's limited contexts for the joining controls, of Unicode
 * 18.0, the newest version carried: `Joining_Type`, `Canonical_Combining_Class` and
 * `Indic_Syllabic_Category=Vowel_Dependent`, none of which a host answers.
 *
 * One table serves every host: a later Unicode version states these for the characters it adds
 * and leaves the ones it had, so a host of an earlier version is answered rightly for every
 * character it assigns.
 *
 * `Joining_Type=Transparent` is `ArabicShaping.txt`'s default for an unlisted `Mn`, `Me` or
 * `Cf`, so it is carried as the ranges where an explicit value disagrees with that default.
 *
 * GENERATED FILE — do not edit by hand. Regenerate with `npm run gen:identifier`, which reads
 * the Unicode data files and gives the same output on every host.
 */

import { inRanges, ranges } from './encoded.js';

/** The Unicode version these tables are of. */
export const JOINING_TABLES_UNICODE_VERSION = '18.0';

let LEFT_JOINING: Uint32Array | undefined;

/** `Joining_Type` Dual_Joining or Left_Joining (`$LJ`). */
export function isLeftJoining(codePoint: number): boolean {
  return inRanges(
    (LEFT_JOINING ??= ranges(
      'oAwABQABAAEEBAwBBgEBIwEIDxIlAQEJAAEAAQEoAgIAEgIFAwEIAQABAAEBHwoDDgIDAQACAgIFSiBWBAIAAQkBAAoAAQMCAB0AAgQBABAJBQECBQEOvh4AGFgOIQEAlZ8CMs3EAQQIAAUJAQIKA5EBAAEAAwIBAQEAAgAcAdECIQEAnwMBAQERFUECARAMAhwDAgsuAAEBBAACAQEBAQACAAUBtLIDQw==',
    )),
    codePoint,
  );
}

let RIGHT_JOINING: Uint32Array | undefined;

/** `Joining_Type` Dual_Joining or Right_Joining (`$RJ`). */
export function isRightJoining(codePoint: number): boolean {
  return inRanges(
    (RIGHT_JOINING ??= ranges(
      'oAwAAR0BCSMBAQIBXgEAGAEKAgIAEAABHR0ySiBVGAcAAQMBAwUSAwACBhAMARq+HgAYWA4hAQCVnwIxzsQBBQEAAQEDCAEJAgAGBJABERcF0gIingMCAQFoFAwDGxEuAAEEAQcBAwQBtbIDQw==',
    )),
    codePoint,
  );
}

let JOIN_CAUSING: Uint32Array | undefined;

/** `Joining_Type` Join_Causing. */
export function isJoinCausing(codePoint: number): boolean {
  return inRanges((JOIN_CAUSING ??= ranges('wAwAuQMAiAEChB8AghAA')), codePoint);
}

let TRANSPARENT_ADDED: Uint32Array | undefined;

/** Explicitly `Joining_Type=Transparent` where the `General_Category` default would not say so. */
export function isExplicitlyTransparent(codePoint: number): boolean {
  return inRanges((TRANSPARENT_ADDED ??= ranges('y9IHAA==')), codePoint);
}

let TRANSPARENT_REMOVED: Uint32Array | undefined;

/** Explicitly not `Joining_Type=Transparent` where the `General_Category` default would say so. */
export function isExplicitlyNotTransparent(codePoint: number): boolean {
  return inRanges(
    (TRANSPARENT_REMOVED ??= ranges('gAwF1wEAsgMBUACrHgD9DwFYA9PgAwAPAA==')),
    codePoint,
  );
}

let VIRAMA: Uint32Array | undefined;

/** `Canonical_Combining_Class=9`, Virama (`$V`). */
export function isVirama(codePoint: number): boolean {
  return inRanges(
    (VIRAMA ??= ranges(
      'zRIAfwB/AH8AfwB/AH8AfwBtARAAfABvAH8AyQEAtAEB2Q0BHgCdAQCNBQDjAQBlAUYBiyMAhvUBACUAlwEAjgEAbAC1AgD2AQDRvAEAhgwAKQAOADkAeQGLAQB0ALQBAGIAgAECcQB/APwBAH8AdgB0AI0CAIMCAaEBAFMAEgBRAKUDAIQCAVEAqQMB7IMBAA==',
    )),
    codePoint,
  );
}

let NONZERO_COMBINING: Uint32Array | undefined;

/** `Canonical_Combining_Class` other than 0. */
export function isNonzeroCombiningClass(codePoint: number): boolean {
  return inRanges(
    (NONZERO_COMBINING ??= ranges(
      'gAZOAR+TAgSJAiwBAAEBAQEBAkYKMBQQAGUGAgUCAQEDIwAeGqABCAkAGAMBCAECAQQrAjsIKhcBHDwAEAADA2cAEAAwAD0AEABuABAAbgAQAH8AbgAQAAcBZQAQAG0BEAB8AG0CDQNsAg0DTAEbAAEAAQA3AQEABQMCAAECAQE+AHAAAQFSAM8FArQHAR4AnQEACgDLAQCPAQLbAQFHABQHAgAwDQExQwAPACYINgE6AAsBQwCYAQIBDAEGBAAGAAMBxgE/0AUMBAADC/4XAo0BAGAfqgQFaQHU6wEABAkgAVABlAIAJQCXAQAbETkCJQBfAAwA7wEAAQICAQUBAQA0APYBALCeAQCBBg/NBwDiAQCVAQSSDQABACgCBAClAQG9BANBBL0CAR4EIAsBAkYKMQPAAQApAA4AOQFFAjABPgBMAAkAagGyAQFQARAAGAYDBFkCcQADABcAYwH7AQF+AHYBcwCNAgGCAgEEAJwBAFMAEgBRAKUDAIICAAEBUQCpAwHsgwEAwBMEOwa5CQGsmQEAiCkBPAQDBQgHAgYeA5QBAgsCCAECACAB/hoGARACBgEBAQRkAKABBvcCAD0D/AMD/gEB8wEAAgAHAQUA2gMGbQY=',
    )),
    codePoint,
  );
}

let VOWEL_DEPENDENT: Uint32Array | undefined;

/** `Indic_Syllabic_Category=Vowel_Dependent` (`$D`). */
export function isVowelDependent(codePoint: number): boolean {
  return inRanges(
    (VOWEL_DEPENDENT ??= ranges(
      'uhIBAg4BAQUCCgFaBgIBAgEKAAoBWgQEAQIBcQcBAgEBFQFaBgIBAgEGBAoBWgQDAgECCgBmBgECAQIIAQsBWgYBAgECCAELAVoGAQIBAgoACgFrBQEAAQcSATwJBgUBAGgJAQAEBKwBDAIBqQEKIAMIAAQBCAMOAxUB9AwBHgEeAR4BQg8CANcCCBEAdRBWBEUSwQEOYAU9CDYG1ZcCACAEjQEOOwBHB2UIKABDCX0OLATzAQeWvAECAQEFAaoMDS0BOwgJAGQLEgFsDAsBAQBdBw0AngEIVQYCAQIBCgAKAVQIAQACAAECawxuDvABBgIDIAFSDAMAbAhqCoECCvkBBQEBmAEGAgMGABwJRgqEAgfHAQcBA3QEfAUDAAEBAQADAEYEAQEBAd4CAz0GAwLdgwELuRgH',
    )),
    codePoint,
  );
}
