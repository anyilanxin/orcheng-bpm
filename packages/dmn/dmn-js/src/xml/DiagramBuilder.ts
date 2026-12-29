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
 * 建图器：moddle 语义树（含 DI 图）→ 画布元素。
 *
 * DI 节点来自树上的 dmnDI.diagrams[]（描述驱动解析），此处归一为内部视图
 * 后建图：DecisionService 容器 → 普通 DRG 形状/制品 → 连线（三类需求连线
 * 端点=引用方向，关联=sourceRef/targetRef）。DS 子级画布父级按**引用集**
 * 预建 Map<decisionId, dsShape> 推导（encapsulatedDecision/outputDecision），
 * 消除 O(N×M) 扫描；需求连线直接透传 host，消除 O(N×E) 反查。
 */
import type Canvas from 'diagram-js/lib/core/Canvas';
import type { DmnElementFactory } from '../factory/DmnElementFactory';
import { REQUIREMENT_SPECS, requirementSource } from '../meta/RequirementSpec';
import { readDiView, type DiView } from './DiMapper';
import { mainDiagram, diagramOfElement, referenceId, type DmnParseResult } from './DmnReader';

export { requirementSource };

/** 语义树全遍历（改 ID 时 href 全树重写等通用遍历） */
export function walkSemanticTree(node: any, visit: (bo: any) => void, seen = new Set<unknown>()): void {
  if (!node || typeof node !== 'object' || seen.has(node)) {
    return;
  }
  seen.add(node);
  if (node.$type) {
    visit(node);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      value.forEach((item) => walkSemanticTree(item, visit, seen));
    } else if (value && typeof value === 'object' && (value as any).$type) {
      walkSemanticTree(value, visit, seen);
    }
  }
}

export class DiagramBuilder {
  static $inject = ['canvas', 'elementFactory', 'dmnDocumentState'];

  constructor(
    private readonly canvas: Canvas,
    private readonly elementFactory: DmnElementFactory,
    private readonly state: { definitions: any }
  ) {}

  build(parseResult: DmnParseResult): void {
    const { definitions } = parseResult;
    const main = mainDiagram(definitions);
    if (!main) {
      throw new Error('无法定位 DMNDiagram：文档不含 dmnDI.diagrams（无 DI 的文档暂不支持，见需求文档缓执行项）');
    }
    const diById = collectDiViews(main.diagram);
    const created = new Map<string, any>();

    // 画布根直接承载 Definitions 本体（DMN 无 BPMN 的平面目标间接层），
    // 主图 DMNDiagram（树上真 DI 节点）只作 di 附着
    const root = this.elementFactory.createRoot({
      type: 'dmn:Definitions',
      businessObject: definitions,
      di: main.diagram
    });
    this.canvas.setRootElement(root);

    // 1. DecisionService 容器先建，并预建 decisionId → dsShape 映射（消除 O(N×M) 扫描）
    const serviceByDecisionId = new Map<string, any>();
    for (const bo of definitions.drgElement ?? []) {
      if (bo.$type === 'dmn:DecisionService') {
        const dsShape = this.buildShape(bo, diById, root, created);
        if (!dsShape) {
          continue;
        }
        const members = [...(bo.encapsulatedDecision ?? []), ...(bo.outputDecision ?? [])];
        for (const member of members) {
          const decisionId = referenceId(member) || member?.id;
          if (decisionId && !serviceByDecisionId.has(decisionId)) {
            serviceByDecisionId.set(decisionId, dsShape);
          }
        }
      }
    }

    // 2. 其余 DRG 形状 + 制品（注记）：DS 成员（引用集）挂 DS，其余挂根
    for (const bo of definitions.drgElement ?? []) {
      if (bo.$type !== 'dmn:DecisionService') {
        const parent = bo.$type === 'dmn:Decision'
          ? (serviceByDecisionId.get(bo.id) ?? root)
          : root;
        this.buildShape(bo, diById, parent, created);
      }
    }
    for (const bo of definitions.artifact ?? []) {
      if (bo.$type === 'dmn:TextAnnotation') {
        this.buildShape(bo, diById, root, created);
      }
    }

    // 3. 连线（端点形状就位后）：需求连线（宿主集合遍历，直传 host）+ 关联（artifact）
    this.buildRequirements(definitions, diById, created);
    this.buildAssociations(definitions, diById, created);
  }

