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
 * 平面矩形几何判定（规则/行为共享单源）：严格相交（贴边共边不算）、
 * 完整包含（允许贴边）与增量平移矩形。
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 严格相交（贴边共边不算：泳道带共边、骑跨扩容边界均以此为准） */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** 完整包含（允许贴边） */
export function rectFullyInside(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y
    && inner.x + inner.width <= outer.x + outer.width
    && inner.y + inner.height <= outer.y + outer.height;
}

/** 形状按增量平移后的预估矩形（无 delta 时视作零增量） */
export function shiftedRect(shape: Rect, delta?: { x?: number; y?: number } | null): Rect {
  return {
    x: shape.x + (delta?.x ?? 0),
    y: shape.y + (delta?.y ?? 0),
    width: shape.width,
    height: shape.height
  };
}
