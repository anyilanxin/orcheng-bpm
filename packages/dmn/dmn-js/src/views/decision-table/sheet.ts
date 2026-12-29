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
 * 决策表 Sheet 模型派生（DMN 语义树 → table-js 行列结构，纯函数）与
 * 列宽常量、命中策略/聚合词表、表级几何同步。
 * 版式/交互对齐 orcheng-modeler 的 dmn-js-decision-table 组件层。
 */
export { BUILTIN_TYPES } from '../shared/typeSelect';

/** 列规格（模型派生的列描述；key 供列宽 WeakMap 弱引用） */
export interface ColSpec {
  key: object;
  colType: 'rownum' | 'input' | 'output' | 'annotation';
  clause: any | null;
  group: string;
  isFamilyTail: boolean;
  family: 'input' | 'output' | 'annotation' | null;
}

/** 列宽记忆（WeakMap 按子句 bo 弱引用：换根重渲后手动调宽不丢） */
export const COL_WIDTHS = new WeakMap<object, number>();
const ROWNUM_COL_KEY: object = { col: 'rownum' };
const EMPTY_INPUT_COL_KEY: object = { col: 'empty-input' };
const EMPTY_OUTPUT_COL_KEY: object = { col: 'empty-output' };
const EMPTY_ANN_COL_KEY: object = { col: 'empty-ann' };
export const MIN_COL_WIDTH = 40;
/** 默认列宽（对齐 orcheng-modeler：行号 56 / 数据列 192） */
export const INDEX_COL_WIDTH = 56;
export const DEFAULT_COL_WIDTH = 192;

/** 命中策略词表（DMN 1.6 §7.2.4；label/explanation 对齐 orcheng-modeler） */
export const HIT_POLICIES: Array<{ value: string; label: string; explanation: string }> = [
  { value: 'UNIQUE', label: 'Unique', explanation: 'At most one rule matches (multiple matches raise an error)' },
  { value: 'FIRST', label: 'First', explanation: 'First matching rule from top to bottom' },
  { value: 'PRIORITY', label: 'Priority', explanation: 'Highest-priority output wins' },
  { value: 'ANY', label: 'Any', explanation: 'Any match (multiple matches must share the same output, else error)' },
  { value: 'COLLECT', label: 'Collect', explanation: 'Collect all matched outputs (aggregable)' },
  { value: 'RULE ORDER', label: 'Rule order', explanation: 'Return all matches in rule declaration order' },
  { value: 'OUTPUT ORDER', label: 'Output order', explanation: 'Return all matches in output priority order' }
];

/** COLLECT 聚合方式（DMN 1.6 §7.2.4） */
export const COLLECT_AGGREGATIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'None' },
  { value: 'SUM', label: 'SUM' },
  { value: 'MIN', label: 'MIN' },
  { value: 'MAX', label: 'MAX' },
  { value: 'COUNT', label: 'COUNT' }
];

/** 决策表结构签名（用于区分结构变更与纯文本变更，实现局部重渲） */
export function structureSignature(table: any): string {
  const ids = (key: string) => ((table.get(key) ?? []) as any[]).map((x) => x?.id ?? '').join(',');
  return `${ids('input')}|${ids('output')}|${ids('annotation')}|${ids('rule')}`;
}

/** 模型 → Sheet 行列结构（行号列 + 输入/输出/注记三族严格对齐，族空补占位列、短数组安全补空槽） */
export function buildSheetModel(table: any): { colSpecs: ColSpec[]; cols: any[]; rows: any[] } {
  const inputs: any[] = table.get('input') ?? [];
  const outputs: any[] = table.get('output') ?? [];
  const annotations: any[] = table.get('annotation') ?? [];
  const rules: any[] = table.get('rule') ?? [];

  const colSpecs: ColSpec[] = [];
  const cols: any[] = [];
  const pushClauseCols = (
    clauses: any[], colType: 'input' | 'output' | 'annotation',
    firstLabel: string, emptyKey: object, family: 'input' | 'output' | 'annotation'
  ): void => {
    const list: ColSpec[] = clauses.length > 0
      ? clauses.map((clause, i) => ({
          key: clause, colType, clause, group: i === 0 ? firstLabel : 'And',
          isFamilyTail: i === clauses.length - 1, family
        }))
      : [{ key: emptyKey, colType, clause: null, group: firstLabel, isFamilyTail: true, family }];
    list.forEach((spec) => {
      colSpecs.push(spec);
      cols.push({ id: `col-${colType}-${spec.clause ? spec.clause.id : 'empty'}`, colType, businessObject: spec.clause, cells: [] });
    });
  };
  colSpecs.push({ key: ROWNUM_COL_KEY, colType: 'rownum', clause: null, group: '', isFamilyTail: false, family: null });
  cols.push({ id: 'col-rownum', colType: 'rownum', businessObject: null, cells: [] });
  pushClauseCols(inputs, 'input', 'When', EMPTY_INPUT_COL_KEY, 'input');
  pushClauseCols(outputs, 'output', 'Then', EMPTY_OUTPUT_COL_KEY, 'output');
  pushClauseCols(annotations, 'annotation', 'Annotations', EMPTY_ANN_COL_KEY, 'annotation');

  const mkCell = (id: string, businessObject: any): any => ({ id, businessObject });
  const rows = rules.map((rule) => {
    const inputEntries: any[] = rule.get('inputEntry') ?? [];
    const outputEntries: any[] = rule.get('outputEntry') ?? [];
    const annotationEntries: any[] = rule.get('annotationEntry') ?? [];
    const cells: any[] = [mkCell(`cell-rownum-${rule.id}`, null)];

    if (inputs.length > 0) {
      inputs.forEach((_in, i) => cells.push(mkCell(`cell-in-${rule.id}-${i}`, inputEntries[i] ?? null)));
    } else {
      cells.push(mkCell(`cell-in-empty-${rule.id}`, null));
    }

    if (outputs.length > 0) {
      outputs.forEach((_out, i) => cells.push(mkCell(`cell-out-${rule.id}-${i}`, outputEntries[i] ?? null)));
    } else {
      cells.push(mkCell(`cell-out-empty-${rule.id}`, null));
    }

    if (annotations.length > 0) {
      annotations.forEach((_ann, i) => cells.push(mkCell(`cell-ann-${rule.id}-${i}`, annotationEntries[i] ?? null)));
    } else {
      cells.push(mkCell(`cell-ann-empty-${rule.id}`, null));
    }

    return { id: `row-${rule.id}`, businessObject: rule, cells };
  });

  rows.forEach((row) => {
    if (row.cells.length !== cols.length) {
      throw new Error(`row ${row.id} cells ${row.cells.length} != cols ${cols.length}`);
    }
  });
  return { colSpecs, cols, rows };
}

/** 表级几何同步：.tjs-table 总宽下限=列宽和 */
export function syncTableMetrics(container: HTMLElement): void {
  const tableEl = container.querySelector('.tjs-table') as HTMLTableElement | null;
  const row = container.querySelector('.tjs-head-row');
  if (!tableEl || !row) return;
  const sum = Array.from(row.children).reduce((s, c) => s + (c as HTMLElement).offsetWidth, 0);
  tableEl.style.minWidth = `${sum}px`;
}
