import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const LIBRARIES = ['bytes', 'datetime', 'http', 'internet', 'jsonpointer', 'number', 'uuid'];

function source(library: string): string {
  return readFileSync(new URL(`../src/${library}/quoting.ts`, import.meta.url), 'utf8');
}

describe('the quoting of a refused text', () => {
  // Each library quotes by one rule, and carries its own copy of it, as it imports nothing of
  // another; the copies are the same file, so that a change to one is a change to all seven.
  it.each(LIBRARIES)('is the same file in %s as in bytes', (library) => {
    expect(source(library)).toBe(source('bytes'));
  });
});
