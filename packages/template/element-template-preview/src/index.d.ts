/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */

/** 单个连接器模版（JSON 对象形态；只声明预览依赖的字段，其余原样交给模版包） */
export interface TemplateJson {
  id: string;
  name?: string;
  version?: number;
  appliesTo?: string[];
  elementType?: { value?: string; eventDefinition?: string };
  [key: string]: unknown;
}

/** 模版来源：JSON 对象、JSON 字符串（内部解析，失败时仅显示原文），或 null/undefined 清空 */
export type TemplateSource = TemplateJson | string | null | undefined;

export interface TemplatePreviewOptions {
  /** 初始模版 */
  template?: TemplateSource;
  /** 明暗主题，缺省 light */
  theme?: 'dark' | 'light';
  /** 界面语言（BCP-47，如 zh-CN / zh-TW / en）：决定栏标题文案与属性面板词典，缺省 zh-CN */
  lang?: string;
  /** 元素渲染配色（透传内核 bpmnRenderer：defaultStrokeColor / defaultFillColor / labelColor），缺省用内置明暗配色 */
  rendererTheme?: Record<string, string>;
  /** 初始右侧属性面板宽度：正数按 px（钳制在 260px ~ min(2000, 70vw)），或 CSS 尺寸/轨道字符串（如 '360px' / '30%'），缺省 340px；仅构造时生效，挂载后拖拽左缘分隔条调宽 */
  panelWidth?: number | string;
  /** 悬浮元素预览的初始缩放倍数（如 1 = 100% 原始尺寸、0.8 = 80%），缺省 0.8；元素超出卡片时自动收敛适配；预览图禁止一切画布操作（拖拽/滚轮缩放/平移/键盘快捷键） */
  zoom?: number;
}

export interface TemplatePreviewHandle {
  /** 更新预览的模版（对象或 JSON 字符串，传 null 清空） */
  setTemplate(template: TemplateSource): void;
  /** 切换明暗主题 */
  setTheme(theme: 'dark' | 'light'): void;
  /** 切换界面语言 */
  setLang(lang: string): void;
  /** 销毁预览：释放内核实例、拖拽与尺寸监听，移除容器内全部内容 */
  destroy(): void;
}

/**
 * 创建模版预览：在容器内以单卡片渲染「只读 JSON + 右上角悬浮可折叠元素预览 + 属性面板」。
 * 容器需有确定高度；样式需另行引入 `@orcheng/element-template-preview/styles`。
 */
export declare function createElementTemplatePreview(
  container: HTMLElement,
  options?: TemplatePreviewOptions,
): TemplatePreviewHandle;
