import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'node:url';

// Monaco imports a vendored copy that npm overrides alone cannot replace.
// Use the same resolver for Vite's dev prebundling and the production build.
const monacoDOMPurify = {
  name: 'monaco-dompurify',
  enforce: 'pre' as const,
  resolveId: {
    filter: { id: /^\.\/dompurify\/dompurify\.js$/ },
    handler(_source: string, importer?: string) {
      if (importer?.includes('/monaco-editor/')) {
        return fileURLToPath(import.meta.resolve('dompurify'));
      }
    }
  }
};

const notices = 'THIRD_PARTY_NOTICES.txt';

const distributionChecks: Plugin = {
  name: 'editor-distribution',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const modules = Object.values(bundle).flatMap(file => file.type === 'chunk' ? file.moduleIds : []);
      if (modules.some(id => id.endsWith('/dompurify/dompurify.js')) ||
          !modules.some(id => id.includes('/node_modules/dompurify/dist/'))) {
        this.error('Monaco must use the installed DOMPurify package instead of its vendored copy.');
      }

      // Vite collects JS licenses. Include embedded components, font and generated styles too.
      const asset = bundle[notices];
      if (asset?.type !== 'asset' || typeof asset.source !== 'string') {
        this.error('Missing third-party license report.');
      }
      const read = (file: string) => readFileSync(path.resolve(__dirname, 'node_modules', file), 'utf8');
      asset.source += [
        '## DOMPurify\nCopyright (c) Cure53 and other contributors. Distributed under Apache-2.0.',
        '## Codicons\nCopyright (c) Microsoft Corporation. https://github.com/microsoft/vscode-codicons\nCC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
        '## Marked\nCopyright (c) 2011-2024, Christopher Jeffrey.\n' + read('marked/LICENSE.md'),
        '## Tailwind CSS\n' + read('tailwindcss/LICENSE'),
        '## Rolldown runtime\n' + read('rolldown/LICENSE'),
        read('vite/LICENSE.md').split('# Licenses of bundled dependencies')[0],
        '## Monaco Editor\n' + read('monaco-editor/ThirdPartyNotices.txt')
      ].map(text => '\n' + text.trim() + '\n').join('');
    }
  }
};

export default defineConfig({
  plugins: [react(), monacoDOMPurify, distributionChecks],
  optimizeDeps: { rolldownOptions: { plugins: [monacoDOMPurify] } },
  base: '/mruby-editor/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  server: {
    port: 5173
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    license: { fileName: notices },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/monaco-editor/') || id.includes('/node_modules/@monaco-editor/')) {
            return 'monaco';
          }
          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/')) {
            return 'vendor';
          }
        }
      }
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/__tests__/setup.ts'
  }
});
