/**
 * Unicode Character Database properties and the algorithms over them: the `XID` identifier tables
 * and the unquoted-token profile built on them, NFC checking, whitespace classification, UTS #39's
 * identifier status, confusable skeletons, joining-control contexts and restriction levels, RFC
 * 5893's Bidi rule, RFC 5892's IDNA2008 derived property, and the General_Category tables a
 * `pattern` is judged by.
 *
 * This directory imports nothing outside itself (the `unicode` zone in `eslint.config.js`). It
 * states what the Unicode standards say a code point or a text is and decides what a caller's
 * chosen profile or level admits; which profile, form or level applies is a policy, and policy
 * lives above it in `core/policy.ts`.
 *
 * Internal to the package — not part of the public subpath surface in `package.json`'s `exports`
 * — but consolidated into one barrel so `lexer/` imports one path instead of reaching into each
 * file individually.
 */
export * from './xid.js';
export * from './general-category.js';
export * from './token-profile.js';
export * from './nfc.js';
export * from './whitespace.js';
export * from './uts39.js';
export * from './confusables.js';
export * from './skeleton.js';
export * from './joining-controls.js';
export * from './restriction-level.js';
export * from './bidi.js';
export * from './idna.js';
