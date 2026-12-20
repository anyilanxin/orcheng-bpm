# @orcheng/element-template-designer

连接器模版**设计器**：单卡片内「Monaco JSON 编辑（Schema 校验/结构补全/粘贴图片写入 `icon.contents`）+ 右上角悬浮可折叠元素实时预览 + 右侧常驻属性面板」同屏，分区之间仅一条竖向分割线。

由 [`@orcheng/element-template-editor`](../element-template-editor)（Monaco 编辑能力）与 `@orcheng/bpmn-js` Modeler（元素图形 + 模版属性面板）组合而成；只读查看场景请用 [`@orcheng/element-template-preview`](../element-template-preview)。

## 接入

```bash
pnpm add @orcheng/element-template-designer
```

`@orcheng/bpmn-js`、`@orcheng/bpmn-js-properties-panel`、`@orcheng/bpmn-js-element-templates`、
`@orcheng/element-template-icon-renderer`、`@orcheng/bpm-i18n`、`@orcheng/properties-panel`（均 `>=2026.12.3`）
与 `monaco-editor`（`>=0.46`）为 peer，由宿主安装。宿主须先完成 Monaco worker 装配（`self.MonacoEnvironment`），
已发布的 2026.12.3 内核产物早于模版修复时，需沿用 pnpm patch 兜底。

```tsx
import { createElementTemplateDesigner } from '@orcheng/element-template-designer';
import '@orcheng/element-template-designer/styles';

const handle = createElementTemplateDesigner(hostEl, {
  template: templateJson,
  theme: 'light',
  lang: 'zh-CN',
  onChange: ({ text, template, error }) => {
    // 手动编辑防抖 500ms 触发；setTemplate 立即触发
  },
});
```

## API

```ts
function createElementTemplateDesigner(container: HTMLElement, options?: {
  template?: object | string | null;
  theme?: 'light' | 'dark';
  lang?: string;
  readOnly?: boolean;
  rendererTheme?: Record<string, string>;
  panelWidth?: number | string; // 初始属性面板宽度：数字按 px（钳制 260px ~ min(2000, 70vw)），或 CSS 尺寸/轨道值，缺省 340px；挂载后拖拽左缘分隔条调宽
  zoom?: number; // 悬浮元素预览初始缩放（1 = 100% 原始尺寸，0.8 = 80%），缺省 0.8；超出卡片时自动收敛适配，预览图禁止一切画布操作（拖拽/滚轮缩放/平移/键盘快捷键）
  onChange?: (change: { text: string; template: object | null; error?: string }) => void;
}): {
  getTemplateJson(): string;
  setTemplate(template): void;
  format(): void;
  focus(): void;
  refreshCanvas(): void;
  setTheme(theme): void;
  setLang(lang): void;
  setReadOnly(readOnly): void;
  destroy(): void;
}
```

样式入口 `@orcheng/element-template-designer/styles` 已包含内核画布、属性面板与模版分组样式。
布局与配色均可用 CSS 变量在宿主容器上覆盖（缺省值经 `:where()` 降权）：
`--etd-pane-props`（右栏初始宽，缺省 340px；拖拽分隔条后按像素实时更新）、`--etd-minimap-width` / `--etd-minimap-height`（悬浮预览展开尺寸，缺省 170×110）、
`--etd-border`、`--etd-panel-bg`、`--etd-canvas-bg`、`--etd-editor-bg`、`--etd-text`。
编辑 JSON 或粘贴/写入图标后防抖 500ms 自动刷新悬浮元素与属性分组；非法 JSON 时仅隐藏悬浮预览，不打断编辑。
