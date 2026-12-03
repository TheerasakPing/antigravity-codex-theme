import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPromptLibraryStore } from '../core/daemon/prompt-library.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prompt-library-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, filePath: path.join(dir, 'user', 'prompts.json') };
}

test('prompt library starts empty and persists validated prompts across instances', (t) => {
  const { filePath } = fixture(t);
  const store = createPromptLibraryStore({ filePath });
  assert.deepEqual(store.list(), { ok: true, prompts: [] });
  const saved = store.save({ title: 'Review code', content: 'Review this diff', category: 'Coding', tags: ['review'] });
  assert.equal(saved.ok, true);
  assert.equal(saved.prompts.length, 1);
  assert.ok(saved.prompts[0].id);
  assert.equal(createPromptLibraryStore({ filePath }).list().prompts[0].title, 'Review code');
});

test('prompt library updates existing entries without changing their identity or creation time', (t) => {
  const { filePath } = fixture(t);
  const store = createPromptLibraryStore({ filePath });
  const first = store.save({ title: 'Draft', content: 'First' }).prompts[0];
  const second = store.save({ id: first.id, title: 'Draft v2', content: 'Updated' }).prompts[0];
  assert.equal(second.id, first.id);
  assert.equal(second.createdAt, first.createdAt);
  assert.equal(second.title, 'Draft v2');
  assert.ok(second.updatedAt >= first.updatedAt);
});

test('prompt library validates required fields and enforces content bounds', (t) => {
  const { filePath } = fixture(t);
  const store = createPromptLibraryStore({ filePath });
  assert.equal(store.save({ title: '', content: 'x' }).ok, false);
  assert.equal(store.save({ title: 'No content', content: ' ' }).ok, false);
  assert.equal(store.save({ title: 'Too long', content: 'x'.repeat(20001) }).ok, false);
  assert.deepEqual(store.list().prompts, []);
});

test('prompt library filters by text and category and removes only the requested entry', (t) => {
  const { filePath } = fixture(t);
  const store = createPromptLibraryStore({ filePath });
  const a = store.save({ title: 'Thai README', content: 'Write docs', category: 'Docs', tags: ['thai'] }).prompts[0];
  store.save({ title: 'Fix tests', content: 'Run unit tests', category: 'Coding' });
  assert.equal(store.list({ query: 'thai' }).prompts.length, 1);
  assert.equal(store.list({ category: 'Docs' }).prompts.length, 1);
  assert.equal(store.remove(a.id).ok, true);
  assert.equal(store.remove(a.id).ok, false);
  assert.equal(store.list().prompts.length, 1);
});

test('prompt library import merges safely and export returns the versioned document', (t) => {
  const { filePath } = fixture(t);
  const store = createPromptLibraryStore({ filePath });
  const original = store.save({ title: 'Existing', content: 'Keep me' }).prompts[0];
  const imported = store.importItems([
    { id: original.id, title: 'Existing updated', content: 'Updated safely' },
    { title: 'Imported', content: 'New item', tags: ['one', 'one', 'two'] }
  ]);
  assert.equal(imported.ok, true);
  assert.equal(imported.prompts.length, 2);
  assert.equal(imported.prompts.find((p) => p.id === original.id).title, 'Existing updated');
  const exported = store.handle({ action: 'export' });
  assert.equal(exported.document.version, 1);
  assert.equal(exported.document.prompts.length, 2);
});

test('prompt library rejects malformed imports and unsupported actions without overwriting data', (t) => {
  const { filePath } = fixture(t);
  const store = createPromptLibraryStore({ filePath });
  store.save({ title: 'Safe', content: 'Existing entry' });
  assert.equal(store.handle({ action: 'import', prompts: [{ title: '', content: '' }] }).ok, false);
  assert.equal(store.handle({ action: 'run-shell-command' }).ok, false);
  assert.equal(store.list().prompts.length, 1);
  const document = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  assert.equal(document.prompts[0].title, 'Safe');
});

test('prompt library never overwrites malformed existing user data', (t) => {
  const { filePath } = fixture(t);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const original = '{"version":1,"prompts":[{"title":"unfinished"}]}';
  fs.writeFileSync(filePath, original, 'utf8');
  const store = createPromptLibraryStore({ filePath });
  assert.throws(() => store.save({ title: 'New', content: 'Do not replace corrupt data' }), /original data was preserved/);
  assert.equal(fs.readFileSync(filePath, 'utf8'), original);
});

test('prompt library is wired through the daemon binding and embedded Settings UI', () => {
  const root = path.resolve('core');
  const daemon = fs.readFileSync(path.join(root, 'daemon.mjs'), 'utf8');
  const bridge = fs.readFileSync(path.join(root, 'daemon/cdp-bridge.mjs'), 'utf8');
  const ui = fs.readFileSync(path.join(root, 'runtime/75-settings-ui.js'), 'utf8');
  assert.match(daemon, /createPromptLibraryStore/);
  assert.match(daemon, /path\.join\(USER_DIR, 'prompts\.json'\)/);
  assert.match(bridge, /Runtime\.addBinding', \{ name: '__agPromptLibrary' \}/);
  assert.match(bridge, /promptLibrary\.handle\(req\)/);
  assert.match(ui, /__agPromptLibrary/);
  assert.match(ui, /Prompt Library & Template Manager/);
  assert.match(ui, /data-prompt-export/);
  assert.match(ui, /data-prompt-import/);
});
