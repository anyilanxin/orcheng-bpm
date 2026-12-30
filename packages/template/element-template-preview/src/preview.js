/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */
import { Modeler } from '@orcheng/bpmn-js';
import { bpmnI18nConfig } from '@orcheng/bpm-i18n';
import { CloudElementTemplatesPropertiesProviderModule } from '@orcheng/bpmn-js-element-templates';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule,
  OrchengPropertiesProviderModule,
} from '@orcheng/bpmn-js-properties-panel';
import ElementTemplateIconRenderer from '@orcheng/element-template-icon-renderer';
import { templateCompatModule } from './compat.js';
import { messagesFor } from './messages.js';

/** 模版未声明适用元素类型时的兜底类型 */
const FALLBACK_ELEMENT_TYPE = 'bpmn:ServiceTask';

/** 悬浮预览元素初始缩放（80% 尺寸，超出卡片时自动收敛适配） */
const DEFAULT_ZOOM = 0.8;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.2;

/** 元素初始落点（左上角，任意空白处即可，随后视口会居中到元素） */
const ELEMENT_ORIGIN = { x: 100, y: 100 };

/** 外置标签盒的放宽倍数（见 relaxExternalLabel） */
const EXTERNAL_LABEL_SLACK = 1.6;

/** 暗色下的缺省渲染配色；亮色沿用内核缺省主题 */
const DARK_RENDERER_THEME = {
  defaultStrokeColor: '#d6d6da',
  defaultFillColor: '#26262a',
  labelColor: '#d6d6da',
};

const THEMES = ['light', 'dark'];

/** 属性面板拖拽调宽的像素边界（对齐 orcheng-modeler：上限 70vw 且不超过 2000px） */
const MIN_PANEL_WIDTH = 260;
const MAX_PANEL_WIDTH = 2000;

/** 宿主语言 → 内核词典：繁体中文取繁体词典，其余中文取简体，非中文走英文透传 */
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

/**
 * 解析宿主传入的模版：对象直接使用，字符串按 JSON 解析。解析成功一律以格式化文本展示，失败则原样展示。
 *
 * @returns {{ state: 'empty' }|{ state: 'invalid', raw: string }|{ state: 'ready', value: object, raw: string }}
 */
function parseTemplate(source) {
  if (source === null || source === undefined) {
    return { state: 'empty' };
  }

  if (typeof source === 'object') {
    return { state: 'ready', value: source, raw: JSON.stringify(source, null, 2) };
  }

  const text = String(source);
  let value;

  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }

  if (!value || typeof value !== 'object') {
    return { state: 'invalid', raw: text };
  }

  return { state: 'ready', value, raw: JSON.stringify(value, null, 2) };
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

function element(tag, className, text) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

/** 悬浮元素预览的折叠钮图标（展开时显示减号收起；折叠时显示节点剪影展开） */
const COLLAPSE_ICON =
  '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.5 6h7"/></svg>';
const EXPAND_ICON =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5"/><rect x="5" y="6" width="6" height="4" rx="0.8"/></svg>';

/**
 * 单卡片布局：左侧通高只读 JSON + 右上角悬浮可折叠的元素预览（小地图形态），右侧属性面板。
 * 去掉分区标题条，卡片内部仅靠一条竖线分隔。
 */
function buildDom(container) {
  const root = element('div', 'etp');
  root.setAttribute('role', 'group');

  const jsonWrap = element('div', 'etp-json-wrap');
  const jsonBody = element('pre', 'etp-json');

  const minimap = element('div', 'etp-minimap etp-minimap--open');
  const canvasHost = element('div', 'etp-canvas');
  const toggle = element('button', 'etp-minimap__toggle');
  toggle.type = 'button';
  toggle.innerHTML = COLLAPSE_ICON;
  minimap.appendChild(canvasHost);
  minimap.appendChild(toggle);

  const notice = element('div', 'etp-notice');
  const noticeText = element('div', 'etp-notice__text');
  const noticeDetail = element('pre', 'etp-notice__detail');
  notice.hidden = true;
  notice.appendChild(noticeText);
  notice.appendChild(noticeDetail);

  jsonWrap.appendChild(jsonBody);
  jsonWrap.appendChild(minimap);
  jsonWrap.appendChild(notice);

  const propsWrap = element('div', 'etp-props-wrap');
  const propsHost = element('div', 'etp-props');
  const resizer = element('div', 'etp-resizer');
  resizer.title = '拖拽调整属性面板宽度';
  propsWrap.appendChild(propsHost);
  propsWrap.appendChild(resizer);
  root.appendChild(jsonWrap);
  root.appendChild(propsWrap);
  container.appendChild(root);

  return {
    root,
    jsonBody,
    minimap,
    toggle,
    canvasHost,
    notice,
    noticeText,
    noticeDetail,
    propsWrap,
    propsHost,
    resizer,
  };
}

