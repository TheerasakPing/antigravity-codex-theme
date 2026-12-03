(() => {
  const GLOBAL_KEY = '__agMessageBookmarkRuntime';
  try { window[GLOBAL_KEY]?.destroy?.(); } catch {}
  const thai = (boot.userConfig?.locale || boot.locale || 'th-TH') === 'th-TH';
  const pending = new Map();
  const bookmarks = new Map();
  let observer = null;
  let scanQueued = false;
  let destroyed = false;

  function request(action, payload = {}) {
    return new Promise((resolve) => {
      const reqId = (window.crypto?.randomUUID && window.crypto.randomUUID()) || ('bm-' + Date.now() + '-' + Math.random().toString(16).slice(2));
      const timer = window.setTimeout(() => {
        pending.delete(reqId);
        resolve({ ok: false, error: 'Bookmark request timed out' });
      }, 10000);
      pending.set(reqId, { resolve, timer });
      if (typeof window.__agMessageBookmarks !== 'function') {
        window.clearTimeout(timer);
        pending.delete(reqId);
        resolve({ ok: false, error: 'Bookmark service unavailable' });
        return;
      }
      try {
        window.__agMessageBookmarks(JSON.stringify({ reqId, action, ...payload }));
      } catch (error) {
        window.clearTimeout(timer);
        pending.delete(reqId);
        resolve({ ok: false, error: String(error?.message || error) });
      }
    });
  }

  window.__ag_on_message_bookmarks_response = (reqId, payload) => {
    const item = pending.get(String(reqId));
    if (!item) return;
    pending.delete(String(reqId));
    window.clearTimeout(item.timer);
    item.resolve(payload || { ok: false, error: 'Empty bookmark response' });
  };

  function getConversationContext() {
    const view = document.querySelector('[data-testid="conversation-view"]');
    let conversationId = view?.getAttribute('data-cascade-id') || '';
    let projectId = '';
    try {
      const url = new URL(window.location.href);
      projectId = url.searchParams.get('project') || '';
      if (!conversationId) conversationId = url.pathname.match(/\/c\/([^/?#]+)/)?.[1] || '';
    } catch {}
    return { conversationId, projectId, view };
  }

  function getMessageData(root, role, messageIndex, context) {
    const contentNode = role === 'user'
      ? root.querySelector('[data-testid="user-message-content"]') || root
      : root.querySelector('[data-markdown-root], .markdown, .prose') ||
        root.parentElement?.querySelector('[data-markdown-root], .markdown, .prose');
    const content = String(contentNode?.innerText || '').trim().slice(0, 50000);
    if (!content || !context.conversationId) return null;
    const firstLine = content.split(/\r?\n/, 1)[0].trim();
    return {
      conversationId: context.conversationId,
      projectId: context.projectId,
      role,
      messageIndex,
      title: firstLine.slice(0, 120),
      content
    };
  }

  function keyFor(item) {
    return [item.conversationId, item.role, item.messageIndex].join('|');
  }

  function updateButton(button, saved) {
    button.textContent = saved ? (thai ? 'บันทึกแล้ว' : 'Saved') : (thai ? 'บันทึก' : 'Bookmark');
    button.classList.toggle('is-saved', Boolean(saved));
    button.setAttribute('aria-pressed', saved ? 'true' : 'false');
  }

  async function toggleBookmark(button, item) {
    const key = keyFor(item);
    const existing = bookmarks.get(key);
    button.disabled = true;
    if (existing) {
      const result = await request('delete', { id: existing.id });
      if (result.ok) bookmarks.delete(key);
      else button.title = result.error || 'Could not remove bookmark';
    } else {
      const result = await request('save', { bookmark: item });
      if (result.ok) {
        const saved = (result.bookmarks || []).find((entry) => keyFor(entry) === key);
        if (saved) bookmarks.set(key, saved);
      } else {
        button.title = result.error || 'Could not save bookmark';
      }
    }
    button.disabled = false;
    updateButton(button, bookmarks.has(key));
  }

  function attachButton(root, role, item) {
    let button = root.querySelector('.ag-message-bookmark-btn');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'ag-message-bookmark-btn';
      button.setAttribute('data-ag-message-bookmark', '1');
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const latest = getMessageData(root, role, button.__agItem?.messageIndex ?? item.messageIndex, getConversationContext());
        if (latest) toggleBookmark(button, latest);
      });
      const actions = role === 'user' ? root.querySelector('[data-testid="user-message-actions"]') : null;
      (actions || root).appendChild(button);
    }
    button.__agItem = item;
    updateButton(button, bookmarks.has(keyFor(item)));
  }

  function scan() {
    if (destroyed) return;
    const context = getConversationContext();
    if (!context.view || !context.conversationId) return;
    const roots = [...context.view.querySelectorAll('[data-testid="user-message"], [data-testid="cascade-system-message-toolbar"]')];
    roots.forEach((root, index) => {
      const role = root.getAttribute('data-testid') === 'user-message' ? 'user' : 'assistant';
      const item = getMessageData(root, role, index, context);
      if (item) attachButton(root, role, item);
    });
  }

  function scheduleScan() {
    if (scanQueued || destroyed) return;
    scanQueued = true;
    window.requestAnimationFrame(() => {
      scanQueued = false;
      scan();
    });
  }

  async function loadBookmarks() {
    const result = await request('list');
    if (!result.ok || destroyed) return;
    bookmarks.clear();
    for (const item of result.bookmarks || []) bookmarks.set(keyFor(item), item);
    scan();
  }

  observer = new MutationObserver(scheduleScan);
  observer.observe(document.body, { childList: true, subtree: true });
  scan();
  loadBookmarks();

  window[GLOBAL_KEY] = {
    refresh: loadBookmarks,
    destroy() {
      destroyed = true;
      observer?.disconnect();
      for (const [id, item] of pending) {
        window.clearTimeout(item.timer);
        item.resolve({ ok: false, error: 'Bookmark runtime reloaded' });
        pending.delete(id);
      }
      document.querySelectorAll('.ag-message-bookmark-btn').forEach((button) => button.remove());
      if (window.__ag_on_message_bookmarks_response) delete window.__ag_on_message_bookmarks_response;
    }
  };
})();
