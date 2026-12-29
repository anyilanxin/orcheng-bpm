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
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License
 * version 2 for more details (a copy is included in the licenses/ directory that
 * accompanied this code).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 几何防重叠与容器包含策略（自 BpmnRules 拆出，聚焦空间冲突判定）：
 * ① 池不与池重叠；② 容器类只允许"装下"（落点容器链及其内部豁免）；
 * ③ 其余元素两两互斥（分组/标签/连线/边界事件/泳道带不作为障碍物）。
 */
import type Canvas from 'diagram-js/lib/core/Canvas';
import type { OrientationService } from '../meta/Orientation';
import { SIZES, isSubProcessFamily } from '../meta/ElementTypes';
import { poolInnerRect } from '../util/PoolGeometry';
import { rectFullyInside, rectsIntersect, shiftedRect, type Rect } from '../util/Geometry';
import { findAncestorPool } from '../util/ModelUtil';

export class OverlapPolicy {
  constructor(
    private readonly canvas: Canvas,
    private readonly orientationService: OrientationService
  ) {}

  /** 创建落点的预估矩形（落点即新元素中心，尺寸取工厂缺省）；无落点返回 null */
  createRect(position: any, shape: any): Rect | null {
    if (!position || shape.width == null || shape.height == null) {
      return null;
    }
    return {
      x: position.x - shape.width / 2,
      y: position.y - shape.height / 2,
      width: shape.width,
      height: shape.height
    };
  }

  /** 装下判定对池取内容区（避头带）——元素压在池头横带上不算被装下 */
  fullyInsideContainer(rect: Rect, container: any): boolean {
    const bounds = container.businessObject?.$type === 'bpmn:Participant'
      ? poolInnerRect(container, SIZES.POOL_HEADER, this.orientationService.isHorizontal())
      : container;
    return rectFullyInside(rect, bounds as Rect);
  }

  /** 池与池的重叠（规则①）：根平面上其他参与者 */
  participantClash(rect: Rect, ignore?: any): boolean {
    return (this.canvas.getRootElement().children ?? []).some(
      (c: any) => c !== ignore && c.businessObject?.$type === 'bpmn:Participant' && rectsIntersect(rect, c)
    );
  }

  /**
   * 预估矩形与画布既有元素的重叠判定（规则②③）：豁免集=移动集及其后代 +
   * 落点容器链；分组/标签/连线/边界事件/泳道带不参与障碍判定。
   */
  placementConflicts(rect: Rect, moved: any[], target: any, movedShape?: any): boolean {
    const exempt = new Set<any>();
    const collect = (el: any): void => {
      exempt.add(el);
      for (const child of el.children ?? []) {
        collect(child);
      }
    };
    for (const shape of moved) {
      collect(shape);
    }
    for (let chain: any = target; chain; chain = chain.parent) {
      exempt.add(chain);
    }
    const own = movedShape?.parent;
    const ownExpandedSub = own && !isRootElement(own)
      && isSubProcessFamily(own.businessObject?.$type)
      && own.isExpanded !== false;
    if (own && !isRootElement(own) && (rectFullyInside(rect, own) || ownExpandedSub)) {
      for (let chain: any = own; chain; chain = chain.parent) {
        exempt.add(chain);
      }
    }
    let hit = false;
    const walk = (element: any): void => {
      if (hit) {
        return;
      }
      for (const child of element.children ?? []) {
        if (hit) {
          return;
        }
        if (child.waypoints || child.labelTarget) {
          continue;
        }
        const type = child.businessObject?.$type;
        if (type === 'bpmn:Group' || type === 'bpmn:BoundaryEvent') {
          continue;
        }
        if (type === 'bpmn:Lane') {
          walk(child);
          continue;
        }
        if (!exempt.has(child) && rectsIntersect(rect, child)) {
          hit = true;
          return;
        }
        walk(child);
      }
    };
    walk(this.canvas.getRootElement());
    return hit;
  }

  /** 移动重叠校验：池只查池；其余元素须被落点容器完整装下且不与任何元素相交 */
  moveOverlaps(shapes: any[], delta: any, target: any): boolean {
    const movable = shapes.filter((s: any) => s.businessObject?.$type !== 'bpmn:BoundaryEvent');
    for (const shape of movable) {
      const rect = shiftedRect(shape, delta);
      if (shape.businessObject?.$type === 'bpmn:Participant') {
        if (this.participantClash(rect, shape)) {
          return true;
        }
        continue;
      }
      const effectiveTarget = target ?? shape.parent;
      if (!isRootElement(effectiveTarget) && !this.fullyInsideContainer(rect, effectiveTarget)) {
        const ownExpandedSub = effectiveTarget === shape.parent
          && isSubProcessFamily(effectiveTarget.businessObject?.$type)
          && effectiveTarget.isExpanded !== false;
        if (!ownExpandedSub && !this.ownPoolCrossing(shape, rect, effectiveTarget)) {
          return true;
        }
      }
      if (this.placementConflicts(rect, movable, effectiveTarget, shape)) {
        return true;
      }
    }
    return false;
  }

  /** 自家池/道内拖动跨界判定：目标与被拖元素同属一个参与者且仍与该池相交 */
  private ownPoolCrossing(shape: any, rect: Rect, target: any): boolean {
    const targetType = target.businessObject?.$type;
    if (targetType !== 'bpmn:Participant' && targetType !== 'bpmn:Lane') {
      return false;
    }
    const pool = findAncestorPool(target, true);
    return !!pool && pool === findAncestorPool(shape, true) && rectsIntersect(rect, pool);
  }
}

export function isRootElement(element: any): boolean {
  return !element.parent && !!element.children;
}
