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
 * 工具栏颜色选择控件（单一职责）：选中元素回显、填色/描边弹框、确定增量提交与清除。
 */
import { ICONS } from './icons';

export interface ColorElementLike {
  id: string;
  colors?: { fill?: string; stroke?: string };
}

export interface ColorModelingLike {
  setColor(elements: ColorElementLike[], colors: { fill?: string; stroke?: string }): void;
}

const COLOR_DEFAULTS = { fill: '#ffffff', stroke: '#000000' } as const;

export class ColorPickerControl {
  readonly element: HTMLElement;
  private targets: ColorElementLike[] = [];
  private target: ColorElementLike | null = null;
  private fillColor: string = COLOR_DEFAULTS.fill;
  private strokeColor: string = COLOR_DEFAULTS.stroke;
  private readonly setBtn: HTMLButtonElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly fillInput: HTMLInputElement;
  private readonly strokeInput: HTMLInputElement;
  private readonly popup: HTMLElement;
  private popupAc: AbortController | null = null;

  constructor(
    private readonly modeling: ColorModelingLike,
    t: (text: string) => string,
    makeIconButton: (action: string, title: string, svg: string, onClick: () => void) => HTMLButtonElement
  ) {
    const group = document.createElement('div');
    group.className = 'dmn-toolbar-group';
    group.dataset.group = 'colors';
    group.setAttribute('data-edit-only', 'true');

    const wrap = document.createElement('span');
    wrap.className = 'dmn-color-action';
    this.setBtn = makeIconButton('set-colors', t('Set color of selected elements'), ICONS.setColor, () => this.togglePopup());

    this.popup = document.createElement('div');
    this.popup.className = 'dmn-color-pop';
    this.popup.hidden = true;

    const makeRow = (kind: 'fill' | 'stroke'): { row: HTMLElement; input: HTMLInputElement } => {
      const row = document.createElement('label');
      row.className = 'dmn-color-row';
      const text = document.createElement('span');
      text.textContent = t(kind === 'fill' ? 'Fill' : 'Stroke');
      const input = document.createElement('input');
      input.type = 'color';
      input.addEventListener('input', () => {
        if (kind === 'fill') this.fillColor = input.value;
        else this.strokeColor = input.value;
      });
      row.append(text, input);
      return { row, input };
    };

    const fillRow = makeRow('fill');
    const strokeRow = makeRow('stroke');
    this.fillInput = fillRow.input;
    this.strokeInput = strokeRow.input;

    const foot = document.createElement('div');
    foot.className = 'dmn-color-foot';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'dmn-color-ok';
    ok.textContent = t('OK');
    ok.addEventListener('click', () => {
      this.commit();
      this.closePopup();
    });
    foot.append(ok);

    this.popup.append(fillRow.row, strokeRow.row, foot);
    wrap.append(this.setBtn, this.popup);

    this.clearBtn = makeIconButton('clear-colors', t('Clear color of selected elements'), ICONS.clearColor, () => this.clear());
    group.append(wrap, this.clearBtn);
    this.element = group;
    this.sync();
  }

  setSelection(selection: ColorElementLike[]): void {
    this.targets = [
      ...new Map<string, ColorElementLike>(selection.map((e): [string, ColorElementLike] => [e.id, e])).values()
    ];
    this.target = this.targets[0] ?? null;
    this.sync();
  }

  handleElementsChanged(elements?: ColorElementLike[]): void {
    if (this.target && elements?.some((e) => this.targets.includes(e))) {
      this.sync();
    }
  }

  closePopup(): void {
    this.popupAc?.abort();
    this.popupAc = null;
    this.popup.hidden = true;
    this.setBtn.classList.remove('dmn-toolbar-btn--active');
  }

  destroy(): void {
    this.closePopup();
  }

  private togglePopup(): void {
    if (this.popup.hidden) {
      this.sync();
      this.popup.hidden = false;
      this.setBtn.classList.add('dmn-toolbar-btn--active');
      this.popupAc?.abort();
      const ac = new AbortController();
      this.popupAc = ac;
      document.addEventListener('mousedown', (event: MouseEvent) => {
        const target = event.target as Node;
        if (!this.popup.contains(target) && !this.setBtn.contains(target)) {
          this.closePopup();
        }
      }, { signal: ac.signal });
    } else {
      this.closePopup();
    }
  }

  private sync(): void {
    const colors = this.target?.colors;
    this.fillColor = colors?.fill || COLOR_DEFAULTS.fill;
    this.strokeColor = colors?.stroke || COLOR_DEFAULTS.stroke;
    this.fillInput.value = this.fillColor;
    this.strokeInput.value = this.strokeColor;
    const empty = this.targets.length === 0;
    this.setBtn.disabled = empty;
    this.clearBtn.disabled = empty;
  }

  private commit(): void {
    if (this.targets.length === 0) {
      return;
    }
    const explicit = this.target?.colors ?? {};
    const colors: { fill?: string; stroke?: string } = {};
    let changed = false;
    for (const kind of ['fill', 'stroke'] as const) {
      const value = kind === 'fill' ? this.fillColor : this.strokeColor;
      if (value !== (explicit[kind] ?? COLOR_DEFAULTS[kind])) {
        colors[kind] = value;
        changed = true;
      } else if (explicit[kind]) {
        colors[kind] = explicit[kind];
      }
    }
    if (changed) {
      this.modeling.setColor(this.targets, colors);
    }
  }

  private clear(): void {
    if (this.targets.length === 0) {
      return;
    }
    this.modeling.setColor(this.targets, {});
  }
}