/** 元素连同其外部标签的包围盒（标签在盒外时一并纳入居中范围） */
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

/**
 * 创建承载模版的预览元素（事件定义等由模版包在应用模版时自行落地）。
 *
 * @param {import('@orcheng/bpmn-js').Modeler} modeler
 * @param {object} template 经模版包校验后的模版对象
 */
function createPreviewShape(modeler, template) {
  const bpmnFactory = modeler.get('bpmnFactory');
  const elementFactory = modeler.get('elementFactory');
  const modeling = modeler.get('modeling');
  const canvas = modeler.get('canvas');

  const type =
    template.elementType?.value || template.appliesTo?.[0] || FALLBACK_ELEMENT_TYPE;

  const shape = elementFactory.create('shape', {
    type,
    businessObject: bpmnFactory.create(type, { name: template.name }),
  });

  return modeling.createElements([shape], ELEMENT_ORIGIN, canvas.getRootElement())[0];
}

/**
 * 外置标签（事件/网关等）留出折行余量并保持居中。
 * 内核按固定宽度折行测得的标签盒宽恰等于最长行，渲染时在同一盒宽内再折行会把该行的单词从中间截断；
 * 放宽后按原有断行显示。
 */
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
 * 创建模版预览：在容器内以单卡片渲染「只读 JSON + 右上角悬浮可折叠元素预览 + 属性面板」。
 *
 * 容器需有确定高度（卡片撑满容器）。主题/语言变更会重建内核实例（均为构造期配置）。
 *
 * @param {HTMLElement} container
 * @param {object} [options]
 * @returns {import('./index').TemplatePreviewHandle}
 */
