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
 * palette 条目源（用户定规 2026-10-26）：抓手 / 套索两工具 + 按 dmnElementTypes
 * 注册表驱动创建 DRG 形状（顺序由 order 权重决定）。预览态返回空条目。
 */
import type Palette from 'diagram-js/lib/features/palette/Palette';
import type PaletteProvider from 'diagram-js/lib/features/palette/PaletteProvider';
import type Create from 'diagram-js/lib/features/create/Create';
import type ElementFactory from 'diagram-js/lib/core/ElementFactory';
import type { DmnElementFactory } from '../factory/DmnElementFactory';
import { metaId, type DmnElementTypes } from '../meta/ElementTypes';
import type { DmnMode } from '../mode/DmnMode';
import { toolEntryHtml, type ToolIconName } from '../icons/ToolIcons';

const ICON_BY_TYPE: Record<string, ToolIconName> = {
  'dmn:Decision': 'decision',
  'dmn:InputData': 'input-data',
  'dmn:KnowledgeSource': 'knowledge-source',
  'dmn:BusinessKnowledgeModel': 'business-knowledge'
};

export class DmnPaletteProvider implements PaletteProvider {
  static $inject = ['palette', 'create', 'elementFactory', 'dmnI18n', 'handTool', 'lassoTool', 'dmnMode', 'dmnElementTypes'];

  static readonly PRIORITY = 1000;

  constructor(
    palette: Palette,
    private readonly create: Create,
    private readonly elementFactory: DmnElementFactory & ElementFactory,
    private readonly i18n: { t(s: string): string },
    private readonly handTool: any,
    private readonly lassoTool: any,
    private readonly dmnMode: DmnMode,
    private readonly elementTypes: DmnElementTypes
  ) {
    palette.registerProvider(DmnPaletteProvider.PRIORITY, this as unknown as PaletteProvider);
  }

  getPaletteEntries(): Record<string, any> {
    if (!this.dmnMode.isEditable()) {
      return {};
    }
    const t = this.i18n.t.bind(this.i18n);
    const entries: Record<string, any> = {
      'tool-hand': {
        group: 'tools',
        title: t('Hand tool (drag to pan canvas)'),
        html: toolEntryHtml('hand', 22),
        action: {
          click: (event: any) => this.handTool.activateHand(event)
        }
      },
      'tool-lasso': {
        group: 'tools',
        title: t('Lasso tool (rubber-band select)'),
        html: toolEntryHtml('lasso', 22),
        action: {
          click: (event: any) => this.lassoTool.activateLasso(event, false)
        }
      }
    };

    const paletteShapes = this.elementTypes.shapes
      .filter((m) => m.paletteGroup === 'drg')
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    for (const meta of paletteShapes) {
      const icon = ICON_BY_TYPE[meta.type];
      if (!icon) {
        continue;
      }
      entries[`create-${metaId(meta)}`] = {
        group: 'drg',
        title: t(`Create ${meta.label.toLowerCase()}`),
        html: toolEntryHtml(icon, 22),
        action: {
          dragstart: this.dragStart(meta.type),
          click: this.dragStart(meta.type)
        }
      };
    }
    return entries;
  }

  private dragStart(type: string): (event: Event) => void {
    return (event: Event) => {
      const shape = this.elementFactory.createShape({ type });
      this.create.start(event, shape);
    };
  }
}
