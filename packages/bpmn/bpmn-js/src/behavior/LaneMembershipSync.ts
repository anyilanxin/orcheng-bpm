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
 * 泳道几何归属同步器（自 BpmnUpdater 拆出）：lane.flowNodeRef 按元素中心
 * 落带收敛——带界/池体变化走全池重算，普通节点移动走单点差分并排除子流程
 * 内部嵌套节点。
 */
import { isSubProcessFamily } from '../meta/ElementTypes';
import { findAncestorPool } from '../util/ModelUtil';

export function syncLaneMembership(elements: any[]): void {
  const pools = new Map<any, any[]>();
  for (const element of elements) {
    const pool = findAncestorPool(element, true);
    if (!pool) {
      continue;
    }
    const bucket = pools.get(pool) ?? [];
    bucket.push(element);
    pools.set(pool, bucket);
  }
  for (const [pool, changed] of pools) {
    const lanes = (pool.children ?? []).filter((c: any) => c.businessObject?.$type === 'bpmn:Lane');
    if (lanes.length === 0) {
      continue;
    }
    const bandChanged = changed.some(
      (e: any) => e === pool || e.businessObject?.$type === 'bpmn:Lane'
    );
    if (bandChanged) {
      recomputePoolMembership(pool, lanes);
      continue;
    }
    for (const element of changed) {
      const bo = element.businessObject;
      if (
        !bo ||
        element.waypoints ||
        element.labelTarget ||
        typeof bo.$instanceOf !== 'function' ||
        !bo.$instanceOf('bpmn:FlowNode') ||
        isNestedInSubProcess(element, pool)
      ) {
        continue;
      }
      const cx = element.x + element.width / 2;
      const cy = element.y + element.height / 2;
      const inside = (lane: any): boolean =>
        cx >= lane.x && cx <= lane.x + lane.width && cy >= lane.y && cy <= lane.y + lane.height;
      const geometric = lanes.find(inside);
      const registered = lanes.find((lane: any) => (lane.businessObject.flowNodeRef ?? []).includes(bo));
      if (geometric === registered) {
        continue;
      }
      if (registered) {
        const idx = registered.businessObject.flowNodeRef?.indexOf(bo) ?? -1;
        if (idx >= 0) {
          registered.businessObject.flowNodeRef.splice(idx, 1);
        }
      }
      if (geometric) {
        (geometric.businessObject.flowNodeRef ??= []).push(bo);
      }
    }
  }
}

function recomputePoolMembership(pool: any, lanes: any[]): void {
  const nodes: any[] = [];
  const collect = (container: any): void => {
    for (const child of container.children ?? []) {
      if (child.businessObject?.$type === 'bpmn:Lane') {
        collect(child);
        continue;
      }
      if (
        !child.waypoints &&
        !child.labelTarget &&
        child.businessObject &&
        typeof child.businessObject.$instanceOf === 'function' &&
        child.businessObject.$instanceOf('bpmn:FlowNode')
      ) {
        nodes.push(child);
      }
    }
  };
  collect(pool);
  for (const lane of lanes) {
    const members = nodes.filter(
      (n: any) =>
        n.x + n.width / 2 >= lane.x &&
        n.x + n.width / 2 <= lane.x + lane.width &&
        n.y + n.height / 2 >= lane.y &&
        n.y + n.height / 2 <= lane.y + lane.height
    );
    lane.businessObject.flowNodeRef = members.map((n: any) => n.businessObject);
  }
}

function isNestedInSubProcess(element: any, pool: any): boolean {
  let cur = element.parent;
  while (cur && cur !== pool) {
    if (isSubProcessFamily(cur.businessObject?.$type)) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}
