/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  The copyright holder designates
 * this particular file as subject to the "Classpath" exception as provided
 * in the LICENSE file that licenses/ directories that accompany this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License
 * version 2 for more details (a copy is included in the licenses/ directory that
 * accompanied this code).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * DMN 画布标签双击直编 Provider（diagram-js-direct-editing 契约 {activate, update}）：
 * 双击 DRG 形状或 TextAnnotation 就地编辑 name/text，经 modeling.updateLabel 提交；
 * 预览模式禁止激活。编辑期以 label-editing marker 隐藏已渲染 SVG 文字防重影。
 */
import type EventBus from 'diagram-js/lib/core/EventBus';
import type Canvas from 'diagram-js/lib/core/Canvas';
import { SIZES } from '../meta/ElementTypes';
import type { DmnMode } from '../mode/DmnMode';

const LABEL_EDITING_MARKER = 'label-editing';
const MIN_EDIT_FONT = 8;
const BASE_FONT = {
  fontFamily: 'system-ui, "PingFang SC", sans-serif',
  fontSize: 12,
  backgroundColor: 'transparent',
  border: 'none'
};

export class DmnLabelEditingProvider {
  static $inject = ['eventBus', 'directEditing', 'canvas', 'modeling', 'dmnMode'];

  private hidden: any = null;

  constructor(
    eventBus: EventBus,
    directEditing: any,
    private readonly canvas: Canvas,
    private readonly modeling: any,
    private readonly dmnMode: DmnMode
  ) {
    directEditing.registerProvider(this);

    eventBus.on('element.dblclick', 1200, (event: any) => {
      if (!this.dmnMode.isEditable()) {
        return;
      }
      directEditing.activate(event.element);
    });
    eventBus.on('directEditing.activate', (event: any) => {
      document.querySelector<HTMLElement>('.djs-direct-editing-content')?.focus();
      this.hideLabel(event.active?.element);
    });
    eventBus.on('directEditing.complete', () => this.restoreLabel());
    eventBus.on('directEditing.cancel', () => this.restoreLabel());
  }

  activate(element: any): {
    bounds: { x: number; y: number; width: number; height: number };
    text: string;
    style: Record<string, unknown>;
    options: Record<string, unknown>;
  } | null {
    if (!this.dmnMode.isEditable() || !element || element.waypoints || element.labelTarget) {
      return null;
    }
    const bo = element.businessObject;
    const type = bo?.$type;
    if (!type || !type.startsWith('dmn:') || type === 'dmn:Definitions') {
      return null;
    }
    const isAnnotation = type === 'dmn:TextAnnotation';
    const isService = type === 'dmn:DecisionService';
    const text = (isAnnotation ? bo.text : bo.name) ?? '';

    const box = isAnnotation
      ? { x: element.x + 18, y: element.y + 4, width: element.width - 24, height: element.height - 8 }
      : isService
        ? {
            x: element.x + 8,
            y: element.y + (element.dividerY ?? SIZES.SERVICE_DIVIDER_Y) + 4,
            width: element.width - 16,
            height: Math.max(24, element.height - (element.dividerY ?? SIZES.SERVICE_DIVIDER_Y) - 8)
          }
        : { x: element.x + 5, y: element.y + 3, width: element.width - 10, height: element.height - 6 };

    const zoom = this.canvas.zoom();
    const style: Record<string, unknown> = {
      ...BASE_FONT,
      fontSize: `${Math.max(BASE_FONT.fontSize * zoom, MIN_EDIT_FONT)}px`,
      textAlign: isAnnotation || isService ? 'left' : 'center'
    };
    const options = isAnnotation || isService ? {} : { centerVertically: true };

    return {
      bounds: this.canvas.getAbsoluteBBox(box as any),
      text,
      style,
      options
    };
  }

  update(element: any, newText: string): void {
    this.modeling.updateLabel(element, newText?.trim() || '');
  }

  private hideLabel(element: any): void {
    this.restoreLabel();
    if (!element) {
      return;
    }
    this.hidden = element;
    this.canvas.addMarker(element, LABEL_EDITING_MARKER);
  }

  private restoreLabel(): void {
    if (this.hidden) {
      this.canvas.removeMarker(this.hidden, LABEL_EDITING_MARKER);
      this.hidden = null;
    }
  }
}
