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
 * context pad：预览态返回空条目；DRG 形状上=连线工具/切换表达式/注记（自动连 Association）/删除；
 * 连线=删除。连线类型由规则层按拖拽落点现型裁决（connectionTypeFor）。
 */
import type ContextPad from 'diagram-js/lib/features/context-pad/ContextPad';
import type Modeling from 'diagram-js/lib/features/modeling/Modeling';
import type ElementFactory from 'diagram-js/lib/core/ElementFactory';
import type PopupMenu from 'diagram-js/lib/features/popup-menu/PopupMenu';
import { DmnElementFactory } from '../factory/DmnElementFactory';
import { SIZES } from '../meta/ElementTypes';
import type { DmnMode } from '../mode/DmnMode';
import { toolEntryHtml } from '../icons/ToolIcons';
import { EXPRESSION_MENU_ID } from './DmnExpressionMenuProvider';

export class DmnContextPadProvider {
  static $inject = ['contextPad', 'modeling', 'elementFactory', 'autoPlace', 'connect', 'popupMenu', 'dmnI18n', 'dmnMode'];

  static readonly PRIORITY = 1000;

  constructor(
    contextPad: ContextPad,
    private readonly modeling: Modeling,
    private readonly elementFactory: DmnElementFactory & ElementFactory,
    private readonly autoPlace: any,
    private readonly connect: any,
    private readonly popupMenu: PopupMenu,
    private readonly i18n: { t(s: string): string },
    private readonly dmnMode: DmnMode
  ) {
    contextPad.registerProvider(DmnContextPadProvider.PRIORITY, this as never);
  }

  getContextPadEntries(element: any): Record<string, unknown> {
    if (!this.dmnMode.isEditable()) {
      return {};
    }
    const t = this.i18n.t.bind(this.i18n);
    const entries: Record<string, unknown> = {};

    if (element.waypoints) {
      entries.delete = this.deleteEntry(element, t('Delete'));
      return entries;
    }

    entries.connect = {
      group: 'connect',
      html: toolEntryHtml('connect'),
      title: t('Connect (requirement type resolved by drop target)'),
      action: {
        click: (event: Event) => this.connect.start(event, element),
        dragstart: (event: Event) => this.connect.start(event, element)
      }
    };

    const isExpressionCarrier =
      element.businessObject?.$type === 'dmn:Decision' ||
      element.businessObject?.$type === 'dmn:BusinessKnowledgeModel';
    if (isExpressionCarrier) {
      entries.switchExpression = {
        group: 'model',
        html: toolEntryHtml('wrench'),
        title: t('Switch expression'),
        action: {
          click: (event: Event) =>
            this.popupMenu.open(element, EXPRESSION_MENU_ID, this.menuPosition(event))
        }
      };
    }

    if (element.businessObject?.$type !== 'dmn:TextAnnotation') {
      entries.annotate = {
        group: 'model',
        html: toolEntryHtml('note'),
        title: t('Add text annotation'),
        action: {
          click: () => {
            const shape = this.elementFactory.createShape({
              type: 'dmn:TextAnnotation',
              width: SIZES.ANNOTATION_W,
              height: SIZES.ANNOTATION_H
            });
            this.autoPlace.append(element, shape, { connection: { type: 'dmn:Association' } });
          }
        }
      };
    }

    entries.delete = this.deleteEntry(element, t('Delete'));
    return entries;
  }

  private menuPosition(event: Event): { x: number; y: number } {
    const e = event as MouseEvent;
    return { x: e.clientX, y: e.clientY };
  }

  private deleteEntry(element: any, title: string): Record<string, unknown> {
    return {
      group: 'edit',
      html: toolEntryHtml('trash'),
      title,
      action: {
        click: () => this.modeling.removeElements([element])
      }
    };
  }
}
