import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createConfigurationHistoryStore } from '../core/daemon/configuration-history.mjs';
import { createBundleController } from '../core/daemon/paths.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-config-history-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'user', 'config-history.json');
}

const baseConfig = {
  locale: 'th-TH',
  preset: 'codex-pure-white',
  telemetryLayout: 'compact',
  modules: { theme: true, metrics: true },
  privateApiKey: 'must-not-be-snapshotted'
};

test('configuration history records managed snapshots and skips unchanged automatic updates', (t) => {
  const store = createConfigurationHistoryStore({ filePath: fixture(t) });
  const first = store.record({ before: {}, after: baseConfig, source: 'initial' });
  assert.equal(first.ok, true);
  assert.equal(first.changed, true);
  const same = store.record({ before: baseConfig, after: baseConfig, source: 'settings' });
  assert.equal(same.changed, false);
  assert.equal(store.list().entries.length, 1);
});

test('configuration history previews differences and restores only managed keys', (t) => {
  const store = createConfigurationHistoryStore({ filePath: fixture(t) });
  const first = store.record({ before: {}, after: baseConfig, source: 'initial', force: true }).entry;
  const current = { ...baseConfig, locale: 'en', preset: 'codex-dark', privateApiKey: 'new-secret' };
  const preview = store.preview(first.id, current);
  assert.equal(preview.ok, true);
  assert.deepEqual(preview.changes.map((item) => item.key), ['locale', 'preset']);
  const restore = store.restorePatch(first.id);
  assert.equal(restore.ok, true);
  assert.equal(restore.patch.locale, 'th-TH');
  assert.equal(restore.patch.preset, 'codex-pure-white');
  assert.equal(Object.hasOwn(restore.patch, 'privateApiKey'), false);
});

test('configuration history keeps before and after snapshots for safe rollback', (t) => {
  const store = createConfigurationHistoryStore({ filePath: fixture(t) });
  store.record({ before: baseConfig, after: baseConfig, source: 'before-update', force: true });
  const next = { ...baseConfig, locale: 'en' };
  store.record({ before: baseConfig, after: next, source: 'settings' });
  const entries = store.list().entries;
  assert.equal(entries.length, 2);
  assert.equal(entries[0].summary.includes('locale'), true);
  assert.equal(entries[1].summary[0], 'manual snapshot');
});

test('configuration history deduplicates repeated snapshots and caps retention at 100 entries', (t) => {
  const store = createConfigurationHistoryStore({ filePath: fixture(t) });
  const config = { ...baseConfig };
  for (let i = 0; i < 105; i++) {
    store.record({ before: {}, after: { ...config, telemetryLayout: i % 2 ? 'compact' : 'detailed', contextLimit: i }, source: 'test', force: true });
  }
  assert.equal(store.list().entries.length, 100);
});

test('configuration history preserves malformed existing files instead of overwriting them', (t) => {
  const filePath = fixture(t);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, '{broken', 'utf8');
  const store = createConfigurationHistoryStore({ filePath });
  assert.throws(() => store.record({ before: {}, after: baseConfig }), /history was not changed/);
  assert.equal(fs.readFileSync(filePath, 'utf8'), '{broken');
});

test('configuration history validates schema, snapshot size and unsupported actions', (t) => {
  const store = createConfigurationHistoryStore({ filePath: fixture(t) });
  assert.equal(store.handle({ action: 'unsupported' }).ok, false);
  const huge = { ...baseConfig, themeVars: { value: 'x'.repeat(300000) } };
  assert.equal(store.record({ before: {}, after: huge, force: true }).ok, false);
  assert.equal(store.list().entries.length, 0);
});

test('bundle controller records config changes and restores managed settings without touching unknown user fields', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-config-controller-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const userDir = path.join(dir, 'user');
  fs.mkdirSync(userDir, { recursive: true });
  const initial = { ...baseConfig, locale: 'th-TH', privateApiKey: 'keep-this-secret' };
  fs.writeFileSync(path.join(userDir, 'config.json'), JSON.stringify(initial, null, 2), 'utf8');
  const history = createConfigurationHistoryStore({ filePath: path.join(userDir, 'config-history.json') });
  const controller = createBundleController({ userDir, historyStore: history });
  const changed = controller.updateUserConfig({ locale: 'en' });
  assert.equal(changed.ok, true);
  assert.equal(controller.getUserConfig().locale, 'en');
  assert.equal(controller.getUserConfig().privateApiKey, 'keep-this-secret');
  const entries = history.list().entries;
  assert.equal(entries.length, 2);
  const before = history.restorePatch(entries[1].id);
  assert.equal(controller.updateUserConfig(before.patch).ok, true);
  assert.equal(controller.getUserConfig().locale, 'th-TH');
  assert.equal(controller.getUserConfig().privateApiKey, 'keep-this-secret');
});

test('bundle controller refuses to overwrite malformed user config', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-config-invalid-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const userDir = path.join(dir, 'user');
  fs.mkdirSync(userDir, { recursive: true });
  const configPath = path.join(userDir, 'config.json');
  fs.writeFileSync(configPath, '{invalid', 'utf8');
  const controller = createBundleController({ userDir });
  const result = controller.updateUserConfig({ locale: 'en' });
  assert.equal(result.ok, false);
  assert.equal(fs.readFileSync(configPath, 'utf8'), '{invalid');
});
