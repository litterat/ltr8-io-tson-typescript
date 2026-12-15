import { describe, expect, it } from 'vitest';
import { mapSchemaSource } from '../src/config.js';
import { TsonLexError } from '../src/core/errors.js';
import { encodeUtf8 } from '../src/io/utf8.js';
import { standardLibrary } from '../src/stdlib/index.js';

const ID = 'https://example.test/schema.tn';

/** A schema document whose one field's type name holds `octets` in place of its last letter. */
function schemaWith(octets: readonly number[]): Uint8Array {
  const before = encodeUtf8(`!!id:"${ID}"\n!schema {\n  node => { next?: nod`);
  const after = encodeUtf8(' }\n}');
  return Uint8Array.from([...before, ...octets, ...after]);
}

async function preloadError(document: Uint8Array): Promise<unknown> {
  const tson = standardLibrary({ schemaSource: mapSchemaSource({ [ID]: document }) });
  try {
    await tson.preload([ID]);
  } catch (error) {
    return error;
  }
  throw new Error('expected the schema to be refused, and it loaded');
}

// [TSON-DATA] §7.1: a document is UTF-8, and octets that are not are an error, never U+FFFD. A
// schema source hands the lexer the bytes as fetched, so a fetched schema is held to it as a
// data document is.
describe('a fetched schema document that is not UTF-8', () => {
  it('is refused, and loads once the octets are UTF-8', async () => {
    for (const octets of [[0xff], [0xc0, 0xb4], [0xed, 0xa0, 0x80], [0xe2, 0x82]]) {
      const error = await preloadError(schemaWith(octets));
      expect(error).toBeInstanceOf(TsonLexError);
      expect((error as Error).message).toContain('not valid UTF-8');
    }
    const tson = standardLibrary({ schemaSource: mapSchemaSource({ [ID]: schemaWith([0x65]) }) });
    await expect(tson.preload([ID])).resolves.toBeUndefined();
  });
});
