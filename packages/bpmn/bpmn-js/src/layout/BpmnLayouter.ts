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
 * 正交布线器（顺序流/数据关联走直角折线；消息流/关联支持直线与手动弯点保留）。
 *
 * 规划管线：
 * 0. 退化自环（source === target）：固定外环路径，防塌缩成零长连线。
 * 1. 直线类型（MessageFlow / Association）：
 *    - 移动端点且已有手动弯点（>2 点）时仅重锚移动侧，保留内部弯点；
 *    - MessageFlow 连接泳池（Participant）时按对端中心正交投影到池边（避免斜穿半屏）；
 *    - 其余沿中心连线裁剪到真实轮廓（圆/菱形/矩形，boundaryAlong）。
 * 2. 边界事件出锚：若源为 BoundaryEvent 且挂靠宿主存在，按挂靠边取唯一外法向出锚，
 *    先沿外法向伸出 BOUNDARY_LEAD 净空后再转折，避免紧贴/穿透宿主活动。
 * 3. 常规朝向锚对（facingPair）与网关扇出（同时校验上下游方位，杜绝左下方/右上方穿形）。
 * 4. 近对齐直段（ALIGN_TOLERANCE）：对圆/菱形真实轮廓求射线交点，杜绝外接矩形边悬空箭头。
 * 5. 移动/缩放修复路径：双端同动直接重布；单端移动先走 repairConnection 再经 snapEndpoint
 *    校验外法向（含背向绕行）、修正 startSide 尾段顺序，并以两步法折叠重合点与共线点。
 * 6. 障碍物与回流绕行（Batch 3）：注入 elementRegistry 时检测路径是否穿过同层流节点 bbox
 *    （以及边界事件的宿主活动），穿透则沿联合包围盒外缘取更短的上下/左右外绕通道。
 * 7. 双向平行连线分离（Batch 3）：检测到反向连线（B→A 与 A→B）时按 id 序对称偏移，
 *    非矩形端点同步重求真实轮廓交点。
 */
import BaseLayouter from 'diagram-js/lib/layout/BaseLayouter';
import type { LayoutConnectionHints } from 'diagram-js/lib/layout/BaseLayouter';
import { repairConnection } from 'diagram-js/lib/layout/ManhattanLayout';
import type { OrientationService } from '../meta/Orientation';
import { isEventFamily, isGatewayFamily } from '../meta/ElementTypes';

const STRAIGHT_TYPES = new Set(['bpmn:MessageFlow', 'bpmn:Association']);

/** 肘形判定容差：|dy| < 8 视为近似对齐（自有取值） */
const ALIGN_TOLERANCE = 8;
/** 越界例外噪声带（自有取值）：贴缘 10px 内不翻转入线方位 */
const EDGE_NOISE = 10;
/** 浮点与重合点折叠容差 */
const EPS = 0.5;
/** 边界事件出线最小外法向净空（自有取值） */
const BOUNDARY_LEAD = 20;
/** 障碍绕行外扩净空（自有取值） */
const OBSTACLE_PAD = 24;
/** 障碍碰撞检测擦边余量（自有取值） */
const OBSTACLE_MARGIN = 6;
/** 自环外环净空（自有取值） */
const SELF_LOOP_PAD = 28;
/** 双向连线对称半间距（自有取值：两条线总间距 20px） */
const BIDIR_OFFSET = 10;
/** 池边消息流投影端点距池角最小留白（自有取值） */
const POOL_DOCK_PAD = 16;
/** snapEndpoint 内部点越到背侧时的绕行边距（自有取值） */
const DETOUR_PAD = 24;

type Point = { x: number; y: number };
type Rect = { x: number; y: number; width: number; height: number };
type Side = 'E' | 'W' | 'S' | 'N';
/** 规范锚引用：锚点坐标 + 轴向（h/v）+ 外法向（E/S=+1，W/N=-1）+ 方位 */
type Anchor = { point: Point; axis: 'h' | 'v'; dir: 1 | -1; side: Side };

export class BpmnLayouter extends BaseLayouter {
  static $inject = ['orientationService', 'elementRegistry'];

  private readonly orientationService: OrientationService;
  private readonly elementRegistry?: { getAll(): any[] };

  constructor(
    orientationService: OrientationService,
    elementRegistry?: { getAll(): any[] }
  ) {
    super();
    this.orientationService = orientationService;
    this.elementRegistry = elementRegistry;
  }

  override layoutConnection(connection: any, hints?: LayoutConnectionHints): Point[] {
    const source = hints?.source ?? connection.source;
    const target = hints?.target ?? connection.target;
    const type = connection.businessObject?.$type ?? connection.type;
    const horizontal = this.orientationService.isHorizontal();

    if (!source || !target) {
      return connection.waypoints ? connection.waypoints.map((p: Point) => ({ x: p.x, y: p.y })) : [];
    }

    // 0. 退化自环（外部导入 XML 可能含 source === target）：给固定外环路径
    if (source === target) {
      return selfLoopWaypoints(source);
    }

    // 1. 直线类型（消息流/关联）
    if (STRAIGHT_TYPES.has(type)) {
      return this.layoutStraight(connection, source, target, type, hints);
    }

    // 2. 计算两端锚点（边界事件出线强制外法向）
    const boundaryExit = boundaryExitAnchor(source);
    const pair = facingPair(source, target, horizontal);
    const startAnchor = boundaryExit ?? pair?.start ?? anchorOf(source, center(target));
    const endAnchor = boundaryExit
      ? endAnchorForBoundary(source, target, boundaryExit, horizontal)
      : (pair?.end ?? anchorOf(target, center(source)));

    const startMoved = !!hints?.connectionStart;
    const endMoved = !!hints?.connectionEnd;

    // 3. 单端移动且已有折点：复用 repairConnection 保留用户手动弯点，再按外法向收尾
    //    双端同时移动直接走全量规划（repairConnection 在两端同真时会跳过 start）
    if ((startMoved !== endMoved) && connection.waypoints && connection.waypoints.length > 2) {
      const repaired = repairConnection(
        asRect(source),
        asRect(target),
        startAnchor.point,
        endAnchor.point,
        connection.waypoints,
        { connectionStart: startMoved, connectionEnd: endMoved }
      );
      const snapped = reSnapMovedAnchors(repaired, source, target, startMoved, endMoved, horizontal);
      return collapseWaypoints(snapped);
    }

    // 4. 全量正交规划（含网关扇出、轮廓射线交点、双向偏移、障碍绕行）
    return this.routeFull(connection, source, target, startAnchor, endAnchor, boundaryExit, horizontal);
  }

