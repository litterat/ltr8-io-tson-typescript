/**
 * The text forms of network identifiers, each read to its RFC: URI and IRI references (RFC 3986,
 * RFC 3987), IPv4 and IPv6 addresses (RFC 3986, RFC 4291, written in RFC 5952's form), CIDR
 * networks (RFC 4632, RFC 4291), EUI-48 and EUI-64 addresses (RFC 9542), host names (RFC 1123
 * and IDNA2008, RFC 5890 to 5893, with RFC 3492's Punycode), hosts (RFC 3987's `ihost` with a DNS
 * name), a host and port (RFC 3986 sections 3.2.2 and 3.2.3, the host a host as above),
 * mailboxes (RFC 5321's `Mailbox` with a `Dot-string` local part), and URI Templates (RFC 6570,
 * all four levels), read and expanded.
 *
 * A parse returns a value or refuses the text; it never rewrites the text into something it would
 * accept. Each format reads three ways: `parse...` returns the value or throws, `tryParse...`
 * returns the value or `undefined`, and `isValid...` answers a boolean. A value is a string of a
 * type of its own, the canonical text of what it names, so that two are the same value exactly when
 * they are `===`; an EUI is its octets, and a URI Template frozen plain data, its text, its level
 * and its variables' names, which an expansion reads without reading the text again. Text that is
 * not of a format is refused by a `...SyntaxError` carrying a `reason` and an `index`; a value a
 * configured parser's options refuse by a `...ConstraintError` naming the option, or the rule every
 * network parser holds a network to. An option that is a list is the set it holds: an empty list
 * that admits (`within`, `schemes`) makes no parser, and an empty `excluding` excludes nothing.
 * Beside each `parse...` a `...Refusal` function answers the same refusal as frozen data and raises
 * nothing, or `undefined` where the text is read, and a configured parser's `refusal` does so for
 * its own.
 *
 * A host name is judged by IDNA2008 as it stands at one Unicode version,
 * {@link IDNA_UNICODE_VERSION}, whatever the runtime's own, for every property but NFC, which is
 * the runtime's. The runtimes supported are those whose Unicode data is at least that version:
 * Node 24, Chrome or Edge 143, Firefox 134, and Safari on macOS 15.4 or iOS 18.4, Safari taking
 * its data from the system. On an older runtime a label beyond ASCII is not judged, and every
 * read of one, `tryParse...` and `isValid...` among them, throws an `Error` saying so; nothing
 * else is promised there.
 *
 * This is the whole surface, an explicit list.
 */

// IPv4 and IPv6 addresses: from and to their text and their octets.
export {
  ipv4AddressFromBytes,
  ipv4AddressRefusal,
  ipv4AddressToBytes,
  ipv6AddressFromBytes,
  ipv6AddressRefusal,
  ipv6AddressToBytes,
  isValidIpv4Address,
  isValidIpv6Address,
  parseIpv4Address,
  parseIpv6Address,
  tryParseIpv4Address,
  tryParseIpv6Address,
  type InternetAddress,
  type Ipv4Address,
  type Ipv6Address,
} from './address.js';

// CIDR networks: from their text, and what one holds.
export {
  ALL_IPV4_NETWORK,
  ALL_IPV6_NETWORK,
  ipv4Network,
  ipv4NetworkRefusal,
  ipv6Network,
  ipv6NetworkRefusal,
  isValidIpv4Network,
  isValidIpv6Network,
  networkContains,
  networkFamilyBits,
  networkHalves,
  networkHostBitsAreZero,
  networkOverlaps,
  networkPrefix,
  networkPrefixLength,
  parseIpv4Network,
  parseIpv6Network,
  tryParseIpv4Network,
  tryParseIpv6Network,
  type CidrNetwork,
  type Ipv4Network,
  type Ipv6Network,
} from './cidr.js';

// Addresses and networks narrowed by options.
export {
  ipv4AddressOptionViolations,
  ipv4AddressParser,
  ipv4NetworkOptionViolations,
  ipv4NetworkParser,
  ipv6AddressOptionViolations,
  ipv6AddressParser,
  ipv6NetworkOptionViolations,
  ipv6NetworkParser,
  type CidrNetworkParser,
  type CidrNetworkParserOptions,
  type InternetAddressParser,
  type InternetAddressParserOptions,
  type OptionRule,
  type OptionViolation,
  type ResolvedCidrNetworkParserOptions,
  type ResolvedInternetAddressParserOptions,
} from './addressParser.js';

// EUI-48 and EUI-64 addresses, to their octets and from them.
export {
  eui48Refusal,
  eui48Text,
  eui64Refusal,
  eui64Text,
  isValidEui48,
  isValidEui64,
  parseEui48,
  parseEui64,
  tryParseEui48,
  tryParseEui64,
} from './mac.js';

// Host names, and a host name narrowed by options.
export {
  hostNameAscii,
  hostNameParser,
  hostNameRefusal,
  isIdnHostName,
  isValidHostName,
  parseHostName,
  tryParseHostName,
  type HostName,
  type HostNameParser,
  type HostNameParserOptions,
  type ResolvedHostNameParserOptions,
} from './hostName.js';

