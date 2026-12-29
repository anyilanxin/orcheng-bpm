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
 * 外部标签元素生命周期：事件/网关/数据/分组（注册表 labelMode='external'）
 * 与连线的标签以独立画布元素存在（diagram-js 标签原语：labelTarget 双向
 * refs、LabelSupport 随宿主移动/删除）——可单独选中、拖动、直编。
 *
 * 创建/更新随宿主命令（shape.create / connection.create / label.update 的
 * postExecute 挂钩，与宿主同栈可整体撤销）；几何默认值唯一来源
 * LabelGeometry.absoluteLabelBox，用户拖动后的位置经 BpmnUpdater 回写宿主
 * di.label.bounds 持久化。形内标签（任务族/池/泳道/注记）不经此行为，
 * 仍由宿主 gfx 渲染。
 */
import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor';
import type EventBus from 'diagram-js/lib/core/EventBus';
import type ElementFactory from 'diagram-js/lib/core/ElementFactory';
import type TextUtil from 'diagram-js/lib/util/Text';
import { externalLabelAttrs, needsExternalLabel } from '../label/ExternalLabels';
import { absoluteLabelBox, clampToMin, connectionLabelBox, measureExternal } from '../label/LabelGeometry';
import type { BpmnElementTypes } from '../meta/ElementTypes';

export class ExternalLabelBehavior extends CommandInterceptor {
  static $inject = ['eventBus', 'elementFactory', 'modeling', 'textRenderer', 'bpmnElementTypes'];

  constructor(
    private readonly eventBus: EventBus,
    private readonly elementFactory: ElementFactory,
    private readonly modeling: any,
    private readonly textUtil: TextUtil,
    private readonly elementTypes: BpmnElementTypes
  ) {
    super(eventBus);

    this.postExecute(['shape.create', 'connection.create'], (event: any) => {
      const element = event.context.shape ?? event.context.connection;
      if (needsExternalLabel(element, this.elementTypes)) {
        this.ensureLabel(element);
      }
    });

    // 文本变更：显/隐标签并按文字量收敛宽高（形内标签宿主已随命令脏标记重绘）。
    // 属性面板修改 name 走 properties.update 而非 label.update（见 NameProps.js），
    // 两路命令须保持同一套外部标签同步语义。
    // 分相契约（diagram-js CommandStack）：
    // - postExecute 仅在首次执行触发（redo 不再触发），只用于缺失标签时派生
    //   modeling.createLabel 嵌套命令（redo 会自动重放栈内嵌套命令）；
    // - executed / reverted 在执行、撤销、重做三态都会触发，用于对称收敛既有
    //   标签的显/隐与尺寸（原子相内不派生命令，仅改属性 + 发 element.changed）。
    const syncIfNameChanged = (event: any, checkProps: boolean): void => {
      const { element, properties } = event.context;
      if (checkProps && (!properties || !('name' in properties))) {
        return;
      }
      const host = element?.labelTarget ?? element;
      if (needsExternalLabel(host, this.elementTypes) && host.labels?.[0]) {
        this.syncLabel(host, host.labels[0]);
      }
    };

    this.postExecute('label.update', (event: any) => {
      const host = event.context.element?.labelTarget ?? event.context.element;
      if (needsExternalLabel(host, this.elementTypes) && !host.labels?.[0]) {
        this.ensureLabel(host);
      }
    });
    this.postExecute('properties.update', (event: any) => {
      const { element, properties } = event.context;
      if (!properties || !('name' in properties)) {
        return;
      }
      const host = element?.labelTarget ?? element;
      if (needsExternalLabel(host, this.elementTypes) && !host.labels?.[0]) {
        this.ensureLabel(host);
      }
    });

    this.executed('label.update', (event: any) => syncIfNameChanged(event, false));
    this.executed('properties.update', (event: any) => syncIfNameChanged(event, true));
    this.reverted('label.update', (event: any) => syncIfNameChanged(event, false));
    this.reverted('properties.update', (event: any) => syncIfNameChanged(event, true));

    // 程序化移动单元素宿主时标签随动：LabelSupport 只把标签纳入拖拽
    // （elements.move）闭包，MoveHelper.moveClosure 对闭包内宿主与标签均传
    // hints.recurse=false（MoveShapeHandler.moveChildren 移动子流程同理）——
    // 跳过 recurse===false 与零位移，避免 UI 拖拽/容器整体移动把标签双倍位移
    this.postExecute('shape.move', (event: any) => {
      const { shape, delta, hints } = event.context;
      if (!delta || (delta.x === 0 && delta.y === 0) || hints?.recurse === false) {
        return;
      }
      for (const label of shape.labels ?? []) {
        this.modeling.moveShape(label, { x: delta.x, y: delta.y });
      }
    });

    // 连线几何变更（重排/弯点编辑/端点重连/整体移动）后标签重居中：连线
    // 标签的默认布局=走线中点是随重排保持的不变量（用户定规：随元素移动
    // 保持相对位置）；嵌套 moveShape 同栈可整体撤销。多选含标签整体移动时
    // 重居中目标与 delta 随动结果一致（dx=dy=0），不扰动用户拖拽
    this.postExecute(
      ['connection.layout', 'connection.updateWaypoints', 'connection.reconnect', 'connection.move'],
      (event: any) => {
        const connection = event.context.connection;
        for (const label of connection?.labels ?? []) {
          this.recenterLabel(connection, label);
        }
      }
    );
  }

  private recenterLabel(connection: any, label: any): void {
    const box = connectionLabelBox(this.textUtil, label.businessObject?.name || ' ', connection.waypoints);
    if (!box) {
      return;
    }
    const dx = box.x + box.width / 2 - (label.x + label.width / 2);
    const dy = box.y + box.height / 2 - (label.y + label.height / 2);
    if (dx === 0 && dy === 0) {
      return;
    }
    this.modeling.moveShape(label, { x: dx, y: dy });
  }

  private ensureLabel(host: any): void {
    const label = host.labels?.[0];
    if (!label) {
      const text: string | undefined = host.businessObject?.name;
      const box = absoluteLabelBox(this.textUtil, host, text);
      const created = this.elementFactory.create('label', {
        ...externalLabelAttrs(host),
        ...box
      });
      this.modeling.createLabel(
        host,
        { x: box.x + box.width / 2, y: box.y + box.height / 2 },
        created,
        host.parent
      );
      return;
    }
    this.syncLabel(host, label);
  }

  private syncLabel(host: any, label: any): void {
    const text: string | undefined = host.businessObject?.name;
    const wasHidden = label.hidden;
    label.hidden = !text;
    if (text) {
      // 按文字量收敛宽高（measureExternal/clampToMin 与标签几何派生同源），
      // 保持当前中心（拖动后的位置不被文本编辑重置）
      const size = clampToMin(measureExternal(this.textUtil, text));
      const cx = label.x + label.width / 2;
      const cy = label.y + label.height / 2;
      label.width = size.width;
      label.height = size.height;
      label.x = cx - label.width / 2;
      label.y = cy - label.height / 2;
    }
    if (wasHidden !== label.hidden || text) {
      this.eventBus.fire('element.changed', { element: label });
    }
  }
}
