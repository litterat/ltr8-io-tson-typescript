import { describe, expect, it } from 'vitest';
import * as library from '../../src/internet/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // IPv4 and IPv6 addresses.
        'parseIpv4Address',
        'tryParseIpv4Address',
        'isValidIpv4Address',
        'ipv4AddressFromBytes',
        'ipv4AddressToBytes',
        'parseIpv6Address',
        'tryParseIpv6Address',
        'isValidIpv6Address',
        'ipv6AddressFromBytes',
        'ipv6AddressToBytes',
        // CIDR networks.
        'ALL_IPV4_NETWORK',
        'ALL_IPV6_NETWORK',
        'parseIpv4Network',
        'tryParseIpv4Network',
        'isValidIpv4Network',
        'ipv4Network',
        'parseIpv6Network',
        'tryParseIpv6Network',
        'isValidIpv6Network',
        'ipv6Network',
        'networkPrefix',
        'networkPrefixLength',
        'networkFamilyBits',
        'networkContains',
        'networkOverlaps',
        'networkHalves',
        'networkHostBitsAreZero',
        // Addresses and networks narrowed by options.
        'ipv4AddressParser',
        'ipv4AddressOptionViolations',
        'ipv6AddressParser',
        'ipv6AddressOptionViolations',
        'ipv4NetworkParser',
        'ipv4NetworkOptionViolations',
        'ipv6NetworkParser',
        'ipv6NetworkOptionViolations',
        // EUI-48 and EUI-64 addresses.
        'parseEui48',
        'tryParseEui48',
        'isValidEui48',
        'parseEui64',
        'tryParseEui64',
        'isValidEui64',
        'eui48Text',
        'eui64Text',
        // Host names.
        'parseHostName',
        'tryParseHostName',
        'isValidHostName',
        'hostNameAscii',
        'isIdnHostName',
        'hostNameParser',
        // Hosts.
        'parseHost',
        'tryParseHost',
        'isValidHost',
        'hostKind',
        // URI and IRI references.
        'parseIri',
        'tryParseIri',
        'isValidIri',
        'parseUri',
        'tryParseUri',
        'isValidUri',
        'iriComponents',
        'isRelativeIri',
        'isUcschar',
        'iriParser',
        'uriParser',
        // Mailboxes.
        'parseMailbox',
        'tryParseMailbox',
        'isValidMailbox',
        'mailboxLocalPart',
        'mailboxDomain',
        'mailboxParser',
        // IDNA2008 over one label.
        'IDNA_UNICODE_VERSION',
        'idnaProperty',
        'idnaPermitted',
        'idnaCharacterViolation',
        'idnaHasRightToLeft',
        'idnaBidiViolation',
        'encodePunycode',
        'decodePunycode',
        // Refusals.
        'InternetAddressSyntaxError',
        'InternetAddressConstraintError',
        'CidrSyntaxError',
        'CidrConstraintError',
        'MacAddressSyntaxError',
        'HostSyntaxError',
        'HostNameConstraintError',
        'IriSyntaxError',
        'IriConstraintError',
        'MailboxSyntaxError',
      ].sort(),
    );
  });
});
