import { expect, it, vi } from 'vitest';
import { loader } from '@monaco-editor/react';
import { monaco } from '@/monaco';

vi.mock('monaco-editor/esm/vs/editor/editor.api.js', () => ({ editor: {} }));
vi.mock('monaco-editor/esm/vs/editor/edcore.main.js', () => ({}));
vi.mock('monaco-editor/esm/vs/basic-languages/ruby/ruby.contribution.js', () => ({}));

it('uses the bundled Monaco instance without loading a second copy from the CDN', async () => {
  const ready = loader.init();
  expect(document.querySelector('script[src]')).toBeNull();
  expect(await ready).toBe(monaco);
});
