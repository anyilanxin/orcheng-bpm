/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */
import { bpmnI18nConfig } from '@orcheng/bpm-i18n';
import { Modeler } from '@orcheng/bpmn-js';
import { CloudElementTemplatesPropertiesProviderModule } from '@orcheng/bpmn-js-element-templates';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
  OrchengPropertiesProviderModule,
} from '@orcheng/bpmn-js-properties-panel';
import { createElementTemplateEditor } from '@orcheng/element-template-editor';
import ElementTemplateIconRenderer from '@orcheng/element-template-icon-renderer';
import { templateCompatModule } from './compat.js';
import { messagesFor } from './messages.js';

/** 模版未声明适用元素类型时的兜底类型 */
const FALLBACK_ELEMENT_TYPE = 'bpmn:ServiceTask';

/** 悬浮预览元素初始缩放（80% 尺寸，超出卡片时自动收敛适配） */
const DEFAULT_ZOOM = 0.8;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.2;

/** 元素初始落点（任意空白处即可，随后视口会居中到元素） */
const ELEMENT_ORIGIN = { x: 100, y: 100 };

/** 外置标签盒的放宽倍数（内核按固定宽度折行测宽，渲染时同宽再折会截断单词，放宽后按原断行显示） */
const EXTERNAL_LABEL_SLACK = 1.6;

/** 手动编辑同步预览与 onChange 的防抖间隔（ms） */
const CHANGE_DEBOUNCE_MS = 500;

/** 属性面板拖拽调宽的像素边界（对齐 orcheng-modeler：上限 70vw 且不超过 2000px） */
const MIN_PANEL_WIDTH = 260;
const MAX_PANEL_WIDTH = 2000;

/** 暗色下的缺省渲染配色；亮色沿用内核缺省主题 */
const DARK_RENDERER_THEME = {
  defaultStrokeColor: '#d6d6da',
  defaultFillColor: '#26262a',
  labelColor: '#d6d6da',
};

const THEMES = ['light', 'dark'];

/** 悬浮元素预览的折叠钮图标 */
const COLLAPSE_ICON =
  '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.5 6h7"/></svg>';
const EXPAND_ICON =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><rect x="5" y="6" width="6" height="4" rx="0.8"/></svg>';

function kernelLocale(lang) {
  const tag = String(lang || '');

  if (/^zh-(tw|hk|mo|hant)/i.test(tag)) {
    return 'zh-TW';
  }

  if (/^zh/i.test(tag)) {
    return 'zh-CN';
  }

  return 'en-US';
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clampPanelWidth(width) {
  const maxWidth = Math.max(
    MIN_PANEL_WIDTH,
    Math.min(MAX_PANEL_WIDTH, Math.floor(window.innerWidth * 0.7)),
  );
  return Math.round(Math.min(Math.max(width, MIN_PANEL_WIDTH), maxWidth));
}

/** 初始属性面板宽度归一：正数按 px 钳制，非空字符串原样作为 CSS 轨道值 */
function toCssTrack(width) {
  if (typeof width === 'number' && Number.isFinite(width) && width > 0) {
    return `${clampPanelWidth(width)}px`;
  }
  if (typeof width === 'string' && width.trim()) {
    return width.trim();
  }
  return null;
}

function element(tag, className) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  return node;
}

/**
 * 单卡片布局：左侧通高 Monaco JSON 编辑 + 右上角悬浮可折叠元素实时预览（小地图形态），
 * 右侧常驻属性面板，卡片内部仅一条竖向分割线。
 */
function buildDom(container) {
  const root = element('div', 'etd');
  root.setAttribute('role', 'group');

  const editorWrap = element('div', 'etd-editor-wrap');
  const editorHost = element('div', 'etd-editor');

  const minimap = element('div', 'etd-minimap etd-minimap--open');
  const canvasHost = element('div', 'etd-canvas');
  const toggle = element('button', 'etd-minimap__toggle');
  toggle.type = 'button';
  toggle.innerHTML = COLLAPSE_ICON;
  minimap.appendChild(canvasHost);
  minimap.appendChild(toggle);

  editorWrap.appendChild(editorHost);
  editorWrap.appendChild(minimap);

  const propsWrap = element('div', 'etd-props-wrap');
  const propsHost = element('div', 'etd-props');
  const resizer = element('div', 'etd-resizer');
  resizer.title = '拖拽调整属性面板宽度';
  propsWrap.appendChild(propsHost);
  propsWrap.appendChild(resizer);
  root.appendChild(editorWrap);
  root.appendChild(propsWrap);
  container.appendChild(root);

  return { root, editorHost, minimap, toggle, canvasHost, propsWrap, propsHost, resizer };
}

