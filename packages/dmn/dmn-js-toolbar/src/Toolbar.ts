/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  The copyright holder designates
 * this particular file as subject to the "Classpath" exception as provided
 * in the LICENSE file that accompanied this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License
 * version 2 for more details (a copy is included in the licenses/ directory
 * that accompanied this work).
 */
/**
 * 悬浮工具栏协调器（精简版）：
 * - 组装宿主动作、内置颜色控件（ColorPickerControl）、历史组、缩放组与溢出收纳（OverflowLayout）；
 * - 兼容编辑与只读（Viewer/NavigatedViewer）三形态，对外导出与 CSS 类名 100% 向后兼容。
 */
import type EventBus from 'diagram-js/lib/core/EventBus';
import type Canvas from 'diagram-js/lib/core/Canvas';
import type CommandStack from 'diagram-js/lib/command/CommandStack';
import { ICONS } from './icons';
import { DEFAULT_RESET_XML } from './templates';
import { OverflowLayout } from './OverflowLayout';
import { ColorPickerControl, type ColorElementLike, type ColorModelingLike } from './ColorPickerControl';

interface ModeService {
  isEditable(): boolean;
}
interface I18nLike {
  t(text: string): string;
}
interface InjectorLike {
  get<T = unknown>(name: string, strict?: boolean): T;
}
interface FacadeLike {
  importXML(xml: string): Promise<{ warnings: string[] }>;
}

/** 宿主动作规格：图标钮（svg+onClick）或自定义控件（render），二者给一 */
export interface ToolbarActionSpec {
  id: string;
  title: string;
  /** 连续同组共存一组，换组插分隔线；缺省 'app' */
  group?: string;
  /** 图标钮：48×48 viewBox、currentColor 描边的自绘 SVG 字符串 */
  svg?: string;
  onClick?: () => void;
  /** 自定义控件：与图标钮互斥，返回元素直接入栏 */
  render?: () => HTMLElement;
  /** 激活态（高亮底，随刷新时机重估） */
  isActive?: () => boolean;
  /** 可用态（禁用钮，随刷新时机重估） */
  isEnabled?: () => boolean;
  /** 只读（预览/导航）模式下仍显示；缺省仅编辑态 */
  showInPreview?: boolean;
}

/** 插件配置（Modeler 构造项 `dmnToolbar` 键） */
export interface ToolbarConfig {
  actions?: ToolbarActionSpec[];
  resetXml?: string | (() => string);
}

const ZOOM_STEP = 1.2;

export class DmnToolbar {
  static $inject = [
    'eventBus',
    'canvas',
    'dmnMode',
    'dmnI18n',
    'injector',
    'config.dmnToolbar'
  ];

