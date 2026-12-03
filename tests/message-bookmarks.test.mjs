import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMessageBookmarkStore } from '../core/daemon/message-bookmarks.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-message-bookmarks-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'user', 'bookmarks.json');
}

test('message bookmarks persist local message content and metadata', (t) => {
  const filePath = fixture(t);
  const store = createMessageBookmarkStore({ filePath });
  const result = store.save({
    conversationId: 'cascade-1', projectId: 'project-1', role: 'assistant',
    messageIndex: 3, title: 'Implementation notes', content: 'A saved response'
  });
  assert.equal(result.ok, true);
  assert.equal(result.bookmarks.length, 1);
  assert.equal(createMessageBookmarkStore({ filePath }).list().bookmarks[0].content, 'A saved response');
});

test('message bookmarks update by conversation, role and message index without duplication', (t) => {
  const store = createMessageBookmarkStore({ filePath: fixture(t) });
  const first = store.save({ conversationId: 'c1', role: 'user', messageIndex: 2, content: 'First' }).bookmarks[0];
  const updated = store.save({ conversationId: 'c1', role: 'user', messageIndex: 2, content: 'Updated' }).bookmarks[0];
  assert.equal(updated.id, first.id);
  assert.equal(updated.createdAt, first.createdAt);
  assert.equal(updated.content, 'Updated');
  assert.equal(store.list().bookmarks.length, 1);
});

test('message bookmarks validate role, conversation ID and content size', (t) => {
  const store = createMessageBookmarkStore({ filePath: fixture(t) });
  assert.equal(store.save({ conversationId: '', role: 'assistant', content: 'x' }).ok, false);
  assert.equal(store.save({ conversationId: 'c1', role: 'administrator', content: 'x' }).ok, false);
  assert.equal(store.save({ conversationId: 'c1', role: 'user', content: 'x'.repeat(50001) }).ok, false);
  assert.equal(store.list().bookmarks.length, 0);
});

test('message bookmarks filter by text and conversation and delete selected entries', (t) => {
  const store = createMessageBookmarkStore({ filePath: fixture(t) });
  const a = store.save({ conversationId: 'c1', role: 'user', messageIndex: 0, content: 'Thai docs' }).bookmarks[0];
  store.save({ conversationId: 'c2', role: 'assistant', messageIndex: 1, content: 'Runtime tests' });
  assert.equal(store.list({ query: 'thai' }).bookmarks.length, 1);
  assert.equal(store.list({ conversationId: 'c2' }).bookmarks.length, 1);
  assert.equal(store.remove(a.id).ok, true);
  assert.equal(store.remove(a.id).ok, false);
});

test('message bookmarks export selected entries as Markdown or JSON', (t) => {
  const store = createMessageBookmarkStore({ filePath: fixture(t) });
  const a = store.save({ conversationId: 'c1', role: 'assistant', messageIndex: 0, title: 'Summary', content: 'Useful answer' }).bookmarks[0];
  store.save({ conversationId: 'c2', role: 'user', messageIndex: 1, content: 'Another message' });
  const md = store.exportItems({ format: 'markdown', ids: [a.id] });
  assert.equal(md.ok, true);
  assert.match(md.content, /Useful answer/);
  assert.doesNotMatch(md.content, /Another message/);
  const json = store.exportItems({ format: 'json' });
  assert.equal(JSON.parse(json.content).bookmarks.length, 2);
  assert.equal(store.exportItems({ format: 'xml' }).ok, false);
});

test('message bookmarks do not overwrite malformed existing user data', (t) => {
  const filePath = fixture(t);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, '{broken', 'utf8');
  const store = createMessageBookmarkStore({ filePath });
  assert.throws(() => store.save({ conversationId: 'c1', role: 'user', content: 'Keep old data' }), /data was not changed/);
  assert.equal(fs.readFileSync(filePath, 'utf8'), '{broken');
});

test('message bookmark store exposes only the supported operations', (t) => {
  const store = createMessageBookmarkStore({ filePath: fixture(t) });
  assert.equal(store.handle({ action: 'delete', id: 'missing' }).ok, false);
  assert.equal(store.handle({ action: 'unknown' }).ok, false);
});

test('message bookmark runtime adds local controls to message nodes and uses the daemon binding', () => {
  const root = path.resolve('core');
  const daemon = fs.readFileSync(path.join(root, 'daemon.mjs'), 'utf8');
  const bridge = fs.readFileSync(path.join(root, 'daemon/cdp-bridge.mjs'), 'utf8');
  const runtime = fs.readFileSync(path.join(root, 'runtime/78-message-bookmarks.js'), 'utf8');
  const settings = fs.readFileSync(path.join(root, 'runtime/75-settings-ui.js'), 'utf8');
  assert.match(daemon, /createMessageBookmarkStore/);
  assert.match(bridge, /__agMessageBookmarks/);
  assert.match(runtime, /data-testid="user-message"/);
  assert.match(runtime, /cascade-system-message-toolbar/);
  assert.match(runtime, /__agMessageBookmarks/);
  assert.match(settings, /Message Bookmarks & Export/);
  assert.match(settings, /data-bookmark-export-md/);
});
