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
 * version 2 for more details (a copy is included in the licenses/ directory that
 * accompanied this code).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 展开态子流程默认开始事件行为：
 * - 创建（shape.create）或替换（bpmnReplace）为展开态 bpmn:SubProcess（含事件子流程占位
 *   None StartEvent）或 bpmn:Transaction（恒展开）且容器为空时，自动在容器内左侧居中
 *   创建一个 bpmn:StartEvent；
 * - 明确排除 bpmn:AdHocSubProcess（BPMN 2.0.2 §10.3.2 禁止 StartEvent/EndEvent）与折叠态；
 * - 挂 postExecute 与父命令同属一个 CommandStack action 帧：1 次 Undo 原子撤销，
 *   1 次 Redo 原子恢复（postExecute 不在 redo 重放，嵌套 createShape 自身重放）。
 */
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor';
import type Modeling from 'diagram-js/lib/features/modeling/Modeling';
import { SIZES } from '../meta/ElementTypes';
import type { OrientationService } from '../meta/Orientation';

export class SubProcessStartEventBehavior extends CommandInterceptor {
  static $inject = ['eventBus', 'modeling', 'orientationService'];

  constructor(
    eventBus: any,
    private readonly modeling: Modeling,
    private readonly orientationService: OrientationService
  ) {
    super(eventBus);

    this.postExecute(['shape.create', 'bpmnReplace'], (event: any) => {
      const shape = event.context.shape ?? event.context.element;
      this.ensureStartEvent(shape);
    });
  }

  private ensureStartEvent(shape: any): void {
    const bo = shape?.businessObject;
    const type = bo?.$type;
    if (type !== 'bpmn:SubProcess' && type !== 'bpmn:Transaction') {
      return;
    }
    if (shape.isExpanded === false) {
      return;
    }
    const hasChildShape = (shape.children ?? []).some(
      (child: any) => !child.labelTarget && !child.waypoints
    );
    if (hasChildShape || (bo.flowElements?.length ?? 0) > 0) {
      return;
    }
    const horizontal = this.orientationService.isHorizontal();
    const position = horizontal
      ? { x: shape.x + 40 + SIZES.EVENT / 2, y: shape.y + shape.height / 2 }
      : { x: shape.x + shape.width / 2, y: shape.y + 40 + SIZES.EVENT / 2 };
    this.modeling.createShape({ type: 'bpmn:StartEvent' } as any, position, shape);
  }
}
