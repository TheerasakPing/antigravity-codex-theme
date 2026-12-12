import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizeTelemetryHtml } from '../core/daemon/telemetry-renderer.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const source = read('core/i18n.json'); const thai = read('core/locales/th-TH.json');
function duplicateKeys(obj) { const seen = new Set(), out = []; for (const key of Object.keys(obj)) { const norm = key.toLowerCase(); if (seen.has(norm)) out.push(key); seen.add(norm); } return out; }
function placeholders(value) { return [...String(value).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(m => m[1]).sort(); }
test('source dictionary has no case-insensitive duplicate keys or identity entries', () => { assert.deepEqual(duplicateKeys(source), []); assert.deepEqual(Object.entries(source).filter(([k,v]) => k === v && k !== 'Worktree'), []); });
test('Thai locale has no duplicate keys and covers every source key', () => { assert.deepEqual(duplicateKeys(thai), []); assert.deepEqual(Object.keys(source).filter(k => typeof thai[k] !== 'string' || !thai[k].trim()), []); });
test('Thai locale preserves interpolation placeholders', () => { assert.deepEqual(Object.keys(source).filter(k => placeholders(source[k]).join('|') !== placeholders(thai[k]).join('|')), []); });
test('new upstream and Phase 1-6 labels have Thai translations', () => { const required=['Model Quota','Quota','See Activity','Font','Command Palette','Quota & Usage Analytics','Sidebar Activity View','Usage & Analytics','Prompt Library & Template Manager','Workspace Profiles','Command Palette & Shortcut Manager','Message Bookmarks & Export','Module Compatibility Inspector','Configuration History']; for(const k of required) assert.match(thai[k], /[\u0E00-\u0E7F]/u, k); });
test('telemetry renderer translates upstream Chinese labels into Thai', () => { const input='\u751f\u6210\u901f\u5ea6 \u00b7 \u4e0a\u4e0b\u6587\u7a97\u53e3'; assert.match(localizeTelemetryHtml(input,'th-TH'), /[\u0E00-\u0E7F]/u); });