  /** 直线类型布线：保留手动弯点 + 池边正交投影 + 真实轮廓裁剪 */
  private layoutStraight(
    connection: any,
    source: any,
    target: any,
    type: string,
    hints?: LayoutConnectionHints
  ): Point[] {
    const startMoved = !!hints?.connectionStart;
    const endMoved = !!hints?.connectionEnd;
    const existing: Point[] | undefined = connection.waypoints;

    // 手动加过弯点（>2 点）且仅移动一端时保留内部弯点，只重锚移动侧
    if ((startMoved || endMoved) && existing && existing.length > 2) {
      const out = existing.map((p) => ({ x: p.x, y: p.y }));
      if (startMoved) {
        out[0] = boundaryAlong(source, out[1]);
      }
      if (endMoved) {
        out[out.length - 1] = boundaryAlong(target, out[out.length - 2]);
      }
      return collapseWaypoints(out);
    }

    // 消息流 ↔ 泳池（Participant）：正交投影到池边，避免斜穿半屏指向池几何中心
    if (type === 'bpmn:MessageFlow') {
      const poolEndpoints = messageFlowPoolEndpoints(source, target);
      if (poolEndpoints) {
        return poolEndpoints;
      }
    }

    return [boundaryAlong(source, center(target)), boundaryAlong(target, center(source))];
  }

  private routeFull(
    connection: any,
    source: any,
    target: any,
    startAnchor: Anchor,
    endAnchor: Anchor,
    boundaryExit: Anchor | null,
    horizontal: boolean
  ): Point[] {
    const bidirSign = bidirectionalSign(connection, source, target);

    // 双向连线对称偏移（先尝试在轴向轮廓上偏移锚点）
    let sa = startAnchor;
    let ea = endAnchor;
    let points: Point[];

    if (boundaryExit) {
      points = routeFromBoundary(source, target, sa, ea);
    } else {
      points = this.routeOrthogonal(sa, ea, source, target, horizontal);
    }

    // 若存在反向连线（B→A 与 A→B），做对称侧偏让两条线与标签分离
    if (bidirSign !== 0) {
      const offsetPts = applyBidirectionalOffset(points, source, target, sa, ea, bidirSign * BIDIR_OFFSET);
      if (offsetPts) {
        points = offsetPts;
        sa = { ...sa, point: points[0] };
        ea = { ...ea, point: points[points.length - 1] };
      }
    }

    // 障碍物与回流绕行（含边界事件宿主 activity）
    if (this.elementRegistry) {
      points = this.avoidObstacles(points, source, target, sa, ea, boundaryExit, horizontal, bidirSign * BIDIR_OFFSET);
    }

    return collapseWaypoints(points);
  }

