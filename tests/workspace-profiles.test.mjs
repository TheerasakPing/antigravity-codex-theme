import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWorkspaceProfileStore } from '../core/daemon/workspace-profiles.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-workspace-profiles-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'user', 'workspace-profiles.json');
}

test('workspace profiles persist and expose only whitelisted configuration fields', (t) => {
  const filePath = fixture(t);
  const store = createWorkspaceProfileStore({ filePath });
  const result = store.save({
    name: 'Thai coding',
    projectId: 'project_123',
    config: { locale: 'th-TH', preset: 'codex-dark', telemetryLayout: 'detailed', unknown: 'blocked' }
  });
  assert.equal(result.ok, true);
  assert.equal(result.profiles[0].config.locale, 'th-TH');
  assert.equal(result.profiles[0].config.preset, 'codex-dark');
  assert.equal(Object.hasOwn(result.profiles[0].config, 'unknown'), false);
  assert.equal(createWorkspaceProfileStore({ filePath }).list().profiles.length, 1);
});

test('workspace profiles update in place while retaining identity and creation time', (t) => {
  const store = createWorkspaceProfileStore({ filePath: fixture(t) });
  const first = store.save({ name: 'Default', config: { locale: 'en' } }).profiles[0];
  const updated = store.save({ id: first.id, name: 'Default v2', config: { locale: 'th-TH' } }).profiles[0];
  assert.equal(updated.id, first.id);
  assert.equal(updated.createdAt, first.createdAt);
  assert.equal(updated.name, 'Default v2');
  assert.equal(updated.config.locale, 'th-TH');
});

test('workspace profile activation returns the selected configuration and can be cleared', (t) => {
  const store = createWorkspaceProfileStore({ filePath: fixture(t) });
  const profile = store.save({ name: 'Docs', config: { locale: 'th-TH', telemetryCacheMode: 'step' } }).profiles[0];
  const active = store.activate(profile.id);
  assert.equal(active.activeProfileId, profile.id);
  assert.equal(active.profile.name, 'Docs');
  assert.deepEqual(active.config, { locale: 'th-TH', telemetryCacheMode: 'step' });
  assert.equal(store.activate('').activeProfileId, '');
});

test('workspace profiles reject invalid names and project IDs without writing', (t) => {
  const store = createWorkspaceProfileStore({ filePath: fixture(t) });
  assert.equal(store.save({ name: ' ' }).ok, false);
  assert.equal(store.save({ name: 'Invalid', projectId: '../secret' }).ok, false);
  assert.equal(store.list().profiles.length, 0);
});

test('workspace profile deletion clears the active profile only when needed', (t) => {
  const store = createWorkspaceProfileStore({ filePath: fixture(t) });
  const a = store.save({ name: 'A' }).profiles[0];
  const b = store.save({ name: 'B' }).profiles[0];
  store.activate(a.id);
  assert.equal(store.remove(b.id).activeProfileId, a.id);
  assert.equal(store.remove(a.id).activeProfileId, '');
  assert.equal(store.list().profiles.length, 0);
});

test('workspace profile search and malformed-file protection preserve existing data', (t) => {
  const filePath = fixture(t);
  const store = createWorkspaceProfileStore({ filePath });
  store.save({ name: 'Studio', projectId: 'studio-project' });
  assert.equal(store.list({ query: 'studio' }).profiles.length, 1);
  fs.writeFileSync(filePath, '{invalid', 'utf8');
  assert.throws(() => store.save({ name: 'Do not overwrite' }), /data was not changed/);
  assert.equal(fs.readFileSync(filePath, 'utf8'), '{invalid');
});

test('workspace profiles are connected to the current Antigravity project context and settings patch', () => {
  const root = path.resolve('core');
  const daemon = fs.readFileSync(path.join(root, 'daemon.mjs'), 'utf8');
  const bridge = fs.readFileSync(path.join(root, 'daemon/cdp-bridge.mjs'), 'utf8');
  const paths = fs.readFileSync(path.join(root, 'daemon/paths.mjs'), 'utf8');
  const ui = fs.readFileSync(path.join(root, 'runtime/75-settings-ui.js'), 'utf8');
  assert.match(daemon, /createWorkspaceProfileStore/);
  assert.match(bridge, /__agWorkspaceProfiles/);
  assert.match(bridge, /workspaceProfiles\.handle\(req\)/);
  assert.match(paths, /patch\.preset === 'codex-pure-white'/);
  assert.match(ui, /searchParams\.get\('project'\)/);
  assert.match(ui, /data-profile-apply/);
  assert.match(ui, /__agUpdateSettings/);
});
