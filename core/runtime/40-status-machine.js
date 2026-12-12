/**
 * Part 40: 4-State Session Status State Machine (Pure / Testable)
 *
 * ZERO DOM/window dependencies so Node unit tests can evaluate this file directly via `node:vm`.
 * Depends optionally on `normalizeModelMatchKey` from Part 30 (provides local fallback if absent).
 *
 * Visual States:
 *   - 'idle'    : Session ready (steady blue indicator)
 *   - 'running' : Active LLM / Compact / Tool step progressing (pulsing blue indicator)
 *   - 'slow'    : Waiting >= 60s without first byte/progress, model retry, or brief disconnect (3s-11s) (pulsing yellow indicator)
 *   - 'error'   : Offline, disconnect >= 12s, API/step failure, or background service timeout (pulsing red indicator)
 */
  const WAIT_DEFAULTS = Object.freeze({
    SLOW_WAIT_SEC: 60,
    UNCONN_WARN_SEC: 3,
    UNCONN_ERROR_SEC: 12,
    HEARTBEAT_STALE_MS: 90000,
    VISIBLE_GRACE_MS: 20000
  });

  function fmtWaitDuration(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + 'm' + (r > 0 ? String(r).padStart(2, '0') + 's' : '');
  }

  function isUserCancelError(msg) {
    const s = String(msg || '').trim();
    if (!s) return false;
    return /(\bcontext\s+canceled\b|\bcancell?ed\s+by\s+user\b|\baborted\s+by\s+user\b|\buser\s+cancell?ed\b)/i.test(
      s
    );
  }

  function escapeStatusHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _fallbackCleanModelLabel(raw) {
    return String(raw || '')
      .trim()
      .replace(/^(?:Select model|Model(?:\s+selector)?)(?:,\s*current)?:\s*/i, '')
      .replace(/^模型(?:选择器)?(?:[，,]\s*当前)?[：:]\s*/, '')
      .replace(/,\s*(?:Model\s+cannot\s+be\s+changed|Cannot\s+be\s+changed|Disabled|Locked)[\s\S]*$/i, '')
      .replace(
        /\s*[（(]\s*(?:Model\s+cannot\s+be\s+changed|Cannot\s+be\s+changed|智能体运行期间无法切换模型|会话中途无法更改)[^）)]*[）)]\s*$/i,
        ''
      )
      .trim();
  }

  function _fallbackNormalizeModelKey(label) {
    return _fallbackCleanModelLabel(label)
      .toLowerCase()
      .replace(/\(\s*extra[\s_-]*high\s*\)|\bextra[\s_-]*high\b/g, 'extrahigh')
      .replace(/\(\s*x[\s_-]*high\s*\)|\bx[\s_-]*high\b/g, 'extrahigh')
      .replace(/\(\s*extra\s*\)|\bextra\b/g, 'extrahigh')
      .replace(/[^a-z0-9]+/g, '');
  }

  function _formatDisplayModelLabel(label) {
    const cleanFn = typeof cleanModelLabel === 'function' ? cleanModelLabel : _fallbackCleanModelLabel;
    return cleanFn(label)
      .replace(/\(\s*(?:x[\s_-]*high|extra[\s_-]*high)\s*\)/gi, '(Extra High)')
      .replace(/\bx[\s_-]*high\b/gi, 'Extra High');
  }

  function computeStatusSnapshot({
    now = Date.now(),
    st = null,
    live = null,
    waitSec = 0,
    unconnSec = 0,
    lastHb = 0,
    visibleSince = 0,
    documentHidden = false,
    navigatorOnline = true,
    hasConversation = true,
    curModel = '',
    locale = 'en',
    limits = WAIT_DEFAULTS
  } = {}) {
    const cfg = Object.assign({}, WAIT_DEFAULTS, limits || {});
    const normModelFn =
      typeof normalizeModelMatchKey === 'function' ? normalizeModelMatchKey : _fallbackNormalizeModelKey;

    const liveUsable = Boolean(live && live.matched);
    const hasProvider = Boolean(liveUsable && live.hasProvider);
    const aspStatus = hasProvider ? Number(live.aspStatus || 0) : -1;
    const effRunStatus = hasProvider ? Number(live.effRunStatus || 0) : -1;
    const hasTrajectory = Boolean(hasProvider && live.hasTrajectory);
    const execCase = hasProvider ? String(live.execCase || '') : '';
    const loadingText = liveUsable ? String(live.loadingText || '').trim() : '';
    const loadingRetryMatch = loadingText
      ? loadingText.match(/(?:retrying|Model unavailable|attempt\s*\d+\/\d+|重试|暂不可用|不可用).*$/i)
      : null;
    const stopBtnActive = Boolean(liveUsable && live.stopBtnActive);

    // Explicitly do NOT require live.fullyIdle === true: Antigravity often leaves background flags non-idle after completion.
    const liveDefinitelyStopped = Boolean(
      hasProvider &&
        hasTrajectory &&
        effRunStatus === 1 &&
        !stopBtnActive &&
        execCase !== 'modelRequest' &&
        !loadingRetryMatch
    );

    const stKindRaw = st && st.pendingKind ? String(st.pendingKind) : 'idle';
    const stKind =
      stKindRaw === 'llm' || stKindRaw === 'compact' || stKindRaw === 'tool' ? stKindRaw : 'idle';
    const liveBusy = Boolean(
      hasProvider
        ? effRunStatus === 2 || execCase === 'modelRequest' || loadingRetryMatch || stopBtnActive
        : loadingRetryMatch || stopBtnActive
    );

    let effKind = stKind;
    if (effKind === 'idle' && liveBusy) {
      effKind = 'llm';
    }
    const isExecuting = Boolean(!liveDefinitelyStopped && (effKind === 'llm' || effKind === 'compact' || effKind === 'tool'));
    if (!isExecuting) {
      effKind = 'idle';
    }

    const liveErrRaw = hasProvider && live.lastStepErrorMsg ? String(live.lastStepErrorMsg).trim() : '';
    const isLiveNonCancelErr = Boolean(liveErrRaw && !isUserCancelError(liveErrRaw));

    const stRetrying = Boolean(st && st.pendingRetrying);
    const liveRetrying = Boolean(
      isExecuting &&
        hasProvider &&
        (execCase === 'modelRequest' || Boolean(loadingRetryMatch) || isLiveNonCancelErr)
    );
    const isRetrying = Boolean(isExecuting && !liveDefinitelyStopped && (stRetrying || liveRetrying));

    const isStreamUnconnected = Boolean(hasConversation && hasProvider && aspStatus === 0 && !hasTrajectory);
    const unconnDurSec = Math.max(0, Math.floor(Number(unconnSec) || 0));
    const waitDurSec = Math.max(0, Math.floor(Number(waitSec) || 0));

    const offlineProblem = !navigatorOnline ? '当前网络已断开（离线），无法连接到模型服务' : '';
    const unconnProblem =
      isStreamUnconnected && unconnDurSec >= cfg.UNCONN_ERROR_SEC
        ? '会话流未连接或重连超时（已等待 ' + fmtWaitDuration(unconnDurSec) + '）'
        : '';
    const unconnSlow = Boolean(
      isStreamUnconnected && unconnDurSec >= cfg.UNCONN_WARN_SEC && unconnDurSec < cfg.UNCONN_ERROR_SEC
    );

    const stErrRaw = st && st.lastErrorMsg ? String(st.lastErrorMsg).trim() : '';
    const stErrNonCancel = stErrRaw && !isUserCancelError(stErrRaw) ? stErrRaw : '';
    const apiErrMsg = !isExecuting ? stErrNonCancel || (isLiveNonCancelErr ? liveErrRaw : '') : '';

    const hbMs = Number(lastHb) || 0;
    const visMs = Number(visibleSince) || 0;
    const daemonProblem =
      !documentHidden &&
      hbMs > 0 &&
      now - hbMs > cfg.HEARTBEAT_STALE_MS &&
      (visMs === 0 || now - visMs >= cfg.VISIBLE_GRACE_MS)
        ? '后台统计服务响应超时（超过 ' + fmtWaitDuration((now - hbMs) / 1000) + ' 未收到心跳）'
        : '';

    const curModelDisplay = _formatDisplayModelLabel(curModel);
    const lastModelDisplay = _formatDisplayModelLabel(st && st.lastModelLabel ? st.lastModelLabel : '');
    const curNorm = normModelFn(curModelDisplay);
    const lastNorm = lastModelDisplay ? normModelFn(lastModelDisplay) : '';
    const modelSwitched = Boolean(curNorm && lastNorm && curNorm !== lastNorm);

    const isModelWaiting = Boolean(isExecuting && waitDurSec >= cfg.SLOW_WAIT_SEC);
    const hardErrMsg = offlineProblem || unconnProblem || apiErrMsg;

    let visualState = 'idle';
    if (hardErrMsg) {
      visualState = 'error';
    } else if (unconnSlow || isRetrying || isModelWaiting) {
      visualState = 'slow';
    } else if (isExecuting) {
      visualState = 'running';
    } else if (daemonProblem) {
      visualState = 'error';
    }

    let chipText = '';
    let chipClass = '';
    let dotTitle = '会话状态：就绪';
    let noteHtml = '';
    let noteClass = '';

    if (visualState === 'error') {
      const errDetail = hardErrMsg || daemonProblem || '请求或连接出现异常';
      chipClass = 'is-error';
      if (offlineProblem) {
        chipText = '网络离线';
      } else if (unconnProblem) {
        chipText = '未连接 · ' + fmtWaitDuration(unconnDurSec);
      } else if (apiErrMsg) {
        chipText = '执行报错';
      } else {
        chipText = '后台断连';
      }
      dotTitle = '会话状态：异常 · ' + errDetail;
      noteClass = 'is-visible is-error';
      noteHtml = '<strong>连接 / 执行异常</strong><br/>' + escapeStatusHtml(errDetail);
    } else if (visualState === 'slow') {
      chipClass = 'is-slow';
      if (unconnSlow) {
        chipText = '重连中 · ' + fmtWaitDuration(unconnDurSec);
        dotTitle = '会话状态：等待或重试 · 正在建立会话流连接（已等待 ' + fmtWaitDuration(unconnDurSec) + '）';
        noteClass = 'is-visible';
        noteHtml =
          '<strong>会话连接中 (' +
          escapeStatusHtml(fmtWaitDuration(unconnDurSec)) +
          ')</strong><br/>当前窗口暂未完成数据流同步；若网络受限将转为红灯脉冲提示。';
      } else if (isRetrying) {
        const retryBrief =
          (loadingRetryMatch && loadingRetryMatch[0]) ||
          (st && st.retryReason) ||
          (live && live.execAttempt && live.execMaxAttempts
            ? '正在重试连接 (attempt ' + live.execAttempt + '/' + live.execMaxAttempts + ')'
            : '正在自动重试模型连接');
        let countdownSuffix = '';
        if (hasProvider && live.execRetryAtMs && live.execRetryAtMs > now) {
          const leftSec = Math.max(1, Math.ceil((live.execRetryAtMs - now) / 1000));
          countdownSuffix = ' · ' + leftSec + 's';
        }
        chipText = '重试连接中' + countdownSuffix;
        dotTitle = '会话状态：等待或重试 · ' + retryBrief;
        noteClass = 'is-visible';
        noteHtml = '<strong>模型自动重试中</strong><br/>' + escapeStatusHtml(retryBrief);
      } else {
        const waitStr = fmtWaitDuration(waitDurSec);
        if (effKind === 'compact') {
          chipText = '压缩中 · ' + waitStr;
          dotTitle = '会话状态：等待或重试 · 上下文压缩中（已等待 ' + waitStr + '）';
          noteClass = 'is-visible';
          noteHtml =
            '<strong>正在执行 /compact 上下文压缩（' +
            escapeStatusHtml(waitStr) +
            '）</strong>' +
            (modelSwitched
              ? '<br/>检测到模型已从 <code>' +
                escapeStatusHtml(lastModelDisplay) +
                '</code> 切换为 <code>' +
                escapeStatusHtml(curModelDisplay) +
                '</code>，无法复用原 KV 缓存，全量重算耗时较长属正常现象。建议下次保持原模型压缩后再切换模型。'
              : '<br/>系统正在汇总长对话历史，生成检查点后将自动恢复蓝色常亮。');
        } else if (effKind === 'tool') {
          chipText = '工具等待 · ' + waitStr;
          dotTitle = '会话状态：等待或重试 · 工具执行等待中（已等待 ' + waitStr + '）';
          noteClass = 'is-visible';
          noteHtml =
            '<strong>工具步执行等待中（' +
            escapeStatusHtml(waitStr) +
            '）</strong><br/>本地命令、文件检索或子任务尚未返回结果，请稍候。';
        } else {
          chipText = '首字等待 · ' + waitStr;
          dotTitle = '会话状态：等待或重试 · 等待模型响应（已等待 ' + waitStr + '）';
          noteClass = 'is-visible';
          noteHtml =
            '<strong>等待模型首字输出（' +
            escapeStatusHtml(waitStr) +
            '）</strong>' +
            (modelSwitched
              ? '<br/>模型已切换为 <code>' +
                escapeStatusHtml(curModelDisplay) +
                '</code>（原 <code>' +
                escapeStatusHtml(lastModelDisplay) +
                '</code>），当前正在冷启动预填充上下文，完成后即可恢复高速输出。'
              : '<br/>长上下文预填充或后端排队耗时较长，连接仍处于激活状态。');
        }
      }
    } else if (visualState === 'running') {
      if (effKind === 'compact') {
        chipText = '正在压缩...';
        dotTitle = '会话状态：执行中 · 正在压缩上下文历史';
      } else if (effKind === 'tool') {
        chipText = '工具执行中...';
        dotTitle = '会话状态：执行中 · 正在执行工具调用';
      } else {
        chipText = '新步执行中...';
        dotTitle = '会话状态：执行中 · 模型推理与输出中';
      }
    } else {
      chipText = '';
      dotTitle = '会话状态：就绪';
    }

    if (locale === 'th-TH') {
      const phrase = (...codes) => String.fromCodePoint(...codes);
      const replacements = [[[20250,35805,29366,24577,65306,23601,32490],"สถานะเซสชัน: พร้อมแล้ว"],[[20250,35805,29366,24577,65306,24322,24120,32,183,32],"สถานะเซสชัน: ผิดปกติ · "],[[20250,35805,29366,24577,65306,31561,24453,25110,37325,35797,32,183,32],"สถานะเซสชัน: กำลังรอหรือเชื่อมต่อใหม่ · "],[[20250,35805,29366,24577,65306,25191,34892,20013,32,183,32],"สถานะเซสชัน: กำลังทำงาน · "],[[32593,32476,31163,32447],"ออฟไลน์"],[[26410,36830,25509,32,183,32],"ยังไม่เชื่อมต่อ · "],[[25191,34892,25253,38169],"เกิดข้อผิดพลาด"],[[21518,21488,26029,36830],"บริการเบื้องหลังขาดการเชื่อมต่อ"],[[37325,36830,20013,32,183,32],"กำลังเชื่อมต่อใหม่ · "],[[37325,35797,36830,25509,20013],"กำลังลองเชื่อมต่อใหม่"],[[21387,32553,20013,32,183,32],"กำลังบีบอัด · "],[[24037,20855,31561,24453,32,183,32],"รอเครื่องมือ · "],[[39318,23383,31561,24453,32,183,32],"รอคำตอบแรก · "],[[27491,22312,21387,32553,46,46,46],"กำลังบีบอัด..."],[[24037,20855,25191,34892,20013,46,46,46],"กำลังทำงานของเครื่องมือ..."],[[26032,27493,25191,34892,20013,46,46,46],"กำลังประมวลผลขั้นตอนใหม่..."],[[36830,25509,32,47,32,25191,34892,24322,24120],"การเชื่อมต่อ / การทำงานผิดพลาด"],[[20250,35805,36830,25509,20013,32,40],"กำลังเชื่อมต่อเซสชัน ("],[[24403,21069,31383,21475,26242,26410,23436,25104,25968,25454,27969,21516,27493,65307,33509,32593,32476,21463,38480,23558,36716,20026,32418,28783,33033,20914,25552,31034,12290],"หน้าต่างนี้ยังซิงก์ข้อมูลไม่เสร็จ หากเครือข่ายมีข้อจำกัด สถานะจะแสดงเป็นสัญญาณเตือนสีแดง"],[[27169,22411,33258,21160,37325,35797,20013],"ระบบกำลังลองเชื่อมต่อโมเดลใหม่"],[[27491,22312,25191,34892,32,47,99,111,109,112,97,99,116,32,19978,19979,25991,21387,32553,65288],"กำลังบีบอัดบริบทด้วย /compact ("],[[26816,27979,21040,27169,22411,24050,20174,32],"ตรวจพบการเปลี่ยนโมเดลจาก "],[[20999,25442,20026,32]," เป็น "],[[65292,26080,27861,22797,29992,21407,32,75,86,32,32531,23384,65292,20840,37327,37325,31639,32791,26102,36739,38271,23646,27491,24120,29616,35937,12290,24314,35758,19979,27425,20445,25345,21407,27169,22411,21387,32553,21518,20877,20999,25442,27169,22411,12290]," ไม่สามารถใช้ KV cache เดิมได้ จึงต้องคำนวณใหม่ทั้งหมดซึ่งใช้เวลานาน แนะนำให้บีบอัดด้วยโมเดลเดิมก่อนเปลี่ยนโมเดล"],[[31995,32479,27491,22312,27719,24635,38271,23545,35805,21382,21490,65292,29983,25104,26816,26597,28857,21518,23558,33258,21160,24674,22797,34013,33394,24120,20142,12290],"ระบบกำลังสรุปประวัติการสนทนาที่ยาว เมื่อสร้างจุดตรวจสอบแล้วจะแสดงสถานะพร้อมทำงานอีกครั้ง"],[[24037,20855,27493,25191,34892,31561,24453,20013,65288],"กำลังรอขั้นตอนของเครื่องมือ ("],[[26412,22320,21629,20196,12289,25991,20214,26816,32034,25110,23376,20219,21153,23578,26410,36820,22238,32467,26524,65292,35831,31245,20505,12290],"คำสั่งในเครื่อง การค้นหาไฟล์ หรืองานย่อยยังไม่เสร็จ โปรดรอสักครู่"],[[31561,24453,27169,22411,39318,23383,36755,20986,65288],"กำลังรอข้อความแรกจากโมเดล ("],[[27169,22411,24050,20999,25442,20026,32],"โมเดลเปลี่ยนเป็น "],[[65289,65292,24403,21069,27491,22312,20919,21551,21160,39044,22635,20805,19978,19979,25991,65292,23436,25104,21518,21363,21487,24674,22797,39640,36895,36755,20986,12290],") กำลังเตรียมบริบทเริ่มต้นใหม่ เมื่อเสร็จแล้วจะกลับมาสร้างคำตอบได้ตามปกติ"],[[38271,19978,19979,25991,39044,22635,20805,25110,21518,31471,25490,38431,32791,26102,36739,38271,65292,36830,25509,20173,22788,20110,28608,27963,29366,24577,12290],"การเตรียมบริบทขนาดใหญ่หรือคิวของระบบใช้เวลานาน แต่การเชื่อมต่อยังทำงานอยู่"],[[24403,21069,32593,32476,24050,26029,24320,65288,31163,32447,65289,65292,26080,27861,36830,25509,21040,27169,22411,26381,21153],"เครือข่ายขาดการเชื่อมต่อ ไม่สามารถเชื่อมต่อบริการโมเดลได้"],[[20250,35805,27969,26410,36830,25509,25110,37325,36830,36229,26102,65288,24050,31561,24453,32],"สตรีมเซสชันไม่เชื่อมต่อหรือหมดเวลารอ (รอมาแล้ว "],[[21518,21488,32479,35745,26381,21153,21709,24212,36229,26102,65288,36229,36807,32],"บริการสถิติส่วนหลังหมดเวลาตอบสนอง (เกิน "],[[35831,27714,25110,36830,25509,20986,29616,24322,24120],"คำขอหรือการเชื่อมต่อเกิดข้อผิดพลาด"],[[27491,22312,37325,35797,36830,25509,32,40,97,116,116,101,109,112,116,32],"กำลังลองเชื่อมต่อใหม่ (ครั้งที่ "],[[27491,22312,33258,21160,37325,35797,27169,22411,36830,25509],"กำลังลองเชื่อมต่อโมเดลใหม่"]].map(([codes, to]) => [phrase(...codes), to]);
      const localize = (value) => replacements.reduce((text, [from, to]) => text.split(from).join(to), String(value || ''));
      chipText = localize(chipText);
      dotTitle = localize(dotTitle);
      noteHtml = localize(noteHtml);
      const cjk = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/u;
      if (cjk.test(chipText)) chipText = 'กำลังดำเนินการ';
      if (cjk.test(dotTitle)) dotTitle = 'สถานะเซสชัน: มีรายละเอียดที่ไม่รองรับภาษาไทย';
      if (cjk.test(noteHtml)) noteHtml = '<strong>สถานะเซสชัน</strong><br/>รายละเอียดจากบริการไม่สามารถแสดงเป็นภาษาไทยได้';
    }

    return {
      visualState,
      effKind,
      isExecuting,
      isModelWaiting,
      isRetrying,
      isStreamUnconnected,
      unconnSlow,
      dotTitle,
      chipText,
      chipClass,
      noteHtml,
      noteClass,
      shouldStartWaitTimer: Boolean(isExecuting || isStreamUnconnected)
    };
  }
