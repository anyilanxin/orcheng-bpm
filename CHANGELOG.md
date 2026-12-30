English | [简体中文](CHANGELOG.zh-CN.md)

# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/), and entries follow the repository's commit convention (`feat` / `fix` / `refactor` / `perf`).

## [v2026.12.30] - 2026-12-30

First official GitHub Release of the `orcheng-bpm` monorepo. Because all 33 `@orcheng/*` packages are independently versioned using the `YYYY.MM.N` scheme, only the **7 packages** with runtime, build-pipeline, or dependency changes are bumped and republished to npm in this release; the remaining **26 packages** keep their current npm versions.

### Published Package Updates (7 bumped)

| Package | Previous | New | Summary |
|---|---|---|---|
| `@orcheng/bpmn-js` | `2026.12.11` | **`2026.12.12`** | Fix compensation/event semantics (`isForCompensation`, directional `Association` arrows, `CompensationBehavior`, `LinkCatchBehavior`, replace-menu predicates); adapt `moddle-xml` `13.0.0` (`Writer.toXML().xml`); upgrade `bpmn-moddle` `10.4.0`, `diagram-js` `15.30.1`, `typescript` `6.0.3`, `vite` `8.4.6`; unify copyright notices |
| `@orcheng/bpmn-js-properties-panel` | `2026.12.3` | **`2026.12.4`** | Fix `CompensationProps` (`WaitForCompletion` default `true`, filter `CallActivity` without compensation boundary, `flowElements` null guard), `TimerUtil` operator precedence, `InputOutputUtil`, `ExecutionListener`, `ErrorProps`/`EscalationProps` hints, `PanelHeaderProvider` multiple-event titles; remove Babel in favor of Vite 8 native Oxc Preact JSX |
| `@orcheng/bpmn-js-element-templates` | `2026.12.3` | **`2026.12.4`** | Update `bindingTypes.js` to use `KUNNG_INPUT_TYPE` (`orcheng:input`); remove Babel in favor of Vite 8 native Oxc Preact JSX |
| `@orcheng/element-templates-validator` | `2026.12.3` | **`2026.12.4`** | Strip CJS `module.exports` from `standaloneOrchengValidator.js` so it emits pure ESM without `module is not defined` browser errors |
| `@orcheng/properties-panel` | `2026.12.3` | **`2026.12.4`** | Remove Babel (`@babel/*`, `vite-plugin-babel`, `babel-plugin-inline-react-svg`, `babel-plugin-module-resolver`) and migrate to Vite 8 native `transformWithOxc` Preact JSX + pure Vite SVG plugin; unify copyright & LICENSE |
| `@orcheng/dmn-js` | `2026.12.4` | **`2026.12.5`** | Adapt `moddle-xml` `13.0.0` (`DmnWriter` reads `Writer.toXML().xml`, update `moddle-xml.d.ts`); unify copyright notices & NOTICE |
| `@orcheng/dmn-js-properties-panel` | `2026.12.4` | **`2026.12.5`** | Remove Babel in favor of Vite 8 native Oxc Preact JSX |

### Unchanged Package Version Matrix (26 unchanged)

| Domain | Package | Version |
|---|---|---|
| BPMN | `@orcheng/bpmn-js-behaviors` | `2026.12.3` |
| BPMN | `@orcheng/bpmn-js-toolbar` | `2026.12.3` |
| BPMN | `@orcheng/bpmnlint-plugin-orcheng-compat` | `2026.12.3` |
| BPMN | `@orcheng/element-templates-json-schema` | `2026.12.3` |
| BPMN | `@orcheng/extract-process-variables` | `2026.12.3` |
| BPMN | `@orcheng/linting` | `2026.12.3` |
| BPMN | `@orcheng/orcheng-bpmn-moddle` | `2026.12.3` |
| DMN | `@orcheng/dmn-js-toolbar` | `2026.12.4` |
| DMN | `@orcheng/orcheng-dmn-moddle` | `2026.12.4` |
| Form | `@orcheng/form-js` | `2026.12.3` |
| Form | `@orcheng/form-js-designer` | `2026.12.3` |
| Form | `@orcheng/form-js-react` | `2026.12.3` |
| Form | `@orcheng/form-js-vue` | `2026.12.3` |
| Template | `@orcheng/element-template-chooser` | `2026.12.4` |
| Template | `@orcheng/element-template-designer` | `2026.12.8` |
| Template | `@orcheng/element-template-editor` | `2026.12.7` |
| Template | `@orcheng/element-template-icon-renderer` | `2026.12.3` |
| Template | `@orcheng/element-template-preview` | `2026.12.8` |
| Common | `@orcheng/bpm-i18n` | `2026.12.4` |
| Common | `@orcheng/expression-analyzer` | `2026.12.3` |
| Common | `@orcheng/expression-builtins` | `2026.12.3` |
| Common | `@orcheng/expression-editor` | `2026.12.3` |
| Common | `@orcheng/expression-lint` | `2026.12.3` |
| Common | `@orcheng/kernel-shared` | `2026.12.3` |
| Common | `@orcheng/lang-expression` | `2026.12.3` |
| Common | `@orcheng/lezer-expression` | `2026.12.3` |