  private routeOrthogonal(
    startAnchor: Anchor,
    endAnchor: Anchor,
    source: any,
    target: any,
    horizontal: boolean
  ): Point[] {
    const s = asRect(source);
    const t = asRect(target);

    // 网关扇出（水平/垂直对称，且严格校验目标在左/右/上/下方，防穿形）
    const isGateway = isGatewayFamily(source.businessObject?.$type);
    if (isGateway) {
      const fanOut = gatewayFanOut(source, target, s, t, horizontal);
      if (fanOut) {
        return fanOut;
      }
    }

    const { point: start, axis: startAxis, dir: startDir } = startAnchor;
    const { point: end, axis: endAxis, dir: endDir } = endAnchor;

    // 同轴（水平↔水平 / 垂直↔垂直）
    if (startAxis === endAxis) {
      if (startAxis === 'h') {
        if (Math.abs(end.y - start.y) < ALIGN_TOLERANCE) {
          const hit = contourPointOnAxis(target, 'h', start.y, endDir);
          if (hit) {
            return [start, hit];
          }
        }
        const gap = end.x >= start.x ? t.x - (s.x + s.width) : s.x - (t.x + t.width);
        let midX: number;
        if (gap > 0) {
          midX = end.x >= start.x ? s.x + s.width + gap / 2 : t.x + t.width + gap / 2;
        } else if (startDir === -endDir) {
          // 紧贴或轻微重叠：取端点中值而非强行 +1px 戳进对方本体
          midX = (start.x + end.x) / 2;
        } else {
          // 同向重叠（极少见）：绕到两者外侧
          const outDir = startDir;
          midX = outDir > 0
            ? Math.max(s.x + s.width, t.x + t.width) + OBSTACLE_PAD
            : Math.min(s.x, t.x) - OBSTACLE_PAD;
        }
        return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
      }

      if (Math.abs(end.x - start.x) < ALIGN_TOLERANCE) {
        const hit = contourPointOnAxis(target, 'v', start.x, endDir);
        if (hit) {
          return [start, hit];
        }
      }
      const gap = end.y >= start.y ? t.y - (s.y + s.height) : s.y - (t.y + t.height);
      let midY: number;
      if (gap > 0) {
        midY = end.y >= start.y ? s.y + s.height + gap / 2 : t.y + t.height + gap / 2;
      } else if (startDir === -endDir) {
        midY = (start.y + end.y) / 2;
      } else {
        const outDir = startDir;
        midY = outDir > 0
          ? Math.max(s.y + s.height, t.y + t.height) + OBSTACLE_PAD
          : Math.min(s.y, t.y) - OBSTACLE_PAD;
      }
      return [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
    }

    // 异轴（水平出↔垂直入，或反之）：两段 L，转角同时落在两锚轴线上
    return startAxis === 'h'
      ? [start, { x: end.x, y: start.y }, end]
      : [start, { x: start.x, y: end.y }, end];
  }

  /**
   * 障碍物与回流绕行：检测当前正交折线是否穿过其他流节点 bbox（以及边界事件宿主）。
   * 命中时按主轴构造上下（水平模式）或左右（垂直模式）两条外绕走廊，
   * 择碰撞最少且曼哈顿总长较短者。
   */
  private avoidObstacles(
    points: Point[],
    source: any,
    target: any,
    startAnchor: Anchor,
    endAnchor: Anchor,
    boundaryExit: Anchor | null,
    horizontal: boolean,
    bidirOffset: number
  ): Point[] {
    const obstacles = this.collectObstacles(source, target, boundaryExit !== null);
    if (obstacles.length === 0) {
      return points;
    }

    const hitObstacles = obstacles.filter((rect) => pathHitsRect(points, rect, OBSTACLE_MARGIN));
    if (hitObstacles.length === 0) {
      return points;
    }

    // 联合包围盒（被命中的障碍 + 涉及到的源/目标本体跨度）
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of hitObstacles) {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.width);
      maxY = Math.max(maxY, r.y + r.height);
    }

    const sRect = asRect(source);
    const tRect = asRect(target);
    minX = Math.min(minX, sRect.x, tRect.x);
    minY = Math.min(minY, sRect.y, tRect.y);
    maxX = Math.max(maxX, sRect.x + sRect.width, tRect.x + tRect.width);
    maxY = Math.max(maxY, sRect.y + sRect.height, tRect.y + tRect.height);

    // 双向连线若同时绕障，对走廊外扩量做额外偏移防重叠
    const extraPad = bidirOffset > 0 ? Math.abs(bidirOffset) : 0;
    const altExtraPad = bidirOffset < 0 ? Math.abs(bidirOffset) : 0;

    let candidates: Point[][];
    if (horizontal) {
      const topY = minY - OBSTACLE_PAD - extraPad;
      const botY = maxY + OBSTACLE_PAD + altExtraPad;
      const sTop = midAnchor(source, 'N');
      const sBot = midAnchor(source, 'S');
      const tTop = midAnchor(target, 'N');
      const tBot = midAnchor(target, 'S');
      candidates = [
        buildDetour(boundaryExit ?? sTop, tTop, topY, 'h'),
        buildDetour(boundaryExit ?? sBot, tBot, botY, 'h')
      ];
    } else {
      const leftX = minX - OBSTACLE_PAD - extraPad;
      const rightX = maxX + OBSTACLE_PAD + altExtraPad;
      const sLeft = midAnchor(source, 'W');
      const sRight = midAnchor(source, 'E');
      const tLeft = midAnchor(target, 'W');
      const tRight = midAnchor(target, 'E');
      candidates = [
        buildDetour(boundaryExit ?? sLeft, tLeft, leftX, 'v'),
        buildDetour(boundaryExit ?? sRight, tRight, rightX, 'v')
      ];
    }

    const score = (pts: Point[]): number => {
      const hits = obstacles.reduce(
        (acc, rect) => acc + (pathHitsRect(pts, rect, OBSTACLE_MARGIN) ? 1 : 0),
        0
      );
      let len = 0;
      for (let i = 1; i < pts.length; i++) {
        len += Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y);
      }
      return hits * 100000 + len;
    };

    const origScore = score(points);
    let best = points;
    let bestScore = origScore;
    for (const raw of candidates) {
      const cleaned = collapseWaypoints(raw);
      const sc = score(cleaned);
      if (sc < bestScore) {
        best = cleaned;
        bestScore = sc;
      }
    }
    return best;
  }

  /** 收集同层可阻挡连线的流节点障碍物 bbox（含边界事件的宿主） */
  private collectObstacles(source: any, target: any, includeSourceHost: boolean): Rect[] {
    if (!this.elementRegistry) {
      return [];
    }
    const skip = new Set<any>([source, target]);
    // 排除源/目标的所有祖先容器（如泳道/池/展开子流程）
    for (let cur = source.parent; cur; cur = cur.parent) skip.add(cur);
    for (let cur = target.parent; cur; cur = cur.parent) skip.add(cur);

    const commonParent = source.parent === target.parent ? source.parent : null;
    const result: Rect[] = [];

    for (const el of this.elementRegistry.getAll()) {
      if (!el || skip.has(el) || el.waypoints || el.labelTarget || el.hidden) {
        continue;
      }
      if (el.x === undefined || el.y === undefined || !el.width || !el.height) {
        continue;
      }
      const type: string = el.businessObject?.$type ?? '';
      if (type === 'bpmn:Lane' || type === 'bpmn:Participant' || type === 'bpmn:Group') {
        continue;
      }
      // 只考虑同层元素（避免跨子流程/隐藏下钻平面的无关形状干扰）
      if (commonParent && el.parent !== commonParent) {
        continue;
      }
      // 跳过源的宿主活动（除非是边界事件自身绕宿主）
      if (el === source.host && !includeSourceHost) {
        continue;
      }
      result.push(asRect(el));
    }

    if (includeSourceHost && source.host && !result.some((r) => rectsEqual(r, asRect(source.host)))) {
      result.push(asRect(source.host));
    }
    return result;
  }
}

