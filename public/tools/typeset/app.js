(() => {
  'use strict';

  const TE = window.TE;
  const $ = id => document.getElementById(id);

  const els = {
    editorCard: $('editorCard'),
    editorWrap: $('editorWrap'),
    editor: $('editor'),
    lineNumbers: $('lineNumbers'),
    wrapMirror: $('wrapMirror'),
    diffView: $('diffView'),
    dropOverlay: $('dropOverlay'),
    statsDrawer: $('statsDrawer'),
    selInfo: $('selInfo'),
    draftInfo: $('draftInfo'),
    statInfo: $('statInfo'),
    lintBadge: $('lintBadge'),
    tabs: $('tabs'),
    toast: $('toast'),
    fileInput: $('fileInput'),
    encodingSelect: $('encodingSelect'),
    btnOpen: $('btnOpen'),
    btnSave: $('btnSave'),
    btnUndo: $('btnUndo'),
    btnRedo: $('btnRedo'),
    btnDiff: $('btnDiff'),
    btnCopy: $('btnCopy'),
    btnWechat: $('btnWechat'),
    btnDemo: $('btnDemo'),
    btnClear: $('btnClear'),
    chkSelection: $('chkSelection')
  };

  const DEMO = [
    '  2026年，企业可持续发展披露迎来新阶段 , 根据国际准则',
    '  IFRS S2 的要求，企业需围绕"治理、战略、风险管理',
    '  以及指标与目标"四要素开展系统披露。',
    '',
    '  1. 在温室气体核算方面，应完整覆盖 Scope 1 emissions',
    '  与外购电力带来的 Scope 2 排放，并逐步识别价值链关键环节。',
    '  2. 对出口欧盟企业而言,EU CBAM 已进入正式执行准备期 !',
    '  相关原材料供应商需要提前梳理产品碳足迹数据与核查文件。'
  ].join('\n');

  const DEFAULT_PLAN = 'cleanInvisible, fixPdfBreaks, punct5:dir=half2full, punctQuotes:dir=half2full, normalizePunct, removeCjkSpaces, panguSpacing, trimBoth, singleBlank';
  const DRAFT_KEY = 'ohesg_typeset_draft_v1';
  const PLAN_KEY = 'ohesg_typeset_plan_v1';
  const SAVED_SCHEMES_KEY = 'ohesg_typeset_saved_schemes_v1';
  const PREF_KEY = 'ohesg_typeset_prefs_v1';
  const WECHAT_HANDOFF_KEY = 'ohesg_tools_handoff_v1';
  const MAX_HISTORY = 120;
  const MAX_HISTORY_CHARS = 25000000;
  const LARGE_DOC_LINE_THRESHOLD = 2500;
  const LARGE_DOC_CHAR_THRESHOLD = 200000;

  const state = {
    history: [],
    future: [],
    historyChars: 0,
    lastCommitted: { value: '', start: 0, end: 0 },
    typingBurst: false,
    typingTimer: 0,
    isComposing: false,
    toastTimer: 0,
    draftTimer: 0,
    lintTimer: 0,
    lastDiff: null,
    diffOpen: false,
    statsOpen: false,
    loadedFile: null,
    wrapCacheKey: '',
    wrapCache: new Map(),
    planSteps: [],
    savedSchemes: [],
    findUpdater: null,
    lintRenderer: null,
    kwStatsInput: '',
    symbolCategory: Object.keys(TE.SPECIAL_TABLES)[0],
    prefs: {
      font: 'sans',
      size: 'md',
      activePreset: '报告公文规范',
      pasteClean: true,
      exportExt: 'txt',
      exportEol: 'lf'
    }
  };

  /* ---------- DOM 工具 ---------- */
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(attrs)) {
      if (key === 'class') node.className = val;
      else if (key === 'text') node.textContent = val;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), val);
      else if (val === false || val === null || val === undefined) continue;
      else if (val === true) node.setAttribute(key, '');
      else node.setAttribute(key, String(val));
    }
    for (const child of children) {
      if (child === null || child === undefined) continue;
      if (typeof child === 'string') node.append(document.createTextNode(child));
      else node.append(child);
    }
    return node;
  }

  function button(label, onClick, extraClass = '') {
    return el('button', { class: `btn small ${extraClass}`.trim(), type: 'button', text: label, onclick: onClick });
  }

  function group(title, children, opts = {}) {
    const headChildren = [el('span', { class: 'group-title-label', text: title })];
    if (opts.note) headChildren.push(el('span', { class: 'group-title-note', text: opts.note }));
    return el('section', { class: `group ${opts.className || ''}`.trim() }, [
      el('h2', { class: 'group-title' }, headChildren),
      ...children
    ]);
  }

  function fieldRow(children, extraClass = '') {
    return el('div', { class: `field-row ${extraClass}`.trim() }, children);
  }

  function labelWrap(text, control) {
    return el('label', {}, [text, control]);
  }

  function selectBox(options, value) {
    const node = el('select', {});
    for (const [val, label] of options) {
      const opt = el('option', { value: val, text: label });
      if (val === value) opt.selected = true;
      node.append(opt);
    }
    return node;
  }

  function numberInput(value, min, max) {
    return el('input', { type: 'number', value: String(value), min: String(min), max: String(max) });
  }

  function textInput(value, placeholder) {
    return el('input', { type: 'text', value: String(value), placeholder: placeholder || '' });
  }

  /* ---------- 反馈、统一撤销栈与草稿 ---------- */
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), 2300);
  }

  function saveDraftSoon() {
    window.clearTimeout(state.draftTimer);
    state.draftTimer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, els.editor.value);
        if (els.draftInfo) els.draftInfo.textContent = '草稿已存本机';
      } catch (err) {
        if (els.draftInfo) {
          els.draftInfo.textContent = err && err.name === 'QuotaExceededError'
            ? '文本超出本机草稿容量上限（请及时导出）'
            : '本机草稿暂不可用';
        }
      }
    }, 280);
  }

  function capture() {
    return {
      value: els.editor.value,
      start: els.editor.selectionStart,
      end: els.editor.selectionEnd
    };
  }

  function flushTypingBurst() {
    window.clearTimeout(state.typingTimer);
    state.typingBurst = false;
    state.lastCommitted = capture();
  }

  function pushSnapshot(snapshot, clearFuture = true) {
    const snap = snapshot || capture();
    const prev = state.history[state.history.length - 1];
    if (prev && prev.value === snap.value && prev.start === snap.start && prev.end === snap.end) return;
    state.history.push(snap);
    state.historyChars += snap.value.length;
    while (state.history.length > MAX_HISTORY || (state.historyChars > MAX_HISTORY_CHARS && state.history.length > 5)) {
      const dropped = state.history.shift();
      state.historyChars -= dropped ? dropped.value.length : 0;
    }
    if (clearFuture) state.future = [];
  }

  function pushHistory() {
    flushTypingBurst();
    pushSnapshot(capture());
  }

  function restore(snapshot) {
    els.editor.value = snapshot.value;
    els.editor.selectionStart = Math.min(snapshot.start, snapshot.value.length);
    els.editor.selectionEnd = Math.min(snapshot.end, snapshot.value.length);
    state.typingBurst = false;
    state.lastCommitted = capture();
    refreshAll();
    saveDraftSoon();
  }

  function undo() {
    flushTypingBurst();
    if (state.history.length === 0) {
      toast('没有可撤销的操作');
      return;
    }
    if (state.diffOpen) closeDiffView();
    state.future.push(capture());
    const prev = state.history.pop();
    state.historyChars = Math.max(0, state.historyChars - prev.value.length);
    restore(prev);
    toast('已撤销上一步');
  }

  function redo() {
    flushTypingBurst();
    if (state.future.length === 0) {
      toast('没有可重做的操作');
      return;
    }
    if (state.diffOpen) closeDiffView();
    const next = state.future.pop();
    pushSnapshot(capture(), false);
    restore(next);
    toast('已重做');
  }

  /* ---------- 核心执行与 Diff 记录 ---------- */
  function applyTransform(fn, label) {
    const value = els.editor.value;
    const start = els.editor.selectionStart;
    const end = els.editor.selectionEnd;
    const useSelection = els.chkSelection.checked && end > start;

    let beforeLen, afterLen, nextFull;
    if (useSelection) {
      const mid = value.slice(start, end);
      const res = String(fn(mid));
      if (res === mid) {
        toast(`${label}：选区无变化`);
        return false;
      }
      beforeLen = mid.length;
      afterLen = res.length;
      nextFull = `${value.slice(0, start)}${res}${value.slice(end)}`;
      pushHistory();
      els.editor.value = nextFull;
      els.editor.selectionStart = start;
      els.editor.selectionEnd = start + res.length;
    } else {
      const res = String(fn(value));
      if (res === value) {
        toast(`${label}：文本无变化`);
        return false;
      }
      beforeLen = value.length;
      afterLen = res.length;
      nextFull = res;
      pushHistory();
      els.editor.value = nextFull;
      els.editor.selectionStart = 0;
      els.editor.selectionEnd = 0;
    }
    state.lastCommitted = capture();
    state.lastDiff = { label, before: value, after: nextFull };
    if (state.diffOpen) renderDiffView();
    refreshAll();
    saveDraftSoon();
    if (!state.diffOpen) els.editor.focus();
    const delta = afterLen - beforeLen;
    const deltaText = delta === 0 ? '字符数不变' : `字符 ${delta > 0 ? `+${delta}` : delta}`;
    toast(`${label} · ${deltaText}`);
    return true;
  }

  function insertAtCursor(str) {
    if (state.diffOpen) closeDiffView();
    const value = els.editor.value;
    const start = els.editor.selectionStart;
    const end = els.editor.selectionEnd;
    pushHistory();
    els.editor.value = `${value.slice(0, start)}${str}${value.slice(end)}`;
    const pos = start + str.length;
    els.editor.selectionStart = pos;
    els.editor.selectionEnd = pos;
    state.lastCommitted = capture();
    refreshAll();
    saveDraftSoon();
    els.editor.focus();
  }

  function jumpToRange(start, end) {
    if (state.diffOpen) closeDiffView();
    const len = els.editor.value.length;
    const s = Math.max(0, Math.min(start, len));
    const e = Math.max(s, Math.min(end, len));
    els.editor.focus();
    els.editor.setSelectionRange(s, e);
    // Approximate scroll to target line
    const linesBefore = els.editor.value.slice(0, s).split('\n').length - 1;
    const lh = parseFloat(window.getComputedStyle(els.editor).lineHeight) || 26;
    const targetTop = Math.max(0, linesBefore * lh - els.editor.clientHeight / 3);
    els.editor.scrollTop = targetTop;
    els.lineNumbers.scrollTop = els.editor.scrollTop;
    refreshStats();
  }

  /* ---------- Diff 对比视图 ---------- */
  function renderDiffView() {
    if (!state.lastDiff) return;
    const { label, before, after } = state.lastDiff;
    const diff = TE.diffText(before, after);
    els.diffView.textContent = '';

    const header = el('div', { class: 'diff-header' }, [
      el('div', { class: 'diff-summary' }, [
        el('strong', { text: `最近修改对比：${label}` }),
        el('span', { class: 'diff-pill add', text: `+${diff.stats.added} 行` }),
        el('span', { class: 'diff-pill del', text: `-${diff.stats.removed} 行` })
      ]),
      el('div', { class: 'btn-grid' }, [
        button('撤销本次修改', () => { closeDiffView(); undo(); }),
        button('返回编辑', closeDiffView, 'primary')
      ])
    ]);

    const body = el('div', { class: 'diff-body' });
    const frag = document.createDocumentFragment();
    const maxRenderRows = 1500;
    const rows = diff.rows.slice(0, maxRenderRows);
    for (const r of rows) {
      const sign = r.type === 'add' ? '+' : r.type === 'del' ? '-' : ' ';
      const content = el('span', {});
      if (r.parts && r.parts.length) {
        for (const p of r.parts) {
          if (p.type === 'del') content.append(el('span', { class: 'diff-del-mark', text: p.text }));
          else if (p.type === 'add') content.append(el('span', { class: 'diff-add-mark', text: p.text }));
          else content.append(document.createTextNode(p.text));
        }
      } else {
        content.textContent = r.text === '' ? '\u200b' : r.text;
      }
      frag.append(el('div', { class: `diff-row ${r.type}` }, [
        el('span', { class: 'diff-ln', text: r.oldLine === null ? '' : String(r.oldLine) }),
        el('span', { class: 'diff-ln', text: r.newLine === null ? '' : String(r.newLine) }),
        el('span', { class: 'diff-sign', text: sign }),
        content
      ]));
    }
    if (diff.rows.length > maxRenderRows) {
      frag.append(el('div', { class: 'diff-row eq' }, [
        el('span', { class: 'diff-ln', text: '' }),
        el('span', { class: 'diff-ln', text: '' }),
        el('span', { class: 'diff-sign', text: '…' }),
        el('span', { text: `仅展示前 ${maxRenderRows} 行对比（共 ${diff.rows.length} 行）` })
      ]));
    }
    body.append(frag);
    els.diffView.append(header, body);
  }

  function openDiffView() {
    if (!state.lastDiff) {
      toast('请先执行一次排版操作再查看对比');
      return;
    }
    state.diffOpen = true;
    renderDiffView();
    els.diffView.hidden = false;
    els.btnDiff.classList.add('is-active');
    els.btnDiff.setAttribute('aria-pressed', 'true');
  }

  function closeDiffView() {
    state.diffOpen = false;
    els.diffView.hidden = true;
    els.btnDiff.classList.remove('is-active');
    els.btnDiff.setAttribute('aria-pressed', 'false');
  }

  function toggleDiffView() {
    if (state.diffOpen) closeDiffView();
    else openDiffView();
  }

  /* ---------- 高性能缓存行号与详细统计 ---------- */
  function refreshLineNumbers() {
    const text = els.editor.value;
    const logicalLines = text.split('\n');
    if (logicalLines.length > LARGE_DOC_LINE_THRESHOLD || text.length > LARGE_DOC_CHAR_THRESHOLD) {
      const nums = new Array(logicalLines.length);
      for (let i = 0; i < logicalLines.length; i++) nums[i] = String(i + 1);
      els.lineNumbers.textContent = nums.join('\n');
      els.lineNumbers.scrollTop = els.editor.scrollTop;
      return;
    }

    const style = window.getComputedStyle(els.editor);
    const lineHeight = parseFloat(style.lineHeight) || 26;
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padRight = parseFloat(style.paddingRight) || 0;
    const contentWidth = Math.max(40, els.editor.clientWidth - padLeft - padRight);
    const cacheKey = `${Math.round(contentWidth)}|${state.prefs.font}|${state.prefs.size}`;
    if (state.wrapCacheKey !== cacheKey) {
      state.wrapCacheKey = cacheKey;
      state.wrapCache.clear();
    }

    const uncached = [];
    const uncachedSet = new Set();
    for (let i = 0; i < logicalLines.length; i++) {
      const line = logicalLines[i];
      if (line === '') continue;
      if (!state.wrapCache.has(line) && !uncachedSet.has(line)) {
        uncachedSet.add(line);
        uncached.push(line);
      }
    }

    if (uncached.length > 0) {
      els.wrapMirror.style.width = `${contentWidth}px`;
      els.wrapMirror.textContent = '';
      const fragment = document.createDocumentFragment();
      for (const line of uncached) {
        const row = document.createElement('div');
        row.className = 'wrap-row';
        row.textContent = line;
        fragment.append(row);
      }
      els.wrapMirror.append(fragment);
      const rows = els.wrapMirror.children;
      if (state.wrapCache.size + uncached.length > 8000) state.wrapCache.clear();
      for (let i = 0; i < rows.length; i++) {
        const height = rows[i].getBoundingClientRect().height;
        const visualRows = Math.max(1, Math.round(height / lineHeight));
        state.wrapCache.set(uncached[i], visualRows);
      }
      els.wrapMirror.textContent = '';
    }

    const nums = [];
    for (let i = 0; i < logicalLines.length; i++) {
      const line = logicalLines[i];
      const visualRows = line === '' ? 1 : (state.wrapCache.get(line) || 1);
      nums.push(String(i + 1));
      for (let j = 1; j < visualRows; j++) nums.push('');
    }
    els.lineNumbers.textContent = nums.join('\n');
    els.lineNumbers.scrollTop = els.editor.scrollTop;
  }

  function renderStatsDrawer(metrics) {
    if (!state.statsOpen) return;
    const m = metrics || TE.analyzeText(els.editor.value, state.kwStatsInput, '/');
    els.statsDrawer.textContent = '';
    const cells = [
      ['总字数（不含换行）', m.chars],
      ['纯字数（不含空白）', m.charsNoSpace],
      ['中文汉字', m.cjkChars],
      ['英文词数', m.latinWords],
      ['段落数', m.paragraphs],
      ['真实行数', m.lines],
      ['GBK 估算字节', m.gbkBytes],
      ['UTF-8 字节', m.utf8Bytes],
      ['预计阅读', `${m.readMinutes} 分钟`]
    ];
    const grid = el('div', { class: 'stats-grid' }, cells.map(([k, v]) =>
      el('div', { class: 'stat-cell' }, [el('span', { text: k }), el('strong', { text: String(v) })])
    ));
    const kwInput = textInput(state.kwStatsInput, '关键字频次统计，用 / 分隔，如：披露/排放/CBAM');
    const kwOut = el('div', { class: 'kw-counts' });
    const paintKw = () => {
      state.kwStatsInput = kwInput.value;
      kwOut.textContent = '';
      const cur = TE.stats(els.editor.value, kwInput.value, '/').keywords;
      for (const [k, v] of Object.entries(cur)) {
        kwOut.append(el('span', { class: 'kw-pill', text: `${k}: ${v} 次` }));
      }
    };
    kwInput.addEventListener('input', paintKw);
    paintKw();
    els.statsDrawer.append(grid, fieldRow([labelWrap('关键字计数', kwInput)]), kwOut);
  }

  function refreshStats() {
    const text = els.editor.value;
    const m = TE.analyzeText(text, state.kwStatsInput, '/');
    els.statInfo.textContent = `字数 ${m.chars} · 行 ${m.lines} · 段 ${m.paragraphs} · 全角 ${m.full} · 半角 ${m.half}`;
    const start = els.editor.selectionStart;
    const end = els.editor.selectionEnd;
    if (end > start) {
      const selText = text.slice(start, end);
      const lines = selText.split('\n').length;
      els.selInfo.textContent = `选区：${Array.from(selText).length} 字 / ${lines} 行`;
    } else {
      els.selInfo.textContent = '选区：无（整篇）';
    }
    if (state.statsOpen) renderStatsDrawer(m);
    if (state.findUpdater) state.findUpdater();
  }

  function updateLintBadge() {
    const issues = TE.lintText(els.editor.value);
    const total = issues.reduce((acc, it) => acc + it.count, 0);
    if (els.lintBadge) {
      els.lintBadge.textContent = total > 99 ? '99+' : String(total);
      els.lintBadge.hidden = total === 0;
    }
    if (state.lintRenderer && $('pane-lint').classList.contains('active')) {
      state.lintRenderer(issues);
    }
  }

  function scheduleLintBadge() {
    window.clearTimeout(state.lintTimer);
    state.lintTimer = window.setTimeout(updateLintBadge, 220);
  }

  function refreshAll() {
    refreshLineNumbers();
    refreshStats();
    els.btnUndo.disabled = state.history.length === 0;
    els.btnRedo.disabled = state.future.length === 0;
    els.btnDiff.disabled = !state.lastDiff;
    scheduleLintBadge();
  }

  /* ---------- 常用预设 ---------- */
  const PRESETS = [
    {
      name: '报告公文规范',
      label: '报告 / 公文规范',
      desc: '合并断行、保护序号/网址、中文标点、首行缩进两格',
      run: () => runPresetByName('报告公文规范')
    },
    {
      name: '公众号阅读版',
      label: '公众号阅读版',
      desc: '合并断行、中英加空格、智能全角标点、段间空一行',
      run: () => runPresetByName('公众号阅读版')
    },
    {
      name: 'PDF 断行修复',
      label: 'PDF 断行修复',
      desc: '合并句中硬换行与英文连字符、清页码噪点、保列表',
      run: () => runPresetByName('PDF 断行修复')
    },
    {
      name: '中英混排规范',
      label: '中英混排规范',
      desc: '清隐形字符、删中文间空格、中英文/数字间补一格',
      run: () => applyTransform(t => TE.panguSpacing(TE.removeCjkSpaces(TE.cleanInvisible(t))), '中英混排规范')
    }
  ];

  function savePrefs() {
    try { window.localStorage.setItem(PREF_KEY, JSON.stringify(state.prefs)); } catch {}
  }

  function syncPresetButtons() {
    document.querySelectorAll('.preset-btn[data-preset]').forEach(btn => {
      const active = btn.dataset.preset === state.prefs.activePreset;
      btn.classList.toggle('is-primary', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function runPresetByName(name) {
    const scheme = TE.BUILTIN_SCHEMES.find(s => s.name === name);
    if (!scheme) return;
    applyTransform(t => TE.runScheme(t, scheme, { indentCount: 2, indentUnit: 'full', lineBytes: 80 }), scheme.name);
  }

  function runActivePreset() {
    const preset = PRESETS.find(p => p.name === state.prefs.activePreset) || PRESETS[0];
    preset.run();
  }

  /* ---------- 面板 1：快捷 ---------- */
  function renderQuickPane() {
    const pane = $('pane-quick');

    const presetGrid = el('div', { class: 'preset-grid' }, PRESETS.map(preset => {
      const isActive = preset.name === state.prefs.activePreset;
      return el('button', {
        class: `preset-btn${isActive ? ' is-primary' : ''}`,
        type: 'button',
        'data-preset': preset.name,
        'aria-pressed': isActive ? 'true' : 'false',
        onclick: () => {
          state.prefs.activePreset = preset.name;
          savePrefs();
          syncPresetButtons();
          preset.run();
        }
      }, [
        el('strong', { text: preset.label }),
        el('span', { text: preset.desc })
      ]);
    }));

    const trimKind = selectBox([['all', '全部'], ['half', '半角'], ['full', '全角'], ['tab', 'Tab']], 'all');
    const indentUnit = selectBox([['full', '全角空格'], ['half', '半角空格'], ['tab', 'Tab']], 'full');
    const indentCount = numberInput(2, 0, 20);
    const reflowWidth = numberInput(60, 2, 400);
    const delCount = numberInput(1, 0, 10000);
    const delFrom = selectBox([['start', '行首'], ['end', '行尾']], 'start');

    const spaceGroup = group('空格与隐形字符', [
      el('div', { class: 'btn-grid' }, [
        button('仅删中文空格', () => applyTransform(TE.removeCjkSpaces, '仅删中文空格'), 'primary'),
        button('中英加空格', () => applyTransform(TE.panguSpacing, '中英加空格')),
        button('清理隐形字符', () => applyTransform(TE.cleanInvisible, '清理隐形字符')),
        button('去除所有空格', () => applyTransform(t => TE.removeSpaces(t, 'all'), '去除所有空格')),
        button('去除半角', () => applyTransform(t => TE.removeSpaces(t, 'half'), '去除半角空格')),
        button('去除全角', () => applyTransform(t => TE.removeSpaces(t, 'full'), '去除全角空格')),
        button('去除 Tab', () => applyTransform(t => TE.removeSpaces(t, 'tab'), '去除 Tab'))
      ]),
      fieldRow([
        labelWrap('类型', trimKind),
        button('去段首', () => applyTransform(t => TE.trimParagraphs(t, 'start', trimKind.value), '去段首空格')),
        button('去段尾', () => applyTransform(t => TE.trimParagraphs(t, 'end', trimKind.value), '去段尾空格')),
        button('去两端', () => applyTransform(t => TE.trimParagraphs(t, 'both', trimKind.value), '去两端空格'))
      ]),
      fieldRow([
        labelWrap('缩进', indentUnit),
        labelWrap('数量', indentCount),
        button('段首缩进', () => applyTransform(t => TE.indentParagraphs(t, indentUnit.value, indentCount.value), '段首缩进'))
      ])
    ]);

    const paraGroup = group('段落、空行与编号', [
      el('div', { class: 'btn-grid' }, [
        button('PDF 合并断行', () => applyTransform(TE.fixPdfLineBreaks, 'PDF 合并断行')),
        button('有序列表重编号', () => applyTransform(TE.renumberLists, '有序列表重编号')),
        button('合并段落', () => applyTransform(TE.mergeParagraphs, '合并段落')),
        button('合并行', () => applyTransform(TE.mergeLines, '合并行')),
        button('去除空行', () => applyTransform(TE.removeBlankLines, '去除空行')),
        button('合并空行', () => applyTransform(TE.mergeBlankLines, '合并空行')),
        button('单一空行', () => applyTransform(TE.singleBlankLine, '单一空行')),
        button('段间加空行', () => applyTransform(TE.addBlankBetween, '段间加空行'))
      ]),
      fieldRow([
        labelWrap('每行字节', reflowWidth),
        button('重新分行', () => applyTransform(t => TE.reflow(t, reflowWidth.value), '重新分行'))
      ]),
      fieldRow([
        labelWrap('删除行数', delCount),
        labelWrap('从', delFrom),
        button('删除行', () => applyTransform(t => TE.deleteLines(t, delCount.value, delFrom.value), '删除行'))
      ]),
      el('p', { class: 'hint', text: '「PDF 合并断行」会自动缝合英文连字符断词并剔除常见页码行；「仅删中文空格」保留英文单词间距。' })
    ]);

    const chkPasteClean = el('input', { type: 'checkbox', checked: state.prefs.pasteClean });
    chkPasteClean.id = 'chkPasteClean';
    chkPasteClean.addEventListener('change', () => {
      state.prefs.pasteClean = chkPasteClean.checked;
      savePrefs();
    });
    const exportExt = selectBox([['txt', '.txt'], ['md', '.md'], ['html', '.html']], state.prefs.exportExt);
    exportExt.id = 'exportExtSelect';
    exportExt.addEventListener('change', () => { state.prefs.exportExt = exportExt.value; savePrefs(); });
    const exportEol = selectBox([['lf', 'LF (\n)'], ['crlf', 'CRLF (\r\n)']], state.prefs.exportEol);
    exportEol.id = 'exportEolSelect';
    exportEol.addEventListener('change', () => { state.prefs.exportEol = exportEol.value; savePrefs(); });

    const prefGroup = group('粘贴与导出偏好', [
      fieldRow([el('label', { class: 'switch' }, [chkPasteClean, '粘贴时自动清理零宽字符与 NBSP'])]),
      fieldRow([
        labelWrap('导出格式', exportExt),
        labelWrap('换行符', exportEol)
      ])
    ]);

    pane.append(
      group('一键场景预设', [presetGrid], { className: 'preset-group', note: '点即生效，可对比可撤销' }),
      spaceGroup,
      paraGroup,
      prefGroup
    );
  }

  /* ---------- 面板 2：中文排版体检（Lint） ---------- */
  function renderLintPane() {
    const pane = $('pane-lint');
    const summaryText = el('span', { class: 'group-title-note', text: '' });
    const listWrap = el('div', { class: 'lint-list' });

    function paintLint(prefetched) {
      const issues = prefetched || TE.lintText(els.editor.value);
      const total = issues.reduce((acc, it) => acc + it.count, 0);
      const fixableSteps = issues.map(i => i.fixStep).filter(Boolean);
      summaryText.textContent = total === 0 ? '未发现明显排版问题' : `共发现 ${issues.length} 类、${total} 处问题`;
      listWrap.textContent = '';
      if (issues.length === 0) {
        listWrap.append(el('div', { class: 'lint-empty', text: '当前文本排版规范，未检出常见问题。' }));
        return;
      }
      for (const issue of issues) {
        const head = el('div', { class: 'lint-card-head' }, [
          el('div', {}, [
            el('strong', { text: issue.label }),
            el('span', { class: 'lint-count', text: `${issue.count} 处` })
          ]),
          issue.fixStep
            ? button('修复', () => {
                applyTransform(t => TE.runStep(t, { id: issue.fixStep }, {}), `体检修复：${issue.label}`);
                paintLint();
              })
            : el('span', { class: 'group-title-note', text: '需人工核对' })
        ]);
        const samples = el('div', { class: 'lint-samples' }, issue.samples.map(s =>
          el('button', {
            class: 'lint-sample-btn',
            type: 'button',
            title: `定位到第 ${s.line} 行第 ${s.col} 列`,
            text: `L${s.line}: ${s.snippet.trim() || '(空白)'}`,
            onclick: () => jumpToRange(s.start, s.end)
          })
        ));
        listWrap.append(el('div', { class: `lint-card sev-${issue.severity}` }, [head, samples]));
      }
      btnFixAll.disabled = fixableSteps.length === 0;
    }

    const btnScan = button('重新体检', () => { paintLint(); toast('排版体检已完成'); });
    const btnFixAll = button('一键修复全部可自动项', () => {
      const issues = TE.lintText(els.editor.value);
      const steps = issues.map(i => i.fixStep).filter(Boolean).map(id => ({ id }));
      if (!steps.length) {
        toast('当前没有可自动修复的问题');
        return;
      }
      applyTransform(t => TE.runScheme(t, { name: '体检一键修复', steps }, {}), '体检一键修复');
      paintLint();
    }, 'primary');

    state.lintRenderer = paintLint;

    pane.append(
      group('中文排版体检', [
        el('div', { class: 'lint-summary' }, [
          summaryText,
          el('div', { class: 'btn-grid' }, [btnScan, btnFixAll])
        ]),
        listWrap,
        el('p', { class: 'hint', text: '点击任意定位标签可直接高亮跳转至编辑区对应位置；修复后可点顶部「对比」查看逐处改动。' })
      ])
    );
  }

  /* ---------- 面板 3：标点 ---------- */
  function renderPunctPane() {
    const pane = $('pane-punct');
    const quoteStyle = selectBox(Object.keys(TE.QUOTE_PAIRS).map(k => [k, k]), Object.keys(TE.QUOTE_PAIRS)[0]);
    const numInput = numberInput(123, 0, 999999999999999);
    const chkNumUpper = el('input', { type: 'checkbox' });

    const punctGroup = group('标点与引号（上下文智能保护）', [
      el('div', { class: 'btn-grid' }, [
        button('五类标点 半→全', () => applyTransform(t => TE.convertFive(t, 'half2full'), '智能标点半转全'), 'primary'),
        button('五类标点 全→半', () => applyTransform(t => TE.convertFive(t, 'full2half'), '标点全转半')),
        button('省略号/破折号规范', () => applyTransform(TE.normalizePunctuation, '标点规范化')),
        button('句号 半→全', () => applyTransform(t => TE.convertChars(t, 'half2full', ['.', '。']), '句号半转全')),
        button('句号 全→半', () => applyTransform(t => TE.convertChars(t, 'full2half', ['.', '。']), '句号全转半')),
        button('括号 半→全', () => applyTransform(t => TE.convertChars(t, 'half2full', ['(', ')', '[', ']', '{', '}', '<', '>']), '括号半转全')),
        button('括号 全→半', () => applyTransform(t => TE.convertChars(t, 'full2half', ['（', '）', '［', '］', '｛', '｝', '＜', '＞']), '括号全转半'))
      ]),
      fieldRow([
        button('引号 半→全', () => applyTransform(t => TE.convertQuotes(t, 'half2full'), '引号半转全')),
        button('引号 全→半', () => applyTransform(t => TE.convertQuotes(t, 'full2half'), '引号全转半')),
        button('反转引号', () => applyTransform(TE.reverseQuotes, '反转引号')),
        button('<<>>→《》', () => applyTransform(t => TE.mapQuoteStyle(t, TE.QUOTE_PAIRS['<>→《》']), '书名号转换'))
      ]),
      fieldRow([
        labelWrap('样式', quoteStyle),
        button('按样式单向转换', () => applyTransform(t => TE.mapQuoteStyle(t, TE.QUOTE_PAIRS[quoteStyle.value]), `样式 ${quoteStyle.value}`))
      ]),
      el('p', { class: 'hint', text: '智能标点涵盖逗号、分号、冒号、感叹号、问号与句号，自动保护网址、邮箱、小数、版本号、千分位、时间、有序列表（1. ）与代码块；引号支持跨行配对并跳过英文撇号。' })
    ]);

    const widthGroup = group('全半角与大小写', [
      el('div', { class: 'btn-grid' }, [
        button('全角→半角', () => applyTransform(TE.fullwidthToHalfwidth, '全角转半角')),
        button('半角→全角', () => applyTransform(TE.halfwidthToFullwidth, '半角转全角')),
        button('全角字母数字→半角', () => applyTransform(t => TE.convertAlnum(t, 'full2half-alnum'), '全角字母数字转半角')),
        button('字母大写', () => applyTransform(t => TE.convertAlnum(t, 'upper'), '字母大写')),
        button('字母小写', () => applyTransform(t => TE.convertAlnum(t, 'lower'), '字母小写')),
        button('首字母大写', () => applyTransform(t => TE.convertAlnum(t, 'title'), '首字母大写'))
      ])
    ]);

    const numGroup = group('数字转中文', [
      fieldRow([
        labelWrap('整数', numInput),
        el('label', { class: 'switch' }, [chkNumUpper, '金融大写']),
        button('转为中文并插入', () => {
          const raw = String(numInput.value || '').trim();
          if (!/^\d+$/.test(raw)) {
            toast('请输入非负整数');
            return;
          }
          insertAtCursor(TE.numberToChinese(raw, { upper: chkNumUpper.checked }));
          toast('已插入中文数字');
        })
      ]),
      el('p', { class: 'hint', text: '示例：10010 → 一万零一十，100000 → 十万，勾选金融大写 → 壹拾萬。' })
    ]);

    pane.append(punctGroup, widthGroup, numGroup);
  }

  /* ---------- 面板 4：替换与清理 ---------- */
  const REGEX_PRESETS = [
    ['', '常用正则预设…'],
    ['[ \t\u3000]+$|', '删除每行行尾空白'],
    ['\n{3,}|\n\n', '压缩连续空行为单空行'],
    ['\[\d+(?:[-,，]\d+)*\]|', '删除引用角标（如 [1] [2-3]）'],
    ['（[^）]*）|', '删除中文括号及内容'],
    ['\b\d{2}:\d{2}(?::\d{2})?\b|', '删除时间戳（HH:MM:SS）'],
    ['^\s*\d+\.\s*|', '删除行首数字编号']
  ];

  function renderReplacePane() {
    const pane = $('pane-replace');

    const findInput = textInput('', '输入要查找的内容');
    const replInput = textInput('', '替换为（留空则删除）');
    const chkCase = el('input', { type: 'checkbox' });
    const chkRegex = el('input', { type: 'checkbox' });
    const chkEscape = el('input', { type: 'checkbox' });
    const matchBadge = el('span', { class: 'match-badge', text: '' });
    const regexPreset = selectBox(REGEX_PRESETS, '');

    function getFindOpts() {
      return { matchCase: chkCase.checked, regex: chkRegex.checked, escapeSeq: !chkRegex.checked && chkEscape.checked };
    }

    function getFindScope() {
      const full = els.editor.value;
      const s = els.editor.selectionStart;
      const e = els.editor.selectionEnd;
      if (els.chkSelection.checked && e > s) return { text: full.slice(s, e), offset: s, scoped: true };
      return { text: full, offset: 0, scoped: false };
    }

    function updateMatchPreview() {
      const needle = findInput.value;
      if (!needle) { matchBadge.textContent = ''; return; }
      const scope = getFindScope();
      try {
        const hits = TE.findMatches(scope.text, needle, getFindOpts());
        const prefix = scope.scoped ? '选区匹配' : '匹配';
        matchBadge.textContent = `${prefix} ${hits.length}${hits.length >= 5000 ? '+' : ''} 处`;
      } catch {
        matchBadge.textContent = '正则语法有误';
      }
    }
    state.findUpdater = updateMatchPreview;

    function navigateMatch(dir) {
      const needle = findInput.value;
      if (!needle) { toast('请先填写查找内容'); return; }
      let hits;
      try { hits = TE.findMatches(els.editor.value, needle, getFindOpts()); }
      catch (err) { toast(`正则错误：${err.message}`); return; }
      if (!hits.length) { toast('未找到匹配内容'); return; }
      const curStart = els.editor.selectionStart;
      const curEnd = els.editor.selectionEnd;
      let chosen;
      if (dir > 0) {
        chosen = hits.find(h => h.start >= curEnd) || hits[0];
      } else {
        for (let i = hits.length - 1; i >= 0; i--) {
          if (hits[i].start < curStart) { chosen = hits[i]; break; }
        }
        if (!chosen) chosen = hits[hits.length - 1];
      }
      jumpToRange(chosen.start, chosen.end);
      const idx = hits.indexOf(chosen) + 1;
      toast(`第 ${idx} / ${hits.length} 处匹配`);
    }

    function replaceCurrentMatch() {
      const needle = findInput.value;
      if (!needle) { toast('请先填写查找内容'); return; }
      const opts = getFindOpts();
      let hits;
      try { hits = TE.findMatches(els.editor.value, needle, opts); }
      catch (err) { toast(`正则错误：${err.message}`); return; }
      if (!hits.length) { toast('未找到匹配内容'); return; }
      const s = els.editor.selectionStart, e = els.editor.selectionEnd;
      let target = hits.find(h => h.start === s && h.end === e);
      if (!target) {
        target = hits.find(h => h.start >= s) || hits[0];
        jumpToRange(target.start, target.end);
        return;
      }
      const single = TE.findReplace(target.match, needle, replInput.value, opts).text;
      const full = els.editor.value;
      pushHistory();
      const nextVal = `${full.slice(0, target.start)}${single}${full.slice(target.end)}`;
      els.editor.value = nextVal;
      els.editor.setSelectionRange(target.start, target.start + single.length);
      state.lastCommitted = capture();
      state.lastDiff = { label: '替换当前匹配', before: full, after: nextVal };
      refreshAll();
      saveDraftSoon();
      toast('已替换当前匹配');
    }

    regexPreset.addEventListener('change', () => {
      const val = regexPreset.value;
      if (!val) return;
      const pipe = val.indexOf('|');
      findInput.value = val.slice(0, pipe);
      replInput.value = val.slice(pipe + 1);
      chkRegex.checked = true;
      regexPreset.value = '';
      updateMatchPreview();
    });

    findInput.addEventListener('input', updateMatchPreview);
    chkCase.addEventListener('change', updateMatchPreview);
    chkRegex.addEventListener('change', updateMatchPreview);
    chkEscape.addEventListener('change', updateMatchPreview);

    const findGroup = group('查找与替换', [
      fieldRow([labelWrap('查找', findInput)], 'stack'),
      fieldRow([labelWrap('替换', replInput)], 'stack'),
      fieldRow([
        el('label', { class: 'switch' }, [chkCase, '区分大小写']),
        el('label', { class: 'switch' }, [chkRegex, '正则']),
        el('label', { class: 'switch', title: '普通模式下支持 \n 与 \t 转义' }, [chkEscape, '转义 \n\t']),
        matchBadge
      ]),
      fieldRow([regexPreset]),
      el('div', { class: 'btn-grid', style: 'margin-top:8px' }, [
        button('上一个', () => navigateMatch(-1)),
        button('下一个', () => navigateMatch(1)),
        button('替换当前', replaceCurrentMatch),
        button('全部替换', () => {
          if (!findInput.value) { toast('请先填写查找内容'); return; }
          const scope = getFindScope();
          const opts = getFindOpts();
          try {
            const scopeCheck = TE.findReplace(scope.text, findInput.value, replInput.value, opts);
            if (scopeCheck.count === 0) {
              toast(scope.scoped ? '选区内未找到匹配内容' : '未找到匹配内容');
              return;
            }
            applyTransform(t => TE.findReplace(t, findInput.value, replInput.value, opts).text, `替换 ${scopeCheck.count} 处`);
            updateMatchPreview();
          } catch (err) {
            toast(`正则错误：${err.message}`);
          }
        }, 'primary'),
        button('清空条件', () => {
          findInput.value = '';
          replInput.value = '';
          matchBadge.textContent = '';
        })
      ])
    ]);

    const kwFind = textInput('', '如：甲/乙/丙（支持同步互换 A/B → B/A）');
    const kwRepl = textInput('', '如：A//C（留空槽位即删除对应项）');
    const kwDelim = textInput('/', '/');
    kwDelim.style.maxWidth = '54px';
    kwDelim.style.flex = '0 0 54px';
    const kwCase = el('input', { type: 'checkbox' });

    const batchGroup = group('多关键字批量替换（同步防串扰）', [
      fieldRow([labelWrap('查找', kwFind)]),
      fieldRow([labelWrap('替换', kwRepl)]),
      fieldRow([
        labelWrap('分隔符', kwDelim),
        el('label', { class: 'switch' }, [kwCase, '区分大小写']),
        button('执行批量替换', () => {
          if (!kwFind.value) { toast('请先填写查找关键字'); return; }
          applyTransform(t => TE.multiReplace(t, kwFind.value, kwRepl.value, {
            delim: kwDelim.value || '/',
            matchCase: kwCase.checked
          }), '多关键字替换');
        })
      ])
    ]);

    const startTag = textInput('<SPAN', '起始标记');
    const endTag = textInput('</SPAN>', '结束标记');

    const htmlGroup = group('HTML / Markdown 与行处理', [
      el('div', { class: 'btn-grid' }, [
        button('HTML→纯文本', () => applyTransform(TE.htmlToText, 'HTML 转纯文本')),
        button('纯文本→HTML', () => applyTransform(t => TE.textToHtml(t), '纯文本转 HTML')),
        button('Markdown→纯文本', () => applyTransform(TE.markdownToText, 'Markdown 去格式')),
        button('删除重复行', () => applyTransform(t => TE.dedupeLines(t, true), '删除重复行')),
        button('按行升序', () => applyTransform(t => TE.sortLines(t, 'asc'), '按行升序')),
        button('按行降序', () => applyTransform(t => TE.sortLines(t, 'desc'), '按行降序'))
      ]),
      fieldRow([
        labelWrap('起始', startTag),
        labelWrap('结束', endTag),
        button('删除标签块', () => applyTransform(t => TE.boundaryReplace(t, startTag.value, endTag.value, ''), '删除标签块'))
      ])
    ]);

    const chkPhone = el('input', { type: 'checkbox', checked: true });
    const chkEmail = el('input', { type: 'checkbox', checked: true });
    const chkId = el('input', { type: 'checkbox', checked: true });
    const chkBank = el('input', { type: 'checkbox', checked: true });
    const maskGroup = group('本地隐私脱敏', [
      fieldRow([
        el('label', { class: 'switch' }, [chkPhone, '手机号']),
        el('label', { class: 'switch' }, [chkEmail, '邮箱']),
        el('label', { class: 'switch' }, [chkId, '身份证']),
        el('label', { class: 'switch' }, [chkBank, '银行卡'])
      ]),
      el('div', { class: 'btn-grid', style: 'margin-top:8px' }, [
        button('执行脱敏', () => {
          const opts = { phone: chkPhone.checked, email: chkEmail.checked, idCard: chkId.checked, bankCard: chkBank.checked };
          if (!opts.phone && !opts.email && !opts.idCard && !opts.bankCard) {
            toast('请至少勾选一种脱敏类型');
            return;
          }
          applyTransform(t => TE.maskSensitive(t, opts), '隐私脱敏');
        })
      ])
    ], { note: '纯本地处理' });

    const extractOut = el('textarea', { class: 'extract-output', readonly: true, hidden: true, 'aria-label': '提取结果' });
    const btnCopyExtract = button('复制提取结果', () => {
      if (!extractOut.value) return;
      copyString(extractOut.value, '已复制提取结果');
    });
    btnCopyExtract.hidden = true;
    function runExtract(kind, label) {
      const items = TE.extractInfo(els.editor.value, kind);
      if (!items.length) {
        extractOut.hidden = true;
        btnCopyExtract.hidden = true;
        toast(`未提取到${label}`);
        return;
      }
      extractOut.value = items.join('\n');
      extractOut.hidden = false;
      btnCopyExtract.hidden = false;
      toast(`提取到 ${items.length} 条${label}`);
    }
    const extractGroup = group('文本信息提取', [
      el('div', { class: 'btn-grid' }, [
        button('提取网址', () => runExtract('urls', '网址')),
        button('提取邮箱', () => runExtract('emails', '邮箱')),
        button('提取标题大纲', () => runExtract('headings', '标题')),
        button('提取数字', () => runExtract('numbers', '数字')),
        btnCopyExtract
      ]),
      extractOut
    ]);

    const insertStr = textInput('• ', '前缀或后缀');
    const insertGroup = group('批量插入', [
      fieldRow([
        labelWrap('内容', insertStr),
        button('段首插入', () => applyTransform(t => TE.insertAtParagraphs(t, insertStr.value, 'start'), '段首插入')),
        button('段尾插入', () => applyTransform(t => TE.insertAtParagraphs(t, insertStr.value, 'end'), '段尾插入'))
      ]),
      el('div', { class: 'btn-grid', style: 'margin-top:8px' }, [
        button('插入当前时间', () => insertAtCursor(TE.fmtDate(new Date())))
      ])
    ]);

    pane.append(findGroup, batchGroup, htmlGroup, maskGroup, extractGroup, insertGroup);
  }

  /* ---------- 面板 5：繁简与符号 ---------- */
  const CHINESE_UPPER = {
    '〇': '零', '一': '壹', '二': '贰', '三': '叁', '四': '肆', '五': '伍', '六': '陆', '七': '柒',
    '八': '捌', '九': '玖', '十': '拾', '百': '佰', '千': '仟', '万': '萬', '亿': '億', '零': '零'
  };
  function chineseUpper(text) {
    let out = '';
    for (const ch of text) out += CHINESE_UPPER[ch] || ch;
    return out;
  }
  function toCircled(text) {
    const circled = ['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];
    return text.replace(/\d+/g, match => {
      const num = Number(match);
      return num >= 0 && num <= 20 ? circled[num] : match;
    });
  }

  function renderSymbolsPane() {
    const pane = $('pane-symbols');
    const meta = (window.TE_DICT && window.TE_DICT.meta) || {};
    const dictNote = meta.s2tPhrases
      ? `内置词组级 OpenCC 词库（繁→简 ${meta.t2sChars} 字，简→繁 ${meta.s2tChars} 字 + ${meta.s2tPhrases} 组常用消歧词 + 港台变体与用词），纯离线运行。`
      : '内置 OpenCC 词库，完全离线运行。';

    const t2sGroup = group('繁简与港台变体转换（词组级）', [
      el('div', { class: 'btn-grid' }, [
        button('繁体 → 简体', () => applyTransform(TE.t2s, '繁体转简体'), 'primary'),
        button('简体 → 繁体', () => applyTransform(TE.s2t, '简体转繁体')),
        button('简体 → 台湾正体', () => applyTransform(t => TE.convertChinese(t, 's2tw'), '简体转台湾正体')),
        button('简体 → 台湾用词', () => applyTransform(t => TE.convertChinese(t, 's2twp'), '简体转台湾用词')),
        button('简体 → 香港繁体', () => applyTransform(t => TE.convertChinese(t, 's2hk'), '简体转香港繁体')),
        button('台湾 → 大陆简体', () => applyTransform(t => TE.convertChinese(t, 'tw2sp'), '台湾转大陆简体'))
      ]),
      el('p', { class: 'hint', text: dictNote })
    ]);

    const convertGroup = group('常用数字转换', [
      el('div', { class: 'btn-grid' }, [
        button('中文数字→大写', () => applyTransform(chineseUpper, '中文数字转大写')),
        button('1–20 → 圈号', () => applyTransform(toCircled, '数字转圈号'))
      ])
    ]);

    const grid = el('div', { class: 'symbol-grid' });
    const chips = el('div', { class: 'chips' });
    function paintSymbols() {
      grid.textContent = '';
      for (const ch of Array.from(TE.SPECIAL_TABLES[state.symbolCategory] || '')) {
        grid.append(el('button', {
          class: 'symbol-btn', type: 'button', text: ch, title: `插入 ${ch}`,
          onclick: () => insertAtCursor(ch)
        }));
      }
      for (const chip of chips.children) chip.classList.toggle('active', chip.dataset.category === state.symbolCategory);
    }
    for (const category of Object.keys(TE.SPECIAL_TABLES)) {
      chips.append(el('button', {
        class: 'chip', type: 'button', text: category, 'data-category': category,
        onclick: () => { state.symbolCategory = category; paintSymbols(); }
      }));
    }
    paintSymbols();

    pane.append(
      t2sGroup,
      convertGroup,
      group('常用符号插入', [chips, grid, el('p', { class: 'hint', text: '点击任意符号即可插入到当前光标位置。' })])
    );
  }

  /* ---------- 面板 6：方案（可视化编排 + 表达式 + Plan.ini 导入） ---------- */
  function getPlanConfig() {
    return {
      indentCount: Number($('planIndentCount').value) || 2,
      indentUnit: $('planIndentUnit').value,
      lineBytes: Number($('planLineWidth').value) || 60
    };
  }

  function parsePlan(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      const arr = JSON.parse(trimmed);
      if (!Array.isArray(arr)) throw new Error('JSON 方案必须是步骤数组');
      return arr.map(st => {
        if (!st || !TE.STEP_BY_ID[st.id]) throw new Error(`未识别的步骤：${st && st.id}`);
        return { id: st.id, enabled: st.enabled !== false, params: st.params || {} };
      });
    }
    const steps = [];
    const tokens = trimmed.split(/[\n,]+/).map(t => t.trim()).filter(Boolean);
    for (const token of tokens) {
      const colon = token.indexOf(':');
      const id = (colon === -1 ? token : token.slice(0, colon)).trim();
      if (!TE.STEP_BY_ID[id]) throw new Error(`未识别的步骤：${id}`);
      const params = {};
      if (colon !== -1) {
        const rawParams = token.slice(colon + 1).trim();
        for (const pair of rawParams.split('&')) {
          if (!pair) continue;
          const eq = pair.indexOf('=');
          if (eq === -1) {
            // Legacy shorthand like punct5:half2full
            const def = TE.STEP_BY_ID[id];
            if (def.params.length === 1) params[def.params[0]] = pair.trim();
            continue;
          }
          const key = pair.slice(0, eq).trim();
          let raw = pair.slice(eq + 1).trim();
          try { raw = decodeURIComponent(raw); } catch {}
          if (!key) continue;
          params[key] = (/^\d+$/.test(raw) && !['find', 'repl', 'delim'].includes(key)) ? Number(raw) : raw;
        }
      }
      steps.push({ id, enabled: true, params });
    }
    return steps;
  }

  function serializePlan(steps) {
    return steps.map(st => {
      const entries = Object.entries(st.params || {}).filter(([, v]) => v !== '' && v !== undefined && v !== null);
      if (!entries.length) return st.id;
      const qs = entries.map(([k, v]) => {
        const s = String(v);
        const needsEnc = /[,:&=\n]/.test(s);
        return `${k}=${needsEnc ? encodeURIComponent(s) : s}`;
      }).join('&');
      return `${st.id}:${qs}`;
    }).join(', ');
  }

  function stepLabel(id) {
    return TE.STEP_BY_ID[id] ? TE.STEP_BY_ID[id].label : id;
  }

  function loadSavedSchemes() {
    try {
      const raw = JSON.parse(window.localStorage.getItem(SAVED_SCHEMES_KEY) || '[]');
      if (Array.isArray(raw)) return raw;
    } catch {}
    return [];
  }
  function persistSavedSchemes() {
    try { window.localStorage.setItem(SAVED_SCHEMES_KEY, JSON.stringify(state.savedSchemes)); } catch {}
  }

  function renderPlanPane() {
    const pane = $('pane-plan');
    state.savedSchemes = loadSavedSchemes();

    const planIndentCount = numberInput(2, 0, 20); planIndentCount.id = 'planIndentCount';
    const planIndentUnit = selectBox([['full', '全角空格'], ['half', '半角空格'], ['tab', 'Tab']], 'full'); planIndentUnit.id = 'planIndentUnit';
    const planLineWidth = numberInput(60, 2, 400); planLineWidth.id = 'planLineWidth';

    const schemeItems = TE.BUILTIN_SCHEMES.map(scheme =>
      el('div', { class: 'scheme-item' }, [
        el('div', {}, [
          el('strong', { text: scheme.name }),
          el('small', { text: scheme.steps.map(s => stepLabel(s.id)).join(' → ') })
        ]),
        button('执行', () => applyTransform(t => TE.runScheme(t, scheme, getPlanConfig()), `方案：${scheme.name}`))
      ])
    );

    const savedPlan = (() => {
      try { return window.localStorage.getItem(PLAN_KEY) || DEFAULT_PLAN; } catch { return DEFAULT_PLAN; }
    })();
    try { state.planSteps = parsePlan(savedPlan); } catch { state.planSteps = parsePlan(DEFAULT_PLAN); }

    const customPlan = el('textarea', { spellcheck: 'false', 'aria-label': '自定义排版方案步骤' });
    customPlan.id = 'customPlan';
    customPlan.value = savedPlan;

    const builderWrap = el('div', { class: 'step-builder' });
    const savedWrap = el('div', { class: 'saved-schemes-list' });

    function syncTextareaFromSteps() {
      customPlan.value = serializePlan(state.planSteps);
    }

    function buildParamControl(step, paramName) {
      const cur = step.params[paramName];
      if (paramName === 'dir') {
        const sel = selectBox([['half2full', '半→全'], ['full2half', '全→半'], ['asc', '升序'], ['desc', '降序']].filter(([v]) => step.id === 'sortLines' ? (v === 'asc' || v === 'desc') : (v === 'half2full' || v === 'full2half')), cur || (step.id === 'sortLines' ? 'asc' : 'half2full'));
        sel.addEventListener('change', () => { step.params.dir = sel.value; syncTextareaFromSteps(); });
        return labelWrap('方向', sel);
      }
      if (paramName === 'unit') {
        const sel = selectBox([['full', '全角'], ['half', '半角'], ['tab', 'Tab']], cur || 'full');
        sel.addEventListener('change', () => { step.params.unit = sel.value; syncTextareaFromSteps(); });
        return labelWrap('单位', sel);
      }
      if (paramName === 'count' || paramName === 'width' || paramName === 'n') {
        const defVal = paramName === 'width' ? 60 : (paramName === 'count' ? 2 : 1);
        const inp = numberInput(cur !== undefined ? cur : defVal, 0, 10000);
        inp.addEventListener('input', () => { step.params[paramName] = Number(inp.value) || 0; syncTextareaFromSteps(); });
        return labelWrap(paramName === 'width' ? '字节' : (paramName === 'count' ? '数量' : '行数'), inp);
      }
      if (paramName === 'kind') {
        const sel = selectBox([['all', '全部'], ['half', '半角'], ['full', '全角'], ['tab', 'Tab']], cur || 'all');
        sel.addEventListener('change', () => { step.params.kind = sel.value; syncTextareaFromSteps(); });
        return labelWrap('类型', sel);
      }
      if (paramName === 'from') {
        const sel = selectBox([['start', '行首'], ['end', '行尾']], cur || 'start');
        sel.addEventListener('change', () => { step.params.from = sel.value; syncTextareaFromSteps(); });
        return labelWrap('位置', sel);
      }
      if (paramName === 'which') {
        const sel = selectBox([['both', '全部'], ['double', '双引号'], ['single', '单引号']], cur || 'both');
        sel.addEventListener('change', () => { step.params.which = sel.value; syncTextareaFromSteps(); });
        return labelWrap('引号', sel);
      }
      if (paramName === 'style') {
        const keys = Object.keys(TE.QUOTE_PAIRS);
        const sel = selectBox(keys.map(k => [k, k]), cur || keys[0]);
        sel.addEventListener('change', () => { step.params.style = sel.value; syncTextareaFromSteps(); });
        return labelWrap('样式', sel);
      }
      const inp = textInput(cur !== undefined ? cur : (paramName === 'delim' ? '/' : ''), paramName);
      inp.addEventListener('input', () => { step.params[paramName] = inp.value; syncTextareaFromSteps(); });
      return labelWrap(paramName, inp);
    }

    function renderBuilder() {
      builderWrap.textContent = '';
      state.planSteps.forEach((step, idx) => {
        const def = TE.STEP_BY_ID[step.id];
        const chk = el('input', { type: 'checkbox', checked: step.enabled !== false, title: '启用或跳过该步骤' });
        chk.addEventListener('change', () => {
          step.enabled = chk.checked;
          card.classList.toggle('is-disabled', !chk.checked);
        });
        const btnUp = el('button', { class: 'icon-btn', type: 'button', text: '↑', title: '上移', disabled: idx === 0, onclick: () => {
          [state.planSteps[idx - 1], state.planSteps[idx]] = [state.planSteps[idx], state.planSteps[idx - 1]];
          syncTextareaFromSteps(); renderBuilder();
        } });
        const btnDown = el('button', { class: 'icon-btn', type: 'button', text: '↓', title: '下移', disabled: idx === state.planSteps.length - 1, onclick: () => {
          [state.planSteps[idx + 1], state.planSteps[idx]] = [state.planSteps[idx], state.planSteps[idx + 1]];
          syncTextareaFromSteps(); renderBuilder();
        } });
        const btnDel = el('button', { class: 'icon-btn', type: 'button', text: '×', title: '删除步骤', onclick: () => {
          state.planSteps.splice(idx, 1);
          syncTextareaFromSteps(); renderBuilder();
        } });
        const children = [
          el('div', { class: 'step-card-top' }, [
            el('span', { class: 'step-card-title' }, [chk, `${idx + 1}. ${stepLabel(step.id)}`, el('span', { class: 'step-card-id', text: step.id })]),
            el('span', { class: 'step-controls' }, [btnUp, btnDown, btnDel])
          ])
        ];
        if (def && def.params.length) {
          children.push(el('div', { class: 'step-param-row' }, def.params.map(p => buildParamControl(step, p))));
        }
        const card = el('div', { class: `step-card${step.enabled === false ? ' is-disabled' : ''}` }, children);
        builderWrap.append(card);
      });
    }

    function renderSavedSchemes() {
      savedWrap.textContent = '';
      if (!state.savedSchemes.length) {
        savedWrap.append(el('p', { class: 'hint', text: '暂无已保存的命名方案，也可导入原版 TextEditor5 的 Plan.ini。' }));
        return;
      }
      state.savedSchemes.forEach((sc, idx) => {
        savedWrap.append(el('div', { class: 'scheme-item' }, [
          el('div', {}, [
            el('strong', { text: sc.name }),
            el('small', { text: sc.steps.map(s => stepLabel(s.id)).join(' → ') })
          ]),
          el('div', { class: 'btn-grid' }, [
            button('执行', () => applyTransform(t => TE.runScheme(t, sc, getPlanConfig()), `方案：${sc.name}`)),
            button('编辑', () => {
              state.planSteps = sc.steps.map(s => ({ id: s.id, enabled: s.enabled !== false, params: { ...(s.params || {}) } }));
              syncTextareaFromSteps();
              renderBuilder();
              toast(`已载入「${sc.name}」到编排器`);
            }),
            button('删', () => {
              state.savedSchemes.splice(idx, 1);
              persistSavedSchemes();
              renderSavedSchemes();
            })
          ])
        ]));
      });
    }

    const addStepSel = selectBox(TE.STEP_DEFS.map(d => [d.id, `${d.cat} · ${d.label}`]), TE.STEP_DEFS[0].id);
    const schemeNameInput = textInput('', '自定义方案名称');
    const planIniInput = el('input', { type: 'file', accept: '.ini,.json,.txt', hidden: true });
    planIniInput.id = 'planIniInput';

    planIniInput.addEventListener('change', () => {
      const file = planIniInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const decoded = decodeFileBuffer(reader.result, 'auto').text;
          if (file.name.toLowerCase().endsWith('.json') || decoded.trim().startsWith('[') || decoded.trim().startsWith('{')) {
            const parsed = JSON.parse(decoded);
            const list = Array.isArray(parsed) ? parsed : [parsed];
            let added = 0;
            for (const item of list) {
              if (item && item.name && Array.isArray(item.steps)) {
                state.savedSchemes.push(item); added++;
              }
            }
            if (!added) throw new Error('JSON 中未找到有效方案');
            persistSavedSchemes(); renderSavedSchemes();
            toast(`已导入 ${added} 套 JSON 方案`);
          } else {
            const imported = TE.parsePlanIni(decoded);
            if (!imported.length) throw new Error('Plan.ini 中未识别出有效方案');
            for (const sc of imported) state.savedSchemes.push({ name: sc.name, steps: sc.steps });
            persistSavedSchemes(); renderSavedSchemes();
            toast(`已从 Plan.ini 导入 ${imported.length} 套原版方案`);
          }
        } catch (err) {
          toast(`方案导入失败：${err.message}`);
        }
      };
      reader.readAsArrayBuffer(file);
      planIniInput.value = '';
    });

    customPlan.addEventListener('change', () => {
      try {
        state.planSteps = parsePlan(customPlan.value);
        renderBuilder();
      } catch {}
    });

    renderBuilder();
    renderSavedSchemes();

    pane.append(
      group('内置方案', [
        el('div', { class: 'scheme-list' }, schemeItems),
        fieldRow([
          labelWrap('缩进数', planIndentCount),
          labelWrap('单位', planIndentUnit),
          labelWrap('每行字节', planLineWidth)
        ])
      ]),
      group('可视化流水线编排', [
        builderWrap,
        fieldRow([
          addStepSel,
          button('+ 添加步骤', () => {
            state.planSteps.push({ id: addStepSel.value, enabled: true, params: {} });
            syncTextareaFromSteps();
            renderBuilder();
          })
        ]),
        el('div', { class: 'btn-grid', style: 'margin-top:8px' }, [
          button('执行自定义方案', () => {
            try {
              const steps = customPlan.value.trim() !== serializePlan(state.planSteps)
                ? parsePlan(customPlan.value)
                : state.planSteps;
              const activeSteps = steps.filter(s => s.enabled !== false);
              if (activeSteps.length === 0) { toast('请至少启用一个步骤'); return; }
              applyTransform(t => TE.runScheme(t, { name: '自定义方案', steps: activeSteps }, getPlanConfig()), '自定义方案');
            } catch (err) {
              toast(err.message);
            }
          }, 'primary'),
          button('保存默认', () => {
            try { window.localStorage.setItem(PLAN_KEY, customPlan.value); } catch {}
            toast('已保存为默认流水线');
          }),
          button('恢复默认', () => {
            customPlan.value = DEFAULT_PLAN;
            state.planSteps = parsePlan(DEFAULT_PLAN);
            renderBuilder();
            try { window.localStorage.removeItem(PLAN_KEY); } catch {}
            toast('已恢复默认方案');
          })
        ]),
        el('details', { style: 'margin-top:8px' }, [
          el('summary', { class: 'hint', style: 'cursor:pointer;margin-top:0', text: '步骤表达式源码（双向同步，支持直接粘贴编辑）' }),
          customPlan
        ])
      ]),
      group('已保存方案 & 原版 Plan.ini 导入', [
        fieldRow([
          schemeNameInput,
          button('另存当前方案', () => {
            const name = schemeNameInput.value.trim();
            if (!name) { toast('请先输入方案名称'); return; }
            if (!state.planSteps.length) { toast('当前流水线为空'); return; }
            state.savedSchemes.push({
              name,
              steps: state.planSteps.map(s => ({ id: s.id, enabled: s.enabled !== false, params: { ...(s.params || {}) } }))
            });
            persistSavedSchemes();
            renderSavedSchemes();
            schemeNameInput.value = '';
            toast(`已保存方案「${name}」`);
          })
        ]),
        el('div', { class: 'btn-grid', style: 'margin-top:8px' }, [
          button('导入 Plan.ini / JSON', () => planIniInput.click()),
          button('导出方案 JSON', () => {
            const payload = state.savedSchemes.length ? state.savedSchemes : [{ name: '自定义方案', steps: state.planSteps }];
            downloadBlob(JSON.stringify(payload, null, 2), 'typeset-schemes.json', 'application/json;charset=utf-8');
            toast('已导出方案 JSON');
          })
        ]),
        planIniInput,
        savedWrap
      ])
    );
  }

  /* ---------- 字体与字号偏好 ---------- */
  function applyPrefs(prefs) {
    const root = document.documentElement;
    root.style.setProperty('--editor-font', prefs.font === 'serif' ? 'var(--font-display)' : 'var(--font-sans)');
    if (prefs.size === 'sm') {
      root.style.setProperty('--editor-size', '14px');
      root.style.setProperty('--editor-lh', '24px');
    } else if (prefs.size === 'lg') {
      root.style.setProperty('--editor-size', '17px');
      root.style.setProperty('--editor-lh', '30px');
    } else {
      root.style.setProperty('--editor-size', '15px');
      root.style.setProperty('--editor-lh', '26px');
    }
    document.querySelectorAll('[data-font]').forEach(b => b.setAttribute('aria-pressed', b.dataset.font === prefs.font ? 'true' : 'false'));
    document.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', b.dataset.size === prefs.size ? 'true' : 'false'));
    syncPresetButtons();
    refreshLineNumbers();
  }

  function setupPrefs() {
    const prefs = state.prefs;
    try {
      const saved = JSON.parse(window.localStorage.getItem(PREF_KEY) || 'null');
      if (saved && (saved.font === 'sans' || saved.font === 'serif')) prefs.font = saved.font;
      if (saved && ['sm', 'md', 'lg'].includes(saved.size)) prefs.size = saved.size;
      if (saved && PRESETS.some(p => p.name === saved.activePreset)) prefs.activePreset = saved.activePreset;
      if (saved && typeof saved.pasteClean === 'boolean') prefs.pasteClean = saved.pasteClean;
      if (saved && ['txt', 'md', 'html'].includes(saved.exportExt)) prefs.exportExt = saved.exportExt;
      if (saved && ['lf', 'crlf'].includes(saved.exportEol)) prefs.exportEol = saved.exportEol;
    } catch {}
    applyPrefs(prefs);
    const chkPasteClean = $('chkPasteClean'); if (chkPasteClean) chkPasteClean.checked = prefs.pasteClean;
    const extSel = $('exportExtSelect'); if (extSel) extSel.value = prefs.exportExt;
    const eolSel = $('exportEolSelect'); if (eolSel) eolSel.value = prefs.exportEol;

    document.querySelectorAll('[data-font]').forEach(btn => {
      btn.addEventListener('click', () => { prefs.font = btn.dataset.font; savePrefs(); applyPrefs(prefs); });
    });
    document.querySelectorAll('[data-size]').forEach(btn => {
      btn.addEventListener('click', () => { prefs.size = btn.dataset.size; savePrefs(); applyPrefs(prefs); });
    });
  }

  /* ---------- 多编码文件导入 / 拖拽 / 导出 / 剪贴板 / 公众号联动 ---------- */
  function decodeFileBuffer(arrayBuffer, mode) {
    const bytes = new Uint8Array(arrayBuffer);
    if (mode && mode !== 'auto') {
      return { text: new TextDecoder(mode).decode(bytes), detected: mode };
    }
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), detected: 'utf-8' };
    }
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), detected: 'utf-16le' };
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), detected: 'utf-16be' };
    }
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), detected: 'utf-8' };
    } catch {
      try {
        return { text: new TextDecoder('gb18030').decode(bytes), detected: 'gb18030' };
      } catch {
        return { text: new TextDecoder('utf-8').decode(bytes), detected: 'utf-8' };
      }
    }
  }

  function importFileObject(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result;
      const decoded = decodeFileBuffer(buf, 'auto');
      state.loadedFile = { name: file.name, buffer: buf, encoding: decoded.detected };
      if (els.encodingSelect) {
        els.encodingSelect.hidden = false;
        els.encodingSelect.value = decoded.detected;
      }
      pushHistory();
      const prev = els.editor.value;
      els.editor.value = decoded.text;
      els.editor.selectionStart = 0;
      els.editor.selectionEnd = 0;
      state.lastCommitted = capture();
      state.lastDiff = { label: `导入文件 ${file.name}`, before: prev, after: decoded.text };
      if (state.diffOpen) closeDiffView();
      refreshAll();
      saveDraftSoon();
      toast(`已导入：${file.name}（识别编码：${decoded.detected.toUpperCase()}）`);
    };
    reader.onerror = () => toast('文件读取失败');
    reader.readAsArrayBuffer(file);
  }

  function handleFileChosen() {
    const file = els.fileInput.files[0];
    importFileObject(file);
    els.fileInput.value = '';
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function saveText() {
    const ext = state.prefs.exportExt || 'txt';
    let body = els.editor.value;
    if (ext === 'html') body = TE.textToHtml(body, true);
    if (state.prefs.exportEol === 'crlf') body = TE.normalizeNewlines(body).replace(/\n/g, '\r\n');
    else body = TE.normalizeNewlines(body);
    const baseName = state.loadedFile
      ? state.loadedFile.name.replace(/\.[^.]+$/, '') + '-typeset'
      : `typeset-${Date.now()}`;
    const mime = ext === 'html' ? 'text/html;charset=utf-8' : (ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8');
    downloadBlob(body, `${baseName}.${ext}`, mime);
    toast(`已导出 ${baseName}.${ext}`);
  }

  function copyString(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(okMsg)).catch(() => fallbackCopy(text, okMsg));
      return;
    }
    fallbackCopy(text, okMsg);
  }

  function copyAll() {
    const val = els.editor.value;
    const s = els.editor.selectionStart, e = els.editor.selectionEnd;
    if (els.chkSelection.checked && e > s) {
      copyString(val.slice(s, e), '已复制选区内容');
    } else {
      copyString(val, '已复制全文');
    }
  }

  function fallbackCopy(text, okMsg) {
    const tmp = el('textarea', { style: 'position:fixed;left:-9999px;top:0' });
    tmp.value = text;
    document.body.append(tmp);
    tmp.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    tmp.remove();
    toast(ok ? okMsg : '复制失败，请按 Ctrl+C 手动复制');
  }

  function sendToWechat() {
    const val = els.editor.value;
    const s = els.editor.selectionStart, e = els.editor.selectionEnd;
    const text = (els.chkSelection.checked && e > s) ? val.slice(s, e) : val;
    if (!text.trim()) {
      toast('编辑区为空，请先输入或整理文本');
      return;
    }
    const payload = {
      version: 1,
      source: 'typeset',
      preset: state.prefs.activePreset,
      text,
      createdAt: Date.now()
    };
    try {
      window.localStorage.setItem(WECHAT_HANDOFF_KEY, JSON.stringify(payload));
    } catch {}
    if (window.location.pathname.includes('/123/')) {
      window.open('/123/tools/wechat/?from=typeset', '_blank', 'noopener');
      toast('已发送到「公众号排版」工具');
    } else {
      copyString(text, '已写入联动缓存并复制文本（在 /123/ 站点下将自动打开公众号排版）');
    }
  }

  function loadDemo() {
    if (state.diffOpen) closeDiffView();
    if (els.editor.value !== DEMO && els.editor.value.trim() !== '') pushHistory();
    els.editor.value = DEMO;
    els.editor.selectionStart = 0;
    els.editor.selectionEnd = 0;
    state.lastCommitted = capture();
    refreshAll();
    saveDraftSoon();
    els.editor.focus();
    toast('已载入示例文本');
  }

  function clearEditor() {
    if (state.diffOpen) closeDiffView();
    if (els.editor.value === '') { toast('编辑区已经是空的'); return; }
    pushHistory();
    const prev = els.editor.value;
    els.editor.value = '';
    els.editor.selectionStart = 0;
    els.editor.selectionEnd = 0;
    state.lastCommitted = capture();
    state.lastDiff = { label: '清空编辑区', before: prev, after: '' };
    refreshAll();
    saveDraftSoon();
    toast('已清空（可按 Ctrl+Z 撤销）');
  }

  /* ---------- Tab 与事件绑定 ---------- */
  function setupTabs() {
    const tabButtons = Array.from(els.tabs.querySelectorAll('.tab'));
    for (const tab of tabButtons) {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        for (const other of tabButtons) {
          const active = other === tab;
          other.classList.toggle('active', active);
          other.setAttribute('aria-selected', active ? 'true' : 'false');
        }
        for (const pane of document.querySelectorAll('.pane')) {
          pane.classList.toggle('active', pane.id === `pane-${target}`);
        }
        if (target === 'lint' && state.lintRenderer) state.lintRenderer();
      });
    }
  }

  function setupDragDrop() {
    let dragDepth = 0;
    const card = els.editorCard;
    if (!card || !els.dropOverlay) return;
    card.addEventListener('dragenter', e => {
      e.preventDefault();
      dragDepth += 1;
      els.dropOverlay.hidden = false;
    });
    card.addEventListener('dragover', e => { e.preventDefault(); });
    card.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) els.dropOverlay.hidden = true;
    });
    card.addEventListener('drop', e => {
      e.preventDefault();
      dragDepth = 0;
      els.dropOverlay.hidden = true;
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) importFileObject(file);
    });
  }

  function setupEvents() {
    els.editor.addEventListener('compositionstart', () => { state.isComposing = true; });
    els.editor.addEventListener('compositionend', () => {
      state.isComposing = false;
      state.lastCommitted = capture();
      refreshAll();
      saveDraftSoon();
    });

    els.editor.addEventListener('input', () => {
      if (!state.isComposing) {
        if (!state.typingBurst && state.lastCommitted.value !== els.editor.value) {
          pushSnapshot(state.lastCommitted);
          state.typingBurst = true;
        }
        window.clearTimeout(state.typingTimer);
        state.typingTimer = window.setTimeout(() => {
          state.typingBurst = false;
          state.lastCommitted = capture();
        }, 450);
      }
      refreshAll();
      saveDraftSoon();
    });

    els.editor.addEventListener('paste', e => {
      if (!state.prefs.pasteClean || !e.clipboardData) return;
      const raw = e.clipboardData.getData('text/plain');
      if (!raw) return;
      const cleaned = TE.cleanInvisible(raw);
      if (cleaned !== raw) {
        e.preventDefault();
        insertAtCursor(cleaned);
        toast('已自动清理粘贴内容中的隐形字符');
      }
    });

    els.editor.addEventListener('scroll', () => { els.lineNumbers.scrollTop = els.editor.scrollTop; });
    els.editor.addEventListener('select', refreshStats);
    els.editor.addEventListener('mouseup', refreshStats);
    els.editor.addEventListener('keyup', refreshStats);
    window.addEventListener('resize', refreshLineNumbers);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => refreshLineNumbers()).observe(els.editor);
    }

    els.btnOpen.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', handleFileChosen);
    if (els.encodingSelect) {
      els.encodingSelect.addEventListener('change', () => {
        if (!state.loadedFile) return;
        const decoded = decodeFileBuffer(state.loadedFile.buffer, els.encodingSelect.value);
        state.loadedFile.encoding = decoded.detected;
        pushHistory();
        els.editor.value = decoded.text;
        els.editor.selectionStart = 0;
        els.editor.selectionEnd = 0;
        state.lastCommitted = capture();
        refreshAll();
        saveDraftSoon();
        toast(`已按 ${decoded.detected.toUpperCase()} 重新解码`);
      });
    }
    els.btnSave.addEventListener('click', saveText);
    els.btnUndo.addEventListener('click', undo);
    els.btnRedo.addEventListener('click', redo);
    els.btnDiff.addEventListener('click', toggleDiffView);
    els.btnCopy.addEventListener('click', copyAll);
    if (els.btnWechat) els.btnWechat.addEventListener('click', sendToWechat);
    els.btnDemo.addEventListener('click', loadDemo);
    els.btnClear.addEventListener('click', clearEditor);
    els.chkSelection.addEventListener('change', refreshStats);

    els.statInfo.addEventListener('click', () => {
      state.statsOpen = !state.statsOpen;
      els.statsDrawer.hidden = !state.statsOpen;
      els.statInfo.setAttribute('aria-expanded', state.statsOpen ? 'true' : 'false');
      if (state.statsOpen) renderStatsDrawer();
    });

    setupDragDrop();

    document.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape' && state.diffOpen) {
        e.preventDefault();
        closeDiffView();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        runActivePreset();
        return;
      }
      const tag = e.target && e.target.tagName;
      const inOtherInput = (tag === 'INPUT' || tag === 'TEXTAREA') && e.target !== els.editor;
      if (inOtherInput) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    });
  }

  function init() {
    renderQuickPane();
    renderLintPane();
    renderPunctPane();
    renderReplacePane();
    renderSymbolsPane();
    renderPlanPane();
    setupTabs();
    setupPrefs();
    setupEvents();

    let savedDraft = null;
    try { savedDraft = window.localStorage.getItem(DRAFT_KEY); } catch {}
    if (savedDraft !== null && savedDraft.length > 0) {
      els.editor.value = savedDraft;
      if (els.draftInfo) els.draftInfo.textContent = '已恢复本地草稿';
    } else {
      els.editor.value = DEMO;
    }
    state.lastCommitted = capture();
    refreshAll();
    updateLintBadge();
  }

  init();
})();
