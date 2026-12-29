import {
  useState,
  useMemo,
  useEffect,
  useRef
} from '@orcheng/properties-panel/preact/hooks';

import {
  find,
  isArray,
  reduce
} from 'min-dash';

import { PropertiesPanel } from '@orcheng/properties-panel';

import {
  DmnPropertiesPanelContext
} from '../context';

import { createPanelHeaderProvider } from './PanelHeaderProvider';
import { PanelPlaceholderProvider } from './PanelPlaceholderProvider';

{ /* Required to break up imports, see https://github.com/babel/babel/issues/15156 */ }

/**
   * @param {Object} props
   * @param {djs.model.Base|Array<djs.model.Base>} [props.element]
   * @param {Injector} props.injector
   * @param { (djs.model.Base) => Array<PropertiesProvider> } props.getProviders
   * @param {Object} props.layoutConfig
   * @param {Object} props.descriptionConfig
   * @param {Object} props.tooltipConfig
   * @param {Function} [props.iconRenderer]
   */
export default function DmnPropertiesPanel(props) {
  const {
    element,
    injector,
    getProviders,
    layoutConfig,
    descriptionConfig,
    tooltipConfig,
    iconRenderer
  } = props;

  const canvas = injector.get('canvas');
  const elementRegistry = injector.get('elementRegistry');
  const eventBus = injector.get('eventBus');
  const translate = injector.get('translate');
  const dmnMode = injector.get('dmnMode', false);

  const wrapperRef = useRef(null);

  const [ state, setState ] = useState({
    selectedElement: element
  });
  const [ editable, setEditable ] = useState(() => (dmnMode ? dmnMode.isEditable() : true));

  const selectedElement = state.selectedElement;

  const headerProvider = useMemo(
    () => createPanelHeaderProvider(translate, iconRenderer),
    [ translate, iconRenderer ]
  );

  /**
   * @param {djs.model.Base | Array<djs.model.Base>} nextElement
   */
  const _update = (nextElement) => {
    if (!nextElement) {
      return;
    }

    let newSelectedElement = nextElement;

    if (newSelectedElement && newSelectedElement.type === 'label') {
      newSelectedElement = newSelectedElement.labelTarget;
    }

    setState((prev) => ({
      ...prev,
      selectedElement: newSelectedElement
    }));

    eventBus.fire('propertiesPanel.updated', {
      element: newSelectedElement
    });
  };

  // (2a) selection changed
  useEffect(() => {
    const onSelectionChanged = (e) => {
      const { newSelection = [] } = e;

      if (newSelection.length > 1) {
        return _update(newSelection);
      }

      const newElement = newSelection[0];
      const rootElement = canvas.getRootElement();

      if (isImplicitRoot(rootElement)) {
        return;
      }

      _update(newElement || rootElement);
    };

    eventBus.on('selection.changed', onSelectionChanged);

    return () => {
      eventBus.off('selection.changed', onSelectionChanged);
    };
  }, []);

  // (2b) selected element changed
  useEffect(() => {
    const onElementsChanged = (e) => {
      const elements = e.elements;
      const updatedElement = findElement(elements, selectedElement);

      if (updatedElement && elementExists(updatedElement, elementRegistry)) {
        _update(updatedElement);
      }
    };

    eventBus.on('elements.changed', onElementsChanged);

    return () => {
      eventBus.off('elements.changed', onElementsChanged);
    };
  }, [ selectedElement ]);

  // (2c) import done
  useEffect(() => {
    const onImportDone = () => {
      const rootElement = canvas.getRootElement();
      _update(rootElement);
    };

    eventBus.on('import.done', onImportDone);

    return () => {
      eventBus.off('import.done', onImportDone);
    };
  }, []);

  // (2d) provided entries changed
  useEffect(() => {
    const onProvidersChanged = () => {
      _update(selectedElement);
    };

    eventBus.on('propertiesPanel.providersChanged', onProvidersChanged);

    return () => {
      eventBus.off('propertiesPanel.providersChanged', onProvidersChanged);
    };
  }, [ selectedElement ]);

  // (2e) mode changed (readonly / preview protection)
  useEffect(() => {
    const onModeChanged = () => {
      setEditable(dmnMode ? dmnMode.isEditable() : true);
    };

    eventBus.on('mode.changed', onModeChanged);

    return () => {
      eventBus.off('mode.changed', onModeChanged);
    };
  }, [ dmnMode ]);

  // (2f) 只读态禁用输入与增删动作，保留分组折叠与文本选择浏览能力
  useEffect(() => {
    const root = wrapperRef.current;
    if (!root) {
      return;
    }
    const selector = 'input, textarea, select, .bio-properties-panel-add-entry, .bio-properties-panel-remove-entry';
    const apply = () => {
      const controls = root.querySelectorAll(selector);
      controls.forEach((ctrl) => {
        if (!editable) {
          if (!ctrl.hasAttribute('data-dmn-prev-disabled')) {
            ctrl.setAttribute('data-dmn-prev-disabled', ctrl.disabled ? '1' : '0');
          }
          ctrl.disabled = true;
        } else if (ctrl.hasAttribute('data-dmn-prev-disabled')) {
          ctrl.disabled = ctrl.getAttribute('data-dmn-prev-disabled') === '1';
          ctrl.removeAttribute('data-dmn-prev-disabled');
        }
      });
    };
    apply();
    if (!editable) {
      const observer = new MutationObserver(apply);
      observer.observe(root, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
  }, [ editable, selectedElement ]);

  // (3) create properties panel context
  const dmnPropertiesPanelContext = {
    selectedElement,
    injector,
    getService(type, strict) { return injector.get(type, strict); }
  };

  // (4) retrieve groups for selected element
  const providers = getProviders(selectedElement);

  const groups = useMemo(() => {
    return reduce(providers, function(groups, provider) {
      if (isArray(selectedElement)) {
        return [];
      }
      const updater = provider.getGroups(selectedElement);

      return updater(groups);
    }, []);
  }, [ providers, selectedElement ]);

  const onLayoutChanged = (layout) => {
    eventBus.fire('propertiesPanel.layoutChanged', { layout });
  };

  const onDescriptionLoaded = (description) => {
    eventBus.fire('propertiesPanel.descriptionLoaded', { description });
  };

  const onTooltipLoaded = (tooltip) => {
    eventBus.fire('propertiesPanel.tooltipLoaded', { tooltip });
  };

  return <div
    ref={ wrapperRef }
    style="height: 100%"
    class={ editable ? undefined : 'bio-properties-panel--readonly' }
    data-readonly={ editable ? undefined : 'true' }
  >
    <DmnPropertiesPanelContext.Provider value={ dmnPropertiesPanelContext }>
      <PropertiesPanel
        element={ selectedElement }
        translate={ translate }
        headerProvider={ headerProvider }
        placeholderProvider={ PanelPlaceholderProvider(translate) }
        groups={ groups }
        layoutConfig={ layoutConfig }
        layoutChanged={ onLayoutChanged }
        descriptionConfig={ descriptionConfig }
        descriptionLoaded={ onDescriptionLoaded }
        tooltipConfig={ tooltipConfig }
        tooltipLoaded={ onTooltipLoaded }
        eventBus={ eventBus }
      />
    </DmnPropertiesPanelContext.Provider>
  </div>;
}


// helpers //////////////////////////

function isImplicitRoot(element) {
  return element && element.isImplicit;
}

function findElement(elements, element) {
  return find(elements, (e) => e === element);
}

function elementExists(element, elementRegistry) {
  return element && elementRegistry.get(element.id);
}