/** 解析编辑器文本：空文本、非法 JSON、非对象分别归一 */
function parseText(text) {
  const raw = String(text ?? '');
  if (!raw.trim()) {
    return { ok: false, text: raw, error: 'empty' };
  }

  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, text: raw, error: 'not-object' };
    }
    return { ok: true, text: raw, value };
  } catch (error) {
    return { ok: false, text: raw, error: error?.message ?? String(error) };
  }
}

/** 元素连同其外部标签的包围盒 */
function focusBounds(shape) {
  if (!shape.label) {
    return shape;
  }

  const label = shape.label;
  const x = Math.min(shape.x, label.x);
  const y = Math.min(shape.y, label.y);

  return {
    x,
    y,
    width: Math.max(shape.x + shape.width, label.x + label.width) - x,
    height: Math.max(shape.y + shape.height, label.y + label.height) - y,
  };
}

function createPreviewShape(modeler, template) {
  const bpmnFactory = modeler.get('bpmnFactory');
  const elementFactory = modeler.get('elementFactory');
  const modeling = modeler.get('modeling');
  const canvas = modeler.get('canvas');
  const type =
    template.elementType?.value || template.appliesTo?.[0] || FALLBACK_ELEMENT_TYPE;

  const shape = elementFactory.create('shape', {
    type,
    businessObject: bpmnFactory.create(type, {
      name: template.name || type.replace('bpmn:', ''),
    }),
  });

  return modeling.createElements([shape], ELEMENT_ORIGIN, canvas.getRootElement())[0];
}

function relaxExternalLabel(modeler, shape) {
  const label = shape.label;
  if (!label) {
    return;
  }

  const width = label.width * EXTERNAL_LABEL_SLACK;
  modeler.get('modeling').resizeShape(label, {
    x: label.x + label.width / 2 - width / 2,
    y: label.y,
    width,
    height: label.height,
  });
}

/**
 * 创建连接器模版设计器（单卡片：Monaco JSON + 右上角悬浮实时元素预览 + 右侧属性面板）。
 *
 * 宿主需先配置 MonacoEnvironment（worker 装配），并引入 `@orcheng/element-template-designer/styles`。
 * 主题/语言变更不重建 Monaco 编辑器，仅同步编辑器配色或重建内核实例。
 *
 * @param {HTMLElement} container
 * @param {object} [options]
 * @returns {import('./index').TemplateDesignerHandle}
 */
