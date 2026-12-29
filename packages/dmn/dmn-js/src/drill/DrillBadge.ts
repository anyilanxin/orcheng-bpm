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
 * 下钻角标：可下钻元素内部左上角蓝底角标，图标随实际逻辑形态切换
 * （DecisionTable=网格 / LiteralExpression={} / BKM=罐形），点击经 DmnViews
 * 注册表打开对应编辑视图。Empty 模式无角标。
 */
import type EventBus from 'diagram-js/lib/core/EventBus';
import type Overlays from 'diagram-js/lib/features/overlays/Overlays';
import type ElementRegistry from 'diagram-js/lib/core/ElementRegistry';
import {
  decisionExpressionMode,
  isDrillableElement,
  type DmnElementTypes
} from '../meta/ElementTypes';
import { dmnIconBody } from '../icons/DmnIconSet';
import type { DmnViews } from '../views/DmnViews';

const BADGE_TYPE = 'dmn-drill-badge';

type BadgeKind = 'table' | 'literal' | 'bkm';

const LITERAL_GLYPH =
  '<path d="M10 6 C6 6 6 10 6 12 C6 15 4 16 3 16 C4 16 6 17 6 20 C6 22 6 26 10 26 M22 6 C26 6 26 10 26 12 C26 15 28 16 29 16 C28 16 26 17 26 20 C26 22 26 26 22 26" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>';

function badgeKindOf(element: any): BadgeKind | null {
  const bo = element?.businessObject;
  const type = bo?.$type ?? element?.type;
  if (type === 'dmn:BusinessKnowledgeModel') {
    return 'bkm';
  }
  if (type === 'dmn:Decision') {
    return decisionExpressionMode(bo) === 'literal' ? 'literal' : 'table';
  }
  return null;
}

function badgeSvg(kind: BadgeKind): string {
  const inner =
    kind === 'literal'
      ? LITERAL_GLYPH
      : kind === 'bkm'
        ? dmnIconBody('business-knowledge')
        : dmnIconBody('drd');
  return (
    '<svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true">' +
    '<rect x="0.75" y="0.75" width="30.5" height="30.5" rx="5" fill="#4d8fff"/>' +
    `<g transform="translate(3.5 3.5) scale(0.78)" fill="#fff">${inner}</g>` +
    '</svg>'
  );
}

export class DrillBadgeBehavior {
  static $inject = ['eventBus', 'overlays', 'elementRegistry', 'dmnViews', 'dmnI18n', 'dmnElementTypes'];

  constructor(
    eventBus: EventBus,
    private readonly overlays: Overlays,
    private readonly elementRegistry: ElementRegistry,
    private readonly views: DmnViews,
    private readonly dmnI18n: { t(text: string, params?: Record<string, string>): string },
    private readonly elementTypes: DmnElementTypes
  ) {
    eventBus.on('import.done', () => {
      for (const element of this.elementRegistry.getAll()) {
        this.refresh(element);
      }
    });
    eventBus.on('element.changed', (event: any) => this.refresh(event.element));
  }

  /** 可见性与图标形态重算（幂等）：形态变化时即时替换角标 */
  private refresh(element: any): void {
    if (!element || element.waypoints || element.labelTarget) {
      return;
    }
    const found = this.overlays.get({ element, type: BADGE_TYPE });
    const existing = Array.isArray(found) ? found[0] : found;
    if (!isDrillableElement(element)) {
      if (existing) {
        this.overlays.remove({ element, type: BADGE_TYPE });
      }
      return;
    }
    const kind = badgeKindOf(element);
    if (!kind) {
      return;
    }
    if (existing) {
      const btn = existing.html as HTMLElement | undefined;
      if (btn?.dataset.kind === kind) {
        return;
      }
      this.overlays.remove({ element, type: BADGE_TYPE });
    }
    this.addBadge(element, kind);
  }

  private addBadge(element: any, kind: BadgeKind): void {
    const type = element.businessObject?.$type ?? element.type;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dmn-drill-badge';
    button.dataset.kind = kind;
    button.title = this.dmnI18n.t('Edit {label}', {
      label: this.dmnI18n.t(this.elementTypes.shapeMetaOf(type)?.label ?? 'element')
    });
    button.innerHTML = badgeSvg(kind);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      this.views.openView(element);
    });
    this.overlays.add(element, BADGE_TYPE, { position: { top: 4, left: 4 }, html: button });
  }
}
