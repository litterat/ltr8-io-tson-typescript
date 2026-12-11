import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { BYTES_FORMATS, judgeBytes } from './bytes.judge.js';
import {
  fileText,
  hubCases,
  type Json,
  LONE_SURROGATES_CAPABILITY as LONE_SURROGATES,
  OCTETS_CAPABILITY as OCTETS,
  REQUIRE,
  runSuite,
} from './suite.js';

/**
 * The reader can fail. Wrong answers and breaches of the contract are planted in a copy of
 * ltr8-bytes' suite, and the reader reports exactly those: each wrong answer as its case failed,
 * each breach as a fault of its file, and nothing else. A capability declared as lacked skips
 * the cases it marks and no other.
 */

interface RawCase {
  readonly id: string;
  readonly [key: string]: Json;
}
interface RawFile {
  readonly family: string;
  readonly about: string;
  readonly cases: readonly RawCase[];
}

const where = hubCases('ltr8-bytes');
const directories: string[] = [];

/** A copy of the suite, which the test may change. */
function copy(source: string): string {
  const directory = mkdtempSync(join(tmpdir(), 'ltr8-bytes-planted-'));
  directories.push(directory);
  cpSync(source, directory, { recursive: true });
  return directory;
}

function read(directory: string, family: string): RawFile {
  return JSON.parse(readFileSync(join(directory, `${family}.json`), 'utf8')) as RawFile;
}

/** Writes the family back with one case changed, laid out as the contract fixes. */
function change(
  directory: string,
  family: string,
  picks: (c: RawCase) => boolean,
  changed: (c: RawCase) => RawCase,
): string {
  const file = read(directory, family);
  const at = file.cases.findIndex(picks);
  if (at < 0) throw new Error(`${family} holds no case to plant the fault in`);
  const cases = file.cases.map((c, i) => (i === at ? changed(c) : c));
  writeFileSync(join(directory, `${family}.json`), fileText(file.family, file.about, cases));
  return file.cases[at]?.id ?? '';
}

function without(c: RawCase, ...keys: string[]): RawCase {
  return Object.fromEntries(Object.entries(c).filter(([key]) => !keys.includes(key))) as RawCase;
}

function refusal(c: RawCase): { readonly reason: string; readonly index?: number } | undefined {
  const refused = c.refused;
  if (typeof refused !== 'object' || Array.isArray(refused)) return undefined;
  const { reason, index } = refused as { readonly reason?: Json; readonly index?: Json };
  if (typeof reason !== 'string') return undefined;
  return typeof index === 'number' ? { reason, index } : { reason };
}

function text(value: Json | undefined): string {
  return typeof value === 'string' ? value : '';
}

