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
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License
 * for more details (a copy is included in the licenses/ directory that
 * accompanied this work).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 标题条（table.before）：决策名就地编辑 + 竖分隔线 + Hit policy 下拉 + COLLECT 聚合选择器。
 * 所有浮层走统一 PopoverController，所有命令第一参恒为画布 element。
 */
import { createElement } from 'inferno-create-element';
import { COLLECT_AGGREGATIONS, HIT_POLICIES } from './sheet';
import type { EditState } from './editing';
import { editInput } from './editing';
import type { DmnModeling } from '../../command/DmnModeling';
import type { ModelerMode } from '../../Types';
import { openPopover } from '../shared/popover';

export function createTitleBar(opts: {
  element: any;
  table: any;
  decisionBo: any;
  edit: EditState;
  modeling: DmnModeling | null;
  mode: ModelerMode;
  rerender: () => void;
  cancelEdit: () => void;
  t: (text: string, params?: Record<string, string>) => string;
}) {
  const h = createElement;
  const { element, table, decisionBo, edit, modeling, mode, rerender, cancelEdit, t } = opts;
  const editable = mode === 'edit' && !!modeling;

  const PropertiesBar = () => {
    const name = decisionBo?.get('name') ?? '';
    const hp = table.get('hitPolicy') ?? 'UNIQUE';
    const aggregation = table.get('aggregation') ?? '';
    const entry = HIT_POLICIES.find((p) => p.value === hp) ?? HIT_POLICIES[0];
    const aggEntry = COLLECT_AGGREGATIONS.find((a) => a.value === aggregation) ?? COLLECT_AGGREGATIONS[0];
    const isEditingName = editable && edit.kind === 'colname' && edit.cellId === '__decision_name';

    const nameEl = isEditingName
      ? h('div', { class: 'decision-table-name editing' }, [
          editInput(name, (v) => {
            edit.cellId = null;
            edit.kind = null;
            if (v && v !== name) modeling!.updateModdleProperties(element, decisionBo, { name: v });
          }, cancelEdit)
        ])
      : h('div', {
          class: `decision-table-name${editable ? ' editable' : ''}`,
          title: t('Decision name: {name}', { name }),
          onClick: editable
            ? (e: MouseEvent) => {
                e.stopPropagation();
                edit.cellId = '__decision_name';
                edit.kind = 'colname';
                rerender();
              }
            : undefined
        }, name);

    const children: any[] = [
      nameEl,
      h('div', { class: 'decision-table-header-separator' }),
      h('div', { class: 'hit-policy header', title: t(entry.explanation) }, [
        h('label', { class: 'dms-label' }, t('Hit policy:')),
        h('div', { class: 'hit-policy-edit-policy-select dms-input-select' }, [
          h('div', {
            class: 'dms-input',
            tabIndex: editable ? 0 : -1,
            onClick: editable
              ? (e: MouseEvent) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openHitPolicyMenu(e.currentTarget as HTMLElement);
                }
              : undefined
          }, t(entry.label)),
          editable ? h('span', { class: 'dms-input-select-icon' }, '\u25BE') : null
        ])
      ])
    ];

    if (hp === 'COLLECT') {
      children.push(
        h('div', { class: 'hit-policy-aggregation header' }, [
          h('label', { class: 'dms-label' }, t('Aggregation:')),
          h('div', { class: 'hit-policy-edit-policy-select dms-input-select' }, [
            h('div', {
              class: 'dms-input',
              tabIndex: editable ? 0 : -1,
              onClick: editable
                ? (e: MouseEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openAggregationMenu(e.currentTarget as HTMLElement);
                  }
                : undefined
            }, t(aggEntry.label)),
            editable ? h('span', { class: 'dms-input-select-icon' }, '\u25BE') : null
          ])
        ])
      );
    }

    return h('div', { class: 'decision-table-properties' }, children);
  };

  const openHitPolicyMenu = (anchor: HTMLElement): void => {
    if (!editable) return;
    const current = table.get('hitPolicy') ?? 'UNIQUE';
    const menu = document.createElement('div');
    menu.className = 'dms-select-options hit-policy-options';
    menu.style.zIndex = '60';
    let close = () => {};
    for (const p of HIT_POLICIES) {
      const option = document.createElement('div');
      option.className = 'option' + (p.value === current ? ' active' : '');
      option.textContent = t(p.label);
      option.title = t(p.explanation);
      option.addEventListener('click', (e) => {
        e.preventDefault();
        close();
        const props: Record<string, any> = { hitPolicy: p.value };
        if (p.value !== 'COLLECT') {
          props.aggregation = undefined;
        }
        modeling!.updateModdleProperties(element, table, props);
      });
      menu.append(option);
    }
    const host = (anchor.closest('.dmn-tablejs-host') as HTMLElement | null) ?? undefined;
    close = openPopover(menu, anchor, { container: host });
  };

  const openAggregationMenu = (anchor: HTMLElement): void => {
    if (!editable) return;
    const current = table.get('aggregation') ?? '';
    const menu = document.createElement('div');
    menu.className = 'dms-select-options aggregation-options';
    menu.style.zIndex = '60';
    let close = () => {};
    for (const agg of COLLECT_AGGREGATIONS) {
      const option = document.createElement('div');
      option.className = 'option' + (agg.value === current ? ' active' : '');
      option.textContent = t(agg.label);
      option.addEventListener('click', (e) => {
        e.preventDefault();
        close();
        modeling!.updateModdleProperties(element, table, { aggregation: agg.value || undefined });
      });
      menu.append(option);
    }
    const host = (anchor.closest('.dmn-tablejs-host') as HTMLElement | null) ?? undefined;
    close = openPopover(menu, anchor, { container: host });
  };

  return { PropertiesBar, openHitPolicyMenu, openAggregationMenu };
}
