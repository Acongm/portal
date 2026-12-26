import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin';
import tailwind from '@tailwindcss/postcss';
import postcss from 'postcss';

const require = createRequire(import.meta.url);

// 只给联邦入口做样式隔离。独立站继续使用自己的 Next、Fumadocs 主题和全局样式。
const scopeStyles = {
  postcssPlugin: 'portal-scope',
  OnceExit(root) {
    const scope = postcss.atRule({ name: 'scope', params: '(.ac-portal-remote, [data-radix-popper-content-wrapper]:has(.fd-scroll-container))' });
    root.walkRules((rule) => {
      // @scope 中单独的 .dark 只匹配后代。主题在作用域根节点，领域弹层则继承 html 的主题。
      rule.selectors = rule.selectors.map((selector) => selector
        .replace(/:root\b|:host\b|^html\b/g, ':scope')
        .replace(/^\.dark\b/, ':scope:is(.dark, html.dark [data-radix-popper-content-wrapper])')
        .replace(/^\[data-theme=/, ':scope[data-theme='));
    });
    for (const node of [...root.nodes]) {
      if (node.type === 'atrule' && ['charset', 'property', 'keyframes', 'font-face'].includes(node.name)) continue;
      scope.append(node);
    }
    root.append(scope);
  },
};

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'portal',
      filename: 'remote.js',
      exposes: { './Module': './remote/entry.tsx' },
      manifest: true,
      dts: false,
      shared: {},
    }),
  ],
  dev: { lazyCompilation: false },
  server: { publicDir: false, headers: { 'Access-Control-Allow-Origin': '*' } },
  resolve: { alias: { '@': resolve('.'), 'react/jsx-runtime$': require.resolve('react/jsx-runtime'), 'portal-content': resolve('.cache/portal-content.mjs') } },
  source: {
    entry: {},
    define: { 'process.env': JSON.stringify({ NODE_ENV: 'production' }) },
  },
  output: {
    assetPrefix: 'auto',
    distPath: { root: 'public/mf' },
    cleanDistPath: true,
  },
  tools: {
    postcss: { postcssOptions: { config: false, plugins: [tailwind(), scopeStyles] } },
    rspack(config) {
      config.output.uniqueName = 'portal';
      config.module.rules.push({
        test: /\.mdx?$/,
        type: 'javascript/auto',
        use: [{
          loader: require.resolve('fumadocs-mdx/webpack/mdx'),
          options: {
            type: 'webpack',
            configPath: resolve('source.config.ts'),
            compiledConfigPath: resolve('.source/source.config.mjs'),
            outDir: resolve('.source'),
            isDev: false,
          },
        }],
      });
    },
  },
});
