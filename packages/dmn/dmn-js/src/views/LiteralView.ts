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
 * Decision 的字面表达式视图（DmnLiteralViewModule 载体）：
 * 三段式——decision-properties 名（21px 就地编辑）+ 形态标签 / monospace 文本域 /
 * variables-table（变量名·类型·表达式语言）。
 * Decision 的非决策表形态（Context/List/Invocation/Relation）与空态也由此视图承载。
 */
import type { EditorDeps } from './shared/types';
import { el, makeTextInput } from './shared/dom';
import { openKindMenu, kindLabel, logicKind } from './shared/kindMenu';
import { startNameEdit } from './shared/nameEdit';
import { buildTypeSelect } from './shared/typeSelect';
import {
  ENGINE_EXPRESSION_LANGUAGES,
  ensureVariable,
  type ExpressionKind
} from '../meta/ExpressionRegistry';

export function openLiteralView(element: any, deps: EditorDeps): void {
  const bo = element.businessObject;
  const body = el('div', 'dmn-decision-editor');
  deps.views.open(element, body);

  let closed = false;
  let rafId: number | null = null;

  const rerender = () => {
    if (closed) return;
    const logic = bo.get('decisionLogic');
    // Undo/Redo 把决策逻辑切回决策表时，自动切视图
    if (logic?.$type === 'dmn:DecisionTable') {
      deps.views.openView(deps.element);
      return;
    }
    body.textContent = '';
    renderLiteralBody(body, bo, deps, rerender);
  };

  const onCommandsChanged = () => {
    if (closed || rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      rerender();
    });
  };
  deps.eventBus.on('commandStack.changed', onCommandsChanged);
  deps.onClose(() => {
    closed = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    deps.eventBus.off('commandStack.changed', onCommandsChanged);
  });

  rerender();
}

function switchLogicKind(kind: ExpressionKind, deps: EditorDeps, rerender: () => void): void {
  if (!deps.modeling || deps.mode !== 'edit') return;
  deps.modeling.switchDecisionLogic(deps.element, kind);
  if (kind === 'dmn:DecisionTable') {
    deps.views.openView(deps.element);
    return;
  }
  rerender();
}

function renderLiteralBody(body: HTMLElement, bo: any, deps: EditorDeps, rerender: () => void): void {
  const logic = bo.get('decisionLogic');
  const editable = deps.mode === 'edit' && !!deps.modeling;
  if (!logic) {
    const empty = el('div', 'dmn-editor-empty', deps.t('No expression — click to switch kind'));
    if (editable) {
      empty.style.cursor = 'pointer';
      empty.addEventListener('click', () =>
        openKindMenu(empty, '', (kind) => switchLogicKind(kind, deps, rerender), deps.t)
      );
    }
    body.append(empty);
    return;
  }
  if (logic.$type === 'dmn:LiteralExpression') {
    renderLiteralExpression(body, bo, logic, deps, rerender);
  } else {
    const ph = el(
      'div',
      'dmn-editor-empty',
      deps.t('Grid editing for {type} not supported yet (boxed placeholder this iteration)', { type: logic.$type })
    );
    if (editable) {
      ph.style.cursor = 'pointer';
      ph.addEventListener('click', () =>
        openKindMenu(ph, logic.$type, (kind) => switchLogicKind(kind, deps, rerender), deps.t)
      );
    }
    body.append(ph);
  }
}

function setVariableProps(bo: any, props: Record<string, any>, deps: EditorDeps): void {
  if (!deps.modeling || deps.mode !== 'edit') return;
  const existing = bo.get('variable');
  if (existing) {
    deps.modeling.updateModdleProperties(deps.element, existing, props);
  } else {
    const variable = ensureVariable(deps.factory, bo);
    Object.assign(variable, props);
    deps.modeling.updateModdleProperties(deps.element, bo, { variable });
  }
}

