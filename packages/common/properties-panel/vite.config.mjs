import { readFileSync } from 'node:fs';
import { defineConfig, transformWithOxc } from 'vite';

import pkg from './package.json' with { type: 'json' };

const nonbundledDependencies = Object.keys({ ...pkg.dependencies });

function hyphenToCamel(name) {
  return name.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
}

function namespaceToCamel(namespace, name) {
  return namespace + name.charAt(0).toUpperCase() + name.slice(1);
}

function cssToObjSource(cssText) {
  const obj = {};
  cssText
    .split(';')
    .map((rule) => rule.trim())
    .filter(Boolean)
    .forEach((rule) => {
      const idx = rule.indexOf(':');
      const prop = rule.slice(0, idx).trim();
      const value = rule.slice(idx + 1).trim();
      if (prop) {
        obj[hyphenToCamel(prop)] = value;
      }
    });
  return JSON.stringify(obj);
}

function tokenizeSvg(svg) {
  const tokens = [];
  let i = 0;
  const len = svg.length;

  while (i < len) {
    if (svg[i] === '<') {
      if (svg.startsWith('<!--', i)) {
        const end = svg.indexOf('-->', i + 4);
        i = end === -1 ? len : end + 3;
        continue;
      }
      if (svg.startsWith('<!', i) || svg.startsWith('<?', i)) {
        const end = svg.indexOf('>', i);
        i = end === -1 ? len : end + 1;
        continue;
      }
      const end = svg.indexOf('>', i);
      if (end === -1) {
        i = len;
        continue;
      }
      const inner = svg.slice(i + 1, end);
      const isSelfClosing = inner.endsWith('/');
      const tagContent = isSelfClosing ? inner.slice(0, -1) : inner;
      const isClosing = tagContent.startsWith('/');
      tokens.push({
        type: isClosing ? 'close' : isSelfClosing ? 'selfClose' : 'open',
        content: isClosing ? tagContent.slice(1) : tagContent
      });
      i = end + 1;
    } else {
      const next = svg.indexOf('<', i);
      const text = svg.slice(i, next === -1 ? len : next);
      if (text.trim()) {
        tokens.push({ type: 'text', content: text });
      }
      i = next === -1 ? len : next;
    }
  }

  return tokens;
}

function parseTag(content) {
  const match = content.match(/^\s*([^\s/]+)/);
  const name = match ? match[1] : 'unknown';
  const rest = content.slice(match ? match[0].length : 0).trim();
  const attrs = [];
  const attrRe = /([^\s=]+)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = attrRe.exec(rest)) !== null) {
    const attrName = m[1];
    const value = m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5] !== undefined ? m[5] : '';
    attrs.push([attrName, value]);
  }
  return { name, attrs };
}

function serializeAttr(key, value) {
  let propName;
  let valueExpr;

  if (key.includes(':')) {
    const [ns, local] = key.split(':');
    propName = namespaceToCamel(ns, local);
    valueExpr = JSON.stringify(value);
  } else if (key === 'class') {
    propName = 'className';
    valueExpr = JSON.stringify(value);
  } else if (key === 'style') {
    propName = 'style';
    valueExpr = cssToObjSource(value);
  } else if (/^(data-|aria-)/.test(key)) {
    propName = JSON.stringify(key);
    valueExpr = JSON.stringify(value);
  } else {
    propName = hyphenToCamel(key);
    valueExpr = JSON.stringify(value);
  }

  const keyExpr = propName.startsWith('"') ? propName : JSON.stringify(propName);
  return `${keyExpr}: ${valueExpr}`;
}

