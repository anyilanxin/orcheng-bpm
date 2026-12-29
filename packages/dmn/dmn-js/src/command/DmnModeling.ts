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
 * DMN 建模门面：diagram-js Modeling 特化——形状/连线几何命令走基座，
 * 语义命令（属性/批量/列表/重排/子句）注册自有 handler。
 */
import Modeling from 'diagram-js/lib/features/modeling/Modeling';
import {
  UpdatePropertiesHandler,
  UpdateModdlePropertiesHandler,
  UpdateModdleBatchHandler,
  UpdateLabelHandler
} from './DmnUpdateHandlers';
import {
  ListAddHandler,
  ListRemoveHandler,
  ListMoveHandler,
  ClauseAddHandler,
  ClauseRemoveHandler
} from './DmnListHandlers';
import { SetColorHandler, type DmnElementColors } from './SetColorHandler';
import type { DmnFactory } from '../factory/DmnFactory';
import type { BkmExpressionMode } from '../meta/ElementTypes';
import {
  createExpression,
  ensureVariable,
  type ExpressionKind
} from '../meta/ExpressionRegistry';

export class DmnModeling extends Modeling {
  static $inject = ['eventBus', 'elementFactory', 'commandStack', 'dmnFactory'];

  /** 基座 Modeling 的命令栈（protected 转自有私有名，命令门面统一出口） */
  private get commandStack(): { execute(id: string, context: any): void } {
    return (this as unknown as { _commandStack: { execute(id: string, context: any): void } })._commandStack;
  }

  constructor(eventBus: any, elementFactory: any, commandStack: any, private readonly dmnFactory: DmnFactory) {
    super(eventBus, elementFactory, commandStack);
    commandStack.registerHandler('properties.update', UpdatePropertiesHandler as any);
    commandStack.registerHandler('element.updateModdleProperties', UpdateModdlePropertiesHandler as any);
    commandStack.registerHandler('element.updateModdleBatch', UpdateModdleBatchHandler as any);
    commandStack.registerHandler('label.update', UpdateLabelHandler as any);
    commandStack.registerHandler('dmn.list.add', ListAddHandler as any);
    commandStack.registerHandler('dmn.list.remove', ListRemoveHandler as any);
    commandStack.registerHandler('dmn.list.move', ListMoveHandler as any);
    commandStack.registerHandler('dmn.table.clause.add', ClauseAddHandler as any);
    commandStack.registerHandler('dmn.table.clause.remove', ClauseRemoveHandler as any);
    commandStack.registerHandler('element.setColor', SetColorHandler as any);
  }

  updateProperties(element: any, properties: Record<string, any>): void {
    this.commandStack.execute('properties.update', { element, properties });
  }

  updateModdleProperties(element: any, moddleElement: any, properties: Record<string, any>): void {
    this.commandStack.execute('element.updateModdleProperties', { element, moddleElement, properties });
  }

  /** 单命令原子更新多个 moddle 节点属性 */
  updateModdleBatch(
    element: any,
    updates: Array<{ moddleElement: any; properties: Record<string, any> }>
  ): void {
    if (!updates.length) {
      return;
    }
    this.commandStack.execute('element.updateModdleBatch', { element, updates });
  }

  updateLabel(element: any, text: string): void {
    this.commandStack.execute('label.update', { element, text });
  }

  /**
   * 元素填充/描边颜色（bioc:fill / bioc:stroke 扩展惯例，DI 属性往返）。
   * 未传字段保持不变；传 undefined 清除（回落主题缺省）。
   */
  setColor(elements: any | any[], colors: DmnElementColors): void {
    this.commandStack.execute('element.setColor', {
      elements: Array.isArray(elements) ? elements : [elements],
      colors
    });
  }

  listAdd(element: any, moddleElement: any, property: string, item: any, index?: number): void {
    this.commandStack.execute('dmn.list.add', { element, moddleElement, property, item, index });
  }

  listRemove(element: any, moddleElement: any, property: string, item: any): void {
    this.commandStack.execute('dmn.list.remove', { element, moddleElement, property, item });
  }

  listMove(element: any, moddleElement: any, property: string, fromIndex: number, toIndex: number): void {
    this.commandStack.execute('dmn.list.move', { element, moddleElement, property, fromIndex, toIndex });
  }

  clauseAdd(
    element: any,
    context: { table: any; property: string; entryProperty: string; clause: any; createEntry: () => any; index?: number }
  ): void {
    this.commandStack.execute('dmn.table.clause.add', { element, ...context });
  }

  clauseRemove(
    element: any,
    context: { table: any; property: string; entryProperty: string; clause: any; createEntry: () => any }
  ): void {
    this.commandStack.execute('dmn.table.clause.remove', { element, ...context });
  }

  /**
   * BKM 表达式模式切换（Literal expression ⇄ Empty，Empty=无下钻角标）：
   * 切 Literal 时原子创建 encapsulatedLogic（FunctionDefinition 包 LiteralExpression）
   * 并确保 bo.variable 存在（引擎读取 BKM 变量契约）；Empty 置 undefined。
   */
  switchBkmExpression(element: any, mode: BkmExpressionMode): void {
    const bo = element.businessObject;
    if (mode === 'literal') {
      const value = this.dmnFactory.create<any>({
        $type: 'dmn:FunctionDefinition',
        body: createExpression(this.dmnFactory, 'dmn:LiteralExpression')
      });
      const properties: Record<string, any> = { encapsulatedLogic: value };
      if (!bo.get?.('variable') && !bo.variable) {
        properties.variable = ensureVariable(this.dmnFactory, bo);
      }
      this.updateModdleBatch(element, [{ moddleElement: bo, properties }]);
      return;
    }
    this.updateModdleProperties(element, bo, { encapsulatedLogic: undefined });
  }

  /**
   * Decision 逻辑切换（消费 ExpressionRegistry 统一创建全部六类表达式或置空）：
   * 切 dmn:LiteralExpression 时原子确保 bo.variable 存在。
   */
  switchDecisionLogic(element: any, kind: ExpressionKind | 'empty'): void {
    const bo = element.businessObject;
    if (kind === 'empty') {
      this.updateModdleProperties(element, bo, { decisionLogic: undefined });
      return;
    }
    const value = createExpression(this.dmnFactory, kind);
    const properties: Record<string, any> = { decisionLogic: value };
    if (kind === 'dmn:LiteralExpression' && !bo.get?.('variable') && !bo.variable) {
      properties.variable = ensureVariable(this.dmnFactory, bo);
    }
    this.updateModdleBatch(element, [{ moddleElement: bo, properties }]);
  }

  /** Decision 表达式模式切换（保留旧签名，委托 switchDecisionLogic） */
  switchDecisionExpression(element: any, mode: 'table' | 'literal' | 'empty'): void {
    const kind: ExpressionKind | 'empty' =
      mode === 'table'
        ? 'dmn:DecisionTable'
        : mode === 'literal'
          ? 'dmn:LiteralExpression'
          : 'empty';
    this.switchDecisionLogic(element, kind);
  }
}
