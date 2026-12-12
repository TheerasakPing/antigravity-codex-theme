/**
 * core/installer/features.mjs — Selective Feature Profiles & Sparse Checkout Paths
 */

export const BASE_SPARSE_PATHS = Object.freeze([
  '/install.mjs',
  '/package.json',
  '/SKILL.md',
  '/LICENSE',
  '/user/config.json',
  '/user/custom.css',
  '/user/custom.js',
  '/core/daemon.mjs',
  '/core/shared.mjs',
  '/core/manifest.json',
  '/core/installer',
  '/core/daemon/paths.mjs',
  '/core/daemon/cdp-bridge.mjs',
  '/core/daemon/cdp-relaunch.mjs',
  '/core/daemon/updater.mjs',
  '/core/daemon/prompt-library.mjs',
  '/core/daemon/workspace-profiles.mjs',
  '/core/daemon/message-bookmarks.mjs',
  '/core/daemon/compatibility-inspector.mjs',
  '/core/daemon/configuration-history.mjs',
  '/core/styles/45-settings-ui.css',
  '/core/runtime/00-head.js',
  '/core/runtime/75-settings-ui.js',
  '/core/runtime/77-command-palette.js',
  '/core/runtime/78-message-bookmarks.js',
  '/core/runtime/90-tail.js',
  '/user/prompts.json',
  '/user/workspace-profiles.json',
  '/user/bookmarks.json',
  '/user/config-history.json'
]);

export const FEATURE_GROUPS = Object.freeze({
  theme: {
    id: 'theme',
    label: "ธีมสว่าง/มืดสไตล์ Codex (codex-pure-white / codex-dark)",
    configKeys: ['theme'],
    sparsePaths: [
      '/core/styles/00-base.css',
      '/core/styles/10-light-codex.css',
      '/core/styles/20-dark-codex.css',
      '/core/runtime/20-theme-sync.js'
    ],
    coreRelPaths: [
      'styles/00-base.css',
      'styles/10-light-codex.css',
      'styles/20-dark-codex.css',
      'runtime/20-theme-sync.js'
    ],
    aliases: ['theme', 'codex', 'style', 'styles', 'css', 'dark', 'light']
  },
  i18n: {
    id: 'i18n',
    label: "ระบบหลายภาษา (อังกฤษ / จีนตัวย่อ / ไทย)",
    configKeys: ['i18n'],
    sparsePaths: [
      '/core/i18n.json',
      '/core/locales',
      '/core/runtime/60-i18n-engine.js',
      '/user/i18n.override.json',
      '/user/i18n.th-TH.override.json'
    ],
    coreRelPaths: [
      'i18n.json',
      'locales/th-TH.json',
      'runtime/60-i18n-engine.js'
    ],
    aliases: ['i18n', 'zh', 'cn', 'chinese', 'th', 'thai', 'locale', 'l10n', 'translate']
  },
  metrics: {
    id: 'metrics',
    label: "สถานะเซสชันแบบเรียลไทม์ แผงสถิติ และสถิติท้ายแต่ละรอบ",
    configKeys: ['metrics'],
    sparsePaths: [
      '/core/styles/30-telemetry.css',
      '/core/styles/35-quota.css',
      '/core/runtime/30-antigravity-probe.js',
      '/core/runtime/40-status-machine.js',
      '/core/runtime/50-telemetry-ui.js',
      '/core/runtime/55-quota-ui.js',
      '/core/daemon/ls-log.mjs',
      '/core/daemon/protobuf.mjs',
      '/core/daemon/sqlite-metrics.mjs',
      '/core/daemon/ssh-remote.mjs',
      '/core/daemon/telemetry-renderer.mjs'
    ],
    coreRelPaths: [
      'styles/30-telemetry.css',
      'styles/35-quota.css',
      'runtime/30-antigravity-probe.js',
      'runtime/40-status-machine.js',
      'runtime/50-telemetry-ui.js',
      'runtime/55-quota-ui.js',
      'daemon/ls-log.mjs',
      'daemon/protobuf.mjs',
      'daemon/sqlite-metrics.mjs',
      'daemon/ssh-remote.mjs',
      'daemon/telemetry-renderer.mjs'
    ],
    aliases: ['metrics', 'status', 'telemetry', 'stats', 'panel', 'metricscapsule']
  },
  fixes: {
    id: 'fixes',
    label: "แก้ปัญหาการตั้งค่าค้าง และคีย์ลัดซูม Cmd/Ctrl + -/=/0",
    configKeys: ['deadlockHealer', 'zoomShortcuts'],
    sparsePaths: ['/core/runtime/10-guards.js'],
    coreRelPaths: ['runtime/10-guards.js'],
    aliases: ['fixes', 'fix', 'guards', 'deadlock', 'deadlockhealer', 'zoom', 'zoomshortcuts']
  },
  suggest: {
    id: 'suggest',
    label: "คาดการณ์ข้อความถัดไปในช่องพิมพ์ (Ghost Text + Tab เพื่อเติมข้อความ, ปิดไว้เป็นค่าเริ่มต้น)",
    defaultEnabled: false,
    configKeys: ['promptSuggestions'],
    sparsePaths: [
      '/core/styles/40-prompt-suggestions.css',
      '/core/runtime/70-prompt-suggestions.js',
      '/core/daemon/prompt-suggest.mjs'
    ],
    coreRelPaths: [
      'styles/40-prompt-suggestions.css',
      'runtime/70-prompt-suggestions.js',
      'daemon/prompt-suggest.mjs'
    ],
    aliases: ['suggest', 'suggestions', 'promptsuggestions', 'prompt-suggestions', 'ghost', 'ghosttext']
  },
  activity: {
    id: 'activity',
    label: "มุมมองกิจกรรมในแถบด้านข้าง (Activity View, ⌥⌘U / Ctrl+Alt+U, ปิดไว้เป็นค่าเริ่มต้น)",
    defaultEnabled: false,
    configKeys: ['activityView'],
    sparsePaths: [
      '/core/styles/38-activity-view.css',
      '/core/runtime/65-activity-view.js',
      '/core/daemon/activity-previews.mjs'
    ],
    coreRelPaths: [
      'styles/38-activity-view.css',
      'runtime/65-activity-view.js',
      'daemon/activity-previews.mjs'
    ],
    aliases: ['activity', 'activityview', 'activity-view', 'priority']
  },
  analytics: {
    id: 'analytics',
    label: "การใช้งานและการวิเคราะห์ประวัติในเครื่องและ SSH",
    configKeys: ['usageAnalytics'],
    sparsePaths: [
      '/core/styles/35-quota.css',
      '/core/styles/42-usage-analytics.css',
      '/core/runtime/55-quota-ui.js',
      '/core/runtime/68-usage-analytics.js',
      '/core/daemon/protobuf.mjs',
      '/core/daemon/usage-analytics.mjs'
    ],
    coreRelPaths: [
      'styles/35-quota.css',
      'styles/42-usage-analytics.css',
      'runtime/55-quota-ui.js',
      'runtime/68-usage-analytics.js',
      'daemon/protobuf.mjs',
      'daemon/usage-analytics.mjs'
    ],
    aliases: ['analytics', 'usageanalytics', 'usage-analytics']
  }
});