  /**
   * 决策/BKM 下钻平面建图：为元素建独立画布根（隐藏图层，切换由
   * PlaneService 驱动）。平面图可不存在（首次下钻空平面）——根不挂 di，
   * 首个内容落平面时由 DmnUpdater 懒建。根 id 用 `{bo.id}_plane`：主图上
   * 该元素形状已占 bo.id，注册表同 id 冲突。
   */
  buildElementPlane(bo: any): any {
    const diagram = diagramOfElement(this.state.definitions, bo);
    const root = this.elementFactory.createRoot({
      type: bo.$type,
      businessObject: bo,
      id: `${bo.id}_plane`,
      di: diagram ?? undefined
    });
    this.canvas.addRootElement(root);
    return root;
  }

  private buildShape(bo: any, diById: Map<string, DiView>, parent: any, created: Map<string, any>): any | null {
    const di = diById.get(bo.id);
    if (!di || di.kind !== 'shape' || created.has(bo.id)) {
      return null;
    }
    const shape = this.elementFactory.createShape({
      id: bo.id,
      type: bo.$type,
      businessObject: bo,
      x: di.bounds?.x,
      y: di.bounds?.y,
      width: di.bounds?.width,
      height: di.bounds?.height,
      dividerY: di.dividerY,
      ...(di.colors ? { colors: di.colors } : {}),
      di: di.node,
      parent
    });
    this.canvas.addShape(shape, parent);
    created.set(bo.id, shape);
    return shape;
  }

  /** 需求连线：遍历各宿主集合，source=required* 引用、target=直传 host（O(N+E)） */
  private buildRequirements(definitions: any, diById: Map<string, DiView>, created: Map<string, any>): void {
    for (const host of definitions.drgElement ?? []) {
      for (const spec of REQUIREMENT_SPECS) {
        for (const bo of host.get?.(spec.hostProperty) ?? host[spec.hostProperty] ?? []) {
          this.buildConnection(bo, diById, created, host);
        }
      }
    }
  }

  private buildAssociations(definitions: any, diById: Map<string, DiView>, created: Map<string, any>): void {
    for (const bo of definitions.artifact ?? []) {
      if (bo.$type === 'dmn:Association') {
        this.buildConnection(bo, diById, created);
      }
    }
  }

  private buildConnection(
    bo: any,
    diById: Map<string, DiView>,
    created: Map<string, any>,
    requirementHost?: any
  ): void {
    if (created.has(bo.id)) {
      return;
    }
    const di = diById.get(bo.id);
    if (!di || di.kind !== 'edge') {
      return;
    }
    const sourceBo = bo.$type === 'dmn:Association' ? bo.sourceRef : requirementSource(bo);
    const targetBo = bo.$type === 'dmn:Association' ? bo.targetRef : requirementHost;
    const source = sourceBo ? created.get(referenceId(sourceBo) || sourceBo.id) : undefined;
    const target = targetBo ? created.get(referenceId(targetBo) || targetBo.id) : undefined;
    if (!source || !target) {
      return;
    }
    const connection = this.elementFactory.createConnection({
      id: bo.id,
      type: bo.$type,
      businessObject: bo,
      source,
      target,
      waypoints: di.waypoints?.map((w) => ({ x: w.x, y: w.y })),
      ...(di.colors ? { colors: di.colors } : {}),
      di: di.node,
      parent: source.parent
    });
    this.canvas.addConnection(connection, source.parent);
    created.set(bo.id, connection);
  }
}

/** 一张 DMNDiagram 的 DI 节点 → {语义 id → 内部视图} */
function collectDiViews(diagram: any | null): Map<string, DiView> {
  const map = new Map<string, DiView>();
  for (const node of diagram?.diagramElements ?? []) {
    const view = readDiView(node);
    if (view) {
      map.set(view.dmnElementRef, view);
    }
  }
  return map;
}
