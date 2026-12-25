(() => {
  'use strict';

  const TE = window.TE;
  const $ = id => document.getElementById(id);

  const els = {
    editor: $('editor'),
    lineNumbers: $('lineNumbers'),
    wrapMirror: $('wrapMirror'),
    selInfo: $('selInfo'),
    draftInfo: $('draftInfo'),
    statInfo: $('statInfo'),
    tabs: $('tabs'),
    toast: $('toast'),
    fileInput: $('fileInput'),
    btnOpen: $('btnOpen'),
    btnSave: $('btnSave'),
    btnUndo: $('btnUndo'),
    btnRedo: $('btnRedo'),
    btnCopy: $('btnCopy'),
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

  const DEFAULT_PLAN = 'fixPdfBreaks, punct5:half2full, punctQuotes:half2full, removeCjkSpaces, panguSpacing, trimBoth, singleBlank';
  const DRAFT_KEY = 'ohesg_typeset_draft_v1';
  const PLAN_KEY = 'ohesg_typeset_plan_v1';
  const PREF_KEY = 'ohesg_typeset_prefs_v1';
  const MAX_HISTORY = 120;

  const state = {
    history: [],
    future: [],
    toastTimer: 0,
    draftTimer: 0,
    symbolCategory: Object.keys(TE.SPECIAL_TABLES)[0],
    prefs: { font: 'sans', size: 'md', activePreset: '报告公文规范' }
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

  /* ---------- 反馈、撤销与草稿 ---------- */

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2100);
  }

  function saveDraftSoon() {
    window.clearTimeout(state.draftTimer);
    state.draftTimer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, els.editor.value);
        if (els.draftInfo) els.draftInfo.textContent = '草稿已存本机';
      } catch {}
    }, 280);
  }

  function capture() {
    return {
      value: els.editor.value,
      start: els.editor.selectionStart,
      end: els.editor.selectionEnd
    };
  }

  function restore(snapshot) {
    els.editor.value = snapshot.value;
    els.editor.selectionStart = snapshot.start;
    els.editor.selectionEnd = snapshot.end;
    refreshAll();
    saveDraftSoon();
  }

  function pushHistory() {
    state.history.push(capture());
    if (state.history.length > MAX_HISTORY) state.history.shift();
    state.future = [];
  }

  function undo() {
    if (state.history.length === 0) {
      toast('没有可撤销的操作');
      return;
    }
    state.future.push(capture());
    restore(state.history.pop());
    toast('已撤销上一步');
  }

  function redo() {
    if (state.future.length === 0) {
      toast('没有可重做的操作');
      return;
    }
    state.history.push(capture());
    restore(state.future.pop());
    toast('已重做');
  }

  /* ---------- 核心执行 ---------- */

  function applyTransform(fn, label) {
    const value = els.editor.value;
    const start = els.editor.selectionStart;
    const end = els.editor.selectionEnd;
    const useSelection = els.chkSelection.checked && end > start;

    let beforeLen;
    let afterLen;
    if (useSelection) {
      const mid = value.slice(start, end);
      const res = String(fn(mid));
      if (res === mid) {
        toast(`${label}：选区无变化`);
        return;
      }
      beforeLen = mid.length;
      afterLen = res.length;
      pushHistory();
      els.editor.value = `${value.slice(0, start)}${res}${value.slice(end)}`;
      els.editor.selectionStart = start;
      els.editor.selectionEnd = start + res.length;
    } else {
      const res = String(fn(value));
      if (res === value) {
        toast(`${label}：文本无变化`);
        return;
      }
      beforeLen = value.length;
      afterLen = res.length;
      pushHistory();
      els.editor.value = res;
      els.editor.selectionStart = 0;
      els.editor.selectionEnd = 0;
    }
    refreshAll();
    saveDraftSoon();
    els.editor.focus();
    const delta = afterLen - beforeLen;
    const deltaText = delta === 0 ? '字符数不变' : `字符 ${delta > 0 ? `+${delta}` : delta}`;
    toast(`${label} · ${deltaText}`);
  }

  function insertAtCursor(str) {
    const value = els.editor.value;
    const start = els.editor.selectionStart;
    const end = els.editor.selectionEnd;
    pushHistory();
    els.editor.value = `${value.slice(0, start)}${str}${value.slice(end)}`;
    const pos = start + str.length;
    els.editor.selectionStart = pos;
    els.editor.selectionEnd = pos;
    refreshAll();
    saveDraftSoon();
    els.editor.focus();
  }

  /* ---------- 编辑器行号与统计 ---------- */

  function refreshLineNumbers() {
    const logicalLines = els.editor.value.split('\n');
    const style = window.getComputedStyle(els.editor);
    const lineHeight = parseFloat(style.lineHeight) || 26;
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padRight = parseFloat(style.paddingRight) || 0;
    const contentWidth = Math.max(40, els.editor.clientWidth - padLeft - padRight);
    els.wrapMirror.style.width = `${contentWidth}px`;
    els.wrapMirror.textContent = '';
    const fragment = document.createDocumentFragment();
    for (const line of logicalLines) {
      const row = document.createElement('div');
      row.className = 'wrap-row';
      row.textContent = line === '' ? '\u200b' : line;
      fragment.append(row);
    }
    els.wrapMirror.append(fragment);
    const nums = [];
    const rows = els.wrapMirror.children;
    for (let i = 0; i < rows.length; i++) {
      const height = rows[i].getBoundingClientRect().height;
      const visualRows = Math.max(1, Math.round(height / lineHeight));
      nums.push(String(i + 1));
      for (let j = 1; j < visualRows; j++) nums.push('');
    }
    els.lineNumbers.textContent = nums.join('\n');
    els.lineNumbers.scrollTop = els.editor.scrollTop;
  }

  function refreshStats() {
    const text = els.editor.value;
    const stats = TE.stats(text);
    const charsNoBreak = text.replace(/\n/g, '').length;
    els.statInfo.textContent = `字数 ${charsNoBreak} · 行 ${stats.lines} · 全角 ${stats.full} · 半角 ${stats.half}`;
    const start = els.editor.selectionStart;
    const end = els.editor.selectionEnd;
    if (end > start) {
      const lines = text.slice(start, end).split('\n').length;
      els.selInfo.textContent = `选区：${end - start} 字 / ${lines} 行`;
    } else {
      els.selInfo.textContent = '选区：无（整篇）';
    }
  }

  function refreshAll() {
    refreshLineNumbers();
    refreshStats();
    els.btnUndo.disabled = state.history.length === 0;
    els.btnRedo.disabled = state.future.length === 0;
  }

  /* ---------- 常用预设 ---------- */

  const PRESETS = [
    {
      name: '报告公文规范',
      label: '报告 / 公文规范',
      desc: '合并断行、去多余空格、中文标点、首行缩进两格',
      run: () => runPresetByName('报告公文规范')
    },
    {
      name: '公众号阅读版',
      label: '公众号阅读版',
      desc: '合并断行、中英加空格、全角标点、段间空一行',
      run: () => runPresetByName('公众号阅读版')
    },
    {
      name: 'PDF 断行修复',
      label: 'PDF 断行修复',
      desc: '合并句中硬换行，保留编号列表与自然空行',
      run: () => runPresetByName('PDF 断行修复')
    },
    {
      name: '中英混排规范',
      label: '中英混排规范',
      desc: '删中文间空格，在中文与英文/数字间补一格',
      run: () => applyTransform(t => TE.panguSpacing(TE.removeCjkSpaces(t)), '中英混排规范')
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

    const spaceGroup = group('空格整理', [
      el('div', { class: 'btn-grid' }, [
        button('仅删中文空格', () => applyTransform(TE.removeCjkSpaces, '仅删中文空格'), 'primary'),
        button('中英加空格', () => applyTransform(TE.panguSpacing, '中英加空格')),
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

    const paraGroup = group('段落与空行', [
      el('div', { class: 'btn-grid' }, [
        button('PDF 合并断行', () => applyTransform(TE.fixPdfLineBreaks, 'PDF 合并断行')),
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
      el('p', { class: 'hint', text: '「仅删中文空格」会保留英文单词间空格；重新分行按中文 2 字节、英文 1 字节估算。' })
    ]);

    pane.append(
      group('一键场景预设', [presetGrid], { className: 'preset-group', note: '点即生效，可撤销' }),
      spaceGroup,
      paraGroup
    );
  }

  /* ---------- 面板 2：标点 ---------- */

  function renderPunctPane() {
    const pane = $('pane-punct');
    const quoteStyle = selectBox(Object.keys(TE.QUOTE_PAIRS).map(k => [k, k]), Object.keys(TE.QUOTE_PAIRS)[0]);
    const numInput = numberInput(123, 0, 999999999999999);

    const punctGroup = group('标点与引号', [
      el('div', { class: 'btn-grid' }, [
        button('五类标点 半→全', () => applyTransform(t => TE.convertFive(t, 'half2full'), '五类标点半转全'), 'primary'),
        button('五类标点 全→半', () => applyTransform(t => TE.convertFive(t, 'full2half'), '五类标点全转半')),
        button('句号 半→全', () => applyTransform(t => TE.convertChars(t, 'half2full', ['.', '。']), '句号半转全')),
        button('句号 全→半', () => applyTransform(t => TE.convertChars(t, 'full2half', ['.', '。']), '句号全转半')),
        button('括号 半→全', () => applyTransform(t => TE.convertChars(t, 'half2full', ['(', ')', '[', ']', '{', '}', '<', '>']), '括号半转全')),
        button('括号 全→半', () => applyTransform(t => TE.convertChars(t, 'full2half', ['(', ')', '[', ']', '{', '}', '<', '>']), '括号全转半'))
      ]),
      fieldRow([
        button('引号 半→全', () => applyTransform(t => TE.convertQuotes(t, 'half2full'), '引号半转全')),
        button('引号 全→半', () => applyTransform(t => TE.convertQuotes(t, 'full2half'), '引号全转半')),
        button('反转引号', () => applyTransform(TE.reverseQuotes, '反转引号')),
        button('<<>>→《》', () => applyTransform(t => TE.mapQuoteStyle(t, TE.QUOTE_PAIRS['<>→《》']), '书名号转换'))
      ]),
      fieldRow([
        labelWrap('样式', quoteStyle),
        button('按样式转换', () => applyTransform(t => TE.mapQuoteStyle(t, TE.QUOTE_PAIRS[quoteStyle.value]), `样式 ${quoteStyle.value}`))
      ]),
      el('p', { class: 'hint', text: '五类标点包含逗号、分号、冒号、感叹号、问号；引号转换会跳过英文撇号（如 don\'t）。' })
    ]);

    const widthGroup = group('全半角与大小写', [
      el('div', { class: 'btn-grid' }, [
        button('全角→半角', () => applyTransform(TE.fullwidthToHalfwidth, '全角转半角')),
        button('半角→全角', () => applyTransform(TE.halfwidthToFullwidth, '半角转全角')),
        button('字母大写', () => applyTransform(t => TE.convertAlnum(t, 'upper'), '字母大写')),
        button('字母小写', () => applyTransform(t => TE.convertAlnum(t, 'lower'), '字母小写')),
        button('首字母大写', () => applyTransform(t => TE.convertAlnum(t, 'title'), '首字母大写'))
      ])
    ]);

    const numGroup = group('数字转中文', [
      fieldRow([
        labelWrap('整数', numInput),
        button('转为中文并插入', () => {
          const num = Number(numInput.value);
          if (!Number.isFinite(num) || num < 0) {
            toast('请输入非负整数');
            return;
          }
          insertAtCursor(TE.numberToChinese(Math.floor(num)));
          toast('已插入中文数字');
        })
      ]),
      el('p', { class: 'hint', text: '示例：123 → 一百二十三，10001 → 一万零一。' })
    ]);

    pane.append(punctGroup, widthGroup, numGroup);
  }

  /* ---------- 面板 3：替换与清理 ---------- */

  function renderReplacePane() {
    const pane = $('pane-replace');

    const findInput = textInput('', '输入要查找的内容');
    const replInput = textInput('', '替换为（留空则删除）');
    const chkCase = el('input', { type: 'checkbox' });
    const chkRegex = el('input', { type: 'checkbox' });
    const matchBadge = el('span', { class: 'match-badge', text: '' });

    function updateMatchPreview() {
      const needle = findInput.value;
      if (!needle) {
        matchBadge.textContent = '';
        return;
      }
      try {
        const res = TE.findReplace(els.editor.value, needle, '', {
          matchCase: chkCase.checked,
          regex: chkRegex.checked
        });
        matchBadge.textContent = `匹配 ${res.count} 处`;
      } catch {
        matchBadge.textContent = '正则语法有误';
      }
    }

    findInput.addEventListener('input', updateMatchPreview);
    chkCase.addEventListener('change', updateMatchPreview);
    chkRegex.addEventListener('change', updateMatchPreview);
    els.editor.addEventListener('input', updateMatchPreview);

    const findGroup = group('查找与替换', [
      fieldRow([labelWrap('查找', findInput)], 'stack'),
      fieldRow([labelWrap('替换', replInput)], 'stack'),
      fieldRow([
        el('label', { class: 'switch' }, [chkCase, '区分大小写']),
        el('label', { class: 'switch' }, [chkRegex, '正则模式']),
        matchBadge
      ]),
      el('div', { class: 'btn-grid', style: 'margin-top:9px' }, [
        button('全部替换', () => {
          if (!findInput.value) {
            toast('请先填写查找内容');
            return;
          }
          try {
            const scopeCheck = TE.findReplace(els.editor.value, findInput.value, replInput.value, {
              matchCase: chkCase.checked,
              regex: chkRegex.checked
            });
            if (scopeCheck.count === 0) {
              toast('未找到匹配内容');
              return;
            }
            applyTransform(t => TE.findReplace(t, findInput.value, replInput.value, {
              matchCase: chkCase.checked,
              regex: chkRegex.checked
            }).text, `替换 ${scopeCheck.count} 处`);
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

    const kwFind = textInput('', '如：甲/乙/丙');
    const kwRepl = textInput('', '如：A/B/C');
    const kwDelim = textInput('/', '/');
    kwDelim.style.maxWidth = '54px';
    kwDelim.style.flex = '0 0 54px';

    const batchGroup = group('多关键字批量替换', [
      fieldRow([labelWrap('查找', kwFind)]),
      fieldRow([labelWrap('替换', kwRepl)]),
      fieldRow([
        labelWrap('分隔符', kwDelim),
        button('执行批量替换', () => {
          if (!kwFind.value) {
            toast('请先填写查找关键字');
            return;
          }
          applyTransform(t => TE.multiReplace(t, kwFind.value, kwRepl.value, { delim: kwDelim.value || '/' }), '多关键字替换');
        })
      ])
    ]);

    const startTag = textInput('<SPAN', '起始标记');
    const endTag = textInput('</SPAN>', '结束标记');

    const htmlGroup = group('HTML 与行处理', [
      el('div', { class: 'btn-grid' }, [
        button('HTML→纯文本', () => applyTransform(TE.htmlToText, 'HTML 转纯文本')),
        button('纯文本→HTML', () => applyTransform(t => TE.textToHtml(t), '纯文本转 HTML')),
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

    pane.append(findGroup, batchGroup, htmlGroup, insertGroup);
  }

  /* ---------- 面板 4：繁简与符号 ---------- */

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

    const t2sGroup = group('繁体 / 简体转换', [
      el('div', { class: 'btn-grid' }, [
        button('繁体 → 简体', () => applyTransform(TE.t2s, '繁体转简体'), 'primary'),
        button('简体 → 繁体', () => applyTransform(TE.s2t, '简体转繁体'))
      ]),
      el('p', { class: 'hint', text: '内置常用繁简字表（繁→简 4148 对，简→繁 4013 对），完全离线运行。' })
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
          class: 'symbol-btn',
          type: 'button',
          text: ch,
          title: `插入 ${ch}`,
          onclick: () => insertAtCursor(ch)
        }));
      }
      for (const chip of chips.children) {
        chip.classList.toggle('active', chip.dataset.category === state.symbolCategory);
      }
    }

    for (const category of Object.keys(TE.SPECIAL_TABLES)) {
      chips.append(el('button', {
        class: 'chip',
        type: 'button',
        text: category,
        'data-category': category,
        onclick: () => {
          state.symbolCategory = category;
          paintSymbols();
        }
      }));
    }
    paintSymbols();

    pane.append(
      t2sGroup,
      convertGroup,
      group('常用符号插入', [
        chips,
        grid,
        el('p', { class: 'hint', text: '点击任意符号即可插入到当前光标位置。' })
      ])
    );
  }

  /* ---------- 面板 5：方案 ---------- */

  function getPlanConfig() {
    return {
      indentCount: Number($('planIndentCount').value) || 2,
      indentUnit: $('planIndentUnit').value,
      lineBytes: Number($('planLineWidth').value) || 60
    };
  }

  function parsePlan(text) {
    const steps = [];
    const tokens = text.split(/[\n,]+/).map(t => t.trim()).filter(Boolean);
    for (const token of tokens) {
      const parts = token.split(':');
      const id = parts[0].trim();
      if (!TE.STEP_BY_ID[id]) throw new Error(`未识别的步骤：${id}`);
      const params = {};
      if (parts.length > 1) {
        for (const pair of parts[1].split('&')) {
          const kv = pair.split('=');
          const key = kv[0].trim();
          const raw = (kv[1] || '').trim();
          if (!key) continue;
          params[key] = /^\d+$/.test(raw) ? Number(raw) : raw;
        }
      }
      steps.push({ id, params });
    }
    return steps;
  }

  function stepLabel(id) {
    return TE.STEP_BY_ID[id] ? TE.STEP_BY_ID[id].label : id;
  }

  function renderPlanPane() {
    const pane = $('pane-plan');
    const planIndentCount = numberInput(2, 0, 20);
    planIndentCount.id = 'planIndentCount';
    const planIndentUnit = selectBox([['full', '全角空格'], ['half', '半角空格'], ['tab', 'Tab']], 'full');
    planIndentUnit.id = 'planIndentUnit';
    const planLineWidth = numberInput(60, 2, 400);
    planLineWidth.id = 'planLineWidth';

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
    const customPlan = el('textarea', { spellcheck: 'false', text: savedPlan, 'aria-label': '自定义排版方案步骤' });
    customPlan.id = 'customPlan';

    const stepCatalog = el('div', { class: 'step-catalog' });
    for (const def of TE.STEP_DEFS) {
      stepCatalog.append(el('button', {
        class: 'step-chip',
        type: 'button',
        title: `${def.cat} · ${def.label}${def.params.length ? `（参数：${def.params.join('、')}）` : ''}`,
        text: def.id,
        onclick: () => {
          const cur = customPlan.value.trim();
          customPlan.value = cur ? `${cur}, ${def.id}` : def.id;
        }
      }));
    }

    pane.append(
      group('内置方案', [
        el('div', { class: 'scheme-list' }, schemeItems),
        fieldRow([
          labelWrap('缩进数', planIndentCount),
          labelWrap('单位', planIndentUnit),
          labelWrap('每行字节', planLineWidth)
        ])
      ]),
      group('自定义流水线', [
        customPlan,
        el('div', { class: 'btn-grid', style: 'margin-top:8px' }, [
          button('执行自定义方案', () => {
            try {
              const steps = parsePlan(customPlan.value);
              if (steps.length === 0) {
                toast('请至少填写一个步骤');
                return;
              }
              applyTransform(t => TE.runScheme(t, { name: '自定义方案', steps }, getPlanConfig()), '自定义方案');
            } catch (err) {
              toast(err.message);
            }
          }, 'primary'),
          button('保存方案', () => {
            try { window.localStorage.setItem(PLAN_KEY, customPlan.value); } catch {}
            toast('自定义方案已保存');
          }),
          button('恢复默认', () => {
            customPlan.value = DEFAULT_PLAN;
            try { window.localStorage.removeItem(PLAN_KEY); } catch {}
            toast('已恢复默认方案');
          })
        ]),
        el('p', { class: 'hint', text: '点击下方步骤标签即可追加；带参数写法示例：reflow:width=60 或 indent:unit=full&count=2。' }),
        stepCatalog
      ])
    );
  }

  /* ---------- 字体与字号偏好 ---------- */

  function applyPrefs(prefs) {
    const root = document.documentElement;
    if (prefs.font === 'serif') {
      root.style.setProperty('--editor-font', 'var(--font-display)');
    } else {
      root.style.setProperty('--editor-font', 'var(--font-sans)');
    }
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
    document.querySelectorAll('[data-font]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.font === prefs.font ? 'true' : 'false');
    });
    document.querySelectorAll('[data-size]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.size === prefs.size ? 'true' : 'false');
    });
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
    } catch {}
    applyPrefs(prefs);

    document.querySelectorAll('[data-font]').forEach(btn => {
      btn.addEventListener('click', () => {
        prefs.font = btn.dataset.font;
        savePrefs();
        applyPrefs(prefs);
      });
    });
    document.querySelectorAll('[data-size]').forEach(btn => {
      btn.addEventListener('click', () => {
        prefs.size = btn.dataset.size;
        savePrefs();
        applyPrefs(prefs);
      });
    });
  }

  /* ---------- 文件与工具栏 ---------- */

  function loadDemo() {
    if (els.editor.value !== DEMO && els.editor.value.trim() !== '') pushHistory();
    els.editor.value = DEMO;
    els.editor.selectionStart = 0;
    els.editor.selectionEnd = 0;
    refreshAll();
    saveDraftSoon();
    els.editor.focus();
    toast('已载入示例文本');
  }

  function clearEditor() {
    if (els.editor.value === '') {
      toast('编辑区已经是空的');
      return;
    }
    pushHistory();
    els.editor.value = '';
    els.editor.selectionStart = 0;
    els.editor.selectionEnd = 0;
    refreshAll();
    saveDraftSoon();
    toast('已清空（可撤销）');
  }

  function handleFileChosen() {
    const file = els.fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      pushHistory();
      els.editor.value = String(reader.result || '');
      els.editor.selectionStart = 0;
      els.editor.selectionEnd = 0;
      refreshAll();
      saveDraftSoon();
      toast(`已导入：${file.name}`);
    };
    reader.onerror = () => toast('文件读取失败，请确认编码为 UTF-8');
    reader.readAsText(file, 'utf-8');
    els.fileInput.value = '';
  }

  function saveText() {
    const blob = new Blob([els.editor.value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: `typeset-${Date.now()}.txt` });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast('已导出文本文件');
  }

  function copyAll() {
    const text = els.editor.value;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('已复制全文')).catch(() => fallbackCopy());
      return;
    }
    fallbackCopy();
  }

  function fallbackCopy() {
    els.editor.focus();
    els.editor.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    els.editor.selectionStart = els.editor.selectionEnd;
    toast(ok ? '已复制全文' : '复制失败，请按 Ctrl+C 手动复制');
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
      });
    }
  }

  function setupEvents() {
    els.editor.addEventListener('input', () => {
      refreshAll();
      saveDraftSoon();
    });
    els.editor.addEventListener('scroll', () => {
      els.lineNumbers.scrollTop = els.editor.scrollTop;
    });
    els.editor.addEventListener('select', refreshStats);
    els.editor.addEventListener('mouseup', refreshStats);
    els.editor.addEventListener('keyup', refreshStats);
    window.addEventListener('resize', refreshLineNumbers);

    els.btnOpen.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', handleFileChosen);
    els.btnSave.addEventListener('click', saveText);
    els.btnUndo.addEventListener('click', undo);
    els.btnRedo.addEventListener('click', redo);
    els.btnCopy.addEventListener('click', copyAll);
    els.btnDemo.addEventListener('click', loadDemo);
    els.btnClear.addEventListener('click', clearEditor);

    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        runActivePreset();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (document.activeElement === els.editor && !e.shiftKey) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    });
  }

  function init() {
    renderQuickPane();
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
    refreshAll();
  }

  init();
})();
