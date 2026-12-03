import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_ENTRIES = 100;
const MAX_SNAPSHOT_BYTES = 262144;
const MANAGED_KEYS = Object.freeze([
  'enabled', 'channel', 'preset', 'locale', 'telemetryLayout', 'telemetryCacheMode',
  'commandPaletteShortcut', 'commandShortcuts', 'contextLimit', 'manualContextLimit',
  'fallbackContextLimit', 'promptSuggestionModel', 'modules', 'sshHosts',
  'themeVars', 'selectors', 'allowedOrigins'
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function stableStringify(value) {
  return JSON.stringify(stable(value));
}

function managedConfig(config = {}) {
  const source = config && typeof config === 'object' && !Array.isArray(config) ? config : {};
  const output = {};
  for (const key of MANAGED_KEYS) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      try { output[key] = clone(source[key]); } catch {}
    }
  }
  return output;
}

function changedKeys(before, after) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => stableStringify(before[key]) !== stableStringify(after[key])).sort();
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('History entry is invalid');
  const snapshot = managedConfig(raw.snapshot);
  if (!Object.keys(snapshot).length) throw new TypeError('History snapshot is empty');
  if (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') > MAX_SNAPSHOT_BYTES) {
    throw new RangeError('History snapshot exceeds the size limit');
  }
  return {
    id: String(raw.id || crypto.randomUUID()).slice(0, 80),
    createdAt: String(raw.createdAt || new Date().toISOString()).slice(0, 40),
    source: String(raw.source || 'settings').slice(0, 40),
    summary: Array.isArray(raw.summary) ? raw.summary.map((key) => String(key).slice(0, 64)).slice(0, 40) : [],
    snapshot
  };
}

function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Configuration history document is invalid');
  if (raw.version !== undefined && raw.version !== 1) throw new TypeError('Unsupported configuration history version');
  if (!Array.isArray(raw.entries) || raw.entries.length > MAX_ENTRIES) throw new TypeError('Configuration history entries are invalid');
  const entries = [];
  const ids = new Set();
  for (const item of raw.entries) {
    const entry = normalizeEntry(item);
    if (ids.has(entry.id)) throw new TypeError('Configuration history contains duplicate IDs');
    ids.add(entry.id);
    entries.push(entry);
  }
  return { version: 1, entries };
}

function atomicWrite(filePath, document) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temp = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  try {
    fs.writeFileSync(temp, JSON.stringify(document, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(temp, filePath);
  } catch (error) {
    try { fs.rmSync(temp, { force: true }); } catch {}
    throw error;
  }
}

export function createConfigurationHistoryStore({ filePath }) {
  if (!filePath || typeof filePath !== 'string') throw new TypeError('filePath is required');

  function read() {
    if (!fs.existsSync(filePath)) return { version: 1, entries: [] };
    try {
      return normalizeDocument(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch (error) {
      throw new Error(`Configuration history was not changed because the file is invalid: ${error.message}`);
    }
  }

  function persist(document) {
    atomicWrite(filePath, document);
    return { ok: true, entries: document.entries };
  }

  function record({ before = {}, after = {}, source = 'settings', force = false } = {}) {
    const previous = managedConfig(before);
    const snapshot = managedConfig(after);
    const summary = changedKeys(previous, snapshot);
    if (!Object.keys(snapshot).length) return { ok: false, error: 'No managed configuration to snapshot' };
    if (!force && summary.length === 0) return { ok: true, changed: false, entries: read().entries };
    const document = read();
    const encoded = JSON.stringify(snapshot);
    if (Buffer.byteLength(encoded, 'utf8') > MAX_SNAPSHOT_BYTES) return { ok: false, error: 'Configuration snapshot exceeds the size limit' };
    const latest = document.entries[0];
    if (!force && latest && stableStringify(latest.snapshot) === stableStringify(snapshot)) {
      return { ok: true, changed: false, entries: document.entries };
    }
    const entry = normalizeEntry({
      id: crypto.randomUUID(), createdAt: new Date().toISOString(),
      source, summary: summary.length ? summary : ['manual snapshot'], snapshot
    });
    document.entries.unshift(entry);
    document.entries = document.entries.slice(0, MAX_ENTRIES);
    return { ...persist(document), changed: true, entry };
  }

  function list() {
    const document = read();
    return {
      ok: true,
      entries: document.entries.map(({ id, createdAt, source, summary }) => ({ id, createdAt, source, summary }))
    };
  }

  function get(id) {
    const key = String(id || '');
    const entry = read().entries.find((item) => item.id === key);
    return entry ? { ok: true, entry } : { ok: false, error: 'Configuration history entry not found' };
  }

  function preview(id, currentConfig = {}) {
    const result = get(id);
    if (!result.ok) return result;
    const current = managedConfig(currentConfig);
    const changes = changedKeys(current, result.entry.snapshot).map((key) => ({
      key,
      current: current[key] ?? null,
      restore: result.entry.snapshot[key] ?? null
    }));
    return { ok: true, entry: { id: result.entry.id, createdAt: result.entry.createdAt, source: result.entry.source }, changes, patch: result.entry.snapshot };
  }

  function restorePatch(id) {
    const result = get(id);
    if (!result.ok) return result;
    return { ok: true, patch: result.entry.snapshot, entry: result.entry };
  }

  function handle(request = {}) {
    if (request.action === 'list') return list();
    if (request.action === 'snapshot') return record({
      before: request.config, after: request.config, source: 'manual', force: true
    });
    if (request.action === 'preview') return preview(request.id, request.currentConfig);
    if (request.action === 'restore') return restorePatch(request.id);
    return { ok: false, error: 'Unsupported configuration history action' };
  }

  return Object.freeze({ list, record, get, preview, restorePatch, handle, filePath });
}
