import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_ITEMS = 500;
const MAX_TITLE = 120;
const MAX_CONTENT = 20000;
const MAX_TAGS = 12;

function cleanText(value, max) {
  return String(value ?? '').replace(/\0/g, '').trim().slice(0, max);
}

function normalizePrompt(raw, previous = null, now = new Date().toISOString()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new TypeError('Prompt must be an object');
  }
  const title = cleanText(raw.title, MAX_TITLE);
  const content = String(raw.content ?? '').replace(/\0/g, '').trim();
  if (!title) throw new TypeError('Prompt title is required');
  if (!content) throw new TypeError('Prompt content is required');
  if (content.length > MAX_CONTENT) throw new RangeError('Prompt content is too long');
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.map((tag) => cleanText(tag, 32)).filter(Boolean))].slice(0, MAX_TAGS)
    : [];
  return {
    id: previous?.id || cleanText(raw.id, 80) || crypto.randomUUID(),
    title,
    content,
    category: cleanText(raw.category || 'ทั่วไป', 60) || 'ทั่วไป',
    tags,
    createdAt: previous?.createdAt || now,
    updatedAt: now
  };
}

function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Prompt library document is invalid');
  if (raw.version !== undefined && raw.version !== 1) throw new TypeError('Unsupported prompt library version');
  if (!Array.isArray(raw.prompts) || raw.prompts.length > MAX_ITEMS) throw new TypeError('Prompt library entries are invalid');
  const prompts = [];
  const ids = new Set();
  for (const item of raw.prompts) {
    const normalized = normalizePrompt(item);
    normalized.createdAt = cleanText(item.createdAt, 40) || normalized.createdAt;
    normalized.updatedAt = cleanText(item.updatedAt, 40) || normalized.updatedAt;
    if (ids.has(normalized.id)) throw new TypeError('Prompt library contains duplicate IDs');
    ids.add(normalized.id);
    prompts.push(normalized);
  }
  return { version: 1, prompts };
}

function atomicWrite(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(value, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(tempPath, filePath);
  } catch (error) {
    try { fs.rmSync(tempPath, { force: true }); } catch {}
    throw error;
  }
}

export function createPromptLibraryStore({ filePath }) {
  if (!filePath || typeof filePath !== 'string') throw new TypeError('filePath is required');

  function read() {
    if (!fs.existsSync(filePath)) return { version: 1, prompts: [] };
    try {
      return normalizeDocument(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch (error) {
      throw new Error(`Prompt library could not be read; original data was preserved: ${error.message}`);
    }
  }

  function persist(document) {
    atomicWrite(filePath, document);
    return { ok: true, prompts: document.prompts };
  }

  function list({ query = '', category = '' } = {}) {
    const q = cleanText(query, 200).toLocaleLowerCase();
    const c = cleanText(category, 60);
    const prompts = read().prompts.filter((item) => {
      if (c && c !== 'ทั้งหมด' && item.category !== c) return false;
      if (!q) return true;
      return [item.title, item.content, item.category, ...item.tags]
        .join('\n').toLocaleLowerCase().includes(q);
    });
    return { ok: true, prompts };
  }

  function save(raw) {
    const document = read();
    const index = document.prompts.findIndex((item) => item.id === raw?.id);
    if (index < 0 && document.prompts.length >= MAX_ITEMS) {
      return { ok: false, error: 'Prompt library limit reached' };
    }
    try {
      const prompt = normalizePrompt(raw, index >= 0 ? document.prompts[index] : null);
      if (index >= 0) document.prompts[index] = prompt;
      else document.prompts.unshift(prompt);
      return persist(document);
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }

  function remove(id) {
    const key = cleanText(id, 80);
    if (!key) return { ok: false, error: 'Prompt ID is required' };
    const document = read();
    const next = document.prompts.filter((item) => item.id !== key);
    if (next.length === document.prompts.length) return { ok: false, error: 'Prompt not found' };
    document.prompts = next;
    return persist(document);
  }

  function importItems(items, { replace = false } = {}) {
    if (!Array.isArray(items)) return { ok: false, error: 'Import must contain a prompts array' };
    if (items.length > MAX_ITEMS) return { ok: false, error: 'Import exceeds the item limit' };
    const document = replace ? { version: 1, prompts: [] } : read();
    const byId = new Map(document.prompts.map((item) => [item.id, item]));
    try {
      for (const raw of items) {
        const previous = raw?.id ? byId.get(String(raw.id)) : null;
        const item = normalizePrompt(raw, previous);
        byId.set(item.id, item);
      }
      if (byId.size > MAX_ITEMS) return { ok: false, error: 'Prompt library limit reached' };
      document.prompts = [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return persist(document);
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }

  function handle(request = {}) {
    const action = String(request.action || 'list');
    if (action === 'list') return list(request);
    if (action === 'save') return save(request.prompt);
    if (action === 'delete') return remove(request.id);
    if (action === 'import') return importItems(request.prompts, { replace: request.replace === true });
    if (action === 'export') return { ok: true, document: read() };
    return { ok: false, error: 'Unsupported prompt library action' };
  }

  return Object.freeze({ list, save, remove, importItems, handle, filePath });
}
