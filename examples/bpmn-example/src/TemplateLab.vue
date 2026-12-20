<script setup lang="ts">
/**
 * 连接器模版实验室（示例宿主）：
 * 同屏演示 @orcheng/element-template-designer（设计模式）与 @orcheng/element-template-preview（预览模式），
 * 支持切换内置样例、明暗主题与中英文；Monaco worker 由宿主装配。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import 'monaco-editor/min/vs/editor/editor.main.css';
import {
  createElementTemplateDesigner,
  type TemplateDesignerHandle
} from '@orcheng/element-template-designer';
import '@orcheng/element-template-designer/styles';
import {
  createElementTemplatePreview,
  type TemplatePreviewHandle
} from '@orcheng/element-template-preview';
import '@orcheng/element-template-preview/styles';

const props = defineProps<{ dark: boolean; locale: string }>();
const emit = defineEmits<{ close: [] }>();

const host = ref<HTMLDivElement>();
const mode = ref<'designer' | 'preview'>('designer');
const sampleKey = ref('rest');
const panelWidth = ref<number | null>(null);
const status = ref('就绪');

let designer: TemplateDesignerHandle | null = null;
let preview: TemplatePreviewHandle | null = null;

const SAMPLES: Record<string, object> = {
  rest: {
    $schema: 'https://unpkg.com/@orcheng/element-templates-json-schema@2026.12.3/resources/schema.json',
    id: 'com.example.rest-outbound',
    name: 'REST Outbound Connector',
    description: 'Invoke REST API',
    version: 1,
    appliesTo: ['bpmn:Task', 'bpmn:ServiceTask'],
    elementType: { value: 'bpmn:ServiceTask' },
    category: { id: 'connectors', name: 'Connectors' },
    groups: [
      { id: 'auth', label: 'Authentication' },
      { id: 'endpoint', label: 'HTTP endpoint' },
      { id: 'output', label: 'Output mapping' }
    ],
    properties: [
      { type: 'String', label: 'URL', group: 'endpoint', value: 'https://api.example.com', feel: 'required', binding: { type: 'orcheng:taskHeader', key: 'url' } },
      { type: 'String', label: 'Method', group: 'endpoint', value: 'GET', binding: { type: 'orcheng:taskHeader', key: 'method' } },
      { type: 'String', label: 'Username', group: 'auth', binding: { type: 'orcheng:taskHeader', key: 'username' } },
      { type: 'String', label: 'Password', group: 'auth', binding: { type: 'orcheng:taskHeader', key: 'password' } },
      { type: 'String', label: 'Result variable', group: 'output', value: 'response', binding: { type: 'orcheng:property', name: 'resultVariable' } }
    ]
  },
  http: {
    $schema: 'https://unpkg.com/@orcheng/element-templates-json-schema@2026.12.3/resources/schema.json',
    id: 'http-connector',
    name: 'HTTP 连接器',
    description: '调用外部 HTTP 接口',
    version: 1,
    appliesTo: ['bpmn:Task', 'bpmn:ServiceTask'],
    elementType: { value: 'bpmn:ServiceTask' },
    category: { id: 'connectors', name: 'Connectors' },
    groups: [{ id: 'request', label: '请求配置' }],
    properties: [
      { type: 'String', label: '请求地址', group: 'request', value: 'https://', feel: 'optional', binding: { type: 'orcheng:taskHeader', key: 'url' } }
    ]
  },
  watch: {
    $schema: 'https://unpkg.com/@orcheng/element-templates-json-schema@2026.12.3/resources/schema.json',
    id: 'com.example.file-watch',
    name: 'File Watch Intermediate Connector',
    description: 'Listen for file events',
    version: 1,
    appliesTo: ['bpmn:IntermediateCatchEvent', 'bpmn:IntermediateThrowEvent'],
    elementType: { value: 'bpmn:IntermediateCatchEvent', eventDefinition: 'bpmn:MessageEventDefinition' },
    category: { id: 'connectors', name: 'Connectors' },
    groups: [{ id: 'config', label: 'Connector Configuration' }],
    properties: [
      { type: 'String', label: 'Path', group: 'config', value: '/tmp/watch', feel: 'required', binding: { type: 'orcheng:property', name: 'path' } },
      { type: 'String', label: 'Correlation key', group: 'config', binding: { type: 'orcheng:property', name: 'correlationKey' } }
    ]
  }
};

function setupMonaco(): void {
  self.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      return label === 'json' ? new jsonWorker() : new editorWorker();
    }
  };
}

function currentTemplate(): string {
  return JSON.stringify(SAMPLES[sampleKey.value], null, 2);
}

function mountCurrent(): void {
  destroyCurrent();
  if (!host.value) return;
  if (mode.value === 'designer') {
    designer = createElementTemplateDesigner(host.value, {
      template: currentTemplate(),
      theme: props.dark ? 'dark' : 'light',
      lang: props.locale,
      panelWidth: panelWidth.value ?? undefined,
      onChange: ({ template, error }) => {
        status.value = error ? `JSON 错误：${error}` : `已同步：${template?.name ?? template?.id}`;
      }
    });
  } else {
    preview = createElementTemplatePreview(host.value, {
      template: currentTemplate(),
      theme: props.dark ? 'dark' : 'light',
      lang: props.locale,
      panelWidth: panelWidth.value ?? undefined
    });
    status.value = '只读预览模式';
  }
}

function destroyCurrent(): void {
  designer?.destroy();
  designer = null;
  preview?.destroy();
  preview = null;
}

watch(mode, mountCurrent);
watch(sampleKey, mountCurrent);
watch(panelWidth, (width) => {
  designer?.setPanelWidth(width);
  preview?.setPanelWidth(width);
});
watch(() => props.dark, (dark) => {
  designer?.setTheme(dark ? 'dark' : 'light');
  preview?.setTheme(dark ? 'dark' : 'light');
});
watch(() => props.locale, (lang) => {
  designer?.setLang(lang);
  preview?.setLang(lang);
});

onMounted(() => {
  setupMonaco();
  mountCurrent();
});

onBeforeUnmount(destroyCurrent);
</script>

<template>
  <div class="template-lab" :data-theme="dark ? 'dark' : 'light'">
    <header class="template-lab__bar">
      <strong>连接器模版实验室</strong>
      <div class="template-lab__seg">
        <button :class="{ active: mode === 'designer' }" @click="mode = 'designer'">设计模式</button>
        <button :class="{ active: mode === 'preview' }" @click="mode = 'preview'">预览模式</button>
      </div>
      <select v-model="sampleKey" class="template-lab__select">
        <option value="rest">REST Outbound（完整分组）</option>
        <option value="http">HTTP 连接器（taskHeader）</option>
        <option value="watch">File Watch（中间事件 / 外置标签）</option>
      </select>
      <select v-model="panelWidth" class="template-lab__select">
        <option :value="null">右栏默认 (340px)</option>
        <option :value="280">右栏 280px</option>
        <option :value="420">右栏 420px</option>
        <option value="40%">右栏 40%</option>
      </select>
      <span class="template-lab__status">{{ status }}</span>
      <button class="template-lab__back" @click="emit('close')">返回流程设计</button>
    </header>
    <div ref="host" class="template-lab__body"></div>
  </div>
</template>

<style scoped>
.template-lab {
  position: absolute;
  inset: 0;
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: #f3f5f8;
  color: #24303f;
}

.template-lab[data-theme='dark'] {
  background: #14171c;
  color: #d6dbe3;
}

.template-lab__bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
}

.template-lab__seg {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid #d0d5dd;
  border-radius: 6px;
}

.template-lab__seg button,
.template-lab__back {
  padding: 5px 12px;
  font: inherit;
  cursor: pointer;
  background: transparent;
  border: 0;
  color: inherit;
}

.template-lab__seg button.active {
  background: #1677ff;
  color: #fff;
}

.template-lab__select {
  padding: 5px 8px;
  font: inherit;
  border: 1px solid #d0d5dd;
  border-radius: 6px;
  background: #fff;
  color: #24303f;
}

.template-lab[data-theme='dark'] .template-lab__select {
  background: #1d2025;
  border-color: rgba(255, 255, 255, 0.16);
  color: #d6dbe3;
}

.template-lab__status {
  flex: 1;
  font-size: 12px;
  opacity: 0.7;
}

.template-lab__back {
  border: 1px solid #d0d5dd;
  border-radius: 6px;
}

.template-lab__body {
  flex: 1 1 auto;
  min-height: 0;
}

/* 覆盖两个包的卡片圆角，与示例外层 16px 留白对齐 */
.template-lab__body :deep(.etd),
.template-lab__body :deep(.etp) {
  border-radius: 8px;
}
</style>
