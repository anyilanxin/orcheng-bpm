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
 * version 2 for more details (a copy is included in the licenses/ directory
 * that accompanied this work).
 */
/** 形态切换菜单（LE/boxed 共用）：消费 ExpressionRegistry + PopoverController */
import { el } from './dom';
import { openPopover } from './popover';
import {
  EXPRESSION_KINDS,
  expressionLabelOf,
  type ExpressionKind
} from '../../meta/ExpressionRegistry';

function kindMenu(
  current: string,
  onPick: (kind: ExpressionKind) => void,
  t?: (text: string) => string
): HTMLElement {
  const wrap = el('div', 'dmn-kind-menu');
  for (const meta of EXPRESSION_KINDS) {
    const label = t ? t(meta.label) : meta.label;
    const item = el('button', 'dmn-kind-item', label);
    item.setAttribute('type', 'button');
    if (meta.kind === current) item.setAttribute('disabled', '');
    item.addEventListener('click', () => onPick(meta.kind));
    wrap.append(item);
  }
  return wrap;
}

/** 点击形态标签弹出切换菜单（统一浮层控制器：Escape/外点关闭、防溢出、无泄漏） */
export function openKindMenu(
  anchor: HTMLElement,
  current: string,
  onPick: (kind: ExpressionKind) => void,
  t?: (text: string) => string
): void {
  let close: () => void = () => {};
  const menu = kindMenu(current, (kind) => {
    close();
    onPick(kind);
  }, t);
  close = openPopover(menu, anchor);
}

// ---- 形态标签文案 ----
export function logicKind(expr: any): string {
  return expr?.$type ?? '';
}

export function kindLabel(kind: string): string {
  return expressionLabelOf(kind) || 'Empty';
}