afterAll(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

if ('missing' in where) {
  if (process.env[REQUIRE] !== undefined && process.env[REQUIRE] !== '') {
    describe('faults planted in a copy of a suite', () => {
      it('has a suite to copy', () => {
        throw new Error(`${where.missing}, which ${REQUIRE} requires`);
      });
    });
  } else {
    describe.skip(`faults planted in a copy of a suite: ${where.missing}`, () => {
      it('is skipped', () => undefined);
    });
  }
} else {
  const source = where.directory;

  describe('faults planted in a copy of a suite', () => {
    it('the copy, unchanged, holds as the suite does', () => {
      const report = runSuite(copy(source), BYTES_FORMATS, judgeBytes);
      expect(report.failures).toEqual([]);
      expect(report.faults).toEqual([]);
      expect(report.run).toBe(report.passed);
      expect(report.run).toBeGreaterThan(0);
    });

    it('four wrong answers fail exactly their four cases', () => {
      const directory = copy(source);
      const planted = [
        // An index moved by one.
        change(
          directory,
          'alphabets',
          (c) => refusal(c)?.index !== undefined,
          (c) => ({
            ...c,
            refused: { reason: refusal(c)?.reason ?? '', index: (refusal(c)?.index ?? 0) + 1 },
          }),
        ),
        // A value changed.
        change(
          directory,
          'octets',
          (c) => text(c.accepted).length > 0,
          (c) => ({ ...c, accepted: `${text(c.accepted)}00` }),
        ),
        // A verdict turned.
        change(
          directory,
          'rfc-vectors',
          (c) => 'accepted' in c,
          (c) => ({ ...without(c, 'accepted', 'written'), refused: { reason: 'LENGTH' } }),
        ),
        // A written text changed.
        change(
          directory,
          'lengths',
          (c) => text(c.written).length > 0,
          (c) => ({ ...c, written: `${text(c.written)}=` }),
        ),
      ];
      const report = runSuite(directory, BYTES_FORMATS, judgeBytes);
      expect(report.failures.map((f) => f.id).sort()).toEqual([...planted].sort());
      expect(report.faults).toEqual([]);
      expect(report.passed).toBe(report.run - 4);
    });

    it('four breaches of the layout are each a fault of their file, and no case fails', () => {
      const directory = copy(source);
      const rewrite = (family: string, edit: (text: string) => string): void => {
        const path = join(directory, `${family}.json`);
        const before = readFileSync(path, 'utf8');
        const after = edit(before);
        if (after === before) throw new Error(`${family} was not changed`);
        writeFileSync(path, after);
      };
      // Keys out of order, a space after a comma's space, an id repeated, a byte beyond ASCII.
      rewrite('alphabets', (text) =>
        text.replace(/\{"id": ("[^"]*"), "format": ("[^"]*")/u, '{"format": $2, "id": $1'),
      );
      rewrite('lengths', (text) => text.replace('", "format"', '",  "format"'));
      rewrite('padding', (text) => {
        const first = /\{"id": "[^\n]*\}/u.exec(text)?.[0] ?? '';
        return text.replace(`${first},\n`, `${first},\n${first},\n`);
      });
      rewrite('sampled', (text) => text.replace('"about": "', '"about": "é'));
      const report = runSuite(directory, BYTES_FORMATS, judgeBytes);
      expect(report.faults.map((f) => f.file).sort()).toEqual([
        'alphabets.json',
        'lengths.json',
        'padding.json',
        'sampled.json',
      ]);
      expect(report.failures).toEqual([]);
    });

    it('a breach of the contract in a case is a fault, and the case is not judged', () => {
      // Each is planted in the text of the family's first case, an accepted one of base16, and
      // is told from a breach of the layout by what the fault says.
      const breaches: readonly (readonly [RegExp, (line: string) => string])[] = [
        [
          /the contract does not name/u,
          (line) => line.replace('"format": ', '"note": "x", "format": '),
        ],
        [
          /not one the README lists/u,
          (line) => line.replace(/"format": "[a-z0-9]+"/u, '"format": "base58"'),
        ],
        [
          /its option width/u,
          (line) => line.replace('"input": ', '"options": {"width": 4}, "input": '),
        ],
        [
          /at most one is allowed/u,
          (line) => line.replace('"accepted": ', '"value": "00", "accepted": '),
        ],
        [/holds null/u, (line) => line.replace(/"accepted": "[0-9a-f]*"/u, '"accepted": null')],
        [
          /is not rfc-vectors\.NAME/u,
          (line) => line.replace('"id": "rfc-vectors.', '"id": "other.'),
        ],
        [
          /no integer/u,
          (line) => line.replace('"input": ', '"options": {"length": 1.5}, "input": '),
        ],
        [
          /not exactly one of refused and accepted/u,
          (line) => line.replace(/"accepted": "[0-9a-f]*", /u, ''),
        ],
        [/is accepted with no written/u, (line) => line.replace(/, "written": "[^"]*"/u, '')],
      ];
      for (const [says, breach] of breaches) {
        const directory = copy(source);
        const path = join(directory, 'rfc-vectors.json');
        const lines = readFileSync(path, 'utf8').split('\n');
        const before = lines[1] ?? '';
        lines[1] = breach(before);
        expect(lines[1], String(says)).not.toBe(before);
        writeFileSync(path, lines.join('\n'));
        const whole = runSuite(source, BYTES_FORMATS, judgeBytes);
        const report = runSuite(directory, BYTES_FORMATS, judgeBytes);
        expect(
          report.faults.map((f) => f.file),
          String(says),
        ).toEqual(['rfc-vectors.json']);
        expect(report.faults[0]?.fault, String(says)).toMatch(says);
        expect(report.failures, String(says)).toEqual([]);
        // A file's well-formed cases are still judged: only the breached one is not, unless the
        // breach is of the file itself.
        expect(whole.run - report.run, String(says)).toBeGreaterThan(0);
      }
    });

    it('a reason with the wrong position, and one the README does not list, are faults', () => {
      for (const refused of [
        { reason: 'LENGTH', index: 0 },
        { reason: 'CHARACTER' },
        { reason: 'DECODER' },
      ]) {
        const directory = copy(source);
        change(
          directory,
          'alphabets',
          (c) => refusal(c) !== undefined,
          (c) => ({ ...c, refused }),
        );
        const report = runSuite(directory, BYTES_FORMATS, judgeBytes);
        expect(report.faults.map((f) => f.file)).toEqual(['alphabets.json']);
      }
    });

    it('a declared capability skips exactly the cases it marks, and one marking none is idle', () => {
      const directory = copy(source);
      // A text of a lone surrogate, with an answer no library gives, so that asking it shows.
      const planted = change(
        directory,
        'alphabets',
        (c) => refusal(c)?.index !== undefined,
        (c) => ({ ...c, input: [0xd800], refused: { reason: 'PADDING', index: 0 } }),
      );
      const whole = runSuite(directory, BYTES_FORMATS, judgeBytes);
      expect(whole.failures.map((f) => f.id)).toEqual([planted]);
      expect(whole.skipped).toBe(0);
      expect(whole.idle).toEqual([]);

      const lacking = runSuite(directory, BYTES_FORMATS, judgeBytes, {
        [LONE_SURROGATES]: 'planted',
      });
      expect(lacking.failures).toEqual([]);
      expect(lacking.skipped).toBe(1);
      expect(lacking.run).toBe(whole.run - 1);
      expect(lacking.idle).toEqual([]);

      const idle = runSuite(directory, BYTES_FORMATS, judgeBytes, {
        [LONE_SURROGATES]: 'planted',
        [OCTETS]: 'planted, and the suite holds no octets',
      });
      expect(idle.idle).toEqual([OCTETS]);
      expect(idle.skipped).toBe(1);
    });

    it('a text of a lone surrogate within an accepted value marks the case', () => {
      const directory = copy(source);
      const planted = change(
        directory,
        'octets',
        (c) => text(c.accepted).length > 0,
        (c) => ({ ...c, accepted: [0x61, 0xd800] }),
      );
      const whole = runSuite(directory, BYTES_FORMATS, judgeBytes);
      expect(whole.faults).toEqual([]);
      expect(whole.failures.map((f) => f.id)).toEqual([planted]);
      const lacking = runSuite(directory, BYTES_FORMATS, judgeBytes, {
        [LONE_SURROGATES]: 'planted',
      });
      expect(lacking.failures).toEqual([]);
      expect(lacking.skipped).toBe(1);
    });

    it('a README stating no version, or one this reader does not read, refuses the suite', () => {
      const readme = readFileSync(join(source, 'README.md'), 'utf8');
      const line = 'The cases are written to version 2 of the case format.';
      expect(readme).toContain(line);
      for (const [planted, fault] of [
        ['', 'states no version of the case format'],
        ['The cases are written to version 3 of the case format.', 'states version 3'],
      ] as const) {
        const directory = copy(source);
        writeFileSync(join(directory, 'README.md'), readme.replace(line, planted));
        const report = runSuite(directory, BYTES_FORMATS, judgeBytes);
        expect(report.faults.map((f) => `${f.file}: ${f.fault}`)).toEqual([
          `README.md: ${fault}, and this reader reads version 2`,
        ]);
        expect(report.files).toBe(0);
        expect(report.run).toBe(0);
      }
      const directory = copy(source);
      rmSync(join(directory, 'README.md'));
      expect(runSuite(directory, BYTES_FORMATS, judgeBytes).faults.map((f) => f.fault)).toEqual([
        'there is none, and this reader reads version 2',
      ]);
    });

    it('a directory of no file, and one named as a file that is none, are faults', () => {
      const empty = mkdtempSync(join(tmpdir(), 'ltr8-bytes-planted-'));
      directories.push(empty);
      cpSync(join(source, 'README.md'), join(empty, 'README.md'));
      expect(runSuite(empty, BYTES_FORMATS, judgeBytes).faults.map((f) => f.fault)).toEqual([
        'the suite holds no .json file',
      ]);
      const directory = copy(source);
      cpSync(source, join(directory, 'nested.json'), { recursive: true });
      const report = runSuite(directory, BYTES_FORMATS, judgeBytes);
      expect(report.faults.map((f) => f.file)).toEqual(['nested.json']);
      expect(report.failures).toEqual([]);
    });
  });
}
