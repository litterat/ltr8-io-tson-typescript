// @ts-check
import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import importPlugin from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/dist-types/**',
      '.references/**',
      // Agent worktrees are whole checkouts of this repository; linting them doubles the tree.
      '.claude/worktrees/**',
      '**/node_modules/**',
      '**/coverage/**',
      // Workflow scripts run in the Workflow runtime against globals this project
      // neither declares nor should (agent, pipeline, parallel, log, args, budget).
      '.claude/workflows/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.js', '*.ts', '*.mjs', 'scripts/*.mjs', 'packages/*/*.ts'],
          // The generators and checkers under scripts/ are all linted through the default
          // project, and there are now more of them than the service admits by default. Raising
          // the ceiling costs a little lint time on files that carry no type information worth
          // building a project for; the alternative is a tsconfig per script.
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 20,
        },
        // This file is linted under the default project, which carries no Node types, so
        // import.meta.dirname types as `any` here even though it is a real Node 20.11+ API.
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      'import-x': importPlugin,
    },
    settings: {
      // Load-bearing. `no-restricted-paths` only fires when a specifier RESOLVES, and this
      // project's imports carry `.js` specifiers that point at `.ts` files. Without a
      // TypeScript-aware resolver every zone below silently passes, which is worse than
      // having no zones at all.
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: [
            'packages/*/tsconfig.json',
            'examples/*/tsconfig.json',
            'packages/*/src/source/tsconfig.json',
            'test/tsconfig.json',
          ],
          noWarnOnMultipleProjects: true,
        }),
      ],
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],

      // Layering. These replace the reference implementation's module system.
      //
      // They are stated OUTBOUND — what a directory may import — because that is the property
      // the design needs: a leaf is a leaf because of what it depends on, not because of who
      // depends on it. `target` names the restricted importers, `from` names what those
      // importers may not reach.
      'import-x/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              target: './packages/tson/src/unicode/**',
              from: './packages/tson/src/!(unicode)/**',
              message:
                'unicode/ holds Unicode Character Database properties and the algorithms over them; it must import nothing outside itself. Policy over them belongs in core/policy.ts.',
            },
            {
              target: './packages/tson/src/net/**',
              from: './packages/tson/src/!(net|unicode)/**',
              message:
                'net/ holds IDNA2008 and the Bidi rule over Unicode properties; it may import only itself and unicode/.',
            },
            {
              target: './packages/tson/src/tree/**',
              from: './packages/tson/src/!(tree|core|annotations|value)/**',
              message:
                'tree/ may import only itself, core/, annotations/ and value/. Its nodes carry wire annotations and host atom values; it must not reach the lexer, the event stream or the schema layer.',
            },
            {
              target: './packages/tson/src/schema/meta/**',
              from: [
                './packages/tson/src/!(core|annotations|schema)/**',
                './packages/tson/src/schema/!(meta)/**',
              ],
              message:
                'schema/meta/ may import only itself, core/ and annotations/. It names no compiler type, which is what lets the schema model ship to a browser that never compiles a schema.',
            },
            {
              target: './packages/tson/src/ast/**',
              from: './packages/tson/src/!(ast|core|lexer)/**',
              message:
                "ast/ may import only itself, core/ and the lexer's token types. It must not reach the event stream, the readers or the schema layer.",
            },
            {
              target: './packages/tson/src/compiler/**',
              from: './packages/tson/src/bind/**',
              message:
                'compiler/ must not import bind/. bind/encode.ts exposes toCoreValue so the resolver can merge on the wire record without reaching for a writer; keep that direction.',
            },
            {
              target: './packages/tson/src/json/**',
              from: [
                './packages/tson/src/lexer/**',
                './packages/tson/src/stream/**',
                './packages/tson/src/reader/**',
                './packages/tson/src/compiler/**',
                './packages/tson/src/tree/**',
                './packages/tson/src/write/**',
                './packages/tson/src/facade/**',
              ],
              message:
                'json/ is a stack of its own with no dependency on the TSON text encoding’s ' +
                'lexer, stream, reader, compiler, tree, writer or facade modules -- the TypeScript ' +
                'form of the reference’s "tson-json has no dependency on tson-compiler". It may ' +
                'use core/, io/, unicode/, atom/, base/, value/, schema/, link/, annotations/ and ' +
                'bind/.',
            },
          ],
        },
      ],
    },
  },
  {
    // Two libraries, each with one door. One module names the I-Regexp library and what TSON
    // calls its parts, and is what `./regex` publishes. The identifier code of `unicode/` is a
    // library with a surface of its own, `unicode/index.ts`, and nothing outside it reaches a
    // file behind that.
    files: ['packages/tson/src/**'],
    ignores: ['packages/tson/src/pattern/**', 'packages/tson/src/unicode/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@ltr8/iregex',
              message:
                'Only pattern/ may import @ltr8/iregex: it is the one door to the library, and what ./regex publishes.',
            },
          ],
          patterns: [
            {
              group: ['**/unicode/*', '!**/unicode/index.js'],
              message:
                'Import the identifier code through unicode/index.js: it is the surface of a library, and the files behind it are its own.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/tson/src/pattern/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/unicode/*', '!**/unicode/index.js'],
              message:
                'Import the identifier code through unicode/index.js: it is the surface of a library, and the files behind it are its own.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/tson/src/unicode/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@ltr8/iregex',
              message:
                'Only pattern/ may import @ltr8/iregex: it is the one door to the library, and what ./regex publishes.',
            },
          ],
        },
      ],
    },
  },
  {
    // The browser demo is plain JS against the DOM -- the one place in this repository that is
    // *supposed* to reach for browser globals, which `packages/tson` itself never may.
    files: ['examples/**'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      globals: {
        document: 'readonly',
        performance: 'readonly',
        TextEncoder: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        process: 'readonly',
      },
    },
  },
  {
    files: ['**/*.config.ts', 'scripts/**'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      // Build scripts run under Node and may use its globals. The library itself may not, which
      // is why these are granted here rather than globally.
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
      },
    },
  },
);
