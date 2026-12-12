/**
 * Part 75: Embedded Native Codex Settings Panel (inside Antigravity Settings Modal)
 * Mounts a native-style "Codex 主题" tab into [data-testid="settings-sidebar"],
 * persists changes to user/config.json via CDP bindings with ~200ms hot-reload,
 * and provides a 2-level popover cascading model picker populated from `agy models`.
 */
  const AG_SETTINGS_FALLBACK_FAMILIES = [
    {
      key: 'gemini-4-hydrogen',
      name: 'Gemini 4 Hydrogen',
      recommended: true,
      defaultEffort: 'Low',
      efforts: [
        { label: 'Low', id: 'gemini-4-hydrogen-low' },
        { label: 'Medium', id: 'gemini-4-hydrogen-medium' },
        { label: 'High', id: 'gemini-4-hydrogen-high' },
        { label: 'Extra High', id: 'gemini-4-hydrogen-xhigh' }
      ]
    },
    {
      key: 'gemini-4-carbon',
      name: 'Gemini 4 Carbon',
      recommended: false,
      defaultEffort: 'Medium',
      efforts: [
        { label: 'Low', id: 'gemini-4-carbon-low' },
        { label: 'Medium', id: 'gemini-4-carbon-medium' },
        { label: 'High', id: 'gemini-4-carbon-high' }
      ]
    },
    {
      key: 'gemini-4-neon',
      name: 'Gemini 4 Neon',
      recommended: false,
      defaultEffort: 'Medium',
      efforts: [
        { label: 'Low', id: 'gemini-4-neon-low' },
        { label: 'Medium', id: 'gemini-4-neon-medium' },
        { label: 'High', id: 'gemini-4-neon-high' },
        { label: 'Extra High', id: 'gemini-4-neon-xhigh' }
      ]
    },
    {
      key: 'claude-sonnet-5-5',
      name: 'Claude Sonnet 5.5',
      recommended: false,
      defaultEffort: 'Medium',
      efforts: [
        { label: 'Low', id: 'claude-sonnet-5-5-low' },
        { label: 'Medium', id: 'claude-sonnet-5-5-medium' },
        { label: 'High', id: 'claude-sonnet-5-5-high' }
      ]
    },
    {
      key: 'claude-opus-5-5',
      name: 'Claude Opus 5.5',
      recommended: false,
      defaultEffort: 'Medium',
      efforts: [
        { label: 'Low', id: 'claude-opus-5-5-low' },
        { label: 'Medium', id: 'claude-opus-5-5-medium' },
        { label: 'High', id: 'claude-opus-5-5-high' }
      ]
    }
  ];

  function cleanupCodexSettingsDom() {
    try {
      for (const id of [
        'ag-settings-nav-divider',
        'ag-settings-nav-wrap',
        'ag-settings-pane',
        'ag-settings-model-menu',
        'ag-settings-effort-menu',
        'ag-settings-font-menu'
      ]) {
        const el = document.getElementById(id);
        if (el) el.remove();
      }
      document.querySelectorAll('[data-ag-codex-settings-open]').forEach((el) => {
        el.removeAttribute('data-ag-codex-settings-open');
      });
      document.querySelectorAll('[data-ag-settings-right-pane]').forEach((el) => {
        el.removeAttribute('data-ag-settings-right-pane');
      });
    } catch {}
  }

  function mountCodexSettingsUi() {
    if (IS_SWARM_PLUGIN_FRAME || !ENABLED) {
      cleanupCodexSettingsDom();
      return;
    }
    if (typeof document === 'undefined' || !document.body) return;

    (function initCodexSettingsUi() {
      const VALID_HOST_RE = /^[a-zA-Z0-9_@][a-zA-Z0-9._:@-]{0,127}$/;
      const SUPPORTS_POPOVER =
        typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
      const SUPPORTS_FOCUSGROUP =
        typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;
      const SUPPORTS_IMPLICIT_ANCHOR =
        SUPPORTS_POPOVER &&
        typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('position-area: block-end') &&
        typeof ToggleEvent !== 'undefined' &&
        'source' in ToggleEvent.prototype;

      let disposed = false;
      let reqSeq = 0;
      const pendingReqs = new Map();
      let scanTimer = null;
      let delayedScanTimer = null;
      let statusPollTimer = null;
      let saveBadgeTimer = null;
      let applyTimeoutTimer = null;
      let hoverSwitchTimer = null;
      let agyCopyTimer = null;
      let agyCmdCopied = false;
      let lastSubAnchorBtn = null;
      let hoveredFamilyKey = '';
      let addingHost = false;
      let invalidHost = false;
      let refreshingModels = false;
      let refreshingAll = false;
      let activeDlg = null;
      let activeSidebar = null;
      let boundSidebarClick = null;
      let promptItems = [];
      let promptQuery = '';
      let promptDraft = { id: '', title: '', category: 'ทั่วไป', content: '', tags: '' };
      let promptBusy = false;
      let promptNotice = '';
      let workspaceProfiles = [];
      let activeWorkspaceProfileId = '';
      let workspaceProfileDraft = { id: '', name: '', projectId: '', locale: 'th-TH', preset: 'codex-pure-white', telemetryLayout: 'compact', telemetryCacheMode: 'session' };
      let workspaceProfileBusy = false;
      let workspaceProfileNotice = '';
      let messageBookmarks = [];
      let bookmarkQuery = '';
      let bookmarkBusy = false;
      let bookmarkNotice = '';
      let compatibilityReport = null;
      let compatibilityBusy = false;
      let compatibilityNotice = '';
      let configurationHistoryEntries = [];
      let configurationHistoryPreview = null;
      let configurationHistoryBusy = false;
      let configurationHistoryNotice = '';

      const bootUserCfg = boot.userConfig && typeof boot.userConfig === 'object' ? boot.userConfig : {};
      const normalizeLocalFonts = (raw) => {
        const src = raw && typeof raw === 'object' ? raw : {};
        return {
          mode: src.mode === 'split' ? 'split' : 'global',
          global: typeof src.global === 'string' ? src.global : '',
          ui: typeof src.ui === 'string' ? src.ui : '',
          chat: typeof src.chat === 'string' ? src.chat : '',
          code: typeof src.code === 'string' ? src.code : ''
        };
      };
      function getShortVersionTag() {
        const m = String(PATCH_VERSION || '').match(/^(\d+\.\d+(?:\.\d+)?)/);
        return m ? 'v' + m[1] : 'v1.2';
      }

      const APPLY_RELOAD_TIMEOUT_MS = 20000;
      const currentCoreHash = typeof CORE_HASH === 'string' ? CORE_HASH : '';
      const currentDaemonBootId = typeof DAEMON_BOOT_ID === 'string' ? DAEMON_BOOT_ID : '';
      const currentBootSeq =
        typeof BUNDLE_BOOT_SEQ === 'number' ? BUNDLE_BOOT_SEQ : Number(window.__ag_bundle_boot_seq) || 0;

      const VALID_COMPLETED_UPDATE_STATUSES = new Set([
        'up_to_date',
        'ahead',
        'update_available',
        'main_diff',
        'error'
      ]);

      function makeIdleUpdateState(currentVersion = '') {
        return {
          phase: 'idle',
          status: 'idle',
          currentVersion,
          latestVersion: '',
          updateAvailable: false,
          canSyncMain: false,
          changedCount: 0,
          targetRef: 'main',
          error: ''
        };
      }

      function sanitizeTransientUpdateState(state, { markInterruptedUpdating = false } = {}) {
        const liveShort = getShortVersionTag().replace(/^v/i, '');
        const fallback = makeIdleUpdateState(liveShort);
        const hasValidCompletedStatus =
          Boolean(state && VALID_COMPLETED_UPDATE_STATUSES.has(state.status)) &&
          !(state.status === 'error' && !String(state.error || '').trim());
        let next;
        if (hasValidCompletedStatus) {
          next = Object.assign({}, fallback, state, {
            phase: 'done',
            currentVersion: liveShort,
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
        } else {
          next = Object.assign({}, fallback, {
            currentVersion: liveShort,
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
        }
        if (markInterruptedUpdating) {
          next.interruptedPhase = 'updating';
          if (state && state.latestVersion && !next.latestVersion) {
            next.latestVersion = state.latestVersion;
          }
        } else {
          delete next.interruptedPhase;
        }
        return next;
      }

      const initialUpdateState = (() => {
        const fallback = makeIdleUpdateState('');
        const cached =
          window.__ag_settings_update_cache && typeof window.__ag_settings_update_cache === 'object'
            ? Object.assign({}, window.__ag_settings_update_cache)
            : null;
        if (!cached) return fallback;
        const liveShort = getShortVersionTag().replace(/^v/i, '');
        if (cached.status === 'applied') {
          const targetShort = String(cached.currentVersion || cached.latestVersion || '').replace(/^v/i, '');
          let reloadedToNewBundle = false;
          if (targetShort && liveShort && targetShort !== liveShort) {
            reloadedToNewBundle = false;
          } else {
            const hasAppliedCoreIdentity = Boolean(
              (cached.appliedFromCoreHash && currentCoreHash) ||
              (cached.appliedFromDaemonBootId && currentDaemonBootId)
            );
            if (hasAppliedCoreIdentity) {
              const coreChanged = Boolean(
                cached.appliedFromCoreHash &&
                  currentCoreHash &&
                  cached.appliedFromCoreHash !== currentCoreHash
              );
              const daemonRestarted = Boolean(
                cached.appliedFromDaemonBootId &&
                  currentDaemonBootId &&
                  cached.appliedFromDaemonBootId !== currentDaemonBootId
              );
              const appliedFromShort = String(cached.appliedFromVersion || '').replace(/^v/i, '');
              const semverUpgraded = Boolean(appliedFromShort && liveShort && appliedFromShort !== liveShort);
              reloadedToNewBundle = coreChanged || daemonRestarted || semverUpgraded;
            } else if (typeof cached.appliedAtBootSeq === 'number' && cached.appliedAtBootSeq > 0) {
              reloadedToNewBundle = currentBootSeq > cached.appliedAtBootSeq;
            } else if (cached.appliedFromPatchVersion) {
              reloadedToNewBundle = cached.appliedFromPatchVersion !== PATCH_VERSION;
            } else {
              reloadedToNewBundle = Boolean(targetShort && liveShort === targetShort);
            }
          }
          if (reloadedToNewBundle) {
            const resolved = Object.assign({}, fallback, {
              phase: 'done',
              status: 'up_to_date',
              currentVersion: liveShort || targetShort,
              latestVersion: liveShort || targetShort,
              cachedCoreHash: currentCoreHash,
              cachedDaemonBootId: currentDaemonBootId,
              cachedPatchVersion: PATCH_VERSION
            });
            window.__ag_settings_update_cache = Object.assign({}, resolved);
            return resolved;
          }
          return cached;
        }

        const cachedCurrentShort = String(cached.currentVersion || '').replace(/^v/i, '');
        const latestShort = String(cached.latestVersion || '').replace(/^v/i, '');
        const hasCoreIdentity = Boolean(
          (cached.cachedCoreHash && currentCoreHash) ||
          (cached.cachedDaemonBootId && currentDaemonBootId)
        );
        const coreHashMismatch = Boolean(
          cached.cachedCoreHash && currentCoreHash && cached.cachedCoreHash !== currentCoreHash
        );
        const daemonRestarted = Boolean(
          cached.cachedDaemonBootId &&
            currentDaemonBootId &&
            cached.cachedDaemonBootId !== currentDaemonBootId
        );
        const legacyPatchVersionMismatch = Boolean(
          !hasCoreIdentity && cached.cachedPatchVersion && cached.cachedPatchVersion !== PATCH_VERSION
        );
        const semverMismatch = Boolean(cachedCurrentShort && liveShort && cachedCurrentShort !== liveShort);
        const wasUpdating = cached.phase === 'updating' || cached.interruptedPhase === 'updating';

        if (coreHashMismatch || daemonRestarted || semverMismatch || legacyPatchVersionMismatch) {
          if (wasUpdating && (!latestShort || liveShort === latestShort)) {
            const resolved = Object.assign({}, fallback, {
              phase: 'done',
              status: 'up_to_date',
              currentVersion: liveShort,
              latestVersion: liveShort,
              cachedCoreHash: currentCoreHash,
              cachedDaemonBootId: currentDaemonBootId,
              cachedPatchVersion: PATCH_VERSION
            });
            window.__ag_settings_update_cache = Object.assign({}, resolved);
            return resolved;
          }
          const reset = Object.assign({}, fallback, {
            currentVersion: liveShort,
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
          window.__ag_settings_update_cache = Object.assign({}, reset);
          return reset;
        }

        if (cached.phase === 'checking' || cached.phase === 'updating') {
          const sanitized = sanitizeTransientUpdateState(cached);
          window.__ag_settings_update_cache = Object.assign({}, sanitized);
          return sanitized;
        }

        if (cached.status === 'error' && !String(cached.error || '').trim()) {
          const reset = Object.assign({}, fallback, {
            currentVersion: liveShort,
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
          window.__ag_settings_update_cache = Object.assign({}, reset);
          return reset;
        }

        if (
          cached.interruptedPhase ||
          cached.cachedPatchVersion !== PATCH_VERSION ||
          (currentCoreHash && cached.cachedCoreHash !== currentCoreHash) ||
          (currentDaemonBootId && cached.cachedDaemonBootId !== currentDaemonBootId)
        ) {
          delete cached.interruptedPhase;
          cached.cachedPatchVersion = PATCH_VERSION;
          if (currentCoreHash) cached.cachedCoreHash = currentCoreHash;
          if (currentDaemonBootId) cached.cachedDaemonBootId = currentDaemonBootId;
          window.__ag_settings_update_cache = Object.assign({}, cached);
        }
        return cached;
      })();

      const uiState = {
        config: {
          preset: bootUserCfg.preset || boot.preset || 'codex-pure-white',
          locale: bootUserCfg.locale || boot.locale || 'th-TH',
          telemetryLayout: bootUserCfg.telemetryLayout || boot.telemetryLayout || 'compact',
          telemetryCacheMode: bootUserCfg.telemetryCacheMode || boot.telemetryCacheMode || 'session',
          commandPaletteShortcut: bootUserCfg.commandPaletteShortcut || 'Ctrl+Alt+P',
          commandShortcuts: bootUserCfg.commandShortcuts || {},
          promptSuggestionModel: bootUserCfg.promptSuggestionModel || 'gemini-3.8-flash-low',
          quotaStyle: bootUserCfg.quotaStyle || boot.quotaStyle || 'segments',
          quotaOtherStyle: bootUserCfg.quotaOtherStyle || boot.quotaOtherStyle || 'lines',
          fonts: normalizeLocalFonts(bootUserCfg.fonts || boot.fonts),
          promptSuggestionModel: bootUserCfg.promptSuggestionModel || 'gemini-4-hydrogen-low',
          sshHosts: Array.isArray(bootUserCfg.sshHosts) ? bootUserCfg.sshHosts.slice() : [],
          modules: Object.assign({}, MODULES, bootUserCfg.modules || {})
        },
        agyStatus: (window.__ag_settings_agy_cache && Object.assign({}, window.__ag_settings_agy_cache)) || {
          available: true,
          running: false,
          starting: false,
          ready: false,
          warmed: false,
          activeModel: ''
        },
        families:
          Array.isArray(window.__ag_settings_models_cache) && window.__ag_settings_models_cache.length > 0
            ? window.__ag_settings_models_cache
            : AG_SETTINGS_FALLBACK_FAMILIES,
        installedFonts:
          window.__ag_settings_fonts_cache && typeof window.__ag_settings_fonts_cache === 'object'
            ? window.__ag_settings_fonts_cache
            : { sans: [], mono: [] },
        update: initialUpdateState
      };

      function isZhUi() {
        return Boolean(uiState.config.modules.i18n) && (uiState.config.locale || 'th-TH') === 'zh-CN';
      }

      function isThaiUi() {
        return Boolean(uiState.config.modules.i18n) && (uiState.config.locale || 'th-TH') === 'th-TH';
      }

      function getStrings() {
        if (isZhUi()) {
          return {
            navTitle: 'Codex 主题',
            pageTitle: 'Codex 主题',
            manualRefreshLabel: '手动刷新主题与配置',
            savedBadge: '已同步',
            refreshedBadge: '已刷新',
            githubLabel: 'GitHub',
            feedbackLabel: '反馈',
            subtitlePrefix: '按需组合外观、额度分析、实时状态栏与效率增强，各模块互不绑定，修改实时同步至 ',
            subtitleSuffix: '。',
            secAppearance: '外观与语言',
            secAppearanceHint: '可单独开启',
            secQuotaAnalytics: '额度与用量分析',
            secQuotaAnalyticsHint: '独立运行，无需开启状态栏',
            secLiveTelemetry: '实时状态栏与统计',
            secLiveTelemetryHintOn: '对话底部状态栏与扩展',
            secLiveTelemetryHintOff: '开启后可配置密度、面板额度与 SSH',
            secWorkflow: '效率增强',
            secWorkflowHint: '默认关闭，按需开启',
            modTheme: 'Codex 昼夜主题',
            modThemeDesc: '浅色纯白与中性炭灰深色配色，随 IDE 外观自动切换',
            modI18n: '多语言界面本地化',
            modI18nDesc: '支持 English、简体中文与泰语；未翻译词条保留英文',
            localeLbl: '界面语言',
            localeDesc: '选择 Antigravity 界面显示的语言',
            modFonts: '自定义字体',
            modFontsDesc: '独立于主题，按全局或分区指定 UI、对话正文与代码等宽字体',
            fontsDefaultSummary: '默认字体',
            fontsExpandBtn: '配置',
            fontsCollapseBtn: '收起',
            modMetrics: '实时会话状态与用量统计',
            modMetricsDesc: '底部四态状态指示、一/二级明细面板与每轮对话尾部统计',
            modQuota: '模型额度（状态栏面板）',
            modQuotaDesc: '在会话统计面板底部显示当前模型池的 5h / 7d 剩余额度',
            quotaSidebarLbl: '模型额度（侧边栏）',
            quotaSidebarDescWithAnalytics: '在「系统设置」上方常驻显示额度，单击直接打开用量与分析；侧栏折叠时自动隐藏',
            quotaSidebarDescSolo: '在「系统设置」上方常驻显示当前与其他模型池额度，单击刷新；侧栏折叠时自动隐藏',
            modAnalytics: '用量与分析',
            modAnalyticsDesc: '在设置页查看双池配额、趋势图、活跃热力图与逐次请求日志',
            openAnalyticsBtn: '打开 ↗',
            modActivityView: '侧栏活动视图（Activity View）',
            modActivityViewDesc: '在顶部栏增加活动视图按钮与 ⌥⌘U / Ctrl+Alt+U 快捷键，支持优先/日期分组、两行最新回复预览与筛选',
            quotaStyleLbl: '当前模型池',
            quotaStyleHint: '正在使用的池子，显示具体数值与重置时间',
            quotaOtherLbl: '其他模型池',
            quotaOtherHint: '可与当前池样式自由组合，也可不显示',
            qOtherLines: '标签细线',
            qOtherText: '纯文字',
            qOtherSegments: '迷你分段',
            qOtherRings: '迷你环',
            qOtherRows: '两行',
            qOtherHidden: '不显示',
            qStyleSegments: '分段格',
            qStyleBar: '细线',
            qStyleRings: '双环',
            qStyleGauge: '仪表',
            qStyleDots: '点阵',
            qStyleCompact: '紧凑',
            modSuggest: '输入框下一句预测',
            modSuggestDescPre: '回复结束后预测下一句指令，按 ',
            modSuggestDescMid: ' 或 ',
            modSuggestDescPost: ' 补全（复用当前账号额度，发送或生成时提前预热 ',
            modSuggestDescEnd: '，闲置 12 分钟自动休眠）',
            agyIdle: '未启动',
            agyStandby: '按需待命',
            agyWarming: '预热中…',
            agyReady: 'agy 就绪',
            agyMissing: '未检测到 agy',
            agyMissingDescPre: '此功能依赖 Antigravity CLI（',
            agyMissingDescMid: '）。安装后请在终端运行一次 ',
            agyMissingDescPost: ' 完成首次登录，或通过环境变量 ',
            agyMissingDescEnd: ' 指定路径。',
            agyCopyCmd: '复制命令',
            agyCopied: '已复制',
            agyRecheck: '重新检测',
            agyRechecking: '检测中…',
            agyInstallDocs: '安装文档',
            agyModelInvalid: '模型不可用',
            agyAuthNeeded: '需要登录',
            agyWorkerErr: '启动失败',
            agyModelInvalidPre: '当前模型 ',
            agyModelInvalidPost: ' 已不可用，请点击「刷新模型」后重新选择可用模型。',
            agyAuthNeededDesc: 'agy 尚未登录或凭证已失效，请在终端运行 agy 完成登录后点击重试。',
            agyWorkerErrDesc: 'agy 后台进程启动失败，请检查模型或网络后重试。',
            agyRefreshModelsBtn: '刷新模型',
            agyRetryBtn: '重试',
            suggestModelLbl: '预测模型',
            suggestModelDescPre: '由 ',
            suggestModelDescPost: ' 自动分组，推荐 Gemini 4 Hydrogen Low',
            refreshModelsTitle: '重新拉取 agy models',
            menuModelsHdr: '模型',
            menuEffortHdr: '思考强度',
            recommendedBadge: '推荐',
            modSsh: 'SSH Remote 远端只读统计',
            modSshDesc: '通过远端只读 Python 提取脱敏数值元数据，不在本地拷贝 .db 文件',
            sshHostsLbl: '允许探测的主机（sshHosts）',
            addHostBtn: '+ 添加主机',
            addHostPlaceholder: '如 node032',
            addHostOk: '添加',
            layoutLbl: '底部状态栏密度',
            layoutDesc: '紧凑模式展示速度、上下文与缓存；详细模式补充 TTFT 与本步输出',
            layoutCompact: '紧凑',
            layoutDetailed: '详细',
            cacheLbl: '缓存命中率口径',
            cacheDesc: '选择状态栏展示整个会话的累计命中率，或最近单步命中率',
            cacheSession: '会话累计',
            cacheStep: '单步',
            fontsResetBtn: '恢复默认',
            fontsModeLbl: '自定义字体范围',
            fontsModeDesc: '按全局或分别指定 UI 界面、对话信息与代码字体',
            fontsModeGlobal: '全局',
            fontsModeSplit: '分区（UI / 信息 / 代码）',
            fontGlobalLbl: '全局正文字体',
            fontGlobalDesc: '作用于界面控件与对话正文，保留代码等宽字体',
            fontUiLbl: 'UI 界面字体',
            fontUiDesc: '侧边栏、按钮、菜单与设置面板',
            fontChatLbl: '对话信息字体',
            fontChatDesc: 'AI 回复正文、用户气泡与输入框',
            fontCodeLbl: '代码与等宽字体',
            fontCodeDesc: '代码块、行内代码、代码审查、编辑器与等宽数值',
            fontCodexDefault: uiState.config.modules.theme !== false ? '跟随 Codex 主题' : '跟随 IDE 默认',
            secUpdate: '版本与更新',
            updTitle: '插件版本',
            updDescIdle: '从 GitHub 仓库检查新版本并直接更新，保留 user/ 个人配置',
            updDescChecking: '正在连接 GitHub 检查最新版本与文件清单…',
            updDescUpToDate: '当前已与远端最新版本保持一致',
            updDescAhead: '当前本地版本高于远端发布版本',
            updDescAvailable: '发现新版本，点击直接更新并热重载生效，无需重启 Antigravity',
            updDescMainDiff: '远端 main 分支有文件差异（含热修复或本地未推送改动），可一键同步最新 main',
            updDescUpdating: '正在下载并校验更新文件，同时备份旧版本，请稍候…',
            updDescApplied: '已更新完成，后台服务正在重启并热重载到当前窗口…',
            updPillChecking: '检查中…',
            updPillLatest: '已是最新',
            updPillAhead: '本地领先',
            updPillAvailablePrefix: '新版本 ',
            updPillMainDiff: 'main 有差异',
            updPillUpdating: '更新中…',
            updPillApplied: '更新完成',
            updPillErr: '检查失败',
            updBtnCheck: '检查更新',
            updBtnChecking: '检查中…',
            updBtnApply: '立即更新',
            updBtnSyncMain: '同步 main',
            updBtnUpdating: '更新中…'
          };
        }
        const strings = {
          navTitle: 'Codex Theme',
          pageTitle: 'Codex Theme',
          manualRefreshLabel: 'Reload theme & config',
          savedBadge: 'Synced',
          refreshedBadge: 'Refreshed',
          githubLabel: 'GitHub',
          feedbackLabel: 'Feedback',
          subtitlePrefix: 'Mix and match appearance, quota analytics, live telemetry, and workflow tools independently. Syncs live to ',
          subtitleSuffix: '.',
          secAppearance: 'Appearance & Language',
          secAppearanceHint: 'Enable individually',
          secQuotaAnalytics: 'Quota & Usage Analytics',
          secQuotaAnalyticsHint: 'Standalone · No status bar needed',
          secLiveTelemetry: 'Live Status & Telemetry',
          secLiveTelemetryHintOn: 'Chat footer status bar & extensions',
          secLiveTelemetryHintOff: 'Enable to configure layout, panel quota & SSH',
          secWorkflow: 'Workflow & Productivity',
          secWorkflowHint: 'Off by default · Opt-in',
          modTheme: 'Codex Light & Dark Theme',
          modThemeDesc: 'Pure white light and charcoal dark palettes that follow IDE appearance automatically',
          modI18n: 'Thai-first Interface Localization',
          modI18nDesc: 'Thai is the default interface language; English and Simplified Chinese are also available',
          localeLbl: 'Interface language',
          localeDesc: 'Choose the language used by the Antigravity interface',
          modFonts: 'Custom Typography',
          modFontsDesc: 'Independent of theme; override UI, chat messages, and monospace code fonts globally or per area',
          fontsDefaultSummary: 'Default',
          fontsExpandBtn: 'Configure',
          fontsCollapseBtn: 'Done',
          modMetrics: 'Live Session Status & Telemetry',
          modMetricsDesc: 'Bottom 4-state status indicator, expandable L1/L2 panels, and per-turn footer stats',
          modQuota: 'Model Quota (Panel)',
          modQuotaDesc: 'Shows 5h / 7d remaining quota of the active pool at the bottom of the session stats panel',
          quotaSidebarLbl: 'Model Quota (Sidebar)',
          quotaSidebarDescWithAnalytics: 'Pins a quota block above Settings; click to open Usage & Analytics directly; hidden when collapsed',
          quotaSidebarDescSolo: 'Pins a quota block above Settings showing active and other pools; click to refresh; hidden when collapsed',
          modAnalytics: 'Usage & Analytics',
          modAnalyticsDesc: 'Inspect dual-pool quotas, usage trends, heatmaps, and per-request trace logs in Settings',
          openAnalyticsBtn: 'Open ↗',
          modActivityView: 'Sidebar Activity View',
          modActivityViewDesc: 'Adds the Activity view toggle button and ⌥⌘U / Ctrl+Alt+U shortcut with Priority & daily grouping, 2-line previews, and filters',
          quotaStyleLbl: 'Active Pool',
          quotaStyleHint: 'The pool in use, with exact values and reset time',
          quotaOtherLbl: 'Other Pools',
          quotaOtherHint: 'Mix freely with the active style, or hide',
          qOtherLines: 'Lines',
          qOtherText: 'Text',
          qOtherSegments: 'Mini Segments',
          qOtherRings: 'Mini Rings',
          qOtherRows: 'Rows',
          qOtherHidden: 'Hidden',
          qStyleSegments: 'Segments',
          qStyleBar: 'Bar',
          qStyleRings: 'Rings',
          qStyleGauge: 'Gauge',
          qStyleDots: 'Dots',
          qStyleCompact: 'Compact',
          modSuggest: 'Prompt Suggestions',
          modSuggestDescPre: 'Predicts the next prompt after each turn; press ',
          modSuggestDescMid: ' or ',
          modSuggestDescPost: ' to accept (uses your current account quota; pre-warms ',
          modSuggestDescEnd: ' on send/generation and sleeps after 12 min idle)',
          agyIdle: 'Stopped',
          agyStandby: 'Standby',
          agyWarming: 'Warming up…',
          agyReady: 'agy Ready',
          agyMissing: 'agy not found',
          agyMissingDescPre: 'Requires Antigravity CLI (',
          agyMissingDescMid: '). After installing, run ',
          agyMissingDescPost: ' once in your terminal to sign in, or set ',
          agyMissingDescEnd: '.',
          agyCopyCmd: 'Copy',
          agyCopied: 'Copied',
          agyRecheck: 'Re-detect',
          agyRechecking: 'Checking…',
          agyInstallDocs: 'Install docs',
          agyModelInvalid: 'Model unavailable',
          agyAuthNeeded: 'Sign in required',
          agyWorkerErr: 'Worker error',
          agyModelInvalidPre: 'Model ',
          agyModelInvalidPost: ' is no longer available. Refresh models and choose another one.',
          agyAuthNeededDesc: 'agy is not signed in. Run agy in your terminal to authenticate, then retry.',
          agyWorkerErrDesc: 'agy worker failed to start. Check your model or network and retry.',
          agyRefreshModelsBtn: 'Refresh models',
          agyRetryBtn: 'Retry',
          suggestModelLbl: 'Suggestion Model',
          suggestModelDescPre: 'From ',
          suggestModelDescPost: '; Gemini 4 Hydrogen Low recommended',
          refreshModelsTitle: 'Refresh agy models',
          menuModelsHdr: 'Models',
          menuEffortHdr: 'Thinking effort',
          recommendedBadge: 'Rec',
          modSsh: 'SSH Remote Read-Only Telemetry',
          modSshDesc: 'Extracts sanitized numeric metadata via remote read-only Python with zero local .db copy',
          sshHostsLbl: 'Allowed SSH Hosts (sshHosts)',
          addHostBtn: '+ Add host',
          addHostPlaceholder: 'e.g. node032',
          addHostOk: 'Add',
          layoutLbl: 'Status Bar Density',
          layoutDesc: 'Compact shows speed, context & cache; Detailed adds TTFT and step output',
          layoutCompact: 'Compact',
          layoutDetailed: 'Detailed',
          cacheLbl: 'Cache Hit Rate Scope',
          cacheDesc: 'Display cumulative session cache hit rate or last-step hit rate',
          cacheSession: 'Session',
          cacheStep: 'Step',
          fontsResetBtn: 'Reset defaults',
          fontsModeLbl: 'Custom Font Scope',
          fontsModeDesc: 'Apply one font globally or customize UI, Chat, and Code separately',
          fontsModeGlobal: 'Global',
          fontsModeSplit: 'Split (UI / Chat / Code)',
          fontGlobalLbl: 'Global Font',
          fontGlobalDesc: 'Applies to UI chrome and chat messages while keeping code monospace',
          fontUiLbl: 'UI Font',
          fontUiDesc: 'Sidebar, buttons, menus, and settings panel',
          fontChatLbl: 'Chat Message Font',
          fontChatDesc: 'Assistant replies, user bubbles, and composer',
          fontCodeLbl: 'Code & Monospace Font',
          fontCodeDesc: 'Code blocks, inline code, code review, editors, and monospace metrics',
          fontCodexDefault: uiState.config.modules.theme !== false ? 'Follow Codex Theme' : 'IDE Default',
          secUpdate: 'Updates',
          updTitle: 'Plugin Version',
          updDescIdle: 'Check GitHub for updates and apply directly; user/ config is preserved',
          updDescChecking: 'Checking GitHub for the latest release and manifest…',
          updDescUpToDate: 'You are running the latest version',
          updDescAhead: 'Local build is ahead of remote release',
          updDescAvailable: 'A newer release is available; updates apply live without restarting Antigravity',
          updDescMainDiff: 'Remote main branch differs (hotfix or local changes); click Sync main to pull latest',
          updDescUpdating: 'Downloading and verifying update files while backing up previous version…',
          updDescApplied: 'Update applied; restarting background daemon to hot-reload this window…',
          updPillChecking: 'Checking…',
          updPillLatest: 'Up to date',
          updPillAhead: 'Local ahead',
          updPillAvailablePrefix: 'New ',
          updPillMainDiff: 'main differs',
          updPillUpdating: 'Updating…',
          updPillApplied: 'Updated',
          updPillErr: 'Failed',
          updBtnCheck: 'Check for Updates',
          updBtnChecking: 'Checking…',
          updBtnApply: 'Update Now',
          updBtnSyncMain: 'Sync main',
          updBtnUpdating: 'Updating…'
        };
        if (isThaiUi()) {
          const dict = window.__ag_i18n_dict || {};
          for (const key of Object.keys(strings)) {
            if (typeof strings[key] === 'string') strings[key] = dict[strings[key]] || strings[key];
          }
        }
        return strings;
      }

      function escHtml(s) {
        return String(s || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function findSelectedModelInfo(modelId) {
        const families = uiState.families || AG_SETTINGS_FALLBACK_FAMILIES;
        for (let i = 0; i < families.length; i++) {
          const fam = families[i];
          if (fam.singleId === modelId) {
            return { family: fam, effortLabel: '' };
          }
          if (Array.isArray(fam.efforts)) {
            for (let j = 0; j < fam.efforts.length; j++) {
              if (fam.efforts[j].id === modelId) {
                return { family: fam, effortLabel: fam.efforts[j].label };
              }
            }
          }
        }
        return {
          family: { key: '', name: modelId || 'Gemini 3.8 Flash', efforts: [] },
          effortLabel: ''
        };
      }

      function callDaemonBinding(bindingName, payloadObj, timeoutMs = 15000) {
        return new Promise((resolve) => {
          if (disposed) return resolve(null);
          const fn = window[bindingName];
          if (typeof fn !== 'function') return resolve(null);
          reqSeq += 1;
          const reqId = `cfg-${Date.now()}-${reqSeq}`;
          const timer = setTimeout(() => {
            pendingReqs.delete(reqId);
            resolve(null);
          }, timeoutMs);
          pendingReqs.set(reqId, {
            timer,
            resolve: (res) => {
              clearTimeout(timer);
              resolve(res);
            }
          });
          try {
            fn(JSON.stringify(Object.assign({ reqId }, payloadObj || {})));
          } catch {
            clearTimeout(timer);
            pendingReqs.delete(reqId);
            resolve(null);
          }
        });
      }

      function getPromptStrings() {
        const thai = (uiState.config.locale || boot.locale) === 'th-TH';
        return thai
          ? {
              title: 'คลัง Prompt และ Template',
              hint: 'จัดเก็บ ค้นหา แก้ไข และนำ Prompt กลับมาใช้ได้ โดยข้อมูลอยู่ในโฟลเดอร์ user/',
              search: 'ค้นหา Prompt...',
              add: '+ เพิ่ม Prompt',
              save: 'บันทึก',
              cancel: 'ยกเลิก',
              copy: 'คัดลอก',
              edit: 'แก้ไข',
              remove: 'ลบ',
              export: 'ส่งออก',
              import: 'นำเข้า',
              titleField: 'ชื่อ Prompt',
              category: 'หมวดหมู่',
              tags: 'Tags (คั่นด้วยเครื่องหมายจุลภาค)',
              content: 'เนื้อหา Prompt / Template',
              empty: 'ยังไม่มี Prompt เริ่มสร้างรายการแรกได้เลย',
              saved: 'บันทึก Prompt แล้ว',
              deleted: 'ลบ Prompt แล้ว',
              copied: 'คัดลอก Prompt แล้ว',
              importDone: 'นำเข้า Prompt แล้ว',
              confirmDelete: 'ต้องการลบ Prompt นี้หรือไม่?',
              error: 'ดำเนินการไม่สำเร็จ'
            }
          : {
              title: 'Prompt Library & Template Manager',
              hint: 'Save, search, edit and reuse prompts. Data stays in your user/ folder.',
              search: 'Search prompts...',
              add: '+ New prompt',
              save: 'Save',
              cancel: 'Cancel',
              copy: 'Copy',
              edit: 'Edit',
              remove: 'Delete',
              export: 'Export',
              import: 'Import',
              titleField: 'Prompt title',
              category: 'Category',
              tags: 'Tags (comma separated)',
              content: 'Prompt / template content',
              empty: 'No prompts yet. Create your first prompt.',
              saved: 'Prompt saved',
              deleted: 'Prompt deleted',
              copied: 'Prompt copied',
              importDone: 'Prompts imported',
              confirmDelete: 'Delete this prompt?',
              error: 'Operation failed'
            };
      }

      async function loadPromptLibrary() {
        const res = await callDaemonBinding('__agPromptLibrary', { action: 'list' });
        if (!disposed && res?.ok) {
          promptItems = Array.isArray(res.prompts) ? res.prompts : [];
          renderPane();
        }
      }

      async function runPromptLibraryAction(action, payload = {}, notice = '') {
        if (promptBusy) return null;
        promptBusy = true;
        renderPane();
        const res = await callDaemonBinding('__agPromptLibrary', { action, ...payload }, 20000);
        promptBusy = false;
        if (disposed) return res;
        if (res?.ok) {
          promptItems = Array.isArray(res.prompts) ? res.prompts : promptItems;
          promptNotice = notice;
        } else {
          promptNotice = res?.error || getPromptStrings().error;
        }
        renderPane();
        return res;
      }

      function renderPromptLibrary() {
        const s = getPromptStrings();
        const query = promptQuery.trim().toLocaleLowerCase();
        const visible = promptItems.filter((item) =>
          !query || [item.title, item.content, item.category, ...(item.tags || [])].join(' ').toLocaleLowerCase().includes(query)
        );
        const cards = visible.map((item) =>
          '<article class="ag-prompt-card">' +
            '<div class="ag-prompt-card-main"><strong>' + escHtml(item.title) + '</strong>' +
            '<span class="ag-prompt-meta">' + escHtml(item.category || '') + (item.tags?.length ? ' · ' + escHtml(item.tags.join(', ')) : '') + '</span>' +
            '<p>' + escHtml(item.content.slice(0, 180)) + (item.content.length > 180 ? '…' : '') + '</p></div>' +
            '<div class="ag-prompt-actions">' +
              '<button type="button" data-prompt-copy="' + escHtml(item.id) + '">' + escHtml(s.copy) + '</button>' +
              '<button type="button" data-prompt-edit="' + escHtml(item.id) + '">' + escHtml(s.edit) + '</button>' +
              '<button type="button" data-prompt-delete="' + escHtml(item.id) + '">' + escHtml(s.remove) + '</button>' +
            '</div></article>'
        ).join('');
        return '<section class="ag-prompt-library">' +
          '<div class="ag-s-section-head"><span class="ag-s-section-title">' + escHtml(s.title) + '</span></div>' +
          '<div class="ag-s-card ag-prompt-library-card">' +
            '<p class="ag-s-row-desc">' + escHtml(s.hint) + '</p>' +
            '<div class="ag-prompt-toolbar">' +
              '<input id="ag-prompt-search" type="search" value="' + escHtml(promptQuery) + '" placeholder="' + escHtml(s.search) + '" />' +
              '<button type="button" data-prompt-new>' + escHtml(s.add) + '</button>' +
              '<button type="button" data-prompt-export>' + escHtml(s.export) + '</button>' +
              '<button type="button" data-prompt-import>' + escHtml(s.import) + '</button>' +
              '<input id="ag-prompt-import-file" type="file" accept="application/json,.json" hidden />' +
            '</div>' +
            (promptNotice ? '<p class="ag-prompt-notice" role="status">' + escHtml(promptNotice) + '</p>' : '') +
            (promptBusy ? '<p class="ag-s-row-desc">…</p>' : '') +
            cards +
            (!cards ? '<p class="ag-prompt-empty">' + escHtml(s.empty) + '</p>' : '') +
            '<div class="ag-prompt-editor">' +
              '<input id="ag-prompt-title" type="text" maxlength="120" value="' + escHtml(promptDraft.title) + '" placeholder="' + escHtml(s.titleField) + '" />' +
              '<div class="ag-prompt-fields">' +
                '<input id="ag-prompt-category" type="text" maxlength="60" value="' + escHtml(promptDraft.category) + '" placeholder="' + escHtml(s.category) + '" />' +
                '<input id="ag-prompt-tags" type="text" maxlength="300" value="' + escHtml(promptDraft.tags) + '" placeholder="' + escHtml(s.tags) + '" />' +
              '</div>' +
              '<textarea id="ag-prompt-content" maxlength="20000" rows="5" placeholder="' + escHtml(s.content) + '">' + escHtml(promptDraft.content) + '</textarea>' +
              '<div class="ag-prompt-editor-actions">' +
                '<button type="button" data-prompt-save' + (promptBusy ? ' disabled' : '') + '>' + escHtml(s.save) + '</button>' +
                '<button type="button" data-prompt-cancel>' + escHtml(s.cancel) + '</button>' +
              '</div>' +
            '</div>' +
          '</div></section>';
      }

      function getCurrentProjectContext() {
        let projectId = '';
        try { projectId = new URL(window.location.href).searchParams.get('project') || ''; } catch {}
        const projectName = document.querySelector('[data-testid="breadcrumb-segment"]')?.textContent?.trim() ||
          document.querySelector('[data-testid="project-header"]')?.textContent?.trim() || '';
        return { projectId, projectName };
      }

      function getWorkspaceProfileStrings() {
        const thai = (uiState.config.locale || boot.locale) === 'th-TH';
        return thai
          ? {
              title: 'โปรไฟล์ Workspace',
              hint: 'บันทึกชุดการตั้งค่าตามโปรเจกต์ เลือกใช้เมื่อสลับ Workspace โดยไม่เขียนทับข้อมูลโปรไฟล์อื่น',
              current: 'โปรเจกต์ปัจจุบัน',
              name: 'ชื่อโปรไฟล์',
              projectId: 'Project ID',
              locale: 'ภาษา',
              preset: 'ธีม',
              layout: 'รูปแบบแถบสถานะ',
              cache: 'ขอบเขตแคช',
              save: 'บันทึกโปรไฟล์',
              new: '+ โปรไฟล์ใหม่',
              apply: 'ใช้โปรไฟล์นี้',
              edit: 'แก้ไข',
              delete: 'ลบ',
              cancel: 'ยกเลิก',
              active: 'กำลังใช้งาน',
              none: 'ยังไม่มีโปรไฟล์',
              confirmDelete: 'ลบโปรไฟล์นี้หรือไม่?',
              applied: 'ใช้โปรไฟล์แล้ว'
            }
          : {
              title: 'Workspace Profiles',
              hint: 'Save settings per project and apply a profile when switching workspaces.',
              current: 'Current project',
              name: 'Profile name',
              projectId: 'Project ID',
              locale: 'Language',
              preset: 'Theme',
              layout: 'Status bar layout',
              cache: 'Cache scope',
              save: 'Save profile',
              new: '+ New profile',
              apply: 'Apply profile',
              edit: 'Edit',
              delete: 'Delete',
              cancel: 'Cancel',
              active: 'Active',
              none: 'No profiles yet',
              confirmDelete: 'Delete this profile?',
              applied: 'Profile applied'
            };
      }

      async function loadWorkspaceProfiles() {
        const res = await callDaemonBinding('__agWorkspaceProfiles', { action: 'list' });
        if (!disposed && res?.ok) {
          workspaceProfiles = Array.isArray(res.profiles) ? res.profiles : [];
          activeWorkspaceProfileId = res.activeProfileId || '';
          renderPane();
        }
      }

      async function runWorkspaceProfileAction(action, payload = {}) {
        if (workspaceProfileBusy) return null;
        workspaceProfileBusy = true;
        renderPane();
        const res = await callDaemonBinding('__agWorkspaceProfiles', { action, ...payload }, 20000);
        workspaceProfileBusy = false;
        if (disposed) return res;
        if (res?.ok) {
          workspaceProfiles = Array.isArray(res.profiles) ? res.profiles : workspaceProfiles;
          activeWorkspaceProfileId = res.activeProfileId || '';
          workspaceProfileNotice = '';
        } else {
          workspaceProfileNotice = res?.error || 'Workspace profile operation failed';
        }
        renderPane();
        return res;
      }

      function renderWorkspaceProfiles() {
        const s = getWorkspaceProfileStrings();
        const current = getCurrentProjectContext();
        const matching = workspaceProfiles.filter((profile) => profile.projectId && profile.projectId === current.projectId);
        const cards = workspaceProfiles.map((profile) =>
          '<article class="ag-profile-card">' +
            '<div class="ag-profile-main"><strong>' + escHtml(profile.name) + '</strong>' +
            '<span class="ag-prompt-meta">' + escHtml(profile.projectId || 'Global profile') +
              (profile.id === activeWorkspaceProfileId ? ' · ' + escHtml(s.active) : '') + '</span></div>' +
            '<div class="ag-prompt-actions">' +
              '<button type="button" data-profile-apply="' + escHtml(profile.id) + '">' + escHtml(s.apply) + '</button>' +
              '<button type="button" data-profile-edit="' + escHtml(profile.id) + '">' + escHtml(s.edit) + '</button>' +
              '<button type="button" data-profile-delete="' + escHtml(profile.id) + '">' + escHtml(s.delete) + '</button>' +
            '</div></article>'
        ).join('');
        return '<section class="ag-workspace-profiles">' +
          '<div class="ag-s-section-head"><span class="ag-s-section-title">' + escHtml(s.title) + '</span></div>' +
          '<div class="ag-s-card ag-profile-library-card">' +
            '<p class="ag-s-row-desc">' + escHtml(s.hint) + '</p>' +
            '<div class="ag-profile-current"><strong>' + escHtml(s.current) + ':</strong> ' +
              escHtml(current.projectName || '—') + ' <span class="ag-prompt-meta">' + escHtml(current.projectId || 'Project ID unavailable') + '</span>' +
              (matching.length ? ' · ' + matching.length + ' matching' : '') + '</div>' +
            '<div class="ag-prompt-toolbar"><button type="button" data-profile-new>' + escHtml(s.new) + '</button></div>' +
            (workspaceProfileNotice ? '<p class="ag-prompt-notice" role="status">' + escHtml(workspaceProfileNotice) + '</p>' : '') +
            (workspaceProfileBusy ? '<p class="ag-s-row-desc">…</p>' : '') +
            (cards || '<p class="ag-prompt-empty">' + escHtml(s.none) + '</p>') +
            '<div class="ag-prompt-editor">' +
              '<input id="ag-profile-name" maxlength="80" value="' + escHtml(workspaceProfileDraft.name) + '" placeholder="' + escHtml(s.name) + '" />' +
              '<input id="ag-profile-project" maxlength="128" value="' + escHtml(workspaceProfileDraft.projectId) + '" placeholder="' + escHtml(s.projectId) + '" />' +
              '<div class="ag-prompt-fields">' +
                '<label>' + escHtml(s.locale) + '<select id="ag-profile-locale">' +
                  '<option value="th-TH"' + (workspaceProfileDraft.locale === 'th-TH' ? ' selected' : '') + '>ไทย</option>' +
                  '<option value="en"' + (workspaceProfileDraft.locale === 'en' ? ' selected' : '') + '>English</option>' +
                  '<option value="zh-CN"' + (workspaceProfileDraft.locale === 'zh-CN' ? ' selected' : '') + '>' + String.fromCodePoint(3616,3634,3625,3634,3592,3637,3609,3605,3633,3623,3618,3656,3629) + '</option>' +
                '</select></label>' +
                '<label>' + escHtml(s.preset) + '<select id="ag-profile-preset">' +
                  '<option value="codex-pure-white"' + (workspaceProfileDraft.preset === 'codex-pure-white' ? ' selected' : '') + '>Codex Light</option>' +
                  '<option value="codex-dark"' + (workspaceProfileDraft.preset === 'codex-dark' ? ' selected' : '') + '>Codex Dark</option>' +
                '</select></label>' +
                '<label>' + escHtml(s.layout) + '<select id="ag-profile-layout">' +
                  '<option value="compact"' + (workspaceProfileDraft.telemetryLayout === 'compact' ? ' selected' : '') + '>Compact</option>' +
                  '<option value="detailed"' + (workspaceProfileDraft.telemetryLayout === 'detailed' ? ' selected' : '') + '>Detailed</option>' +
                '</select></label>' +
                '<label>' + escHtml(s.cache) + '<select id="ag-profile-cache">' +
                  '<option value="session"' + (workspaceProfileDraft.telemetryCacheMode === 'session' ? ' selected' : '') + '>Session</option>' +
                  '<option value="step"' + (workspaceProfileDraft.telemetryCacheMode === 'step' ? ' selected' : '') + '>Step</option>' +
                '</select></label>' +
              '</div>' +
              '<div class="ag-prompt-editor-actions"><button type="button" data-profile-save>' + escHtml(s.save) + '</button>' +
                '<button type="button" data-profile-cancel>' + escHtml(s.cancel) + '</button></div>' +
          '</div></div></section>';
      }

      function renderCommandShortcutManager() {
        const thai = (uiState.config.locale || 'th-TH') === 'th-TH';
        const s = thai
          ? { title: 'Command Palette และตัวจัดการ Shortcut', hint: 'ใช้ Ctrl+Alt+P เพื่อเปิดชุดคำสั่ง และกำหนดปุ่มลัดของคำสั่งแต่ละรายการได้', palette: 'ปุ่มเปิด Command Palette', save: 'บันทึก Shortcut', empty: 'เว้นว่างเพื่อไม่กำหนดปุ่มลัด' }
          : { title: 'Command Palette & Shortcut Manager', hint: 'Press Ctrl+Alt+P to open the palette and assign shortcuts to individual commands.', palette: 'Command Palette shortcut', save: 'Save shortcuts', empty: 'Leave blank to disable a shortcut' };
        const commands = [
          ['toggle-theme', thai ? 'สลับธีม' : 'Toggle theme'],
          ['toggle-telemetry-layout', thai ? 'สลับรูปแบบ Telemetry' : 'Toggle telemetry layout'],
          ['toggle-cache-mode', thai ? 'สลับขอบเขตแคช' : 'Toggle cache scope'],
          ['toggle-i18n', thai ? 'สลับการแปลภาษา' : 'Toggle localization'],
          ['toggle-metrics', thai ? 'สลับ Telemetry' : 'Toggle telemetry'],
          ['toggle-prompt-suggestions', thai ? 'สลับ Prompt Suggestions' : 'Toggle prompt suggestions'],
          ['refresh-telemetry', thai ? 'รีเฟรช Telemetry' : 'Refresh telemetry']
        ];
        const current = uiState.config.commandShortcuts || {};
        return '<section class="ag-command-shortcut-manager"><div class="ag-s-section-head"><span class="ag-s-section-title">' + escHtml(s.title) + '</span></div>' +
          '<div class="ag-s-card ag-command-shortcut-card"><p class="ag-s-row-desc">' + escHtml(s.hint) + '</p>' +
          '<label class="ag-command-palette-hotkey">' + escHtml(s.palette) +
            '<select id="ag-command-palette-hotkey">' +
              '<option value="Ctrl+Alt+P"' + ((uiState.config.commandPaletteShortcut || 'Ctrl+Alt+P') === 'Ctrl+Alt+P' ? ' selected' : '') + '>Ctrl+Alt+P</option>' +
              '<option value="Alt+Shift+P"' + (uiState.config.commandPaletteShortcut === 'Alt+Shift+P' ? ' selected' : '') + '>Alt+Shift+P</option>' +
              '<option value="Ctrl+Shift+Alt+P"' + (uiState.config.commandPaletteShortcut === 'Ctrl+Shift+Alt+P' ? ' selected' : '') + '>Ctrl+Shift+Alt+P</option>' +
            '</select></label>' +
          '<div class="ag-command-shortcut-grid">' + commands.map(([id, label]) =>
            '<label>' + escHtml(label) + '<input id="ag-cmd-shortcut-' + id + '" type="text" maxlength="24" value="' + escHtml(current[id] || '') + '" placeholder="' + escHtml(s.empty) + '" /></label>'
          ).join('') + '</div>' +
          '<div class="ag-prompt-editor-actions"><button type="button" data-command-shortcuts-save>' + escHtml(s.save) + '</button></div></div></section>';
      }

      async function loadMessageBookmarks() {
        const res = await callDaemonBinding('__agMessageBookmarks', { action: 'list' });
        if (!disposed && res?.ok) {
          messageBookmarks = Array.isArray(res.bookmarks) ? res.bookmarks : [];
          renderPane();
        }
      }

      async function runBookmarkAction(action, payload = {}) {
        if (bookmarkBusy) return null;
        bookmarkBusy = true;
        renderPane();
        const res = await callDaemonBinding('__agMessageBookmarks', { action, ...payload }, 20000);
        bookmarkBusy = false;
        if (disposed) return res;
        if (res?.ok) {
          if (Array.isArray(res.bookmarks)) messageBookmarks = res.bookmarks;
          bookmarkNotice = '';
        } else {
          bookmarkNotice = res?.error || 'Bookmark operation failed';
        }
        renderPane();
        return res;
      }

      function renderMessageBookmarks() {
        const thai = (uiState.config.locale || 'th-TH') === 'th-TH';
        const s = thai
          ? { title: 'ข้อความที่บันทึกไว้', hint: 'บันทึกข้อความไว้ในเครื่องนี้เท่านั้น และส่งออกเป็น Markdown หรือ JSON ได้', search: 'ค้นหาข้อความที่บันทึก...', empty: 'ยังไม่มีข้อความที่บันทึก', exportMd: 'ส่งออก Markdown', exportJson: 'ส่งออก JSON', remove: 'ลบ' }
          : { title: 'Message Bookmarks & Export', hint: 'Bookmarks are stored locally on this device. Export as Markdown or JSON.', search: 'Search saved messages...', empty: 'No saved messages yet', exportMd: 'Export Markdown', exportJson: 'Export JSON', remove: 'Delete' };
        const query = bookmarkQuery.trim().toLocaleLowerCase();
        const visible = messageBookmarks.filter((item) =>
          !query || [item.title, item.snippet, item.content, item.role].join(' ').toLocaleLowerCase().includes(query)
        );
        const cards = visible.map((item) =>
          '<article class="ag-bookmark-card"><div class="ag-bookmark-main"><strong>' +
          escHtml(item.title || item.role) + '</strong><span class="ag-prompt-meta">' +
          escHtml(item.role + ' · ' + item.conversationId) + '</span><p>' +
          escHtml(item.snippet || item.content.slice(0, 240)) + '</p></div>' +
          '<div class="ag-prompt-actions"><button type="button" data-bookmark-export-one="' + escHtml(item.id) + '">' +
          (thai ? 'ส่งออก' : 'Export') + '</button><button type="button" data-bookmark-delete="' +
          escHtml(item.id) + '">' + escHtml(s.remove) + '</button></div></article>'
        ).join('');
        return '<section class="ag-message-bookmarks"><div class="ag-s-section-head"><span class="ag-s-section-title">' +
          escHtml(s.title) + '</span></div><div class="ag-s-card ag-bookmark-library-card"><p class="ag-s-row-desc">' +
          escHtml(s.hint) + '</p><div class="ag-prompt-toolbar"><input id="ag-bookmark-search" type="search" value="' +
          escHtml(bookmarkQuery) + '" placeholder="' + escHtml(s.search) + '" />' +
          '<button type="button" data-bookmark-export-md>' + escHtml(s.exportMd) + '</button>' +
          '<button type="button" data-bookmark-export-json>' + escHtml(s.exportJson) + '</button></div>' +
          (bookmarkNotice ? '<p class="ag-prompt-notice" role="status">' + escHtml(bookmarkNotice) + '</p>' : '') +
          (bookmarkBusy ? '<p class="ag-s-row-desc">…</p>' : '') +
          (cards || '<p class="ag-prompt-empty">' + escHtml(s.empty) + '</p>') +
          '</div></section>';
      }

      async function runCompatibilityInspection() {
        if (compatibilityBusy) return;
        compatibilityBusy = true;
        compatibilityNotice = '';
        renderPane();
        const res = await callDaemonBinding('__agCompatibilityInspect', {}, 30000);
        compatibilityBusy = false;
        if (disposed) return;
        if (res?.ok) compatibilityReport = res;
        else compatibilityNotice = res?.error || 'Compatibility inspection failed';
        renderPane();
      }

      function renderCompatibilityInspector() {
        const thai = (uiState.config.locale || 'th-TH') === 'th-TH';
        const s = thai
          ? { title: 'ตรวจสอบความเข้ากันได้ของ Modules', hint: 'ตรวจสอบไฟล์ Manifest, เวอร์ชัน Node.js, โมดูลที่เปิดใช้งาน, ลำดับ Runtime และข้อมูลผู้ใช้ โดยไม่แก้ไขไฟล์', run: 'เริ่มตรวจสอบ', empty: 'ยังไม่ได้ตรวจสอบ', passed: 'ผ่าน', warnings: 'คำเตือน', errors: 'ข้อผิดพลาด' }
          : { title: 'Module Compatibility Inspector', hint: 'Checks manifest integrity, Node.js, enabled modules, runtime order and user data without changing files.', run: 'Run inspection', empty: 'Not inspected yet', passed: 'Passed', warnings: 'Warnings', errors: 'Errors' };
        const checks = compatibilityReport?.checks || [];
        const rows = checks.map((item) =>
          '<article class="ag-compat-check is-' + escHtml(item.severity) + '">' +
            '<div><strong>' + escHtml(item.title) + '</strong><p>' + escHtml(item.detail) + '</p>' +
            (item.remediation ? '<small>' + escHtml(item.remediation) + '</small>' : '') + '</div>' +
            '<span>' + escHtml(item.severity.toUpperCase()) + '</span></article>'
        ).join('');
        const summary = compatibilityReport?.summary;
        return '<section class="ag-compatibility-inspector"><div class="ag-s-section-head"><span class="ag-s-section-title">' +
          escHtml(s.title) + '</span></div><div class="ag-s-card ag-compatibility-card"><p class="ag-s-row-desc">' +
          escHtml(s.hint) + '</p><div class="ag-prompt-toolbar"><button type="button" data-compatibility-run' +
          (compatibilityBusy ? ' disabled' : '') + '>' + (compatibilityBusy ? '…' : escHtml(s.run)) + '</button></div>' +
          (compatibilityNotice ? '<p class="ag-prompt-notice" role="status">' + escHtml(compatibilityNotice) + '</p>' : '') +
          (summary ? '<div class="ag-compat-summary"><span>' + escHtml(s.passed) + ': ' + summary.passed +
            '</span><span>' + escHtml(s.warnings) + ': ' + summary.warnings + '</span><span>' +
            escHtml(s.errors) + ': ' + summary.errors + '</span></div>' : '') +
          (rows || '<p class="ag-prompt-empty">' + escHtml(s.empty) + '</p>') +
          '</div></section>';
      }

      async function loadConfigurationHistory() {
        const res = await callDaemonBinding('__agConfigurationHistory', { action: 'list' });
        if (!disposed && res?.ok) {
          configurationHistoryEntries = Array.isArray(res.entries) ? res.entries : [];
          renderPane();
        }
      }

      async function runConfigurationHistoryAction(action, payload = {}) {
        if (configurationHistoryBusy) return null;
        configurationHistoryBusy = true;
        renderPane();
        const res = await callDaemonBinding('__agConfigurationHistory', { action, ...payload }, 30000);
        configurationHistoryBusy = false;
        if (disposed) return res;
        if (res?.ok) {
          if (action === 'preview') configurationHistoryPreview = res;
          if (action === 'restore') {
            configurationHistoryPreview = null;
            applyRemoteState(res, true);
            configurationHistoryNotice = 'Configuration restored';
          } else if (action === 'snapshot') {
            configurationHistoryNotice = 'Snapshot created';
          }
          if (Array.isArray(res.entries)) configurationHistoryEntries = res.entries;
          loadConfigurationHistory();
        } else {
          configurationHistoryNotice = res?.error || 'Configuration history operation failed';
        }
        renderPane();
        return res;
      }

      function renderConfigurationHistory() {
        const thai = (uiState.config.locale || 'th-TH') === 'th-TH';
        const s = thai
          ? { title: 'ประวัติการตั้งค่า', hint: 'บันทึกเฉพาะค่าที่ระบบจัดการ ไม่รวมข้อมูลลับหรือคีย์ที่ไม่รู้จัก การกู้คืนจะไม่เขียนทับค่าที่อยู่นอกขอบเขตนี้', snapshot: 'สร้าง Snapshot', empty: 'ยังไม่มีประวัติการตั้งค่า', preview: 'ดูความแตกต่าง', restore: 'กู้คืน', confirm: 'ยืนยันการกู้คืนการตั้งค่าจาก Snapshot นี้หรือไม่?', noChanges: 'ไม่มีค่าที่แตกต่าง', current: 'ปัจจุบัน', saved: 'ใน Snapshot' }
          : { title: 'Configuration History', hint: 'Stores only managed settings, not unknown fields or secrets. Restore preserves unrelated user data.', snapshot: 'Create snapshot', empty: 'No configuration history yet', preview: 'Preview changes', restore: 'Restore', confirm: 'Restore configuration from this snapshot?', noChanges: 'No differences', current: 'Current', saved: 'In snapshot' };
        const rows = configurationHistoryEntries.map((entry) =>
          '<article class="ag-history-entry"><div><strong>' + escHtml(entry.createdAt) + '</strong><span class="ag-prompt-meta">' +
          escHtml(entry.source + ' · ' + (entry.summary || []).join(', ')) + '</span></div><div class="ag-prompt-actions">' +
          '<button type="button" data-history-preview="' + escHtml(entry.id) + '">' + escHtml(s.preview) + '</button>' +
          '<button type="button" data-history-restore="' + escHtml(entry.id) + '">' + escHtml(s.restore) + '</button></div></article>'
        ).join('');
        const previewRows = configurationHistoryPreview?.changes?.length
          ? configurationHistoryPreview.changes.map((change) =>
              '<div class="ag-history-diff"><strong>' + escHtml(change.key) + '</strong>' +
              '<div><small>' + escHtml(s.current) + '</small><code>' + escHtml(JSON.stringify(change.current)) + '</code></div>' +
              '<div><small>' + escHtml(s.saved) + '</small><code>' + escHtml(JSON.stringify(change.restore)) + '</code></div></div>'
            ).join('')
          : configurationHistoryPreview ? '<p class="ag-prompt-empty">' + escHtml(s.noChanges) + '</p>' : '';
        return '<section class="ag-configuration-history"><div class="ag-s-section-head"><span class="ag-s-section-title">' +
          escHtml(s.title) + '</span></div><div class="ag-s-card ag-history-card"><p class="ag-s-row-desc">' +
          escHtml(s.hint) + '</p><div class="ag-prompt-toolbar"><button type="button" data-history-snapshot' +
          (configurationHistoryBusy ? ' disabled' : '') + '>' + escHtml(s.snapshot) + '</button></div>' +
          (configurationHistoryNotice ? '<p class="ag-prompt-notice" role="status">' + escHtml(configurationHistoryNotice) + '</p>' : '') +
          (configurationHistoryBusy ? '<p class="ag-s-row-desc">…</p>' : '') +
          (rows || '<p class="ag-prompt-empty">' + escHtml(s.empty) + '</p>') +
          (previewRows ? '<div class="ag-history-preview">' + previewRows + '</div>' : '') +
          '</div></section>';
      }

      window.__ag_on_settings_state = (reqId, payload) => {
        if (disposed) return;
        const entry = pendingReqs.get(reqId);
        if (entry) {
          pendingReqs.delete(reqId);
          entry.resolve(payload);
        }
      };

      function applyRemoteState(res, flashSaved) {
        if (!res || !res.ok) return;
        if (res.config) {
          uiState.config = {
            preset: res.config.preset || uiState.config.preset || 'codex-pure-white',
            locale: res.config.locale || uiState.config.locale || 'th-TH',
            telemetryLayout: res.config.telemetryLayout || uiState.config.telemetryLayout,
            telemetryCacheMode: res.config.telemetryCacheMode || uiState.config.telemetryCacheMode,
            commandPaletteShortcut: res.config.commandPaletteShortcut || uiState.config.commandPaletteShortcut || 'Ctrl+Alt+P',
            commandShortcuts: res.config.commandShortcuts || uiState.config.commandShortcuts || {},
            quotaStyle: res.config.quotaStyle || uiState.config.quotaStyle,
            quotaOtherStyle: res.config.quotaOtherStyle || uiState.config.quotaOtherStyle,
            fonts: res.config.fonts ? normalizeLocalFonts(res.config.fonts) : uiState.config.fonts,
            promptSuggestionModel: res.config.promptSuggestionModel || uiState.config.promptSuggestionModel,
            sshHosts: Array.isArray(res.config.sshHosts) ? res.config.sshHosts.slice() : uiState.config.sshHosts,
            modules: Object.assign({}, uiState.config.modules, res.config.modules || {})
          };
        }
        if (res.agyStatus) {
          uiState.agyStatus = Object.assign({}, res.agyStatus);
          window.__ag_settings_agy_cache = Object.assign({}, res.agyStatus);
        }
        if (res.modelsInfo && Array.isArray(res.modelsInfo.families) && res.modelsInfo.families.length > 0) {
          uiState.families = res.modelsInfo.families;
          window.__ag_settings_models_cache = res.modelsInfo.families;
        }
        if (res.installedFonts && typeof res.installedFonts === 'object') {
          uiState.installedFonts = {
            sans: Array.isArray(res.installedFonts.sans) ? res.installedFonts.sans.slice() : [],
            mono: Array.isArray(res.installedFonts.mono) ? res.installedFonts.mono.slice() : []
          };
          window.__ag_settings_fonts_cache = uiState.installedFonts;
        }
        if (flashSaved) {
          window.__ag_settings_saved_label = flashSaved === 'refreshed' ? 'refreshed' : 'saved';
          window.__ag_settings_saved_until = Date.now() + 1800;
        }
        renderPane();
        syncStatusPoller();
      }

      async function fetchSettingsState({ includeModels = false, refreshModels = false, forceReload = false } = {}) {
        if (forceReload) {
          refreshingAll = true;
          window.__ag_settings_saved_label = 'refreshed';
          window.__ag_settings_saved_until = Date.now() + 2400;
          const paneEl = document.getElementById('ag-settings-pane');
          if (paneEl) window.__ag_settings_scroll_top = paneEl.scrollTop;
          updateRefreshSpin();
        }
        if (refreshModels) {
          refreshingModels = true;
          updateRefreshSpin();
        }
        const res = await callDaemonBinding('__agGetSettingsState', { includeModels, refreshModels, forceReload });
        if (disposed) return;
        if (forceReload) {
          refreshingAll = false;
          updateRefreshSpin();
        }
        if (refreshModels) {
          refreshingModels = false;
          updateRefreshSpin();
        }
        if (res) {
          applyRemoteState(res, forceReload ? 'refreshed' : false);
        }
      }

      function armApplyTimeout(delayMs = APPLY_RELOAD_TIMEOUT_MS) {
        if (applyTimeoutTimer) clearTimeout(applyTimeoutTimer);
        applyTimeoutTimer = setTimeout(() => {
          applyTimeoutTimer = null;
          if (disposed || uiState.update.status !== 'applied') return;
          uiState.update = Object.assign({}, uiState.update, {
            phase: 'done',
            status: 'error',
            error: isZhUi()
              ? '文件已更新，但后台服务热重载超时；请在终端运行 node ~/.gemini/antigravity/codex-theme/install.mjs install 完成重启'
              : 'Files updated, but daemon hot-reload timed out; run node ~/.gemini/antigravity/codex-theme/install.mjs install',
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
          window.__ag_settings_update_cache = Object.assign({}, uiState.update);
          renderPane();
        }, Math.max(0, Number(delayMs) || 0));
      }

      async function checkPluginUpdate() {
        if (uiState.update.phase === 'checking' || uiState.update.phase === 'updating') return;
        uiState.update = Object.assign({}, uiState.update, {
          phase: 'checking',
          status: uiState.update.status === 'error' ? 'idle' : uiState.update.status,
          error: '',
          cachedCoreHash: currentCoreHash,
          cachedDaemonBootId: currentDaemonBootId,
          cachedPatchVersion: PATCH_VERSION
        });
        delete uiState.update.interruptedPhase;
        window.__ag_settings_update_cache = Object.assign({}, uiState.update);
        renderPane();

        const res = await callDaemonBinding('__agCheckPluginUpdate', {}, 20000);
        if (disposed) return;
        if (!res || !res.ok) {
          uiState.update = Object.assign({}, uiState.update, {
            phase: 'done',
            status: 'error',
            updateAvailable: false,
            canSyncMain: false,
            error: (res && res.error) || 'Network error',
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
        } else {
          uiState.update = {
            phase: 'done',
            status: res.status || 'up_to_date',
            currentVersion: res.currentVersion || '',
            latestVersion: res.latestVersion || '',
            updateAvailable: Boolean(res.updateAvailable),
            canSyncMain: Boolean(res.canSyncMain),
            changedCount: Number(res.changedCount || 0),
            targetRef: res.targetRef || 'main',
            error: '',
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          };
        }
        window.__ag_settings_update_cache = Object.assign({}, uiState.update);
        renderPane();
      }

      async function applyPluginUpdateAction() {
        if (uiState.update.phase === 'updating' || uiState.update.phase === 'checking') return;
        const ref = uiState.update.targetRef || 'main';
        uiState.update = Object.assign({}, uiState.update, {
          phase: 'updating',
          error: '',
          cachedCoreHash: currentCoreHash,
          cachedDaemonBootId: currentDaemonBootId,
          cachedPatchVersion: PATCH_VERSION
        });
        delete uiState.update.interruptedPhase;
        window.__ag_settings_update_cache = Object.assign({}, uiState.update);
        const paneEl = document.getElementById('ag-settings-pane');
        if (paneEl) window.__ag_settings_scroll_top = paneEl.scrollTop;
        renderPane();

        const res = await callDaemonBinding('__agApplyPluginUpdate', { ref }, 60000);
        if (disposed) return;
        if (!res || !res.ok) {
          uiState.update = Object.assign({}, uiState.update, {
            phase: 'done',
            status: 'error',
            error: (res && res.error) || 'Update failed',
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION
          });
        } else {
          const appliedFromVersion = getShortVersionTag().replace(/^v/i, '');
          uiState.update = {
            phase: 'applied',
            status: 'applied',
            currentVersion: res.version || uiState.update.latestVersion,
            latestVersion: res.version || uiState.update.latestVersion,
            appliedFromVersion,
            appliedFromCoreHash: currentCoreHash,
            appliedFromDaemonBootId: currentDaemonBootId,
            appliedFromPatchVersion: PATCH_VERSION,
            appliedAtBootSeq: currentBootSeq,
            appliedAt: Date.now(),
            cachedCoreHash: currentCoreHash,
            cachedDaemonBootId: currentDaemonBootId,
            cachedPatchVersion: PATCH_VERSION,
            updateAvailable: false,
            canSyncMain: false,
            changedCount: 0,
            targetRef: 'main',
            error: ''
          };
          window.__ag_settings_saved_label = 'refreshed';
          window.__ag_settings_saved_until = Date.now() + 3000;
          armApplyTimeout(APPLY_RELOAD_TIMEOUT_MS);
        }
        window.__ag_settings_update_cache = Object.assign({}, uiState.update);
        renderPane();
      }

      async function commitPatch(patch) {
        // Optimistic local state update for snappy UX
        if (patch.modules) {
          Object.assign(uiState.config.modules, patch.modules);
          if (patch.modules.promptSuggestions === false) {
            uiState.agyStatus = Object.assign({}, uiState.agyStatus, {
              running: false,
              starting: false,
              standby: false,
              ready: false,
              warmed: false,
              errorCode: '',
              lastError: ''
            });
          } else if (patch.modules.promptSuggestions === true && uiState.agyStatus.available) {
            uiState.agyStatus = Object.assign({}, uiState.agyStatus, {
              running: false,
              starting: false,
              standby: true,
              ready: false,
              warmed: false,
              errorCode: '',
              lastError: ''
            });
          }
        }
        if (patch.locale) uiState.config.locale = patch.locale;
        if (patch.telemetryLayout) uiState.config.telemetryLayout = patch.telemetryLayout;
        if (patch.telemetryCacheMode) uiState.config.telemetryCacheMode = patch.telemetryCacheMode;
        if (patch.quotaStyle) {
          uiState.config.quotaStyle = patch.quotaStyle;
          if (typeof window.__ag_set_quota_style === 'function') {
            try { window.__ag_set_quota_style(patch.quotaStyle); } catch {}
          }
        }
        if (patch.quotaOtherStyle) {
          uiState.config.quotaOtherStyle = patch.quotaOtherStyle;
          if (typeof window.__ag_set_quota_other_style === 'function') {
            try { window.__ag_set_quota_other_style(patch.quotaOtherStyle); } catch {}
          }
        }
        if (patch.fonts && typeof patch.fonts === 'object') {
          uiState.config.fonts = normalizeLocalFonts(Object.assign({}, uiState.config.fonts, patch.fonts));
          if (typeof window.__ag_apply_user_fonts === 'function') {
            try { window.__ag_apply_user_fonts(uiState.config.fonts); } catch {}
          }
        }
        if (patch.promptSuggestionModel) {
          uiState.config.promptSuggestionModel = patch.promptSuggestionModel;
          if (uiState.config.modules.promptSuggestions && uiState.agyStatus.available) {
            uiState.agyStatus = Object.assign({}, uiState.agyStatus, {
              running: false,
              starting: false,
              standby: true,
              ready: false,
              warmed: false,
              errorCode: '',
              lastError: ''
            });
          }
        }
        if (Array.isArray(patch.sshHosts)) {
          uiState.config.sshHosts = patch.sshHosts.slice();
        }
        window.__ag_settings_saved_label = 'saved';
        window.__ag_settings_saved_until = Date.now() + 1800;
        const paneEl = document.getElementById('ag-settings-pane');
        if (paneEl) window.__ag_settings_scroll_top = paneEl.scrollTop;
        renderPane();
        syncStatusPoller();

        const res = await callDaemonBinding('__agUpdateSettings', { patch });
        if (!disposed && res) {
          applyRemoteState(res, true);
        }
      }

      function syncStatusPoller() {
        if (statusPollTimer) {
          clearInterval(statusPollTimer);
          statusPollTimer = null;
        }
        const st = uiState.agyStatus || {};
        const agyHaltedWithErr =
          (st.errorCode === 'invalid_model' || st.errorCode === 'auth') &&
          !st.running &&
          !st.starting &&
          !st.warmed;
        const agyStandby =
          !st.running &&
          !st.starting &&
          !st.ready &&
          !st.warmed &&
          !st.errorCode &&
          !st.lastError;
        const needPoll =
          Boolean(window.__ag_settings_tab_open) &&
          Boolean(activeDlg && activeDlg.isConnected) &&
          Boolean(uiState.config.modules.promptSuggestions) &&
          st.available !== false &&
          !agyHaltedWithErr &&
          !agyStandby &&
          !st.warmed;
        if (!needPoll) return;
        statusPollTimer = setInterval(() => {
          if (disposed || !window.__ag_settings_tab_open || !activeDlg || !activeDlg.isConnected) {
            syncStatusPoller();
            return;
          }
          fetchSettingsState({ includeModels: false, refreshModels: false });
        }, 1500);
      }

      const AGY_DOCS_URL = 'https://antigravity.google/docs/getting-started';

      function getAgyInstallCommand() {
        const plat = String(boot.platform || (typeof navigator !== 'undefined' ? navigator.platform : '') || '');
        return /^win/i.test(plat)
          ? 'irm https://antigravity.google/cli/install.ps1 | iex'
          : 'curl -fsSL https://antigravity.google/cli/install.sh | bash';
      }

      async function copyTextToClipboard(text) {
        if (!text) return false;
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch {}
        try {
          if (document.body && typeof document.execCommand === 'function') {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            ta.style.pointerEvents = 'none';
            document.body.appendChild(ta);
            ta.select();
            const ok = Boolean(document.execCommand('copy'));
            ta.remove();
            return ok;
          }
        } catch {}
        return false;
      }

      function updateRefreshSpin() {
        const icon = document.getElementById('ag-s-refresh-icon');
        if (icon) icon.classList.toggle('ag-s-spin', Boolean(refreshingModels));
        const hdrIcon = document.getElementById('ag-s-manual-refresh-icon');
        if (hdrIcon) hdrIcon.classList.toggle('ag-s-spin', Boolean(refreshingAll));
        const recheckBtn = document.getElementById('ag-s-recheck-agy');
        if (recheckBtn) {
          const s = copy();
          recheckBtn.disabled = Boolean(refreshingModels);
          recheckBtn.textContent = refreshingModels ? s.agyRechecking : s.agyRecheck;
        }
        const retryBtn = document.getElementById('ag-s-retry-agy');
        if (retryBtn) {
          const s = copy();
          retryBtn.disabled = Boolean(refreshingModels);
          retryBtn.textContent = refreshingModels
            ? s.agyRechecking
            : uiState.agyStatus.errorCode === 'invalid_model'
              ? s.agyRefreshModelsBtn
              : s.agyRetryBtn;
        }
      }

      function hideModelMenus({ restoreFocus = false, fromPointer = false } = {}) {
        // Reset cached submenu anchor whenever menus hide
        lastSubAnchorBtn = null;
        if (hoverSwitchTimer) {
          clearTimeout(hoverSwitchTimer);
          hoverSwitchTimer = null;
        }
        const sub = document.getElementById('ag-settings-effort-menu');
        const root = document.getElementById('ag-settings-model-menu');
        const trigger = document.getElementById('ag-s-model-trigger');
        if (sub) {
          if (SUPPORTS_POPOVER) {
            try {
              if (sub.matches(':popover-open')) sub.hidePopover();
            } catch {}
          } else {
            sub.hidden = true;
          }
        }
        if (root) {
          if (SUPPORTS_POPOVER) {
            try {
              if (root.matches(':popover-open')) root.hidePopover();
            } catch {}
          } else {
            root.hidden = true;
          }
        }
        if (trigger) {
          trigger.setAttribute('aria-expanded', 'false');
          if (restoreFocus) {
            try {
              trigger.focus({ focusVisible: !fromPointer });
            } catch {
              try { trigger.focus(); } catch {}
            }
          }
        }
      }

      function isPopoverOpen(el) {
        if (!el) return false;
        if (SUPPORTS_POPOVER) {
          try {
            return el.matches(':popover-open');
          } catch {
            return false;
          }
        }
        return !el.hidden;
      }

      function positionFixedOverlay(overlayEl, anchorEl, placement) {
        if (!overlayEl || !anchorEl) return;
        overlayEl.setAttribute('data-js-pos', '1');
        const ar = anchorEl.getBoundingClientRect();
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const ow = overlayEl.offsetWidth || (placement === 'submenu' ? 172 : 272);
        const oh = overlayEl.offsetHeight || 220;
        let left;
        let top;
        if (placement === 'submenu') {
          const parentBox = (anchorEl.closest && anchorEl.closest('#ag-settings-model-menu')) || anchorEl;
          const pr = parentBox.getBoundingClientRect();
          left = pr.right + 6;
          if (left + ow > vw - 12) {
            left = pr.left - ow - 6;
          }
          if (left < 12) {
            left = Math.max(12, vw - ow - 12);
          }
          top = ar.top - 6;
          if (top + oh > vh - 12) top = vh - oh - 12;
          if (top < 12) top = 12;
        } else {
          left = ar.right - ow;
          if (left < 12) left = Math.max(12, ar.left);
          if (left + ow > vw - 12) left = Math.max(12, vw - ow - 12);
          top = ar.bottom + 6;
          if (top + oh > vh - 12 && ar.top - oh - 6 >= 12) {
            top = ar.top - oh - 6;
          } else if (top + oh > vh - 12) {
            top = Math.max(12, vh - oh - 12);
          }
        }
        overlayEl.style.left = Math.round(left) + 'px';
        overlayEl.style.top = Math.round(top) + 'px';
      }

      function openEffortSubmenu(fam, anchorBtn, { focusFirst = false } = {}) {
        const sub = document.getElementById('ag-settings-effort-menu');
        if (!sub) return;
        if (!fam || !Array.isArray(fam.efforts) || fam.efforts.length === 0) {
          lastSubAnchorBtn = null;
          if (isPopoverOpen(sub)) {
            if (SUPPORTS_POPOVER) {
              try { sub.hidePopover(); } catch {}
            } else {
              sub.hidden = true;
            }
          }
          return;
        }

        const s = getStrings();
        const subFg = sub.querySelector('[focusgroup], [role="menu"]');
        if (subFg) subFg.setAttribute('aria-label', s.menuEffortHdr);
        const subHdrSpan = sub.querySelector('.ag-s-menu-hdr > span');
        if (subHdrSpan) subHdrSpan.textContent = s.menuEffortHdr;

        const listEl = sub.querySelector('.ag-s-menu-list');
        if (listEl) {
          const curId = uiState.config.promptSuggestionModel;
          listEl.innerHTML = fam.efforts
            .map((ef) => {
              const isSel = ef.id === curId;
              return (
                '<button type="button" class="ag-s-menu-row" role="menuitemradio" aria-checked="' +
                (isSel ? 'true' : 'false') +
                '" data-pick-effort="' +
                escHtml(ef.id) +
                '">' +
                '<span>' +
                escHtml(ef.label) +
                '</span>' +
                (isSel
                  ? '<svg class="ag-s-menu-row-check" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-6.5"/></svg>'
                  : '') +
                '</button>'
              );
            })
            .join('');
        }

        if (SUPPORTS_POPOVER) {
          try {
            if (SUPPORTS_IMPLICIT_ANCHOR) {
              const alreadyOpen = isPopoverOpen(sub);
              if (!alreadyOpen || lastSubAnchorBtn !== anchorBtn) {
                if (alreadyOpen) {
                  try { sub.hidePopover(); } catch {}
                }
                sub.removeAttribute('data-js-pos');
                sub.style.left = '';
                sub.style.top = '';
                sub.showPopover({ source: anchorBtn });
                lastSubAnchorBtn = anchorBtn;
              }
            } else {
              if (!isPopoverOpen(sub)) sub.showPopover();
              positionFixedOverlay(sub, anchorBtn, 'submenu');
              lastSubAnchorBtn = anchorBtn;
            }
          } catch {
            try {
              if (!isPopoverOpen(sub)) sub.showPopover();
              positionFixedOverlay(sub, anchorBtn, 'submenu');
              lastSubAnchorBtn = anchorBtn;
            } catch {}
          }
        } else {
          sub.hidden = false;
          positionFixedOverlay(sub, anchorBtn, 'submenu');
          lastSubAnchorBtn = anchorBtn;
        }

        if (focusFirst && listEl) {
          const firstBtn = listEl.querySelector('button[aria-checked="true"]') || listEl.querySelector('button');
          if (firstBtn) firstBtn.focus();
        }
      }

      function renderModelMenuItems() {
        const root = document.getElementById('ag-settings-model-menu');
        if (!root) return;
        const s = getStrings();
        const hdr = root.querySelector('.ag-s-menu-hdr');
        if (hdr) hdr.textContent = s.menuModelsHdr;

        const listEl = root.querySelector('.ag-s-menu-list');
        if (!listEl) return;
        const selInfo = findSelectedModelInfo(uiState.config.promptSuggestionModel);
        const families = uiState.families || AG_SETTINGS_FALLBACK_FAMILIES;

        listEl.innerHTML = families
          .map((fam) => {
            const isSelectedFam = selInfo.family.key === fam.key;
            const isHovered = hoveredFamilyKey === fam.key;
            const hasSub = Array.isArray(fam.efforts) && fam.efforts.length > 0;
            const displayEffort = isSelectedFam ? selInfo.effortLabel : fam.defaultEffort || '';
            const roleAttr = hasSub
              ? SUPPORTS_FOCUSGROUP
                ? ''
                : ' role="menuitem"'
              : ' role="menuitemradio" aria-checked="' + (isSelectedFam ? 'true' : 'false') + '"';

            return (
              '<button type="button" class="ag-s-menu-row"' +
              roleAttr +
              (hasSub ? ' aria-haspopup="menu" aria-expanded="' + (isHovered ? 'true' : 'false') + '"' : '') +
              ' data-fam-key="' +
              escHtml(fam.key) +
              '" data-selected="' +
              (isSelectedFam ? 'true' : 'false') +
              '" data-hovered="' +
              (isHovered ? 'true' : 'false') +
              '">' +
              '<span class="ag-s-menu-row-left">' +
              '<span class="ag-s-menu-row-name">' +
              escHtml(fam.name) +
              '</span>' +
              (displayEffort ? '<span class="ag-s-menu-row-effort">' + escHtml(displayEffort) + '</span>' : '') +
              (fam.recommended ? '<span class="ag-s-menu-badge">' + escHtml(s.recommendedBadge) + '</span>' : '') +
              '</span>' +
              '<span class="ag-s-menu-row-right" aria-hidden="true">' +
              (hasSub
                ? '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4"/></svg>'
                : isSelectedFam
                ? '<svg class="ag-s-menu-row-check" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-6.5"/></svg>'
                : '') +
              '</span>' +
              '</button>'
            );
          })
          .join('');
      }

      function ensureModelPopovers() {
        let root = document.getElementById('ag-settings-model-menu');
        if (root) return root;

        root = document.createElement('div');
        root.id = 'ag-settings-model-menu';
        if (SUPPORTS_POPOVER) {
          root.setAttribute('popover', 'auto');
        } else {
          root.hidden = true;
        }

        const fg = document.createElement('div');
        fg.setAttribute('focusgroup', 'menu nomemory');
        if (!SUPPORTS_FOCUSGROUP) fg.setAttribute('role', 'menu');
        fg.setAttribute('aria-labelledby', 'ag-s-model-trigger');

        const hdr = document.createElement('div');
        hdr.className = 'ag-s-menu-hdr';
        const list = document.createElement('div');
        list.className = 'ag-s-menu-list';

        const sub = document.createElement('div');
        sub.id = 'ag-settings-effort-menu';
        if (SUPPORTS_POPOVER) {
          sub.setAttribute('popover', 'auto');
        } else {
          sub.hidden = true;
        }
        const subFg = document.createElement('div');
        subFg.setAttribute('focusgroup', 'menu nomemory');
        if (!SUPPORTS_FOCUSGROUP) subFg.setAttribute('role', 'menu');
        const initEffortHdr = getStrings().menuEffortHdr;
        subFg.setAttribute('aria-label', initEffortHdr);
        subFg.innerHTML =
          '<div class="ag-s-menu-hdr">' +
          '<span>' +
          escHtml(initEffortHdr) +
          '</span>' +
          '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">' +
          '<circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 4.8h.01" stroke-linecap="round"/>' +
          '</svg>' +
          '</div>' +
          '<div class="ag-s-menu-list"></div>';
        sub.appendChild(subFg);

        fg.appendChild(hdr);
        fg.appendChild(list);
        fg.appendChild(sub);
        root.appendChild(fg);
        document.body.appendChild(root);

        root.addEventListener('toggle', (ev) => {
          const trigger = document.getElementById('ag-s-model-trigger');
          const open = ev.newState === 'open';
          if (trigger) trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
          if (!open && isPopoverOpen(sub)) {
            try { sub.hidePopover(); } catch {}
          }
        });

        // Hover Level 1 row -> preview Level 2 effort submenu (short grace delay when submenu is open to aid diagonal travel)
        sub.addEventListener('mouseenter', () => {
          if (hoverSwitchTimer) {
            clearTimeout(hoverSwitchTimer);
            hoverSwitchTimer = null;
          }
        });
        list.addEventListener('mouseover', (ev) => {
          const row = ev.target && ev.target.closest ? ev.target.closest('[data-fam-key]') : null;
          if (!row) return;
          const key = row.getAttribute('data-fam-key');
          if (!key) return;
          if (hoverSwitchTimer) {
            clearTimeout(hoverSwitchTimer);
            hoverSwitchTimer = null;
          }
          const applyHoverRow = () => {
            if (disposed || !isPopoverOpen(root)) return;
            if (key !== hoveredFamilyKey) {
              hoveredFamilyKey = key;
              list.querySelectorAll('[data-fam-key]').forEach((b) => {
                const isH = b.getAttribute('data-fam-key') === key;
                b.setAttribute('data-hovered', isH ? 'true' : 'false');
                if (b.hasAttribute('aria-expanded')) b.setAttribute('aria-expanded', isH ? 'true' : 'false');
              });
            }
            if (document.activeElement && document.activeElement !== row && list.contains(document.activeElement)) {
              try {
                row.focus({ focusVisible: false });
              } catch {
                try { row.focus(); } catch {}
              }
            }
            const fam = (uiState.families || AG_SETTINGS_FALLBACK_FAMILIES).find((f) => f.key === key);
            openEffortSubmenu(fam, row, { focusFirst: false });
          };
          if (key !== hoveredFamilyKey && isPopoverOpen(sub) && ev.isTrusted) {
            hoverSwitchTimer = setTimeout(() => {
              hoverSwitchTimer = null;
              applyHoverRow();
            }, 60);
          } else {
            applyHoverRow();
          }
        });

        // Click Level 1 row
        list.addEventListener('click', (ev) => {
          const row = ev.target && ev.target.closest ? ev.target.closest('[data-fam-key]') : null;
          if (!row) return;
          const key = row.getAttribute('data-fam-key');
          const fam = (uiState.families || AG_SETTINGS_FALLBACK_FAMILIES).find((f) => f.key === key);
          if (!fam) return;
          if (fam.singleId) {
            hideModelMenus({ restoreFocus: true, fromPointer: ev.detail !== 0 });
            commitPatch({ promptSuggestionModel: fam.singleId });
          } else {
            hoveredFamilyKey = key;
            openEffortSubmenu(fam, row, { focusFirst: ev.detail === 0 });
          }
        });

        // Click Level 2 effort item
        sub.addEventListener('click', (ev) => {
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-pick-effort]') : null;
          if (!btn) return;
          const id = btn.getAttribute('data-pick-effort');
          if (!id) return;
          hideModelMenus({ restoreFocus: true, fromPointer: ev.detail !== 0 });
          commitPatch({ promptSuggestionModel: id });
        });

        // Keyboard navigation across Level 1 & Level 2
        const handleMenuKeydown = (menuEl, isSub) => (ev) => {
          const items = Array.from(menuEl.querySelectorAll('.ag-s-menu-list > button'));
          if (items.length === 0) return;
          const idx = items.indexOf(document.activeElement);
          if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Home' || ev.key === 'End') {
            ev.preventDefault();
            ev.stopPropagation();
            const nextIdx =
              ev.key === 'Home'
                ? 0
                : ev.key === 'End'
                ? items.length - 1
                : idx < 0
                ? 0
                : (idx + (ev.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
            const nextBtn = items[nextIdx];
            nextBtn.focus();
            if (!isSub) {
              const key = nextBtn.getAttribute('data-fam-key');
              hoveredFamilyKey = key || '';
              const fam = (uiState.families || AG_SETTINGS_FALLBACK_FAMILIES).find((f) => f.key === key);
              openEffortSubmenu(fam, nextBtn, { focusFirst: false });
            }
          } else if (!isSub && ev.key === 'ArrowRight' && idx >= 0) {
            const key = items[idx].getAttribute('data-fam-key');
            const fam = (uiState.families || AG_SETTINGS_FALLBACK_FAMILIES).find((f) => f.key === key);
            if (fam && fam.efforts && fam.efforts.length > 0) {
              ev.preventDefault();
              ev.stopPropagation();
              openEffortSubmenu(fam, items[idx], { focusFirst: true });
            }
          } else if (isSub && (ev.key === 'ArrowLeft' || ev.key === 'Escape')) {
            ev.preventDefault();
            ev.stopPropagation();
            if (SUPPORTS_POPOVER) {
              try { sub.hidePopover(); } catch {}
            } else {
              sub.hidden = true;
            }
            const parentRow = list.querySelector('[data-fam-key="' + hoveredFamilyKey + '"]');
            if (parentRow) parentRow.focus();
          } else if (!isSub && ev.key === 'Escape') {
            ev.preventDefault();
            ev.stopPropagation();
            hideModelMenus({ restoreFocus: true, fromPointer: false });
          } else if (ev.key === 'Tab') {
            hideModelMenus({ restoreFocus: false });
          }
        };

        list.addEventListener('keydown', handleMenuKeydown(root, false));
        sub.addEventListener('keydown', handleMenuKeydown(sub, true));

        return root;
      }

      function toggleModelMenu(triggerBtn, fromKeyboard) {
        const root = ensureModelPopovers();
        if (isPopoverOpen(root)) {
          hideModelMenus({ restoreFocus: fromKeyboard, fromPointer: !fromKeyboard });
          return;
        }
        const selInfo = findSelectedModelInfo(uiState.config.promptSuggestionModel);
        hoveredFamilyKey = selInfo.family.key || (uiState.families[0] && uiState.families[0].key) || '';
        renderModelMenuItems();

        if (SUPPORTS_POPOVER) {
          try {
            if (SUPPORTS_IMPLICIT_ANCHOR) {
              root.removeAttribute('data-js-pos');
              root.style.left = '';
              root.style.top = '';
              root.showPopover({ source: triggerBtn });
            } else {
              root.showPopover();
              positionFixedOverlay(root, triggerBtn, 'root');
            }
          } catch {
            try {
              root.showPopover();
              positionFixedOverlay(root, triggerBtn, 'root');
            } catch {}
          }
        } else {
          root.hidden = false;
          positionFixedOverlay(root, triggerBtn, 'root');
        }
        triggerBtn.setAttribute('aria-expanded', 'true');

        // Preview submenu for currently selected family on open
        const selectedRow = root.querySelector('[data-fam-key="' + hoveredFamilyKey + '"]');
        const selectedFam = (uiState.families || AG_SETTINGS_FALLBACK_FAMILIES).find((f) => f.key === hoveredFamilyKey);
        if (selectedRow && selectedFam && selectedFam.efforts && selectedFam.efforts.length > 0) {
          openEffortSubmenu(selectedFam, selectedRow, { focusFirst: false });
        }
        if (fromKeyboard) {
          const focusTarget = selectedRow || root.querySelector('.ag-s-menu-list > button');
          if (focusTarget) focusTarget.focus();
        }
      }

      let activeFontSlot = '';
      let activeFontTrigger = null;
      let cachedDetectedFonts = null;

      function detectAvailableFonts() {
        if (cachedDetectedFonts) return cachedDetectedFonts;
        const bundled = new Set();
        try {
          if (document.fonts && typeof document.fonts[Symbol.iterator] === 'function') {
            for (const f of document.fonts) {
              if (f && f.family) bundled.add(String(f.family).replace(/^["']|["']$/g, '').trim());
            }
          }
        } catch {}

        let hasFont = () => false;
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
          if (ctx) {
            const sample = 'mmmmmmmmmmlli中文测试12345';
            const measure = (font) => {
              ctx.font = '72px ' + font;
              return ctx.measureText(sample).width;
            };
            const baseMono = measure('monospace');
            const baseSans = measure('sans-serif');
            const baseSerif = measure('serif');
            hasFont = (name) => {
              if (bundled.has(name)) return true;
              const q = JSON.stringify(name);
              return (
                measure(q + ',monospace') !== baseMono ||
                measure(q + ',sans-serif') !== baseSans ||
                measure(q + ',serif') !== baseSerif
              );
            };
          }
        } catch {}

        const sansCandidates = [
          'Inter',
          'Google Sans',
          'PingFang SC',
          'Hiragino Sans GB',
          'Microsoft YaHei UI',
          'Microsoft YaHei',
          'Segoe UI',
          'LXGW WenKai',
          'LXGW WenKai Screen',
          'HarmonyOS Sans SC',
          'MiSans',
          'OPPO Sans',
          'Alibaba PuHuiTi 3.0',
          'Noto Sans SC',
          'Noto Sans CJK SC',
          'Source Han Sans SC',
          'Sarasa Gothic SC',
          'Songti SC',
          'Noto Serif SC',
          'Kaiti SC',
          'Heiti SC',
          'Helvetica Neue',
          'Georgia'
        ];
        const monoCandidates = [
          'Google Sans Code',
          'SF Mono',
          'JetBrains Mono',
          'Fira Code',
          'Maple Mono',
          'Maple Mono NF CN',
          'Monaspace Neon',
          'Cascadia Code',
          'Cascadia Mono',
          'Iosevka',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'Source Code Pro',
          'IBM Plex Mono',
          'Roboto Mono',
          'Sarasa Mono SC',
          'Ubuntu Mono',
          'Hack',
          'MesloLGS NF',
          'DejaVu Sans Mono'
        ];

        const sans = sansCandidates.filter(hasFont);
        const mono = monoCandidates.filter(hasFont);
        cachedDetectedFonts = {
          sans: sans.length > 0 ? sans : ['Inter', 'Google Sans'],
          mono: mono.length > 0 ? mono : ['Google Sans Code', 'Menlo', 'Consolas']
        };
        return cachedDetectedFonts;
      }

      function positionFontMenuInModal(menu, anchorEl) {
        if (!menu || !anchorEl) return;
        menu.setAttribute('data-js-pos', '1');
        const ar = anchorEl.getBoundingClientRect();
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const boundsEl =
          activeDlg ||
          (anchorEl.closest && anchorEl.closest('.settings-modal-container, [role="dialog"]')) ||
          document.getElementById('ag-settings-pane');
        const br = boundsEl ? boundsEl.getBoundingClientRect() : { top: 0, bottom: vh, left: 0, right: vw };
        const pad = 10;
        const minTop = Math.max(12, br.top + pad);
        const maxBottom = Math.min(vh - 12, br.bottom - pad);
        const minLeft = Math.max(12, br.left + pad);
        const maxRight = Math.min(vw - 12, br.right - pad);

        menu.style.maxHeight = '';
        const ow = menu.offsetWidth || 228;
        const naturalH = Math.max(44, Math.min(248, (menu.scrollHeight || 180) + 4));
        const spaceBelow = Math.max(0, maxBottom - (ar.bottom + 6));
        const spaceAbove = Math.max(0, ar.top - 6 - minTop);

        const openAbove = spaceBelow < naturalH && spaceAbove > spaceBelow;
        const availH = openAbove ? spaceAbove : spaceBelow;
        const maxH = Math.max(88, Math.min(248, availH));
        menu.style.maxHeight = Math.floor(maxH) + 'px';

        const actualH = Math.min(menu.offsetHeight || naturalH, maxH);
        let top = openAbove ? ar.top - actualH - 6 : ar.bottom + 6;
        if (top + actualH > maxBottom) top = maxBottom - actualH;
        if (top < minTop) top = minTop;

        let left = ar.right - ow;
        if (left + ow > maxRight) left = maxRight - ow;
        if (left < minLeft) left = minLeft;

        menu.style.left = Math.round(left) + 'px';
        menu.style.top = Math.round(top) + 'px';
      }

      function hideFontMenu({ restoreFocus = false, fromPointer = false } = {}) {
        const menu = document.getElementById('ag-settings-font-menu');
        if (menu) {
          if (SUPPORTS_POPOVER) {
            try {
              if (menu.matches(':popover-open')) menu.hidePopover();
            } catch {}
          } else {
            menu.hidden = true;
          }
        }
        if (activeFontTrigger) {
          activeFontTrigger.setAttribute('aria-expanded', 'false');
          if (restoreFocus) {
            try {
              activeFontTrigger.focus({ focusVisible: !fromPointer });
            } catch {
              try { activeFontTrigger.focus(); } catch {}
            }
          }
        }
        activeFontSlot = '';
        activeFontTrigger = null;
      }

      function ensureFontMenu() {
        let menu = document.getElementById('ag-settings-font-menu');
        if (menu) return menu;

        menu = document.createElement('div');
        menu.id = 'ag-settings-font-menu';
        menu.setAttribute('data-js-pos', '1');
        if (SUPPORTS_POPOVER) {
          menu.setAttribute('popover', 'auto');
        } else {
          menu.hidden = true;
        }
        menu.innerHTML = '<div class="ag-s-menu-list" role="menu"></div>';
        document.body.appendChild(menu);

        menu.addEventListener('toggle', (ev) => {
          if (ev.newState !== 'open') {
            if (activeFontTrigger) activeFontTrigger.setAttribute('aria-expanded', 'false');
            activeFontSlot = '';
            activeFontTrigger = null;
          }
        });

        menu.addEventListener('click', (ev) => {
          const row = ev.target && ev.target.closest ? ev.target.closest('[data-pick-font]') : null;
          if (!row || !activeFontSlot) return;
          const slot = activeFontSlot;
          const val = row.getAttribute('data-pick-font') || '';
          hideFontMenu({ restoreFocus: true, fromPointer: ev.detail !== 0 });
          if ((uiState.config.fonts[slot] || '') !== val) {
            commitPatch({ fonts: { [slot]: val } });
          }
        });

        return menu;
      }

      function toggleFontMenu(slot, triggerBtn, fromKeyboard) {
        const menu = ensureFontMenu();
        if (isPopoverOpen(menu) && activeFontSlot === slot) {
          hideFontMenu({ restoreFocus: fromKeyboard, fromPointer: !fromKeyboard });
          return;
        }
        hideModelMenus({ restoreFocus: false });
        if (activeFontTrigger && activeFontTrigger !== triggerBtn) {
          activeFontTrigger.setAttribute('aria-expanded', 'false');
        }

        activeFontSlot = slot;
        activeFontTrigger = triggerBtn;

        const s = getStrings();
        const curVal = (uiState.config.fonts && uiState.config.fonts[slot]) || '';
        const detected = detectAvailableFonts();
        const scanned = uiState.installedFonts || { sans: [], mono: [] };
        const isMono = slot === 'code';
        const items = [{ value: '', label: s.fontCodexDefault, preview: '' }];
        const seen = new Set(['']);

        const mergedList = (isMono ? detected.mono : detected.sans).concat(
          isMono ? scanned.mono || [] : scanned.sans || []
        );
        for (let i = 0; i < mergedList.length; i++) {
          const name = mergedList[i];
          if (!name) continue;
          const key = name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          items.push({ value: name, label: name, preview: name });
        }
        if (curVal && !seen.has(curVal.toLowerCase())) {
          items.splice(1, 0, { value: curVal, label: curVal, preview: curVal });
        }

        const listEl = menu.querySelector('.ag-s-menu-list');
        if (listEl) {
          listEl.innerHTML = items
            .map((it) => {
              const isSel = curVal.toLowerCase() === it.value.toLowerCase();
              const prevStack =
                it.preview && typeof buildFontStack === 'function'
                  ? buildFontStack(it.preview, isMono ? 'mono' : 'sans')
                  : '';
              return (
                '<button type="button" class="ag-s-menu-row" role="menuitemradio" aria-checked="' +
                (isSel ? 'true' : 'false') +
                '" data-selected="' +
                (isSel ? 'true' : 'false') +
                '" data-pick-font="' +
                escHtml(it.value) +
                '">' +
                '<span class="ag-s-menu-row-name"' +
                (prevStack ? ' style="font-family:' + escHtml(prevStack) + ' !important"' : '') +
                '>' +
                escHtml(it.label) +
                '</span>' +
                '<span class="ag-s-menu-row-right" aria-hidden="true">' +
                (isSel
                  ? '<svg class="ag-s-menu-row-check" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5l3 3 6-6.5"/></svg>'
                  : '') +
                '</span>' +
                '</button>'
              );
            })
            .join('');
        }

        if (SUPPORTS_POPOVER) {
          try {
            menu.showPopover();
          } catch {}
        } else {
          menu.hidden = false;
        }
        positionFontMenuInModal(menu, triggerBtn);
        triggerBtn.setAttribute('aria-expanded', 'true');

        if (fromKeyboard && listEl) {
          const target = listEl.querySelector('button[aria-checked="true"]') || listEl.querySelector('button');
          if (target) target.focus();
        }
      }

      function renderPane() {
        const navBtn = document.getElementById('ag-settings-nav-btn');
        const s = getStrings();
        if (navBtn) {
          const lbl = navBtn.querySelector('.ag-s-nav-label');
          if (lbl) lbl.textContent = s.navTitle;
          const ver = navBtn.querySelector('.ag-s-nav-ver');
          if (ver) ver.textContent = getShortVersionTag();
        }

        const pane = document.getElementById('ag-settings-pane');
        if (!pane) return;

        const cfg = uiState.config;
        const mods = cfg.modules || {};
        const metricsOn = mods.metrics !== false;
        const quotaOn = mods.quota !== false;
        const analyticsOn = mods.usageAnalytics !== false;
        const curQuotaStyle = ['segments', 'bar', 'rings', 'gauge', 'dots', 'compact'].includes(cfg.quotaStyle)
          ? cfg.quotaStyle
          : 'segments';
        const psOn = Boolean(mods.promptSuggestions);
        const sshOn = Boolean(mods.sshRemote);
        const fontsOpen = Boolean(window.__ag_settings_fonts_open);

        const quotaStyleCardsHtml = [
          {
            id: 'segments',
            label: s.qStyleSegments,
            svg:
              '<svg width="42" height="16" viewBox="0 0 42 16" fill="none" aria-hidden="true">' +
              '<rect x="1" y="3" width="6.5" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="9.3" y="3" width="6.5" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="17.6" y="3" width="6.5" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="25.9" y="3" width="6.5" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="34.2" y="3" width="6.5" height="2.6" rx="1.3" fill="currentColor" opacity="0.22"/>' +
              '<rect x="1" y="10" width="6.5" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="9.3" y="10" width="6.5" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="17.6" y="10" width="6.5" height="2.6" rx="1.3" fill="currentColor" opacity="0.22"/>' +
              '<rect x="25.9" y="10" width="6.5" height="2.6" rx="1.3" fill="currentColor" opacity="0.22"/>' +
              '<rect x="34.2" y="10" width="6.5" height="2.6" rx="1.3" fill="currentColor" opacity="0.22"/>' +
              '</svg>'
          },
          {
            id: 'bar',
            label: s.qStyleBar,
            svg:
              '<svg width="42" height="16" viewBox="0 0 42 16" fill="none" aria-hidden="true">' +
              '<rect x="1" y="3" width="40" height="2.6" rx="1.3" fill="currentColor" opacity="0.2"/>' +
              '<rect x="1" y="3" width="32" height="2.6" rx="1.3" fill="currentColor"/>' +
              '<rect x="1" y="10" width="40" height="2.6" rx="1.3" fill="currentColor" opacity="0.2"/>' +
              '<rect x="1" y="10" width="18" height="2.6" rx="1.3" fill="currentColor"/>' +
              '</svg>'
          },
          {
            id: 'rings',
            label: s.qStyleRings,
            svg:
              '<svg width="42" height="18" viewBox="0 0 42 18" fill="none" aria-hidden="true">' +
              '<circle cx="12" cy="9" r="6" stroke="currentColor" stroke-opacity="0.2" stroke-width="2.2"/>' +
              '<circle cx="12" cy="9" r="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="29 38" transform="rotate(-90 12 9)"/>' +
              '<circle cx="30" cy="9" r="6" stroke="currentColor" stroke-opacity="0.2" stroke-width="2.2"/>' +
              '<circle cx="30" cy="9" r="6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="18 38" transform="rotate(-90 30 9)"/>' +
              '</svg>'
          },
          {
            id: 'gauge',
            label: s.qStyleGauge,
            svg:
              '<svg width="42" height="18" viewBox="0 0 42 18" fill="none" aria-hidden="true">' +
              '<path d="M3 14 A7.5 7.5 0 0 1 18 14" stroke="currentColor" stroke-opacity="0.2" stroke-width="2.3" stroke-linecap="round"/>' +
              '<path d="M3 14 A7.5 7.5 0 0 1 18 14" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="19 24"/>' +
              '<path d="M24 14 A7.5 7.5 0 0 1 39 14" stroke="currentColor" stroke-opacity="0.2" stroke-width="2.3" stroke-linecap="round"/>' +
              '<path d="M24 14 A7.5 7.5 0 0 1 39 14" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="11 24"/>' +
              '</svg>'
          },
          {
            id: 'dots',
            label: s.qStyleDots,
            svg:
              '<svg width="42" height="16" viewBox="0 0 42 16" fill="none" aria-hidden="true">' +
              '<circle cx="4" cy="4.5" r="2" fill="currentColor"/><circle cx="11" cy="4.5" r="2" fill="currentColor"/><circle cx="18" cy="4.5" r="2" fill="currentColor"/><circle cx="25" cy="4.5" r="2" fill="currentColor"/><circle cx="32" cy="4.5" r="2" fill="currentColor" opacity="0.45"/><circle cx="39" cy="4.5" r="2" fill="currentColor" opacity="0.2"/>' +
              '<circle cx="4" cy="11.5" r="2" fill="currentColor"/><circle cx="11" cy="11.5" r="2" fill="currentColor"/><circle cx="18" cy="11.5" r="2" fill="currentColor"/><circle cx="25" cy="11.5" r="2" fill="currentColor" opacity="0.2"/><circle cx="32" cy="11.5" r="2" fill="currentColor" opacity="0.2"/><circle cx="39" cy="11.5" r="2" fill="currentColor" opacity="0.2"/>' +
              '</svg>'
          },
          {
            id: 'compact',
            label: s.qStyleCompact,
            svg:
              '<svg width="42" height="16" viewBox="0 0 42 16" fill="none" aria-hidden="true">' +
              '<rect x="2" y="4" width="2.4" height="8" rx="0.8" fill="currentColor"/>' +
              '<rect x="5.8" y="4" width="2.4" height="8" rx="0.8" fill="currentColor"/>' +
              '<rect x="9.6" y="4" width="2.4" height="8" rx="0.8" fill="currentColor"/>' +
              '<rect x="13.4" y="4" width="2.4" height="8" rx="0.8" fill="currentColor" opacity="0.22"/>' +
              '<rect x="20.5" y="3.5" width="1" height="9" fill="currentColor" opacity="0.22"/>' +
              '<rect x="26" y="4" width="2.4" height="8" rx="0.8" fill="currentColor"/>' +
              '<rect x="29.8" y="4" width="2.4" height="8" rx="0.8" fill="currentColor"/>' +
              '<rect x="33.6" y="4" width="2.4" height="8" rx="0.8" fill="currentColor" opacity="0.22"/>' +
              '<rect x="37.4" y="4" width="2.4" height="8" rx="0.8" fill="currentColor" opacity="0.22"/>' +
              '</svg>'
          }
        ]
          .map(
            (opt) =>
              '<button type="button" class="ag-s-qstyle-card" data-quota-style="' +
              opt.id +
              '" aria-pressed="' +
              (curQuotaStyle === opt.id ? 'true' : 'false') +
              '">' +
              '<span class="ag-s-qstyle-prev">' +
              opt.svg +
              '</span>' +
              '<span>' +
              escHtml(opt.label) +
              '</span>' +
              '</button>'
          )
          .join('');
        const quotaSidebarOn = mods.quotaSidebar !== false;
        const curQuotaOther = ['lines', 'text', 'segments', 'rings', 'rows', 'hidden'].includes(cfg.quotaOtherStyle)
          ? cfg.quotaOtherStyle
          : 'lines';
        const qWl = (x, t) =>
          '<rect x="' + x + '" y="' + (t - 3.5) + '" width="9" height="7" rx="1.6" fill="currentColor" opacity="0.18"/>';
        const quotaOtherCardsHtml = [
          {
            id: 'lines',
            label: s.qOtherLines,
            svg:
              '<svg width="44" height="16" viewBox="0 0 44 16" fill="none" aria-hidden="true">' + qWl(1, 8) +
              '<rect x="12" y="7.2" width="9" height="1.6" rx="0.8" fill="currentColor"/>' + qWl(24, 8) +
              '<rect x="35" y="7.2" width="8" height="1.6" rx="0.8" fill="currentColor" opacity="0.2"/>' +
              '<rect x="35" y="7.2" width="5" height="1.6" rx="0.8" fill="currentColor"/></svg>'
          },
          {
            id: 'text',
            label: s.qOtherText,
            svg:
              '<svg width="44" height="16" viewBox="0 0 44 16" fill="none" aria-hidden="true">' + qWl(1, 8) +
              '<rect x="12" y="6" width="9" height="4" rx="1" fill="currentColor"/>' + qWl(24, 8) +
              '<rect x="35" y="6" width="8" height="4" rx="1" fill="currentColor"/></svg>'
          },
          {
            id: 'segments',
            label: s.qOtherSegments,
            svg:
              '<svg width="44" height="16" viewBox="0 0 44 16" fill="none" aria-hidden="true">' + qWl(1, 8) +
              [12, 15, 18].map((x) => '<rect x="' + x + '" y="5.5" width="2.2" height="5" rx="0.6" fill="currentColor"/>').join('') +
              qWl(24, 8) +
              [35, 38].map((x) => '<rect x="' + x + '" y="5.5" width="2.2" height="5" rx="0.6" fill="currentColor"/>').join('') +
              '<rect x="41" y="5.5" width="2.2" height="5" rx="0.6" fill="currentColor" opacity="0.2"/></svg>'
          },
          {
            id: 'rings',
            label: s.qOtherRings,
            svg:
              '<svg width="44" height="16" viewBox="0 0 44 16" fill="none" aria-hidden="true">' +
              '<circle cx="7" cy="8" r="4.5" stroke="currentColor" stroke-width="1.8"/>' + qWl(13, 8) +
              '<circle cx="29" cy="8" r="4.5" stroke="currentColor" stroke-opacity="0.2" stroke-width="1.8"/>' +
              '<circle cx="29" cy="8" r="4.5" stroke="currentColor" stroke-width="1.8" stroke-dasharray="20 29" transform="rotate(-90 29 8)"/>' +
              qWl(35, 8) + '</svg>'
          },
          {
            id: 'rows',
            label: s.qOtherRows,
            svg:
              '<svg width="44" height="18" viewBox="0 0 44 18" fill="none" aria-hidden="true">' + qWl(1, 5) +
              '<rect x="13" y="4.2" width="30" height="1.6" rx="0.8" fill="currentColor"/>' + qWl(1, 13) +
              '<rect x="13" y="12.2" width="30" height="1.6" rx="0.8" fill="currentColor" opacity="0.2"/>' +
              '<rect x="13" y="12.2" width="22" height="1.6" rx="0.8" fill="currentColor"/></svg>'
          },
          {
            id: 'hidden',
            label: s.qOtherHidden,
            svg:
              '<svg width="44" height="16" viewBox="0 0 44 16" fill="none" aria-hidden="true">' +
              '<rect x="6" y="5" width="32" height="6" rx="3" stroke="currentColor" stroke-opacity="0.35" stroke-dasharray="2.5 2.5"/>' +
              '<path d="M18 13 L26 3" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.4" stroke-linecap="round"/></svg>'
          }
        ]
          .map(
            (opt) =>
              '<button type="button" class="ag-s-qstyle-card" data-quota-other-style="' +
              opt.id +
              '" aria-pressed="' +
              (curQuotaOther === opt.id ? 'true' : 'false') +
              '">' +
              '<span class="ag-s-qstyle-prev">' +
              opt.svg +
              '</span>' +
              '<span>' +
              escHtml(opt.label) +
              '</span>' +
              '</button>'
          )
          .join('');
        const selInfo = findSelectedModelInfo(cfg.promptSuggestionModel);
        const savedActive = Boolean(window.__ag_settings_saved_until && Date.now() < window.__ag_settings_saved_until);

        const agyMissing = uiState.agyStatus.available === false;
        const agyErrCode = String(uiState.agyStatus.errorCode || '');
        const agyLastErr = String(uiState.agyStatus.lastError || '');
        const agyWarmingActive = Boolean(
          uiState.agyStatus.starting ||
            (uiState.agyStatus.running && !uiState.agyStatus.warmed) ||
            (uiState.agyStatus.ready && !uiState.agyStatus.warmed)
        );
        const agyHasErr =
          psOn &&
          !agyMissing &&
          !uiState.agyStatus.warmed &&
          !uiState.agyStatus.running &&
          !uiState.agyStatus.starting &&
          Boolean(agyErrCode || agyLastErr);
        let workerStatus = 'idle';
        let workerLabel = s.agyIdle;
        if (agyMissing) {
          workerStatus = 'missing';
          workerLabel = s.agyMissing;
        } else if (agyHasErr) {
          workerStatus = 'error';
          workerLabel =
            agyErrCode === 'invalid_model'
              ? s.agyModelInvalid
              : agyErrCode === 'auth'
                ? s.agyAuthNeeded
                : s.agyWorkerErr;
        } else if (psOn) {
          if (uiState.agyStatus.warmed) {
            workerStatus = 'ready';
            workerLabel = s.agyReady;
          } else if (agyWarmingActive) {
            workerStatus = 'warming';
            workerLabel = s.agyWarming;
          } else {
            workerStatus = 'standby';
            workerLabel = s.agyStandby;
          }
        }
        const agyInstallCmd = getAgyInstallCommand();

        const prevScroll = pane.scrollTop || window.__ag_settings_scroll_top || 0;

        const chipsHtml =
          (cfg.sshHosts || [])
            .map(
              (h, idx) =>
                '<span class="ag-s-chip">' +
                '<span>' +
                escHtml(h) +
                '</span>' +
                '<button type="button" class="ag-s-chip-rm" data-rm-host="' +
                idx +
                '" aria-label="Remove ' +
                escHtml(h) +
                '">×</button>' +
                '</span>'
            )
            .join('') +
          (addingHost
            ? '<span class="ag-s-host-form">' +
              '<input type="text" id="ag-s-host-input" class="ag-s-host-input" placeholder="' +
              escHtml(s.addHostPlaceholder) +
              '" data-invalid="' +
              (invalidHost ? '1' : '0') +
              '" autocomplete="off" spellcheck="false" />' +
              '<button type="button" id="ag-s-host-ok" class="ag-s-host-ok">' +
              escHtml(s.addHostOk) +
              '</button>' +
              '</span>'
            : '<button type="button" id="ag-s-add-host" class="ag-s-add-chip-btn">' +
              escHtml(s.addHostBtn) +
              '</button>');

        const savedLabel = window.__ag_settings_saved_label === 'refreshed' ? s.refreshedBadge : s.savedBadge;

        pane.innerHTML =
          '<div class="ag-s-header">' +
          '<div class="ag-s-title-row">' +
          '<div class="ag-s-title-left">' +
          '<h2 class="ag-s-title">' +
          escHtml(s.pageTitle) +
          '</h2>' +
          '<button type="button" id="ag-s-manual-refresh" class="ag-s-hdr-refresh" aria-label="' +
          escHtml(s.manualRefreshLabel) +
          '">' +
          '<svg id="ag-s-manual-refresh-icon" class="' +
          (refreshingAll ? 'ag-s-spin' : '') +
          '" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.67M13.5 2.5v2.8h-2.8"/></svg>' +
          '</button>' +
          '<span id="ag-s-hot-badge" class="ag-s-hot-badge"' +
          (savedActive ? '' : ' hidden') +
          '>' +
          escHtml(savedLabel) +
          '</span>' +
          '</div>' +
          '<div class="ag-s-hdr-links">' +
          '<a id="ag-s-link-github" class="ag-s-hdr-link" href="https://github.com/nkjDSLcvanv/antigravity-codex-theme" target="_blank" rel="noopener noreferrer" data-ext-link="github">' +
          '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>' +
          '<span>' +
          escHtml(s.githubLabel) +
          '</span>' +
          '</a>' +
          '<a id="ag-s-link-feedback" class="ag-s-hdr-link" href="https://x.com/shehxuhxjx66088/status/2126138218185965569?a=GTzmV7FcYi2Wj97aJ1U&s=20" target="_blank" rel="noopener noreferrer" data-ext-link="feedback">' +
          '<svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.52 6.77 15.48 0h-1.41L8.9 5.88 4.77 0H0l6.25 8.9L0 16h1.41l5.46-6.21L11.23 16H16L9.52 6.77Zm-1.93 2.2-.63-.89L1.92 1.04h2.17l4.07 5.7.63.89 5.29 7.4h-2.17L7.59 8.97Z"/></svg>' +
          '<span>' +
          escHtml(s.feedbackLabel) +
          '</span>' +
          '</a>' +
          '</div>' +
          '</div>' +
          '<p class="ag-s-subtitle">' +
          escHtml(s.subtitlePrefix) +
          '<span class="ag-s-mono">user/config.json</span>' +
          escHtml(s.subtitleSuffix) +
          '</p>' +
          '</div>' +
          '<div class="ag-s-sections">' +
          // Group 1: Core Modules
          '<div>' +
          '<div class="ag-s-section-head"><span class="ag-s-section-title">' +
          escHtml(s.secCore) +
          '</span></div>' +
          '<div class="ag-s-card">' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-theme">' +
          escHtml(s.modTheme) +
          '</label><div class="ag-s-row-desc">' +
          escHtml(s.modThemeDesc) +
          '</div></div>' +
          '<input id="ag-s-sw-theme" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="theme" aria-label="' +
          escHtml(s.modTheme) +
          '" ' +
          (mods.theme !== false ? 'checked' : '') +
          ' />' +
          '</div></div>' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-i18n">' +
          escHtml(s.modI18n) +
          '</label><div class="ag-s-row-desc">' +
          escHtml(s.modI18nDesc) +
          '</div></div>' +
          '<input id="ag-s-sw-i18n" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="i18n" aria-label="' +
          escHtml(s.modI18n) +
          '" ' +
          (mods.i18n !== false ? 'checked' : '') +
          ' />' +
          '</div></div>' +
          '<div class="ag-s-row"><div class="ag-s-row-main" style="align-items:center;justify-content:space-between;gap:16px">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-locale">' + escHtml(s.localeLbl) + '</label>' +
          '<div class="ag-s-row-desc">' + escHtml(s.localeDesc) + '</div></div>' +
          '<select id="ag-s-locale" data-bind-locale="1" aria-label="' + escHtml(s.localeLbl) + '" style="min-width:150px;max-width:190px;padding:7px 10px;border:1px solid var(--ag-s-border, #8885);border-radius:8px;background:var(--vscode-dropdown-background, var(--ag-s-card-bg, transparent));color:inherit">' +
          '<option value="en" ' + ((cfg.locale || 'th-TH') === 'en' ? 'selected' : '') + '>English</option>' +
          '<option value="zh-CN" ' + ((cfg.locale || 'th-TH') === 'zh-CN' ? 'selected' : '') + '>' + String.fromCodePoint(3616,3634,3625,3634,3592,3637,3609,3605,3633,3623,3618,3656,3629) + '</option>' +
          '<option value="th-TH" ' + ((cfg.locale || 'th-TH') === 'th-TH' ? 'selected' : '') + '>ไทย</option>' +
          '</select></div>' +
          // Group 1: Appearance & Language (Theme, i18n, Collapsible Typography)
          (() => {
            const f = normalizeLocalFonts(cfg.fonts);
            const isSplit = f.mode === 'split';
            const activeFontValues = isSplit
              ? [f.ui, f.chat, f.code].filter(Boolean)
              : [f.global].filter(Boolean);
            const hasCustomFont = activeFontValues.length > 0 || (fontsOpen && Boolean(f.global || f.ui || f.chat || f.code));
            const fontSummary = activeFontValues.length > 0
              ? activeFontValues.join(' · ')
              : s.fontsDefaultSummary;
            const mkFontRow = (slot, lbl, desc) => {
              const cur = f[slot] || '';
              const display = cur || s.fontCodexDefault;
              return (
                '<div class="ag-s-subitem"><div class="ag-s-row-main">' +
                '<div class="ag-s-row-info"><div class="ag-s-sub-label">' +
                escHtml(lbl) +
                '</div><div class="ag-s-sub-desc">' +
                escHtml(desc) +
                '</div></div>' +
                '<button type="button" class="ag-s-pill-trigger ag-s-font-trigger" data-font-trigger="' +
                slot +
                '" aria-haspopup="menu" aria-expanded="false">' +
                '<span class="ag-s-font-trigger-name">' +
                escHtml(display) +
                '</span>' +
                '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="opacity:0.6;flex-shrink:0"><path d="M4 6l4 4 4-4"/></svg>' +
                '</button>' +
                '</div></div>'
              );
            };
            return (
              '<div>' +
              '<div class="ag-s-section-head">' +
              '<span class="ag-s-section-title">' +
              escHtml(s.secAppearance) +
              '</span>' +
              '<span class="ag-s-section-hint">' +
              escHtml(s.secAppearanceHint) +
              '</span>' +
              '</div>' +
              '<div class="ag-s-card">' +
              '<div class="ag-s-row"><div class="ag-s-row-main">' +
              '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-theme">' +
              escHtml(s.modTheme) +
              '</label><div class="ag-s-row-desc">' +
              escHtml(s.modThemeDesc) +
              '</div></div>' +
              '<input id="ag-s-sw-theme" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="theme" aria-label="' +
              escHtml(s.modTheme) +
              '" ' +
              (mods.theme !== false ? 'checked' : '') +
              ' />' +
              '</div></div>' +
              '<div class="ag-s-row"><div class="ag-s-row-main">' +
              '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-i18n">' +
              escHtml(s.modI18n) +
              '</label><div class="ag-s-row-desc">' +
              escHtml(s.modI18nDesc) +
              '</div></div>' +
              '<input id="ag-s-sw-i18n" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="i18n" aria-label="' +
              escHtml(s.modI18n) +
              '" ' +
              (mods.i18n !== false ? 'checked' : '') +
              ' />' +
              '</div></div>' +
              '<div class="ag-s-row"><div class="ag-s-row-main">' +
              '<div class="ag-s-row-info">' +
              '<div class="ag-s-row-label-wrap">' +
              '<span class="ag-s-row-label" style="cursor:default">' +
              escHtml(s.modFonts) +
              '</span>' +
              '<span class="ag-s-summary-pill" title="' +
              escHtml(fontSummary) +
              '">' +
              escHtml(fontSummary) +
              '</span>' +
              '</div>' +
              '<div class="ag-s-row-desc">' +
              escHtml(s.modFontsDesc) +
              '</div></div>' +
              '<div class="ag-s-row-actions">' +
              (hasCustomFont
                ? '<button type="button" id="ag-s-fonts-reset" class="ag-s-link-btn">' +
                  escHtml(s.fontsResetBtn) +
                  '</button>'
                : '') +
              '<button type="button" id="ag-s-fonts-toggle" class="ag-s-inline-btn" aria-expanded="' +
              (fontsOpen ? 'true' : 'false') +
              '">' +
              '<span>' +
              escHtml(fontsOpen ? s.fontsCollapseBtn : s.fontsExpandBtn) +
              '</span>' +
              '<svg class="ag-s-chev" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>' +
              '</button>' +
              '</div></div>' +
              '<div class="ag-s-sublist"' +
              (fontsOpen ? '' : ' hidden') +
              '><div class="ag-s-sublist-rail">' +
              '<div class="ag-s-subitem"><div class="ag-s-row-main">' +
              '<div class="ag-s-row-info"><div class="ag-s-sub-label">' +
              escHtml(s.fontsModeLbl) +
              '</div><div class="ag-s-sub-desc">' +
              escHtml(s.fontsModeDesc) +
              '</div></div>' +
              '<div class="ag-s-seg" role="group" aria-label="' +
              escHtml(s.fontsModeLbl) +
              '">' +
              '<button type="button" class="ag-s-seg-btn" data-font-mode="global" aria-pressed="' +
              (!isSplit ? 'true' : 'false') +
              '">' +
              escHtml(s.fontsModeGlobal) +
              '</button>' +
              '<button type="button" class="ag-s-seg-btn" data-font-mode="split" aria-pressed="' +
              (isSplit ? 'true' : 'false') +
              '">' +
              escHtml(s.fontsModeSplit) +
              '</button>' +
              '</div></div></div>' +
              (isSplit
                ? mkFontRow('ui', s.fontUiLbl, s.fontUiDesc) +
                  mkFontRow('chat', s.fontChatLbl, s.fontChatDesc) +
                  mkFontRow('code', s.fontCodeLbl, s.fontCodeDesc)
                : mkFontRow('global', s.fontGlobalLbl, s.fontGlobalDesc)) +
              '</div></div>' +
              '</div>' +
              '</div>' +
              '</div>'
            );
          })() +
          // Group 2: Quota & Usage Analytics (Standalone — works without Live Status Bar)
          '<div>' +
          '<div class="ag-s-section-head">' +
          '<span class="ag-s-section-title">' +
          escHtml(s.secQuotaAnalytics) +
          '</span>' +
          '<span class="ag-s-section-hint">' +
          escHtml(s.secQuotaAnalyticsHint) +
          '</span>' +
          '</div>' +
          '<div class="ag-s-card">' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-quota-sidebar">' +
          escHtml(s.quotaSidebarLbl) +
          '</label><div class="ag-s-row-desc">' +
          escHtml(analyticsOn ? s.quotaSidebarDescWithAnalytics : s.quotaSidebarDescSolo) +
          '</div></div>' +
          '<input id="ag-s-sw-quota-sidebar" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="quotaSidebar" aria-label="' +
          escHtml(s.quotaSidebarLbl) +
          '" ' +
          (quotaSidebarOn ? 'checked' : '') +
          ' />' +
          '</div>' +
          '<div class="ag-s-subrow ag-s-qstyle-subrow"' +
          (quotaSidebarOn ? '' : ' hidden') +
          '>' +
          '<div class="ag-s-qstyle-hdr">' +
          '<span class="ag-s-sub-label">' +
          escHtml(s.quotaStyleLbl) +
          '</span>' +
          '<span class="ag-s-qstyle-hint">' +
          escHtml(s.quotaStyleHint) +
          '</span>' +
          '</div>' +
          '<div class="ag-s-qstyle-grid" role="group" aria-label="' +
          escHtml(s.quotaStyleLbl) +
          '">' +
          quotaStyleCardsHtml +
          '</div>' +
          '<div class="ag-s-qstyle-hdr" style="margin-top:6px">' +
          '<span class="ag-s-sub-label">' +
          escHtml(s.quotaOtherLbl) +
          '</span>' +
          '<span class="ag-s-qstyle-hint">' +
          escHtml(s.quotaOtherHint) +
          '</span>' +
          '</div>' +
          '<div class="ag-s-qstyle-grid" role="group" aria-label="' +
          escHtml(s.quotaOtherLbl) +
          '">' +
          quotaOtherCardsHtml +
          '</div>' +
          '</div>' +
          '</div>' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-usage-analytics">' +
          escHtml(s.modAnalytics) +
          '</label><div class="ag-s-row-desc">' +
          escHtml(s.modAnalyticsDesc) +
          '</div></div>' +
          '<div class="ag-s-row-actions">' +
          (analyticsOn && typeof window.__ag_open_usage_analytics === 'function'
            ? '<button type="button" id="ag-s-open-analytics" class="ag-s-inline-btn">' +
              escHtml(s.openAnalyticsBtn) +
              '</button>'
            : '') +
          '<input id="ag-s-sw-usage-analytics" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="usageAnalytics" aria-label="' +
          escHtml(s.modAnalytics) +
          '" ' +
          (analyticsOn ? 'checked' : '') +
          ' />' +
          '</div>' +
          '</div></div>' +
          '</div>' +
          '</div>' +
          // Group 3: Live Status & Telemetry (Master switch + auto-collapsed dependent sub-options)
          '<div>' +
          '<div class="ag-s-section-head">' +
          '<span class="ag-s-section-title">' +
          escHtml(s.secLiveTelemetry) +
          '</span>' +
          '<span class="ag-s-section-hint">' +
          escHtml(metricsOn ? s.secLiveTelemetryHintOn : s.secLiveTelemetryHintOff) +
          '</span>' +
          '</div>' +
          '<div class="ag-s-card">' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-metrics">'
          escHtml(s.modMetrics) +
          '</label><div class="ag-s-row-desc">' +
          escHtml(s.modMetricsDesc) +
          '</div></div>' +
          '<input id="ag-s-sw-metrics" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="metrics" aria-label="' +
          escHtml(s.modMetrics) +
          '" ' +
          (metricsOn ? 'checked' : '') +
          ' />' +
          '</div>' +
          '<div class="ag-s-sublist"' +
          (metricsOn ? '' : ' hidden') +
          '><div class="ag-s-sublist-rail">' +
          // Sub-item 1: Density
          '<div class="ag-s-subitem"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><div class="ag-s-sub-label">' +
          escHtml(s.layoutLbl) +
          '</div><div class="ag-s-sub-desc">' +
          escHtml(s.layoutDesc) +
          '</div></div>' +
          '<div class="ag-s-seg" role="group" aria-label="' +
          escHtml(s.layoutLbl) +
          '">' +
          '<button type="button" class="ag-s-seg-btn" data-seg="telemetryLayout" data-val="compact" aria-pressed="' +
          (cfg.telemetryLayout !== 'detailed' ? 'true' : 'false') +
          '">' +
          escHtml(s.layoutCompact) +
          '</button>' +
          '<button type="button" class="ag-s-seg-btn" data-seg="telemetryLayout" data-val="detailed" aria-pressed="' +
          (cfg.telemetryLayout === 'detailed' ? 'true' : 'false') +
          '">' +
          escHtml(s.layoutDetailed) +
          '</button>' +
          '</div>' +
          '</div></div>' +
          // Sub-item 2: Cache scope
          '<div class="ag-s-subitem"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><div class="ag-s-sub-label">' +
          escHtml(s.cacheLbl) +
          '</div><div class="ag-s-sub-desc">' +
          escHtml(s.cacheDesc) +
          '</div></div>' +
          '<div class="ag-s-seg" role="group" aria-label="' +
          escHtml(s.cacheLbl) +
          '">' +
          '<button type="button" class="ag-s-seg-btn" data-seg="telemetryCacheMode" data-val="session" aria-pressed="' +
          (cfg.telemetryCacheMode !== 'step' ? 'true' : 'false') +
          '">' +
          escHtml(s.cacheSession) +
          '</button>' +
          '<button type="button" class="ag-s-seg-btn" data-seg="telemetryCacheMode" data-val="step" aria-pressed="' +
          (cfg.telemetryCacheMode === 'step' ? 'true' : 'false') +
          '">' +
          escHtml(s.cacheStep) +
          '</button>' +
          '</div>' +
          '</div></div>' +
          // Sub-item 3: Model Quota (Panel)
          '<div class="ag-s-subitem"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-sub-label" for="ag-s-sw-quota" style="cursor:pointer">' +
          escHtml(s.modQuota) +
          '</label><div class="ag-s-sub-desc">' +
          escHtml(s.modQuotaDesc) +
          '</div></div>' +
          '<input id="ag-s-sw-quota" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="quota" aria-label="' +
          escHtml(s.modQuota) +
          '" ' +
          (quotaOn ? 'checked' : '') +
          ' />' +
          '</div></div>' +
          // Sub-item 4: SSH Remote Telemetry
          '<div class="ag-s-subitem"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-sub-label" for="ag-s-sw-ssh" style="cursor:pointer">' +
          escHtml(s.modSsh) +
          '</label><div class="ag-s-sub-desc">' +
          escHtml(s.modSshDesc) +
          '</div></div>' +
          '<input id="ag-s-sw-ssh" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="sshRemote" aria-label="' +
          escHtml(s.modSsh) +
          '" ' +
          (sshOn ? 'checked' : '') +
          ' />' +
          '</div>' +
          '<div class="ag-s-subrow"' +
          (sshOn ? '' : ' hidden') +
          '>' +
          '<span class="ag-s-sub-label">' +
          escHtml(s.sshHostsLbl) +
          '</span>' +
          '<div class="ag-s-chips">' +
          chipsHtml +
          '</div>' +
          '</div>' +
          '</div>' +
          '</div></div>' +
          '</div>' +
          '</div>' +
          '</div>' +
          // Group 4: Workflow & Productivity (Opt-in standalone modules)
          '<div>' +
          '<div class="ag-s-section-head">' +
          '<span class="ag-s-section-title">' +
          escHtml(s.secWorkflow) +
          '</span>' +
          '<span class="ag-s-section-hint">' +
          escHtml(s.secWorkflowHint) +
          '</span>' +
          '</div>' +
          '<div class="ag-s-card">' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><label class="ag-s-row-label" for="ag-s-sw-activity-view">' +
          escHtml(s.modActivityView) +
          '</label><div class="ag-s-row-desc">' +
          escHtml(s.modActivityViewDesc) +
          '</div></div>' +
          '<input id="ag-s-sw-activity-view" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="activityView" aria-label="' +
          escHtml(s.modActivityView) +
          '" ' +
          (Boolean(mods.activityView) ? 'checked' : '') +
          ' />' +
          '</div></div>' +
          '<div class="ag-s-row">' +
          '<div class="ag-s-row-main">' +
          '<div class="ag-s-row-info">' +
          '<div class="ag-s-row-label-wrap">' +
          '<label class="ag-s-row-label" for="ag-s-sw-suggest">' +
          escHtml(s.modSuggest) +
          '</label>' +
          '<span class="ag-s-worker-pill" data-status="' +
          workerStatus +
          '">' +
          '<span class="ag-s-worker-dot"></span>' +
          '<span>' +
          escHtml(workerLabel) +
          '</span>' +
          '</span>' +
          '</div>' +
          '<div class="ag-s-row-desc">' +
          escHtml(s.modSuggestDescPre) +
          '<span class="ag-s-mono">Tab</span>' +
          escHtml(s.modSuggestDescMid) +
          '<span class="ag-s-mono">→</span>' +
          escHtml(s.modSuggestDescPost) +
          '<span class="ag-s-mono">agy</span>' +
          escHtml(s.modSuggestDescEnd) +
          '</div>' +
          '</div>' +
          '<input id="ag-s-sw-suggest" type="checkbox" switch role="switch" class="ag-s-switch" data-bind-mod="promptSuggestions" aria-label="' +
          escHtml(s.modSuggest) +
          '" ' +
          (psOn ? 'checked' : '') +
          ' />' +
          '</div>' +
          (psOn && agyMissing
            ? '<div id="ag-s-agy-missing-banner" class="ag-s-agy-notice" role="status">' +
              '<div class="ag-s-agy-notice-text">' +
              escHtml(s.agyMissingDescPre) +
              '<span class="ag-s-mono">agy</span>' +
              escHtml(s.agyMissingDescMid) +
              '<span class="ag-s-mono">agy</span>' +
              escHtml(s.agyMissingDescPost) +
              '<span class="ag-s-mono">AGY_BIN</span>' +
              escHtml(s.agyMissingDescEnd) +
              '</div>' +
              '<div class="ag-s-agy-cmd-row">' +
              '<code class="ag-s-agy-cmd">' +
              escHtml(agyInstallCmd) +
              '</code>' +
              '<button type="button" id="ag-s-copy-agy-cmd" class="ag-s-btn-secondary ag-s-btn-compact">' +
              escHtml(agyCmdCopied ? s.agyCopied : s.agyCopyCmd) +
              '</button>' +
              '</div>' +
              '<div class="ag-s-agy-actions">' +
              '<a id="ag-s-link-agy-docs" class="ag-s-agy-link" href="' +
              AGY_DOCS_URL +
              '" target="_blank" rel="noopener noreferrer" data-ext-link="agyDocs">' +
              escHtml(s.agyInstallDocs) +
              ' ↗</a>' +
              '<button type="button" id="ag-s-recheck-agy" class="ag-s-btn-secondary ag-s-btn-compact"' +
              (refreshingModels ? ' disabled' : '') +
              '>' +
              escHtml(refreshingModels ? s.agyRechecking : s.agyRecheck) +
              '</button>' +
              '</div>' +
              '</div>'
            : agyHasErr
              ? '<div id="ag-s-agy-error-banner" class="ag-s-agy-notice" role="status">' +
                '<div class="ag-s-agy-notice-head">' +
                '<div class="ag-s-agy-notice-text">' +
                (agyErrCode === 'invalid_model'
                  ? escHtml(s.agyModelInvalidPre) +
                    '<span class="ag-s-mono">' +
                    escHtml(cfg.promptSuggestionModel) +
                    '</span>' +
                    escHtml(s.agyModelInvalidPost)
                  : agyErrCode === 'auth'
                    ? escHtml(s.agyAuthNeededDesc)
                    : escHtml(s.agyWorkerErrDesc)) +
                '</div>' +
                '<button type="button" id="ag-s-retry-agy" class="ag-s-btn-secondary ag-s-btn-compact"' +
                (refreshingModels ? ' disabled' : '') +
                '>' +
                escHtml(
                  refreshingModels
                    ? s.agyRechecking
                    : agyErrCode === 'invalid_model'
                      ? s.agyRefreshModelsBtn
                      : s.agyRetryBtn
                ) +
                '</button>' +
                '</div>' +
                (agyLastErr
                  ? '<code class="ag-s-agy-err-detail">' + escHtml(agyLastErr) + '</code>'
                  : '') +
                '</div>'
              : '') +
          '<div class="ag-s-subrow ag-s-subrow-model"' +
          (psOn ? '' : ' hidden') +
          '>' +
          '<div class="ag-s-row-info">' +
          '<div class="ag-s-sub-label">' +
          escHtml(s.suggestModelLbl) +
          '</div>' +
          '<div class="ag-s-sub-desc">' +
          escHtml(s.suggestModelDescPre) +
          '<span class="ag-s-mono">agy models</span>' +
          escHtml(s.suggestModelDescPost) +
          '</div>' +
          '</div>' +
          '<div class="ag-s-picker-controls">' +
          '<button type="button" id="ag-s-model-trigger" class="ag-s-pill-trigger" aria-haspopup="menu" aria-expanded="false">' +
          '<span class="ag-s-trigger-text">' +
          '<span>' +
          escHtml(selInfo.family.name) +
          '</span>' +
          (selInfo.effortLabel ? '<span class="ag-s-trigger-effort">' + escHtml(selInfo.effortLabel) + '</span>' : '') +
          '</span>' +
          '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="opacity:0.6;flex-shrink:0"><path d="M4 6l4 4 4-4"/></svg>' +
          '</button>' +
          '<button type="button" id="ag-s-refresh-models" class="ag-s-icon-btn" aria-label="' +
          escHtml(s.refreshModelsTitle) +
          '">' +
          '<svg id="ag-s-refresh-icon" class="' +
          (refreshingModels ? 'ag-s-spin' : '') +
          '" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.67M13.5 2.5v2.8h-2.8"/></svg>' +
          '</button>' +
          '</div>' +
          '</div>' +
          '</div>' +
          '</div>' +
          '</div>' +
          '</div></div>' +
          '<div class="ag-s-row"><div class="ag-s-row-main">' +
          '<div class="ag-s-row-info"><div class="ag-s-row-label">' +
          escHtml(s.cacheLbl) +
          '</div><div class="ag-s-row-desc">' +
          escHtml(s.cacheDesc) +
          '</div></div>' +
          '<div class="ag-s-seg" role="group" aria-label="' +
          escHtml(s.cacheLbl) +
          '">' +
          '<button type="button" class="ag-s-seg-btn" data-seg="telemetryCacheMode" data-val="session" aria-pressed="' +
          (cfg.telemetryCacheMode !== 'step' ? 'true' : 'false') +
          '">' +
          escHtml(s.cacheSession) +
          '</button>' +
          '<button type="button" class="ag-s-seg-btn" data-seg="telemetryCacheMode" data-val="step" aria-pressed="' +
          (cfg.telemetryCacheMode === 'step' ? 'true' : 'false') +
          '">' +
          escHtml(s.cacheStep) +
          '</button>' +
          '</div>' +
          '</div></div>' +
          '</div>' +
          '</div>' +
          renderPromptLibrary() +
          renderWorkspaceProfiles() +
          renderCommandShortcutManager() +
          renderMessageBookmarks() +
          renderCompatibilityInspector() +
          renderConfigurationHistory() +
          // Group 4: Plugin Version & Updates
          // Group 5: Plugin Version & Updates
          (() => {
            const u = uiState.update || {};
            const verStr =
              u.status === 'applied' && u.currentVersion
                ? 'v' + String(u.currentVersion).replace(/^v/i, '')
                : getShortVersionTag();
            const isBusy = u.phase === 'checking' || u.phase === 'updating';
            let pillHtml = '';
            let descText = s.updDescIdle;
            if (u.phase === 'checking') {
              pillHtml = '<span class="ag-s-upd-pill" data-tone="idle">' + escHtml(s.updPillChecking) + '</span>';
              descText = s.updDescChecking;
            } else if (u.phase === 'updating') {
              pillHtml = '<span class="ag-s-upd-pill" data-tone="warn">' + escHtml(s.updPillUpdating) + '</span>';
              descText = s.updDescUpdating;
            } else if (u.status === 'applied') {
              pillHtml = '<span class="ag-s-upd-pill" data-tone="ok">' + escHtml(s.updPillApplied) + '</span>';
              descText = s.updDescApplied;
            } else if (u.status === 'up_to_date') {
              pillHtml = '<span class="ag-s-upd-pill" data-tone="ok">' + escHtml(s.updPillLatest) + '</span>';
              descText = s.updDescUpToDate;
            } else if (u.status === 'ahead') {
              pillHtml = '<span class="ag-s-upd-pill" data-tone="ok">' + escHtml(s.updPillAhead) + '</span>';
              descText = s.updDescAhead;
            } else if (u.status === 'update_available') {
              const latestTag = u.latestVersion ? 'v' + String(u.latestVersion).replace(/^v/i, '') : '';
              pillHtml =
                '<span class="ag-s-upd-pill" data-tone="warn">' +
                escHtml(s.updPillAvailablePrefix + latestTag) +
                '</span>';
              descText = s.updDescAvailable;
            } else if (u.status === 'main_diff') {
              const diffSuffix = u.changedCount > 0 ? ' (' + u.changedCount + ')' : '';
              pillHtml =
                '<span class="ag-s-upd-pill" data-tone="warn">' +
                escHtml(s.updPillMainDiff + diffSuffix) +
                '</span>';
              descText = s.updDescMainDiff;
            } else if (u.status === 'error') {
              pillHtml = '<span class="ag-s-upd-pill" data-tone="err">' + escHtml(s.updPillErr) + '</span>';
              descText = u.error ? String(u.error).slice(0, 140) : s.updPillErr;
            }

            const showApply = u.status === 'update_available' || u.status === 'main_diff' || u.phase === 'updating';
            const applyLabel =
              u.phase === 'updating'
                ? s.updBtnUpdating
                : u.status === 'update_available'
                ? s.updBtnApply
                : s.updBtnSyncMain;

            return (
              '<div>' +
              '<div class="ag-s-section-head"><span class="ag-s-section-title">' +
              escHtml(s.secUpdate) +
              '</span></div>' +
              '<div class="ag-s-card">' +
              '<div class="ag-s-row"><div class="ag-s-row-main">' +
              '<div class="ag-s-row-info">' +
              '<div class="ag-s-row-label-wrap">' +
              '<span class="ag-s-row-label" style="cursor:default">' +
              escHtml(s.updTitle) +
              '</span>' +
              '<span class="ag-s-upd-pill">' +
              escHtml(verStr) +
              '</span>' +
              pillHtml +
              '</div>' +
              '<div class="ag-s-row-desc">' +
              escHtml(descText) +
              '</div>' +
              '</div>' +
              '<div class="ag-s-upd-actions">' +
              '<button type="button" id="ag-s-check-update" class="ag-s-btn-secondary"' +
              (isBusy ? ' disabled' : '') +
              '>' +
              escHtml(u.phase === 'checking' ? s.updBtnChecking : s.updBtnCheck) +
              '</button>' +
              (showApply
                ? '<button type="button" id="ag-s-apply-update" class="' +
                  (u.status === 'update_available' || u.phase === 'updating' ? 'ag-s-btn-primary' : 'ag-s-btn-secondary') +
                  '"' +
                  (isBusy ? ' disabled' : '') +
                  '>' +
                  escHtml(applyLabel) +
                  '</button>'
                : '') +
              '</div>' +
              '</div></div>' +
              '</div>' +
              '</div>'
            );
          })() +
          '</div>';

        if (prevScroll > 0) pane.scrollTop = prevScroll;

        if (addingHost) {
          const inp = document.getElementById('ag-s-host-input');
          if (inp) {
            inp.focus();
            inp.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                submitNewHost(inp.value);
              } else if (ev.key === 'Escape') {
                ev.preventDefault();
                ev.stopPropagation();
                addingHost = false;
                invalidHost = false;
                renderPane();
              }
            });
          }
        }

        if (savedActive) {
          if (saveBadgeTimer) clearTimeout(saveBadgeTimer);
          const remain = Math.max(100, window.__ag_settings_saved_until - Date.now());
          saveBadgeTimer = setTimeout(() => {
            const b = document.getElementById('ag-s-hot-badge');
            if (b) {
              b.hidden = true;
            }
          }, remain);
        }

        if (isPopoverOpen(document.getElementById('ag-settings-model-menu'))) {
          renderModelMenuItems();
        }
      }

      function submitNewHost(rawVal) {
        const host = String(rawVal || '').trim();
        if (!host) {
          addingHost = false;
          invalidHost = false;
          renderPane();
          return;
        }
        if (host.startsWith('-') || !VALID_HOST_RE.test(host)) {
          invalidHost = true;
          const inp = document.getElementById('ag-s-host-input');
          if (inp) {
            inp.setAttribute('data-invalid', '1');
            inp.focus();
          }
          return;
        }
        addingHost = false;
        invalidHost = false;
        const nextHosts = (uiState.config.sshHosts || []).slice();
        if (!nextHosts.includes(host)) nextHosts.push(host);
        commitPatch({ sshHosts: nextHosts });
      }

      function setCodexTabOpen(open) {
        window.__ag_settings_tab_open = Boolean(open);
        if (activeDlg) {
          if (open) {
            activeDlg.setAttribute('data-ag-codex-settings-open', '1');
          } else {
            activeDlg.removeAttribute('data-ag-codex-settings-open');
          }
        }
        if (open) {
          renderPane();
          fetchSettingsState({
            includeModels: !window.__ag_settings_models_cache,
            refreshModels: false
          });
          syncStatusPoller();
        } else {
          hideModelMenus({ restoreFocus: false });
          hideFontMenu({ restoreFocus: false });
          syncStatusPoller();
        }
      }

      function bindPaneEvents(pane) {
        pane.addEventListener('input', (ev) => {
          const search = ev.target && ev.target.closest ? ev.target.closest('#ag-prompt-search') : null;
          if (search) {
            promptQuery = search.value;
            const query = promptQuery.trim().toLocaleLowerCase();
            pane.querySelectorAll('.ag-prompt-card').forEach((card) => {
              card.hidden = Boolean(query) && !card.textContent.toLocaleLowerCase().includes(query);
            });
          }
          const bookmarkSearch = ev.target && ev.target.closest ? ev.target.closest('#ag-bookmark-search') : null;
          if (bookmarkSearch) {
            bookmarkQuery = bookmarkSearch.value;
            const query = bookmarkQuery.trim().toLocaleLowerCase();
            pane.querySelectorAll('.ag-bookmark-card').forEach((card) => {
              card.hidden = Boolean(query) && !card.textContent.toLocaleLowerCase().includes(query);
            });
          }
        });
        pane.addEventListener(
          'scroll',
          () => {
            if (activeFontSlot) hideFontMenu({ restoreFocus: false });
          },
          { passive: true }
        );

        pane.addEventListener('change', (ev) => {
          const importFile = ev.target && ev.target.closest ? ev.target.closest('#ag-prompt-import-file') : null;
          if (importFile && importFile.files && importFile.files[0]) {
            const file = importFile.files[0];
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const parsed = JSON.parse(String(reader.result || '{}'));
                const prompts = Array.isArray(parsed) ? parsed : parsed.prompts;
                runPromptLibraryAction('import', { prompts }, getPromptStrings().importDone);
              } catch {
                promptNotice = 'Invalid JSON file';
                renderPane();
              }
            };
            reader.readAsText(file);
            importFile.value = '';
            return;
          }
          const localeSelect = ev.target && ev.target.closest ? ev.target.closest('select[data-bind-locale]') : null;
          if (localeSelect) {
            const locale = ['en', 'zh-CN', 'th-TH'].includes(localeSelect.value) ? localeSelect.value : 'th-TH';
            commitPatch({ locale });
            return;
          }
          const sw = ev.target && ev.target.closest ? ev.target.closest('input.ag-s-switch[data-bind-mod]') : null;
          if (!sw) return;
          const mod = sw.getAttribute('data-bind-mod');
          if (!mod) return;
          const checked = Boolean(sw.checked);
          if (mod === 'promptSuggestions' && !checked) {
            hideModelMenus({ restoreFocus: false });
          }
          commitPatch({ modules: { [mod]: checked } });
        });

        pane.addEventListener('click', (ev) => {
          const newPrompt = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-new]') : null;
          if (newPrompt) {
            promptDraft = { id: '', title: '', category: 'ทั่วไป', content: '', tags: '' };
            promptNotice = '';
            renderPane();
            document.getElementById('ag-prompt-title')?.focus();
            return;
          }

          const editPrompt = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-edit]') : null;
          if (editPrompt) {
            const item = promptItems.find((entry) => entry.id === editPrompt.getAttribute('data-prompt-edit'));
            if (item) {
              promptDraft = { id: item.id, title: item.title, category: item.category, content: item.content, tags: (item.tags || []).join(', ') };
              promptNotice = '';
              renderPane();
              document.getElementById('ag-prompt-title')?.focus();
            }
            return;
          }

          const cancelPrompt = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-cancel]') : null;
          if (cancelPrompt) {
            promptDraft = { id: '', title: '', category: 'ทั่วไป', content: '', tags: '' };
            promptNotice = '';
            renderPane();
            return;
          }

          const savePrompt = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-save]') : null;
          if (savePrompt) {
            const title = document.getElementById('ag-prompt-title')?.value || '';
            const category = document.getElementById('ag-prompt-category')?.value || 'ทั่วไป';
            const tags = (document.getElementById('ag-prompt-tags')?.value || '').split(',').map((tag) => tag.trim()).filter(Boolean);
            const content = document.getElementById('ag-prompt-content')?.value || '';
            const draft = { ...promptDraft, title, category, tags, content };
            promptDraft = { ...draft, tags: tags.join(', ') };
            runPromptLibraryAction('save', { prompt: draft }, getPromptStrings().saved).then((res) => {
              if (res?.ok) promptDraft = { id: '', title: '', category: 'ทั่วไป', content: '', tags: '' };
              renderPane();
            });
            return;
          }

          const copyPrompt = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-copy]') : null;
          if (copyPrompt) {
            const item = promptItems.find((entry) => entry.id === copyPrompt.getAttribute('data-prompt-copy'));
            if (item && navigator.clipboard?.writeText) {
              navigator.clipboard.writeText(item.content).then(() => {
                promptNotice = getPromptStrings().copied;
                renderPane();
              }).catch(() => {
                promptNotice = 'Clipboard access was denied';
                renderPane();
              });
            }
            return;
          }

          const deletePrompt = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-delete]') : null;
          if (deletePrompt) {
            if (window.confirm(getPromptStrings().confirmDelete)) {
              runPromptLibraryAction('delete', { id: deletePrompt.getAttribute('data-prompt-delete') }, getPromptStrings().deleted);
            }
            return;
          }

          const exportPrompts = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-export]') : null;
          if (exportPrompts) {
            callDaemonBinding('__agPromptLibrary', { action: 'export' }, 20000).then((res) => {
              if (!res?.ok) return;
              const blob = new Blob([JSON.stringify(res.document, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = 'antigravity-prompts.json';
              anchor.click();
              URL.revokeObjectURL(url);
            });
            return;
          }

          const importPrompts = ev.target && ev.target.closest ? ev.target.closest('[data-prompt-import]') : null;
          if (importPrompts) {
            document.getElementById('ag-prompt-import-file')?.click();
            return;
          }

          const newProfile = ev.target && ev.target.closest ? ev.target.closest('[data-profile-new]') : null;
          if (newProfile) {
            const current = getCurrentProjectContext();
            workspaceProfileDraft = { id: '', name: '', projectId: current.projectId, locale: uiState.config.locale || 'th-TH', preset: 'codex-pure-white', telemetryLayout: uiState.config.telemetryLayout || 'compact', telemetryCacheMode: uiState.config.telemetryCacheMode || 'session' };
            workspaceProfileNotice = '';
            renderPane();
            document.getElementById('ag-profile-name')?.focus();
            return;
          }

          const editProfile = ev.target && ev.target.closest ? ev.target.closest('[data-profile-edit]') : null;
          if (editProfile) {
            const profile = workspaceProfiles.find((item) => item.id === editProfile.getAttribute('data-profile-edit'));
            if (profile) {
              workspaceProfileDraft = { id: profile.id, name: profile.name, projectId: profile.projectId || '', locale: profile.config.locale || 'th-TH', preset: profile.config.preset || 'codex-pure-white', telemetryLayout: profile.config.telemetryLayout || 'compact', telemetryCacheMode: profile.config.telemetryCacheMode || 'session' };
              workspaceProfileNotice = '';
              renderPane();
              document.getElementById('ag-profile-name')?.focus();
            }
            return;
          }

          const cancelProfile = ev.target && ev.target.closest ? ev.target.closest('[data-profile-cancel]') : null;
          if (cancelProfile) {
            workspaceProfileDraft = { id: '', name: '', projectId: '', locale: 'th-TH', preset: 'codex-pure-white', telemetryLayout: 'compact', telemetryCacheMode: 'session' };
            workspaceProfileNotice = '';
            renderPane();
            return;
          }

          const saveProfile = ev.target && ev.target.closest ? ev.target.closest('[data-profile-save]') : null;
          if (saveProfile) {
            const profile = {
              ...workspaceProfileDraft,
              name: document.getElementById('ag-profile-name')?.value || '',
              projectId: document.getElementById('ag-profile-project')?.value || '',
              config: {
                locale: document.getElementById('ag-profile-locale')?.value || 'th-TH',
                preset: document.getElementById('ag-profile-preset')?.value || 'codex-pure-white',
                telemetryLayout: document.getElementById('ag-profile-layout')?.value || 'compact',
                telemetryCacheMode: document.getElementById('ag-profile-cache')?.value || 'session'
              }
            };
            runWorkspaceProfileAction('save', { profile }).then((res) => {
              if (res?.ok) workspaceProfileDraft = { id: '', name: '', projectId: '', locale: 'th-TH', preset: 'codex-pure-white', telemetryLayout: 'compact', telemetryCacheMode: 'session' };
              renderPane();
            });
            return;
          }

          const applyProfile = ev.target && ev.target.closest ? ev.target.closest('[data-profile-apply]') : null;
          if (applyProfile) {
            const id = applyProfile.getAttribute('data-profile-apply');
            runWorkspaceProfileAction('activate', { id }).then(async (res) => {
              if (!res?.ok || !res.profile) return;
              const applied = await callDaemonBinding('__agUpdateSettings', { patch: res.profile.config }, 20000);
              if (applied?.ok) {
                applyRemoteState(applied, true);
                workspaceProfileNotice = getWorkspaceProfileStrings().applied;
              } else {
                workspaceProfileNotice = applied?.error || 'Could not apply profile settings';
              }
              renderPane();
            });
            return;
          }

          const deleteProfile = ev.target && ev.target.closest ? ev.target.closest('[data-profile-delete]') : null;
          if (deleteProfile) {
            if (window.confirm(getWorkspaceProfileStrings().confirmDelete)) {
              runWorkspaceProfileAction('delete', { id: deleteProfile.getAttribute('data-profile-delete') });
            }
            return;
          }

          const saveCommandShortcuts = ev.target && ev.target.closest ? ev.target.closest('[data-command-shortcuts-save]') : null;
          if (saveCommandShortcuts) {
            const commandIds = ['toggle-theme', 'toggle-telemetry-layout', 'toggle-cache-mode', 'toggle-i18n', 'toggle-metrics', 'toggle-prompt-suggestions', 'refresh-telemetry'];
            const commandShortcuts = {};
            for (const id of commandIds) {
              commandShortcuts[id] = document.getElementById('ag-cmd-shortcut-' + id)?.value?.trim() || '';
            }
            const commandPaletteShortcut = document.getElementById('ag-command-palette-hotkey')?.value || 'Ctrl+Alt+P';
            commitPatch({ commandPaletteShortcut, commandShortcuts });
            return;
          }

          const deleteBookmark = ev.target && ev.target.closest ? ev.target.closest('[data-bookmark-delete]') : null;
          if (deleteBookmark) {
            runBookmarkAction('delete', { id: deleteBookmark.getAttribute('data-bookmark-delete') });
            return;
          }

          const exportBookmarkOne = ev.target && ev.target.closest ? ev.target.closest('[data-bookmark-export-one]') : null;
          const exportBookmarksMd = ev.target && ev.target.closest ? ev.target.closest('[data-bookmark-export-md]') : null;
          const exportBookmarksJson = ev.target && ev.target.closest ? ev.target.closest('[data-bookmark-export-json]') : null;
          if (exportBookmarkOne || exportBookmarksMd || exportBookmarksJson) {
            const format = exportBookmarksJson ? 'json' : 'markdown';
            const ids = exportBookmarkOne ? [exportBookmarkOne.getAttribute('data-bookmark-export-one')] : [];
            callDaemonBinding('__agMessageBookmarks', { action: 'export', format, ids }, 20000).then((res) => {
              if (!res?.ok) {
                bookmarkNotice = res?.error || 'Export failed';
                renderPane();
                return;
              }
              const blob = new Blob([res.content || ''], { type: format === 'json' ? 'application/json' : 'text/markdown' });
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = format === 'json' ? 'antigravity-bookmarks.json' : 'antigravity-bookmarks.md';
              anchor.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            });
            return;
          }

          const compatibilityRun = ev.target && ev.target.closest ? ev.target.closest('[data-compatibility-run]') : null;
          if (compatibilityRun) {
            runCompatibilityInspection();
            return;
          }

          const createHistorySnapshot = ev.target && ev.target.closest ? ev.target.closest('[data-history-snapshot]') : null;
          if (createHistorySnapshot) {
            runConfigurationHistoryAction('snapshot');
            return;
          }

          const previewHistory = ev.target && ev.target.closest ? ev.target.closest('[data-history-preview]') : null;
          if (previewHistory) {
            runConfigurationHistoryAction('preview', { id: previewHistory.getAttribute('data-history-preview') });
            return;
          }

          const restoreHistory = ev.target && ev.target.closest ? ev.target.closest('[data-history-restore]') : null;
          if (restoreHistory) {
            const thai = (uiState.config.locale || 'th-TH') === 'th-TH';
            if (window.confirm(thai ? 'ยืนยันการกู้คืนการตั้งค่าจาก Snapshot นี้หรือไม่?' : 'Restore configuration from this snapshot?')) {
              runConfigurationHistoryAction('restore', { id: restoreHistory.getAttribute('data-history-restore') });
            }
            return;
          }

          const manualRef = ev.target && ev.target.closest ? ev.target.closest('#ag-s-manual-refresh') : null;
          if (manualRef) {
            ev.preventDefault();
            ev.stopPropagation();
            fetchSettingsState({ includeModels: true, refreshModels: true, forceReload: true });
            return;
          }

          const checkUpd = ev.target && ev.target.closest ? ev.target.closest('#ag-s-check-update') : null;
          if (checkUpd) {
            ev.preventDefault();
            ev.stopPropagation();
            checkPluginUpdate();
            return;
          }

          const applyUpd = ev.target && ev.target.closest ? ev.target.closest('#ag-s-apply-update') : null;
          if (applyUpd) {
            ev.preventDefault();
            ev.stopPropagation();
            applyPluginUpdateAction();
            return;
          }

          const extLink = ev.target && ev.target.closest ? ev.target.closest('a[data-ext-link]') : null;
          if (extLink) {
            const key = extLink.getAttribute('data-ext-link');
            if (key && typeof window.__agOpenExternalUrl === 'function') {
              ev.preventDefault();
              ev.stopPropagation();
              try {
                window.__agOpenExternalUrl(JSON.stringify({ key }));
              } catch {}
            }
            return;
          }

          const trigger = ev.target && ev.target.closest ? ev.target.closest('#ag-s-model-trigger') : null;
          if (trigger) {
            ev.preventDefault();
            ev.stopPropagation();
            toggleModelMenu(trigger, ev.detail === 0);
            return;
          }

          const refBtn = ev.target && ev.target.closest ? ev.target.closest('#ag-s-refresh-models') : null;
          if (refBtn) {
            ev.preventDefault();
            ev.stopPropagation();
            fetchSettingsState({ includeModels: true, refreshModels: true });
            return;
          }

          const recheckAgyBtn = ev.target && ev.target.closest ? ev.target.closest('#ag-s-recheck-agy') : null;
          if (recheckAgyBtn) {
            ev.preventDefault();
            ev.stopPropagation();
            if (!refreshingModels) {
              fetchSettingsState({ includeModels: true, refreshModels: true });
            }
            return;
          }

          const retryAgyBtn = ev.target && ev.target.closest ? ev.target.closest('#ag-s-retry-agy') : null;
          if (retryAgyBtn) {
            ev.preventDefault();
            ev.stopPropagation();
            if (!refreshingModels) {
              const needModelList = uiState.agyStatus.errorCode === 'invalid_model';
              fetchSettingsState({ includeModels: needModelList, refreshModels: true });
            }
            return;
          }

          const copyAgyBtn = ev.target && ev.target.closest ? ev.target.closest('#ag-s-copy-agy-cmd') : null;
          if (copyAgyBtn) {
            ev.preventDefault();
            ev.stopPropagation();
            const cmd = getAgyInstallCommand();
            void copyTextToClipboard(cmd).then((ok) => {
              if (disposed || !ok) return;
              agyCmdCopied = true;
              const liveBtn = document.getElementById('ag-s-copy-agy-cmd');
              if (liveBtn) liveBtn.textContent = copy().agyCopied;
              if (agyCopyTimer) clearTimeout(agyCopyTimer);
              agyCopyTimer = setTimeout(() => {
                agyCopyTimer = null;
                agyCmdCopied = false;
                if (disposed) return;
                const btnAfter = document.getElementById('ag-s-copy-agy-cmd');
                if (btnAfter) btnAfter.textContent = copy().agyCopyCmd;
              }, 1600);
            });
            return;
          }

          const seg = ev.target && ev.target.closest ? ev.target.closest('.ag-s-seg-btn[data-seg]') : null;
          if (seg) {
            if (seg.disabled) return;
            const field = seg.getAttribute('data-seg');
            const val = seg.getAttribute('data-val');
            if (field && val && uiState.config[field] !== val) {
              commitPatch({ [field]: val });
            }
            return;
          }

          const qoCard = ev.target && ev.target.closest ? ev.target.closest('[data-quota-other-style]') : null;
          if (qoCard) {
            const val = qoCard.getAttribute('data-quota-other-style');
            if (val && uiState.config.quotaOtherStyle !== val) {
              commitPatch({ quotaOtherStyle: val });
            }
            return;
          }

          const qCard = ev.target && ev.target.closest ? ev.target.closest('[data-quota-style]') : null;
          if (qCard) {
            const val = qCard.getAttribute('data-quota-style');
            if (val && uiState.config.quotaStyle !== val) {
              commitPatch({ quotaStyle: val });
            }
            return;
          }

          const fMode = ev.target && ev.target.closest ? ev.target.closest('[data-font-mode]') : null;
          if (fMode) {
            const mode = fMode.getAttribute('data-font-mode');
            if ((mode === 'global' || mode === 'split') && uiState.config.fonts.mode !== mode) {
              hideFontMenu({ restoreFocus: false });
              commitPatch({ fonts: { mode } });
            }
            return;
          }

          const fTrig = ev.target && ev.target.closest ? ev.target.closest('[data-font-trigger]') : null;
          if (fTrig) {
            ev.preventDefault();
            ev.stopPropagation();
            const slot = fTrig.getAttribute('data-font-trigger');
            if (slot) toggleFontMenu(slot, fTrig, ev.detail === 0);
            return;
          }

          if (ev.target && ev.target.closest && ev.target.closest('#ag-s-fonts-toggle')) {
            ev.preventDefault();
            ev.stopPropagation();
            window.__ag_settings_fonts_open = !Boolean(window.__ag_settings_fonts_open);
            if (!window.__ag_settings_fonts_open) hideFontMenu({ restoreFocus: false });
            renderPane();
            return;
          }

          if (ev.target && ev.target.closest && ev.target.closest('#ag-s-open-analytics')) {
            ev.preventDefault();
            ev.stopPropagation();
            setCodexTabOpen(false);
            if (typeof window.__ag_open_usage_analytics === 'function') {
              window.__ag_open_usage_analytics();
            }
            return;
          }

          if (ev.target && ev.target.closest && ev.target.closest('#ag-s-fonts-reset')) {
            hideFontMenu({ restoreFocus: false });
            commitPatch({ fonts: { global: '', ui: '', chat: '', code: '' } });
            return;
          }

          const rmBtn = ev.target && ev.target.closest ? ev.target.closest('[data-rm-host]') : null;
          if (rmBtn) {
            const idx = Number(rmBtn.getAttribute('data-rm-host'));
            const nextHosts = (uiState.config.sshHosts || []).slice();
            if (idx >= 0 && idx < nextHosts.length) {
              nextHosts.splice(idx, 1);
              commitPatch({ sshHosts: nextHosts });
            }
            return;
          }

          if (ev.target && ev.target.closest && ev.target.closest('#ag-s-add-host')) {
            addingHost = true;
            invalidHost = false;
            renderPane();
            return;
          }

          if (ev.target && ev.target.closest && ev.target.closest('#ag-s-host-ok')) {
            const inp = document.getElementById('ag-s-host-input');
            submitNewHost(inp ? inp.value : '');
          }
        });

        pane.addEventListener('keydown', (ev) => {
          const fTrig = ev.target && ev.target.closest ? ev.target.closest('[data-font-trigger]') : null;
          if (fTrig && ev.key === 'ArrowDown') {
            ev.preventDefault();
            ev.stopPropagation();
            const slot = fTrig.getAttribute('data-font-trigger');
            if (slot) toggleFontMenu(slot, fTrig, true);
            return;
          }

          const trigger = ev.target && ev.target.closest ? ev.target.closest('#ag-s-model-trigger') : null;
          if (trigger && ev.key === 'ArrowDown') {
            ev.preventDefault();
            ev.stopPropagation();
            const root = ensureModelPopovers();
            if (!isPopoverOpen(root)) {
              toggleModelMenu(trigger, true);
            } else {
              const first = root.querySelector('.ag-s-menu-list > button');
              if (first) first.focus();
            }
          }
        });
      }

      function tryMountInSettingsModal() {
        if (disposed) return;
        const sidebar = document.querySelector('[data-testid="settings-sidebar"]');
        const dlg = sidebar ? sidebar.closest('.settings-modal-container') || sidebar.closest('[role="dialog"]') : null;

        if (!dlg || !sidebar) {
          if (activeDlg) {
            activeDlg = null;
            if (activeSidebar && boundSidebarClick) {
              try { activeSidebar.removeEventListener('click', boundSidebarClick, true); } catch {}
            }
            activeSidebar = null;
            boundSidebarClick = null;
            window.__ag_settings_tab_open = false;
            window.__ag_settings_scroll_top = 0;
            hideModelMenus({ restoreFocus: false });
            hideFontMenu({ restoreFocus: false });
            syncStatusPoller();
          }
          return;
        }

        const listRoot = sidebar.firstElementChild;
        const firstNavGroup =
          listRoot &&
          (Array.from(listRoot.children).find((el) => el.querySelector && el.querySelector('[data-testid^="settings-nav-item-"]')) ||
            listRoot.children[1]);
        const splitRow = sidebar.closest('.relative.flex.w-full.h-full') || (dlg.querySelector('.relative.flex.w-full.h-full'));
        const rightPane = splitRow && splitRow.children && splitRow.children[1];
        if (!firstNavGroup || !rightPane) return;

        let justMounted = activeDlg !== dlg;
        activeDlg = dlg;
        rightPane.setAttribute('data-ag-settings-right-pane', '1');

        if (activeSidebar !== sidebar) {
          if (activeSidebar && boundSidebarClick) {
            try { activeSidebar.removeEventListener('click', boundSidebarClick, true); } catch {}
          }
          activeSidebar = sidebar;
          boundSidebarClick = (ev) => {
            const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
            if (btn && btn.id !== 'ag-settings-nav-btn' && window.__ag_settings_tab_open) {
              setCodexTabOpen(false);
            }
          };
          sidebar.addEventListener('click', boundSidebarClick, true);
        }

        let divider = document.getElementById('ag-settings-nav-divider');
        if (!divider) {
          divider = document.createElement('div');
          divider.id = 'ag-settings-nav-divider';
        }
        if (divider.parentElement !== firstNavGroup) {
          firstNavGroup.appendChild(divider);
          justMounted = true;
        }

        let navWrap = document.getElementById('ag-settings-nav-wrap');
        if (!navWrap) {
          navWrap = document.createElement('div');
          navWrap.id = 'ag-settings-nav-wrap';
          navWrap.className = 'relative group/nav-item';
          const btn = document.createElement('button');
          btn.id = 'ag-settings-nav-btn';
          btn.type = 'button';
          btn.setAttribute('data-testid', 'settings-nav-item-CodexTheme');
          btn.innerHTML =
            '<span class="ag-s-nav-left">' +
            '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.85;flex-shrink:0" aria-hidden="true">' +
            '<circle cx="8" cy="8" r="5.5"></circle>' +
            '<path d="M8 2.5a5.5 5.5 0 0 0 0 11Z" fill="currentColor" stroke="none"></path>' +
            '</svg>' +
            '<span class="ag-s-nav-label"></span>' +
            '</span>' +
            '<span class="ag-s-nav-ver"></span>';
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            setCodexTabOpen(true);
          });
          navWrap.appendChild(btn);
          justMounted = true;
        }
        if (navWrap.parentElement !== firstNavGroup) {
          firstNavGroup.appendChild(navWrap);
          justMounted = true;
        }
        const analyticsNav = document.getElementById('ag-analytics-nav-btn');
        if (analyticsNav && analyticsNav.parentElement === firstNavGroup && navWrap.nextElementSibling !== analyticsNav) {
          firstNavGroup.insertBefore(analyticsNav, navWrap.nextElementSibling || null);
        }

        let pane = document.getElementById('ag-settings-pane');
        if (!pane) {
          pane = document.createElement('div');
          pane.id = 'ag-settings-pane';
          bindPaneEvents(pane);
          justMounted = true;
        }
        if (pane.parentElement !== rightPane) {
          rightPane.appendChild(pane);
          justMounted = true;
        }

        if (justMounted) {
          renderPane();
          loadPromptLibrary();
          loadWorkspaceProfiles();
          loadMessageBookmarks();
          loadConfigurationHistory();
          if (window.__ag_settings_tab_open) {
            activeDlg.setAttribute('data-ag-codex-settings-open', '1');
            fetchSettingsState({
              includeModels: !window.__ag_settings_models_cache,
              refreshModels: false
            });
            syncStatusPoller();
          }
        }
      }

      function scheduleScan(delayMs) {
        if (disposed || scanTimer) return;
        scanTimer = setTimeout(() => {
          scanTimer = null;
          tryMountInSettingsModal();
        }, delayMs);
      }

      const onDocClick = (ev) => {
        if (disposed) return;
        if (!SUPPORTS_POPOVER) {
          const root = document.getElementById('ag-settings-model-menu');
          if (
            root &&
            !root.hidden &&
            ev.target &&
            ev.target.closest &&
            !ev.target.closest('#ag-settings-model-menu') &&
            !ev.target.closest('#ag-s-model-trigger')
          ) {
            hideModelMenus({ restoreFocus: false });
          }
          const fontMenu = document.getElementById('ag-settings-font-menu');
          if (
            fontMenu &&
            !fontMenu.hidden &&
            ev.target &&
            ev.target.closest &&
            !ev.target.closest('#ag-settings-font-menu') &&
            !ev.target.closest('[data-font-trigger]')
          ) {
            hideFontMenu({ restoreFocus: false });
          }
        }
        if (ev.target && ev.target.closest && ev.target.closest('[data-testid="settings-button"]')) {
          scheduleScan(40);
          if (delayedScanTimer) clearTimeout(delayedScanTimer);
          delayedScanTimer = setTimeout(() => {
            delayedScanTimer = null;
            if (!disposed) tryMountInSettingsModal();
          }, 160);
        }
      };

      const observer =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver(() => {
              if (activeDlg) {
                const navOk = document.getElementById('ag-settings-nav-wrap');
                const paneOk = document.getElementById('ag-settings-pane');
                if (!activeDlg.isConnected || !navOk || !navOk.isConnected || !paneOk || !paneOk.isConnected) {
                  scheduleScan(60);
                }
                return;
              }
              if (
                window.location.search.includes('settingsOpen=true') ||
                document.querySelector('[data-testid="settings-sidebar"]')
              ) {
                scheduleScan(80);
              }
            })
          : null;
      if (observer && document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
      document.addEventListener('click', onDocClick, true);

      tryMountInSettingsModal();
      if (
        uiState.update &&
        uiState.update.status === 'applied' &&
        typeof uiState.update.appliedAt === 'number' &&
        uiState.update.appliedAt > 0
      ) {
        const elapsed = Date.now() - uiState.update.appliedAt;
        armApplyTimeout(Math.max(500, APPLY_RELOAD_TIMEOUT_MS - elapsed));
      }

      if (Array.isArray(window.__ag_cleanup_fns)) {
        window.__ag_cleanup_fns.push(() => {
          disposed = true;
          for (const entry of pendingReqs.values()) {
            if (entry && entry.timer) clearTimeout(entry.timer);
            if (entry && typeof entry.resolve === 'function') {
              try { entry.resolve(null); } catch {}
            }
          }
          pendingReqs.clear();
          if (uiState.update.phase === 'checking' || uiState.update.phase === 'updating') {
            const sanitized = sanitizeTransientUpdateState(uiState.update, {
              markInterruptedUpdating: uiState.update.phase === 'updating'
            });
            uiState.update = sanitized;
            window.__ag_settings_update_cache = Object.assign({}, sanitized);
          }
          if (scanTimer) clearTimeout(scanTimer);
          if (delayedScanTimer) clearTimeout(delayedScanTimer);
          if (statusPollTimer) clearInterval(statusPollTimer);
          if (saveBadgeTimer) clearTimeout(saveBadgeTimer);
          if (applyTimeoutTimer) clearTimeout(applyTimeoutTimer);
          if (hoverSwitchTimer) clearTimeout(hoverSwitchTimer);
          if (agyCopyTimer) clearTimeout(agyCopyTimer);
          if (observer) observer.disconnect();
          document.removeEventListener('click', onDocClick, true);
          if (activeSidebar && boundSidebarClick) {
            try { activeSidebar.removeEventListener('click', boundSidebarClick, true); } catch {}
          }
          hideModelMenus({ restoreFocus: false });
          hideFontMenu({ restoreFocus: false });
          const oldPopovers = [
            document.getElementById('ag-settings-model-menu'),
            document.getElementById('ag-settings-effort-menu'),
            document.getElementById('ag-settings-font-menu')
          ];
          oldPopovers.forEach((el) => { if (el) el.remove(); });
          // Preserve nav & pane nodes across hot-reloads only if modal is closed? Remove cleanly so new bundle re-mounts fresh with preserved __ag_settings_tab_open!
          cleanupCodexSettingsDom();
          try { delete window.__ag_on_settings_state; } catch { window.__ag_on_settings_state = null; }
        });
      }
    })();
  }
