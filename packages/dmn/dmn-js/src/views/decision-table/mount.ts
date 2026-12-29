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
 * 决策表装配层（table-js 底座）：Table 实例（独立注入器，selection +
 * interaction-events 特性）、组件注册（稳定引用）、模型→Sheet 换根重建、
 * 事件接线（双击编辑/rAF 合并去重与局部重渲/列宽固化）与生命周期清理。
 */
import { createElement } from 'inferno-create-element';
import Table from 'table-js';
import selectionModule from 'table-js/lib/features/selection';
import interactionEventsModule from 'table-js/lib/features/interaction-events';
import type { DmnFactory } from '../../factory/DmnFactory';
import type { DmnModeling } from '../../command/DmnModeling';
import type { ModelerMode } from '../../Types';
import { buildSheetModel, structureSignature, syncTableMetrics, type ColSpec } from './sheet';
import type { EditState } from './editing';
import { createTableCommands } from './commands';
import { createColumnTools } from './columns';
import { createHeaderTools } from './header';
import { createBodyCell } from './body';
import { createTitleBar } from './titleBar';

export interface TableEditorDeps {
  /** 画布 DRG 元素（所有 modeling.* 命令第一参） */
  element: any;
  factory: DmnFactory;
  modeling: DmnModeling | null;
  /** 图（diagram-js）侧事件总线——命令栈变更监听源 */
  eventBus: any;
  /** 当前建模器模式 */
  mode: ModelerMode;
  /** 词典查询（dmnI18n 同源，支持 {token} 占位） */
  t: (text: string, params?: Record<string, string>) => string;
}

