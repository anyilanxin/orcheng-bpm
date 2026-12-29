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
 * 需求连线规格表（表驱动策略模式，全库单一事实源）：
 * 统一声明 DMN 1.3 三类需求连线的宿主集合属性、互斥引用属性集与合法端点对，
 * 由 DmnFactory、DmnAdoption、DiagramBuilder、DmnRules 四处共同消费，消除重复与漂移。
 *
 * DMN 1.3 权威需求矩阵（tAuthorityRequirement）：
 * - 授权向：KnowledgeSource → Decision / BusinessKnowledgeModel / KnowledgeSource（写 requiredAuthority）
 * - 分析派生向：Decision → KnowledgeSource（写 requiredDecision）、InputData → KnowledgeSource（写 requiredInput）
 * （DecisionService 无权威需求源端语义，不列入。）
 */

export interface RequirementPair {
  readonly source: string;
  readonly target: string;
  readonly refProperty: string;
}

export interface RequirementSpec {
  readonly type: string;
  readonly hostProperty: string;
  readonly refProperties: readonly string[];
  readonly pairs: readonly RequirementPair[];
}

export const REQUIREMENT_SPECS: readonly RequirementSpec[] = [
  {
    type: 'dmn:InformationRequirement',
    hostProperty: 'informationRequirement',
    refProperties: ['requiredInput', 'requiredDecision'],
    pairs: [
      { source: 'dmn:InputData', target: 'dmn:Decision', refProperty: 'requiredInput' },
      { source: 'dmn:Decision', target: 'dmn:Decision', refProperty: 'requiredDecision' },
      { source: 'dmn:DecisionService', target: 'dmn:Decision', refProperty: 'requiredDecision' }
    ]
  },
  {
    type: 'dmn:KnowledgeRequirement',
    hostProperty: 'knowledgeRequirement',
    refProperties: ['requiredKnowledge'],
    pairs: [
      { source: 'dmn:BusinessKnowledgeModel', target: 'dmn:Decision', refProperty: 'requiredKnowledge' },
      { source: 'dmn:BusinessKnowledgeModel', target: 'dmn:BusinessKnowledgeModel', refProperty: 'requiredKnowledge' },
      { source: 'dmn:BusinessKnowledgeModel', target: 'dmn:DecisionService', refProperty: 'requiredKnowledge' }
    ]
  },
  {
    type: 'dmn:AuthorityRequirement',
    hostProperty: 'authorityRequirement',
    refProperties: ['requiredAuthority', 'requiredDecision', 'requiredInput'],
    pairs: [
      { source: 'dmn:KnowledgeSource', target: 'dmn:Decision', refProperty: 'requiredAuthority' },
      { source: 'dmn:KnowledgeSource', target: 'dmn:BusinessKnowledgeModel', refProperty: 'requiredAuthority' },
      { source: 'dmn:KnowledgeSource', target: 'dmn:KnowledgeSource', refProperty: 'requiredAuthority' },
      { source: 'dmn:Decision', target: 'dmn:KnowledgeSource', refProperty: 'requiredDecision' },
      { source: 'dmn:InputData', target: 'dmn:KnowledgeSource', refProperty: 'requiredInput' }
    ]
  }
];

const SPEC_BY_TYPE = new Map<string, RequirementSpec>(
  REQUIREMENT_SPECS.map((spec) => [spec.type, spec])
);

/** 按连线类型查询需求规格（非需求类型返回 null） */
export function requirementSpecOf(type: string | undefined | null): RequirementSpec | null {
  return type ? (SPEC_BY_TYPE.get(type) ?? null) : null;
}

/** 需求连线族判定（三类 dmn:*Requirement；关联不在此族） */
export function isRequirementType(type: string | undefined | null): boolean {
  return type != null && SPEC_BY_TYPE.has(type);
}

/** 按 (连线类型, 源端类型) 精确查找应写入的 required* 引用属性名 */
export function requirementRefProperty(type: string, sourceType: string): string | null {
  const spec = SPEC_BY_TYPE.get(type);
  if (!spec) {
    return null;
  }
  const pair = spec.pairs.find((p) => p.source === sourceType);
  return pair?.refProperty ?? null;
}

/** 按 (源端类型, 目标端类型) 解析命中的需求连线规格与引用字段 */
export function requirementPairOf(
  sourceType: string,
  targetType: string
): { type: string; hostProperty: string; refProperty: string } | null {
  for (const spec of REQUIREMENT_SPECS) {
    const pair = spec.pairs.find((p) => p.source === sourceType && p.target === targetType);
    if (pair) {
      return {
        type: spec.type,
        hostProperty: spec.hostProperty,
        refProperty: pair.refProperty
      };
    }
  }
  return null;
}

/** 从需求连线业务对象读取其源端引用（按规格声明的引用字段集合遍历） */
export function requirementSource(bo: any): any | null {
  const spec = requirementSpecOf(bo?.$type);
  if (spec) {
    for (const prop of spec.refProperties) {
      const ref = bo.get?.(prop) ?? bo[prop];
      if (ref) {
        return ref;
      }
    }
    return null;
  }
  return bo?.requiredDecision ?? bo?.requiredInput ?? bo?.requiredKnowledge ?? bo?.requiredAuthority ?? null;
}
