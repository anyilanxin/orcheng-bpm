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
 * DMN 交互规则（需求端点矩阵单一事实源见 meta/RequirementSpec.ts）：
 * - 预览模式（!dmnMode.isEditable()）在规则层全票否决 create/move/resize/reconnect/delete；
 * - 需求连线方向严格由 RequirementSpec 裁决；
 * - 重接（connection.reconnect）强制新旧连线类型一致，防非法跨宿；
 * - DecisionService 容器仅收 Decision 且整体落入单一分区（使用 context.position 与 SIZES.SERVICE_DIVIDER_Y）。
 */
import RuleProvider from 'diagram-js/lib/features/rules/RuleProvider';
import { SIZES, type DmnElementTypes } from '../meta/ElementTypes';
import { requirementPairOf } from '../meta/RequirementSpec';
import type { DmnMode } from '../mode/DmnMode';

/** 关联的合法端点类型（DRG 五形状 + 注记，双向） */
const ASSOCIATION_EXTRA = 'dmn:TextAnnotation';

/** 按端点现型推导连线类型（palette 全局连线工具：拖出时按 source/target 裁决） */
export function connectionTypeFor(
  sourceType: string,
  targetType: string,
  isDrgShape: (type: string | undefined | null) => boolean = defaultIsDrgShape
): string | null {
  const pair = requirementPairOf(sourceType, targetType);
  if (pair) {
    return pair.type;
  }
  const allowed = (t: string) => t === ASSOCIATION_EXTRA || isDrgShape(t);
  if (
    (sourceType === ASSOCIATION_EXTRA || targetType === ASSOCIATION_EXTRA) &&
    allowed(sourceType) &&
    allowed(targetType)
  ) {
    return 'dmn:Association';
  }
  return null;
}

function defaultIsDrgShape(type: string | undefined | null): boolean {
  return (
    type === 'dmn:Decision' ||
    type === 'dmn:InputData' ||
    type === 'dmn:BusinessKnowledgeModel' ||
    type === 'dmn:KnowledgeSource' ||
    type === 'dmn:DecisionService'
  );
}

export class DmnRules extends RuleProvider {
  static $inject = ['eventBus', 'dmnMode', 'dmnElementTypes'];

  constructor(
    eventBus: any,
    private readonly dmnMode: DmnMode,
    private readonly elementTypes: DmnElementTypes
  ) {
    super(eventBus);
  }

  override init(): void {
    this.addRule('connection.create', (context: any) => this.canCreateConnection(context));
    this.addRule('connection.reconnect', (context: any) => this.canReconnect(context));
    this.addRule('shape.create', (context: any) => this.canCreateShape(context));
    this.addRule('shape.resize', (context: any) => this.canResize(context));
    this.addRule('elements.move', (context: any) => this.canMove(context));
    this.addRule('elements.delete', () => this.dmnMode.isEditable());
  }

  private canCreateConnection(context: any): boolean | Record<string, unknown> {
    if (!this.dmnMode.isEditable()) {
      return false;
    }
    const { source, target } = context;
    if (!source || !target || source === target) {
      return false;
    }
    const sourceType = source.businessObject?.$type ?? source.type;
    const targetType = target.businessObject?.$type ?? target.type;
    if (!sourceType || !targetType) {
      return false;
    }
    const effectiveType = connectionTypeFor(
      sourceType,
      targetType,
      (t) => this.elementTypes.isDrgShapeType(t)
    );
    if (!effectiveType) {
      return false;
    }
    return { type: effectiveType };
  }

  private canReconnect(context: any): boolean {
    if (!this.dmnMode.isEditable()) {
      return false;
    }
    const { connection, source, target } = context;
    if (!source || !target || source === target) {
      return false;
    }
    const sourceType = source.businessObject?.$type ?? source.type;
    const targetType = target.businessObject?.$type ?? target.type;
    const effectiveType = connectionTypeFor(
      sourceType,
      targetType,
      (t) => this.elementTypes.isDrgShapeType(t)
    );
    if (!effectiveType) {
      return false;
    }
    const oldType = connection?.businessObject?.$type ?? connection?.type;
    if (oldType && oldType !== effectiveType) {
      return false;
    }
    return true;
  }

  private canCreateShape(context: any): boolean {
    if (!this.dmnMode.isEditable()) {
      return false;
    }
    const { target, shape, position } = context;
    if (!target || target.type === 'dmn:Definitions') {
      return true;
    }
    return this.fitsDecisionService(target, shape, position);
  }

  private canResize(context: any): boolean {
    if (!this.dmnMode.isEditable()) {
      return false;
    }
    const type = context.shape?.businessObject?.$type ?? '';
    return Boolean(this.elementTypes.shapeMetaOf(type)?.resizable);
  }

  private canMove(context: any): boolean {
    if (!this.dmnMode.isEditable()) {
      return false;
    }
    const { shapes, target } = context;
    if (!target || target.type === 'dmn:Definitions') {
      return true;
    }
    if (target.businessObject?.$type !== 'dmn:DecisionService') {
      return false;
    }
    const delta = context.delta ?? { x: 0, y: 0 };
    return shapes.every(
      (shape: any) =>
        shape.businessObject?.$type === 'dmn:Decision' &&
        this.fitsServiceRegion(target, shape.y + delta.y, shape.height)
    );
  }

  /** DS 分区容纳判定：形状整体落入单一分区（上带或下区），不许跨分割线 */
  private fitsServiceRegion(service: any, top: number, height: number): boolean {
    const divider = service.y + (service.dividerY ?? SIZES.SERVICE_DIVIDER_Y);
    const bottom = top + height;
    return bottom <= divider || top >= divider;
  }

  private fitsDecisionService(
    target: any,
    shape: any,
    position?: { x: number; y: number }
  ): boolean {
    if (target.businessObject?.$type !== 'dmn:DecisionService') {
      return false;
    }
    if (shape.businessObject?.$type !== 'dmn:Decision') {
      return false;
    }
    // shape.create 时 shape.y 可能尚未赋值，优先使用 context.position（中心点坐标）
    const height = shape.height ?? SIZES.DECISION_H;
    const top =
      typeof position?.y === 'number'
        ? position.y - height / 2
        : shape.y;
    if (typeof top !== 'number') {
      return false;
    }
    return this.fitsServiceRegion(target, top, height);
  }
}
