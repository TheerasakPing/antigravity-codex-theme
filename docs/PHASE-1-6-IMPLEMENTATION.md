# Phase 1–6 Implementation Record

This document tracks the six approved feature phases and their overlap audit.
The implementation must preserve existing user data and must not modify the
Google Antigravity application installation or packaged files.

## Baseline

- Repository: `TheerasakPing/antigravity-codex-theme`
- Starting ref: `main` at `516290b`
- Working branch: `feat/phase-1-6-workspace-tools`
- Baseline syntax check: passed
- Baseline unit tests: 72 passed, 0 failed, 1 skipped
- Skipped baseline test requires Python 3, which was unavailable on the host.
- Existing local edits in the manifest, telemetry runtime, and telemetry test
  are user changes and must remain intact.

## Upstream overlap audit

The upstream repository is `nkjDSLcvanv/antigravity-codex-theme`.
The local checkout is v1.3.5; upstream main reports v1.5.0.
The histories diverge (53 local-only and 20 upstream-only commits at audit time).
Do not merge upstream wholesale: its recent runtime and localization changes
need selective review to preserve the Thai dictionary and local customizations.

| Phase | Existing capability / overlap | Implementation boundary |
|---|---|---|
| 1 Prompt Library | Prompt Suggestions predicts text; it is not a saved library | Separate CRUD library and template storage |
| 2 Workspace Profiles | Theme preset and global user config exist | Per-workspace profile layer, no replacement of global config |
| 3 Command Palette | Native shortcuts and Settings search exist | Add only plugin command discovery and dispatch |
| 4 Bookmark & Export | No dedicated saved-message feature found | Store references and export user-selected content |
| 5 Compatibility Inspector | Doctor and Verify already inspect runtime health | Extend existing diagnostics, avoid duplicate checks |
| 6 Configuration History | Updater keeps core backups and rollback copies | Add versioned user-config snapshots and restore preview |

## Localization baseline

- Fresh installs and missing/invalid locale values now default to Thai (`th-TH`).
- The repository's user-config seed defaults to Thai; the installer still copies
  user files only when absent unless the user explicitly requests `--sync-user`.
- Explicit existing locale choices (including English and Chinese) remain intact.

## Phase 1 — Prompt Library & Template Manager

Status: implemented; unit tests and static UI/daemon wiring checks pass.

- Store: `user/prompts.json`, schema version 1.
- Runtime service: `core/daemon/prompt-library.mjs`.
- Operations: list/search, create/update, delete, merge import, export.
- Limits: 500 entries, 120-character titles, 20,000-character content,
  12 tags per entry; values are normalized and written atomically.
- UI: embedded Settings panel with Thai/English labels, search, CRUD,
  clipboard copy, JSON import and export.
- Data is stored under the plugin user-data directory, not Antigravity files.
- Unit coverage: persistence, updates, validation, filtering, deletion,
  import/export, and unsupported actions.

## Phase gates

A phase is complete only after syntax checks, unit tests, runtime/UI checks,
manifest verification, documentation updates, and a review of changed files.
The next phase must not start until the current phase gate passes.
## Phase 2 — Workspace Profiles

Status: implemented; focused unit tests and static UI/daemon wiring checks pass.

- Store: `user/workspace-profiles.json`, schema version 1.
- Profiles can be created, edited, searched, deleted, and activated.
- Profiles are associated with the Antigravity project ID from the current URL.
- Supported settings are whitelisted: locale, theme preset, telemetry layout,
  cache scope, prompt suggestion model, and supported module toggles.
- Applying a profile explicitly updates only managed config fields; unrelated
  user settings are preserved.
- Profiles are manually applied to avoid silently changing settings in other
  simultaneously open Antigravity windows. Automatic per-window isolation is
  not claimed by this phase.

## Phase 3 — Command Palette & Shortcut Manager

Status: implemented; focused tests pass.

- Global palette opens with `Ctrl+Alt+P` by default; alternatives are
  `Alt+Shift+P` and `Ctrl+Shift+Alt+P`.
- Palette supports text search, arrow-key navigation, Enter to run, and Escape
  to close; it registers one listener and cleans it up before reinjection.
- Commands are limited to plugin-owned actions: theme, telemetry layout/cache,
  localization, metrics, prompt suggestions, telemetry refresh, and navigation
  to the new Settings sections.
- Per-command shortcuts are configurable in Settings and persisted in
  `user/config.json`.
- Shortcut validation rejects unknown command IDs, invalid combinations,
  duplicate assignments, and collisions with the palette shortcut.
- Native `Ctrl+Shift+P` is deliberately not intercepted.

## Phase 4 — Message Bookmark & Export

Status: implemented; focused unit tests and runtime binding checks pass.

- Bookmark controls attach to Antigravity user-message nodes and the
  conversation response toolbar; message content is saved only after an
  explicit user click.
- Data is local in `user/bookmarks.json`, with conversation/project IDs,
  role, message index, title, and bounded message content.
- Duplicate saves for the same conversation/role/index update the existing
  bookmark instead of creating duplicates.
- Settings lists, searches, deletes, and exports bookmarks as Markdown or JSON.
- Export can target one bookmark or all bookmarks; no conversation is exported
  automatically.
- The store refuses to overwrite malformed existing bookmark data.

## Phase 5 — Module Compatibility Inspector

Status: implemented; focused tests pass.

- Reuses the existing Doctor / manifest-integrity workflow instead of creating
  a second independent health-check system.
- Checks Node.js minimum version, package/manifest version agreement, SHA-256
  core integrity, enabled-module dependencies, runtime entrypoint ordering,
  sparse-checkout coverage, locale validity, and user-data schema versions.
- Reports severity, detail, and remediation for each check.
- Available from Settings and included in the CLI `doctor` report.
- Read-only: it never repairs, rewrites, or deletes user data.
- Sparse checkout base paths now include the new feature stores and runtime
  entrypoints so minimal installs do not silently omit them.

## Remaining phases

- Phase 2: Workspace Profiles — inspect workspace identity and config precedence;
  isolate profile data and preserve global settings as fallback.
- Phase 3: Command Palette & Shortcut Manager — discover plugin-owned commands;
  avoid overriding native Antigravity/VS Code shortcuts.
- Phase 4: Message Bookmark & Export — store minimal stable references; never
  silently copy conversation content or export secrets.
- Phase 5: Module Compatibility Inspector — reuse Doctor/Verify and add
  version/feature compatibility checks with actionable diagnostics.
- Phase 6: Configuration History — snapshot only managed configuration,
  redact secrets, preview diffs, and require confirmation before restore.

Final delivery requires build, local installation, runtime verification,
commit, push, and an evidence-based changed-file/test report.
