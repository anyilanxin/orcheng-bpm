/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2 only, as
 * published by the Free Software Foundation.  The copyright holder designates
 * this particular file as subject to the "Classpath" exception as provided
 * in the LICENSE file that licenses/ directories that accompany this code.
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
 * 表达式形态工厂注册表（全库单一事实源）：
 * 统一声明 DMN 六类表达式（决策表/字面/boxed 四族）的元信息与创建工厂，
 * 以及与 Orcheng DMN 引擎对齐的表达式语言清单，消除多处 switch/硬编码漂移。
 */
import type { DmnFactory } from '../factory/DmnFactory';

export type ExpressionKind =
  | 'dmn:DecisionTable'
  | 'dmn:LiteralExpression'
  | 'dmn:Context'
  | 'dmn:List'
  | 'dmn:Invocation'
  | 'dmn:Relation';

export interface ExpressionKindMeta {
  kind: ExpressionKind;
  label: string;
  family: 'table' | 'literal' | 'boxed';
  create(factory: DmnFactory): any;
}

/** 与 Orcheng DMN 引擎对齐的表达式语言清单 */
export const ENGINE_EXPRESSION_LANGUAGES: readonly string[] = [
  'feel',
  'javascript',
  'python',
  'qlexpress'
];

export const EXPRESSION_KINDS: readonly ExpressionKindMeta[] = [
  {
    kind: 'dmn:DecisionTable',
    label: 'Decision table',
    family: 'table',
    create: (factory) => factory.create<any>({ $type: 'dmn:DecisionTable', hitPolicy: 'UNIQUE' })
  },
  {
    kind: 'dmn:LiteralExpression',
    label: 'Literal expression',
    family: 'literal',
    create: (factory) => factory.create<any>({ $type: 'dmn:LiteralExpression', text: '' })
  },
  {
    kind: 'dmn:Context',
    label: 'Context',
    family: 'boxed',
    create: (factory) => factory.create<any>({ $type: 'dmn:Context', contextEntry: [] })
  },
  {
    kind: 'dmn:List',
    label: 'List',
    family: 'boxed',
    create: (factory) => factory.create<any>({ $type: 'dmn:List', elements: [] })
  },
  {
    kind: 'dmn:Invocation',
    label: 'Invocation',
    family: 'boxed',
    create: (factory) => factory.create<any>({ $type: 'dmn:Invocation', binding: [] })
  },
  {
    kind: 'dmn:Relation',
    label: 'Relation',
    family: 'boxed',
    create: (factory) => factory.create<any>({ $type: 'dmn:Relation', column: [], row: [] })
  }
];

const META_BY_KIND = new Map<string, ExpressionKindMeta>(
  EXPRESSION_KINDS.map((meta) => [meta.kind, meta])
);

export function expressionMetaOf(kind: string): ExpressionKindMeta | null {
  return META_BY_KIND.get(kind) ?? null;
}

export function expressionLabelOf(kind: string): string {
  return META_BY_KIND.get(kind)?.label ?? kind;
}

export function createExpression(factory: DmnFactory, kind: ExpressionKind): any {
  const meta = META_BY_KIND.get(kind);
  if (!meta) {
    throw new Error(`未知表达式形态：${kind}`);
  }
  return meta.create(factory);
}

/** 确保 Decision/BKM 业务对象具备 variable (dmn:InformationItem) */
export function ensureVariable(factory: DmnFactory, bo: any): any {
  const existing = bo.get?.('variable') ?? bo.variable;
  if (existing) {
    return existing;
  }
  const variable = factory.create<any>({
    $type: 'dmn:InformationItem',
    name: bo.name || bo.id
  });
  variable.$parent = bo;
  return variable;
}
