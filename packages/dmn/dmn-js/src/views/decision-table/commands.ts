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
 * version 2 for more details (a copy is included in the licenses/ directory that
 * accompanied this work).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 决策表命令桥：加列/删列/加行/插行/移行/删行/单元格/注解/列批量编辑——
 * 全走 DmnModeling（第一参恒为画布 element，保证 elements.changed 命中画布与可撤销）。
 */
import type { DmnFactory } from '../../factory/DmnFactory';
import type { DmnModeling } from '../../command/DmnModeling';
import type { ColSpec } from './sheet';
import type { EditState } from './editing';

export interface TableCommandsDeps {
  element: any;
  factory: DmnFactory;
  modeling: DmnModeling | null;
}

export interface ClauseEdits {
  label?: string;
  expressionOrName?: string;
  inputVariable?: string;
  typeRef?: string;
  allowedValues?: string;
}

export function createTableCommands(deps: TableCommandsDeps, table: any, edit: EditState) {
  const cellText = (cell: any, colType?: ColSpec['colType']): string => {
    const bo = cell.businessObject;
    if (bo) {
      return bo.get('text') ?? '';
    }
    if (colType === 'annotation') {
      return cell.row?.businessObject?.get('description') ?? '';
    }
    return '';
  };

  const commitCell = (cell: any, value: string, colType?: ColSpec['colType']): void => {
    if (!deps.modeling) return;
    edit.cellId = null;
    edit.kind = null;
    const bo = cell.businessObject;
    if (bo) {
      deps.modeling.updateModdleProperties(deps.element, bo, { text: value });
      return;
    }
    if (colType === 'annotation' && cell.row?.businessObject) {
      const rule = cell.row.businessObject;
      deps.modeling.updateModdleProperties(deps.element, rule, { description: value || undefined });
    }
  };

  const addClause = (kind: 'input' | 'output'): void => {
    if (!deps.modeling) return;
    const clause = kind === 'input'
      ? deps.factory.create<any>({
          $type: 'dmn:InputClause',
          inputExpression: deps.factory.create<any>({ $type: 'dmn:LiteralExpression', text: '' })
        })
      : deps.factory.create<any>({ $type: 'dmn:OutputClause' });
    deps.modeling.clauseAdd(deps.element, {
      table,
      property: kind,
      entryProperty: kind === 'input' ? 'inputEntry' : 'outputEntry',
      clause,
      createEntry: () => deps.factory.create<any>(
        kind === 'input' ? { $type: 'dmn:UnaryTests', text: '' } : { $type: 'dmn:LiteralExpression', text: '' }
      )
    });
  };

  const removeClause = (spec: ColSpec): void => {
    if (!deps.modeling || !spec.clause) return;
    deps.modeling.clauseRemove(deps.element, {
      table,
      property: spec.family as 'input' | 'output' | 'annotation',
      entryProperty: spec.family === 'input' ? 'inputEntry' : spec.family === 'output' ? 'outputEntry' : 'annotationEntry',
      clause: spec.clause,
      createEntry: () => null as any
    });
  };

  const addRule = (index?: number): void => {
    if (!deps.modeling) return;
    const inputs: any[] = table.get('input') ?? [];
    const outputs: any[] = table.get('output') ?? [];
    const annotations: any[] = table.get('annotation') ?? [];
    const rule = deps.factory.create<any>({
      $type: 'dmn:DecisionRule',
      inputEntry: inputs.map(() => deps.factory.create<any>({ $type: 'dmn:UnaryTests', text: '' })),
      outputEntry: outputs.map(() => deps.factory.create<any>({ $type: 'dmn:LiteralExpression', text: '' })),
      annotationEntry: annotations.map(() => deps.factory.create<any>({ $type: 'dmn:RuleAnnotation', text: '' }))
    });
    deps.modeling.listAdd(deps.element, table, 'rule', rule, index);
  };

  const moveRule = (fromIndex: number, toIndex: number): void => {
    if (!deps.modeling || fromIndex === toIndex) return;
    deps.modeling.listMove(deps.element, table, 'rule', fromIndex, toIndex);
  };

  const removeRule = (rule: any): void => {
    if (!deps.modeling) return;
    deps.modeling.listRemove(deps.element, table, 'rule', rule);
  };

  /** 批量提交列属性编辑（单命令原子撤销） */
  const commitClauseEdits = (spec: ColSpec, edits: ClauseEdits): void => {
    if (!deps.modeling || !spec.clause) return;
    edit.cellId = null;
    edit.kind = null;
    const clause = spec.clause;
    const updates: Array<{ moddleElement: any; properties: Record<string, any> }> = [];
    const clauseProps: Record<string, any> = {};

    if (spec.colType === 'input') {
      const oldLabel = clause.get('label') ?? '';
      if (edits.label !== undefined && edits.label !== oldLabel) {
        clauseProps.label = edits.label || undefined;
      }
      const oldVar = clause.get('orcheng:inputVariable') ?? '';
      if (edits.inputVariable !== undefined && edits.inputVariable !== oldVar) {
        clauseProps['orcheng:inputVariable'] = edits.inputVariable || undefined;
      }

      const expr = clause.get('inputExpression');
      const oldExprText = expr?.get('text') ?? '';
      const oldTypeRef = expr?.get('typeRef') ?? '';
      const exprTextChanged = edits.expressionOrName !== undefined && edits.expressionOrName !== oldExprText;
      const typeChanged = edits.typeRef !== undefined && (edits.typeRef || '') !== oldTypeRef;
      if (exprTextChanged || typeChanged) {
        if (expr) {
          const exprProps: Record<string, any> = {};
          if (exprTextChanged) exprProps.text = edits.expressionOrName;
          if (typeChanged) exprProps.typeRef = edits.typeRef || undefined;
          updates.push({ moddleElement: expr, properties: exprProps });
        } else {
          clauseProps.inputExpression = deps.factory.create<any>({
            $type: 'dmn:LiteralExpression',
            text: edits.expressionOrName ?? '',
            ...(edits.typeRef ? { typeRef: edits.typeRef } : {})
          });
        }
      }

      const oldAllowed = clause.get('inputValues')?.get('text') ?? '';
      if (edits.allowedValues !== undefined && edits.allowedValues !== oldAllowed) {
        const existingValues = clause.get('inputValues');
        if (!edits.allowedValues) {
          clauseProps.inputValues = undefined;
        } else if (existingValues) {
          updates.push({ moddleElement: existingValues, properties: { text: edits.allowedValues } });
        } else {
          clauseProps.inputValues = deps.factory.create<any>({
            $type: 'dmn:UnaryTests',
            text: edits.allowedValues
          });
        }
      }
    } else if (spec.colType === 'output') {
      const oldLabel = clause.get('label') ?? '';
      if (edits.label !== undefined && edits.label !== oldLabel) {
        clauseProps.label = edits.label || undefined;
      }
      const oldName = clause.get('name') ?? '';
      if (edits.expressionOrName !== undefined && edits.expressionOrName !== oldName) {
        clauseProps.name = edits.expressionOrName || undefined;
      }
      const oldTypeRef = clause.get('typeRef') ?? '';
      if (edits.typeRef !== undefined && (edits.typeRef || '') !== oldTypeRef) {
        clauseProps.typeRef = edits.typeRef || undefined;
      }

      const oldAllowed = clause.get('outputValues')?.get('text') ?? '';
      if (edits.allowedValues !== undefined && edits.allowedValues !== oldAllowed) {
        const existingValues = clause.get('outputValues');
        if (!edits.allowedValues) {
          clauseProps.outputValues = undefined;
        } else if (existingValues) {
          updates.push({ moddleElement: existingValues, properties: { text: edits.allowedValues } });
        } else {
          clauseProps.outputValues = deps.factory.create<any>({
            $type: 'dmn:UnaryTests',
            text: edits.allowedValues
          });
        }
      }
    }

    if (Object.keys(clauseProps).length > 0) {
      updates.unshift({ moddleElement: clause, properties: clauseProps });
    }
    if (updates.length > 0) {
      deps.modeling.updateModdleBatch(deps.element, updates);
    }
  };

  const commitColName = (spec: ColSpec, v: string): void => {
    commitClauseEdits(spec, { expressionOrName: v });
  };

  const commitColType = (spec: ColSpec, v: string): void => {
    commitClauseEdits(spec, { typeRef: v });
  };

  return {
    cellText,
    commitCell,
    addClause,
    removeClause,
    addRule,
    moveRule,
    removeRule,
    commitClauseEdits,
    commitColName,
    commitColType
  };
}

export type TableCommands = ReturnType<typeof createTableCommands>;
