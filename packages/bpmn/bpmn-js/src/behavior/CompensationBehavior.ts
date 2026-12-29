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
 * 补偿边界事件与补偿处理器关联行为（BPMN 2.0.2 §10.4.5）：
 * - 创建/重连「补偿边界事件 → 活动」的 bpmn:Association 时：
 *   自动设置 associationDirection="One" 与目标活动 isForCompensation=true；
 * - 断开/删除或重连离开该补偿关联时：
 *   若目标活动再无其他入向补偿 Association，自动清除 isForCompensation（回落默认 false）；
 * - bpmnReplace 替换进出补偿边界事件形态时：
 *   morph 为补偿边界事件 → 移除既有出向 SequenceFlow；
 *   morph 离开补偿边界事件 → 移除既有出向补偿 Association（由删除钩子联动复位目标活动）。
 * 全部嵌套命令挂 CommandInterceptor 的 preExecute / postExecute，
 * 与父命令同处一个 CommandStack action 帧，单步 Undo/Redo 原子对称。
 */
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor';
import type { BpmnModeling } from '../command/BpmnModeling';
import { isActivityFamily } from '../meta/ElementTypes';
import { is, isCompensationBoundaryEvent } from '../util/ModelUtil';

function isCompensationAssociation(connection: any, source = connection?.source, target = connection?.target): boolean {
  return is(connection, 'bpmn:Association')
    && isCompensationBoundaryEvent(source)
    && isActivityFamily(target?.businessObject?.$type);
}

function isSequenceFlow(connection: any): boolean {
  return connection?.businessObject?.$type === 'bpmn:SequenceFlow';
}

export class CompensationBehavior extends CommandInterceptor {
  static $inject = ['eventBus', 'modeling'];

  constructor(
    eventBus: any,
    private readonly modeling: BpmnModeling
  ) {
    super(eventBus);

    this.postExecute('connection.create', (event: any) => {
      const { connection, source, target } = event.context;
      if (isCompensationAssociation(connection, source, target)) {
        this.markCompensationAssociation(connection, target);
      }
    });

    this.preExecute('connection.reconnect', (event: any) => {
      const { connection } = event.context;
      event.context.__oldCompTarget = isCompensationAssociation(connection) ? connection.target : null;
    });

    this.postExecute('connection.reconnect', (event: any) => {
      const { connection, __oldCompTarget: oldTarget } = event.context;
      const nowComp = isCompensationAssociation(connection);
      if (oldTarget && (!nowComp || oldTarget !== connection.target)) {
        this.resetCompensationFlagIfUnused(oldTarget, connection);
      }
      if (nowComp) {
        this.markCompensationAssociation(connection, connection.target);
      } else if (oldTarget && is(connection, 'bpmn:Association') && connection.businessObject?.associationDirection === 'One') {
        this.modeling.updateModdleProperties(connection, connection.businessObject, {
          associationDirection: undefined
        });
      }
    });

    this.preExecute('connection.delete', (event: any) => {
      const { connection } = event.context;
      event.context.__compDeleteTarget = isCompensationAssociation(connection) ? connection.target : null;
    });

    this.postExecute('connection.delete', (event: any) => {
      const { connection, __compDeleteTarget: target } = event.context;
      if (target) {
        this.resetCompensationFlagIfUnused(target, connection);
      }
    });

    this.preExecute('bpmnReplace', (event: any) => {
      const { element, target } = event.context;
      const toCompensationBoundary = target.type === 'bpmn:BoundaryEvent' && target.eventSymbol === 'compensation';
      const fromCompensationBoundary = isCompensationBoundaryEvent(element);

      if (toCompensationBoundary && !fromCompensationBoundary) {
        const outgoingFlows = (element.outgoing ?? []).filter(isSequenceFlow);
        if (outgoingFlows.length > 0) {
          this.modeling.removeElements(outgoingFlows);
        }
        return;
      }

      if (fromCompensationBoundary && !toCompensationBoundary) {
        const compAssociations = (element.outgoing ?? []).filter((conn: any) => isCompensationAssociation(conn));
        if (compAssociations.length > 0) {
          this.modeling.removeElements(compAssociations);
        }
      }
    });
  }

  private markCompensationAssociation(connection: any, target: any): void {
    const connBo = connection.businessObject;
    if (connBo.associationDirection !== 'One') {
      this.modeling.updateModdleProperties(connection, connBo, {
        associationDirection: 'One'
      });
    }
    if (target.businessObject?.isForCompensation !== true) {
      this.modeling.updateProperties(target, {
        isForCompensation: true
      });
    }
  }

  private resetCompensationFlagIfUnused(target: any, excludeConnection?: any): void {
    if (!target?.parent || target.businessObject?.isForCompensation !== true) {
      return;
    }
    const stillUsed = (target.incoming ?? []).some(
      (conn: any) => conn !== excludeConnection && isCompensationAssociation(conn)
    );
    if (!stillUsed) {
      this.modeling.updateProperties(target, {
        isForCompensation: undefined
      });
    }
  }
}
