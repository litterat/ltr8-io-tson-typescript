import { hostProperty } from './host.js';

/**
 * The `General_Category` values the joining-control contexts read (UTS #39 §3.1.1.1), over the
 * host's character data.
 */

/** `General_Category` Letter (`L`). */
export const isLetter = hostProperty('L');

/** `General_Category=Nonspacing_Mark` (`Mn`). */
export const isNonSpacingMark = hostProperty('Mn');

/** `General_Category=Enclosing_Mark` (`Me`). */
export const isEnclosingMark = hostProperty('Me');

/** `General_Category=Format` (`Cf`). */
export const isFormatControl = hostProperty('Cf');