export function createElementTemplateDesigner(container, options = {}) {
  if (!container) {
    throw new Error('createElementTemplateDesigner: container is required');
  }

  const state = {
    theme: THEMES.includes(options.theme) ? options.theme : 'light',
    lang: String(options.lang || 'zh-CN'),
    readOnly: Boolean(options.readOnly),
    rendererTheme: options.rendererTheme || null,
    zoom:
      typeof options.zoom === 'number' && Number.isFinite(options.zoom) && options.zoom > 0
        ? options.zoom
        : DEFAULT_ZOOM,
    onChange: options.onChange || null,
  };

  const dom = buildDom(container);

  const initialPanelTrack = toCssTrack(options.panelWidth);
  if (initialPanelTrack) {
    dom.root.style.setProperty('--etd-pane-props', initialPanelTrack);
  }

  let modeler = null;
  let shape = null;
  let minimized = false;
  let changeTimer = null;
  let destroyed = false;

  const initialText =
    options.template === null || options.template === undefined
      ? ''
      : typeof options.template === 'object'
        ? JSON.stringify(options.template, null, 2)
        : String(options.template);

  function syncToggle(messages) {
    dom.toggle.innerHTML = minimized ? EXPAND_ICON : COLLAPSE_ICON;
    dom.toggle.title = minimized ? messages.expand : messages.collapse;
    dom.toggle.setAttribute('aria-label', minimized ? messages.expand : messages.collapse);
  }

  function rendererTheme() {
    return state.rendererTheme ?? (state.theme === 'dark' ? DARK_RENDERER_THEME : {});
  }

  function fitToElement() {
    if (!modeler || !shape) {
      return;
    }

    const canvas = modeler.get('canvas');
    canvas.resized();
    const { width, height } = canvas.getSize();

    if (!width || !height) {
      return;
    }

    const bounds = focusBounds(shape);
    const fitZoom = Math.min(width / (bounds.width * 1.12), height / (bounds.height * 1.12));
    const zoom = clamp(Math.min(state.zoom, fitZoom), MIN_ZOOM, MAX_ZOOM);

    canvas.viewbox({
      x: bounds.x + bounds.width / 2 - width / (2 * zoom),
      y: bounds.y + bounds.height / 2 - height / (2 * zoom),
      width: width / zoom,
      height: height / zoom,
    });
  }

/** 悬浮元素预览不需要上下文面板：初始化时停用弹出（保留 DI 服务契约，避免选中元素时弹出工具条） */
function disableContextPad(contextPad) {
  contextPad.open = () => {};
  return null;
}

disableContextPad.$inject = ['contextPad'];

const noContextPadModule = {
  __init__: ['disableContextPad'],
  disableContextPad: ['factory', disableContextPad],
};

function createModeler() {
  const instance = new Modeler({
    container: dom.canvasHost,
    // 悬浮预览图禁止一切键盘操作（Delete/方向键/Ctrl+A 等）
    keyboard: { bind: false },
    // 统一禁止滚轮缩放/滚动平移（内核在 canvas.mouseover 时会按该配置重置开关，仅 toggle(false) 会被重新打开）
    zoomScroll: { enabled: false },
    additionalModules: [
      noContextPadModule,
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      OrchengPropertiesProviderModule,
      CloudElementTemplatesPropertiesProviderModule,
      ElementTemplateIconRenderer,
      templateCompatModule,
    ],
    propertiesPanel: { parent: dom.propsHost },
    bpmnI18n: bpmnI18nConfig(kernelLocale(state.lang)),
    bpmnRenderer: { ...rendererTheme() },
    elementTemplateIconRenderer: { iconProperty: 'orcheng:modelerTemplateIcon' },
  });

  // 禁止滚轮缩放与残留键盘绑定：悬浮图纯静态展示，仅代码侧 fitToElement 设定视口
  instance.get('zoomScroll')?.toggle(false);
  instance.get('keyboard')?.unbind();

  return instance;
}

  function destroyModeler() {
    if (modeler) {
      try {
        modeler.destroy();
      } catch {
        // 容器卸载期间销毁失败不影响清理
      }
      modeler = null;
      shape = null;
    }

    dom.canvasHost.querySelector(':scope > .djs-container')?.remove();
    dom.propsHost.replaceChildren();
  }

  /** 按当前文本刷新悬浮元素预览与属性面板；非法 JSON 时保留 Monaco 编辑，仅隐藏小地图 */
  function renderPreview(parsed) {
    if (destroyed) {
      return;
    }

    const messages = messagesFor(state.lang);

    if (!modeler) {
      modeler = createModeler();
    }

    try {
      modeler.setMode('edit');
      modeler.initEmpty();
      shape = null;

      if (!parsed.ok || !parsed.value.id || !Array.isArray(parsed.value.appliesTo)) {
        dom.minimap.hidden = true;
        return;
      }

      modeler.get('elementTemplatesLoader').setTemplates([parsed.value]);
      const resolved = modeler.get('elementTemplates').get(parsed.value.id, parsed.value.version);

      if (!resolved) {
        dom.minimap.hidden = true;
        console.warn('[element-template-designer]', messages.rejected);
        return;
      }

      shape = createPreviewShape(modeler, resolved);
      modeler.get('elementTemplates').applyTemplate(shape, resolved);
      relaxExternalLabel(modeler, shape);
      modeler.get('selection').select(shape);
      // 单元素预览禁止拖动/缩放元素（规则层与 preview 包一致）
      modeler.setMode('preview');

      dom.minimap.hidden = false;
      fitToElement();
    } catch (error) {
      shape = null;
      dom.minimap.hidden = true;
      console.error('[element-template-designer]', messages.failed, error);
    }
  }

  function emitChange(parsed) {
    state.onChange?.({
      text: parsed.text,
      template: parsed.ok ? parsed.value : null,
      error: parsed.ok ? undefined : parsed.error,
    });
  }

  function handleText(text) {
    const parsed = parseText(text);
    emitChange(parsed);
    renderPreview(parsed);
  }

  const editor = createElementTemplateEditor({
    container: dom.editorHost,
    value: initialText,
    dark: state.theme === 'dark',
    readOnly: state.readOnly,
    onChange(text) {
      if (changeTimer) {
        clearTimeout(changeTimer);
      }
      changeTimer = setTimeout(() => {
        changeTimer = null;
        handleText(text);
      }, CHANGE_DEBOUNCE_MS);
    },
  });

  function onToggleClick() {
    minimized = !minimized;
    dom.minimap.classList.toggle('etd-minimap--open', !minimized);
    syncToggle(messagesFor(state.lang));
    if (!minimized) {
      requestAnimationFrame(() => fitToElement());
    }
  }

  dom.toggle.addEventListener('click', onToggleClick);

  let detachDrag = null;

  function onResizeStart(event) {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = dom.propsWrap.getBoundingClientRect().width;

    const onMove = (moveEvent) => {
      const next = clampPanelWidth(startWidth - (moveEvent.clientX - startX));
      dom.root.style.setProperty('--etd-pane-props', `${next}px`);
      fitToElement();
    };

    const detach = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onEnd);
      document.body.classList.remove('panel-resizing');
      detachDrag = null;
    };

    const onEnd = () => detach();

    document.body.classList.add('panel-resizing');
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    detachDrag = detach;
  }

  dom.resizer.addEventListener('mousedown', onResizeStart);

  const observer =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (!minimized) {
            fitToElement();
          }
        })
      : null;
  observer?.observe(dom.canvasHost);

  dom.root.dataset.theme = state.theme;
  syncToggle(messagesFor(state.lang));
  handleText(initialText);

  return {
    getTemplateJson() {
      return editor.getValue();
    },

    setTemplate(source) {
      if (changeTimer) {
        clearTimeout(changeTimer);
        changeTimer = null;
      }
      const text =
        source === null || source === undefined
          ? ''
          : typeof source === 'object'
            ? JSON.stringify(source, null, 2)
            : String(source);
      editor.setValue(text);
      handleText(text);
    },

    format() {
      editor.format();
    },

    focus() {
      editor.focus();
    },

    refreshCanvas() {
      requestAnimationFrame(() => fitToElement());
    },

    setTheme(theme) {
      if (!THEMES.includes(theme) || theme === state.theme) {
        return;
      }
      state.theme = theme;
      dom.root.dataset.theme = theme;
      editor.setDark(theme === 'dark');
      modeler
        ?.get('bpmnRenderer')
        .setTheme(rendererTheme());
      renderPreview(parseText(editor.getValue()));
    },

    setLang(lang) {
      const next = String(lang || 'zh-CN');
      if (next === state.lang) {
        return;
      }
      state.lang = next;
      syncToggle(messagesFor(state.lang));
      destroyModeler();
      renderPreview(parseText(editor.getValue()));
    },

    setReadOnly(readOnly) {
      const next = Boolean(readOnly);
      if (next === state.readOnly) {
        return;
      }
      state.readOnly = next;
      editor.setReadOnly(next);
    },

    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      if (changeTimer) {
        clearTimeout(changeTimer);
        changeTimer = null;
      }
      detachDrag?.();
      observer?.disconnect();
      dom.toggle.removeEventListener('click', onToggleClick);
      dom.resizer.removeEventListener('mousedown', onResizeStart);
      destroyModeler();
      editor.destroy();
      dom.root.remove();
    },
  };
}
