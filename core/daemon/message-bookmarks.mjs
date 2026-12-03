import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_BOOKMARKS = 2000;
const MAX_CONTENT = 50000;

function clean(value, max) {
  return String(value ?? '').replace(/\0/g, '').trim().slice(0, max);
}

function normalizeBookmark(raw, previous = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Bookmark must be an object');
  const conversationId = clean(raw.conversationId, 128);
  const role = clean(raw.role, 20);
  const content = String(raw.content ?? '').replace(/\0/g, '').trim();
  if (!conversationId) throw new TypeError('Conversation ID is required');
  if (!['user', 'assistant', 'system', 'tool'].includes(role)) throw new TypeError('Bookmark role is invalid');
  if (!content) throw new TypeError('Bookmark content is required');
  if (content.length > MAX_CONTENT) throw new RangeError('Bookmark content is too long');
  const messageIndex = Number.isInteger(raw.messageIndex) && raw.messageIndex >= 0 ? raw.messageIndex : 0;
  const now = new Date().toISOString();
  return {
    id: previous?.id || clean(raw.id, 80) || crypto.randomUUID(),
    conversationId,
    projectId: clean(raw.projectId, 128),
    role,
    messageIndex,
    title: clean(raw.title, 120),
    snippet: clean(raw.snippet || content, 500),
    content,
    createdAt: previous?.createdAt || now,
    updatedAt: now
  };
}

function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('Bookmark document is invalid');
  if (raw.version !== undefined && raw.version !== 1) throw new TypeError('Unsupported bookmark document version');
  if (!Array.isArray(raw.bookmarks) || raw.bookmarks.length > MAX_BOOKMARKS) throw new TypeError('Bookmark entries are invalid');
  const bookmarks = [];
  const ids = new Set();
  for (const item of raw.bookmarks) {
    const bookmark = normalizeBookmark(item);
    bookmark.createdAt = clean(item.createdAt, 40) || bookmark.createdAt;
    bookmark.updatedAt = clean(item.updatedAt, 40) || bookmark.updatedAt;
    if (ids.has(bookmark.id)) throw new TypeError('Bookmark document contains duplicate IDs');
    ids.add(bookmark.id);
    bookmarks.push(bookmark);
  }
  return { version: 1, bookmarks };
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

export function createMessageBookmarkStore({ filePath }) {
  if (!filePath || typeof filePath !== 'string') throw new TypeError('filePath is required');

  function read() {
    if (!fs.existsSync(filePath)) return { version: 1, bookmarks: [] };
    try {
      return normalizeDocument(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch (error) {
      throw new Error(`Bookmark data was not changed because the file is invalid: ${error.message}`);
    }
  }

  function persist(document) {
    atomicWrite(filePath, document);
    return { ok: true, bookmarks: document.bookmarks };
  }

  function list({ query = '', conversationId = '' } = {}) {
    const q = clean(query, 200).toLocaleLowerCase();
    const cid = clean(conversationId, 128);
    const bookmarks = read().bookmarks.filter((item) =>
      (!cid || item.conversationId === cid) &&
      (!q || [item.title, item.snippet, item.content, item.role].join('\n').toLocaleLowerCase().includes(q))
    );
    return { ok: true, bookmarks };
  }

  function save(raw) {
    const document = read();
    try {
      const candidate = normalizeBookmark(raw);
      const index = document.bookmarks.findIndex((item) =>
        item.id === candidate.id ||
        (item.conversationId === candidate.conversationId &&
         item.role === candidate.role &&
         item.messageIndex === candidate.messageIndex)
      );
      if (index < 0 && document.bookmarks.length >= MAX_BOOKMARKS) {
        return { ok: false, error: 'Bookmark limit reached' };
      }
      const previous = index >= 0 ? document.bookmarks[index] : null;
      const bookmark = normalizeBookmark(raw, previous);
      if (index >= 0) document.bookmarks[index] = bookmark;
      else document.bookmarks.unshift(bookmark);
      return persist(document);
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }

  function remove(id) {
    const document = read();
    const key = clean(id, 80);
    const next = document.bookmarks.filter((item) => item.id !== key);
    if (next.length === document.bookmarks.length) return { ok: false, error: 'Bookmark not found' };
    document.bookmarks = next;
    return persist(document);
  }

  function exportItems({ format = 'markdown', ids = [] } = {}) {
    const document = read();
    const selected = Array.isArray(ids) && ids.length
      ? document.bookmarks.filter((item) => ids.includes(item.id))
      : document.bookmarks;
    if (format === 'json') {
      return { ok: true, format, content: JSON.stringify({ version: 1, bookmarks: selected }, null, 2) };
    }
    if (format !== 'markdown') return { ok: false, error: 'Unsupported export format' };
    const content = selected.map((item) =>
      `## ${item.title || item.role + ' message'}\n\n- Conversation: ${item.conversationId}\n- Role: ${item.role}\n- Saved: ${item.createdAt}\n\n${item.content}`
    ).join('\n\n---\n\n');
    return { ok: true, format, content };
  }

  function handle(request = {}) {
    if (request.action === 'list') return list(request);
    if (request.action === 'save') return save(request.bookmark);
    if (request.action === 'delete') return remove(request.id);
    if (request.action === 'export') return exportItems(request);
    return { ok: false, error: 'Unsupported bookmark action' };
  }

  return Object.freeze({ list, save, remove, exportItems, handle, filePath });
}