export function mountDecisionTable(
  container: HTMLElement,
  table: any,
  deps: TableEditorDeps
): { rebuild: () => void; destroy: () => void } {
  const h = createElement;
  const edit: EditState = { cellId: null, kind: null };
  const decisionBo: any = deps.element?.businessObject ?? table.$parent;
  const editable = deps.mode === 'edit' && !!deps.modeling;
  let colSpecs: ColSpec[] = [];
  let lastSignature = '';
  let destroyed = false;
  let changeRafId: number | null = null;
  let solidifyRafId: number | null = null;

  const instance = new Table({
    container,
    renderer: { container },
    modules: [selectionModule, interactionEventsModule]
  } as any);

  const rerenderTreeLocal = (): void => {
    if (destroyed) return;
    const root = instance.get('sheet').getRoot();
    if (root) {
      instance.get('changeSupport').elementsChanged([root]);
    }
  };

  const cancelEdit = (): void => {
    if (!edit.cellId) return;
    edit.cellId = null;
    edit.kind = null;
    rerenderTreeLocal();
  };

  const commands = createTableCommands({
    element: deps.element,
    factory: deps.factory,
    modeling: deps.modeling
  }, table, edit);
  const columns = createColumnTools(container, () => colSpecs, rerenderTreeLocal, deps.t);
  const header = createHeaderTools({ table, commands, columns, mode: deps.mode, t: deps.t });
  const bodyCell = createBodyCell({ instance, edit, commands, getColSpecs: () => colSpecs, cancelEdit, mode: deps.mode, t: deps.t });
  const titleBar = createTitleBar({
    element: deps.element,
    table,
    decisionBo,
    edit,
    modeling: deps.modeling,
    mode: deps.mode,
    rerender: rerenderTreeLocal,
    cancelEdit,
    t: deps.t
  });

  // ---- 模型 → Sheet 换根重建 ----
  const rebuild = (): void => {
    if (destroyed) return;
    edit.cellId = null;
    edit.kind = null;
    const sheet = instance.get('sheet');
    const built = buildSheetModel(table);
    colSpecs = built.colSpecs;
    lastSignature = structureSignature(table);
    sheet.setRoot(null);
    sheet.setRoot({ id: 'dmn-decision-table', rows: [], cols: built.cols });
    built.rows.forEach((row) => sheet.addRow(row));
    instance.get('changeSupport').elementsChanged([sheet.getRoot()]);
  };

  // ---- 组件注册（稳定组件引用） ----
  const HeadComponent = ({ cols }: any) => h('thead', { class: 'tjs-head' },
    h('tr', { class: 'tjs-head-row' },
      cols.map((col: any, i: number) => header.headerCell(colSpecs[i], col.id)))
  );
  const BodyComponent = ({ rows }: any) => h('tbody', { class: 'tjs-body' },
    rows.map((row: any, rowIndex: number) => h('tr', { class: 'tjs-row', 'data-element-id': row.id },
      row.cells.map((cell: any, colIndex: number) => bodyCell(cell, colIndex, rowIndex, rows.length))))
  );
  const FootComponent = () => {
    if (!editable) return null;
    const inputs: any[] = table.get('input') ?? [];
    const outputs: any[] = table.get('output') ?? [];
    const annotations: any[] = table.get('annotation') ?? [];
    const cells: any[] = [
      h('td', { class: 'add-rule-add' }, [
        h('button', {
          class: 'action-icon tjs-plus',
          type: 'button',
          title: deps.t('Add rule'),
          onClick: (e: MouseEvent) => { e.preventDefault(); commands.addRule(); }
        }, '+')
      ])
    ];
    if (inputs.length === 0) cells.push(h('td', { class: 'add-rule input-cell' }, '-'));
    inputs.forEach((input, i) => cells.push(h('td', { class: 'add-rule input-cell', key: input.id }, i === 0 ? '-' : null)));
    if (outputs.length === 0) cells.push(h('td', { class: 'add-rule output-cell' }, null));
    outputs.forEach((output) => cells.push(h('td', { class: 'add-rule output-cell', key: output.id }, null)));
    if (annotations.length === 0) cells.push(h('td', { class: 'add-rule annotation' }, null));
    annotations.forEach((ann) => cells.push(h('td', { class: 'add-rule annotation', key: ann.id }, null)));
    return h('tfoot', { class: 'actionable add-rule' }, h('tr', {}, cells));
  };
  const components = instance.get('components');
  components.onGetComponent('table.before', () => titleBar.PropertiesBar);
  components.onGetComponent('table.head', () => HeadComponent);
  components.onGetComponent('table.body', () => BodyComponent);
  components.onGetComponent('table.foot', () => FootComponent);
  instance.get('eventBus').on('selection.changed', rerenderTreeLocal);

  // 双击就地编辑（输入/输出/注解均支持；行号格除外，只读态禁止）
  instance.get('eventBus').on('cell.dblclick', ({ id }: any) => {
    if (!editable) return;
    const cell = instance.get('elementRegistry').get(id);
    if (!cell || !cell.row) return;
    const spec = colSpecs[cell.col ? cell.row.root.cols.indexOf(cell.col) : -1];
    if (!spec || spec.colType === 'rownum') return;
    if (!cell.businessObject && spec.colType !== 'annotation') return;
    edit.cellId = id;
    edit.kind = 'cell';
    rerenderTreeLocal();
  });

  // 图侧命令栈变更 → 同帧 rAF 合并去重；纯文本变更走局部重渲，结构变更才整表 rebuild
  const onDiagramChanged = (): void => {
    if (destroyed || changeRafId !== null) return;
    changeRafId = requestAnimationFrame(() => {
      changeRafId = null;
      if (destroyed) return;
      const nextSig = structureSignature(table);
      if (nextSig === lastSignature) {
        edit.cellId = null;
        edit.kind = null;
        rerenderTreeLocal();
      } else {
        rebuild();
      }
    });
  };
  deps.eventBus.on('commandStack.changed', onDiagramChanged);

  rebuild();

  const solidifyColumnWidths = (): void => {
    if (destroyed || solidifyRafId !== null) return;
    solidifyRafId = requestAnimationFrame(() => {
      solidifyRafId = null;
      if (destroyed) return;
      const row = container.querySelector('.tjs-head-row');
      if (!row) return;
      syncTableMetrics(container);
    });
  };
  instance.get('eventBus').on('root.added' as any, solidifyColumnWidths);
  solidifyColumnWidths();

  return {
    rebuild,
    destroy: () => {
      destroyed = true;
      if (changeRafId !== null) {
        cancelAnimationFrame(changeRafId);
        changeRafId = null;
      }
      if (solidifyRafId !== null) {
        cancelAnimationFrame(solidifyRafId);
        solidifyRafId = null;
      }
      deps.eventBus.off('commandStack.changed', onDiagramChanged);
      header.closeClauseEditor();
      try {
        instance.destroy();
      } catch {
        /* 容器可能已被视图层拆除 */
      }
      container.textContent = '';
    }
  };
}