### Repository-Wide Changes (since previous npm releases)

- **Fixed**: Compensation, event semantics, and properties-panel P0–P2 defects in `@orcheng/bpmn-js` and `@orcheng/bpmn-js-properties-panel` (`362468c`).
- **Changed**: Upgraded workspace toolchain & compatible dependencies (`#56`, `#57`): `moddle-xml` `13.0.0`, `bpmn-moddle` `10.4.0`, `dmn-moddle` `12.3.0`, `diagram-js` `15.30.1`, `preact` `11.3.0`, `element-plus` `2.14.10`, `@codemirror/view` `6.44.5`, `@lezer/common` `1.5.7`, `@lezer/lr` `1.4.14`, `@carbon/icons` `11.94.0`, `uuid` `13.0.2`, `vite` `8.4.6`, `typescript` `6.0.3`, `vue-tsc` `3.4.5`.
- **Changed**: Removed the entire Babel devDependency chain across 4 packages (net `-202` transitive packages in `node_modules`) by migrating to Vite 8 native `transformWithOxc` Preact JSX and a pure Vite SVG plugin (`#57`).
- **Changed**: Unified all repository copyright headers, banners, smoke assertions, and license files to `Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)` (`d6b9290`, `1bbcd3a`).
- **Added**: GitHub org CLA workflow (`cla.yml` with automatic `CLA Signed` / `CLA Required` labels), CodeQL, Dependency Review, and Dependabot weekly scanning (`0451b5f`, `5cb1396`, `58779cc`, `bc149cf`).
- **Known Upstream Constraints**: TypeScript 7.x is blocked by `@volar/typescript` peer `<7`; `inferno` 10.x is blocked by `table-js@9.4.0` peer `^5.0.5`.

### Previous Highlights Included in the Monorepo Baseline

- **DMN 2026.12.4** (`97f2ccc`): Full audit refactor across `@orcheng/dmn-js`, `@orcheng/dmn-js-properties-panel`, `@orcheng/dmn-js-toolbar`, `@orcheng/orcheng-dmn-moddle`, and `@orcheng/bpm-i18n` — removed 615 KB `IconSet.ts` (`dmn-js.es.js` 1.55 MB → 972 KB), introduced `RequirementSpec` / `ExpressionRegistry`, aligned DMN XSD (`namespace`, default `name='DRD'`, `orcheng:inputVariable`, BKM `variable`, `COLLECT` aggregation), added `DirectEditingModule` + `TextAnnotation` auto-association.
- **Element Template Packages** (`5c335bf`, `e535b14`, `31d1963`, `c1af71b`): Added `@orcheng/element-template-chooser` (`2026.12.4`), `@orcheng/element-template-icon-renderer` (`2026.12.3`), `@orcheng/element-template-editor` (`2026.12.7`), `@orcheng/element-template-preview` (`2026.12.8`), and `@orcheng/element-template-designer` (`2026.12.8`).

## [Unreleased]

### Fixed（@orcheng/bpmn-js 2026.12.6）

- Comprehensive overhaul of connection routing, rendering and orthogonal snapping in `@orcheng/bpmn-js` (commit `d5a1396`); package bumped to `2026.12.6` (supersedes `2026.12.5`, which was mis-published with a leaked `workspace:` dependency protocol and has been deprecated).

### Changed

