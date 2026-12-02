import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeOverrideDict, sanitizeConfigPatch } from '../core/daemon/paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('locale config accepts only supported locale identifiers', () => {
  const current = { locale: 'zh-CN', modules: { i18n: true } };
  assert.equal(sanitizeConfigPatch(current, { locale: 'th-TH' }).locale, 'th-TH');
  assert.equal(sanitizeConfigPatch(current, { locale: 'en' }).locale, 'en');
  assert.equal(sanitizeConfigPatch(current, { locale: 'zh-CN' }).locale, 'zh-CN');
  assert.equal(sanitizeConfigPatch(current, { locale: 'th' }).locale, 'zh-CN');
  assert.equal(sanitizeConfigPatch(current, { locale: '../user/config.json' }).locale, 'zh-CN');
});

test('Thai locale dictionary is valid, non-empty, and contains native Thai labels', () => {
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/locales/th-TH.json'), 'utf8'));
  assert.ok(Object.keys(dict).length >= 1900, 'expected full Thai coverage for the base interface dictionary');
  assert.equal(typeof dict.Settings, 'string');
  assert.equal(dict.Settings, 'ตั้งค่า');
  assert.match(dict['Token Usage'], /Token/);
  assert.ok(Object.values(dict).every((value) => typeof value === 'string' && value.length > 0));
});

test('Thai locale translates core navigation and common developer-tool labels', () => {
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/locales/th-TH.json'), 'utf8'));
  for (const key of ['Workspace', 'Workspaces', 'Subagents', 'Skills', 'Plugins', 'Browser Subagent', 'Custom Agents', 'MCP Servers', 'Branch', 'Branches', 'Repositories', 'Organizations', 'Command Palette', 'Terminal', 'Environment', 'Telemetry', 'Coordinators', 'Channels', 'Commit', 'Push']) {
    assert.match(dict[key], /[\u0e00-\u0e7f]/, key + ' must have a Thai translation');
    assert.notEqual(dict[key], key, key + ' must not fall back to English');
  }
});

test('Thai overrides accept the same exact-key format as the Chinese override file', () => {
  const raw = { exact: { Settings: 'การตั้งค่า', Token: 'Token' }, _comment: 'ignored' };
  assert.deepEqual(normalizeOverrideDict(raw), { Settings: 'การตั้งค่า', Token: 'Token' });
});

test('locale selection does not mutate unrelated existing settings', () => {
  const current = { locale: 'zh-CN', telemetryLayout: 'detailed', modules: { i18n: true, metrics: true } };
  const next = sanitizeConfigPatch(current, { locale: 'th-TH' });
  assert.equal(next.locale, 'th-TH');
  assert.equal(next.telemetryLayout, 'detailed');
  assert.deepEqual(next.modules, { i18n: true, metrics: true });
});

test('Thai locale dictionary covers every source interface key', () => {
  const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8'));
  const thai = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/locales/th-TH.json'), 'utf8'));
  const missing = Object.keys(source).filter((key) => !Object.hasOwn(thai, key));
  assert.deepEqual(missing, [], 'every source UI string must have a Thai translation');
});

test('Thai translations preserve interpolation placeholders', () => {
  const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/i18n.json'), 'utf8'));
  const thai = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/locales/th-TH.json'), 'utf8'));
  const placeholders = (value) => (String(value).match(/\{[a-zA-Z0-9_]+\}|%[sdif]|\$\d+/g) || []).sort();
  for (const key of Object.keys(source)) {
    assert.deepEqual(placeholders(thai[key]), placeholders(key), `placeholder mismatch for: ${key}`);
  }
});

test('Thai runtime has locale-specific formatters for dynamic usage and accessibility text', () => {
  const runtime = fs.readFileSync(path.join(ROOT, 'core/runtime/60-i18n-engine.js'), 'utf8');
  assert.match(runtime, /boot\.locale === 'th-TH'/);
  assert.match(runtime, /translateQuota/);
  assert.match(runtime, /RE_WINDOW_LIMIT_COMBINED/);
  assert.match(runtime, /RE_ARIA_MODEL/);
  assert.match(runtime, /ตำแหน่งที่ Agent ทำงาน/);
});
