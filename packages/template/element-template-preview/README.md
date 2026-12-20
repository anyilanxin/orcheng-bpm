# @orcheng/element-template-preview

连接器模版**预览模式**：单卡片内「只读模版 JSON + 右上角悬浮可折叠元素预览（小地图形态）+ 右侧属性面板」同屏，
分区之间仅一条竖向分割线。与编辑模式的 [`@orcheng/element-template-editor`](../element-template-editor) 各自独立成包。

元素按模版目标类型创建并应用模版，随后切入内核只读预览模式（隐藏调色板/上下文面板、
禁止编辑，保留选择与导航）；属性面板即建模器同款面板，展示该模版定义的属性分组。
模版包与内核之间的服务名/类型适配已内置，宿主无需再写适配层。

## 接入

```bash
pnpm add @orcheng/element-template-preview
```

`@orcheng/bpmn-js`、`@orcheng/bpmn-js-properties-panel`、`@orcheng/bpmn-js-element-templates`、
`@orcheng/element-template-icon-renderer`、`@orcheng/bpm-i18n`、`@orcheng/properties-panel`（均 `>=2026.12.3`）为 peer，
由宿主安装。已发布的 2026.12.3 产物早于内核的模版修复，宿主需沿用 pnpm patch 兜底
（`@orcheng/bpmn-js` 的 UpdateProperties/ReplaceElement 处理器、
`@orcheng/bpmn-js-element-templates` 的 EventDefinitionUtil、
`@orcheng/element-templates-validator` 的 CJS 垫片）。

```tsx
import { createElementTemplatePreview } from '@orcheng/element-template-preview';
import '@orcheng/element-template-preview/styles';

function TemplatePreview({ templateJson, dark, lang }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<ReturnType<typeof createElementTemplatePreview>>(null);

  useEffect(() => {
    const preview = createElementTemplatePreview(hostRef.current!, {
      template: templateJson,
      theme: dark ? 'dark' : 'light',
      lang,
    });
    previewRef.current = preview;
    return () => preview.destroy();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => previewRef.current?.setTemplate(templateJson), [templateJson]);
  useEffect(() => previewRef.current?.setTheme(dark ? 'dark' : 'light'), [dark]);
  useEffect(() => previewRef.current?.setLang(lang), [lang]);

  return <div ref={hostRef} style={{ height: '100%' }} />; // 容器需有确定高度
}
```

## API

```ts
function createElementTemplatePreview(container: HTMLElement, options?: {
  template?: object | string | null; // JSON 对象或字符串；解析失败仅显示原文
  theme?: 'light' | 'dark';           // 缺省 light
  lang?: string;                      // zh-CN / zh-TW / en，缺省 zh-CN
  rendererTheme?: Record<string, string>; // 覆盖内核 bpmnRenderer 配色
  panelWidth?: number | string;           // 初始属性面板宽度：数字按 px（钳制 260px ~ min(2000, 70vw)），或 CSS 尺寸/轨道值，缺省 340px（与编辑模式一致）；挂载后拖拽左缘分隔条调宽
  zoom?: number;                          // 悬浮元素预览初始缩放（1 = 100% 原始尺寸，0.8 = 80%），缺省 0.8；超出卡片时自动收敛适配，预览图禁止一切画布操作（拖拽/滚轮缩放/平移/键盘快捷键）
}): {
  setTemplate(template): void;
  setTheme(theme): void;   // 重建内核实例（配色为构造期配置）
  setLang(lang): void;     // 重建内核实例（词典为构造期配置）
  destroy(): void;
}
```

样式入口 `@orcheng/element-template-preview/styles` 已包含内核画布、属性面板与模版分组样式。
布局与面板色均可用 CSS 变量在宿主容器上覆盖（缺省值经 `:where()` 降权，继承值即可生效）：
`--etp-pane-props`（右栏初始宽，缺省 340px；拖拽分隔条后按像素实时更新）、`--etp-minimap-width` / `--etp-minimap-height`（悬浮预览展开尺寸，缺省 170×110）、
`--etp-border`、`--etp-title-bg`、`--etp-title-color`、`--etp-panel-bg`、`--etp-canvas-bg`、`--etp-text`。
悬浮预览点右上角减号折叠为图标钮，再点展开；无元素可渲染时自动隐藏并居中显示提示。
属性面板内「已应用模版」的下拉切换入口在预览态默认隐藏。
