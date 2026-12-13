# 2026-12-14

> packages version: vscode-extension@1.0.43, language-service@1.0.26, mcp-server@1.0.15

features:

1. prefixed component member paths in component diagnostics ([63d054d](https://github.com/qingkuai-js/language-features/commit/63d054d))
2. normalized union slot contexts for parent content ([4810da4](https://github.com/qingkuai-js/language-features/commit/4810da4))
3. aligned simulated tag completions with emmet ([efe89eb](https://github.com/qingkuai-js/language-features/commit/efe89eb))
4. supported short built-in tag abbreviations in completions ([f9878b4](https://github.com/qingkuai-js/language-features/commit/f9878b4))

fixes:

1. removed duplicate type parameter insertion in generic component checks ([f1da891](https://github.com/qingkuai-js/language-features/commit/f1da891))
2. dropped the duplicated `(parameter)` kind in readonly binding hover ([93e25ce](https://github.com/qingkuai-js/language-features/commit/93e25ce))

others:

1. removed the `qingkuai.typescriptDiagnosticsExplain` setting ([4148b8f](https://github.com/qingkuai-js/language-features/commit/4148b8f))
2. raised the qingkuai peer requirement to `>=1.0.106` and upgraded the workspace dependency to 1.0.106 ([1a1944a](https://github.com/qingkuai-js/language-features/commit/1a1944a))

# 2026-12-06

> packages version: vscode-extension@1.0.42, language-service@1.0.25, mcp-server@1.0.14

features:

1. supported slot contracts declared in the component `Meta`: slot context types, `name` and `DeclareSlot` / `DeclareSlots` contracts participate in completion, hover and navigation ([25b10e4](https://github.com/qingkuai-js/language-features/commit/25b10e4))
2. supported slot navigation across components: `<slot>` and `#slot` navigate in both directions, the whole `name` attribute is covered, and slot names resolve to their declared contract ([4e00d7c](https://github.com/qingkuai-js/language-features/commit/4e00d7c), [cea09ef](https://github.com/qingkuai-js/language-features/commit/cea09ef), [53edac6](https://github.com/qingkuai-js/language-features/commit/53edac6), [a88515c](https://github.com/qingkuai-js/language-features/commit/a88515c))
3. showed a readonly binding hint when hovering a context identifier, using the context identifier positions added in qingkuai 1.0.105 ([2083a1e](https://github.com/qingkuai-js/language-features/commit/2083a1e))
4. improved component tag completions and navigation ([e19e0f7](https://github.com/qingkuai-js/language-features/commit/e19e0f7))
5. inserted the matching `<lang-js>` / `<lang-ts>` script block for auto imports ([d81241d](https://github.com/qingkuai-js/language-features/commit/d81241d))
6. rejected type exports from component instances ([815c1db](https://github.com/qingkuai-js/language-features/commit/815c1db))

fixes:

1. kept tsserver usable when the qingkuai script kind changes ([1ca50bf](https://github.com/qingkuai-js/language-features/commit/1ca50bf))
2. closed embedded TS blocks correctly after a type alias without a semicolon ([988d254](https://github.com/qingkuai-js/language-features/commit/988d254))
3. skipped code lenses on the component `Meta` contract ([2576e1e](https://github.com/qingkuai-js/language-features/commit/2576e1e))
4. showed slot context properties when hovering slot outlet attributes ([1ff144f](https://github.com/qingkuai-js/language-features/commit/1ff144f))
5. avoided crashing on slots without a context parameter ([7b2a701](https://github.com/qingkuai-js/language-features/commit/7b2a701))
6. kept component export definitions navigable ([a60bf92](https://github.com/qingkuai-js/language-features/commit/a60bf92))
7. aligned references with TypeScript ([763391c](https://github.com/qingkuai-js/language-features/commit/763391c))
8. kept the insertion index anchored within a single flush ([8772cb0](https://github.com/qingkuai-js/language-features/commit/8772cb0))
9. re-exported `Setter` from the adapters entry ([00e2bfc](https://github.com/qingkuai-js/language-features/commit/00e2bfc))

docs:

1. synchronized the bundled MCP docs with qingkuai 1.0.105: `DeclareSlot` / `DeclareSlots`, read-only context identifiers and error codes 1076/1077 are searchable from the bundled corpus ([b0d0f26](https://github.com/qingkuai-js/language-features/commit/b0d0f26))

tests:

1. covered `DeclareSlots` slot contracts ([d94d6b2](https://github.com/qingkuai-js/language-features/commit/d94d6b2))
2. made the export navigation e2e assertions path-separator agnostic on Windows ([478e188](https://github.com/qingkuai-js/language-features/commit/478e188))

others:

1. converted hover ranges in the adapter, removed the unused testing environment flag and dropped the unused component info lookup from definitions ([e29597f](https://github.com/qingkuai-js/language-features/commit/e29597f), [d5bf234](https://github.com/qingkuai-js/language-features/commit/d5bf234), [179ca82](https://github.com/qingkuai-js/language-features/commit/179ca82))
2. raised the qingkuai peer requirement to `>=1.0.105` for context identifier positions and upgraded the workspace dependency to 1.0.105 ([4e00d7c](https://github.com/qingkuai-js/language-features/commit/4e00d7c), [fa48bff](https://github.com/qingkuai-js/language-features/commit/fa48bff))
3. required release tags to point at `main` ([6b0cd8f](https://github.com/qingkuai-js/language-features/commit/6b0cd8f))
4. pinned `mcp-publisher` to v1.8.7 for the registry OIDC audience ([74763a1](https://github.com/qingkuai-js/language-features/commit/74763a1))

# 2026-11-01

> packages version: vscode-extension@1.0.41, language-service@1.0.24, mcp-server@1.0.13

features:

1. bundled only the agent reference layer in the MCP server: the corpus shrinks from 128 pages (about 1.0 MB) to 64 pages (about 372 KB), resource URIs are flattened from `docs://agent/basic/forms.md` to `docs://basic/forms.md`, search results no longer carry the `layer` field, and the bundled docs describe the English and Chinese corpora without the layer wording ([cd76ea9](https://github.com/qingkuai-js/language-features/commit/cd76ea9))

others:

1. release workflow: synced `server.json` with the package version and published the MCP server to the registry, authenticating with GitHub OIDC, skipping versions the registry already has and pinning `mcp-publisher` to v1.7.2, and shortened the release title with a fixed link text ([dcd18d4](https://github.com/qingkuai-js/language-features/commit/dcd18d4), [d07ddb3](https://github.com/qingkuai-js/language-features/commit/d07ddb3), [834f13f](https://github.com/qingkuai-js/language-features/commit/834f13f))

# 2026-11-01

> packages version: vscode-extension@1.0.40, language-service@1.0.24, mcp-server@1.0.12

features:

1. followed the whole `extends` chain as `tsconfig.json` does: a config file inherited by another config file is applied too, options are applied from the farthest ancestor to the current file, a chain pointing back to a file already visited is cut off with a warning, and a missing or invalid target ends the chain while the layers already read stay in effect ([b2423c1](https://github.com/qingkuai-js/language-tools/commit/b2423c1))

docs:

1. documented the `extends` chain in the bundled MCP server docs, for both bodies and agent digests in English and Chinese ([b2423c1](https://github.com/qingkuai-js/language-tools/commit/b2423c1))

tests:

1. covered a three-level `extends` chain and a chain that points back to a visited file in the configuration e2e cases ([b2423c1](https://github.com/qingkuai-js/language-tools/commit/b2423c1))

# 2026-10-31

> packages version: vscode-extension@1.0.39, language-service@1.0.23, mcp-server@1.0.11

features:

1. inherited configuration for the language service: the nearest `.qingkuairc` is searched up the parent directories and `extends` is supported, resolved relative to the current file, one level only, overridden by the current file and ignored with a warning when the target is missing or not a valid JSON object ([8403468](https://github.com/qingkuai-js/language-tools/commit/8403468))

fixes:

1. refreshed configuration caches when a `.qingkuairc` or its `extends` target changes: the language service tracks the files behind each cache entry and reports the affected configuration directories, and the client watches `extends` targets so an edit re-resolves in place, clearing everything when several directories are affected ([4d9cec3](https://github.com/qingkuai-js/language-tools/commit/4d9cec3))

docs:

1. documented the `extends` option and its rules in the bundled MCP server docs, for both bodies and agent digests in English and Chinese ([f7a645b](https://github.com/qingkuai-js/language-tools/commit/f7a645b))

tests:

1. covered configuration resolution (inheritance, single level, overriding, invalid targets, recovery after create, change and delete), `tsconfig` without TS inputs and `jsconfig` `checkJs`, added `waitForNoErrors` and `waitForNoMatchingDiagnostics` helpers so "no error" expectations observe a window instead of checking once, and made the runner fail on `.only`, empty windows and vacuous clean checks ([8403468](https://github.com/qingkuai-js/language-tools/commit/8403468), [f7a645b](https://github.com/qingkuai-js/language-tools/commit/f7a645b), [3d9402c](https://github.com/qingkuai-js/language-tools/commit/3d9402c), [cf6aafc](https://github.com/qingkuai-js/language-tools/commit/cf6aafc), [56bae32](https://github.com/qingkuai-js/language-tools/commit/56bae32), [0231de4](https://github.com/qingkuai-js/language-tools/commit/0231de4), [16524a1](https://github.com/qingkuai-js/language-tools/commit/16524a1), [ff7cdbf](https://github.com/qingkuai-js/language-tools/commit/ff7cdbf), [20cf4ac](https://github.com/qingkuai-js/language-tools/commit/20cf4ac))
2. added payload checks: the `./config` entry must load standalone without bare package imports and the packed client must keep prettier as a dynamic import, both enforced on macOS and Windows in CI ([f7a645b](https://github.com/qingkuai-js/language-tools/commit/f7a645b), [cbddd2b](https://github.com/qingkuai-js/language-tools/commit/cbddd2b), [3d775f4](https://github.com/qingkuai-js/language-tools/commit/3d775f4))

others:

1. cut the extension activation cost by loading prettier on demand, importing only the `config` subpath, and building the language server and the extension host as separate bundles with a dedicated config chunk ([1e3601a](https://github.com/qingkuai-js/language-tools/commit/1e3601a))

# 2026-10-29

> packages version: mcp-server@1.0.10, language-service@1.0.22

fixes:

1. declared `@vscode/emmet-helper` as a runtime dependency: the entry statically imports it, so loading the package from outside this workspace failed with `ERR_MODULE_NOT_FOUND` ([5172e81](https://github.com/qingkuai-js/language-tools/commit/5172e81))
2. passed enum members for the compiler's `reactivityMode` and `whitespace` options, as `qingkuai@1.0.104` exposes them as enums instead of string literal unions ([cb8dcc6](https://github.com/qingkuai-js/language-tools/commit/cb8dcc6))

docs:

1. synchronized the bundled MCP server agent docs and refined its working protocol ([ac0b859](https://github.com/qingkuai-js/language-tools/commit/ac0b859))

others:

1. upgraded qingkuai to 1.0.104 ([cb8dcc6](https://github.com/qingkuai-js/language-tools/commit/cb8dcc6))

# 2026-10-24

> packages version: vscode-extension@1.0.37

fixes:

1. restored the prettier yaml plugin in the packaged payload: prettier reads an extensionless `.prettierrc` through its YAML loader, so 1.0.36 could not resolve the client language config in any project that has one, failing diagnostics, inlay hints, code lens, document color, formatting and the MCP format tool ([b19a5ea](https://github.com/qingkuai-js/language-tools/commit/b19a5ea))

# 2026-10-24

> packages version: vscode-extension@1.0.36, language-service@1.0.21, mcp-server@1.0.9
>
> note: vscode-extension@1.0.36 is unusable, its payload is missing `prettier/plugins/yaml.mjs` — upgrade to 1.0.37

features:

1. reused the host typescript as the compiler implementation so the extension no longer ships typescript ([614e2dc](https://github.com/qingkuai-js/language-tools/commit/614e2dc))
2. added a typescript picker and a status bar item showing the version in use ([614e2dc](https://github.com/qingkuai-js/language-tools/commit/614e2dc))

fixes:

1. fixed a crash in the typescript plugin when source position mapping fails ([614e2dc](https://github.com/qingkuai-js/language-tools/commit/614e2dc))

tests:

1. added macOS and Windows e2e workflows and a packed payload smoke test, and filtered noise from the e2e output ([614e2dc](https://github.com/qingkuai-js/language-tools/commit/614e2dc), [9ab82e1](https://github.com/qingkuai-js/language-tools/commit/9ab82e1), [f0be540](https://github.com/qingkuai-js/language-tools/commit/f0be540))

others:

1. slimmed the packaged payload, upgraded qingkuai to 1.0.103 and pinned pnpm to 9.15.9 ([614e2dc](https://github.com/qingkuai-js/language-tools/commit/614e2dc), [ff7d957](https://github.com/qingkuai-js/language-tools/commit/ff7d957))

# 2026-10-11

> packages version: vscode-extension@1.0.35, language-service@1.0.20

fixes:

1. guarded null dereferences in the language service adapters and settled failed ipc requests with an error envelope so plugin requests never hang ([c45ffb0](https://github.com/qingkuai-js/language-tools/commit/c45ffb0))
2. fixed dead invalid-value highlighting on attribute values: the end of both `=` sub-rules now requires a `(?<!=)` guard and the invalid character class excludes `>` so it no longer swallows the tag closing ([bbba97e](https://github.com/qingkuai-js/language-tools/commit/bbba97e))

tests:

1. added an e2e test suite for syntax highlighting (TextMate grammar) ([bbba97e](https://github.com/qingkuai-js/language-tools/commit/bbba97e))
2. removed outdated language-server tests ([8b747cf](https://github.com/qingkuai-js/language-tools/commit/8b747cf))

# 2026-10-07

> packages version: language-service@1.0.19, mcp-server@1.0.8
>
> both packages republish their previous versions' content with workspace `catalog:` dependencies resolved to real specifiers — the 1.0.18 and 1.0.7 manifests shipped unresolved `catalog:` versions and cannot be installed

fixes:

1. re-exported `FileReferenceOptions` from the adapters entry to silence the rollup-plugin-dts warning ([7d2e26f](https://github.com/qingkuai-js/language-tools/commit/7d2e26f))

# 2026-10-07

> packages version: language-service@1.0.18, mcp-server@1.0.7, vscode-extension@1.0.34

features:

1. enhanced `Meta` component contract handling in content processing and added diagnostics for unknown members, exported contracts and generic external types ([c5f1951](https://github.com/qingkuai-js/language-tools/commit/c5f1951))
2. implemented document indexing and search in the MCP server ([f0d236f](https://github.com/qingkuai-js/language-tools/commit/f0d236f))
3. added `requireReactivityMark` configuration option ([590af9c](https://github.com/qingkuai-js/language-tools/commit/590af9c))

fixes:

1. fixed import statements not being updated when renaming files ([0bc6ef2](https://github.com/qingkuai-js/language-tools/commit/0bc6ef2))
2. discarded stale language feature responses on document version changes and sent versioned `publishDiagnostics` ([c4fa8b5](https://github.com/qingkuai-js/language-tools/commit/c4fa8b5))
3. fixed missing bracket colorization on jsdoc braces inside embedded script blocks ([871acc3](https://github.com/qingkuai-js/language-tools/commit/871acc3))
4. fixed kebab-case component file names suggesting wrong casing (`a-child.qk` now suggests `AChild`) ([6e8df9e](https://github.com/qingkuai-js/language-tools/commit/6e8df9e))
5. fixed relative path resolution in `resolveFilePath` and reference aggregation for component exports ([af06fe6](https://github.com/qingkuai-js/language-tools/commit/af06fe6))
6. fixed inverted `findAncestorUntil` matching and component return detection for block-bodied arrow functions ([9cd8eaa](https://github.com/qingkuai-js/language-tools/commit/9cd8eaa))
7. initialized file versions from a unique `INITIAL_VERSION` constant instead of zero ([34e40e9](https://github.com/qingkuai-js/language-tools/commit/34e40e9))

refactor:

1. moved custom formatting options in `.prettierrc` from the nested `qingkuai` key to the top level ([d31e17c](https://github.com/qingkuai-js/language-tools/commit/d31e17c))
2. removed the `shorthandDerivedDeclaration` configuration option ([1a25bc1](https://github.com/qingkuai-js/language-tools/commit/1a25bc1))
3. adopted `vscode-languageserver-textdocument` for text document handling ([f43c54a](https://github.com/qingkuai-js/language-tools/commit/f43c54a))

docs:

1. synchronized MCP server agent docs to the latest documentation ([fd5f17a](https://github.com/qingkuai-js/language-tools/commit/fd5f17a), [5253426](https://github.com/qingkuai-js/language-tools/commit/5253426))

tests:

1. added an e2e test suite for the vscode extension with per-run workspace isolation and workspace-ready signaling ([ea130f0](https://github.com/qingkuai-js/language-tools/commit/ea130f0))
2. switched slot fixtures to TS script blocks so semantic type errors are reported ([76334dd](https://github.com/qingkuai-js/language-tools/commit/76334dd))
3. fixed assertion offsets and annotated instance types in fixtures, clearing all known-bug markers ([ebfe7e1](https://github.com/qingkuai-js/language-tools/commit/ebfe7e1))
4. covered unimported workspace component suggestions and asserted accepting one writes the embedded script block and import statement ([6e8df9e](https://github.com/qingkuai-js/language-tools/commit/6e8df9e))

others:

1. downgraded `typescript` to 6.0.2 for compatibility ([aa6e899](https://github.com/qingkuai-js/language-tools/commit/aa6e899))

# 2026-08-15

> packages version: vscode-extension@1.0.33

docs:

1. updated mcp-server documentation to the latest `qingkuai@1.0.91` docs ([d745140](https://github.com/qingkuai-js/language-tools/commit/d745140))

# 2026-08-15

> packages version: vscode-extension@1.0.32

fixes:

1. retried MCP server registration when the launch entry is delayed ([d6fe35d](https://github.com/qingkuai-js/language-tools/commit/d6fe35d))
2. cached config resolution and preserved defaults on `extends` ([4417362](https://github.com/qingkuai-js/language-tools/commit/4417362))

refactor:

1. simplified compile result caching and removed stale cache handling ([150644d](https://github.com/qingkuai-js/language-tools/commit/150644d))
2. inlined `@modelcontextprotocol/sdk` into `mcp-server` and added JSON support ([e6fb61f](https://github.com/qingkuai-js/language-tools/commit/e6fb61f))

# 2026-08-12

> packages version: vscode-extension@1.0.31

features:

1. added package path resolution and enhanced hover tip functionality ([7e94403](https://github.com/qingkuai-js/language-tools/commit/7e94403))

fixes:

1. preserved existing extra file extensions when registering `.qk` ([acf73aa](https://github.com/qingkuai-js/language-tools/commit/acf73aa))

refactor:

1. simplified hover tip logic and enhanced file path handling ([aef3d30](https://github.com/qingkuai-js/language-tools/commit/aef3d30))
2. migrated `mcp-server` from experimental `@modelcontextprotocol/server` to the stable SDK ([4263467](https://github.com/qingkuai-js/language-tools/commit/4263467))
3. enhanced `createConfigResolver` to accept a default configuration ([3cdb721](https://github.com/qingkuai-js/language-tools/commit/3cdb721))
4. updated adapter imports and created adapter functions for `fs` and `path` ([d441ff2](https://github.com/qingkuai-js/language-tools/commit/d441ff2))

others:

1. renamed adapter constants for consistency across modules ([a0badc2](https://github.com/qingkuai-js/language-tools/commit/a0badc2))

# 2026-08-05

> packages version: vscode-extension@1.0.30

features:

1. added inlay hint support for reactivity status and TypeScript script blocks ([3baaf44](https://github.com/qingkuai-js/language-tools/commit/3baaf44))
2. implemented `resolveFilePath` import path resolution ([5164c75](https://github.com/qingkuai-js/language-tools/commit/5164c75))
3. added `getIdentifierDescriptionsMap` function to extract identifier descriptions ([f9e8f7d](https://github.com/qingkuai-js/language-tools/commit/f9e8f7d))
4. added `selfCloseEmptySlot` prettier configuration option ([0607b6b](https://github.com/qingkuai-js/language-tools/commit/0607b6b))
5. added global attribute descriptions for embedded language tags ([b4c4b90](https://github.com/qingkuai-js/language-tools/commit/b4c4b90))
6. added `allowConstReactive` configuration option and updated related components and documentation ([a404d9f](https://github.com/qingkuai-js/language-tools/commit/a404d9f), [8c7b9d0](https://github.com/qingkuai-js/language-tools/commit/8c7b9d0))

fixes:

1. fixed `.qk` files not being recognized by the ts server and connection timeout on restart ([f4f50bf](https://github.com/qingkuai-js/language-tools/commit/f4f50bf))
2. fixed file count confusion caused by proxy applied before state initialization ([0e01b29](https://github.com/qingkuai-js/language-tools/commit/0e01b29))
3. forced close of warmup files and stopped related configuration file watchers ([489b86d](https://github.com/qingkuai-js/language-tools/commit/489b86d))
4. included `js/ts` configuration changes in config cache cleaning triggers ([cbd764b](https://github.com/qingkuai-js/language-tools/commit/cbd764b))
5. downgraded `prettier` to 3.5.3 ([d823cd2](https://github.com/qingkuai-js/language-tools/commit/d823cd2))
6. fixed `usage` string formatting and added `src` attribute description ([ee277d1](https://github.com/qingkuai-js/language-tools/commit/ee277d1))

refactor:

1. unified `qingkuai` config resolution with `extends` support ([4be2ca7](https://github.com/qingkuai-js/language-tools/commit/4be2ca7))
2. consolidated type re-exports into entry files ([291630e](https://github.com/qingkuai-js/language-tools/commit/291630e))
3. consolidated config cache cleaning and diagnostic refresh logic ([4087e70](https://github.com/qingkuai-js/language-tools/commit/4087e70))
4. consolidated disposable management and removed config watchers ([3df4746](https://github.com/qingkuai-js/language-tools/commit/3df4746))
5. migrated to `pnpm catalogs` for centralized dependency management ([aa068ec](https://github.com/qingkuai-js/language-tools/commit/aa068ec))
6. enhanced type confirmation and module resolution ([d7706af](https://github.com/qingkuai-js/language-tools/commit/d7706af))
7. improved component info extraction and module resolution ([64fb367](https://github.com/qingkuai-js/language-tools/commit/64fb367))
8. optimized definition retrieval logic and condition checks ([c56f50b](https://github.com/qingkuai-js/language-tools/commit/c56f50b))
9. renamed `hoverHintReactiveStatus` / `hoverTipReactiveStatus` config options for consistency ([a8adfd1](https://github.com/qingkuai-js/language-tools/commit/a8adfd1), [aa5946e](https://github.com/qingkuai-js/language-tools/commit/aa5946e))

others:

1. updated dependency versions and constrained `vscode-languageserver-types` < 3.18.0 ([e5e482b](https://github.com/qingkuai-js/language-tools/commit/e5e482b), [aa4de09](https://github.com/qingkuai-js/language-tools/commit/aa4de09))
2. added `.npmrc` to exclude links from lockfile and restored workspace links ([b4535fc](https://github.com/qingkuai-js/language-tools/commit/b4535fc), [6791a6a](https://github.com/qingkuai-js/language-tools/commit/6791a6a))
3. excluded `qingkuai-language-service` source files from the vscode package via `.vscodeignore` ([ddf5679](https://github.com/qingkuai-js/language-tools/commit/ddf5679))
4. renamed schema options to match implementation ([248d740](https://github.com/qingkuai-js/language-tools/commit/248d740))
5. updated `reactivity` and dynamic component documentation ([694bd76](https://github.com/qingkuai-js/language-tools/commit/694bd76))

# 2026-07-14

> packages version: vscode-extension@1.0.19

features:

1. added inlay hint support for compiler-inferred reactivity status of identifiers ([09cbbc7](https://github.com/qingkuai-js/language-tools/commit/09cbbc7), [dc6f83c](https://github.com/qingkuai-js/language-tools/commit/dc6f83c))

# 2026-07-06

> packages version: mcp-server@1.0.6, vscode-extension@1.0.18

fixes:

1. fixed MCP server crash when parsing docs without YAML front matter, and syntax check not returning error messages ([a70f12a](https://github.com/qingkuai-js/language-tools/commit/a70f12a))

# 2026-06-21

> packages version: vscode-extension@1.0.17, qingkuai@1.0.82, qingkuai-mcp-server@1.0.5

features and fixes:

1. removed invalid `#for` directive completion suggestions
2. added language feature implementation for the `#scope` directive
3. updated MCP server documentation files

# 2026-05-30

> packages version: vscode-extension@1.0.16, qingkuai@1.0.70, qingkuai-mcp-server@1.0.4

features and fixes:

1. adapted language features to Qingkuai's JS/TS parser migration to TypeScript
2. synchronized MCP server reference documentation content ([f596eae](https://github.com/qingkuai-js/language-tools/commit/f596eae))
3. fixed incorrect hover type information on component tags ([bcaea79](https://github.com/qingkuai-js/language-tools/commit/bcaea79))
4. improved extension initialization performance when reading workspace configuration ([1a88a26](https://github.com/qingkuai-js/language-tools/commit/1a88a26))

# 2026-05-19

> packages version: vscode-extension@1.0.14, qingkuai@1.0.67

features:

1. refactored `&dom` auto-completion to use `&handle` instead (supports completion on component tags)
2. added language features for component exports to keep `find definition`/`find references` behavior consistent with `esm` modules in `js/ts`

# 2026-05-04

> packages version: vscode-extension@1.0.13, qingkuai-mcp-server@1.0.3

features and fixes:

1. improved MCP server instruction-following behavior during project initialization
2. fixed formatter not working on Windows and an extension initialization error when a default formatter is configured

# 2026-04-28

> packages version: vscode-extension@1.0.11, qingkuai@1.0.65, qingkuai-mcp-server@1.0.2

features and fixes:

1. added the MCP server package
2. fixed incorrect component tag highlighting
3. fixed incorrect highlighting for `source.qk` code blocks in Markdown caused by `Vue` extension grammar injection

# 2026-04-07

> packages version: vscode-extension@1.0.8, language-service@1.0.17, qingkuai@1.0.59

refactor and fixes:

1. moved language-service type declarations into `qingkuai/language-service` instead of `typescript-plugin-qingkuai`
2. fixed incorrect parameter names in generated export results for JavaScript projects
3. fixed curly braces not being auto-inserted when a compile directive is followed by `=`
4. trigger completion suggestions for available slot names when typing `=` to complete a `#slot` directive value

# 2026-04-06

> packages version: vscode-extension@1.0.7, language-service@1.0.16, qingkuai@1.0.58

fix some known issues:

1. fixed a language-service crash caused by incorrect source locations reported by the qingkuai compiler for generic parameter errors
2. fixed qingkuai package type declarations being mistakenly excluded by `.vscodeignore`
3. filtered redundant internal type information from hover content
4. updated `#slot` directive hover documentation to match the current syntax

# 2026-04-06

> packages version: vscode-extension@1.0.7, language-service@1.0.15

major update:

1. improved build workflow and packaging stability for local publishing and release output
2. added formatter support for component tags with generic parameters to preserve type arguments during formatting

# 2026-04-06

> packages version: vscode-extension@1.0.6, language-service@1.0.14

fix some known issues:

1. the compiler intrinsics `raw`, `reactive` and `shallow` can accept no argument, modify the first argument types as optional
2. the type declaration of `props` intrinsic identifier has not been wrapped with `Readonly`

# 2026-04-05

> packages version: vscode-extension@1.0.5, language-service@1.0.12

major update:

1. optimized qk file export type definitions and generic inference behavior
2. added two language-service diagnostics: `GlobalTypeIsNonObject` and `ExternalGlobalTypeWithGenerics`
3. improved component global type analysis for both TypeScript and JSDoc declarations, including external global-type generic checks
4. language-service diagnostics now support documentation URLs via `codeDescription`
5. improved completion and hover filtering for preserved internal utility identifiers
6. refactored qk content edit/index-map synchronization to remove legacy `exportValueSourceRange` coupling
7. unified typescript-plugin log channel forwarding between typescript-plugin and language-server
8. fixed implementation/reference result filtering to avoid dropping valid source locations

# 2026-04-04

> packages versions: vscode-extension@1.0.4

fix some known issues:

1. typescript plugin: fixed incorrect ScriptInfo modification for js/ts files when refreshing diagnostics

# 2026-04-02

> packages version: vscode-extension@1.0.3

fix some known issues:

1. vscode extension: completed compatibility adaptation for the refactored qingkuai compiler workflow
2. vscode extension: improved tsserver / typescript-plugin activation flow in qingkuai workspaces
3. language server: fixed formatter runtime plugin resolution to ensure QingKuai files can be formatted correctly

# 2026-03-04

> packages version: qingkuai@1.0.54, language-service@1.0.10

major update:

1. completed compatibility adaptation for the refactored qingkuai compiler
2. synchronized language-service parsing/compile bridge behavior with new compiler outputs
3. updated vscode-extension and typescript-plugin integration points to match the new compiler workflow

# 2025-11-24

> packages version: qingkuai@1.0.52

fix some known issues:

1. language service (caused by qingkuai compiler): the source index of the value of #key directive is not recorded in check mode, see: [Commit 3c4a39b](https://github.com/qingkuai-js/qingkuai/commit/3c4a39b4de179995c7cd89b1242d1a34a5bfb9c0)

# 2025-06-04

> packages version: vscode-extension@1.0.2, language-service@1.0.8

fix some known issues:

1. language service: do not give completion suggestions when the trigger character is value end wrapper char
2. language service: auto insert end tag when parent node has the same tag and does not has the matched end tag(recursive)
3. language service (caused by qingkuai compiler): incorrect event name to extract type, see: [Commit 2ecbcd9](https://github.com/qingkuai-js/qingkuai/commit/2ecbcd943c0de5a413c92270907ef4ad684f49cb)
4. language service: It is unreliable to determine whether an attribute is of Boolean type merely by relying on the description data of the attribute. An additional fixed record mechanism is added.

# 2025-05-30

> packages version: vscode-extension@1.0.1

fix some known issues:

1. language service (caused by qingkuai compiler): incorrect intermidiate code of inline event argument name: $arg, see: [Commit a195f48](https://github.com/qingkuai-js/qingkuai/commit/a195f4875d82bcb91c60955d7401005b610e234b)

# 2025-05-28

> packages version: vscode-extension@1.0.0

complete the development of the basic functions
