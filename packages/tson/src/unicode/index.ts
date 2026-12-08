/**
 * Unicode Character Database properties and the algorithms over them: the identifier properties
 * and the identifier profiles built on them, the normalization forms, and UTS #39's identifier
 * status, confusable skeletons, joining-control contexts and restriction levels. A property the
 * host's character data answers is the host's; a table is carried for what no host answers.
 *
 * This directory imports nothing outside itself (the `unicode` zone in `eslint.config.js`). It
 * states what the Unicode standards say a code point or a text is and decides what a caller's
 * chosen profile or level admits; which profile, form or level applies is a policy, and policy
 * lives above it in `core/policy.ts`. What is TSON's own reading of those properties lives with
 * its reader: the unquoted-token profile and the whitespace groups in `lexer/`, and IDNA2008 with
 * RFC 5893's Bidi rule in `net/`.
 *
 * Internal to the package: not part of the public subpath surface in `package.json`'s `exports`.
 */
export * from './xid.js';
export * from './general-category.js';
export * from './properties.js';
export * from './nfc.js';
export * from './normalization.js';
export * from './identifier-profile.js';
export * from './script.js';
export * from './joining-tables.js';
export * from './skeleton.js';
export * from './joining-controls.js';
export * from './restriction-level.js';
export * from './host-version.js';
export * from './version.js';
