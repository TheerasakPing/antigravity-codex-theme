(() => {
  const GLOBAL_KEY = '__agCommandPalette';
  try { window[GLOBAL_KEY]?.destroy?.(); } catch {}
  const config = (boot.userConfig && typeof boot.userConfig === 'object') ? boot.userConfig : {};
  const locale = config.locale || boot.locale || 'th-TH';
  const thai = locale === 'th-TH';
  const paletteShortcut = config.commandPaletteShortcut || 'Ctrl+Alt+P';
  const shortcuts = config.commandShortcuts && typeof config.commandShortcuts === 'object' ? config.commandShortcuts : {};
  let overlay = null;
  let input = null;
  let selectedIndex = 0;
  let filtered = [];
  let toast = null;

  const labels = {
    'toggle-theme': thai ? 'สลับธีมสว่าง / มืด' : 'Toggle light / dark theme',
    'toggle-telemetry-layout': thai ? 'สลับรูปแบบแถบสถานะ' : 'Toggle status bar layout',
    'toggle-cache-mode': thai ? 'สลับขอบเขตแคช' : 'Toggle telemetry cache scope',
    'toggle-i18n': thai ? 'เปิด / ปิด การแปลภาษา' : 'Toggle interface localization',
    'toggle-metrics': thai ? 'เปิด / ปิด Telemetry' : 'Toggle telemetry',
    'toggle-prompt-suggestions': thai ? 'เปิด / ปิด Prompt Suggestions' : 'Toggle prompt suggestions',
    'refresh-telemetry': thai ? 'รีเฟรชข้อมูล Telemetry' : 'Refresh telemetry data',
    'open-prompt-library': thai ? 'ไปที่คลัง Prompt' : 'Go to Prompt Library',
    'open-workspace-profiles': thai ? 'ไปที่ Workspace Profiles' : 'Go to Workspace Profiles'
  };

  const commands = Object.keys(labels).map((id) => ({ id, label: labels[id], shortcut: shortcuts[id] || '' }));
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );

  function parseShortcut(value) {
    const parts = String(value || '').split('+');
    return {
      ctrl: parts.includes('Ctrl'),
      alt: parts.includes('Alt'),
      shift: parts.includes('Shift'),
      key: (parts[parts.length - 1] || '').toUpperCase()
    };
  }

  function matches(event, value) {
    const shortcut = parseShortcut(value);
    return Boolean(shortcut.key) &&
      event.ctrlKey === shortcut.ctrl &&
      event.altKey === shortcut.alt &&
      event.shiftKey === shortcut.shift &&
      String(event.key || '').toUpperCase() === shortcut.key;
  }

  function applyPatch(patch) {
    if (typeof window.__agUpdateSettings !== 'function') {
      showToast(thai ? 'ยังเชื่อมต่อกับตัวจัดการการตั้งค่าไม่ได้' : 'Settings bridge is unavailable');
      return;
    }
    try {
      window.__agCommandPaletteNotice = thai ? 'บันทึกการตั้งค่าแล้ว' : 'Settings saved';
      window.__agUpdateSettings(JSON.stringify({ patch }));
    } catch {
      delete window.__agCommandPaletteNotice;
      showToast(thai ? 'บันทึกการตั้งค่าไม่สำเร็จ' : 'Could not update settings');
    }
  }

  function showToast(message) {
    if (toast) toast.remove();
    toast = document.createElement('div');
    toast.className = 'ag-command-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    const current = toast;
    window.setTimeout(() => { if (toast === current) { toast.remove(); toast = null; } }, 2200);
  }

  function runCommand(id) {
    const current = config;
    switch (id) {
      case 'toggle-theme':
        applyPatch({ preset: current.preset === 'codex-dark' ? 'codex-pure-white' : 'codex-dark' });
        break;
      case 'toggle-telemetry-layout':
        applyPatch({ telemetryLayout: current.telemetryLayout === 'detailed' ? 'compact' : 'detailed' });
        break;
      case 'toggle-cache-mode':
        applyPatch({ telemetryCacheMode: current.telemetryCacheMode === 'step' ? 'session' : 'step' });
        break;
      case 'toggle-i18n':
        applyPatch({ modules: { i18n: current.modules?.i18n === false } });
        break;
      case 'toggle-metrics':
        applyPatch({ modules: { metrics: current.modules?.metrics === false } });
        break;
      case 'toggle-prompt-suggestions':
        applyPatch({ modules: { promptSuggestions: current.modules?.promptSuggestions === false } });
        break;
      case 'refresh-telemetry':
        document.querySelector('#ag-s-manual-refresh')?.click();
        showToast(thai ? 'ส่งคำขอรีเฟรชแล้ว' : 'Refresh requested');
        break;
      case 'open-prompt-library':
        document.querySelector('.ag-prompt-library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
      case 'open-workspace-profiles':
        document.querySelector('.ag-workspace-profiles')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        break;
    }
    close();
  }

  function renderResults() {
    if (!overlay) return;
    const query = input.value.trim().toLocaleLowerCase();
    filtered = commands.filter((command) => command.label.toLocaleLowerCase().includes(query) || command.id.includes(query));
    selectedIndex = Math.min(selectedIndex, Math.max(0, filtered.length - 1));
    const list = overlay.querySelector('.ag-command-results');
    list.innerHTML = filtered.length ? filtered.map((command, index) =>
      '<button type="button" class="ag-command-item' + (index === selectedIndex ? ' is-selected' : '') +
      '" data-command-id="' + escapeHtml(command.id) + '">' +
      '<span>' + escapeHtml(command.label) + '</span>' +
      (command.shortcut ? '<kbd>' + escapeHtml(command.shortcut) + '</kbd>' : '') +
      '</button>'
    ).join('') : '<div class="ag-command-empty">' + (thai ? 'ไม่พบคำสั่ง' : 'No matching commands') + '</div>';
    list.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
  }

  function close() {
    if (overlay) overlay.remove();
    overlay = null;
    input = null;
    filtered = [];
  }

  function open() {
    if (overlay) { input.focus(); return; }
    overlay = document.createElement('div');
    overlay.className = 'ag-command-overlay';
    overlay.innerHTML =
      '<div class="ag-command-panel" role="dialog" aria-modal="true" aria-label="' +
      (thai ? 'ชุดคำสั่ง' : 'Command Palette') + '">' +
      '<div class="ag-command-search-wrap"><span>⌕</span><input class="ag-command-search" type="text" autocomplete="off" placeholder="' +
      (thai ? 'ค้นหาคำสั่ง...' : 'Search commands...') + '" /></div>' +
      '<div class="ag-command-results" role="listbox"></div>' +
      '<div class="ag-command-footer">' + (thai ? '↑↓ เลือก · Enter เรียกใช้ · Esc ปิด' : '↑↓ Navigate · Enter Run · Esc Close') +
      ' <kbd>' + escapeHtml(paletteShortcut) + '</kbd></div></div>';
    document.body.appendChild(overlay);
    input = overlay.querySelector('.ag-command-search');
    input.addEventListener('input', () => { selectedIndex = 0; renderResults(); });
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) { close(); return; }
      const button = event.target.closest('[data-command-id]');
      if (button) runCommand(button.getAttribute('data-command-id'));
    });
    renderResults();
    input.focus();
  }

  function onKeyDown(event) {
    if (overlay) {
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        selectedIndex = (selectedIndex + (event.key === 'ArrowDown' ? 1 : -1) + filtered.length) % Math.max(filtered.length, 1);
        renderResults();
        return;
      }
      if (event.key === 'Enter' && filtered[selectedIndex]) {
        event.preventDefault();
        runCommand(filtered[selectedIndex].id);
        return;
      }
    } else if (matches(event, paletteShortcut)) {
      event.preventDefault();
      open();
      return;
    } else {
      const target = event.target;
      const editing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (editing) return;
      const command = commands.find((item) => item.shortcut && matches(event, item.shortcut));
      if (command) { event.preventDefault(); runCommand(command.id); }
    }
  }

  document.addEventListener('keydown', onKeyDown, true);
  window[GLOBAL_KEY] = {
    open,
    close,
    destroy() {
      document.removeEventListener('keydown', onKeyDown, true);
      close();
      if (toast) toast.remove();
      toast = null;
    }
  };
  if (window.__agCommandPaletteNotice) {
    const message = window.__agCommandPaletteNotice;
    delete window.__agCommandPaletteNotice;
    showToast(message);
  }
})();
