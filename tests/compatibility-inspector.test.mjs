import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectModuleCompatibility } from '../core/daemon/compatibility-inspector.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('compatibility inspector validates the repository, enabled modules and sparse-checkout paths', () => {
  const report = inspectModuleCompatibility({ rootDir: ROOT, userDir: path.join(ROOT, 'user'), nodeVersion: '24.19.0' });
  assert.equal(report.ok, true, JSON.stringify(report.checks.filter((item) => item.severity === 'error'), null, 2));
  assert.ok(report.summary.total >= 15);
  assert.equal(report.summary.errors, 0);
  assert.ok(report.checks.some((item) => item.id === 'sparse-checkout-coverage' && item.severity === 'ok'));
});

test('compatibility inspector detects missing files for enabled modules without changing the installation', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-compat-inspector-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(ROOT, 'core'), path.join(dir, 'core'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'));
  fs.cpSync(path.join(ROOT, 'user'), path.join(dir, 'user'), { recursive: true });
  const missing = path.join(dir, 'core', 'daemon', 'sqlite-metrics.mjs');
  const beforeManifest = fs.readFileSync(path.join(dir, 'core', 'manifest.json'), 'utf8');
  fs.rmSync(missing, { force: true });
  const report = inspectModuleCompatibility({ rootDir: dir, userDir: path.join(dir, 'user'), nodeVersion: '24.19.0' });
  assert.equal(report.ok, false);
  assert.ok(report.checks.some((item) => item.id === 'module-metrics' && item.severity === 'error'));
  assert.equal(fs.existsSync(missing), false);
  assert.equal(fs.readFileSync(path.join(dir, 'core', 'manifest.json'), 'utf8'), beforeManifest);
});

test('compatibility inspector warns on malformed local user data but never repairs it automatically', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-compat-user-data-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.cpSync(path.join(ROOT, 'core'), path.join(dir, 'core'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(dir, 'package.json'));
  const userDir = path.join(dir, 'user');
  fs.mkdirSync(userDir, { recursive: true });
  const corrupt = path.join(userDir, 'bookmarks.json');
  fs.writeFileSync(corrupt, '{not-json', 'utf8');
  const report = inspectModuleCompatibility({ rootDir: dir, userDir, nodeVersion: '24.19.0' });
  assert.equal(report.checks.find((item) => item.id === 'user-data-bookmarks')?.severity, 'warning');
  assert.equal(fs.readFileSync(corrupt, 'utf8'), '{not-json');
});

test('compatibility inspector is integrated with Doctor and the live Settings UI binding', () => {
  const install = fs.readFileSync(path.join(ROOT, 'install.mjs'), 'utf8');
  const daemon = fs.readFileSync(path.join(ROOT, 'core/daemon.mjs'), 'utf8');
  const bridge = fs.readFileSync(path.join(ROOT, 'core/daemon/cdp-bridge.mjs'), 'utf8');
  const ui = fs.readFileSync(path.join(ROOT, 'core/runtime/75-settings-ui.js'), 'utf8');
  assert.match(install, /inspectModuleCompatibility/);
  assert.match(daemon, /compatibilityInspector/);
  assert.match(bridge, /__agCompatibilityInspect/);
  assert.match(ui, /Module Compatibility Inspector/);
  assert.match(ui, /data-compatibility-run/);
});