const ALIAS_TO_FEATURE = (() => {
  const map = new Map();
  for (const [id, meta] of Object.entries(FEATURE_GROUPS)) {
    map.set(id, id);
    for (const alias of meta.aliases) {
      map.set(alias.toLowerCase(), id);
    }
  }
  return map;
})();

function parseFeatureTokenList(raw) {
  const tokens = String(raw || '')
    .split(/[\s,]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) {
    throw new Error('Empty feature list. Expected one or more of: theme, i18n, metrics, fixes, suggest, activity, analytics, all');
  }
  const ids = [];
  for (const tok of tokens) {
    if (tok === 'all' || tok === 'full') {
      return Object.keys(FEATURE_GROUPS);
    }
    const resolved = ALIAS_TO_FEATURE.get(tok);
    if (!resolved) {
      throw new Error(`Unknown feature "${tok}". Valid options: theme, i18n, metrics, fixes, suggest, activity, analytics, all`);
    }
    if (!ids.includes(resolved)) ids.push(resolved);
  }
  return ids;
}

export function parseFeatureSelection({ onlyArg = null, withoutArg = null } = {}) {
  const hasOnly = onlyArg !== null && onlyArg !== undefined && String(onlyArg).trim() !== '';
  const hasWithout = withoutArg !== null && withoutArg !== undefined && String(withoutArg).trim() !== '';
  const selected = {};
  for (const [id, meta] of Object.entries(FEATURE_GROUPS)) {
    selected[id] = meta.defaultEnabled !== false;
  }

  if (hasOnly) {
    for (const k of Object.keys(selected)) selected[k] = false;
    for (const id of parseFeatureTokenList(onlyArg)) {
      selected[id] = true;
    }
  }
  if (hasWithout) {
    for (const id of parseFeatureTokenList(withoutArg)) {
      selected[id] = false;
    }
  }

  const modulesPatch = {};
  for (const [id, meta] of Object.entries(FEATURE_GROUPS)) {
    const enabled = Boolean(selected[id]);
    for (const cfgKey of meta.configKeys) {
      modulesPatch[cfgKey] = enabled;
    }
  }

  return {
    explicit: hasOnly || hasWithout,
    selected,
    modulesPatch
  };
}

export function getSparseCheckoutPaths(
  selected = { theme: true, i18n: true, metrics: true, fixes: true, suggest: false, activity: false, analytics: true }
) {
  const out = [...BASE_SPARSE_PATHS];
  for (const [id, meta] of Object.entries(FEATURE_GROUPS)) {
    if (selected[id]) {
      for (const p of meta.sparsePaths) {
        if (!out.includes(p)) out.push(p);
      }
    }
  }
  return out;
}

export function getExcludedCoreRelPaths(selected) {
  const included = new Set();
  const excluded = new Set();
  for (const [id, meta] of Object.entries(FEATURE_GROUPS)) {
    const paths = selected[id] ? included : excluded;
    for (const rel of meta.coreRelPaths) paths.add(rel);
  }
  // A dependency shared by multiple features stays installed while any owner is enabled.
  return [...excluded].filter((rel) => !included.has(rel));
}