// ---------------- 公共几何工具（供 OrientationHandler 等复用） ----------------

/**
 * 直线类型锚点（消息流/关联）：沿"本元素中心 → 对端中心"方向裁剪到真实轮廓：
 * 事件=圆周、网关=菱形边（L1 等比）、其余=bbox 边。
 */
export function boundaryAlong(element: any, toward: Point): Point {
  const { x, y, width: w, height: h } = asRect(element);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (!dx && !dy) {
    return { x: cx, y };
  }
  const type = element.businessObject?.$type;
  if (isEventFamily(type)) {
    const len = Math.hypot(dx, dy);
    return { x: cx + (dx / len) * (w / 2), y: cy + (dy / len) * (h / 2) };
  }
  if (isGatewayFamily(type)) {
    const l1 = Math.abs(dx) / (w / 2) + Math.abs(dy) / (h / 2);
    return { x: cx + dx / l1, y: cy + dy / l1 };
  }
  const t = Math.min(dx ? w / 2 / Math.abs(dx) : Infinity, dy ? h / 2 / Math.abs(dy) : Infinity);
  return { x: cx + dx * t, y: cy + dy * t };
}

// ---------------- 内部几何与规划函数 ----------------

function center(element: any): Point {
  if (element.waypoints) {
    const wps = element.waypoints;
    const first = wps[0];
    const last = wps[wps.length - 1];
    return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
  }
  return { x: element.x + element.width / 2, y: element.y + element.height / 2 };
}

function asRect(element: any): Rect {
  return { x: element.x, y: element.y, width: element.width, height: element.height };
}