- Unified every in-house namespace onto the `http://anyilanxin.com/orcheng/schema/<domain>/<version>` scheme: the BPMN extension namespace is now `http://anyilanxin.com/orcheng/schema/bpmn/1.0`; the DMN extension namespace is `http://anyilanxin.com/orcheng/schema/dmn/1.0` (the engine-side and modeler-side forms previously diverged — they now agree, so orcheng-prefixed DMN attributes survive the modeler-to-engine round trip); the default DMN target namespace is `http://anyilanxin.com/orcheng/schema/dmn`; the modeler marker namespace is `http://anyilanxin.com/orcheng/schema/modeler/1.0`; and the element-templates JSON schema `$id` is `http://anyilanxin.com/orcheng/schema/element-templates/1.0`. Standard OMG and bpmn.io namespaces are untouched. Documents carrying the previous in-house namespace forms are no longer recognized.
- All publishable packages bumped to the unified `2026.12.3` (supersedes the 2026.12.2 line; the seven packages with content changes are the two moddle descriptors, the JSON schema, dmn-js, dmn-js-toolbar, linting and bpmn-js).
- Project renamed **Kunpeng → Orcheng** throughout: the npm scope `@kunpeng-io/*` is now `@orcheng/*` (published packages resume from a unified `2026.12.2`), and package names carrying the brand follow suit — `@orcheng/orcheng-bpmn-moddle`, `@orcheng/orcheng-dmn-moddle`, `@orcheng/bpmnlint-plugin-orcheng-compat`, and `@orcheng/bpm-i18n` (the i18n package published under its current repository name). The old `@kunpeng-io` scope is left frozen on npm.
- BPMN / DMN extension namespace moved from `http://anyilanxin.com/schema/kunpeng/1.0` to `http://anyilanxin.com/schema/orcheng/1.0` (attribute prefix `orcheng:`), aligned with the engine side. Diagrams exported by earlier versions are no longer recognized by the new toolchain.
- Internal renames across the codebase: class and module names, file and directory names, identifiers, i18n strings and documentation all drop the old brand in favor of Orcheng.

## [0.1.0] - 2026-10-23

Initial release: a web-based BPMN 2.0 modeling toolchain — a full-featured process modeler plus metamodel extensions, properties panels, a FEEL expression toolchain and Vue 3 integration examples, managed as a pnpm + turbo monorepo.

### Added

**Modeler core**

- BPMN 2.0 modeler / viewer core (`@orcheng/bpmn-js`): events, tasks, gateways, subprocesses, pools & lanes, connections and labels
- Three instantiation flavors — `Modeler` (full modeling), `NavigatedViewer` (read-only + canvas navigation), `Viewer` (pure viewing); editing services are wired per flavor, so programmatic paths are restricted as well, not just the UI
- Preview / edit modes — `mode: 'preview'` option or runtime `modeler.setMode('preview')`, with a `mode.changed` event for host UI sync
- Element colors — `modeling.setColor`, stored as `bioc:fill` / `bioc:stroke` DI attributes and round-tripped through XML
- Horizontal / vertical layout — switch the whole model between horizontal and vertical pools with a single command, XML round-trip stable
- Undo / redo, connection and label editing, standard BPMN 2.0 XML import / export round-trip, and SVG export
- Built-in Chinese (zh-CN) UI; injectable dictionaries for any language
- Model utilities as public exports — `is` / `isAny` / `getBusinessObject` / `getLabel` / `setLabel` and friends
- Self-contained ESM / CJS bundles with complete TypeScript declarations — usable in Node and bundlers out of the box

**Metamodels & namespaces**

- Orcheng BPMN extension metamodel shipped built-in (`@orcheng/orcheng-bpmn-moddle`); further business namespaces injectable via `moddleExtensions`, round-trip lossless
- BPMN semantic model extensions (`@orcheng/bpmn-moddle`)

**Properties panel & templates**

- BPMN properties panel (`@orcheng/bpmn-js-properties-panel`) on a shared properties-panel foundation (`@orcheng/properties-panel`)
- Element templates (`@orcheng/bpmn-js-element-templates`) with JSON schema and validator packages (`@orcheng/element-templates-json-schema`, `@orcheng/element-templates-validator`)
- Process variable extraction (`@orcheng/extract-process-variables`)
- Behavior extensions and linting integration (`@orcheng/bpmn-js-behaviors`, `@orcheng/linting`)

**Expression toolchain**

- FEEL expression toolchain: analyzer, builtins, editor and lint (`@orcheng/expression-analyzer`, `-builtins`, `-editor`, `-lint`)
- Expression language support and Lezer grammar (`@orcheng/lang-expression`, `@orcheng/lezer-expression`)

**Examples & repository**

- Vue 3 integration example — toolbar, properties panel, element colors, import / export
- pnpm + turbo monorepo (workspace `packages/*/*` + `examples/*`), Vite lib builds, TypeScript type checks, and a Node smoke test of the built artifacts (`pnpm smoke`)
- Bilingual `docs/user-guide/` index reserved as the home for upcoming how-to guides (one `topic.md` / `topic.zh-CN.md` pair per topic; each guide is brief prose plus pointers to the full files and directories)
- Dual licensing: the modeler core (`@orcheng/bpmn-js`) under GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0, all remaining packages (including `@orcheng/orcheng-bpmn-moddle`) under MIT
- License layout: short root `LICENSE` + `NOTICE` + full texts under `licenses/`; the modeler core carries its own `LICENSE` + `NOTICE` + `licenses/` set, and every npm package ships its own `LICENSE`
