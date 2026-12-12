import fs from 'node:fs';
/**
 * core/daemon/telemetry-renderer.mjs — Codex Inline Pill, Bento Tooltip & Per-Turn Formatters
 */

const TURN_TELEMETRY_LABEL_KEYS = [
  'Telemetry input', 'Telemetry output', 'Telemetry cache', 'Current context',
  'Turn output', 'Thinking tokens', 'Text and tools', 'New tokens', 'Write cache',
  'Read cache', 'Cache hit rate', 'Turn input', 'End-to-end speed', 'Streaming time',
  'Total time', 'Speed and duration', 'Step count', 'Tokens per second', 'Elapsed time'
];
const TURN_TELEMETRY_ENGLISH = {
  'Telemetry input': 'In', 'Telemetry output': 'Out', 'Telemetry cache': 'Cache',
  'Current context': 'Current context', 'Turn output': 'Turn output',
  'Thinking tokens': 'Thinking tokens', 'Text and tools': 'Text and tools',
  'New tokens': 'New', 'Write cache': 'Cache write', 'Read cache': 'Cache read',
  'Cache hit rate': 'Cache hit rate', 'Turn input': 'Turn input',
  'End-to-end speed': 'End-to-end', 'Streaming time': 'Stream', 'Total time': 'Total',
  'Speed and duration': 'Speed and duration', 'Step count': 'steps',
  'Tokens per second': 'tokens per second', 'Elapsed time': 'Elapsed'
};
const TURN_TELEMETRY_LABELS_CACHE = new Map();
function loadTurnTelemetryLabels(locale) {
  const normalized = ['th-TH', 'en', 'zh-CN'].includes(locale) ? locale : 'th-TH';
  const cached = TURN_TELEMETRY_LABELS_CACHE.get(normalized);
  if (cached) return cached;
  if (normalized === 'en') {
    const labels = Object.assign({}, TURN_TELEMETRY_ENGLISH);
    TURN_TELEMETRY_LABELS_CACHE.set(normalized, labels);
    return labels;
  }
  const relativePath = normalized === 'th-TH' ? '../locales/th-TH.json' : '../i18n.json';
  let dictionary = {};
  try { dictionary = JSON.parse(fs.readFileSync(new URL(relativePath, import.meta.url), 'utf8')); } catch {}
  const labels = {};
  for (const key of TURN_TELEMETRY_LABEL_KEYS) {
    const value = dictionary[key];
    labels[key] = typeof value === 'string' && value.trim() ? value : TURN_TELEMETRY_ENGLISH[key];
  }
  TURN_TELEMETRY_LABELS_CACHE.set(normalized, labels);
  return labels;
}