function rectsEqual(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/** 退化自环：沿东侧出、南侧入的确定性外环 */
function selfLoopWaypoints(shape: any): Point[] {
  const r = asRect(shape);
  const e = midAnchor(shape, 'E').point;
  const s = midAnchor(shape, 'S').point;
  return [
    e,
    { x: e.x + SELF_LOOP_PAD, y: e.y },
    { x: e.x + SELF_LOOP_PAD, y: r.y + r.height + SELF_LOOP_PAD },
    { x: s.x, y: r.y + r.height + SELF_LOOP_PAD },
    s
  ];
}

/** 消息流连接泳池（Participant）时按对端正交投影到池边 */
function messageFlowPoolEndpoints(source: any, target: any): Point[] | null {
  const sIsPool = source.businessObject?.$type === 'bpmn:Participant';
  const tIsPool = target.businessObject?.$type === 'bpmn:Participant';
  if (!sIsPool && !tIsPool) {
    return null;
  }
  const sRect = asRect(source);
  const tRect = asRect(target);

  if (sIsPool && !tIsPool) {
    const tc = center(target);
    const poolPt = projectToPoolEdge(sRect, tRect, tc);
    const otherPt = boundaryAlong(target, poolPt);
    return [poolPt, otherPt];
  }
  if (!sIsPool && tIsPool) {
    const sc = center(source);
    const poolPt = projectToPoolEdge(tRect, sRect, sc);
    const otherPt = boundaryAlong(source, poolPt);
    return [otherPt, poolPt];
  }
  // 池 ↔ 池：有轴向交叠时取交叠区间中点做垂直/水平直连
  const xLo = Math.max(sRect.x, tRect.x);
  const xHi = Math.min(sRect.x + sRect.width, tRect.x + tRect.width);
  if (xHi - xLo > POOL_DOCK_PAD * 2) {
    const x = (xLo + xHi) / 2;
    const below = tRect.y >= sRect.y + sRect.height;
    return [
      { x, y: below ? sRect.y + sRect.height : sRect.y },
      { x, y: below ? tRect.y : tRect.y + tRect.height }
    ];
  }
  const yLo = Math.max(sRect.y, tRect.y);
  const yHi = Math.min(sRect.y + sRect.height, tRect.y + tRect.height);
  if (yHi - yLo > POOL_DOCK_PAD * 2) {
    const y = (yLo + yHi) / 2;
    const right = tRect.x >= sRect.x + sRect.width;
    return [
      { x: right ? sRect.x + sRect.width : sRect.x, y },
      { x: right ? tRect.x : tRect.x + tRect.width, y }
    ];
  }
  return null;
}

function projectToPoolEdge(pool: Rect, other: Rect, otherCenter: Point): Point {
  const clamp = (v: number, lo: number, hi: number): number => {
    const pad = Math.min(POOL_DOCK_PAD, (hi - lo) / 2);
    return Math.min(Math.max(v, lo + pad), hi - pad);
  };
  if (other.y >= pool.y + pool.height) {
    return { x: clamp(otherCenter.x, pool.x, pool.x + pool.width), y: pool.y + pool.height };
  }
  if (other.y + other.height <= pool.y) {
    return { x: clamp(otherCenter.x, pool.x, pool.x + pool.width), y: pool.y };
  }
  if (other.x >= pool.x + pool.width) {
    return { x: pool.x + pool.width, y: clamp(otherCenter.y, pool.y, pool.y + pool.height) };
  }
  if (other.x + other.width <= pool.x) {
    return { x: pool.x, y: clamp(otherCenter.y, pool.y, pool.y + pool.height) };
  }
  return boundaryAlong({ ...pool, businessObject: { $type: 'bpmn:Participant' } }, otherCenter);
}

/** 网关扇出策略（水平/垂直对称，严格校验目标所在象限防穿形） */
function gatewayFanOut(
  _source: any,
  target: any,
  s: Rect,
  t: Rect,
  horizontal: boolean
): Point[] | null {
  const scx = s.x + s.width / 2;
  const scy = s.y + s.height / 2;
  const tcx = t.x + t.width / 2;
  const tcy = t.y + t.height / 2;

  if (horizontal) {
    if (tcy >= s.y + s.height) {
      const south = { x: scx, y: s.y + s.height };
      // 正下方近对齐：落点必须打在目标真实轮廓上（上边/圆弧/菱形斜边），而非垂直中心
      if (Math.abs(tcx - scx) < ALIGN_TOLERANCE) {
        const hit = contourPointOnAxis(target, 'v', south.x, -1);
        return [south, hit ?? { x: south.x, y: t.y }];
      }
      // 目标在右下方 → south → west
      if (t.x >= scx) {
        const west = { x: t.x, y: tcy };
        return [south, { x: south.x, y: west.y }, west];
      }
      // 目标在左下方 → south → east（防横穿整个目标框）
      if (t.x + t.width <= scx) {
        const east = { x: t.x + t.width, y: tcy };
        return [south, { x: south.x, y: east.y }, east];
      }
      // 目标跨在网关正下方中线两侧 → 垂直落到目标上轮廓
      const hit = contourPointOnAxis(target, 'v', south.x, -1);
      return [south, hit ?? { x: south.x, y: t.y }];
    }
    return null;
  }

  // 垂直模式镜像
  if (tcx >= s.x + s.width) {
    const east = { x: s.x + s.width, y: scy };
    if (Math.abs(tcy - scy) < ALIGN_TOLERANCE) {
      const hit = contourPointOnAxis(target, 'h', east.y, -1);
      return [east, hit ?? { x: t.x, y: east.y }];
    }
    if (t.y >= scy) {
      const north = { x: tcx, y: t.y };
      return [east, { x: north.x, y: east.y }, north];
    }
    if (t.y + t.height <= scy) {
      const south = { x: tcx, y: t.y + t.height };
      return [east, { x: south.x, y: east.y }, south];
    }
    const hit = contourPointOnAxis(target, 'h', east.y, -1);
    return [east, hit ?? { x: t.x, y: east.y }];
  }
  return null;
}

/**
 * 水平或垂直射线与元素真实轮廓的交点（事件=圆、网关=菱形、其余=矩形）。
 * sideSign: +1 取东/南侧，-1 取西/北侧。射线不命中轮廓时返回 null。
 */
function contourPointOnAxis(
  element: any,
  axis: 'h' | 'v',
  fixedCoord: number,
  sideSign: 1 | -1
): Point | null {
  const { x, y, width: w, height: h } = asRect(element);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const type = element.businessObject?.$type;

  if (axis === 'h') {
    const dy = fixedCoord - cy;
    if (isEventFamily(type)) {
      if (Math.abs(dy) >= rx) return null;
      return { x: cx + sideSign * Math.sqrt(rx * rx - dy * dy), y: fixedCoord };
    }
    if (isGatewayFamily(type)) {
      if (Math.abs(dy) >= ry) return null;
      return { x: cx + sideSign * rx * (1 - Math.abs(dy) / ry), y: fixedCoord };
    }
    if (fixedCoord < y || fixedCoord > y + h) return null;
    return { x: sideSign > 0 ? x + w : x, y: fixedCoord };
  }

  const dx = fixedCoord - cx;
  if (isEventFamily(type)) {
    if (Math.abs(dx) >= rx) return null;
    return { x: fixedCoord, y: cy + sideSign * Math.sqrt(rx * rx - dx * dx) };
  }
  if (isGatewayFamily(type)) {
    if (Math.abs(dx) >= rx) return null;
    return { x: fixedCoord, y: cy + sideSign * ry * (1 - Math.abs(dx) / rx) };
  }
  if (fixedCoord < x || fixedCoord > x + w) return null;
  return { x: fixedCoord, y: sideSign > 0 ? y + h : y };
}

/** 边界事件挂靠边 → 唯一外法向出锚 */
function boundaryExitAnchor(source: any): Anchor | null {
  if (source.businessObject?.$type !== 'bpmn:BoundaryEvent' || !source.host) {
    return null;
  }
  const host = asRect(source.host);
  const sc = center(source);
  const hcx = host.x + host.width / 2;
  const hcy = host.y + host.height / 2;
  const nx = (sc.x - hcx) / Math.max(host.width / 2, 1);
  const ny = (sc.y - hcy) / Math.max(host.height / 2, 1);
  if (Math.abs(ny) >= Math.abs(nx)) {
    return midAnchor(source, ny >= 0 ? 'S' : 'N');
  }
  return midAnchor(source, nx >= 0 ? 'E' : 'W');
}

/** 为边界事件出锚配一个顺畅的末端锚（优先沿出线方向朝向目标） */
function endAnchorForBoundary(
  source: any,
  target: any,
  exit: Anchor,
  horizontal: boolean
): Anchor {
  const pair = facingPair(source, target, horizontal);
  if (pair) {
    return pair.end;
  }
  const tc = center(target);
  const ec = exit.point;
  if (exit.axis === 'v') {
    if (Math.abs(tc.x - ec.x) > Math.abs(tc.y - ec.y)) {
      return midAnchor(target, tc.x >= ec.x ? 'W' : 'E');
    }
    return midAnchor(target, tc.y >= ec.y ? 'N' : 'S');
  }
  if (Math.abs(tc.y - ec.y) > Math.abs(tc.x - ec.x)) {
    return midAnchor(target, tc.y >= ec.y ? 'N' : 'S');
  }
  return midAnchor(target, tc.x >= ec.x ? 'W' : 'E');
}

/** 从边界事件外法向伸出 BOUNDARY_LEAD 净空后再转入目标 */
function routeFromBoundary(
  _source: any,
  target: any,
  startAnchor: Anchor,
  endAnchor: Anchor
): Point[] {
  const { point: sPt, axis: sAxis, dir: sDir } = startAnchor;
  const { point: ePt, axis: eAxis, dir: eDir } = endAnchor;
  const lead: Point = sAxis === 'h'
    ? { x: sPt.x + sDir * BOUNDARY_LEAD, y: sPt.y }
    : { x: sPt.x, y: sPt.y + sDir * BOUNDARY_LEAD };

  if (sAxis === 'v') {
    // 若目标在出锚正前方（纵向对齐），直接直线入顶/底
    if (Math.abs(ePt.x - sPt.x) < ALIGN_TOLERANCE && Math.sign(ePt.y - sPt.y) === sDir) {
      const hit = contourPointOnAxis(target, 'v', sPt.x, eDir);
      if (hit) {
        return [sPt, hit];
      }
    }
    if (eAxis === 'h') {
      // 目标在侧前方 → lead 纵向到位后水平入 E/W（若 lead 已过目标中线则折一次）
      const ahead = sDir > 0 ? ePt.y >= lead.y : ePt.y <= lead.y;
      if (ahead) {
        return [sPt, { x: sPt.x, y: ePt.y }, ePt];
      }
      const midX = (lead.x + ePt.x) / 2;
      return [sPt, lead, { x: midX, y: lead.y }, { x: midX, y: ePt.y }, ePt];
    }
    // 同为 v 轴（S→N / N→S）
    const midY = (lead.y + ePt.y) / 2;
    return [sPt, lead, { x: lead.x, y: midY }, { x: ePt.x, y: midY }, ePt];
  }

  // sAxis === 'h'
  if (Math.abs(ePt.y - sPt.y) < ALIGN_TOLERANCE && Math.sign(ePt.x - sPt.x) === sDir) {
    const hit = contourPointOnAxis(target, 'h', sPt.y, eDir);
    if (hit) {
      return [sPt, hit];
    }
  }
  if (eAxis === 'v') {
    const ahead = sDir > 0 ? ePt.x >= lead.x : ePt.x <= lead.x;
    if (ahead) {
      return [sPt, { x: ePt.x, y: sPt.y }, ePt];
    }
    const midY = (lead.y + ePt.y) / 2;
    return [sPt, lead, { x: lead.x, y: midY }, { x: ePt.x, y: midY }, ePt];
  }
  const midX = (lead.x + ePt.x) / 2;
  return [sPt, lead, { x: midX, y: lead.y }, { x: midX, y: ePt.y }, ePt];
}

/** 检测双向连线（A→B 与 B→A 同存），按 id 字典序返回对称符号 -1 / +1 / 0 */
function bidirectionalSign(connection: any, source: any, target: any): -1 | 0 | 1 {
  const hasOpposite =
    (target.outgoing ?? []).some((c: any) => c !== connection && c.target === source) ||
    (source.incoming ?? []).some((c: any) => c !== connection && c.source === target);
  if (!hasOpposite) {
    return 0;
  }
  const sid = String(source.id ?? source.businessObject?.id ?? '');
  const tid = String(target.id ?? target.businessObject?.id ?? '');
  return sid < tid ? -1 : 1;
}

/** 对双向连线施加垂直于首末段的对称偏移，非矩形端点重求真实轮廓交点 */
function applyBidirectionalOffset(
  points: Point[],
  source: any,
  target: any,
  startAnchor: Anchor,
  endAnchor: Anchor,
  offset: number
): Point[] | null {
  if (points.length === 2) {
    const dx = Math.abs(points[1].x - points[0].x);
    const dy = Math.abs(points[1].y - points[0].y);
    if (dy < EPS && dx > EPS) {
      const y = points[0].y + offset;
      const sHit = contourPointOnAxis(source, 'h', y, startAnchor.dir);
      const tHit = contourPointOnAxis(target, 'h', y, endAnchor.dir);
      if (sHit && tHit) {
        return [sHit, tHit];
      }
      return [points[0], { x: points[0].x + startAnchor.dir * BOUNDARY_LEAD, y }, { x: points[1].x + endAnchor.dir * BOUNDARY_LEAD, y }, points[1]];
    }
    if (dx < EPS && dy > EPS) {
      const x = points[0].x + offset;
      const sHit = contourPointOnAxis(source, 'v', x, startAnchor.dir);
      const tHit = contourPointOnAxis(target, 'v', x, endAnchor.dir);
      if (sHit && tHit) {
        return [sHit, tHit];
      }
      return [points[0], { x, y: points[0].y + startAnchor.dir * BOUNDARY_LEAD }, { x, y: points[1].y + endAnchor.dir * BOUNDARY_LEAD }, points[1]];
    }
  }
  // 多段折线：沿中间段垂向微调
  const out = points.map((p) => ({ x: p.x, y: p.y }));
  if (out.length >= 4) {
    const p1 = out[1];
    const p2 = out[2];
    if (Math.abs(p1.x - p2.x) < EPS) {
      p1.x += offset;
      p2.x += offset;
    } else if (Math.abs(p1.y - p2.y) < EPS) {
      p1.y += offset;
      p2.y += offset;
    }
    return out;
  }
  return null;
}

/** 构造外绕走廊正交路径 */
function buildDetour(startAnchor: Anchor, endAnchor: Anchor, corridorCoord: number, mainAxis: 'h' | 'v'): Point[] {
  const s = startAnchor.point;
  const e = endAnchor.point;
  if (mainAxis === 'h') {
    const leadS = startAnchor.axis === 'h'
      ? { x: s.x + startAnchor.dir * BOUNDARY_LEAD, y: s.y }
      : s;
    const leadE = endAnchor.axis === 'h'
      ? { x: e.x + endAnchor.dir * BOUNDARY_LEAD, y: e.y }
      : e;
    const pts: Point[] = [s];
    if (leadS !== s) pts.push(leadS);
    pts.push({ x: leadS.x, y: corridorCoord });
    pts.push({ x: leadE.x, y: corridorCoord });
    if (leadE !== e) pts.push(leadE);
    pts.push(e);
    return pts;
  }
  const leadS = startAnchor.axis === 'v'
    ? { x: s.x, y: s.y + startAnchor.dir * BOUNDARY_LEAD }
    : s;
  const leadE = endAnchor.axis === 'v'
    ? { x: e.x, y: e.y + endAnchor.dir * BOUNDARY_LEAD }
    : e;
  const pts: Point[] = [s];
  if (leadS !== s) pts.push(leadS);
  pts.push({ x: corridorCoord, y: leadS.y });
  pts.push({ x: corridorCoord, y: leadE.y });
  if (leadE !== e) pts.push(leadE);
  pts.push(e);
  return pts;
}

/** 判断正交折线是否与矩形（外扩 margin）相交 */
function pathHitsRect(points: Point[], rect: Rect, margin: number): boolean {
  const loX = rect.x - margin;
  const hiX = rect.x + rect.width + margin;
  const loY = rect.y - margin;
  const hiY = rect.y + rect.height + margin;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (Math.abs(a.x - b.x) < EPS) {
      const x = (a.x + b.x) / 2;
      if (x > loX && x < hiX) {
        const segLo = Math.min(a.y, b.y);
        const segHi = Math.max(a.y, b.y);
        if (segHi > loY && segLo < hiY) return true;
      }
    } else if (Math.abs(a.y - b.y) < EPS) {
      const y = (a.y + b.y) / 2;
      if (y > loY && y < hiY) {
        const segLo = Math.min(a.x, b.x);
        const segHi = Math.max(a.x, b.x);
        if (segHi > loX && segLo < hiX) return true;
      }
    }
  }
  return false;
}

