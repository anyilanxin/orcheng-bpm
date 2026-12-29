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
 * 表头渲染：clause 族标（首列 When/Then/Annotations、次列 And）+ 列名/类型
 * + 族尾 hover 骑缝加列圆钮 + 铅笔开列编辑弹层（统一 PopoverController，单命令批量提交）。
 */
import { createElement } from 'inferno-create-element';
import { BUILTIN_TYPES, type ColSpec } from './sheet';
import type { TableCommands } from './commands';
import type { ColumnTools } from './columns';
import type { ModelerMode } from '../../Types';
import { openPopover } from '../shared/popover';

export function createHeaderTools(opts: {
  table: any;
  commands: TableCommands;
  columns: ColumnTools;
  mode: ModelerMode;
  t: (text: string, params?: Record<string, string>) => string;
}) {
  const h = createElement;
  const { table, commands, columns, mode, t } = opts;
  const editable = mode === 'edit';
  let closePopover: (() => void) | null = null;

  const makeField = (labelText: string, value: string, placeholder?: string): { row: HTMLElement; input: HTMLInputElement } => {
    const row = document.createElement('div');
    row.className = 'dms-form-control';
    const lbl = document.createElement('label');
    lbl.className = 'dms-label';
    lbl.textContent = labelText;
    const input = document.createElement('input');
    input.className = 'dms-input-label';
    input.value = value;
    if (placeholder) input.placeholder = placeholder;
    row.append(lbl, input);
    return { row, input };
  };

  const openClauseEditor = (anchor: HTMLElement, spec: ColSpec): void => {
    if (!editable) return;
    closeClauseEditor();
    if (!spec.clause || (spec.colType !== 'input' && spec.colType !== 'output')) return;
    const bo = spec.clause;
    const isInput = spec.colType === 'input';
    const label0 = bo.get('label') ?? '';
    const exprOrName0 = isInput ? bo.get('inputExpression')?.get('text') ?? '' : bo.get('name') ?? '';
    const var0 = isInput ? bo.get('orcheng:inputVariable') ?? '' : '';
    const type0 = isInput ? bo.get('inputExpression')?.get('typeRef') ?? '' : bo.get('typeRef') ?? '';
    const allowed0 = isInput ? bo.get('inputValues')?.get('text') ?? '' : bo.get('outputValues')?.get('text') ?? '';
    const familyClauses: any[] = table.get(isInput ? 'input' : 'output') ?? [];

    const pop = document.createElement('div');
    pop.className = 'ref-clause-editor';
    pop.style.zIndex = '60';

    const labelField = makeField(t('Label'), label0);
    const exprField = makeField(t(isInput ? 'Input expression' : 'Output name'), exprOrName0);
    const varField = isInput ? makeField(t('Input variable'), var0) : null;

    const typeRow = document.createElement('div');
    typeRow.className = 'dms-form-control clause-type-select';
    const typeLbl = document.createElement('label');
    typeLbl.className = 'dms-label';
    typeLbl.textContent = t(isInput ? 'Input type' : 'Output type');
    const typeSelect = document.createElement('select');
    typeSelect.className = 'clause-type-native';
    for (const tp of BUILTIN_TYPES) {
      const o = document.createElement('option');
      o.value = tp;
      o.textContent = tp;
      typeSelect.append(o);
    }
    if (type0 && !BUILTIN_TYPES.includes(type0)) {
      const o = document.createElement('option');
      o.value = type0;
      o.textContent = type0;
      typeSelect.append(o);
    }
    typeSelect.value = type0 || 'string';
    typeRow.append(typeLbl, typeSelect);

    const allowedField = makeField(t('Allowed values'), allowed0, t('e.g. "a", "b"'));

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-clause-action';
    removeBtn.textContent = t(isInput ? 'Delete input column' : 'Delete output column');
    // 允许删除最后一个输入列；仅保留输出列 >= 1 约束
    if (!isInput && familyClauses.length <= 1) {
      removeBtn.disabled = true;
    }
    removeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      closeClauseEditor();
      commands.removeClause(spec);
    });

    pop.append(labelField.row, exprField.row);
    if (varField) pop.append(varField.row);
    pop.append(typeRow, allowedField.row, removeBtn);
    pop.addEventListener('mousedown', (e) => e.stopPropagation());

    const commit = () => {
      closeClauseEditor();
      commands.commitClauseEdits(spec, {
        label: labelField.input.value,
        expressionOrName: exprField.input.value,
        inputVariable: varField ? varField.input.value : undefined,
        typeRef: typeSelect.value || undefined,
        allowedValues: allowedField.input.value
      });
    };

    const host = (anchor.closest('.dmn-tablejs-host') as HTMLElement | null) ?? undefined;
    closePopover = openPopover(pop, anchor, {
      container: host,
      onOutsideClick: commit,
      onKeydown: (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          return true;
        }
      },
      onClose: () => {
        closePopover = null;
      }
    });

    exprField.input.focus();
    exprField.input.select();
  };

  const closeClauseEditor = (): void => {
    const close = closePopover;
    closePopover = null;
    close?.();
  };

  const headerCell = (spec: ColSpec, colId: string): any => {
    const width = columns.clauseWidth(spec);
    const style = width ? { width: `${width}px` } : undefined;
    if (spec.colType === 'rownum') {
      return h('th', {
        class: 'index-column',
        'data-element-id': colId,
        style
      }, [columns.resizeHandleVdom(spec)]);
    }
    const cellCls = spec.colType === 'input' ? 'input-cell' : spec.colType === 'output' ? 'output-cell' : 'annotation-cell';
    const children: any[] = [];
    // 族尾加列圆钮（hover 列时浮现，骑右缘中点）
    if (editable && spec.isFamilyTail && (spec.family === 'input' || spec.family === 'output')) {
      children.push(h('div', { class: `add-${spec.family} actionable` }, [
        h('button', {
          class: 'action-icon tjs-plus',
          type: 'button',
          title: t(spec.family === 'input' ? 'Add input' : 'Add output'),
          onClick: (e: MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            commands.addClause(spec.family as 'input' | 'output');
          }
        }, '+')
      ]));
    }
    // 铅笔（hover 浮现）：开列编辑弹层
    if (editable && spec.clause && (spec.colType === 'input' || spec.colType === 'output')) {
      children.push(h('button', {
        class: 'edit-button tjs-pencil',
        type: 'button',
        'aria-label': t('Edit clause'),
        title: t('Edit column'),
        onClick: (e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          openClauseEditor(e.currentTarget as HTMLElement, spec);
        }
      }, '\u270E'));
    }
    // clause 族标（首列 When/Then/Annotations、次列 And —— 记法词保留英文不译）
    children.push(h('div', { class: 'clause' }, spec.group));
    if (spec.clause) {
      const displayName = spec.colType === 'input'
        ? (spec.clause.get('label') || spec.clause.get('inputExpression')?.get('text') || '')
        : (spec.clause.get('label') || spec.clause.get('name') || '');
      const type = spec.colType === 'input'
        ? spec.clause.get('inputExpression')?.get('typeRef') ?? ''
        : spec.clause.get('typeRef') ?? '';
      children.push(h('div', {
        class: spec.colType === 'input' ? 'input-expression' : 'output-name',
        title: displayName
      }, displayName));
      children.push(h('div', {
        class: spec.colType === 'input' ? 'input-variable' : 'output-variable',
        title: type
      }, type));
    }
    children.push(columns.resizeHandleVdom(spec));
    return h('th', {
      class: cellCls,
      'data-element-id': colId,
      style
    }, children);
  };

  return { headerCell, openClauseEditor, closeClauseEditor };
}
