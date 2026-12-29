import {
  getLabel,
  getBusinessObject,
  is
} from '@orcheng/dmn-js';

import iconsByType from '../icons';

{ /* Required to break up imports, see https://github.com/babel/babel/issues/15156 */ }

export function getConcreteType(element) {
  const {
    type: elementType
  } = element;

  return getRawType(elementType);
}

/**
 * 创建面板头部提供者：支持运行时注入 dmnElementIconRenderer（缺省回落内置 SVG）与 i18n translate。
 */
export function createPanelHeaderProvider(translate, iconRenderer) {
  const t = translate || ((text) => text);

  return {
    getElementLabel: (element) => {
      if (is(element, 'dmn:Definitions')) {
        return getBusinessObject(element).get('name');
      }

      return getLabel(element);
    },

    getElementIcon: (element) => {
      if (typeof iconRenderer === 'function') {
        const rendered = iconRenderer(element);
        if (rendered) {
          return typeof rendered === 'function'
            ? rendered
            : () => <span class="bio-properties-panel-header-type-icon" dangerouslySetInnerHTML={ { __html: rendered } }></span>;
        }
      }

      const concreteType = getConcreteType(element);

      return iconsByType[ concreteType ];
    },

    getTypeLabel: (element) => {
      const concreteType = getConcreteType(element);

      return t(concreteType
        .replace(/(\B[A-Z])/g, ' $1')
        .replace(/(\bNon Interrupting)/g, '($1)'));
    }
  };
}

/** 向后兼容默认导出对象 */
export const PanelHeaderProvider = createPanelHeaderProvider();


// helpers ///////////////////////

function getRawType(type) {
  return type.split(':')[1];
}
