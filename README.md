<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/orcheng-bpm-lockup-dark-en.svg">
    <img src="docs/brand/orcheng-bpm-lockup-light-en.svg" width="460" alt="Orcheng BPM — BPMN 2.0 · DMN 1.6 · Dynamic Form Modeling Toolchain">
  </picture>
</p>

# Orcheng BPM

English | [简体中文](README.zh-CN.md)

[![Stars](https://img.shields.io/github/stars/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/stargazers)
[![Forks](https://img.shields.io/github/forks/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/network/members)
[![Contributors](https://img.shields.io/github/contributors/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/graphs/contributors)
[![Commit Activity](https://img.shields.io/github/commit-activity/m/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/commits)
[![Release](https://img.shields.io/github/v/release/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/releases)
[![Issues](https://img.shields.io/github/issues/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/issues)

**Orcheng BPM** is the web-based modeling toolchain of the [Orcheng](https://github.com/anyilanxin/orcheng) ecosystem — a **pnpm + turbo** monorepo built with **Vite 8** and **TypeScript 6**, providing **33 independently versioned `@orcheng/*` packages** covering:

- **BPMN 2.0 modeling** (`@orcheng/bpmn-js`): full process modeler / viewer / navigated viewer built on `diagram-js ^15`, with events, tasks, gateways, subprocesses & drill-down planes, compensation semantics, pools & lanes, horizontal / vertical layout switching, element colors, undo / redo, properties panel, behaviors, element templates, linting, and byte-exact XML round-trip.
- **DMN 1.6 decision modeling** (`@orcheng/dmn-js`): DRD canvas, DecisionService containers, multi-view expression editors (decision tables, literal expressions, boxed expressions), direct editing, properties panel, floating toolbar, and DMN XML round-trip.
- **Dynamic forms** (`@orcheng/form-js` family): zero-dependency schema & stateless validation engine, **Vue 3** (`element-plus`) and **React** (`antd 6`) renderers with consistent behavior, and a drag-and-drop visual designer.
- **Element template suite** (`@orcheng/element-template-*`): Monaco-based template editor, chooser, icon renderer, live read-only minimap preview, and interactive template designer.
- **FEEL expression toolchain & shared infrastructure**: analyzer, builtins, editor, linter, Lezer grammar, trilingual i18n (`zh-CN` / `zh-TW` / `en`), shared properties-panel foundation (built with Vite 8 native Oxc Preact JSX — **zero Babel**), and shared kernel utilities.

**Why Orcheng BPM?**

- **Open standards** — [BPMN 2.0.2](https://www.omg.org/spec/BPMN/2.0.2) and [DMN 1.6](https://www.omg.org/spec/DMN/1.6) modeling with lossless XML round-trip (`moddle-xml 13`).
- **Ready to embed** — self-contained ESM / CJS bundles with TypeScript declarations; works in Node and modern bundlers out of the box.
- **Classpath Exception** — in-house core packages use `GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0`, so independent applications of any license can link and call them freely; ecosystem & extension packages are MIT.
- **Modern, lightweight toolchain** — unified Vite 8 (`transformWithOxc` for Preact JSX, zero Babel dependencies), TypeScript 6.0.3, `vue-tsc` 3.4.5, and automated Node smoke tests (`pnpm smoke`).
- **Three instantiation flavors** — `Modeler`, `NavigatedViewer`, and `Viewer` enforce read-only capabilities at the DI layer, not only in the UI.
- **Complete reference apps** — runnable Vue 3 / React examples for BPMN (`:5177`), Dynamic Forms (`:5178`), and DMN (`:5179`).

## Repository Structure

```text
orcheng-bpm/
├── packages/
│   ├── bpmn/       # BPMN 2.0 modeler, toolbar, properties panel, templates, behaviors, linting (11 packages)
│   ├── dmn/        # DMN 1.6 modeler, toolbar, properties panel, moddle extensions (4 packages)
│   ├── form/       # Dynamic form engine, Vue 3 / React renderers, visual designer (4 packages)
│   ├── template/   # Element template chooser, icon renderer, editor, preview, designer (5 packages)
│   └── common/     # Shared kernel utils, i18n, properties panel base, FEEL toolchain (9 packages)
├── examples/
│   ├── bpmn-example/   # Vue 3 BPMN integration example + TemplateLab (port 5177)
│   ├── form-example/   # Dual Vue 3 + React form renderer & designer example (port 5178)
│   └── dmn-example/    # Vue 3 DMN integration example (port 5179)
├── docs/
│   ├── brand/          # Official Orcheng squircle-O logo marks and lockups (light/dark, EN/ZH)
│   ├── standard/       # BPMN 2.0.2 & DMN 1.6 specification references
│   └── user-guide/     # Bilingual user guides index
├── licenses/           # Full license texts (MIT / GPL-2.0 / CLASSPATH-EXCEPTION-2.0)
└── scripts/smoke.mjs   # Built artifact smoke test suite
```

## Packages (33 Packages)

Packages use independent `YYYY.MM.N` versions. Versions below reflect the [v2026.12.30](https://github.com/anyilanxin/orcheng-bpm/releases/tag/v2026.12.30) release baseline.

### BPMN Domain (`packages/bpmn/`)

| Package | Version | Description | License |
| --- | --- | --- | --- |
| `@orcheng/bpmn-js` | `2026.12.12` | BPMN 2.0 modeler / viewer core (TypeScript, `diagram-js ^15`) | GPL-2.0-with-CE |
| `@orcheng/bpmn-js-toolbar` | `2026.12.3` | Floating canvas toolbar plugin (colors, undo/redo, zoom, layout toggle, host slots) | GPL-2.0-with-CE |
| `@orcheng/bpmn-js-properties-panel` | `2026.12.4` | BPMN & Orcheng extension properties panel | MIT |
| `@orcheng/bpmn-js-behaviors` | `2026.12.3` | Default Orcheng extension modeling behaviors | MIT |
| `@orcheng/bpmn-js-element-templates` | `2026.12.4` | Element template support for BPMN | MIT |
| `@orcheng/element-templates-json-schema` | `2026.12.3` | Element template JSON Schema | MIT |
| `@orcheng/element-templates-validator` | `2026.12.4` | Element template validator (pure ESM standalone output) | MIT |
| `@orcheng/extract-process-variables` | `2026.12.3` | Process variable extraction utility | MIT |
| `@orcheng/linting` | `2026.12.3` | BPMN linting core & canvas integration module | MIT |
| `@orcheng/bpmnlint-plugin-orcheng-compat` | `2026.12.3` | Orcheng compatibility bpmnlint rules plugin (65 rules) | MIT |
| `@orcheng/orcheng-bpmn-moddle` | `2026.12.3` | Orcheng BPMN extension metamodel (`http://anyilanxin.com/orcheng/schema/bpmn/1.0`) | MIT |

### DMN Domain (`packages/dmn/`)

| Package | Version | Description | License |
| --- | --- | --- | --- |
| `@orcheng/dmn-js` | `2026.12.5` | DMN 1.6 DRD canvas & multi-view expression editor (`table-js` decision tables, literal, boxed) | GPL-2.0-with-CE |
| `@orcheng/dmn-js-toolbar` | `2026.12.4` | Floating DMN canvas toolbar plugin (colors, undo/redo, zoom, host slots) | GPL-2.0-with-CE |
| `@orcheng/dmn-js-properties-panel` | `2026.12.5` | DMN & Orcheng extension properties panel | MIT |
| `@orcheng/orcheng-dmn-moddle` | `2026.12.4` | Orcheng DMN extension metamodel (`http://anyilanxin.com/orcheng/schema/dmn/1.0`) | MIT |

### Dynamic Form Domain (`packages/form/`)

| Package | Version | Description | License |
| --- | --- | --- | --- |
| `@orcheng/form-js` | `2026.12.3` | Zero-dependency form schema, validation engine, and canonical serializer | GPL-2.0-with-CE |
| `@orcheng/form-js-vue` | `2026.12.3` | Vue 3 form renderer (`element-plus`) | GPL-2.0-with-CE |
| `@orcheng/form-js-react` | `2026.12.3` | React form renderer (`antd 6`, API-aligned with Vue renderer) | GPL-2.0-with-CE |
| `@orcheng/form-js-designer` | `2026.12.3` | Visual drag-and-drop form designer with embedded preview (`sortablejs`) | GPL-2.0-with-CE |

### Element Template Domain (`packages/template/`)

| Package | Version | Description | License |
| --- | --- | --- | --- |
| `@orcheng/element-template-chooser` | `2026.12.4` | Injects template groups into change / append / create menus | MIT |
| `@orcheng/element-template-icon-renderer` | `2026.12.3` | Renders custom icons declared in element templates | MIT |
| `@orcheng/element-template-editor` | `2026.12.7` | Monaco-based JSON editor for element templates | GPL-2.0-with-CE |
| `@orcheng/element-template-preview` | `2026.12.8` | Read-only single-card template preview with minimap and properties panel | MIT |
| `@orcheng/element-template-designer` | `2026.12.8` | Interactive element template designer (Monaco + live minimap + properties panel) | MIT |

### Common & FEEL Toolchain (`packages/common/`)

| Package | Version | Description | License |
| --- | --- | --- | --- |
| `@orcheng/kernel-shared` | `2026.12.3` | Shared utilities and SVG helpers between BPMN and DMN kernels | GPL-2.0-with-CE |
| `@orcheng/bpm-i18n` | `2026.12.4` | Trilingual i18n dictionaries (`zh-CN` / `zh-TW` / `en`) for BPMN & DMN | GPL-2.0-with-CE |
| `@orcheng/properties-panel` | `2026.12.4` | Shared Preact-based properties panel foundation (Oxc JSX, zero Babel) | MIT |
| `@orcheng/expression-analyzer` | `2026.12.3` | FEEL expression static analyzer | MIT |
| `@orcheng/expression-builtins` | `2026.12.3` | FEEL built-in function definitions | MIT |
| `@orcheng/expression-editor` | `2026.12.3` | CodeMirror 6 FEEL expression editor | MIT |
| `@orcheng/expression-lint` | `2026.12.3` | FEEL expression linter | MIT |
| `@orcheng/lang-expression` | `2026.12.3` | CodeMirror language support for FEEL | MIT |
| `@orcheng/lezer-expression` | `2026.12.3` | Lezer grammar & parser for FEEL | MIT |

## Getting Started

### Local Development

Prerequisites: **Node.js >= 20** and **pnpm 10+**.

```bash
pnpm install
pnpm dev                              # BPMN Vue 3 example + TemplateLab (http://localhost:5177)
pnpm --filter form-example dev        # Form Vue 3 + React dual example (http://localhost:5178)
pnpm --filter dmn-example dev         # DMN Vue 3 example (http://localhost:5179)

pnpm typecheck                        # type-check all packages & examples (TS 6 + vue-tsc 3)
pnpm build                            # build all library packages & examples
pnpm smoke                            # Node smoke tests on built ESM/CJS artifacts & round-trips
```

### Usage as npm Packages

#### BPMN 2.0 Modeler / Viewer

```ts
import { Modeler, NavigatedViewer, Viewer } from '@orcheng/bpmn-js';
import 'diagram-js/assets/diagram-js.css';
import '@orcheng/bpmn-js/styles';

const modeler = new Modeler({ container: '#canvas' });
await modeler.importXML(xml);
const { xml: out } = await modeler.saveXML({ format: true });

// Read-only flavors enforce restrictions at the DI layer, not only in the UI
new NavigatedViewer({ container }); // read-only + pan/zoom
new Viewer({ container });          // pure viewing
```

#### DMN 1.6 Modeler

```ts
import { Modeler } from '@orcheng/dmn-js';
import 'diagram-js/assets/diagram-js.css';
import '@orcheng/dmn-js/styles';

const dmn = new Modeler({ container: '#dmn-canvas' });
await dmn.importXML(dmnXml);
const { xml: out } = await dmn.saveXML({ format: true });
```

#### Dynamic Forms (Vue 3 / React)

```ts
import { FormEngine } from '@orcheng/form-js';
// Vue 3 renderer:   import { FormRenderer } from '@orcheng/form-js-vue';
// React renderer:   import { FormRenderer } from '@orcheng/form-js-react';
// Visual designer:  import { FormDesigner } from '@orcheng/form-js-designer';

const result = FormEngine.validate(schema, data);
```

### Key Capabilities

- **Preview / edit modes** — `mode: 'preview'` option or runtime `modeler.setMode('preview')`, emitting `mode.changed` for host UI synchronization.
- **Element colors** — `modeling.setColor(element, { fill?, stroke? })`, persisted as `bioc:fill` / `bioc:stroke` DI attributes across both BPMN and DMN XML.
- **Horizontal / vertical layout** — switch whole BPMN pool orientation with a single command, XML round-trip stable.
- **Subprocess drill-down planes** — native multi-plane navigation in BPMN without clearing the command stack, so undo/redo spans across planes.
- **Compensation & event semantics** — automatic `CompensationBehavior` maintaining directional `Association` (`One`) and `isForCompensation`, strict rules, and aligned properties panel entries.
- **Extension namespaces** — unified in-house scheme (`http://anyilanxin.com/orcheng/schema/<domain>/1.0`); additional business namespaces injectable via `moddleExtensions`.
- **Pluggable modules** — toolbar (`@orcheng/bpmn-js-toolbar`, `@orcheng/dmn-js-toolbar`), properties panels, behaviors, linting, and element templates wire in via `additionalModules`.

## Ecosystem & Related Links

- **Orcheng Engine** — [anyilanxin/orcheng](https://github.com/anyilanxin/orcheng): distributed BPMN 2.0 process orchestration engine
- **Orcheng Modeler** — [anyilanxin/orcheng-modeler](https://github.com/anyilanxin/orcheng-modeler): Tauri 2 desktop BPMN / DMN modeling app powered by `@orcheng/*`
- **Releases** — [GitHub Releases](https://github.com/anyilanxin/orcheng-bpm/releases) (latest: [v2026.12.30](https://github.com/anyilanxin/orcheng-bpm/releases/tag/v2026.12.30))
- **Changelog** — [CHANGELOG.md](./CHANGELOG.md) | [CHANGELOG.zh-CN.md](./CHANGELOG.zh-CN.md)
- **User Guide** — [docs/user-guide/README.md](./docs/user-guide/README.md)
- **Examples** — [`examples/bpmn-example`](./examples/bpmn-example) · [`examples/dmn-example`](./examples/dmn-example) · [`examples/form-example`](./examples/form-example)
- **Brand Assets** — [`docs/brand/`](./docs/brand/) (official Orcheng squircle-O logo marks and lockups)

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=anyilanxin/orcheng-bpm&type=Date)](https://star-history.com/#anyilanxin/orcheng-bpm&Date)

## License

**Default license: MIT** — 22 packages and header-less files (markdown / JSON / assets) are licensed under MIT.
**GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0** — the following **11 in-house core / renderer / i18n packages** carry GPL-2.0 with the Classpath Exception (modified or extended versions of these libraries must stay open under GPL with source, while independent modules linking or calling them are free to use any license):

- BPMN: `@orcheng/bpmn-js`, `@orcheng/bpmn-js-toolbar`
- DMN: `@orcheng/dmn-js`, `@orcheng/dmn-js-toolbar`
- Form: `@orcheng/form-js`, `@orcheng/form-js-vue`, `@orcheng/form-js-react`, `@orcheng/form-js-designer`
- Template: `@orcheng/element-template-editor`
- Common: `@orcheng/kernel-shared`, `@orcheng/bpm-i18n`

Full license texts are stored in [`licenses/`](./licenses/) (`MIT.txt`, `GPL-2.0.txt`, `CLASSPATH-EXCEPTION-2.0.txt`). Root attribution is in [NOTICE](./NOTICE) (`Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)`).

### Compliance Feedback & Disclaimer

- Third-party copyright and attribution headers are preserved verbatim and must not be removed.
- If you discover any license, attribution, or compliance issue, please open a [GitHub Issue](https://github.com/anyilanxin/orcheng-bpm/issues/new) or email `anyilanxin@aliyun.com`.
- This software is provided "as is", without warranty of any kind, intended for lawful modeling use only.
