/*
 * Copyright (c) 2026 anyilanxin zxh (anyilanxin@aliyun.com). All rights reserved.
 * SPDX-License-Identifier: GPL-2.0-only WITH CLASSPATH-EXCEPTION-2.0
 * DO NOT ALTER OR REMOVE COPYRIGHT NOTICES OR THIS FILE HEADER.
 *
 * This code is free software; you can redistribute it and/or modify it under
 * the terms of the GNU General Public License version 2 only, as published by
 * the Free Software Foundation. The copyright holder designates this
 * particular file as subject to the "Classpath" exception as provided in the
 * LICENSE file and directories/ that accompany this code.
 *
 * This code is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License
 * version 2 for more details (a copy is included in the licenses/ directory).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation, Inc.,
 * 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 链接中间事件顺序流约束（行为侧）：
 * - morph 成链接捕获（LinkIntermediateCatchEvent）时，断开既有入向 SequenceFlow；
 * - morph 成链接抛出（LinkIntermediateThrowEvent）时，断开既有出向 SequenceFlow。
 * 规则侧（BpmnRules.validateSequenceFlow）另行拒绝新连线/重连，两侧互补；
 * 仅清理 bpmn:SequenceFlow，保留 TextAnnotation 等 Association。
 * 挂 commandStack.bpmnReplace.preExecute，与 morph 同属一个 CommandStack action 帧，
 * 一次撤销/重做对称恢复。
 */
import type EventBus from 'diagram-js/lib/core/EventBus';
import type Modeling from 'diagram-js/lib/features/modeling/Modeling';

function isSequenceFlow(connection: any): boolean {
  return connection?.businessObject?.$type === 'bpmn:SequenceFlow';
}

export class LinkCatchBehavior {
  static $inject = ['eventBus', 'modeling'];

  constructor(eventBus: EventBus, private readonly modeling: Modeling) {
    eventBus.on('commandStack.bpmnReplace.preExecute', (event: any) => {
      const { element, target } = event.context;
      const toLinkCatch = target.type === 'bpmn:IntermediateCatchEvent' && target.eventSymbol === 'link';
      const toLinkThrow = target.type === 'bpmn:IntermediateThrowEvent' && target.eventSymbol === 'link';
      if (!toLinkCatch && !toLinkThrow) {
        return;
      }
      // 走 elements.delete（与 UI 删除同命令）：语义清理/DI 摘除/标签级联
      // 全在 BpmnUpdater 的该命令钩子上；connection.delete 无语义钩子不可用
      const flows = ((toLinkCatch ? element.incoming : element.outgoing) ?? []).filter(isSequenceFlow);
      if (flows.length > 0) {
        this.modeling.removeElements(flows);
      }
    });
  }
}
