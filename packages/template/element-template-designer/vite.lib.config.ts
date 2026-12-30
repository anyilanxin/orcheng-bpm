/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/** 模版设计器库构建：@orcheng/* 内核与 monaco-editor 均为外部依赖，ESM 单产物；
 *  类型声明为手写 src/index.d.ts（JS 源不产 d.ts）。
 *  minify 必须为 false——didi 依赖构造函数/工厂的 $inject，且顶层变量压成单字母
 *  会在下游打包合并 chunk 时重名冲突。 */
export default defineConfig({
  build: {
    minify: false,
    sourcemap: true,
    outDir: 'dist',
    emptyOutDir: true,
    lib: {
      entry: resolve(__dirname, 'src/index.js'),
      formats: ['es'],
      fileName: () => 'element-template-designer.es.js'
    },
    rollupOptions: {
      external: [/^@orcheng\//, /^monaco-editor/]
    }
  }
});