export function fmtTok(n) {
  if (!n || n <= 0) return '0';
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
  if (n >= 10000) return Math.round(n / 1000) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

export function fmtNum(n) {
  return (n || 0).toLocaleString('en-US');
}

export function formatContextLimitLabel(tokens) {
  if (!tokens || tokens <= 0) return '0k';
  if (tokens >= 1000000) {
    if (tokens === 1000000 || tokens === 1048576) return '1M';
    return (tokens / 1000000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  }
  return Math.round(tokens / 1000) + 'k';
}

export function computeSegPcts(values, targetTotalPct = 100, minVisiblePct = 1.6) {
  const sum = values.reduce((acc, v) => acc + (v > 0 ? v : 0), 0);
  const clampedTotal = Math.max(0, Math.min(100, targetTotalPct));
  if (sum <= 0 || clampedTotal <= 0) {
    return values.map(() => 0);
  }
  const raw = values.map((v) => (v > 0 ? (v / sum) * clampedTotal : 0));
  const nonZeroIdxs = [];
  for (let i = 0; i < values.length; i++) {
    if (values[i] > 0) nonZeroIdxs.push(i);
  }
  if (nonZeroIdxs.length > 1 && clampedTotal > minVisiblePct * nonZeroIdxs.length) {
    let deficit = 0;
    let flexibleSum = 0;
    for (const idx of nonZeroIdxs) {
      if (raw[idx] < minVisiblePct) {
        deficit += minVisiblePct - raw[idx];
        raw[idx] = minVisiblePct;
      } else {
        flexibleSum += raw[idx] - minVisiblePct;
      }
    }
    if (deficit > 0 && flexibleSum > 0) {
      const ratio = Math.min(1, deficit / flexibleSum);
      for (const idx of nonZeroIdxs) {
        if (raw[idx] > minVisiblePct) {
          raw[idx] -= (raw[idx] - minVisiblePct) * ratio;
        }
      }
    }
  }
  return raw.map((pct) => Number(pct.toFixed(1)));
}

export function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildInlineTelemetryHtml({
  telemetryLayout = 'compact',
  telemetryCacheMode = 'session',
  statusDotHtml,
  displayTps,
  ttft,
  lastCtx,
  limitKStr,
  ctxClass,
  ctxPct,
  compactedPending,
  outTok,
  lastCacheRate,
  sessionCacheRate
}) {
  if (telemetryLayout === 'detailed') {
    const inlineCtxHtml = compactedPending
      ? '<span class="ag-ctx-compacted">Ctx 已压缩</span>'
      : `<span>Ctx ${fmtTok(lastCtx)}/${limitKStr} <span class="${ctxClass}">(${ctxPct}%)</span></span>`;
    return (
      statusDotHtml +
      [
        `<span>${Math.round(displayTps)} tok/s</span>`,
        '<span class="ag-sep">·</span>',
        `<span>TTFT ${Number(ttft || 0).toFixed(1)}s</span>`,
        '<span class="ag-sep">·</span>',
        inlineCtxHtml,
        '<span class="ag-sep">·</span>',
        `<span>Out ${fmtTok(outTok)}</span>`
      ].join('')
    );
  }

  const cacheVal = telemetryCacheMode === 'step' ? lastCacheRate : sessionCacheRate;
  const compactCtxHtml = compactedPending
    ? '<span class="ag-ctx-compacted">Ctx 已压缩</span>'
    : `<span>Ctx <span class="${ctxClass}">${ctxPct}%</span></span>`;

  return (
    statusDotHtml +
    [
      `<span>${Math.round(displayTps)} tok/s</span>`,
      '<span class="ag-sep">·</span>',
      compactCtxHtml,
      '<span class="ag-sep">·</span>',
      `<span>Cache ${cacheVal}%</span>`
    ].join('')
  );
}

export function buildMetricsTooltipHtml({
  genIdx,
  streamTps,
  e2eTps,
  streamTpsValid,
  last,
  lastCacheRate,
  ctxPct,
  contextLimitTokens,
  limitKStr,
  remainCtx,
  compactedPending,
  compactSummaryKb,
  compactingNow,
  generatingPending,
  pendingRetrying,
  lastErrorMsg,
  turnSteps,
  turnOut,
  turnThink,
  turnResp,
  turnDur,
  userStepsCount,
  validCount,
  totalIn,
  totalCacheWrite,
  totalCache,
  totalPrompt,
  sessionCacheRate,
  totalOut,
  totalThink,
  totalResp
}) {
  const ctxLevelClass = compactedPending
    ? 'ag-tt-compacted'
    : ctxPct >= 90
    ? 'ag-tt-crit'
    : ctxPct >= 75
    ? 'ag-tt-warn'
    : 'ag-tt-ok';
  const mainTpsVal = streamTpsValid ? streamTps : e2eTps;
  const speedSub = streamTpsValid ? `端到端 ${e2eTps.toFixed(1)}` : '端到端均值';
  const hasSessionCache = parseFloat(sessionCacheRate) > 0;
  const liveChipClass =
    lastErrorMsg && !compactingNow && !generatingPending && !pendingRetrying
      ? ' is-error'
      : pendingRetrying
      ? ' is-slow'
      : '';
  const liveChipText =
    lastErrorMsg && !compactingNow && !generatingPending && !pendingRetrying
      ? '执行报错'
      : pendingRetrying
      ? '重试连接中…'
      : compactingNow
      ? '压缩中…'
      : generatingPending
      ? '新步执行中…'
      : '';
  const liveChipHtml = `<span class="ag-tt-live-chip${liveChipClass}">${liveChipText}</span>`;
  const ctxBentoValHtml = compactedPending
    ? '<span class="ag-tt-pill ag-tt-compacted-val">已压缩</span>'
    : `<span class="ag-tt-pill">${ctxPct}%</span>`;
  const ctxBentoSubText = compactedPending
    ? generatingPending
      ? '新步落盘后刷新'
      : '下次调用后刷新'
    : `余 ${fmtTok(remainCtx)} / ${limitKStr}`;

  const ctxUsedTargetPct = contextLimitTokens > 0 ? Math.min(100, (last.ctx / contextLimitTokens) * 100) : 0;
  const hasStepWrite = last.cacheWrite > 0;
  const ctxPcts = hasStepWrite
    ? computeSegPcts([last.inTok, last.cacheWrite, last.cacheRead], ctxUsedTargetPct, 1.5)
    : computeSegPcts([last.inTok, last.cacheRead], ctxUsedTargetPct, 1.6);
  const ctxSegsHtml = compactedPending
    ? '<div class="ag-tt-seg ag-tt-c-emerald" style="width:8%"></div>'
    : hasStepWrite
    ? `<div class="ag-tt-seg ag-tt-c-ctx-new" style="width:${ctxPcts[0]}%"></div><div class="ag-tt-seg ag-tt-c-slate" style="width:${ctxPcts[1]}%"></div><div class="ag-tt-seg ag-tt-c-ctx-cache" style="width:${ctxPcts[2]}%"></div>`
    : `<div class="ag-tt-seg ag-tt-c-ctx-new" style="width:${ctxPcts[0]}%"></div><div class="ag-tt-seg ag-tt-c-ctx-cache" style="width:${ctxPcts[1]}%"></div>`;
  const ctxWriteLeg = hasStepWrite
    ? `<span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-slate"></span>写缓存 ${fmtNum(last.cacheWrite)}</span>`
    : '';
  const ctxBarTopMetaHtml = compactedPending
    ? `<strong>已完成压缩</strong>${compactSummaryKb > 0 ? ` · 摘要 ${compactSummaryKb} KB` : ''}`
    : `<strong>${fmtNum(last.ctx)}</strong> / ${limitKStr}`;
  const ctxBarLegendHtml = compactedPending
    ? `<span class="ag-tt-legend-left"><span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-emerald"></span>压缩前 ${fmtNum(last.ctx)} (${ctxPct}%) · 下轮落盘更新精确占比</span></span>`
    : `<span class="ag-tt-legend-left">
          <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-ctx-new"></span>新增 ${fmtNum(last.inTok)}</span>
          ${ctxWriteLeg}
          <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-ctx-cache"></span>缓存 ${fmtNum(last.cacheRead)} (${lastCacheRate}%)</span>
        </span>
        <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-dot-outline"></span>余 ${fmtTok(remainCtx)}</span>`;

  const durPcts = computeSegPcts([last.ttft, last.stream], 100, 3);
  const stepOutPcts = computeSegPcts([last.thinkTok, last.respTok], 100, 3);
  const turnPcts = turnSteps > 1 ? computeSegPcts([turnThink, turnResp], 100, 3) : null;
  const hasTotalWrite = totalCacheWrite > 0;
  const totalInPcts = hasTotalWrite
    ? computeSegPcts([totalIn, totalCacheWrite, totalCache], 100, 2)
    : computeSegPcts([totalIn, totalCache], 100, 2);
  const totalOutPcts = computeSegPcts([totalThink, totalResp], 100, 2);

  const turnBarHtml =
    turnSteps > 1
      ? `<div class="ag-tt-bar-blk ag-tt-none">
          <div class="ag-tt-bar-top">
            <span class="ag-tt-bar-name">本轮合计（${turnSteps}步 · 耗时 ${turnDur.toFixed(1)}s）</span>
            <span class="ag-tt-bar-meta">输出 <strong>${fmtNum(turnOut)}</strong></span>
          </div>
          <div class="ag-tt-track">
            <div class="ag-tt-seg ag-tt-c-indigo" style="width:${turnPcts[0]}%"></div>
            <div class="ag-tt-seg ag-tt-c-brand" style="width:${turnPcts[1]}%"></div>
          </div>
          <div class="ag-tt-legend">
            <span class="ag-tt-legend-left">
              <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-indigo"></span>思考 ${fmtNum(turnThink)}</span>
              <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-brand"></span>响应 ${fmtNum(turnResp)}</span>
            </span>
          </div>
        </div>`
      : '';

  const totalInSegsHtml = hasTotalWrite
    ? `<div class="ag-tt-seg ag-tt-c-mist" style="width:${totalInPcts[0]}%"></div><div class="ag-tt-seg ag-tt-c-slate" style="width:${totalInPcts[1]}%"></div><div class="ag-tt-seg ag-tt-c-emerald" style="width:${totalInPcts[2]}%"></div>`
    : `<div class="ag-tt-seg ag-tt-c-mist" style="width:${totalInPcts[0]}%"></div><div class="ag-tt-seg ag-tt-c-emerald" style="width:${totalInPcts[1]}%"></div>`;
  const totalWriteLeg = hasTotalWrite
    ? `<span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-slate"></span>写缓存 ${fmtTok(totalCacheWrite)}</span>`
    : '';

  return `<div class="ag-tt-wrap ${ctxLevelClass}">
    <div class="ag-tt-hdr">
      <span class="ag-tt-hdr-left">本轮最新调用</span>
      <span class="ag-tt-hdr-right">${liveChipHtml}<span class="ag-tt-gen-chip">Gen #${genIdx}</span></span>
    </div>
    <div class="ag-tt-wait-note" id="ag-tt-wait-note"></div>
    <div class="ag-tt-bento">
      <div class="ag-tt-bento-cell">
        <div class="ag-tt-bento-lbl">生成速度</div>
        <div class="ag-tt-bento-val-row">
          <span class="ag-tt-bento-val">${mainTpsVal.toFixed(1)}</span>
          <span class="ag-tt-bento-unit">t/s</span>
        </div>
        <div class="ag-tt-bento-sub">${speedSub}</div>
      </div>
      <div class="ag-tt-bento-cell">
        <div class="ag-tt-bento-lbl">上下文窗口</div>
        <div class="ag-tt-bento-val-row">${ctxBentoValHtml}</div>
        <div class="ag-tt-bento-sub">${ctxBentoSubText}</div>
      </div>
      <div class="ag-tt-bento-cell">
        <div class="ag-tt-bento-lbl">累计缓存命中</div>
        <div class="ag-tt-bento-val-row">
          <span class="ag-tt-bento-val${hasSessionCache ? ' ag-tt-val-good' : ''}">${sessionCacheRate}%</span>
        </div>
        <div class="ag-tt-bento-sub">本步 ${lastCacheRate}%</div>
      </div>
    </div>
    <div class="ag-tt-bar-blk ag-tt-none">
      <div class="ag-tt-bar-top">
        <span class="ag-tt-bar-name">当前上下文</span>
        <span class="ag-tt-bar-meta">${ctxBarTopMetaHtml}</span>
      </div>
      <div class="ag-tt-track">${ctxSegsHtml}</div>
      <div class="ag-tt-legend">${ctxBarLegendHtml}</div>
    </div>
    <div class="ag-tt-l2">
      <div class="ag-tt-grid-2">
        <div class="ag-tt-grid-2-col">
          <div class="ag-tt-bar-top">
            <span class="ag-tt-bar-name">响应耗时</span>
            <span class="ag-tt-bar-meta"><strong>${last.totDur.toFixed(2)}s</strong></span>
          </div>
          <div class="ag-tt-track">
            <div class="ag-tt-seg ag-tt-c-slate" style="width:${durPcts[0]}%"></div>
            <div class="ag-tt-seg ag-tt-c-brand" style="width:${durPcts[1]}%"></div>
          </div>
          <div class="ag-tt-legend">
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-slate"></span>TTFT ${last.ttft.toFixed(2)}s</span>
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-brand"></span>流式 ${last.stream.toFixed(2)}s</span>
          </div>
        </div>
        <div class="ag-tt-grid-2-col">
          <div class="ag-tt-bar-top">
            <span class="ag-tt-bar-name">本步输出</span>
            <span class="ag-tt-bar-meta"><strong>${fmtNum(last.outTok)}</strong></span>
          </div>
          <div class="ag-tt-track">
            <div class="ag-tt-seg ag-tt-c-indigo" style="width:${stepOutPcts[0]}%"></div>
            <div class="ag-tt-seg ag-tt-c-brand" style="width:${stepOutPcts[1]}%"></div>
          </div>
          <div class="ag-tt-legend">
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-indigo"></span>思考 ${fmtNum(last.thinkTok)}</span>
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-brand"></span>正文 ${fmtNum(last.respTok)}</span>
          </div>
        </div>
      </div>
      ${turnBarHtml}
      <div class="ag-tt-sec-hdr">
        <span>当前会话累计</span>
        <span class="ag-tt-badge-inline">${userStepsCount} 轮提问 / ${validCount} 次有效调用</span>
      </div>
      <div class="ag-tt-bar-blk">
        <div class="ag-tt-bar-top">
          <span class="ag-tt-bar-name">累计输入量</span>
          <span class="ag-tt-bar-meta">总 <strong>${fmtTok(totalPrompt)}</strong> · 命中率 ${sessionCacheRate}%</span>
        </div>
        <div class="ag-tt-track">${totalInSegsHtml}</div>
        <div class="ag-tt-legend">
          <span class="ag-tt-legend-left">
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-mist"></span>新增 ${fmtTok(totalIn)}</span>
            ${totalWriteLeg}
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-emerald"></span>缓存读取 ${fmtTok(totalCache)}</span>
          </span>
        </div>
      </div>
      <div class="ag-tt-bar-blk ag-tt-none">
        <div class="ag-tt-bar-top">
          <span class="ag-tt-bar-name">累计输出量</span>
          <span class="ag-tt-bar-meta">总计 <strong>${fmtTok(totalOut)}</strong></span>
        </div>
        <div class="ag-tt-track">
          <div class="ag-tt-seg ag-tt-c-indigo" style="width:${totalOutPcts[0]}%"></div>
          <div class="ag-tt-seg ag-tt-c-brand" style="width:${totalOutPcts[1]}%"></div>
        </div>
        <div class="ag-tt-legend">
          <span class="ag-tt-legend-left">
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-indigo"></span>思考链 ${fmtTok(totalThink)}</span>
            <span class="ag-tt-leg"><span class="ag-tt-dot ag-tt-c-brand"></span>正文/工具 ${fmtTok(totalResp)}</span>
          </span>
        </div>
      </div>
    </div>
    <div class="ag-tt-footer">
      <span class="ag-tt-footer-summary">${userStepsCount} 轮 · ${validCount} 次 · 耗时 ${last.totDur.toFixed(2)}s</span>
      <button type="button" class="ag-tt-btn-toggle" data-ag-tt-toggle="1">
        <span>展开明细</span>
        <svg class="ag-tt-chevron" width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>
      </button>
    </div>
  </div>`;
}

export function formatTurnModelName(gens) {
  const models = [];
  for (let i = 0; i < gens.length; i++) {
    const m = gens[i].modelName;
    if (m && !models.includes(m)) {
      models.push(m);
    }
  }
  if (models.length === 0) return '';
  if (models.length === 1) return models[0];
  const first = models[0];
  let last = models[models.length - 1];
  if (/^Orchestrator\b/i.test(first)) {
    last = last.replace(/\s*\(Orchestrator\)\s*$/i, '').trim();
  }
  const extra = models.length > 2 ? ` (+${models.length - 2})` : '';
  return last && last !== first ? `${first} → ${last}${extra}` : `${first}${extra}`;
}

export function buildTurnSummaries(valid, userStepIdxs, manualLim, fallbackLim, locale = 'th-TH') {
  if (!valid || valid.length === 0 || !valid.some((it) => it.maxStepIdx >= 0)) {
    return [];
  }
  const bucketMap = new Map();
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i];
    const si = item.maxStepIdx;
    if (si < 0) continue;
    let lo = 0;
    let hi = userStepIdxs.length - 1;
    let foundIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (userStepIdxs[mid] <= si) {
        foundIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    const key = foundIdx >= 0 ? foundIdx : -1;
    let arr = bucketMap.get(key);
    if (!arr) {
      arr = [];
      bucketMap.set(key, arr);
    }
    arr.push(item);
  }

  const keys = Array.from(bucketMap.keys()).sort((a, b) => a - b);
  const MIN_STREAM_DUR_SEC = 0.5;
  const MAX_SANITY_STREAM_TPS = 1000;
  const turns = [];
  const telemetryLabels = loadTurnTelemetryLabels(locale);

  for (let ki = 0; ki < keys.length; ki++) {
    const k = keys[ki];
    const gens = bucketMap.get(k);
    if (!gens || gens.length === 0) continue;

    const startStepIdx = k >= 0 ? userStepIdxs[k] : -1;
    const nextUserStep = k + 1 < userStepIdxs.length ? userStepIdxs[k + 1] : Infinity;
    const endStepIdx = Number.isFinite(nextUserStep) ? nextUserStep - 1 : -1;

    let inTokSum = 0;
    let cacheWriteSum = 0;
    let cacheReadSum = 0;
    let outTokSum = 0;
    let thinkTokSum = 0;
    let respTokSum = 0;
    let streamSum = 0;
    let totDurSum = 0;
    let validStreamOutSum = 0;
    let validStreamDurSum = 0;
    let nativeMaxCtx = 0;
    const modelBuckets = new Map();

    for (let j = 0; j < gens.length; j++) {
      const g = gens[j];
      inTokSum += g.inTok;
      cacheWriteSum += g.cacheWrite;
      cacheReadSum += g.cacheRead;
      outTokSum += g.outTok;
      thinkTokSum += g.thinkTok;
      respTokSum += g.respTok;
      streamSum += g.stream;
      totDurSum += g.totDur;
      const isValidStream = g.stream >= MIN_STREAM_DUR_SEC && g.outTok > 0 && g.outTok / g.stream <= MAX_SANITY_STREAM_TPS;
      if (isValidStream) {
        validStreamOutSum += g.outTok;
        validStreamDurSum += g.stream;
      }
      if (g.maxCtx > 0) nativeMaxCtx = g.maxCtx;

      const mKey = String(g.modelName || '').trim() || 'Unknown';
      let mb = modelBuckets.get(mKey);
      if (!mb) {
        mb = {
          model: mKey,
          steps: 0,
          inTok: 0,
          cacheWrite: 0,
          cacheRead: 0,
          outTok: 0,
          thinkTok: 0,
          respTok: 0,
          stream: 0,
          totDur: 0,
          validStreamOut: 0,
          validStreamDur: 0
        };
        modelBuckets.set(mKey, mb);
      }
      mb.steps += 1;
      mb.inTok += g.inTok;
      mb.cacheWrite += g.cacheWrite;
      mb.cacheRead += g.cacheRead;
      mb.outTok += g.outTok;
      mb.thinkTok += g.thinkTok;
      mb.respTok += g.respTok;
      mb.stream += g.stream;
      mb.totDur += g.totDur;
      if (isValidStream) {
        mb.validStreamOut += g.outTok;
        mb.validStreamDur += g.stream;
      }
    }

    let byModel = null;
    if (modelBuckets.size >= 2) {
      byModel = [];
      for (const mb of modelBuckets.values()) {
        const mPromptTok = mb.inTok + mb.cacheWrite + mb.cacheRead;
        const mStreamTps = mb.validStreamDur >= MIN_STREAM_DUR_SEC ? mb.validStreamOut / mb.validStreamDur : 0;
        const mE2eTps = mb.totDur > 0 ? mb.outTok / mb.totDur : 0;
        const mTps = Math.round(mStreamTps > 0 && mStreamTps <= MAX_SANITY_STREAM_TPS ? mStreamTps : mE2eTps);
        const mCacheRate = mPromptTok > 0 ? ((mb.cacheRead / mPromptTok) * 100).toFixed(1) + '%' : '0.0%';
        byModel.push({
          model: mb.model,
          steps: mb.steps,
          inTok: mb.inTok,
          cacheWrite: mb.cacheWrite,
          cacheRead: mb.cacheRead,
          promptTok: mPromptTok,
          promptStr: fmtTok(mPromptTok),
          outTok: mb.outTok,
          outStr: fmtTok(mb.outTok),
          thinkTok: mb.thinkTok,
          respTok: mb.respTok,
          cacheRate: mCacheRate,
          streamDur: Number(mb.stream.toFixed(1)),
          totDur: Number(mb.totDur.toFixed(1)),
          tps: mTps,
          e2eTps: Number(mE2eTps.toFixed(1))
        });
      }
    }

    const firstG = gens[0];
    const lastG = gens[gens.length - 1];
    const lastCtx = lastG.ctx;
    const contextLimit = manualLim > 0 ? manualLim : nativeMaxCtx > 0 ? nativeMaxCtx : fallbackLim;
    const streamTps = validStreamDurSum >= MIN_STREAM_DUR_SEC ? validStreamOutSum / validStreamDurSum : 0;
    const e2eTps = totDurSum > 0 ? outTokSum / totDurSum : 0;
    const tps = Math.round(streamTps > 0 && streamTps <= MAX_SANITY_STREAM_TPS ? streamTps : e2eTps);
    const totalPromptTurn = inTokSum + cacheWriteSum + cacheReadSum;
    const model = formatTurnModelName(gens);
    const cacheRate = totalPromptTurn > 0 ? ((cacheReadSum / totalPromptTurn) * 100).toFixed(1) + '%' : '0.0%';
    const ctxStr = fmtTok(lastCtx);
    const outStr = fmtTok(outTokSum);
    const limitStr = formatContextLimitLabel(contextLimit);
    const ctxPct = Math.round((lastCtx / contextLimit) * 100);

    const badgeParts = [];
    if (model) badgeParts.push(model);
    badgeParts.push(`${tps} t/s`);
    badgeParts.push(`${telemetryLabels['Telemetry input']} ${fmtTok(inTokSum + cacheReadSum)}`);
    badgeParts.push(`${telemetryLabels['Telemetry output']} ${outStr}`);
    badgeParts.push(`${telemetryLabels['Telemetry cache']} ${cacheRate}`);
    const badgeText = badgeParts.join(' · ');

    const badgeHtml = [
      model ? `<span class="ag-turn-model">${escapeHtml(model)}</span><span class="ag-sep">?</span>` : '',
      `<span>${tps} t/s</span><span class="ag-sep">?</span>`,
      `<span>${escapeHtml(telemetryLabels['Telemetry input'])} ${fmtTok(inTokSum + cacheReadSum)}</span><span class="ag-sep">?</span>`,
      `<span>${escapeHtml(telemetryLabels['Telemetry output'])} ${outStr}</span><span class="ag-sep">?</span>`,
      `<span>${escapeHtml(telemetryLabels['Telemetry cache'])} ${cacheRate}</span>`
    ].join('');

    const badgeTitle = `${telemetryLabels['Current context']} ${ctxStr}/${limitStr} (${ctxPct}%) ? ${gens.length} ${telemetryLabels['Step count']} ? ${telemetryLabels['Elapsed time']} ${totDurSum.toFixed(1)}s`;

    turns.push({
      turnIndex: k >= 0 ? k + 1 : 0,
      startStepIdx,
      endStepIdx,
      minGenIdx: firstG.idx,
      maxGenIdx: lastG.idx,
      steps: gens.length,
      model,
      lastCtx,
      ctxStr,
      promptTok: totalPromptTurn,
      promptStr: fmtTok(totalPromptTurn),
      outTok: outTokSum,
      outStr,
      inTok: inTokSum,
      cacheWrite: cacheWriteSum,
      cacheRead: cacheReadSum,
      thinkTok: thinkTokSum,
      respTok: respTokSum,
      streamDur: Number(streamSum.toFixed(1)),
      totDur: Number(totDurSum.toFixed(1)),
      tps,
      e2eTps: Number(e2eTps.toFixed(1)),
      contextLimit,
      limitStr,
      ctxPct,
      cacheRate,
      badgeText,
      badgeHtml,
      badgeTitle,
      telemetryLabels,
      ...(byModel ? { byModel } : {})
    });
  }

  return turns;
}


const THAI_TELEMETRY_REPLACEMENTS = [
  ["本轮最新调用", "สถิติการเรียกใช้ล่าสุด"],
  ["生成速度", "ความเร็วสร้าง"],
  ["端到端", "เฉลี่ยรวม"],
  ["上下文窗口", "บริบท"],
  ["累计缓存命中", "อัตราแคชสะสม"],
  ["本步输出", "ผลลัพธ์ขั้นตอนนี้"],
  ["响应耗时", "เวลาในการตอบ"],
  ["当前上下文", "บริบทปัจจุบัน"],
  ["当前会话累计", "สถิติสะสมเซสชันนี้"],
  ["累计输入量", "ปริมาณข้อมูลเข้ารวม"],
  ["累计输出量", "ปริมาณผลลัพธ์รวม"],
  ["展开明细", "ดูรายละเอียด"],
  ["执行报错", "เกิดข้อผิดพลาด"],
  ["重试连接中…", "กำลังเชื่อมต่อใหม่…"],
  ["压缩中…", "กำลังบีบอัดบริบท…"],
  ["新步执行中…", "กำลังประมวลผลขั้นตอนใหม่…"],
  ["已压缩", "บีบอัดแล้ว"],
  ["新步落盘后刷新", "อัปเดตเมื่อบันทึกขั้นตอนใหม่"],
  ["下次调用后刷新", "อัปเดตเมื่อเรียกใช้ครั้งถัดไป"],
  ["余 ", "เหลือ "],
  ["写缓存 ", "เขียนแคช "],
  ["已完成压缩", "บีบอัดเสร็จแล้ว"],
  ["摘要 ", "สรุปย่อ "],
  ["压缩前 ", "ก่อนบีบอัด "],
  ["下轮落盘更新精确占比", "อัปเดตสัดส่วนจริงในรอบถัดไป"],
  ["新增 ", "ใหม่ "],
  ["缓存读取 ", "อ่านจากแคช "],
  ["缓存 ", "แคช "],
  ["本步 ", "รอบนี้ "],
  ["本轮合计（", "รวมรอบนี้ ("],
  ["步 · 耗时 ", " ขั้นตอน · ใช้เวลา "],
  ["输出", "ผลลัพธ์"],
  ["流式", "สตรีม"],
  ["总计 ", "รวม "],
  ["思考链 ", "โทเคนการคิด "],
  ["思考 ", "การคิด "],
  ["响应 ", "คำตอบ "],
  ["正文/工具 ", "ข้อความ/เครื่องมือ "],
  ["正文", "ข้อความ"],
  ["轮提问 / ", "รอบถาม / "],
  ["次有效调用", "ครั้งที่เรียกใช้สำเร็จ"],
  ["总 ", "รวม "],
  ["命中率", "อัตราแคชฮิต"],
  ["轮 · ", "รอบ · "],
  ["次 · 耗时 ", "ครั้ง · ใช้เวลา "],
  ["会话状态：等待或重试（第 ", "สถานะเซสชัน: กำลังรอหรือเชื่อมต่อใหม่ (ครั้งที่ "],
  ["会话状态：执行中 · 上下文压缩中…", "สถานะเซสชัน: กำลังบีบอัดบริบท…"],
  ["会话状态：执行中 · 新一步执行中", "สถานะเซสชัน: กำลังประมวลผลขั้นตอนใหม่"],
  ["会话状态：就绪 · 悬停或点击查看统计", "สถานะเซสชัน: พร้อมแล้ว · วางเมาส์หรือคลิกเพื่อดูสถิติ"],
  ["会话状态：异常 ·", "สถานะเซสชัน: ผิดปกติ ·"],
  ["Gen #", "ครั้งที่ #"],
  ["Ctx ", "บริบท "],
  ["Cache ", "แคช "],
  ["Out ", "ผลลัพธ์ "],
  ["TTFT ", "เวลาเริ่มตอบ (TTFT) "],
  ["）", ")"]
];
export function localizeTelemetryHtml(html, locale = "zh-CN") {
  let output = String(html == null ? "" : html);
  if (locale !== "th-TH") return output;
  for (const [from, to] of THAI_TELEMETRY_REPLACEMENTS) {
    output = output.split(from).join(to);
  }
  return output.replace(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/gu, 'ข้อความที่ไม่รองรับภาษาไทย');
}
