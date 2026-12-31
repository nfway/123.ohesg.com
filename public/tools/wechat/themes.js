(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WeChatThemes = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FONT_SERIF = "Optima-Regular,Optima,PingFangSC-light,PingFangTC-light,'PingFang SC',Cambria,Cochin,Georgia,Times,'Times New Roman',serif";
  var FONT_SANS = "Roboto,Oxygen,Ubuntu,Cantarell,PingFangSC-light,PingFangTC-light,'Open Sans','Helvetica Neue','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";
  var FONT_MONO = "'Operator Mono',Consolas,Monaco,Menlo,'Courier New',monospace";

  var FONT_STACKS = {
    serif: FONT_SERIF,
    sans: FONT_SANS
  };

  var THEMES = [
    {
      id: 'sumo',
      name: '素墨',
      swatch: '#1f2329',
      desc: '经典默认素墨排版，黑白分明，耐读克制',
      defaultAutoNumberH2: false
    },
    {
      id: 'qianlv',
      name: '浅绿',
      swatch: '#35b378',
      desc: '清新自然浅绿，加大字距，适合知识分享与指南',
      defaultAutoNumberH2: false
    },
    {
      id: 'hulan',
      name: '湖蓝',
      swatch: '#2584b5',
      desc: 'Part 徽章、双色编号底线与虚线引用框，默认开启编号',
      defaultAutoNumberH2: true
    },
    {
      id: 'shanchui',
      name: '山吹黄',
      swatch: '#ffb11b',
      desc: '暖黄荧光底线标题与米黄引用块，居中表格排版',
      defaultAutoNumberH2: false
    },
    {
      id: 'molv',
      name: '墨绿',
      swatch: '#115e3b',
      desc: '折角标签式标题与深墨绿强调，厚重醒目',
      defaultAutoNumberH2: false
    }
  ];

  var THEME_MAP = Object.create(null);
  for (var i = 0; i < THEMES.length; i++) {
    THEME_MAP[THEMES[i].id] = THEMES[i];
  }

  function clampFontSize(raw) {
    var n = Number(raw);
    if (n === 14 || n === 15 || n === 16) return n;
    return 16;
  }

  function normalizeFontStyle(raw) {
    return raw === 'sans' ? 'sans' : 'serif';
  }

  function normalizeCodeTheme(raw) {
    return raw === 'light' ? 'light' : 'dark';
  }

  function getTheme(id) {
    return THEME_MAP[id] || THEMES[0];
  }

  function buildCodeStyles(fs, codeTheme) {
    var codeSize = Math.max(12, fs - 3);
    if (codeTheme === 'light') {
      return {
        pre: 'margin:14px 0 18px 0;padding:14px 16px;border-radius:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;font-family:' + FONT_MONO + ';font-size:' + codeSize + 'px;line-height:1.68;white-space:pre;border:1px solid #dfe5e1;background-color:#f6f8fa;color:#24292f;',
        codeBlock: 'font-family:' + FONT_MONO + ';font-size:' + codeSize + 'px;line-height:1.68;background:transparent;color:#24292f;padding:0;border:none;white-space:pre;'
      };
    }
    // atom-one-dark (wechat.jeffjade.com default)
    return {
      pre: 'margin:14px 0 18px 0;padding:14px 16px;border-radius:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;font-family:' + FONT_MONO + ';font-size:' + codeSize + 'px;line-height:1.68;white-space:pre;border:none;background-color:#282c34;color:#abb2bf;',
      codeBlock: 'font-family:' + FONT_MONO + ';font-size:' + codeSize + 'px;line-height:1.68;background:transparent;color:#abb2bf;padding:0;border:none;white-space:pre;'
    };
  }

  function baseStyles(fs, fontFamily, codeTheme) {
    var codeStyles = buildCodeStyles(fs, codeTheme);
    var pLine = fs === 16 ? '26px' : fs === 15 ? '25px' : '24px';
    return {
      wrapper: 'font-family:' + fontFamily + ';font-size:' + fs + 'px;line-height:1.65;color:#000000;word-spacing:0px;letter-spacing:0px;word-wrap:break-word;word-break:break-word;text-align:left;padding:0 10px;box-sizing:border-box;',
      p: 'margin:0;padding:8px 0;font-size:' + fs + 'px;line-height:' + pLine + ';color:#000000;text-align:left;',
      h1Prefix: '',
      h1Inner: '',
      h2Prefix: '',
      h2Inner: '',
      h2Suffix: '',
      h4: 'margin:20px 0 10px 0;padding:0;font-size:' + fs + 'px;font-weight:bold;line-height:1.5;color:#000000;',
      h5: 'margin:16px 0 8px 0;padding:0;font-size:' + Math.max(13, fs - 1) + 'px;font-weight:bold;line-height:1.5;color:#2c3230;',
      h6: 'margin:14px 0 8px 0;padding:0;font-size:' + Math.max(12, fs - 2) + 'px;font-weight:bold;line-height:1.5;color:#5c6560;',
      ul: 'margin:8px 0 12px 0;padding-left:24px;font-size:' + fs + 'px;line-height:' + pLine + ';color:#000000;',
      ol: 'margin:8px 0 12px 0;padding-left:24px;font-size:' + fs + 'px;line-height:' + pLine + ';color:#000000;',
      li: 'margin:5px 0;padding:0;font-size:' + fs + 'px;line-height:' + pLine + ';color:#000000;',
      em: 'font-style:italic;color:inherit;',
      del: 'text-decoration:line-through;color:#86909c;',
      pre: codeStyles.pre,
      codeBlock: codeStyles.codeBlock,
      img: 'display:block;max-width:100%;height:auto;margin:0 auto;border-radius:4px;',
      figcaption: 'margin-top:8px;font-size:12px;line-height:1.5;color:#888888;text-align:center;',
      tableWrap: 'margin:16px 0;overflow-x:auto;-webkit-overflow-scrolling:touch;',
      table: 'width:100%;border-collapse:collapse;border-spacing:0;font-size:' + fs + 'px;line-height:1.55;text-align:left;color:#000000;',
      footnotesTitle: 'margin:0 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.04em;color:#333333;',
      footnoteItem: 'margin:4px 0;padding:0;font-size:12px;line-height:1.6;color:#666666;word-break:break-all;'
    };
  }

  function buildPalette(themeId, fs, fontStyle, codeTheme) {
    var fontFamily = FONT_STACKS[fontStyle] || FONT_SERIF;
    var s = baseStyles(fs, fontFamily, codeTheme);
    var h1Size = fs + 8;
    var h2Size = fs + 6;
    var h3Size = fs + 4;
    var pLine = fs === 16 ? '26px' : fs === 15 ? '25px' : '24px';

    if (themeId === 'qianlv') {
      // 浅绿（原「绿意」）：#35b378，加大字距，正文 #595959
      return Object.assign(s, {
        wrapper: 'font-family:' + fontFamily + ';font-size:' + Math.max(14, fs - 1) + 'px;line-height:1.65;color:#595959;letter-spacing:0.05em;word-wrap:break-word;word-break:break-word;text-align:left;padding:0 10px;box-sizing:border-box;',
        p: 'margin:0.9em 2px;padding:4px 0;font-size:' + fs + 'px;line-height:' + pLine + ';color:#595959;letter-spacing:0.05em;text-align:left;',
        h1: 'margin:1.2em 0 0.9em 0;padding:0;font-size:' + h1Size + 'px;font-weight:bold;line-height:1.4;color:#35b378;',
        h2: 'margin:1.2em 0 0.5em 0;padding:0.45em 0;font-size:' + (fs + 7) + 'px;font-weight:bold;line-height:32px;color:#35b378;',
        h2Badge: 'display:inline-block;vertical-align:middle;margin-right:8px;padding:1px 7px;font-size:12px;font-weight:bold;line-height:1.45;color:#ffffff;background-color:#35b378;border-radius:4px;',
        h3: 'margin:1.2em 0 0.7em 0;padding:0;font-size:' + h3Size + 'px;font-weight:bold;line-height:1.45;color:#35b378;',
        h4: 'margin:1.1em 0 0.5em 0;padding:0;font-size:' + fs + 'px;font-weight:bold;line-height:1.5;color:#35b378;',
        blockquote: 'margin:14px 4px;padding:12px 14px 12px 18px;border-left:3px solid #35b378;background-color:#fbf9fd;color:#616161;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;',
        blockquoteP: 'margin:0 0 8px 0;padding:0;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;color:#616161;',
        li: 'margin:5px 0;padding:0;font-size:' + fs + 'px;line-height:' + pLine + ';color:#595959;',
        strong: 'font-weight:bold;color:#35b378;',
        codeInline: 'font-family:' + FONT_MONO + ';font-size:' + Math.max(12, fs - 2) + 'px;padding:2px 4px;margin:0 2px;border-radius:4px;background-color:rgba(27,31,35,0.05);color:#35b378;',
        hr: 'border:none;border-top:1px solid #ccebdc;margin:24px auto;width:100%;height:0;',
        a: 'color:#35b378;text-decoration:none;border-bottom:1px solid #8bd9b5;',
        footnoteSup: 'font-size:10px;line-height:1;color:#35b378;font-weight:bold;margin-left:1px;vertical-align:super;',
        footnotesBox: 'margin:28px 0 8px 0;padding:14px 16px;background-color:#fbf9fd;border-top:2px solid #35b378;border-radius:0 0 4px 4px;',
        footnotesTitle: 'margin:0 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.04em;color:#35b378;',
        th: 'padding:6px 10px;border:1px solid #cccccc;background-color:#f0f0f0;color:#333333;font-weight:bold;text-align:left;vertical-align:top;',
        td: 'padding:6px 10px;border:1px solid #cccccc;background-color:#ffffff;color:#595959;vertical-align:top;',
        tdAlt: 'padding:6px 10px;border:1px solid #cccccc;background-color:#f8f8f8;color:#595959;vertical-align:top;'
      });
    }

    if (themeId === 'hulan') {
      // 湖蓝（原「雁栖湖」）：Part N 徽章 + 双色底线编号 + 虚线引用框
      return Object.assign(s, {
        h1: 'margin:24px 0 18px 0;padding:0 0 6px 0;font-size:' + (fs + 4) + 'px;font-weight:bold;line-height:28px;color:#2584b5;border-bottom:1px solid #2584b5;',
        h1Prefix: 'display:inline-block;background-color:#2584b5;color:#ffffff;padding:2px 8px;font-size:' + Math.max(13, fs - 1) + 'px;font-weight:bold;line-height:1.4;vertical-align:middle;',
        h1Inner: 'color:#2584b5;margin-left:8px;font-size:' + (fs + 4) + 'px;font-weight:bold;vertical-align:middle;',
        h2: 'margin:28px 0 15px 0;padding:0;font-size:' + (fs + 2) + 'px;font-weight:bold;line-height:1.6;',
        h2Badge: 'display:inline-block;color:#9fcdd0;border-bottom:4px solid #9fcdd0;font-size:' + (fs + 2) + 'px;font-weight:bold;padding:2px 6px;line-height:1.4;',
        h2Inner: 'display:inline-block;color:#2584b5;border-bottom:4px solid #2584b5;font-size:' + (fs + 2) + 'px;font-weight:bold;padding:2px 6px;line-height:1.4;',
        h3: 'margin:22px 0 12px 0;padding:0;font-size:' + fs + 'px;font-weight:bold;line-height:1.6;color:#2584b5;',
        h4: 'margin:18px 0 10px 0;padding:0;font-size:' + fs + 'px;font-weight:bold;line-height:1.5;color:#2584b5;',
        blockquote: 'margin:20px 0;padding:12px 16px;border:1px dashed #2584b5;background-color:transparent;color:#3d5360;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;',
        blockquoteP: 'margin:0 0 8px 0;padding:0;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;color:#3d5360;',
        strong: 'font-weight:bold;color:#2584b5;',
        codeInline: 'font-family:' + FONT_MONO + ';font-size:' + Math.max(12, fs - 2) + 'px;padding:2px 4px;margin:0 2px;border-radius:4px;background-color:rgba(27,31,35,0.05);color:#1e6bb8;',
        hr: 'border:none;border-top:1px dashed #2584b5;margin:26px auto;width:90%;height:0;',
        a: 'color:#2584b5;text-decoration:none;border-bottom:1px solid #9fcdd0;',
        footnoteSup: 'font-size:10px;line-height:1;color:#2584b5;font-weight:bold;margin-left:1px;vertical-align:super;',
        footnotesBox: 'margin:28px 0 8px 0;padding:14px 16px;border:1px dashed #2584b5;background-color:transparent;',
        footnotesTitle: 'margin:0 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.04em;color:#2584b5;',
        th: 'padding:6px 10px;border:1px solid #bfdced;border-bottom:0;background-color:#2584b5;color:#f8f8f8;font-weight:bold;text-align:left;vertical-align:top;',
        td: 'padding:6px 10px;border:1px solid #cfe3ef;background-color:#ffffff;color:#000000;vertical-align:top;',
        tdAlt: 'padding:6px 10px;border:1px solid #cfe3ef;background-color:#f2f8fb;color:#000000;vertical-align:top;'
      });
    }

    if (themeId === 'shanchui') {
      // 山吹黄（原「山吹」）：#ffb11b 荧光半底线 + #fff5e3 暖黄底 + 表格居中
      return Object.assign(s, {
        h1: 'margin:18px 0 12px 0;padding:12px 0 10px 0;font-size:' + (fs + 10) + 'px;font-weight:700;line-height:1.2;color:#515151;border-bottom:1px solid #c99833;',
        h2: 'margin:32px 0 22px 0;padding:0;font-size:' + h2Size + 'px;font-weight:bold;line-height:1.5;color:#515151;',
        h2Badge: 'display:inline-block;vertical-align:baseline;margin-right:6px;padding:1px 7px;font-size:12px;font-weight:bold;line-height:1.45;color:#515151;background-color:#ffb11b;border-radius:3px;',
        h2Inner: 'display:inline-block;font-weight:bold;background-image:linear-gradient(transparent 60%,#ffb11b 40%);color:#515151;padding:2px 12px;margin-right:3px;',
        h3: 'margin:18px 0 10px 0;padding:2px 0 2px 14px;font-size:' + (fs + 3) + 'px;font-weight:700;line-height:1.4;color:#515151;border-left:3px solid #f9bf45;',
        h4: 'margin:16px 0 8px 0;padding:0;font-size:' + fs + 'px;font-weight:bold;line-height:1.5;color:#515151;',
        p: 'margin:0 0 18px 0;padding:0;font-size:' + fs + 'px;line-height:1.8;color:#3a3a3a;text-align:left;',
        li: 'margin:5px 0;padding:0;font-size:' + fs + 'px;line-height:1.75;color:#3a3a3a;',
        blockquote: 'margin:18px 0;padding:12px 14px 12px 18px;border-left:3px solid #ffb11b;background-color:#fff5e3;color:#595959;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.75;',
        blockquoteP: 'margin:0 0 8px 0;padding:0;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.75;color:#595959;',
        strong: 'font-weight:bold;color:#000000;',
        codeInline: 'font-family:' + FONT_MONO + ';font-size:' + Math.max(12, fs - 2) + 'px;padding:2px 4px;margin:0 2px;border-radius:3px;color:#9b6e23;background-color:#fff5e3;',
        hr: 'border:none;border-top:1px solid #e6cb8c;margin:26px auto;width:100%;height:0;',
        a: 'color:#9b6e23;text-decoration:none;border-bottom:1px solid #f9bf45;',
        footnoteSup: 'font-size:10px;line-height:1;color:#9b6e23;font-weight:bold;margin-left:1px;vertical-align:super;',
        footnotesBox: 'margin:28px 0 8px 0;padding:14px 16px;background-color:#fff5e3;border-left:3px solid #ffb11b;',
        footnotesTitle: 'margin:0 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.04em;color:#7d5616;',
        th: 'padding:6px 10px;border:1px solid #cccccc;background-color:#f0f0f0;color:#333333;font-weight:bold;text-align:center;vertical-align:top;',
        td: 'padding:6px 10px;border:1px solid #cccccc;background-color:#ffffff;color:#3a3a3a;text-align:center;vertical-align:top;',
        tdAlt: 'padding:6px 10px;border:1px solid #cccccc;background-color:#f8f8f8;color:#3a3a3a;text-align:center;vertical-align:top;'
      });
    }

    if (themeId === 'molv') {
      // 墨绿（原「橙心」折角标签结构，全部配色改为 #115e3b）
      return Object.assign(s, {
        h1: 'margin:24px 0 16px 0;padding:0;font-size:' + h1Size + 'px;font-weight:bold;line-height:1.4;color:#0b472c;',
        h2: 'margin:30px 0 16px 0;padding:0;font-size:' + (fs + 5) + 'px;font-weight:bold;line-height:1.2;border-bottom:2px solid #115e3b;',
        h2Badge: 'display:inline-block;margin-right:6px;padding:1px 6px;font-size:12px;font-weight:bold;line-height:1.3;color:#115e3b;background-color:#dcebe2;border-radius:3px;vertical-align:middle;',
        h2Inner: 'display:inline-block;font-weight:bold;background-color:#115e3b;color:#ffffff;padding:4px 12px 3px;border-top-left-radius:3px;border-top-right-radius:3px;line-height:1.35;vertical-align:bottom;',
        h2Suffix: 'display:inline-block;width:0;height:0;font-size:0;line-height:0;vertical-align:bottom;border-bottom:' + Math.round((fs + 5) * 1.35 + 7) + 'px solid #dcebe2;border-right:16px solid transparent;',
        h3: 'margin:24px 0 12px 0;padding:0;font-size:' + h3Size + 'px;font-weight:bold;line-height:1.45;color:#0b472c;',
        h4: 'margin:18px 0 10px 0;padding:0;font-size:' + fs + 'px;font-weight:bold;line-height:1.5;color:#115e3b;',
        blockquote: 'margin:18px 0;padding:12px 14px 12px 18px;border-left:3px solid #115e3b;background-color:#f3f8f5;color:#2f4037;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;',
        blockquoteP: 'margin:0 0 8px 0;padding:0;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;color:#2f4037;',
        strong: 'font-weight:bold;color:#115e3b;',
        codeInline: 'font-family:' + FONT_MONO + ';font-size:' + Math.max(12, fs - 2) + 'px;padding:2px 4px;margin:0 2px;border-radius:4px;background-color:rgba(17,94,59,0.08);color:#115e3b;',
        hr: 'border:none;border-top:1px solid #b8d3c4;margin:26px auto;width:100%;height:0;',
        a: 'color:#115e3b;text-decoration:none;border-bottom:1px solid #115e3b;',
        footnoteSup: 'font-size:10px;line-height:1;color:#115e3b;font-weight:bold;margin-left:1px;vertical-align:super;',
        footnotesBox: 'margin:28px 0 8px 0;padding:14px 16px;background-color:#f3f8f5;border-top:2px solid #115e3b;',
        footnotesTitle: 'margin:0 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.04em;color:#0b472c;',
        th: 'padding:7px 10px;border:1px solid #0d4b2f;background-color:#115e3b;color:#ffffff;font-weight:bold;text-align:left;vertical-align:top;',
        td: 'padding:7px 10px;border:1px solid #cfe0d6;background-color:#ffffff;color:#000000;vertical-align:top;',
        tdAlt: 'padding:7px 10px;border:1px solid #cfe0d6;background-color:#f4f9f6;color:#000000;vertical-align:top;'
      });
    }

    // 素墨（原「默认主题」）：忠实复刻 #basic-theme 经典排版
    return Object.assign(s, {
      h1: 'margin:26px 0 15px 0;padding:0;font-size:' + h1Size + 'px;font-weight:bold;line-height:1.4;color:#000000;',
      h2: 'margin:28px 0 15px 0;padding:0;font-size:' + h2Size + 'px;font-weight:bold;line-height:1.45;color:#000000;',
      h2Badge: 'display:inline-block;vertical-align:middle;margin-right:8px;padding:1px 7px;font-size:12px;font-weight:bold;line-height:1.45;color:#ffffff;background-color:#1f2329;border-radius:3px;',
      h3: 'margin:24px 0 12px 0;padding:0;font-size:' + h3Size + 'px;font-weight:bold;line-height:1.45;color:#000000;',
      blockquote: 'margin:20px 0;padding:10px 12px 10px 18px;border-left:3px solid rgba(0,0,0,0.4);background-color:rgba(0,0,0,0.05);color:#6a737d;font-size:' + Math.max(13, fs - 1) + 'px;line-height:1.7;',
      blockquoteP: 'margin:0 0 8px 0;padding:0;font-size:' + Math.max(13, fs - 1) + 'px;line-height:' + pLine + ';color:#000000;',
      strong: 'font-weight:bold;color:#000000;',
      codeInline: 'font-family:' + FONT_MONO + ';font-size:' + Math.max(12, fs - 2) + 'px;padding:2px 4px;margin:0 2px;border-radius:4px;background-color:rgba(27,31,35,0.05);color:#1e6bb8;',
      hr: 'border:none;border-top:1px solid #d0d0d0;margin:24px auto;width:100%;height:0;',
      a: 'color:#1e6bb8;text-decoration:none;border-bottom:1px solid #1e6bb8;',
      footnoteSup: 'font-size:10px;line-height:1;color:#1e6bb8;font-weight:bold;margin-left:1px;vertical-align:super;',
      footnotesBox: 'margin:28px 0 8px 0;padding:12px 16px;background-color:rgba(0,0,0,0.05);border-left:3px solid rgba(0,0,0,0.4);',
      footnotesTitle: 'margin:0 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.04em;color:#000000;',
      th: 'padding:6px 10px;border:1px solid #cccccc;background-color:#f0f0f0;color:#000000;font-weight:bold;text-align:left;vertical-align:top;',
      td: 'padding:6px 10px;border:1px solid #cccccc;background-color:#ffffff;color:#000000;vertical-align:top;',
      tdAlt: 'padding:6px 10px;border:1px solid #cccccc;background-color:#f8f8f8;color:#000000;vertical-align:top;'
    });
  }

  function getStyles(themeId, opts) {
    var options = opts || {};
    var theme = getTheme(themeId);
    var fs = clampFontSize(options.fontSize);
    var fontStyle = normalizeFontStyle(options.fontStyle);
    var codeTheme = normalizeCodeTheme(options.codeTheme);
    return buildPalette(theme.id, fs, fontStyle, codeTheme);
  }

  return {
    THEMES: THEMES,
    FONT_STACKS: FONT_STACKS,
    DEFAULT_THEME_ID: 'sumo',
    DEFAULT_FONT_STYLE: 'serif',
    DEFAULT_FONT_SIZE: 16,
    DEFAULT_CODE_THEME: 'dark',
    getTheme: getTheme,
    getStyles: getStyles
  };
}));