function midAnchor(element: any, side: Side): Anchor {
  const { x, y, width: w, height: h } = asRect(element);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const table: Record<Side, Anchor> = {
    E: { point: { x: x + w, y: cy }, axis: 'h', dir: 1, side: 'E' },
    W: { point: { x, y: cy }, axis: 'h', dir: -1, side: 'W' },
    S: { point: { x: cx, y: y + h }, axis: 'v', dir: 1, side: 'S' },
    N: { point: { x: cx, y }, axis: 'v', dir: -1, side: 'N' }
  };
  return table[side];
}

function facingPair(
  element: any,
  other: any,
  horizontal: boolean
): { start: Anchor; end: Anchor } | null {
  const e = asRect(element);
  const o = asRect(other);
  const main: [Side, Side] = horizontal ? ['E', 'W'] : ['S', 'N'];
  const cross: [Side, Side] = horizontal ? ['S', 'N'] : ['E', 'W'];
  const mainFwd = horizontal ? o.x >= e.x + e.width : o.y >= e.y + e.height;
  const mainRev = horizontal ? e.x >= o.x + o.width : e.y >= o.y + o.height;
  if (mainFwd || mainRev) {
    const start = midAnchor(element, mainFwd ? main[0] : main[1]);
    let end = midAnchor(other, mainFwd ? main[1] : main[0]);
    const selfCross = horizontal ? e.y + e.height / 2 : e.x + e.width / 2;
    const otherLo = horizontal ? o.y : o.x;
    const otherHi = horizontal ? o.y + o.height : o.x + o.width;
    if (selfCross > otherHi + EDGE_NOISE) {
      end = midAnchor(other, cross[0]);
    } else if (selfCross < otherLo - EDGE_NOISE) {
      end = midAnchor(other, cross[1]);
    }
    return { start, end };
  }
  const crossFwd = horizontal ? o.y >= e.y + e.height : o.x >= e.x + e.width;
  const crossRev = horizontal ? e.y >= o.y + o.height : e.x >= o.x + o.width;
  if (crossFwd) {
    return { start: midAnchor(element, cross[0]), end: midAnchor(other, cross[1]) };
  }
  if (crossRev) {
    return { start: midAnchor(element, cross[1]), end: midAnchor(other, cross[0]) };
  }
  return null;
}

