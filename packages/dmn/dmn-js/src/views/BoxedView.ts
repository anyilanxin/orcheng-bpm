/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  The copyright holder designates
 * this particular file as subject to the "Classpath" exception as provided
 * in the LICENSE file and licenses/ directory that accompanied this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License
 * version 2 for more details (a copy is included in the licenses/ directory
 * that accompanied this work).
 */
/**
 * BKM boxed 视图（DmnBoxedViewModule 载体）：
 * header 名（21px 就地编辑）+形态标签 / function-definition 网格
 * （F 字符 + 参数 chip〔名/类型/删〕+ 添加参数 + body 表达式）/ Result
 * （dmn:BusinessKnowledgeModel.variable 的 name·type 两列 grid）。
 */
import type { EditorDeps } from './shared/types';
import { el, makeTextInput } from './shared/dom';
import { openKindMenu, kindLabel } from './shared/kindMenu';
import { startNameEdit } from './shared/nameEdit';
import { buildTypeSelect } from './shared/typeSelect';
import {
  createExpression,
  ensureVariable,
  type ExpressionKind
} from '../meta/ExpressionRegistry';

export function openBoxedView(element: any, deps: EditorDeps): void {
  const bo = element.businessObject;
  const body = el('div', 'dmn-bkm-editor');
  deps.views.open(element, body);

  let closed = false;
  let rafId: number | null = null;

  const rerender = () => {
    if (closed) return;
    body.textContent = '';
    renderBkmBody(body, bo, deps, rerender);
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

function setBkmBody(bo: any, kind: ExpressionKind, deps: EditorDeps): void {
  if (!deps.modeling || deps.mode !== 'edit') return;
  const logic = bo.get('encapsulatedLogic');
  if (!logic) return;
  const expr = createExpression(deps.factory, kind);
  deps.modeling.updateModdleProperties(deps.element, logic, { body: expr });
}

function setResultVariableProps(bo: any, props: Record<string, any>, deps: EditorDeps): void {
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

function renderBkmBody(body: HTMLElement, bo: any, deps: EditorDeps, rerender: () => void): void {
  const editable = deps.mode === 'edit' && !!deps.modeling;
  const logic = bo.get('encapsulatedLogic');
  if (!logic) {
    body.append(el('div', 'dmn-editor-empty', deps.t('Empty (no expression) — switch back to Literal expression via pad to edit')));
    return;
  }
  const host = el('div', 'dmn-boxed-expression-container viewer-container');
  body.append(host);

  // ① header：BKM 名（21px 就地编辑）+ 形态标签
  const header = el('div', 'dmn-boxed-expression-section element-properties');
  const name = bo.name ?? '';
  const nameEl = el('div', `element-name${editable ? ' editable' : ''}`, name);
  if (editable) {
    nameEl.addEventListener('click', () => startNameEdit(header, '.element-name', bo, name, deps, rerender));
  }
  header.append(nameEl);
  const currentBodyType = logic.get('body')?.$type ?? '';
  const kindTag = el('button', 'dmn-kind-tag', deps.t(kindLabel(currentBodyType)));
  kindTag.setAttribute('type', 'button');
  if (editable) {
    kindTag.addEventListener('click', () =>
      openKindMenu(kindTag, currentBodyType, (kind) => {
        if (kind === currentBodyType) return;
        setBkmBody(bo, kind, deps);
        rerender();
      }, deps.t)
    );
  } else {
    kindTag.setAttribute('disabled', '');
  }
  header.append(kindTag);
  host.append(header);

  // ② function-definition 网格：F | 参数区 / body 表达式
  const fn = el('div', 'dmn-boxed-expression-section function-definition');
  fn.append(el('div', 'function-definition-kind', 'F'));

  const paramsCell = el('div', 'function-definition-parameters');
  const formalParameters: any[] = logic.get('formalParameter') ?? [];
  formalParameters.forEach((p) => {
    const chip = el('span', 'parameter-chip');
    const nameSpan = el('span', 'parameter-chip-name', p.name || deps.t('param'));
    nameSpan.title = deps.t('Parameter name (click to edit)');
    if (editable) {
      nameSpan.addEventListener('click', () => {
        const input = document.createElement('input');
        input.className = 'parameter-chip-input';
        input.value = p.name ?? '';
        nameSpan.textContent = '';
        nameSpan.append(input);
        input.focus();
        input.select();
        let finished = false;
        const done = (save: boolean) => {
          if (finished) return;
          finished = true;
          if (save && input.value !== (p.name ?? '')) {
            deps.modeling!.updateModdleProperties(deps.element, p, { name: input.value });
          }
          rerender();
        };
        input.addEventListener('blur', () => done(true));
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); done(true); }
          if (e.key === 'Escape') { e.preventDefault(); done(false); }
        });
      });
    }
    chip.append(nameSpan);

    const typeSpan = el('span', 'parameter-chip-type', p.typeRef || deps.t('unspecified'));
    typeSpan.title = deps.t('Parameter type (click to select)');
    if (editable) {
      typeSpan.addEventListener('click', () => {
        if (typeSpan.querySelector('select')) return;
        const sel = buildTypeSelect(p.typeRef, (v) => {
          deps.modeling!.updateModdleProperties(deps.element, p, { typeRef: v || undefined });
          rerender();
        });
        sel.classList.add('parameter-chip-select');
        sel.addEventListener('click', (e) => e.stopPropagation());
        sel.addEventListener('blur', () => rerender());
        typeSpan.textContent = '';
        typeSpan.append(sel);
        sel.focus();
      });
    }
    chip.append(typeSpan);

    if (editable) {
      const del = el('button', 'parameter-chip-remove', '\u2715');
      del.setAttribute('type', 'button');
      del.title = deps.t('Delete parameter');
      del.addEventListener('click', () => {
        deps.modeling!.listRemove(deps.element, logic, 'formalParameter', p);
        rerender();
      });
      chip.append(del);
    }
    paramsCell.append(chip);
  });
  if (editable) {
    const addParam = el('button', 'parameter-add tjs-plus', '+');
    addParam.setAttribute('type', 'button');
    addParam.title = deps.t('Add parameter');
    addParam.addEventListener('click', () => {
      deps.modeling!.listAdd(
        deps.element,
        logic,
        'formalParameter',
        deps.factory.create<any>({ $type: 'dmn:InformationItem', name: '' })
      );
      rerender();
    });
    paramsCell.append(addParam);
  }
  fn.append(paramsCell);

  const bodyCell = el('div', 'function-definition-body');
  const bodyExpr = logic.get('body');
  if (bodyExpr?.$type === 'dmn:LiteralExpression') {
    const ta = document.createElement('textarea');
    ta.className = 'textarea';
    ta.value = bodyExpr.text ?? '';
    ta.placeholder = deps.t('Enter FEEL expression');
    ta.disabled = !editable;
    ta.addEventListener('change', () => {
      if (!editable) return;
      deps.modeling!.updateModdleProperties(deps.element, bodyExpr, { text: ta.value });
    });
    bodyCell.append(ta);
  } else if (bodyExpr) {
    bodyCell.append(el('div', 'dmn-editor-empty', deps.t('{type} not supported yet (boxed placeholder this iteration)', { type: bodyExpr.$type })));
  } else {
    bodyCell.append(el('div', 'dmn-editor-empty', deps.t('No body expression')));
  }
  fn.append(bodyCell);
  host.append(fn);

  // ③ footer：Result（修正为 dmn:BusinessKnowledgeModel.variable，不再错写 encapsulatedLogic）
  const resultVar = bo.get('variable');
  const footer = el('div', 'dmn-boxed-expression-section element-variable');
  footer.append(el('h2', '', deps.t('Result')));

  const nameWrap = el('div', '');
  nameWrap.append(el('span', 'element-variable-name-label', deps.t('Variable name')));
  const nameInput = makeTextInput(
    resultVar?.name,
    (v) => {
      setResultVariableProps(bo, { name: v }, deps);
      rerender();
    },
    deps.t('Result name')
  );
  nameInput.disabled = !editable;
  nameWrap.append(nameInput);

  const typeWrap = el('div', '');
  typeWrap.append(el('span', 'element-variable-type-label', deps.t('Variable type')));
  const typeSel = buildTypeSelect(resultVar?.typeRef, (v) => {
    setResultVariableProps(bo, { typeRef: v || undefined }, deps);
    rerender();
  });
  typeSel.disabled = !editable;
  typeWrap.append(typeSel);

  footer.append(nameWrap, typeWrap);
  host.append(footer);
}