function buildHCall(node) {
  const { name, attrs, children } = node;
  const propsParts = attrs.map(([k, v]) => serializeAttr(k, v));
  const isSvgRoot = name.toLowerCase() === 'svg';

  let propsExpr;
  if (isSvgRoot) {
    const objLiteral = propsParts.length ? `{ ${propsParts.join(', ')} }` : '{}';
    propsExpr = `Object.assign({}, ${objLiteral}, props)`;
  } else if (propsParts.length) {
    propsExpr = `{ ${propsParts.join(', ')} }`;
  } else {
    propsExpr = 'null';
  }

  const childExprs = children.map((child) => {
    if (child.type === 'text') {
      return JSON.stringify(child.content.trim());
    }
    return buildHCall(child);
  });

  const childrenArg = childExprs.length ? `, ${childExprs.join(', ')}` : '';
  return `h(${JSON.stringify(name)}, ${propsExpr}${childrenArg})`;
}

function svgToComponentSource(svg) {
  const tokens = tokenizeSvg(svg);
  const root = { name: 'svg', attrs: [], children: [], type: 'element' };
  const stack = [root];

  for (const token of tokens) {
    if (token.type === 'text') {
      stack[stack.length - 1].children.push({ type: 'text', content: token.content });
    } else {
      const { name, attrs } = parseTag(token.content);
      if (token.type === 'close') {
        stack.pop();
      } else {
        const node = { name, attrs, children: [], type: 'element' };
        stack[stack.length - 1].children.push(node);
        if (token.type === 'open') {
          stack.push(node);
        }
      }
    }
  }

  const svgNode = root.children.find((c) => c.type === 'element') || root;
  const hCall = buildHCall(svgNode);

  return [
    `import { h } from 'preact';`,
    `export default (props = {}) => ${hCall};`
  ].join('\n');
}

function reactSvgPlugin() {
  return {
    name: 'react-svg',
    enforce: 'pre',
    transform(_code, id) {
      const cleanId = id.split('?')[0];
      if (!cleanId.endsWith('.svg')) {
        return null;
      }

      const svg = readFileSync(cleanId, 'utf-8');
      return { code: svgToComponentSource(svg), map: null };
    }
  };
}

function preactJsxPlugin() {
  return {
    name: 'preact-jsx-in-js',
    enforce: 'pre',
    async transform(code, id) {
      const cleanId = id.split('?')[0];
      if (!cleanId.endsWith('.js') || cleanId.includes('node_modules')) return null;
      return transformWithOxc(code, cleanId, {
        lang: 'jsx',
        jsx: {
          runtime: 'automatic',
          importSource: 'preact'
        }
      });
    }
  };
}

/**
 * 拷贝 src/assets → dist/assets（dist 消费方按相对路径取样式/静态资源）。
 *
 * preact 处理（方案 C，2026-10-28）：不再构建期拷贝 npm preact 到包内并正则
 * 改写其内部 import（vendored 自包含）——preact 是本包 dependencies，构建
 * 外置（external），运行时经依赖解析到同一份 npm preact；包内 `preact/`
 * 目录是常驻的薄转发源文件（exports 子路径入口），非构建产物。
 */
function copyAssetsPlugin() {
  return {
    name: 'copy-assets',
    async closeBundle() {
      const fs = await import('node:fs/promises');
      await fs.cp('./src/assets', './dist/assets', { recursive: true });
    }
  };
}

export default defineConfig({
  plugins: [
    reactSvgPlugin(),
    preactJsxPlugin(),
    copyAssetsPlugin()
  ],
  resolve: {
    alias: {
      react: 'preact/compat'
    }
  },
  build: {
    minify: false,
    lib: {
      entry: 'src/index.js',
      formats: ['cjs', 'es'],
      fileName: (format) => (format === 'es' ? 'index.esm.js' : 'index.js')
    },
    rollupOptions: {
      // 依赖与 preact（含其子路径：hooks/compat/jsx-runtime 等）一律外置，
      // 由消费侧依赖解析（单实例经 pnpm catalog 钉精确版本保障）
      external: (id) =>
        nonbundledDependencies.includes(id) ||
        id === 'preact' ||
        id.startsWith('preact/')
    },
    sourcemap: true,
    emptyOutDir: false
  }
});
