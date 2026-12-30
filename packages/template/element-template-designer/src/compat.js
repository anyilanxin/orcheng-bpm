/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */

/**
 * 模版包与内核之间的适配（设计器内部使用，宿主无需关心）。
 *
 * @orcheng/bpmn-js-element-templates 的 ChangeElementTemplateHandler /
 * ReferencedElementBehavior 沿用早期内核的服务名注入 bpmnReplace 与 moddleCopy，
 * 而现内核：元素替换收敛为 modeling.replaceElement、不单独暴露语义复制服务；
 * 其 orcheng:taskHeader 绑定落地的 orcheng:Header / orcheng:additionDynamics
 * 类型已不在内置描述符中（内核改用 DynamicAdditions/Addition）。
 * 这里按内核现有能力补齐三处，使模版包能完成注入解析并落地模版属性。
 */

/**
 * BPMN 事件定义类型（规范 XSD 元素名）→ 内核事件符号。
 * 内核 modeling.replaceElement 以 eventSymbol 表达事件定义，模版包则按早期契约传 eventDefinitionType。
 */
const EVENT_SYMBOL_BY_DEFINITION_TYPE = {
  'bpmn:MessageEventDefinition': 'message',
  'bpmn:TimerEventDefinition': 'timer',
  'bpmn:ErrorEventDefinition': 'error',
  'bpmn:EscalationEventDefinition': 'escalation',
  'bpmn:ConditionalEventDefinition': 'conditional',
  'bpmn:SignalEventDefinition': 'signal',
  'bpmn:TerminateEventDefinition': 'terminate',
  'bpmn:LinkEventDefinition': 'link',
  'bpmn:CancelEventDefinition': 'cancel',
  'bpmn:CompensateEventDefinition': 'compensation',
};

/**
 * 替换桥：模版包按早期契约注入 bpmnReplace，内核对应能力是 modeling.replaceElement。
 * 设计器只在模版声明了事件定义时经这里替换元素（如带消息定义的中间捕获事件）。
 *
 * @param {{ replaceElement: (element: object, target: object) => object }} modeling 内核建模服务
 */
function legacyReplaceFactory(modeling) {
  return {
    replaceElement(element, target) {
      const { eventDefinitionType, ...rest } = target;
      const eventSymbol = eventDefinitionType && EVENT_SYMBOL_BY_DEFINITION_TYPE[eventDefinitionType];

      return modeling.replaceElement(element, eventSymbol ? { ...rest, eventSymbol } : rest);
    },
  };
}

legacyReplaceFactory.$inject = ['modeling'];

/**
 * 语义元素属性复制器（服务名沿用模版包约定的 moddleCopy）。
 *
 * 只按 moddle 描述符逐属性搬运：引用型属性与 id 不随复制——引用须由调用方
 * 重新建立、id 须重新分配，照搬会产生悬挂引用与重号；嵌套元素经 bpmnFactory
 * 新建后递归复制，数组逐项处理，其余原值写入。
 */
class PropertyCopier {
  constructor(bpmnFactory) {
    this._bpmnFactory = bpmnFactory;
  }

  /**
   * @param {object} source 源语义元素
   * @param {object} target 目标语义元素（已由调用方创建）
   * @param {string|string[]} [propertyNames] 需复制的属性名，省略表示描述符内全部属性
   * @returns {object} 目标语义元素
   */
  copyElement(source, target, propertyNames) {
    const descriptor = source.$descriptor;
    const names = propertyNames
      ? Array.isArray(propertyNames)
        ? propertyNames
        : [propertyNames]
      : descriptor.properties.map((property) => property.name);

    for (const name of names) {
      const property = descriptor.properties.find((item) => item.name === name);

      // 未在描述符登记的属性名不复制，避免把内部字段当属性写入
      if (!property || property.isReference || property.isId) {
        continue;
      }

      const value = source.get(name);

      if (value === undefined || value === null) {
        continue;
      }

      target.set(
        name,
        Array.isArray(value)
          ? value.map((item) => this.copyValue(item, target))
          : this.copyValue(value, target),
      );
    }

    return target;
  }

  copyValue(value, parent) {
    if (value && typeof value === 'object' && '$type' in value) {
      const copy = this._bpmnFactory.create(value.$type);

      copy.$parent = parent;

      return this.copyElement(value, copy);
    }

    return value;
  }
}

PropertyCopier.$inject = ['bpmnFactory'];

/**
 * 内置 orcheng 命名空间下补登的旧版请求头类型（模版包的 orcheng:taskHeader 绑定会创建它们）。
 * moddle 注册表不接受同前缀的第二个包，故不能走 moddleExtensions，只能登记到内核已有的 orcheng 包上。
 */
const LEGACY_HEADER_TYPES = [
  {
    name: 'Header',
    superClass: ['Element'],
    properties: [
      { name: 'key', type: 'String', isAttr: true },
      { name: 'value', type: 'String', isAttr: true },
    ],
  },
  {
    name: 'additionDynamics',
    superClass: ['Element'],
    properties: [{ name: 'values', type: 'Header', isMany: true }],
  },
];

/**
 * 在内核已注册的 orcheng 包上补登旧版请求头类型；宿主或其他插件已登记过则跳过。
 *
 * @param {import('@orcheng/bpmn-js').BpmnModdle} bpmnModdle 内核语义模型服务
 */
function legacyHeaderRegistrar(bpmnModdle) {
  const registry = bpmnModdle.moddle().registry;

  if (registry.typeMap['orcheng:Header']) {
    return null;
  }

  const orchengPackage = registry.getPackage('orcheng');
  LEGACY_HEADER_TYPES.forEach((type) => registry.registerType(type, orchengPackage));

  return null;
}

legacyHeaderRegistrar.$inject = ['bpmnModdle'];

export const templateCompatModule = {
  __init__: ['legacyHeaderRegistrar'],
  legacyHeaderRegistrar: ['factory', legacyHeaderRegistrar],
  bpmnReplace: ['factory', legacyReplaceFactory],
  moddleCopy: ['type', PropertyCopier],
};
