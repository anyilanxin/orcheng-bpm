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
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 表达式切换弹框：统一消费 ExpressionRegistry，只列可切目标（当前项不出现）。
 * 切换走 modeling.switchDecisionLogic / switchBkmExpression（单命令原子撤销）。
 */
import type PopupMenu from 'diagram-js/lib/features/popup-menu/PopupMenu';
import type { DmnModeling } from '../command/DmnModeling';
import { bkmExpressionMode, decisionExpressionMode } from '../meta/ElementTypes';
import { expressionLabelOf } from '../meta/ExpressionRegistry';
import type { DmnMode } from '../mode/DmnMode';
import { dmnIconBody } from '../icons/DmnIconSet';

export const EXPRESSION_MENU_ID = 'dmn-expression-mode';

/** 弹框条目内联图标（Empty=✕、Literal={}、Decision table=32 视框 drd 网格居中） */
function entryIcon(kind: 'empty' | 'literal' | 'table'): string {
  if (kind === 'empty') {
    return '<svg viewBox="0 0 32 32" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 8 L24 24 M24 8 L8 24" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
  }
  if (kind === 'literal') {
    return '<svg viewBox="0 0 32 32" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 6 C6 6 6 10 6 12 C6 15 4 16 3 16 C4 16 6 17 6 20 C6 22 6 26 10 26 M22 6 C26 6 26 10 26 12 C26 15 28 16 29 16 C28 16 26 17 26 20 C26 22 26 26 22 26"/></svg>';
  }
  return `<svg viewBox="0 0 32 32" width="20" height="20" fill="currentColor" aria-hidden="true">${dmnIconBody('drd')}</svg>`;
}

export class DmnExpressionMenuProvider {
  static $inject = ['popupMenu', 'modeling', 'dmnI18n', 'dmnMode'];

  static readonly PRIORITY = 1000;

  constructor(
    popupMenu: PopupMenu,
    private readonly modeling: DmnModeling,
    private readonly i18n: { t(s: string): string },
    private readonly dmnMode: DmnMode
  ) {
    popupMenu.registerProvider(EXPRESSION_MENU_ID, DmnExpressionMenuProvider.PRIORITY, this as never);
  }

  getPopupMenuEntries(target: any): Record<string, unknown> {
    if (!this.dmnMode.isEditable()) {
      return {};
    }
    const t = this.i18n.t.bind(this.i18n);
    const type = target?.businessObject?.$type;

    if (type === 'dmn:BusinessKnowledgeModel') {
      const current = bkmExpressionMode(target.businessObject);
      const entries: Record<string, unknown> = {};
      if (current !== 'literal') {
        entries.literal = {
          label: t(expressionLabelOf('dmn:LiteralExpression')),
          className: 'dmn-expression-entry-literal',
          imageHtml: entryIcon('literal'),
          action: () => this.modeling.switchBkmExpression(target, 'literal')
        };
      }
      if (current !== 'empty') {
        entries.empty = {
          label: t('Empty'),
          className: 'dmn-expression-entry-empty',
          imageHtml: entryIcon('empty'),
          action: () => this.modeling.switchBkmExpression(target, 'empty')
        };
      }
      return entries;
    }

    const current = decisionExpressionMode(target.businessObject);
    const entries: Record<string, unknown> = {};
    if (current !== 'table') {
      entries.table = {
        label: t(expressionLabelOf('dmn:DecisionTable')),
        className: 'dmn-expression-entry-table',
        imageHtml: entryIcon('table'),
        action: () => this.modeling.switchDecisionLogic(target, 'dmn:DecisionTable')
      };
    }
    if (current !== 'literal') {
      entries.literal = {
        label: t(expressionLabelOf('dmn:LiteralExpression')),
        className: 'dmn-expression-entry-literal',
        imageHtml: entryIcon('literal'),
        action: () => this.modeling.switchDecisionLogic(target, 'dmn:LiteralExpression')
      };
    }
    if (current !== 'empty') {
      entries.empty = {
        label: t('Empty'),
        className: 'dmn-expression-entry-empty',
        imageHtml: entryIcon('empty'),
        action: () => this.modeling.switchDecisionLogic(target, 'empty')
      };
    }
    return entries;
  }
}
