import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value: string; onChange: (s: string) => void }) =>
    <textarea aria-label="Ruby" value={value} onChange={e => onChange(e.target.value)} />
}));
vi.mock('@/monaco', () => ({ monaco: {} }));

const draft = 'puts "下書きA"';
const shared = 'puts "共有B"';
const edited = 'puts "編集したB"';
const link = '#' + btoa(encodeURIComponent(shared));
const saved = () => localStorage.getItem('mruby-code');
const editor = () => screen.getByLabelText('Ruby');
const typeCode = (value: string) => fireEvent.change(editor(), { target: { value } });
const replaceLabel = '下書きに置き換える';

// 新しいタブと同じくストアを作り直し、localStorage は共有する。
async function openTab(hash = '') {
  cleanup();
  vi.resetModules();
  window.history.replaceState(null, '', '/mruby-editor/' + hash);
  const { App } = await import('../App');
  render(<StrictMode><App /></StrictMode>);
}

async function saveDraft() {
  await openTab();
  typeCode(draft);
  expect(saved()).toBe(draft);
}

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('共有Bを開いた直後も保存値と次の通常タブはAのまま', async () => {
  await saveDraft();
  await openTab(link);
  expect(editor()).toHaveValue(shared);
  expect(saved()).toBe(draft);
  await openTab();
  expect(editor()).toHaveValue(draft);
});

it('共有Bを編集しても下書きに保存せず、再読み込みでAに戻る', async () => {
  await saveDraft();
  await openTab(link);
  typeCode(edited);
  expect(editor()).toHaveValue(edited);
  expect(saved()).toBe(draft);
  expect(window.location.hash).toBe('');
  await openTab(window.location.hash);
  expect(editor()).toHaveValue(draft);
});

it('通常編集は連続して自動保存され、次の通常タブで最新の内容を復元する', async () => {
  await saveDraft();
  typeCode('puts "A2"');
  expect(saved()).toBe('puts "A2"');
  await openTab();
  expect(editor()).toHaveValue('puts "A2"');
});

it('通常編集でコードをすべて消した場合も空の下書きを復元する', async () => {
  await saveDraft();
  typeCode('');
  expect(saved()).toBe('');
  await openTab();
  expect(editor()).toHaveValue('');
});

it('無効な共有リンクではAを復元し、通常の自動保存も継続する', async () => {
  await saveDraft();
  await openTab('#!!!');
  expect(editor()).toHaveValue(draft);
  expect(saved()).toBe(draft);
  typeCode('puts "A3"');
  await openTab();
  expect(editor()).toHaveValue('puts "A3"');
});

it('保存領域が空なら共有Bを開いて編集しても下書きを作らない', async () => {
  await openTab(link);
  expect(editor()).toHaveValue(shared);
  expect(saved()).toBeNull();
  typeCode(edited);
  expect(saved()).toBeNull();
});

it('明示的な置き換えで編集済みのBを保存し、以後は自動保存する', async () => {
  await saveDraft();
  await openTab(link);
  typeCode(edited);
  expect(saved()).toBe(draft);
  fireEvent.click(screen.getByRole('button', { name: replaceLabel }));
  expect(saved()).toBe(edited);
  expect(screen.queryByRole('button', { name: replaceLabel })).toBeNull();
  typeCode('puts "B2"');
  expect(saved()).toBe('puts "B2"');
  await openTab();
  expect(editor()).toHaveValue('puts "B2"');
});

it('下書きの置き換えに失敗したら、再試行するまで自動保存を再開しない', async () => {
  await saveDraft();
  await openTab(link);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('Storage full', 'QuotaExceededError');
  });
  fireEvent.click(screen.getByRole('button', { name: replaceLabel }));
  expect(screen.getByRole('alert')).toBeInTheDocument();
  typeCode(edited);
  expect(saved()).toBe(draft);
  fireEvent.click(screen.getByRole('button', { name: replaceLabel }));
  expect(saved()).toBe(edited);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('下書きを変えずに編集済みのBを実行・ダウンロードできる', async () => {
  await saveDraft();
  await openTab(link);
  typeCode(edited);
  fireEvent.click(screen.getByRole('button', { name: 'Run' }));
  expect(screen.getByText('編集したB')).toBeInTheDocument();

  const createObjectURL = vi.fn((_blob: Blob) => 'blob:code');
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  fireEvent.click(screen.getByTitle('code.rb としてダウンロード'));
  expect(download).toHaveBeenCalledOnce();
  const reader = new FileReader();
  const contents = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
  reader.readAsText(createObjectURL.mock.calls[0][0]);
  expect(await contents).toBe(edited);
  expect(saved()).toBe(draft);
});
