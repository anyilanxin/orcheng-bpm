/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */

/** 预览自带的界面文案（悬浮元素预览与占位提示），按宿主语言取用 */
const MESSAGES = {
  'zh-CN': {
    element: '元素预览',
    collapse: '收起元素预览',
    expand: '展开元素预览',
    empty: '暂无可预览的模版',
    invalid: '模版 JSON 无法解析，仅显示原文',
    rejected: '模版未通过校验，无法渲染元素',
    failed: '元素渲染失败',
  },
  'zh-TW': {
    element: '元素預覽',
    collapse: '收起元素預覽',
    expand: '展開元素預覽',
    empty: '暫無可預覽的範本',
    invalid: '範本 JSON 無法解析，僅顯示原文',
    rejected: '範本未通過校驗，無法渲染元素',
    failed: '元素渲染失敗',
  },
  en: {
    element: 'Element preview',
    collapse: 'Collapse element preview',
    expand: 'Expand element preview',
    empty: 'No template to preview',
    invalid: 'Template JSON cannot be parsed; showing raw content',
    rejected: 'Template rejected by validation; element not rendered',
    failed: 'Failed to render the element',
  },
};

/** 宿主语言 → 文案表：繁体中文取繁体，其余中文取简体，非中文取英文 */
export function messagesFor(lang) {
  const tag = String(lang || '');

  if (/^zh-(tw|hk|mo|hant)/i.test(tag)) {
    return MESSAGES['zh-TW'];
  }

  if (/^zh/i.test(tag)) {
    return MESSAGES['zh-CN'];
  }

  return MESSAGES.en;
}
