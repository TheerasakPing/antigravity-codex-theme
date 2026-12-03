import fs from 'node:fs';
import path from 'node:path';
import { verifyCoreIntegrity } from '../installer/manifest.mjs';
import { BASE_SPARSE_PATHS } from '../installer/features.mjs';

const MODULE_REQUIREMENTS = Object.freeze({
  theme: ['styles/10-light-codex.css', 'runtime/20-theme-sync.js'],
  i18n: ['i18n.json', 'locales/th-TH.json', 'runtime/60-i18n-engine.js'],
  metrics: ['runtime/50-telemetry-ui.js', 'daemon/sqlite-metrics.mjs', 'daemon/telemetry-renderer.mjs'],
  promptSuggestions: ['runtime/70-prompt-suggestions.js', 'daemon/prompt-suggest.mjs'],
  sshRemote: ['daemon/ssh-remote.mjs', 'daemon/sqlite-metrics.mjs'],
  deadlockHealer: ['runtime/10-guards.js'],
  zoomShortcuts: ['runtime/10-guards.js'],
  cdpAutoRelaunch: ['daemon/cdp-relaunch.mjs']
});

const DEFAULT_MODULES = Object.freeze({
  theme: true, i18n: true, metrics: true, promptSuggestions: false,
  sshRemote: false, deadlockHealer: true, zoomShortcuts: true,
  cdpAutoRelaunch: true, customCss: true, customJs: true
});

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function add(checks, id, severity, title, detail, remediation = '') {
  checks.push({ id, severity, title, detail, remediation });
}