function anchorOf(element: any, toward: Point): Anchor {
  const candidates: Anchor[] = [
    midAnchor(element, 'E'),
    midAnchor(element, 'W'),
    midAnchor(element, 'S'),
    midAnchor(element, 'N')
  ];
  let best = candidates[0];
  let bestD = Infinity;
  for (const c of candidates) {
    const d = (c.point.x - toward.x) ** 2 + (c.point.y - toward.y) ** 2;
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** 两步法折叠航点：① 容差内去重相邻重合点；② 基于已保留前驱剔除共线冗余点（防双拐点同删丢直角） */
function collapseWaypoints(waypoints: Point[]): Point[] {
  if (waypoints.length <= 2) {
    return waypoints.map((p) => ({ x: p.x, y: p.y }));
  }
  const deduped: Point[] = [{ x: waypoints[0].x, y: waypoints[0].y }];
  for (let i = 1; i < waypoints.length - 1; i++) {
    const prev = deduped[deduped.length - 1];
    const cur = waypoints[i];
    if (Math.abs(cur.x - prev.x) >= EPS || Math.abs(cur.y - prev.y) >= EPS) {
      deduped.push({ x: cur.x, y: cur.y });
    }
  }
  const last = waypoints[waypoints.length - 1];
  const prevLast = deduped[deduped.length - 1];
  if (deduped.length === 1 || Math.abs(last.x - prevLast.x) >= EPS || Math.abs(last.y - prevLast.y) >= EPS) {
    deduped.push({ x: last.x, y: last.y });
  } else {
    deduped[deduped.length - 1] = { x: last.x, y: last.y };
  }

  if (deduped.length <= 2) {
    return deduped;
  }
  const out: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const prev = out[out.length - 1];
    const cur = deduped[i];
    const next = deduped[i + 1];
    const sameX = Math.abs(prev.x - cur.x) < EPS && Math.abs(cur.x - next.x) < EPS;
    const sameY = Math.abs(prev.y - cur.y) < EPS && Math.abs(cur.y - next.y) < EPS;
    if (!sameX && !sameY) {
      out.push(cur);
    }
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

/** 基座修复收尾的分派：移动侧各自按 snapEndpoint 夹回朝向锚并对轴入线 */
function reSnapMovedAnchors(
  waypoints: Point[],
  source: any,
  target: any,
  startMoved: boolean,
  endMoved: boolean,
  horizontal: boolean
): Point[] {
  const out = waypoints.map((p) => ({ x: p.x, y: p.y }));
  if (startMoved) {
    snapEndpoint(out, source, target, 0, horizontal);
  }
  if (endMoved) {
    snapEndpoint(out, target, source, out.length - 1, horizontal);
  }
  return out;
}

/**
 * 移动侧端点收尾：
 * - 修正 startSide===true 时 tail 点序反转（杜绝 X 形双斜线蝴蝶结）；
 * - 校验锚点外法向 dir：若 inner 越到背侧（探入元素跨度内），绕元素外缘走 2 折；
 * - 保留合法的基座修复结果与手动弯点。
 */
function snapEndpoint(
  waypoints: Point[],
  element: any,
  other: any,
  index: number,
  horizontal: boolean
): void {
  const startSide = index === 0;
  const anchor = startSide
    ? (boundaryExitAnchor(element) ?? facingPair(element, other, horizontal)?.start)
    : facingPair(other, element, horizontal)?.end;
  const { point, axis, dir } = anchor ?? anchorOf(element, center(other));
  waypoints[index] = { x: point.x, y: point.y };
  if (waypoints.length <= 2) {
    return;
  }
  const j = startSide ? 1 : waypoints.length - 2;
  const inner = waypoints[startSide ? 2 : j - 1];
  const bend = waypoints[j];
  const pos: 'x' | 'y' = axis === 'h' ? 'x' : 'y';
  const lat: 'x' | 'y' = axis === 'h' ? 'y' : 'x';
  const latSize: 'width' | 'height' = axis === 'h' ? 'height' : 'width';
  const inFront = Math.sign(inner[pos] - point[pos]) === dir && Math.abs(inner[pos] - point[pos]) >= EPS;

  const tailPure = inFront
    && Math.abs(bend[lat] - point[lat]) < EPS
    && Math.sign(bend[pos] - point[pos]) === dir
    && Math.abs(bend[pos] - point[pos]) >= EPS
    && (Math.abs(inner.x - bend.x) < EPS || Math.abs(inner.y - bend.y) < EPS);
  if (tailPure) {
    return;
  }

  let tail: Point[] = [];
  if (inFront) {
    if (Math.abs(inner[lat] - point[lat]) >= EPS) {
      const bendInRange = Math.sign(bend[pos] - point[pos]) === dir
        && (dir > 0 ? bend[pos] <= inner[pos] : bend[pos] >= inner[pos]);
      const col = bendInRange ? bend[pos] : (inner[pos] + point[pos]) / 2;
      const pPointSide: Point = axis === 'h' ? { x: col, y: point.y } : { x: point.x, y: col };
      const pInnerSide: Point = axis === 'h' ? { x: col, y: inner.y } : { x: inner.x, y: col };
      tail = startSide ? [pPointSide, pInnerSide] : [pInnerSide, pPointSide];
    }
  } else {
    // inner 越过锚点落到背侧：先沿外法向伸出，再绕元素外缘转回 inner
    const rect = asRect(element);
    const lead = point[pos] + dir * DETOUR_PAD;
    const loLat = rect[lat] - DETOUR_PAD;
    const hiLat = rect[lat] + rect[latSize] + DETOUR_PAD;
    const bypassLat = Math.abs(inner[lat] - loLat) <= Math.abs(inner[lat] - hiLat) ? loLat : hiLat;
    const p1: Point = axis === 'h' ? { x: lead, y: point.y } : { x: point.x, y: lead };
    const p2: Point = axis === 'h' ? { x: lead, y: bypassLat } : { x: bypassLat, y: lead };
    const p3: Point = axis === 'h' ? { x: inner.x, y: bypassLat } : { x: bypassLat, y: inner.y };
    tail = startSide ? [p1, p2, p3] : [p3, p2, p1];
  }

  if (startSide) {
    waypoints.splice(0, 2, { x: point.x, y: point.y }, ...tail);
  } else {
    waypoints.splice(j, 2, ...tail, { x: point.x, y: point.y });
  }
}