// ---- Literal expression 三段式 ----
function renderLiteralExpression(
  body: HTMLElement,
  bo: any,
  logic: any,
  deps: EditorDeps,
  rerender: () => void
): void {
  const editable = deps.mode === 'edit' && !!deps.modeling;
  const host = el('div', 'dmn-literal-expression-container viewer-container');
  body.append(host);

  // ① 名字头（名 21px 就地编辑 + 形态标签入口）
  const props = el('div', 'decision-properties');
  const name = bo.name ?? '';
  const nameEl = el('div', `decision-name${editable ? ' editable' : ''}`, name);
  nameEl.title = deps.t('Decision name: {name}', { name });
  if (editable) {
    nameEl.addEventListener('click', () => {
      startNameEdit(props, '.decision-name', bo, name, deps, rerender);
    });
  }
  props.append(nameEl);
  const kindTag = el('button', 'dmn-kind-tag', deps.t(kindLabel(logicKind(logic))));
  kindTag.setAttribute('type', 'button');
  if (editable) {
    kindTag.addEventListener('click', () =>
      openKindMenu(kindTag, logicKind(logic), (kind) => {
        if (kind === logicKind(logic)) return;
        switchLogicKind(kind, deps, rerender);
      }, deps.t)
    );
  } else {
    kindTag.setAttribute('disabled', '');
  }
  props.append(kindTag);
  host.append(props);

  // ② 表达式区（monospace 14px、min-height 250）
  const ta = document.createElement('textarea');
  ta.className = 'textarea';
  ta.value = logic.text ?? '';
  ta.placeholder = deps.t('Enter FEEL expression');
  ta.disabled = !editable;
  ta.addEventListener('change', () => {
    if (!editable) return;
    deps.modeling!.updateModdleProperties(deps.element, logic, { text: ta.value });
  });
  host.append(ta);

  // ③ 属性区（variables-table：Variable name/type + Expression language）
  const propSection = el('div', 'literal-expression-properties');
  const table = document.createElement('table');
  table.className = 'variables-table';

  const varNameInput = makeTextInput(
    bo.get('variable')?.name,
    (v) => setVariableProps(bo, { name: v }, deps)
  );
  varNameInput.disabled = !editable;
  table.append(propertyRow(deps.t('Variable name:'), varNameInput));

  const varTypeSelect = buildTypeSelect(
    bo.get('variable')?.typeRef,
    (v) => setVariableProps(bo, { typeRef: v || undefined }, deps)
  );
  varTypeSelect.disabled = !editable;
  table.append(propertyRow(deps.t('Variable type:'), varTypeSelect));

  const lang = document.createElement('select');
  lang.className = 'dmn-editor-select';
  for (const l of ENGINE_EXPRESSION_LANGUAGES) {
    const o = document.createElement('option');
    o.value = l;
    o.textContent = l;
    lang.appendChild(o);
  }
  const currentLang = logic.expressionLanguage ?? 'feel';
  if (currentLang && !ENGINE_EXPRESSION_LANGUAGES.includes(currentLang)) {
    // 保留未知语言原文，避免静默吞值
    const custom = document.createElement('option');
    custom.value = currentLang;
    custom.textContent = currentLang;
    lang.appendChild(custom);
  }
  lang.value = currentLang;
  lang.disabled = !editable;
  lang.addEventListener('change', () => {
    if (!editable) return;
    deps.modeling!.updateModdleProperties(deps.element, logic, { expressionLanguage: lang.value });
  });
  table.append(propertyRow(deps.t('Expression language:'), lang));

  propSection.append(table);
  host.append(propSection);
}

function propertyRow(label: string, control: HTMLElement): HTMLTableRowElement {
  const tr = document.createElement('tr');
  const td1 = document.createElement('td');
  td1.textContent = label;
  const td2 = document.createElement('td');
  td2.append(control);
  tr.append(td1, td2);
  return tr;
}
