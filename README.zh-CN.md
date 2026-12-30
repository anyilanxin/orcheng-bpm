<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/orcheng-bpm-lockup-dark-zh.svg">
    <img src="docs/brand/orcheng-bpm-lockup-light-zh.svg" width="460" alt="Orcheng BPM — Web 端 BPMN 2.0 · DMN 1.6 · 动态表单建模工具链">
  </picture>
</p>

# Orcheng BPM

[English](README.md) | 简体中文

[![Stars](https://img.shields.io/github/stars/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/stargazers)
[![Forks](https://img.shields.io/github/forks/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/network/members)
[![Contributors](https://img.shields.io/github/contributors/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/graphs/contributors)
[![Commit Activity](https://img.shields.io/github/commit-activity/m/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/commits)
[![Release](https://img.shields.io/github/v/release/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/releases)
[![Issues](https://img.shields.io/github/issues/anyilanxin/orcheng-bpm?style=flat-square&logo=github)](https://github.com/anyilanxin/orcheng-bpm/issues)

**Orcheng BPM** 是 [Orcheng](https://github.com/anyilanxin/orcheng) 生态的 Web 端建模工具链——基于 **pnpm + turbo** 管理的 monorepo（**Vite 8 + TypeScript 6** 构建），提供 **33 个独立发版的 `@orcheng/*` 包**，完整覆盖以下五大域：

- **BPMN 2.0 流程建模**（`@orcheng/bpmn-js`）：基于 `diagram-js ^15` 的流程建模器 / 查看器 / 导航查看器，涵盖事件、任务、网关、展开与折叠子流程（多平面下钻）、补偿语义、池与泳道、水平 / 垂直布局切换、元素颜色、撤销重做、属性面板、缺省行为集、元素模板、流程校验与字节级 XML 往返。
- **DMN 1.6 决策建模**（`@orcheng/dmn-js`）：DRD 决策需求图画布、`DecisionService` 容器、多视图表达式编辑器（决策表 / 字面表达式 / Boxed 五族表达式）、双击直编、属性面板、悬浮工具栏与 DMN XML 往返。
- **动态表单引擎**（`@orcheng/form-js` 家族）：零运行时依赖的统一 Schema 与无状态校验内核、行为键序一致的 **Vue 3**（`element-plus`）与 **React**（`antd 6`）双渲染器、以及带内嵌预览的可视化拖拽设计器。
- **元素模板包族**（`@orcheng/element-template-*`）：模板选择菜单、图标渲染器、基于 Monaco 的模板编辑器、单卡只读缩略图预览器与交互式模板设计器。
- **FEEL 表达式工具链与公共基础设施**：静态分析、内建函数、编辑器、校验、Lezer 语法、简/繁/英三语国际化、共享属性面板基座（Vite 8 原生 Oxc Preact JSX，**零 Babel 依赖**）与两内核共享工具包。

**为什么选择 Orcheng BPM？**

- **开放标准**：遵循 [BPMN 2.0.2](https://www.omg.org/spec/BPMN/2.0.2) 与 [DMN 1.6](https://www.omg.org/spec/DMN/1.6) 规范，基于 `moddle-xml 13` 实现无损 XML 往返。
- **开箱即用**：ESM / CJS 双格式自包含产物与完整 TypeScript 类型声明，Node 与现代打包器零配置接入。
- **Classpath 例外协议**：自研内核/渲染/国际化包采用 `GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0`，任意许可证的业务应用均可自由链接调用；其余生态与扩展包为 MIT。
- **现代轻量工具链**：全仓统一 Vite 8（Oxc 原生 JSX 转译，彻底移除 Babel）、TypeScript 6.0.3、`vue-tsc` 3.4.5 与 Node 产物冒烟校验（`pnpm smoke`）。
- **三种实例化形态**：`Modeler` / `NavigatedViewer` / `Viewer` 在 DI 注入层隔离编辑能力，不只是 UI 隐藏。
- **完整示例工程**：内置 BPMN（`:5177`）、动态表单双框架对照（`:5178`）、DMN（`:5179`）三个可运行示例。

## 仓库结构

```text
orcheng-bpm/
├── packages/
│   ├── bpmn/       # BPMN 2.0 建模器、工具栏、属性面板、模板、行为、校验（11 个包）
│   ├── dmn/        # DMN 1.6 建模器、工具栏、属性面板、moddle 扩展（4 个包）
│   ├── form/       # 动态表单内核、Vue 3 / React 渲染器、可视化设计器（4 个包）
│   ├── template/   # 元素模板选择器、图标渲染、编辑器、预览、设计器（5 个包）
│   └── common/     # 内核共享工具、三语 i18n、属性面板基座、FEEL 工具链（9 个包）
├── examples/
│   ├── bpmn-example/   # Vue 3 BPMN 接入示例 + TemplateLab 模板实验室（端口 5177）
│   ├── form-example/   # Vue 3 + React 双框架表单渲染与设计器对照示例（端口 5178）
│   └── dmn-example/    # Vue 3 DMN 接入示例（端口 5179）
├── docs/
│   ├── brand/          # 官方 Orcheng 方弧 O Logo 单形与锁版资产（明暗×中英）
│   ├── standard/       # BPMN 2.0.2 / DMN 1.6 规范参考资料
│   └── user-guide/     # 双语用户指南索引
├── licenses/           # 完整许可文本（MIT / GPL-2.0 / CLASSPATH-EXCEPTION-2.0）
└── scripts/smoke.mjs   # 构建产物 Node 冒烟测试套件
```

## 包一览（共 33 个包）

仓库内各包采用独立 `YYYY.MM.N` 版本号管理。下方版本对应 [v2026.12.30](https://github.com/anyilanxin/orcheng-bpm/releases/tag/v2026.12.30) 正式发布基线。

### BPMN 域（`packages/bpmn/`）

| 包名 | 版本 | 说明 | 协议 |
| --- | --- | --- | --- |
| `@orcheng/bpmn-js` | `2026.12.12` | BPMN 2.0 建模器 / 查看器内核（TypeScript，`diagram-js ^15`） | GPL-2.0-with-CE |
| `@orcheng/bpmn-js-toolbar` | `2026.12.3` | 悬浮画布工具栏插件（颜色、撤销重做、缩放、布局切换、宿主槽位） | GPL-2.0-with-CE |
| `@orcheng/bpmn-js-properties-panel` | `2026.12.4` | BPMN 与 Orcheng 扩展属性面板 | MIT |
| `@orcheng/bpmn-js-behaviors` | `2026.12.3` | Orcheng 扩展缺省行为集 | MIT |
| `@orcheng/bpmn-js-element-templates` | `2026.12.4` | BPMN 元素模板集成 | MIT |
| `@orcheng/element-templates-json-schema` | `2026.12.3` | 元素模板 JSON Schema 定义 | MIT |
| `@orcheng/element-templates-validator` | `2026.12.4` | 元素模板校验器（纯 ESM 独立输出） | MIT |
| `@orcheng/extract-process-variables` | `2026.12.3` | 流程变量提取工具 | MIT |
| `@orcheng/linting` | `2026.12.3` | BPMN 校验核心与画布集成模块 | MIT |
| `@orcheng/bpmnlint-plugin-orcheng-compat` | `2026.12.3` | Orcheng 兼容规则插件（65 条规则） | MIT |
| `@orcheng/orcheng-bpmn-moddle` | `2026.12.3` | Orcheng BPMN 扩展元模型（`http://anyilanxin.com/orcheng/schema/bpmn/1.0`） | MIT |

### DMN 域（`packages/dmn/`）

| 包名 | 版本 | 说明 | 协议 |
| --- | --- | --- | --- |
| `@orcheng/dmn-js` | `2026.12.5` | DMN 1.6 DRD 画布与多视图表达式编辑器（`table-js` 决策表 / 字面 / Boxed） | GPL-2.0-with-CE |
| `@orcheng/dmn-js-toolbar` | `2026.12.4` | 悬浮 DMN 画布工具栏插件（颜色、撤销重做、缩放、宿主槽位） | GPL-2.0-with-CE |
| `@orcheng/dmn-js-properties-panel` | `2026.12.5` | DMN 与 Orcheng 扩展属性面板 | MIT |
| `@orcheng/orcheng-dmn-moddle` | `2026.12.4` | Orcheng DMN 扩展元模型（`http://anyilanxin.com/orcheng/schema/dmn/1.0`） | MIT |

### 动态表单域（`packages/form/`）

| 包名 | 版本 | 说明 | 协议 |
| --- | --- | --- | --- |
| `@orcheng/form-js` | `2026.12.3` | 零依赖表单 Schema、无状态校验内核与规范序列化 | GPL-2.0-with-CE |
| `@orcheng/form-js-vue` | `2026.12.3` | Vue 3 表单渲染器（`element-plus`） | GPL-2.0-with-CE |
| `@orcheng/form-js-react` | `2026.12.3` | React 表单渲染器（`antd 6`，与 Vue 版同形 API） | GPL-2.0-with-CE |
| `@orcheng/form-js-designer` | `2026.12.3` | 可视化拖拽表单设计器（`sortablejs` + 内嵌预览） | GPL-2.0-with-CE |

### 元素模板域（`packages/template/`）

| 包名 | 版本 | 说明 | 协议 |
| --- | --- | --- | --- |
| `@orcheng/element-template-chooser` | `2026.12.4` | 向更改 / 追加 / 创建弹框注入模板分组 | MIT |
| `@orcheng/element-template-icon-renderer` | `2026.12.3` | 渲染元素模板声明的自定义图标 | MIT |
| `@orcheng/element-template-editor` | `2026.12.7` | 基于 Monaco 的元素模板 JSON 编辑器 | GPL-2.0-with-CE |
| `@orcheng/element-template-preview` | `2026.12.8` | 单卡只读模板预览（浮动可折叠缩略图 + 属性面板） | MIT |
| `@orcheng/element-template-designer` | `2026.12.8` | 交互式元素模板设计器（Monaco + 实时缩略图 + 属性面板） | MIT |

### 通用与 FEEL 工具链（`packages/common/`）

| 包名 | 版本 | 说明 | 协议 |
| --- | --- | --- | --- |
| `@orcheng/kernel-shared` | `2026.12.3` | BPMN / DMN 两内核共享工具与 SVG 辅助 | GPL-2.0-with-CE |
| `@orcheng/bpm-i18n` | `2026.12.4` | BPMN / DMN 简繁英三语国际化词典（`zh-CN` / `zh-TW` / `en`） | GPL-2.0-with-CE |
| `@orcheng/properties-panel` | `2026.12.4` | 通用 Preact 属性面板基座（Vite 8 Oxc JSX，零 Babel） | MIT |
| `@orcheng/expression-analyzer` | `2026.12.3` | FEEL 表达式静态分析 | MIT |
| `@orcheng/expression-builtins` | `2026.12.3` | FEEL 内建函数定义 | MIT |
| `@orcheng/expression-editor` | `2026.12.3` | CodeMirror 6 FEEL 表达式编辑器 | MIT |
| `@orcheng/expression-lint` | `2026.12.3` | FEEL 表达式校验 | MIT |
| `@orcheng/lang-expression` | `2026.12.3` | CodeMirror FEEL 语言支持 | MIT |
| `@orcheng/lezer-expression` | `2026.12.3` | FEEL Lezer 语法与解析器 | MIT |

## 快速开始

### 本地开发

环境要求：**Node.js >= 20**、**pnpm 10+**。

```bash
pnpm install
pnpm dev                              # BPMN Vue 3 示例 + 模板实验室（http://localhost:5177）
pnpm --filter form-example dev        # 表单 Vue 3 + React 双框架对照示例（http://localhost:5178）
pnpm --filter dmn-example dev         # DMN Vue 3 示例（http://localhost:5179）

pnpm typecheck                        # 全仓类型检查（TypeScript 6 + vue-tsc 3）
pnpm build                            # 构建全部组件包与示例
pnpm smoke                            # 构建产物 Node 冒烟与契约校验
```

### 作为 npm 包接入

#### BPMN 2.0 建模器 / 查看器

```ts
import { Modeler, NavigatedViewer, Viewer } from '@orcheng/bpmn-js';
import 'diagram-js/assets/diagram-js.css';
import '@orcheng/bpmn-js/styles';

const modeler = new Modeler({ container: '#canvas' });
await modeler.importXML(xml);
const { xml: out } = await modeler.saveXML({ format: true });

// 只读形态在 DI 层裁掉编辑服务，程序化路径同样受限
new NavigatedViewer({ container }); // 只读 + 画布拖拽/缩放导航
new Viewer({ container });          // 纯查看
```

#### DMN 1.6 建模器

```ts
import { Modeler } from '@orcheng/dmn-js';
import 'diagram-js/assets/diagram-js.css';
import '@orcheng/dmn-js/styles';

const dmn = new Modeler({ container: '#dmn-canvas' });
await dmn.importXML(dmnXml);
const { xml: out } = await dmn.saveXML({ format: true });
```

#### 动态表单（Vue 3 / React）

```ts
import { FormEngine } from '@orcheng/form-js';
// Vue 3 渲染器：  import { FormRenderer } from '@orcheng/form-js-vue';
// React 渲染器：  import { FormRenderer } from '@orcheng/form-js-react';
// 可视化设计器：  import { FormDesigner } from '@orcheng/form-js-designer';

const result = FormEngine.validate(schema, data);
```

### 核心特性

- **预览 / 编辑双模式**：构造项 `mode: 'preview'` 或运行期 `modeler.setMode('preview')`，派发 `mode.changed` 事件供宿主联动。
- **元素级颜色**：`modeling.setColor(element, { fill?, stroke? })`，以 `bioc:fill` / `bioc:stroke` DI 属性持久化，BPMN 与 DMN 双线一致。
- **水平 / 垂直布局切换**：单命令全模型池方向切换，XML 往返稳定。
- **折叠子流程多平面下钻**：基于原生多平面视图切换，不清空命令栈，跨平面撤销/重做天然成立。
- **补偿与事件语义**：内置 `CompensationBehavior` 自动维护定向 `Association`（`One`）与 `isForCompensation`，规则与属性面板全链路对齐。
- **统一扩展命名空间**：自有扩展统一 `http://anyilanxin.com/orcheng/schema/<域>/1.0`；支持经 `moddleExtensions` 注入任意业务命名空间。
- **模块化插件装配**：工具栏（`@orcheng/bpmn-js-toolbar` / `@orcheng/dmn-js-toolbar`）、属性面板、行为扩展、校验与元素模板均通过 `additionalModules` 即插即用。

## 生态与相关链接

- **Orcheng 编排引擎** —— [anyilanxin/orcheng](https://github.com/anyilanxin/orcheng)：分布式 BPMN 2.0 流程编排引擎
- **Orcheng Modeler 桌面端** —— [anyilanxin/orcheng-modeler](https://github.com/anyilanxin/orcheng-modeler)：基于 Tauri 2 与 `@orcheng/*` 的 BPMN / DMN 桌面建模应用
- **版本发布** —— [GitHub Releases](https://github.com/anyilanxin/orcheng-bpm/releases)（最新：[v2026.12.30](https://github.com/anyilanxin/orcheng-bpm/releases/tag/v2026.12.30)）
- **更新日志** —— [CHANGELOG.zh-CN.md](./CHANGELOG.zh-CN.md) | [CHANGELOG.md](./CHANGELOG.md)
- **用户指南** —— [docs/user-guide/README.zh-CN.md](./docs/user-guide/README.zh-CN.md)
- **示例工程** —— [`examples/bpmn-example`](./examples/bpmn-example) · [`examples/dmn-example`](./examples/dmn-example) · [`examples/form-example`](./examples/form-example)
- **品牌资产** —— [`docs/brand/`](./docs/brand/)（官方 Orcheng 方弧 O Logo 单形与锁版）

## Star 趋势

[![Star History Chart](https://api.star-history.com/svg?repos=anyilanxin/orcheng-bpm&type=Date)](https://star-history.com/#anyilanxin/orcheng-bpm&Date)

## 许可证

**默认许可：MIT** —— 仓库内 22 个包与无头文件（markdown / JSON / 资源）默认采用 MIT 授权。
**GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0** —— 以下 **11 个自研内核 / 渲染 / 国际化包** 采用 GPL-2.0 附带 Classpath 例外协议（修改 / 扩充这些库再分发须以 GPL 开源并提供源码；独立模块链接 / 调用不产生许可传染）：

- BPMN：`@orcheng/bpmn-js`、`@orcheng/bpmn-js-toolbar`
- DMN：`@orcheng/dmn-js`、`@orcheng/dmn-js-toolbar`
- Form：`@orcheng/form-js`、`@orcheng/form-js-vue`、`@orcheng/form-js-react`、`@orcheng/form-js-designer`
- Template：`@orcheng/element-template-editor`
- Common：`@orcheng/kernel-shared`、`@orcheng/bpm-i18n`

各协议全文存放于 [`licenses/`](./licenses/)（`MIT.txt`、`GPL-2.0.txt`、`CLASSPATH-EXCEPTION-2.0.txt`），版权归属见根 [NOTICE](./NOTICE)（`Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)`）。

### 合规反馈与免责声明

- 文件中保留的第三方版权与归属声明必须原样保留，请勿删除或修改。
- 如发现许可、归属或其他合规问题，请提交 [GitHub Issue](https://github.com/anyilanxin/orcheng-bpm/issues/new) 或发邮件至 `anyilanxin@aliyun.com`。
- 本软件按“原样”提供，不附带任何明示或默示担保，仅供合法建模用途使用。
