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
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 池/泳道空⇄非空状态切换原子命令（自 BpmnReplaceMenuProvider 下沉，
 * 避免 Provider 越权直改 definitions.rootElements 且保证单步可 Undo/Redo）。
 */
import type CommandHandler from 'diagram-js/lib/command/CommandHandler';
import { applyRect } from '@orcheng/kernel-shared';
import { SIZES } from '../meta/ElementTypes';
import type { BpmnFactory } from '../factory/BpmnFactory';
import type { BpmnDocumentState } from '../xml/DocumentState';
import type { OrientationService } from '../meta/Orientation';
import type { BpmnI18n } from '../i18n/BpmnI18n';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectOf(el: any): Rect {
  return { x: el.x, y: el.y, width: el.width, height: el.height };
}

function emptyPoolRect(pool: any, horizontal: boolean): Rect {
  return horizontal
    ? { x: pool.x, y: pool.y, width: SIZES.POOL_EMPTY_SPAN, height: SIZES.POOL_EMPTY_BAND }
    : { x: pool.x, y: pool.y, width: SIZES.POOL_EMPTY_BAND, height: SIZES.POOL_EMPTY_SPAN };
}

function defaultPoolRect(pool: any, horizontal: boolean): Rect {
  return horizontal
    ? { x: pool.x, y: pool.y, width: SIZES.POOL_W, height: SIZES.POOL_H }
    : { x: pool.x, y: pool.y, width: SIZES.POOL_H, height: SIZES.POOL_W };
}

function collectContents(pool: any): any[] {
  const out: any[] = [];
  const walk = (parent: any): void => {
    for (const child of parent.children ?? []) {
      if (child.labelTarget || child.waypoints) {
        continue;
      }
      if (child.businessObject?.$type === 'bpmn:Lane') {
        walk(child);
        continue;
      }
      out.push(child);
    }
  };
  walk(pool);
  return out;
}

/** 空泳道 → 非空泳道：复用既有空流程或新建 Process，挂 processRef 并恢复默认池形 */
export class SetPoolFilledHandler implements CommandHandler {
  static $inject = ['bpmnDocumentState', 'bpmnFactory', 'orientationService', 'bpmnI18n'];

  constructor(
    private readonly documentState: BpmnDocumentState,
    private readonly bpmnFactory: BpmnFactory,
    private readonly orientationService: OrientationService,
    private readonly i18n: BpmnI18n
  ) {}

  execute(context: any): any[] {
    const participant = context.participant;
    const pBo = participant.businessObject;
    const definitions = this.documentState.definitions;

    if (!context.initialized) {
      const isEmptyProcess = (r: any): boolean =>
        r.$type === 'bpmn:Process' &&
        !(r.flowElements ?? []).length &&
        !(r.laneSets ?? []).some((ls: any) => (ls.lanes ?? []).length);
      const existing = (definitions.rootElements ?? []).find(isEmptyProcess);
      context.createdProcess = existing
        ? null
        : this.bpmnFactory.createProcess({
          name: this.i18n.t('Process {n}', { n: String(this.documentState.processes().length + 1) })
        });
      context.targetProcess = existing ?? context.createdProcess;
      context.oldProcessRef = pBo.processRef ?? null;
      context.oldRect = rectOf(participant);
      context.newRect = defaultPoolRect(participant, this.orientationService.isHorizontal());
      context.initialized = true;
    }

    if (context.createdProcess) {
      if (!definitions.rootElements.includes(context.createdProcess)) {
        definitions.rootElements.push(context.createdProcess);
      }
      context.createdProcess.$parent = definitions;
      if (context.reverted) {
        this.bpmnFactory.reclaim(context.createdProcess);
        context.reverted = false;
      }
    }
    pBo.processRef = context.targetProcess;
    applyRect(participant, context.newRect);
    return [participant];
  }

  revert(context: any): any[] {
    const participant = context.participant;
    const pBo = participant.businessObject;
    const definitions = this.documentState.definitions;

    pBo.processRef = context.oldProcessRef;
    if (context.createdProcess) {
      const idx = definitions.rootElements.indexOf(context.createdProcess);
      if (idx >= 0) {
        definitions.rootElements.splice(idx, 1);
      }
      this.bpmnFactory.destroy(context.createdProcess);
      context.reverted = true;
    }
    applyRect(participant, context.oldRect);
    return [participant];
  }
}

/** 非空泳道 → 空泳道：同帧级联删除内容与泳道，清 processRef 并收缩为空池形 */
export class EmptyPoolHandler implements CommandHandler {
  static $inject = ['injector', 'orientationService'];

  constructor(
    private readonly injector: any,
    private readonly orientationService: OrientationService
  ) {}

  preExecute(context: any): void {
    const participant = context.participant;
    const modeling = this.injector.get('modeling');
    const contents = collectContents(participant);
    if (contents.length) {
      modeling.removeElements(contents);
    }
    const lanes = (participant.children ?? []).filter((c: any) => c.businessObject?.$type === 'bpmn:Lane');
    for (const lane of lanes) {
      modeling.removeLane(lane);
    }
  }

  execute(context: any): any[] {
    const participant = context.participant;
    const pBo = participant.businessObject;
    if (!context.initialized) {
      context.oldProcessRef = pBo.processRef ?? null;
      context.oldRect = rectOf(participant);
      context.newRect = emptyPoolRect(participant, this.orientationService.isHorizontal());
      context.initialized = true;
    }
    pBo.processRef = null;
    applyRect(participant, context.newRect);
    return [participant];
  }

  revert(context: any): any[] {
    const participant = context.participant;
    participant.businessObject.processRef = context.oldProcessRef;
    applyRect(participant, context.oldRect);
    return [participant];
  }
}
