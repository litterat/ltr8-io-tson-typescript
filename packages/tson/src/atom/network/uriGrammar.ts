/**
 * What `uri.ts` answers about a reference it read, and RFC 3987's `ucschar` for the identity
 * rules (§2.2.1). The grammar itself, RFC 3986 Appendix A's `URI-reference` and RFC 3987 §2.2's
 * `IRI-reference`, is the internet library's.
 */

export { isUcschar as isUcscharCode } from '../../internet/index.js';

/** The parts of a reference a type's facets judge. */
export interface UriShape {
  /** The scheme, without its `:`; absent for a relative reference. */
  readonly scheme?: string;
  /** Whether the reference has a fragment, an empty one included. */
  readonly fragment: boolean;
}
