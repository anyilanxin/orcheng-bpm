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
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License
 * for more details (a copy is included in the licenses/ directory that
 * accompanied this code).
 *
 * You should have received a copy of the GNU General Public License version
 * 2 along with this work; if not, write to the Free Software Foundation,
 * Inc., 51 Franklin St, Fifth Floor, Boston, MA 02110-1301 USA.
 */
/**
 * 语义同步器 · 挂接域（DmnUpdater 协作件）：shape/connection 的
 * created/reverted/removed 挂摘语义树（drgElement/artifact/需求连线宿主集合），
 * 同步维护 bo.$parent 指针，确保改 ID 时 semanticRoot() 可回溯全树重写 href。
 * 重接（rewire）仅重挂语义归属与引用字段，保留原 connection.di 防 ID 漂移。
 */
import type { DmnFactory } from '../../factory/DmnFactory';
import type { DmnDocumentState } from '../../xml/DocumentState';
import {
  requirementRefProperty,
  requirementSpecOf
} from '../../meta/RequirementSpec';
import { removeFrom, DmnDiSync } from './DiSync';

export class DmnAdoption {
  constructor(
    private readonly factory: DmnFactory,
    private readonly state: DmnDocumentState,
    private readonly diSync: DmnDiSync
  ) {}

  adoptShape(shape: any): void {
    const bo = shape.businessObject;
    if (!bo) {
      return;
    }
    if (bo.$type === 'dmn:TextAnnotation') {
      (this.state.definitions.artifact ??= []).push(bo);
      bo.$parent = this.state.definitions;
    } else if (bo.$type !== 'dmn:Definitions') {
      (this.state.definitions.drgElement ??= []).push(bo);
      bo.$parent = this.state.definitions;
    }
    this.diSync.ensureShapeDi(shape);
  }

  orphanShape(shape: any): void {
    const bo = shape.businessObject;
    if (!bo) {
      return;
    }
    this.diSync.detachDi(shape);
    removeFrom(this.state.definitions.drgElement, bo);
    removeFrom(this.state.definitions.artifact, bo);
  }

  wireConnection(context: any): void {
    const { connection, source, target } = context;
    if (!this.attachSemantic(connection, source, target)) {
      return;
    }
    this.diSync.ensureEdgeDi(connection);
  }

  unwireConnection(connection: any): void {
    if (!this.detachSemantic(connection)) {
      return;
    }
    // 边 DI 随摘除（redo 经 wireConnection 的 ensureEdgeDi 重建）
    this.diSync.detachDi(connection);
  }

  /**
   * 重接后的语义重挂（execute 与 revert 通用）：diagram-js ReconnectConnectionHandler
   * 的 context 载荷为 newSource/newTarget/oldSource/oldTarget（非 source/target），
   * 相位事件触发时 connection.source/target 已更新为当前生效端点。
   * 仅重挂语义归属与引用字段，保留原 connection.di（waypoint 由 elements.changed 原位更新，
   * 避免 Undo 后 DMNEdge ID 漂移与 diagramElements 顺序变化）。
   */
  rewire(event: any): void {
    const connection = event.context.connection;
    if (!this.detachSemantic(connection)) {
      return;
    }
    if (!this.attachSemantic(connection, connection.source, connection.target)) {
      return;
    }
    this.diSync.ensureEdgeDi(connection);
  }

  /**
   * 删除撤销后的连线回挂：bo 的引用字段未被摘除（unwire 只摘宿主集合与 DI），
   * 按现行端点回推宿主集合/artifact 并重建边 DI
   */
  rewireConnection(connection: any): void {
    const bo = connection.businessObject;
    if (!bo) {
      return;
    }
    const spec = requirementSpecOf(bo.$type);
    if (spec) {
      const host = connection.target?.businessObject;
      if (host) {
        const list = host.get(spec.hostProperty) ?? [];
        if (!list.includes(bo)) {
          list.push(bo);
        }
        host.set(spec.hostProperty, list);
        bo.$parent = host;
      }
    } else if (bo.$type === 'dmn:Association') {
      (this.state.definitions.artifact ??= []).push(bo);
      bo.$parent = this.state.definitions;
    }
    this.diSync.ensureEdgeDi(connection);
  }

  /** 纯语义挂载（不碰 DI）：挂入目标宿主集合并更新引用与 $parent */
  private attachSemantic(connection: any, source: any, target: any): boolean {
    const bo = connection.businessObject;
    if (!bo || !source?.businessObject || !target?.businessObject) {
      return false;
    }
    const spec = requirementSpecOf(bo.$type);
    if (spec) {
      const host = target.businessObject;
      const list = host.get(spec.hostProperty) ?? [];
      if (!list.includes(bo)) {
        list.push(bo);
      }
      host.set(spec.hostProperty, list);
      bo.$parent = host;

      const refProp = requirementRefProperty(bo.$type, source.businessObject.$type);
      if (!refProp) {
        throw new Error(`非法需求连线端点：${source.businessObject.$type} → ${bo.$type} → ${host.$type}`);
      }
      for (const prop of spec.refProperties) {
        if (prop !== refProp) {
          bo.set(prop, undefined);
        }
      }
      bo.set(refProp, this.factory.createReference(source.businessObject));
    } else if (bo.$type === 'dmn:Association') {
      bo.set('sourceRef', this.factory.createReference(source.businessObject));
      bo.set('targetRef', this.factory.createReference(target.businessObject));
      (this.state.definitions.artifact ??= []).push(bo);
      bo.$parent = this.state.definitions;
    }
    return true;
  }

  /** 纯语义摘除（不碰 DI）：从宿主集合/artifact 移除 */
  private detachSemantic(connection: any): boolean {
    const bo = connection.businessObject;
    if (!bo) {
      return false;
    }
    const spec = requirementSpecOf(bo.$type);
    if (spec) {
      for (const host of this.state.definitions.drgElement ?? []) {
        removeFrom(host.get(spec.hostProperty), bo);
      }
    } else if (bo.$type === 'dmn:Association') {
      removeFrom(this.state.definitions.artifact, bo);
    }
    return true;
  }
}