// Hosts: a host name or an address.
export {
  hostKind,
  hostRefusal,
  isValidHost,
  parseHost,
  tryParseHost,
  type Host,
  type HostKind,
} from './host.js';

// A host and port, and one narrowed by options.
export {
  hostPort,
  hostPortHost,
  hostPortOptionViolations,
  hostPortParser,
  hostPortPort,
  hostPortRefusal,
  isValidHostPort,
  parseHostPort,
  tryParseHostPort,
  type HostPort,
  type HostPortParser,
  type HostPortParserOptions,
  type ResolvedHostPortParserOptions,
} from './hostPort.js';

// URI and IRI references, their components, and a reference narrowed by options.
export {
  iriComponents,
  iriOptionViolations,
  iriParser,
  iriRefusal,
  isRelativeIri,
  isUcschar,
  isValidIri,
  isValidUri,
  parseIri,
  parseUri,
  tryParseIri,
  tryParseUri,
  uriOptionViolations,
  uriParser,
  uriRefusal,
  type Iri,
  type IriAuthority,
  type IriComponents,
  type IriHost,
  type IriHostKind,
  type IriParser,
  type IriParserOptions,
  type ResolvedIriParserOptions,
  type Uri,
} from './iri.js';

// URI Templates: read, narrowed by level, and expanded.
export {
  expandUriTemplate,
  isValidUriTemplate,
  parseUriTemplate,
  tryParseUriTemplate,
  uriTemplateOptionViolations,
  uriTemplateParser,
  uriTemplateRefusal,
  type ResolvedUriTemplateParserOptions,
  type UriTemplate,
  type UriTemplateLevel,
  type UriTemplateParser,
  type UriTemplateParserOptions,
  type UriTemplateValue,
  type UriTemplateVariables,
} from './uriTemplate.js';

// Mailboxes, and a mailbox widened by options.
export {
  isValidMailbox,
  mailboxDomain,
  mailboxLocalPart,
  mailboxParser,
  mailboxRefusal,
  parseMailbox,
  tryParseMailbox,
  type Mailbox,
  type MailboxParser,
  type MailboxParserOptions,
  type ResolvedMailboxParserOptions,
} from './mailbox.js';

// IDNA2008 over one label of a domain name: the derived property, the Bidi rule and Punycode,
// which is read as a format of its own.
export {
  idnaCharacterViolation,
  idnaPermitted,
  idnaProperty,
  type IdnaCharacterViolation,
  type IdnaProperty,
  type IdnaRule,
  type IdnaViolation,
} from './idna.js';
export { idnaBidiViolation, idnaHasRightToLeft } from './bidi.js';
export { decodePunycode, encodePunycode, parsePunycode, punycodeRefusal } from './punycode.js';
export { IDNA_UNICODE_VERSION } from './idna-tables.js';

// Why and where a text was refused, and which option refused a value: thrown, and as data.
export {
  CidrConstraintError,
  CidrSyntaxError,
  HostNameConstraintError,
  HostPortConstraintError,
  HostPortSyntaxError,
  HostSyntaxError,
  InternetAddressConstraintError,
  InternetAddressSyntaxError,
  IriConstraintError,
  IriSyntaxError,
  MacAddressSyntaxError,
  MailboxSyntaxError,
  PunycodeSyntaxError,
  UriTemplateConstraintError,
  UriTemplateExpansionError,
  UriTemplateSyntaxError,
  type CidrConstraint,
  type CidrConstraintRefusal,
  type CidrRefusal,
  type CidrSyntaxReason,
  type CidrSyntaxRefusal,
  type HostNameConstraint,
  type HostNameConstraintRefusal,
  type HostNameRefusal,
  type HostPortConstraint,
  type HostPortConstraintRefusal,
  type HostPortRefusal,
  type HostPortSyntaxReason,
  type HostPortSyntaxRefusal,
  type HostSyntaxReason,
  type HostSyntaxRefusal,
  type InternetAddressConstraint,
  type InternetAddressConstraintRefusal,
  type InternetAddressRefusal,
  type InternetAddressSyntaxReason,
  type InternetAddressSyntaxRefusal,
  type IriConstraint,
  type IriConstraintRefusal,
  type IriGrammar,
  type IriRefusal,
  type IriSyntaxReason,
  type IriSyntaxRefusal,
  type MacAddressSyntaxReason,
  type MacAddressSyntaxRefusal,
  type MailboxSyntaxReason,
  type MailboxSyntaxRefusal,
  type PunycodeSyntaxReason,
  type PunycodeSyntaxRefusal,
  type UriTemplateConstraint,
  type UriTemplateConstraintRefusal,
  type UriTemplateExpansionReason,
  type UriTemplateRefusal,
  type UriTemplateSyntaxReason,
  type UriTemplateSyntaxRefusal,
} from './errors.js';
