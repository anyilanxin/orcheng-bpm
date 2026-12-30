/*
 * Copyright © 2026 Xuanhong Zhou (Anyilanxin, anyilanxin@aliyun.com)
 * SPDX-License-Identifier: MIT
 */

/** 设计器自带的界面文案（悬浮元素预览折叠钮与校验提示），按宿主语言取用 */
const MESSAGES = {
  'zh-CN': {
    collapse: '收起元素预览',
    expand: '展开元素预览',
    invalid: '模版 JSON 格式有误，修正后自动恢复元素预览',
    rejected: '模版未通过校验，无法渲染元素',
    failed: '元素渲染失败',
  },
  'zh-TW': {
    collapse: '收起元素預覽',
    expand: '展開元素預覽',
    invalid: '範本 JSON 格式有誤，修正後自動恢復元素預覽',
    rejected: '範本未通過校驗，無法渲染元素',
    failed: '元素渲染失敗',
  },
  en: {
    collapse: 'Collapse element preview',
    expand: 'Expand element preview',
    invalid: 'Invalid template JSON; fix it to resume the element preview',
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
