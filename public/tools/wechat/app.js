(() => {
  'use strict';

  const Themes = window.WeChatThemes;
  const MD = window.WeChatMarkdown;
  const $ = id => document.getElementById(id);

  const DRAFT_KEY = 'ohesg_wechat_draft_v1';
  const PREF_KEY = 'ohesg_wechat_prefs_v1';
  const HANDOFF_KEY = 'ohesg_tools_handoff_v1';
  const DRAFT_BACKUP_KEY = 'ohesg_wechat_draft_backup_v1';
  const HANDOFF_TTL_MS = 10 * 60 * 1000;

  const SAMPLE_MD = `# 出口欧盟企业：2026 年 CBAM 准备清单

> 本文整理自企业一线碳核算实务，适合作为供应链团队与财务部门的内部核对参考。

欧盟碳边境调节机制（CBAM）过渡期之后，出口钢铁、铝、水泥、化肥、电力与氢等品类的制造企业，需要将**产品隐含排放核算**从临时填报升级为常态化数据管理。

## 先确认三件事

在启动数据收集前，建议先按以下顺序划清边界：

1. **产品编码核对**：以报关单上的 CN 编码为准，确认哪些物料落入适用清单。
2. **前驱体梳理**：区分外购原材料与自产环节，避免遗漏间接排放边界。
3. **证据链留存**：同步整理电费账单、燃料采购发票与工艺能耗台账，确保数据可追溯。

对于尚未建立完整计量体系的工厂，可以参考 [欧盟委员会 CBAM 官方指引](https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism_en) 以及 [ohESG 欧盟碳合规库](https://ohesg.com/eu-carbon/) 核对最新申报口径。

## 核心核算字段对照

下表汇总了报告期内最常被核查方退回的三类字段：

| 数据项 | 常见口径偏差 | 建议留存凭证 |
| --- | --- | --- |
| 直接排放 | 忽略备用发电机燃油消耗 | 计量表读数与采购发票 |
| 间接排放 | 沿用过时区域电网因子 | 供电结算单与绿证协议 |
| 前驱体排放 | 直接套用缺省值且无说明 | 供应商说明函与核算表 |

## 数据报送前的小检查

- 所有排放因子均标注发布年份与官方来源
- 单位统一换算为 \`tCO2e / t\` 产品，避免吨与千克混用
- 关键异常值已附注产线检修或产能波动原因

\`\`\`text
隐含排放强度 = (直接排放 + 间接排放 + 前驱体排放) / 合格产品产量
\`\`\`

---

*提示：点击右上角「一键复制到公众号」，即可保留全部配色与间距样式粘贴到微信公众号后台。*
`;

  const els = {
    themeList: $('themeList'),
    previewDot: $('previewDot'),
    previewThemeName: $('previewThemeName'),
    previewWidthNote: $('previewWidthNote'),
    previewFrame: $('previewFrame'),
    previewContent: $('previewContent'),
    mdInput: $('mdInput'),
    chkFootnotes: $('chkFootnotes'),
    chkAutoNumber: $('chkAutoNumber'),
    statSummary: $('statSummary'),
    statRefs: $('statRefs'),
    draftStatus: $('draftStatus'),
    workspace: $('workspace'),
    fileInput: $('fileInput'),
    btnImport: $('btnImport'),
    btnExport: $('btnExport'),
    btnRestoreBackup: $('btnRestoreBackup'),
    btnDemo: $('btnDemo'),
    btnClear: $('btnClear'),
    btnCopyWechat: $('btnCopyWechat'),
    btnCopyHtml: $('btnCopyHtml'),
    insertTools: $('insertTools'),
    toast: $('toast')
  };

  const state = {
    prefs: {
      themeId: Themes.DEFAULT_THEME_ID,
      fontStyle: Themes.DEFAULT_FONT_STYLE || 'serif',
      fontSize: Themes.DEFAULT_FONT_SIZE || 16,
      previewWidth: 'mobile',
      colorMode: 'light',
      codeTheme: Themes.DEFAULT_CODE_THEME || 'dark',
      footnotes: true,
      autoNumberH2: false
    },
    lastHtml: '',
    toastTimer: 0,
    draftTimer: 0
  };

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2200);
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(PREF_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return;
      if (Themes.THEMES.some(t => t.id === saved.themeId)) state.prefs.themeId = saved.themeId;
      if (saved.fontStyle === 'serif' || saved.fontStyle === 'sans') state.prefs.fontStyle = saved.fontStyle;
      if ([14, 15, 16].includes(Number(saved.fontSize))) state.prefs.fontSize = Number(saved.fontSize);
      if (saved.previewWidth === 'mobile' || saved.previewWidth === 'wide') state.prefs.previewWidth = saved.previewWidth;
      if (saved.colorMode === 'light' || saved.colorMode === 'dark') state.prefs.colorMode = saved.colorMode;
      if (typeof saved.footnotes === 'boolean') state.prefs.footnotes = saved.footnotes;
      if (typeof saved.autoNumberH2 === 'boolean') state.prefs.autoNumberH2 = saved.autoNumberH2;
    } catch {}
  }

  function savePrefs() {
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(state.prefs));
    } catch {}
  }

  function saveDraftSoon() {
    window.clearTimeout(state.draftTimer);
    state.draftTimer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, els.mdInput.value);
        els.draftStatus.textContent = '草稿已存本机';
      } catch {}
    }, 260);
  }

  function renderThemeButtons() {
    els.themeList.textContent = '';
    for (const theme of Themes.THEMES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-pill';
      btn.setAttribute('role', 'radio');
      btn.dataset.themeId = theme.id;
      btn.title = theme.desc;

      const dot = document.createElement('span');
      dot.className = 'theme-dot';
      dot.style.backgroundColor = theme.swatch;
      dot.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.textContent = theme.name;

      btn.append(dot, label);
      btn.addEventListener('click', () => {
        state.prefs.themeId = theme.id;
        state.prefs.autoNumberH2 = !!theme.defaultAutoNumberH2;
        els.chkAutoNumber.checked = state.prefs.autoNumberH2;
        savePrefs();
        syncControlsUI();
        render();
      });
      els.themeList.append(btn);
    }
  }

  function syncControlsUI() {
    const theme = Themes.getTheme(state.prefs.themeId);
    els.themeList.querySelectorAll('.theme-pill').forEach(btn => {
      const active = btn.dataset.themeId === theme.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    document.documentElement.dataset.mode = state.prefs.colorMode;

    document.querySelectorAll('[data-font]').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.font === state.prefs.fontStyle ? 'true' : 'false');
    });

    document.querySelectorAll('[data-fs]').forEach(btn => {
      btn.setAttribute('aria-pressed', Number(btn.dataset.fs) === state.prefs.fontSize ? 'true' : 'false');
    });

    document.querySelectorAll('[data-width]').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.width === state.prefs.previewWidth ? 'true' : 'false');
    });

    document.querySelectorAll('[data-mode]').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === state.prefs.colorMode ? 'true' : 'false');
    });

    els.chkFootnotes.checked = state.prefs.footnotes;
    els.chkAutoNumber.checked = state.prefs.autoNumberH2;

    const isMobile = state.prefs.previewWidth === 'mobile';
    els.previewFrame.classList.toggle('is-mobile', isMobile);
    els.previewFrame.classList.toggle('is-wide', !isMobile);
    const widthText = isMobile ? '手机阅读宽度 · 390px' : '宽屏阅读宽度 · 680px';
    els.previewWidthNote.textContent = state.prefs.colorMode === 'dark'
      ? `${widthText} · 深色预览（复制为浅色）`
      : widthText;

    els.previewDot.style.backgroundColor = theme.swatch;
    els.previewThemeName.textContent = `当前主题：${theme.name}`;
  }

  function render() {
    const result = MD.renderMarkdown(els.mdInput.value, {
      themeId: state.prefs.themeId,
      fontStyle: state.prefs.fontStyle,
      fontSize: state.prefs.fontSize,
      codeTheme: state.prefs.codeTheme,
      footnotes: state.prefs.footnotes,
      autoNumberH2: state.prefs.autoNumberH2
    });
    state.lastHtml = result.html;
    els.previewContent.innerHTML = result.html;

    const st = result.stats;
    els.statSummary.textContent = `字数 ${st.words} · 约 ${st.readMinutes} 分钟阅读`;
    els.statRefs.textContent = state.prefs.footnotes ? `脚注 ${st.refCount} 条` : `外链 ${st.linkCount} 个`;
  }

  function insertSnippet(kind) {
    const ta = els.mdInput;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    const selected = val.slice(start, end);
    const needNewline = start > 0 && val.charAt(start - 1) !== '\n';
    const prefix = needNewline ? '\n\n' : '';

    let text = '';
    let selStart = start;
    let selEnd = start;

    switch (kind) {
      case 'h2':
        text = `${prefix}## ${selected || '二级标题'}`;
        selStart = start + prefix.length + 3;
        selEnd = text.length + start;
        break;
      case 'h3':
        text = `${prefix}### ${selected || '三级标题'}`;
        selStart = start + prefix.length + 4;
        selEnd = text.length + start;
        break;
      case 'bold':
        text = `**${selected || '重点文字'}**`;
        selStart = start + 2;
        selEnd = start + text.length - 2;
        break;
      case 'italic':
        text = `*${selected || '斜体文字'}*`;
        selStart = start + 1;
        selEnd = start + text.length - 1;
        break;
      case 'quote':
        text = `${prefix}> ${selected || '在这里输入引用或核心结论。'}`;
        selStart = start + prefix.length + 2;
        selEnd = start + text.length;
        break;
      case 'ul':
        text = `${prefix}- ${selected || '列表项内容'}\n- 补充说明`;
        selStart = start + prefix.length + 2;
        selEnd = start + prefix.length + 2 + (selected || '列表项内容').length;
        break;
      case 'code':
        text = `${prefix}\`\`\`text\n${selected || '示例公式或代码'}\n\`\`\`\n`;
        selStart = start + prefix.length + 8;
        selEnd = selStart + (selected || '示例公式或代码').length;
        break;
      case 'table':
        text = `${prefix}| 栏目 | 要点 | 备注 |\n| --- | --- | --- |\n| 项目一 | 内容说明 | 补充说明 |\n| 项目二 | 内容说明 | 补充说明 |\n`;
        selStart = start + prefix.length + 2;
        selEnd = selStart + 2;
        break;
      case 'link': {
        const label = selected || '链接文字';
        text = `[${label}](https://ohesg.com/)`;
        selStart = start + label.length + 3;
        selEnd = start + text.length - 1;
        break;
      }
      case 'hr':
        text = `${prefix}---\n\n`;
        selStart = start + text.length;
        selEnd = selStart;
        break;
      default:
        return;
    }

    ta.focus();
    ta.setRangeText(text, start, end, 'end');
    ta.selectionStart = selStart;
    ta.selectionEnd = selEnd;
    render();
    saveDraftSoon();
  }

  function fallbackCopyHtml(html) {
    const holder = document.createElement('div');
    holder.contentEditable = 'true';
    holder.style.position = 'fixed';
    holder.style.left = '-9999px';
    holder.style.top = '0';
    holder.style.opacity = '0';
    holder.innerHTML = html;
    document.body.appendChild(holder);

    const range = document.createRange();
    range.selectNodeContents(holder);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    sel.removeAllRanges();
    holder.remove();
    return ok;
  }

  async function copyToWechat() {
    const html = state.lastHtml;
    const plain = els.previewContent.innerText || els.mdInput.value;
    if (!els.mdInput.value.trim()) {
      toast('请先输入正文内容');
      return;
    }
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([
          new window.ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([plain], { type: 'text/plain' })
          })
        ]);
        toast('已复制公众号排版，可直接粘贴到编辑器');
        return;
      } catch {}
    }
    if (fallbackCopyHtml(html)) {
      toast('已复制公众号排版，可直接粘贴到编辑器');
    } else {
      toast('复制失败，请手动选中预览区复制');
    }
  }

  async function copyRawHtml() {
    if (!els.mdInput.value.trim()) {
      toast('请先输入正文内容');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(state.lastHtml);
        toast('已复制内联 HTML 代码');
        return;
      } catch {}
    }
    const ta = document.createElement('textarea');
    ta.value = state.lastHtml;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    toast(ok ? '已复制内联 HTML 代码' : '复制失败，请重试');
  }

  function exportMd() {
    const blob = new Blob([els.mdInput.value], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wechat-article-${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('已导出 Markdown 文件');
  }

  function syncBackupButton() {
    if (!els.btnRestoreBackup) return;
    let hasBackup = false;
    try {
      const raw = window.localStorage.getItem(DRAFT_BACKUP_KEY);
      hasBackup = raw !== null && raw.trim().length > 0;
    } catch {}
    els.btnRestoreBackup.hidden = !hasBackup;
  }

  function decodeBufferAuto(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {}
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {}
    return new TextDecoder('utf-8').decode(bytes);
  }

  function handleImport() {
    const file = els.fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        els.mdInput.value = decodeBufferAuto(reader.result);
        render();
        saveDraftSoon();
        toast(`已导入：${file.name}`);
      } catch {
        toast('文件解码失败，请确认文件编码');
      }
    };
    reader.onerror = () => toast('文件读取失败，请重试');
    reader.readAsArrayBuffer(file);
    els.fileInput.value = '';
  }

  function bindEvents() {
    els.mdInput.addEventListener('input', () => {
      render();
      saveDraftSoon();
    });

    document.querySelectorAll('[data-font]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.prefs.fontStyle = btn.dataset.font;
        savePrefs();
        syncControlsUI();
        render();
      });
    });

    document.querySelectorAll('[data-fs]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.prefs.fontSize = Number(btn.dataset.fs);
        savePrefs();
        syncControlsUI();
        render();
      });
    });

    document.querySelectorAll('[data-width]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.prefs.previewWidth = btn.dataset.width;
        savePrefs();
        syncControlsUI();
      });
    });

    document.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.prefs.colorMode = btn.dataset.mode;
        savePrefs();
        syncControlsUI();
      });
    });

    els.chkFootnotes.addEventListener('change', () => {
      state.prefs.footnotes = els.chkFootnotes.checked;
      savePrefs();
      render();
    });

    els.chkAutoNumber.addEventListener('change', () => {
      state.prefs.autoNumberH2 = els.chkAutoNumber.checked;
      savePrefs();
      render();
    });

    els.insertTools.addEventListener('click', e => {
      const btn = e.target.closest('[data-insert]');
      if (!btn) return;
      insertSnippet(btn.dataset.insert);
    });

    els.btnCopyWechat.addEventListener('click', copyToWechat);
    els.btnCopyHtml.addEventListener('click', copyRawHtml);
    els.btnImport.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', handleImport);
    els.btnExport.addEventListener('click', exportMd);

    if (els.btnRestoreBackup) {
      els.btnRestoreBackup.addEventListener('click', () => {
        let backup = null;
        try {
          backup = window.localStorage.getItem(DRAFT_BACKUP_KEY);
          window.localStorage.removeItem(DRAFT_BACKUP_KEY);
        } catch {}
        if (!backup) {
          syncBackupButton();
          toast('没有可恢复的备份草稿');
          return;
        }
        els.mdInput.value = backup;
        try { window.localStorage.setItem(DRAFT_KEY, backup); } catch {}
        els.draftStatus.textContent = '已恢复原草稿';
        syncBackupButton();
        render();
        toast('已恢复备份草稿');
      });
    }

    els.btnDemo.addEventListener('click', () => {
      els.mdInput.value = SAMPLE_MD;
      render();
      saveDraftSoon();
      toast('已载入示例文稿');
    });

    els.btnClear.addEventListener('click', () => {
      if (!els.mdInput.value) {
        toast('编辑区已经是空的');
        return;
      }
      els.mdInput.value = '';
      render();
      saveDraftSoon();
      toast('已清空文稿');
    });

    document.querySelectorAll('.mobile-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const pane = tab.dataset.pane;
        els.workspace.dataset.mobilePane = pane;
        document.querySelectorAll('.mobile-tab').forEach(other => {
          const active = other === tab;
          other.classList.toggle('active', active);
          other.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      });
    });
  }

  function consumeTypesetHandoff(hasUserDraft) {
    const params = new URLSearchParams(window.location.search);
    if (params.get('from') !== 'typeset') return false;

    let payload = null;
    try {
      const raw = window.localStorage.getItem(HANDOFF_KEY);
      if (raw) payload = JSON.parse(raw);
      window.localStorage.removeItem(HANDOFF_KEY);
    } catch {
      payload = null;
    }

    if (window.history && window.history.replaceState) {
      params.delete('from');
      const qs = params.toString();
      const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', cleanUrl);
    }

    if (!payload || payload.version !== 1 || payload.source !== 'typeset') return false;
    if (typeof payload.text !== 'string' || !payload.text.trim()) return false;
    if (payload.createdAt && Date.now() - payload.createdAt > HANDOFF_TTL_MS) return false;

    let backedUp = false;
    if (hasUserDraft && els.mdInput.value.trim() !== payload.text.trim()) {
      try {
        window.localStorage.setItem(DRAFT_BACKUP_KEY, els.mdInput.value);
        backedUp = true;
      } catch {}
    }

    els.mdInput.value = payload.text;
    try {
      window.localStorage.setItem(DRAFT_KEY, payload.text);
    } catch {}
    els.draftStatus.textContent = '已接收一键排版文本';
    syncBackupButton();
    render();
    toast(backedUp ? '已接收来自「中文一键排版」的文本（原草稿已备份至本机）' : '已接收来自「中文一键排版」的文本');
    return true;
  }

  function init() {
    loadPrefs();
    renderThemeButtons();
    syncControlsUI();
    bindEvents();

    let savedDraft = null;
    try { savedDraft = window.localStorage.getItem(DRAFT_KEY); } catch {}
    const hasUserDraft = savedDraft !== null && savedDraft.trim().length > 0 && savedDraft.trim() !== SAMPLE_MD.trim();
    if (savedDraft !== null && savedDraft.length > 0) {
      els.mdInput.value = savedDraft;
      els.draftStatus.textContent = '已恢复本地草稿';
    } else {
      els.mdInput.value = SAMPLE_MD;
    }
    render();
    consumeTypesetHandoff(hasUserDraft);
    syncBackupButton();

    const activeNav = document.querySelector('.topnav a.is-active');
    if (activeNav && typeof activeNav.scrollIntoView === 'function') {
      activeNav.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }

  init();
})();
