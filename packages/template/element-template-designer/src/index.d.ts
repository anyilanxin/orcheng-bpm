/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */

/** 单个连接器模版（JSON 对象形态；只声明设计器依赖的字段，其余原样交给模版包） */
export interface TemplateJson {
  id: string;
  name?: string;
  version?: number;
  appliesTo?: string[];
  elementType?: { value?: string; eventDefinition?: string };
  [key: string]: unknown;
}

/** 模版来源：JSON 对象、JSON 字符串或 null/undefined（清空编辑器） */
export type TemplateSource = TemplateJson | string | null | undefined;

/** onChange 回调载荷：text 恒为当前编辑器原文；解析成功带 template，失败带 error */
export interface TemplateDesignerChange {
  text: string;
  template: TemplateJson | null;
  error?: string;
}

export interface TemplateDesignerOptions {
  /** 初始模版 */
  template?: TemplateSource;
  /** 明暗主题，缺省 light */
  theme?: 'dark' | 'light';
  /** 界面语言（BCP-47，如 zh-CN / zh-TW / en），缺省 zh-CN */
  lang?: string;
  /** 只读模式（禁用 Monaco 编辑与图片粘贴，属性面板仍可查看），缺省 false */
  readOnly?: boolean;
  /** 元素渲染配色（透传内核 bpmnRenderer：defaultStrokeColor / defaultFillColor / labelColor），缺省用内置明暗配色 */
  rendererTheme?: Record<string, string>;
  /** 初始右侧属性面板宽度：正数按 px（钳制在 260px ~ min(2000, 70vw)），或 CSS 尺寸/轨道字符串（如 '360px' / '30%'），缺省 340px；仅构造时生效，挂载后拖拽左缘分隔条调宽 */
  panelWidth?: number | string;
  /** 悬浮元素预览的初始缩放倍数（如 1 = 100% 原始尺寸、0.8 = 80%），缺省 0.8；元素超出卡片时自动收敛适配；预览图禁止一切画布操作（拖拽/滚轮缩放/平移/键盘快捷键） */
  zoom?: number;
  /** 文本变化回调：手动编辑防抖 500ms 触发；setTemplate 立即触发 */
  onChange?: (change: TemplateDesignerChange) => void;
}

export interface TemplateDesignerHandle {
  /** 当前 Monaco 编辑器中的 JSON 原文 */
  getTemplateJson(): string;
  /** 载入模版（对象或 JSON 字符串；传 null 清空），立即刷新元素预览与属性面板并触发 onChange */
  setTemplate(template: TemplateSource): void;
  /** 触发 Monaco「格式化文档」 */
  format(): void;
  /** 聚焦 Monaco 编辑器 */
  focus(): void;
  /** 重新校准悬浮元素预览视口（页签重新可见、展开动画后调用） */
  refreshCanvas(): void;
  /** 切换明暗主题 */
  setTheme(theme: 'dark' | 'light'): void;
  /** 切换界面语言（重建内核实例以切换词典，保留 Monaco 编辑器内容） */
  setLang(lang: string): void;
  /** 切换只读模式 */
  setReadOnly(readOnly: boolean): void;
  /** 销毁设计器：释放 Monaco 与内核实例、尺寸监听，移除容器内全部内容 */
  destroy(): void;
}

/**
 * 创建连接器模版设计器：在容器内以单卡片渲染
 * 「Monaco JSON 编辑 + 右上角悬浮可折叠元素实时预览 + 右侧常驻属性面板」。
 *
 * 前置条件：宿主需先配置好 MonacoEnvironment（worker 装配），并为容器提供确定高度；
 * 样式需另行引入 `@orcheng/element-template-designer/styles`。
 */
export declare function createElementTemplateDesigner(
  container: HTMLElement,
  options?: TemplateDesignerOptions,
): TemplateDesignerHandle;
