/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  The copyright holder designates
 * this particular file as subject to the "Classpath" exception as provided
 * in the LICENSE file and licenses/ directory that accompany this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License
 * for more details (a copy is included in the licenses/ directory that
 * accompanied this work).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 表体渲染：规则行（行号 + hover 上移/下移/下方插行/删除）、
 * 单击选中态、双击就地编辑态（输入/输出/注解均支持就地编辑）。
 * 直接接收 rowIndex，消除原 O(R²×C) rows.indexOf(row)。
 */
import { createElement } from 'inferno-create-element';
import type { ColSpec } from './sheet';
import type { EditState } from './editing';
import { editInput } from './editing';
import type { TableCommands } from './commands';
import type { ModelerMode } from '../../Types';

export function createBodyCell(opts: {
  instance: any;
  edit: EditState;
  commands: TableCommands;
  getColSpecs: () => ColSpec[];
  cancelEdit: () => void;
  mode: ModelerMode;
  t: (text: string, params?: Record<string, string>) => string;
}) {
  const h = createElement;
  const { instance, edit, commands, getColSpecs, cancelEdit, mode, t } = opts;
  const editable = mode === 'edit';

  return function bodyCell(cell: any, colIndex: number, rowIndex: number, totalRows: number): any {
    const spec = getColSpecs()[colIndex];
    const row = cell.row;
    const isSelected = instance.get('selection').get() === cell;
    const isEditing = editable && edit.cellId === cell.id && edit.kind === 'cell';
    let content: any = null;
    let cls = '';
    if (spec.colType === 'rownum') {
      cls = 'rule-index';
      const rule = row.businessObject;
      const children: any[] = [h('span', { class: 'rule-index-value' }, String(rowIndex + 1))];
      if (editable) {
        children.push(
          h('div', { class: 'rule-index-actions' }, [
            h('button', {
              class: 'rule-index-action rule-index-move-up',
              type: 'button',
              title: t('Move rule up'),
              disabled: rowIndex === 0,
              onClick: (e: MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                commands.moveRule(rowIndex, rowIndex - 1);
              }
            }, '\u2191'),
            h('button', {
              class: 'rule-index-action rule-index-move-down',
              type: 'button',
              title: t('Move rule down'),
              disabled: rowIndex >= totalRows - 1,
              onClick: (e: MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                commands.moveRule(rowIndex, rowIndex + 1);
              }
            }, '\u2193'),
            h('button', {
              class: 'rule-index-action rule-index-insert-below',
              type: 'button',
              title: t('Insert rule below'),
              onClick: (e: MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                commands.addRule(rowIndex + 1);
              }
            }, '+'),
            h('button', {
              class: 'rule-index-remove',
              type: 'button',
              title: t('Delete rule'),
              onClick: (e: MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                commands.removeRule(rule);
              }
            }, '\u2715')
          ])
        );
      }
      content = children;
    } else if (spec.colType === 'annotation') {
      cls = 'annotation';
      if (isEditing) {
        cls += ' editing';
        content = editInput(
          commands.cellText(cell, 'annotation'),
          (v) => commands.commitCell(cell, v, 'annotation'),
          cancelEdit
        );
      } else {
        content = commands.cellText(cell, 'annotation') || null;
      }
    } else {
      cls = spec.colType === 'input' ? 'input-cell' : 'output-cell';
      if (isEditing) {
        cls += ' editing';
        content = editInput(
          commands.cellText(cell, spec.colType),
          (v) => commands.commitCell(cell, v, spec.colType),
          cancelEdit
        );
      } else {
        const text = commands.cellText(cell, spec.colType);
        if (spec.colType === 'input' && !text) cls += ' empty';
        content = text || (spec.colType === 'input' ? '-' : null);
      }
    }
    return h('td', {
      class: cls + (isSelected ? ' selected' : ''),
      'data-element-id': cell.id
    }, content);
  };
}
