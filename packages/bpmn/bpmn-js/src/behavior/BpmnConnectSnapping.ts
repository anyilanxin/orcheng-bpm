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
 * 轻量连线与弯点正交吸附行为（净室自有设计与常量）：
 * - 连线拖拽/重连端点悬停元素时：事件/网关双轴吸附中心（配合轮廓裁剪贴合圆弧/菱形顶点），
 *   任务等矩形元素在中心窗内吸附中轴、其余夹逼至边框内缩 inset 避免压角；
 * - 拖拽内部弯点时：靠近相邻航点的 x 或 y 即磁吸对齐正交轴；
 * - 按住 Alt / Ctrl / Cmd 键可旁路吸附自由摆放。
 */
import type EventBus from 'diagram-js/lib/core/EventBus';
import { isEventFamily, isGatewayFamily } from '../meta/ElementTypes';

/** 吸附优先级：先于基座预览与提交监听（1000）执行 */
const SNAP_PRIORITY = 1250;
/** 矩形元素内缩边距（自有取值：避免端点吸附落在圆角外） */
const SNAP_INSET = 12;
/** 矩形元素中心轴磁吸半径（自有取值） */
const SNAP_MID_RADIUS = 16;
/** 内部弯点相对相邻航点的正交磁吸半径（自有取值） */
const BEND_SNAP_RADIUS = 10;

export class BpmnConnectSnapping {
  static $inject = ['eventBus'];

  constructor(eventBus: EventBus) {
    eventBus.on(['connect.move', 'connect.end'], SNAP_PRIORITY, (event: any) => {
      if (isBypassed(event)) {
        return;
      }
      const target = event.hover ?? event.context?.target;
      if (!target || target.waypoints || target.labelTarget || !target.width || !target.height) {
        return;
      }
      snapToShape(event, target);
    });

    eventBus.on(['bendpoint.move.move', 'bendpoint.move.end'], SNAP_PRIORITY, (event: any) => {
      if (isBypassed(event)) {
        return;
      }
      const context = event.context;
      if (!context) {
        return;
      }
      if (context.type === 'reconnectStart' || context.type === 'reconnectEnd') {
        const target = event.hover;
        if (!target || target.waypoints || target.labelTarget || !target.width || !target.height) {
          return;
        }
        snapToShape(event, target);
        return;
      }
      if (context.type === 'updateWaypoints') {
        snapBendpoint(event, context);
      }
    });
  }
}

function isBypassed(event: any): boolean {
  const orig = event.originalEvent;
  return !!(orig && (orig.altKey || orig.ctrlKey || orig.metaKey));
}

function snapToShape(event: any, shape: any): void {
  const type = shape.businessObject?.$type;
  const cx = shape.x + shape.width / 2;
  const cy = shape.y + shape.height / 2;

  if (isEventFamily(type) || isGatewayFamily(type)) {
    event.x = cx;
    event.y = cy;
    return;
  }

  let nx = event.x;
  let ny = event.y;

  if (Math.abs(nx - cx) <= SNAP_MID_RADIUS) {
    nx = cx;
  } else if (shape.width > SNAP_INSET * 2) {
    nx = Math.min(Math.max(nx, shape.x + SNAP_INSET), shape.x + shape.width - SNAP_INSET);
  }

  if (Math.abs(ny - cy) <= SNAP_MID_RADIUS) {
    ny = cy;
  } else if (shape.height > SNAP_INSET * 2) {
    ny = Math.min(Math.max(ny, shape.y + SNAP_INSET), shape.y + shape.height - SNAP_INSET);
  }

  event.x = nx;
  event.y = ny;
}

function snapBendpoint(event: any, context: any): void {
  const waypoints = context.connection?.waypoints;
  if (!waypoints || waypoints.length < 2) {
    return;
  }
  const idx: number = context.bendpointIndex;
  const neighbors: any[] = [];
  if (context.insert) {
    if (waypoints[idx]) neighbors.push(waypoints[idx]);
    if (waypoints[idx + 1]) neighbors.push(waypoints[idx + 1]);
  } else {
    if (waypoints[idx - 1]) neighbors.push(waypoints[idx - 1]);
    if (waypoints[idx + 1]) neighbors.push(waypoints[idx + 1]);
  }

  let bestDx = BEND_SNAP_RADIUS + 1;
  let snapX: number | null = null;
  let bestDy = BEND_SNAP_RADIUS + 1;
  let snapY: number | null = null;

  for (const nb of neighbors) {
    const dx = Math.abs(event.x - nb.x);
    if (dx <= BEND_SNAP_RADIUS && dx < bestDx) {
      bestDx = dx;
      snapX = nb.x;
    }
    const dy = Math.abs(event.y - nb.y);
    if (dy <= BEND_SNAP_RADIUS && dy < bestDy) {
      bestDy = dy;
      snapY = nb.y;
    }
  }

  if (snapX !== null) event.x = snapX;
  if (snapY !== null) event.y = snapY;
}
