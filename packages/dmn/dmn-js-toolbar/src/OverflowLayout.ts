/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  The copyright holder designates
 * this particular file as subject to the "Classpath" exception as provided
 * in the LICENSE file that accompanied this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License
 * version 2 for more details (a copy is included in the licenses/ directory
 * that accompanied this work).
 */
/**
 * 工具栏溢出收纳布局器（单一职责）：
 * - 宽度上限 min(画布容器宽 × ½, 视口宽 × ⅓) 计算；
 * - 尾段节点（含紧邻分隔线）移入/归位「更多」弹层；
 * - rAF 合并节流：同一帧多次 resize/resized 只排一次；
 * - AbortController 清理外部点击监听，destroy() 彻底释放。
 */
export interface OverflowLayoutOptions {
  root: HTMLElement;
  container: HTMLElement;
  sections: HTMLElement[];
  moreBtn: HTMLButtonElement;
  popup: HTMLElement;
}

export class OverflowLayout {
  private readonly resizeObserver: ResizeObserver;
  private readonly onViewportResize = (): void => this.scheduleReflow();
  private rafId: number | null = null;
  private popupAc: AbortController | null = null;
  private destroyed = false;

  constructor(private readonly opts: OverflowLayoutOptions) {
    this.opts.moreBtn.addEventListener('click', () => this.togglePopup());
    this.opts.root.append(this.opts.moreBtn, this.opts.popup);
    this.resizeObserver = new ResizeObserver(() => this.scheduleReflow());
    this.resizeObserver.observe(this.opts.container);
    window.addEventListener('resize', this.onViewportResize);
  }

  /** 同帧合并节流重排 */
  scheduleReflow(): void {
    if (this.destroyed || this.rafId !== null) {
      return;
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      if (!this.destroyed) {
        this.reflowNow();
      }
    });
  }

  /** 立即执行一次宽度上限测量与溢出收纳 */
  reflowNow(): void {
    if (this.destroyed) {
      return;
    }
    const { root, container, sections, moreBtn, popup } = this.opts;
    const containerWidth = container.clientWidth;
    const cap = Math.floor(Math.min(containerWidth / 2, window.innerWidth / 3));
    root.style.maxWidth = `${cap}px`;
    this.closePopup();

    for (const section of sections) {
      root.appendChild(section);
    }
    root.append(moreBtn, popup);

    const style = getComputedStyle(root);
    const gap = parseFloat(style.columnGap) || 6;
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const widths = sections.map((section) => section.offsetWidth);
    const natural = padding + widths.reduce((sum, w) => sum + w, 0) + gap * sections.length;
    if (natural <= cap) {
      moreBtn.style.display = 'none';
      return;
    }

    moreBtn.style.display = '';
    const budget = cap - padding - moreBtn.offsetWidth - gap;
    let used = 0;
    let firstMoved = sections.length;
    for (let i = 0; i < sections.length; i++) {
      used += widths[i] + gap;
      if (used > budget) {
        firstMoved = i;
        break;
      }
    }
    if (firstMoved > 0 && sections[firstMoved - 1].classList.contains('dmn-toolbar-sep')) {
      firstMoved--;
    }
    for (let i = firstMoved; i < sections.length; i++) {
      popup.appendChild(sections[i]);
    }
  }

  closePopup(): void {
    this.popupAc?.abort();
    this.popupAc = null;
    this.opts.popup.hidden = true;
    this.opts.moreBtn.classList.remove('dmn-toolbar-btn--active');
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.onViewportResize);
    this.closePopup();
  }

  private togglePopup(): void {
    if (this.opts.popup.hidden) {
      this.opts.popup.hidden = false;
      this.opts.moreBtn.classList.add('dmn-toolbar-btn--active');
      this.popupAc?.abort();
      const ac = new AbortController();
      this.popupAc = ac;
      document.addEventListener('mousedown', (event: MouseEvent) => {
        const target = event.target as Node;
        if (!this.opts.popup.contains(target) && target !== this.opts.moreBtn) {
          this.closePopup();
        }
      }, { signal: ac.signal });
    } else {
      this.closePopup();
    }
  }
}
