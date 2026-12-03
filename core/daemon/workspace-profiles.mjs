import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_PROFILES = 100;
const VALID_LOCALES = new Set(['th-TH', 'en', 'zh-CN']);
const VALID_PRESETS = new Set(['codex-pure-white', 'codex-dark']);
const VALID_LAYOUTS = new Set(['compact', 'detailed']);
const VALID_CACHE = new Set(['session', 'step']);
const VALID_MODULES = new Set([
  'theme', 'i18n', 'metrics', 'promptSuggestions', 'sshRemote',
  'deadlockHealer', 'zoomShortcuts', 'cdpAutoRelaunch', 'customCss', 'customJs'
]);

function text(value, max) {
  return String(value ?? '').replace(/\0/g, '').trim().slice(0, max);
}

function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const config = {};
  if (VALID_LOCALES.has(source.locale)) config.locale = source.locale;
  if (VALID_PRESETS.has(source.preset)) config.preset = source.preset;
  if (VALID_LAYOUTS.has(source.telemetryLayout)) config.telemetryLayout = source.telemetryLayout;
  if (VALID_CACHE.has(source.telemetryCacheMode)) config.telemetryCacheMode = source.telemetryCacheMode;
  if (typeof source.promptSuggestionModel === 'string' && /^[a-zA-Z0-9._:/-]{2,80}$/.test(source.promptSuggestionModel)) {
    config.promptSuggestionModel = source.promptSuggestionModel;
  }
  if (source.modules && typeof source.modules === 'object' && !Array.isArray(source.modules)) {
    config.modules = Object.fromEntries(Object.entries(source.modules)
      .filter(([key, value]) => VALID_MODULES.has(key) && typeof value === 'boolean'));
  }
  return config;
}

function normalizeProfile(raw, previous = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Profile must be an object');
  const name = text(raw.name, 80);
  if (!name) throw new TypeError('Profile name is required');
  const projectId = text(raw.projectId, 128);
  if (projectId && !/^[a-zA-Z0-9_-]+$/.test(projectId)) throw new TypeError('Project ID is invalid');
  const now = new Date().toISOString();
  return {
    id: previous?.id || text(raw.id, 80) || crypto.randomUUID(),
    name,
    projectId,
    config: normalizeConfig(raw.config),
    createdAt: previous?.createdAt || now,
    updatedAt: now
  };
}

function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Workspace profile document is invalid');
  if (raw.version !== undefined && raw.version !== 1) throw new TypeError('Unsupported workspace profile version');
  if (!Array.isArray(raw.profiles) || raw.profiles.length > MAX_PROFILES) throw new TypeError('Workspace profile entries are invalid');
  const profiles = [];
  const ids = new Set();
  for (const item of raw.profiles) {
    const profile = normalizeProfile(item);
    profile.createdAt = text(item.createdAt, 40) || profile.createdAt;
    profile.updatedAt = text(item.updatedAt, 40) || profile.updatedAt;
    if (ids.has(profile.id)) throw new TypeError('Workspace profile contains duplicate IDs');
    ids.add(profile.id);
    profiles.push(profile);
  }
  const activeProfileId = ids.has(raw.activeProfileId) ? raw.activeProfileId : '';
  return { version: 1, activeProfileId, profiles };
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

export function createWorkspaceProfileStore({ filePath }) {
  if (!filePath || typeof filePath !== 'string') throw new TypeError('filePath is required');

  function read() {
    if (!fs.existsSync(filePath)) return { version: 1, activeProfileId: '', profiles: [] };
    try {
      return normalizeDocument(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch (error) {
      throw new Error(`Workspace profile data was not changed because the file is invalid: ${error.message}`);
    }
  }

  function persist(document) {
    atomicWrite(filePath, document);
    return { ok: true, activeProfileId: document.activeProfileId, profiles: document.profiles };
  }

  function list({ query = '' } = {}) {
    const q = text(query, 120).toLocaleLowerCase();
    const document = read();
    const profiles = document.profiles.filter((profile) =>
      !q || [profile.name, profile.projectId].join(' ').toLocaleLowerCase().includes(q)
    );
    return { ok: true, activeProfileId: document.activeProfileId, profiles };
  }

  function save(raw) {
    const document = read();
    const index = document.profiles.findIndex((profile) => profile.id === raw?.id);
    if (index < 0 && document.profiles.length >= MAX_PROFILES) return { ok: false, error: 'Workspace profile limit reached' };
    try {
      const profile = normalizeProfile(raw, index >= 0 ? document.profiles[index] : null);
      if (index >= 0) document.profiles[index] = profile;
      else document.profiles.unshift(profile);
      return persist(document);
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }

  function remove(id) {
    const document = read();
    const key = text(id, 80);
    const next = document.profiles.filter((profile) => profile.id !== key);
    if (next.length === document.profiles.length) return { ok: false, error: 'Workspace profile not found' };
    document.profiles = next;
    if (document.activeProfileId === key) document.activeProfileId = '';
    return persist(document);
  }

  function activate(id) {
    const document = read();
    const key = text(id, 80);
    if (key && !document.profiles.some((profile) => profile.id === key)) {
      return { ok: false, error: 'Workspace profile not found' };
    }
    document.activeProfileId = key;
    const profile = document.profiles.find((item) => item.id === key) || null;
    const saved = persist(document);
    return { ...saved, profile, config: profile?.config || {} };
  }

  function handle(request = {}) {
    if (request.action === 'list') return list(request);
    if (request.action === 'save') return save(request.profile);
    if (request.action === 'delete') return remove(request.id);
    if (request.action === 'activate') return activate(request.id);
    return { ok: false, error: 'Unsupported workspace profile action' };
  }

  return Object.freeze({ list, save, remove, activate, handle, filePath });
}