export function inspectModuleCompatibility({ rootDir, userDir = path.join(rootDir, 'user'), nodeVersion = process.versions.node } = {}) {
  if (!rootDir) throw new TypeError('rootDir is required');
  const coreDir = path.join(rootDir, 'core');
  const manifest = readJson(path.join(coreDir, 'manifest.json'));
  const pkg = readJson(path.join(rootDir, 'package.json')) || {};
  const config = readJson(path.join(userDir, 'config.json')) || {};
  const checks = [];

  const nodeParts = String(nodeVersion).split('.').map((part) => Number.parseInt(part, 10) || 0);
  const nodeOk = nodeParts[0] > 22 || (nodeParts[0] === 22 && (nodeParts[1] > 13 || (nodeParts[1] === 13 && nodeParts[2] >= 0)));
  add(checks, 'node-version', nodeOk ? 'ok' : 'error', 'Node.js runtime',
    `Detected Node.js ${nodeVersion}; minimum supported version is 22.13.0.`,
    nodeOk ? '' : 'Upgrade Node.js to 22.13.0 or newer.');

  const versionMatches = Boolean(manifest?.version && pkg.version && manifest.version === pkg.version);
  add(checks, 'package-manifest-version', versionMatches ? 'ok' : 'error', 'Package / manifest version',
    `package.json=${pkg.version || 'missing'}, manifest=${manifest?.version || 'missing'}.`,
    versionMatches ? '' : 'Rebuild core/manifest.json from the current package version.');

  const integrity = verifyCoreIntegrity(rootDir);
  add(checks, 'core-integrity', integrity.ok ? 'ok' : 'error', 'Core manifest integrity',
    integrity.ok ? 'All manifest-tracked core files match their SHA-256 checksums.' :
      `Integrity drift: ${(integrity.modified || []).join(', ') || integrity.reason || 'unknown'}.`,
    integrity.ok ? '' : 'Run npm run manifest and review every changed core file.');

  const modules = { ...DEFAULT_MODULES, ...(config.modules && typeof config.modules === 'object' ? config.modules : {}) };
  for (const [moduleId, required] of Object.entries(MODULE_REQUIREMENTS)) {
    if (modules[moduleId] === false) {
      add(checks, `module-${moduleId}`, 'info', `Module: ${moduleId}`, 'Module is disabled.');
      continue;
    }
    const missing = required.filter((rel) => !fs.existsSync(path.join(coreDir, rel)));
    const untracked = required.filter((rel) => !manifest?.files?.[rel]);
    const ok = missing.length === 0 && untracked.length === 0;
    add(checks, `module-${moduleId}`, ok ? 'ok' : 'error', `Module: ${moduleId}`,
      ok ? `All ${required.length} required files exist and are tracked by the manifest.` :
        `Missing files: ${missing.join(', ') || 'none'}; absent from manifest: ${untracked.join(', ') || 'none'}.`,
      ok ? '' : 'Restore the missing module files, rebuild the manifest, and verify again.');
  }

  const runtimeDir = path.join(coreDir, 'runtime');
  const runtimeFiles = fs.existsSync(runtimeDir)
    ? fs.readdirSync(runtimeDir).filter((name) => name.endsWith('.js')).sort()
    : [];
  const runtimeOk = runtimeFiles[0] === '00-head.js' &&
    runtimeFiles.includes('77-command-palette.js') &&
    runtimeFiles.includes('78-message-bookmarks.js') &&
    runtimeFiles.includes('90-tail.js');
  add(checks, 'runtime-order', runtimeOk ? 'ok' : 'error', 'Runtime injection order',
    runtimeOk ? 'Runtime head, feature modules, and tail are present in lexical load order.' :
      `Unexpected runtime sequence: ${runtimeFiles.join(', ')}.`,
    runtimeOk ? '' : 'Restore the numbered runtime entrypoints and keep 00-head.js / 90-tail.js at the boundaries.');

  const requiredSparse = [
    '/core/daemon/prompt-library.mjs',
    '/core/daemon/workspace-profiles.mjs',
    '/core/daemon/message-bookmarks.mjs',
    '/core/daemon/compatibility-inspector.mjs',
    '/core/daemon/configuration-history.mjs',
    '/core/runtime/77-command-palette.js',
    '/core/runtime/78-message-bookmarks.js',
    '/user/prompts.json',
    '/user/workspace-profiles.json',
    '/user/bookmarks.json',
    '/user/config-history.json'
  ];
  const missingSparse = requiredSparse.filter((entry) => !BASE_SPARSE_PATHS.includes(entry));
  add(checks, 'sparse-checkout-coverage', missingSparse.length ? 'error' : 'ok', 'Sparse checkout coverage',
    missingSparse.length ? `Required feature files omitted from BASE_SPARSE_PATHS: ${missingSparse.join(', ')}.` :
      'All new feature services, runtime entrypoints, and seed stores are included.',
    missingSparse.length ? 'Add the missing paths to core/installer/features.mjs.' : '');

  const locale = config.locale || 'th-TH';
  const localeOk = ['th-TH', 'en', 'zh-CN'].includes(locale);
  add(checks, 'locale', localeOk ? 'ok' : 'warning', 'Default locale',
    `Configured locale is ${locale}; fresh installs default to th-TH.`,
    localeOk ? '' : 'Choose th-TH, en, or zh-CN in Settings.');

  for (const [fileName, key] of [
    ['prompts.json', 'prompts'],
    ['workspace-profiles.json', 'profiles'],
    ['bookmarks.json', 'bookmarks'],
    ['config-history.json', 'entries']
  ]) {
    const filePath = path.join(userDir, fileName);
    if (!fs.existsSync(filePath)) {
      add(checks, `user-data-${key}`, 'info', `User data: ${fileName}`, 'No local data file has been created yet.');
      continue;
    }
    const document = readJson(filePath);
    const valid = document?.version === 1 && Array.isArray(document[key]);
    add(checks, `user-data-${key}`, valid ? 'ok' : 'warning', `User data: ${fileName}`,
      valid ? `Schema v1 is valid (${document[key].length} records).` : 'File is not valid schema v1; the inspector did not modify it.',
      valid ? '' : 'Back up the file before repairing or restoring it.');
  }

  const errors = checks.filter((item) => item.severity === 'error').length;
  const warnings = checks.filter((item) => item.severity === 'warning').length;
  return {
    ok: errors === 0,
    version: manifest?.version || pkg.version || 'unknown',
    summary: { total: checks.length, passed: checks.filter((item) => item.severity === 'ok').length, warnings, errors },
    checks
  };
}