export function createElementTemplatePreview(container, options = {}) {
  if (!container) {
    throw new Error('createElementTemplatePreview: container is required');
  }

  const state = {
    template: parseTemplate(options.template),
    theme: THEMES.includes(options.theme) ? options.theme : 'light',
    lang: String(options.lang || 'zh-CN'),
    rendererTheme: options.rendererTheme || null,
    zoom:
      typeof options.zoom === 'number' && Number.isFinite(options.zoom) && options.zoom > 0
        ? options.zoom
        : DEFAULT_ZOOM,
  };

  const dom = buildDom(container);

  const initialPanelTrack = toCssTrack(options.panelWidth);
  if (initialPanelTrack) {
    dom.root.style.setProperty('--etp-pane-props', initialPanelTrack);
  }

  let modeler = null;
  let shape = null;
  let minimized = false;

  function syncToggle(messages) {
    dom.toggle.innerHTML = minimized ? EXPAND_ICON : COLLAPSE_ICON;
    dom.toggle.title = minimized ? messages.expand : messages.collapse;
    dom.toggle.setAttribute('aria-label', minimized ? messages.expand : messages.collapse);
  }

  function hideNotice() {
    dom.notice.hidden = true;
  }

  function showNotice(text, detail) {
    // 无元素可渲染时收起悬浮小地图，提示居中落在 JSON 区
    dom.minimap.hidden = true;
    dom.noticeText.textContent = text;
    dom.noticeDetail.textContent = detail || '';
    dom.notice.hidden = false;
  }

  function destroyModeler() {
    if (modeler) {
      try {
        modeler.destroy();
      } catch {
        // 实例可能已随容器卸载失效，销毁失败不影响重建
      }
      modeler = null;
      shape = null;
    }

    dom.canvasHost.querySelector(':scope > .djs-container')?.remove();
    dom.propsHost.replaceChildren();
  }

  /** 视口按初始缩放居中到预览元素（超出卡片时自动收敛适配）；容器尚无尺寸时跳过，尺寸就绪后重入 */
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

  function renderJson() {
    dom.jsonBody.textContent = state.template.state === 'empty' ? '' : state.template.raw;
  }

  /** 渲染配色：宿主显式给定则原样使用，否则暗色取内置暗色配色、亮色沿用内核缺省 */
  function rendererTheme() {
    return state.rendererTheme ?? (state.theme === 'dark' ? DARK_RENDERER_THEME : {});
  }

  function renderModeler(template, messages) {
    const instance = new Modeler({
      container: dom.canvasHost,
      // 先以编辑模式装配：预览元素与模版属性要经建模命令落地，完成后切只读预览
      mode: 'edit',
      // 悬浮预览图禁止一切键盘操作（Delete/方向键/Ctrl+A 等）
      keyboard: { bind: false },
      // 统一禁止滚轮缩放/滚动平移（内核在 canvas.mouseover 时会按该配置重置开关，仅 toggle(false) 会被重新打开）
      zoomScroll: { enabled: false },
      additionalModules: [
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

    modeler = instance;

    const rejected = [];
    instance.on('elementTemplates.errors', (event) => {
      (event?.errors ?? []).forEach((error) => rejected.push(error?.message ?? String(error)));
    });

    instance.initEmpty();
    instance.get('elementTemplatesLoader').setTemplates([template]);

    const elementTemplates = instance.get('elementTemplates');
    const resolved = elementTemplates.get(template.id, template.version);

    if (!resolved) {
      // 未通过校验：不留处于编辑模式的空画布与根元素面板，清空后只给提示
      destroyModeler();
      showNotice(messages.rejected, rejected.join('\n'));
      return;
    }

    shape = createPreviewShape(instance, resolved);
    elementTemplates.applyTemplate(shape, resolved);
    relaxExternalLabel(instance, shape);
    instance.get('selection').select(shape);
    instance.setMode('preview');

    dom.minimap.hidden = false;
    hideNotice();
    fitToElement();
  }

  function render() {
    const messages = messagesFor(state.lang);

    dom.root.dataset.theme = state.theme;
    syncToggle(messages);

    destroyModeler();
    renderJson();

    const template = state.template;

    if (template.state === 'empty') {
      showNotice(messages.empty);
      return;
    }

    if (template.state === 'invalid') {
      showNotice(messages.invalid);
      return;
    }

    try {
      renderModeler(template.value, messages);
    } catch (error) {
      console.error('[element-template-preview] render failed', error);
      destroyModeler();
      showNotice(messages.failed, error?.message ?? String(error));
    }
  }

  const onToggleClick = () => {
    minimized = !minimized;
    dom.minimap.classList.toggle('etp-minimap--open', !minimized);
    syncToggle(messagesFor(state.lang));
    if (!minimized) {
      // 展开后尺寸监听触发前主动校准一次视口，避免折叠期间尺寸变化残留旧缩放
      requestAnimationFrame(() => fitToElement());
    }
  };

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
      dom.root.style.setProperty('--etp-pane-props', `${next}px`);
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

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => fitToElement()) : null;
  if (observer) {
    observer.observe(dom.canvasHost);
  }

  render();

  return {
    /** 更新预览的模版（对象或 JSON 字符串；传 null 清空） */
    setTemplate(source) {
      state.template = parseTemplate(source);
      render();
    },

    /** 切换明暗主题 */
    setTheme(theme) {
      if (!THEMES.includes(theme) || theme === state.theme) {
        return;
      }
      state.theme = theme;
      render();
    },

    /** 切换界面语言（BCP-47 标签，如 zh-CN / zh-TW / en） */
    setLang(lang) {
      const next = String(lang || '');
      if (next === state.lang) {
        return;
      }
      state.lang = next;
      render();
    },

    /** 销毁预览：释放内核实例、拖拽与尺寸监听，移除容器内全部内容 */
    destroy() {
      detachDrag?.();
      observer?.disconnect();
      dom.toggle.removeEventListener('click', onToggleClick);
      dom.resizer.removeEventListener('mousedown', onResizeStart);
      destroyModeler();
      dom.root.remove();
    },
  };
}