  private readonly root: HTMLElement;
  private readonly zoomLabel: HTMLButtonElement;
  private readonly commandStack: CommandStack | null;
  private readonly facade: FacadeLike | null;
  private readonly resetXml: string | (() => string) | undefined;
  private readonly undoBtn?: HTMLButtonElement;
  private readonly redoBtn?: HTMLButtonElement;
  private readonly customControls: Array<{ spec: ToolbarActionSpec; el: HTMLElement }> = [];
  private readonly colorControl: ColorPickerControl | null = null;
  private readonly overflow: OverflowLayout;

  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly dmnMode: ModeService,
    private readonly dmnI18n: I18nLike,
    injector: InjectorLike,
    config: ToolbarConfig = {}
  ) {
    this.commandStack = injector.get<CommandStack | null>('commandStack', false);
    const modeling = injector.get<ColorModelingLike | null>('modeling', false);
    this.facade = injector.get<FacadeLike | null>('dmnjs', false);
    this.resetXml = config.resetXml;

    const t = (text: string): string => this.dmnI18n.t(text);
    this.root = document.createElement('div');
    this.root.className = 'dmn-toolbar';

    let lastGroup: string | null = null;
    for (const spec of config.actions ?? []) {
      const groupName = spec.group ?? 'app';
      if (lastGroup !== null && groupName !== lastGroup) {
        this.root.appendChild(separator());
      }
      lastGroup = groupName;
      this.root.appendChild(this.buildCustomControl(spec));
    }

    if (lastGroup !== null) {
      this.root.appendChild(separator());
    }
    if (modeling) {
      this.colorControl = new ColorPickerControl(modeling, t, iconButton);
      this.root.appendChild(this.colorControl.element);
      this.root.appendChild(separator());
    }
    if (this.commandStack) {
      const history = group('history', true);
      this.undoBtn = iconButton('undo', t('Undo (Ctrl+Z)'), ICONS.undo, () => this.commandStack!.undo());
      this.redoBtn = iconButton('redo', t('Redo (Ctrl+Shift+Z)'), ICONS.redo, () => this.commandStack!.redo());
      history.append(this.undoBtn, this.redoBtn);
      if (this.facade) {
        history.append(iconButton('reset', t('Reset canvas'), ICONS.reset, () => void this.resetCanvas()));
      }
      this.root.appendChild(history);
      this.root.appendChild(separator());
    }

    const zoom = group('zoom', false);
    this.zoomLabel = document.createElement('button');
    this.zoomLabel.type = 'button';
    this.zoomLabel.className = 'dmn-toolbar-val';
    this.zoomLabel.title = t('Reset zoom (Ctrl+0)');
    this.zoomLabel.addEventListener('click', () => this.canvas.zoom(1));
    zoom.append(
      iconButton('zoom-out', t('Zoom out (Ctrl+-)'), ICONS.zoomOut, () => this.canvas.zoom(this.canvas.zoom() / ZOOM_STEP)),
      this.zoomLabel,
      iconButton('zoom-in', t('Zoom in (Ctrl++)'), ICONS.zoomIn, () => this.canvas.zoom(this.canvas.zoom() * ZOOM_STEP)),
      iconButton('zoom-fit', t('Fit viewport'), ICONS.zoomFit, () => this.canvas.zoom('fit-viewport', { x: 0, y: 0 }))
    );
    this.root.appendChild(zoom);

    const container = this.canvas.getContainer();
    container.appendChild(this.root);

    const sections = Array.from(this.root.children) as HTMLElement[];
    const moreBtn = iconButton('more', t('More'), ICONS.more, () => {});
    const popup = document.createElement('div');
    popup.className = 'dmn-toolbar-popup';
    popup.hidden = true;
    this.overflow = new OverflowLayout({ root: this.root, container, sections, moreBtn, popup });

    eventBus.on('canvas.resized', () => this.overflow.scheduleReflow());
    eventBus.on('import.done', () => this.overflow.scheduleReflow());
    eventBus.on('canvas.viewbox.changed', () => this.syncZoom());
    eventBus.on('commandStack.changed', () => this.syncHistory());
    eventBus.on('selection.changed', (event: any) => {
      this.colorControl?.setSelection((event.newSelection ?? []) as ColorElementLike[]);
    });
    eventBus.on('elements.changed', (event: any) => {
      this.colorControl?.handleElementsChanged(event.elements as ColorElementLike[] | undefined);
    });
    eventBus.on('mode.changed', () => this.syncMode());
    eventBus.on('diagram.destroy', () => this.destroy());

    this.overflow.reflowNow();
    this.syncZoom();
    this.syncHistory();
    this.syncMode();
  }

  refresh(): void {
    for (const { spec, el } of this.customControls) {
      if (spec.isEnabled) {
        (el as HTMLButtonElement).disabled = spec.isEnabled() === false;
      }
      el.classList.toggle('dmn-toolbar-btn--active', spec.isActive?.() === true);
    }
    this.syncZoom();
    this.syncHistory();
    this.syncMode();
  }

  destroy(): void {
    this.overflow.destroy();
    this.colorControl?.destroy();
    this.root.remove();
  }

  private buildCustomControl(spec: ToolbarActionSpec): HTMLElement {
    if (spec.render) {
      const host = spec.render();
      if (spec.showInPreview !== true) {
        host.setAttribute('data-edit-only', 'true');
      }
      this.customControls.push({ spec, el: host });
      return host;
    }
    const btn = iconButton(spec.id, spec.title, spec.svg ?? '', () => spec.onClick?.());
    if (spec.showInPreview !== true) {
      btn.setAttribute('data-edit-only', 'true');
    }
    this.customControls.push({ spec, el: btn });
    return btn;
  }

  private syncZoom(): void {
    this.zoomLabel.textContent = `${Math.round(this.canvas.zoom() * 100)}%`;
  }

  private syncHistory(): void {
    if (!this.commandStack || !this.undoBtn || !this.redoBtn) {
      return;
    }
    this.undoBtn.disabled = !this.commandStack.canUndo();
    this.redoBtn.disabled = !this.commandStack.canRedo();
  }

  private async resetCanvas(): Promise<void> {
    if (!this.facade) {
      return;
    }
    const template = this.resetXml ?? DEFAULT_RESET_XML;
    const xml = typeof template === 'function' ? template() : template;
    try {
      await this.facade.importXML(xml);
    } catch (error) {
      console.error('[dmn-js-toolbar] reset failed', error);
    }
  }

  private syncMode(): void {
    this.root.classList.toggle('dmn-toolbar--readonly', !this.dmnMode.isEditable());
    for (const { spec, el } of this.customControls) {
      if (spec.isEnabled) {
        (el as HTMLButtonElement).disabled = spec.isEnabled() === false;
      }
      el.classList.toggle('dmn-toolbar-btn--active', spec.isActive?.() === true);
    }
    this.overflow.scheduleReflow();
  }
}

function group(name: string, editOnly: boolean): HTMLElement {
  const el = document.createElement('div');
  el.className = 'dmn-toolbar-group';
  el.dataset.group = name;
  if (editOnly) {
    el.setAttribute('data-edit-only', 'true');
  }
  return el;
}

function separator(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'dmn-toolbar-sep';
  return el;
}

function iconButton(
  action: string,
  title: string,
  svg: string,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dmn-toolbar-btn';
  btn.dataset.action = action;
  btn.title = title;
  btn.innerHTML = svg;
  btn.addEventListener('click', onClick);
  return btn;
}
