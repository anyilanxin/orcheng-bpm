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
/**
 * 统一浮层控制器（PopoverController）：
 * - 单例互斥：新浮层打开自动关闭旧浮层；
 * - AbortController 生命周期：close() 一并解绑 document mousedown/keydown 监听，根除泄漏；
 * - 视口防溢出定位：支持挂在局部容器（absolute）或 body（fixed），自动钳制右/下边界。
 */
export interface PopoverOptions {
  /** 挂载容器；缺省挂 document.body（使用 fixed 定位） */
  container?: HTMLElement;
  /** 外点点击关闭前的回调（如列编辑器在点击外部时提交修改） */
  onOutsideClick?: () => void;
  /** 关闭后回调 */
  onClose?: () => void;
  /** 自定义 keydown 处理；返回 true 表示已消费不再走默认 Escape 关闭 */
  onKeydown?: (event: KeyboardEvent) => boolean | void;
  /** 是否在捕获阶段监听 mousedown（默认 true，确保阻断前可感知外点） */
  captureMouseDown?: boolean;
  /** 与锚点的垂直间距（px），默认 4 */
  offsetY?: number;
}

const VIEWPORT_PADDING = 8;

class ActivePopoverState {
  element: HTMLElement | null = null;
  ac: AbortController | null = null;
  onClose: (() => void) | null = null;

  close(): void {
    const el = this.element;
    const ac = this.ac;
    const onClose = this.onClose;
    this.element = null;
    this.ac = null;
    this.onClose = null;
    ac?.abort();
    el?.remove();
    onClose?.();
  }
}

const activeState = new ActivePopoverState();

/** 关闭当前全局唯一活跃浮层 */
export function closeActivePopover(): void {
  activeState.close();
}

/**
 * 打开浮层并接管其定位与关闭监听。返回关闭函数（幂等）。
 */
export function openPopover(
  popover: HTMLElement,
  anchor: HTMLElement,
  opts: PopoverOptions = {}
): () => void {
  activeState.close();

  const ac = new AbortController();
  const offsetY = opts.offsetY ?? 4;
  const host = opts.container;
  const aRect = anchor.getBoundingClientRect();

  if (host) {
    popover.style.position = 'absolute';
    const hRect = host.getBoundingClientRect();
    popover.style.left = `${aRect.left - hRect.left}px`;
    popover.style.top = `${aRect.bottom - hRect.top + offsetY}px`;
    host.append(popover);
  } else {
    popover.style.position = 'fixed';
    popover.style.left = `${aRect.left}px`;
    popover.style.top = `${aRect.bottom + offsetY}px`;
    document.body.append(popover);
  }

  // 挂载后测量并执行视口防溢出钳制
  const pRect = popover.getBoundingClientRect();
  if (pRect.right > window.innerWidth - VIEWPORT_PADDING) {
    const overflowX = pRect.right - (window.innerWidth - VIEWPORT_PADDING);
    const currentLeft = parseFloat(popover.style.left) || 0;
    popover.style.left = `${Math.max(VIEWPORT_PADDING - (host ? host.getBoundingClientRect().left : 0), currentLeft - overflowX)}px`;
  }
  if (pRect.bottom > window.innerHeight - VIEWPORT_PADDING) {
    if (host) {
      const hRect = host.getBoundingClientRect();
      const aboveTop = aRect.top - hRect.top - pRect.height - offsetY;
      popover.style.top = `${Math.max(VIEWPORT_PADDING - hRect.top, aboveTop)}px`;
    } else {
      const aboveTop = aRect.top - pRect.height - offsetY;
      popover.style.top = `${Math.max(VIEWPORT_PADDING, aboveTop)}px`;
    }
  }

  const close = (): void => {
    if (activeState.element === popover) {
      activeState.close();
    }
  };

  activeState.element = popover;
  activeState.ac = ac;
  activeState.onClose = opts.onClose ?? null;

  const onDocMouseDown = (event: MouseEvent): void => {
    const target = event.target as Node | null;
    if (!target || popover.contains(target) || anchor.contains(target)) {
      return;
    }
    if (opts.onOutsideClick) {
      opts.onOutsideClick();
    } else {
      close();
    }
  };
  const onDocKeyDown = (event: KeyboardEvent): void => {
    if (opts.onKeydown?.(event) === true) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  document.addEventListener('mousedown', onDocMouseDown, {
    capture: opts.captureMouseDown ?? true,
    signal: ac.signal
  });
  document.addEventListener('keydown', onDocKeyDown, { signal: ac.signal });

  return close;
}
